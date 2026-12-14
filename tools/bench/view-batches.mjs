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
// A single changed slot only needs its own matrix and colour. Updates
// not consumed by the renderer must survive a second change.
mesh.instanceMatrix.clearUpdateRanges();
mesh.instanceColor.clearUpdateRanges();
function checkUpload(start, count) {
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
    assert.deepEqual(attr.updateRanges, [{ start: start * attr.itemSize, count: count * attr.itemSize }]);
  }
}
b.setColorAt(0, new THREE.Color(0, 1, 0));
b.instanceColor.needsUpdate = true;
assert.equal(frame().instanceColor.getY(1), 1);
checkUpload(1, 1);
a.setColorAt(0, new THREE.Color(0, 0, 1));
a.instanceColor.needsUpdate = true;
assert.equal(frame().instanceColor.getZ(0), 1);
checkUpload(0, 2);
a.setMatrixAt(0, new THREE.Matrix4().makeTranslation(20, 0, 0));
a.instanceMatrix.needsUpdate = true;
assert.equal(frame().count, 1);
assert.equal(mesh.instanceColor.getY(0), 1);
assert.equal(a.count, 2);
assert.equal(a.instanceMatrix.array[12], 20);
b.material = material.clone();
assert.equal(batches.add(b), false);

// Whole tree cells share a draw. Changing visibility can shift the start
// of the next cell and overwrite part of a previously cached range.
const vegetation = viewBatches(() => { throw Error('unexpected per-tree test'); });
const grove = [source(), source(), source()];
grove.forEach((o, n) => {
  o.userData.viewTree = true;
  o.setMatrixAt(0, new THREE.Matrix4().makeTranslation(n, 0, 0));
});
function checkCells(cells) {
  const view = [];
  for (const o of cells) assert.ok(vegetation.add(o));
  vegetation.flush(view);
  assert.equal(view.length, 1);
  const m = view[0];
  assert.equal(m.count, cells.reduce((n, o) => n + o.count, 0));
  for (const attr of ['instanceMatrix', 'instanceColor']) {
    const size = m[attr].itemSize;
    assert.deepEqual(Array.from(m[attr].array.subarray(0, size * m.count)),
      cells.flatMap(o => Array.from(o[attr].array.subarray(0, size * o.count))));
  }
  return m.instanceMatrix.version;
}
assert.equal(checkCells(grove), checkCells(grove));
grove[0].count = 1;
checkCells(grove);
checkCells(grove.slice(1));
grove[0].count = 2;
grove[2].setColorAt(1, new THREE.Color(0, 0, 1));
grove[2].instanceColor.needsUpdate = true;
checkCells(grove);
checkCells(grove.slice().reverse());
console.log('Passed compact attributes, batching, movement and tree cell checks.');

// Billboards rotate on the GPU. Preserve every row of a visible cell,
// including rows outside the planes of the original unrotated geometry.
const plants = [source(), source(), source()];
for (const o of plants) o.userData.viewCell = true;
const scrub = viewBatches(() => { throw Error('unexpected per-plant test'); });
const first = plants[0], plantMaterial = first.material;
first.material = plantMaterial.clone();
assert.equal(scrub.add(first), false, 'keep fades separate');
first.material = plantMaterial;
for (const list of [plants, plants.slice(1), plants.slice().reverse()]) {
  const flat = [];
  for (const o of list) assert.ok(scrub.add(o));
  scrub.flush(flat);
  assert.equal(flat.length, 1);
  assert.equal(flat[0].count, list.length * 2);
  assert.equal(scrub.stats.tested, 0);
  assert.equal(flat[0].instanceMatrix.array[28], 20);
}

// A near tree can have hundreds of triangles. Its crown moves before
// scaling, and only the view planes may exclude it from a visible cell.
const crown = new THREE.BoxGeometry(2, 4, 6, 8, 8, 8);
// Mid-distance models also benefit from per-instance rejection.
const middle = source();
middle.userData.viewTree = true;
middle.geometry = new THREE.BoxGeometry(2, 4, 6, 5, 5, 5);
const midView = viewBatches(null, (box, off) => box[off] > 10);
assert.ok(midView.add(middle));
const midList = [];
midView.flush(midList);
assert.equal(midList[0].count, 1);
assert.equal(midView.stats.skippedTris, 300);
const cell = source();
cell.geometry = crown;
cell.userData.viewTree = true;
cell.setMatrixAt(0, new THREE.Matrix4().makeScale(10, 10, 10));
cell.setMatrixAt(1, new THREE.Matrix4().makeTranslation(30, 0, 0));
cell.instanceMatrix.needsUpdate = true;
const trees = viewBatches(() => { throw Error('unexpected tree occlusion test'); },
  (box, off) => box[off] > 12 || box[off+2] < 11);
