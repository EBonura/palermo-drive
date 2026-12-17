import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { settleBody, touchDown } from '../../src/player/vehicle-suspension.js';
import { clearsVehicle } from '../../src/walls/clearance.js';

// Same isolation as wall-clearance: exercise the driving step without loading the sea renderer.
const source = readFileSync(new URL('../../src/player/vehicle-sphere.js', import.meta.url), 'utf8');
const createSphere = Function('clearsVehicle', 'WET_GRIP',
  source.replace(/^import .*$/gm, '').replace('export function createSphere','function createSphere') + '\nreturn createSphere;')(clearsVehicle, .45);
const types = ['calessino','lapa50','cassone','autobus','camion','motorino','vespa','scooterone','tascia','sulky'];
let peak = 0;
for (const type of types) for (const hz of [30,60,120]) for (const sign of [-1,1]) {
  const car = new Proxy({x:0,z:0,th:0,vx:0,vz:24}, {get:(o,k)=>o[k]??0});
  const sphere = createSphere({car,T:{AXLE:.72,R:.74,L:2,aGrip:12,aDrift:9,lock:.55,lockV:18,tipGrip:.12,scrubDrift:.4,scrubSlip:.2,driftV:5},
    groundY:()=>10, raisedMask:()=>false,CURB:.1,hooks:{bounds:[-500,-500,500,500]},walls2d:{query(){}}});
  sphere.tune(type);
  for (let i=0; i<4*hz; i++) {
    const held=i<1.5*hz, dt=1/hz;
    car.sIn += ((held?sign:0)-car.sIn)*Math.min(1,dt*10);
    car.slip = Math.atan2(Math.sin(car.th)*car.vz-Math.cos(car.th)*car.vx,Math.sin(car.th)*car.vx+Math.cos(car.th)*car.vz);
    peak=Math.max(peak,Math.abs(car.slip));
    sphere.step(dt,{hb:held,d:held?1:Math.max(0,1-(i/hz-1.5)*4)});
    assert(Math.abs(car.slip)<1.25,type);
    assert(Math.hypot(car.vx,car.vz)<24.1);
  }
  assert(Math.abs(car.slip)<.01);
  Object.assign(sphere.state,{air:true,ramp:true,fv:6,hbPrev:true});
  sphere.reset();
  assert(!sphere.state.air&&!sphere.state.ramp&&!sphere.state.hbPrev&&!sphere.state.fv);
}
for(const tune of [{L:2},{L:6},{bike:true}]) for(const hz of [30,60,120]) {
  const car={pitch:0,roll:0,pitchV:0,rollV:0};
  for(let i=0;i<hz*2;i++){
    settleBody(car,tune,i<hz?.12:0,i<hz?-.08:0,1/hz);
    assert(Math.abs(car.roll)<.13&&Math.abs(car.pitch)<.09);
    if(i===hz-1) assert(Math.abs(car.roll-.12)<.001&&Math.abs(car.pitch+.08)<.001);
  }
  assert(Math.abs(car.roll)<.001&&Math.abs(car.pitch)<.001);
}
for(const ramp of [true,false]){
  let last=1;
  for(let i=0;i<=240;i++){
    const car={vx:1,vz:2,pitch:.3,pitchV:0,hopV:0};
    touchDown(car,i/10,false,ramp);
    assert(car.vx<=last && last-car.vx<.005 && car.vx>=.7);
    assert(car.vz===2*car.vx && car.hopV<=0 && car.hopV>=-.95);
    last=car.vx;
  }
}
console.log('60 drift/recovery scenarios, peak slip',peak,'radians; suspension and touchdown passed');
