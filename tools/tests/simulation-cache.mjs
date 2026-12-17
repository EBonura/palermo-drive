import assert from 'node:assert/strict';
import { walkerGrid } from '../../src/streetlife/walker-grid.js';
import { headingCache } from '../../src/traffic/heading-cache.js';

const grid = walkerGrid(), heading = headingCache();
let seed = 534, skipped = 0;
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
for (let step = 0; step < 400; step++) {
  const n = 1 + Math.floor(random() * 200);
  heading.reserve(n);
  grid.reset();
  const cells = [];
  for (let i = 0; i < n; i++) {
    const h = i % 3 ? random() * 100 - 50 : step % 2 ? -0 : 0;
    heading.set(i, h);
    heading.set(i, h);
    assert.equal(heading.sin[i], Math.sin(h));
    assert.equal(heading.cos[i], Math.cos(h));
    const x = Math.floor(random() * 80) - 40, z = Math.floor(random() * 80) - 40;
    cells.push({x,z});
    grid.add(x,z);
  }
  for (const p of cells) {
    if (!grid.isolated(p.x,p.z)) continue;
    skipped++;
    for (const q of cells) if (q !== p) assert.ok(Math.abs(q.x-p.x)>1 || Math.abs(q.z-p.z)>1);
  }
}
assert.ok(skipped > 10000);
console.log('Heading reuse, resizing, signed zero and walker exclusion passed.', skipped, 'isolated cases checked.');
