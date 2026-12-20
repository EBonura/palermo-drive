import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadRage } from './road-rage.js';

function setup({foot=false,solid,driverClear,inChallenge,stolenId,pullOver,dt=.05}={}) {
  const v={id:42,x:0,z:0,h:0,ty:{model:'panda',L:4,W:1.7},playerBlocked:true};
  const car={x:0,z:3,onFoot:foot};
  const traffic={vehicles:[v]};
  let actor, available=true;
  const calls=[], shouts=[];
  const peds={
    walkAt:()=>2, driverVariant:i=>i%23,
    spawnScripted(variant,x,z){ actor={v:variant,x,z}; return 1; },
    puppet:()=>actor, face(){}, remove(){actor=null;},
    walkTo(id,x,z) { Object.assign(actor,{x,z,state:'stand'}); }
  };
  const rage=createRoadRage({traffic,car,peds,solid,driverClear,inChallenge,stolenId,pullOver,available:()=>available,
    say:(c,msg)=>shouts.push(msg),
    challenge(id,variant,hit) { available=false; calls.push({id,variant,hit}); return true; }});
  const advance=seconds=>{for(let t=0;t<seconds;t+=dt)rage.update(dt);};
  return {rage,v,car,traffic,advance,calls,shouts,actor:()=>actor,interrupt:()=>{available=false;}};
}

for (const hz of [12,30,60]) {
  test('clear the lane and the driver goes back without starting a fight at '+hz+' Hz',()=>{
    const t=setup({dt:1/hz});
    t.advance(.5); t.rage.horn(); t.advance(3);
    assert.ok(t.v.driverOut && t.shouts.length);
    t.v.playerBlocked=false;
    t.advance(1.5);
    assert.equal(t.actor(),null);
    assert.equal(t.v.driverOut,false);
    assert.equal(t.calls.length,0);
  });
  test('challenge on foot hands the existing actor over only once at '+hz+' Hz',()=>{
    const t=setup({dt:1/hz,foot:true});
    t.advance(12);
    assert.deepEqual(t.calls,[{id:1,variant:t.actor().v,hit:false}]);
    assert.equal(t.rage.inspect().phase,'challenge');
    assert.equal(t.shouts.length,2);
    assert.equal(t.actor().appearanceId,Math.imul(43,0x9e3779b1)>>>3);
    t.traffic.vehicles.length=0;
    t.advance(.2);
    assert.ok(t.actor());
    assert.ok(!t.v.driverOut);
  });
}
test('no forced exit or fight in the car, retaliation on foot can start it early',()=>{
  const t=setup();
  t.advance(6);
  assert.equal(t.rage.strike(),undefined);
  assert.deepEqual(t.calls,[]);
  t.car.onFoot=true;
  assert.equal(t.rage.strike(),t.actor());
  t.rage.strike();
  assert.equal(t.calls.length,1);
  assert.equal(t.calls[0].hit,true);
});
test('avoid occupied doors and cleanly release on mission start or despawn',()=>{
  const blocked=setup({solid:()=>true});
  blocked.advance(8);
  assert.ok(!blocked.v.driverOut && !blocked.actor());
  for(const reason of ['mission','despawn','impact']){
    const t=setup({solid:x=>x<0});
    t.advance(6);
    assert.ok(t.actor().x>0);
    if(reason==='mission') t.interrupt();
    if(reason==='despawn') t.traffic.vehicles.pop();
    if(reason==='impact') t.v.fly=true;
    t.advance(.2);
    assert.ok(!t.v.driverOut && !t.actor());
  }
});
test('police, vendors and public transport never abandon their jobs',()=>{
  const t=setup();
  t.traffic.vehicles=[{...t.v,cop:{}},{...t.v,vendorId:0},{...t.v,ty:{model:'bus'}}];
  t.advance(20);
  assert.equal(t.rage.inspect(),null);
});

test('two blockers share one driver, a spectator cannot trigger combat and a leave releases the car',()=>{
  const t=setup({foot:true}), {v,traffic}=t;
  Object.assign(v,{street:true,streetId:8,inLane:true});
  traffic.streetVehicles=new Map([[8,v]]);
  traffic.alignDriver=()=>true;
  const {receive,watching,leave}=traffic.driverScenes;
  const p={handle:2,x:0,z:3,shown:true},q={...p,handle:3};
  assert.ok(receive(q,8,0,1,5));
  assert.ok(receive(p,8,0,2,5));
  assert.equal(receive(q,8,0,3,5),false);
  assert.ok(receive(p,8,0,2,5));
  assert.equal(t.shouts.length,1);
  assert.equal(watching.size,1);
  assert.equal(t.rage.strike(),undefined);
  t.advance(3);
  assert.equal(t.calls.length,0);
  assert.ok(v.driverOut);
  leave(q);
  assert.ok(v.driverOut);
  leave(p);
  assert.equal(v.driverOut,false);
  assert.equal(t.actor(),null);
  assert.equal(watching.size,0);
});

