import test from 'node:test';
import assert from 'node:assert/strict';
import {queueClock,QUEUE,QUEUE_CHECK} from '../../src/online/queue-clock.js';

function setup(){
  const cars=Array.from({length:20},(_,i)=>({
    x:i+10,z:0,streetId:100+i,path:{kind:1},route:[{}],departureMs:5000,
    sampleTime:12000,inLane:true,freeSpeed:8,v:4,parkingHold:{speed:4,debt:0},
  }));
  const junction={tick:900,deviations:new WeakMap()};
  const q=queueClock({streetVehicles:new Map(cars.map(v=>[v.streetId,v])),junction},
    {x:0,z:0},{queueTx:0});
  const view=new DataView(new ArrayBuffer(32));
  function pack(t,send=true){
    const size=q.append(view,0,t),ids=[];
    for(let i=0;i<size;i+=8){
      assert.equal(view.getUint8(i),QUEUE);
      ids.push(view.getUint32(i+1,true));
      if(send)q.sent(new Uint8Array(view.buffer),i,t);
    }
    assert.equal(new Set(ids).size,ids.length);
    return ids;
  }
  return {cars,junction,q,pack,view};
}

test('a full ID reply gets one confirmation in a backlog, including after a dropped upload',()=>{
  const {cars,pack}=setup();
  const v=cars[19];
  v.queueRequested=true;v.parkingHold=null;
  assert.equal(pack(1000)[0],v.streetId);
  assert.deepEqual(pack(11000,false),[103,104,105,v.streetId]);
  assert.deepEqual(pack(11800),[103,104,105,v.streetId]);
  assert.ok(!pack(21800).includes(v.streetId));
});

test('full ID confirmations never displace fresh stops, cross trips, or wake an empty pose',()=>{
  for(const mode of ['stops','trip','empty','expired','impact']){
    const {cars,pack}=setup();
    const v=cars[19];
    v.queueRequested=true;v.parkingHold=null;
    pack(1000);
    if(mode==='stops')for(const c of cars.slice(3,7))c.v=0;
    if(mode==='trip')v.departureMs++;
    if(mode==='impact')v.fly=true;
    if(mode==='empty')for(const c of cars){c.queueHeld=false;c.parkingHold=null;}
    const ids=pack(mode==='expired'?13000:11000);
    assert.ok(!ids.includes(v.streetId),mode);
    if(mode==='empty')assert.equal(ids.length,0);
  }
});

test('a validated split outside Marina outranks an unconfirmed stop on the existing probe',()=>{
  const {cars,junction,q,view}=setup();
  const v=cars[19];
  cars[0].parkingHold.debt=4000;
  v.parkingHold=null;
  junction.deviations.set(v,{at:29000,delta:3500,owner:7,id:v.streetId});
  assert.equal(q.probe(view,0,1000,7),8);
  assert.equal(view.getUint8(0),QUEUE_CHECK);
  assert.equal(view.getUint32(1,true),v.streetId);
});

test('a creeping car leaving a hold advertises its release before the rolling backlog',()=>{
  const {cars,pack}=setup();
  const v=cars[0];
  v.v=.4;
  pack(1000);
  v.parkingHold=null;
  v.v=v.freeSpeed;
  v.x=110;
  assert.equal(pack(11000)[0],v.streetId);
});
