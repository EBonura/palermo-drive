// Pavement patches sample a 50 m value-noise lattice at seven times world
// coordinates. Adjacent columns share the same corners for about eight
// samples. Preserve the original interpolation order at the 0.8 threshold.
export const PAVEMENT_STEP = 0.9;
const smooth = t => t * t * (3 - 2 * t);
const rowCoord = gz => (gz * PAVEMENT_STEP * 7 - 260) / 50;

export function pavementScan(z0, z1, hash3) {
  const first = Math.ceil(z0 / PAVEMENT_STEP);
  const base = Math.floor(rowCoord(first));
  const capacity = Math.ceil((z1 - z0) / PAVEMENT_STEP) + 2;
  const rows = new Int32Array(capacity);
  const weight = new Float64Array(capacity);
  const ends = new Int32Array(capacity);
  let bands = 0;
  for (let gz = first; gz * PAVEMENT_STEP < z1; gz++) {
    const fz = rowCoord(gz), iz = Math.floor(fz);
    weight[gz - first] = smooth(fz - iz);
    bands = iz - base + 1;
    ends[bands - 1] = gz - first + 1;
  }
  const left = new Float64Array(bands + 1), right = new Float64Array(bands + 1);
  let previous = NaN;
  function column(gx) {
    const fx = (gx * PAVEMENT_STEP * 7 + 800) / 50, ix = Math.floor(fx);
    if (ix !== previous) {
      if (ix === previous + 1) left.set(right);
      else for (let i = 0; i <= bands; i++) left[i] = hash3(ix * 1.31, (base + i) * 2.17, 9.9);
      for (let i = 0; i <= bands; i++) right[i] = hash3((ix + 1) * 1.31, (base + i) * 2.17, 9.9);
      previous = ix;
    }
    const u = smooth(fx - ix), inv = 1 - u;
    let a = left[0] * inv + right[0] * u, start = 0, n = 0;
    for (let i = 0; i < bands; i++) {
      const b = left[i + 1] * inv + right[i + 1] * u, end = ends[i];
      // A convex blend stays between its endpoints. Allow rounding at the cutoff.
      if (a >= 0.8 - 1e-12 || b >= 0.8 - 1e-12) {
        for (let j = start; j < end; j++) {
          const v = weight[j];
          if (a * (1 - v) + b * v >= 0.8) rows[n++] = first + j;
        }
      }
      a = b;
      start = end;
    }
    return n;
  }
  return { rows, column };
}
