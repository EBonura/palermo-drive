import {test} from 'node:test';
import assert from 'node:assert/strict';
import {laneSchedule,mix} from './lane-schedule.js';
import {encodeFleet,decodeFleet} from '../online/peer-fleet.js';

const departure=1800000000000-mix(7)%20000;
function road(visible){
  const tiles=new Map([0,1].map(a=>[a,{done:true,x0:500,z0:-500,
    edges:[{a,b:a+1,len:100,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-7,0,20000,1,a*1000,0,1000]}}}]));
  const s=laneSchedule({NX:[510,610,710],NZ:[-195,-195,-195],version:1,tiles},
    (id,k,e)=>({id,route:[e],age:0}),null,null,()=>!!visible,()=>0);
  s.peerLane.stats={applied:0,missing:0,stale:0};
  return s;
}
const step=(s,t)=>s.update(606,-195,departure+t,5,606,-195,true,5);
const get=s=>s.active.values().next().value;
function snapshot(s,ms){
  const t=departure+ms;
  return decodeFleet(encodeFleet({x:606,z:-195},t,s.active.values()),t);
}
const publish=(s,frame)=>{s.peerLane.sources=frame?[{p:{...frame.centre},frame}]:[];};
test('a stopped departure wins over a rolling local copy on another fragment',()=>{
  const a=road(),b=road();
  step(a,7000);step(b,13000);
  get(a).v=0;
  const frame=snapshot(a,13000);
  publish(b,frame);
  step(b,13034);
  assert.equal(get(b).sampleTime,7000);
  assert.equal(get(b).x,get(a).x);
  assert.equal(get(b).v,0);
  step(b,14000);
  assert.equal(get(b).sampleTime,7000);
  assert.equal(b.active.size,1);
  step(b,15040);
  assert.equal(b.peerLane.sources[0].frame,null);
  assert.equal(b.peerLane.stats.stale,1);
  assert.ok(get(b).sampleTime>7000);
});
test('late join predicts a moving departure over a fragment seam, theft cannot be undone',()=>{
  const a=road(),b=road();
  step(a,9900);
  publish(b,snapshot(a,9900));
  step(b,10200);
  const v=get(b);
  assert.equal(v.sampleTime,10200);
  assert.equal(v.path.start,10000);
  assert.equal(v.streetId,get(a).streetId);
  b.taken(v.streetId,departure+10200);
  step(b,10300);
  assert.equal(b.active.size,0);
});
test('a corrupt trip or unrelated path cannot set the local clock',()=>{
  for(const patch of [{departureMs:departure+1},{route:8},{swerve:12}]){
    const a=road(),b=road();
    step(a,5000);
    publish(b,snapshot(a,9000));
    Object.assign(b.peerLane.sources[0].frame.rows[0],patch);
    step(b,9000);
    assert.equal(get(b).sampleTime,9000);
    assert.equal(b.peerLane.stats.applied,0);
  }
});

test('a stopped peer keeps its turn, ages and restores a rewind without spawning again',()=>{
  const a=road(),b=road();
  step(a,7000);
  get(a).v=0;
  get(a).swerve=.8;
  publish(b,snapshot(a,7000));
  step(b,7034);
  const v=get(b),{x,z,h,age}=v;
  step(b,7067);
  assert.equal(v.x,x);assert.equal(v.z,z);assert.equal(v.h,h);
  assert.equal(v.peerTick,departure+7067);
  assert.ok(v.age>age);
  assert.equal(v.v,0);
  assert.ok(b.rewind(v,1));
  assert.notEqual(v.x,x);
  step(b,7100);
  assert.equal(get(b),v);
  assert.equal(v.x,x);assert.equal(v.z,z);assert.equal(v.h,h);
  assert.equal(b.active.size,1);
});

