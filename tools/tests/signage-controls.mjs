import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controlPaint, cyclePathPaint, hasCrossingConflict, lanePaint } from '../../src/signage/controls.js';

const stop = { k: 'stop', x: 10, z: 15, dx: 0, dz: 1, width: 3 };
const giveWay = { ...stop, k: 'give_way', x: 20, dx: -1, dz: 0 };
const project = (x, z) => x * 0.02 + z * 0.03;
const { positions, count } = controlPaint([stop, giveWay, { ...stop, width: 0 }], project, () => false);
assert.equal(count, 2);
for (let i = 0; i < positions.length; i += 9) {
  const [x, y, z, ax, , az, bx, , bz] = positions.slice(i, i + 9);
  assert.ok((az - z) * (bx - x) - (ax - x) * (bz - z) > 0);
  assert.equal(y, project(x, z));
}
assert.equal(controlPaint([stop, giveWay], project, x => x === stop.x).count, 1);
assert.equal(controlPaint([stop, giveWay], () => NaN, () => false).count, 0);
const clearances = [];
assert.equal(controlPaint([stop, giveWay], project, (_x, _z, kind) => {
  clearances.push(kind);
  return false;
}).count, 2);
assert.deepEqual(clearances, ['stop', 'give_way']);
const nearbyCrossing = [{ x: -658, z: -1467.3 }];
assert.equal(hasCrossingConflict(nearbyCrossing, -655.5, -1468.6, 'give_way'), false,
  'the mapped Via Dante give-way paint clears its nearby zebra');
assert.equal(hasCrossingConflict(nearbyCrossing, -655.5, -1468.6, 'stop'), true,
  'STOP lettering retains its larger crossing clearance');
assert.equal(hasCrossingConflict([{ x: 2.1, z: 0 }], 0, 0, 'give_way'), true);
const danteTile = JSON.parse(readFileSync(new URL('../../world/tiles/-2_-3.json', import.meta.url), 'utf8'));
const danteControl = danteTile.signage.controls.find(record => record.oid === 14383492658);
assert.ok(danteControl, 'Via Dante give-way fixture exists');
const danteCrossing = danteTile.props.items.find(record => record.k === 'crossing' &&
  Math.hypot(record.x - danteControl.x, record.z - danteControl.z) < 3);
assert.ok(danteCrossing, 'Via Dante has the nearby crossing fixture');
assert.equal(controlPaint([danteControl], () => 0,
  (x, z, kind) => hasCrossingConflict([danteCrossing], x, z, kind)).count, 1,
  'the Via Dante give-way paint is retained when it clears the crossing');
const lane = lanePaint([
  { ...stop, k: 'arrow', turns: ['straight', 'right'] },
  { ...stop, k: 'bus' }, { ...giveWay, k: 'cycle' },
], project, () => false);
assert.deepEqual(lane.counts, { arrow: 1, bus: 1, cycle: 1 });
assert.ok(lane.positions.every(Number.isFinite));
const path = { k: 'cycleway', p: [0, 0, 30, 0, 60, 0] };
const bikeSymbols = cyclePathPaint([path, path, { ...path, br: 1 }, { ...path, p: [0, 0, 3, 0] }],
  () => 0.179, () => false);
assert.equal(bikeSymbols.count, 2, 'per-path spacing, minimum length, duplicate paths and bridge rejection');
assert.ok(bikeSymbols.positions.every((value, i) => i % 3 !== 1 || value === 0.179));
assert.equal(cyclePathPaint([path], () => 0, x => x > 40,
  [{ k: 'cycle', x: 15, z: 0 }]).count, 0, 'deduplicate existing paint and avoid crossings');
assert.equal(cyclePathPaint([path], (x, z) => z < -0.3 ? NaN : 0, () => false).count, 0,
  'require enough continuous paved ground for the whole symbol');

// Road lettering must stay readable on both the approach and the reversed
// approach. The triangle budget includes the stop bar when present.
for (const [kind, render, budget] of [['bus', lanePaint, 56], ['stop', controlPaint, 60]]) {
  for (const [dx, dz] of [[0, 1], [0, -1], [.8, .6]]) {
    const item = { ...stop, dx, dz, k: kind };
    const { positions: p } = render([item], project, () => false);
    assert.ok(p.length && p.length <= budget * 9, kind + ' stencil triangle budget');
    for (let i = 0; i < p.length; i += 9) {
      const [x, y, z, ax, , az, bx, , bz] = p.slice(i, i + 9);
      assert.ok((az - z) * (bx - x) - (ax - x) * (bz - z) > 0, kind + ' faces up');
      assert.equal(y, project(x, z));
    }
  }
}
console.log('Mapped control paint: clearance, orientation, projection and separate cycle path symbols passed.');
