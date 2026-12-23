// From the title menu to the street on a first visit in WebKit (every fragment shader made unique, so macOS has none of them compiled): how long the squares stay, what is still pending in view, the longest freezes.
//   node tools/perf/coldplay.mjs <built game> [seconds in the menu = 8] [cold|warm]
// revealedAt: ms from choosing to play to the squares leaving (null: still up after 25 s). Muted, no relay, no cloud. A busy Mac spreads the times widely: compare several visits in turns.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), hold = +(process.argv[3] || 8), warm = process.argv[4] === 'warm';
const { startServer } = await import(root + '/tools/build/serve.mjs'), { server, port } = await startServer(path.resolve(process.argv[2]), '');
const C = path.join(root, 'tools/build/.cache'), WK = path.join(C, 'wk'), src = path.join(root, 'tools/perf/wk.swift'); fs.mkdirSync(C, { recursive: true });
if (!fs.existsSync(WK) || fs.statSync(WK).mtimeMs < fs.statSync(src).mtimeMs) execFileSync('swiftc', ['-O', src, '-o', WK]);
function page(tag, hold) {
  const post = o => webkit.messageHandlers.probe.postMessage(typeof o === 'string' ? o : JSON.stringify(o)), sleep = ms => new Promise(r => setTimeout(r, ms));
  for (const k of ['AudioContext', 'webkitAudioContext']) { const A = window[k]; if (A) window[k] = class extends A { constructor(...a) { super(...a); super.suspend(); } resume() { return Promise.resolve(); } }; }
  HTMLMediaElement.prototype.play = () => Promise.resolve(); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 }); addEventListener('error', e => post({ error: String(e.message).slice(0, 200) })); addEventListener('webglcontextlost', () => post({ LOST: 1 }), true);
  const G = WebGL2RenderingContext.prototype, frag = new WeakSet(), cs = G.createShader, ss = G.shaderSource; G.createShader = function (k) { const s = cs.call(this, k); if (s && k === this.FRAGMENT_SHADER) frag.add(s); return s; };
  G.shaderSource = function (s, t) { if (tag && frag.has(s)) t = t.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, m => `${m} if (gl_FragCoord.x < -${tag}.0) discard; `); return ss.call(this, s, t); };
  let F = {}; const add = (k, d) => { F[k] = (F[k] || 0) + d; };
  for (const k of Object.getOwnPropertyNames(G)) { const d = Object.getOwnPropertyDescriptor(G, k); if (typeof d.value !== 'function' || k === 'shaderSource' || k === 'createShader') continue; const f = d.value; G[k] = function (...a) { const t = performance.now(), r = f.apply(this, a), e = performance.now() - t; if (e > 2) add(k, e); if (k === 'linkProgram') add('links', 1); return r; }; }
  let cover = 0, rows = null; addEventListener('pd-cover', e => { cover = e.detail ? 1 : 0; });
  (async () => { const t0 = performance.now(); while (!(window.game?.world && !document.querySelector('#loading:not(.gone)'))) { await sleep(200); if (performance.now() - t0 > 400000) { post({ error: 'timeout' }); return post('done'); } }
    post({ titleAt: Math.round(performance.now() / 1000), sheet: !!document.querySelector('canvas') }); await sleep(hold * 1000); F = {}; const T = performance.now(); rows = []; let last = T, shown = null;
    const f = () => { const n = performance.now(); rows.push({ at: Math.round(n - T), gap: Math.round(n - last), cover, vis: game.world.visiblePending(), det: game.world.detailAt?.(17.5, 0), ...Object.fromEntries(Object.entries(F).map(([k, v]) => [k, Math.round(v)])) }); F = {}; last = n; if (rows.length > 1 && rows.at(-2).cover && !cover) shown = Math.round(n - T); if (n - T < 25000) requestAnimationFrame(f); else end(); }; requestAnimationFrame(f);
    const go = window.game.goTo || window.game.game?.goTo; if (go) go(17.5, 0); else post({ error: 'no goTo: ' + Object.keys(window.game).join(' ').slice(0, 600) });
    const end = () => { post({ revealedAt: shown, frames: rows.length }); { let p = null; for (const r of rows) { const k = r.cover + '/' + r.vis + '/' + r.det; if (k !== p) { post({ at: r.at, cover: r.cover, pendingInView: r.vis, detail: r.det }); p = k; } } } for (const c of [1, 0]) { const q = rows.filter(r => r.cover === c && r.gap > 90); post({ covered: c, over90: q.length, sum: q.reduce((a, r) => a + r.gap, 0) }); for (const r of [...q].sort((a, b) => b.gap - a.gap).slice(0, 6)) post(r); } post('done'); };
  })().catch(e => { post({ error: String(e) }); post('done'); }); }
const probe = path.join(os.tmpdir(), `coldplay-${process.pid}.js`); fs.writeFileSync(probe, `(${page})(${warm ? 0 : 1000 + Math.floor(Math.random() * 8e6)}, ${hold})`);
const p = spawn(WK, [`http://127.0.0.1:${port}/?help=0&p2p=off&cloud=off&mapdebug=1&ui=menu`, probe, '852', '393', '500'], { stdio: ['ignore', 'inherit', 'inherit'] });
p.on('exit', () => { fs.rmSync(probe, { force: true }); server.close(); process.exit(0); });
