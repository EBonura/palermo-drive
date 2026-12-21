// Exercise the real client packet builder with a fixed pose trace. An idle
// check is not a pose and must never become one just because a road is full.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streetEvents } from '../../src/online/street-events.js';
import { createUplink } from '../../src/online/uplink.js';
import { stateFrame, infoFrame, packInfo, partsFrame, rosterFrame, MAX_FRAME, MAX_PARTS } from '../../src/online/wire.js';

const QUEUE = 0x96;
function client(handle, peers, rolling = false) {
  const cars = new Map();
  for (let i = 0; i < 64; i++) {
    const streetId = 0xf0000000 + i;
    const v = rolling && i % 2 ? 7 : 0;
    cars.set(streetId, {
      streetId, inLane: true, x: (i % 8) * 4, z: (i >> 3) * 5,
      path: {kind: 1, start: 0, end: 200000, id: 42},
      sampleTime: 12000, v, freeSpeed: 8, parkingHold: {speed: v, debt: 1200},
    });
  }
  const traffic = {streetVehicles: cars};
  const others = new Map(peers.filter(p => p.handle !== handle).map(p => [p.handle, p]));
  const car = {x: 0, z: 0, th: 0, v: rolling ? 6 : 0};
  let time = 0;
  const wire = streetEvents({traffic, car, others, handle: () => handle, active: () => true, now: () => time});
  wire.enable(true);
  wire.sent(wire.pack(0), 0, false); // opt in before the measured minute
  return {
    traffic, wire, car,
    at(t) { time = t; for (const p of peers) p.lastRx = t; },
  };
}
function nearby(n) {
  return Array.from({length: n}, (_, i) => ({handle: i+1, shown: true, x: i, z: 0, lastRx: 0}));
}

for (const rolling of [false, true]) {
  test('one minute of queue corrections with 32 ' + (rolling ? 'moving' : 'parked') + ' peers', t => {
    const peers = nearby(32);
    const clients = peers.map(p => client(p.handle, peers, rolling));
    let states = 0, batches = 0, extraBytes = 0;
    for (const c of clients) {
      for (let ms = 100; ms <= 60000; ms += 100) {
        c.at(ms);
        assert.equal(c.wire.due(ms), false, 'queue requested a wakeup');
        // online.js checks for urgent repairs at 4 s even when the ordinary
        // parked interval is 10 s. Only the latter has an upload to spare.
        const early = !rolling && ms % 10000 !== 0;
        if (early && ms % 10000 !== 4000 && ms % 10000 !== 8000) continue;
        const data = c.wire.pack(ms, early);
        if (early) {
          assert.ok(!data?.length, 'a sleeping player sent a queue-only state');
          continue;
        }
        const pose = {...c.car, t: ms};
        const packet = stateFrame(pose, data);
        states++;
        if (!data?.length) continue;
        assert.ok(c === clients[0], 'only the nearby leader sends queue clocks');
        for (let i = 0; i < data.length; i += 8) assert.equal(data[i], QUEUE);
        extraBytes += packet.length - stateFrame(pose).length;
        batches++;
        c.wire.sent(data, ms, false);
      }
    }
    t.diagnostic(JSON.stringify({states, batches, extraBytes}));
    assert.equal(states, 32 * (rolling ? 600 : 6));
    assert.ok(batches > 0 && batches <= (rolling ? 80 : 6));
    assert.ok(extraBytes <= batches * 32);
  });
}

test('queues stay silent without a nearby active peer', () => {
  for (const p of [null, {x:55.1}, {away:true}, {shown:false}, {lastRx:-10000}]) {
    const peers = nearby(p ? 2 : 1);
    if (p) Object.assign(peers[1], p);
    const c = client(1, peers, true);
    assert.ok(!c.wire.pack(1000, false)?.length);
  }
});

