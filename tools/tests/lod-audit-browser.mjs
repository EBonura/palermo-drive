import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { createLabServer } from '../baking/serve-lab.mjs';

const server = createLabServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS, defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => { console.error('[pageerror]', e.message); errors.push(e.message); });
  page.on('console', msg => { if (msg.type() === 'error') { console.error('[console.error]', msg.text()); errors.push(msg.text()); } });
  page.on('response', r => { if (r.status() >= 400) console.error('[http]', r.status(), r.url()); });

  // 1. 30 consecutive mode switches memory & resource leak audit
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.__labStats === 'function', { timeout: 15000 });
  const before = await page.evaluate(() => window.__labStats());
  const modes = ['all', 'prop', 'vegetation', 'texture', 'ktx2', 'lod', 'stress', 'collider', 'diag'];
  const snapshots = [];
  for (let i = 0; i < 30; i++) {
    await page.select('#category-select', modes[i % modes.length]);
    await new Promise(r => setTimeout(r, 90));
    if (i === 14 || i === 29) snapshots.push(await page.evaluate(() => window.__labStats()));
  }
  await page.select('#category-select', 'diag'); // clears scene
  await new Promise(r => setTimeout(r, 120));
  const after = await page.evaluate(() => window.__labStats());
  assert.deepEqual(errors, [], `Lab errors during 30 switches: ${errors.join('; ')}`);
  console.log('[lifecycle-30x]', JSON.stringify({ before, mid: snapshots[0], end: snapshots[1], afterClear: after }));
  assert.ok(after.geometries <= before.geometries + 2, `Geometry leak detected: before=${before.geometries}, after=${after.geometries}`);

  // 2. Accurate LOD rAF + GPU timer query benchmark at 1280x720
  const bench = await page.evaluate(async () => {
    const THREE = await import('three');
    const { deserializeGeometry } = await import('/src/baking/pdg-format.js');

    const canvas = document.createElement('canvas');
    canvas.width = 1280; canvas.height = 720;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(1);
    renderer.setSize(1280, 720, false);
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const unmaskedRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
    const cam = new THREE.PerspectiveCamera(60, 1280 / 720, 0.5, 2000);
    cam.position.set(0, 180, 320);
    cam.lookAt(0, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const m4 = new THREE.Matrix4();

    const rows = [];
    for (const lv of ['lod0', 'lod2', 'lod3']) {
      const buf = await fetch(`/tools/baking/out/lod-proto/ficus.${lv}.pdg`).then(r => r.arrayBuffer());
      const geo = deserializeGeometry(buf, THREE);
      for (const count of [100, 500, 1000, 5000]) {
        const im = new THREE.InstancedMesh(geo, mat, count);
        im.frustumCulled = false; // ensure ALL instances are submitted & rasterized!
        const side = Math.ceil(Math.sqrt(count));
        for (let i = 0; i < count; i++) {
          m4.makeTranslation(((i % side) - side / 2) * 5, 0, (Math.floor(i / side) - side / 2) * 5);
          im.setMatrixAt(i, m4);
        }
        im.instanceMatrix.needsUpdate = true;
        scene.add(im);

        // Warm up 5 frames
        for (let w = 0; w < 5; w++) renderer.render(scene, cam);

        const cpuSubmits = [];
        const rafIntervals = [];
        const gpuMsList = [];
        const pendingQueries = [];
        let renderedTris = 0;
        let drawCalls = 0;
        let lastRaf = performance.now();

        for (let f = 0; f < 40; f++) {
          await new Promise(resolve => requestAnimationFrame(now => {
            rafIntervals.push(now - lastRaf);
            lastRaf = now;

            while (pendingQueries.length) {
              const pq = pendingQueries[0];
              if (!gl.getQueryParameter(pq, gl.QUERY_RESULT_AVAILABLE)) break;
              pendingQueries.shift();
              const disjoint = gl.getParameter(timerExt.GPU_DISJOINT_EXT);
              if (!disjoint) gpuMsList.push(gl.getQueryParameter(pq, gl.QUERY_RESULT) / 1e6);
              gl.deleteQuery(pq);
            }

            let q = null;
            if (timerExt) {
              q = gl.createQuery();
              gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
            }
            const t0 = performance.now();
            renderer.render(scene, cam);
            cpuSubmits.push(performance.now() - t0);
            renderedTris = renderer.info.render.triangles;
            drawCalls = renderer.info.render.calls;
            if (timerExt && q) {
              gl.endQuery(timerExt.TIME_ELAPSED_EXT);
              pendingQueries.push(q);
            }
            resolve();
          }));
        }
        for (const pq of pendingQueries) gl.deleteQuery(pq);

        cpuSubmits.sort((a, b) => a - b);
        gpuMsList.sort((a, b) => a - b);
        const validIntervals = rafIntervals.slice(1).sort((a, b) => a - b);
        const medInterval = validIntervals[Math.floor(validIntervals.length * 0.5)] || 16.67;
        rows.push({
          lv, count,
          renderedTris,
          drawCalls,
          cpuMedMs: Number(cpuSubmits[Math.floor(cpuSubmits.length * 0.5)].toFixed(3)),
          cpuP95Ms: Number(cpuSubmits[Math.floor(cpuSubmits.length * 0.95)].toFixed(3)),
          gpuMedMs: gpuMsList.length ? Number(gpuMsList[Math.floor(gpuMsList.length * 0.5)].toFixed(3)) : null,
          gpuP95Ms: gpuMsList.length ? Number(gpuMsList[Math.floor(gpuMsList.length * 0.95)].toFixed(3)) : null,
          rafMedMs: Number(medInterval.toFixed(2)),
          rafP95Ms: Number((validIntervals[Math.floor(validIntervals.length * 0.95)] || medInterval).toFixed(2)),
          fps: Number((1000 / medInterval).toFixed(1)),
        });

        scene.remove(im);
        im.dispose();
      }
      geo.dispose();
    }
    mat.dispose();
    renderer.dispose();
    return { unmaskedRenderer, timerSupported: !!timerExt, rows };
  });

  console.log('[gpu-info]', bench.unmaskedRenderer, 'timerQuery:', bench.timerSupported);
  for (const r of bench.rows) {
    console.log(
      `[lod-raf] ${r.lv} x${String(r.count).padStart(4)}  tris=${String(r.renderedTris).padStart(7)} calls=${r.drawCalls} ` +
      `cpuMed=${r.cpuMedMs}ms gpuMed=${r.gpuMedMs ?? 'n/a'}ms(p95 ${r.gpuP95Ms ?? 'n/a'}) rafMed=${r.rafMedMs}ms fps=${r.fps}`
    );
  }
} finally {
  if (browser) await browser.close();
  server.close();
}
