import assert from 'node:assert/strict';
import { walkSpeed, runSpeed, launchTicks, streetScanner, passengerId, streetId, walkPath, sampleWalk, roll } from '../../src/streetlife/street-walks.js';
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

for(const rate of [5,12,30,60,90,120]){
  const state={};
  let ticks=launchTicks(state,.125);
  for(let i=0;i<2*rate;i++)ticks+=launchTicks(state,1/rate);
  assert.equal(ticks,127);
  assert.equal(launchTicks(state,1/120),1);
  assert.equal(launchTicks(state,3600),27);
}
for(const [x,z] of [[-1661,-3267],[2024,2878],[-.01,.01]]){
  const visits=radius=>{
    const scan=streetScanner(), inside=new Set();
    for(let i=0;i<121;i++)scan(x,z,0,i===0,(a,b)=>{
      const id=streetId(a,b);
      const px=(a+.1+.8*roll(id,1))*2.5,pz=(b+.1+.8*roll(id,2))*2.5;
      if((x-px)**2+(z-pz)**2<=120**2)inside.add(id);
    },radius);
    return inside;
  };
  const all=visits(Infinity);
  assert(all.size>7000);
  assert.deepEqual(visits(120),all);
}
console.log('Shared flight steps at 5–120 FPS, replay offsets and full street scan coverage passed');

// Pace belongs to the walker, independent of their current crowd slot,
// direction or whether they rejoined after a hit. Sprint has its own seed.
const walk=[],run=[];
for (const id of ids) {
  const w=walkSpeed(id,1), r=runSpeed(id,1);
  assert(w>=.72 && w<1.28 && r>=.81 && r<1.19);
  assert.equal(w*2,walkSpeed(id,2));
  assert.equal(r*2,runSpeed(id,2));
  walk.push(w);
  run.push(r);
}
assert(Math.max(...walk)-Math.min(...walk)>.53);
assert(Math.max(...run)-Math.min(...run)>.36);
assert.equal(new Set(walk).size,ids.size);
assert.equal(new Set(run).size,ids.size);
console.log('Individual walk/run pace',ids.size,'stable identities');

// Resolve a late parking tile without clipping through the wall on the right.
{
  const {parkingExit}=await import('../../src/streetlife/street-walks.js');
  const parking=(x,z)=>Math.abs(x)>1 || Math.abs(z)>2;
  const wall=(x,z)=>x<=.7;
  assert.equal(parkingExit(2,0,0,0,()=>1,parking),null);
  assert.equal(parkingExit(0,0,0,0,wall,()=>false),null);
  const a=parkingExit(0,0,4,0,wall,parking);
  assert.ok(a && a.x<0 && parking(a.x,a.z));
  assert.deepEqual(a,parkingExit(0,0,4,0,wall,parking));
}
