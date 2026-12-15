// node tools/tests/litter-ground.mjs
import assert from 'node:assert/strict';
import { litterGround, tiltCard } from '../../src/environment/litter-ground.js';

let stream, calls = 0;
const t = {i:-1, j:0, data:{near:{s:5}, streets:{}}};
const sample = litterGround({onTile(fn) {stream=fn;}}, (x,z) => {
  calls++;
  // Non-planar quad. The mesh splits it between upper-right and lower-left.
  assert.ok(x===-5 || x===0);
  assert.ok(z===0 || z===5);
  return 200 + (x+5)*.5 - z*.25 + (x===0 && z===5 ? 1 : 0);
}, () => 37);
const p = {x:-4, z:1};
assert.equal(sample(p),37);
stream('full',t);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' != '+b);
for (const [x,z,y,gx,gz] of [[-4,1,200.05,.5,-.25],[-2,2,200.8,.5,-.25],[-1,4,201.4,.7,-.05]]) {
  p.x=x; p.z=z;
  near(sample(p),y);
  const m = new Float64Array(32);
  m[16]=m[21]=m[26]=1;
  tiltCard(m,16,p);
  for (const j of [16,24]) {
    near(m[j+1],gx*m[j]+gz*m[j+2]);
    near(Math.hypot(m[j],m[j+1],m[j+2]),1);
  }
  near(m[16]*m[24]+m[17]*m[25]+m[18]*m[26],0);
}
assert.equal(calls,4);
stream('drop',t);
assert.equal(sample(p),37);
assert.equal(p.patch,null);
for (const data of [{streets:{paving:[[]]}},{quays:{}},{structs:[{}]}]) {
  const urban = {...t,data:{...t.data,...data}};
  stream('full',urban);
  assert.equal(sample(p),37);
  stream('drop',urban);
}
stream('full',t);
near(sample(p),201.4);
assert.equal(calls,8);
console.log('Both hillside faces, tilt, negative tiles, grid reuse, street fallback and reload OK.');
