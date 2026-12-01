import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { resolveTrafficPresets, TRAFFIC_PRESETS_ID } from '../../assets/traffic/preset-schema.js';

const registry = new AssetRegistry(entries, assetValidators);
const profile = registry.get(TRAFFIC_PRESETS_ID);
const presets = resolveTrafficPresets(profile);
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
};
// Includes preset order and every value from traffic.js before extraction.
const bytes = JSON.stringify(Object.entries(presets).map(canonical));
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  'ecc728e09465400a6e08dc59aa19ed6f51b8de93cceeae1122c796a6af8298f3');
assert.equal(presets.panda.cols, presets.smart.cols);
assert.equal(presets.vespa.cols, presets.vespaB.cols);
assert.equal(presets.bus.circ, presets.teamBus.circ);
assert.equal(presets.polizia.circ, presets.carab.circ);
assert.equal(presets.apeCrate.circ, presets.arrotino.circ);

for (const [invalid, message] of [
  [{ base: 'unknown' }, /expected an earlier traffic preset/],
  [{ colors: 'unknown' }, /invalid vehicle parameter/],
  [{ collisionCircles: [[0, 0]] }, /invalid vehicle parameter/],
]) {
  const definition = structuredClone(profile);
  Object.assign(definition.presets[0], invalid);
  assert.throws(() => new AssetRegistry([{ definition, source: 'test' }], assetValidators), message);
}
console.log('All 21 resolved traffic presets match the original values and order.');
