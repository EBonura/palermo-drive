// Perf harness for Palermo Drive. Serves a folder (source tree or dist/) over a local gzip server
// (like GitHub Pages: gzip for text types, nothing for wav/woff2/png), drives headless Chrome through
// puppeteer-core with optional network/CPU throttling and prints one JSON report.
//
//   node tools/build/measure.mjs --root . --profile desktop --net none --label baseline
//   node tools/build/measure.mjs --root dist --profile phone --net slow4g --cpu 4
//   --cdn <dir>   serve cdn.jsdelivr.net/npm/three@X/... from <dir>/ (baseline uses the real r160 files)
//   --query "debug&spot=2"   extra query string (default "debug", which exposes window.game)
//   --out file.json          also write the report there
//   --startup-only           skip post-load driving spot samples
//   --vsync                  keep Chrome's 60 fps frame cap (default is uncapped, so frame times show real cost)
//   --gameplay-modes         sample walking and the cockpit at the starting point
//   --scene-ids B,C,D,E,F,G,H,I  run selected gameplay scenarios in order (requires a debug link)
//   --scene-ms 2000          frame sampling duration per scene (the streaming route runs at least 25 s)
//   --scene-gpu-frames 20    separate GPU timer queries per static scene and pass (0 disables them)
//   --scene-seed 12345       seed Math.random for scenario-only runs
//   --scene-visit-cycles 2   Quattro Canti / Libertà / Mondello / Quattro Canti passes for H
//   --scene-shots <dir>      after sampling, capture pinned-canvas shots for selected static scenes
//
// Sizes are wire bytes as sent by the local server with gzip level 6 (what Pages does within ~1%).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { captureSceneSmoke, collectSceneSamples, rankSceneSamples, scenes } from './scene-probe.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', '.'));
const PROFILE = arg('profile', 'desktop');
const NET = arg('net', 'none');
const CPU = +arg('cpu', PROFILE === 'phone' ? 4 : 1);
const LABEL = arg('label', '');
const CDN = arg('cdn', '');
const GAMEPLAY_MODES = process.argv.includes('--gameplay-modes');
const sceneIds = arg('scene-ids', '').split(',').map(id => id.trim()).filter(Boolean);
const sceneQuery = new URLSearchParams(arg('query', 'debug&fixres'));
const sceneDefaults = { fixres: '', time: '12', weather: 'clear', gfx: 'high', p2p: 'off' };
if (sceneIds.length) for (const [key, value] of Object.entries(sceneDefaults)) {
  if (!sceneQuery.has(key)) sceneQuery.set(key, value);
}
const QUERY = (sceneIds.length ? sceneQuery.toString() : arg('query', 'debug&fixres'))
  + (GAMEPLAY_MODES || sceneIds.includes('G') ? '&footperf' : '');   // fixres: keep DPR fixed for comparison
const OUT = arg('out', '');
const SETTLE = +arg('settle', 6000);
const VSYNC = process.argv.includes('--vsync');
const WARM_CACHE = process.argv.includes('--warm-cache');
const STARTUP_ONLY = process.argv.includes('--startup-only') || arg('startup-only', 'false') === 'true';
const sceneMilliseconds = Number(arg('scene-ms', '2000'));
const sceneGpuFrames = Number(arg('scene-gpu-frames', '20'));
const sceneSeed = Number(arg('scene-seed', '12345'));
const sceneVisitCycles = Number(arg('scene-visit-cycles', '2'));
const sceneShots = arg('scene-shots', '');
if (sceneIds.length) {
  if (!sceneQuery.has('debug') || STARTUP_ONLY) throw new Error('scene-ids requires a debug game and post-load sampling');
  if (sceneIds.some(id => !Object.hasOwn(scenes, id))) throw new Error('scene-ids accepts B through I');
  if (!Number.isFinite(sceneMilliseconds) || sceneMilliseconds < 100 || !Number.isInteger(sceneGpuFrames)
      || sceneGpuFrames < 0 || !Number.isInteger(sceneSeed) || !Number.isInteger(sceneVisitCycles)
      || sceneVisitCycles < 1) throw new Error('invalid scene sampling options');
}

