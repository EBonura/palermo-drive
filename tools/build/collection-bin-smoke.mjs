// tools/release/withbrowser.sh node tools/build/collection-bin-smoke.mjs
import { readFileSync } from 'node:fs';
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
  // Expose the actual generator without shipping a test hook.
  const source = readFileSync(new URL('../../src/props/props.js', import.meta.url), 'utf8');
  await page.setRequestInterception(true);
  page.on('request', r => r.url().endsWith('/src/props/props.js')
    ? r.respond({ contentType: 'text/javascript', body: source + '\nexport { instantiate };' }) : r.continue());
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-15000, -15000, 15000, 15000] };
    const T = await import('three'), { instantiate, prepareProp } = await import('/src/props/props.js');
    const { viewBatches } = await import('/src/render/view-batches.js');
    const model = prepareProp('bin_big'), levels = [...new Set(model.streetLevels)];
    const counts = levels.map(g => g.index.count / 3);
    for (const g of levels) {
      const { position, normal, uv } = g.attributes;
      if (!normal.normalized || !uv.normalized) throw Error('unpacked');
      const feet = new Set(), forks = new Set();
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        const quadrant = Math.sign(x) + ':' + Math.sign(z);
        if (y < .02) feet.add(quadrant);
        if (Math.abs(y - .31) < .0001 && Math.abs(x) < .655 && Math.abs(z) <= .495) forks.add(quadrant);
      }
      if (feet.size !== 4 || forks.size !== 4) throw Error('detached castor');
    }
    // Four groups of eight. Same matrix ordering as the street buckets,
    // with two near bins, six distant bins in each and all within 380 m.
    const cells = new Map(), parent = new T.Group();
    for (let c = 0; c < 4; c++) {
      const m = [];
      for (let i = 0; i < 8; i++) m.push(3 * c - 4.5, 0, -20 - i * 40, c * .2, 1);
      cells.set(c, { m });
    }
    const job = instantiate({ buckets: { bin_big: cells }, decals: [] }, parent, { over: () => false });
    const { meshes } = job.next().value;
    const batch = viewBatches(() => false), camera = new T.PerspectiveCamera(60, 2, .1, 500);
    camera.position.set(0, 1.4, 0); camera.updateMatrixWorld();
    const render = () => {
      const flat = [];
      for (const o of meshes) if (!batch.add(o)) throw Error('not grouped');
      batch.flush(flat, false, camera);
      return flat;
    };
    const renderer = new T.WebGLRenderer(), scene = new T.Scene();
    renderer.setSize(844, 390);
    scene.add(new T.HemisphereLight(0xffffff, 0xffead7, 2));
    const draw = objects => {
      scene.add(...objects); renderer.render(scene, camera); scene.remove(...objects);
      const { calls, triangles } = renderer.info.render;
      return { calls, triangles };
    };
    const before = draw(meshes);
    const flat = render(), after = draw(flat);
    if (flat.length !== 2 || flat.some(m => m.material !== model.finish)) throw Error('split materials');
    // A collision near the camera must change the correct matrix, with no
    // loss of another slot when this bin crosses the tier boundary.
    const m = new T.Matrix4().makeRotationX(1).setPosition(1, 1, -8);
    meshes[1].setMatrixAt(5, m); meshes[1].instanceMatrix.needsUpdate = true;
    const moved = render(), a = moved.find(o => o.geometry === levels[0]);
    let found = 0;
    for (let i = 0; i < a.count; i++) if (a.instanceMatrix.array[16 * i + 14] === -8) found++;
    if (found !== 1 || moved.reduce((n, o) => n + o.count, 0) !== 32) throw Error('lost physics slot');
    renderer.dispose();
    return { counts, before, after, overflow: prepareProp('bin_over').lo.index.count / 3 };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result.counts, [106, 42]);
  assert.deepEqual(result.before, { calls: 4, triangles: 3392 });
  assert.deepEqual(result.after, { calls: 2, triangles: 1856 });
  assert(result.overflow <= 212);
  console.log(result);
} finally { await browser.close(); server.close(); }
