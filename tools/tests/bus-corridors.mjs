import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { reservedCorridors, carIntersectsReservedCorridors } from '../../src/signage/reserved-lanes.js';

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

// Execute the actual placeCar closure and its corridor setup with signageBays off.
const source = readFileSync(new URL('../../src/props.js', import.meta.url), 'utf8');
const marketRules = source.split(/\r?\n/).filter(line => /^const (MARKET_STALL_RE|MARKET_RE|POOR_RE) = /.test(line)).join('\n');
const { MARKET_RE, MARKET_STALL_RE, POOR_RE } = vm.runInNewContext(`${marketRules}; ({ MARKET_RE, MARKET_STALL_RE, POOR_RE })`);
assert.equal(MARKET_STALL_RE.test('Via Ballarò'), true);
assert.equal(MARKET_STALL_RE.test('Via del Capo'), false);
assert.equal(MARKET_RE.test('Via del Capo'), true);
assert.equal(POOR_RE.test('Albergheria'), true);
const start = source.indexOf('  const laneCorridors = ');
const end = source.lastIndexOf('  {', source.indexOf('    let bins = 0, stalls = 0;', start));
assert.ok(start >= 0 && end > start);
const context = {
  S: { signage: { busCorridors: records,
    cycleCorridors: [{ k: 'cycle', p: [25, 8, 90, 8, 90, 9.5, 25, 9.5] }],
    laneMarks: [{ k: 'cycle', x: 120, z: 8, dx: 1, dz: 0 }, { k: 'cycle', x: 400, z: 100, dx: 1, dz: 0 }] } }, SIGNAGE_BAYS: false,
  reservedCorridors, carIntersectsReservedCorridors, SPECS: { van: { L: 4.45, W: 1.82 } },
  hyp2: (x, z) => Math.hypot(x, z),
  PointGrid2D: class { constructor() { this.points = []; } add(x, z, value) { this.points.push([x, z, value]); }
    find(x, z, radius, test) { for (const [px, pz, value] of this.points) if (Math.hypot(px - x, pz - z) < radius && test(px, pz, value)) return value; return null; } },
  zebraFootprintGrid: { points: [], find(x, z, radius, test) {
    for (const [px, pz, value] of this.points) if (Math.hypot(px - x, pz - z) < radius && test(px, pz, value)) return value;
    return null;
  } },
  signGrid: { points: [], find(x, z, radius, test) {
    for (const [px, pz, value] of this.points) if (Math.hypot(px - x, pz - z) < radius && test(px, pz, value)) return value;
    return null;
  } },
  nearbyBayGrid: { points: [], find(x, z, radius, test) {
    for (const [px, pz, value] of this.points) if (Math.hypot(px - x, pz - z) < radius && test(px, pz, value)) return value;
    return null;
  } },
  reservedBayGrid: { points: [], find(x, z, radius, test) {
    for (const [px, pz, value] of this.points) if (Math.hypot(px - x, pz - z) < radius && test(px, pz, value)) return value;
    return null;
  } },
  road: () => true, nearWall: () => false, occHit: () => false, occAdd: () => {},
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
context.zebraFootprintGrid.points.push([200, 100, { tx: 1, tz: 0, e1: 2, e2: 2, length: 8 }]);
assert.equal(context.tryCar(200, 100, 1, 0, 'van', 1), false, 'nearby zebra footprint blocks parking');
assert.equal(context.tryCar(200, 80, 1, 0, 'van', 1), true, 'distant zebra footprint does not block parking');
context.signGrid.points.push([300, 100, {}]);
assert.equal(context.tryCar(300, 100, 1, 0, 'van', 1), false, 'nearby mapped sign blocks parking');
assert.equal(context.tryCar(300, 110, 1, 0, 'van', 1), true, 'distant mapped sign does not block parking');
assert.equal(context.tryCar(400, 100, 1, 0, 'van', 1), false, 'nearby cycle mark blocks parking');
assert.equal(context.tryCar(400, 120, 1, 0, 'van', 1), true, 'distant cycle mark does not block parking');
context.reservedBayGrid.points.push([500, 100, { length: 5, width: 2 }]);
assert.equal(context.tryCar(500, 100, 1, 0, 'van', 1), false, 'nearby reserved bay blocks parking');
assert.equal(context.tryCar(500, 112, 1, 0, 'van', 1), true, 'distant reserved bay does not block parking');
console.log('Reserved BUS and cycle geometry and placeCar integration passed.');
