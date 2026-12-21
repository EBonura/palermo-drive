import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {laneSchedule,mix} from '../../src/traffic/lane-schedule.js';
import {readDeparture,departureWord,marinaBook} from '../../src/traffic/junction-state.js';
import {readSnapshot,HEAD,PART} from '../../src/online/junction-wire.js';
import {streetEvents} from '../../src/online/street-events.js';
import {streetNow} from '../../src/online/street-clock.js';

// Freeze the fixture away from a departure boundary. An extra car can
// otherwise legitimately spawn between the snapshot and the tile load.
mock.method(Date,"now",()=>1797848646778);

function road(count,ready=true,entry=()=>0,visible=null,shared=false){
  const tile={x0:500,z0:-500,done:ready,edges:[],src:{data:{sharedLanes:[]}}};
  const G={tiles:new Map([['1_-1',tile]]),NX:[],NZ:[],version:1};
  for(let i=0;i<count;i++){
    G.NX.push(570,650);G.NZ.push(-195+4*i,-195+4*i);
    tile.edges.push({a:i*2,b:i*2+1,dx:1,dz:0,w:7,len:80});
    tile.src.data.sharedLanes.push(-100-i*(shared?2:1),0,10000,0,0,shared?0:i,1000);
  }
  const s=laneSchedule(G,(id,kind,e)=>({id,route:[e],age:0}),null,null,visible,entry);
  const step=t=>s.update(606,-195,t,32,606,-195,true);
  return {s,step,load(){tile.done=true;G.version++}};
}
const point=handle=>({handle,x:606,z:-195,shown:true,lastRx:1000});
function connect(s,own,p){
  const wire=streetEvents({traffic:{streetVehicles:s.active,junction:s.junction},
    car:own,others:new Map([[p.handle,p]]),active:()=>true,handle:()=>own.handle,now:()=>1000});
  wire.enable(true);wire.sent(wire.pack(0),0,false);
  return wire;
}
function sample(count=7,r=road(count)){
  const at=Math.floor(streetNow()*.03)*100/3;
  r.step(at);
  for(const v of r.s.active.values()){
    v.parkingHold={speed:0,since:at};
    v.v=0;
  }
  const a=point(1),b=point(2),w=connect(r.s,a,b);
  const bytes=w.pack(1000).slice();
  w.sent(bytes,1000,false);
  return {r,at,a,b,w,bytes};
}
test('two to seven Marina departures fit existing spare slots without a queue wakeup',()=>{
  for(let n=2;n<=7;n++){
    const {r,bytes,at,w}=sample(n);
    assert.equal(bytes.length,8*Math.ceil((n+1)/2));
    assert.equal(bytes[0],HEAD);
    assert.equal(w.stats.junctionTx,1);
    assert.equal(w.stats.queueTx,n);
    assert.equal(w.due(4000),false);
    assert.equal(w.pack(4000,true)?.length||0,0);
    const a=readSnapshot(new DataView(bytes.buffer),0,at);
    assert.equal(a.tag,r.s.junction.book.tag);
    const ids=a.words.map(word=>readDeparture(r.s.junction.book,word,a.at,mix).id);
    assert.deepEqual(new Set(ids),new Set(r.s.active.keys()));
  }
});
test('join snapshot waits for the road tile and preserves owner stops on first placement',()=>{
  const {a,b,at,bytes,r}=sample();
  const f=road(7,false),w=connect(f.s,b,a);
  w.receive(a,bytes,1000);w.receive(a,bytes,1001);
  f.step(at+100);
  assert.equal(w.stats.junctionChecks,1);
  assert.equal(w.stats.junctionRx,0);
  f.load();f.step(at+200);
  assert.equal(w.stats.junctionRx,1);
  assert.equal(w.stats.junctionSeeds,7);
  assert.equal(f.s.junction.stats.missing,7);
  assert.equal(f.s.junction.stats.seeded,7);
  for(const v of f.s.active.values()){
    assert.ok(Math.abs(v.x-r.s.active.get(v.id).x)<=.21);
    assert.equal(v.v,0);
  }
  assert.equal(f.s.active.size,7);
});
test('handover, late tile, busy berth or bad table cannot force a placement',()=>{
  for(const mode of ['owner','old','busy','tag','truncated','wrong sender','range']){
    const {a,b,at,bytes}=sample();
    const f=road(7,false,()=>mode==='busy'?Infinity:0),w=connect(f.s,b,a);
    if(mode==='tag')bytes[1]^=8;
    if(mode==='truncated')bytes[8]=0;
    if(mode==='range')a.x+=60;
    w.receive(mode==='wrong sender'?{...a}:a,bytes,1000);
    if(mode==='owner')a.away=true;
    f.load();f.step(at+(mode==='old'?1500:100));
    if(mode==='busy')assert.equal(f.s.active.size,0);
    else assert.equal(w.stats.junctionRx,0,mode);
  }
});
test('tick wrap preserves the whole departure ID, clock and rate for a loop slot',()=>{
  const p={id:7777,slots:5,start:818000,end:926000,phase:1200,gap:6000,kind:0,legs:[{e:{}}]};
  const book=marinaBook([p],mix);
  const at=16384*100000/3,departureMs=395*6000-1200;
  for(const v of [0,.3,3,6,10,12]){
    const word=departureWord(book,{v,path:p,freeSpeed:10,departureMs,sampleTime:891100},at);
    assert.equal(word,undefined,'too old to encode');
    const k=Math.floor((at+p.phase-900000)/p.gap);
    const row=readDeparture(book,departureWord(book,{v,path:p,freeSpeed:10,departureMs:k*p.gap-p.phase,sampleTime:891100},at),at,mix);
    assert.equal(row.id,mix(Math.imul(p.id,0x9e3779b1)+k%5));
    assert.equal(row.departureMs,k*p.gap-p.phase);
    assert.equal(row.t,891125);
    assert.equal(row.rate===0,v===0);
  }
  const {bytes,at:now}=sample();
  assert.equal(bytes[8],PART);
  for(const age of [-200,1500])assert.equal(readSnapshot(new DataView(bytes.buffer),0,now+age),undefined);
});

