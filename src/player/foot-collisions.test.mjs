import test from 'node:test';
import assert from 'node:assert/strict';
import { collideFootTraffic, footBox } from './foot-collisions.js';

const ty={L:4,W:1.7};
test('a vehicle without a valid place does not touch anybody, nor move them',()=>{
  for(const bad of [{x:NaN,z:0,h:0},{x:0,z:NaN,h:0},{x:0,z:0,h:NaN}]){
    const p={x:1,z:1};
    assert.equal(collideFootTraffic(p,[{ty,...bad}]),false);
    assert.equal(footBox(p,bad.x,bad.z,bad.h,4,1.7),false);
    assert.deepEqual(p,{x:1,z:1});
  }
});
test('a good one next to it still does',()=>{
  const p={x:.9,z:0};
  assert.equal(collideFootTraffic(p,[{ty,x:NaN,z:0,h:0},{ty,x:0,z:0,h:0}]),true);
  assert.ok(p.x>.9);
});
