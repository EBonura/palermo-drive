import test from 'node:test';
import assert from 'node:assert/strict';
import {nightRegular, streetId, roll, walkPath, refreshWalk, sampleWalk, rejoinWalk} from './street-walks.js';

test('day, dusk and late joins agree on every overlapping anchor, including nightlife hotspots',()=>{
  for (const [day,night] of [[.75,.2],[.1,.9],[.4,.4],[0,.2],[.3,0]]){
    const seen=new Set();
    for(let x=0;x<2500;x++){
      const id=streetId(x,-78);
      const chance=roll(id,6);
      if(chance>=Math.max(day,night))continue;
      const dark=nightRegular(chance,day,night);
      assert.ok(chance<(dark?night:day));
      seen.add(dark);
      if(chance>=Math.min(day,night))assert.equal(dark,night>day);
      else assert.equal(dark,night<=day);
    }
    if(day && night && day!==night)assert.equal(seen.size,2);
  }
});

test('a late parking load and a cold load choose the same route and animation phase',()=>{
  const id=2161999793, x=553.17648,z=-196.49943;
  const plan=cell=>walkPath(id,x,z,cell,62.5,1.2,3);
  const path=plan(()=>true);
  path.pause=3;
  path.strideOffset=roll(id,14);
  const carX=x+path.dx*9, carZ=z+path.dz*9;
  const clear=(px,pz)=>Math.abs(px-carX)>1 || Math.abs(pz-carZ)>2;
  const cold=plan(clear);
  assert.ok(refreshWalk(id,path,clear,62.5));
  assert.deepEqual(path.returnTo,{x,z});
  assert.equal(path.strideOffset,roll(id,14));
  for(let step=0;step<900;step++){
    const clock=1797844891+step/30;
    assert.deepEqual(sampleWalk(path,clock,{}),sampleWalk(cold,clock,{}));
  }
  assert.equal(refreshWalk(id,path,clear,62.5),false);
  assert.equal(refreshWalk(id,path,()=>false,62.5),false);
  assert.ok(refreshWalk(id,path,()=>true,62.5));
  assert.deepEqual(sampleWalk(path,33,{}),sampleWalk(plan(()=>true),33,{}));
});

test('a walker pushed beside a wall can return along a clear segment, never through the wall',()=>{
  const path={x:0,z:0,dx:1,dz:0,speed:1.5,travel:8};
  const corner=(x,z)=>z<.5 || z>1.2 || x>=5;
  const goal=rejoinWalk(path,5.5,2,corner);
  assert.deepEqual(goal,{x:5.5,z:0});
  assert.equal(rejoinWalk(path,5.5,2,(x,z)=>z<.5 || z>1.2),null);
  assert.equal(rejoinWalk(path,5.5,10,corner),null);
});
