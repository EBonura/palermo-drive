// Bundle this test the same way as view-batches.mjs in MOBILE-GEOMETRY.md.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { tileBounds } from '../../src/render/tile-bounds.js';

function compare(g) {
  const reference = g.clone();
  reference.computeBoundingBox();
  reference.computeBoundingSphere();
  tileBounds(g);
  assert.ok(g.boundingBox.equals(reference.boundingBox));
  assert.ok(g.boundingSphere.equals(reference.boundingSphere));
}

for (const count of [0, 1, 2, 3, 15, 65537]) {
  const xyz = Float32Array.from({ length: 3 * count }, (_, i) => Math.sin(i * 13.4) * 12345);
  compare(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(xyz, 3)));
}
const g = new THREE.BoxGeometry();
g.morphAttributes.position = [g.attributes.position.clone().setXYZ(1, 15, 250, 20)];
compare(g);
const p = new THREE.InterleavedBuffer(new Float32Array([1,2,3,0,4,5,6,0]), 4);
compare(new THREE.BufferGeometry().setAttribute('position', new THREE.InterleavedBufferAttribute(p, 3, 0)));
console.log('Tile bounds match Three for packed, empty, morphed and interleaved positions.');
