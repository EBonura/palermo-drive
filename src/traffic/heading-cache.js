// Drivers, contact circles and rendering all need identical directions.
// Slots can be reused or swapped by culling, so always validate the angle.
export function headingCache() {
  const a = { reserve, set, sin: null, cos: null };
  let h = new Float64Array(0);
  function reserve(n) {
    if (n <= h.length) return;
    h = new Float64Array(n * 2).fill(NaN);
    a.sin = new Float64Array(h.length);
    a.cos = new Float64Array(h.length);
  }
  function set(i, angle) {
    if (Object.is(h[i], angle) && angle === angle) return;
    h[i] = angle;
    a.sin[i] = Math.sin(angle);
    a.cos[i] = Math.cos(angle);
  }
  return a;
}
