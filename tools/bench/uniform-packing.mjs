// node tools/bench/uniform-packing.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color, Matrix3, Matrix4, Vector2, Vector3, Vector4 } from '../build/node_modules/three/build/three.core.js';
import { packUniforms, bindBuiltinUniforms } from '../build/uniform-packing.mjs';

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

// Exercise the actual list builder, including shaders with only one
// shared sampler. The other uniforms must keep Three's relative order.
function listBuilder(text) {
  const start = text.indexOf('static seqWithValue( seq, values )');
  const end = text.indexOf('\n\n}', start);
  assert.ok(start > 0 && end > start);
  return new Function('return class { ' + text.slice(start, end) + ' }.seqWithValue;')();
}
const originalList = listBuilder(src), orderedList = listBuilder(packed);
for (const names of [
  ['map', 'envMap', 'color', 'dfgLUT', 'uCloudTex'],
  ['dfgLUT', 'normalMap', 'map', 'envMap', 'roughness'],
  ['map', 'alphaTest', 'uCloudTex', 'normalMap', 'color'],
]) {
  const seq = Object.freeze(names.map(id => Object.freeze({ id })));
  for (let mask = 0; mask < 1 << seq.length; mask++) {
    const values = Object.fromEntries(names.filter((_, i) => mask & (1 << i)).map(id => [id, {}]));
    const expected = originalList(seq, values);
    const priority = u => u.id === 'envMap' ? 0 : u.id === 'dfgLUT' ? 1 : 2;
    expected.sort((a, b) => priority(a) - priority(b));
    const got = orderedList(seq, values);
    assert.equal(got.length, expected.length);
    got.forEach((u, i) => assert.equal(u, expected[i]));
  }
}
console.log('Shared sampler order and all 96 active uniform subsets passed.');

// Exercise the generated upload path with live values and a reordered
// sampler list, then replace a wrapper as a custom shader can do.
const bound = bindBuiltinUniforms(packed);
assert.ok(bound.includes('seq.pdRefs'));
const upload = new Function('return class { ' + bound.slice(bound.indexOf('static upload('),
  bound.indexOf('static seqWithValue(')) + ' }.upload')();
const bind = new Function('materialProperties', 'progUniforms', 'WebGLUniforms',
  bound.slice(bound.indexOf('materialProperties.uniformsList = WebGLUniforms.seqWithValue('),
    bound.indexOf('return materialProperties.uniformsList;')).trim().replace(/}$/, ''));
for (const pdBind of [false,true]) {
  const seen = [];
  const uniforms = {map:{value:1},envMap:{value:2},color:{value:3,needsUpdate:false}};
  const seq = Object.keys(uniforms).map(id=>({id,setValue(_,value){seen.push(value)}}));
  const props = {pdBind,uniforms};
  bind(props,{seq},{seqWithValue:orderedList});
  upload(null,props.uniformsList,uniforms);
  if(!pdBind) uniforms.map = {value:4};
  else uniforms.map.value = 4;
  uniforms.color.needsUpdate = true;
  upload(null,props.uniformsList,uniforms);
  assert.deepEqual(seen,[2,1,2,4,3]);
}
console.log('Live uniform values, custom replacements and sampler order passed.');
