// A client may send 2-4 frames that became due together as [9][len][frame]...
// Validate the entire envelope before dispatch. Every inner frame still goes
// through all the normal rate, IP, state and recipient checks.
use crate::hub::{Action, Hub};
use crate::proto::{parse, MAX_FRAME, VERSION_3};
const BUNDLE: u8 = 9;
fn split(b: &[u8]) -> Option<[&[u8]; 4]> {
    if b.len() > MAX_FRAME || b.first() != Some(&BUNDLE) {
        return None;
    }
    let mut frames: [&[u8]; 4] = [&[]; 4];
    let mut rest = &b[1..];
    let mut count = 0;
    while !rest.is_empty() {
        let (&len, tail) = rest.split_first()?;
        let f = tail.get(..len as usize)?;
        if !matches!(f.first(), Some(2..=8)) || parse(f).is_err() {
            return None;
        }
        *frames.get_mut(count)? = f;
        count += 1;
        rest = &tail[len as usize..];
    }
    (count >= 2).then_some(frames)
}
impl Hub {
    pub fn on_uplink(&mut self, h: u16, b: &[u8], now: u64) -> Vec<Action> {
        if b.first() == Some(&BUNDLE)
            && self
                .conn(h)
                .is_some_and(|c| c.helloed && c.ver == VERSION_3)
        {
            if let Some(frames) = split(b) {
                let mut out = self.on_binary_part(h, frames[0], now, Some(b.len()));
                for f in &frames[1..] {
                    if f.is_empty() || self.conn(h).is_none() {
                        break;
                    }
                    out.extend(self.on_binary_part(h, f, now, None));
                }
                return out;
            }
        }
        self.on_binary(h, b, now)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reject_truncated_nested_oversized_and_overfull() {
        for b in [
            &[9, 1, 7][..],
            &[9, 1, 7, 2, 6],
            &[9, 1, 7, 1, 9],
            &[9, 1, 7, 0],
            &[9, 1, 7, 1, 7, 1, 7, 1, 7, 1, 7],
            &[9, 1, 7, 6, 1, 2, 0, 0, 1, 65],
            &[9; 97],
        ] {
            assert!(split(b).is_none());
        }
    }
    #[test]
    fn one_message_preserves_order_and_physical_counters() {
        let mut hub = Hub::new(1);
        let h = hub.accept("test", 0).unwrap().0;
        hub.on_uplink(h, &[1, 3, 0, 0, 0, 1, 65], 0);
        let b = [9, 5, 2, 0, 0, 1, 66, 2, 7, 1];
        hub.on_uplink(h, &b, 2500);
        assert_eq!(hub.stats.frames_in, 2);
        assert_eq!(hub.stats.bytes_in, 17);
        assert_eq!(hub.conn(h).unwrap().info.last(), Some(&66));
        hub.on_uplink(h, &[9, 5, 2, 0, 0, 1, 67, 1, 9], 5000);
        assert_eq!(hub.conn(h).unwrap().info.last(), Some(&66));
    }
}
