import test from 'node:test';
import assert from 'node:assert/strict';
import { laneSchedule,mix } from './lane-schedule.js';

const departure=40000-mix(7)%20000;
function schedule(reverse=false,kind=0,stop=[],arrive){
  const tiles=[0,1].map(a=>[a,{
    done:true,x0:a*100,z0:0,
    edges:[{a,b:a+1,len:100,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-7,kind,20000,1,a*1000,0,1000,...stop]}}
  }]);
  const G={NX:[0,100,200],NZ:[0,0,0],version:1,tiles:new Map(reverse?tiles.reverse():tiles)};
  return laneSchedule(G,(id,kind,e)=>({id,age:0,route:[e]}),null,arrive);
}
test('shared departure survives tile crossings and reversed load order',()=>{
  const a=schedule(),b=schedule(true);
  a.update(100,0,departure+9900,60);
  const [v]=a.active.values();
  assert.equal(v.x,99);
  for(const s of [a,b]){
    s.update(100,0,departure+10100,60);
    assert.equal(s.active.get(v.id).x,101);
  }
  a.taken(v.id,departure+10100);
  a.update(100,0,departure+10200,60);
  assert.equal(a.active.size,0);
  a.update(100,0,departure+70200,60);
  assert.equal(a.active.size,1);
});
test('bus dwell starts once at the shared arrival time even on late join',()=>{
  const times=[];
  const s=schedule(false,4,[500],(v,at)=>times.push(at));
  s.update(50,0,departure+6100,60);
  s.update(50,0,departure+7100,60);
  assert.deepEqual(times,[departure+5000]);
  assert.equal([...s.active.values()][0].dwell,4.9);
});
test('continuous obstruction cannot desynchronise a late join by more than 1.7m',()=>{
  const s=schedule();
  for(let i=0;i<100;i++){
    s.update(50,0,departure+i*100,60);
    const [v]=s.active.values();
    v.pace=0;
    assert.ok(i-v.x<=1.701);
  }
});
test('distant paths stay shared and re-enter before visibility at the refresh boundary',()=>{
  const s=schedule();
  assert.equal(s.update(-255,0,departure,60),true);
  assert.equal(s.active.size,0);
  s.update(-240,0,departure,60);
  assert.equal(s.active.size,0);
  s.update(-221,0,departure,60);
  s.update(-211,0,departure,60);
  assert.equal(s.active.size,1);
});
test('unloaded wreck is not replaced by a moving twin before expiry',()=>{
  const s=schedule();
  s.update(0,0,departure,60);
  const [id]=s.active.keys();
  s.retire(id,departure+24000);
  s.update(0,0,departure+22000,60);
  assert.equal(s.active.size,0);
  s.update(0,0,departure+24000,60);
  assert.ok(s.active.has(id));
});
