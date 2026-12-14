// Run via tools/online/hubbench-wasm.mjs. Includes attachment encoding, excludes socket I/O.
// Use the same input on each revision and compare the ordered outbound bytes as well as time.
use hubbench::{
    hub::{Action, Hub},
    proto::to_hex,
    sim::{state_frame, St},
};
use std::hint::black_box;
use std::time::Instant;

fn run(n: usize, parked: bool) -> (u128, usize, usize, u64) {
    let mut hub = Hub::new(1);
    let mut cars = vec![];
    for i in 0..n {
        let h = hub
            .accept(&format!("10.0.{}.{}", i / 250, i % 250), 0)
            .unwrap()
            .0;
        hub.on_binary(h, &[1, 3, 0, 0, 0, 1, b'a'], 0);
        cars.push((
            h,
            St {
                x: (i % 17) as f64 * 6.,
                z: (i / 17) as f64 * 6.,
                ..Default::default()
            },
        ));
    }
    let mut sent = 0;
    let mut saved = 0;
    let mut hash = 0u64;
    let rounds = 5000 / n;
    let mut start = Instant::now();
    for round in 0..rounds + 8 {
        if round == 8 {
            start = Instant::now();
        }
        for (i, (h, s)) in cars.iter_mut().enumerate() {
            let now = (round * n + i) as u64 * (if parked { 4000 } else { 150 }) / n as u64;
            if !parked {
                s.x += (i % 3) as f64 * 0.3 - 0.3;
            }
            let mut persisted = std::collections::HashSet::new();
            hash = hash.wrapping_mul(31).wrapping_add(now);
            for a in hub.on_binary(*h, &state_frame(s, now), now) {
                if round < 8 {
                    continue;
                }
                match a {
                    Action::Send(w, b) => {
                        sent += 1;
                        hash = hash.wrapping_mul(31).wrapping_add(w as u64);
                        for v in b {
                            hash = hash.wrapping_mul(31).wrapping_add(v as u64);
                        }
                    }
                    Action::Persist(w) => {
                        if !persisted.insert(w) {
                            continue;
                        } // same as glue::run
                        saved += 1;
                        black_box(to_hex(&hub.conn(w).unwrap().encode()));
                    }
                    Action::Close(..) => panic!("unexpected close"),
                }
            }
        }
    }
    (
        start.elapsed().as_nanos() / (rounds * n) as u128,
        sent,
        saved,
        hash,
    )
}
fn main() {
    for (n, p) in [(2, true), (12, false), (96, false), (300, false)] {
        let mut runs: Vec<_> = (0..9).map(|_| run(n, p)).collect();
        assert!(runs
            .iter()
            .all(|r| (r.1, r.2, r.3) == (runs[0].1, runs[0].2, runs[0].3)));
        runs.sort();
        let (ns, sent, saved, hash) = runs[4];
        println!("players {n} parked {p} ns {ns} sent {sent} persist {saved} checksum {hash}");
    }
}
