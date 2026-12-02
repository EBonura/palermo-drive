import fs from 'node:fs';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import { collectSceneSamples } from '../build/scene-probe.mjs';

const DIST = path.resolve('dist');
const args = process.argv.slice(2);
const arg = (k, d) => {
  const a = args.find(x => x.startsWith('--' + k + '='));
  return a ? a.split('=')[1] : d;
};
const MODE = arg('mode', 'net'); // net | paired | long
const RUNS = Number(arg('runs', '10'));
const LONG_MS = Number(arg('long-ms', '20000'));
const OUT = path.resolve(arg('out', `tools/baking/out/phase1-${MODE}.json`));

const CONFIGS = {
  A: { label: 'A_no_baking', query: 'debug&fixres&baking=off&time=12&weather=clear&gfx=high&p2p=off' },
  B: { label: 'B_lod_proc_tex', query: 'debug&fixres&ktx2=off&time=12&weather=clear&gfx=high&p2p=off' },
  C: { label: 'C_lod_ktx2_arr', query: 'debug&fixres&time=12&weather=clear&gfx=high&p2p=off' },
};

const NET_PROFILES = [
  { id: 'local', latency: 0, down: -1, up: -1 },
  { id: '100mbps', latency: 20, down: 100e6 / 8, up: 20e6 / 8 },
  { id: '30mbps', latency: 40, down: 30e6 / 8, up: 10e6 / 8 },
  { id: '10mbps', latency: 60, down: 10e6 / 8, up: 5e6 / 8 },
];

const median = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

