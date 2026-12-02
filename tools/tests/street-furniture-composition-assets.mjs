import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

// Float32 attribute bytes captured independently from the original mesh builder at 2242da8.
const legacy = new Map([
  ['cafe_set', {
    count: 1014,
    position: 'ec0a4047e541cb795cb19dc354462ab8a36b02c8d4368b56907de90a120901f6',
    color: 'aeacf4bb8e096dbc285b6248521c4dbc223dd63c0a7e1b1e7178baaae7a4df62',
    normal: '1266a4a0ba3ebde659ca9477c3e633f92848eeb9c8d8d49be8512b1e52e34c49',
  }],
  ['cafe_set_b', {
    count: 738,
    position: 'c86d5d6e1353db7c7c45857650092e067e37d09bb01b7666df608b2eec16350f',
    color: 'd95e47189aafb46da1d88df645b74a893e35c687f79ad483d9b1f2d4aa81b5ae',
    normal: 'b16647d6259148ed9cf09aea95ae85838f641f5d81a2effdff19c9ac91cc9407',
  }],
  ['bench', {
    count: 192,
    position: 'b4dd8a5a250ca3364d06e46394b60be824e3e5865251ade62e3d7a741ceaa099',
    color: '28ea20d181351f497fb307e8b72257348e5143a2642325421053af6070ceb6eb',
    normal: '83755b7f91ff1ada7c34c54f470ad056fca7d2e1c677d13ddec60b77a020af9a',
  }],
  ['meter', {
    count: 174,
    position: '217e1129cfad31067d19a1c2969b91a160df86e6bd3583405c53ba189b432881',
    color: '7f9ba797e9a98e36821e19a41ea3b8a2b29181332742db78e41e41bcdf21078d',
    normal: '34492e97a2c01c4d67cdfdcd93c737a062073eee487476b091508a0079eed58a',
  }],
]);
const cafeCollider = {
  kind: 'object', c: [[0, 0, 0.55]], thr: 2.2, m: 0.6,
  he: [0.7, 0.45, 0.7], hc: 0.45, ghost: true,
};
const benchCollider = {
  kind: 'object', c: [[-0.7, 0, 0.32], [0.7, 0, 0.32]], thr: 3.5, m: 1,
  he: [0.9, 0.45, 0.25], hc: 0.45, ghost: true,
};
const meterCollider = { kind: 'solid', c: [[0, 0, 0.28]] };
const catalogMetadata = {
  cafe_set: { collider: cafeCollider, placement: null },
  cafe_set_b: { collider: cafeCollider, placement: null },
  bench: { collider: benchCollider,
    placement: { kind: 'bench', anchor: 'sidewalk', yaw: 'wall-heading', occupancy: 0.8 } },
  meter: { collider: meterCollider,
    placement: { kind: 'meter', anchor: 'meter', yaw: 'road', occupancy: 0.3 } },
};

const catalog = createFurnitureCatalog(entries);
const matched = new Set();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (id, geometry, material) => {
  if (!legacy.has(id)) return;
  const expected = legacy.get(id);
  assert.equal(geometry.index, null, id);
  for (const name of ['position', 'color', 'normal']) {
    const { array, count } = geometry.getAttribute(name);
    assert.equal(count, expected.count, id + ' ' + name);
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected[name], id + ' ' + name);
  }
  assert.deepEqual(material, { dbl: false, tint: false }, id);
  const { collider, placement } = catalogMetadata[id];
  assert.deepEqual(catalog.colliders[id], collider, id);
  assert.deepEqual(catalog.registry.get(id).placement, placement, id);
  if (!placement) assert.equal(catalog.place({ k: id }, {}), false, id + ' placement belongs to the prop system');
  matched.add(id);
});
assert.deepEqual(matched, new Set(legacy.keys()));

console.log('Cafés, bench and meter compositions match legacy Float32 geometry, materials, colliders and placement rules.');
