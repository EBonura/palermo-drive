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
assert.equal(VARIANTS.length, 175);
assert.equal(hash(JSON.stringify(canonical(VARIANTS))), '7521d7e03f1979847e769d3f9d0b893c3881d85f250e97d7e3745bded1fb38c1');
const atlas = new URL('../../assets/peds/lpc/', import.meta.url);
const { entries: cells } = JSON.parse(readFileSync(new URL('index.json', atlas), 'utf8'));
assert.deepEqual(cells.map(cell => cell.id), VARIANTS.map(look => look.id));
assert.equal(hash(JSON.stringify(cells)), '417bd18f314dfec73c8f2d259037bc73f3d799d8fb799bb2d9f363e3886ba4c9');
assert.equal(hash(readFileSync(new URL('atlas.png', atlas))), 'fa1f6e0bed4b4d868776e57d17315f82cc3a76b58efcf52b54142d31894b4d78');

const { definition } = entries.find(entry => entry.definition.id === PEDESTRIAN_CAST_ID);
assert.equal(definition.types.length, 91);
for (const [invalid, message] of [
  [{ dayWeights: [1, 2] }, /expected five day weights/],
  [{ nightWeights: [1, 2, 3, 4, 5, 6], nightMultiplier: 1 }, /either six night weights or fallback/],
  [{ appearance: { id: 'nonna', hairStyle: 'unknown' } }, /invalid character appearance/],
]) {
  const copy = structuredClone(definition);
  Object.assign(copy.types[0], invalid);
  assert.throws(() => new AssetRegistry([{ definition: copy, source: 'test' }], assetValidators), message);
}
console.log('All 175 ordered pedestrian variants, LPC pose mappings and baked pixels match the baseline.');
