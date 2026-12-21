import {test} from 'node:test';
import assert from 'node:assert/strict';
import {laneSchedule,mix} from './lane-schedule.js';

function split(rate=1,sample=6000){
  const start=40000-mix(7)%20000,now=start+4000;
  const flags={visible:false,blocked:false,valid:true};
  const owner={handle:1,x:50,z:0};
  const edge={a:0,b:1,len:100,dx:1,dz:0,w:6};
  const tile={done:true,x0:0,z0:0,edges:[edge],src:{data:{sharedLanes:[-7,0,20000,0,0,0,1000]}}};
  const s=laneSchedule({NX:[0,100],NZ:[0,0],version:1,tiles:new Map([[0,tile]])},
    (id,k,e)=>({id,route:[e],age:0}),null,null,()=>flags.visible,()=>flags.blocked?5:0);
  const step=elapsed=>s.update(50,0,now+elapsed,1);
  step(0);
  const [v]=s.active.values();
  v.parkingHold={speed:0,since:now};
  v.v=v.parkingGap=0;
  flags.blocked=true;
  const packet=(t,r)=>s.alignQueue(v,t,r,now,0,owner,false,()=>flags.valid);
  assert.ok(packet(sample,rate));
  return {s,v,flags,step,packet};
}

test('an occupied destination can clear before the next pose, in either direction',()=>{
  for(const sample of [2000,6000]){
    const {s,v,flags,step}=split(1,sample);
    assert.equal(s.junction.deviations.get(v).delta,sample-4000);
    step(160);
    assert.equal(v.x,40);
    flags.blocked=false;
    flags.visible=true;
    step(320);
    assert.equal(v.x,40);
    flags.visible=false;
    step(480);
    assert.equal(v.sampleTime,sample+480);
    assert.equal(v.v,10);
    assert.equal(s.junction.stats.recovered,1);
    assert.equal(s.junction.deviations.has(v),false);
    step(520);
    assert.equal(v.x,(sample+480)*.01);
  }
});

test('pending corrections cannot outlive ownership, a collision, a release or a trip',()=>{
  for(const reason of ['owner','reset','collision','release','trip','driver','expired','stolen']){
    const {s,v,flags,step,packet}=split(0,2000);
    flags.blocked=false;
    if(reason==='owner')flags.valid=false;
    if(reason==='reset')s.junction.invalidate();
    if(reason==='collision')v.fly={};
    if(reason==='driver')v.driverOut=true;
    if(reason==='release')packet(4000,1);
    if(reason==='trip')v.departureMs++;
    if(reason==='stolen')s.taken(v.streetId,60000);
    step(reason==='expired'?1200:200);
    assert.equal(s.junction.stats.recovered,0,reason);
    assert.equal(v.x,40,reason);
  }
});

test('a lone near-matched stop eases off and a rolling release clears it',()=>{
  const {v,step,packet}=split();
  v.parkingGap=Infinity;
  v.v=v.parkingHold.speed=10;
  assert.ok(packet(4000,0));
  step(50);
  assert.ok(v.v<10 && v.v>9);
  assert.ok(packet(4050,1));
  assert.equal(v.parkingHold.until,0);
  step(100);
  assert.ok(v.v>9.6);
});
