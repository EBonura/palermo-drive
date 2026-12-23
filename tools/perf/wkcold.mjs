// A first visit in WebKit (every fragment shader made unique, so macOS has none of them compiled), a trip to Mondello and a fast drive back into the centre.
//   node tools/perf/wkcold.mjs <built game> [visits=1] [--load-only]
// Per visit: contexts lost, the longest wait on a program question, programs linked and frame gaps on the drive back. Muted: audio contexts never resume.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), dist = path.resolve(process.argv[2]), visits = +(process.argv[3] || 1), only = process.argv.includes('--load-only'), warm = process.argv.includes('--warm');   // --warm: leave the shaders as they are (comparing two builds' drives)
const { startServer } = await import(root + '/tools/build/serve.mjs'), { server, port } = await startServer(dist, '');
const C = path.join(root, 'tools/build/.cache'), WK = path.join(C, 'wk'), src = path.join(root, 'tools/perf/wk.swift'); fs.mkdirSync(C, { recursive: true });
if (!fs.existsSync(WK) || fs.statSync(WK).mtimeMs < fs.statSync(src).mtimeMs) execFileSync('swiftc', ['-O', src, '-o', WK]);
function page(tag, only) {
  const post = o => window.webkit.messageHandlers.probe.postMessage(typeof o === 'string' ? o : JSON.stringify(o)), sleep = ms => new Promise(r => setTimeout(r, ms));
  for (const k of ['AudioContext', 'webkitAudioContext']) { const A = window[k]; if (!A) continue; window[k] = class extends A { constructor(...a) { super(...a); super.suspend(); } resume() { return Promise.resolve(); } }; }
  HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
  addEventListener('error', e => post({ error: String(e.message).slice(0, 300) }));
  const G = WebGL2RenderingContext.prototype, n = { lost: 0, links: 0, wait: 0 };
  const { createShader, shaderSource, linkProgram, getProgramParameter } = G;
  const frag = new WeakSet();   // (asking the context for a shader's type would itself wait behind every compile)
  G.createShader = function (k) { const s = createShader.call(this, k); if (s && k === this.FRAGMENT_SHADER) frag.add(s); return s; };
  G.shaderSource = function (s, t) {
    if (tag && frag.has(s)) t = t.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, m => `${m} if (gl_FragCoord.x < -${tag}.0) discard; `);
    return shaderSource.call(this, s, t);
  };
  G.linkProgram = function (p) { n.links++; return linkProgram.call(this, p); };
  G.getProgramParameter = function (...a) { const t = performance.now(), r = getProgramParameter.apply(this, a); n.wait = Math.max(n.wait, performance.now() - t); return r; };
  const work = window.__work = [];   // [end, ms, what]: canvases sent to the GPU, and whatever the game logs there itself
  for (const k of ['texImage2D', 'texSubImage2D']) { const f = G[k]; G[k] = function (...a) { const c = a[a.length - 1]; if (!c?.getContext) return f.apply(this, a); const t = performance.now(), r = f.apply(this, a), e = performance.now(); work.push([e, e - t, `upload ${c.width}x${c.height}`]); return r; }; }
  addEventListener('webglcontextlost', () => { n.lost++; post({ LOST: performance.now() | 0 }); }, true);
  const until = async (f, ms) => { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) return false; await sleep(250); } return true; };
  const say = (at, more) => post({ at, lost: n.lost, links: n.links, longestWaitMs: Math.round(n.wait), ...more });
  const go = async (x, z) => { let there = false; game.world.teleport(x, z, () => { game.placeAt(x, z); there = true; }); const ok = await until(() => there && game.world.visiblePending() === 0, 150000); if (!ok) post({ error: 'never arrived' }); };
  (async () => {
    await until(() => window.game?.world && document.body && !document.querySelector('#loading:not(.gone)'), 400000);
    say('loaded', { s: Math.round(performance.now() / 1000) }); await sleep(20000); say('settled');
    if (only) return post('done');
    await go(-2722, -9110); await sleep(75000); say('mondello');
    const W = [[38.1387821, 13.3465045], [38.1315626, 13.3522947], [38.1247846, 13.3559943], [38.1199, 13.3573], [38.115684, 13.36146]].map(p => game.proj(...p));
    await go(...W[0]); await sleep(5000); say('via Liberta');
    work.length = 0; work.t0 = performance.now(); const before = n.links, gaps = [], long = []; let last = performance.now();
    for (let i = 0; i + 1 < W.length; i++) for (let u = 0; u < 1;) {
      await new Promise(requestAnimationFrame); const now = performance.now(), dt = now - last; last = now; gaps.push(dt); if (dt > 50) long.push([now, dt]);
      const [a, b] = [W[i], W[i + 1]]; u += 30 * Math.min(100, dt) / 1000 / Math.hypot(b[0] - a[0], b[1] - a[1]);
      game.placeAt(a[0] + (b[0] - a[0]) * Math.min(1, u), a[1] + (b[1] - a[1]) * Math.min(1, u), Math.atan2(b[0] - a[0], b[1] - a[1]));
    }
    const named = long.sort((a, b) => b[1] - a[1]).slice(0, 25).map(([t, d]) => `${Math.round(d)}: ${work.filter(w => w[0] > t - d - 2 && w[0] <= t && w[1] > 3).map(w => `${w[2]} ${Math.round(w[1])}`).join(' + ') || '-'} (0.4 s before: ${work.filter(w => w[0] > t - d - 400 && w[0] <= t - d - 2 && (w[1] > 3 || /paint|wake/.test(w[2]))).map(w => w[2]).join(', ') || '-'}) at ${((t - work.t0) / 1000).toFixed(1)} s`);
    gaps.sort((a, b) => a - b); const q = f => +gaps[Math.floor((gaps.length - 1) * f)].toFixed(1);
    say('driven back at 108 km/h', { linkedOnTheWay: n.links - before, frames: gaps.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1), over50: gaps.filter(g => g > 50).length, over100: gaps.filter(g => g > 100).length });
    post({ canvasUploads: work.length, ms: Math.round(work.reduce((a, w) => a + w[1], 0)), longFrames: named, painted: work.filter(w => /^(paint|sleep)/.test(w[2])).map(w => `${w[2]} at ${((w[0] - work.t0) / 1000).toFixed(1)}`), slowest: [...work].sort((a, b) => b[1] - a[1]).slice(0, 30).map(w => `${w[2]} ${Math.round(w[1])}`) });
    await sleep(15000); say('end'); post('done');
  })().catch(e => { post({ error: String(e?.stack || e).slice(0, 400) }); post('done'); });
}
let bad = 0;
for (let v = 1; v <= visits; v++) {
  const probe = path.join(os.tmpdir(), `wkcold-${process.pid}.js`); fs.writeFileSync(probe, `(${page})(${warm ? 0 : 1000 + Math.floor(Math.random() * 8e6)}, ${only})`);
  console.log('visit', v);
  const p = spawn(WK, [`http://127.0.0.1:${port}/?help=0&p2p=off&debug&play&at=17.5,0,0&time=11&weather=clear`, probe, '852', '393', '1200'], { stdio: ['ignore', 'pipe', 'inherit'] });
  let end = false; p.stdout.on('data', d => { const s = String(d); if (/LOST|"error"/.test(s)) bad++; if (/"at":"(end|settled)"/.test(s)) end = true; process.stdout.write(s); });
  await new Promise(r => p.on('exit', r)); if (!end) { bad++; console.log('did not finish'); } fs.rmSync(probe, { force: true });
}
server.close(); process.exit(bad ? 1 : 0);
