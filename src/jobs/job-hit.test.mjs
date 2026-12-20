import {test} from 'node:test';
import assert from 'node:assert/strict';
import setup from './job-hit.js';

test('local vehicle knockdowns score independently of heat and award the fare once',()=>{
  let knock,sub;
  const payouts=[];
  const X={kinds:{},car:{x:0,z:0},T:x=>x,eur:String, setPhase(){},director:{add(){}},
    pedestrians:{onKnock:f=>knock=f},hud:{toast(){},set:o=>sub=o.sub,burst(){},result(){}},
    addFare:v=>payouts.push(v),endEvent(){}};
  setup(X);
  const job=X.kinds.hit;
  knock(0,0,1,false);
  job.start({});
  knock(0,0,1,true);
  job.update(.02);
  assert.match(sub,/^0 \/ 5/);
  for(let i=0;i<4;i++)knock(i,0,1,false);
  job.update(.02);
  assert.match(sub,/^4 \/ 5/);
  for(let i=0;i<3;i++)knock(i,0,1,false);
  job.update(.02);
  knock(0,0,1,false);
  job.update(5);
  assert.deepEqual(payouts,[20]);
  job.start({});job.stop();knock(0,0,1,false);job.update(1);
  assert.deepEqual(payouts,[20]);
});
