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

const trip = frameCheck(true);
const drive = (gap, x = 10, z = 20, height = 0, work = 7) => {
  now += gap;
  trip(true, now - work, { x, z, flying: height > 0, agl: height });
};
drive(0);
drive(100, 123.8, -57.8);
for (let i = 0; i < 95; i++) drive(20);
assert.match(out.textContent, /2s · 48.0 FPS · >25 ×1\nmax 100 ms · loop 7 ms · \(124,-58\)/);
trip(false);
drive(8000);
for (let i = 0; i < 50; i++) drive(20);
assert.match(out.textContent, /1s · 50.0 FPS · >25 ×0\nmax 20 ms · loop 7 ms · \(10,20\)/);
console.log('Trip readout retains the slowest frame and resets on pause.');
assert.doesNotMatch(out.textContent, /3s low/);
for (let i = 0; i < 75; i++) drive(40, 1200 - i, -100, 23.6, i < 25 ? 10 : 13);
assert.match(out.textContent, /3s low 25.0 FPS · \(1151,-100\)/);
for (let i = 0; i < 150; i++) drive(20);
assert.match(out.textContent, /3s low 25.0 FPS · \(1151,-100\)/);
assert.match(out.textContent, /loop 12.0 ms · 24 m AGL/);
visibility();
drive(5000);
for (let i = 0; i < 150; i++) drive(20);
assert.match(out.textContent, /3s low 50.0 FPS · \(10,20\)/);
assert.match(out.textContent, /loop 7.0 ms · 0 m AGL/);
