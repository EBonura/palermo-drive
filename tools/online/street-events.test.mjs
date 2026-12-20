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

function detailSetup(){
  let t=0;
  const car={x:-4300.32,z:8100.78,th:-Math.PI/2}, peer={...car,handle:8,shown:true,lastRx:0};
  const props={}, hits=[], horns=[], traffic={};
  props.registerStreetImpact=callback=>{ props.send=callback; };
  props.applyStreetImpact=(...args)=>{ hits.push(args); props.send(...args); return true; };
  const lane=streetEvents({car,props,traffic,others:new Map([[8,peer]]),now:()=>t,
    active:()=>true,onHorn:event=>horns.push(event)});
  lane.enable(true);lane.sent(lane.pack(0),0,false);
  return {car,peer,props,hits,horns,traffic,lane,at:time=>{peer.lastRx=t=time;}};
}

test('café moves retain their final absolute position through quantisation, retry and mixed actor packets',()=>{
  const {car,peer,props,hits,traffic,lane,at}=detailSetup();
  const x=car.x+11,z=car.z;
  props.send(x,z,1,2,'cafe_chair');
  at(200);
  props.send(x,z,2.1,-.75,'cafe_chair');
  props.send(x,z,0,1,'cafe_table_b');
  props.send(x,z,0,1,'unknown');
  props.send(x,z,8,1,'cafe_table');
  assert.equal(lane.due(450),false);
  assert.equal(lane.due(500),true);
  at(500);
  traffic.onStreetEvent(1,'hit',4,2,9,x,z);
  const b=lane.pack(500).slice();
  assert.equal(b.length,24);
  assert.equal(b[0],1);
  assert.equal(b[8],0x76);
  assert.deepEqual(lane.pack(501).slice(8),b.slice(8));
  lane.sent(b,501,true);
  assert.equal(lane.stats.sent,1);
  assert.equal(lane.stats.propTx,2);
  assert.equal(lane.pack(510),null);
  lane.receive(peer,b,510);
  assert.deepEqual(hits,[[-4289.3125,8100.75,2.125,-.75,'cafe_chair'],[-4289.3125,8100.75,0,1,'cafe_table_b']]);
  assert.equal(lane.stats.propRx,2);
  assert.equal(lane.pack(520),null);
  lane.enable(false);
  assert.equal(props.send,null);
});

test('one horn per hold, no release sound on landing, nearby only and no spoofed distant events',()=>{
  const {car,peer,props,hits,horns,lane,at}=detailSetup();
  car.flying=true;lane.horn();
  car.flying=false;car.onFoot=true;lane.horn();
  assert.equal(lane.pack(0),null);
  car.onFoot=false;
  lane.horn();
  assert.ok(lane.due(1));
  const b=lane.pack(2).slice();
  assert.equal(b.length,8);assert.equal(b[0],0x86);
  lane.sent(b,2,true);
  lane.receive(peer,b,5);lane.receive(peer,b,6);
  assert.deepEqual(horns,[{x:-4300.3125,z:8100.75,th:car.th}]);
  for(let t=250;t<3000;t+=250){at(t);lane.horn();assert.equal(lane.pack(t),null);}
  at(3500);
  lane.horn({detail:{first:false}});
  assert.equal(lane.pack(3500),null);
  lane.horn({detail:{first:true}});
  props.send(car.x,car.z,.5,.5,'cafe_chair_b');
  const pair=lane.pack(3500).slice();
  assert.equal(pair.length,16);
  peer.x=car.x+56;lane.receive(peer,pair,3501);
  peer.x=car.x+20;lane.receive(peer,pair,3502);
  peer.x=car.x;
  const invalid=pair.slice();invalid[6]=1;invalid[15]=4;lane.receive(peer,invalid,3503);
  invalid[15]=0;invalid[13]=128;lane.receive(peer,invalid,3504);
  assert.deepEqual(hits,[]);assert.equal(horns.length,1);
  lane.receive(peer,pair,3505);
  assert.equal(hits.length,1);assert.equal(horns.length,2);
  peer.z=car.z+56;assert.equal(lane.pack(3506),null);
  at(6000);lane.horn();props.send(car.x,car.z,0,0,'cafe_table');
  assert.equal(lane.pack(6000),null);
});

test('constant dragging and horn spam stay inside the existing shared-street budget',()=>{
  const {car,props,lane,at}=detailSetup();
  let packets=0;
  for(let t=0;t<60000;t+=100){
    at(t);
    lane.horn();
    for(let i=0;i<20;i++)props.send(car.x+i*.5,car.z,1,2,'cafe_chair');
    const b=lane.pack(t);
    if(!b)continue;
    assert.ok(b.length<=32);lane.sent(b,t,false);packets++;
  }
  assert.ok(packets<=245);
  assert.equal(lane.stats.hornTx,1);
  assert.ok(lane.stats.propTx>900);
});

test('late arrivals receive a single snapshot, coalescing nearby peers and excluding unloaded chairs',()=>{
  const {car,peer,props,lane,at}=detailSetup();
  const c={x0:car.x,z0:car.z,x:car.x+1,z:car.z,st:0,model:'cafe_chair'};
  const expired={...c,x0:c.x0+2,dead:true};
  peer.x+=100;
  for(const slot of [c,expired])props.send(slot.x0,slot.z0,slot.x-slot.x0,0,slot.model,slot);
  assert.equal(lane.pack(1),null);
  peer.x=car.x;at(5000);
  lane.observe(peer,5000);
  lane.observe({...peer,seenFurniture:false},5100);
  assert.equal(lane.due(5500),false);
  at(7000);
  assert.equal(lane.due(7000),false);
  at(7310);
  assert.ok(lane.due(7310));
  const event=lane.pack(7310);
  assert.equal(event.length,8);
  assert.equal(event[5],16);
  lane.sent(event,7310,true);
  lane.observe(peer,7450);
  assert.equal(lane.pack(9500),null);
});

test('one nearby prop slap rides a state, handles negative coordinates and cannot echo',()=>{
  let slap;
  const calls=[];
  const props={
    registerStreetSlap(fn){slap=fn;},
    applyStreetSlap(...args){calls.push(args);slap(...args);return true;},
  };
  const car={x:-4100,z:8200}, p={...car,shown:true,lastRx:0};
  const events=streetEvents({props,car,others:new Map([[1,p]]),active:()=>true,now:()=>0});
  events.enable(true);
  events.sent(events.pack(0),0,false);
  slap(-4099.25,8199.5,-1,0,245);
  assert.ok(events.due(0));
  const b=events.pack(0,true);
  assert.equal(b.length,8);
  assert.equal(b[0],0xb6);
  events.sent(b,0,true);
  events.receive(p,b,0);
  events.receive(p,b,25);
  assert.deepEqual(calls,[[-4099.25,8199.5,-1,0,245]]);
  assert.equal(events.pack(50),null);
  p.x+=56;
  events.receive(p,b,200);
  slap(-4099.25,8199.5,-1,0,245);
  assert.equal(events.pack(201),null);
  assert.equal(calls.length,1);
  events.enable(false);
  assert.equal(slap,null);
});
