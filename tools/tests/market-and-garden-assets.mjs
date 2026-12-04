import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

const planter = { kind: 'object', c: [[-0.4, 0, 0.25], [0.4, 0, 0.25]], thr: 3, m: 1,
  he: [0.57, 0.3, 0.24], hc: 0.3, ghost: true };
const smallPot = { kind: 'object', c: [[0, 0, 0.22]], thr: 2, m: 0.25,
  he: [0.22, 0.3, 0.22], hc: 0.3, ghost: true };
const largePot = { kind: 'object', c: [[0, 0, 0.3]], thr: 2.5, m: 0.5,
  he: [0.3, 0.5, 0.3], hc: 0.5, ghost: true };
const stall = { kind: 'object', c: [[-0.65, 0, 0.5], [0.65, 0, 0.5]], thr: 2.5, m: 0.8,
  he: [0.9, 0.45, 0.5], hc: 0.45, ghost: true };
const umbrella = { kind: 'object', c: [[0, 0, 0.15]], thr: 2.2, m: 0.4,
  he: [0.5, 1, 0.5], hc: 1, ghost: true };

// Position, color and normal snapshots from the original mesh builder at eee84a2.
// JSON serialization treats both signs of floating-point zero as zero.
const legacy = new Map([
  ['stall_table', [366, '2483d20834bfccb5aaced2835bb7fedd291fb82afdb36d683709975c74a2b210', stall]],
  ['umbrella', [60, '314f13fdb5fe1db1c4bf3b3eba62a06505ba4e1bf319d08a19e7cda90531fd44', umbrella]],
  ['planter0', [816, '2d08f3e9cd0943c51e8246bddfb0636d25c7da9a3f7c84e23d981a112d753edd', planter]],
  ['planter1', [1176, 'dc06f6df33d6ba188e694e0f428e9a3f4bdf46fd0110d96db583a39dd8fcd7d9', planter]],
  ['planter2', [1116, '07708c9c82e3cfc805f9d506d2ca9045bbb949efb9fb2f2df4c3360ff5e54995', planter]],
  ['pot0', [705, 'a8b5ef8e888cb7cc60f0190ac009375cd4f37a1c6b3162b8896f02dc460ba8f3', smallPot]],
  ['pot1', [705, 'bec940e4fa68590d2f3a1726f2d23700a487c9f23c40311541a058cf55bd39cc', smallPot]],
  ['pot2', [495, '1f59e4139b175e8d9155d0ddcd873d175ce0b9edccbc6354bbeb24045cbe6de4', largePot]],
  ['pot3', [324, '6aabdfae6d3261634af279882afa4b38f1a92cd4d43e92e615726844b2e30192', largePot]],
]);

const catalog = createFurnitureCatalog(entries);
const matched = new Set();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (id, geometry, material) => {
  if (!legacy.has(id)) return;
  const [vertices, sha, collider] = legacy.get(id);
  assert.equal(geometry.attributes.position.count, vertices, id);
  assert.equal(geometry.index, null, id);
  const attributes = Object.values(geometry.attributes).map(attribute => [...attribute.array]);
  assert.equal(createHash('sha256').update(JSON.stringify(attributes)).digest('hex'), sha, id);
  assert.deepEqual(material, { dbl: id === 'umbrella' || id === 'pot3', tint: id === 'umbrella' }, id);
  assert.deepEqual(catalog.colliders[id], collider, id);
  assert.equal(catalog.registry.get(id).placement, null, id);
  assert.equal(catalog.place({ k: id }, {}), false, id + ' placement belongs to the prop system');
  matched.add(id);
});
assert.deepEqual(matched, new Set(legacy.keys()));

console.log('Market and garden assets match all nine legacy geometries, materials and colliders.');
