import {test} from 'node:test';
import assert from 'node:assert/strict';
import {streetEvents} from '../../src/online/street-events.js';
import {stateFrame,readOwnState,parseFrame,IN} from '../../src/online/wire.js';

function setup(distance=4) {
  const car={x:0,z:0}, log=[], others=new Map();
  const peer={x:distance,z:0,shown:true,lastRx:0};
  let t=0;
  const target=name=>({applyStreetEvent(...args){log.push([name,...args]);return true;}});
  const traffic=target('car'), pedestrians=target('walker');
  traffic.receiveVendorEvent=(...args)=>log.push(['vendor',...args]);
  others.set(1,peer);
  const e=streetEvents({traffic,pedestrians,others,car,active:()=>true,now:()=>t});
  e.enable(true);
  const handshake=e.pack(t);
  assert.equal(handshake.length,0);e.sent(handshake,t,false);
  assert.equal(e.pack(t),null);
  const hit=(id,ped=false,v=10)=> (ped?pedestrians:traffic).onStreetEvent(id,'hit',v,-v,7.75,0,0);
  return {e,hit,peer,others,traffic,pedestrians,log,advance(time){peer.lastRx=t=time;}};
}
for(const [d,size] of [[0,32],[55,32],[55.01,16],[120,16],[120.01,8],[180,8],[180.01,0],[5000,0]]) {
  test('distance '+d,()=>{
    const {e,hit}=setup(d);
    for(let i=1;i<=5;i++)hit(i,i%2===1,i);
    const bytes=e.pack(0);
    assert.equal(bytes?.length??0,size);
    if(size) assert.equal(bytes[1],d>120?4:5);
  });
}
test('solo, stale, crossing the range boundary and non-local impacts',()=>{
  const {e,hit,others,peer,traffic}=setup(500);
  others.clear();hit(1);assert.equal(e.stats.queued,0);
  others.set(2,peer);hit(2);assert.equal(e.stats.queued,0);
  peer.x=5;peer.lastRx=-6200; hit(3);assert.equal(e.stats.queued,0);
  peer.lastRx=0;traffic.onStreetEvent(1,'hit',1,1,1,100,0); assert.equal(e.stats.queued,0);
  hit(4);peer.x=200;assert.equal(e.pack(20),null);
  peer.x=1;hit(5,true);peer.x=130;assert.equal(e.pack(25),null);
  hit(6);assert.equal(e.pack(370),null);assert.equal(e.stats.expired,1);
  hit(7);e.enable(false);assert.equal(e.pack(375),null);
});
test('high unsigned IDs, collisions in different actor pools, retry and no echo',()=>{
  const {e,traffic,hit,log,peer}=setup();
  hit(0xf1234567);hit(0xf1234567);hit(0xf1234567,true);
  traffic.onVendorEvent({vendorId:511,x:1,z:2},'launch',-8,20,11);
  traffic.onStreetEvent(42,'taken',0,0,0,0,0);
  const b=e.pack(0).slice();
  assert.deepEqual(e.pack(1),b);
  assert.equal(b[0]&15,3);
  e.sent(b,1,false);
  traffic.applyStreetEvent=(...args)=>{hit(33);log.push(['car',...args]);return true;};
  e.receive(peer,b,2);e.receive(peer,b,3);
  assert.equal(e.pack(3),null);
  assert.equal(log.length,4);
  assert.deepEqual(log[3],['walker',0xf1234567,'hit',10,-10,7.75,4,0,0]);
  assert.equal(e.stats.ignored,4);
  assert.equal(e.stats.applied,4);
});
test('player state intact with and without flight even at maximum payload',()=>{
  for (const h of [0,85]) {
    const s={t:300,x:34,z:-20,th:1.2,v:8,steer:.4,roll:.1,lean:.05,h,fl:2,k:.1,a:1};
    const ordinary=stateFrame(s);
    for(let len=0;len<=32;len+=8){
      const f=stateFrame(s,new Uint8Array(len).fill(1));
      assert.equal(f.length,ordinary.length+len);
      assert.deepEqual(readOwnState(f),readOwnState(ordinary));
    }
  }
});
test('malformed lengths, unknown types and invalid handles',()=>{
  for(let n=0;n<100;n++){
    const bytes=Uint8Array.of(IN.STREET,1,0,...new Uint8Array(n));
    assert.equal(!!parseFrame(bytes),[8,16,24,32].includes(n));
    bytes[1]=0;assert.equal(parseFrame(bytes),null);
  }
  const {e,log,peer}=setup();
  for(let i=0;i<256;i++){
    const b=Uint8Array.of(i,0,0,0,0,2,3,4);
    if(![1,2,4].includes(i&15))e.receive(peer,b,0);
  }
  assert.equal(log.length,0);
});
test('continuous pile-up stays bounded under 600 hits/s for a minute',()=>{
  const {e,hit,advance}=setup();
  for(let t=0;t<60000;t+=100){
    advance(t);
    for(let i=0;i<60;i++)hit(t+i,i%2);
    const b=e.pack(t);
    if(b){assert.ok(b.length<=32);e.sent(b,t,false);}
  }
  assert.ok(e.stats.batches<=245 && e.stats.batches>=240);
  assert.ok(e.stats.sent<=980);
  assert.ok(e.stats.limited>0);
});
test('stationary updates cannot bypass the one per second limit',()=>{
  const {e,hit,advance}=setup();
  hit(1);assert.equal(e.due(84),false);assert.ok(e.due(85));
  e.sent(e.pack(85),85,true);
  advance(910);hit(2);
  assert.equal(e.due(1084),false);assert.ok(e.due(1085));
});