test('matching clocks avoid corrections even under repeated observations',()=>{
  const {r,a,b,bytes,at}=sample();
  const follower=connect(r.s,b,a);
  follower.receive(a,bytes,1000);
  r.step(at+50);
  assert.equal(follower.stats.junctionRx,1);
  assert.equal(follower.stats.junctionAligned,0);
  assert.equal(follower.stats.junctionSeeds,0);
});

for(const moving of [false,true]){
  test('Marina, 32 nearby peers, one minute of '+(moving?'moving':'parked')+' poses',t=>{
    const peers=Array.from({length:32},(_,i)=>point(i+1));
    let ms=0,bytes=0,batches=0,poses=0;
    const clients=peers.map(p=>{
      const {s,step}=road(7);
      step(Math.floor(streetNow()*.03)*100/3);
      for(const v of s.active.values()){
        v.v=moving?v.freeSpeed*.5:0;
        v.parkingHold={speed:v.v,debt:1200};
      }
      const others=new Map(peers.filter(x=>x!==p).map(x=>[x.handle,x]));
      const wire=streetEvents({traffic:{streetVehicles:s.active,junction:s.junction},
        car:p,others,active:()=>true,handle:()=>p.handle,now:()=>ms});
      wire.enable(true);
      wire.sent(wire.pack(0),0,false);
      return wire;
    });
    for(ms=100;ms<=60000;ms+=100){
      for(const p of peers)p.lastRx=ms;
      for(const wire of clients){
        assert.equal(wire.due(ms),false);
        const early=!moving && ms%10000!==0;
        if(early && ms%10000!==4000 && ms%10000!==8000)continue;
        const data=wire.pack(ms,early);
        if(early){assert.ok(!data?.length);continue;}
        poses++;
        if(!data?.length)continue;
        assert.equal(wire,clients[0]);
        assert.equal(data[0],HEAD);
        assert.equal(data.length,32);
        bytes+=data.length;batches++;
        wire.sent(data,ms,false);
      }
    }
    t.diagnostic(JSON.stringify({poses,batches,bytes}));
    assert.equal(poses,32*(moving?600:6));
    assert.ok(batches>0 && batches<=(moving?80:6));
    assert.equal(clients[0].stats.queueTx,7*batches);
  });
}

test('a single outlier cannot brake a visible queue and a confirmed one expires quickly',()=>{
  const {a,b,at,bytes}=sample();
  const f=road(7),wire=connect(f.s,b,a);
  f.step(at);
  const v=[...f.s.active.values()].find(v=>v.sampleTime>=1200 && v.sampleTime<9000);
  assert.ok(v);
  v.sampleTime-=800;
  v.parkingHold={since:at,speed:0};
  v.v=v.parkingGap=0;
  wire.receive(a,bytes,1000);
  f.step(at+100/3);
  assert.equal(wire.stats.junctionAligned,0);
  assert.equal(f.s.junction.stats.waiting,1);
  assert.equal(f.s.junction.deviations.get(v).id,v.streetId);
  assert.equal(v.parkingHold.stopUntil,undefined);
  // Identical stopped cars in the next snapshot, with a new shared tick.
  const next=bytes.slice(),header=new DataView(next.buffer);
  const before=header.getUint32(1,true);
  header.setUint32(1,(before&0xf0003fff)|((before>>>14)+1&16383)<<14,true);
  wire.receive(a,next,1033);
  f.step(at+200/3);
  assert.equal(wire.stats.junctionRx,2);
  assert.equal(wire.stats.junctionAligned,1);
  assert.equal(f.s.junction.stats.aligned,1);
  assert.ok(v.parkingHold.stopUntil>at && v.parkingHold.stopUntil<=at+200/3+350);
});

