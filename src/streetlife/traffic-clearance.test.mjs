import assert from 'node:assert/strict';
import { footBox } from '../player/foot-collisions.js';
import { crossingGap } from '../traffic/priority.js';
import { yieldToTraffic } from './traffic-clearance.js';

const open=()=>true, level=()=>0;
function vehicle(L,W,speed,h=0) {
  return {x:0,z:0,v:speed,h,streetId:16,id:3,ty:{L,W,halfDiagonal:Math.hypot(L,W)*.5},
    walkFX:Math.sin(h),walkFZ:Math.cos(h),walkLead:Math.min(9,1.2+speed*.85)};
}

// A walker keeps trying to get back on the centreline (shared route).
// No overlap at different frame rates or after rotating the whole scene.
for(const [L,W,speed] of [[1.8,.7,8],[3.2,1.5,8],[4.3,1.8,12],[12,2.5,13]]){
  for(const fps of [12,30,60,120])for(const heading of [0,1.3]){
    const v=vehicle(L,W,speed,heading),dt=1/fps, point={x:0,z:0};
    for(let d=-L/2-10; d<L/2+3; d+=speed*dt){
      v.x=d*v.walkFX;v.z=d*v.walkFZ;
      const oldX=point.x,oldZ=point.z;
      const len=Math.hypot(oldX,oldZ);
      const k=len<.35 ? 0 : Math.max(0,1-3.6*dt/len);
      point.x*=k;point.z*=k;
      yieldToTraffic(point,oldX,oldZ,0,9,dt,[v],level,open);
      assert.ok(!footBox(point,v.x,v.z,v.h,L,W,.3,true),[L,W,fps,heading,d,point.x,point.z].join(','));
    }
  }
}
const v=vehicle(1.8,.7,8), walker={x:0,z:3};
yieldToTraffic(walker,0,3,0,9,.1,[v],level,x=>x<=0);
assert.ok(walker.x<0,'use the other side if the nearer one is blocked');
const bridge={x:0,z:0};
yieldToTraffic(bridge,0,0,4,9,.1,[v],level,open);
assert.deepEqual(bridge,{x:0,z:0},'vehicle on another level');
const near={x:0,z:1.3};
yieldToTraffic(near,0,1.3,0,9,.1,[v],level,()=>false);
assert.deepEqual(near,{x:0,z:1.3},'stay on walkable ground');
const peds={walkerAhead(x,z,fx,fz,len,half,car){
  assert.equal(car,v); assert.equal(z,.9); assert.equal(half,.35);
  return near.z-z;
}};
assert.ok(crossingGap(v,{},peds,0,1)<.11 && v.walkHold,'shared vehicle sees a trapped walker immediately');
assert.ok(crossingGap(v,{},peds,0,1,1)<.11 && v.walkHold,'local vehicle keeps braking');
assert.equal(crossingGap(v,{},{walkerAhead:()=>1e9},0,1),Infinity);
assert.equal(v.walkHold,false);
console.log('OK: walker clearance for bummularu, Ape, cars and buses at 12, 30, 60 and 120 Hz, walls, decks and shared/local yielding');
