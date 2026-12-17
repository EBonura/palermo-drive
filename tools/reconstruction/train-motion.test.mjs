import {test} from 'node:test';
import assert from 'node:assert/strict';
import {timetable,positionAt,railPoint,CAR_LENGTH,forwardAt} from '../../src/landmarks/train-motion.js';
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

import {CENTRALE_TRACKS,CENTRALE_PLATFORMS} from '../../src/landmarks/centrale-data.js';
import {STATIONS} from '../../src/landmarks/station-data.js';
import fs from 'node:fs';

test('Centrale has ten terminal tracks, five islands and a service on track 6',()=>{
  assert.equal(CENTRALE_TRACKS.length,10);
  assert.equal(CENTRALE_PLATFORMS.length,5);
  const route=timetable(TRAIN_PATHS.find(p=>p.name==='Palermo Centrale'));
  const [x,z]=CENTRALE_TRACKS[5];
  const start=railPoint(route,0,{});
  assert.ok(Math.abs(Math.hypot(start.x-x,start.z-z)-32)<.1);
});
test('every station in the survey has a review camera',()=>{
  const views=JSON.parse(fs.readFileSync(new URL('./station-views.json',import.meta.url)));
  const names=new Set(views.map(v=>v.name));
  names.add('Centrale');
  assert.equal(names.size,24);
  assert.deepEqual(names,new Set(STATIONS.map(s=>s.name.replace(/^Palermo /,''))));
  for(const s of STATIONS)if(!s.underground)assert.ok(s.platforms.length,s.name);
});

test('marker lights only change ends while stopped, including after a full loop',()=>{
  for(const path of TRAIN_PATHS){
    const route=timetable(path);
    const half=route.legs.length/2;
    for(let i=0;i<route.legs.length;i++){
      const leg=route.legs[i], arrived=leg.start+leg.duration;
      const next=route.legs[i+1]?.start??route.period;
      assert.equal(forwardAt(route,leg.start),i<half);
      assert.equal(forwardAt(route,arrived),i<half);
      assert.equal(forwardAt(route,next-.1),i+1<half || next===route.period);
      assert.ok(Math.abs(positionAt(route,arrived-.1)-leg.b)<.001);
      assert.ok(Math.abs(positionAt(route,leg.start+.1)-leg.a)<.001);
    }
  }
});
