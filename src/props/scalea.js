// Scalea's garden trees spill over the compound walls. The raised-pavement
// mask misses these private plots. Work inward from mapped walls only,
// leaving gaps for gates and intersections. Reuse the villa tree batches.
const STREET = 'Via Principe di Scalea';

export function* scaleaGardens(S, nearRoad, random, budget, plant) {
  if (!S.roads.some(r => r.n === STREET)) return;
  let count = 0;
  for (const wall of S.fences) {
    if (budget.over()) yield;
    if (wall.k !== 'w') continue;
    const p = wall.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const x = p[i], z = p[i + 1], dx = p[i + 2] - x, dz = p[i + 3] - z;
      const len = Math.hypot(dx, dz);
      if (len < 10) continue;
      const mx = x + dx / 2, mz = z + dz / 2;
      const r = nearRoad(mx, mz, 11);
      if (!r || r.road.n !== STREET || r.d < 5 || Math.abs(dx * r.tx + dz * r.tz) < len * 0.96) continue;
      const side = (mz - r.pz) * dx > (mx - r.px) * dz ? 1 : -1;
      const nx = -side * dz / len, nz = side * dx / len;
      for (let d = random(3, 6); d < len - 2; d += random(6, 9)) {
        const inset = random(1.7, 3.3);
        const px = x + dx * d / len + nx * inset, pz = z + dz * d / len + nz * inset;
        const roll = random(0, 1);
        // Taller broad crowns to the southwest, fan palms among citrus opposite.
        const kind = nx < 0 ? (roll < 0.55 ? 'ficus' : 'tree')
          : roll < 0.25 ? 'palm_fan_a' : roll < 0.6 ? 'orange' : 'tree';
        const size = kind === 'ficus' ? 0.93 : kind === 'palm_fan_a' ? 1 : 1.33;
        if (plant(px, pz, kind, size) && ++count >= 64) return;
      }
    }
  }
}
