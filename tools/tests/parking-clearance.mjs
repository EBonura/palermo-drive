import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blocksThroughRoad } from '../../src/props/parking-clearance.js';

// Use the actual bend and side street at Acquasanta. Test the clearance
// against every tile segment, independent of the renderer's spatial grid.
const tile = JSON.parse(readFileSync(new URL('../../world/tiles/1_-7.json', import.meta.url)));
const roads = tile.roads.filter(r => ['secondary','residential'].includes(r.k));
const van = [[0,1.3,.95], [0,0,.95], [0,-1.3,.95]];
const punto = [[0,1.2,.9], [0,-1.2,.9]];
function lookup(roads) {
  return (x,z,dist,accept) => roads.some(r => {
    if (!accept(r)) return false;
    for (let i=2; i<r.p.length; i+=2) {
      const dx=r.p[i]-r.p[i-2], dz=r.p[i+1]-r.p[i-1];
      const px=x-r.p[i-2], pz=z-r.p[i-1];
      const t=Math.min(1,Math.max(0,(px*dx+pz*dz)/(dx*dx+dz*dz)));
      if (Math.hypot(px-t*dx,pz-t*dz)<dist) return true;
    }
    return false;
  });
}
const near = lookup(roads);
for (const [x,z,h,circles] of [
  [593.438,-3163.749,2.011,punto],
  [590.633,-3154.330,-.355,van],
  [588.512,-3149.546,-.417,van],
]) assert.ok(blocksThroughRoad(x,z,Math.sin(h),Math.cos(h),circles,near));
assert.equal(blocksThroughRoad(598.27,-3158.62,Math.sin(2.91),Math.cos(2.91),punto,near),false);

const test = (opt,x,hx,hz) => blocksThroughRoad(x,0,hx,hz,van,lookup([{p:[0,-20,0,20],w:6,...opt}]));
assert.equal(test({},1.8,0,1),false,'parallel with enough space');
assert.equal(test({},2.9,1,0),true,'van nose reaches the lane');
assert.equal(test({},2.9,-1,0),true,'van tail reaches the lane');
assert.equal(test({br:true},0,0,1),false,'road runs overhead');
assert.equal(test({tn:true},0,0,1),false,'road runs underneath');
assert.equal(test({w:5},1.3,0,1),false,'single off-centre lane');
console.log('Acquasanta centreline clearances and six artificial parking cases passed');