test('a full queue never takes a slot from an impact during a pile-up', () => {
  const c = client(1, nearby(2), true);
  for (let ms = 100; ms <= 60000; ms += 100) {
    c.at(ms);
    for (let id = 1; id <= 60; id++) c.traffic.onStreetEvent(id, 'hit', 9, 2, 4, 0, 0);
    const data = c.wire.pack(ms);
    if (!data?.length) continue;
    assert.equal(data.length, 32);
    for (let i = 0; i < data.length; i += 8) assert.equal(data[i] & 15, 1);
    c.wire.sent(data, ms, false);
  }
  assert.ok(c.wire.stats.batches >= 240 && c.wire.stats.batches <= 245);
});

test('a full queue shares a packet with the usual vehicle switch and roster refresh', () => {
  const c = client(1, nearby(2), true);
  const sent = [];
  const link = createUplink({canSend: () => true, send: b => sent.push(b.slice())},
    {tx: 0, txBytes: 0, combined: 0});
  const data = c.wire.pack(1000);
  assert.equal(data.length, 32);
  link.begin();
  link.send(infoFrame(packInfo(1, 2, '1234567890123456')));
  link.send(partsFrame(Array(MAX_PARTS).fill(1)));
  link.send(stateFrame({...c.car, t: 1000}, data));
  link.send(rosterFrame(true));
  link.end();
  assert.equal(sent.length, 1);
  assert.ok(sent[0].length <= MAX_FRAME);
});

test('a first correction near the outer radius is not starved by rolling traffic nearby',()=>{
  const c=client(1, nearby(2), true);
  const vehicles=[...c.traffic.streetVehicles.values()];
  for (const v of vehicles.slice(17)) c.traffic.streetVehicles.delete(v.streetId);
  for (const v of vehicles) { v.x=3; v.z=0; v.v=6; }
  const last=vehicles[16];
  last.x=114;
  for(let ms=800;ms<=6400;ms+=800){
    c.at(ms);
    assert.equal(c.wire.due(ms),false);
    const data=c.wire.pack(ms);
    assert.ok(data.length<=32);
    c.wire.sent(data,ms,false);
  }
  assert.ok(last.queueSent>0,'sent on an ordinary state before the next parked refresh');
});

test('only the next peer can flag severe stops on already due empty poses',()=>{
  const peers=nearby(32);
  let bytes=0;
  for (const p of peers){
    const c=client(p.handle,peers);
    for(const v of c.traffic.streetVehicles.values())v.parkingHold.debt=5000;
    if(p.handle===1)continue;
    for(let t=100;t<=60000;t+=100){
      c.at(t);
      assert.equal(c.wire.due(t),false);
      assert.ok(!c.wire.pack(t,true)?.length);
      const data=c.wire.pack(t,false);
      if(!data?.length)continue;
      assert.equal(p.handle,2);
      assert.equal(data[0],0xa6);
      assert.equal(data.length,8);
      bytes+=data.length;
      c.wire.sent(data,t,false);
    }
  }
  assert.ok(bytes>0 && bytes<=120);
});

test('a stuck follower can prompt the leader to share a free-running departure',()=>{
  const peers=nearby(2), a=client(1,peers), b=client(2,peers);
  a.at(1000);b.at(1000);
  const v=b.traffic.streetVehicles.values().next().value;
  v.parkingHold.debt=3500;
  const u=a.traffic.streetVehicles.get(v.streetId);
  u.parkingHold=null;u.sampleTime+=3500;u.v=8;
  const check=b.wire.pack(1000,false);
  assert.equal(check[0],0xa6);
  a.wire.receive(peers[1],check,1000);
  assert.equal(u.queueRequested,true);
  const reply=a.wire.pack(1000,false);
  assert.equal(reply[0],QUEUE);
  assert.equal(new DataView(reply.buffer,reply.byteOffset).getUint32(1,true),v.streetId);
  assert.equal(reply[7],200);
});

function records(data){
  const view=new DataView(data.buffer,data.byteOffset,data.length);
  const result=[];
  for(let i=0;i<data.length;i+=8)result.push([data[i],view.getUint32(i+1,true)]);
  return result;
}

