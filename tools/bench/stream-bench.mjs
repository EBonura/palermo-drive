// The streaming test bench: drives the real vehicle along a long straight route at speed and records how the world streams in (docs: tools/bench/README in the report).
//   ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node stream-bench.mjs --route regione_sud_est --out runs/x [options]
//   --route NAME       a key of routes.json (python3 mkroutes.py makes it from world/tiles): regione_sud_est, liberta, regione_nord_ovest, a29
//   --speed S          ?speed=S, the game's speed scale (1.5 is the default: the lapa tops out near 45 m/s). The fastest vehicle with nitro is about 61 m/s = --speed 2.05 on the lapa
//   --restore          force one local WebGL reset before timing the route
//   --seed N           start each local test with the same page random sequence (timing can still vary)
//   --nitro            hold nitro
//   --clock real|fixed real: the game runs on the real clock (streaming is time bound). fixed: the game's clock advances 1/60 s a frame whatever the frame really took
//   --phone            844x390 touch viewport (the one graphics setting, as on every device);   default 1280x720
//   --dpr N            phone device pixel ratio, default 1. Use 2 for a 1.32 MP phone viewport.
//   --cpu N            CDP CPU slowdown (4 = a phone)         --net 4g|slow4g|none     CDP network emulation of the tile downloads
//   --routes FILE     use a frozen hotspot route set
//   --production      public prod, no playlog, cloud or multiplayer
//   --staging          run against public staging with cloud saves disabled
//   --pace             time main camera renders only, without the flight recorder and tile scans. Writes pace.json instead of timeline.json.
//   --shots            overlay map + a screenshot every 250 ms into <out>/frames/ (perturbs the run: measure without it)
//   --q STR            extra query string for the game url (e.g. notreefar)
//   --root DIR         the checkout to serve (default: the one this file lives in, or ../..)
//   --site DIR         serve a packaged build using the checkout’s benchmark tools
//   --start S --len L  start the route S metres in, drive L metres
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', process.env.PD_ROOT || path.resolve(HERE, '../..')));
const OUT = path.resolve(arg('out', path.join(HERE, 'runs', String(arg('route', 'regione_sud_est')) + '-' + Date.now())));
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));

const routes = JSON.parse(fs.readFileSync(arg('routes',path.join(HERE, 'routes.json')), 'utf8'));
const R = routes[arg('route', 'regione_sud_est')]; if (!R) throw new Error('no such route');
// cut the route
// The western A29 tile extends beyond the playable coastline. Starting on
// its clipped edge triggers a splash before the first input. Keep explicit
// --start 0 available for debugging the world boundary.
const startS = +arg('start', arg('route') === 'a29' ? 450 : 0), lenS = +arg('len', 1e9);
let pts = [], acc = 0;
for (let i = 0; i < R.pts.length; i++) {
  if (i) acc += Math.hypot(R.pts[i][0] - R.pts[i - 1][0], R.pts[i][1] - R.pts[i - 1][1]);
  if (acc >= startS && acc <= startS + lenS) pts.push(R.pts[i]);
}
if (pts.length < 4) pts = R.pts;
const aim = pts[Math.min(3,pts.length-1)];
const th0 = Math.atan2(aim[0] - pts[0][0], aim[1] - pts[0][1]);

const phone = !!arg('phone', false), cpu = +arg('cpu', 1), net = arg('net', 'none'), clock = arg('clock', 'real'), shots = !!arg('shots', false), speed = arg('speed', ''), nitro = !!arg('nitro', false);
const dpr = +arg('dpr', 1);
if (!(dpr > 0 && dpr <= 4)) throw Error('Invalid device pixel ratio');
const pace = !!arg('pace', false);
if (pace && (shots || clock !== 'real' || arg('uturn', 0))) throw Error('--pace requires a real clock drive without shots or U-turn');
const NETS = { '4g': { latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 }, 'slow4g': { latency: 400, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 } };

