import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streetSlap } from './street-slap.js';

function bin(z, extras={}) {
  return {x:0,z,y0:0,s:1,st:0,model:'bin_big',sp:{kind:'bin',thr:3,H:1.1},circ:[[0,0,.4]],rot:0,...extras};
}
function scene(props,segments=[]) {
  const hits=[], pushes=[], sends=[], breaks=[], impacts=[], grid=new Map();
  const cellIJ=(x,z)=>x*1000+z;
  for (const c of props) {
    const k=cellIJ(Math.floor(c.x/8),Math.floor(c.z/8));
    if(!grid.has(k))grid.set(k,[]);
    grid.get(k).push(c);
  }
  const api=streetSlap({grid,cellIJ,scaleR:new Set(),
    hit(pc,c) {hits.push({pc,c}); c.st='fall';},
    cafe:{push(...args){pushes.push(args);return true;}},
    impact(...args){impacts.push(args);}});
  api.registerStreetSlap((...args)=>sends.push(args));
  const walls={query(x,z,x1,z1,cb){segments.forEach(cb);}};
  const hooks={breakFence(...args){breaks.push(args);return true;}};
  const strike=(y=0)=>api.slap(0,y,0,0,1,walls,hooks);
  return {strike,hits,pushes,sends,breaks,impacts,cones:api.bindSlapCones,replay:api.applyStreetSlap};
}

test('one nearest contact in front, accounting for rotated multicircle shapes',()=>{
  const target=bin(1,{x:-1,rot:Math.PI/2,circ:[[0,0,.2],[0,1,.3]]});
  const game=scene([bin(-.5),bin(.5,{x:.9}),bin(.7,{dead:true}),bin(.9,{st:'fly'}),bin(2),target]);
  const p=game.strike();
  assert.ok(Math.abs(p.z-.7)<1e-6);
  assert.equal(game.hits.length,1);
  assert.equal(game.hits[0].c,target);
  assert.equal(game.sends.length,1);
  assert.equal(game.impacts.length,1);
});
test('inert scenery, parked traffic, airborne player and out-of-reach objects are silent',()=>{
  const game=scene([bin(2.5),bin(1,{sp:{kind:'park',thr:5}}),bin(.8,{sp:{kind:'solid'}}),bin(1.1,{y0:3})]);
  assert.equal(game.strike(),null);
  assert.equal(scene([bin(1)]).strike(1.3),null);
  assert.deepEqual([game.hits,game.sends,game.impacts],[[],[],[]]);
});
test('wall blocks a strike, gone and lower walls do not, destructible walls use the fence handler',()=>{
  for(const fn of [{edges:[]},{mk:{y:[0]},i:0},{tile:{}},{rp:true}]) {
    const game=scene([bin(1.5)],[Object.assign([-1,.6,2,.6],{fn})]);
    assert.ok(game.strike());
    assert.equal(game.breaks.length,1);
    assert.equal(game.hits.length+game.sends.length,0);
  }
  assert.equal(scene([bin(1.5)],[[-1,.6,2,.6]]).strike(),null);
  for(const attrs of [{fn:{gone:true}},{crest:-1,rise:0}]){
    const game=scene([bin(1.5)],[Object.assign([-1,.6,2,.6],attrs)]);
    assert.ok(game.strike());
    assert.equal(game.hits.length,1);
  }
});
test('terrace furniture uses only existing cafe motion sync',()=>{
  for(const table of [true,false]){
    const item=bin(1,{sp:{cafe:true,table,H:1},y:0});
    const game=scene([item]);
    assert.ok(game.strike());
    assert.equal(game.pushes.length,1);
    assert.equal(game.pushes[0][0],item);
    assert.equal(game.sends.length+game.hits.length,0);
  }
});
test('remote event matches a unique model near a cell boundary, never echoes or replays',()=>{
  const local=scene([bin(1,{x:-.004})]);
  local.strike();
  const [x,z,fx,fz,key]=local.sends[0];
  const r=scene([bin(1)]);
  assert.equal(r.replay(NaN,z,fx,fz,key),false);
  assert.equal(r.replay(x,z,0,0,key),false);
  assert.equal(r.replay(x,z,fx,fz,key^1),false);
  assert.equal(r.replay(x,z+.1,fx,fz,key),false);
  assert.equal(scene([bin(1),bin(1)]).replay(x,z,fx,fz,key),false);
  assert.equal(r.replay(x,z,fx,fz,key),true);
  assert.equal(r.hits[0].pc.remote,true);
  assert.equal(r.replay(x,z,fx,fz,key),false);
  assert.equal(r.sends.length,0);
});

test('solid monuments occlude nearby reactive objects',()=>{
  const game=scene([bin(.7,{sp:{kind:'solid'}}),bin(1.3)]);
  assert.equal(game.strike(),null);
  assert.equal(game.sends.length+game.hits.length,0);
});
test('roadwork cones compete for nearest contact and replay once',()=>{
  function pool(game){
    const b={x:0,y:0,z:1,state:0};
    game.cones({bodies:[b],kick(o,fx,fz){o.state=1;return fx===0 && fz===1;}});
    return b;
  }
  const game=scene([bin(1.5)]), cone=pool(game);
  assert.ok(game.strike());
  assert.equal(cone.state,1);
  assert.equal(game.hits.length,0);
  const other=scene([]), copy=pool(other);
  assert.equal(other.replay(...game.sends[0]),true);
  assert.equal(copy.state,1);
  assert.equal(other.replay(...game.sends[0]),false);
  assert.equal(other.sends.length,0);
  const behind=scene([], [[-1,.5,1,.5]]), blocked=pool(behind);
  assert.equal(behind.strike(),null);
  assert.equal(blocked.state,0);
});
