// node tools/bench/mask-candidates.mjs
import assert from 'node:assert/strict';
import { maskLookup } from '../../src/core/raster-bits.js';

const step = 2.6;
let tested = 0, skipped = 0;
let seed = 6;
function random() {
  seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
for (const [x0,z0,w,h,k] of [[-500,0,500,500,1],[1000,-1000,500,500,1],[-3500,-10000,500,500,1],
  [-13,-39,37,43,1],[26,13,3,100,1],[0,0,73,51,2]]) {
  const bits = new Uint8Array(Math.ceil(w*h*k*k/8));
  const lookup = maskLookup(bits, [x0,z0,x0+w,z0+h], k);
  for (const density of [0,0.01,0.07,1]) {
    for (let i = 0; i < bits.length; i++) bits[i] = random() < density ? 1 << Math.floor(random()*8) : 0;
    const possible = lookup.candidates(step);
    for (let gx = Math.ceil(x0/step); gx*step < x0+w; gx++) {
      for (let gz = Math.ceil(z0/step); gz*step < z0+h; gz++) {
        tested++;
        if (possible(gx,gz)) continue;
        skipped++;
        // Exhaust every pixel the sample could touch, including partial
        // overlaps at the tile edges and bytes that straddle two rows.
        const left = Math.max(0, Math.floor(((gx-0.5)*step-x0)*k));
        const right = Math.min(w*k-1, Math.floor(((gx+0.5)*step-x0)*k));
        const top = Math.max(0, Math.floor(((gz-0.5)*step-z0)*k));
        const bottom = Math.min(h*k-1, Math.floor(((gz+0.5)*step-z0)*k));
        for (let x = left; x <= right; x++) for (let z = top; z <= bottom; z++)
          assert.equal(lookup(x0+(x+0.5)/k, z0+(z+0.5)/k), false);
      }
    }
  }
}
assert.ok(skipped && skipped < tested);
console.log({tested,skipped});

// All 24 original masks, including partially occupied final bytes, must
// retain the same early-out decisions as the previous per-byte traversal.
assert.equal(tested,448328);
assert.equal(skipped,298080);
