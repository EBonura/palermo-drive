import {test} from 'node:test';
import assert from 'node:assert/strict';
import {narrowPass} from './narrow-pass.js';

// A 6 m two-way street running east. A car stands at x=50; a comes from the west behind it, b from the east.
const lane=6*.23, e={w:6,ow:false}, ty={L:4,W:1.7};
const east=(x,over={})=>({ty,route:[e],inLane:true,v:0,x,z:lane,laneDx:1,laneDz:0,swerve:0,base:0,desiredOffset:-2.2,passStart:50-x-4,passEnd:50-x+4,...over});
const west=(x,over={})=>({ty,route:[e],inLane:true,v:8,x,z:-lane,laneDx:-1,laneDz:0,swerve:0,base:0,desiredOffset:0,passStart:0,passEnd:-1,...over});
const ask=(n,now,...all)=>{for(const v of all)n.note(v,e,now);return all.map(v=>n.room(v,e,now,all));};

test('nobody pulls out in front of someone who comes, and nobody waits when the street is empty',()=>{
  const n=narrowPass();
  assert.deepEqual(ask(n,0,east(35)),[Infinity]);
  const [a,b]=ask(narrowPass(),0,east(35),west(80));
  assert.ok(a<12,String(a));
  assert.equal(b,Infinity);
  assert.equal(ask(narrowPass(),0,east(35),west(180))[0],Infinity);
});
test('who comes stops far enough back for one that is already beside the car to get in again',()=>{
  const n=narrowPass(),a=east(50,{swerve:-2.2}),b=west(80);
  const [ga,gb]=ask(n,0,a,b);
  assert.equal(ga,Infinity);
  assert.ok(gb>10 && b.x-2-gb>=54+6-.01,String(gb));
});
test('after seven seconds the side that waited has its turn',()=>{
  const n=narrowPass(),a=east(38),b=west(75);
  assert.ok(ask(n,0,a,b)[0]<12);
  ask(n,7100,a,b);
  const [ga,gb]=ask(n,7200,a,b);
  assert.equal(ga,Infinity);
  assert.ok(gb<Infinity);
});
test('on a street with room for both nobody waits',()=>{
  const wide={w:12,ow:false},a=east(35,{route:[wide]}),b=west(80,{route:[wide]}),n=narrowPass();
  for(const v of [a,b])n.note(v,wide,0);
  assert.equal(n.room(a,wide,0,[a,b]),Infinity);
});
