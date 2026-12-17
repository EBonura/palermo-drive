import { launchBeachDebris, tickBeachDebris, detachBeachDebris } from './beach-debris.js';
// Parts stay in their original batches. Only a hit allocates animation data.
// Landmarks use triangle ranges (the weld keeps index order), work sites use
// vertex ranges in reusable, non-interleaved buffers.
import { setCrest } from './clearance.js';

const loose = f => f.height !== undefined || f.kind === 'cabin' || f.kind === 'parasol' || f.kind === 'lounger';
const falling = new Set();
export function breakable(kind, y, thr) {
  return { kind, y, thr, ranges: [], edges: [], gone: false };
}

export function edge(f, x, z, X, Z, h) {
  const s = [x,z,X,Z];
  setCrest(s, f.y + h, f.y + h);
  s.fn = f;
  f.edges.push(s);
  return s;
}

function capture({geometry, start, count, indexed}) {
  const attr = geometry.attributes.position;
  const ids = indexed ? [...new Set(geometry.partIndex.subarray(start, start+count))] : null;
  const n = ids ? ids.length : count;
  const original = new Float32Array(n*3);
  let lo = Infinity, hi = -1;
  for (let i=0; i<n; i++) {
    const j = ids ? ids[i] : start+i;
    lo = Math.min(lo,j); hi = Math.max(hi,j);
    original.set(attr.array.subarray(j*3,j*3+3),i*3);
  }
  return { attr, original, ids, start, lo, hi };
}

function pose(f,t) {
  // Boards topple about their feet.
  const cone=f.kind==='cone';
  const angle = t*Math.PI*(cone?2.5:.5), co = Math.cos(angle), si = Math.sin(angle);
  for (const {attr, original:p, ids, start, lo, hi} of f.motion) {
    for (let i=0; i<p.length; i+=3) {
      const x=p[i], y=p[i+1]-f.y, z=p[i+2];
      const depth = (x-f.x)*f.dx + (z-f.z)*f.dz;
      const push = si*y+(co-1)*depth+t*(cone?2.8:.38);
      const height = co*y-si*depth+(cone ? .18*t+4*t*(1-t)*1.45 : t*.24);
      attr.setXYZ(ids ? ids[i/3] : start+i/3, x+push*f.dx, f.y+height, z+push*f.dz);
    }
    if (hi>=lo) { attr.addUpdateRange(lo*3,(hi-lo+1)*3); attr.needsUpdate=true; }
  }
}

export function strike(f, car, nx, nz, speed) {
  f.gone = true;
  // Never splice a grid cell inside its own query.
  for (const s of f.edges) { s.o=s.slice(); s.fill(1e7); }
  const v=Math.hypot(car.vx,car.vz)||1;
  f.dx=car.vx/v; f.dz=car.vz/v;
  if (f.kind === 'works' || f.kind === 'exit') {
    // Hinge about the board's long edge even when sideswiped.
    const [x,z,X,Z]=f.edges[0].o;
    const length=Math.hypot(X-x,Z-z)||1;
    const side=(Z-z)*f.dx-(X-x)*f.dz < 0 ? -1 : 1;
    f.dx=(Z-z)*side/length;
    f.dz=(x-X)*side/length;
  }
  f.elapsed=0;
  if (loose(f)) launchBeachDebris(f,v);
  else {
    f.motion=f.ranges.map(capture);
    falling.add(f);
  }
  const drag = speed*(f.kind==='cabin' ? .065 : f.kind==='cone' || loose(f) ? .005 : .045);
  car.vx+=nx*drag; car.vz+=nz*drag;
  if (car.vf!==undefined) car.vf=car.vx*Math.sin(car.th)+car.vz*Math.cos(car.th);
}
export function settle(f) {
  falling.delete(f);
  f.motion=f.ranges.map(capture);
  pose(f,1);
  f.motion=null;
}
export function detach(f) {
  if(loose(f))return detachBeachDebris(f);
  falling.delete(f);
  f.motion=null;
}
export function tickBreakables(dt) {
  tickBeachDebris(dt);
  for (const f of falling) {
    const t=Math.min(1,(f.elapsed+=dt)/(f.kind==='cone' ? .68 : .28));
    pose(f, t*(2-t));
    if (t===1) detach(f);
  }
}
