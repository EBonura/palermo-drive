import assert from 'node:assert/strict';
import {vendorSchedule, vendorPose, circuit} from './vendor-schedule.js';
import {VENDOR_ROUTES} from './vendor-routes.js';
const spawn=(vendorId,name)=>({vendorId,name});
const a=vendorSchedule(spawn),b=vendorSchedule(spawn);
const now=1797620000123;
let samples=0;
for(let id=0;id<VENDOR_ROUTES.length;id++){
  const c=circuit(id),p={},q={};
  for(let t=0;t<c.period;t+=.1){
    vendorPose(c,0,t*1000,p);
    vendorPose(c,0,t*1000+100,q);
    assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<.7,'route jump '+id);
    vendorPose(c,1,t*1000,q);
    assert.ok(Math.hypot(q.x-p.x,q.z-p.z)>5,'overlap '+id);
    samples++;
  }
  for(let slot=0;slot<3;slot++){
    const k=id*3+slot;
    vendorPose(c,slot,now,p);
    a.update(p.x,p.z,now-200);
    a.update(p.x,p.z,now);
    b.update(p.x+40,p.z-23,now);
    assert.deepEqual(a.get(k),b.get(k));
    assert.equal(a.get(k).x,p.x);
    assert.equal(b.get(k).z,p.z);
  }
}
const c=circuit(0),p=vendorPose(c,0,now,{});
a.taken(0,now);
a.update(p.x,p.z,now+50000);
assert.equal(a.get(0),undefined);
vendorPose(c,0,now+61000,p);
a.update(p.x,p.z,now+61000);
assert.ok(a.get(0));
console.log(VENDOR_ROUTES.length,'circuits,',samples,'movement samples, independent arrivals, theft and return passed');

// A private street may queue a food van. Joining shared traffic must
// discard that delay and match a client which arrived independently.
for(const hz of [15,30,60,120]) {
  const privateFleet=vendorSchedule((id,name)=>({vendorId:id,name,ty:{L:3,W:1.5}}));
  let ms=now;
  const route=circuit(150), shopper={};
  for(let i=0;i<500;i++){
    vendorPose(route,1,ms,shopper);
    const forward=vendorPose(route,1,ms+3000,{});
    if(shopper.v===4.2 && Math.hypot(shopper.x-forward.x,shopper.z-forward.z)>12.5)break;
    ms+=250;
  }
  const {x,z,h}=shopper,fx=Math.sin(h),fz=Math.cos(h);
  const van={ty:{L:4.4,W:1.7},v:0,x:x+fx*7,z:z+fz*7,h};
  const floor=()=>0;
  privateFleet.update(x,z,ms,[van],floor);
  const v=privateFleet.get(451);
  let oldX=v.x,oldZ=v.z;
  for(let i=1;i<=3*hz;i++){
    privateFleet.update(x,z,ms+1000*i/hz,[van],floor);
    assert.ok(Math.hypot(v.x-van.x,v.z-van.z)>3.7,'the vendor must stop short of the rear bumper');
    assert.ok(Math.hypot(v.x-oldX,v.z-oldZ)<5/hz,'no reverse teleport into the queue');
    oldX=v.x;oldZ=v.z;
  }
  assert.ok(v.localDelay>1000 && v.v<.1,'wait for the queue');
  for(let i=1;i<=hz;i++)privateFleet.update(x,z,ms+3000+i*1000/hz,[],floor);
  assert.ok(v.v>0 && v.v<4,'accelerate after the queue clears');
  privateFleet.update(x,z,ms+4200);
  const expected=vendorPose(route,1,ms+4200,{});
  assert.equal(v.x,expected.x);assert.equal(v.z,expected.z);
  assert.equal(v.localDelay,0);
}
