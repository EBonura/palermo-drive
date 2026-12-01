import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Color } from '../build/node_modules/three/build/three.module.js';
import { BUILDING_PROFILE_ID, prepareBuildingProfile, validateBuildingProfile } from '../../src/building-profile.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';

const source = 'assets/definitions/buildings/facade-profile.json';
const [definition] = JSON.parse(readFileSync(new URL('../../' + source, import.meta.url), 'utf8'));
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value !== null && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    : value;

const digest = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');

assert.equal(definition.id, BUILDING_PROFILE_ID);
const compiled = entries.find(entry => entry.definition.id === BUILDING_PROFILE_ID);
assert.equal(compiled.source, source);
assert.deepEqual(compiled.definition, definition);

// Captured from the legacy facade declarations before extraction, including every choice array's order.
assert.equal(digest(compiled.definition), 'e3d1656162516dbe004b87ce5c34ca2870e4dc1709f0c3409840ab55e1e5bd95');
const registered = new AssetRegistry(entries, assetValidators).get(BUILDING_PROFILE_ID);
assert.deepEqual(registered, compiled.definition);

const profile = prepareBuildingProfile(compiled.definition, value => new Color(value));
assert.deepEqual(Object.keys(profile.styles), definition.styles.map(([id]) => id));
assert.deepEqual(Object.keys(profile.palettes), definition.palettes.map(([id]) => id));
assert.deepEqual(profile.styleOrder, definition.styleOrder);
assert.deepEqual(Object.entries(profile.styles), definition.styles);
assert.deepEqual(Object.entries(profile.historicGround), definition.historicGround);
assert.deepEqual(Object.entries(profile.townGround), definition.townGround);
assert.deepEqual(profile.postwarRails, definition.postwarRails);
assert.deepEqual([...profile.repeatableGround], definition.repeatableGround);
for (const [id, colors] of definition.palettes) {
  assert.deepEqual(profile.palettes[id].map(color => color.toArray()), colors.map(value => new Color(value).toArray()));
}
assert.deepEqual(profile.oldPalette.map(color => color.toArray()), definition.oldPalette.map(value => new Color(value).toArray()));

const rejects = (edit, pattern) => {
  const invalid = structuredClone(definition);
  edit(invalid);
  assert.throws(() => validateBuildingProfile(invalid, (field, reason) => { throw new TypeError(`${field}: ${reason}`); }), pattern);
};
rejects(value => value.styles.push(value.styles[0]), /styles: duplicate identifier/);
rejects(value => { value.styles[0][1].pal = 'missing'; }, /styles\.bar\.pal: unknown palette/);
rejects(value => { value.styles[0][1].bay = 0; }, /styles\.bar\.bay: expected a positive finite dimension/);
rejects(value => { value.styles[0][1].ground[0][0] = 'constructor'; }, /styles\.bar\.ground: unknown atlas tile/);
rejects(value => { value.styles[0][1].ground[0][1] = -1; }, /styles\.bar\.ground: expected positive finite weights/);
rejects(value => { value.styles.find(([id]) => id === 'pw')[1].pwf.pat[0] = 0; }, /styles\.pw\.pwf\.pat/);
rejects(value => { value.styleOrder[0] = 'unknown'; }, /styleOrder: expected a nonempty list of unique known identifiers/);
assert.throws(() => prepareBuildingProfile(undefined, value => value), /Missing compiled building facade profile/);

console.log(`Building facade profile verified (${profile.styleOrder.length} weighted styles, ${definition.styles.length} base styles, ${definition.palettes.length} palettes)`);
