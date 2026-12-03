export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(min, max, value) {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Wrap an angle in radians to the symmetric [-PI, PI] interval. */
export function wrapPi(angle) {
  let a = angle;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/** Euclidean 2D norm avoiding Math.hypot boxing overhead in tight loops. */
export function hyp2(a, b) {
  return Math.sqrt(a * a + b * b);
}

/** Euclidean distance from a 2D point to a finite segment. */
export function distanceToSegment(x, z, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, length2 = dx * dx + dz * dz;
  const along = length2 > 0 ? ((x - x0) * dx + (z - z0) * dz) / length2 : 0;
  const t = along < 0 ? 0 : along > 1 ? 1 : along;
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
}