const srv = await startServer(path.resolve(arg('site', ROOT)));
const prod = arg('production',false);
if (prod && (arg('staging') || !pace || arg('q'))) throw Error('Use --production with --pace and no custom query');
const base = prod ? 'https://palermo-drive.it/' : arg('staging',false) ? 'https://stg.palermo-drive.it/' : `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(), errs = [], warns = []; await p.setBypassCSP(true);
// Renderer.info counts full buffers even for partial draws. Hook before
// the engine captures GL methods, including the optional multi-draw path.
if (arg('gpu-stats', false)) await p.evaluateOnNewDocument(() => {
  const proto = WebGL2RenderingContext.prototype;
  const stats = window.__submitted = { calls: 0, triangles: 0, shortSaved: 0 };
  for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
    const original = proto[name], arrays = name.startsWith('drawArrays'), instanced = name.endsWith('Instanced');
    proto[name] = function(mode, ...args) {
      stats.calls++;
      if (mode === this.TRIANGLES) stats.triangles += args[arrays ? 1 : 0] / 3 * (instanced ? args.at(-1) : 1);
      return original.call(this, mode, ...args);
    };
  }
  const hooked = new WeakSet(), get = proto.getExtension;
  proto.getExtension = function(name) {
    const ext = get.call(this, name);
    if (ext?.multiDrawElementsWEBGL && !hooked.has(ext)) {
      hooked.add(ext);
      const draw = ext.multiDrawElementsWEBGL;
      ext.multiDrawElementsWEBGL = function(mode, counts, start, type, offsets, base, n) {
        stats.calls++;
        if (type === 5123) stats.shortSaved += n - 1;
        if (mode === 4) for (let i=0;i<n;i++) stats.triangles += counts[start+i]/3;
        return draw.call(this, mode, counts, start, type, offsets, base, n);
      };
    }
    return ext;
  };
});
const seed = arg('seed', null);
if (seed != null) {
  if (prod || arg('staging', false) || !Number.isInteger(+seed)) throw Error('Use a local site and an integer seed');
  await p.evaluateOnNewDocument(value => {
    Math.random = () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296);
  }, +seed);
}
await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: dpr } : { width: 1280, height: 720 });
p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); else if (m.type() === 'warning') warns.push(m.text().slice(0, 200)); });
await p.evaluateOnNewDocument((fixed) => {
  window.__RN = performance.now.bind(performance); window.__sbFetch = [];
  // Keep normal in-game counters active, but never send benchmark sessions
  // to the staging dashboard. Production already suppresses webdriver.
  const beacon = navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = (url, data) => String(url).includes('joinlog-stg-') || beacon(url, data);
  const f0 = window.fetch.bind(window);
  window.fetch = function (u, o) {
    const url = String(u && u.url || u), isT = /\/tiles\/[-0-9]+_[-0-9]+\.json/.test(url);
    if (url.includes('joinlog-stg-')) return Promise.resolve(new Response(null, {status:204,headers:{'X-Report-Seconds':'60'}}));
    if (!isT) return f0(u, o);
    const id = url.match(/tiles\/([-0-9_]+)\.json/)[1], rec = { id, t0: window.__RN(), t1: 0, t2: 0, bytes: 0 }; window.__sbFetch.push(rec);
    return f0(u, o).then(r => { rec.t1 = window.__RN(); rec.bytes = +r.headers.get('content-length') || 0; const j = r.json.bind(r); r.json = () => j().then(x => { rec.t2 = window.__RN(); return x; }); return r; });
  };
  if (fixed) { let vt = 0, last = -1; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(ts => { if (ts !== last) { last = ts; vt += 1000 / 60; } cb(vt); }); }   // one virtual 1/60 s per real frame, shared by every callback of that frame
}, clock === 'fixed');
const url = base + `?help=0&debug&play&p2p=off&cloud=off${pace ? '' : '&rec'}${speed ? '&speed=' + speed : ''}${arg('q', '') ? '&' + arg('q', '') : ''}&at=${Math.round(pts[0][0])},${Math.round(pts[0][1])},${th0.toFixed(4)}`;
console.log('goto', url);
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.__missions && window.game.world.manifest, { timeout: 240000, polling: 250 });
if (arg('restore', false)) {
  if (prod || arg('staging', false)) throw Error('Use a local build for --restore');
  await p.evaluate(() => new Promise((resolve,reject)=>{
    const canvas = game.renderer.domElement;
    const ext = game.renderer.getContext().getExtension('WEBGL_lose_context');
    if (!ext) return reject(Error('Missing WEBGL_lose_context'));
    canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),250),{once:true});
    canvas.addEventListener('webglcontextrestored',()=>resolve(),{once:true});
    ext.loseContext();
  }));
  await wait(5000);
  await p.waitForFunction(()=>!document.documentElement.classList.contains('pd-paused') &&
    !game.world.hurry && game.renderer.info.render.frame>20,{timeout:30000});
}
// settled at the start: the tile under the car at full detail with its buildings and props, nothing pending
await p.waitForFunction(() => { const G = window.game, W = G.world, t = W.tiles.get((Math.floor(G.car.x / 500) + 200) * 1000 + Math.floor(G.car.z / 500) + 200); return t && t.lod === 2 && t.parts.bldFull && W.visiblePending() === 0; }, { timeout: 120000, polling: 300 }).catch(() => console.log('start not settled, going anyway'));
await wait(4000);
const info0 = await p.evaluate(() => ({ x: window.game.car.x, z: window.game.car.z, th: window.game.car.th, stats: window.game.world.stats() }));
console.log('settled at', Math.round(info0.x), Math.round(info0.z), 'th', info0.th.toFixed(2), 'tiles', info0.stats.lod2 + '/' + info0.stats.lod1 + '/' + info0.stats.lod0);
await p.addScriptTag({ content: fs.readFileSync(path.join(HERE, 'page.js'), 'utf8') });
const cdp = await p.createCDPSession();
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
if (net !== 'none' && NETS[net]) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...NETS[net] }); }
// hands off the other systems that could stop the car
await p.evaluate((route, nitro, overlay, pace) => {
  if (pace) {
    // Count completed main camera frames. RAF may fire even when the governor skips a render.
    const {renderer, scene, camera} = window.game, render = renderer.render;
    performance.setResourceTimingBufferSize(2000);
    performance.clearResourceTimings();
    window.__initialLean = window.game.lean?.stats();
    window.__buildingSamples = { checked: 0, missingBase: 0, missingDetail: 0 };
    const ends = window.__frameEnds = [], samples = window.__samples = [];
    renderer.render = function (s, c, ...args) {
      const gl = window.__submitted;
      if (gl && s === scene && c === camera) gl.calls = gl.triangles = gl.shortSaved = 0;
      const result = render.call(this, s, c, ...args);
      if (s === scene && c === camera && window.__sb.S.on) {
        ends.push(window.__RN());
        if (ends.length % 10 === 1) {
          const {x,z} = window.game.car, {calls,triangles} = renderer.info.render;
          // One tile lookup every ten renders. A faster frame must not
          // come at the expense of catching up with the driver later.
          const tile = window.game.world.tiles.get((Math.floor(x/500)+200)*1000+Math.floor(z/500)+200);
          const check = window.__buildingSamples;
          check.checked++;
          if (!tile?.parts.bldFull) check.missingBase++;
          if (!tile?.parts.bldDet) check.missingDetail++;
          if (gl) {
            const totals = window.__gpuSamples ||= {calls:0, triangles:0, shortSaved:0};
            totals.shortSaved += gl.shortSaved;
            totals.calls += gl.calls;
            totals.triangles += gl.triangles;
          }
          samples.push([Math.round(x),Math.round(z),calls,triangles,renderer.domElement.width]);
        }
      }
      return result;
    };
  }
  window.__sb.start({ route, vmax: 99, nitro, overlay, pace, maxMs: 300000 });
}, pts, nitro, shots, pace);
const UT = +arg('uturn', 0);   // metres driven at speed, then stop, turn 180 degrees on the spot and record what stands behind (the old way ahead) over 10 s: --uturn 1500
if (UT) {
  const x0 = info0.x, z0 = info0.z; fs.mkdirSync(path.join(OUT, 'uturn'), { recursive: true });
  for (;;) { const d = await p.evaluate((x, z) => Math.hypot(window.game.car.x - x, window.game.car.z - z), x0, z0); if (d > UT) break; await wait(250); }
  await p.evaluate(() => { window.__sb.stop?.(); const k = window.game.keys; k.ArrowUp = false; k.ArrowDown = true; });
  for (;;) { const v = await p.evaluate(() => Math.hypot(window.game.car.vx, window.game.car.vz)); if (v < 0.8) break; await wait(200); }
  await p.evaluate(() => { const k = window.game.keys; k.ArrowDown = false; });
  const probe = () => p.evaluate(() => { const G = window.game, c = G.car, W = G.world, f = [Math.sin(c.th), Math.cos(c.th)], out = []; for (const d of [100, 250, 400, 600, 900]) { const x = c.x + f[0] * d, z = c.z + f[1] * d, t = W.tiles.get((Math.floor(x / 500) + 200) * 1000 + Math.floor(z / 500) + 200); out.push([d, t ? t.lod : -1, t && t.parts.bldFull ? 1 : 0]); } return { th: +c.th.toFixed(2), ahead: out, pending: W.visiblePending() }; });
  const before = await probe(); await p.screenshot({ path: path.join(OUT, 'uturn', 'a-before.jpg'), type: 'jpeg', quality: 85 });
  await p.evaluate(() => { window.game.car.th += Math.PI; });
  const tt = Date.now(), tl = []; let k = 0;
  while (Date.now() - tt < 12000) { const r = await probe(); r.t = Date.now() - tt; tl.push(r); if ([0, 1, 3, 7].includes(k)) await p.screenshot({ path: path.join(OUT, 'uturn', 'b-' + k + '.jpg'), type: 'jpeg', quality: 85 }); k++; await wait(600); }
  fs.writeFileSync(path.join(OUT, 'uturn', 'uturn.json'), JSON.stringify({ before, tl }, null, 1));
  console.log('uturn', JSON.stringify(before), JSON.stringify(tl[0]), JSON.stringify(tl[tl.length - 1])); await b.close(); srv.server.close(); process.exit(0);
}
const t0 = Date.now(); let n = 0; fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
for (;;) {
  const done = await p.evaluate(() => window.__sb.done);
  if (done || Date.now() - t0 > 330000) break;
  if (shots) { await p.screenshot({ path: path.join(OUT, 'frames', String(n++).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 55 }); await wait(150); } else await wait(1000);
}
if (pace) {
  const {ends, why, vmaxSeen, initial, final, samples, submitted, buildings} = await p.evaluate(() => ({
    initial: window.__initialLean, final: window.game.lean?.stats(),
    submitted: window.__gpuSamples, buildings: window.__buildingSamples, samples: window.__samples, ends: window.__frameEnds, why: window.__sb.S.why, vmaxSeen: window.__sb.S.vmaxSeen,
  }));
  const pixels = await p.evaluate(() => {
    const canvas = window.game.renderer.domElement;
    return canvas.width * canvas.height;
  });
  const resources = await p.evaluate(() => performance.getEntriesByType('resource')
    .filter(r => r.startTime >= window.__sb.S.t0 && r.responseEnd <= window.__frameEnds.at(-1))
    .map(r => ({path:new URL(r.name).pathname, ms:r.duration, transfer:r.transferSize, bytes:r.encodedBodySize, decoded:r.decodedBodySize})));
  await b.close();
  srv.server.close();
  if (ends.length < 2) throw Error('No main camera intervals measured');
  const intervals = ends.slice(1).map((t, i) => t - ends[i]);
  const sorted = intervals.slice().sort((a, b) => a - b);
  const summary = {restored:!!arg('restore', false),route: arg('route', 'regione_sud_est'), phone, dpr:phone?dpr:1, cpu, net, speed, nitro, why, vmaxSeen,
    seed, frames: ends.length, fps: intervals.length * 1000 / (ends.at(-1) - ends[0]),
    p95: sorted[Math.ceil(sorted.length * .95) - 1], errors: errs};
  if (initial && final && final.fr > initial.fr) {
    for (const key of ['fanT', 'leafT']) summary[key + 'Ms'] = (final[key] - initial[key]) / (final.fr - initial.fr);
    summary.rebuilds = final.rebuilds - initial.rebuilds;
  }
  summary.pixels = pixels;
  summary.buildings = buildings;
  if (submitted) summary.submitted = submitted;
  summary.resourceCount = resources.length;
  summary.transferKB = Math.round(resources.reduce((n,r) => n + r.transfer,0)/1024);
  summary.encodedKB = Math.round(resources.reduce((n,r) => n + r.bytes,0)/1024);
  summary.decodedKB = Math.round(resources.reduce((n,r) => n + r.decoded,0)/1024);
  summary.origin = new URL(base).hostname;
  fs.writeFileSync(path.join(OUT, 'pace.json'), JSON.stringify({...summary, intervals, resources, samples}));
  console.log(summary);
  process.exit(why === 'end of route' && !errs.length ? 0 : 1);
}
const res = await p.evaluate(() => window.__sb.result());
let rec = null; try { rec = await p.evaluate(() => { const a = window.__pdRec; if (!a) return null; a.stop(); const r = a.analyse(); return { summary: r.summary, stutters: (r.stutters || []).slice(0, 60) }; }); } catch (e) { rec = { error: String(e).slice(0, 200) }; }
const world = await p.evaluate(() => window.game.world.stats());
const meta = { route: arg('route', 'regione_sud_est'), phone, cpu, net, clock, speed, nitro, shots, routeLen: Math.round(R.len), driven: pts.length, errors: errs.slice(0, 20), warnings: warns.length, world, wallSeconds: (Date.now() - t0) / 1000, tag: String(arg('tag', '')) };
fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify({ meta, ...res, rec }));
console.log('done:', res.why, 'vmax', (res.vmaxSeen * 3.6).toFixed(0), 'km/h, frames', res.frames.length, 'errors', errs.length, '->', OUT);
await b.close(); srv.server.close();
process.exit(0);
