import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'));
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'networkidle0' });
  assert.deepEqual(pageErrors, [], 'lab.html should load with zero page errors');

  const results = await page.evaluate(async () => {
    const THREE = await import('/tools/build/node_modules/three/build/three.module.js');
    const { pixels, seedOf, S } = await import('/src/wall-paint.js');
    const { deserializeTexture } = await import('/src/baking/pdt-format.js');

    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas });

    const kinds = ['w', 'c', 't', 'd', 'r'];
    const out = [];

    for (const k of kinds) {
      const url = `/tools/baking/out/wall-textures/wall_${k}.pdt`;

      // Warm-up
      await fetch(url, { cache: 'force-cache' }).then(r => r.arrayBuffer());
      pixels(k, seedOf(k));

      const procTimes = [];
      const httpNoCacheTimes = [];
      const httpCacheTimes = [];
      const parseTimes = [];
      const gpuProcTimes = [];
      const gpuBakedTimes = [];
      let diffPixels = 0;

      for (let i = 0; i < 5; i++) {
        const tp0 = performance.now();
        const origPx = pixels(k, seedOf(k));
        procTimes.push(performance.now() - tp0);

        const tn0 = performance.now();
        const bufNoCache = await fetch(url, { cache: 'no-store' }).then(r => r.arrayBuffer());
        httpNoCacheTimes.push(performance.now() - tn0);

        const tc0 = performance.now();
        const bufCache = await fetch(url, { cache: 'force-cache' }).then(r => r.arrayBuffer());
        httpCacheTimes.push(performance.now() - tc0);

        const td0 = performance.now();
        const bakedTex = deserializeTexture(bufCache, THREE);
        parseTimes.push(performance.now() - td0);

        if (i === 0) {
          const bp = bakedTex.image.data;
          for (let j = 0; j < origPx.length; j++) {
            if (origPx[j] !== bp[j]) { diffPixels++; break; }
          }
          const origTex = new THREE.DataTexture(origPx, S, S, THREE.RGBAFormat);
          origTex.colorSpace = THREE.SRGBColorSpace;
          origTex.needsUpdate = true;

          const tg0 = performance.now();
          renderer.initTexture(origTex);
          gpuProcTimes.push(performance.now() - tg0);

          const tg1 = performance.now();
          renderer.initTexture(bakedTex);
          gpuBakedTimes.push(performance.now() - tg1);

          origTex.dispose();
        }
        bakedTex.dispose();
      }

      const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
      out.push({
        kind: k,
        diffPixels,
        procMed: med(procTimes),
        httpNoCacheMed: med(httpNoCacheTimes),
        httpCacheMed: med(httpCacheTimes),
        parseMed: med(parseTimes),
        gpuProcMs: gpuProcTimes[0],
        gpuBakedMs: gpuBakedTimes[0],
      });
    }

    renderer.dispose();
    return out;
  });

  for (const r of results) {
    assert.equal(r.diffPixels, 0, `wall_${r.kind}: expected 0 diff pixels`);
    console.log(
      `[browser-bench] wall_${r.kind}  diff=${r.diffPixels}  proc=${r.procMed.toFixed(2)}ms  ` +
      `httpNoCache=${r.httpNoCacheMed.toFixed(2)}ms  httpCache=${r.httpCacheMed.toFixed(2)}ms  ` +
      `parse=${r.parseMed.toFixed(3)}ms  gpuProc=${r.gpuProcMs.toFixed(2)}ms  gpuBaked=${r.gpuBakedMs.toFixed(2)}ms`
    );
  }
  console.log('texture-baking-browser.mjs: all browser pixel equivalence and WebGL checks passed');
} finally {
  if (browser) await browser.close();
  server.close();
}
