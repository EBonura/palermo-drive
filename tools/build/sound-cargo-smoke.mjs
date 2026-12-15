// tools/release/withbrowser.sh node tools/build/sound-cargo-smoke.mjs
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const setup = (await import('/src/jobs/job-sound.js')).default;
    const { DANCEHALL } = await import('/src/streetlife/dancehall.js');
    let delivered, paid = 0;
    DANCEHALL.api = { dest: { x: 4, z: 2006 }, coming() {}, crowd: () => 300,
      waiting() {}, deliver: quality => { delivered = quality; } };
    const scene = new T.Scene(), car = { x: 4, z: 6, th: 0, lift: .4 };
    const X = { scene, car, slots: [], kinds: {}, director: { add() {} }, params: new URLSearchParams(),
      T: (_, en) => en, groundAt: () => 1, hud: { set() {}, toast() {}, burst() {}, result() {} }, setPhase() {}, calls: { hideBeacon() {} },
      speed: () => 0, eur: String, addFare: value => { paid += value; }, aim() {}, addMarker() {},
      destBeacon: { show() {}, set() {} }, guide: { off() {}, to() {}, left: () => 0 } };
    setup(X);
    const job = X.kinds.sound;
    job.start(X.slots[0]);
    const mesh = scene.children[0], hidden = !mesh.visible;
    job.update(.2);
    const loading = mesh.visible && mesh.scale.x > 0 && mesh.scale.x < 1 && mesh.position.distanceTo(new T.Vector3(4, 2.02, 4.75)) < .0001;
    car.th = Math.PI / 2;
    job.update(.3);
    const loaded = mesh.scale.x === 1 && mesh.rotation.y === car.th && mesh.position.distanceTo(new T.Vector3(2.75, 2.02, 6)) < .0001;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    const renderer = new T.WebGLRenderer(), camera = new T.PerspectiveCamera(50, 1, .1, 30);
    camera.position.set(-1, 3, 6); camera.lookAt(2.75, 3, 6); renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    const { width, height } = mesh.material.map.image;
    let disposed = 0;
    for (const resource of [mesh.geometry, mesh.material, mesh.material.map]) resource.addEventListener('dispose', () => disposed++);
    job.update(1.2);
    car.z = 2006;
    job.update(.1);
    const handoff = !mesh.visible && delivered === 1 && paid > 0;
    job.stop(); job.stop();
    const empty = !scene.children.length && !renderer.info.memory.textures;
    renderer.dispose();
    return { hidden, loading, loaded, handoff, empty, disposed, calls, triangles, pixels: width * height,
      bounds: [...bounds.min.toArray(), ...bounds.max.toArray()].map(x => Math.round(x * 1000)) };
  });
  const rave = await page.evaluate(async () => {
    const {createRaveEvents} = await import('/src/events/event-rave.js');
    const T = await import('three'), scene = new T.Scene(), noop=()=>{};
    const car = {x:133,z:223,th:Math.PI/2,lift:1};
    const job = createRaveEvents({
      scene, car, ROUTES:{'rave:karcere':[[0,300,[]]]}, pedestrians:{}, T:a=>a,
      setPhase:noop, groundAt:()=>3, speed:()=>10, aim:noop, hud:{toast:noop,set:noop},
      guide:{left:()=>50,path:noop,off:noop},calls:{hideBeacon:noop},
      addMarker:noop, destBeacon:{show:noop,set:noop},
      makeBeacon:()=>({beam:new T.Group(),show:noop})
    },{});
    job.start({kind:'rave'});
    const m=job.state.cargo, hidden=!m.visible;
    let disposed=0;
    for(const part of [m.geometry,m.material,m.material.map])
      part.addEventListener('dispose',()=>disposed++);
    job.update(1/60);
    m.geometry.computeBoundingBox();
    const {min,max}=m.geometry.boundingBox;
    const aligned=m.visible && m.rotation.y===car.th && m.position.distanceTo(new T.Vector3(131.75,4.95,223))<1e-6;
    job.stop();
    return {hidden,aligned,disposed,empty:!scene.children.length,
      triangles:m.geometry.index.count/3, bounds:[...min,...max].map(v=>Math.round(v*1000))};
  });
  assert.deepEqual(rave.bounds,[-570,-5,-259,570,845,232]);
  assert(rave.hidden && rave.aligned && rave.empty && rave.disposed===3 && rave.triangles===48);
  console.log('Karcere',rave);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.bounds, [-590, 0, -510, 590, 1615, 210]);
  assert(result.hidden && result.loading && result.loaded && result.handoff && result.empty);
  assert.equal(result.disposed, 3);
  assert.equal(result.calls, 1);
  assert(result.triangles > 0 && result.triangles <= 120 && result.pixels <= 128 ** 2);
  console.log(result);
} finally { await browser.close(); server.close(); }
