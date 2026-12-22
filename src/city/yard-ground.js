// What the open ground between the buildings is, as measured on the aerial photo (tools/yard_ground.py, tile field yg): one hex digit per 5 m vertex, bits 0-1 the green share and bits 2-3 the hard
// (tarmac, slabs) share in thirds, the rest bare earth. Shared by the terrain (its pool task and the main-thread fallback) and the planting (src/props/props.js). No THREE and no game state here.
const N = 101, STEP = 5;
export function decodeYards(s) {
  if (typeof s !== 'string' || s.length !== N * N) return null;
  const a = new Uint8Array(N * N);
  for (let i = 0; i < a.length; i++) { const c = s.charCodeAt(i); a[i] = c < 58 ? c - 48 : c - 87; }
  return a;
}
const out = { green: 0, hard: 0 };   // shared: read it before the next call
export function yardAt(a, x0, z0, x, z) {
  const fx = Math.max(0, Math.min(N - 1.001, (x - x0) / STEP)), fz = Math.max(0, Math.min(N - 1.001, (z - z0) / STEP)), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, q = j * N + i;
  const w0 = (1 - tx) * (1 - tz), w1 = tx * (1 - tz), w2 = (1 - tx) * tz, w3 = tx * tz, a0 = a[q], a1 = a[q + 1], a2 = a[q + N], a3 = a[q + N + 1];
  out.green = ((a0 & 3) * w0 + (a1 & 3) * w1 + (a2 & 3) * w2 + (a3 & 3) * w3) / 3;
  out.hard = ((a0 >> 2) * w0 + (a1 >> 2) * w1 + (a2 >> 2) * w2 + (a3 >> 2) * w3) / 3;
  return out;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The yard weight of a terrain vertex (see aYard in src/city/world.js: up to 1 bare earth, 1 to 2 tarmac) from the guessed one w and the measured ground. Hard ground counts far from any wall as well
// (depots, car parks), where the guess had only the soil of the country; flat: 1 on level ground, 0 on a slope.
export const yardWeight = (w, m, flat) => {
  const h = smooth(0.3, 0.62, m.hard), k = Math.max(w * (1 - m.green), h * flat);
  return Math.min(1, k) * (1 + h);
};
export const gardenShare = m => smooth(0.2, 0.75, m.green);
