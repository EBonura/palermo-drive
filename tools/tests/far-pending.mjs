// node tools/tests/far-pending.mjs [--bench]
// Compare the live reveal counter against all chunks in the baked directory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({resolve(s,c,next) { return s === 'three' ? {url,shortCircuit:true} : next(s,c); }});
const T = await import('three');
const { createFarCity } = await import('../../src/city/context.js');
const data = readFileSync(new URL('../../assets/world/far.bin', import.meta.url));
const keys = new Set(), built = new Set(), root = new T.Group();
for (let n = data.readUInt16LE(6), i = 12 + data[5]*3; n > 0; n--, i+=6) {
  keys.add((100 + Math.floor(data.readInt16LE(i)/4))*1000 + 100 + Math.floor(data.readInt16LE(i+2)/4));
}
const city = createFarCity({
  root, T:500, nk:(i,j)=>i+'_'+j, mat:new T.MeshStandardMaterial(),
  url:'data:application/octet-stream;base64,'+data.toString('base64'),
  F:{nx:2,nz:2,s:1e5,x0:-5e4,z0:-5e4,h:[-8,-8,-8,-8]},
});
const side = 2000;
const left = key => (Math.floor(key/1000)-100)*side;
const top = key => (key%1000-100)*side;
function distance(key,x,z) {
  const dx=left(key)-x, dz=top(key)-z;
  return Math.hypot(Math.max(dx,0,-dx-side),Math.max(dz,0,-dz-side));
}
function scan(x,z,r,seen) {
  let n=0;
  for (const key of keys) if (!built.has(key) && distance(key,x,z)<=r) {
    const a=left(key), b=top(key);
    if (seen(a,b,a+side,b+side)) n++;
  }
  return n;
}
let checks=0;
function check(x,z,r) {
  const actual=[], expected=[];
  const view = list => (a,b,c,d) => {
    list.push(a,b,c,d);
    return checks%2 ? c>x : b<z;
  };
  assert.equal(city.missing(x,z,r,view(actual)),scan(x,z,r,view(expected)));
  assert.deepEqual(actual,expected);
  checks++;
}
assert.equal(city.missing(0,0,1000,()=>true),0);
await city.load();
assert.ok(city.loaded);
for (const key of keys) {
  const d = distance(key, 0, 0);
  for (const off of [-1e-8,0,1e-8]) check(0,0,Math.max(0,d+off));
}
function sync(x,z,r) {
  const seen = (a,b,c) => c>x;
  const ready = [...built].filter(key=>distance(key,x,z)<=r+1500);
  const rank = key => distance(key,x,z)+(left(key)+side>x?0:1e6);
  const todo = [...keys].filter(key=>!built.has(key)&&distance(key,x,z)<=r).sort((a,b)=>rank(a)-rank(b));
  function snapshot() {
    built.clear();
    for (const mesh of root.children) built.add(Number(mesh.name.slice('farcity_'.length)));
  }
  for (const _ of city.sync(x,z,r,seen)) {
    snapshot();
    // Changes to the reveal view while the same build task is suspended.
    check(x,z,r);
    check(x+400,z-300,r+450);
  }
  snapshot();
  assert.deepEqual([...built],[...ready,...todo]);
}
for (const args of [[0,0,5600],[6400,-4800,2100],[-5200,200,4000],[0,0,5600]]) {
  sync(...args);
  for (let i=0; i<500; i++) check(args[0]+i,args[1]-i*.4,args[2]+i*.25);
}
city.contextRestored();
built.clear();
check(0,0,5600);
check(400,0,1650);
sync(0,0,8900);
console.log({chunks:keys.size,checks});
if (process.argv.includes('--bench')) {
  const samples=[[],[]], seen=(x,z)=>x>0||z<0;
  const run = fn => {
    const t=performance.now();
    let sum=0;
    for (let i=0; i<10000; i++) sum+=fn((i%1200)-600,(i%1500)-750,8900+i%200,seen);
    return [performance.now()-t,sum];
  };
  for (let j=0;j<13;j++) {
    let value;
    for (const k of [j%2,1-j%2]) {
      const [t,n]=run(k?city.missing:scan);
      if (value!==undefined) assert.equal(n,value);
      value=n;
      if (j>=2) samples[k].push(t);
    }
  }
  console.log('10k reveal queries, median ms (scan, cached)',samples.map(s=>s.sort((a,b)=>a-b)[5]));
}
