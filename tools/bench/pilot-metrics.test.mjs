import test from 'node:test';
import assert from 'node:assert/strict';
import {pilotCoverage,pilotFailures} from './pilot-metrics.mjs';

const car=(x,t=11)=>[x,0,'taxi',4535,0,false,0,null,t];

test('pair only common ticks and the same departure, accounting for every visible vehicle',()=>{
  const left=[{tick:1,v:{1:car(0)}},{tick:2,v:{1:car(50),2:car(0),3:car(50),4:car(35)}}];
  const right=[{tick:2,v:{1:car(60),2:car(0,12),4:car(95),5:car(1)}}];
  const {near40:near,far40to115:far,exactTicks}=pilotCoverage(left,right,0,0);
  assert.equal(exactTicks,1);
  assert.equal(near.differentTrip,1);
  assert.equal(near.bOnly,1);
  assert.equal(near.paired,1);
  assert.equal(near.max,60);
  assert.equal(far.paired,1);
  assert.equal(far.aOnly,1);
  assert.equal(far.p95,10);
});

test('old, inactive or unapplied counters cannot pass a pilot check',()=>{
  const coverage={exactTicks:1,near40:{paired:1},far40to115:{paired:0}};
  const client=handle=>({handle,start:{tx:0,rx:0,applied:0},
    end:{zone:2,owner:5,tx:0,rx:0,applied:0},total:{tx:3,rx:4,opens:1,closes:0}});
  const peers=[client(5),client(6)];
  const failures=()=>pilotFailures(peers,coverage);
  assert.deepEqual(failures(),['application']);
  peers[0].end.tx=peers[1].end.rx=1;
  assert.deepEqual(failures(),['application']);
  peers[1].end.applied=10;
  assert.deepEqual(failures(),[]);
  assert.deepEqual(pilotFailures(peers,coverage,true),['pilot active in control']);
  peers[1].changed=1;
  assert.deepEqual(failures(),['authority']);
  peers[1].start.applied=10;
  assert.deepEqual(failures(),['authority','application']);
});
