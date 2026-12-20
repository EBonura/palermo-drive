import assert from 'node:assert/strict';
import { clearsOnFoot, setCrest, setLandmarkCrest } from '../../src/walls/clearance.js';
import { footTakeoff, FOOT_GRAVITY, NORMAL_JUMP } from '../../src/player/foot-jump.js';

function launch(segs, x=0, z=-.28, theta=0, speed=4, floor=20) {
  const walls = {query(x0,z0,x1,z1,visit) {
    assert.ok(Math.hypot(x1-x0,z1-z0) <= 6.001);
    for (const s of segs) visit(s);
  }};
  return footTakeoff(walls,x,z,floor,theta,speed);
}
const wall = (h,z=0) => {
  const s = [-2,z,2,z];
  setCrest(s,20+h,20+h);
  return s;
};
assert.equal(launch([]),NORMAL_JUMP);
assert.equal(launch([wall(.5)]),NORMAL_JUMP);
assert.equal(launch([wall(1.61)]),NORMAL_JUMP);
assert.equal(launch([wall(2),wall(1.4,.4)]),NORMAL_JUMP);
assert.equal(launch([wall(1.4,.4),wall(2)]),NORMAL_JUMP);
assert.equal(launch([wall(1.4)],0,.3),NORMAL_JUMP);
assert.equal(launch([wall(1.4)],4),NORMAL_JUMP);
assert.equal(launch([wall(1.4)],0,-.3,Math.PI/2),NORMAL_JUMP);
assert.equal(launch([wall(1.4)],0,-4),NORMAL_JUMP);
assert.ok(launch([wall(1.4)],0,-4,0,10)>NORMAL_JUMP);
assert.ok(launch([wall(1.4)],0,.28,0,-2)>NORMAL_JUMP);
assert.ok(launch([wall(1.4)],0,-.28,0,0)>NORMAL_JUMP);
assert.ok(launch([wall(1.4)],0,-.28,Math.PI/4)>NORMAL_JUMP);
assert.equal(launch([Object.assign(wall(1.4),{lv:30})]),NORMAL_JUMP);
assert.equal(launch([wall(1.4)],0,-.28,0,4,19),NORMAL_JUMP);
assert.ok(launch([Object.assign([-2,0,2,0],{h:1.2})])>NORMAL_JUMP);
assert.equal(launch([[-2,0,2,0]]),NORMAL_JUMP);
const decorated = [-2,0,2,0];
setCrest(decorated,21.1,21.5,{span:.1,a:22,b:22});
assert.equal(launch([decorated],-1.9),NORMAL_JUMP);
assert.ok(launch([decorated],1)>launch([decorated],-1));
const landmark = [-2,0,2,0];
setLandmarkCrest(landmark,[350,120,350],20,20);
assert.ok(launch([landmark],-1)>NORMAL_JUMP);
assert.equal(launch([landmark],1),NORMAL_JUMP);

// Start at rest, already touching the wall. Horizontal acceleration restarts
// only after both soles clear it. Check the entire 56 cm crossing window.
for (const h of [1,1.1,1.3,1.4,1.5,1.6]) for (const speed of [4,6,10]) {
  const s = wall(h), dt = 1/120;
  let v = launch([s],0,-.28,0,speed), y = 0, z = -.28, vz = 0;
  for (let i=0;i<150;i++) {
    y = Math.max(0,y+v*dt); v -= FOOT_GRAVITY*dt;
    vz += (speed-vz)*(1-Math.exp(-12*dt));
    if (z<.28 && !clearsOnFoot(s,0,0,20,y)) {
      assert.equal(z,-.28);
      vz=0;
    }
    z+=vz*dt;
  }
  assert.ok(z>.28 && y===0);
}
console.log('Vault approach, slopes, tall posts, crest profiles and 18 crossings passed');
