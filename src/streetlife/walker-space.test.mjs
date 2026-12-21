import test from 'node:test';
import assert from 'node:assert/strict';
import {stepAside,walkerWatched,waitAtCar} from './walker-space.js';

const free=()=>true;
function trajectory(rate,local,peers=[],clear=free,back=false,id=1) {
  const p={dx:0,dz:1,travel:10,h:0}, result=[];
  for(let i=0;i<=6*rate;i++) {
    const z=(i/rate-3)*(back?-1:1);
    const pose={x:0,z,h:back?Math.PI:0,v:1};
    stepAside(pose,p,id,local,peers,1/rate,clear);
    result.push(pose);
  }
  return result;
}

test('the same player seen by two clients gets the same passing side and clearance',()=>{
  const person={x:0,z:0};
  const reference=trajectory(60,person);
  for (const hz of [10,15,20,30,60]) {
    const other=trajectory(hz,null,[person]);
    for(let i=0;i<other.length;i++) {
      const a=other[i],b=reference[i*60/hz];
      assert.ok(Math.hypot(a.x,a.z)>.76);
      assert.ok(Math.abs(a.x-b.x)<.001);
      assert.ok(Math.abs(a.h)<.68);
      if(i)assert.ok(Math.abs(a.x-other[i-1].x)<2.7/hz);
    }
    assert.equal(other.at(-1).x,0);
  }
});

test('a return trip keeps its shoulder and never drifts across a wall',()=>{
  const player={x:0,z:0}, wall=x=>x<=0;
  const a=trajectory(30,player,[],wall), b=trajectory(30,player,[],wall,true);
  for(let i=0;i<a.length;i++){
    assert.equal(a[i].x,b[i].x);
    assert.ok(a[i].x<=0);
    assert.ok(Math.abs(a[i].h+b[i].h-Math.PI)<1e-6);
  }
  assert.ok(a[90].x<-.75);
  const alley=trajectory(30,player,[],x=>Math.abs(x)<.2);
  assert.ok(alley.every(p=>Math.abs(p.x)<.2));
});

test('two players can trade places in the peer list',()=>{
  const one={x:.2,z:0}, two={x:-.12,z:.1};
  assert.deepEqual(trajectory(30,one,[two]),trajectory(30,two,[one]));
  assert.deepEqual(trajectory(30,one,[two]),trajectory(30,null,[two,one]));
});

test('a sidestep never walks into someone already at that shoulder',()=>{
  const result=trajectory(30,{x:0,z:0},[{x:.99,z:0}]);
  assert.ok(result[90].x<-.7);
});

test('no displacement of seated actors, empty pavements or weighted near misses',()=>{
  for (const player of [null,{x:1,z:1}]) {
    const clear=()=>assert.fail('no terrain work needed');
    assert.ok(trajectory(20,player,[],clear).every(p=>p.x===0));
  }
  const seat={x:1,z:1,h:2,v:0};
  stepAside(seat,{seat:true,travel:10,dx:1,dz:0},6,seat,[],.1,free);
  assert.deepEqual(seat,{x:1,z:1,h:2,v:0});
});

test('choose the pavement before the first step, even when the preferred side starts on the kerb',()=>{
  const player={x:0,z:0};
  const route=trajectory(30,player,[],x=>x>.55?2:1);
  assert.ok(route.every(p=>p.x<=0));
  assert.ok(route[90].x<-.75);
  const trapped=trajectory(30,player,[],x=>Math.abs(x)>.55?2:1);
  assert.ok(trapped.every(p=>p.x===0));
  const crossing=trajectory(30,player,[],()=>3);
  assert.ok(crossing[90].x>.75);
});

test('the same walker survives a crowd change from either side of the distance boundary',()=>{
  const a={x:606,z:-195,vehicle:'foot'}, b={x:606,z:-190,vehicle:'van'};
  for(const radius of [20,35]){
    const z=a.z+radius+1;
    assert.ok(walkerWatched(a.x,z,a,[b],radius));
    assert.ok(walkerWatched(a.x,z,b,[a],radius));
    assert.equal(walkerWatched(a.x,z,a,[],radius),false);
    assert.equal(walkerWatched(a.x,z+5,a,[b],radius),false);
    assert.ok(walkerWatched(a.x,z-1,a,[],radius));
  }
});

test('a stopped Lapa at Francia blocks a late joiner at the same point as the driver sees',()=>{
  const path={x:-3401.257965,z:-4380.28895,dx:.6882855,dz:.7254399};
  const lapa={x:-3398.3,z:-4376.2,dx:Math.sin(-1.178),dz:Math.cos(-1.178),w:.75,l:1.5};
  const other={...lapa,x:lapa.x+1,z:lapa.z+1};
  function sample(distance,cars){
    const p={x:path.x+path.dx*distance,z:path.z+path.dz*distance,distance,v:.89};
    waitAtCar(p,path,cars,cars.length);
    return p;
  }
  assert.deepEqual(sample(1,[lapa]),sample(1,[]));
  const held=sample(6,[lapa,other]);
  assert.ok(held.distance>3 && held.distance<5);
  assert.equal(held.v,0);
  assert.deepEqual(held,sample(7,[other,lapa]));
  assert.equal(sample(7,[]).v,.89);
});

test('parallel parked vehicles outside the walking lane leave a walk untouched',()=>{
  const car={x:1.5,z:3,dx:0,dz:1,w:.8,l:1.5};
  const pose={x:0,z:8,distance:8,v:1};
  const path={x:0,z:0,dx:0,dz:1};
  waitAtCar(pose,path,[car],1);
  assert.equal(pose.distance,8);
  car.x=0;
  waitAtCar(pose,path,[car],1);
  assert.equal(pose.distance,1.1);
});
