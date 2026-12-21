import test from 'node:test';
import assert from 'node:assert/strict';
import {nightRegular, streetId, roll, walkPath, refreshWalk, sampleWalk, rejoinWalk, pavementWalk, onMinorRoad} from './street-walks.js';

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

test('Francia and Marina headings cannot cross a blocked corner between probes',()=>{
  // The two anchors from the drift traces, with a synthetic strip of
  // pavement and a single obstructed half-metre cell on the long leg.
  for(const [id,bx,bz] of [[2058254639,-6808,-8724],[2162524087,1151,-362]]){
    const x=((id>>>16)-32768+.1+.8*roll(id,1))*2.5;
    const z=((id&65535)-32768+.1+.8*roll(id,2))*2.5;
    const heading=roll(id,3)*Math.PI*2+3*Math.PI/4;
    const dx=Math.sin(heading),dz=Math.cos(heading);
    const clear=(px,pz)=>{
      const ix=Math.floor(px*2),iz=Math.floor(pz*2);
      const a=(ix+.5)/2-x, b=(iz+.5)/2-z;
      return (ix!==bx||iz!==bz) && Math.abs(a*dz-b*dx)<2 && a*dx+b*dz>-2;
    };
    const step=d=>clear(x+d*dx,z+d*dz);
    for(let j=1;j<=50;j++)assert.ok(step(.33*j),'old probes appear clear');
    assert.ok(Array.from({length:2000},(_,j)=>j/1000).some(d=>!step(d)),
      'a short step hits a blocked cell');
    const path=walkPath(id,x,z,clear,62.5,1.2,3);
    assert.ok(path.travel>.9 && path.dx!==dx);
    for(const fps of [15,30,60,120]){
      for(let frame=0;frame<path.period*fps;frame++){
        const pose=sampleWalk(path,1797844891+frame/fps,{});
        assert.ok(clear(pose.x,pose.z));
      }
    }
  }
});

test('straight routes stay in their own mask and query each visited cell once',()=>{
  const id=streetId(-271,87), seen=new Set();
  const path=walkPath(id,-653,211,(x,z)=>{
    assert.equal(Math.floor(x/62.5),-11);
    assert.equal(Math.floor(z/62.5),3);
    const cell=Math.floor(x*2)+','+Math.floor(z*2);
    assert.ok(!seen.has(cell));
    seen.add(cell);
    return true;
  },62.5,1.2,3);
  assert.ok(path.speed*path.travel>5);
  assert.ok(seen.size>0 && seen.size<=Math.ceil(2*Math.SQRT2*17));
});

test('a small sideways bump at Francia rejoins the pavement before cutting a corner',()=>{
  const path={x:-3401.258056640625,z:-4380.2890625,dx:.6882855015259188,dz:.7254399137001041,
    speed:.8907549903448672,travel:8.150389364856883};
  const x=-3398.29248046875,z=-4377.2333984375;
  const goal=rejoinWalk(path,x,z,()=>true);
  assert.ok(Math.hypot(goal.x-x,goal.z-z)<.06);
  assert.ok(Math.abs((goal.x-path.x)*path.dz-(goal.z-path.z)*path.dx)<1e-9);
});

test('the short connector to a path cannot graze an obstructed corner',()=>{
  const path={x:0,z:1.02,dx:Math.SQRT1_2,dz:Math.SQRT1_2,speed:1.5,travel:8};
  const clear=(x,z)=>Math.floor(x*2)!==1 || Math.floor(z*2)!==1;
  // x+z=1.02 intersects the blocked cell for only 2.8cm.
  const x=.97,z=.05,goal=rejoinWalk(path,x,z,clear);
  assert.ok(goal);
  for(let i=0;i<=100;i++)assert.ok(clear(x+(goal.x-x)*i/100,z+(goal.z-z)*i/100));
});

test('Francia road starts move onto the adjacent pavement without changing the walk on a late join',()=>{
  const id=2058189099,x=-3405.39732,z=-4371.32169;
  const road={a:-3406,b:-4376,c:-3401,d:-4360,w:4,g:0,line:[-3403.5,-4376,-3403.5,-4360]};
  assert.ok(onMinorRoad(x,z,[road]));
  assert.ok(!onMinorRoad(x,z,[{...road,line:null},{...road,g:1}]));
  assert.ok(!onMinorRoad(-3406,z,[road]));
  const pavement=(a,b)=>a>=-3407 && a< -3405.5 && b< -4360 ? 1 : 0;
  const plan=who=>pavementWalk(who,x,z,pavement,62.5,1.1,3);
  const path=plan(id);
  assert.ok(path.pavement);
  assert.deepEqual(path,plan(id));
  assert.notEqual(path.x,plan(id+1).x);
  for(let t=0;t<=path.period;t+=1/30){
    const pose=sampleWalk(path,t,{});
    assert.equal(pavement(pose.x,pose.z),1);
  }
});

test('pavement admission refuses a tiny island and does not probe across a streaming boundary',()=>{
  const clear=(x,z)=>{
    assert.ok(x>=0 && z>=0);
    return x<.5 && z<.5 ? 1 : 0;
  };
  assert.equal(pavementWalk(100,.6,.6,clear,62.5,1,0),null);
});

test('Francia zebra crossing reaches a pavement before reversing, including after a parking refresh',()=>{
  const id=2058385705, x=-3399.1323, z=-4375.99;
  const mask=(a,b)=>a>x+2 ? (a>x+7?2:3) : 1;
  const plan=cell=>walkPath(id,x,z,cell,62.5,1,3,true,true);
  const path=plan(mask);
  assert.ok(path.travel>=2.5);
  assert.equal(mask(x+path.dx*path.travel,z+path.dz*path.travel),1);
  // A complete crossing stays legal and can win over a shorter walk.
  const both=a=>a>x+2&&a<x+7?3:1;
  const through=plan(both);
  assert.ok(through.dx*through.travel>7);
  through.preferPavement=true;through.pause=3;
  assert.ok(refreshWalk(id,through,mask,62.5));
  assert.equal(through.dx,path.dx);
  // An isolated origin still keeps its walker.
  const island=(a,b)=>Math.hypot(a-x,b-z)<1?1:2;
  assert.equal(plan(island).travel,walkPath(id,x,z,island,62.5,1,3).travel);
});
