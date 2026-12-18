// Regenerate with node tools/online/bake-blocks.mjs. Unknown/open data never
// suppresses a pose. These are cadence hints, not authoritative line of sight.
const GRID: &[u8] = include_bytes!("blocks.bin");
fn solid(x: f32, z: f32) -> bool {
    let (x, z) = ((x * 0.25).floor() as i32, (z * 0.25).floor() as i32);
    let (a, b) = ((x >> 5) + 128, (z >> 5) + 128);
    if !(0..256).contains(&a) || !(0..256).contains(&b) {
        return false;
    }
    let k = ((a + b * 256) * 2) as usize;
    let id = u16::from_le_bytes([GRID[k], GRID[k + 1]]) as usize;
    if id == 0 {
        return false;
    }
    let i = ((x & 31) + 32 * (z & 31)) as usize;
    GRID[131072 + (id - 1) * 128 + (i >> 3)] & (1 << (i & 7)) != 0
}

// Require two cross-sections of building cover across a 24 m corridor.
// Keep clear of both players, leaving a margin for cameras and corners.
pub fn screened((x, z): (f32, f32), (u, v): (f32, f32), d: f32) -> bool {
    let (dx, dz) = ((u - x) / d, (v - z) / d);
    let mut t = 32.;
    let mut previous = false;
    while t < d - 32. {
        let (a, b) = (x + dx * t, z + dz * t);
        let blocked = solid(a, b)
            && [-12., -6., 6., 12.]
                .iter()
                .all(|s| solid(a - dz * s, b + dx * s));
        if blocked && previous {
            return true;
        }
        previous = blocked;
        t += 8.;
    }
    false
}
