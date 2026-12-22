import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeFleet,decodeFleet} from '../../src/online/peer-fleet.js';

const now=419*2**32+25, here={x:606,z:-195};
function car(route,overrides={}){
  return {street:true,inLane:true,path:{id:route,kind:0},x:606,z:-195,
    departureMs:now-800000,sampleTime:658314,swerve:-1.36,v:3.4,freeSpeed:5,...overrides};
}

test('any place in the city has a frame, with the vehicles up to 160 metres from its centre',()=>{
  for(const at of [here,{x:-3398.31,z:-4376.2},{x:0,z:0},{x:-9000,z:12000}]){
    const c={x:Math.round(at.x),z:Math.round(at.z)};
    const frame=decodeFleet(encodeFleet(at,now,[car(5,{x:c.x+160,z:c.z}),car(6,{x:c.x+160.1,z:c.z})]),now);
    assert.deepEqual(frame.centre,c);
    assert.deepEqual(frame.rows.map(v=>v.route),[5]);
  }
  for(const at of [null,{x:NaN,z:0},{x:0,z:33000}])assert.equal(encodeFleet(at,now,[]),null);
});

test('little-endian trips survive the UTC rollover and a fragment beyond 655.36 s',()=>{
  const v=car(0x1234,{departureMs:now-1048601,sampleTime:655360+0x1234*10,
    path:{id:0x1234,kind:3,start:655360}});
  const out=encodeFleet(here,now+.3,[v]);
  assert.deepEqual([...out],[3,25,0,0,0,1, 94,2,61,255, 0x34,0x12, 0,0,0xf0,0xff, 0x34,0x12,1, 242,68]);
  // The relay wraps the payload in three extra bytes. Reading from the
  // underlying buffer origin would parse the sender as part of a trip.
  const wrapped=new Uint8Array(out.length+3);
  wrapped.set([96,17,0]);
  wrapped.set(out,3);
  assert.deepEqual(decodeFleet(wrapped.subarray(3),now-30),{centre:here,at:now,rows:[
    {route:0x1234,departureMs:v.departureMs,clock:655360+0x1234*10,swerve:-1.4,rate:.68,held:false}
  ]});
});

test('zero speed and an absolute sample past two bytes of hundredths are valid',()=>{
  const stopped=car(1,{v:0,sampleTime:655359,swerve:undefined});
  const fast=car(2,{v:10,swerve:1.58});
  const {rows}=decodeFleet(encodeFleet(here,now,[fast,stopped]),now);
  assert.deepEqual(rows.map(({clock,swerve,rate})=>[clock,swerve,rate]),[[655360,0,0],[658310,1.6,1.5]]);
});

test('buses and carriages are sent like any other vehicle',()=>{
  const vehicles=[4,17,-1,-2].map((kind,i)=>car(i+1,{path:{id:i+1,kind}}));
  assert.equal(decodeFleet(encodeFleet(here,now,vehicles),now).rows.length,4);
});

test('a bus waiting at its stop is sent, with its timetable running',()=>{
  const {rows}=decodeFleet(encodeFleet(here,now,[car(1,{v:0,freeSpeed:0})]),now);
  assert.equal(rows[0].rate,1);
});

test('nearest 64 departures win, independent of iteration order and duplicate references',()=>{
  const vehicles=Array.from({length:100},(_,i)=>car(i+1,{z:-195+Math.floor(i/2)}));
  vehicles.push(vehicles[0],vehicles[1]);
  const frame=encodeFleet(here,now,vehicles.values());
  assert.equal(frame.length,714);
  assert.deepEqual(encodeFleet(here,now,vehicles.reverse()),frame);
  assert.deepEqual(decodeFleet(frame,now).rows.map(v=>v.route),Array.from({length:64},(_,i)=>i+1));
});

test('special cases and broken motion samples do not yield invented vehicles',()=>{
  const invalid=[{street:false},{inLane:false},{path:null},{path:{id:1,kind:-3}},
    {path:{id:1}},{dead:true},{fly:true},{driverOut:true},{stranded:true},
    {down:true},{grinder:true},{pinT:.1},{freeSpeed:-1},{v:NaN},{x:Infinity},{sampleTime:NaN},
    {departureMs:NaN},{swerve:NaN}].map((o,i)=>car(i+1,o));
  const frame=encodeFleet(here,now,invalid);
  assert.equal(frame.length,10);
  assert.deepEqual(decodeFleet(frame,now),{centre:here,at:now,rows:[]});
});

test('full frame validation, including duplicate departures without conflating a second trip',()=>{
  const frame=encodeFleet(here,now,[car(1),car(1,{departureMs:now-900000})]);
  assert.equal(decodeFleet(frame,now).rows.length,2);
  for(let i=0;i<frame.length;i++)assert.equal(decodeFleet(frame.subarray(0,i),now),null);
  for(const bad of [undefined,null,{},new Uint8Array(frame.length+1),new Uint8Array([...frame,0])])
    assert.equal(decodeFleet(bad,now),null);
  for(const [at,value] of [[0,0],[0,1],[5,1],[5,65],[10,0],[20,151]]){
    const bad=frame.slice();
    bad[at]=value;
    assert.equal(decodeFleet(bad,now),null);
  }
  const duplicate=frame.slice();
  duplicate.copyWithin(21,10,21);
  assert.equal(decodeFleet(duplicate,now),null);
  const future=frame.slice();
  new DataView(future.buffer).setUint32(12,now+10000,true);
  assert.equal(decodeFleet(future,now),null);
});

test('check header freshness before applying even an empty snapshot',()=>{
  const frame=encodeFleet(here,now,[]);
  assert.equal(encodeFleet(null,now,[]),null);
  assert.equal(encodeFleet(here,NaN,[]),null);
  for(const time of [now-250,now,now+2000])assert.ok(decodeFleet(frame,time));
  for(const time of [now-251,now+2001,NaN,Infinity,String(now)])assert.equal(decodeFleet(frame,time),null);
});
test('a vehicle held still says so in a shift that a game from before this leaves out',()=>{
  for(const swerve of [0,-1.8,2.4]){
    const out=encodeFleet(here,now,[car(1,{v:0,swerve,holdMine:true,heldUntil:now+5000}),car(2,{swerve})]);
    const raw=new DataView(out.buffer).getInt8(10+9)/10;
    assert.ok(Math.abs(raw)>6);
    const {rows}=decodeFleet(out,now), a=rows.find(r=>r.route===1), b=rows.find(r=>r.route===2);
    assert.equal(a.held,true);assert.ok(Math.abs(a.swerve-swerve)<.06);
    assert.equal(b.held,false);
  }
  assert.equal(decodeFleet(encodeFleet(here,now,[car(1,{holdMine:true,heldUntil:now-1})]),now).rows[0].held,false);
});
