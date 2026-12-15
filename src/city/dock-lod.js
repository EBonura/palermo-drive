// The floating dry dock is tagged building=industrial. Use the axes and
// dimensions of the OSM outline in lmc-port.js, at the same waterline,
// independent of the terrain grid under the basin.
import * as THREE from 'three';
export const DOCK_ID = 'w1349488887';
const x = 1140.50344, z = -1334.57273, ux = -.28111652, uz = -.95967364;
const half = 58.77856, width = 15.31843;

// Only these two cells in far.bin belong to the dry dock. Don't replace
// the lighthouse buildings on the mole if a later bake adds them.
export function isDockBox(cols, b) {
  const matches = (i, x, z, depth) => cols.x[i] === x && cols.z[i] === z &&
    cols.w[i] === 1 && cols.d[i] === depth && cols.q[i] === 5 && cols.m[i] === 15;
  return cols.cell === 20 && matches(b, 6, 5, 5) && matches(b + 1, 7, 7, 4);
}

let quads;
export function dockFaces() {
  if (quads) return quads;
  quads = [];
  const point = (a, b, h) => [x + a*ux - b*uz, h, z + a*uz + b*ux];
  function box(a, b, l, r, low, top, paint) {
    const colour = new THREE.Color(paint).toArray();
    const p = [point(a,l,low), point(a,r,low), point(b,r,low), point(b,l,low)];
    const q = p.map(([X,,Z]) => [X,top,Z]);
    quads.push({ points: q, normal: [0,1,0], colour });
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4, dx = p[j][0] - p[i][0], dz = p[j][2] - p[i][2], len = Math.hypot(dx,dz);
      quads.push({ points: [p[i],p[j],q[j],q[i]], normal: [-dz/len,0,dx/len], colour });
    }
  }
  box(-half, half, -width, width, -1.4, 1.1, '#864839');
  for (const a of [-width, width - 2.4]) box(-half+.5, half-.5, a, a+2.4, 1.1, 10.7, '#b5b1a7');
  for (const a of [-half*.44, half*.4]) box(a-1.2, a+1.2, -width+.2, width-.2, 10.7, 13.2, '#d4a02a');
  return quads;
}