const NETS = { // Lighthouse-style presets, bytes/s
  none: null,
  '4g': { latency: 60, down: 9e6 / 8, up: 9e6 / 8 },
  slow4g: { latency: 150, down: 1.6e6 / 8, up: 750e3 / 8 },
  '3g': { latency: 300, down: 0.4e6 / 8, up: 0.4e6 / 8 },
};
const URL_ARG = arg('url', '');   // --url https://host/path/ measures a live site instead of a local folder (wire bytes from CDP)
if (WARM_CACHE && URL_ARG) throw new Error('--warm-cache requires the local benchmark server');
const { server, stats, port: PORT } = URL_ARG ? { server: { close() {} }, stats: { requests: 0, bytes: 0, rawBytes: 0, files: [] }, port: 0 } : await startServer(ROOT, CDN, { cache: WARM_CACHE });

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: [...GPU_ARGS, ...(VSYNC ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']), '--hide-scrollbars', '--no-first-run', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  defaultViewport: null,
});
const page = await browser.newPage();
const cdp = await page.createCDPSession();
if (PROFILE === 'phone') {
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
} else await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
if (NETS[NET]) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: NETS[NET].latency, downloadThroughput: NETS[NET].down, uploadThroughput: NETS[NET].up });

if (CDN) { // redirect the CDN host to the local server so the same bytes flow through the throttle
  await page.setRequestInterception(true);
  page.on('request', r => {
    const m = r.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (m) r.continue({ url: `http://127.0.0.1:${PORT}/__cdn${m[1]}` }); else r.continue();
  });
}
const logs = [], errors = [];
page.on('console', m => { const t = m.text(); logs.push([Math.round(performance.now()), t.slice(0, 200)]); if (m.type() === 'error') errors.push(t.slice(0, 300)); });
page.on('pageerror', e => errors.push('pageerror: ' + String(e.message).slice(0, 300)));

if (sceneIds.length) await page.evaluateOnNewDocument(seed => {
  let state = seed >>> 0;
  Math.random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}, sceneSeed);

