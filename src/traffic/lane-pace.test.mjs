import test from 'node:test';
import assert from 'node:assert/strict';
import { observedSpeed, updateLanePace } from './driver-response.js';

test('a corrupt speed cannot spread down the Piazza Marina queue',()=>{
  for(const v of [undefined, NaN, Infinity, -Infinity]){
    const leader={v};
    assert.equal(observedSpeed(leader),0);
    const follower={pace:1,desired:observedSpeed(leader)*.85,route:[{v:6}]};
    updateLanePace(follower,1/30);
    assert.equal(follower.pace,.9);
    assert.ok(Number.isFinite(follower.acc));
    assert.equal(observedSpeed({v:6*follower.pace}),5.4);
  }
});

test('a bad old pace recovers and a valid stop still overrides it',()=>{
  const car={pace:NaN,desired:NaN,route:[{v:6}]};
  updateLanePace(car,.1);
  assert.equal(car.pace,1);
  assert.equal(car.acc,0);
  car.pace=NaN;car.desired=0;
  updateLanePace(car,.1);
  assert.equal(car.pace,.7);
  car.desired=1;
  updateLanePace(car,.1);
  assert.ok(Math.abs(car.pace-.785)<1e-9);
});
