// Scalea's garden trees spill over the compound walls. The raised-pavement
// mask misses these private plots. Work inward from mapped walls only,
// leaving gaps for gates and intersections. Reuse the villa tree batches.
const STREET = 'Via Principe di Scalea';

export function* scaleaGardens(S, nearRoad, random, budget, plant) {
  if (!S.roads.some(r => r.n === STREET)) return;
  let count = 0;
  // Use original CTR spans. The styled walls in S.fences are broken
  // into short sections and often have a hedge material instead of 'w'.
  // The placement callback still checks the final walls for clearance.
  for (const wall of S.fenceIn) {
    if (budget.over()) yield;
    if (wall.k !== 'w') continue;
    const p = wall.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const x = p[i], z = p[i + 1], dx = p[i + 2] - x, dz = p[i + 3] - z;
      const len = Math.hypot(dx, dz);
      if (len < 10) continue;
      const mx = x + dx / 2, mz = z + dz / 2;
      const r = nearRoad(mx, mz, 11, road => road.n === STREET);
      if (!r || r.road.n !== STREET || r.d < 5 || Math.abs(dx * r.tx + dz * r.tz) < len * 0.96) continue;
      const side = (mz - r.pz) * dx > (mx - r.px) * dz ? 1 : -1;
      const nx = -side * dz / len, nz = side * dx / len;
      for (let d = random(3, 6); d < len - 2; d += random(6, 9)) {
        const inset = random(1.4, 2.5);
        const px = x + dx * d / len + nx * inset, pz = z + dz * d / len + nz * inset;
        const roll = random(0, 1);
        // Mapillary 512560016448034, southbound. A tall unbroken dark
        // canopy over the iron railings to the right. On the opposite
        // side a few slender palms rise above rounded garden crowns.
        const kind = nx < 0 ? (roll < .78 ? 'holm' : 'plane')
          : roll < .16 ? 'palm_fan_a' : roll < .58 ? 'holm' : 'tree';
        const size = kind === 'holm' ? (nx < 0 ? 1.42 : 1.07)
          : kind === 'plane' ? 1.13 : kind === 'tree' ? 1.4 : 1.12;
        if (plant(px, pz, kind, size) && ++count >= 64) return;
      }
    }
  }
}
