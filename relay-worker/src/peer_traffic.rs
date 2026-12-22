//! Optional peer traffic snapshots. The relay keeps no simulated state, does
//! not elect a peer or schedule wake-ups, and never bundles a snapshot twice.
use super::{Action, Hub};
use crate::proto::{HIT_LEN, K_V3, STATE_LEN_H, T_TRAFFIC};

/// Client [10][pose len][complete type 3 or 8 frame][optional snapshot].
/// Validate the envelope before parsing the pose via the ordinary path.
/// The snapshot header is [3][timestamp u32 LE][record count][centre x, z i16 LE].
pub(super) fn split(b: &[u8]) -> Option<(&[u8], &[u8])> {
    let &[10, len, ref bytes @ ..] = b else {
        return None;
    };
    let (pose, payload) = bytes.split_at_checked(len as usize)?;
    if pose.len() > 1 + STATE_LEN_H + 4 * HIT_LEN || !matches!(pose.first(), Some(3 | 8)) {
        return None;
    }
    if !payload.is_empty() {
        let n = *payload.get(5)? as usize;
        if payload[0] != 3 || n > 64 || payload.len() != 10 + 11 * n {
            return None;
        }
    }
    Some((pose, payload))
}

/// Two players' streets agree well before either sees what the other sees.
const REACH_M: f32 = 240.0;

