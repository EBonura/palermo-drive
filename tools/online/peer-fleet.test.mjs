import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CENTRES,zoneAt,encodeFleet,decodeFleet} from '../../src/online/peer-fleet.js';

const now=419*2**32+25;
function car(route,overrides={}){
  return {street:true,inLane:true,path:{id:route,kind:0},x:606,z:-195,
    departureMs:now-800000,sampleTime:658314,swerve:-1.36,v:3.4,freeSpeed:5,...overrides};
}

test('only the two pilot circles elect peers, with exact 70 metre boundaries',()=>{
  assert.equal(zoneAt(0,0),0);
  assert.equal(zoneAt(606,-195),1);
  assert.equal(zoneAt(-3398.31,-4376.20),2);
  for(const i of [1,2]){
    const {x,z}=CENTRES[i];
    assert.equal(zoneAt(x-70,z),i);
    assert.equal(zoneAt(x,z+70.01),0);
    assert.equal(zoneAt(x+50,z+50),0);
    assert.equal(zoneAt(NaN,z),0);
    const atEdge=car(5,{x:x+160,z});
    const outside=car(6,{x:x+160.1,z});
    const frame=decodeFleet(encodeFleet(i,now,[atEdge,outside]),now);
    assert.equal(frame.zone,i);
    assert.deepEqual(frame.rows.map(v=>v.route),[5]);
  }
});

test('little-endian trips survive the UTC rollover and a fragment beyond 655.36 s',()=>{
  const v=car(0x1234,{departureMs:now-1048601,sampleTime:655360+0x1234*10,
    path:{id:0x1234,kind:3,start:655360}});
  const out=encodeFleet(1,now+.3,[v]);
  assert.deepEqual([...out],[1,25,0,0,0,1, 0x34,0x12, 0,0,0xf0,0xff, 0x34,0x12, 242,68]);
  // The relay wraps the payload in three extra bytes. Reading from the
  // underlying buffer origin would parse the sender as part of a trip.
  const wrapped=new Uint8Array(out.length+3);
  wrapped.set([96,17,0]);
  wrapped.set(out,3);
  assert.deepEqual(decodeFleet(wrapped.subarray(3),now-30),{zone:1,at:now,rows:[
    {route:0x1234,departureMs:v.departureMs,low:0x1234*10,swerve:-1.4,rate:.68}
  ]});
});

test('zero speed and an absolute sample that rounds to the next wrap are valid',()=>{
  const stopped=car(1,{v:0,sampleTime:655359,swerve:undefined});
  const fast=car(2,{v:10,swerve:1.58});
  const {rows}=decodeFleet(encodeFleet(1,now,[fast,stopped]),now);
  assert.deepEqual(rows.map(({low,swerve,rate})=>[low,swerve,rate]),[[0,0,0],[2950,1.6,1.5]]);
});

test('nearest 64 departures win, independent of iteration order and duplicate references',()=>{
  const vehicles=Array.from({length:100},(_,i)=>car(i+1,{z:-195+Math.floor(i/2)}));
  vehicles.push(vehicles[0],vehicles[1]);
  const frame=encodeFleet(1,now,vehicles.values());
  assert.equal(frame.length,646);
  assert.deepEqual(encodeFleet(1,now,vehicles.reverse()),frame);
  assert.deepEqual(decodeFleet(frame,now).rows.map(v=>v.route),Array.from({length:64},(_,i)=>i+1));
});

test('special cases and broken motion samples do not yield invented vehicles',()=>{
  const invalid=[{street:false},{inLane:false},{path:null},{path:{id:1,kind:-1}},
    {path:{id:1,kind:4}},{dead:true},{fly:true},{driverOut:true},{stranded:true},
    {down:true},{grinder:true},{pinT:.1},{freeSpeed:0},{v:NaN},{x:Infinity},{sampleTime:NaN},
    {departureMs:NaN},{swerve:NaN}].map((o,i)=>car(i+1,o));
  const frame=encodeFleet(1,now,invalid);
  assert.equal(frame.length,6);
  assert.deepEqual(decodeFleet(frame,now),{zone:1,at:now,rows:[]});
});

test('full frame validation, including duplicate departures without conflating a second trip',()=>{
  const frame=encodeFleet(1,now,[car(1),car(1,{departureMs:now-900000})]);
  assert.equal(decodeFleet(frame,now).rows.length,2);
  for(let i=0;i<frame.length;i++)assert.equal(decodeFleet(frame.subarray(0,i),now),null);
  for(const bad of [undefined,null,{},new Uint8Array(frame.length+1),new Uint8Array([...frame,0])])
    assert.equal(decodeFleet(bad,now),null);
  for(const [at,value] of [[0,0],[0,3],[5,1],[5,65],[6,0],[25,151]]){
    const bad=frame.slice();
    bad[at]=value;
    assert.equal(decodeFleet(bad,now),null);
  }
  const duplicate=frame.slice();
  duplicate.copyWithin(16,6,16);
  assert.equal(decodeFleet(duplicate,now),null);
  const future=frame.slice();
  new DataView(future.buffer).setUint32(8,now+10000,true);
  assert.equal(decodeFleet(future,now),null);
});

test('check header freshness before applying even an empty snapshot',()=>{
  const frame=encodeFleet(1,now,[]);
  assert.equal(encodeFleet(0,now,[]),null);
  assert.equal(encodeFleet(1,NaN,[]),null);
  for(const time of [now-250,now,now+2000])assert.ok(decodeFleet(frame,time));
  for(const time of [now-251,now+2001,NaN,Infinity,String(now)])assert.equal(decodeFleet(frame,time),null);
});
