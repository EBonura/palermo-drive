import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramGate } from './programs-ready.js';

const program = ready => ({ ready, asked: 0, isReady() { this.asked++; return this.ready; } });

test('the gate opens when every program is linked and ready() stops at the first that is not', () => {
  const a = program(true), b = program(false), c = program(false);
  const gate = createProgramGate({ info: { programs: [a, b, c] } }, () => 1);
  assert.equal(gate.ready(), false);
  assert.equal(c.asked, 0);
  assert.equal(gate.open(), false);
  b.ready = c.ready = true;
  assert.equal(gate.open(), true);
});

test('a driver that never answers does not keep the game closed, and the clock starts again after a yes', () => {
  let t = 1000;
  const p = program(false), gate = createProgramGate({ info: { programs: [p] } }, () => t);
  assert.equal(gate.open(), false);
  t += 59000; assert.equal(gate.open(), false);
  t += 2000; assert.equal(gate.open(), true);
  p.ready = true; assert.equal(gate.open(), true);
  p.ready = false; t += 1; assert.equal(gate.open(), false);
});

test('a slow driver that keeps finishing programs is waited for', () => {
  let t = 1000;
  const list = [program(false), program(false), program(false)], gate = createProgramGate({ info: { programs: list } }, () => t);
  for (const p of list) { assert.equal(gate.open(), false); t += 50000; p.ready = true; }
  assert.equal(gate.open(), true);
});
