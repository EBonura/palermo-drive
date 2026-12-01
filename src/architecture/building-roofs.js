/** Select and fit a hipped ridge to an eligible building footprint. */
export function buildingRoof(points, holeCount, area, height, style, pitchMultiplier, random, profile) {
  const n = points.length;
  if (!(style.pitch > 0) || holeCount || !(area < profile.maxArea) || n > profile.maxCorners) return null;
  for (let i = 0; i < n; i++) {
    const p = points[i], q = points[(i + 1) % n], s = points[(i + 2) % n];
    if ((q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]) < -profile.convexTolerance) return null;
  }
  const [low, high] = profile.heightCutoffs;
  const probability = profile.probabilities[height < low ? 0 : height < high ? 1 : 2];
  const threshold = Math.min(profile.probabilityCap, probability * (style.church ? profile.churchMultiplier : 1) *
    (pitchMultiplier ?? 1));
  if (!(random() < threshold)) return null;

  let length = 0, ax = 1, az = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i], q = points[(i + 1) % n], edge = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (edge > length) { length = edge; ax = (q[0] - p[0]) / edge; az = (q[1] - p[1]) / edge; }
  }
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const p of points) {
    const u = p[0] * ax + p[1] * az, v = -p[0] * az + p[1] * ax;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const hw = (v1 - v0) / 2, rise = Math.min(hw * profile.risePerRun, profile.maxRise);
  if (rise < profile.minRise) return null;
  const mid = (u0 + u1) / 2, half = Math.max(0, (u1 - u0) / 2 - hw);
  return { rise, ax, az, ua: mid - half, ub: mid + half, vm: (v0 + v1) / 2 };
}
