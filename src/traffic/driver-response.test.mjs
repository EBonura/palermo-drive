import test from 'node:test';
import assert from 'node:assert/strict';
import { playerClearance, stoppedDriver, yieldContact } from './driver-response.js';
import { laneSchedule, mix } from './lane-schedule.js';
import { parkingAvoidance } from './parking-avoidance.js';
import { junctionGap } from './priority.js';
import { FOOT } from '../player/player-footprint.js';

const ty={L:4,W:1.8};
const vehicle=()=>({x:0,z:0,h:0,v:0,ty,route:[{}]});
test('only a stationary local blockage in the path triggers the horn, also while on foot',()=>{
  for(const street of [false,true]) for(const foot of [false,true]) {
    const v={...vehicle(),street}, car={x:0,z:4,onFoot:foot};
    const gap=(sameLevel=true)=>playerClearance(v,car,0,1,FOOT,foot ? .3 : 2.25,()=>sameLevel);
    let horns=0;
    function step(n,still=true) {
      for(let i=0;i<n;i++) stoppedDriver(v,gap(),still,1/30,()=>horns++);
    }
    assert.equal(gap(false),Infinity);
    car.x=3;assert.equal(gap(),Infinity);
    car.x=0;car.z=-1;assert.equal(gap(),Infinity);
    car.z=4;
    step(60,false);
    v.v=3;step(60);
    v.v=0;v.sigHold=true;step(60);
    assert.equal(horns,0);
    v.sigHold=false;step(23);assert.equal(horns,0);
    step(2);assert.equal(horns,1);assert.equal(v.playerBlocked,true);
    step(106);assert.equal(horns,2);
    v.driverOut=true;step(120);assert.equal(horns,2);assert.equal(v.playerBlocked,true);
    car.x=5;step(1);assert.equal(v.playerBlocked,false);
  }
});

test('last-resort civilian stop does not shove an idle player or prevent a player ram',()=>{
  for(const street of [false,true]) {
    const car={x:0,z:4,vx:0,vz:0};
    const v={...vehicle(),v:21,street,parkingHold:{speed:21}};
    assert.equal(yieldContact(v,car,0,1,0,1,.2),true);
    assert.deepEqual(car,{x:0,z:4,vx:0,vz:0});
    assert.equal(v.v,0);assert.equal(v.parkingHold.speed,0);
    assert.equal(v.z,street?0:-.2);
    car.vz=-10;
    assert.equal(yieldContact(v,car,0,1,0,1,.2),false);
  }
});

test('crossing drivers yield to the right at a tie, independently of iteration order',()=>{
  const a={...vehicle(),streetId:44,v:10,laneDx:1,laneDz:0};
  const b={...vehicle(),streetId:77,v:10,laneDx:0,laneDz:-1};
  assert.ok(junctionGap(a,b,9,9)<6);
  assert.equal(junctionGap(b,a,-9,-9),Infinity);
  assert.equal(junctionGap(a,b,5,-5),Infinity);
  assert.equal(junctionGap(a,b,3.25,3.25),0);
  assert.equal(junctionGap(b,a,-3.25,-3.25),Infinity);
  b.route[0].br=true;
  assert.equal(junctionGap(a,b,9,9),Infinity);
});

test('shared traffic stops in an alley at 12–60 Hz, stays put while the driver is out, and passes on a wide road',()=>{
  for(const speed of [4,12,25,36]) for(const hz of [12,20,30,60]) for(const narrow of [false,true]) {
    const w=narrow?3.2:8;
    const edge={dx:1,dz:0,rx:0,rz:1,w,ow:narrow,a:0,b:1,len:100,v:speed};
    const data={sharedLanes:[-7,0,90000,1,0,0,Math.round(10000/speed)]};
    const G={NX:[0,100],NZ:[0,0],version:1,tiles:new Map([[1,{done:true,x0:0,z0:0,edges:[edge],src:{data}}]])};
    const planner=parkingAvoidance({near:()=>0},()=>null,[],{},()=>0);
    const player={x:50,z:narrow ? .45 : 1.84,dx:-1,dz:0,l:2.35,w:1.05};
    const peer={...player,x:52,z:player.z+2.6};
    const players=[player,peer];
    let next=0;
    const react=(active,now)=>{
      if(now<next)return;
      next=now+100;
      for(const m of active.values()) if(!m.driverOut) {
        const goal=planner.offset(m,edge,0,players,players.length), gap=m.parkingGap;
        players.reverse();
        assert.equal(goal,planner.offset(m,edge,0,players,players.length));
        assert.equal(gap,m.parkingGap);
        m.desiredOffset=goal;
      }
    };
    const s=laneSchedule(G,(id,kind,e)=>({...vehicle(),id,age:0,route:[e]}),react,null,()=>false);
    const departure=180000-mix(7)%90000;
    let i=0, m;
    const tick=(focus=50)=>{s.update(focus,0,departure+i++*1000/hz,60);[m]=s.active.values();};
    do {
      tick();
      assert.ok(m);
      if(narrow) assert.ok(m.x<=45.001);
      else if(Math.abs(m.x-50)<4.35) assert.ok(Math.abs(m.z-player.z)>1.95);
      assert.ok(i<hz*(80/speed+4),'no unintended stall');
    } while(narrow ? m.v>0 : m.x<57);
    if(!narrow)continue;
    const stopped=m.x;
    assert.ok(stopped>44.9);
    m.driverOut=true;players.length=0;
    for(let k=0;k<hz*5;k++){tick(120); assert.equal(m.x,stopped); assert.equal(m.v,0);}
    m.driverOut=false;
    for(let k=0;k<hz;k++)tick();
    assert.ok(m.x>stopped && m.x<stopped+3);
  }
});

