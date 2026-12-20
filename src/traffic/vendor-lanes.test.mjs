import test from 'node:test';
import assert from 'node:assert/strict';
import {sharedLaneOffset} from './vendor-lanes.js';
import {VENDOR_ROUTES} from './vendor-routes.js';
import {clearance} from './body-clearance.js';
import {lanesForTile} from './lane-schedule.js';

const G={NX:[121.8,146.5,160],NZ:[-162.7,-164.3,-190]};
const road={a:0,b:1,w:6,ow:true};
test('the centre queue can stand alongside the vendor without changing the shop clock',()=>{
  const e={...road};
  const lanes=lanesForTile({edges:[e]},[-1568,0,10000,0,0,0,350],G);
  const x=lanes[0].legs[0].e.sharedOffset;
  const bus={x,z:0,h:0,ty:{L:12,W:2.5}},van={x:.82,z:0,h:0,ty:{L:3,W:1.6}};
  assert.ok(Math.abs(x)+bus.ty.W*.5<=3);
  for(let z=-10;z<=10;z+=.1){
    van.z=z;
    assert.equal(clearance(bus,van),0);
    assert.equal(clearance(van,bus),0);
  }
});
test('only a matching directed one-way stretch with room for both vehicles uses the left lane',()=>{
  assert.equal(sharedLaneOffset({...road,ow:false},G),6*.23);
  for(const change of [{b:2},{a:1,b:0},{w:5},{br:1},{ped:true},{fast:true},{rank:6}]){
    assert.equal(sharedLaneOffset({...road,...change},G),.45);
  }
});
test('vendor loops still have unambiguous directed segments at map precision',()=>{
  const starts=new Set();
  for(const p of VENDOR_ROUTES)for(let i=0;i<p.length;i+=2){
    const key=Math.round(p[i]*10)*1000000+Math.round(p[i+1]*10);
    assert.ok(!starts.has(key));
    starts.add(key);
  }
});
