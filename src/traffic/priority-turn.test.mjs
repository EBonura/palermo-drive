import test from 'node:test';
import assert from 'node:assert/strict';
import { junctionGap } from './priority.js';
const ty={L:4,W:1.7,halfDiagonal:2.2};
const road=(a,b)=>({a,b,len:40});
const at=(id,x,z,dx,dz,v,extra={})=>({streetId:id,x,z,laneDx:dx,laneDz:dz,v,freeSpeed:9,h:Math.atan2(dx,dz),ty,t:20,route:[road(id*10,id*10+1)],...extra});
const gap=(v,o)=>junctionGap(v,o,o.x-v.x,o.z-v.z);
test('the driver whose turn it is goes, and the one that can still stop lets it',()=>{
  const side=at(1,-5,0,1,0,0,{overdue:true}), main=at(2,0,-20,0,1,9);
  assert.equal(gap(side,main),Infinity);
  assert.ok(gap(main,side)>5 && gap(main,side)<18);
});
test('one too close to stop is let through first, by both',()=>{
  const side=at(1,-3.6,0,1,0,0,{overdue:true}), main=at(2,0,-7,0,1,9);
  assert.ok(gap(side,main)<1);
  assert.equal(gap(main,side),Infinity);
});
