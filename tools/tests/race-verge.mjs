import assert from 'node:assert/strict';
import {fitRaceFan} from '../../src/streetlife/race-verge.js';

const people=Array.from({length:4},()=>({anchorX:0,anchorZ:0,x:0,z:0,outX:1,outZ:0,margin:2}));
const height=(x,z)=>x+.25*z;
const blocked=()=>0;
const pavement=(x,z)=>Math.abs(x)<.6?0:x<0?3:x>1?1:2;
fitRaceFan(people,0,blocked,height);
assert.equal(people[0].fitted,undefined);
for(let i=0;i<people.length;i++) {
  fitRaceFan(people,i,pavement,height);
  const {x,y,z,px,pz}=people[i];
  assert.equal(pavement(x,z),1);
  assert.equal(y,height(x,z));
  assert.equal(x,px);
  assert.equal(z,pz);
  for(const q of people.slice(0,i)) assert.ok(Math.hypot(q.x-x,q.z-z)>=.78);
}
const prev=structuredClone(people);
for(let i=0;i<people.length;i++) fitRaceFan(people,i,pavement,height);
assert.deepEqual(prev,people);
fitRaceFan(people,0,(x,z)=>x>2?1:0,height);
assert.ok(people[0].x>2);
console.log('Late pavement, spacing, crossings and parked obstruction passed');
