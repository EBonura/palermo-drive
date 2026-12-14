// Where the roads run between the stalls of the three markets (src/streetlife/markets-data.js): the stalls are walls to a lapa that goes slowly and wreckage (and police) to one
// that does not, and the crowd fills the lane, so a route keeps out of them. A metre between the stalls counts as MARKET_K metres of open road: the guide's planner
// (src/guide/nav-graph.js, while the stalls are up) and the baked mission routes (assets/missions/snap-places.mjs) go round a market and enter it only where the place is inside.
// This is the stalls' own geometry, not a list of street names, so it follows the stalls when tools/make_markets.py lays them out again. No imports from the game: the bake runs it in node.
import { MARKETS } from '../streetlife/markets-data.js';

export const MARKET_K = 24;
const REACH = 4.5, HALF = 2, CELL = 16;   // a stall within REACH m of a road's line stands on it, and takes HALF m of it either way
let grid = null;
function cells() {
  if (grid) return grid; grid = new Map();
  for (const M of MARKETS) for (const s of M.s) { const k = Math.floor(s[0] / CELL) * 100003 + Math.floor(s[1] / CELL); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(s[0], s[1]); }
  return grid;
}
const nearMarket = (x, z, pad) => { for (const M of MARKETS) { const r = M.r + pad, dx = x - M.cx, dz = z - M.cz; if (dx * dx + dz * dz < r * r) return true; } return false; };

// Keep oversized street props clear of the same stall positions as the guide.
export function nearStall(x,z,r) {
  if (!nearMarket(x,z,r)) return false;
  const g = cells();
  for (let i=Math.floor((x-r)/CELL); i<=Math.floor((x+r)/CELL); i++)
    for (let j=Math.floor((z-r)/CELL); j<=Math.floor((z+r)/CELL); j++) {
      const a = g.get(i*100003+j);
      if (!a) continue;
      for (let k=0; k<a.length; k+=2)
        if ((a[k]-x)**2+(a[k+1]-z)**2 < r*r) return true;
    }
  return false;
}

// metres of the straight stretch (ax, az) to (bx, bz) that have a stall beside them
export function stallLen(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (!L || !nearMarket((ax + bx) / 2, (az + bz) / 2, L / 2 + REACH)) return 0;
  const g = cells(), iv = [];
  for (let cx = Math.floor((Math.min(ax, bx) - REACH) / CELL); cx <= Math.floor((Math.max(ax, bx) + REACH) / CELL); cx++)
    for (let cz = Math.floor((Math.min(az, bz) - REACH) / CELL); cz <= Math.floor((Math.max(az, bz) + REACH) / CELL); cz++) {
      const a = g.get(cx * 100003 + cz); if (!a) continue;
      for (let i = 0; i < a.length; i += 2) {
        const t = ((a[i] - ax) * dx + (a[i + 1] - az) * dz) / L, u = Math.max(0, Math.min(L, t)), d = Math.hypot(a[i] - ax - dx / L * u, a[i + 1] - az - dz / L * u);
        if (d < REACH && t > -HALF && t < L + HALF) iv.push([Math.max(0, t - HALF), Math.min(L, t + HALF)]);
      }
    }
  if (!iv.length) return 0;
  iv.sort((p, q) => p[0] - q[0]);
  let sum = 0, hi = -1;
  for (const [a, b] of iv) { if (b <= hi) continue; sum += b - Math.max(a, hi); hi = b; }
  return sum;
}
