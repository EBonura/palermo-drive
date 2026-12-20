// Check every packed shadow, including padding needed by bilinear filtering.
import assert from 'node:assert/strict';
import {WIDTH, HEIGHT, runs} from '../../src/streetlife/walker-mask.js';

const data = Buffer.from(runs, 'base64');
const pixels = new Uint8Array(WIDTH * HEIGHT);
assert.deepEqual([WIDTH, HEIGHT, data.length % 2], [320, 1088, 0]);
let cursor = 0;
for (let i = 0; i < data.length; i += 2) {
  cursor += data[i];
  const end = cursor + data[i+1];
  assert.ok(end <= pixels.length);
  pixels.fill(1, cursor, end);
  cursor = end;
}
for (let angle = 0; angle < 8; angle++) {
  const shapes = new Set();
  for (let pose = 0; pose < 17; pose++) {
    let coverage = 0, key = '';
    for (let y = 0; y < 64; y++) {
      const offset = (pose * 64 + y) * WIDTH + angle * 40;
      for (let x = 0; x < 40; x++) {
        if (!pixels[offset + x]) continue;
        assert.ok(x && y && x < 39 && y < 63, 'mask touches its neighbour');
        coverage++;
        key += String.fromCharCode(y * 40 + x);
      }
    }
    assert.ok(coverage > 150 && coverage < 800, 'missing or damaged silhouette');
    shapes.add(key);
  }
  assert.ok(shapes.size >= 8, 'animation phases collapsed');
}
console.log('PASS 8 headings × 17 poses, no atlas bleed');