function drawTrees(whole = false) {
  const list = [];
  assert.ok(trees.add(cell));
  trees.flush(list, whole);
  return list;
}
const [packed] = drawTrees();
assert.equal(packed.count, 1);
assert.equal(packed.instanceMatrix.array[0], 10);
assert.equal(trees.stats.skippedTris, crown.index.count / 3);
assert.equal(drawTrees(true)[0], cell);
assert.equal(cell.count, 2);
cell.setMatrixAt(0, new THREE.Matrix4().makeTranslation(45, 0, 0));
cell.instanceMatrix.needsUpdate = true;
assert.equal(drawTrees().length, 0);
cell.setMatrixAt(1, new THREE.Matrix4().makeTranslation(12, 0, 0));
cell.instanceMatrix.needsUpdate = true;
const [shifted] = drawTrees();
assert.equal(shifted.count, 1);
assert.equal(shifted.instanceMatrix.array[12], 12);
console.log('Detailed tree bounds cover wind, movement and whole-cell fallback.');

// The same parked vehicle can tip, be pushed, or be taken from the pool.
// Keep the gameplay slots untouched across all of these transitions.
const car = source(), original = car.material;
car.userData.viewVehicle = true;
const cars = viewBatches(() => { throw Error('unexpected car occlusion test'); },
  (b, off) => b[off] > 10);
assert.equal(cars.add(car, true), false);
car.material = original.clone();
assert.equal(cars.add(car), false);
car.material = original;
function carsInView() {
  const list = [];
  assert.ok(cars.add(car));
  cars.flush(list);
  return list;
}
assert.equal(carsInView()[0].count, 1);
const collision = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(12, 1, 0);
car.setMatrixAt(1, collision);
car.instanceMatrix.needsUpdate = true;
assert.equal(carsInView()[0], car);
car.setMatrixAt(0, new THREE.Matrix4().makeTranslation(40, 0, 0));
car.instanceMatrix.needsUpdate = true;
const [tipped] = carsInView();
assert.equal(tipped.count, 1);
assert.deepEqual([...tipped.instanceMatrix.array.slice(0, 16)], [...car.instanceMatrix.array.slice(16, 32)]);
assert.equal(car.count, 2);
assert.equal(car.instanceMatrix.array[12], 40);
console.log('Parked vehicle movement, material changes and source indices pass.');

const neighbor = source();
neighbor.geometry = crown;
neighbor.userData.viewTree = true;
neighbor.computeBoundingSphere();
const firstOnly = [];
trees.add(neighbor);
neighbor.setMatrixAt(0, new THREE.Matrix4().makeTranslation(11, 0, 0));
neighbor.instanceMatrix.needsUpdate = true;
neighbor.computeBoundingSphere();
trees.flush(firstOnly);
assert.equal(firstOnly[0].boundingSphere, neighbor.boundingSphere);
for (const whole of [false, true, false]) {
  const list = [];
  trees.add(cell);
  trees.add(neighbor);
  trees.flush(list, whole);
  assert.equal(list[0].count, whole ? 4 : 2);
  assert.equal(list[0].frustumCulled, false);
  assert.notEqual(list[0].boundingSphere, neighbor.boundingSphere);
  assert.equal(list[0].instanceMatrix.array[12], whole ? 45 : 12);
}
console.log('Sort bounds and switching instance layouts pass.');

// A projected crown must contain the displaced vertices, even when the
// instance is tilted, non-uniformly scaled, or sheared by an impact.
const canopy = source();
canopy.userData.viewTree = true;
canopy.geometry = new THREE.SphereGeometry(4, 16, 12).translate(2, 6, -1);
canopy.count = 1;
const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
let checked = 0;
const crowns = viewBatches(null, () => false, (box, off, radius) => {
  const x = (box[off] + box[off+2]) / 2, z = (box[off+1] + box[off+3]) / 2;
  const positions = canopy.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) for (let j = 0; j < 8; j++) {
    point.fromBufferAttribute(positions, i);
    point.x += j & 1 ? 0.1 : -0.1;
    point.y += j & 2 ? 0.1 : -0.1;
    point.z += j & 4 ? 0.1 : -0.1;
    point.applyMatrix4(matrix);
    assert.ok(Math.hypot(point.x-x, point.z-z) <= radius);
    assert.ok(point.y >= box[off+5] && point.y <= box[off+4]);
  }
  checked++;
  return true;
});
for (let i = 0; i < 12; i++) {
  matrix.makeRotationFromEuler(new THREE.Euler(i/5, i, i/7));
  matrix.scale(new THREE.Vector3(1.5, 3, 0.8));
  matrix.elements[8] += i/8;
  matrix.setPosition(-1800 + i, 14, -3400);
  canopy.setMatrixAt(0, matrix);
  canopy.instanceMatrix.needsUpdate = true;
  assert.ok(crowns.add(canopy));
  const result = [];
  crowns.flush(result);
  assert.equal(result.length, 0);
}
assert.equal(checked, 12);
console.log('Crown bounds cover tilted and sheared instances with wind.');
