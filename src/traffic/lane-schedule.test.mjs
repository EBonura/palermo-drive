import test from 'node:test';
import { bodySolver, clearance } from './body-clearance.js';
import assert from 'node:assert/strict';
import { laneSchedule,mix,streetFocus } from './lane-schedule.js';

const departure=40000-mix(7)%20000;
function schedule(reverse=false,kind=0,stop=[],arrive,entryGap){
  const tiles=[0,1].map(a=>[a,{
    done:true,x0:a*100,z0:0,
    edges:[{a,b:a+1,len:100,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-7,kind,20000,1,a*1000,0,1000,...stop]}}
  }]);
  const G={NX:[0,100,200],NZ:[0,0,0],version:1,tiles:new Map(reverse?tiles.reverse():tiles)};
  return laneSchedule(G,(id,kind,e)=>({id,age:0,route:[e]}),null,arrive,undefined,entryGap);
}
test('shared departure survives tile crossings and reversed load order',()=>{
  const a=schedule(),b=schedule(true);
  a.update(100,0,departure+9900,60);
  const [v]=a.active.values();
  assert.equal(v.x,99);
  for(const s of [a,b]){
    s.update(100,0,departure+10100,60);
    assert.equal(s.active.get(v.id).x,101);
  }
  a.taken(v.id,departure+10100);
  a.update(100,0,departure+10200,60);
  assert.equal(a.active.size,0);
  a.update(100,0,departure+70200,60);
  assert.equal(a.active.size,1);
});
test('bus dwell starts once at the shared arrival time even on late join',()=>{
  const times=[];
  const s=schedule(false,4,[500],(v,at)=>times.push(at));
  s.update(50,0,departure+6100,60);
  s.update(50,0,departure+7100,60);
  assert.deepEqual(times,[departure+5000]);
  assert.equal([...s.active.values()][0].dwell,4.9);
});
test('continuous obstruction cannot desynchronise a late join by more than 1.25m',()=>{
  const s=schedule();
  for(let i=0;i<100;i++){
    s.update(50,0,departure+i*100,60);
    const [v]=s.active.values();
    v.pace=0;
    assert.ok(i-v.x<=1.251);
  }
});
test('distant paths stay shared and re-enter before visibility at the refresh boundary',()=>{
  const s=schedule();
  assert.equal(s.update(-255,0,departure,60),true);
  assert.equal(s.active.size,0);
  s.update(-240,0,departure,60);
  assert.equal(s.active.size,0);
  s.update(-221,0,departure,60);
  s.update(-211,0,departure,60);
  assert.equal(s.active.size,1);
});
test('unloaded wreck is not replaced by a moving twin before expiry',()=>{
  const s=schedule();
  s.update(0,0,departure,60);
  const [id]=s.active.keys();
  s.retire(id,departure+24000);
  s.update(0,0,departure+22000,60);
  assert.equal(s.active.size,0);
  s.update(0,0,departure+24000,60);
  assert.ok(s.active.has(id));
});
test('nearby drivers in opposite camera views prioritise the same vehicles under a tight cap',()=>{
  const a={x:-4,z:0,shown:true}, b={x:4,z:0,shown:true};
  const far={x:120,z:0,shown:true}, away={x:15,z:0,shown:true,away:true};
  const left={},right={};
  streetFocus(left,a,[far,b,away],-13,0);
  streetFocus(right,b,[a],13,0);
  assert.deepEqual(left,right);
  assert.equal(left.shared,true);
  const tile={done:true,x0:0,z0:0,edges:[],src:{data:{sharedLanes:[]}}};
  const G={NX:[],NZ:[],version:1,tiles:new Map([[0,tile]])};
  for(let i=0;i<96;i++){
    G.NX.push(i-48);G.NZ.push(0);
    tile.edges.push({a:i,len:1,dx:0,dz:1,w:5});
    tile.src.data.sharedLanes.push(-(i+1),0,20000,1,0,i,2000);
  }
  const make=()=>laneSchedule(G,(id,kind,e)=>({id,age:0,route:[e]}));
  const A=make(),B=make();
  A.update(-13,0,departure,24,left.x,left.z);
  B.update(13,0,departure,24,right.x,right.z);
  assert.equal(A.active.size,24);
  assert.deepEqual([...A.active.keys()],[...B.active.keys()]);
  streetFocus(left,a,[far,away],-13,0);
  assert.deepEqual(left,{x:-13,z:0,shared:false});
  streetFocus(left,a,[b],123,0);
  assert.deepEqual(left,{x:123,z:0,shared:false});
});

