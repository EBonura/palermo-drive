import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadRage } from './road-rage.js';

function setup({foot=false,solid,dt=.05}={}) {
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
  const rage=createRoadRage({traffic,car,peds,solid,available:()=>available,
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
