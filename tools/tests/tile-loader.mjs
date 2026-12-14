// node tools/tests/tile-loader.mjs
import assert from 'node:assert/strict';
import { encode } from '../build/codec.mjs';
import { loadBlobs } from '../build/runtime/loader.js';

const frames = new Map(), timers = new Map();
let now = 0, id = 0, hurry = false;
const schedule = queue => fn => { queue.set(++id, fn); return id; };
const flush = () => new Promise(resolve => setImmediate(resolve));
globalThis.requestAnimationFrame = schedule(frames);
globalThis.cancelAnimationFrame = key => frames.delete(key);
globalThis.setTimeout = schedule(timers);
globalThis.clearTimeout = key => timers.delete(key);
globalThis.performance = { now: () => (now += 0.125) };
const data = Array.from({ length: 5 }, (_, tile) => ({
  buildings: Array.from({ length: 70 }, (_, i) => ({ id: 'w' + (tile*100 + i), h: i / 10 })),
  streets: { paving: Array.from({ length: 16 }, (_, i) => [i, tile, i + 2]) }
}));
const files = data.map(d => Uint8Array.from(encode(d)));
globalThis.window = {
  __pdHurry: () => hurry,
  fetch: async url => {
    const i = Number(url.match(/tiles\/(\d+)\.bin$/)[1]);
    return { ok: true, url, arrayBuffer: async () => files[i].buffer };
  }
};
await loadBlobs('', [], { tiles: true });
const read = async i => (await window.fetch('/world/tiles/' + i + '.json')).json();
const batch = () => Promise.all(data.map((_, i) => read(i)));
const advance = async queue => {
  assert.equal(frames.size, 1);
  assert.equal(timers.size, 1);
  now = 0;
  queue.values().next().value();
  await flush();
};
const first = batch();
await flush();
let turns = 0;
while (frames.size) {
  // One shared deadline plus at most one clock check per waiting job.
  assert.ok(now <= 2.25, 'decode budget multiplied by concurrent arrivals');
  assert.ok(++turns < 20);
  await advance(turns % 2 ? timers : frames);
}
assert.ok(turns > 1);
assert.equal(timers.size, 0);
assert.deepEqual(await first, data);

const second = batch();
await flush();
hurry = true;
await advance(frames);
assert.equal(frames.size + timers.size, 0);
assert.deepEqual(await second, data);
assert.deepEqual(await batch(), data);
assert.equal(frames.size + timers.size, 0);
console.log('Five concurrent tiles shared a frame budget, resumed by timer or frame, and finished during loading.');
