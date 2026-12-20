import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadRage } from './road-rage.js';
import { CREW,seatPeople } from '../vehicles/cabin-people.js';

const seats=[[-.4,.5,.5],[.4,.5,.5],[-.4,.5,-.6],[.4,.5,-.6]];
const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function setup({id=14,crew=CREW.anyone,cabin=seats,driverClear=()=>true}={}) {
  const car={x:0,z:0,onFoot:false}, traffic={vehicles:[]};
  const actors=new Map(), fights=[], shouts=[], pulls=[];
  const v={id,x:0,z:0,h:0,ty:{model:'panda',W:1.7,L:4}};
  let serial=0;
  const peds={
    driverVariant:(who,law)=>law?99:who%23,
    spawnScripted(variant,x,z){actors.set(++serial,{v:variant,x,z});return serial;},
    remove:id=>actors.delete(id), puppet:id=>actors.get(id),
    walkTo(id,x,z,speed){Object.assign(actors.get(id),{x,z,speed});}, face(){}
  };
  const rage=createRoadRage({traffic,car,peds,driverClear,stolenId:()=>7,
    pullOver(actor){pulls.push(actor);return car.onFoot=true;},
    available:()=>true, challenge(id){fights.push(actors.get(id));return true;},
    say(a,line){shouts.push(line);}
  });
  const aboard=[];
  seatPeople({occupant(who,x,y,z,h,fade,law){aboard.push([who,peds.driverVariant(who,law)]);}},cabin,id,matrix,0,0,1,crew);
  const scenes=traffic.driverScenes;
  const take=(peer,dx=0)=>scenes.taken({...v,x:dx},peer,{seats:cabin,crew});
  const advance=(seconds,hz=30)=>{for(let i=0;i<seconds*hz;i++)rage.update(1/hz);};
  return {advance,car,actors,scenes,take,aboard,pulls,fights,shouts};
}

test('car, van, taxi and patrol theft releases exactly the people behind the glass',()=>{
  for (const cabin of [seats,seats.slice(0,2)]) for (const crew of Object.values(CREW)) for (let id=0;id<128;id++) {
    const t=setup({id,crew,cabin});
    t.take();
    const actors=[...t.actors.values()];
    assert.deepEqual(actors.map(a=>[a.appearanceId,a.v]),t.aboard);
    if (crew===CREW.law) assert.equal(actors.length,2);
    if (crew===CREW.driver) assert.equal(actors.length,1);
    for (const a of actors) for (const b of actors) if (a!==b) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.6);
  }
});
for (const hz of [12,30,60]) {
  test('all three occupants run after a moving thief, one challenge when stopped at '+hz+' Hz',()=>{
    const t=setup();
    t.take();assert.equal(t.actors.size,3);
    t.advance(1,hz);assert.equal(t.shouts.length,1);
    for (const a of t.actors.values()) assert.ok(a.cursing);
    t.car.z=12;t.car.vz=6;t.advance(2,hz);
    for(const a of t.actors.values())assert.ok(a.speed>5 && a.z>2);
    assert.equal(t.pulls.length,0);
    t.car.vz=0;t.advance(5,hz);
    assert.equal(t.pulls.length,1);
    assert.deepEqual(t.fights,t.pulls);
    assert.equal(t.scenes.displaced.size,2);
    for(const s of t.scenes.displaced)assert.ok(s.done && s.actor!==t.fights[0]);
  });
}
test('blocked sides use different clear bumper exits',()=>{
  const t=setup({driverClear:(x,z)=>Math.abs(z)>2.2});
  t.take();assert.equal(t.actors.size,3);
  for(const a of t.actors.values())assert.ok(Math.abs(a.z)>2.2);
});
test('spectators reproduce the full chase without pulling out the peer, then release the ring fighter',()=>{
  const t=setup(),p={x:0,z:8,shown:true,parked:true};
  t.take(p);t.advance(5);
  assert.deepEqual([...t.actors.values()].map(a=>[a.appearanceId,a.v]),t.aboard);
  for(const a of t.actors.values())assert.ok(a.z>2);
  assert.equal(t.pulls.length+t.fights.length,0);
  p.fight=1;t.advance(.5);
  assert.equal(t.actors.size,2);
  t.scenes.leave(p);assert.equal(t.actors.size,0);
});
test('repeated nearby thefts never evict the local group or exceed six puppets',()=>{
  const t=setup();t.take();
  for(let i=1;i<=6;i++) {
    t.take({x:i*5,z:8,shown:true},i*5);
    assert.equal(t.actors.size,6);
    assert.equal(t.scenes.displaced.size,6);
  }
  t.scenes.reset();
  assert.equal(t.actors.size,3);
  for(const s of t.scenes.displaced)assert.equal(s.target,t.car);
});
