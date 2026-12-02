import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

const { FOOD_ART, leafArt } = await import('../../src/item-art.js');
const { assetValidators } = await import('../../src/engine/assets/validators.js');
const { entries } = await import('../../src/engine/assets/compiled.js');
const baseline = JSON.parse(readFileSync(new URL('./fixtures/street-collectibles-319a6bd.json', import.meta.url)));
const models = { ...FOOD_ART, leaf: leafArt };
assert.deepEqual(Object.keys(models).sort(), Object.keys(baseline).sort());

function fingerprint(geometry) {
  geometry.computeBoundingBox();
  return {
    index: geometry.index,
    bounds: [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()],
    buffers: Object.fromEntries(Object.entries(geometry.attributes).map(([name, { array, count }]) => [name, [count,
      createHash('sha256').update(Buffer.from(array.buffer, array.byteOffset, array.byteLength)).digest('hex')]])),
  };
}

const active = new Map();
for (const [id, make] of Object.entries(models)) {
  const geometry = make();
  active.set(id, geometry);
  assert.deepEqual(fingerprint(geometry), baseline[id], id);
}
for (const [id, make] of Object.entries(models).reverse()) {
  const next = make();
  const previous = active.get(id);
  assert.notEqual(next, previous, id + ' is owned by each mission instance');
  assert.notEqual(next.attributes.position.array, previous.attributes.position.array, id + ' position ownership');
  previous.dispose();
  assert.deepEqual(fingerprint(next), baseline[id], id + ' repeat build');
  next.dispose();
}

const { definition } = entries.find(({ definition }) => definition.id === 'collectible-pizzette');
for (const [mutate, error] of [
  [asset => { delete asset.seed; }, /seeded placement/],
  [asset => { asset.parts[1].size[2] = 1000; }, /primitive dimensions/],
  [asset => { asset.parts[1].transform.push(['invalid', 2]); }, /ordered moves/],
]) {
  const invalid = structuredClone(definition);
  mutate(invalid);
  assert.throws(() => assetValidators.collectible(invalid, (field, message) => {
    throw new Error(field + ': ' + message);
  }), error);
}

console.log('All 13 street collectibles match baseline positions, normals, baked colors and bounds across builds.');
