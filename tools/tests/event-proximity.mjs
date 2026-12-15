// node tools/tests/event-proximity.mjs
import assert from 'node:assert/strict';
import { closeCall } from '../../src/traffic/close-call.js';
import { createCalls } from '../../src/events/event-calls.js';

let seed = 424242;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const car = { x: 0, z: 0 };
const fleet = [];
const traffic = { agents: () => fleet };
function check() {
  const expected = fleet.some(a => {
    const gap = Math.hypot(a.x - car.x, a.z - car.z) - (a.r || 1.2);
    return gap > 0.55 && gap < 1.2;
  });
  assert.equal(closeCall(traffic, car), expected);
}
assert.equal(closeCall(null, car), false);
check();
for (const r of [undefined, 0, .4, 1, 1.2, 1.75]) {
  for (const gap of [.55, 1.2]) for (const offset of [-1e-15, 0, 1e-15]) {
    const d = (r || 1.2) + gap + offset;
    for (const [x,z] of [[d,0],[0,-d],[.6*d,.8*d]]) {
      fleet[0] = { x, z, r };
      check();
    }
  }
}
for (let i = 0; i < 5000; i++) {
  car.x = rand()*10000 - 5000;
  car.z = rand()*10000 - 5000;
  const spread = i % 2 ? 300 : 40;
  for (let j = 0; j < 120; j++) fleet[j] = {
    x: car.x + (rand()-.5)*spread, z: car.z + (rand()-.5)*spread, r: .3 + rand()
  };
  check();
}

let spawned = 0, removed = 0, popped = 0, speed = 6;
const noop = () => {};
const X = {
  car, pedestrians: { spawnScripted: () => ++spawned, remove: () => removed++, face: noop, setBounce: () => popped++ },
  speed: () => speed, isNight: () => false, now: () => 20, sideSpot: p => p,
  makeBeacon: () => ({ beam: { scale: { set: noop } }, u: { uCol: { value: { set: noop } } }, set: noop, show: noop }),
  addMarker: () => ({}), dropMarker: noop
};
const calls = createCalls(X);
const slot = { kind: 'fare', offerPed: 'suit', callers: [], coolUntil: 0, x: car.x, z: car.z, w: 6 };
const slots = [slot];
calls.setSlots(slots);
calls.update(.1, true); // no offer
assert.equal(spawned, 0);
X.offer = slot;
for (let i = 0; i < 3; i++) calls.update(.1, true);
assert.equal(spawned, 0);
calls.update(.11, true);
assert.equal(spawned, 1);
speed = 0;
for (let i = 0; i < 3; i++) assert.equal(calls.update(.1, true), null);
assert.equal(calls.update(.1, true), slot);
assert.equal(popped, 4);
X.offer = null;
calls.update(.1, true);
assert.equal(removed, 1);
slots.push({ ...slot, callers: [2], kind: 'horns' });
calls.update(.1, false);
assert.equal(removed, 2);
console.log('Traffic gap and caller proximity checks passed');
