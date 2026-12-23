// Math.hypot without its cost: V8 calls out to a built-in that takes about 190 ns and boxes every number. The same sum in the same order (scaled by the largest, Kahan's
// compensation), so the same bits; tools/build/build.mjs puts it wherever a bundle says Math.hypot. Two and three arguments are done here, everything else, and anything
// that is not finite, is left to the engine. Test: tools/build/hypot.test.mjs
const { hypot } = Math;
export function pdHypot(a, b, c) {
  const count = arguments.length;
  if (count === 2) {
    const x = Math.abs(a), y = Math.abs(b), m = x > y ? x : y;
    if (!(m > 0 && m < Infinity && x <= m)) return hypot(a, b);
    const p = x / m, q = y / m, s = p * p, t = q * q;
    return Math.sqrt(s + t) * m;
  }
  if (count === 3) {
    const x = Math.abs(a), y = Math.abs(b), z = Math.abs(c), m = x > y ? (x > z ? x : z) : y > z ? y : z;
    if (!(m > 0 && m < Infinity && x <= m && y <= m)) return hypot(a, b, c);
    const p = x / m, q = y / m, r = z / m, s = p * p, t = q * q, u = s + t;
    return Math.sqrt(u + (r * r - (u - s - t))) * m;
  }
  return hypot(...arguments);
}