impl Hub {
    pub(super) fn peer_traffic(
        &mut self,
        handle: u16,
        (x, z): (f32, f32),
        payload: &[u8],
        now: u64,
        acts: &mut Vec<Action>,
    ) {
        let c = self.conns.get_mut(&handle).unwrap();
        if !c.traffic_ok {
            c.traffic_ok = true;
            acts.push(Action::Persist(handle));
        }
        if payload.is_empty() {
            return;
        }
        // Never discard the normal player movement or hits when stripping an
        // over-budget snapshot. Empty opt-ins consume no snapshot tokens.
        if !c.traffic_tx.take(now) {
            self.count_drop("traffic rate");
            return;
        }
        // Only a watcher already introduced to this sender can receive the
        // payload. Prefer the closest K_V3 if more than that are eligible.
        let mut near = Vec::new();
        for &w in &self.conns[&handle].watchers {
            let Some(receiver) = self.conns.get(&w) else {
                continue;
            };
            if !receiver.traffic_ok {
                continue;
            }
            let Some((rx, rz)) = receiver.pos else {
                continue;
            };
            let d2 = (x - rx) * (x - rx) + (z - rz) * (z - rz);
            if d2 <= REACH_M * REACH_M {
                near.push((d2, w));
            }
        }
        if near.len() > K_V3 {
            near.select_nth_unstable_by(K_V3, |a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
            near.truncate(K_V3);
        }
        for (_, w) in near {
            if !self.conns.get_mut(&w).unwrap().traffic_rx.take(now) {
                self.count_drop("traffic receiver rate");
                continue;
            }
            let mut frame = Vec::with_capacity(3 + payload.len());
            frame.push(T_TRAFFIC);
            frame.extend_from_slice(&handle.to_le_bytes());
            frame.extend_from_slice(payload);
            acts.push(Action::Send(w, frame));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hub::Conn;
    use crate::proto::{
        tests::{state, state_body},
        CLOSE_TOO_BIG, MAX_FRAME,
    };

    fn snapshot(n: u8) -> Vec<u8> {
        let mut b = vec![3, 1, 2, 3, 4, n, 5, 6, 7, 8];
        b.resize(10 + 11 * n as usize, 0xee);
        b
    }
    fn wrap(pose: &[u8], payload: &[u8]) -> Vec<u8> {
        [&[10, pose.len() as u8][..], pose, payload].concat()
    }
    fn player(hub: &mut Hub, ip: &str, x: f64, version: u8, opt_in: bool) -> u16 {
        let h = hub.accept(ip, 0).unwrap().0;
        let hello = if version == 3 {
            &[1, 3, 0, 0, 0, 1, 65][..]
        } else {
            &[1, 2, 0, 0, 1, 65][..]
        };
        hub.on_binary(h, hello, 0);
        let p = state(x, 0.);
        hub.on_binary(h, &if opt_in { wrap(&p, &[]) } else { p }, 1);
        h
    }
    fn traffic(acts: &[Action]) -> Vec<(u16, &[u8])> {
        acts.iter()
            .filter_map(|a| match a {
                Action::Send(h, b) if b.first() == Some(&T_TRAFFIC) => Some((*h, b.as_slice())),
                _ => None,
            })
            .collect()
    }
    #[test]
    fn opted_in_recipients_only_and_attachment_survives() {
        let mut hub = Hub::new(513);
        let sender = player(&mut hub, "a", 0., 3, false);
        let near = player(&mut hub, "b", 240., 3, true);
        let far = player(&mut hub, "c", 240.05, 3, true);
        let old = player(&mut hub, "d", 1., 3, false);
        let v2 = player(&mut hub, "e", 2., 2, false);
        let mut woke = Hub::new(10);
        woke.restore(
            [sender, near, far, old, v2]
                .into_iter()
                .map(|h| Conn::decode(&hub.conn(h).unwrap().encode(), 1500).unwrap())
                .collect(),
        );
        let payload = snapshot(64);
        let mut pose = vec![8];
        pose.extend_from_slice(&state_body(0., 0., Some(20)));
        for _ in 0..4 {
            pose.extend_from_slice(&[1, 0, 0, 0, 0, 0, 0, 0]);
        }
        let wire = wrap(&pose, &payload);
        assert_eq!(wire.len(), 769);
        let acts = woke.on_binary(sender, &wire, 2000);
        let expected = [&[96, 1, 2][..], &payload].concat();
        assert_eq!(traffic(&acts), vec![(near, expected.as_slice())]);
        assert!(acts.contains(&Action::Persist(sender)));
        assert!(woke.conn(sender).unwrap().street_ok);
        assert_eq!(woke.stats.frames_in, 1);
        assert_eq!(woke.stats.bytes_in, 769);
        assert_eq!(woke.frames_today("a"), 1);
        assert!(traffic(&woke.on_binary(sender, &wrap(&pose, &[]), 2050)).is_empty());
        assert_eq!(
            traffic(&woke.on_binary(sender, &wrap(&pose, &snapshot(0)), 2250)).len(),
            1
        );
    }
    #[test]
    fn reject_bad_envelopes_without_opt_in_and_keep_old_limits() {
        let mut hub = Hub::new(1);
        let h = player(&mut hub, "a", 0., 3, false);
        let p = state(22., 1.);
        for f in [
            vec![10],
            vec![10, 255, 3],
            wrap(&[3], &snapshot(1)),
            wrap(&[4, 1], &[]),
            wrap(&p, &[1; 5]),
            wrap(&p, &[0; 6]),
            wrap(&p, &[3, 0, 0, 0, 0, 0]),
            wrap(&p, &[1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
            wrap(&wrap(&p, &[]), &[]),
            wrap(&[9, 2, 4, 1, 2, 4, 2], &[]),
        ] {
            let acts = hub.on_binary(h, &f, 100);
            assert!(traffic(&acts).is_empty());
            assert!(!hub.conn(h).unwrap().traffic_ok);
            assert_eq!(hub.conn(h).unwrap().pos, Some((0., 0.)));
        }
        let v2 = player(&mut hub, "legacy", 0., 2, false);
        hub.on_binary(v2, &wrap(&p, &[]), 100);
        assert!(!hub.conn(v2).unwrap().traffic_ok);
        for (n, b) in [
            (v2, wrap(&p, &snapshot(64))),
            (h, wrap(&p, &snapshot(65))),
            (
                player(&mut hub, "ordinary", 0., 3, false),
                vec![3; MAX_FRAME + 1],
            ),
        ] {
            assert!(hub
                .on_binary(n, &b, 150)
                .iter()
                .any(|a| matches!(a, Action::Close(_, CLOSE_TOO_BIG, _))));
        }
    }
    #[test]
    fn traffic_rate_limit_keeps_movement_and_receiver_budget() {
        let mut hub = Hub::new(1);
        let receiver = player(&mut hub, "b", 0., 3, true);
        let senders = ["one", "two", "three", "four"].map(|ip| player(&mut hub, ip, 0., 3, false));
        hub.on_binary(receiver, &state(0., 0.), 1500);
        for (i, &sender) in senders.iter().enumerate() {
            for n in 0..4 {
                let acts = hub.on_binary(sender, &wrap(&state(n as f64, 1.), &snapshot(1)), 2000);
                let forwarded = traffic(&acts).iter().any(|(h, _)| *h == receiver);
                assert_eq!(forwarded, n < 3 && i * 3 + n < 10, "sender {i}, frame {n}");
                assert_eq!(hub.conn(sender).unwrap().pos, Some((n as f32, 1.)));
            }
        }
        let wire = wrap(&state(0., 0.), &snapshot(1));
        assert!(traffic(&hub.on_binary(senders[0], &wire, 2499)).is_empty());
        assert!(traffic(&hub.on_binary(senders[0], &wire, 2500))
            .iter()
            .any(|(h, _)| *h == receiver));
    }
    #[test]
    fn cap_fanout_to_closest_watchers() {
        let mut hub = Hub::new(1);
        hub.k3 = 64;
        let sender = player(&mut hub, "src", 0., 3, false);
        for i in (1..=36).rev() {
            player(&mut hub, &i.to_string(), i as f64, 3, true);
        }
        let acts = hub.on_binary(sender, &wrap(&state(0., 0.), &snapshot(64)), 500);
        let sent = traffic(&acts);
        assert_eq!(sent.len(), K_V3);
        for (h, b) in sent {
            let c = hub.conn(h).unwrap();
            assert!(c.set.contains(&sender));
            assert!(c.pos.unwrap().0 <= K_V3 as f32);
            assert_eq!(b.len(), 717);
        }
    }
}
