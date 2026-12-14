import assert from 'node:assert/strict';
import { T } from '../../src/buildings/atlas-layers.js';
import { mipLayer, newMips } from '../../src/buildings/atlas-task.js';

// The WebGL sRGB array uses a 12-bit lookup on linear-light means.
// Compare every channel against a scalar reference, including transparent
// ironwork, saturated highlights and nonzero array layer offsets.
const lin = Float32Array.from({length:256},(_,i)=>{
  const c = i/255;
  return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
});
function srgb(sum) {
  const l = Math.round(sum*4095/4)/4095;
  return Math.round(255*(l <= .0031308 ? l*12.92 : 1.055*l**(1/2.4)-.055));
}
let seed = 42;
const data = Uint8Array.from({length:T*T*4*2},()=> (seed = Math.imul(seed,1664525)+1013904223 >>> 0) >>> 24);
data.fill(255,T*T*4,T*T*5);
const mips = newMips(2);
mipLayer(data,mips,1);
let source = data.subarray(T*T*4);
for (const {w,data:out} of mips) {
  const offset = w*w*4;
  assert.ok(out.subarray(0,offset).every(c=>c===0));
  const expected = new Uint8Array(offset);
  for (let y=0;y<w;y++) for (let x=0;x<w;x++) for (let ch=0;ch<4;ch++) {
    let sum = 0;
    for (let dy=0;dy<2;dy++) for (let dx=0;dx<2;dx++) {
      const c = source[((2*y+dy)*w*2+2*x+dx)*4+ch];
      sum += ch===3 ? c : lin[c];
    }
    expected[4*(y*w+x)+ch] = ch===3 ? Math.round(sum/4) : srgb(sum);
  }
  assert.deepEqual(out.subarray(offset),expected);
  source = expected;
}
console.log('All atlas mip levels match the sRGB reference');
