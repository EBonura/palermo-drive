// The same gap awards both passenger tips and free-roam Style. Each axis
// alone is a lower bound. Keep the exact radial test at both pay thresholds.
export function closeCall(traffic, car) {
  const agents = traffic?.agents?.();
  if (!agents) return false;
  const x = car.x, z = car.z;
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i], r = a.r || 1.2, dx = a.x - x;
    if (Math.abs(dx) - r >= 1.2) continue;
    const dz = a.z - z;
    if (Math.abs(dz) - r >= 1.2) continue;
    const gap = Math.hypot(dx, dz) - r;
    if (gap > 0.55 && gap < 1.2) return true;
  }
  return false;
}
