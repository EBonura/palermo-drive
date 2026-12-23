import test from 'node:test';
import assert from 'node:assert/strict';
import { bodySolver, clearance, entryClearance, privateDeparture, leavingLane, mergeCreep } from './body-clearance.js';

function vehicle(id,x,z,h,L=4,W=1.8) {
  return {id,x,z,h,ty:{L,W},v:0,t:40};
}
const solve=()=>bodySolver(v=>v.deck||0);

test('parallel, crossing and opposing bumpers resolve along the lane at every bearing',()=>{
  const a=vehicle(1,0,0,0);
  for(let k=0;k<360;k++) {
    const b=vehicle(2,.65,2,k*Math.PI/180,11.5,2.6);
    const d=clearance(a,b);
    assert.ok(d>0);
    assert.ok(clearance(a,b,.65,2+d-.001)>0);
    assert.equal(clearance(a,b,.65,2+d+.001),0);
  }
  assert.equal(clearance(a,vehicle(2,1.9,0,0)),0);
  assert.equal(clearance(a,vehicle(3,0,4.1,0)),0);
});

for(const hz of [12,30,60]) test('a Resuttana queue clears without reversing through the player at '+hz+' Hz',()=>{
  for(const h of [0,1.6,3.3,5]) {
    let z=0,prev=0;
    const line=[[12,2.55],[3.35,1.5],[4.2,1.85],[5.6,2.1],[2,.8],[11.4,2.5]].map(([l,w],i)=>{
      if(i)z+=(prev+l)*.5-.31;
      prev=l;
      return vehicle(i,-z*Math.sin(h),-z*Math.cos(h),h,l,w);
    });
    line[0].dwell=2;
    const reverse=line.map(v=>({...v})).reverse();
    const a=solve(),b=solve();
    for (let k=0;k<hz*2;k++) {
      const before=line.map(v=>v.t);
      a(line,0,0,1/hz);b(reverse,0,0,1/hz);
      for(let i=0;i<line.length;i++) assert.ok(before[i]-line[i].t<=2.4/hz+.000001);
    }
    assert.deepEqual(line,reverse.reverse());
    assert.equal(line[0].t,40);
    for(let j=1;j<line.length;j++) assert.equal(clearance(line[j],line[j-1]),0);
  }
});

test('separation respects pinned vehicles, airborne bodies, bridges, distance and a pedestrian behind the bumper',()=>{
  for(const patch of [{fly:{y:3}},{dead:true},{deck:4},{hide:true},{x:220}]) {
    const a=vehicle(1,0,0,0), b=Object.assign(vehicle(2,0,3.5,0),patch);
    solve()([a,b],0,0);
    assert.equal(a.t+b.t,80);
  }
  const a=vehicle(1,0,0,0),b=vehicle(2,0,3.7,0);
  b.driverOut=true;
  bodySolver(()=>0,null,()=>true)([a,b],0,0);
  assert.equal(a.t+b.t,80);
  solve()([a,b],0,0);
  assert.ok(a.t<40);
  assert.equal(b.t,40);
});

test('a scheduled actor uses its timetable and never falls through to local pose correction',()=>{
  let calls=0;
  const a=vehicle(1,0,0,0),b=vehicle(2,0,3.7,0);
  a.street=true;
  bodySolver(()=>0,()=>{calls++;return false;})([a,b],0,0);
  assert.equal(calls,1);
  assert.equal(a.t+b.t,80);
});

test('entry uses oriented dimensions and keeps the earlier driver in place',()=>{
  const a=vehicle(11,0,0,0),b=vehicle(15,0,1,0,12,2.4);
  const ground=v=>v.deck||0;
  const untouched=structuredClone(b);
  assert.ok(entryClearance(a,[b],ground)>7);
  assert.deepEqual(b,untouched);
  b.deck=5;
  assert.equal(entryClearance(a,[b],ground),0);
  b.deck=0;b.h=Math.PI/2;
  assert.ok(entryClearance(a,[b],ground)<2.5);
  b.z=4;
  assert.equal(entryClearance(a,[b],ground),0);
  b.z=1;b.solo=true;   // only one player sees it: it must not change who joins the shared street
  assert.equal(entryClearance(a,[b],ground),0);
});