// A 90 degree turn split into tiny links across a streaming boundary.
// The incoming one-way road becomes a much wider two-way street.
function corner(reverse=false,hairpin=false){
  const NX=[0,20,20,20],NZ=[0,0,.2,.5],tiles=new Map();
  const edges=[20,.2,.3,20].map((len,a)=>({
    a,b:a+1,len,dx:a===0?1:hairpin?-1:0,dz:a===0||hairpin?0:1,
    ow:a===0,w:a===0?5:10
  }));
  if(hairpin){NX[2]=19.8;NX[3]=19.5;NZ.fill(0);}
  let start=0;
  for(const e of edges){
    tiles.set(e.a,{done:true,x0:0,z0:0,edges:[e],
      src:{data:{sharedLanes:[-7,0,20000,0,start,0,e.len*10]}}});
    start+=e.len*10;
  }
  const s=laneSchedule({NX,NZ,tiles:reverse?new Map([...tiles].reverse()):tiles,version:1},
    (id,kind,e)=>({id,age:0,route:[e],swerve:.35}));
  return t=>{
    s.update(20,0,departure+t,10);
    const [{x,z,h}]=s.active.values();
    return {x,z,h};
  };
}
for(const hairpin of [false,true])test(hairpin?'no flip at an opposing heading':'continuous lane and steering across tiny edges and tile seams',()=>{
  const view=corner(false,hairpin);
  let prev=view(1100);
  for(let t=1110;t<=2900;t+=10){
    const p=view(t);
    const a=p.h-prev.h;
    assert.ok(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.031,'heading jumped at '+t);
    assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<.18,'position jumped at '+t);
    if(t%100===0)assert.deepEqual(corner(true,hairpin)(t),p);
    prev=p;
  }
});

test('contact backs up the lane clock and holds the same body across the edge',()=>{
  const s=schedule();
  s.update(100,0,departure+10100,60);
  const [v]=s.active.values();
  assert.equal(v.x,101);
  assert.ok(s.rewind(v,2));
  assert.equal(v.x,99);
  assert.equal(v.route[0].a,0);
  assert.equal(v.v,0);
  for(let i=1;i<=12;i++){
    v.parkingGap=0;
    s.update(100,0,departure+10100+i*50,60);
    assert.equal(v.x,99);
  }
  v.parkingGap=Infinity;
  s.update(100,0,departure+10750,60);
  assert.ok(v.x>99 && v.x<99.2);
});

test('a fresh departure joins at the tail of a queue, including across the tile seam',()=>{
  for(const reverse of [false,true]){
    const cars=[103,99,95];
    const room=(id,k,pos)=>Math.max(0,...cars.map(x=>Math.abs(pos.x-x)<4?4+pos.x-x:0));
    const lanes=schedule(reverse,0,[],null,room);
    lanes.update(100,0,departure+10300,60);
    const [v]=lanes.active.values();
    assert.ok(v.x<91 && v.x>90);
    assert.equal(v.v,0);
    assert.equal(v.route[0].a,0);
    lanes.update(100,0,departure+10340,60);
    assert.equal(v.v,0);
    assert.ok(v.x<91);
    assert.equal(lanes.active.size,1);
  }
});