test('a stopped bus occupies its whole crossing until its tail clears',()=>{
  const a={...vehicle(),ty:{L:4,W:2},streetId:44,v:10,laneDx:1,laneDz:0};
  const b={...vehicle(),ty:{L:12,W:2.4},streetId:77,v:0,laneDx:0,laneDz:-1};
  for(const side of [-6.85,0,6.85]){
    assert.ok(Math.abs(junctionGap(a,b,9,side)-5.45)<1e-6);
  }
  assert.equal(junctionGap(a,b,9,7.2),Infinity);
  assert.equal(junctionGap(a,b,9,-7.2),Infinity);
  assert.equal(junctionGap(a,b,-2,0),Infinity);
  assert.equal(junctionGap(a,b,2.8,0),0);
  b.route[0].br=true;
  assert.equal(junctionGap(a,b,9,0),Infinity);
});

test('a diagonal tail only blocks the swept portion of the lane',()=>{
  const a={...vehicle(),ty:{L:4,W:2},v:8,laneDx:1,laneDz:0};
  const b={...vehicle(),ty:{L:10,W:2},v:.15,laneDx:.6,laneDz:.8};
  const near=junctionGap(a,b,10,3),far=junctionGap(a,b,10,-3);
  assert.ok(near>3 && near<5);
  assert.ok(far>7 && far<10);
  assert.equal(junctionGap(a,b,10,6),Infinity);
  b.laneDx=-.6;b.laneDz=-.8;
  assert.equal(junctionGap(a,b,10,3),near);
});

test('a diagonal crossing reserves the inner front corner, including on a wide vehicle',()=>{
  const a={...vehicle(),ty:{L:4.68,W:1.82},streetId:6,v:5,laneDx:1,laneDz:0};
  const b={...vehicle(),ty:{L:3.65,W:1.64},streetId:7,v:5,laneDx:.6,laneDz:-.8};
  // Centre lines cross 6 m ahead of each driver. The right-hand car wins.
  const gap=junctionGap(a,b,2.4,4.8);
  assert.ok(Math.abs((6-gap-2.34)*.8-.91*.6-.82-.35)<1e-6);
  assert.equal(junctionGap(b,a,-2.4,-4.8),Infinity);
});

test('the Punto holds its line through a stop and restart on the turning Vespa route',()=>{
  const punto={...vehicle(),streetId:2981691207,ty:{L:4.06,W:1.69},v:2.26,
    x:592.089765,z:-238.38397,laneDx:-.563221,laneDz:-.826306,parkingHold:{}};
  const bike={...vehicle(),streetId:3650817445,ty:{L:1.8,W:.7},parkingHold:{},
    route:[{dx:-.887755,dz:.460317}],laneDx:-.575914,laneDz:.81751};
  const dx=590.845252-punto.x,dz=-242.633033-punto.z;
  for(const v of [0,.2,.34,.35,.6,2,6]){
    bike.v=v;
    assert.equal(junctionGap(punto,bike,dx,dz),0);
    assert.equal(junctionGap(bike,punto,-dx,-dz),Infinity);
  }
  // The Vespa completed the bend. A stopped vehicle outside the
  // crossing cannot reserve the intersection indefinitely.
  bike.v=0;bike.laneDx=.54;bike.laneDz=.842;
  assert.equal(junctionGap(punto,bike,591.1056-punto.x,-235.2043-punto.z),Infinity);
});

test('a scooter yields before the Vespa bends around the Piazza Marina corner',()=>{
  const scooter={...vehicle(),ty:{W:.55,L:1.2},v:5.69258,laneDx:-.558404,laneDz:-.829569};
  // Frame 310. The smoothed heading still points along the straight.
  const legs=[[50750,-3.6,1.9],[51290,-2.5,1.3],[51670,-2.7,1.4],[52180,46.7,66.8]]
    .map(([start,x,z])=>{
      const len=Math.hypot(x,z);
      return {start,e:{dx:x/len,dz:z/len,len}};
    });
  const vespa={...vehicle(),ty:{W:.7,L:1.8},v:7.538197,laneDx:-.88741,laneDz:.460982,
    path:{legs},route:[legs[0].e],sampleTime:50939,t:.189*7.538197};
  const dx=595.83939-591.549159,dz=-245.624572+239.079941;
  assert.ok(junctionGap(scooter,vespa,dx,dz)<1);
  assert.equal(junctionGap(vespa,scooter,-dx,-dz),Infinity);
  legs.pop();
  assert.ok(junctionGap(scooter,vespa,dx,dz)>2.5);
});