await page.evaluateOnNewDocument(() => {
  const m = window.__m = { t0: performance.now(), events: Object.create(null) };
  const mark = name => { if (m.events[name] == null) m.events[name] = performance.now(); };
  mark('document-script-start');
  document.addEventListener('DOMContentLoaded', () => mark('dom-content-loaded'), { once: true });
  document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') mark('dom-interactive'); }, { once: true });
  new MutationObserver((_, ob) => {
    if (document.getElementById('loading')) { m.sawLoading = true; mark('loading-visible'); }
    else if (document.getElementById('view') && m.loadingGone == null && m.sawLoading) {
      m.loadingGone = performance.now(); mark('loading-removed'); ob.disconnect();
      requestAnimationFrame(() => mark('first-animation-frame-after-loading'));
    }
  }).observe(document, { childList: true, subtree: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') { m.fcp = e.startTime; mark('first-contentful-paint'); } }).observe({ type: 'paint', buffered: true });
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const webgl = /^webgl2?$/.test(String(type).toLowerCase());
    if (webgl && m.webglContextStart == null) m.webglContextStart = performance.now();
    const context = originalGetContext.call(this, type, ...args);
    if (webgl && context && m.webglContextReady == null) { m.webglContextReady = performance.now(); mark('webgl-context-created'); }
    return context;
  };
  // Draw call ground truth. The counters sit on the prototypes, installed before the game runs, because the engine
  // keeps its own bound copies of drawElements and friends (src/engine-lean.js) that skip any wrapper put on the context later.
  const gl = window.__glCount = { calls: 0, tris: 0 };
  const triOf = (mode, n) => mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0;
  const glCount = (name, a) => {
    gl.calls++;
    if (name === 'drawElements') gl.tris += triOf(a[0], a[1]);
    else if (name === 'drawArrays') gl.tris += triOf(a[0], a[2]);
    else if (name === 'drawElementsInstanced') gl.tris += triOf(a[0], a[1]) * a[4];
    else if (name === 'drawArraysInstanced') gl.tris += triOf(a[0], a[2]) * a[3];
  };
  // The multi draw extension is one call to the driver for many draws: count each draw in it.
  for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
    const getExtension = proto.getExtension;
    proto.getExtension = function (name) {
      const ext = getExtension.call(this, name);
      if (ext && name === 'WEBGL_multi_draw' && !ext.__counted) {
        ext.__counted = true;
        // multiDrawArraysWEBGL(mode, firsts, fo, counts, co, n); multiDrawElementsWEBGL(mode, counts, co, type, offsets, oo, n)
        // (the instanced variants are not counted, the game does not use them)
        const mk = (fn, countsArg, offArg) => {
          const f = ext[fn]; if (typeof f !== 'function') return;
          ext[fn] = function (...a) {
            const cnt = a[countsArg], off = a[offArg], n = a[a.length - 1];
            for (let i = 0; i < n; i++) { gl.calls++; gl.tris += triOf(a[0], cnt[off + i]); }
            return f.apply(this, a);
          };
        };
        mk('multiDrawArraysWEBGL', 3, 4);
        mk('multiDrawElementsWEBGL', 1, 2);
      }
      return ext;
    };
  }
  const prototypes = new Set([window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean));
  for (const proto of prototypes) for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const original = proto[name];
    if (typeof original !== 'function') continue;
    try {
      proto[name] = function (...args) {
        glCount(name, args);
        if (m.firstGLCommand == null) { m.firstGLCommand = performance.now(); mark('first-webgl-draw-command'); }
        if (m.loadingGone != null && m.firstGLCommandAfterLoading == null) {
          m.firstGLCommandAfterLoading = performance.now(); mark('first-webgl-draw-command-after-loading');
        }
        if (m.loadingGone != null && m.events['first-draw-command-in-play-state'] == null &&
            document.getElementById('pd-ui')?.dataset.st === 'play') {
          mark('first-draw-command-in-play-state');
        }
        return original.apply(this, args);
      };
    } catch { /* native prototype may be non-writable in this browser */ }
  }
  // Poll the existing world diagnostics at 4 Hz. This is benchmark-only and does
  // not add work to the game's animation callback.
  const probeWorld = () => {
    if (m.stopWorldProbe) return;
    const w = window.game?.world;
    if (!w || typeof w.visiblePending !== 'function' || typeof w.stats !== 'function') { setTimeout(probeWorld, 250); return; }
    if (m.events['visible-tiles-complete'] == null && w.visiblePending() === 0) mark('visible-tiles-complete');
    const s = w.stats(), quiet = s.queued === 0 && s.pending === 0 && s.inflight === 0;
    if (quiet) { if (m.worldQuietStart == null) m.worldQuietStart = performance.now(); if (m.events['streaming-stable-2s'] == null && performance.now() - m.worldQuietStart >= 2000) mark('streaming-stable-2s'); }
    else m.worldQuietStart = null;
    setTimeout(probeWorld, 250);
  };
  setTimeout(probeWorld, 250);
});

const target = `${URL_ARG ? URL_ARG.replace(/\/?$/, '/') : `http://127.0.0.1:${PORT}/` }?${QUERY}${PROFILE === 'phone' ? '&touch' : ''}`;
async function loadGame() {
  await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.__m && window.__m.loadingGone != null, { timeout: 600000, polling: 200 });
}
if (WARM_CACHE) {
  await loadGame();
  await page.goto('about:blank');
  stats.requests = stats.bytes = stats.rawBytes = stats.files.length = 0;
  logs.length = errors.length = 0;
}
const t0 = Date.now();
if (URL_ARG) { // account bytes from the network layer
  const reqs = new Map();
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', e => reqs.set(e.requestId, e.request.url));
  cdp.on('Network.loadingFinished', e => { const u = reqs.get(e.requestId) || '?'; stats.requests++; stats.bytes += e.encodedDataLength; stats.rawBytes += e.encodedDataLength; stats.files.push([new URL(u).pathname.replace(/^\/palermo-drive/, ''), e.encodedDataLength, e.encodedDataLength]); });
}
await loadGame();
const tReadyWall = Date.now() - t0;
await new Promise(r => setTimeout(r, SETTLE)); // let async work (photo facades, audio) finish