test('a blocked start waits for space without skipping ahead through a queue',()=>{
  let full=true;
  const lanes=schedule(false,0,[],null,()=>full?7:0);
  for(let i=0;i<25;i++)lanes.update(100,0,departure+10300+40*i,60);
  assert.equal(lanes.active.size,0);
  full=false;
  lanes.update(100,0,departure+11600,60);
  assert.equal(lanes.active.size,1);
  const [v]=lanes.active.values();
  assert.equal(v.x,103);
  assert.equal(v.v,0);
});

function signalRoad() {
  // 10 m/s, one departure per five seconds. Five followers sit through
  // the same red before the lead vehicle is released at 50 seconds.
  const gap=5000,id=23,phase=mix(id)%gap;
  const tile={done:true,x0:0,z0:0,edges:[{a:0,b:1,len:500,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-id,0,gap,0,0,0,5000,-100000000,4,2000,phase/10,5000,2000]}}};
  const g={NX:[0,500],NZ:[0,0],version:1,tiles:new Map([[0,tile]])};
  const s=laneSchedule(g,(id,kind,e)=>({id,age:0,route:[e]}));
  return ms=>{
    s.update(200,0,ms-phase,60);
    return Array.from({length:6},(_,i)=>{
      const v=s.active.get(mix(Math.imul(id,0x9e3779b1)+i));
      assert.equal(v.departureMs,i*gap-phase);
      return [v.x,v.v];
    });
  };
}
test('signal releases stay staggered downstream, including for a late join',()=>{
  const step=signalRoad();
  assert.deepEqual(step(49900),[[200,0],[190,0],[180,0],[170,0],[160,0],[150,0]]);
  for(const ms of [50100,51500,55000,56300,61000]){
    const active=step(ms);
    assert.deepEqual(active,signalRoad()(ms));
    for(let i=0;i<active.length;i++){
      assert.ok(Math.abs(active[i][0]-(200+(ms-50000)/100-10*i))<1e-6);
      assert.equal(active[i][1],10);
    }
  }
});

test('a queue in front of a signal can straddle two streamed fragments',()=>{
  const gap=5000,id=23,phase=mix(id)%gap;
  const tiles=[0,1].map(a=>[a,{done:true,x0:a*180,z0:0,edges:[{a,b:a+1,len:180,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-id,0,gap,0,a*1800,0,1800,...(a?[-100000000,4,2000,phase/10,5000,2000]:[])]}}}]);
  for(const map of [tiles,tiles.slice().reverse()]){
    const s=laneSchedule({NX:[0,180,360],NZ:[0,0,0],version:1,tiles:new Map(map)},(id,kind,e)=>({id,age:0,route:[e]}));
    for(const ms of [49750,50250,53750]){
      s.update(180,0,ms-phase,60);
      for(let i=0;i<6;i++){
        const v=s.active.get(mix(Math.imul(id,0x9e3779b1)+i));
        assert.ok(Math.abs(v.x-(200-10*i+Math.max(0,ms-50000)/100))<1e-6);
      }
    }
  }
});
test('bumper recovery keeps the lateral offset when passing parked cars',()=>{
  for(const offset of [-1.65,1.65]){
    const s=schedule();
    s.update(50,0,departure+5000,60);
    const [v]=s.active.values();
    v.swerve=offset;
    s.update(50,0,departure+5016,60);
    const {x,z}=v;
    assert.equal(z,v.laneZ+offset);
    assert.equal(s.rewind(v,.045,true),false);
    assert.equal(v.x,x);
    assert.equal(v.z,z);
    assert.ok(s.rewind(v,.045));
    assert.ok(Math.abs(v.x-(x-.045))<1e-7);
    assert.equal(v.z,z);
    assert.equal(v.v,0);
    // Still reject a real discontinuity. Never pull a struck van sideways.
    v.z+=2;
    const t=v.sampleTime;
    assert.equal(s.rewind(v,.045),false);
    assert.equal(v.sampleTime,t);
    assert.equal(v.z,z+2);
  }
});

