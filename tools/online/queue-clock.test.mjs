import {test} from 'node:test';
import assert from 'node:assert/strict';
import {laneSchedule,mix} from '../../src/traffic/lane-schedule.js';
import {streetEvents} from '../../src/online/street-events.js';
import {streetNow} from '../../src/online/street-clock.js';
import {QUEUE} from '../../src/online/queue-clock.js';

const start=Math.floor(streetNow()/20000)*20000-mix(7)%20000;
const peer={x:55,z:0,shown:true,handle:1,lastRx:1000};
const own={...peer,handle:2};
function road(visible=()=>true,entry=()=>0,gap=20000){
  const tiles=new Map([0,1].map(a=>[a,{done:true,x0:a*100,z0:0,
    edges:[{a,b:a+1,len:100,dx:1,dz:0,w:6}],
    src:{data:{sharedLanes:[-7,0,gap,20000/gap,a*1000,0,1000]}}
  }]));
  return laneSchedule({NX:[0,100,200],NZ:[0,0,0],version:1,tiles},
    (id,k,e)=>({id,route:[e],age:0}),null,null,visible,entry);
}
function client(s,a,b){
  const events=streetEvents({traffic:{streetVehicles:s.active,alignQueue:s.alignQueue,seedQueue:s.seedQueue},
    car:a,others:new Map([[b.handle,b]]),active:()=>true,handle:()=>a.handle,now:()=>1000});
  events.enable(true);
  events.sent(events.pack(0),0,false);
  return events;
}
function packet(s){
  const e=client(s,peer,own);
  const data=e.pack(1000).slice();
  assert.equal(data[0],QUEUE);
  assert.equal(data.length,8);
  e.sent(data,1000,false);
  assert.equal(e.stats.queueTx,1);
  return data;
}
const only=s=>s.active.values().next().value;
test('a missed stopped departure crosses a tile seam on admission, never through an occupied slot',()=>{
  const a=road();
  a.update(55,0,start+8500,1);
  const leader=only(a);
  leader.v=0;leader.parkingHold={since:start+8500,speed:0};
  const b=packet(a);
  assert.equal(new DataView(b.buffer).getUint32(1,true),leader.streetId);
  let busy=true;
  const follower=road(()=>true,()=>busy?5:0);
  follower.update(55,0,start+11800,0);
  assert.equal(follower.seedQueue(leader.streetId,8500,0,start+11800,0,peer),true);
  follower.update(55,0,start+11900,1);
  assert.equal(follower.active.size,0);
  busy=false;
  follower.update(55,0,start+12000,1);
  assert.equal(follower.active.size,1);
  const v=only(follower);
  assert.equal(v.streetId,leader.streetId);
  assert.equal(v.x,leader.x);
  assert.equal(v.v,0);
  v.parkingGap=Infinity;
  follower.update(55,0,start+12050,1);
  assert.equal(v.x,leader.x);
  assert.equal(v.v,0);
  follower.taken(v.streetId,start+12050);
  assert.equal(follower.seedQueue(v.streetId,8500,0,start+12100,0,peer),false);
});
test('the follower uses the full ID and only accepts the elected, nearby sender',()=>{
  const a=road(), b=road(()=>false);
  a.update(55,0,start+2000,1);b.update(55,0,start+8800,1);
  only(a).parkingHold={speed:0};only(a).v=0;
  const data=packet(a),receiver=client(b,own,peer);
  const wrong=data.slice();wrong[3]^=1;
  receiver.receive(peer,wrong,1000);
  receiver.receive({...peer},data,1000);
  receiver.receive(peer,Uint8Array.from(data,(n,i)=>i===7?255:n),1000);
  assert.equal(only(b).x,88);
  receiver.receive(peer,data,1000);
  assert.equal(only(b).x,20);
  assert.equal(receiver.stats.queueRx,1);
  assert.equal(only(b).v,0);
});
test('a rolling correction obeys local braking, skips occupied berths and never reverses in sight',()=>{
  for(const visible of [true,false]){
    const b=road(()=>visible,()=>busy?1:0);
    let busy=false;
    b.update(55,0,start+5300,1);
    const v=only(b);
    v.parkingHold={speed:8,since:start+5300};
    busy=true;
    v.parkingGap=.65;
    assert.ok(b.alignQueue(v,7300,1,start+5300,0,peer));
    assert.equal(v.x,53);
    for(let t=5320;t<=6200;t+=20){
      const x=v.x;
      b.update(55,0,start+t,1);
      assert.ok(v.x>=x && v.x<=53.651);
    }
    assert.equal(v.v,0);
    v.driverOut=true;
    assert.equal(b.alignQueue(v,7900,1,start+6200,0,peer),false);
  }
});
test('at capacity, a held car can still return to the clock behind a higher-priority departure',()=>{
  // Two departures 100 m apart. The free slot is closer to the camera
  // on the second update but already reserved by the physically held car.
  const b=road(undefined,undefined,10000);
  b.update(55,0,start+3000,1,30,0);
  const v=only(b);
  v.parkingHold={speed:10,since:start+3000};v.parkingGap=Infinity;
  assert.equal(v.x,30);
  b.update(55,0,start+3020,1,130,0);
  assert.equal(b.active.size,1);
  assert.equal(only(b),v);
  assert.equal(v.parkingHold,null);
});

