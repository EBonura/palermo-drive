import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {peerPilot} from '../../src/online/peer-pilot.js';
import {encodeFleet} from '../../src/online/peer-fleet.js';
import {stateFrame} from '../../src/online/wire.js';

// Street times are UTC. The nearby-peer timeouts use the local monotonic clock.
const here={x:606,z:-195}, there={x:-3398.31,z:-4376.2};
const at=1797882400000, t=Math.ceil(performance.now())+5000;
mock.method(Date,'now',()=>at);
const pose=stateFrame({...here,t:11,v:2,th:1},Uint8Array.of(1,2,3,4,5,6,7,8));
const car={...here,inLane:true,path:{kind:0,id:7134},v:3,freeSpeed:5,
  departureMs:at-40000,sampleTime:31500,swerve:-.3};
const peer=(handle,opts={})=>({...here,handle,lastRx:t,shown:true,held:true,...opts});
function client(handle,peers){
  const self=peer(handle), others=new Map(peers.map(p=>[p.handle,p]));
  const traffic={peerLane:{sources:[]},junction:{tick:at*.03},streetVehicles:new Map([[1,{...car}]])};
  const pilot=peerPilot(traffic,self,others,()=>self.handle);
  pilot.enable(true);
  // Past the time in which a newcomer only listens.
  return {self,others,traffic,lane:traffic.peerLane,pilot};
}
const forward=(id,payload)=>Uint8Array.of(96,id&255,id>>>8,...payload);
const sample=(id,when=at)=>forward(id,encodeFleet(here,when,[car]));

test('a player opts in on a normal pose and retries only until a successful send',()=>{
  const {pilot}=client(300,[peer(200)]);
  const packet=pilot.wrap(pose,t,false);
  assert.deepEqual(packet,Uint8Array.of(10,pose.length,...pose));
  assert.deepEqual(pilot.wrap(pose,t+50,false),packet);
  pilot.sent(packet,t+50);
  assert.equal(pilot.wrap(pose,t+100,false),pose);
  assert.equal(pilot.stats().tx,0);
  pilot.enable(false);
  assert.equal(pilot.wrap(pose,t+150,false),pose);
  pilot.enable(true);
  assert.deepEqual(pilot.wrap(pose,t+200,false),packet);
});

const owners=c=>c.lane.sources.map(s=>s.self?'self':s.peer.handle);

test('both of a pair publish, and the existing pose and hits are preserved',()=>{
  const a=client(499,[peer(500,{x:here.x+150})]), b=client(500,[peer(499)]);
  b.self.x+=150;b.pilot.enable(true);
  assert.equal(a.pilot.due(t),true);
  const out=a.pilot.wrap(pose,t,true);
  assert.deepEqual(out.subarray(0,2+pose.length),Uint8Array.of(10,pose.length,...pose));
  a.pilot.sent(out,t);
  assert.equal(a.pilot.due(t+100),false);
  assert.equal(a.pilot.due(t+800),true);
  assert.equal(a.pilot.stats().bytes,out.length-pose.length);
  b.pilot.receive(forward(499,out.subarray(2+out[1])),t+40);
  assert.deepEqual(b.lane.sources.at(-1).frame.rows,[{route:7134,departureMs:car.departureMs,clock:31500,swerve:-.3,rate:.6,held:false}]);
  assert.equal(b.pilot.due(t+200),true);
  assert.deepEqual(owners(b),['self',499]);
});

test('unavailable and distant peers do not count, and the last one to leave ends it',()=>{
  const {pilot,others}=client(9,[
    peer(1,{away:true}),peer(2,{shown:false}),peer(3,{held:false}),
    peer(4,{lastRx:t-6001}),peer(5,there),peer(6,{x:here.x-226})
  ]);
  assert.equal(pilot.due(t),false);
  const p=peer(10,{x:here.x+224});
  others.set(10,p);
  assert.equal(pilot.due(t+200),true);
  p.x=here.x+235;
  assert.equal(pilot.due(t+400),true);
  p.x=here.x+237;
  assert.equal(pilot.due(t+600),false);
  p.x=here.x+230;
  assert.equal(pilot.due(t+800),false);
});

