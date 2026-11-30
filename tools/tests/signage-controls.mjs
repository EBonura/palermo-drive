import assert from 'node:assert/strict';
import { controlPaint, lanePaint } from '../../src/signage/controls.js';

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
const lane = lanePaint([
  { ...stop, k: 'arrow', turns: ['straight', 'right'] },
  { ...stop, k: 'bus' }, { ...giveWay, k: 'cycle' },
], project, () => false);
assert.deepEqual(lane.counts, { arrow: 1, bus: 1, cycle: 1 });
assert.ok(lane.positions.every(Number.isFinite));
console.log('Mapped control paint: orientation, projection and conflict rejection passed.');
