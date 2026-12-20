import assert from 'node:assert/strict';
import {Group,Mesh,BoxGeometry,PlaneGeometry} from '../build/node_modules/three/build/three.module.js';
import {buildFootIndex,footSurfaces} from '../../src/player/landmark-foot.js';
const root=new Group();
root.userData.footSite='stair';
root.position.set(20,3,-5);
root.rotation.y=Math.PI/2;
function box(x,y,z,w,h,d) {
  const m=new Mesh(new BoxGeometry(w,h,d));
  m.position.set(x,y,z);
  root.add(m);
  return m;
}
for(let i=0;i<24;i++) box(0,.08*(i+1),.42*i,4,.16*(i+1),.42);
box(3,2,0,1,4,1);
const loose=box(-3,.5,0,1,1,1);
root.breakables=[{ranges:[{geometry:loose.geometry}]}];
const ramp=new Mesh(new PlaneGeometry(4,3));
ramp.rotation.x=-Math.PI/2+.25;
ramp.position.set(-7,1,0);
root.add(ramp);
const job=buildFootIndex(root,()=>3);
assert.equal(job.next().done,false);
let step;
do {step=job.next();} while(!step.done);
const walk=footSurfaces();
walk.active.push(step.value);
let y=3;
for(let i=0;i<24;i++){
  y=walk.floor(20+.42*i,-5,y+walk.step);
  assert.ok(Math.abs(y-(3+.16*(i+1)))<1e-5);
}
assert.ok(walk.crosses(19.77,-5,19.5,-5,3,'stair'));
assert.ok(!walk.crosses(19.77,-5,19.5,-5,3,'unrelated'));
assert.equal(walk.floor(20,-2,5),-Infinity);
assert.equal(walk.floor(20,-8,5),-Infinity);
assert.ok(Math.abs(walk.floor(20.5,2,5)-(4-.5*Math.tan(.25)))<1e-5);
const body={x:19.4,z:-8};
assert.ok(walk.resolve(body,3));
assert.ok(Math.abs(body.x-19.22)<1e-6);
body.x=19.4;
assert.ok(!walk.resolve(body,7));
walk.active.length=0;
assert.equal(walk.floor(20,-5,8),-Infinity);
console.log('24 transformed treads, pillar, separate wall, slope, fixture exclusions and unload passed');
