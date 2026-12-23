// Does a straight line on the ground meet a wall? (x, z) is where it starts, (hx, hz) its unit
// heading and len its length in metres. m holds lists of segments [x0, z0, x1, z1] by square cell,
// each segment listed in every cell its box touches, as the wall grids of main.js and city/world.js
// keep them. The cells the line crosses are the only ones that can hold a wall in its way (a
// segment is also listed in the cell of the meeting point), so only those are read.
// The first 30 cm do not count: somebody standing against a wall is not behind it.
const SLACK = .01;
export function rayMeets(m, cell, x, z, hx, hz, len) {
  const ex = x + hx * len, ez = z + hz * len;
  const x0 = Math.floor((Math.min(x, ex) - SLACK) / cell), x1 = Math.floor((Math.max(x, ex) + SLACK) / cell);
  const zLo = Math.min(z, ez), zHi = Math.max(z, ez), steep = Math.abs(hx) < 1e-6;
  for (let ix = x0; ix <= x1; ix++) {
    let lo = zLo, hi = zHi;
    if (!steep) {   // the stretch of the line inside this column
      const a = z + (ix * cell - SLACK - x) / hx * hz, b = z + ((ix + 1) * cell + SLACK - x) / hx * hz;
      lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    }
    const z1 = Math.floor((hi + SLACK) / cell);
    for (let iz = Math.floor((lo - SLACK) / cell); iz <= z1; iz++) {
      const list = m.get(ix * 100003 + iz);
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const s = list[i], sx = s[0], sz = s[1], dx = s[2] - sx, dz = s[3] - sz, den = hx * dz - hz * dx;
        if (Math.abs(den) < 1e-6) continue;
        const ax = sx - x, az = sz - z, t = (ax * dz - az * dx) / den;
        if (!(t > .3 && t < len)) continue;
        const u = (ax * hz - az * hx) / den;
        if (u >= 0 && u <= 1) return true;
      }
    }
  }
  return false;
}