test('one snapshot restores an offscreen arrival only when both ends are hidden and the new berth is free',()=>{
  for(const mode of ['clear','source visible','target visible','occupied','driver out']){
    const {a,b,at,bytes}=sample();
    let v,blocked=false;
    const f=road(7,true,()=>blocked?1:0,o=>mode==='source visible'?o===v:mode==='target visible'?o!==v:false);
    const wire=connect(f.s,b,a);
    f.step(at);
    v=[...f.s.active.values()].find(o=>o.sampleTime>=1200 && o.sampleTime<9000);
    assert.ok(v);
    const target=v.sampleTime;
    v.sampleTime-=800;
    v.x-=6.4;
    v.parkingHold={since:at,speed:0};
    v.v=v.parkingGap=0;
    v.driverOut=mode==='driver out';
    blocked=mode==='occupied';
    wire.receive(a,bytes,1000);
    f.step(at+100/3);
    const stats=f.s.junction.stats;
    assert.equal(stats.rows,7);
    assert.equal(stats.matched,6);
    assert.equal(stats.different,1);
    if(mode==='clear'){
      assert.equal(stats.offscreen,1);
      assert.equal(stats.aligned,1);
      assert.ok(Math.abs(v.sampleTime-target)<=25);
      assert.ok(!f.s.junction.deviations.has(v));
    }else{
      assert.equal(stats.aligned,0,mode);
      assert.equal(stats.offscreen,0);
      assert.equal(stats.rejected+stats.waiting,1);
      assert.equal(v.sampleTime,target-800);
    }
  }
});

test('a major split can trigger an immediate in-view response without jumping or outrunning local clearance',()=>{
  for(const gap of [0,6.25,Infinity]){
    const {a,b,at,r}=sample(),f=road(7,true,()=>0,()=>true);
    f.step(at);
    const v=[...f.s.active.values()].find(o=>o.sampleTime>=1800 && o.sampleTime<9000);
    assert.ok(v);
    // Keep the leader rolling and the follower 12 m back on the same path.
    const front=r.s.active.get(v.streetId);
    front.v=front.freeSpeed;
    const leader=connect(r.s,a,b);
    for(const other of r.s.active.values())other.queueRequested=true;
    const data=leader.pack(1000).slice();
    assert.equal(data[0],HEAD);
    const follower=connect(f.s,b,a);
    v.sampleTime-=1500;
    v.x-=12;
    v.v=8;v.parkingGap=gap;
    v.parkingHold={since:at,speed:v.v};
    const start=v.x;
    follower.receive(a,data,1000);
    f.step(at+100);
    assert.equal(f.s.junction.stats.aligned,1);
    assert.equal(f.s.junction.stats.offscreen,0);
    assert.ok(v.x>=start && v.x<=start+.83);
    if(!gap)assert.equal(v.v,0);
    else if(gap===Infinity)assert.ok(v.v>8);
    else assert.ok(v.v*v.v/12+v.v*.1<=gap+1e-6);
  }
});

test('one packet on two routes keeps the follower out until the front berth clears',()=>{
  // At the frozen clock routes 102 and 100 share the first 11 m of road.
  const {a,b,bytes,r,at}=sample(2,road(2,true,()=>0,null,true));
  const [front,rear]=[...r.s.active.values()].sort((l,r)=>r.t-l.t);
  assert.equal(front.route[0],rear.route[0]);
  assert.ok(front.t-rear.t>5 && front.t-rear.t<12);
  let blocked=true;
  const f=road(2,true,id=>blocked && id===front.id?Infinity:0,null,true);
  const w=connect(f.s,b,a);
  w.receive(a,bytes,1000);
  f.step(at+100);
  assert.equal(f.s.junction.stats.groups,1);
  assert.equal(f.s.junction.stats.deferred,1);
  assert.equal(f.s.active.size,0);
  blocked=false;
  f.step(at+200);
  assert.deepEqual([...f.s.active.keys()],[front.id,rear.id]);
  assert.equal(f.s.junction.stats.seeded,2);
});