test('an offset van backs clear of a stopped scooter without sliding sideways',()=>{
  for(const hz of [15,30,60])for(const reverse of [false,true]){
    const s=schedule();
    const start=departure+5000;
    s.update(50,0,start,60);
    const [van]=s.active.values();
    Object.assign(van,{street:true,ty:{L:5.5,W:2},swerve:-1.65});
    s.update(50,0,start+20,60);
    van.v=van.parkingGap=0;
    const {x,z}=van;
    const scooter={id:2,x:x+3.2,z,h:van.h,v:0,ty:{L:1.9,W:.75},driverOut:true};
    const vehicles=reverse?[scooter,van]:[van,scooter];
    const separate=bodySolver(()=>0,s.rewind);
    assert.ok(clearance(van,scooter)>.49);
    for(let i=1;i<=hz;i++){
      const old=van.x;
      separate(vehicles,x,z,1/hz);
      assert.equal(van.z,z);
      assert.ok(old-van.x<=2.4/hz+.000001);
      s.update(50,0,start+20+1000*i/hz,60);
    }
    assert.equal(clearance(van,scooter),0);
    assert.ok(x-van.x<.6);
    assert.equal(scooter.x,x+3.2);
  }
});

test('two cameras keep the same stopped traffic inside the shared focus',()=>{
  for(const watching of [false,true]){
    const road={done:true,x0:0,z0:0,edges:[{a:0,b:1,len:200,dx:1,dz:0,w:6}],
      src:{data:{sharedLanes:[-7,0,20000,1,0,0,2000]}}};
    const s=laneSchedule({NX:[0,200],NZ:[0,0],version:1,tiles:new Map([[0,road]])},
      (id,k,e)=>({id,age:0,route:[e]}),null,null,()=>watching);
    const x=watching?-21:2;
    s.update(x,0,departure+11500,1,0,0,true);
    const [v]=s.active.values();
    for(let t=11600;t<=19000;t+=100){
      v.parkingGap=0;
      s.update(x,0,departure+t,1,0,0,true);
      assert.equal(s.active.get(v.id),v);
      assert.equal(v.x,115);
      assert.equal(v.v,0);
    }
    s.update(x,0,departure+19050,1);
    assert.equal(s.active.has(v.id),watching);
  }
});

test('a queue leaving from rest travels the same distance at different frame rates',()=>{
  for(const step of [10,16,33,50,83,100]){
    const s=schedule();
    s.update(50,0,departure+4000,1);
    const [v]=s.active.values();
    v.parkingGap=0;
    s.update(50,0,departure+4050,1);
    for(let t=step;t<2000+step;t+=step){
      v.parkingGap=Infinity;
      s.update(50,0,departure+4050+Math.min(2000,t),1);
    }
    assert.ok(Math.abs(v.x-48)<1e-5,'2 s at 4 m/s² from rest, step '+step+', x='+v.x);
  }
});

test('late parking tiles admit at the current clock without phantom queue debt',()=>{
  let ready=false;
  const a=schedule(false,0,[],null,()=>ready?0:Infinity);
  const b=schedule(true,0,[],null,()=>0);
  for(let t=0;t<1600;t+=100){
    a.update(50,0,departure+t,60);
    b.update(50,0,departure+t,60);
    assert.equal(a.active.size,0);
  }
  ready=true;
  for(const s of [a,b])s.update(50,0,departure+1600,60);
  const [v]=a.active.values();
  assert.equal(v.x,b.active.get(v.id).x);
  assert.equal(v.sampleTime,1600);
  assert.ok(!v.parkingHold);
});