test('private traffic cannot queue a joining client before the shared fleet replaces it',()=>{
  const a=vehicle(1,0,0,0), b=vehicle(2,0,1,0);
  const ground=()=>0;
  for(const patch of [{ambient:true},{rt:{}}]){
    const outgoing={...b,...patch};
    assert.ok(privateDeparture(outgoing));
    assert.ok(entryClearance(a,[outgoing],ground)>0);
    assert.equal(entryClearance(a,[outgoing],ground,true),0);
    outgoing.lifeEnd=50;
    assert.ok(!privateDeparture(outgoing));
    assert.ok(entryClearance(a,[outgoing],ground,true)>0);
  }
  assert.ok(entryClearance(a,[b],ground,true)>0);
  assert.ok(leavingLane({...b,street:true,inLane:false}));
  for(const patch of [{finishing:true},{inLane:true},{stranded:true},{down:true},{grinder:true}]){
    assert.ok(!leavingLane({...b,street:true,...patch}));
  }
});

test('queue corrections can overlap only their own old pose and still respect visible tails',()=>{
  const a={...vehicle(1,0,0,0),streetId:0xdeadbeef};
  const b={...vehicle(2,0,2,0),street:true,streetId:a.streetId};
  const tail={...vehicle(3,0,3.85,0),exitTail:true,hide:true};
  const ground=()=>0;
  assert.equal(entryClearance(a,[b],ground),0);
  assert.ok(entryClearance(a,[b,tail],ground)>0);
  assert.ok(entryClearance(a,[{...b,streetId:3}],ground)>0);
  solve()([a,tail],0,0);
  assert.ok(a.t<40);
});

test('shallow merge allows one stopped driver to creep only into free space',()=>{
  const a={...vehicle(1,0,0,.1,2,.75),laneDx:Math.sin(.1),laneDz:Math.cos(.1),streetId:1,parkingHold:{},inLane:true};
  const b={...a,x:1.25,h:-.1,laneDx:-a.laneDx,streetId:2};
  const can=(v,o)=>mergeCreep(v,o,o.x-v.x,o.z-v.z,(o.x-v.x)*v.laneDx+(o.z-v.z)*v.laneDz);
  assert.ok(can(a,b));
  assert.ok(!can(b,a));
  assert.equal(clearance(a,b,.972,.04),0);
  assert.ok(!can(a,{...b,x:.972,z:.04}),'tightening gap');
  assert.ok(!can(a,{...b,x:.75}),'already touching');
  for(const patch of [{driverOut:true},{pinT:1},{dwell:1},{v:3},{inLane:false},{laneDx:.1}]){
    assert.ok(!can(a,{...b,...patch}));
  }
});

test('Piazza Marina keeps late arrivals behind the swept corner of an occupied junction',()=>{
  // Opposite admission orders from the night and sunrise live traces.
  const ground=v=>v.deck||0;
  for(const [entrant,incumbent] of [
    [vehicle(900493230,670.269,-115.126,2.35642,4.06,1.69),vehicle(809988253,673.384,-115.601,-2.89782,4.08,1.76)],
    [vehicle(3920963231,673.721,-113.695,-2.84362,4.68,1.82),vehicle(4007538801,670.383,-115.231,2.35889,3.65,1.64)]
  ]){
    incumbent.street=true;
    assert.equal(clearance(entrant,incumbent),0,'current rectangles fit');
    const back=entryClearance(entrant,[incumbent],ground);
    assert.ok(back>.2 && back<.4,'reserve turning room');
    assert.equal(entryClearance(entrant,[{...incumbent,deck:3}],ground),0);
    entrant.x-=Math.sin(entrant.h)*(back+.3);
    entrant.z-=Math.cos(entrant.h)*(back+.3);
    assert.equal(entryClearance(entrant,[incumbent],ground),0);
    for(let i=0;i<45;i++){
      incumbent.x+=Math.sin(incumbent.h)*.1;
      incumbent.z+=Math.cos(incumbent.h)*.1;
      assert.equal(clearance(entrant,incumbent),0);
    }
  }
});

