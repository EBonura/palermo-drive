// Exercise the real field queue, gating and lifecycle without network access.
import assert from 'node:assert/strict';
import { createFrameProbe } from '../../src/services/frame-probe.js';

Object.assign(globalThis, {
  document: Object.assign(new EventTarget(), {hidden:false,querySelector:()=>null}),
  addEventListener(){}, screen:{}, matchMedia:()=>({matches:true}),
  location:{hostname:'localhost'}, __PD_FIELD__:'https://joinlog-stg-local.invalid/e'
});
const {field:stage} = await import('../../src/services/field.js?stage');
globalThis.__PD_FIELD__='https://joinlog.invalid/e';
const {field} = await import('../../src/services/field.js?live');
assert.equal(stage.queueProbe,true);
assert.equal(field.queueProbe,true);

let time=0, fences=0, reads=0, deletes=0, timers=0, queryDeletes=0, status=1, timer=false;
const gl={
  SYNC_GPU_COMMANDS_COMPLETE:1, TIMEOUT_EXPIRED:1, ALREADY_SIGNALED:2, CONDITION_SATISFIED:3,
  getExtension:k=>timer && k.startsWith('EXT_') ? {} : null,
  fenceSync(){fences++;return {};},
  clientWaitSync(_,flags,timeout){assert.equal(flags,0);assert.equal(timeout,0);reads++;return status;},
  deleteSync(){deletes++;},
  createQuery(){timers++;return {};},
  deleteQuery(){queryDeletes++;},
  beginQuery(){},endQuery(){},getParameter(){return false;},
  QUERY_RESULT_AVAILABLE:4,getQueryParameter(_,flag){return flag===4?true:2500000;}
};
const canvas=Object.assign(new EventTarget(),{width:844,height:390});
const renderer={getContext:()=>gl,domElement:canvas,info:{render:{calls:50,triangles:40},memory:{textures:8}}};
const car={x:1,z:2,vf:5};
field.ready(renderer);
const p=createFrameProbe(renderer,null,field);
function tick(){
  field.frame(time,car,true,false);
  p.begin(time,car,0);p.physics();p.world();p.draw();p.scene();p.end();
  time+=20;
}
function sample(){
  for(let i=0;i<3500;i++){
    tick();
    if(i%25===0){
      const row=field.take(false).find(x=>x.t==='probe');
      if(row)return row;
    }
  }
  assert.fail('missing baseline');
}
for(status of [1,2,3,4]){
  const row=sample();
  assert.equal(row.kind,'random');
  assert.equal(row.queueBusy,[null,1,0,0,undefined][status]);
  assert.ok(!('gpuMs' in row));
}
assert.deepEqual([fences,reads,deletes],[4,6,4]);
// A pending sample can't cross a tab suspension.
for(let i=0;i<3500 && fences===4;i++)tick();
p.reset();
assert.deepEqual([fences,reads,deletes],[5,6,5]);
for(timer of [true,true,false]){
  canvas.dispatchEvent(new Event('webglcontextlost'));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  status=1;
  const row=sample();
  assert.equal(row.gpuMs,timer?2.5:undefined);
  assert.equal(row.queueBusy,timer?undefined:1);
}
p.dispose();
timer=true;
canvas.dispatchEvent(new Event('webglcontextrestored'));
assert.deepEqual([timers,queryDeletes],[2,2]);
console.log('Sparse GPU queue proxy, missing/failed fence, timer restoration, production and staging gating and field transport passed');
assert.equal(field.timing,true);
assert.equal(stage.timing,true);
timer=false;
const extended=createFrameProbe(renderer,null,{...field,timing:true});
for (const duration of [0,1,2,3,4]) {
  const before=reads;
  let row;
  for(let i=0;i<3500 && !row;i++){
    field.frame(time,car,true,false);
    status=duration===4?4:reads-before<duration?1:2;
    extended.skip();
    extended.begin(time,car,0);extended.physics();extended.world();extended.draw();extended.scene();extended.end();
    time+=20;
    if(i%25===0)row=field.take(false).find(x=>x.t==='probe');
  }
  assert.equal(row.queueFrames,duration===4?undefined:duration);
  assert.equal(row.skips,1);
  assert.ok(row.outsideMs>=0 && row.entryMs>=0 && row.nextEntryMs>=0);
}
extended.dispose();
assert.equal(fences,deletes);
