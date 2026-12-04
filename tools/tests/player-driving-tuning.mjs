import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { getPlayerDrivingTuning } from '../../src/vehicles/vehicle-tuning.js';

const profile = getPlayerDrivingTuning(entries);
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
};
const snapshot = JSON.stringify(canonical([profile.classic, profile.rolling]));
assert.equal(createHash('sha256').update(snapshot).digest('hex'),
  '20228e399b039ab1b91dca89b3189cc834ed89193e8768b37762f0fda538e196');

const garage = entries.find(({ definition }) => definition.id === 'garage-catalog');
for (const [edit, message] of [
  [tuning => { tuning.classic.base.gearV[2] = 4; }, /increasing speed limit/],
  [tuning => { tuning.classic.presets.vespa.R = 0; }, /invalid tuning parameter/],
  [tuning => { delete tuning.rolling.presets.sulky; }, /expected a preset for every/],
]) {
  const definition = structuredClone(profile);
  edit(definition);
  assert.throws(() => new AssetRegistry([garage, { source: 'test', definition }], assetValidators), message);
}
console.log('All eight player profiles match the original classic and rolling driving tuning.');
