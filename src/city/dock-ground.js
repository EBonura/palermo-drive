// ---- the empty dock (water basin), game metres, read off the aerial ----
export const BASIN = [[747.5, -2695], [794.6, -2698.3], [887.2, -2402.5], [830.4, -2383], [791.7, -2500]];
const BB = [Math.min(...BASIN.map(p => p[0])) - 14, Math.min(...BASIN.map(p => p[1])) - 14, Math.max(...BASIN.map(p => p[0])) + 14, Math.max(...BASIN.map(p => p[1])) + 14];
export const WATER_HOLES = [BASIN.flat()];   // flooded basins the coastline mask paints as water (src/environment/sea.js)
export const DECK = 1.6, FLOOR = -7, DECK_W = 6, BLEND = 8;
export function dockCarve(x, z, y) {
  if (x < BB[0] || x > BB[2] || z < BB[1] || z > BB[3]) return y;
  const dist = signedDistance(x,z);
  if (dist < 0) return dist > -2 ? FLOOR * (-dist / 2) + DECK * (1 + dist / 2) : FLOOR;
  if (dist < DECK_W) return DECK;
  if (dist < DECK_W + BLEND) { const t = (dist - DECK_W) / BLEND, s = t * t * (3 - 2 * t); return DECK * (1 - s) + y * s; }
  return y;
}

// Dredge the rendered grid only. Interpolation between dry and submerged
// vertices used to poke through the lining, especially on diagonal edges.
export function dredgeDock(pos,n,step,x0,z0) {
  if(x0!==500 || (z0!==-3000 && z0!==-2500)) return;
  const lo=Math.max(0,Math.ceil((BB[0]-x0)/step)),hi=Math.min(n-1,Math.floor((BB[2]-x0)/step));
  const start=Math.max(0,Math.ceil((BB[1]-z0)/step)),end=Math.min(n-1,Math.floor((BB[3]-z0)/step));
  if(lo>hi || start>end) return;
  for(let j=start;j<=end;j++) for(let i=lo;i<=hi;i++){
    const k=(j*n+i)*3;
    if(pos[k+1]<=FLOOR) continue;
    const x=pos[k],z=pos[k+2];
    if(signedDistance(x,z)<step*.3 || BASIN.some(([u,v])=>(u-x)**2+(v-z)**2 < .64*step*step)) pos[k+1]=FLOOR;
  }
}
function signedDistance(x,z) {
  let inside = false, best = 1e9;
  for (let i = 0, j = BASIN.length - 1; i < BASIN.length; j = i, i++) {
    const [xi, zi] = BASIN[i], [xj, zj] = BASIN[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    const dx = xj - xi, dz = zj - zi, t = Math.max(0, Math.min(1, ((x - xi) * dx + (z - zi) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - xi - dx * t, z - zi - dz * t);
    if (d < best) best = d;
  }
  return inside ? -best : best;
}