test('one fewer available slot never reverses which shared departure enters first',()=>{
  function first(limit){
    const G={NX:[0,100],NZ:[0,0],version:1,tiles:new Map([[1,{
      done:true,x0:0,z0:0,edges:[{a:0,b:1,len:100,dx:1,dz:0,w:6}],
      src:{data:{sharedLanes:[-7,0,20000,1,0,0,2000,-8,0,20000,1,0,0,2000]}}
    }]])};
    const s=laneSchedule(G,(id,kind,e)=>({id,age:0,route:[e]}));
    const t=40000-mix(8)%20000;
    s.update(0,0,t,limit,0,0,true);
    return [...s.active.values()].map(v=>v.path.id);
  }
  assert.deepEqual(first(2),[8,7]);
  assert.deepEqual(first(1),[8]);
});

test('a brief loss of fleet slots never re-admits a car across a shared junction',()=>{
  const make=()=>{
    const tile={done:true,x0:0,z0:0,edges:[],src:{data:{sharedLanes:[]}}};
    const G={NX:[],NZ:[],version:1,tiles:new Map([[0,tile]])};
    for(let i=0;i<12;i++){
      G.NX.push(90+2*i);G.NZ.push(0);
      tile.edges.push({a:i,len:10,dx:0,dz:1,w:5});
      tile.src.data.sharedLanes.push(-(i+1),0,20000,1,0,i,2000);
    }
    return laneSchedule(G,(id,kind,e)=>({id,age:0,route:[e]}));
  };
  const held=make();
  held.update(0,0,departure,8,0,0,true,12);
  const last=[...held.active.values()][0];
  last.parkingGap=0;
  last.parkingHold={speed:0,since:departure};
  held.update(130,0,departure+16,8,130,0,true,12);
  assert.ok(held.active.has(last.id));
  for(let i=4;i<12;i++){
    assert.ok([...held.active.values()].some(v=>v.route[0].a===i),'same first eight choices despite a hold outside the cut');
  }

  const s=make();
  const tick=(ms,limit,capacity)=>s.update(0,0,departure+ms,limit,0,0,true,capacity);
  tick(0,8,12);
  const first=[...s.active.values()];
  assert.equal(first.length,8,'do not fill spare slots with new arrivals');
  tick(16,7,12);
  assert.deepEqual([...s.active.values()],first);
  tick(32,8,12);
  for(const v of first)assert.equal(s.active.get(v.id),v);
  tick(48,2,12);
  assert.equal(s.active.size,6,'at most four protected incumbents');
  tick(64,2,4);
  assert.equal(s.active.size,4,'respect the fleet ceiling');
  s.update(0,0,departure+80,2,-100,0,true,12);
  assert.equal(s.active.size,2,'release distant incumbents');
});


test('shared departures keep their timetable epoch through a setback and a late queue seed',()=>{
  const seen=[];
  const s=schedule(false,0,[],null,(id,k,pos)=>{
    seen.push([pos.path.id,pos.departureMs,pos.sampleTime]);
    return pos.x>100?2:0;
  });
  s.update(50,0,departure+10100,5);
  const [v]=s.active.values();
  assert.deepEqual(seen,[[7,departure,10100],[7,departure,9870]]);
  assert.equal(v.departureMs,departure);
  const late=schedule(true,0,[],null,()=>0);
  late.update(100,0,departure+12000,0);
  assert.ok(late.seedQueue(v.streetId,9870,0,departure+12000,0,{x:100,z:0}));
  late.update(100,0,departure+12020,5);
  assert.equal(late.active.get(v.streetId).departureMs,departure);
});

test('an occupied vehicle tracks the correct timetable lap through a loop seam',()=>{
  const g={NX:[0,10],NZ:[0,0],version:1,tiles:new Map([[0,{done:true,x0:0,z0:0,
    edges:[{a:0,b:1,len:10,w:5,dx:1,dz:0},{a:1,b:0,len:10,w:5,dx:-1,dz:0}],
    src:{data:{sharedLanes:[-7,0,20000,1,0,0,1000,1,1000]}}}]])};
  const s=laneSchedule(g,(id,kind,e)=>({id,route:[e],age:0}));
  s.update(0,0,departure+19990,5);
  const [v]=s.active.values();
  v.parkingHold={since:departure+19990,speed:1};
  v.parkingGap=Infinity;
  s.update(0,0,departure+20010,5);
  assert.equal(v.departureMs,departure+20000);
  assert.ok(v.sampleTime<100);
  assert.ok(s.rewind(v,.03));
  assert.equal(v.departureMs,departure);
});

