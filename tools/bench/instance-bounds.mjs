// Bundle with tools/build's esbuild and Three as for view-batches.mjs.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { instanceBounds, transformedBox } from '../../src/render/instance-bounds.js';

let seed = 704;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
const matrix = new THREE.Matrix4(), ref = new THREE.Box3(), result = new THREE.Box3();
const geo = new THREE.BoxGeometry(6, 4, 7).translate(3, 1, -6);
geo.computeBoundingBox();
const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), 256);
for (let n = 0; n < 256; n++) {
  for (let i = 0; i < 256; i++) {
    // Affine transforms including shear, reflection and singular scales.
    matrix.set(random(), random(), random(), 20000*random(),
               random(), random(), random(), 50*random(),
               random(), random(), random(), 20000*random(), 0, 0, 0, 1);
    if (i % 8 === 0) matrix.makeRotationY(i);
    if (i % 16 === 0) matrix.makeScale(0, 0, 0);
    if (i === 1) matrix.elements[3] = 0.001;
    mesh.setMatrixAt(i, matrix);
    mesh.getMatrixAt(i, matrix);
    ref.copy(geo.boundingBox).applyMatrix4(matrix);
    assert.ok(transformedBox(result, geo.boundingBox, mesh.instanceMatrix.array, i*16).equals(ref));
  }
  mesh.count = n;
  mesh.computeBoundingBox();
  ref.copy(mesh.boundingBox);
  assert.ok(instanceBounds(mesh).equals(ref));
}
geo.boundingBox.makeEmpty();
assert.ok(instanceBounds(mesh).isEmpty());
console.log('65536 transforms and 257 instance batches match Three.js');
