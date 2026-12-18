// node tools/tests/flight-guide.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGuide, GUIDE} from '../../src/guide/route-guide.js';
import {navReady} from '../../src/guide/nav-graph.js';
import {ROUTES,TRACKS} from '../../src/events/event-routes.js';

globalThis.document = {baseURI: new URL('../../',import.meta.url).href};
let load;
globalThis.fetch = url => new Promise(resolve => {load = () => resolve(new Response(readFileSync(url)));});
const car = {x:0,z:0,vx:10,vz:0,th:0,flying:false};
const mapRoute = [];
let available = false, attempts = 0;
const graph = {
  tileLoaded:()=>true, edgeFor:()=>false,
  plan(x,z,hx,hz,t) {
    attempts++;
    return available ? {pts:[x,z,x,t[1],t[0],t[1]],cost:1} : null;
  }
};
const g = createGuide({car,mapRoute,graph:()=>graph});
const dt = 1/60;
const baked = [0,0,0,600,2000,600,2000,0];
g.path(baked);
car.flying = true;
car.z = 900;
let before = g.progressLeft();
for(let i=0;i<1500;i++) {
  car.x += 0.5;
  g.update(dt);
  const rem = g.progressLeft();
  assert.ok(before-rem > 1.5*dt);
  before = rem;
  assert.equal(g.left(2000,0),Math.hypot(2000-car.x,car.z));
  assert.equal(mapRoute.px,car.x);
  assert.equal(mapRoute.pz,car.z);
  assert.deepEqual(g.ahead(32),{x:2000,z:0});
}
assert.equal(attempts,0);
assert.equal(g.state().wrongT,0);
car.x -= 2;
assert.ok(g.progressLeft()>before);
assert.deepEqual(g.base(),baked);
g.to(950,760);
g.update(dt,{x:960,z:755});
assert.deepEqual(mapRoute[1],[960,755]);
car.flying=false;
g.update(dt);
assert.ok(g.direct());
assert.equal(attempts,1);
available=true;
car.x=810;
g.update(GUIDE.RETRY+dt);
assert.equal(g.direct(),false);
assert.deepEqual(mapRoute[0],[810,900]);
assert.deepEqual(mapRoute.at(-1),[960,755]);
assert.equal(g.state().reason,'resume');
// A projection onto the last road segment is not arrival from far away.
car.x=1300;
for(let i=0;i<400;i++) g.update(dt);
assert.ok(attempts>2);
load();
await new Promise(r=>setImmediate(r));
assert.ok(navReady());
let legs=0;
for(const options of Object.values(ROUTES)) for(const [, ,pts] of options) {
  if (!pts?.length) continue;
  car.flying=true;
  g.path(pts);
  g.update(dt);
  assert.equal(mapRoute.length,2);
  assert.deepEqual(mapRoute[1],pts.slice(-2));
  assert.equal(g.base(),pts);
  legs++;
}
assert.ok(legs>0);
for(const {pts} of Object.values(TRACKS)) {
  g.path(pts,{fixed:true});
  g.update(dt);
  assert.equal(g.route(),pts);
  assert.ok(!g.direct());
  assert.equal(g.replan('works'),false);
}
const route=ROUTES['fare:qc'][0][2];
g.path(route);
car.x=route[2]; car.z=route[3]; car.flying=false;
g.update(dt);
assert.equal(g.state().kind,'nav');
assert.ok(!g.direct());
g.off();
assert.equal(g.progressLeft(),null);
assert.equal(mapRoute.length,0);
console.log(legs,'baked legs,',Object.keys(TRACKS).length,'fixed tracks, live progress, follow, landing retries and city routing passed');
g.to(120,350,{direct:true});
for (const flying of [false,true,false]) {
  car.flying=flying;
  g.update(10);
  assert.ok(g.direct());
  assert.equal(g.replan('works'),false);
  assert.deepEqual(mapRoute[1],[120,350]);
}
g.off();
