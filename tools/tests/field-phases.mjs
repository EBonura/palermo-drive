// Run with node tools/tests/field-phases.mjs. Account for nested work once.
import assert from 'node:assert/strict';
import {createFrameProbe} from '../../src/services/frame-probe.js';

globalThis.document = new EventTarget();
let clock = 0;
Object.defineProperty(globalThis, 'performance', {value:{now:()=>clock}});
const samples = [];
const shadow = {render() { assert.equal(this,shadow); clock += 2; }};
const original = shadow.render;
const renderer = {
  info:{render:{calls:0,triangles:0},memory:{textures:3},autoReset:true},
  shadowMap:shadow, domElement:Object.assign(new EventTarget(), {width:300,height:300}),
  getContext:()=>({})
};
const probe = createFrameProbe(renderer, null, {counts:{}, probe:e=>samples.push(e)});
function run(now) {
  probe.begin(now,{},0);
  clock++; probe.physics();
  clock++; probe.phase('traffic');
  clock++; probe.phase('crowd');
  clock+=8; probe.tile('bldFull:lm',3); probe.tile('trees',2); probe.tile('physics',1); probe.world();
  clock++; probe.phase('hud');
  clock++; probe.draw();
  shadow.render(); // mirror shadows belong only to cockpit
  clock++; probe.scene();
  shadow.render();
  clock+=5;
  const start = clock;
  renderer.info.render.calls=22; renderer.info.render.triangles=300;
  probe.saveMain();
  renderer.info.render.calls=1; renderer.info.render.triangles=2;
  clock+=4; probe.post(start);
  probe.end();
}
run(0);
for(let i=120;i<2400;i+=20) run(i);
assert.equal(samples.length,1);
const e=samples[0];
const expected={physics:1,traffic:1,crowd:1,world:3,geometry:3,vegetation:2,hud:1,cockpit:3,shadow:2,draw:5,fx:4,other:1};
for(const [key,value] of Object.entries(expected)) assert.equal(e[key],value,key);
assert.equal(e.cpu,Object.values(expected).reduce((a,b)=>a+b));
assert.equal(e.calls,23); assert.equal(e.tri,302);
probe.dispose();
assert.equal(shadow.render,original);
console.log('CPU stage attribution, nested shadow costs, post-process counters and hook cleanup passed');
