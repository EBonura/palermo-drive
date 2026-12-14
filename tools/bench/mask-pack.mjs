// node tools/bench/mask-pack.mjs
import assert from 'node:assert/strict';
import { packAlpha, packSurface } from '../../src/core/mask-pack.js';

let seed = 19;
function pixels(n) {
  const px = new Uint32Array(n);
  for (let i = 0; i < n; i++) px[i] = seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return px;
}
function reference(px, shift) {
  const bits = new Uint8Array(Math.ceil(px.length / 8));
  for (let i = 0; i < px.length; i++)
    if (((px[i] >>> shift) & 255) > 127) bits[i >> 3] |= 1 << (i & 7);
  return bits;
}
for (const width of [1,2,3,7,8,9,17,500,1000,1023,1024,1025,2051]) {
  const height = 145, px = pixels(width * height);
  const bits = new Uint8Array(Math.ceil(px.length / 8));
  for (let y = 0; y < height; y += 128) for (let x = 0; x < width; x += 1024) {
    const w = Math.min(width - x, 1024), h = Math.min(height - y, 128);
    const band = new Uint32Array(w * h);
    for (let j = 0; j < h; j++) {
      const start = (y + j) * width + x;
      band.set(px.subarray(start, start + w), j * w);
    }
    packAlpha(bits, band, w, h, width, y * width + x);
  }
  assert.deepEqual(bits, reference(px, 24));
}
for (const sand of [false, true]) {
  const px = pixels(1000000);
  const masks = Array.from({ length: sand ? 3 : 2 }, () => new Uint8Array(px.length / 8));
  for (let i = 0; i < px.length; i += 50000)
    packSurface(masks[0], masks[1], masks[2], px.subarray(i, i + 50000), i);
  masks.forEach((bits, j) => assert.deepEqual(bits, reference(px, j * 8)));
}
console.log('Alpha bands and physics masks match the per-pixel reference');
