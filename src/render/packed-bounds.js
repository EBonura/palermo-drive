// Nonempty packed xyz positions. Shared between the terrain worker and
// the main thread so the box, centre and radius use identical arithmetic.
export function packedBounds(a, out = {}) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], y = a[i+1], z = a[i+2];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  let r2 = 0;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i] - cx, y = a[i+1] - cy, z = a[i+2] - cz;
    r2 = Math.max(r2, x*x + y*y + z*z);
  }
  out.x0 = x0; out.y0 = y0; out.z0 = z0;
  out.x1 = x1; out.y1 = y1; out.z1 = z1;
  out.radius = Math.sqrt(r2);
  return out;
}