test('a late join ahead of a held car coasts to alignment without jumping back or braking to a stop',()=>{
  for(const step of [10,16,33,80]){
    const follower=road(), t=start+5200;
    follower.update(55,0,t,1);
    const v=only(follower);
    assert.equal(v.x,52);
    assert.ok(!v.parkingHold);
    v.parkingGap=Infinity;
    assert.ok(follower.alignQueue(v,4500,1,t,0,peer));
    assert.equal(v.x,52);
    let previous=v.x;
    for(let dt=step;dt<=2000;dt+=step){
      follower.update(55,0,t+dt,1);
      assert.ok(v.x>previous && v.x-previous<=step*.01001);
      previous=v.x;
    }
    assert.ok(Math.abs(v.x-65)<1.4,'closed a seven metre lead, '+step+' ms steps, x='+v.x);
    assert.ok(follower.alignQueue(v,4000,0,t+2000,0,peer));
    for(let dt=step;dt<=1000;dt+=step){
      follower.update(55,0,t+2000+dt,1);
      assert.ok(v.x>previous&&v.v>=5.4,'a peer alone cannot stop a visible car');
      previous=v.x;
    }
    v.parkingGap=.12;
    follower.update(55,0,t+3000+step,1);
    assert.ok(v.x<=previous+.121,'local obstruction wins over the hint');
  }
});

test('a free timetable ignores minor jitter, a faster peer and remote pressure at a red light',()=>{
  const follower=road(), t=start+5200;
  follower.update(55,0,t,1);
  const v=only(follower);
  for(const sample of [5070,5700]){
    assert.ok(!follower.alignQueue(v,sample,1,t,0,peer));
    assert.ok(!v.parkingHold);
  }
  v.v=0;
  assert.ok(!follower.alignQueue(v,4000,1,t,0,peer));
  assert.ok(!v.parkingHold);
});

test('a stopped berth survives a locally clear road and releases on movement or timeout',()=>{
  for(const step of [16,33,80])for(const release of [true,false]){
    const b=road(()=>false),now=start+8500;
    b.update(55,0,now,1);
    const v=only(b);
    assert.ok(b.alignQueue(v,3000,0,now,0,peer));
    assert.equal(v.x,30);
    for(let ms=step;ms<4100;ms+=step){
      v.parkingGap=Infinity;
      b.update(55,0,now+ms,1);
      assert.equal(v.x,30);
      assert.equal(v.v,0);
    }
    if(release)assert.ok(b.alignQueue(v,3000,1,now+4100,0,peer));
    b.update(55,0,now+4150,1);
    assert.equal(v.x>30,release);
    b.update(55,0,now+4250,1);
    assert.ok(v.x>30 && v.x<30.2);
  }
});

test('a matching stop renewal does not override a physical block',()=>{
  const b=road(),now=start+8500;
  b.update(55,0,now,1);
  const v=only(b);
  v.parkingHold={speed:0,since:now};
  v.v=0;
  for(let ms=0;ms<=6000;ms+=50){
    if(ms%4000===0)assert.ok(b.alignQueue(v,8500,0,now+ms,0,peer));
    v.parkingGap=Infinity;
    b.update(55,0,now+ms,1);
    assert.equal(v.x,85);
  }
  assert.ok(b.alignQueue(v,8550,1,now+6000,0,peer));
  v.parkingGap=0;
  b.update(55,0,now+6050,1);
  assert.equal(v.x,85);
  v.parkingGap=Infinity;
  b.update(55,0,now+6100,1);
  assert.ok(v.x>85);
});

test('a rolling placement waits for clearance without manufacturing a stop',()=>{
  for(const clearance of [Infinity,0,.12]){
    const s=road(()=>false),t=start+5300;
    s.update(55,0,t,1);
    const v=only(s);
    assert.ok(s.alignQueue(v,4000,.9,t,0,peer));
    for(const ms of [0,33,67]){
      s.update(55,0,t+ms,1);
      assert.equal(v.x,40);
      assert.equal(v.v,9);
    }
    v.parkingGap=clearance;
    v.parkingHold.awaitingGap=false; // completed reaction on this road
    s.update(55,0,t+100,1);
    if(clearance===Infinity)assert.ok(v.v>=9 && v.x>40.29);
    else assert.ok(v.x<=40+clearance && (clearance || v.v===0));
  }
});
