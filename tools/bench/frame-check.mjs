import assert from 'node:assert/strict';
import { frameCheck } from '../../src/render/perf.js';

let now = 0, visibility;
const out = { style: {} };
globalThis.document = {
  createElement: () => out, body: { appendChild() {} },
  addEventListener(event, fn) { assert.equal(event, 'visibilitychange'); visibility = fn; },
};
globalThis.performance = { now: () => now };
const tick = frameCheck();
tick(true);
for (let i = 1; i <= 60; i++) { now = i * 1000 / 60; tick(true); }
assert.equal(out.textContent, '60.0 FPS · max 17 ms · >25 ms ×0');
now += 100;
tick(true);
for (let i = 0; i < 45; i++) { now += 20; tick(true); }
assert.equal(out.textContent, '46.0 FPS · max 100 ms · >25 ms ×1');
visibility();
now += 10000;
tick(true);
assert.equal(out.hidden, true);
for (let i = 0; i < 50; i++) { now += 20; tick(true); }
assert.equal(out.textContent, '50.0 FPS · max 20 ms · >25 ms ×0');
tick(false);
assert.equal(out.hidden, true);
console.log('Frame readout passes steady, stall, resume, and pause checks.');
