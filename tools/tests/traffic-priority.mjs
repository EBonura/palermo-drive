import assert from 'node:assert/strict';
import { yieldAtTie, busPassWindow, crossingGap } from '../../src/traffic/priority.js';

// Exactly one driver must give way, even on the ETA threshold.
for (const id of [1, 3]) {
  for (const dot of [-1, -0.35, 0, 0.35, 1]) {
    for (const d of [-1, -0.4, 0, 0.4, 1]) {
      assert.notEqual(yieldAtTie(d, dot, id, 2), yieldAtTie(-d, -dot, 2, id));
    }
  }
  assert.equal(yieldAtTie(0, -1, id, 2), true);
  assert.equal(yieldAtTie(0, 1, id, 2), false);
  assert.equal(yieldAtTie(-1, 1, id, 2), true);
}
assert.equal(busPassWindow(['player', {dwell: 3}], 16, 4), false);
assert.equal(busPassWindow([{dwell: 10}], 16, 4), true);
assert.equal(busPassWindow([{dwell: 10}, {dwell: 1}], 27, 4), false);
assert.equal(busPassWindow([{hold2: 2}], 9, 4), true);

const bus = {x: 5, z: 9, v: 10, id: 1, ty: { L: 12, W: 2.5 }};
let probes = 0, walker = 1e9;
const peds = {walkerAhead(x,z,fx,fz,len,half) {
  probes++;
  assert.deepEqual([x,z,fx,fz,len,half], [5,15,0,1,20,1.25]);
  return walker;
}};
const gap = (step, edge = {}) => crossingGap(bus, edge, peds, 0, 1, step);
for (let i = 0; i < 40; i++) assert.equal(gap(i), Infinity);
assert.equal(probes, 10);
walker = 6;
assert.equal(gap(43), 5.7);
assert.equal(gap(44), 5.7);
walker = 1e9;
assert.equal(gap(45), Infinity);
walker = 2;
assert.equal(gap(47, {br: 1}), Infinity);
bus.lazy = true;
assert.equal(gap(51), Infinity);
assert.equal(probes, 13);
console.log('OK: junction priority, bus passing windows, crossing reactions and scan cadence');