const loadTiming = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0];
  const m = window.__m;
  const resources = performance.getEntriesByType('resource');
  const ms = v => Number.isFinite(v) && v > 0 ? +v.toFixed(2) : null;
  const nav = {
    navigationStart: 0,
    htmlRequestStart: ms(n.requestStart), htmlResponseStart: ms(n.responseStart), htmlResponseEnd: ms(n.responseEnd),
    domInteractive: ms(n.domInteractive), domContentLoaded: ms(n.domContentLoadedEventEnd), loadEventEnd: ms(n.loadEventEnd),
    firstContentfulPaint: ms(m.fcp),
    webglContextStart: ms(m.webglContextStart), webglContextCreated: ms(m.webglContextReady),
    firstWebGLDrawCommand: ms(m.firstGLCommand), firstWebGLDrawCommandAfterLoading: ms(m.firstGLCommandAfterLoading),
    firstDrawCommandInPlayState: ms(m.events['first-draw-command-in-play-state']),
    loadingVisible: ms(m.events['loading-visible']), loadingRemoved: ms(m.loadingGone),
    firstAnimationFrameAfterLoading: ms(m.events['first-animation-frame-after-loading']),
    visibleTilesComplete: ms(m.events['visible-tiles-complete']), streamingStable2s: ms(m.events['streaming-stable-2s']),
    appBundle: null,
  };
  const app = resources.filter(e => /\/js\/app\.[^/]+\.js(?:\?|$)/.test(e.name)).sort((a, b) => a.startTime - b.startTime)[0];
  if (app) nav.appBundle = { requestStart: ms(app.startTime), responseStart: ms(app.responseStart), responseEnd: ms(app.responseEnd), duration: ms(app.duration), transferBytes: app.transferSize || null, encodedBytes: app.encodedBodySize || null, decodedBytes: app.decodedBodySize || null, initiatorType: app.initiatorType };
  const resourceTimeline = resources.map(e => {
    const pathname = new URL(e.name).pathname;
    const category = /\/world\/|\/data\//.test(pathname) ? 'geodata' : /\/js\//.test(pathname) ? 'javascript' : /\.(png|jpe?g|webp|svg)$/.test(pathname) ? 'image' : /\.(woff2?|ttf)$/.test(pathname) ? 'font' : 'other';
    const nonMonotonic = (e.responseStart > 0 && e.responseStart < e.startTime) || (e.responseEnd > 0 && (e.responseEnd < e.startTime || (e.responseStart > 0 && e.responseEnd < e.responseStart)));
    return { name: pathname, category, initiatorType: e.initiatorType, startTime: ms(e.startTime), responseStart: nonMonotonic ? null : ms(e.responseStart), responseEnd: nonMonotonic ? null : ms(e.responseEnd), duration: nonMonotonic ? null : ms(e.duration), timingNote: nonMonotonic ? 'browser returned non-monotonic Resource Timing values' : null, transferBytes: e.transferSize || null, encodedBytes: e.encodedBodySize || null, decodedBytes: e.decodedBodySize || null };
  }).sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0));
  const geoEnd = resourceTimeline.reduce((last, r) => r.category === 'geodata' && r.responseEnd != null ? Math.max(last, r.responseEnd) : last, 0) || null;
  // Keep the mandate's 22 phases as distinct records. Only attach a time when
  // this harness directly observes that phase (or an explicitly named proxy).
  const startupPhases = [
    ['1. Navigation start', 0, 'navigationStart', 'navigation timing'],
    ['2. HTML available', ms(n.responseEnd), 'navigation.responseEnd', 'HTML response end'],
    ['3. Bundle download', ms(app?.responseEnd), 'appBundle.responseEnd', 'bundle response end'],
    ['4. JavaScript parse and compile', null, null, 'not directly instrumented'],
    ['5. Module evaluation', null, null, 'not directly instrumented'],
    ['6. Three.js initialization', null, null, 'not directly instrumented'],
    ['7. WebGL initialization', null, null, 'context creation is an observed auxiliary mark, not full initialization'],
    ['8. Geographic data download', geoEnd, geoEnd == null ? null : 'last geodata resource responseEnd', geoEnd == null ? 'no geodata resource response end observed' : 'last geodata resource response end; overlapping requests retained below'],
    ['9. Geographic data decoding', null, null, 'not directly instrumented'],
    ['10. Material initialization', null, null, 'not directly instrumented'],
    ['11. Texture generation', null, null, 'not directly instrumented'],
    ['12. Building creation', null, null, 'not directly instrumented'],
    ['13. Road creation', null, null, 'not directly instrumented'],
    ['14. Terrain generation', null, null, 'not directly instrumented'],
    ['15. Collision preparation', null, null, 'not directly instrumented'],
    ['16. Shader compilation', null, null, 'not directly instrumented'],
    ['17. First render command', ms(m.firstGLCommand), 'firstWebGLDrawCommand', 'first observed WebGL draw command; not proof of a presented frame'],
    ['18. First frame actually drawn', null, null, 'display presentation is not observable by this harness'],
    ['19. Loading screen removed', ms(m.loadingGone), 'loadingRemoved', 'loading element removal'],
    ['20. First playable frame', null, null, 'playability / input response not directly instrumented'],
    ['21. Initial visible tiles complete', ms(m.events['visible-tiles-complete']), 'visible-tiles-complete', 'visible tile queue completion event'],
    ['22. Streaming stable', ms(m.events['streaming-stable-2s']), 'streaming-stable-2s', 'visible-pending stable for 2 seconds'],
  ].map(([name, timeMs, source, note]) => ({ name, timeMs, measured: timeMs != null, source, note, clock: 'navigation-relative-ms' }));
  return { navigation: nav, milestones: [
    ['navigationStart', 0], ['htmlResponseStart', n.responseStart], ['htmlResponseEnd', n.responseEnd], ['domInteractive', n.domInteractive],
    ['domContentLoaded', n.domContentLoadedEventEnd], ['appBundleResponseEnd', app?.responseEnd], ['firstContentfulPaint', m.fcp],
    ['webglContextCreated', m.webglContextReady], ['firstWebGLDrawCommand', m.firstGLCommand], ['loadingRemoved', m.loadingGone],
    ['firstAnimationFrameAfterLoading', m.events['first-animation-frame-after-loading']], ['firstDrawCommandInPlayState', m.events['first-draw-command-in-play-state']],
    ['visibleTilesComplete', m.events['visible-tiles-complete']], ['streamingStable2s', m.events['streaming-stable-2s']],
  ].map(([name, timeMs]) => ({ name, timeMs: name === 'navigationStart' && timeMs === 0 ? 0 : ms(timeMs), measured: Number.isFinite(timeMs), clock: 'navigation-relative-ms' })), startupPhases, resourceTimeline };
});
const netAtLoad = { requests: stats.requests, bytes: stats.bytes, rawBytes: stats.rawBytes };

