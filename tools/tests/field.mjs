import assert from 'node:assert/strict';
import {accumulator,fieldQueue} from '../../src/services/field.js';
import {gpuFamily} from '../../src/services/gpu-family.js';
const logs=[];
const a=accumulator((t,b)=>logs.push(b));
const car={x:-1,z:999};
const step=(n,active=true,walk=false)=>a.frame(n,car,active,walk,1280000);
step(0);a.skip();step(16);step(516);step(517,false);step(50000);step(50017);
a.reset(); step(100000); step(100025,true,true);
car.flying=true;step(100075);a.flush();a.flush();
assert.equal(logs.length,1);
const b=logs[0];
assert.equal(b.hist[10],1);
assert.equal(b.skips,1);
assert.equal(b.cells.length,3);
assert.deepEqual(b.cells[1].slice(0,6),[-1,1,1,0,3,533]);
assert.deepEqual(b.cells[1].slice(8),[1,1,500,1280000]);
assert.deepEqual(b.cells.map(c=>c[2]),[0,1,2]);
for(let i=1;i<=1250;i++) {car.x=(i%30)*500; step(100075+i*1000);}
a.flush();
for(const batch of logs){
  assert.ok(batch.cells.length<=24);
  assert.equal(batch.hist.reduce((s,c)=>s+c,0),batch.cells.reduce((s,c)=>s+c[4],0));
  assert.ok(JSON.stringify(batch).length<3800);
}
assert.deepEqual([...new Set(logs.flatMap(b=>b.cells.map(c=>c[3])))],[0,1,2,3,4]);
for(const [name,chip] of [['Adreno (TM) 610','adreno610'],['Mali-G76 MP10','maliG76'],['SwiftShader','software']]){
 const v={};gpuFamily({getContext:()=>({getExtension:()=>({}),getParameter:()=>name})},v);assert.equal(v.chip,chip);
}
console.log('Frame accounting, lifecycle boundaries, cell budgets, age bands and GPU labels passed');
import {createFrameProbe} from '../../src/services/frame-probe.js';
globalThis.document=new EventTarget();
const windows=[];
const probe=createFrameProbe({info:{render:{calls:30,triangles:500},memory:{textures:3}},domElement:Object.assign(new EventTarget(),{width:300,height:300}),getContext:()=>({})},null,{counts:a,probe:e=>windows.push(e)});
let now=0;
for(let i=0;i<12000;i++){
  if(i===50)probe.reset();
  now+=i===100 || i===350 || i===4500 || i===9300 ? 500:17;
  probe.begin(now,car,-1);probe.physics();probe.world();probe.draw();probe.end();
}
probe.dispose();
assert.equal(windows.filter(e=>e.kind==='random').length,4);
assert.deepEqual(windows.filter(e=>e.kind==='stall').map(e=>e.gap),[500,500,500]);
assert.ok(windows.every(e=>e.view===3 && e.gpuMs===undefined && e.post>0));
console.log('Probe window, unavailable GPU, reset and stutter limits passed');

const queue=fieldQueue();
queue.push({t:'batch',seq:1});
for(let i=0;i<100;i++)queue.push({t:'probe',seq:i+2,body:'x'.repeat(1300)});
const batch=queue.take();
assert.equal(batch[0].seq,1);
assert.equal(batch.at(-1).seq,101);
assert(batch.length<=16 && JSON.stringify(batch).length<=12288);
assert.deepEqual(queue.take(),[]);
console.log('Backlogged reports stay bounded and retain summaries');

import {netDeltas} from '../../src/services/field.js';
{
  const s={tx:5,combined:1,predictions:80,corrections:6,errorCm:123.4,sleepMs:420.2,x:12345};
  const next=netDeltas(()=>s);
  assert.deepEqual(next(),[5,1,80,6,123,420]);
  assert.equal(next(),undefined);
  s.tx=7; s.errorCm+=0.3;
  assert.deepEqual(next(),[2,0,0,0,1,0]);
  s.tx=1;
  assert.deepEqual(next(),[1,0,0,0,0,0]);
  assert.equal(netDeltas(()=>null)(),undefined);
  const street={lagChecks:4,lagMismatch:2,lagErrorMs:480,lagSevere:1,walkerRepairs:2,wreckRepairs:1,applied:3,ignored:1,expired:0,limited:0,id:123};
  const report=netDeltas(()=>s,()=>street);
  assert.deepEqual(report().slice(6),[4,2,480,1,2,1,3,1,0,0]);
  assert.equal(report(),undefined);
  street.lagChecks++;street.lagErrorMs+=10;
  assert.deepEqual(report(),[0,0,0,0,0,0,1,0,10,0,0,0,0,0,0,0]);
}
