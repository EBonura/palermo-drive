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