test('a physical queue uses the actual route clock once and never wakes an idle socket',()=>{
  const c=client(1,nearby(2));
  for(const v of c.traffic.streetVehicles.values()){v.lag=120;v.pace=.4;}
  c.at(4000);
  assert.ok(!c.wire.pack(4000,true)?.length);
  c.at(10000);
  const data=c.wire.pack(10000,false);
  const updates=records(data);
  assert.equal(new Set(updates.map(x=>x[1])).size,4);
  assert.ok(updates.every(x=>x[0]===QUEUE));
});

test('a dropped probe retries, the most delayed car goes first, and the next parked pose rotates to another hold',()=>{
  const c=client(2,nearby(2));
  const [mild,severe,aligned,invalid]=c.traffic.streetVehicles.values();
  mild.parkingHold.debt=2800;
  severe.parkingHold.debt=8000;
  aligned.parkingHold.debt=15000;
  aligned.parkingHold.stopUntil=Infinity;
  invalid.parkingHold.debt=18000;
  invalid.driverOut=true;
  for(const t of [1000,2000]){
    c.at(t);
    const b=c.wire.pack(t,false);
    assert.deepEqual(records(b),[[0xa6,severe.streetId]]);
    if(t===2000)c.wire.sent(b,t,false);
  }
  c.at(12000);
  assert.deepEqual(records(c.wire.pack(12000,false)),[[0xa6,mild.streetId]]);
});

test('a jam that outlives its timetable fragment can request a repair and receive it past the ordinary send radius',()=>{
  const peers=nearby(2),leader=client(1,peers),follower=client(2,peers);
  const car=follower.traffic.streetVehicles.values().next().value;
  const upstream=leader.traffic.streetVehicles.get(car.streetId);
  car.x=112;car.parkingGap=0;car.parkingHold={speed:0,since:Date.now()-5000};
  upstream.x=120;upstream.parkingHold=null;upstream.sampleTime+=5000;upstream.v=7;
  leader.at(1000);follower.at(1000);
  const probe=follower.wire.pack(1000,false);
  assert.deepEqual(records(probe),[[0xa6,car.streetId]]);
  leader.wire.receive(peers[1],probe,1000);
  assert.deepEqual(records(leader.wire.pack(1000,false))[0],[QUEUE,car.streetId]);
});

for(const moving of [false,true]){
  test('32 nearby players with severe holds keep the pose count and byte budget '+(moving?'moving':'parked'),t=>{
    const peers=nearby(32),clients=peers.map(p=>client(p.handle,peers,moving));
    for(const c of clients)for(const v of c.traffic.streetVehicles.values()){
      v.parkingHold.debt=6000;
      v.parkingGap=0;
      // A bounded lag may still be present from before the physical stop.
      v.lag=190;
      v.pace=.3;
    }
    let poses=0,requests=0,answers=0;
    for(let ms=100;ms<=60000;ms+=100){
      const early=!moving && ms%10000!==0;
      if(early && ms%10000!==4000 && ms%10000!==8000)continue;
      for(let j=0;j<clients.length;j++){
        const c=clients[j];
        c.at(ms);
        assert.equal(c.wire.due(ms),false);
        const events=c.wire.pack(ms,early);
        if(early){assert.ok(!events?.length);continue;}
        poses++;
        if(!events?.length)continue;
        assert.ok(events.length<=32);
        assert.ok(j<=1);
        for(const [kind] of records(events))assert.equal(kind,j===0?QUEUE:0xa6);
        if(j===0)answers+=events.length;
        else{
          requests+=events.length;
          clients[0].wire.receive(peers[j],events,ms);
        }
        c.wire.sent(events,ms,false);
      }
    }
    t.diagnostic(JSON.stringify({poses,requests,answers}));
    assert.equal(poses,32*(moving?600:6));
    assert.ok(requests>0&&requests<=(moving?120:48));
    assert.ok(answers>0&&answers<=(moving?2400:192));
  });
}