// ---- rendering samples at a few places (needs ?debug => window.game) ----
const SPOTS = [['Quattro Canti', 38.115684, 13.361460], ['Teatro Massimo', 38.1199, 13.3573], ['La Cala', 38.1203, 13.3676], ['Stazione', 38.1092, 13.3655]];
const samples = [];
let shots = null;
if (sceneIds.length) {
  await page.evaluate(() => { window.__m.stopWorldProbe = true; });
  samples.push(...await collectSceneSamples(page, cdp, {
    ids: sceneIds, milliseconds: sceneMilliseconds, cpuRate: CPU, gpuFrames: sceneGpuFrames, visitCycles: sceneVisitCycles,
  }));
  if (sceneShots) {
    fs.mkdirSync(sceneShots, { recursive: true });
    shots = await captureSceneSmoke(page, samples, id => path.join(sceneShots, id + '.png'));
  }
} else if (QUERY.includes('debug') && !STARTUP_ONLY) {
  const scenarios = GAMEPLAY_MODES ? [['A piedi'], ['Abitacolo']] : SPOTS;
  let exitPosition;
  for (const [name, lat, lon] of scenarios) {
    if (name === 'A piedi') {
      await page.keyboard.press('KeyE');
      await page.waitForFunction(() => window.game?.pedestrianState?.onFoot, { timeout: 5000 });
      exitPosition = await page.evaluate(() => ({ x: game.car.x, z: game.car.z, deck: game.car.deck }));
    } else if (name === 'Abitacolo') {
      await page.evaluate(p => Object.assign(game.car, p, { vx: 0, vz: 0 }), exitPosition);
      await page.keyboard.press('KeyQ');
      await page.waitForFunction(() => !window.game?.pedestrianState?.onFoot, { timeout: 5000 });
      await page.evaluate(() => { game.vehicle.garage.setVehicle('tascia'); game.vehicle.camState.mode = 1; });
      await page.waitForFunction(() => game.camera.near < 0.1, { timeout: 5000 });
    } else {
      await page.evaluate((lat, lon) => { const g = window.game; g.placeAt(...g.proj(lat, lon)); }, lat, lon);
    }
    await new Promise(r => setTimeout(r, 2500));
    if (name === 'A piedi') await page.keyboard.down('KeyW');
    const s = await page.evaluate(() => new Promise(resolve => {
      const g = window.game, r = g.renderer, info = r.info, rt = [], dts = [];
      const foot = window.__footPerf, footBefore = { ...foot };
      const orig = r.render.bind(r);
      // ground truth: counted on the WebGL prototypes by the init script (window.__glCount), which also sees the engine's own bound draw calls
      const gc = window.__glCount, gc0 = { calls: gc.calls, tris: gc.tris };
      let calls = 0, tris = 0, lines = 0, points = 0, frames = 0;
      r.render = (s, c) => { const a = performance.now(); orig(s, c); rt.push(performance.now() - a);
        // read renderer.info right after each render: on a tick that drew nothing it still holds the last render's numbers
        if (info.render.calls) { calls += info.render.calls; tris += info.render.triangles; lines += info.render.lines; points += info.render.points; frames++; } };
      let last = performance.now(); const end = last + 3000;
      (function tick(now) {
        dts.push(now - last); last = now;
        if (now < end) requestAnimationFrame(tick); else {
          r.render = orig;
          const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] || 0; };
          const percentile = (a, q) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length * q)] || 0; };
          const frameTimes = dts.slice(5);
          const meanFrame = frameTimes.reduce((sum, dt) => sum + dt, 0) / frameTimes.length;
          resolve({ glCalls: Math.round((gc.calls - gc0.calls) / frames), glTriangles: Math.round((gc.tris - gc0.tris) / frames), calls: Math.round(calls / frames), triangles: Math.round(tris / frames), lines: Math.round(lines / frames), points: Math.round(points / frames),
            geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : 0,
            cpuRenderMsMedian: +med(rt).toFixed(2), cpuRenderMsP95: +percentile(rt, 0.95).toFixed(2), frameMsMedian: +med(frameTimes).toFixed(2), frameMsP95: +percentile(frameTimes, 0.95).toFixed(2), frameMsP99: +percentile(frameTimes, 0.99).toFixed(2), fps: meanFrame > 0 ? +(1000 / meanFrame).toFixed(1) : null,
            trafficVehicles: g.traffic?.vehicles.length ?? null,
            abandonedVehicles: g.pedestrianState?.abandoned.length ?? null,
            footWork: foot ? Object.fromEntries(Object.entries(foot).map(([key, val]) => [key, val - footBefore[key]])) : null,
            pixelRatio: r.getPixelRatio(), drawBuf: [r.domElement.width, r.domElement.height] });
        }
      })(last);
    }));
    if (name === 'A piedi') await page.keyboard.up('KeyW');
    samples.push({ spot: name, ...s });
  }
}
const metrics = await page.metrics();
const bld = await page.evaluate(() => window.__bld || null);
const device = await page.evaluate(() => {
  const g = window.game, gl = g?.renderer?.getContext(); let gpu = null, vendor = null, webgl = null, accelerated = null;
  if (gl) {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    vendor = gl.getParameter(dbg ? dbg.UNMASKED_VENDOR_WEBGL : gl.VENDOR);
    webgl = gl.getParameter(gl.VERSION);
    accelerated = !/swiftshader|llvmpipe|software|warp/i.test(gpu || '');
  }
  return { userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], devicePixelRatio,
    renderer: gpu, vendor, webgl, gpuAcceleration: accelerated };
});
let three = null, commit = null;
try { three = JSON.parse(fs.readFileSync(new URL('./node_modules/three/package.json', import.meta.url), 'utf8')).version; } catch { /* Three may be served from an external checkout. */ }
try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* non-git artifact */ }

