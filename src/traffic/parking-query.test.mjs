// node src/traffic/parking-query.test.mjs
import assert from 'node:assert/strict';
import { parkingQuery, sameParkingCells } from './parking-query.js';
import { workZoneQuery } from '../roads/ramp-spots.js';

const ahead = parkingQuery(), contact = parkingQuery();
const zone = workZoneQuery([{ zx: 10, zz: 0, zl: 10, zw: 3, th: 0 }]);
const cells = [-1, 0, -1, 0];
assert.equal(sameParkingCells(ahead, 0, ...cells), false);
assert.equal(sameParkingCells(contact, 0, ...cells), false);
for (let i = 0; i < 4; i++) {
  const moved = cells.slice();
  moved[i]++;
  assert.equal(sameParkingCells(ahead, 0, ...moved), false);
  assert.equal(sameParkingCells(ahead, 0, ...moved), true);
  assert.equal(sameParkingCells(contact, 0, ...cells), true);
}
assert.equal(sameParkingCells(contact, 1, ...cells), false);
contact.cars[0] = { id: 1 };
contact.count = 1;
// At r=2, the same grid rectangle covers x=0 and x=1.5. The work zone
// enters the exact search radius at x>1, independently of the parked cars.
for (const x of [0, 1.5, 0]) {
  assert.equal(sameParkingCells(contact, 1, ...cells), true);
  const count = zone(x, 0, 2, contact.cars, contact.count);
  assert.equal(count, x > 1 ? 2 : 1);
  assert.equal(contact.cars[0].id, 1);
}
console.log('Parking revisions, independent queries, cell bounds and live ramp distances passed.');
