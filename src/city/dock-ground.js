import { MOLE_TOP, onSferracavalloMole } from './sferracavallo-mole.js';

// ---- the empty dock (water basin), game metres, read off the aerial ----
export const BASIN = [[747.5, -2695], [794.6, -2698.3], [887.2, -2402.5], [830.4, -2383], [791.7, -2500]];
const BB = [Math.min(...BASIN.map(p => p[0])) - 14, Math.min(...BASIN.map(p => p[1])) - 14, Math.max(...BASIN.map(p => p[0])) + 14, Math.max(...BASIN.map(p => p[1])) + 14];
export const WATER_HOLES = [BASIN.flat()];   // flooded basins the coastline mask paints as water (src/environment/sea.js)
export const DECK = 1.6, FLOOR = -7, DECK_W = 6, BLEND = 8;
export function dockCarve(x, z, y) {
  if (onSferracavalloMole(x, z)) return MOLE_TOP;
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

// The dock is convex. Within its wall the shortest perpendicular to the
// five supporting lines gives the exact shore distance.
const planes=BASIN.map(([x,z],i)=>{
  const [u,v]=BASIN[(i+1)%BASIN.length],len=Math.hypot(u-x,v-z);
  return {x,z,nx:(z-v)/len,nz:(u-x)/len};
});

// Only the uploaded water texture. Gameplay keeps the original shore field.
// Extend the tide beneath the concrete by a fraction of one texel so that
// bilinear filtering at the corners cannot reveal the bed through the seam.
export function dockTide(data,n,x0,z0,step,encode) {
  if(x0>BB[2] || z0>BB[3] || x0+n*step<BB[0] || z0+n*step<BB[1]) return;
  const i0=Math.max(0,Math.floor((BB[0]-x0)/step)),i1=Math.min(n,Math.ceil((BB[2]-x0)/step));
  const j0=Math.max(0,Math.floor((BB[1]-z0)/step)),j1=Math.min(n,Math.ceil((BB[3]-z0)/step));
  for(let j=j0;j<j1;j++){
    const z=z0+(j+.5)*step;
    for(let i=i0;i<i1;i++){
      const x=x0+(i+.5)*step;
      let d=Infinity;
      for(let k=0;k<planes.length;k++){
        const p=planes[k];
        d=Math.min(d,(x-p.x)*p.nx+(z-p.z)*p.nz);
        if(d < -4.5) break;
      }
      if(d>=-4.5 && d<=5) data[j*n+i]=encode(d+1.65);
    }
  }
}
