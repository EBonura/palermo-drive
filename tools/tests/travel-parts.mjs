import assert from 'node:assert/strict';
import { garage, VEHICLES, partCodes, partsFromCodes } from '../../src/garage/garage.js';
import { STREET_MODELS, vehicleTypeForStreetModel } from '../../src/online/street-codes.js';

garage.credit(1000);
assert.equal(garage.buyPart('fly','ali'),false);
assert.ok(garage.buyPart('swim','galleggianti'));
for (const {id} of VEHICLES) assert.equal(garage.partsOf(id).swim,'galleggianti');
garage.setPart('swim','','vespa');
assert.ok(garage.buyPart('fly','ali'));
const kit = {swim:'galleggianti',fly:'ali'};
for (const {id} of VEHICLES) assert.deepEqual(garage.partsOf(id),id==='vespa'?{}:kit);
for (const model of STREET_MODELS) {
  const type=vehicleTypeForStreetModel(model);
  assert.deepEqual(partsFromCodes(type,partCodes(type,kit)),kit,model);
}
console.log('Travel unlocks, overrides and street part codes passed');
