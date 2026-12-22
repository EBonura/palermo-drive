import test from 'node:test';
import assert from 'node:assert/strict';
import { createPulse } from '../../src/online/pulse.js';
const run = (p, from, to) => { for (let t = from; t <= to; t += 500) if (p.tick(t)) return t; return null; };

test('a relay that answers is never taken for dead', () => {
  const p = createPulse(); p.synced(0);
  for (let t = 0; t < 300000; t += 500) { p.sent(t); if (t % 30000 === 0) p.synced(t); assert.equal(p.tick(t), false); }
});
test('a relay that never sends its clock, or a page that sends nothing, is left alone', () => {
  const p = createPulse(); for (let t = 0; t < 120000; t += 500) { p.sent(t); assert.equal(p.tick(t), false); }
  const q = createPulse(); q.synced(0); assert.equal(run(q, 0, 600000), null);
});
test('a state that is owed an answer and gets none for 12 s is a dead connection, said once', () => {
  const p = createPulse(); p.synced(0); p.sent(20000); assert.equal(run(p, 20000, 39500), null);
  p.sent(40000); p.sent(45000); assert.equal(run(p, 40000, 60000), 52000); assert.equal(run(p, 52500, 90000), null);
});
test('anything that arrives is an answer', () => {
  const p = createPulse(); p.synced(0); p.tick(40000); p.sent(40000); p.heard(45000); assert.equal(run(p, 45000, 80000), null);
});
test('a list asked for and not sent within 6 s, even on a relay without the clock', () => {
  const p = createPulse(); p.tick(1000); p.asked(1000); assert.equal(run(p, 1000, 20000), 7000);
});
test('a page that slept gets the whole wait again, to read what arrived meanwhile', () => {
  const p = createPulse(); p.tick(0); p.asked(0); assert.equal(p.tick(60000), false); assert.equal(run(p, 60500, 80000), 66000);
});
test('a new connection starts clean', () => {
  const p = createPulse(); p.asked(0); p.reset(); assert.equal(run(p, 0, 60000), null);
});
