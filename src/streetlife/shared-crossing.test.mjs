import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossingGap } from '../traffic/priority.js';
import { sharedWalkDistance } from './traffic-clearance.js';
import { sampleWalk } from './street-walks.js';

const path = () => ({x:626,z:-190,dx:-.6,dz:-.8,period:22,travel:10,phase:0,speed:1.4,h:0});
const stamp = 1797848647800;
test('drivers see the same walking distance at the reaction tick across render rates', () => {
  const route = path(), pose = sampleWalk(route,stamp*.001,{});
  for (const hz of [12,24,30,60,120]) {
    const observed = sampleWalk(route,stamp*.001-1/hz,{});
    const car={x:pose.x+6*.6,z:pose.z+6*.8,v:6,ty:{L:4,W:2}};
    const peds={walkerAhead(x,z,fx,fz,len,half,v,time){
      assert.equal(time,stamp);
      const along=(observed.x-x)*fx+(observed.z-z)*fz;
      return sharedWalkDistance(route,time,observed.x,observed.z,fx,fz,along);
    }};
    assert.ok(Math.abs(crossingGap(car,{},peds,-.6,-.8,undefined,stamp)-3.7)<1e-9);
  }
  const cache=route.crossingPose;
  sharedWalkDistance(route,stamp+100,pose.x,pose.z,-.6,-.8,4);
  assert.equal(route.crossingPose,cache);
  assert.equal(cache.stamp,stamp+100);
});

test('physical position wins for a diverted or displaced walker', () => {
  const route=path(), p=sampleWalk(route,stamp*.001,{});
  for(const field of ['blocked','sideStep','returnTo','escape']){
    const diverted={...route,[field]:1};
    assert.equal(sharedWalkDistance(diverted,stamp,p.x+.1,p.z,1,0,2),2);
    assert.equal(diverted.crossingPose,undefined);
  }
  assert.equal(sharedWalkDistance(route,stamp,p.x-.31,p.z,1,0,2),2);
  assert.equal(sharedWalkDistance(route,stamp,p.x+.1,p.z,1,0,.05),0);
  assert.equal(sharedWalkDistance(null,stamp,p.x,p.z,1,0,2),2);
});
