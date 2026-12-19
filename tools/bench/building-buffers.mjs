import { FaceWriter, FaceRecords, writeFaces, buildingMeshTask } from '../../src/buildings/building-mesh.js';
// node tools/bench/building-buffers.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { compactIds } from '../../src/render/compact.js';

// Exercise the production writer without starting the map and texture painters.
const src = readFileSync(new URL('../../src/buildings/buildings.js', import.meta.url), 'utf8');
const writer = src.slice(src.indexOf('class GB extends'), src.indexOf('class NullGB'));
const GB = new Function('FaceWriter','FaceRecords','THREE', 'compactIds', 'sliceOver', writer + '\nreturn GB;')(FaceWriter, FaceRecords, THREE, compactIds, () => true);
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
function finish(iter) {
  let step;
  do { step = iter.next(); } while (!step.done);
  return step.value.geometry;
}
const pending = a.mesh();
assert.equal(pending.next().done, false);
const count = a.ni;
wall(b, -16384); // reuse a released page before a has finished
const one = finish(pending);
assert.equal(a.ni, count);
assert.ok(one.index.array instanceof Uint16Array);
assert.equal(one.index.count, 16384 * 6);
assert.deepEqual([...one.index.array.slice(-6)], [65532,65533,65534,65532,65534,65535]);
const two = finish(b.mesh());
assert.ok(two.index.array instanceof Uint32Array);
assert.equal(two.index.array.at(-1), 65539);
assert.equal(two.attributes.position.getX(65536), -16384);

// Recycle the same buffers repeatedly with a triangle straddling the
// first growth boundary and a layer beyond the byte attribute range.
const p = [0,0,0,0,0,1], q = [1,0,0,1,0,1], r = [1,0,1,1,1,1];
let first;
for (let pass = 0; pass < 8; pass++) {
  const g = new GB();
  for (let i = 0; i < 681; i++) g.tUp(p, q, r, 1, col);
  g.tDown(p, q, r, 2, col);
  g.t(p, q, r, 0, -1, 0, 300, col, [.25, .5, .75]);
  wall(g, pass + 5);
  const geo = finish(g.mesh());
  assert.equal(geo.attributes.normal.getX(2048), .25);
  assert.equal(geo.attributes.aLayer.getX(2048), 300);
  assert.equal(geo.index.count, 2055);
  assert.deepEqual([...geo.index.array.slice(-9)], [2046,2047,2048,2049,2050,2051,2049,2051,2052]);
  assert.equal(geo.attributes.position.getX(2049), pass + 5);
  first ??= geo;
  assert.equal(first.attributes.position.getX(2049), 5);
}
assert.equal(one.attributes.position.getX(65532), 16383);
console.log('Building buffers passed mixed faces, interleaved growth, mesh isolation and index width checks.');

// Compare both replay modes against the original local writer, including
// recycled pages, an independent shade normal, and both index widths.
for (const count of [0, 257, 8192]) {
  const local = new GB(), recorded = new FaceRecords();
  for (const g of [local, recorded]) {
    for (let i=0;i<count;i++) {
      wall(g,i);
      if (i < 1024) g.box(i, -i, .32, .22, i / 7, 6.67, 7.67, col, .78, i % 2 === 0, 17);
      g.strip(i+.3, -3, i+.8, 2, -.1, .25, 3.4, 3.6, .2, .8, .4, .9, .1, .3, .7, .6, -.8, .6, 18, col);
      g.t(p,q,r,0,-1,0,300,col,[.25,.5,.75]);
      g.tUp(p,q,r,1,col);
      g.tDown(p,r,q,2,col);
      g.t(q,p,r,0,1,0,2,col);
    }
  }
  const reference = finish(local.mesh());
  const {value,transfer} = buildingMeshTask(structuredClone(recorded.payload()));
  const fallback = writeFaces(recorded.payload(),()=>true);
  let step;
  do { step = fallback.next(); } while (!step.done);
  for (const mesh of [structuredClone(value,{transfer}),step.value]) {
    for (const [key, name] of Object.entries({P:'position',N:'normal',U:'uv',C:'color',L:'aLayer'})) {
      assert.deepEqual(mesh[key],reference.attributes[name].array);
    }
    assert.deepEqual(mesh.I,reference.index.array);
  }
  recorded.release();
}
console.log('Building worker and sliced replay match all six original mesh buffers.');
