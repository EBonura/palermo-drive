import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

const source = 'tools/tests/fixtures/composed-reading-nook.json';
const fixture = JSON.parse(readFileSync(new URL('./fixtures/composed-reading-nook.json', import.meta.url), 'utf8'));
const catalog = createFurnitureCatalog([...entries, ...fixture.map(definition => ({ source, definition }))], assetValidators);
const models = new Map();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (id, geometry, material) => {
  models.set(id, { geometry, material });
});
const id = 'demo-reading-nook';
const open = models.get(id);
const covered = models.get(id + ':covered');
assert.deepEqual(open.material, { dbl: false, tint: false });
assert.deepEqual(covered.material, open.material);
assert.ok(covered.geometry.attributes.position.count > open.geometry.attributes.position.count);
assert.ok(open.geometry.boundingBox.max.y < 1);
assert.ok(Math.abs(covered.geometry.boundingBox.max.y - 2.85) < 0.00001);
assert.deepEqual(covered.geometry.attributes.position.array.slice(0, open.geometry.attributes.position.array.length),
  open.geometry.attributes.position.array, 'both variants reuse the same seating arrangement');
assert.deepEqual(catalog.colliders[id], fixture[0].collider);
assert.deepEqual(catalog.colliders[id + ':covered'].c, [...catalog.colliders[id].c, [0, -0.5, 0.12]]);

for (const assetVariant of [undefined, 'covered']) {
  const placed = [];
  assert.equal(catalog.place({ k: 'demo_reading_nook', x: 2, z: 3, assetVariant }, {
    snapOff: (x, z) => [x + 1, z],
    gy: () => 0.15,
    put: (...args) => placed.push(args),
    occAdd: (...args) => placed.push(args),
  }), true);
  assert.deepEqual(placed, [[assetVariant ? id + ':' + assetVariant : id, 3, 0.15, 3, 0], [3, 3, 1.05]]);
}

console.log('The data-only reading nook and covered variant register and place through the furniture catalog.');
