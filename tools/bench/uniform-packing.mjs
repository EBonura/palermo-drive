// node tools/bench/uniform-packing.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color, Matrix3, Matrix4, Vector2, Vector3, Vector4 } from '../build/node_modules/three/build/three.core.js';
import { packUniforms } from '../build/uniform-packing.mjs';

const src = readFileSync(new URL('../build/node_modules/three/build/three.module.js', import.meta.url), 'utf8');
function compile(text) {
  const start = text.indexOf('function flatten( array, nBlocks, blockSize )');
  const end = text.indexOf('function arraysEqual(', start);
  assert.ok(start >= 0 && end > start);
  return new Function('const arrayCacheF32 = [];\n' + text.slice(start, end) + '\nreturn flatten;')();
}
const packed = packUniforms(src);
assert.notEqual(packed, src);
const before = compile(src), after = compile(packed);
for (const [Type, width] of [[Vector2,2], [Vector3,3], [Color,3], [Vector4,4], [Matrix3,9], [Matrix4,16]]) {
  for (const count of [1, 2, 9]) {
    const values = Array.from({ length: count }, () => new Type());
    for (let frame = 0; frame < 100; frame++) {
      const flat = Array.from({ length: count * width }, (_, i) => Math.sin(i - frame) * frame);
      values.forEach((obj, i) => obj.fromArray(flat, i * width));
      const expected = before(values, count, width);
      assert.deepEqual(after(values, count, width), expected);
      for (const arr of [flat, Float32Array.from(flat)]) {
        assert.equal(before(arr, count, width), arr);
        assert.equal(after(arr, count, width), arr);
      }
    }
  }
}
const shadow = new Matrix4();
shadow.toString = () => { throw Error('matrix coerced to a string'); };
assert.deepEqual(after([shadow], 1, 16), Float32Array.from(shadow.elements));
console.log('Uniform packing matched Three for 1,800 object batches and 3,600 flat inputs.');
