// Verification for migrated compiled templates: market stalls, officina decorations,
// pub furniture subtemplates, rooftop accessories, roadwork kit, and mission props.
import assert from 'node:assert/strict';
import { assetDefinition as streetDef } from '../../src/engine/assets/compiled-street.js';
import { assetDefinition as garageDef } from '../../src/engine/assets/compiled-garage.js';
import { BUILDING_PROFILE_ID, prepareBuildingProfile } from '../../src/building-profile.js';

// 1. Five market stall bodies in compiled street catalog
const stalls = streetDef('market-stalls');
assert.ok(stalls && stalls.frame.length === 7 && stalls.stalls.length === 5);
assert.deepEqual(stalls.stalls.map(s => s.kind), ['fruit', 'vegetables', 'fish', 'meat', 'miscellaneous']);

// 2. Five Officina wall decorations in compiled garage catalog
const officina = garageDef('officina-furnishings');
assert.ok(officina && Array.isArray(officina.decorations) && officina.decorations.length === 5);
assert.deepEqual(officina.decorations.map(d => d.key), ['sign', 'saint', 'cal', 'peg', 'note']);

// 3. Three pub furniture subtemplates
const pubFurn = streetDef('pub-furniture-templates');
assert.ok(pubFurn && pubFurn.chair && pubFurn.table && pubFurn.parasol);
assert.equal(pubFurn.chair.legs.offsets.length, 4);
assert.equal(pubFurn.table.defaultRadius, 0.38);
assert.equal(pubFurn.parasol.defaultHeight, 2.3);

// 4. Three rooftop accessories inside building-facade-profile (raw + prepared)
const building = streetDef(BUILDING_PROFILE_ID);
const prepared = prepareBuildingProfile(building, hex => ({ hex }));
const acc = prepared?.tuning?.roofProfile?.accessories;
assert.ok(acc && acc.stairBox && acc.tank && acc.antenna);
assert.equal(acc.tank.colors.length, 6);

// 5. Four roadwork kit models
const kit = streetDef('roadwork-kit');
assert.ok(kit && kit.trestle && kit.warningBoard && kit.cone && kit.lamp);
assert.equal(kit.cone.height, 0.68);
assert.deepEqual(kit.lamp.size, [0.2, 0.2, 0.2]);

// 6. Three mission/collectible prop templates
const cassette = streetDef('mission-cassette');
const ball = streetDef('mission-stadium-ball');
const cargo = streetDef('mission-rave-cargo');
assert.equal(cassette?.width, 3.6);
assert.equal(ball?.radius, 0.5);
assert.deepEqual(cargo?.stackOffsetsX, [-0.32, 0.32]);

console.log('All 23 migrated JSON asset templates verified in compiled catalogs.');
