// Run with node tools/bench/tile-runs.mjs. Both the hills and far city use
// 4 x 4 chunks. Simulate every subset being replaced by streamed detail.
import assert from 'node:assert/strict';
import { tileRuns } from '../../src/render/tile-runs.js';

const mesh = { userData: {} };
for (let mask = 0; mask < 65536; mask++) {
  const builder = tileRuns(mesh, 16);
  let cursor = 0;
  for (let i = 0; i < 16; i++) {
    const n = mask & (1 << i) ? (i + 1) * 6 : 0;
    builder.add(cursor, n, i % 4 * 500, (i >> 2) * 500, 500, 100, -60);
    cursor += n;
  }
  builder.finish();
  const { leanSub: boxes, leanRuns: runs } = mesh.userData;
  assert.equal(runs.n, 0);
  assert.equal(runs.frame, -1);
  let start = 0, seen = 0;
  for (let i = 0; i < boxes.length / 6; i++) {
    const p = 6 * i, x = boxes[p], z = boxes[p + 1], tile = (x + 4 * z) / 500;
    assert.equal(boxes[p + 2], x + 500);
    assert.equal(boxes[p + 3], z + 500);
    assert.equal(boxes[p + 4], 100);
    assert.equal(boxes[p + 5], -60);
    assert.equal(runs.start[i], start);
    assert.equal(runs.count[i], (tile + 1) * 6);
    seen |= 1 << tile;
    start += runs.count[i];
  }
  assert.equal(seen, mask);
  assert.equal(start, cursor);
  runs.frame = 1;
  runs.n = 16;
}
console.log('All 65,536 subsets matched their active tiles and index ranges.');
