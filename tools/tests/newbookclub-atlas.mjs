// node tools/tests/newbookclub-atlas.mjs
// Check the compressed cast still has separate seated and writing cells.
// Regenerate the latter in memory and check the entire bitmap for drift.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sharp } from '../lpc/lib.mjs';
import { paintWriters, writerCells } from '../lpc/writers.mjs';

const index = JSON.parse(readFileSync('assets/peds/lpc/index.json'));
const original = await sharp('assets/peds/lpc/atlas.png').raw().toBuffer();
const cells = Object.values(index.writers).flat();
assert.equal(new Set(cells).size, writerCells);
const first = Math.min(...cells), [cw,ch] = index.cell, [width,height] = index.atlas;
assert.equal(width*height*4, original.length);
const copy = Buffer.from(original), rebuilt = structuredClone(index);
for (const n of cells) {
  const left = n % index.cols * cw, top = Math.floor(n/index.cols)*ch;
  for (let y = top; y < top+ch; y++) copy.fill(0, (y*width+left)*4, (y*width+left+cw)*4);
}
await paintWriters(rebuilt, copy, first, ...(index.crop || [12, 8]));
assert.deepEqual(rebuilt, index);
assert.ok(copy.equals(original), 'Writer cells should be reproducible');
await assert.rejects(paintWriters(rebuilt, copy, 0, 12, 8), /overlap/);
console.log(`${writerCells} writing cells reproduced at ${width}×${height}, separate from ${index.entries.length} cast entries`);