async function runSingleBoot(port, stats, { configKey, netProfile, warmCache = false, sceneIds = [], sceneMs = 2000, gpuFrames = 10, seed = 12345 }) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [...GPU_ARGS, '--disable-frame-rate-limit', '--disable-gpu-vsync', '--hide-scrollbars', '--no-first-run', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: null,
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    const cdp = await page.createCDPSession();
    if (netProfile && netProfile.down > 0) {
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: netProfile.latency,
        downloadThroughput: netProfile.down,
        uploadThroughput: netProfile.up,
      });
    }
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

    if (sceneIds.length) {
      await page.evaluateOnNewDocument((s) => {
        let st = s >>> 0;
        Math.random = () => ((st = (Math.imul(st, 1664525) + 1013904223) >>> 0) / 4294967296);
      }, seed);
    }
    await page.evaluateOnNewDocument(() => {
      const m = window.__m = { t0: performance.now(), events: Object.create(null) };
      const mark = k => { if (m.events[k] == null) m.events[k] = performance.now(); };
      new MutationObserver((_, ob) => {
        if (document.getElementById('loading')) m.sawLoading = true;
        else if (document.getElementById('view') && m.loadingGone == null && m.sawLoading) { m.loadingGone = performance.now(); ob.disconnect(); }
      }).observe(document, { childList: true, subtree: true });
      new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') m.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
      window.addEventListener('pd-tiles-visible', () => mark('visible-tiles-complete'), { once: true });

      const gl = window.__glCount = { calls: 0, tris: 0 };
      const triOf = (mode, n) => mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0;
      const glCount = (name, a) => {
        gl.calls++;
        if (name === 'drawElements') gl.tris += triOf(a[0], a[1]);
        else if (name === 'drawArrays') gl.tris += triOf(a[0], a[2]);
        else if (name === 'drawElementsInstanced') gl.tris += triOf(a[0], a[1]) * a[4];
        else if (name === 'drawArraysInstanced') gl.tris += triOf(a[0], a[2]) * a[3];
      };
      for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
        for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          const orig = proto[fn];
          if (typeof orig !== 'function') continue;
          proto[fn] = function (...a) { glCount(fn, a); return orig.apply(this, a); };
        }
      }
    });

    const url = `http://127.0.0.1:${port}/?${CONFIGS[configKey].query}`;
    if (warmCache) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
      await page.waitForFunction(() => window.__m && window.__m.loadingGone != null, { timeout: 300000, polling: 200 });
      await new Promise(r => setTimeout(r, 800));
      await page.goto('about:blank');
      stats.requests = stats.bytes = stats.rawBytes = stats.files.length = 0;
      errors.length = 0;
    }

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
    await page.waitForFunction(() => window.__m && window.__m.loadingGone != null, { timeout: 300000, polling: 200 });
    await new Promise(r => setTimeout(r, 1000));

    const nav = await page.evaluate(() => ({
      fcpMs: window.__m.fcp ?? null,
      loadingRemovedMs: window.__m.loadingGone != null ? +window.__m.loadingGone.toFixed(1) : null,
      visibleTilesMs: window.__m.events['visible-tiles-complete'] != null ? +window.__m.events['visible-tiles-complete'].toFixed(1) : null,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      ktx2: window.__bakingDiag ? window.__bakingDiag().ktx2 : null,
      fallbacks: window.__bakingDiag ? window.__bakingDiag().fallbacks : null,
      textures: window.game?.renderer?.info?.memory?.textures ?? null,
    }));
    const wire = { requests: stats.requests, bytes: stats.bytes, rawBytes: stats.rawBytes };

    let samples = [];
    if (sceneIds.length) {
      samples = await collectSceneSamples(page, cdp, {
        ids: sceneIds,
        milliseconds: sceneMs,
        cpuRate: 1,
        gpuFrames,
        visitCycles: 1,
        vsync: false,
      });
    }

    return { configKey, net: netProfile?.id || 'local', warmCache, wire, nav, samples, errors };
  } finally {
    await browser.close();
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const report = { mode: MODE, generatedAt: new Date().toISOString() };

if (MODE === 'net') {
  const { server, stats, port } = await startServer(DIST, '', { cache: true });
  try {
    const rows = [];
    for (const net of NET_PROFILES) {
      for (const warm of [false, true]) {
        for (const cfg of ['B', 'C']) {
          stats.requests = stats.bytes = stats.rawBytes = stats.files.length = 0;
          const res = await runSingleBoot(port, stats, { configKey: cfg, netProfile: net, warmCache: warm });
          rows.push({
            net: net.id,
            cache: warm ? 'warm' : 'cold',
            cfg,
            loadingMs: res.nav.loadingRemovedMs,
            fcpMs: res.nav.fcpMs,
            wireReqs: res.wire.requests,
            wireBytes: res.wire.bytes,
            heapMB: res.nav.heapMB,
            errors: res.errors.length,
          });
          console.log(`[net] ${net.id.padEnd(7)} ${(warm ? 'warm' : 'cold').padEnd(4)} ${cfg}: loading=${res.nav.loadingRemovedMs}ms reqs=${res.wire.requests} bytes=${res.wire.bytes} errs=${res.errors.length}`);
        }
      }
    }
    report.rows = rows;
  } finally {
    server.close();
  }
} else if (MODE === 'paired') {
  const orders = [
    ['A', 'B', 'C'], ['B', 'C', 'A'], ['C', 'A', 'B'], ['C', 'B', 'A'], ['B', 'A', 'C'],
    ['A', 'C', 'B'], ['B', 'C', 'A'], ['C', 'A', 'B'], ['A', 'B', 'C'], ['C', 'B', 'A'],
  ];
  const { server, stats, port } = await startServer(DIST, '', { cache: false });
  try {
    const runs = [];
    for (let r = 0; r < RUNS; r++) {
      const order = orders[r % orders.length];
      for (const cfg of order) {
        stats.requests = stats.bytes = stats.rawBytes = stats.files.length = 0;
        const res = await runSingleBoot(port, stats, {
          configKey: cfg,
          netProfile: NET_PROFILES[0],
          warmCache: false,
          sceneIds: ['C', 'F'],
          sceneMs: 2000,
          gpuFrames: 12,
          seed: 12345 + r,
        });
        const sc = Object.fromEntries(res.samples.map(s => [s.id, {
          gpuP50: +s.gpuFullRenderer?.elapsedGpuMs?.p50?.toFixed(3),
          gpuP95: +s.gpuFullRenderer?.elapsedGpuMs?.p95?.toFixed(3),
          renderP95: +s.sceneRender?.frameMs?.p95?.toFixed(2),
          renderP99: +s.sceneRender?.frameMs?.p99?.toFixed(2),
          submitP95: +s.cpuRenderSubmitMs?.p95?.toFixed(2),
          fps: +s.sceneRender?.fps?.toFixed(1),
          glTris: Math.round(s.glTriangles),
          glCalls: Math.round(s.glCalls),
          heapAfterMB: +(s.heapAfterBytes / 1048576).toFixed(1),
          builtDelta: s.streaming?.builtDelta,
        }]));
        runs.push({ run: r + 1, cfg, wire: res.wire, loadingMs: res.nav.loadingRemovedMs, heapMB: res.nav.heapMB, scenes: sc, errors: res.errors.length });
        console.log(`[paired r=${r + 1}/${RUNS}] ${cfg}: load=${res.nav.loadingRemovedMs}ms C.gpu50=${sc.C?.gpuP50}ms F.gpu50=${sc.F?.gpuP50}ms C.tris=${sc.C?.glTris} errs=${res.errors.length}`);
      }
    }
    const summary = {};
    for (const cfg of ['A', 'B', 'C']) {
      const sub = runs.filter(x => x.cfg === cfg);
      summary[cfg] = {
        n: sub.length,
        loadingMedMs: median(sub.map(x => x.loadingMs)),
        wireMedBytes: median(sub.map(x => x.wire.bytes)),
        heapMedMB: median(sub.map(x => x.heapMB)),
        C_gpuP50_med: median(sub.map(x => x.scenes.C?.gpuP50).filter(Number.isFinite)),
        C_renderP95_med: median(sub.map(x => x.scenes.C?.renderP95).filter(Number.isFinite)),
        C_tris_med: median(sub.map(x => x.scenes.C?.glTris).filter(Number.isFinite)),
        F_gpuP50_med: median(sub.map(x => x.scenes.F?.gpuP50).filter(Number.isFinite)),
        F_renderP95_med: median(sub.map(x => x.scenes.F?.renderP95).filter(Number.isFinite)),
        F_tris_med: median(sub.map(x => x.scenes.F?.glTris).filter(Number.isFinite)),
        totalErrors: sub.reduce((a, x) => a + x.errors, 0),
      };
    }
    report.runs = runs;
    report.summary = summary;
    console.log('[paired-summary]', JSON.stringify(summary, null, 2));
  } finally {
    server.close();
  }
} else if (MODE === 'long') {
  const { server, stats, port } = await startServer(DIST, '', { cache: false });
  try {
    const out = {};
    for (const cfg of ['A', 'B', 'C']) {
      stats.requests = stats.bytes = stats.rawBytes = stats.files.length = 0;
      const res = await runSingleBoot(port, stats, {
        configKey: cfg,
        netProfile: NET_PROFILES[0],
        warmCache: false,
        sceneIds: ['B', 'C', 'F'],
        sceneMs: LONG_MS,
        gpuFrames: 40,
        seed: 12345,
      });
      out[cfg] = {
        loadingMs: res.nav.loadingRemovedMs,
        wire: res.wire,
        ktx2: res.nav.ktx2,
        errors: res.errors.length,
        scenes: res.samples.map(s => ({
          id: s.id,
          spot: s.spot,
          status: s.status,
          fps: +s.sceneRender.fps.toFixed(2),
          onePercentLowFps: +s.sceneRender.onePercentLowFps.toFixed(2),
          rafP50: +s.raf.frameMs.p50.toFixed(2),
          rafP95: +s.raf.frameMs.p95.toFixed(2),
          rafP99: +s.raf.frameMs.p99.toFixed(2),
          renderP50: +s.sceneRender.frameMs.p50.toFixed(2),
          renderP95: +s.sceneRender.frameMs.p95.toFixed(2),
          renderP99: +s.sceneRender.frameMs.p99.toFixed(2),
          submitP50: +s.cpuRenderSubmitMs.p50.toFixed(2),
          submitP95: +s.cpuRenderSubmitMs.p95.toFixed(2),
          gpuP50: +s.gpuFullRenderer.elapsedGpuMs.p50.toFixed(3),
          gpuP95: +s.gpuFullRenderer.elapsedGpuMs.p95.toFixed(3),
          glCalls: Math.round(s.glCalls),
          glTris: Math.round(s.glTriangles),
          textures: s.resources.textures,
          geometries: s.resources.geometries,
          heapBeforeMB: +(s.heapBeforeBytes / 1048576).toFixed(1),
          heapAfterMB: +(s.heapAfterBytes / 1048576).toFixed(1),
          pageCpuTaskMs: +s.pageCpu.taskMs.toFixed(1),
          pageCpuScriptMs: +s.pageCpu.scriptMs.toFixed(1),
        })),
      };
      console.log(`[long-${LONG_MS}ms] ${cfg}:`, JSON.stringify(out[cfg].scenes));
    }
    report.results = out;
  } finally {
    server.close();
  }
}

fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(`[bench-ktx2] saved ${OUT}`);