test('timing only rides an existing update to a close peer, never pre-empts hits',()=>{
  const peer={x:50,z:0,handle:8,shown:true,lastRx:1000};
  const car={x:0,z:0}, calls=[];
  const v={x:4,z:8,streetId:404,inLane:true,lag:125,pace:.6};
  const traffic={streetVehicles:new Map([[404,v]]),applyStreetTiming(...a){calls.push(a);return true;}};
  let self=5;
  const e=streetEvents({car,traffic,others:new Map([[1,peer]]),handle:()=>self,active:()=>true,now:()=>1100});
  e.enable(true);e.sent(e.pack(0),0,false);
  assert.equal(e.due(1000),false);
  const correction=e.pack(1000).slice();
  assert.equal(correction[0],6);
  e.sent(correction,1000,false);
  assert.equal(e.stats.timingTx,1);assert.equal(e.stats.advanced,0);
  e.receive(peer,correction,1050);assert.equal(calls.length,0);
  self=20;e.receive(peer,correction,1100);assert.deepEqual(calls,[[404,125,.6]]);
  peer.x=56;e.receive(peer,correction,1200);assert.equal(calls.length,1);
  self=5;assert.equal(e.pack(2700),null);
  peer.x=25;
  traffic.onStreetEvent(77,'hit',4,4,4,1,1);
  assert.equal(e.pack(1100)[0]&15,1);
});
test('age is quantised, bounded and included in physics replay',()=>{
  const {hit,e,log,peer}=setup();
  hit(31);
  const b=e.pack(260);
  assert.equal(b[0]>>>4,10);
  assert.ok(e.receive(peer,b,260));
  assert.equal(log[0].at(-1),.25);
});
test('a non-leader repairs a missed wreck across negative map coordinates without advancing a state',()=>{
  const peer={x:-1661,z:-3267,handle:2,shown:true,lastRx:1000};
  const v={streetId:404,stranded:true,x:-1663.1,z:-3266.8,wreckUntil:Date.now()+15000};
  const calls=[], traffic={streetVehicles:new Map([[404,v]]),restoreWreck(...a){calls.push(a);return true;}};
  const e=streetEvents({car:peer,traffic,others:new Map([[2,peer]]),handle:()=>5,active:()=>true});
  e.enable(true);e.sent(e.pack(0),0,false);
  assert.equal(e.due(1000),false);
  traffic.onWreckSettled();assert.equal(e.due(1000),true);
  const b=e.pack(1000).slice();assert.equal(b[0],0x16);
  e.receive(peer,b,1050);
  assert.deepEqual(calls[0].slice(0,3),[404,-1663,-3267]);
  assert.equal(e.pack(1800),null);
  v.repaired=true;
  assert.equal(e.pack(4000),null);
});

