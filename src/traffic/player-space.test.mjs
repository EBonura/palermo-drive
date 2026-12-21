import assert from 'node:assert/strict';
import test from 'node:test';
import { readOwnState, stateFrame } from '../online/wire.js';
import { FOOT, footprintOf } from '../player/player-footprint.js';
import { playerSpace, walkerBlocksRewind } from './player-space.js';
import { parkingAvoidance } from './parking-avoidance.js';

const types = { van: {L:5.6, W:2.1} };
const garage = {
  calessino: FOOT,
  vespa: footprintOf({ R:.46, AXLE:.5 }),
  autobus: footprintOf({ R:1.25, AXLE:4.65 })
};
const bounds = (type, local) => playerSpace({}, 7, 2, .55, type, local, garage, types);

test('each peer plans around the same body when the other player changes vehicle', () => {
  for (const [type, shape] of Object.entries(garage)) {
    const o = bounds(type);
    assert.deepEqual(o, bounds(type,shape));
    assert.equal(o.l,shape.hl);
    assert.equal(o.w,shape.hw);
  }
  assert.deepEqual(bounds('street:van'),bounds('camion',footprintOf(null,{length:5.6,width:2.1})));
  assert.deepEqual(bounds('foot',garage.autobus),bounds('foot'));
  assert.equal(bounds('foot').w,.48);
  assert.deepEqual(bounds('street:missing'), bounds('calessino'));
});

test('a scooter leaves a passing line where the bus needs a full stop', () => {
  const edge={dx:1,dz:0,rx:0,rz:1,w:7,sharedOffset:0};
  const planner=parkingAvoidance({near:()=>0},null,[],types,()=>0);
  const v={x:0,z:0,v:7,ty:{L:4,W:1.8}};
  const body={};
  const steer=type=>{
    playerSpace(body,12,0,0,type,null,garage,types);
    return planner.offset(v,edge,0,[body],1);
  };
  assert.ok(Math.abs(steer('vespa'))>1.8);
  assert.equal(v.parkingGap, Infinity);
  assert.equal(steer('autobus'),0);
  assert.ok(Math.abs(v.parkingGap - (12 - 2 - garage.autobus.hw - .65))<1e-8);
});

test('the Francia passing line sees identical local and transmitted player bodies',()=>{
  for(const [x,z,th] of [[-3398.31,-4376.20,-1.178],[.024,-.02,2*Math.PI-.00001]]){
    const p=readOwnState(stateFrame({x,z,th}));
    assert.deepEqual(playerSpace({},x,z,th,'calessino',FOOT,garage,types),
      playerSpace({},p.x,p.z,p.th,'calessino',null,garage,types));
  }
});

test('Francia route 5118 at 60.849 s chooses the same side from both players',()=>{
  const th=-1.178;
  const local=[0,5].map(d=>({x:-3398.31+d*Math.cos(th),z:-4376.2-d*Math.sin(th),th}));
  const remote=local.map(p=>readOwnState(stateFrame(p)));
  const body=p=>playerSpace({},p.x,p.z,p.th,'lapa',{hl:1.5,hw:.75});
  const planner=parkingAvoidance({near:()=>0});
  const pass=i=>planner.offset({
    ty:{L:1.2,W:.55},v:4.398,freeSpeed:4.398,swerve:-.43,
    laneX:-3389.9879964,laneZ:-4379.2378066,laneDx:-.7093390254,laneDz:.7048674677
  },{w:4,sharedOffset:.92},0,[body(local[i]),body(remote[1-i])],2);
  assert.ok(pass(0)<-2.55);
  assert.equal(pass(0),pass(1));
});

test('either sampled walker can veto backing up a shared car',()=>{
  const v={x:0,z:0,h:0,ty:{L:4,W:1.8,halfDiagonal:2.2}};
  const p=playerSpace({},0,-2.39,0,'foot');
  const other=playerSpace({},9,0,0,'foot');
  const blocked=(ps,n=ps.length)=>walkerBlocksRewind(v,0,-.15,ps,n,()=>12,()=>12);
  assert.ok(blocked([other,p]));
  assert.ok(blocked([p,other]));
  assert.equal(blocked([other,p],1),false);
  assert.equal(blocked([playerSpace(p,0,-2.39,0,'foot',null,null,null,2.9)]),false);
  assert.equal(blocked([playerSpace(p,0,-2.39,0,'bus')]),false);
});
