import {test} from 'node:test';
import assert from 'node:assert/strict';
import {timetable,positionAt,railPoint,CAR_LENGTH} from '../../src/landmarks/train-motion.js';
import {TRAIN_PATHS} from '../../src/landmarks/train-paths.js';

test('short and long legs stop without teleporting or wrapping',()=>{
  const t=timetable({points:[[0,0],[0,200],[900,200]],stops:[85,270]});
  assert.equal(t.legs.length,6);
  for(const leg of t.legs){
    assert.equal(positionAt(t,leg.start),leg.a);
    assert.equal(positionAt(t,leg.start+leg.duration+3),leg.b);
  }
  const p={};
  railPoint(t,55,p);
  assert.ok(p.x===0 && Math.abs(p.z-55)<1e-8);
  railPoint(t,350,p);
  assert.deepEqual(p,{x:150,z:200});
});
for(const path of TRAIN_PATHS)test(path.name+' stays on its line through both turnarounds',()=>{
  const t=timetable(path);
  const dt=1/30;
  let last=positionAt(t,0),peak=0;
  for(let s=dt;s<=t.period*2;s+=dt){
    const d=positionAt(t,s);
    assert.ok(d>=1.5*CAR_LENGTH&&d<=t.end-1.5*CAR_LENGTH);
    peak=Math.max(peak,Math.abs(d-last)/dt);
    last=d;
  }
  assert.ok(peak>1&&peak<=(path.speed||19)+1e-5);
});
