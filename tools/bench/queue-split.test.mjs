import test from 'node:test';
import assert from 'node:assert/strict';
import { queueSplit, queueCoverage, queueRecovery } from './queue-split.mjs';

test('counts a stationary copy only while both clients see a car',()=>{
  const row=(time,x)=>({time,v:x==null?{}:{7:[x,0,'punto',1,0,x===0]}});
  const a=[0,100,200,300,400,500,900].map(t=>row(t,0));
  const b=[row(5,0),row(105,1),row(205,2),row(305),row(405,4),row(505,5),row(905,9)];
  assert.deepEqual(queueSplit(a,b,7),{id:7,first:{ms:400,held:[true,false]},peakMs:900,pairedMs:300,oneStoppedMs:300});
  assert.equal(queueSplit(a,[],7).pairedMs,0);
  assert.equal(queueSplit(b,b,7).oneStoppedMs,0);
});

test('counts distinct post-split sends across independent browser clocks',()=>{
  const frame=(time,now,x,y)=>({time,now,v:{a:{7:x},b:{7:y}}});
  const a=[frame(1000,100,80),frame(1100,200,150),frame(1200,300,150)];
  const b=[frame(1000,7100),frame(1100,7200,7190,7120),frame(1200,7300,7190,7120)];
  assert.deepEqual(queueCoverage(a,b,new Map([['a',1025],['b',1060]]),'a'),
    {sentAfterSplit:1,worstSends:2});
});

test('recovery requires sustained agreement after the split and records a second divergence',()=>{
  const row=(time,x)=>({time,v:x===null?{}:{car:[x,0,'ape']}});
  const a=Array.from({length:14},(_,i)=>row(i*100,0));
  const b=a.map(({time})=>row(time,time===0 || time>1100?5:1));
  const ids=new Map([['car',0]]);
  assert.deepEqual(queueRecovery(a,b,ids),{split:1,recovered:1,relapsed:1});
  assert.equal(queueRecovery(a,b,new Map([['car',200]])).recovered,0);
  b[4]=row(400,null);
  assert.equal(queueRecovery(a,b,ids).recovered,0);
  b[4]=row(400,1);b[4].v.car[2]='bus';
  assert.equal(queueRecovery(a,b,ids).recovered,0);
  assert.equal(queueRecovery(a,b.filter(({time})=>time<400||time>800),ids).recovered,0);
});