test('a creeping car advertises zero as soon as it stops and a restart beats rolling backlog',()=>{
  const c=client(1,nearby(2));
  for(const v of c.traffic.streetVehicles.values())v.v=7;
  const car=c.traffic.streetVehicles.values().next().value;
  for(const [t,speed,byte] of [[1000,.2,5],[1800,0,0],[11800,7,175]]){
    car.v=speed;
    if(t>1000)car.x=114;
    c.at(t);
    const data=c.wire.pack(t,false);
    assert.deepEqual(records(data)[0],[QUEUE,car.streetId]);
    assert.equal(data[7],byte);
    c.wire.sent(data,t,false);
  }
});

test('a new stop gets a slot even at the outer edge on a parked refresh',()=>{
  const c=client(1,nearby(2));
  for(const v of c.traffic.streetVehicles.values())v.v=7;
  c.at(1000);
  c.wire.sent(c.wire.pack(1000,false),1000,false);
  const car=[...c.traffic.streetVehicles.values()].at(-1);
  assert.equal(car.queueSent,undefined);
  car.v=0;car.x=114;car.z=0;
  c.at(11000);
  assert.deepEqual(records(c.wire.pack(11000,false))[0],[QUEUE,car.streetId]);
});

test('a follower still a block behind after restarting uses only the ordinary probe slot',()=>{
  const c=client(2,nearby(2));
  const [car,minor]=c.traffic.streetVehicles.values();
  car.v=6;car.parkingHold.debt=5600;
  minor.v=1;minor.freeSpeed=1;minor.parkingHold.debt=5000;
  c.at(1000);
  assert.ok(!c.wire.pack(1000,true)?.length);
  const data=c.wire.pack(1000,false);
  assert.deepEqual(records(data),[[0xa6,car.streetId]]);
  c.wire.sent(data,1000,false);
  c.at(5000);
  assert.ok(!c.wire.pack(5000,false)?.length);
});

test('a stopped car next to the player is renewed before a distant stop on a parked refresh',()=>{
  const c=client(1,nearby(2));
  const [close,...others]=c.traffic.streetVehicles.values();
  close.x=3;
  for(const v of others)v.parkingHold=null;
  c.at(1000);
  c.wire.sent(c.wire.pack(1000,false),1000,false);
  for(const v of others){v.x=90;v.parkingHold={speed:0};}
  c.at(11000);
  const data=c.wire.pack(11000,false);
  assert.ok(records(data).some(([,id])=>id===close.streetId));
  assert.equal(data.length,32);
});

test('a parked leader stays elected past the moving timeout, then hands over without a new upload',()=>{
  const peers=nearby(3),c=client(2,peers);
  peers[0].parked=true;
  c.at(10000);
  peers[0].lastRx=0;
  assert.ok(!c.wire.pack(10000,false)?.length);
  c.at(17000);
  peers[0].lastRx=0;
  assert.equal(c.wire.due(17000),false);
  assert.ok(!c.wire.pack(17000,true)?.length);
  assert.equal(c.wire.pack(17000,false)[0],QUEUE);
});

test('a contradictory stop or release gets a readback even before the route clocks diverge',()=>{
  for(const [here,there,flag] of [[0,7,1],[7,0,2],[.5,0,0],[0,0,1],[7,7,2]]){
    const peers=nearby(3),leader=client(1,peers),follower=client(2,peers);
    leader.at(1000);follower.at(1000);
    const car=follower.traffic.streetVehicles.values().next().value;
    const source=leader.traffic.streetVehicles.get(car.streetId);
    car.v=here;source.v=there;
    car.parkingHold.debt=4000;
    const data=follower.wire.pack(1000,false);
    assert.equal(data.length,8);
    assert.equal(data[7],flag);
    leader.wire.receive(peers[2],data,1000);
    assert.ok(!source.queueRequested);
    leader.wire.receive(peers[1],data,1000);
    assert.equal(!!source.queueRequested,!!flag && here!==there);
    assert.equal(source.v,there);
    assert.equal(source.sampleTime,car.sampleTime);
    assert.equal(leader.wire.due(1000),false);
  }
});
