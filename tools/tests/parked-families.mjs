import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three.href : specifier, context); } });
const { chooseParkedFamily, registerParkedVehicles } = await import('../../src/props/parked-vehicles.js');
const { buildParametricTrafficGeometry } = await import('../../src/vehicles/parametric-vehicles.js');
const models = new Map();
const legacy = new Set(['panda', 'punto', 'smart', 'van']);
const registry = { get: id => ({ model: id.slice(7), collider: {}, appearance: 'traffic-paint' }) };
const specs = registerParkedVehicles(registry, () => Object.fromEntries([...legacy].map(id => [id, {}])),
  (id, geometry) => { if (!legacy.has(id)) models.set(id, geometry); }, buildParametricTrafficGeometry);
assert.equal(models.size, 6);
for (const [id, geometry] of models) {
  assert.ok(geometry.attributes.position.count > 0, id);
  assert.equal(geometry.attributes.position.count, geometry.attributes.tint.count, id);
  assert.ok(specs[id].L > 0 && specs[id].W > 0, id);
}
const seen = new Set();
for (let i = 0; i < 1000; i++) {
  const value = (i + 0.5) / 1000;
  const id = chooseParkedFamily(value);
  if (id) seen.add(id);
  const compact = chooseParkedFamily(value, 3.7, 1.9);
  if (compact) assert.equal(compact, 'city-micro');
  assert.equal(chooseParkedFamily(value, 3, 1.5), null);
}
assert.equal(seen.size, 6);
assert.equal(chooseParkedFamily(0.3), null);
for (const geometry of models.values()) geometry.dispose();
console.log('Parked family geometry and bay-size selection verified.');
