// Shared grid for precise wall contacts and early-out clearance checks.
import { trimLists } from '../core/flat-grid.js';
export function makeIndex(buildings, pairs, inPoly) {
  const BC = 32, bgrid = new Map(), bl = [];
  const bkey = (ix, iz) => (ix + 512) * 1024 + (iz + 512);
  for (const b of buildings) {
    const outer = pairs(b.p), holes = (b.holes || []).map(pairs);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of outer) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const o = { outer, holes, x0, z0, x1, z1, h: b.h || 0, visit: 0, garden: false }; bl.push(o);
    for (let ix = Math.floor(x0 / BC); ix <= Math.floor(x1 / BC); ix++) for (let iz = Math.floor(z0 / BC); iz <= Math.floor(z1 / BC); iz++) {
      const k = bkey(ix, iz); let a = bgrid.get(k); if (!a) bgrid.set(k, a = []); a.push(o);
    }
  }
  trimLists(bgrid);
  const cellB = (x, z) => bgrid.get(bkey(Math.floor(x / BC), Math.floor(z / BC)));
  function bAt(x, z) {   // the building at (x, z), or null
    const a = cellB(x, z); if (!a) return null;
    for (const o of a) {
      if (x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
      if (inPoly(o.outer, x, z)) { let hole = false; for (const h of o.holes) if (inPoly(h, x, z)) { hole = true; break; } if (!hole) return o; }
    }
    return null;
  }
  const inB = (x, z) => bAt(x, z) !== null;
  // nearest wall edge within maxd: {d, px, pz, nx, nz} with n pointing away from the building
  // One polygon can span several grid cells. Each query is synchronous
  // and inB never calls back into this search, so a stamp suffices.
  let visit = 0;
  function search(x, z, maxd, any, homesOnly) {
    let best = null;
    const i0 = Math.floor((x - maxd) / BC), i1 = Math.floor((x + maxd) / BC), j0 = Math.floor((z - maxd) / BC), j1 = Math.floor((z + maxd) / BC);
    const stamp = ++visit;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = bgrid.get(bkey(i, j)); if (!a) continue;
      for (const o of a) {
        if (o.visit === stamp || (homesOnly && !o.garden)) continue;
        o.visit = stamp;
        if (x < o.x0 - maxd || x > o.x1 + maxd || z < o.z0 - maxd || z > o.z1 + maxd) continue;
        const ring = o.outer;
        for (let q = 0; q < ring.length; q++) {
          const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz;
          if (l2 < 0.01) continue;
          const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / l2)), px = A[0] + dx * t, pz = A[1] + dz * t;
          const ex = x - px, ez = z - pz, d = Math.sqrt(ex * ex + ez * ez);
          if (d < maxd && (!best || d < best.d)) {
            if (any) return true;
            const l = Math.sqrt(l2); let nx = dz / l, nz = -dx / l;
            if (inB(px + nx * 0.4, pz + nz * 0.4)) { nx = -nx; nz = -nz; }
            best = { d, px, pz, nx, nz };
          }
        }
      }
    }
    return best;
  }
  const nearWall = (x,z,d) => search(x,z,d,false,false);
  const wallWithin = (x,z,d) => search(x,z,d,true,false) === true;
  const nearHome = (x,z,d) => search(x,z,d,true,true) === true;
  return { bl, inB, bAt, nearWall, wallWithin, nearHome };
}

// A three metre valance needs backing across all six stripes. Check only
// at tile construction, after selecting the colour to preserve the tile RNG.
export function supportsAwning(index, buildings, skip, wall) {
  const {px,pz,nx,nz}=wall;
  let back;
  for(let i=-3;i<=3;i++){
    const x=px+i*.49*nz, z=pz-i*.49*nx;
    const owner=index.bAt(x-.08*nx,z-.08*nz);
    if(!owner || (back && back!==owner) || index.inB(x+.12*nx,z+.12*nz))return false;
    back=owner;
  }
  const b=buildings[index.bl.indexOf(back)];
  if(!b || b.yb || skip?.has(b.id))return false;
  const height=b.r!==undefined && b.g!==undefined ? b.r-b.g : b.h;
  return height>=3.2;
}
