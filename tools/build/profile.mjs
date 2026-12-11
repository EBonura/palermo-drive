// CPU profile of startup and of steady driving + heap allocation sampling (per-frame garbage).
//   node tools/build/profile.mjs --root dist --profile phone [--cpu 4] [--top 25]
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { createSourceMapIndex, mapCallFrame } from './source-map.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', 'dist')), CDN = arg('cdn', ''), PROFILE = arg('profile', 'desktop'), CPU = +arg('cpu', PROFILE === 'phone' ? 4 : 1), TOP = +arg('top', 25), OUT = arg('out', '');
const { server, port } = await startServer(ROOT, CDN);
const jsDir = path.join(ROOT, 'js'), mapFiles = [];
(function findMaps(dir) { for (const ent of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, ent.name); if (ent.isDirectory()) findMaps(f); else if (ent.name.endsWith('.js.map')) mapFiles.push(f); } })(jsDir);
const maps = mapFiles.map(file => ({ script: path.basename(file, '.map'), map: createSourceMapIndex(JSON.parse(fs.readFileSync(file, 'utf8'))) })).filter(x => x.map);
const sourceMapIndex = maps[0]?.map || null;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const page = await browser.newPage();
if (PROFILE === 'phone') await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); else await page.setViewport({ width: 1280, height: 720 });
const cdp = await page.createCDPSession();
if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
if (CDN) { await page.setRequestInterception(true); page.on('request', r => { const m = r.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/); m ? r.continue({ url: `http://127.0.0.1:${port}/__cdn${m[1]}` }) : r.continue(); }); }
await page.evaluateOnNewDocument(() => { new MutationObserver((_, ob) => { if (window.__sawL && !document.querySelector('#loading:not(.gone)')) { window.__ready = performance.now(); ob.disconnect(); } if (document.getElementById('loading')) window.__sawL = true; }).observe(document, { childList: true, subtree: true }); });
await cdp.send('Profiler.start');
await page.goto(`http://127.0.0.1:${port}/?debug&fixres${PROFILE === 'phone' ? '&touch' : ''}${arg('query', '') ? '&' + arg('query', '') : ''}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready, { timeout: 300000, polling: 200 });
const ready = await page.evaluate(() => window.__ready);
const startup = (await cdp.send('Profiler.stop')).profile;
function summarize(profile, label) {
  const nodes = new Map(profile.nodes.map(n => [n.id, n])); const self = new Map();
  const dts = profile.timeDeltas; let total = 0;
  profile.samples.forEach((id, i) => { const d = (dts[i] || 0) / 1000; total += d; self.set(id, (self.get(id) || 0) + d); });
  const byFn = new Map(), byFile = new Map(); let mappedNodes = 0;
  for (const [id, t] of self) {
    const n = nodes.get(id), raw = n.callFrame, cf = mapCallFrame(raw, maps), file = (cf.url || '(native)').replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*/, '');
    if (cf.generated) mappedNodes++;
    const fn = cf.sourceName || cf.functionName || '(anon)';
    const k = `${fn} ${file}:${cf.lineNumber + 1}`; byFn.set(k, (byFn.get(k) || 0) + t); byFile.set(file, (byFile.get(file) || 0) + t);
  }
  // inclusive time of the module entry points (needs --minify=false to have readable names)
  const incl = new Map(), scopeRows = []; const sub = id => { const n = nodes.get(id); let t = self.get(id) || 0; for (const c of n.children || []) t += sub(c); return t; };
  for (const n of profile.nodes) {
    const cf = mapCallFrame(n.callFrame, maps), fn = cf.sourceName || cf.functionName;
    if (/^(build|create|setup|prepare|canvasTex|streetsIter|buildStreets|decode|loadBlobs|triangulateShape|computeVertexNormals|mergeGeometries|compile|init|run)\w*$/i.test(fn)) {
      const inclusiveCpuMs = sub(n.id), file = (cf.url || '').replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*/, '');
      const key = `${fn} ${file}:${cf.lineNumber + 1}`;
      incl.set(key, (incl.get(key) || 0) + inclusiveCpuMs);
      scopeRows.push({ functionName: fn, file: cf.url || null, line: cf.lineNumber + 1, inclusiveCpuMs: +inclusiveCpuMs.toFixed(2) });
    }
  }
  const topFunctions = [...byFn].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([name, selfCpuMs]) => ({ name, selfCpuMs: +selfCpuMs.toFixed(2) }));
  const topFiles = [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([file, selfCpuMs]) => ({ file, selfCpuMs: +selfCpuMs.toFixed(2) }));
  const inclusiveScopes = [...incl].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, inclusiveCpuMs]) => ({ name, inclusiveCpuMs: +inclusiveCpuMs.toFixed(2) }));
  console.log(`\n== ${label}: ${total.toFixed(0)} ms sampled`);
  console.log('inclusive CPU scopes (overlap; do not sum):', inclusiveScopes.slice(0, 22).map(x => `${x.name} ${x.inclusiveCpuMs.toFixed(0)}`).join(' | '));
  console.log('by source file:', topFiles.slice(0, 8).map(x => `${x.file} ${x.selfCpuMs.toFixed(0)}`).join(' | '));
  console.log(`source-map attribution: ${mappedNodes}/${self.size} sampled nodes mapped${sourceMapIndex ? '' : ' (no app.js.map found)'}; mappings are best-match locations`);
  for (const x of topFunctions) console.log(String(x.selfCpuMs.toFixed(0)).padStart(6), 'ms', x.name);
  return { label, sampledCpuMs: +total.toFixed(2), samplingIntervalUs: 500, mappedNodes, sampledNodes: self.size, topFunctions, topFiles, inclusiveScopes, scopeRows };
}
console.log('ready (loading element gone) at', ready.toFixed(0), 'ms, cpu throttle', CPU);
const startupSummary = summarize(startup, 'startup');
// steady state: 6 s of driving at a spot
await page.evaluate(() => { const g = window.game; g.placeAt(...g.proj(38.115684, 13.361460)); });
await new Promise(r => setTimeout(r, 1500));
await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
await cdp.send('Profiler.start');
await page.evaluate(() => { window.game.keys.KeyW = true; });
await new Promise(r => setTimeout(r, 6000));
const steady = (await cdp.send('Profiler.stop')).profile;
const heap = (await cdp.send('HeapProfiler.stopSampling')).profile;
const drivingSummary = summarize(steady, 'driving 6 s');
const chains = new Map(); (function walk2(n, stack) { const cf = mapCallFrame(n.callFrame, maps), k = `${cf.sourceName || cf.functionName || '(anon)'} ${(cf.url || '').replace(/^https?:\/\/[^/]+\//, '')}:${cf.lineNumber + 1}`; const st = [...stack, k]; const key = st.join(' < ').split(' < ').reverse().slice(0, 5).join(' < '); chains.set(key, (chains.get(key) || 0) + n.selfSize); n.children.forEach(c => walk2(c, st)); })(heap.head, []);
console.log('\n== allocation call chains (top 8, innermost first)'); for (const [k, v] of [...chains].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(String((v / 1024).toFixed(0)).padStart(8), 'KB', k);
const allocs = new Map(); (function walk(n) { const cf = mapCallFrame(n.callFrame, maps), k = `${cf.sourceName || cf.functionName || '(anon)'} ${(cf.url || '').replace(/^https?:\/\/[^/]+\//, '')}:${cf.lineNumber + 1}`; allocs.set(k, (allocs.get(k) || 0) + n.selfSize); n.children.forEach(walk); })(heap.head);
let sum = 0; for (const v of allocs.values()) sum += v;
console.log(`\n== allocations while driving 6 s (includes garbage collected objects): ${(sum / 1024).toFixed(0)} KB sampled`);
for (const [k, v] of [...allocs].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(String((v / 1024).toFixed(0)).padStart(8), 'KB', k);
const allocRows = [...allocs].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, bytes]) => ({ name, sampledBytes: bytes }));
const timing = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0];
  return { timeOrigin: performance.timeOrigin, navigation: n ? { requestStart: n.requestStart, responseStart: n.responseStart, responseEnd: n.responseEnd, domInteractive: n.domInteractive, domContentLoaded: n.domContentLoadedEventEnd, loadEventEnd: n.loadEventEnd } : null,
    resources: performance.getEntriesByType('resource').map(e => ({ name: new URL(e.name).pathname, startTime: e.startTime, responseStart: e.responseStart, responseEnd: e.responseEnd, duration: e.duration, transferSize: e.transferSize || null, decodedBodySize: e.decodedBodySize || null, initiatorType: e.initiatorType })) };
});
if (OUT) fs.writeFileSync(path.resolve(OUT), JSON.stringify({
  format: 'pdpe-startup-profile-v1', profile: PROFILE, cpuThrottle: CPU, root: path.relative(process.cwd(), ROOT) || '.', chrome: await browser.version(), sourceMaps: mapFiles.map(f => path.relative(process.cwd(), f)),
  readyMilestone: { name: 'loading-element-removed', elapsedMs: +ready.toFixed(2), limitation: 'not display presentation; use tools/build/measure.mjs for separate observable milestones' },
  timing, startup: startupSummary, driving: drivingSummary, allocationSampledBytes: sum, allocationTop: allocRows,
  caveats: ['Profiler.start before navigation samples CPU time and is not an exact wall-duration measurement per function.', 'Inclusive scopes overlap; do not sum them.', 'Source-map lookup is nearest preceding segment at the sampled generated location.', 'Heap sampling bytes include objects that may later be collected; they are not retained heap.'],
}, null, 2));
await browser.close(); server.close();
