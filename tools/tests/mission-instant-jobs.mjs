import assert from 'node:assert/strict';
import { createInstantTimedJob } from '../../src/mission-engine.js';

const slot = { id: 'hit:1', kind: 'hit', x: 0, z: 0 };
const offers = [];
const X = {
  car: { x: 10, z: 20 },
  director: { add: (...args) => offers.push(args) },
  kinds: {},
};
let state;
const prepared = [
  { data: { id: 1 }, offer: { who: 'first', pay: 10 } },
  { data: { id: 2 }, offer: { who: 'second', pay: 20 } },
  { data: { id: 3 }, offer: { who: 'third', pay: 30 } },
];
let next = 0;
const timed = createInstantTimedJob(X, 'test-instant', {
  kind: 'hit', order: 3, slot, render() {}, result() {},
  find: () => prepared[next++],
  start: (startSlot, data) => { state = { startSlot, data }; },
});
const registered = X.kinds.hit;

assert.equal(offers.length, 1);
assert.equal(offers[0][0], 'hit');
assert.equal(offers[0][2], 3);
assert.equal(X.kinds.hit, registered);
assert.equal(registered.engine, timed.engine);
assert.equal(registered.update, timed.update);
assert.equal(registered.stop, timed.stop);

const stale = offers[0][1]();
assert.deepEqual([stale.slot, stale.instant, stale.who, stale.pay], [slot, true, 'first', 10]);
assert.deepEqual([slot.x, slot.z], [10, 20]);
const current = offers[0][1]();
stale.drop();
registered.start(slot);
assert.deepEqual(state, { startSlot: slot, data: prepared[1].data }, 'a stale drop cannot clear a newer prepared offer');
current.drop();

const abandoned = offers[0][1]();
abandoned.drop();
registered.start(slot);
assert.equal(state.data, undefined, 'dropping an offer clears its prepared run');

console.log('Instant job offer, drop, ordering and controller registration passed.');

const previousRandom = Math.random;
const listeners = new Map();
globalThis.addEventListener = (type, fn) => {
  const entries = listeners.get(type) || [];
  entries.push(fn); listeners.set(type, entries);
};
globalThis.removeEventListener = (type, fn) => {
  const entries = listeners.get(type) || [], index = entries.indexOf(fn);
  if (index >= 0) entries.splice(index, 1);
};
Math.random = () => 0;
try {
  const fares = [], director = {};
  const X = {
    car: { x: 25, z: 40 }, T: (_it, en) => en, hud: { toast() {}, set() {}, result() {}, burst() {} }, eur: String,
    addFare: value => fares.push(value), setPhase() {}, endEvent() {}, params: new URLSearchParams(), kinds: {},
    pedestrians: { near: () => 8 }, director: { add(_kind, find, order) { director.find = find; director.order = order; } },
  };
  Object.assign(globalThis, {
    innerWidth: 0, innerHeight: 0, devicePixelRatio: 1, window: {}, location: { search: '' },
    document: { documentElement: {}, createElement: () => ({ isConnected: true, setAttribute() {} }) },
  });
  const { setupHit } = await import('../../src/job-instant.js');
  setupHit(X);
  assert.equal(director.order, 3);
  const offer = director.find();
  assert.equal(offer.instant, true);
  assert.equal(offer.pay, 35);
  assert.deepEqual([offer.slot.x, offer.slot.z], [25, 40]);
  const seconds = Number(offer.line.match(/in (\d+) seconds/)[1]);
  X.kinds.hit.start(offer.slot);
  assert.equal(X.kinds.hit.engine.getRemainingTime(), seconds);
  assert.equal(listeners.get('pd-chaos').length, 1);
  for (let i = 0; i < 5; i++) for (const listener of listeners.get('pd-chaos')) listener({ detail: { kind: 'knock' } });
  assert.equal(X.kinds.hit.engine.getState(), 'completed');
  assert.deepEqual(fares, [35]);
  assert.equal(listeners.get('pd-chaos').length, 0);
  X.kinds.hit.stop();
} finally { Math.random = previousRandom; }

console.log('Hit offer preparation, acceptance and Mission Engine payout integration passed.');
