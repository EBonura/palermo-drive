// tools/release/withbrowser.sh node tools/build/ramps-smoke.mjs
// Matched pair of work sites, including moving props and collision probes.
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
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs?ramp=0,0,0,ramp;40,0,0,truck`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const { hooks } = await import('/src/core/core.js');
    const { createRamps } = await import('/src/roads/ramps.js');
    const check = (ok, label) => { if (!ok) throw new Error(label); };
    function measure(g) {
      const n = g.attributes.position.count;
      check(g.index && g.index.array.every(i => i < n), 'valid indices');
      let bytes = g.index.array.byteLength;
      for (const a of Object.values(g.attributes)) {
        check(a.count === n && a.array.every(Number.isFinite), 'attribute alignment');
        bytes += a.array.byteLength;
      }
      return { vertices: n, triangles: g.index.count / 3, bytes };
    }
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(55, 1, .1, 500), segments = [];
    const ramps = createRamps({ scene, camera, groundY: () => 0, walls2d: { addSeg(seg) { segments.push(seg); } } });
    ramps.update(1/60);
    const boards = ramps.bodies.filter(b => b.type === 1), cones = ramps.bodies.filter(b => b.type === 0);
    check(boards.length === 23 && cones.length === 16 && segments.length === 29, 'collision count');
    check(cones.filter(c => c.stick).map(c => c.idx).join() === '0,1,9,14', 'EDDY stickers');
    const near = (x,y) => Math.abs(x-y) < .0001;
    for (const r of ramps.list) {
      for (const [z,h] of r.K.profile) check(near(ramps.surfaceAt(r.x, z), h-.02), 'launch height');
      check(Number.isNaN(ramps.surfaceAt(r.x+r.hw+.001, r.L*.75)), 'exit on flank');
    }
    check(near(ramps.surfaceAt(0,5),1.08) && near(ramps.surfaceAt(40,11),1.88), 'ramp interpolation');
    const gates = segments.filter(s => s.rampGate);
    check(gates.length === 6 && gates[0].rampGate(0,11,0) && !gates[0].rampGate(0,9,2), 'lip collision gates');
    const meshes = scene.children;
    let triangles = 0, bytes = 0;
    for (const m of meshes) {
      const size = measure(m.geometry);
      triangles += size.triangles*m.count; bytes += size.bytes;
      check(m.isInstancedMesh && m.instanceMatrix.array.every(Number.isFinite), 'instancing');
    }
    check(meshes.length === 10 && triangles < 2400 && bytes < 64000, 'worksite budget');
    const maps = new Set(meshes.map(m => m.material.map));
    check(maps.size === 2 && meshes[0].material.map.image.width === 512, 'one shared works sheet plus repeating net');
    const panel = meshes.find(m => m.count === boards.length), matrix = new T.Matrix4();
    for (const b of boards) {
      panel.getMatrixAt(b.idx, matrix);
      const tip = new T.Vector3(0,0,2).applyMatrix4(matrix);
      check(near(tip.x,b.segs[0][2]) && near(tip.z,b.segs[0][3]), 'board length matches wall');
    }
    const renderer = new T.WebGLRenderer();
    camera.position.set(20,25,-50); camera.lookAt(20,0,0); renderer.render(scene,camera);
    check(renderer.info.render.calls === meshes.length && renderer.info.render.triangles === triangles, 'all batches render');
    const car = { x: cones[0].x, z: cones[0].z, th: 0, vx: 0, vz: 10 };
    ramps.bindCar(car); ramps.update(1/60); ramps.bindCar(null);
    check(cones[0].state === 1, 'cone launch');
    const edge = boards[0].segs[0];
    check(!hooks.breakFence(edge, 3.1, 1, 0, car) && hooks.breakFence(edge, 3.3, 1, 0, car), 'barrier threshold');
    check(boards[0].state === 1 && edge[0] === 1e7, 'barrier release');
    for (let i = 0; i < 240; i++) ramps.update(1/30);
    check(boards[0].state === 2 && cones[0].state === 2 && panel.instanceMatrix.array.every(Number.isFinite), 'settling');
    camera.position.x = 1000;
    for (let i = 0; i < 20; i++) ramps.update(1/30);
    check(meshes.every(m => !m.visible), 'distant zone cull');
    renderer.dispose();
    return { triangles, bytes, bodies: ramps.bodies.length, walls: segments.length, maps: maps.size };
  });
  assert.deepEqual(errors, []);
  console.log('Ramps passed', result);
} finally {
  await browser.close(); server.close();
}
