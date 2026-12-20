import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yieldGuest } from './guest-space.js';

const make=()=>({crowd:true,x:0,z:0,y:1,tx:0,tz:0,restHeading:1,th:1,ph:0,state:'stand',appearanceId:37});
const person={x:0,z:-.6,th:0,footY:1};
const free=()=>true;
test('a friend steps aside before contact and rejoins the group across frame rates',()=>{
  for(const hz of [15,30,60,120]){
    const g=make();
    for(let i=0;i<hz;i++)yieldGuest(g,person,[],1/hz,free);
    assert.ok(g.x>.76 && g.x<.8);
    assert.equal(g.z,0);
    for(let i=0;i<hz*2;i++)yieldGuest(g,null,[],1/hz,free);
    assert.equal(g.x,0);assert.equal(g.th,g.restHeading);
    assert.equal(g.yielding,false);
  }
});
test('seated guests and dancers keep their script, and standing guests respect the pavement',()=>{
  for(const skip of [{sit:true},{dancer:true},{att:true},{fight:{}},{state:'walk'}]){
    const g={...make(),...skip}, before={...g};
    yieldGuest(g,person,[],.05,free);assert.deepEqual(g,before);
  }
  const g=make();
  yieldGuest(g,person,[],.05,x=>Math.abs(x)<.2);
  assert.equal(g.x,0);
  yieldGuest(g,{...person,footY:10},[],.05,free);
  assert.equal(g.x,0);
});
test('the local-first peer order does not pick the escape side',()=>{
  const a=make(),b=make(),p={...person,x:-.12},q={...person,x:.12};
  for(let i=0;i<40;i++){
    yieldGuest(a,p,[q],.025,free);yieldGuest(b,q,[p],.025,free);
  }
  assert.deepEqual(a,b);assert.ok(a.x>.6);
});

test('a blocked shoulder leaves the other side available, with no shove through a table',()=>{
  const g=make();
  for(let i=0;i<12;i++)yieldGuest(g,person,[],1/30,x=>x<.1);
  assert.ok(g.x<-.76 && g.x>-.8);
});
