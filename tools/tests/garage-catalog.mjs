import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import definitions from '../../assets/definitions/vehicles/garage-catalog.json' with { type: 'json' };
import { validateGarageCatalog } from '../../assets/traffic/garage-schema.js';

let stored;
const saveKey = 'palermoDrive.garage.v1';
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: key => key === saveKey ? JSON.stringify(stored) : null },
});
const names = ['VEHICLES', 'EVENT_VEHICLES', 'LIVERIES', 'PALETTE', 'PARTS', 'CATEGORIES'];
const catalog = await import('../../src/vehicles/garage.js');
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
};
const coverage = Object.fromEntries(names.map(name => [name, catalog[name]]));
assert.equal(createHash('sha256').update(JSON.stringify(canonical(coverage))).digest('hex'),
  'db03ccc0867d85616035cc5669cf20d45dfcc1f1136da4c590043298a8a04ad8');
assert.equal(catalog.LIVERIES.calessino.find(livery => livery.id === 'rosanero'),
  catalog.LIVERIES.vespa.find(livery => livery.id === 'rosanero'));

const authored = definitions[0];
assert.deepEqual(catalog.accessoryProfiles, authored.accessoryProfiles);
assert.equal(Object.values(catalog.accessoryProfiles.parts).reduce((count, variants) => count + Object.keys(variants).length, 0), 26);
assert.deepEqual(Object.keys(catalog.accessoryProfiles.parts.stickers).sort(),
  catalog.PARTS.find(part => part.id === 'stickers').opts.map(option => option.id).sort());
const rejects = (edit, pattern) => {
  const definition = structuredClone(authored);
  edit(definition.accessoryProfiles);
  assert.throws(() => validateGarageCatalog(definition, (field, message) => { throw new Error(field + ': ' + message); }), pattern);
};
rejects(profile => { profile.parts.roof.antenna.components[0].points[0][0] = 'unknownMount'; }, /mount parameter/);
rejects(profile => { profile.assemblies.windscreen.push({ assembly: 'windscreen', instances: [{}] }); }, /cyclic accessory assembly/);
rejects(profile => { profile.parts.stickers.numero.components[2].attachment = 'spoiler'; }, /invalid sticker attachment/);

stored = { type: 'vespa', cash: -10, liv: { vespa: 'rosso' }, parts: { rims: 'oro', stance: 'alto' } };
const { garage: versionOne } = await import('../../src/vehicles/garage.js?test-v1');
assert.equal(versionOne.cash, -10);
assert.deepEqual(versionOne.look(), { type: 'vespa', livery: 'rosso', parts: { rims: 'oro' } });

stored = { ver: 2, type: 'tascia', cash: 23, cfg: { tascia: { liv: 'viola', parts: { neon: 'rosa', swim: 'galleggianti' } } } };
const { garage: versionTwo } = await import('../../src/vehicles/garage.js?test-v2');
assert.equal(versionTwo.cash, 23);
assert.deepEqual(versionTwo.look(), { type: 'tascia', livery: 'viola', parts: { neon: 'rosa', swim: 'galleggianti' } });
console.log('Garage values, shared livery and both historical save formats match.');