// Five open routes, with a new departure on #7 while the elected player's
// previous four-car packet is still current. The starting gap is local.
function junction(clear=()=>0) {
  const paths=[1,3,5,6,7];
  const tiles=new Map([[1,{done:true,x0:500,z0:-500,
    edges:paths.map((_,i)=>({a:2*i,b:2*i+1,len:150,dx:1,dz:0,w:6})),
    src:{data:{sharedLanes:paths.flatMap((id,i)=>[-id,0,20000,0,0,i,1500])}}}]]);
  const s=laneSchedule({NX:paths.flatMap(()=>[530,680]),NZ:paths.flatMap((_,i)=>[-190-i*4,-190-i*4]),version:1,tiles},
    (id,k,e)=>({id,route:[e],age:0}),null,null,v=>v.age!==undefined,clear);
  s.peerLane.stats={applied:0,missing:0,stale:0};
  return s;
}
test('a new departure starts between owner sends only if there is space',()=>{
  const a=junction(),b=junction(),blocked=junction((id,k,p)=>p.path.id===7?Infinity:0);
  // The four earlier departures are in range and establish full coverage.
  // Use an epoch at which four previous routes are still in flight.
  step(a,-100);
  const frame=snapshot(a,-100);
  assert.equal(frame.rows.length,4);
  for(const s of [b,blocked]){
    publish(s,structuredClone(frame));
    step(s,100);
  }
  const find=s=>[...s.active.values()].find(v=>v.path.id===7);
  const v=find(b);
  assert.equal(v.sampleTime,100);
  assert.equal(find(blocked),undefined);
  step(a,620);
  publish(b,snapshot(a,620));
  step(b,660);
  assert.equal(find(b),v);
  assert.equal(b.active.size,5);
});

test('a delayed owner clock can reclaim a locally finished trip after handoff',()=>{
  const a=junction(),b=junction();
  const find=s=>[...s.active.values()].find(v=>v.path.id===7);
  step(a,12500);
  const delayed=find(a);
  delayed.v=0;
  step(b,14990);
  const local=find(b);
  local.parkingHold={since:departure+14000,speed:10};
  step(b,15040);
  assert.equal(find(b),undefined);
  publish(b,snapshot(a,15040));
  step(b,15080);
  assert.equal(find(b),undefined); // still in catch-up or visible as a tail
  local.exitReservation.pending=false; // removeAt releases it out of view
  step(b,15100);
  assert.equal(find(b).streetId,delayed.streetId);
  assert.equal(find(b).sampleTime,12500);
  publish(b,null);
  step(b,15110);
  assert.ok(find(b));
});

test('an explicit wreck retirement wins over a delayed owner clock',()=>{
  const a=road(),b=road();
  step(a,2000);
  const id=get(a).streetId;
  b.retire(id,departure+16000);
  publish(b,snapshot(a,2000));
  step(b,2300);
  assert.equal(b.active.size,0);
});

test('each vehicle follows the publisher nearest to it, and ours stay ours',()=>{
  const a=road(),b=road();
  step(a,7000);get(a).v=0;
  const frame=snapshot(a,13000);
  step(b,13000);
  const {x}=get(a);
  const at=(...d)=>{b.peerLane.sources=d.map(([dx,self])=>({p:{x:x+dx,z:-195},self,frame:self?null:structuredClone(frame)}));};
  at([30,true],[50]);step(b,13034);
  assert.equal(get(b).sampleTime,13034);
  at([45.5,true],[45]);step(b,13067);
  assert.equal(get(b).sampleTime,13067);
  const other=[{p:{x:x+20,z:-195},frame:null},{p:{x:x+90,z:-195},frame:structuredClone(frame)}];
  b.peerLane.sources=other;step(b,13100);
  assert.equal(get(b).sampleTime,13100);
  at([90,true],[45]);step(b,13134);
  assert.equal(get(b).sampleTime,7000);
  // The same trip, 100 m apart, each beside its own player: both keep theirs.
  const c=road();step(c,13000);
  c.peerLane.sources=[{p:{x:get(c).x,z:-195},self:true,frame:null},{p:{x,z:-195},frame:structuredClone(frame)}];
  step(c,13034);
  assert.equal(get(c).sampleTime,13034);
});

