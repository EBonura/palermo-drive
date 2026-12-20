import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wearOff, glassSeconds } from '../../src/streetlife/drink-clock.js';

for (const hz of [5,15,30,60,120]) test('one glass every 30 seconds at '+hz+' FPS',()=>{
  let units=3;
  for(let tick=3;tick>0;tick--){
    assert.equal(glassSeconds(units),30);
    for(let i=0;i<hz*30;i++){
      assert.equal(Math.ceil(units),tick);
      if(i===hz*15)assert.ok(Math.abs(glassSeconds(units)-15)<1e-6);
      units=wearOff(units,1/hz);
    }
  }
  assert.equal(units,0);
  assert.equal(glassSeconds(units),0);
});
test('coffee, stacked drinks and page suspension preserve the partial glass',()=>{
  let units=1.5;
  assert.equal(glassSeconds(units+3),15);
  assert.equal(glassSeconds(units-1),15);
  for(const gap of [60,0,-1,NaN])assert.equal(wearOff(units,gap),units);
});
