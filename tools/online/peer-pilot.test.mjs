import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {peerPilot} from '../../src/online/peer-pilot.js';
import {encodeFleet} from '../../src/online/peer-fleet.js';
import {stateFrame} from '../../src/online/wire.js';

// Street times are UTC. The nearby-peer timeouts use the local monotonic clock.
const here={x:606,z:-195}, there={x:-3398.31,z:-4376.2};
const at=1797882400000, t=Math.ceil(performance.now())+1000;
mock.method(Date,'now',()=>at);
const pose=stateFrame({...here,t:11,v:2,th:1},Uint8Array.of(1,2,3,4,5,6,7,8));
const car={...here,inLane:true,path:{kind:0,id:7134},v:3,freeSpeed:5,
  departureMs:at-40000,sampleTime:31500,swerve:-.3};
const peer=(handle,opts={})=>({...here,handle,lastRx:t,shown:true,held:true,...opts});
function client(handle,peers){
  const self=peer(handle), others=new Map(peers.map(p=>[p.handle,p]));
  const traffic={peerLane:{},junction:{tick:at*.03},streetVehicles:new Map([[1,{...car}]])};
  const pilot=peerPilot(traffic,self,others,()=>self.handle);
  pilot.enable(true);
  return {self,others,traffic,lane:traffic.peerLane,pilot};
}
const forward=(id,payload)=>Uint8Array.of(96,id&255,id>>>8,...payload);
const sample=(id,when=at)=>forward(id,encodeFleet(here,when,[car]));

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
  assert.deepEqual(b.lane.frame.rows,[{route:7134,departureMs:car.departureMs,clock:31500,swerve:-.3,rate:.6}]);
  assert.equal(b.pilot.stats().rx,1);
});

test('ignore unavailable and distant peers, then stop publishing when the observer expires',()=>{
  const {pilot,others}=client(9,[
    peer(1,{away:true}),peer(2,{shown:false}),peer(3,{held:false}),
    peer(4,{lastRx:t-6001}),peer(5,there),peer(6,{x:606-76}),
    peer(10,{parked:true,lastRx:t-15000})
  ]);
  assert.equal(pilot.due(t),true);
  assert.equal(pilot.stats().owner,9);
  assert.equal(pilot.due(t+1100),false);
  assert.equal(pilot.stats().owner,0);
  others.clear();
  assert.equal(pilot.due(t+1800),false);
});

test('a pair forms at 75 metres and holds until 84, anywhere in the city',()=>{
  for(const c of [here,there,{x:12,z:40}]){
    const {self,pilot,others}=client(500,[peer(300,c)]);
    const owner=(d,when)=>{Object.assign(self,{x:c.x+d,z:c.z});pilot.due(when);return pilot.stats().owner;};
    self.x+=200;pilot.enable(true);
    others.get(300).lastRx=t+5000;
    assert.deepEqual([80,74,83,85,80].map((d,i)=>owner(d,t+200*(i+1))),[0,300,300,0,0]);
  }
});

test('in a row of players the middle one follows the first and passes the clocks on',()=>{
  const first=peer(10), middle=peer(20,{x:606+60}), last=peer(30,{x:606+120});
  const a=client(10,[middle]), b=client(20,[first,last]), c=client(30,[middle]);
  b.self.x=middle.x;c.self.x=last.x;
  for(const p of [a,b,c])p.pilot.enable(true);
  assert.deepEqual([a,b,c].map(p=>p.pilot.due(t)),[true,true,false]);
  assert.deepEqual([a,b,c].map(p=>p.pilot.stats().owner),[10,10,20]);
  b.pilot.receive(sample(10),t);
  assert.equal(b.lane.frame.at,at);
  last.x=606+70;
  assert.equal(b.pilot.due(t+200),false);
});

test('reject wrong senders, truncated payloads, old clocks and duplicate snapshots atomically',()=>{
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
  pilot.receive(forward(299,encodeFleet(here,at+100,[])),t);
  assert.equal(pilot.stats().rx,1);
  assert.equal(pilot.stats().stale,2);
  assert.equal(pilot.stats().invalid,3);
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
  pilot.due(t+200);
  assert.equal(lane.frame,null);
  assert.equal(pilot.stats().owner,301);
  pilot.receive(sample(301),t+210);
  assert.equal(lane.frame.at,at);
  assert.equal(pilot.stats().rx,2);
});

test('an owner that says nothing is passed over until it speaks',()=>{
  const {pilot,lane,others}=client(500,[peer(100),peer(200),peer(600)]);
  for(const p of others.values())p.lastRx=t+20000;
  assert.equal(pilot.due(t),false);
  pilot.due(t+1800);
  assert.equal(pilot.stats().owner,100);
  pilot.due(t+2200);
  assert.equal(pilot.stats().owner,200);
  assert.equal(pilot.due(t+5000),false);
  assert.equal(pilot.due(t+5400),true);
  assert.equal(pilot.stats().owner,500);
  pilot.receive(sample(200),t+6500);
  assert.equal(pilot.stats().owner,200);
  assert.ok(lane.frame);
  pilot.receive(forward(100,Uint8Array.of(3,0,0,0,0,0,0)),t+6600);
  assert.equal(pilot.stats().owner,200);
  pilot.receive(sample(100),t+6700);
  assert.equal(pilot.stats().owner,100);
  assert.equal(pilot.due(t+6900),false);
});

test('parting or a lost connection revokes the current snapshot',()=>{
  const {pilot,lane,self}=client(500,[peer(300)]);
  pilot.receive(sample(300),t);
  self.x+=90;
  pilot.due(t+200);
  assert.equal(lane.frame,null);
  assert.equal(pilot.stats().owner,0);
  self.x-=90;
  pilot.receive(sample(300),t+300);
  assert.equal(lane.frame.at,at);
  pilot.enable(false);
  pilot.receive(sample(300),t+700);
  assert.equal(lane.frame,null);
  assert.equal(pilot.stats().owner,0);
});