test('the same trip beside two players: the copy nobody looks at gives way',()=>{
  const far=(b,frame,x)=>{b.peerLane.sources=[{p:{x:get(b).x,z:-195},self:true,frame:null},{p:{x,z:-195},frame:structuredClone(frame)}];};
  const split=(mine,theirs,seen)=>{
    const a=road(),b=road(seen);step(a,theirs);get(a).v=0;step(b,mine);
    let t=mine;for(;t<mine+4000;t+=100){
      if((t-mine)%700===0)far(b,snapshot(a,t+100),get(a).x);
      step(b,t+100);
      if(get(b).sampleTime===theirs)return t+100-mine;
    }
    return null;
  };
  assert.ok(split(7000,13000)<=200,'behind and unseen: at once');
  const late=split(13000,7000);
  assert.ok(late>2400 && late<3300,'ahead and unseen: later '+late);
  assert.equal(split(13000,7000,true),null,'in view: never');
});

test('a vehicle in view drives to the shared position instead of jumping',()=>{
  const a=road(),b=road(true);
  step(a,7000);
  step(b,9000);
  let last=get(b).sampleTime,ticks=0;
  for(let t=9033;t<16000;t+=100/3){
    step(a,t-2000);
    if(ticks++%20===0)publish(b,snapshot(a,t));
    step(b,t);
    const now=get(b).sampleTime;
    assert.ok(now>=last-50 && now-last<60,'no jump');
    last=now;
  }
  assert.ok(Math.abs(last-get(a).sampleTime)<120);
});
test('one in view that rolled on past where theirs stopped backs up to it, slowly',()=>{
  const a=road(),b=road(true);
  step(a,7000);step(b,7700);
  get(a).v=0;get(a).parkingHold={since:departure+7000,speed:0};
  let last=get(b).sampleTime,ticks=0;
  for(let t=7733;t<12000;t+=100/3){
    if(ticks++%15===0){const f=snapshot(a,7000);f.at=departure+t;for(const r of f.rows)r.rate=0;publish(b,f);}
    step(b,t);
    const now=get(b).sampleTime;
    assert.ok(last-now<2.6*1000/get(b).freeSpeed/30+1,'no jump');
    assert.ok(get(b).v>=0);
    last=now;
  }
  assert.ok(Math.abs(last-7000)<130,String(last));
});
test('one a long way down the road is put right at once, even in view',()=>{
  for(const [near,jumps] of [[606,false],[300,true]]){
    const a=road(),b=road(true);
    step(a,7000);step(b,11000);
    const before=get(b).sampleTime;
    publish(b,snapshot(a,11000));
    b.update(606,-195,departure+11034,5,near,-195,true,5);
    assert.ok(before>10900);
    assert.equal(get(b).sampleTime<7200,jumps,near+' '+get(b).sampleTime);
  }
});
test('a trip that begins in front of the player stays out until nobody looks at it, or it is far off',()=>{
  let looking=true;
  const make=()=>laneSchedule({NX:[510,610],NZ:[-195,-195],version:1,tiles:new Map([[0,{done:true,x0:500,z0:-500,
    edges:[{a:0,b:1,len:100,dx:1,dz:0,w:6}],src:{data:{sharedLanes:[-7,0,20000,1,0,0,1000]}}}]])},
    (id,k,e)=>({id,route:[e],age:0}),null,null,()=>looking,()=>0);
  const at=(s,t,near=560)=>{s.update(560,-195,departure+t,5,near,-195,true,5);return s.active.size;};
  const a=make();
  assert.equal(at(a,-6000),0);   // nobody under way yet
  assert.equal(at(a,200),0);assert.equal(at(a,5000),0);
  looking=false;assert.equal(at(a,5033),1);
  looking=true;
  const far=make();at(far,-6000,300);assert.equal(at(far,200,300),1,'far off');
  assert.equal(at(make(),200),1,'the street fills up when we arrive');
});
test('a vehicle another player holds still stands here too, even next to us, and drives on when they go silent',()=>{
  const a=road(),b=road();
  step(a,7000);step(b,7000);
  const v=get(a);v.holdMine=true;v.heldUntil=departure+60000;v.v=0;
  const here={p:{x:get(b).x,z:-195},self:true,frame:null}, frame=snapshot(a,7000);
  assert.equal(frame.rows[0].held,true);
  b.peerLane.sources=[here,{p:{x:get(b).x+90,z:-195},frame}];
  step(b,7034);step(b,8500);
  assert.equal(get(b).sampleTime,7000);
  assert.equal(get(b).heldSeen,departure+8500);
  step(b,9040);step(b,9500);
  assert.ok(get(b).sampleTime>7000);
});
test('nobody else moves the one we hold',()=>{
  const a=road(),b=road();
  step(a,7000);step(b,7000);
  const mine=get(b);mine.holdMine=true;mine.heldUntil=departure+60000;
  publish(b,snapshot(a,7000));
  step(b,7034);
  assert.notEqual(mine.peerTick,departure+7034);
});
test('one in our part that only the other player has comes in where they have it, not where the timetable would put it',()=>{
  const a=road(),b=road();
  step(a,7000);
  const frame=snapshot(a,13000);
  for(const r of frame.rows)r.rate=0;
  // Ours is the nearer of the two: nobody else decides about it.
  b.peerLane.sources=[{p:{x:get(a).x,z:get(a).z},self:true,frame:null},{p:{x:400,z:-195},frame}];
  step(b,13034);
  assert.equal(b.active.size,1);
  assert.ok(Math.abs(get(b).sampleTime-7000)<60,String(get(b).sampleTime));
});
test('someone who just arrived takes the street as they find it, in view too',()=>{
  for(const settling of [false,true]){
    const a=road(),b=road(true);
    step(a,7000);step(b,11000);
    publish(b,snapshot(a,11000));b.peerLane.settling=settling;
    step(b,11034);
    assert.equal(get(b).sampleTime<7200,settling,settling+' '+get(b).sampleTime);
  }
});
// Two routes over the same road, so that one vehicle can be on both phones and one on ours alone.
function twoRoutes(visible){
  const tiles=new Map([0,1].map(a=>[a,{done:true,x0:500,z0:-500,
    edges:[{a,b:a+1,len:100,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-7,0,20000,1,a*1000,0,1000,-8,0,20000,1,a*1000,0,1000]}}}]));
  const s=laneSchedule({NX:[510,610,710],NZ:[-195,-195,-195],version:1,tiles},
    (id,k,e)=>({id,route:[e],age:0}),null,null,()=>visible,()=>0);
  s.peerLane.stats={applied:0,missing:0,stale:0};
  return s;
}
function pair(visible){
  const b=twoRoutes(visible);
  let t=7000;
  for(;t<40000 && b.active.size<2;t+=100)step(b,t);
  assert.equal(b.active.size,2);
  for(const v of b.active.values()){v.v=0;v.parkingHold={since:departure+t,speed:0};v.parkingGap=0;}
  return {b,t};
}
test('one that the other player does not have goes after a while, in view too',()=>{
  const {b,t}=pair(true), [,ghost]=[...b.active.values()];
  const frame=snapshot(b,t);
  frame.rows=frame.rows.filter(r=>r.route!==ghost.path.id);
  // As the full list of a street does: it rules out what it doesn't name.
  frame.range=130;frame.version=1;
  for(const r of frame.rows){r.rate=0;r.path=[...b.active.values()].find(v=>v!==ghost).path;r.id=[...b.active.keys()].find(id=>b.active.get(id)!==ghost);r.offset=0;r.dodge=0;}
  publish(b,frame);
  let gone=0;
  for(let ms=34;ms<16000;ms+=34){
    frame.at=departure+t+ms;ghost.parkingGap=0;
    step(b,t+ms);
    if(!gone && ![...b.active.values()].includes(ghost))gone=ms;
  }
  assert.ok(gone>3500 && gone<13000,String(gone));
  assert.equal(b.active.size,1);
});
test('what this phone has of its own takes no room from the vehicles another player decides for',()=>{
  const {b,t}=pair(false), frame=snapshot(b,t);
  assert.equal(frame.rows.length,2);
  for(const [room,n] of [[1,1],[5,2]]){
    const c=twoRoutes(false);
    publish(c,structuredClone(frame));
    c.update(606,-195,departure+t+34,0,606,-195,true,1,room);
    assert.equal([...c.active.values()].filter(v=>v.peerTick===departure+t+34).length,n,'room '+room);
  }
});
