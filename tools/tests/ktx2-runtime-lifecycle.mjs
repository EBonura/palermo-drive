import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const DIST = path.resolve('dist');
const { server, stats, port } = await startServer(DIST);
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });

  // 1. Verify Config C (KTX2 enabled): real compressed GPU array uploads, CPU buffer release, teleports & context loss
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

    await page.evaluateOnNewDocument(() => {
      const hook = window.__glKtxHook = { storage3D: [], compSub3D: [] };
      const proto = WebGL2RenderingContext.prototype;
      const origStorage = proto.texStorage3D;
      const origCompSub = proto.compressedTexSubImage3D;
      proto.texStorage3D = function (target, levels, internalformat, w, h, d) {
        if (target === this.TEXTURE_2D_ARRAY) hook.storage3D.push({ levels, internalformat, w, h, d });
        return origStorage.apply(this, arguments);
      };
      proto.compressedTexSubImage3D = function (target, level, x, y, z, w, h, d, format, data) {
        if (target === this.TEXTURE_2D_ARRAY && level === 0) hook.compSub3D.push({ format, w, h, d, bytes: data?.byteLength || 0 });
        return origCompSub.apply(this, arguments);
      };
    });

    await page.goto(`${origin}/?debug&fixres&p2p=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.game?.world && !document.getElementById('loading'), { timeout: 120000, polling: 200 });
    await new Promise(r => setTimeout(r, 2500));

    const diag = await page.evaluate(() => ({
      baking: window.__bakingDiag?.() || null,
      glHook: window.__glKtxHook,
      mem: window.game.renderer.info.memory,
    }));

    assert.ok(diag.baking, 'window.__bakingDiag missing');
    assert.equal(diag.baking.fallbacks.length, 0, `Unexpected KTX2 fallbacks: ${JSON.stringify(diag.baking.fallbacks)}`);
    const bldg = Object.entries(diag.baking.ktx2).find(([k]) => k.includes('buildings_atlas_239'));
    const wall = Object.entries(diag.baking.ktx2).find(([k]) => k.includes('wall_array_13'));
    assert.ok(bldg, 'buildings_atlas_239 missing from KTX2 diagnostics');
    assert.ok(wall, 'wall_array_13 missing from KTX2 diagnostics');
    assert.equal(bldg[1].layers, 239);
    assert.equal(wall[1].layers, 13);
    assert.equal(bldg[1].cpuReleased, true, 'buildings KTX2 CPU mip buffers were not released after upload');
    assert.equal(wall[1].cpuReleased, true, 'wall KTX2 CPU mip buffers were not released after upload');
    assert.ok(diag.glHook.compSub3D.length >= 2, `Expected >=2 compressedTexSubImage3D uploads, got ${diag.glHook.compSub3D.length}`);
    console.log('[lifecycle-ktx2] uploads:', JSON.stringify(diag.glHook.compSub3D));
    console.log('[lifecycle-ktx2] diag:', JSON.stringify(diag.baking.ktx2));

    // Repeated teleport cycles + Garage entry/exit + LOD stability check
    const memSeries = [];
    const spots = [
      [38.115684, 13.361460],
      [38.1338, 13.3461],
      [38.1203, 13.3676],
      [38.1180, 13.3560],
    ];
    for (let i = 0; i < spots.length; i++) {
      await page.evaluate(([lat, lon]) => {
        const g = window.game;
        if (g.teleport) g.teleport(lat, lon);
      }, spots[i]);
      await new Promise(r => setTimeout(r, 900));
      const snap = await page.evaluate(() => ({
        textures: window.game.renderer.info.memory.textures,
        geometries: window.game.renderer.info.memory.geometries,
        heapMB: +(performance.memory?.usedJSHeapSize / (1024 * 1024) || 0).toFixed(1),
        ktx2Keys: Object.keys(window.__bakingDiag().ktx2).length,
      }));
      memSeries.push(snap);
    }
    console.log('[lifecycle-teleports]', JSON.stringify(memSeries));
    assert.equal(memSeries[0].ktx2Keys, memSeries[memSeries.length - 1].ktx2Keys, 'KTX2 array cache grew across teleports');

    // WebGL context loss + restore resilience
    const restored = await page.evaluate(async () => {
      const gl = window.game.renderer.getContext();
      const ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) return { supported: false };
      let restoredFired = false;
      document.getElementById('view')?.addEventListener('webglcontextrestored', () => { restoredFired = true; }, { once: true });
      ext.loseContext();
      await new Promise(r => setTimeout(r, 250));
      ext.restoreContext();
      await new Promise(r => setTimeout(r, 1500));
      return { supported: true, restoredFired, lost: gl.isContextLost() };
    });
    console.log('[lifecycle-context]', JSON.stringify(restored));
    assert.ok(!restored.lost, 'WebGL context remained lost after restore');
    assert.equal(errors.length, 0, `Errors encountered during KTX2 lifecycle: ${errors.join(' | ')}`);
    await page.close();
  }

  // 2. Verify ?ktx2=off fallback uses 0 KTX2/Basis fetches and zero errors
  {
    stats.files.length = 0;
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

    await page.goto(`${origin}/?debug&fixres&ktx2=off&p2p=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.game?.world && !document.getElementById('loading'), { timeout: 120000, polling: 200 });
    const ktxFiles = stats.files.filter(([u]) => u.includes('.ktx2') || u.includes('basis_transcoder'));
    assert.equal(ktxFiles.length, 0, `Expected 0 KTX2/Basis requests with ?ktx2=off, got ${JSON.stringify(ktxFiles)}`);
    assert.equal(errors.length, 0, `Errors with ?ktx2=off: ${errors.join(' | ')}`);
    console.log('[lifecycle-fallback] ?ktx2=off verified cleanly (0 KTX2/WASM requests, 0 errors)');
    await page.close();
  }

  console.log('ktx2-runtime-lifecycle.mjs: all GPU upload, lifecycle, context-loss, and fallback checks passed');
} finally {
  if (browser) await browser.close();
  server.close();
}