test('someone who just arrived listens first, whatever the handle',()=>{
  const {pilot,self,lane}=client(5,[peer(300,{lastRx:t+9000})]);
  self.x+=90;
  assert.equal(pilot.due(t),false);        // jumped there
  assert.equal(pilot.due(t+3900),false);
  pilot.receive(sample(300),t+3950);
  assert.deepEqual(lane.sources.map(s=>s.peer.handle),[300]);
  assert.equal(pilot.due(t+4100),true);
});

test('in a group standing together only the lowest publishes, until they part',()=>{
  const {pilot,self}=client(500,[peer(300,{lastRx:t+9000})]);
  assert.equal(pilot.due(t),true);         // nothing heard yet
  pilot.receive(sample(300),t+100);
  assert.equal(pilot.due(t+200),false);
  self.x+=50;
  assert.equal(pilot.due(t+400),false);
  self.x+=6;
  assert.equal(pilot.due(t+600),true);
  self.x-=10;
  assert.equal(pilot.due(t+800),true);
  const low=client(300,[peer(500,{lastRx:t+9000})]);
  low.pilot.due(t);low.pilot.receive(sample(500),t+100);
  assert.equal(low.pilot.due(t+200),true);
});

test('a neighbour that falls silent no longer holds its place',()=>{
  const {pilot,lane}=client(500,[peer(300,{lastRx:t+9000})]);
  pilot.due(t);pilot.receive(sample(300),t+100);
  assert.equal(pilot.due(t+1900),false);
  lane.sources[0].frame=null;              // peer-lanes.js drops a frame past its time
  assert.equal(pilot.due(t+2300),true);
  pilot.due(t+3300);
  assert.equal(pilot.stats().sources,0);
});

test('truncated payloads, old clocks, strangers and duplicate snapshots change nothing',()=>{
  const {pilot,lane}=client(500,[peer(299),peer(301,there)]);
  pilot.receive(sample(299),t);
  const frame=lane.sources.at(-1).frame;
  for(const b of [sample(301,at+10),sample(500,at+20),sample(77,at+20),sample(299),sample(299,at-50),
      sample(299,at-3000),sample(299,at+100).subarray(0,14),forward(299,encodeFleet(here,at+100,[]))])pilot.receive(b,t);
  assert.equal(pilot.stats().rx,1);
  assert.equal(pilot.stats().stale,2);
  assert.equal(pilot.stats().invalid,3);
  assert.equal(lane.sources.at(-1).frame,frame);
  pilot.receive(sample(299,at+100),t+150);
  assert.equal(lane.sources.at(-1).frame.at,at+100);
});

test('leaving, or a lost connection, revokes the snapshots',()=>{
  const {pilot,lane,others}=client(500,[peer(300),peer(301)]);
  pilot.receive(sample(300),t);
  pilot.receive(sample(301),t);
  assert.equal(pilot.stats().sources,2);
  others.delete(300);
  pilot.due(t+200);
  assert.deepEqual(lane.sources.map(s=>s.peer.handle),[301]);
  pilot.enable(false);
  pilot.receive(sample(301,at+100),t+300);
  assert.equal(lane.sources.length,0);
});

test('a vehicle that brakes where the others expect it to run on is told at once, but never a third time within a second',()=>{
  const {pilot,traffic}=client(300,[peer(500,{x:here.x+150,lastRx:t+9000})]);
  const v=traffic.streetVehicles.get(1);
  pilot.due(t);pilot.sent(pilot.wrap(pose,t,true),t);
  const step=(ms,clock)=>{traffic.junction.tick=(at+ms)*.03;v.sampleTime=car.sampleTime+clock;};
  const rate=v.v/v.freeSpeed, short=1500/v.freeSpeed;
  step(300,300*rate);assert.equal(pilot.due(t+300),false,'where they put it');
  step(100,100*rate-short);assert.equal(pilot.due(t+100),false,'too soon');
  step(300,300*rate-short);assert.equal(pilot.due(t+300),true,'a metre and a half short');
  pilot.sent(pilot.wrap(pose,t+300,true),t+300);
  step(600,-short);assert.equal(pilot.due(t+600),false,'a third within the second');
  assert.equal(pilot.due(t+1010),true);
});
test('in a group the one who holds a vehicle still publishes too',()=>{
  const {pilot,traffic}=client(300,[peer(200)]);
  pilot.receive(sample(200),t+20);
  assert.equal(pilot.due(t+800),false);
  Object.assign(traffic.streetVehicles.get(1),{holdMine:true,heldUntil:at+5000});
  assert.equal(pilot.due(t+1000),true);
});
