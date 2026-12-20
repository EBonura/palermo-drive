import assert from 'node:assert/strict';
import {runSpeed} from '../../src/streetlife/street-walks.js';
import {readFileSync} from 'node:fs';

// Exercise the production state transitions with a tiny deterministic crowd.
const source = readFileSync(new URL('../../src/streetlife/pedestrians.js', import.meta.url), 'utf8');
function block(from,to) {
  const a=source.indexOf(from), b=source.indexOf(to,a);
  assert(a>=0 && b>a);
  return source.slice(a,b);
}
const car={x:0,z:0,vx:0,vz:20};
const hooks={streetImpact:{seq:1,x:0,z:0,speed:12}};
const create = Function('hooks','car','runSpeed', `
const who=i=>i+1;
const streetIds=[0,0], N={n:2}, X=[2.4,-2.4], Z=[4,4], Y=[0,0], VAR=[0,1], VARIANTS=[{},{}], ST=[0,0], BOLD=[.2,.8], TEMPER=[.3,.9], CALM=[], NOSY=[], PHONE=[], NONNA=[];
const WALK=0,IDLE=1,DODGE=3,WCV=5,HEALV=6,R_FLEE=1,R_LOOK=5,R_GAWK=2,R_FILM=3,R_COWER=4,R_FOLLOW=7;
const V=[],V0=[],VX=[],VZ=[],RX=[],RXX=[],RXZ=[],RXT=[],RXW=[],RXH=[],THT=[0,0],TH=[0,0],WAITT=[],TMR=[],STEER=[],ACT=[],POSEF=[],BUS=[],ROLL=[],REACT=[-1,-1];
let carSpd=20, chaos;
const addEventListener=(_,f)=>chaos=f, rand=(a,b)=>(a+b)/2, yell=()=>{}, sfx=()=>{}, walkCell=x=>x<3, FLEW='a', baseSpeed=()=>1;
const Math=Object.create(globalThis.Math); Math.random=()=>.6;
${block('  function react(i,','  // slapped or bumped')}
${block('  const stimT =',"  addEventListener('pd-horn'")}
${block('  let scrape0','  // =====')}
${block('  function canHop','  // The wheelchair gag')}
return {crashWatch,chaos,stepDodgeChecks,calmDown,ST,RX,RXX,REACT,VX,VZ,V0,X,Z};
`);
const c=create(hooks,car,runSpeed);
c.crashWatch();
assert.equal(c.RX.length,0,'ignore stale impact');
car.flying=true;car.fy=10;c.stepDodgeChecks(.1);
assert.equal(c.RX.length,0,'ignore an overhead vehicle');
car.flying=false;c.stepDodgeChecks(.1);
assert.deepEqual(c.RX,[1,5],'tourist retreats, bold witness looks');
assert.equal(c.V0[0],runSpeed(1,3.4));
c.calmDown(0);c.calmDown(1);
assert.equal(c.V0[0],1);
c.X[0]=.8;c.REACT[0]=.01;c.stepDodgeChecks(.1);
assert.equal(c.ST[0],3);assert(c.VX[0]>0 && c.VZ[0]>0,'diagonal around obstruction');
c.ST[0]=0;c.Z[0]=-5;c.stepDodgeChecks(.1);
assert.equal(c.REACT[0],-1,'second encounter possible');
const d=create(hooks,car,runSpeed);
d.chaos({detail:{kind:'wall'}});
hooks.streetImpact={x:1,z:4,speed:15,seq:2};
d.crashWatch();
assert.deepEqual(d.RX,[1,1]);assert.deepEqual(d.RXX,[1,1]);
console.log('Pedestrian near misses, evasive paths, recovery and debris reactions passed');
