import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOT, footprintOf } from '../player/player-footprint.js';
import { playerSpace } from './player-space.js';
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
