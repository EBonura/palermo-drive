// node tools/bench/tile-decode.mjs <build-directory> [previous-decoder.mjs]
// Keep I/O and equality checks out of the timer. Compare identical binary
// tiles with the immediate loader and the in-play loader including clock reads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as current from '../build/runtime/decode.js';

const [build, baseline] = process.argv.slice(2);
const dir = path.resolve(build, 'world/tiles');
const tiles = fs.readdirSync(dir).filter(f => f.endsWith('.bin')).sort()
  .map(f => new Uint8Array(fs.readFileSync(path.join(dir, f))));
assert(tiles.length);
const versions = { current };
if (baseline) {
  versions.previous = await import(pathToFileURL(path.resolve(baseline)).href);
  for (const bytes of tiles) {
    const expected = versions.previous.decode(bytes);
    assert.deepEqual(current.decode(bytes), expected);
    const it = current.decodeSteps(bytes, -1);
    let step;
    do { step = it.next(); } while (!step.done);
    assert.deepEqual(step.value, expected);
  }
}
console.log(tiles.length, 'tiles', baseline ? 'with identical decoded values' : '');
function stream(decoder, bytes) {
  // Disable waits between frames while retaining the loader's checkpoints.
  const it = decoder.decodeSteps(bytes, 1.5, { until: Infinity });
  return it.next().value;
}
const median = a => [...a].sort((a, b) => a - b)[a.length >> 1];
for (const [mode, read] of [['immediate', (decoder, bytes) => decoder.decode(bytes)], ['stream', stream]]) {
  const names = Object.keys(versions);
  const totals = {}, tails = {};
  for (const name of names) { totals[name] = []; tails[name] = []; }
  for (let repeat = 0; repeat < 11; repeat++) {
    names.reverse();
    for (const name of names) {
      const times = [];
      const decoder = versions[name];
      const start = performance.now();
      for (const bytes of tiles) {
        const t = performance.now();
        read(decoder, bytes);
        times.push(performance.now() - t);
      }
      const elapsed = performance.now() - start;
      if (repeat < 2) continue;
      totals[name].push(elapsed);
      tails[name].push(times.sort((a, b) => a - b)[Math.floor(times.length * .95)]);
    }
  }
  for (const name of names) console.log(mode, name,
    'median sweep ms', median(totals[name]).toFixed(2), 'median p95 tile ms', median(tails[name]).toFixed(3));
}
