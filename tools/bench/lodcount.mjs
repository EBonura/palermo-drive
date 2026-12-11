// Triangles and draw calls in the view at named spots, by kind and by distance from the camera, plus a still. Run it with
//   ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node tools/bench/lodcount.mjs --out DIR [--spot 1,14] [--time 12] [--flag nomid] [--root DIR] [--tag x] [--cpu 4]
// Spots are the numbers of SPOTS in src/main.js (1 Quattro Canti, 14 Via Liberta, 19 Mondello, 35 Ballaro). The count walks the visible scene inside the frustum (instanced meshes count every instance
// the draw range lets through); the "renderer" line is three's own count of the last frame (calls, triangles) and is the number to trust for totals.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), flag = arg('flag', ''), tag = arg('tag', 'x'), phone = !!arg('phone', false), cpu = +arg('cpu', 0);
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const spots = String(arg('spot', '1,14')).split(','), times = String(arg('time', '12')).split(',');
const COUNT = async () => {
  const G = window.game, cam = G.camera, sc = G.scene, R = G.renderer, T = await import('three');
  cam.updateMatrixWorld(); const fr = new T.Frustum(); fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const by = {}, sph = new T.Sphere(), cp = cam.position, tot = { calls: 0, tris: 0 };
  const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  sc.traverse(o => {
    if (!o.isMesh || !o.geometry || !vis(o)) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(sph)) return;
    let k = 1; if (o.isInstancedMesh) k = o.count;
    const full = (g.index ? g.index.count : g.attributes.position.count) / 3, dr = g.drawRange, tri = Math.min(full, dr.count === Infinity ? full : dr.count / 3) * k;
    const key = ((o.name || o.parent?.name || o.parent?.parent?.name || o.type) + '').replace(/[-:_ ]?[-\d.,]+.*$/, '') || '?';
    const r = by[key] ||= { n: 0, tris: 0, a: 0, b: 0, c: 0, d: 0, inst: 0 }; r.n++; r.tris += tri; tot.calls++; tot.tris += tri;
    const bn = d => d < 150 ? 'a' : d < 450 ? 'b' : d < 1200 ? 'c' : 'd';
    if (o.isInstancedMesh && o.count > 0 && o.count < 20000) {   // each instance by its own distance (the cell's sphere is a poor guide)
      const e = o.instanceMatrix.array, per = tri / o.count, r0 = g.boundingSphere.center, w = o.matrixWorld.elements; r.inst += o.count;
      for (let i = 0; i < o.count; i++) { const x = e[i * 16 + 12] + (w[12] || 0), z = e[i * 16 + 14] + (w[14] || 0); r[bn(Math.hypot(x - cp.x, z - cp.z))] += per; }
    } else r[bn(Math.hypot(sph.center.x - cp.x, sph.center.z - cp.z) - sph.radius)] += tri;
  });
  const rows = Object.entries(by).sort((a, c) => c[1].tris - a[1].tris).slice(0, +(window.__top || 40)).map(([k, v]) => [k, v.n, Math.round(v.tris), Math.round(v.a), Math.round(v.b), Math.round(v.c), Math.round(v.d), v.inst]);
  return { walked: { calls: tot.calls, tris: Math.round(tot.tris) }, renderer: { calls: R.info.render.calls, tris: R.info.render.triangles }, rows };
};
const all = {};
for (const sp of spots) for (const t of times) {
  const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { width: 1280, height: 720 });
  await p.goto(base + `?help=0&debug&play&p2p=off&relay=ws://127.0.0.1:9&clean&weather=clear&time=${t}&spot=${sp}${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 }); await wait(3000);
  await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); await wait(6000);
  const f = `spot${sp}-${t}-${tag}`; await p.screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 92 });
  const s = await p.evaluate(COUNT); all[f] = s;
  if (cpu) {   // frame time at a slowed CPU: the mean and 95th percentile of 150 animation frames
    const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: cpu }); await wait(1500);
    s.frames = await p.evaluate(() => new Promise(res => { const d = []; let l = performance.now(); const f = () => { const n = performance.now(); d.push(n - l); l = n; d.length < 150 ? requestAnimationFrame(f) : res(d); }; requestAnimationFrame(f); }).then(d => { d.shift(); d.sort((a, c) => a - c); return { mean: +(d.reduce((a, c) => a + c, 0) / d.length).toFixed(2), p50: +d[d.length >> 1].toFixed(2), p95: +d[Math.floor(d.length * 0.95)].toFixed(2) }; }));
    await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  console.log(f, 'renderer', JSON.stringify(s.renderer), 'walked', JSON.stringify(s.walked), s.frames ? 'frames ' + JSON.stringify(s.frames) : '', errs.slice(0, 2).join(' | '));
  if (!arg('quiet', false)) for (const r of s.rows.slice(0, +arg('rows', 22))) console.log('   ', r[0].padEnd(30), String(r[1]).padStart(5), 'tris', String(r[2]).padStart(8), ' <150', String(r[3]).padStart(7), ' 150-450', String(r[4]).padStart(7), ' 450-1200', String(r[5]).padStart(7), ' >1200', String(r[6]).padStart(7), ' inst', r[7]);
  await p.close();
}
fs.writeFileSync(path.join(OUT, `count-${tag}-${Date.now()}.json`), JSON.stringify(all, null, 1));
await b.close(); srv.server.close(); process.exit(0);
