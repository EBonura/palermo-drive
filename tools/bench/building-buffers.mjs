// node tools/bench/building-buffers.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { compactIds } from '../../src/render/compact.js';

// Exercise the production writer without starting the map and texture painters.
const src = readFileSync(new URL('../../src/buildings/buildings.js', import.meta.url), 'utf8');
const writer = src.slice(src.indexOf('const freeGeometry ='), src.indexOf('class NullGB'));
const GB = new Function('THREE', 'compactIds', writer + '\nreturn GB;')(THREE, compactIds);
const col = new THREE.Color(.8, .7, .4);
function wall(g, x) {
  g.panel(x, 0, x + 1, 0, 0, 3, 1, 1, .5, 1, 0, 1, 3, col);
}
const a = new GB(), b = new GB();
assert.equal(a.buf, null);
for (let i = 0; i < 16384; i++) {
  wall(a, i);
  wall(b, -i);
}
const one = a.mesh().geometry;
assert.ok(one.index.array instanceof Uint16Array);
assert.equal(one.index.count, 16384 * 6);
assert.deepEqual([...one.index.array.slice(-6)], [65532,65533,65534,65532,65534,65535]);
wall(b, -16384);
const two = b.mesh().geometry;
assert.ok(two.index.array instanceof Uint32Array);
assert.equal(two.index.array.at(-1), 65539);
assert.equal(two.attributes.position.getX(65536), -16384);

// Recycle the same buffers repeatedly with a triangle straddling the
// first growth boundary and a layer beyond the byte attribute range.
const p = [0,0,0,0,0,1], q = [1,0,0,1,0,1], r = [1,0,1,1,1,1];
let first;
for (let pass = 0; pass < 8; pass++) {
  const g = new GB();
  for (let i = 0; i < 340; i++) g.tUp(p, q, r, 1, col);
  g.tDown(p, q, r, 2, col);
  g.t(p, q, r, 0, -1, 0, 300, col);
  wall(g, pass + 5);
  g.N[1026 * 3] = .25;
  const geo = g.mesh().geometry;
  assert.equal(geo.attributes.normal.getX(1026), .25);
  assert.equal(geo.attributes.aLayer.getX(1025), 300);
  assert.equal(geo.index.count, 1032);
  assert.equal(geo.attributes.position.getX(1026), pass + 5);
  first ??= geo;
  assert.equal(first.attributes.position.getX(1026), 5);
}
assert.equal(one.attributes.position.getX(65532), 16383);
console.log('Building buffers passed mixed faces, interleaved growth, mesh isolation and index width checks.');