const jsHeapMB = +(metrics.JSHeapUsedSize / 1048576).toFixed(1);
const byKind = {};
for (const [u, wire, raw] of stats.files) { const k = u.endsWith('.js') || u.endsWith('.mjs') ? 'js' : /\.(png|jpg|svg)$/.test(u) ? 'img' : /\.(woff2)$/.test(u) ? 'font' : /\.(wav|ogg|mp3)$/.test(u) ? 'audio' : u.endsWith('.html') ? 'html' : 'other'; (byKind[k] ||= { wire: 0, raw: 0, n: 0 }); byKind[k].wire += wire; byKind[k].raw += raw; byKind[k].n++; }
const report = {
  cache: WARM_CACHE ? 'primed' : 'fresh-process',
  label: LABEL, root: path.relative(process.cwd(), ROOT) || '.', profile: PROFILE, net: NET, cpuThrottle: CPU, query: QUERY, startupOnly: STARTUP_ONLY,
  ...(sceneIds.length ? { sceneProbe: { ids: sceneIds, frameSampleMs: sceneMilliseconds,
    gpuSamplesPerPass: sceneGpuFrames, seed: sceneSeed, visitCycles: sceneVisitCycles,
    vsync: VSYNC, ranking: rankSceneSamples(samples), ...(shots ? { shots } : {}) } } : {}),
  environment: { os: `${os.platform()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model || null, logicalProcessors: os.cpus().length,
    ramGB: +(os.totalmem() / 1073741824).toFixed(1), freeRamGBAtEnd: +(os.freemem() / 1073741824).toFixed(1), chrome: await browser.version(), three, commit, device },
  wire: { requests: stats.requests, bytes: stats.bytes, rawBytes: stats.rawBytes, atReady: netAtLoad, byKind },
  timing: { ...loadTiming, readyWallMs: tReadyWall,
    unavailable: { parseCompileMs: 'Not exposed separately by PerformanceResourceTiming; use the CDP CPU profile.', moduleEvaluationMs: 'No runtime hook in the protected app entry.', dataDecodeMs: 'No per-dataset marks in the current loader.', firstPresentedFrame: 'A WebGL draw command is observable; actual display presentation is not available here.', firstPlayableFrame: 'First draw command while ?debug sets the game state to play; normal title transition is not instrumented.', shaderCompileMs: 'CPU profile can attribute samples, but no span marks exist for individual links.' } },
  jsHeapMB, buildings: bld, samples, errors: errors.slice(0, 10),
  notFound: stats.files.filter(f => f[2] === 404).map(f => f[0]),
  topFiles: stats.files.sort((a, b) => b[1] - a[1]).slice(0, 12),
  consoleTimeline: logs.filter(l => /\[/.test(l[1])).slice(0, 12),
};
const text = JSON.stringify(report, null, 1);
if (OUT) fs.writeFileSync(OUT, text);
console.log(text);
await browser.close(); server.close();
if (sceneIds.length && [...samples, ...(shots || [])].some(sample => sample.status !== 'passed')) process.exitCode = 1;