test('online focus is stable across the first peer and opposite sides of a rounding boundary',()=>{
  const a={},b={};
  streetFocus(a,{x:1.99,z:0},[],0,0,true);
  assert.deepEqual(a,{x:4,z:0,shared:true,paired:false});
  streetFocus(a,{x:.99,z:0},[{shown:true,x:3,z:0}],0,0,true);
  streetFocus(b,{x:3.01,z:0},[{shown:true,x:1,z:0}],0,0,true);
  assert.deepEqual(a,b);
  assert.equal(a.paired,true);
});

test('a rolling copy brakes for a close stopped departure, respects obstacles and releases',()=>{
  for(const step of [16,33,80])for(const ahead of [0,500])for(const release of [true,false]){
    const s=schedule(),now=departure+5200;
    s.update(50,0,now,1);
    const [v]=s.active.values();
    assert.equal(s.alignQueue(v,5200+ahead,0,now,0,{x:700,z:0}),false);
    assert.ok(!v.parkingHold);
    assert.ok(s.alignQueue(v,5200+ahead,0,now,0,{x:50,z:0}));
    const end=52+ahead*.01;
    v.parkingGap=.05;
    for(let t=step;t<4000;t+=step){
      const before=v.x;
      s.update(50,0,now+t,1);
      if(t===step)assert.ok(v.x<=52.051);
      assert.ok(v.x>=before-1e-6 && v.x<=end+.001);
      v.parkingGap=Infinity;
    }
    assert.ok(Math.abs(v.x-end)<.001);
    if(release)assert.ok(s.alignQueue(v,5200+ahead,1,now+4000,0,{x:50,z:0}));
    s.update(50,0,now+4100,1);
    assert.equal(v.x>end+.001,release);
    s.update(50,0,now+4300,1);
    assert.ok(v.x>end+.001);
  }
});

test('a stopped berth across a tile boundary keeps the same departure',()=>{
  const s=schedule(),now=departure+9700;
  s.update(100,0,now,1);
  const [v]=s.active.values();
  assert.ok(s.alignQueue(v,10200,0,now,0,{x:109,z:0}));
  for(let t=33;t<2000;t+=33)s.update(100,0,now+t,1);
  assert.equal(s.active.get(v.id),v);
  assert.ok(Math.abs(v.x-102)<.001);
  assert.equal(v.v,0);
});

test('debt recovery with a visible leader needs enough room to react and brake',()=>{
  for(const gap of [0,5,10,18]){
    const s=schedule(),now=departure+5200;
    s.update(50,0,now,1);
    const [v]=s.active.values();
    v.parkingHold={speed:10,debt:900,since:now};
    v.parkingGap=gap;
    s.update(50,0,now+100,1);
    if(gap===0)assert.equal(v.v,0);
    if(gap===5)assert.ok(v.v<10);
    if(gap>=10){
      assert.ok(v.v>10);
      assert.ok(v.v*v.v/12+v.v*.1<=gap+1e-6);
    }
    assert.ok(v.x<=52+gap);
  }
});
test('a second update at the same moment, with a clear road ahead of a held vehicle, leaves it where it is',()=>{
  const s=schedule(),now=departure+5200;
  s.update(50,0,now,1);
  const [v]=s.active.values();
  v.parkingHold={speed:4,debt:900,since:now};v.parkingGap=Infinity;
  const x=v.x;
  s.update(50,0,now,1);
  assert.equal(v.x,x);
  assert.equal(v.parkingGap,Infinity);
  assert.ok(Number.isFinite(v.sampleTime+v.z+v.h+v.v));
  s.update(50,0,now+100,1);
  assert.ok(v.x>x && v.x<x+2);
});
