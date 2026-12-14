// node tools/bench/shore-distance.mjs
import assert from 'node:assert/strict';
import { scratchFor, signedDistanceGen } from '../../src/environment/shore-distance.js';

// Compare the streaming transform against the nearest opposite pixel,
// including runs touching the map edge and scratch reused across masks.
let masks = 0, pixels = 0;
function check(w, h, k, limit, count) {
  const land = new Uint8Array(w * h), out = new Float32Array(w * h), scratch = scratchFor(w, h);
  let seed = 13;
  for (let mask = 0; mask < count; mask++) {
    for (let i = 0; i < land.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      land[i] = land.length <= 12 ? (mask >> i) & 1 : +(seed / 2 ** 32 < (mask % 11) / 10);
    }
    const gen = signedDistanceGen({ w, h, land, k }, limit, out, scratch);
    while (!gen.next().done) {}
    assert.equal(scratch.uniform, land.includes(1 - land[0]) ? 0 : land[0] ? -limit : limit);
    for (let i = 0; i < land.length; i++) {
      let best = Infinity;
      for (let j = 0; j < land.length; j++) {
        if (land[i] === land[j]) continue;
        const dx = i % w - j % w, dy = Math.floor(i / w) - Math.floor(j / w);
        best = Math.min(best, dx * dx + dy * dy);
      }
      const d = Math.min(limit, (Math.fround(Math.sqrt(best)) - 0.5) * (1 / k));
      assert.equal(out[i], Math.fround(land[i] ? -d : d), `mask ${mask}, pixel ${i}`);
      pixels++;
    }
    masks++;
  }
}
check(4, 3, 1 / 3, 120, 4096);
check(1, 12, 1 / 32, 100, 4096);
check(12, 1, 1 / 2, 8, 4096);
check(37, 19, 1 / 3, 15, 64);
console.log(`${pixels} distances across ${masks} masks match brute force.`);
