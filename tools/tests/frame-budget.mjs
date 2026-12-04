// Contract tests for shared FrameBudgetCoordinator and cooperative warm-up queue.
import assert from 'node:assert/strict';
import { frameBudget, slice, sliceOver } from '../../src/slice.js';

// 1) Backward-compatible slice / sliceOver contract
slice.ms = 5;
slice.t0 = performance.now();
assert.equal(sliceOver(), false);
slice.t0 = performance.now() - 20;
assert.equal(sliceOver(), true);

// 2) FrameBudget beginFrame, reserve clamping, and hurry bypass
frameBudget.beginFrame(1000, 16.67, false);
const claimedNormal = frameBudget.claim(2.5, 0.4, 4.0);
assert.ok(claimedNormal >= 0.4 && claimedNormal <= 2.5, `Expected clamped normal claim, got ${claimedNormal}`);

frameBudget.beginFrame(1016.67, 16.67, true);
assert.equal(frameBudget.over(4.0), false);
assert.equal(frameBudget.claim(40, 0.4, 4.0), 40);

// 3) Adaptive pressure hysteresis converges under slow vs fast frames without oscillation
let simClock = 2000;
for (let i = 0; i < 40; i++) {
  simClock += 35;
  frameBudget.beginFrame(simClock, 16.67, false, simClock);
}
assert.ok(frameBudget.loadTier >= 1, `Expected elevated loadTier under 35ms frames, got ${frameBudget.loadTier}`);

for (let i = 0; i < 60; i++) {
  simClock += 16.5;
  frameBudget.beginFrame(simClock, 16.67, false, simClock);
}
assert.equal(frameBudget.loadTier, 0, 'Expected loadTier recovery to 0 under steady 16.5ms frames');

console.log('frame-budget: all contracts and hysteresis checks passed.');
