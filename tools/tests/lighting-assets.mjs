import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

// Model attributes sampled from the original mesh builder at 4469e3b.
const baseline = {
  candelabra: {
    count: 672,
    tint: false,
    collider: { kind: 'bend', c: [[0, 0, 0.25]], thr: 7.5, tilt: 0.9, H: 4 },
    position: '34615a7dfbb5c7996d95ca98c3dbfe8acd756a89e39c01f985d58a369daca3a7',
    color: '0d734e167de33da7821595f9061627a41d7505370f25b4985454076c9ba4f605',
    normal: '00861f317a9df18e6d123d5c868a304a7cb137c5f21ecf5d2c95105da383e010',
  },
  lamp_pole: {
    count: 198,
    tint: false,
    collider: { kind: 'bend', c: [[0, 0, 0.2]], thr: 7, tilt: 1.05, H: 9 },
    position: 'bf758b0cf94913bdc944aebd61541250842624573fbb11e55ae05714b02898e2',
    color: 'fd7754a6271cc0997007f795bb1117d07f4a2138de008474428756c882a281bd',
    normal: 'ac5fcf58ebb2670adf14d14600582fe4a3a7c1e12101001cdddf83af7613e850',
  },
  lamp_wall: {
    count: 90,
    tint: false,
    collider: null,
    position: '9e731e98c1257877a5a0141abc23adc05a10c18498d96c5d5eb37ee019fe14f3',
    color: 'f9a51af8afd97f16a60ce52d95c3a7d6bbb07f519d4856d7babe0c56cf2ca558',
    normal: '2173f03b5a744cbf14ae1581eb24abfeee79182fa664c9d82be26fa28c2b4f4c',
  },
  utility_pole: {
    count: 174,
    tint: true,
    collider: { kind: 'bend', c: [[0, 0, 0.2]], thr: 10, tilt: 0.7, H: 9.4 },
    position: 'f043d5df03ab787b7714ec6e403e6b4c2adb79d61ba26dd481a02e57c527add7',
    color: '49b424073d04cef0e2df7efa8b7d461561562accfd2d68cb80f9780c98401abb',
    normal: '413f3d36a1e391420b8f4db58853693503a27672e541452da5c1df83c3c79e78',
  },
};

const catalog = createFurnitureCatalog(entries);
const models = new Map();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (id, geometry, material) => {
  models.set(id, { geometry, material });
});
for (const [id, expected] of Object.entries(baseline)) {
  const { geometry, material } = models.get(id);
  assert.equal(geometry.attributes.position.count, expected.count, id);
  assert.deepEqual(material, { dbl: false, tint: expected.tint }, id);
  assert.deepEqual(catalog.registry.get(id).collider, expected.collider, id);
  assert.deepEqual(catalog.colliders[id] ?? null, expected.collider, id);
  for (const name of ['position', 'color', 'normal']) {
    const { array } = geometry.attributes[name];
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected[name], id + ' ' + name);
  }
  assert.equal(catalog.place({ k: id }, {}), false, id + ' is placed by the tile generator');
}
assert.equal(catalog.place({ k: 'lamp' }, {}), false, 'mapped lamps retain the existing mount selection');
console.log('Lighting and utility prop geometry, materials, collision and placement dispatch match the baseline.');