test('two turning scooters at Piazza Marina cannot both wait for the other to lead',()=>{
  function scooter(id,x,z,h,laneDx,laneDz){
    return {...vehicle(id,x,z,h,1.2,.55),streetId:id,laneDx,laneDz,inLane:true,parkingHold:{}};
  }
  const a=scooter(743529989,673.147,-123.349,-1.86588,-.92946,-.36893);
  const b=scooter(1585628811,672.246,-122.432,-2.55743,-.33323,-.94285);
  const can=(p,q)=>mergeCreep(p,q,q.x-p.x,q.z-p.z,(q.x-p.x)*p.laneDx+(q.z-p.z)*p.laneDz);
  assert.ok(can(a,b));
  assert.ok(!can(b,a));
  for(let i=0;i<=10;i++)assert.equal(clearance(a,b,b.x-a.x-.05*i*a.laneDx,b.z-a.z-.05*i*a.laneDz),0);
});

test('a hatchback streaming in opposite a turning Punto leaves its full arc clear',()=>{
  const hatch=vehicle(809988253,673.65474,-113.9388,-2.862276,4.08,1.76);
  const punto={...vehicle(900493230,669.97419,-114.85279,2.349662,4.06,1.69),
    street:true,v:6,laneDx:.711711,laneDz:-.702473,route:[{dx:.613941,dz:-.789352}]};
  const back=entryClearance(hatch,[punto],()=>0);
  assert.ok(back>.8 && back<1);
  const held={...hatch,x:hatch.x-(back+.3)*Math.sin(hatch.h),z:hatch.z-(back+.3)*Math.cos(hatch.h)};
  // Sampled from the actual scheduled turn, including the closest point.
  const turn=[[670.6805,-115.5046,2.3648],[671.3911,-116.1501,2.3762],
    [672.2167,-116.8914,2.3848],[672.6602,-117.2874,2.3871],[673.1034,-117.6827,2.388],
    [673.987,-118.4716,2.3847],[674.8667,-119.258,2.3747]];
  let oldOverlap=false;
  for(const [x,z,h] of turn){
    const car={...punto,x,z,h};
    if(clearance(hatch,car)>0)oldOverlap=true;
    assert.equal(clearance(held,car),0);
  }
  assert.ok(oldOverlap);
});

test('Via del Pappagallo streamed scooter honours the queued microcar’s merge slot',()=>{
  const entry={a:284,b:285,dx:-.482,dz:-.876},road={a:301,b:285,dx:.613941,dz:-.789352};
  const exit={e:{a:285,b:192,dx:.591,dz:-.807},start:59530,ms:620};
  const scooter={...vehicle(4055979607,673.41377,-115.43675,-2.94896,1.98,.76),
    streetId:4055979607,departureMs:-60702,sampleTime:59282,
    path:{legs:[{start:58220,ms:1310,e:entry},exit]}};
  const micro={...vehicle(3934851970,670.27399,-115.14547,2.44535,3.35,1.58),
    street:true,streetId:3934851970,departureMs:-30722,sampleTime:28447,
    path:{legs:[{start:28380,ms:380,e:road},{...exit,start:28760}]},
    route:[road],laneDx:.64134,laneDz:-.76725};
  assert.equal(clearance(scooter,micro),0);
  for(const speed of [0,.5,1]){
    micro.v=speed;
    assert.ok(entryClearance(scooter,[micro],()=>0)>0);
    assert.equal(entryClearance({...scooter,departureMs:-61702},[micro],()=>0),0);
  }
});

test('Marina bend reserves a shifted taxi berth for both join orders',()=>{
  const e={a:142,b:106};
  const taxi={...vehicle(1,568.011,-277.034,2.988,4.5,1.8),street:true,
    inLane:true,t:2.7064,route:[e],swerve:-2.404,berth:-2.404};
  const micro={...vehicle(2,570.430,-276.803,2.950,3.2,1.5),street:true,
    inLane:true,t:2.9574,route:[e]};
  const gap=(probe,other)=>entryClearance(probe,[other],()=>0);
  assert.equal(clearance(micro,taxi),0);
  assert.ok(gap(micro,taxi)>4);
  assert.ok(gap(taxi,micro)>3.6);
  assert.equal(gap(micro,{...taxi,route:[{a:106,b:142}]}),0);
  assert.equal(gap(micro,{...taxi,t:9}),0);
  assert.equal(gap({...micro,streetId:1},{...taxi,streetId:1}),0);
});
