import assert from 'node:assert/strict';
import { atlasPlan } from '../../src/buildings/atlas-plan.js';
import { T, LAYERS } from '../../src/buildings/atlas-layers.js';
import { applyAtlasChunk, mipLayer, newMips } from '../../src/buildings/atlas-task.js';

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

// Worker chunks can omit a prefix, skip internal layers, or be entirely empty.
for (const levels of [null, newMips(8)]) {
  const base = new Uint8Array(T*T*4*8).fill(255);
  for (const level of levels || []) level.data.fill(255);
  function pixels(w) {
    const stride = w*w*4;
    return Uint8Array.from({length:stride*5},(_,i)=>2+Math.floor(i/stride));
  }
  applyAtlasChunk(base,levels,{from:2,data:pixels(T),left:[0,1,3,5,6],
    mips:levels?.map(m=>pixels(m.w)) || []});
  applyAtlasChunk(base,levels,{from:7,data:new Uint8Array(0),left:[4,5,6],mips:[]});
  for (const {w,data:out} of [{w:T,data:base},...(levels || [])]) {
    const stride = w*w*4;
    for (let i=0;i<8;i++) {
      const expected = i===2 || i===4 ? i : 255;
      assert.ok(out.subarray(i*stride,(i+1)*stride).every(c=>c===expected));
    }
  }
}
console.log('PASS sparse worker layers with and without mipmaps');

// No two threads may write the same atlas bytes. New unclassified
// painters can still be returned in the worker's dynamic 'left' list.
for (const layers of [LAYERS, [...LAYERS].reverse(), [{name:'g_arch'}], [{name:'new_layer'}]]) {
  const {page,jobs}=atlasPlan(layers);
  const indices=[...page];
  for (const {from,to} of jobs) {
    assert.ok(to>from && to-from<=8);
    for (let i=from;i<to;i++) indices.push(i);
  }
  assert.deepEqual(indices.sort((a,b)=>a-b),layers.map((_,i)=>i));
  assert.equal(page.length>0,layers.some(l=>l.name==='g_arch'));
}
