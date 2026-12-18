//! Offline, fixed-cadence v3 load envelopes against the actual room, no sockets.
//! CARGO_TARGET_DIR=$(mktemp -d) cargo run --release --locked --manifest-path hubbench/Cargo.toml --bin streets
//! Measures 60s after 8s warm-up. Excludes HTTP, joins, HELLO, framing, storage,
//! other game packets and other services. Values are not live usage estimates.
//! DO request equivalents = inbound WS messages / 20 (outbound is uncharged).
//! https://developers.cloudflare.com/durable-objects/platform/pricing/
use hubbench::hub::{Action, Hub};
use hubbench::proto::{HIT_LEN, MAX_CONNS, T_STREET, T_STREET_SYNC};
use hubbench::sim::{state_frame, St};
use std::time::Instant;
const SECONDS: usize = 60;

#[derive(Debug, Clone, Copy, PartialEq)]
enum Mode {
    Base,
    Clock,
    Impact,
}
struct ResultRow {
    rx: usize,
    tx: usize,
    poses: u64,
}

fn run(n: usize, spacing: f64, period: usize, mode: Mode) -> ResultRow {
    let mut hub = Hub::new(1);
    let mut players = Vec::new();
    for i in 0..n {
        let h = hub
            .accept(&format!("10.1.{}.{}", i / 240, i % 240), 0)
            .unwrap()
            .0;
        hub.on_binary(h, &[1, 3, 0, 0, 0, 3, b'b', b'o', b't'], 0);
        players.push((
            h,
            St {
                x: (i % 20) as f64 * spacing,
                z: (i / 20) as f64 * spacing,
                ..St::default()
            },
        ));
    }
    let mut rx = 0;
    let mut tx = 0;
    let mut ingress = 0;
    let mut outbound = 0;
    let mut sync = 0;
    let mut recipients = vec![0usize; 65536];
    let mut start = Instant::now();
    let mut forwarded = 0;
    let warm = (8000 / period).max(1);
    let hz = 1000.0 / period as f64;
    for tick in 0..warm + 1000 * SECONDS / period {
        if tick == warm {
            start = Instant::now();
            forwarded = hub.stats.forwarded;
        }
        for (i, (h, pose)) in players.iter().enumerate() {
            let now = ((tick * n + i) * period / n) as u64;
            let mut b = state_frame(pose, now);
            // 10Hz and four hits in every packet intentionally exceed the
            // client's 4 batches/s budget to exercise the server limiter.
            if mode == Mode::Impact {
                b[0] = 8;
                for kind in [1, 2, 3, 6] {
                    b.extend_from_slice(&[kind, 1, 2, 3, 4, 0, 0, 0]);
                }
            } else if tick == 0 && mode == Mode::Clock {
                b[0] = 8;
            }
            let actions = hub.on_binary(*h, &b, now);
            if tick >= warm {
                rx += 1;
                ingress += b.len();
            }
            for a in actions {
                match a {
                    Action::Close(_, _, reason) => panic!("unexpected close {reason}"),
                    Action::Send(dest, f) if tick >= warm => {
                        tx += 1;
                        outbound += f.len();
                        if f[0] == T_STREET {
                            assert!(f.len() <= 3 + 4 * HIT_LEN);
                            recipients[dest as usize] += 1;
                        }
                        if f[0] == T_STREET_SYNC {
                            sync += 1;
                        }
                    }
                    _ => (),
                }
            }
        }
    }
    let elapsed = start.elapsed().as_millis();
    let poses = hub.stats.forwarded - forwarded;
    let max = *recipients.iter().max().unwrap();
    assert!(max <= 30 + 15 * SECONDS);
    assert_eq!(max > 0, mode == Mode::Impact && spacing <= 180.);
    assert_eq!(sync > 0, mode != Mode::Base);
    assert!(sync <= 3 * n);
    assert!(poses > 0);
    println!("{n},{spacing},{hz},{mode:?},{rx},{ingress},{tx},{outbound},{poses},{},{max},{sync},{:.2},{elapsed}",recipients.iter().sum::<usize>(),rx as f64/20.);
    ResultRow { rx, tx, poses }
}

fn main() {
    println!("players,spacing_m,hz,mode,in,in_B,out,out_B,poses,street_frames,max_street_per_client,sync,DO_requests,native_ms");
    for n in [10, 64, MAX_CONNS] {
        for spacing in [250., 1.] {
            // 4 s parked keepalive, 1 s moving keepalive or sustained
            // parked impacts, 100 ms upper driving cadence. Compare the
            // 4 s Base row to 1 s Impact for the parked request penalty.
            // Also exercise the new quiet 10 s sleep and 1.25 s precise
            // cruise envelopes. These are bounds, not an assumed player mix.
            for period in [10000, 4000, 1250, 1000, 100] {
                let base = run(n, spacing, period, Mode::Base);
                for mode in [Mode::Clock, Mode::Impact] {
                    let test = run(n, spacing, period, mode);
                    assert_eq!(base.rx, test.rx);
                    assert_eq!(base.poses, test.poses);
                    assert!(test.tx >= base.tx);
                }
            }
        }
    }
}
