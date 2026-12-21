import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {peerPilot} from '../../src/online/peer-pilot.js';
import {encodeFleet,CENTRES} from '../../src/online/peer-fleet.js';
import {stateFrame} from '../../src/online/wire.js';

// Street times are UTC. The nearby-peer timeouts use the local monotonic clock.
const at=1797882400000, t=Math.ceil(performance.now())+1000;
mock.method(Date,'now',()=>at);
const pose=stateFrame({...CENTRES[1],t:11,v:2,th:1},Uint8Array.of(1,2,3,4,5,6,7,8));
const car={...CENTRES[1],inLane:true,path:{kind:0,id:7134},v:3,freeSpeed:5,
  departureMs:at-40000,sampleTime:31500,swerve:-.3};
const peer=(handle,opts={})=>({...CENTRES[1],handle,lastRx:t,shown:true,held:true,...opts});
function client(handle,peers){
  const self=peer(handle), others=new Map(peers.map(p=>[p.handle,p]));
  const traffic={peerLane:{},junction:{tick:at*.03},streetVehicles:new Map([[1,{...car}]])};
  const pilot=peerPilot(traffic,self,others,()=>self.handle);
  pilot.enable(true);
  return {self,others,traffic,lane:traffic.peerLane,pilot};
}
const forward=(id,payload)=>Uint8Array.of(96,id&255,id>>>8,...payload);
const sample=(id,when=at)=>forward(id,encodeFleet(1,when,[car]));

test('a non-owner opts in on a normal pose and retries only until a successful send',()=>{
  const {pilot}=client(300,[peer(200)]);
  assert.equal(pilot.due(t),false);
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

test('an eligible pair selects the same lowest handle and preserves the existing pose and hits',()=>{
  const a=client(499,[peer(500)]), b=client(500,[peer(499)]);
  assert.equal(a.pilot.due(t),true);
  assert.equal(b.pilot.due(t),false);
  const out=a.pilot.wrap(pose,t,true);
  assert.deepEqual(out.subarray(0,2+pose.length),Uint8Array.of(10,pose.length,...pose));
  a.pilot.sent(out,t);
  assert.equal(a.pilot.due(t+100),false);
  assert.equal(a.pilot.due(t+1500),true);
  assert.equal(a.pilot.stats().bytes,out.length-pose.length);
  b.pilot.receive(forward(499,out.subarray(2+out[1])),t+40);
  assert.equal(b.lane.frame.at,at);
  assert.deepEqual(b.lane.frame.rows,[{route:7134,departureMs:car.departureMs,low:31500,swerve:-.3,rate:.6}]);
  assert.equal(b.pilot.stats().rx,1);
});

test('ignore unavailable and unrelated peers, then stop publishing when the observer expires',()=>{
  const {self,pilot,others}=client(9,[
    peer(1,{away:true}),peer(2,{shown:false}),peer(3,{held:false}),
    peer(4,{lastRx:t-6001}),peer(5,CENTRES[2]),peer(6,{x:606-65}),
    peer(10,{parked:true,lastRx:t-15000})
  ]);
  self.x+=65;
  assert.equal(pilot.due(t),true);
  assert.equal(pilot.stats().owner,9);
  assert.equal(pilot.due(t+1100),false);
  assert.equal(pilot.stats().owner,0);
  others.clear();
  assert.equal(pilot.due(t+1800),false);
});

test('reject wrong senders, zones, truncated payloads, old clocks and duplicate snapshots atomically',()=>{
  const {pilot,lane}=client(500,[peer(299),peer(300)]);
  pilot.receive(sample(299),t);
  const frame=lane.frame;
  assert.ok(frame);
  pilot.receive(sample(300,at+10),t);
  pilot.receive(sample(500,at+20),t);
  pilot.receive(sample(299),t);
  pilot.receive(sample(299,at-50),t);
  pilot.receive(sample(299,at-3000),t);
  pilot.receive(sample(299,at+100).subarray(0,14),t);
  pilot.receive(forward(299,encodeFleet(2,at+100,[{...car,...CENTRES[2]}])),t);
  pilot.receive(forward(299,encodeFleet(1,at+100,[])),t);
  assert.equal(pilot.stats().rx,1);
  assert.equal(pilot.stats().stale,2);
  assert.equal(pilot.stats().invalid,4);
  assert.equal(lane.frame,frame);
  pilot.receive(sample(299,at+100),t+150);
  assert.equal(lane.frame.at,at+100);
});

test('handover clears the prior frame and admits the next owner even at the same tick',()=>{
  const {pilot,lane,others}=client(500,[peer(301),peer(300)]);
  pilot.receive(sample(300),t);
  assert.equal(pilot.stats().owner,300);
  others.delete(300);
  pilot.receive(sample(300,at+50),t+60);
  assert.equal(lane.frame,null);
  assert.equal(pilot.stats().owner,301);
  pilot.receive(sample(301),t+70);
  assert.equal(lane.frame.at,at);
  assert.equal(pilot.stats().rx,2);
});

test('an exit, zone change or connection loss revokes the current snapshot',()=>{
  const {pilot,lane,self,others}=client(500,[peer(300)]);
  pilot.receive(sample(300),t);
  self.x+=75;
  pilot.due(t+200);
  assert.equal(lane.frame,null);
  assert.equal(pilot.stats().zone,0);
  self.x-=75;
  pilot.receive(sample(300),t+300);
  assert.equal(lane.frame.at,at);
  Object.assign(self,CENTRES[2]);
  Object.assign(others.get(300),CENTRES[2]);
  pilot.due(t+500);
  assert.equal(pilot.stats().zone,2);
  assert.equal(lane.frame,null);
  pilot.receive(forward(300,encodeFleet(2,at,[{...car,...CENTRES[2]}])),t+600);
  assert.equal(lane.frame.zone,2);
  pilot.enable(false);
  pilot.receive(sample(300),t+700);
  assert.equal(lane.frame,null);
  assert.equal(pilot.stats().owner,0);
});
