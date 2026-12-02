import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../../', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('tools/build/node_modules/three/build/three.module.js', root).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('tools/build/node_modules/three/examples/jsm/' + specifier.slice(13), root).href, context);
    return next(specifier, context);
  },
});

globalThis.document = { documentElement: {}, getElementById: () => null };
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 0, 0] } };
globalThis.location = { search: '' };
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });

const { buildMarineModel } = await import('../../src/sea.js');
const { MARINE_FLEET_ID, validateMarineFleet } = await import('../../src/sea-model-schema.js');
const { entries } = await import('../../src/engine/assets/compiled.js');
const fleet = entries.find(({ definition }) => definition.id === MARINE_FLEET_ID).definition;
const fixture = JSON.parse(readFileSync(new URL('./fixtures/marine-models-368f079.json', import.meta.url), 'utf8'));

function fingerprints(geometry) {
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const attributes = Object.fromEntries(Object.entries(geometry.attributes).map(([name, { array, count, itemSize, normalized }]) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    return [name, { count, itemSize, normalized, hash: createHash('sha256').update(bytes).digest('hex') }];
  }));
  const bounds = [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray(), geometry.boundingSphere.center.toArray(),
    geometry.boundingSphere.radius];
  return { attributes, bounds };
}

assert.deepEqual(Object.keys(fleet.models).sort(), Object.keys(fixture).sort());
for (const [kind, expected] of Object.entries(fixture)) {
  for (const [index, count] of [0, 1, 5].entries()) {
    const geometry = buildMarineModel(kind, count);
    assert.deepEqual(fingerprints(geometry), expected[index], kind + ' with ' + count + ' instances');
    geometry.dispose();
  }
}

for (const [mutate, error] of [
  [fleet => fleet.hullRows[0][0] = 0.1, /hullRows/],
  [fleet => delete fleet.models.yacht, /models.yacht/],
  [fleet => fleet.models.gozzo.boxes[0][4] = -3, /models.gozzo.boxes/],
  [fleet => fleet.models.gozzo.hull.band[1] = 3, /models.gozzo.hull/],
  [fleet => fleet.models.ferry.liveries[0][0] = 'red', /models.ferry.liveries/],
  [fleet => fleet.models.buoy.rings.paints.pop(), /models.buoy.rings.paints/],
]) {
  const invalid = structuredClone(fleet);
  mutate(invalid);
  assert.throws(() => validateMarineFleet(invalid, (field, message) => { throw new Error(field + ': ' + message); }), error);
}

console.log('Four marine models preserve geometry, tint channels, instanced attributes and bounds across three instance counts.');
