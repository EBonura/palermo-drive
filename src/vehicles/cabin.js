// What shows through the glass of the traffic's cars, at no draw call: the backs of the seats and a dark floor at the foot of the windows, 30 triangles baked into
// the car's one shell (src/vehicles/parametric-vehicles.js; a family asks with "occupants": true in its `surface` block). The traffic's glass is opaque and stays so.
// What makes it read as see-through is in the vertex shader (src/vehicles/surface.js surfTraffic): a pane (class SURF.pane) is drawn PANE_DEPTH deeper than it is,
// so what sits in the cabin wins the depth test in front of it and the rest of the pane is the dark behind; the far side of the car is culled as ever and nothing blends.
// NOBODY IS MODELLED HERE, and nobody ever is: the people of this game are 2D sprites. Who sits in these seats is the crowd's own sprites (src/pedestrians.js
// occupant), written by the traffic where it writes the car's matrix (src/traffic.js writeInstances) at the `seats` this file hands back.
import * as THREE from 'three';
import { SURF } from './surface.js';

// colours as they show behind the tinted glass (about half of what they would be in the sun)
const SEAT = '#24262b', FLOOR = '#15171b';

// quads -> one non-indexed geometry (the bake gives it flat normals); every quad is wound to face away from `c`
function faces(quads, c) {
  const p = [];
  for (let q of quads) {
    const [a, b, d] = q, nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    if (nx * (a[0] - c[0]) + ny * (a[1] - c[1]) + nz * (a[2] - c[2]) < 0) q = [q[0], q[3], q[2], q[1]];
    p.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
// a block from a rectangle at y0 (half width w0, z from za0 to zb0) to one at y1; which: the faces wanted of 'f' front, 'b' back, 'l', 'r', 't' top
function block(x, y0, y1, w0, za0, zb0, w1 = w0, za1 = za0, zb1 = zb0, which = 'fblrt') {
  const A = [[x - w0, y0, za0], [x + w0, y0, za0], [x + w0, y0, zb0], [x - w0, y0, zb0]], B = [[x - w1, y1, za1], [x + w1, y1, za1], [x + w1, y1, zb1], [x - w1, y1, zb1]];
  const all = { b: [A[0], A[1], B[1], B[0]], l: [A[1], A[2], B[2], B[1]], f: [A[2], A[3], B[3], B[2]], r: [A[3], A[0], B[0], B[3]], t: B };
  return faces([...which].map(k => all[k]), [x, (y0 + y1) / 2, (za0 + zb0 + za1 + zb1) / 4]);
}

// Adds the group 'cabin' to a car's root. o: { eye: [x, y, z] the driver's eyes, halfWidth: inside the doors, yFoot: just under the foot of the glass,
// z0, z1: the cabin from the tailgate to the scuttle }. Returns `seats`: where the hips of the driver, of who sits beside them and of the two behind are (the car's own
// axes), for the sprites.
const EYE_TO_HIP = 0.52;   // a seated sprite of the crowd at the size the traffic draws it (src/pedestrians.js OCC_SIZE): from the hips up to the eyes
export function addCabin(root, o) {
  const G = new THREE.Group(); G.name = 'cabin';
  const mats = new Map(), mat = c => { let m = mats.get(c); if (!m) mats.set(c, m = new THREE.MeshBasicMaterial({ color: c })); return m; };
  const put = (geometry, colour) => { const m = new THREE.Mesh(geometry, mat(colour)); m.name = 'cabin'; m.userData.surf = SURF.occ; G.add(m); };
  const [ex, ey, ez] = o.eye, y0 = o.yFoot, hw = o.halfWidth, zBench = Math.max(o.z0 + 0.3, ez - 1.0), hip = ey - EYE_TO_HIP;
  put(faces([[[-hw, y0, o.z0], [hw, y0, o.z0], [hw, y0, o.z1], [-hw, y0, o.z1]]], [0, y0 - 1, 0]), FLOOR);                         // the dark at the foot of the windows
  for (const s of [1, -1]) put(block(s * ex, y0, ey - 0.1, 0.21, ez - 0.33, ez - 0.23, 0.17, ez - 0.4, ez - 0.31), SEAT);           // the front seats' backs
  put(block(0, y0, ey - 0.2, hw - 0.06, zBench - 0.12, zBench, hw - 0.06, zBench - 0.2, zBench - 0.1, 'fbt'), SEAT);               // the bench's
  root.add(G);
  return { seats: [[ex, hip, ez], [-ex, hip - 0.02, ez - 0.02], [-ex * 1.05, hip - 0.06, zBench + 0.2], [ex * 1.05, hip - 0.08, zBench + 0.2]], dispose() { for (const m of mats.values()) m.dispose(); } };
}

// Who is aboard car `id`, written as sprites: the driver always, somebody beside them in two cars of five, one person behind in one of five. peds: src/pedestrians.js
// (occupant); seats: as addCabin returned them; A, o: the car's matrix in an instance buffer; th: its heading; fade: 1, less where the sprites thin out with distance.
export function seatPeople(peds, seats, id, A, o, th, fade) {
  const h = Math.imul(id + 1, 0x9E3779B1) >>> 0, px = A[o + 12], py = A[o + 13], pz = A[o + 14];
  for (let q = 0; q < 3; q++) {
    if (q === 1 ? (h & 255) >= 102 : q === 2 && ((h >>> 8) & 255) >= 51) continue;
    const P = seats[q === 2 ? 2 + ((h >>> 16) & 1) : q], x = P[0], y = P[1], z = P[2];
    peds.occupant((h >>> (q * 5 + 3)) + q * 7, A[o] * x + A[o + 4] * y + A[o + 8] * z + px, A[o + 1] * x + A[o + 5] * y + A[o + 9] * z + py, A[o + 2] * x + A[o + 6] * y + A[o + 10] * z + pz, th, fade);
  }
}
