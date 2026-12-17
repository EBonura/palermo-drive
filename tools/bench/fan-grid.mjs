// node tools/bench/fan-grid.mjs
import assert from 'node:assert/strict';
import { createFanGrid } from '../../src/render/fan-grid.js';

const cells = 125, empty = -1e9;
const grid = createFanGrid(cells, empty);
const { update, heights, width } = grid;
const grids = new Map(), key = (i, j) => (i + 2048) * 4096 + j + 2048;
function set(i, j, base) {
  grids.set(key(i, j), Float32Array.from({ length: cells * cells }, (_, n) => base + n));
}
function check(i, j) {
  update(grids, key, i - 1, j - 1);
  const version = grid.version;
  update(grids, key, i - 1, j - 1);
  assert.equal(grid.version, version);
  let highest = empty;
  for (let z = 0; z < width; z++) for (let x = 0; x < width; x++) {
    const g = grids.get(key(i - 1 + Math.floor(x / cells), j - 1 + Math.floor(z / cells)));
    highest = Math.max(highest, heights[z * width + x]);
    assert.equal(heights[z * width + x], g ? g[(z % cells) * cells + x % cells] : empty);
  }
  assert.equal(grid.highest, highest);
}
check(0, 0);
for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(i, j, (i * 5 + j) * 20000);
check(0, 0);
check(-1, 1);
grids.delete(key(0, 0));
check(-1, 1);
set(0, 0, 900000);
check(-1, 1);
check(1, -1);
check(-12, 17);
check(0, 0);
grids.clear();
check(0, 0);
console.log('All nine slots match after crossing, replacing, dropping and reloading tiles.');
