// The people in the traffic's cars, at no draw call: head and shoulders of a driver and up to three passengers, the backs of the seats and a dark floor at the foot of
// the windows, about a hundred triangles baked into the car's one shell (src/vehicles/parametric-vehicles.js; a family asks with "occupants": true in its
// `surface` block). The traffic's glass is opaque and stays so. What makes it read as see-through is in the vertex shader (src/vehicles/surface.js surfTraffic):
// a pane (class SURF.pane) is drawn one metre deeper than it is, so what sits in the cabin wins the depth test in front of it and the rest of the pane is the dark
// behind the people; the far side of the car is culled as ever and nothing blends. Who is aboard is a hash of the instance's colour in the same shader: the driver
// always, each passenger in some cars (their triangles collapse in the others), and it shifts the colours of hair and clothes. So every car of a family is still
// one geometry and one draw, with no new attribute and nothing a frame.
import * as THREE from 'three';
import { SURF } from './surface.js';

// colours as they show behind the tinted glass (about half of what they would be in the sun)
const SKIN = '#a67c62', HAIR = '#2a211c', CLOTH = '#6b6a66', SEAT = '#24262b', FLOOR = '#15171b';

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

// Adds the group 'occupants' to a car's root. o: { eye: [x, y, z] the driver's eyes, halfWidth: inside the doors, yFoot: just under the foot of the glass,
// z0, z1: the cabin from the tailgate to the scuttle }. Each mesh says its class and how far the instance's hash recolours it in userData (surf, vary).
export function addOccupants(root, o) {
  const G = new THREE.Group(); G.name = 'occupants';
  const mats = new Map(), mat = c => { let m = mats.get(c); if (!m) mats.set(c, m = new THREE.MeshBasicMaterial({ color: c })); return m; };
  const put = (geometry, colour, surf, vary = 0) => { const m = new THREE.Mesh(geometry, mat(colour)); m.name = 'occupant'; m.userData.surf = surf; m.userData.vary = vary; G.add(m); };
  const [ex, ey, ez] = o.eye, y0 = o.yFoot, hw = o.halfWidth, zBench = Math.max(o.z0 + 0.3, ez - 1.0);
  put(faces([[[-hw, y0, o.z0], [hw, y0, o.z0], [hw, y0, o.z1], [-hw, y0, o.z1]]], [0, y0 - 1, 0]), FLOOR, SURF.occ);                         // the dark at the foot of the windows
  for (const s of [1, -1]) put(block(s * ex, y0, ey - 0.1, 0.21, ez - 0.33, ez - 0.23, 0.17, ez - 0.4, ez - 0.31), SEAT, SURF.occ);           // the front seats' backs
  put(block(0, y0, ey - 0.2, hw - 0.06, zBench - 0.12, zBench, hw - 0.06, zBench - 0.2, zBench - 0.1, 'fbt'), SEAT, SURF.occ);               // the bench's
  const person = (x, y, z, cls) => {   // y: the top of the head
    put(block(x, y0, y - 0.25, 0.22, z - 0.16, z + 0.02, 0.17, z - 0.14, z + 0.0), CLOTH, cls, 1);                                            // shoulders
    put(block(x, y - 0.25, y, 0.095, z - 0.11, z + 0.09, 0.095, z - 0.11, z + 0.09, 'flr'), SKIN, cls, 0.3);                                 // the face and the ears
    put(block(x, y - 0.25, y, 0.1, z - 0.115, z + 0.09, 0.1, z - 0.115, z + 0.09, 'bt'), HAIR, cls, 0.9);                                     // the hair
  };
  person(ex, ey + 0.08, ez, SURF.occ);                 // the driver, in every car
  person(-ex, ey + 0.06, ez - 0.02, SURF.occ + 1);     // beside them, in some
  person(-ex * 1.05, ey + 0.0, zBench + 0.2, SURF.occ + 2);   // and behind
  person(ex * 1.05, ey - 0.03, zBench + 0.2, SURF.occ + 3);
  root.add(G);
  return { dispose() { for (const m of mats.values()) m.dispose(); } };
}
