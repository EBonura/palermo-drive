import test from 'node:test';
import assert from 'node:assert/strict';
import {pairedSteps,laneDrawTravel} from './paired-steps.js';

const epoch=1797848646000;
test('nearby 12–120 FPS clients process the same traffic stamps and 10 Hz reactions',()=>{
  const expected=Array.from({length:301},(_,i)=>(epoch*.03+i)*100/3);
  for(const fps of [12,20,24,30,48,59,60,90,120]){
    const state={tick:-1},stamps=[];
    for(let frame=0;frame<=10*fps;frame++){
      pairedSteps(state,epoch+frame*1000/fps,true,false);
      assert.ok(state.remainder>=0 && state.remainder<=.033334);
      for(let i=state.first;i<=state.tick;i++)stamps.push(i*100/3);
    }
    assert.deepEqual(stamps,expected);
    assert.equal(stamps.filter(t=>t%100===0).length,101);
  }
});
test('cold tile loads, teleports and solo frames do not wait for a clock change',()=>{
  const state={tick:-1};
  for(const [offset,paired,restart,steps] of [
    [0,true,true,1],[0,true,true,1],[2,true,false,0],[4,true,true,1],
    [102,true,false,3],[4000,true,false,1],[3800,true,false,1],
    [3810,false,false,1],[3811,false,false,1],[3812,true,false,1]
  ]){
    pairedSteps(state,epoch+offset,paired,restart);
    assert.equal(state.tick-state.first+1,steps);
    if(!paired)assert.equal(state.remainder,0);
  }
});
test('render residual follows a moving lane without overshooting a stop',()=>{
  const v={inLane:true};
  assert.equal(laneDrawTravel(v,10,.02),.2);
  assert.equal(laneDrawTravel({...v,parkingGap:.05},10,.02),.05);
  for(const key of ['driverOut','stranded','down','grinder'])
    assert.equal(laneDrawTravel({...v,[key]:true},10,.02),0);
});
