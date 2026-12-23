import assert from 'node:assert/strict';
import { parkingAvoidance } from './parking-avoidance.js';

const cars=[], abandoned=[];
let current=null;
const grid={near(x,z,r,out) {
  for(let i=0;i<cars.length;i++) out[i]=cars[i];
  return cars.length;
}};
const planner=parkingAvoidance(grid,()=>current,abandoned,{bus:{L:11,W:2.4}},()=>10);
const lane={dx:1,dz:0,rx:0,rz:1,w:8};
const v={x:0,z:0,v:10,ty:{L:4,W:1.8}};
const auto=(x,z,rot=Math.PI/2)=>({x,z,rot,sp:{L:4,W:1.8}});
const steer=(want=0)=>planner.offset(v,lane,want);
assert.equal(steer(.4),.4);
cars.push(auto(10,1));
const left=steer();
assert.ok(left<-.8 && left>-1.2);
// Occupied track must not be chosen even if a scooter wants to filter there.
assert.equal(steer(1),left);
v.swerve=left; v.z=left;
assert.equal(steer(),left,'do not oscillate once shifted');
v.swerve=v.z=0;
assert.equal(planner.offset(v,{...lane,br:true},.2),.2);
cars[0]=auto(-4.1,0);
assert.equal(steer(),0,'rear bumper cleared');
cars[0]=auto(3,1.7,0);
assert.ok(steer() < -1.2,'account for parked vehicle at right angles');
cars[0]=auto(10,0);
assert.ok(steer() < -1.8,'prefer the road centre when both sides are available');
const wide={...lane,w:13,ow:true};
cars.push(auto(9,-2.7));
const right=planner.offset(v,wide,0);
assert.ok(right>1.8);
cars.reverse();
assert.equal(planner.offset(v,wide,0),right);
cars.length=0;

// Local parking and the matching network snapshot on another client.
current={x:5.1,z:.8,y:10,th:1.56,length:4,width:1.8};
planner.refresh(true,[]);
assert.equal(steer(),left);
current=null;
const peer={shown:true,parking:{x:5,z:1,th:Math.PI/2,type:'panda'},prop:{length:4,width:1.8}};
planner.refresh(true,[peer]);
assert.equal(steer(),left);
peer.parking.type='street:bus';
planner.refresh(true,[peer]);
assert.ok(steer()<left,'use traffic dimensions for borrowed buses');
peer.prop=null;
planner.refresh(true,[peer]);
assert.equal(steer(),0,'no lingering obstacle after collection or despawn');
abandoned.push({pose:{x:4,z:1,th:Math.PI/2,y:17},length:4,width:1.8});
planner.refresh(false);
assert.equal(steer(),0,'ignore cars parked on another deck');
abandoned[0].pose.y=10;
planner.refresh(false);
assert.equal(steer(),left);

// Match the scheduled 100 ms reaction cadence at two different frame rates.
function drive(hz) {
  let min=Infinity, goal=0;
  for(let tick=0; tick<=hz*6; ++tick) {
    v.x=-22+tick*10/hz;
    v.z=v.swerve;
    if(tick%(hz/10)===0) goal=steer();
    if(Math.abs(v.x-4)<4) min=Math.min(min,Math.abs(v.z-1));
    v.swerve+=Math.max(-3/hz,Math.min(3/hz,goal-v.swerve));
  }
  assert.equal(v.swerve,0);
  assert.ok(min>1.8,'no geometric contact');
  return min;
}
assert.equal(drive(30),drive(60));
console.log('PASS parked vehicle avoidance, both directions, network snapshots, decks and frame cadence');

import { laneSchedule,mix } from './lane-schedule.js';
// A narrow alley in which neither kerb leaves enough room to pass.
// Keep the car present and stationary after its own scheduled path expires.
function alley(hz, hide=false) {
  let visible=true;
  const edge={...lane,a:0,b:1,len:100,w:3.5,ow:true};
  const data={sharedLanes:[-7,0,30000,1,0,0,1000]};
  const G={NX:[0,100],NZ:[0,0],version:1,tiles:new Map([[1,{done:true,x0:0,z0:0,edges:[edge],src:{data}}]])};
  let next=0;
  const react=(active,now)=>{
    if (now<next) return;
    next=now+100;
    for(const m of active.values()) m.desiredOffset=planner.offset(m,edge,0);
  };
  const s=laneSchedule(G,(id,kind,e)=>({id,age:0,ty:v.ty,route:[e]}),react,null,m=>visible && m.age!==undefined);
  const departure=60000-mix(7)%30000;
  abandoned.length=0; planner.refresh(true,[]);
  cars[0]=auto(50,.45);
  let braking=false;
  for(let i=0;i<=hz*13;i++) {
    s.update(50,0,departure+i*1000/hz,60);
    assert.equal(s.active.size,1);
    const [m]=s.active.values();
    assert.ok(m.x<=45.401,'never clip into a parked obstacle');
    if (m.v>0 && m.v<9.9) braking=true;
    if (i>6*hz) assert.equal(m.v,0);
  }
  assert.ok(braking);
  const [m]=s.active.values(), stopped=m.x;
  if (hide) {
    // While visible, even a distant stopped vehicle stays. Retire it
    // out of sight, then allow the next departure in the same slot.
    s.update(120,0,departure+13100,60);
    assert.equal(s.active.size,1);
    visible=false;
    s.update(120,0,departure+13200,60);
    assert.equal(s.active.size,0);
    s.update(50,0,departure+30100,60);
    assert.equal(s.active.size,1);
  } else {
    cars.length=0;
    s.update(50,0,departure+13100,60);
    s.update(50,0,departure+13200,60);
    assert.ok(m.x>stopped && m.x<=stopped+1.01,'smooth release without teleport');
  }
  return stopped;
}
assert.ok(Math.abs(alley(60)-alley(20,true))<.001);
console.log('PASS hard stop, no clipping, resume when cleared, retire out of sight and rejoin next departure');

