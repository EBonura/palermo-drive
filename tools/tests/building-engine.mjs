import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BUILDING_PROFILES,
  listBuildingProfiles,
  resolveBuildingProfile,
  createFloorGridLayout,
  createOpeningRowLayout,
  createRoofProfileSpec,
} from '../../src/building-engine.js';

const EXPECTED_IDS = [
  'coastal-villa',
  'commercial-ground',
  'liberty-palazzo',
  'modern-apartment',
  'traditional-residential',
];

// 1. Profiles completeness and deep immutability
assert.deepEqual(listBuildingProfiles(), EXPECTED_IDS);
assert.ok(Object.isFrozen(BUILDING_PROFILES), 'BUILDING_PROFILES root must be frozen');

for (const id of EXPECTED_IDS) {
  const p = BUILDING_PROFILES[id];
  assert.ok(p, `missing profile ${id}`);
  assert.equal(p.id, id);
  assert.ok(Object.isFrozen(p), `${id} must be frozen`);
  assert.ok(Object.isFrozen(p.facade), `${id}.facade must be frozen`);
  assert.ok(Object.isFrozen(p.roof), `${id}.roof must be frozen`);
  assert.ok(Object.isFrozen(p.groundFloor), `${id}.groundFloor must be frozen`);
  assert.ok(Object.isFrozen(p.materials), `${id}.materials must be frozen`);

  assert.equal(typeof p.facade.profile, 'string');
  assert.equal(typeof p.facade.windowProfile, 'string');
  assert.equal(typeof p.facade.balconyProfile, 'string');
  assert.ok(Number.isFinite(p.facade.floorHeight) && p.facade.floorHeight > 0);
  assert.ok(Number.isInteger(p.facade.minFloors) && p.facade.minFloors >= 1);
  assert.ok(Number.isInteger(p.facade.maxFloors) && p.facade.maxFloors >= p.facade.minFloors);

  assert.ok(['gable', 'hip', 'flat', 'terrace'].includes(p.roof.profile));
  assert.equal(typeof p.roof.material, 'string');
  assert.ok(Number.isFinite(p.roof.overhang) && p.roof.overhang >= 0);
  assert.ok(Number.isFinite(p.roof.parapetHeight) && p.roof.parapetHeight >= 0);

  assert.equal(typeof p.groundFloor.profile, 'string');
  assert.ok(Number.isFinite(p.groundFloor.height) && p.groundFloor.height > 0);

  for (const key of ['walls', 'frames', 'roof', 'shutters']) {
    assert.equal(typeof p.materials[key], 'string', `${id}.materials.${key} must be a string`);
  }
}

assert.throws(() => {
  BUILDING_PROFILES['coastal-villa'].facade.floorHeight = 99;
}, TypeError, 'mutating frozen profile must throw');

// 2. resolveBuildingProfile + data-only custom variant fixture
assert.equal(resolveBuildingProfile('unknown-profile'), null);
assert.equal(resolveBuildingProfile('constructor'), null);
assert.equal(resolveBuildingProfile(null), null);
assert.throws(() => resolveBuildingProfile('coastal-villa', 'bad-override'), TypeError);

const cloned = resolveBuildingProfile('traditional-residential');
cloned.facade.floorHeight = 9.9;
assert.equal(BUILDING_PROFILES['traditional-residential'].facade.floorHeight, 3.2);

const customVariantFixture = JSON.parse(JSON.stringify({
  baseProfile: 'coastal-villa',
  overrides: {
    id: 'seafront-boutique-hotel',
    facade: {
      maxFloors: 4,
      balconyProfile: 'terrace-wrap',
    },
    roof: {
      profile: 'terrace',
      parapetHeight: 1.1,
    },
    groundFloor: {
      profile: 'colonnade-cafe',
      height: 4.0,
    },
    materials: {
      walls: 'coral-limewash',
      shutters: 'persiana-turquoise',
    },
  },
}));

const resolvedVariant = resolveBuildingProfile(
  customVariantFixture.baseProfile,
  customVariantFixture.overrides,
);
assert.equal(resolvedVariant.id, 'seafront-boutique-hotel');
assert.equal(resolvedVariant.facade.profile, 'mediterranean-villa');
assert.equal(resolvedVariant.facade.maxFloors, 4);
assert.equal(resolvedVariant.facade.balconyProfile, 'terrace-wrap');
assert.equal(resolvedVariant.roof.profile, 'terrace');
assert.equal(resolvedVariant.roof.overhang, BUILDING_PROFILES['coastal-villa'].roof.overhang);
assert.equal(resolvedVariant.roof.parapetHeight, 1.1);
assert.equal(resolvedVariant.groundFloor.height, 4.0);
assert.equal(resolvedVariant.materials.walls, 'coral-limewash');
assert.equal(resolvedVariant.materials.frames, 'pale-limestone');
assert.equal(BUILDING_PROFILES['coastal-villa'].roof.profile, 'gable');

// 3. createFloorGridLayout
const grid1 = createFloorGridLayout({ totalHeight: 16, floorHeight: 3, groundHeight: 4 });
assert.equal(grid1.floors, 5);
assert.equal(grid1.groundHeight, 4);
assert.deepEqual(grid1.floorHeights, [4, 3, 3, 3, 3]);

const grid2 = createFloorGridLayout({ totalHeight: 10.5, floorHeight: 3.2, groundHeight: 3.5 });
assert.equal(grid2.floors, 3);
assert.equal(grid2.groundHeight, 3.5);
assert.equal(grid2.floorHeights.length, 3);
assert.ok(Math.abs(grid2.floorHeights.reduce((a, b) => a + b, 0) - 10.5) < 1e-9);

