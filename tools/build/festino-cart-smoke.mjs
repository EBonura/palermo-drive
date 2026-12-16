// tools/release/withbrowser.sh node tools/build/festino-cart-smoke.mjs
// Check desktop and mobile Festino geometry and lights in one headless browser.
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
    const T = await import('three'), { buildCart, DECK } = await import('/src/jobs/festino-cart.js');
    await import('/src/jobs/job-festino.js');
    const r = new T.WebGLRenderer({ antialias: false }), scene = new T.Scene();
    r.setSize(320, 240);
    const cam = new T.PerspectiveCamera(40, 4 / 3, .1, 100);
    cam.position.set(14, 4, 16); cam.lookAt(0, 5, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0xffddbb, 1));
    const stats = [];
    for (const mobile of [true, false]) {
      const cart = buildCart(mobile), [lit, glow] = cart.children;
      scene.add(cart);
      if (lit.castShadow === mobile || DECK !== 2.5) throw Error('changed shadow or mayor attachment');
      let bytes = 0;
      for (const { geometry: g } of cart.children) {
        if (g.index.array.some(v => v >= g.attributes.position.count)) throw Error('bad index');
        for (const a of Object.values(g.attributes)) {
          if (!a.array.every(Number.isFinite)) throw Error('invalid vertex');
          bytes += a.array.byteLength;
        }
        bytes += g.index.array.byteLength;
      }
      if (glow.geometry.index.count !== 139 * 24) throw Error('missing lamps');
      const { width, height } = lit.material.map.image;
      r.render(scene, cam);
      stats.push({ bytes, pixels: width * height, tris: r.info.render.triangles, draws: r.info.render.calls });
      scene.remove(cart);
      for (const m of cart.children) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
      if (r.info.memory.geometries || r.info.memory.textures) throw Error('cart resources retained');
    }
    r.dispose();
    return stats;
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.deepEqual(result[0], result[1]);
  assert.ok(result[0].draws === 2 && result[0].tris < 6000 && result[0].bytes < 250000 && result[0].pixels === 32768);
} finally {
  await browser.close();
  server.close();
}
