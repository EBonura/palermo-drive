import test from 'node:test';
import assert from 'node:assert/strict';
import { passingLines, sizeOf } from './passing-line.js';
const G={NX:[0,0],NZ:[0,100]};
const edge={a:0,b:1,len:100,dx:0,dz:1,w:7,ow:true,sharedOffset:0};
const trip=()=>({legs:[{e:edge,start:0,ms:10000}],prev:null,next:null});
const pose=(G,p,t,o)=>Object.assign(o,{x:0,z:t/100,dx:0,dz:1,e:edge,leg:0,t:t/100});
const near=cars=>(x,z,r,out)=>{let n=0;for(const c of cars)if(Math.hypot(c.x-x,c.z-z)<=r+5)out[n++]=c;return n;};
const parked=(x,z)=>({x,z,rot:0,sp:{L:4,W:1.8}});
const PANDA={L:3.6,W:1.6};
const at=(l,p,s,ty=PANDA)=>l.along(p,s,ty,{});

test('an empty road keeps the lane',()=>{
  const l=passingLines(G,pose,near([])),p=trip();
  for(let s=0;s<=100;s+=5)assert.equal(at(l,p,s).off,0);
});
test('it leaves room for the parked car, never steps, and comes back to the lane',()=>{
  const l=passingLines(G,pose,near([parked(1.6,50)])),p=trip(),there=at(l,p,50).off;
  const lateral=1.6;   // the car's side of the lane, as pose() sees it: dz*r.dx-dx*r.dz = -1.6
  assert.ok(Math.abs(there+lateral)>=1.7+.2 || Math.abs(there-lateral)>=1.7+.2,`${there}`);
  assert.ok(Math.abs(there)>.1);
  let last=at(l,p,0).off;
  for(let s=.5;s<=100;s+=.5){const o=at(l,p,s).off;assert.ok(Math.abs(o-last)<.16,`${s}: ${last} to ${o}`);last=o;}
  assert.ok(Math.abs(at(l,p,10).off)<.05 && Math.abs(at(l,p,90).off)<.05);
});
test('two phones with the same cars in another order draw the same line',()=>{
  const cars=[parked(1.6,30),parked(-1.9,45),parked(1.7,60)],A=passingLines(G,pose,near(cars)),B=passingLines(G,pose,near([...cars].reverse())),p=trip(),q=trip();
  for(let s=0;s<=100;s++)assert.equal(at(A,p,s).off,at(B,q,s).off);
});
test('a car pushed out of its place is measured where it was parked',()=>{
  const moved={...parked(5,80),x0:1.6,z0:50,rot0:0},A=passingLines(G,pose,near([parked(1.6,50)])),B=passingLines(G,(...a)=>pose(...a),(x,z,r,out)=>{out[0]=moved;return 1;}),p=trip(),q=trip();
  for(let s=0;s<=100;s+=5)assert.equal(at(A,p,s).off,at(B,q,s).off);
});
test('one line for each size of vehicle',()=>{
  assert.deepEqual([{L:1.9,W:.7},PANDA,{L:5.5,W:2},{L:12,W:2.5}].map(sizeOf),[0,1,2,3]);
});
