import { blocksThroughRoad } from '../../src/props/parking-clearance.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parkingLaneTest, reservedCorridors, carIntersectsReservedCorridors } from '../../src/signage/reserved-lanes.js';

const busCorridors = records => reservedCorridors(records, 'bus');
const carIntersectsBusCorridors = carIntersectsReservedCorridors;

const records = [
  { k: 'bus', p: [0, 0, 100, 0, 100, 3.2, 0, 3.2], prov: 'inferred' },
  { k: 'bus', p: [100, 0, 110, 0, 110, 3.2, 100, 3.2] },
  { k: 'bus', p: [110, 0, 113.2, 0, 113.2, 30, 110, 30] },
  { k: 'bus', p: [NaN, 0, 1, 0, 1, 1] },
];
const corridors = busCorridors(records);
assert.equal(corridors.length, 3);
for (const x of [0, 2, 20, 50, 98, 100, 108]) {
  assert.ok(carIntersectsBusCorridors(corridors, x, 1.6, 1, 0, 4.45, 1.82), `full way at ${x}`);
  assert.equal(carIntersectsBusCorridors(corridors, x, -1.3, 1, 0, 4.45, 1.82), false, `adjacent lane at ${x}`);
}
assert.ok(carIntersectsBusCorridors(corridors, 111.6, 20, 0, 1, 4.45, 1.82));
assert.ok(carIntersectsBusCorridors(corridors, 50, -0.6, 0, 1, 4.45, 1.82), 'car end overlaps lane');
assert.ok(carIntersectsBusCorridors(corridors, 50, -1.2, Math.SQRT1_2, Math.SQRT1_2, 4.45, 1.82), 'angled corner overlaps');
assert.equal(carIntersectsBusCorridors(corridors, 50, -4, 0, 1, 4.45, 1.82), false);
const bend = busCorridors([{ k: 'bus', p: [0, 0, 10, 0, 10, 3.2, 0, 3.2] },
  { k: 'bus', p: [10, -10, 13.2, -10, 13.2, 0, 10, 0] },
  { k: 'bus', p: [10, 0, 13.2, 0, 10, 3.2] }]);
assert.ok(carIntersectsBusCorridors(bend, 10.7, 0.7, 1, 0, 0.2, 0.2), 'outer bend join');
assert.equal(carIntersectsBusCorridors(bend, 10.7, 3.3, 1, 0, 0.2, 0.2), false, 'outside bend');

// Force the indexed path. Include negative coordinates, exact cell
// boundaries, mixed lane types, and vehicles wider than the padded bins.
const dense = [];
for (let x = -256; x <= 256; x += 16) {
  const k = x % 32 ? 'bus' : 'cycle';
  dense.push(...reservedCorridors([{ k, p: [x,-48,x+2,-48,x+6,48,x+4,48] }], k));
}
const indexed = parkingLaneTest(dense);
for (let x = -288; x <= 288; x++) for (const z of [-64,-48,-32,0,32,48,64]) {
  for (const angle of [0, Math.PI/4, Math.PI/2]) for (const length of [4.45, 34]) {
    const args = [x, z, Math.sin(angle), Math.cos(angle), length, 1.82];
    assert.equal(indexed(...args), carIntersectsReservedCorridors(dense, ...args));
  }
}

// Execute the actual placeCar closure and its corridor setup with signageBays off.
const source = readFileSync(new URL('../../src/props/props.js', import.meta.url), 'utf8');
const start = source.indexOf('  const laneCorridors = ');
const end = source.indexOf('  const MARKET = ', start);
assert.ok(start >= 0 && end > start);
const context = {
  S: { signage: { busCorridors: records,
    cycleCorridors: [{ k: 'cycle', p: [25, 8, 90, 8, 90, 9.5, 25, 9.5] }],
    laneMarks: [{ k: 'cycle', x: 120, z: 8, dx: 1, dz: 0 }] } }, SIGNAGE_BAYS: false,
  parkingLaneTest, reservedCorridors, carIntersectsReservedCorridors, SPECS: { van: { L: 4.45, W: 1.82, c: [[0, 0, 0.91]] } },
  zebraFootprints: [], nearbyBays: [], reservedBayFootprints: [], mappedSignPosts: [],
  blocksThroughRoad, nearRoad: () => false, road: () => true, nearWall: () => false, wallWithin: () => false, occHit: () => false, occAdd: () => {},
  groundY: () => 0, put: () => {}, carCount: 0,
};
vm.createContext(context);
vm.runInContext(`${source.slice(start, end)}\nglobalThis.tryCar = placeCar;`, context);
assert.equal(context.tryCar(80, 1.6, 1, 0, 'van', 1), false, 'reserved lane blocked with signageBays off');
assert.equal(context.tryCar(80, -2, 1, 0, 'van', 1), true, 'adjacent side remains available');
assert.equal(context.tryCar(101, 1.6, 1, 0, 'van', 1), false, 'tile seam remains protected');
assert.equal(context.tryCar(77, 9.8, 1, 0, 'van', 1), false, 'cycle lane footprint blocks the body away from cycle symbols');
assert.equal(context.tryCar(77, 11, 1, 0, 'van', 1), true, 'space beside the cycle corridor remains available');
assert.equal(context.tryCar(120, 8.5, 1, 0, 'van', 1), false, 'legacy cycle marks protect parking with paint disabled');
console.log('Reserved BUS and cycle geometry and placeCar integration passed.');
