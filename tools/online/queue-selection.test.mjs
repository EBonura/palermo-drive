import test from 'node:test';
import assert from 'node:assert/strict';
import { streetEvents } from '../../src/online/street-events.js';
import { readSnapshot, HEAD } from '../../src/online/junction-wire.js';
import { QUEUE, QUEUE_CHECK } from '../../src/online/queue-clock.js';
import { marinaBook } from '../../src/traffic/junction-state.js';
import { mix } from '../../src/traffic/lane-schedule.js';

function fixture(owner=true) {
  const origin=30000;
  const self={x:606,z:-195,handle:owner?1:2};
  const peer={x:607,z:-195,handle:owner?2:1,shown:true,lastRx:0};
  const paths=Array.from({length:20},(_,i)=>({
    id:i+100,kind:0,start:0,end:120000,gap:30000,slots:0,phase:0,legs:[{e:{}}],
  }));
  const cars=paths.map((path,i)=>({
    streetId:mix(Math.imul(path.id,0x9e3779b1)),path,
    x:626+i*2,z:-195,sampleTime:24000,departureMs:0,freeSpeed:8,v:4,
    inLane:true,parkingHold:{speed:4,debt:0},
  }));
  const zone={tick:900,book:marinaBook(paths,mix),deviations:new WeakMap()};
  const traffic={streetVehicles:new Map(cars.map(v=>[v.streetId,v])),junction:zone};
  let now=0;
  const client=streetEvents({traffic,car:self,others:new Map([[peer.handle,peer]]),
    active:()=>true,handle:()=>self.handle,now:()=>now});
  client.enable(true);
  client.sent(client.pack(0),0,false);
  function pack(t,send=true){
    now=t;peer.lastRx=t;zone.tick=Math.round((origin+t)*.03);
    assert.equal(client.due(t),false);
    assert.ok(!client.pack(t,true)?.length);
    const data=client.pack(t,false)?.slice();
    if(send && data)client.sent(data,t,false);
    return data;
  }
  function indices(bytes){
    assert.equal(bytes[0],HEAD);
    const batch=readSnapshot(new DataView(bytes.buffer),0,zone.tick*100/3);
    return batch.words.map(w=>w&127);
  }
  return {self,peer,cars,zone,client,pack,indices};
}

test('a requested free car and the most delayed car get a second observation in a rotating backlog',()=>{
  const {cars,pack,indices}=fixture();
  const target=cars[0];
  target.queueRequested=true;target.parkingHold=null;
  cars[1].parkingHold.debt=9500;
  cars[2].parkingHold.debt=8000;
  assert.deepEqual(indices(pack(1000)),[0,1,2,3,4,5,6]);
  const second=pack(11000,false);
  assert.equal(second.length,32);
  assert.deepEqual(indices(second).sort((a,b)=>a-b),[0,1,7,8,9,10,11]);
  // A dropped state must not consume the confirmations.
  assert.deepEqual(indices(pack(11800)),indices(second));
  assert.ok(!indices(pack(21800)).includes(0),'a free car should not repeat forever');
});

test('confirmations cannot displace fresh stop edges or resurrect invalid actors',()=>{
  const {cars,pack,indices}=fixture();
  cars[0].queueRequested=true;cars[0].parkingHold=null;
  cars[1].parkingHold.debt=12000;
  cars[2].parkingHold.debt=9000;
  pack(1000);
  cars[0].driverOut=true;
  cars[1].fly=true;
  for(const v of cars.slice(7,14))v.v=0;
  assert.deepEqual(indices(pack(11000)),[7,8,9,10,11,12,13]);
});

test('an already selected confirmation keeps its place and consumes no extra slot',()=>{
  const {cars,pack,indices}=fixture();
  cars[0].queueRequested=true;cars[0].parkingHold=null;
  cars[1].parkingHold.debt=9000;
  pack(1000);
  for(const v of cars.slice(7))v.parkingHold=null;
  cars[1].x=700;
  const next=indices(pack(11000));
  assert.equal(next.length,7);
  assert.equal(new Set(next).size,7);
  assert.ok(next.includes(0) && next.includes(1));
});

