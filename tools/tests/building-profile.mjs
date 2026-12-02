import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Color } from '../build/node_modules/three/build/three.module.js';
import { BUILDING_PROFILE_ID, prepareBuildingProfile, validateBuildingProfile } from '../../src/building-profile.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { LID } from '../../src/atlas-layers.js';
import { buildingRoof } from '../../src/architecture/building-roofs.js';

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

// Both fingerprints were captured before this extraction. The second includes every
// ordered table and the arch/ped selector outcomes for stone, green and brown shutters.
const { tuning, buildingOverrides, ...base } = compiled.definition;
const { roofProfile, ...legacyTuning } = tuning;
assert.equal(digest(base), 'e3d1656162516dbe004b87ce5c34ca2870e4dc1709f0c3409840ab55e1e5bd95');
assert.equal(digest(legacyTuning), 'a5cf4a6d16a2caf018f63b5fd1a2f4a19934cf7ed73b0b21d7a81fa7283a93fb');
assert.equal(Object.keys(buildingOverrides).length, 19);
assert.equal(digest(buildingOverrides), '640c5da5894b3c62ebca9838dcf2e285233f1a83a0a5d640440880b39b92e176');
const registered = new AssetRegistry(entries, assetValidators).get(BUILDING_PROFILE_ID);
assert.deepEqual(registered, compiled.definition);

const profile = prepareBuildingProfile(compiled.definition, value => new Color(value));
assert.equal(profile.buildingOverrides, buildingOverrides);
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
assert.deepEqual([...profile.tuning.historicZones], tuning.historicZones);
assert.deepEqual([...profile.tuning.historicStyles], tuning.historicStyles);
for (const key of ['postwarHeights', 'postwarWeights', 'namedColors', 'streetGroundMix', 'groundModes', 'windowProfiles']) {
  assert.deepEqual(Object.entries(profile.tuning[key]), tuning[key]);
}
assert.deepEqual(profile.tuning.balconyHabits, tuning.balconyHabits);
for (const [key, color] of Object.entries(tuning.surfaceColors)) {
  assert.deepEqual(profile.tuning.surfaceColors[key].toArray(), new Color(color).toArray());
}
assert.deepEqual(profile.tuning.roofProfile.surfaces.terraces, [LID.terrace_b, LID.terrace_c, LID.terrace]);
assert.equal(profile.tuning.roofProfile.surfaces.orthophotoPitch, LID.tiles_grey);
assert.deepEqual(profile.tuning.roofProfile.tint, roofProfile.tint);
const roofCases = JSON.parse(readFileSync(new URL('./fixtures/building-roof-legacy.json', import.meta.url), 'utf8'));
for (const { input, expected } of roofCases) {
  const { name, points, holeCount = 0, area = 96, height = 8, style = { pitch: 1 }, multiplier, draw = 0 } = input;
  let draws = 0;
  const ridge = buildingRoof(points, holeCount, area, height, style, multiplier, () => { draws++; return draw; }, roofProfile.pitch);
  assert.deepEqual(JSON.parse(JSON.stringify({ draws, ridge })), expected, name);
}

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
rejects(value => { value.tuning.postwarHeights[0][0] = 'invalid'; }, /tuning\.postwarHeights: expected \[identifier, value\] rows/);
rejects(value => { value.tuning.postwarWeights[0][1] = Infinity; }, /tuning\.postwarWeights: expected positive finite weights/);
rejects(value => { value.tuning.balconyHabits.houses[0][1] = 0; }, /tuning\.balconyHabits\.houses: expected probabilities summing to one/);
rejects(value => { value.tuning.streetGroundMix[0][1].sh = -1; }, /tuning\.streetGroundMix\.market\.sh:/);
rejects(value => { value.tuning.windowProfiles[0][1].green = 'unknown'; }, /tuning\.windowProfiles\.arch\.green: unknown atlas tile/);
rejects(value => { value.tuning.surfaceColors.canopyGlass = 'blue'; }, /tuning\.surfaceColors\.canopyGlass: expected a hex color/);
rejects(value => { value.tuning.roofProfile.surfaces.tiles = 'unknown'; }, /tuning\.roofProfile\.surfaces\.tiles: unknown roof atlas tile/);
rejects(value => { value.tuning.roofProfile.pitch.heightCutoffs.reverse(); }, /tuning\.roofProfile\.pitch\.probabilities/);
assert.throws(() => prepareBuildingProfile(base, value => value), /Missing compiled building facade tuning/);
assert.throws(() => prepareBuildingProfile(undefined, value => value), /Missing compiled building facade profile/);

console.log(`Building facade profile verified (${profile.styleOrder.length} weighted styles, ${definition.styles.length} base styles, ${definition.palettes.length} palettes)`);
