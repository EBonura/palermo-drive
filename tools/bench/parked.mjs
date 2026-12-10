// Parked poses: a still and what the GPU draws there (calls, triangles, shadow pass share, heap, geometry), desktop or --phone.
// ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node parked.mjs --root DIR --out DIR [--phone] [--flag q] [--pose name]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), phone = !!arg('phone', false), flag = arg('flag', ''), only = arg('pose', '');
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const POSES = {
  liberta: 'at=-1660,-3267,0.4726', ballaro: 'at=-504,632,0.5', vucciria: 'at=109,-528,0.5', favorita: 'campos=-1000,110,-3650&look=-1750,15,-4300',
  mondello: 'at=-3307,-9913,0.5', giardino: 'campos=-830,19,-1830&look=-810,22,-1790', fav_edge: 'campos=-1190,65,-4090&look=-1400,42,-4300', citta2: 'campos=1500,260,-1200&look=-1000,0,-3500', citta_city: 'campos=-1000,70,-2300&look=-1500,10,-3300',
};
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const res = {};
for (const [name, q] of Object.entries(POSES)) {
  if (only && only !== name) continue;
  const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
  await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { width: 1280, height: 720 });
  await p.evaluateOnNewDocument(() => { window.__sh = { c: 0, t: 0 }; const tryHook = () => { const R = window.game?.renderer; if (!R || R.shadowMap.__h) return !!R; R.shadowMap.__h = 1; const was = R.shadowMap.render.bind(R.shadowMap); R.shadowMap.render = function (...a) { const c0 = R.info.render.calls, t0 = R.info.render.triangles; was(...a); window.__sh.c = R.info.render.calls - c0; window.__sh.t = R.info.render.triangles - t0; }; return true; }; const iv = setInterval(() => { if (tryHook()) clearInterval(iv); }, 20); });
  await p.goto(base + `?help=0&debug&play&p2p=off&clean${phone ? '&gfx=low' : ''}&${q}${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
  await wait(3000);
  await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {});
  await wait(6000);
  const m = await p.evaluate(async () => {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const G = window.game, R = G.renderer, i = R.info; let gb = 0; const seen = new Set();
    G.scene.traverse(o => { const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g); for (const k in g.attributes) { const a = g.attributes[k]; gb += a.count * a.itemSize * (a.array ? a.array.BYTES_PER_ELEMENT : 4); } if (g.index) gb += g.index.count * (g.index.array ? g.index.array.BYTES_PER_ELEMENT : 4); });
    const by = {}; const fr = new G.camera.constructor(); G.scene.traverse(o => { if (!o.isMesh || !o.visible) return; let v = true; for (let q = o.parent; q; q = q.parent) if (!q.visible) { v = false; break; } if (!v) return; const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3, n = o.isInstancedMesh ? o.count : 1, k = o.name || o.parent?.name || '?'; const e = by[k] || (by[k] = [0, 0]); e[0] += n; e[1] += t * n / 1000; });
    const top = Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 40).map(([k, e]) => k + ' x' + e[0] + ' ' + e[1].toFixed(1) + 'k');
    const st = G.world.stats();
    return { calls: i.render.calls, ktris: Math.round(i.render.triangles / 100) / 10, shCalls: window.__sh.c, shKtris: Math.round(window.__sh.t / 100) / 10, geometries: i.memory.geometries, textures: i.memory.textures, geoMB: +(gb / 1048576).toFixed(1), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, buildMs: Math.round(st.bms || 0), tiles: st.tiles, top };
  });
  res[name] = m; console.log(name, JSON.stringify(m));
  await p.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 88 });
  await p.close();
}
fs.writeFileSync(path.join(OUT, 'parked.json'), JSON.stringify(res, null, 1));
await b.close(); srv.server.close(); process.exit(0);
