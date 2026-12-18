import assert from 'node:assert/strict';
import { passengerId, streetId, walkPath, sampleWalk, roll } from '../../src/streetlife/street-walks.js';
import { sharedDye } from '../../src/streetlife/crowd-wardrobe.js';

const ids=new Set();
const mask=(x,z)=>z>-11 && z<-1 && x<-2;
const path=(x,z)=>walkPath(streetId(x,z),x,z,mask,62.5,1.35,4);
const pose={}, other={};
for(let i=-60;i<-2;i++)for(let j=-10;j<-1;j++){
  const id=streetId(i,j);
  assert(id>0 && !ids.has(id)); ids.add(id);
  assert(roll(id,2)>=0 && roll(id,2)<1);
  const a=path(i,j), b=path(i,j);
  for(let k=0;k<300;k++){
    const t=1730000000+k/12;
    sampleWalk(a,t,pose);
    assert(mask(pose.x,pose.z));
    if(k%11===0){
      sampleWalk(b,t,other);
      assert.deepEqual(other,pose);
    }
  }
  sampleWalk(a,0,pose);
  sampleWalk(b,a.period,other);
  assert(Math.hypot(pose.x-other.x,pose.z-other.z)<1e-7);
}
assert.equal(sharedDye('kid',1),1);
assert.equal(sharedDye('beach_w',3),15);
assert.equal(sharedDye('dogwalker',2),0);
console.log(ids.size,'paths with negative coordinates, masks, stable IDs, cycle boundaries and clothing passed');

const p0=passengerId(303,100,-100,0), p1=passengerId(303,100,-100,1);
assert.notEqual(p0,p1);
assert.equal(p0,passengerId(303,100.1,-99.9,0));
assert(!ids.has(p0));
const exit=path(-45,-8);
exit.exitAt=1730000000;
assert.equal(sampleWalk(exit,exit.exitAt-.2,pose).distance,0);
assert.equal(sampleWalk(exit,exit.exitAt+.5,pose).distance,exit.speed*.5);
assert.equal(sampleWalk(exit,exit.exitAt+100,pose).distance,exit.speed*exit.travel);
