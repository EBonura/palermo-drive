// node tools/tests/building-roof-kit.mjs
import assert from 'node:assert/strict';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { makeTerrace } from '../../src/buildings/roofs.js';
import { ROOF_UV } from '../../src/buildings/roof-kit.js';
import { LID } from '../../src/buildings/atlas-layers.js';

const CL = { dish: () => true, acUnit() {}, washing() {}, pots() {} };
const { terrace } = makeTerrace({ THREE, CL, LID, inPoly: () => true });
let triangles = 0, vertices = 0, trios = 0;
const found = new Set(), eps = 1e-7;
const walls = [], tanks = [];

function face(points, layer, nx, nz) {
  triangles += points.length - 2;
  vertices += points.length;
  const [a, b, c] = points;
  if (layer === LID.blank && c[1] - a[1] >= 2.4 && Math.hypot(a[0] - b[0], a[2] - b[2]) >= 2.4) {
    walls.push({ a, nx, nz });
  }
  if (layer !== LID.roof_kit) return;
  const key = Object.keys(ROOF_UV).find(k => {
    const [x, y, X, Y] = ROOF_UV[k];
    return points.every(([, , , u, v]) => u >= x - eps && u <= X + eps && v >= y - eps && v <= Y + eps);
  });
  assert.ok(key);
  found.add(key);
  assert.ok(Math.abs((b[3] - a[3]) * (c[4] - a[4]) - (c[3] - a[3]) * (b[4] - a[4])) > eps);
  const signed = (w, x, z) => w.nx * (x - w.a[0]) + w.nz * (z - w.a[2]);
  if (key === 'door') {
    assert.equal(walls.length, 4);
    const wall = walls.find(w => w.nx * nx + w.nz * nz > .999);
    assert.ok(wall);
    assert.ok(Math.abs(signed(wall, a[0], a[2]) - .02) < eps);
    for (const w of walls) for (const { a } of walls) assert.ok(signed(w, a[0], a[2]) < eps);
  }
  // The first edge of each upright hexagon starts at its +X extremity.
  if (key === 'upright' && a[1] > 2 && a[3] === ROOF_UV.upright[0]) {
    const r = Math.hypot(b[0] - a[0], b[2] - a[2]), x = a[0] - r, z = a[2];
    for (const w of walls) assert.ok(signed(w, x, z) <= -r);
    for (const t of tanks) assert.ok(Math.hypot(x - t.x, z - t.z) > t.r + r);
    tanks.push({ x, z, r });
    if (tanks.length === 3) trios++;
  }
}
const gb = {
  q(a, b, c, d, nx, ny, nz, layer) { face([a, b, c, d], layer, nx, nz); },
  t(a, b, c, nx, ny, nz, layer) { face([a, b, c], layer, nx, nz); },
  tUp(a, b, c, layer) { face([a, b, c], layer, 0, 0); },
};
// The 7 cm aerial mast uses two perpendicular cards and each crossbar
// is one card. All of them need the two-sided batch to survive camera turns.
let mastFaces = 0, crossbars = 0;
const rb = { ...gb, q(...args) {
  const [a,b,c,,,,,layer] = args;
  if (layer === LID.blank) {
    const width = Math.hypot(b[0]-a[0], b[2]-a[2]);
    if (Math.abs(width-.07)<eps && c[1]-a[1]>2) mastFaces++;
    if (Math.abs(c[1]-a[1]-.05)<eps && width>.79) crossbars++;
  }
  gb.q(...args);
}};
for (let i = 0; i < 300; i++) {
  walls.length = tanks.length = 0;
  const c = Math.cos(i), s = Math.sin(i);
  const ring = [[-10, -9], [10, -9], [10, 9], [-10, 9]].map(([u, v]) => [u * c - v * s, u * s + v * c]);
  terrace(gb, rb, ring, [], 0, 360, i * 72361);
}
assert.ok(trios > 0);
assert.ok(mastFaces > 0 && mastFaces%2 === 0);
assert.ok(crossbars >= mastFaces && crossbars <= mastFaces * 1.5);
assert.deepEqual(found, new Set(Object.keys(ROOF_UV)));
// Upper bounds measured on the untextured roofs with the same footprints.
assert.ok(triangles <= 53520 && vertices <= 118372);
console.log({ triangles, vertices, trios, mastFaces, crossbars });