test('a parked peer can repair a missed landing on a scheduled state only',()=>{
  const {e,peer,pedestrians,traffic}=setup();
  peer.parked=true;peer.handle=2;
  traffic.streetVehicles=new Map();
  const other=streetEvents({traffic,pedestrians,car:{x:0,z:0},others:new Map([[2,peer]]),handle:()=>4,active:()=>true,now:()=>9000});
  other.enable(true);other.sent(other.pack(0),0,false);
  const calls=[];pedestrians.restoreStreetLanding=(...a)=>calls.push(a);
  pedestrians.onStreetLanding(42,-2.6,5,2);
  assert.equal(other.due(9000),false);
  const b=other.pack(9000);
  assert.equal(b[0],0x26);
  e.receive(peer,b,9100);
  assert.deepEqual(calls[0].slice(0,4),[42,-2.5,5,2]);
  assert.equal(other.pack(10500),null);
  assert.equal(e.receive(peer,b,17000),false);
});
test('a locally delayed follower requests a targeted reset from an on-time leader',()=>{
  const peer={handle:2,shown:true,lastRx:0,x:0,z:0};
  const v={streetId:7,x:2,z:8,inLane:true,lag:150,pace:.9};
  const traffic={streetVehicles:new Map([[7,v]])};
  let h=3;
  const e=streetEvents({traffic,car:peer,others:new Map([[2,peer]]),handle:()=>h,active:()=>true});
  e.enable(true);e.sent(e.pack(0),0,false);
  const check=e.pack(1000);
  assert.equal(check[0],0x36);
  h=1;v.lag=0;v.pace=1;v.advertisedLag=false;
  e.receive(peer,check,1100);
  assert.equal(e.stats.lagMismatch,1);
  assert.equal(e.stats.lagChecks,1);
  assert.equal(e.stats.lagErrorMs,150);
  assert.equal(e.stats.lagSevere,0);
  assert.deepEqual([...e.pack(2600)],[6,7,0,0,0,0,0,255]);
});
import {installImpacts,startSweep} from '../../src/walls/street-impact.js';
test('loose props match by edge and shape, reject forged range and never retransmit',()=>{
  const {e,peer}=setup();
  let queries=0,hits=0,body;
  const s=[-1,-.5,-1,.5];
  s.fn={kind:'chair',edges:[s]};
  const hooks={breakFence(s){
    s.fn.gone=true;hits++;body={};startSweep(body,0,0);return true;
  }};
  installImpacts(hooks,{query(a,b,c,d,f){queries++;f(s);}});
  hooks.breakFence(s,12,-1,0,{vx:12,vz:0});
  s.fn.gone=false;
  assert.equal(e.due(150),false);
  const b=e.pack(150).slice();
  assert.equal(b[0],0x46);e.sent(b,150,false);
  peer.x=25;e.receive(peer,b,175);assert.equal(queries,0);
  peer.x=4;s.fn.kind='cone';e.receive(peer,b,180);assert.equal(hits,1);
  s.fn.kind='chair';e.receive(peer,b,200);assert.equal(hits,2);
  assert.ok(body.spent);
  assert.equal(e.pack(225),null);
  e.receive(peer,b,250);assert.equal(hits,2);
});

test('driver scene fits a single 55m slot regardless of spectator count, respects impact priority and expires',()=>{
  for(const n of [0,1,20,200]){
    const {traffic,peer,others,e,advance,hit}=setup(56);
    others.clear();
    for(let i=0;i<n;i++)others.set(i,peer);
    const v={street:true,streetId:4200000000,sampleTime:121230,swerve:-1.25};
    traffic.onDriverPhase(v,1);
    assert.equal(e.due(100),false);
    peer.x=12;
    if(!n){assert.equal(e.pack(150),null);continue;}
    hit(17);
    assert.equal(e.pack(150)[0]&15,1);
    e.sent(e.pack(150),150,false);
    assert.equal(e.due(200),true);
    const b=e.pack(200);
    assert.equal(b.length,8);
    assert.equal(b[0],0x66);
    e.sent(b,200,true);
    assert.equal(e.due(1500),false);
    assert.equal(e.pack(1700),null);
    advance(3000);
    assert.equal(e.pack(3000).length,8);
    traffic.onDriverPhase(v,0);
    const end=e.pack(3200);
    assert.equal(end[7]&7,0);
    e.sent(end,3200,false);
    assert.equal(e.pack(3400),null);
    assert.equal(e.stats.driverTx,2);
  }
});
