import assert from 'node:assert/strict';
import { createTumble,tumble } from '../../src/streetlife/tumble.js';
const bones=Array.from({length:13},()=>({
  position:{set(...p){this.p=p;}}, rotation:{set(...p){this.p=p;}}
}));
function sample(state,t,id=713,side=1) {
  tumble(state,bones,t,1.6,side*t*5,id);
  const pose=bones.flatMap(b=>b.rotation.p);
  assert.ok(pose.every(v=>Number.isFinite(v)&&Math.abs(v)<Math.PI));
  return pose;
}
const a=createTumble(), b=createTumble();
for (let i=0;i<45;i++) {
  sample(a,i/30);
  sample(a,(i+.5)/30);
  sample(b,i/30);
}
const p=sample(a,1.5);
assert.deepEqual(p,sample(a,1.5));
assert.deepEqual(p,sample(b,1.5));
assert.deepEqual(p,sample(createTumble(),1.5));
assert.notDeepEqual(p,sample(b,1.5,50));
assert.notDeepEqual(p,sample(b,1.5,713,-1));
assert.deepEqual(sample(a,.2),sample(createTumble(),.2));
assert.deepEqual(sample(b,1.6,50),sample(a,1.6));
assert.deepEqual(sample(a,1.6),sample(a,2.6));
console.log('PASS tumble at 30/60 Hz, mirror redraw, late join, identity, direction, reset, landing');
