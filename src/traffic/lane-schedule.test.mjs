import test from 'node:test';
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