test('a slap on a stopped car gets a response even off the pavement and the seat stays empty during battle',()=>{
  let fighting=true;
  const t=setup({foot:true,driverClear:()=>true,inChallenge:()=>fighting});
  t.v.playerBlocked=false;
  t.traffic.driverScenes.provoke(t.v);
  t.advance(.1);
  assert.equal(t.v.driverOut,true);
  t.advance(35);
  assert.equal(t.calls.length,1);
  assert.equal(t.v.driverOut,true);
  fighting=false;
  t.advance(.2);
  assert.equal(t.v.driverOut,false);
});

test('a slap cannot send a driver through a wall, or out of a moving car',()=>{
  for (const v of [0,12]) {
    const t=setup({foot:true,driverClear:()=>v!==0});
    t.v.playerBlocked=false;
    t.v.v=v;
    t.traffic.driverScenes.provoke(t.v);
    t.advance(3);
    assert.ok(!t.v.driverOut);
    assert.equal(t.actor(),undefined);
  }
});

test('a stolen car leaves its own driver angry and running before giving up',()=>{
  const t=setup(), scenes=t.traffic.driverScenes;
  scenes.taken(t.v);
  t.v.dead=true;t.traffic.vehicles.length=0;
  const [s]=scenes.displaced;
  t.advance(.15);
  assert.ok(s.actor.lift>0);
  t.advance(.5);
  assert.equal(t.shouts.length,1);
  assert.equal(s.actor.appearanceId,Math.imul(43,0x9e3779b1)>>>3);
  const start=s.actor.z;
  t.car.z=12;t.advance(2);
  assert.ok(s.actor.z>start);
  assert.equal(s.actor.lift,0);
  t.advance(7);
  assert.ok(s.done);
  t.car.z=130;t.advance(.1);
  assert.equal(scenes.displaced.size,0);
  assert.equal(t.actor(),null);
});

test('already outside, the angry driver continues without a duplicate',()=>{
  const t=setup({foot:true});
  t.traffic.driverScenes.provoke(t.v);
  t.advance(.2);
  const a=t.actor();
  assert.ok(a);
  t.traffic.driverScenes.taken(t.v);
  t.v.dead=true;t.advance(.1);
  assert.equal(t.actor(),a);
  assert.equal(t.rage.inspect(),null);
  assert.ok(a.cursing);
});

test('empty seats and remote departure do not leave ghost drivers',()=>{
  const t=setup(),scenes=t.traffic.driverScenes;
  for(const flag of ['driverOut','down','noRider','stranded']) scenes.taken({...t.v,[flag]:true});
  assert.equal(scenes.displaced.size,0);
  const peer={x:1,z:1,shown:true};
  scenes.taken(t.v,peer);t.advance(.9);
  assert.equal(scenes.displaced.size,1);
  scenes.leave(peer);
  assert.equal(scenes.displaced.size,0);
  assert.equal(t.actor(),null);
});

for (const hz of [12,30,60]) test('owner knocks before one same-person handoff at '+hz+' Hz',()=>{
  let pulls=0;
  const t=setup({dt:1/hz,stolenId:()=>77,pullOver(){pulls++; return t.car.onFoot=true;}});
  const scenes=t.traffic.driverScenes;
  t.car.z=0;
  scenes.taken(t.v); t.v.dead=true;
  const [s]=scenes.displaced;
  t.advance(2.2);
  assert.ok(s.contact>0 && !t.car.onFoot);
  assert.match(t.shouts.at(-1),/Scinni/);
  t.advance(3);
  assert.equal(pulls,1);
  assert.deepEqual(t.calls,[{id:s.id,variant:s.actor.v,hit:false}]);
  assert.equal(scenes.displaced.size,0);
  assert.equal(t.actor(),s.actor);
});

for(const escape of ['drive','swap','mission','blocked','remote']) test('theft contact guard for '+escape,()=>{
  let id=1,pulls=0;
  const t=setup({stolenId:()=>id,pullOver(){pulls++;return false;}});
  t.car.z=0;
  const target=escape==='remote'?{x:0,z:0,h:0,shown:true}:t.car;
  t.traffic.driverScenes.taken(t.v,target); t.v.dead=true;
  t.advance(2.1);
  if(escape==='drive')t.car.vx=8;
  if(escape==='swap')id++;
  if(escape==='mission')t.interrupt();
  t.advance(7);
  assert.equal(pulls,escape==='blocked'?1:0);
  assert.equal(t.calls.length,0);
  assert.equal(t.car.onFoot,false);
});
