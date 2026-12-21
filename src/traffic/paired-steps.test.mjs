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

test('staggered cold starts in one window admit the same order without a frame backlog',()=>{
  for(const [offset,fps] of [[63,30],[807,24],[995,60]]){
    const s={tick:-1};
    pairedSteps(s,epoch+offset,true,true,true);
    assert.equal(s.first,epoch*.03);
    assert.equal(s.first,s.tick);
    for(let frame=1;frame<=fps;frame++){
      const prev=s.tick,now=epoch+offset+frame*1000/fps;
      pairedSteps(s,now,true,false);
      assert.equal(s.first,prev+1);
      assert.ok(s.tick-s.first+1<=3);
      if(s.warming)assert.equal(s.remainder,0);
      else {assert.equal(s.tick,Math.floor(now*.03));break;}
    }
    assert.equal(s.warming,false);
  }
});

test('a stalled, very slow or teleporting client abandons cold history',()=>{
  for(const [ms,restart] of [[200,true],[3000,false],[1000,false]]){
    const s={tick:-1};
    pairedSteps(s,epoch+905,true,true,true);
    for(let m=100;m<ms && m<1000;m+=100)pairedSteps(s,epoch+905+m,true,false);
    pairedSteps(s,epoch+905+ms,true,restart);
    assert.equal(s.warming,false);
    assert.equal(s.tick,Math.floor((epoch+905+ms)*.03));
    assert.equal(s.first,s.tick);
  }
});
