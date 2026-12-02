import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(id, context, next) { return next(id === 'three' ? three.href : id, context); } });
globalThis.location = { search: '' };
const THREE = await import('three');
const { buildParkedModels } = await import('../../assets/traffic/models.js');
const { entries } = await import('../../src/engine/assets/compiled.js');
const { createMeshBuilder } = await import('../../src/geometry/mesh-builder.js');
const { createFurnitureCatalog } = await import('../../src/props/street-furniture.js');
const { registerParkedVehicles } = await import('../../src/props/parked-vehicles.js');
const { buildParametricTrafficGeometry } = await import('../../src/vehicles/parametric-vehicles.js');

const previous = JSON.parse(readFileSync(new URL('./fixtures/urban-model-ids.json', import.meta.url)));
const catalog = createFurnitureCatalog(entries);
const active = new Set();
function register(id, geometry) {
  assert.ok(!active.has(id), 'duplicate urban model ' + id);
  assert.ok(geometry.getAttribute('position').count > 0, 'missing geometry for ' + id);
  active.add(id);
}

catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), register);
assert.equal(active.size, 84);

const shared = buildParkedModels();
let builds = 0;
const colliders = registerParkedVehicles(catalog.registry, () => { builds++; return shared; }, (id, geometry, paint) => {
  if (Object.hasOwn(shared, id)) assert.equal(geometry, shared[id]);
  assert.ok(geometry.getAttribute('tint'));
  assert.equal(paint, 'traffic-paint');
  register(id, geometry);
}, buildParametricTrafficGeometry);
assert.equal(builds, 1);
assert.deepEqual([...active].filter(id => previous.includes(id)).sort(), previous);
assert.equal(active.size, 94, 'all historical and parametric models register exactly once');

const expected = {
  panda: { kind: 'park', c: [[0, 1, 0.85], [0, -1, 0.85]], m: 0.95, thr: 4, L: 3.65, W: 1.64 },
  punto: { kind: 'park', c: [[0, 1.2, 0.9], [0, -1.2, 0.9]], m: 1.1, thr: 4, L: 4.06, W: 1.69 },
  smart: { kind: 'park', c: [[0, 0.55, 0.8], [0, -0.55, 0.8]], m: 0.8, thr: 4, L: 2.69, W: 1.56 },
  van: { kind: 'park', c: [[0, 1.3, 0.95], [0, 0, 0.95], [0, -1.3, 0.95]], m: 2, thr: 4, L: 4.45, W: 1.82 },
};
assert.deepEqual(Object.fromEntries(Object.keys(expected).map(id => [id, colliders[id]])), expected);
console.log('All 88 original model IDs register once. Four parked models reuse traffic geometry, paint and exact colliders.');
