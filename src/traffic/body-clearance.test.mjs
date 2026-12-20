import test from 'node:test';
import assert from 'node:assert/strict';
import { bodySolver, clearance, entryClearance } from './body-clearance.js';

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
});
