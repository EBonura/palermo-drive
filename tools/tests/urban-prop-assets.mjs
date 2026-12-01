import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

const expected = JSON.parse(readFileSync(new URL('./fixtures/legacy-urban-models.json', import.meta.url), 'utf8'));
const catalog = createFurnitureCatalog(entries);
const fingerprint = array => createHash('sha256')
  .update(Buffer.from(array.buffer, array.byteOffset, array.byteLength)).digest('hex');
const seen = new Set();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (id, geometry, material) => {
  if (!Object.hasOwn(expected, id)) return;
  seen.add(id);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const { min, max } = geometry.boundingBox;
  const { center, radius } = geometry.boundingSphere;
  const snapshot = {
    mat: material.surface ?? (material.dbl ? 'dbl' : 'std'),
    tint: material.tint,
    collider: catalog.colliders[id] ?? null,
    attributes: Object.fromEntries(Object.entries(geometry.attributes).map(([key, { count, itemSize, array }]) =>
      [key, [count, itemSize, fingerprint(array)]])),
    index: geometry.index ? fingerprint(geometry.index.array) : null,
    bounds: [min.toArray(), max.toArray(), center.toArray(), radius],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), expected[id], id);
  assert.equal(catalog.place({ k: id }, {}), false, id + ' placement remains with the world generator');
});
assert.deepEqual([...seen].sort(), Object.keys(expected).sort());
console.log('Urban props match the legacy geometry, material policy, collision and placement fingerprints.');
