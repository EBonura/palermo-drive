import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { PALETTE, terrainBuffers, terrainTask, terrainVertices } from '../../src/terrain-task.js';

const attrs = Object.keys(terrainBuffers(0));
const tile = () => ({ n: 3, step: 5, x0: 0, z0: 0, urban: 0.3, uvs: 0.125,
  lat: Float64Array.from({ length: 25 }, (_, i) => 4 + i * 0.4), pvf: null, rdf: null,
  pavez: [], tint: null, gt: null, gr: { x0: 100, x1: 101, z0: 100, z1: 101 },
  hist: [2200, 3000], pal: Float64Array.from({ length: PALETTE.length * 3 }, (_, i) => (i % 7) * 0.11) });
const grid = terrainTask(tile()), withSkirt = terrainTask({ ...tile(), capacity: 21 });
for (const name of attrs) {
  const expected = grid.value[name], actual = withSkirt.value[name];
  assert.deepEqual(actual.subarray(0, expected.length), expected, name + ' vertex data');
  assert.ok(actual.subarray(expected.length).every(value => value === 0), name + ' starts with an empty skirt');
  assert.ok(withSkirt.transfer.includes(actual.buffer), name + ' transferred directly');
}

// A row exactly on a cover's lower edge uses the first of overlapping polygons.
const patch = { x0: 4, x1: 6, z0: 5, z1: 7, s: 1, cover: 'green',
  poly: Float64Array.of(4, 5, 6, 5, 6, 7, 4, 7), col: { r: 0.1, g: 0.8, b: 0.2 } };
const overlap = { ...patch, col: { r: 0.8, g: 0.2, b: 0.1 } };
const firstCover = terrainTask({ ...tile(), tint: [patch] }).value.col;
const both = terrainTask({ ...tile(), tint: [patch, overlap] }).value.col;
assert.deepEqual(both, firstCover, 'overlapping terrain cover preserves precedence');
assert.notDeepEqual(both.subarray(12, 15), grid.value.col.subarray(12, 15), 'lower bounding edge still paints the vertex');
assert.deepEqual(both.subarray(0, 9), grid.value.col.subarray(0, 9), 'earlier grid row remains outside the cover');
assert.deepEqual(both.subarray(18, 27), grid.value.col.subarray(18, 27), 'later grid row remains outside the cover');

// A browser without workers can build the same vertices directly from ground
// samples and yield between them. The lattice covers one extra cell per edge.
const input = { ...tile(), tint: [patch] };
const ground = (x, z) => input.lat[(z / input.step + 1) * 5 + x / input.step + 1];
const lowerGround = (x, z, y) => y - (x + z) / 100;
const lowY = Float64Array.from({ length: 9 }, (_, i) => {
  const x = (i % 3) * input.step, z = Math.floor(i / 3) * input.step;
  return lowerGround(x, z, ground(x, z));
});
const sliced = terrainVertices({ ...input, lat: null }, () => true, ground, lowerGround);
for (let i = 0; i < lowY.length; i++) assert.equal(sliced.next().done, false, 'yields after each vertex');
const result = sliced.next();
assert.equal(result.done, true);
const expected = terrainTask({ ...input, lowY }).value;
for (const name of attrs) assert.deepEqual(result.value[name], expected[name], name + ' direct ground parity');

globalThis.location = { search: '?workers=1' };
globalThis.OffscreenCanvas = class {};
let worker;
globalThis.Worker = class {
  constructor() { worker = this; }
  postMessage(message, transfer) { this.message = structuredClone(message, { transfer }); }
  terminate() { this.closed = true; }
  finish() {
    const { id, payload } = this.message, result = terrainTask(payload);
    this.onmessage({ data: { id, value: structuredClone(result.value, { transfer: result.transfer }) } });
  }
  crash() { this.onerror({ preventDefault() {} }); }
};

const pool = await import('../../src/work-pool.js');
const done = new AbortController(), sent = tile();
const successful = pool.run('terrain', { ...sent, capacity: 21 }, [sent.lat.buffer], done.signal);
assert.equal(sent.lat.byteLength, 0, 'live input handed to worker');
assert.equal(getEventListeners(done.signal, 'abort').length, 1);
worker.finish();
assert.deepEqual(await successful, withSkirt.value);
assert.equal(getEventListeners(done.signal, 'abort').length, 0, 'completed task releases abort listener');

const bad = tile(), badSignal = new AbortController();
await assert.rejects(pool.run('terrain', { ...bad, cannotClone() {} }, [bad.lat.buffer], badSignal.signal), { name: 'DataCloneError' });
assert.ok(bad.lat.byteLength > 0, 'a synchronous post failure leaves the input intact');
assert.equal(getEventListeners(badSignal.signal, 'abort').length, 0, 'synchronous post failure releases abort listener');

const activeAbort = new AbortController(), queuedAbort = new AbortController();
const inFlight = pool.run('terrain', tile(), [], activeAbort.signal);
const idle = tile(), queued = pool.run('terrain', idle, [idle.lat.buffer], queuedAbort.signal);
queuedAbort.abort(); activeAbort.abort();
await assert.rejects(queued, { name: 'AbortError' });
await assert.rejects(inFlight, { name: 'AbortError' });
assert.ok(idle.lat.byteLength > 0, 'cancelled queued task holds intact input');
worker.finish();

const active = tile(), waiting = tile();
const lost = pool.run('terrain', active, [active.lat.buffer]);
const waitingResult = pool.run('terrain', waiting, [waiting.lat.buffer]);
worker.crash();
await assert.rejects(lost, /taking ownership/);
assert.equal(pool.usesWorkers(), false);
assert.equal(worker.closed, true);
assert.ok(waiting.lat.byteLength > 0, 'queued transfer is not detached by worker failure');
assert.deepEqual(await waitingResult, grid.value);
assert.deepEqual(await pool.run('terrain', tile()), grid.value, 'worker-off fallback retains exact output');

const untransferredPool = await import('../../src/work-pool.js?untransferred');
const recover = untransferredPool.run('terrain', tile());
worker.crash();
assert.deepEqual(await recover, grid.value, 'untransferred in-flight work replays locally on worker failure');

const brokenResultPool = await import('../../src/work-pool.js?broken-result');
const undecodable = tile(), badMessage = brokenResultPool.run('terrain', undecodable, [undecodable.lat.buffer]);
worker.onmessageerror();
await assert.rejects(badMessage, /taking ownership/);
assert.equal(undecodable.lat.byteLength, 0, 'an undecodable worker reply cannot return detached input');

globalThis.Worker = class {
  constructor() { throw new Error('module workers unavailable'); }
};
const unavailablePool = await import('../../src/work-pool.js?unavailable');
const notSent = tile();
assert.deepEqual(await unavailablePool.run('terrain', notSent, [notSent.lat.buffer]), grid.value);
assert.ok(notSent.lat.byteLength > 0, 'failure to create a worker leaves its queued input intact');

console.log('Terrain worker handoff, buffer ownership, cancellation and CPU fallback verified.');
