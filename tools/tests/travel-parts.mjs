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

const {garageDesigns,streetDesigns}=await import('../../src/player/travel-designs.js');
assert.deepEqual(Object.keys(garageDesigns).sort(),VEHICLES.map(v=>v.id).sort());
assert.deepEqual(Object.keys(streetDesigns).sort(),[...STREET_MODELS].sort());
const wings=new Set(), floats=new Set();
for(const {span,chord,sweep,rise,length,shape,float,paint,accent} of [...Object.values(garageDesigns),...Object.values(streetDesigns)]){
  assert.ok(span>0 && chord>0 && sweep>=0 && rise>0 && length>0 && length<1);
  wings.add([shape,span,chord,sweep,rise,paint,accent].join(':'));
  floats.add([float,length,paint,accent].join(':'));
}
for(const set of [wings,floats])assert.equal(set.size,VEHICLES.length+STREET_MODELS.length);
console.log(wings.size,'distinct wing and float designs');
