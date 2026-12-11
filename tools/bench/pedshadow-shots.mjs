// The people's shadows, blob against outline (src/streetlife/pedestrians.js SIL, ?pedshadow=blob): stills of a Sciarra and of a crowded square on foot at two hours, and the frame time of each.
//   ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node tools/bench/pedshadow-shots.mjs --out DIR [--scene sfida,piazza] [--time 9.5,17.5] [--perf]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), perf = !!arg('perf', false);
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const SCENES = {
  sfida: { q: 'sfida=picciottu', settle: 9000 },                       // a Sciarra in the test ring (Piazza Magione)
  sfida_sun: { q: 'sfida=picciottu&sfidaat=-3020,-10168,60', settle: 9000 },   // the same in the open sun, on the square at Mondello
  rival: { q: 'sfida=picciottu&sfidarival', settle: 14000 },            // the test ring with the opponent drawn as another player's Autista
  mondello: { q: 'at=-3035.9,-10175.9,-1.1325', foot: true, settle: 5000 },   // on foot among the people at Mondello
  drive: { q: 'at=-3035.9,-10175.9,-1.1325', settle: 5000 },            // the same street from the lapa
  piazza: { q: 'at=15.4,5.7,2.0344', foot: true, settle: 5000 },      // on foot among the crowd at the Quattro Canti
};
const scenes = String(arg('scene', Object.keys(SCENES).join(','))).split(','), times = String(arg('time', '9.5,17.5')).split(','), modes = String(arg('mode', 'blob,sil')).split(',');
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const res = {};
for (const sc of scenes) for (const t of times) for (const mode of modes) {
  const S = SCENES[sc], p = await b.newPage(), errs = [];
  await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: perf ? 2 : 1 });
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 300))); p.on('console', m => { if (m.type() === 'error' && /shader|program|GLSL|WebGL/i.test(m.text())) errs.push(m.text().slice(0, 400)); });
  await p.goto(base + `?help=0&debug&play&p2p=off&relay=ws://127.0.0.1:9&clean&weather=clear&time=${t}&${S.q}${mode === 'blob' ? '&pedshadow=blob' : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
  await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {});
  await wait(S.settle);
  if (S.foot) { await p.keyboard.press('KeyE'); await wait(800); await p.keyboard.down('KeyW'); await wait(1200); await p.keyboard.up('KeyW'); await wait(1200); }
  const f = `${sc}-${t}-${mode}`;
  await p.screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 92 });
  if (arg('dump', false)) console.log(JSON.stringify(await p.evaluate(() => { const o = {}; window.game.scene.traverse(m => { if (/crowd|shadow|sfida/.test(m.name || '')) o[m.name] = { vis: m.visible, n: m.geometry?.instanceCount, ro: m.renderOrder, y: m.position.y }; }); const d = window.__peds.dbg; o.sA = Array.from(d.sA.array.slice(0, 12)).map(v => +v.toFixed(2)); o.sB = Array.from(d.sB.array.slice(0, 12)).map(v => +v.toFixed(2)); o.sP = Array.from(d.sPos.array.slice(0, 9)).map(v => +v.toFixed(2)); o.car = [window.game.car.x, window.game.car.z]; return o; })));
  if (perf) {   // frame time with the CPU slowed four times (the usual stand-in for a phone): blob, outline and no shadows at all, switched inside the same page and scene, six rounds of 2 s each (two page loads never compare)
    const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await wait(1500);
    res[f] = await p.evaluate(async () => {
      const d = window.__peds.dbg, m = d.shadowMat, gl = window.game.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const set = k => { if (k === 'sil') m.defines.SIL = 1; else delete m.defines.SIL; m.needsUpdate = true; d.shadows.material = d.sShadows.material = m; window.__noPedShadow = k === 'off'; d.shadows.layers.set(k === 'off' ? 5 : 0); d.sShadows.layers.set(k === 'off' ? 5 : 0); };
      const run = ms => new Promise(r => { const ts = []; let t0 = performance.now(), end = t0 + ms; const step = t => { ts.push(t - t0); t0 = t; if (t < end) requestAnimationFrame(step); else r(ts.slice(3)); }; requestAnimationFrame(step); });
      const acc = { blob: [], sil: [], off: [] };
      for (let i = 0; i < 6; i++) for (const k of ['blob', 'sil', 'off']) { set(k); await run(300); acc[k].push(...await run(2000)); }
      set('sil'); const o = { crowd: d.shadows.geometry.instanceCount + d.sShadows.geometry.instanceCount, gpuTimer: !!ext };
      for (const k in acc) { const a = acc[k].sort((x, y) => x - y); o[k] = { mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), med: +a[a.length >> 1].toFixed(2), n: a.length }; }
      return o; });
  }
  console.log(f, JSON.stringify(res[f] || {}), errs.length ? errs.slice(0, 3) : ''); await p.close();
}
if (perf) fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify(res, null, 1));
await b.close(); srv.server.close(); process.exit(0);
