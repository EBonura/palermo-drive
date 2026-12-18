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
