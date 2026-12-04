import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { PEDESTRIAN_CAST_ID } from '../../assets/peds/people.js';
import { VARIANTS } from '../../assets/peds/sprites.js';

const hash = data => createHash('sha256').update(data).digest('hex');
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

// Captured before extraction. Object field order follows the asset compiler.
assert.equal(VARIANTS.length, 174);
assert.equal(hash(JSON.stringify(canonical(VARIANTS))), '24f70a5195e4edc2a82e2610a4d199634b402600c892a1d5d44f8115662fe343');
const atlas = new URL('../../assets/peds/lpc/', import.meta.url);
const { entries: cells } = JSON.parse(readFileSync(new URL('index.json', atlas), 'utf8'));
assert.deepEqual(cells.map(cell => cell.id), VARIANTS.map(look => look.id));
assert.equal(hash(JSON.stringify(cells)), '9176b2ff984b730bd3aebed31111f637634f19cb9dd19e96ca6686bd59c28f87');
assert.equal(hash(readFileSync(new URL('atlas.png', atlas))), '8c318abb50daba96c99a526ebf5add137bd9b8d007cec01dffa9ef318fa63d26');

const { definition } = entries.find(entry => entry.definition.id === PEDESTRIAN_CAST_ID);
assert.equal(definition.types.length, 90);
for (const [invalid, message] of [
  [{ dayWeights: [1, 2] }, /expected five day weights/],
  [{ nightWeights: [1, 2, 3, 4, 5, 6], nightMultiplier: 1 }, /either six night weights or fallback/],
  [{ appearance: { id: 'nonna', hairStyle: 'unknown' } }, /invalid character appearance/],
]) {
  const copy = structuredClone(definition);
  Object.assign(copy.types[0], invalid);
  assert.throws(() => new AssetRegistry([{ definition: copy, source: 'test' }], assetValidators), message);
}
console.log('All 174 ordered pedestrian variants, LPC pose mappings and baked pixels match the baseline.');