// A joining client streams a car halfway past a parked delivery van.
// It must begin on the clear line and restore the centre on a later probe.
abandoned.length=0;cars.length=0;current=null;planner.refresh(true,[]);
const probe={ty:{L:4,W:1.8}};
const pose={x:10,z:0,dx:1,dz:0,e:lane,v:10};
cars.push(auto(10,1));
assert.equal(planner.approach(probe,pose,[],0),true);
assert.equal(probe.x,10);
assert.equal(probe.z,pose.berth);
assert.ok(probe.z<-.8);
pose.e={...lane,w:2.5,ow:true};cars[0]=auto(10,0);
assert.equal(planner.approach(probe,pose,[],0),false);
cars.length=0;
assert.equal(planner.approach(probe,pose,[],0),true);
assert.equal(probe.z,0);
assert.equal(pose.berth,0);

// This lane fits a 12 cm cushion but not the preferred 26 cm.
// A car admitted on the narrow line must be able to drive along it.
const tight={...lane,w:3.9,ow:true,sharedOffset:0};
cars.push(auto(3.8,1));
pose.x=0;pose.e=tight;
assert.equal(planner.approach(probe,pose,[],0),true);
assert.ok(pose.berth<-.89 && pose.berth>=-.97);
probe.swerve=pose.berth;
assert.equal(planner.offset(probe,tight,0,[],0),pose.berth);
assert.equal(probe.parkingGap,Infinity);

// Piazza Marina, two approaches to the same bend. A 20 cm difference
// in the lateral offset used to leave the late arrival stopped forever.
const bend={...lane,w:6,sharedOffset:1.2};
const ape={ty:{L:3.2,W:1.4},inLane:true,laneX:590.297,laneZ:-236.551,
  laneDx:Math.sin(.461),laneDz:Math.cos(.461),h:.622,v:0,freeSpeed:7.48};
cars[0]={x:590.554,z:-231.843,rot:.61,sp:{L:4.06,W:1.69}};
for(const shift of [-.077,.12]) {
  ape.swerve=shift;
  ape.x=ape.laneX-ape.laneDz*shift;
  ape.z=ape.laneZ+ape.laneDx*shift;
  planner.offset(ape,bend,0);
  assert.ok(ape.parkingGap>.1,'both cars can turn past the parked flank');
}
assert.ok(ape.parkingGap<=.3,'limit creep until the next reaction');
// Move the same parked car directly into the path. No room to creep.
cars[0].x=ape.x+ape.laneDx*4.3;
cars[0].z=ape.z+ape.laneDz*4.3;
planner.offset(ape,bend,0);
assert.equal(ape.parkingGap,0);

// Francia, road 5117. Two clients first saw the same Panda 828 ms
// apart. The later centre had passed the player's centre, but the
// projected rear of the Panda still overlapped the Lapa by over 2 m.
cars.length=0;
const francia={w:4,sharedOffset:.92};
const panda={ty:{L:3.65,W:1.64}};
const lapa={x:-3396.4,z:-4371.6,dx:-.92384284,dz:.38277201,l:1.5,w:.75};
const arrived={x:-3395.0559,z:-4371.8813,dx:.7503,dz:-.6611,e:francia,v:4.39};
const earlier={x:-3398.0235,z:-4369.2394,dx:.9279,dz:-.3727,e:francia,v:4.39};
assert.equal(planner.approach(panda,earlier,[lapa],1),true);
assert.ok(earlier.berth>.1);
assert.equal(planner.approach(panda,arrived,[lapa],1),false,'late join must retry behind the player');
assert.equal(planner.approach(panda,arrived,[],0),true,'released when the player leaves');
const narrow={...lane,w:3.5,ow:true,sharedOffset:0};
const overlap={x:0,z:0,dx:1,dz:0,e:narrow,v:6};
cars.push(auto(-.5,0));
assert.equal(planner.approach(panda,overlap,[],0),false,'parked cars reserve their rear too');
const driving={ty:panda.ty,inLane:true,x:0,z:0,v:6};
planner.offset(driving,narrow,0);
assert.equal(driving.parkingGap,Infinity,'already driving away from a rear impact');
assert.equal(planner.approach(panda,{...overlap,e:wide},[],0),true,'wide road still has a safe berth');
cars[0].x=-4;
assert.equal(planner.approach(panda,overlap,[],0),true,'no stop once the rear clears');