const singleFloor = createFloorGridLayout({ totalHeight: 4.0, floorHeight: 3.2, groundHeight: 3.6 });
assert.equal(singleFloor.floors, 1);
assert.deepEqual(singleFloor.floorHeights, [4.0]);
assert.equal(singleFloor.groundHeight, 4.0);

const noGround = createFloorGridLayout({ totalHeight: 9, floorHeight: 3, groundHeight: 0 });
assert.equal(noGround.floors, 3);
assert.equal(noGround.groundHeight, 0);
assert.deepEqual(noGround.floorHeights, [3, 3, 3]);

assert.throws(() => createFloorGridLayout({ totalHeight: 0, floorHeight: 3, groundHeight: 3 }), RangeError);
assert.throws(() => createFloorGridLayout({ totalHeight: 10, floorHeight: -1, groundHeight: 3 }), RangeError);
assert.throws(() => createFloorGridLayout({ totalHeight: 10, floorHeight: 3, groundHeight: -1 }), RangeError);

// 4. createOpeningRowLayout
const row = createOpeningRowLayout({ wallWidth: 10, openingWidth: 1.2, minSpacing: 0.8, margin: 0.5 });
assert.equal(row.count, 4);
assert.ok(row.spacing >= 0.8 - 1e-9);
assert.equal(row.offsets.length, 4);
assert.ok(Math.abs(row.offsets[0] + row.offsets[3]) < 1e-9, 'openings should be centered symmetrically');
assert.ok(Math.abs(row.offsets[3] + 1.2 / 2 - (10 / 2 - 0.5)) < 1e-9, 'outer margin respected');
for (let i = 1; i < row.offsets.length; i++) {
  const gap = row.offsets[i] - row.offsets[i - 1] - 1.2;
  assert.ok(Math.abs(gap - row.spacing) < 1e-9);
}

const singleOpening = createOpeningRowLayout({ wallWidth: 2.5, openingWidth: 1.2, minSpacing: 0.8 });
assert.deepEqual(singleOpening, { count: 1, spacing: 0, offsets: [0] });

const tooNarrow = createOpeningRowLayout({ wallWidth: 1.5, openingWidth: 1.2, minSpacing: 0.5, margin: 0.4 });
assert.deepEqual(tooNarrow, { count: 0, spacing: 0, offsets: [] });

assert.throws(() => createOpeningRowLayout({ wallWidth: 0, openingWidth: 1, minSpacing: 0.5 }), RangeError);

// 5. createRoofProfileSpec
const gableSpec = createRoofProfileSpec('coastal-villa');
assert.equal(gableSpec.profile, 'gable');
assert.equal(gableSpec.pitched, true);
assert.equal(gableSpec.ridgeMode, 'gable');
assert.equal(gableSpec.material, 'weathered-clay-tiles');
assert.equal(gableSpec.overhang, 0.6);
assert.equal(gableSpec.sourceProfileId, 'coastal-villa');

const hipSpec = createRoofProfileSpec('traditional-residential');
assert.equal(hipSpec.profile, 'hip');
assert.equal(hipSpec.pitched, true);
assert.equal(hipSpec.ridgeMode, 'hip');

const flatSpec = createRoofProfileSpec('modern-apartment');
assert.equal(flatSpec.profile, 'flat');
assert.equal(flatSpec.pitched, false);
assert.equal(flatSpec.slopeRatio, 0);
assert.equal(flatSpec.hasParapet, true);

const terraceSpec = createRoofProfileSpec('liberty-palazzo');
assert.equal(terraceSpec.profile, 'terrace');
assert.equal(terraceSpec.pitched, false);
assert.equal(terraceSpec.parapetHeight, 1.05);

const directGable = createRoofProfileSpec('gable', { overhang: 0.75, parapetHeight: 0 });
assert.equal(directGable.profile, 'gable');
assert.equal(directGable.overhang, 0.75);
assert.equal(directGable.hasParapet, false);
assert.equal(directGable.sourceProfileId, null);

const overriddenRoof = createRoofProfileSpec('modern-apartment', { profile: 'hip', overhang: 0.5 });
assert.equal(overriddenRoof.profile, 'hip');
assert.equal(overriddenRoof.pitched, true);
assert.equal(overriddenRoof.ridgeMode, 'hip');
assert.equal(overriddenRoof.overhang, 0.5);
assert.equal(BUILDING_PROFILES['modern-apartment'].roof.profile, 'flat');

assert.equal(createRoofProfileSpec('missing-roof'), null);
assert.throws(() => createRoofProfileSpec('coastal-villa', { profile: 'dome' }), RangeError);

// 6. src/buildings.js syntax and integration
const buildingsPath = fileURLToPath(new URL('../../src/buildings.js', import.meta.url));
execFileSync(process.execPath, ['--check', buildingsPath], { stdio: 'pipe' });
const buildingsSource = readFileSync(buildingsPath, 'utf8');
assert.match(buildingsSource, /import\s*\{\s*BUILDING_PROFILES,\s*resolveBuildingProfile\s*\}\s*from\s*['"]\.\/building-engine\.js['"]/);
assert.match(buildingsSource, /export\s+const\s+buildingProfiles\s*=\s*BUILDING_PROFILES/);
assert.match(buildingsSource, /export\s*\{[^}]*resolveBuildingProfile[^}]*\}/);

console.log(`Building engine verified (${EXPECTED_IDS.length} profiles, layouts, roof specs, and buildings.js integration)`);
