// tools/release/withbrowser.sh node tools/build/pedalo-geometry-smoke.mjs
// Check Mondello boat batches and beach lifecycle in one headless browser.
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
  await page.setContent(`<base href="/"><link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-15000, -15000, 15000, 15000] };
    const T = await import('three'), { default: setup } = await import('/src/jobs/job-pedalo.js');
    const scene = new T.Scene(), car = { x: -3058, z: -9712 }, kinds = {};
    let dark = false;
    setup({
      scene, car, kinds, params: new URLSearchParams(), vehicle: { water: { isWater: () => true } },
      addMarker: () => ({}), isNight: () => dark,
      makeBeacon: () => ({ beam: new T.Group(), show() {}, set() {} }),
    });
    const tick = () => kinds.pedalo.tick(1 / 60, false);
    tick();
    const g = scene.children.map(m => m.geometry);
    const r = new T.WebGLRenderer(); r.setSize(320, 180);
    const cam = new T.PerspectiveCamera(65, 16 / 9, .1, 2000);
    cam.position.set(car.x, 15, car.z); cam.lookAt(car.x + 40, 0, car.z - 20);
    r.render(scene, cam);
    const { triangles, calls } = r.info.render;
    let bytes = 0;
    for (const geo of g) {
      const { position, aTint } = geo.attributes;
      if (geo.index.array.some(x => x >= position.count)) throw Error('index out of bounds');
      if (!aTint.array.includes(1) || !aTint.array.includes(0)) throw Error('lost instance tint mask');
      bytes += Object.values(geo.attributes).reduce((v, a) => v + a.array.byteLength, geo.index.array.byteLength);
    }
    const a = scene.children[0].instanceMatrix.array.slice();
    tick();
    if (!scene.children[0].instanceMatrix.array.some((v, i) => v !== a[i])) throw Error('boats stayed still');
    dark = true; tick();
    if (scene.children.length) throw Error('boat visible at night');
    dark = false; tick();
    if (scene.children.some((m, i) => m.geometry !== g[i])) throw Error('rebuilt shared geometry');
    r.dispose();
    return { triangles, calls, bytes, counts: scene.children.map(m => m.count) };
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.counts, [7, 3, 5]);
  assert.ok(result.calls === 3 && result.triangles < 6800 && result.bytes < 40000);
} finally {
  await browser.close();
  server.close();
}
