// node tools/bench/fan-corners.mjs
// Test the actual hot loop up to the fan clipping step without a WebGL scene.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/render/engine-lean.js', import.meta.url), 'utf8');
const start = source.indexOf('    const ax =', source.indexOf('  function fanTest('));
const end = source.indexOf('    if (hi < -X', start);
assert.ok(start > 0 && end > start);
const project = new Function('x0', 'z0', 'x1', 'z1', 'fx', 'fz',
  'const camX = 0, camZ = 0;\n' + source.slice(start, end) + 'return [lo, hi];');

let seed = 72, projected = 0;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < 150000; i++) {
  const angle = i % 5 ? random() * Math.PI * 2 : i % 4 * Math.PI / 2;
  const fx = Math.cos(angle), fz = Math.sin(angle);
  const x = i % 13 ? random() * 400 - 200 : 0, z = i % 17 ? random() * 400 - 200 : 0;
  const u = x + (i % 7 ? random() * 100 : 0), v = z + (i % 11 ? random() * 100 : 0);
  const result = project(x, z, u, v, fx, fz);
  const depth = [], slopes = [];
  for (const a of [x, u]) for (const b of [z, v]) {
    const d = a * fx + b * fz;
    depth.push(d);
    slopes.push((b * fx - a * fz) / d);
  }
  if (Math.hypot(Math.max(0, x, -u), Math.max(0, z, -v)) < 1) assert.equal(result, 0);
  else if (Math.min(...depth) <= 0.1) assert.equal(result, Math.max(...depth) <= 0.1 ? 2 : 0);
  else {
    projected++;
    for (const [j, expected] of [Math.min(...slopes), Math.max(...slopes)].entries())
      assert.ok(Math.abs(result[j] - expected) <= 1e-12 * Math.max(1, Math.abs(expected)));
  }
}
console.log('Checked 150000 boxes including', projected, 'in front of the camera.');

// Compare the four fixed offsets with all eight corners of a box. Include
// boxes at nonzero offsets and normals parallel to the coordinate axes.
const viewStart = source.indexOf('  function outsideView(');
const viewEnd = source.indexOf('  function outsideCrown(', viewStart);
assert.ok(viewStart > 0 && viewEnd > viewStart);
const side = new Float64Array(16), corner = new Uint8Array(16);
const outside = new Function('side', 'corner',
  source.slice(viewStart, viewEnd) + 'return outsideView;')(side, corner);
const boxes = new Float32Array(6 * 16);
const rejected = [0, 0, 0, 0, 0];
for (let t = 0; t < 100000; t++) {
  const o = (t % 16) * 6;
  for (let i = 0; i < 3; i++) {
    const lo = o + [0, 1, 5][i], hi = o + [2, 3, 4][i];
    boxes[lo] = random() * 500 - 250;
    boxes[hi] = boxes[lo] + random() * 150;
  }
  let first = 4;
  for (let k = 0; k < 16; k += 4) {
    for (let i = 0; i < 3; i++) {
      side[k+i] = t % 7 || i === t % 3 ? random() * 2 - 1 : 0;
      corner[k+i] = side[k+i] < 0 ? [0, 1, 5][i] : [2, 3, 4][i];
    }
    side[k+3] = random() * 400 - 200;
    let max = -Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const x = boxes[o + (mask & 2)], z = boxes[o + (mask & 4 ? 3 : 1)], y = boxes[o + 4 + (mask & 1)];
      max = Math.max(max, side[k]*x + side[k+1]*z + side[k+2]*y + side[k+3]);
    }
    if (max < -0.5 && first === 4) first = k / 4;
  }
  rejected[first]++;
  assert.equal(outside(boxes, o), first !== 4);
}
assert.ok(rejected.every(n => n > 0));
console.log('Checked 100000 frustum decisions against all box corners.');
