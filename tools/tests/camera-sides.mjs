import assert from 'node:assert/strict';
import { facadeOffset } from '../../src/player/camera-sides.js';
const p = { x: 2561.892, z: 7581.93, y: 347.61 };
const a = Math.atan2(.13663,.95706), f = { x: Math.cos(a), z: Math.sin(a) };
const wall = Object.assign([2596.8,7583.6,2562.8,7581], { top: 364 });
const offset = (s, pos=p) => facadeOffset(s,pos,f,3.16);
const push = offset(wall);
assert.ok(push > 2 && push <= 2.25);
assert.ok(Math.abs(push-offset(Object.assign([wall[2],wall[3],wall[0],wall[1]], {top:364}))) < 1e-9);
for (const skip of [{lv:1},{h:2},{rampGate:true},{top:p.y},{top:undefined}])
  assert.equal(offset(Object.assign([...wall], skip)),0);
assert.equal(offset(Object.assign([2562.8,7581,2563.6,7569.4],{top:364})),0);
assert.equal(offset(wall,{...p,x:p.x-10}),0);
assert.equal(offset(wall,{...p,z:p.z+6}),0);
// No abrupt lateral snap at the end of a straight wall, including while reversing.
let last = 0;
for (let i=-100; i<=50; i++) {
  const current = offset(wall,{...p,x:p.x+f.x*i/10,z:p.z+f.z*i/10});
  assert.ok(Math.abs(current-last)<.07);
  last = current;
}
console.log('Via Don Pino Puglisi, wall ends, barriers and reversed winding passed',push);
// The high end of a stepped landmark must not push the lens at its low end.
const stepped = Object.assign([...wall], {top:364,crest:340,rise:0,profile:[2000,2000,100]});
assert.equal(offset(stepped),0);
stepped.profile = [2000,100,2000];
assert.equal(offset(stepped),push);
