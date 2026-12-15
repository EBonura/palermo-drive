// node tools/tests/ground-guide.mjs
// Optionally compare every visible instance with a previous module:
// git show HEAD~:src/guide/ground-guide.js > /tmp/prior-guide.mjs
// node tools/tests/ground-guide.mjs /tmp/prior-guide.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { ROUTES } from '../../src/events/event-routes.js';

const url = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({resolve(s, c, next) { return s === 'three' ? { url, shortCircuit: true } : next(s, c); }});
const { createGroundGuide } = await import('../../src/guide/ground-guide.js');
const route = [], priority = [], car = {x: 0, z: 0, onFoot: false};
const routes = [[priority, '#ffffff'], [route, '#ff0000']];
const env = {scene: {add() {}}, car, routes, groundY: (x,z) => x/20 - z/12};
const guide = createGroundGuide(env);
const prior = process.argv[2] && (await import(process.argv[2])).createGroundGuide(env);
function frame() {
  guide.update(1/60);
  const m = guide.mesh;
  if (prior) {
    prior.update(1/60);
    assert.equal(m.count, prior.mesh.count);
    assert.deepEqual(m.material.uniforms.uCol.value, prior.mesh.material.uniforms.uCol.value);
    assert.deepEqual(m.instanceMatrix.array.subarray(0, m.count*16), prior.mesh.instanceMatrix.array.subarray(0, m.count*16));
    for (const k of ['aK', 'aFade']) {
      assert.deepEqual(m.geometry.attributes[k].array.subarray(0, m.count), prior.mesh.geometry.attributes[k].array.subarray(0, m.count));
    }
  }
  return m;
}
assert.equal(frame().count, 0);
route.push([0,0], [0,0], [12,0], [12,150]);
assert.equal(frame().count, 14);
assert.equal(guide.mesh.material.uniforms.uCol.value.getHex(), 0xff0000);
const center = i => [guide.mesh.instanceMatrix.array[i*16+12], guide.mesh.instanceMatrix.array[i*16+14]];
assert.deepEqual(center(1), [12,0]);
assert.deepEqual(center(2), [12,6]);
route[2][0] = 24;
frame();
assert.deepEqual(center(2), [18,0]);
priority.push([0,0], [0,150]);
frame();
assert.deepEqual(center(2), [0,18]);
assert.equal(guide.mesh.material.uniforms.uCol.value.getHex(), 0xffffff);
priority.length = 0;
car.onFoot = true;
Object.assign(route, {i0: 2, px: 0, pz: 0});
car.z = -10;
frame();
assert.deepEqual(center(0), [0,Math.fround(-7.4)]);
car.z = 0;
frame();
assert.deepEqual(center(0), [Math.fround(2.6),0]);

// Exercise buffer growth, in-place route replacements and late progress.
const paths = Object.values(ROUTES).flat().map(r => r[2]).filter(p => p?.length > 20).sort((a,b) => b.length-a.length);
assert.ok(paths.length);
for (const path of paths.slice(0, 20)) {
  route.length = 0;
  for (let i = 0; i < path.length; i += 2) route.push([path[i], path[i+1]]);
  for (const fraction of [0, .5, .93, 1]) {
    route.i0 = Math.max(1, Math.floor((route.length-1)*fraction));
    const a = route[route.i0-1], b = route[route.i0];
    car.x = route.px = (a[0]+b[0])/2;
    car.z = route.pz = (a[1]+b[1])/2;
    car.onFoot = false; frame();
    car.onFoot = true; frame();
    car.z += 8; frame();
  }
}
// Long prefix near the end of a trip. One pass may measure every
// segment plus the projection from the car, never once per chevron.
route.length = 0;
for (let i = 0; i < 301; i++) route.push([i*5,0]);
Object.assign(route, {i0: 241, px: 1200, pz: 0});
Object.assign(car, {onFoot: false, x: 1200, z: 0});
assert.equal(frame().count, 14);
const hypot = Math.hypot;
let calls = 0;
try {
  Math.hypot = (...args) => { calls++; return hypot(...args); };
  guide.update(1/60);
} finally {
  Math.hypot = hypot;
}
assert.ok(calls <= route.length, 'Repeated segment measurement');
console.log('Ground guide projection, turns, walking and reroutes passed');

if (prior && process.argv.includes('--bench')) {
  // Same path and ground samples. Exercise late driving progress (many
  // passed segments), early walking (long tail), and a short city leg.
  const update = (g, n) => {
    const t = performance.now();
    for (let i = 0; i < n; i++) g.update(1/60);
    return performance.now()-t;
  };
  for (const [foot, fraction, path] of [[false,.8,paths[0]], [true,.1,paths[0]], [false,.5,paths.at(-1)]]) {
    route.length = 0;
    for (let i = 0; i < path.length; i += 2) route.push([path[i], path[i+1]]);
    route.i0 = Math.floor(route.length*fraction);
    car.onFoot = foot;
    car.x = route.px = route[route.i0-1][0];
    car.z = route.pz = route[route.i0-1][1];
    frame();
    const samples = [[],[]];
    for (let i = 0; i < 13; i++) {
      for (const k of [i%2, 1-i%2]) {
        const ms = update(k ? guide : prior, 500);
        if (i >= 2) samples[k].push(ms);
      }
    }
    console.log({foot, points: route.length, fraction, medianMsPer500: samples.map(a=>a.sort((x,y)=>x-y)[5])});
  }
}
