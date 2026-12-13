// Bundle with tools/build's esbuild and Three (see MOBILE-GEOMETRY.md).
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { viewBatches } from '../../src/render/view-batches.js';
import { compactIds } from '../../src/render/compact.js';

for (const n of [-1, 1.2, 256, NaN]) {
  const values = Float32Array.of(1, n);
  assert.equal(compactIds(values), values);
}
assert.deepEqual(compactIds(Float32Array.of(0, 255)), Uint8Array.of(0, 255));

const geometry = new THREE.BoxGeometry(2, 4, 6), material = new THREE.MeshStandardMaterial();
const batches = viewBatches((box, start) => box[start] > 10);
function source() {
  const o = new THREE.InstancedMesh(geometry, material, 2);
  o.receiveShadow = true;
  o.userData.viewMaterial = material;
  o.setMatrixAt(1, new THREE.Matrix4().makeTranslation(20, 0, 0));
  o.setColorAt(0, new THREE.Color(1, 0, 0));
  return o;
}
const a = source(), b = source();
function frame() {
  const flat = [];
  assert.ok(batches.add(a) && batches.add(b));
  batches.flush(flat);
  assert.equal(flat.length, 1);
  return flat[0];
}
const mesh = frame(), version = mesh.instanceMatrix.version;
assert.equal(mesh.count, 2);
assert.equal(batches.stats.culled, 2);
assert.equal(frame().instanceMatrix.version, version);
b.setColorAt(0, new THREE.Color(0, 1, 0));
b.instanceColor.needsUpdate = true;
assert.equal(frame().instanceColor.getY(1), 1);
a.setMatrixAt(0, new THREE.Matrix4().makeTranslation(20, 0, 0));
a.instanceMatrix.needsUpdate = true;
assert.equal(frame().count, 1);
assert.equal(mesh.instanceColor.getY(0), 1);
assert.equal(a.count, 2);
assert.equal(a.instanceMatrix.array[12], 20);
b.material = material.clone();
assert.equal(batches.add(b), false);

// A crown can sway across the left edge of the view. Its nominal edge
// and the usual half-metre margin alone would have hidden the first tree.
const vegetation = viewBatches(() => { throw Error('unexpected per-tree wall test'); },
  (box, i) => box[i] > 0);
const trees = source();
trees.userData.viewTree = true;
trees.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1.55, 0, 0));
const view = [];
assert.ok(vegetation.add(trees));
vegetation.flush(view);
assert.equal(view[0].count, 1);
assert.equal(trees.count, 2);
assert.equal(vegetation.stats.culled, 1);
assert.equal(view[0].instanceMatrix.array[12], Math.fround(1.55));
console.log('Passed compact attributes, batching, movement and tree visibility checks.');