test('an outstanding split can be probed without local debt on the existing follower budget',()=>{
  const {cars,pack,zone,peer}=fixture(false);
  const v=cars.at(-1);
  v.parkingHold=null;
  cars[0].parkingHold.debt=12000;
  const seen={owner:peer.handle,at:30000,id:v.streetId,delta:-850};
  zone.deviations.set(v,seen);
  const probe=pack(1000);
  assert.equal(probe.length,8);
  assert.equal(probe[0],QUEUE_CHECK);
  assert.equal(new DataView(probe.buffer).getUint32(1,true),v.streetId);
  assert.ok(!pack(2000)?.length);
  assert.equal(new DataView(pack(8000).buffer).getUint32(1,true),cars[0].streetId);
});

test('a stale, superseded, tiny or wrong-trip split cannot trigger a new probe',()=>{
  for(const changes of [{at:10000},{owner:3},{delta:120},{id:42}]){
    const {cars,pack,zone,peer}=fixture(false);
    const v=cars[0];
    v.parkingHold=null;
    zone.deviations.set(v,{owner:peer.handle,at:30000,id:v.streetId,delta:920,...changes});
    assert.ok(!pack(1000)?.length);
  }
});

test('a neighbour across the pilot boundary receives full departure IDs',()=>{
  const {self,peer,pack}=fixture();
  self.x=657;peer.x=673;
  const data=pack(1000);
  assert.equal(data.length,32);
  for(let i=0;i<data.length;i+=8)assert.equal(data[i],QUEUE);
  peer.x=658;
  assert.equal(pack(11000)[0],HEAD);
});

test('a shared edge bundles different trips, including a free leader, in physical queue order',()=>{
  const {cars,pack,indices}=fixture();
  const edge={};
  const [stop,front,back]=[cars[0],cars[18],cars[19]];
  Object.assign(stop,{v:0,t:20,route:[edge],parkingGap:0});
  Object.assign(front,{t:25,route:[edge],parkingHold:null,sampleTime:1000});
  Object.assign(back,{t:14,route:[edge],sampleTime:27000});
  // Opposite direction, already out, and drivers passing on the side
  // are not the adjacent vehicles in this line.
  Object.assign(cars[17],{t:21,route:[{}]});
  Object.assign(cars[16],{t:22,route:[edge],driverOut:true});
  Object.assign(cars[15],{t:19,route:[edge],swerve:2.1});
  const data=pack(1000);
  assert.equal(data.length,32);
  assert.deepEqual(indices(data),[18,0,19,1,2,3,4]);
  assert.equal(front.queueHeld,false);
  const sent=new Set(indices(data));
  for(let t=11000;t<=51000;t+=10000)for(const i of indices(pack(t)))sent.add(i);
  assert.equal(sent.size,19);
  assert.ok(!sent.has(16));
});

test('a neighbour can use padding without growing a small batch or scheduling a free car again',()=>{
  const {cars,pack,indices}=fixture();
  for(const v of cars.slice(2))v.parkingHold=null;
  const edge={};
  Object.assign(cars[0],{v:0,t:7,route:[edge]});
  Object.assign(cars[8],{t:12,route:[edge]});
  const data=pack(1000);
  assert.equal(data.length,16);
  assert.deepEqual(indices(data),[8,0,1]);
  assert.equal(cars[8].queueHeld,false);
  assert.ok(!pack(1800)?.length);
});

test('a long physical delay outranks a fresh rolling sample without monopolising the next batch',()=>{
  const {cars,pack,indices}=fixture();
  const jam=cars[19];
  jam.route=[{}];jam.t=0;jam.parkingHold.debt=8000;
  assert.equal(indices(pack(1000))[0],19);
  const ids=indices(pack(11000));
  assert.ok(ids.includes(19));
  assert.equal(ids[0],6);
});
