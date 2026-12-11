// Same picture? Two levels of one thing drawn in one page, in one animation frame, from the same fixed camera, and where the pictures differ. Run it with
//   ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node tools/bench/lodstills.mjs --what boats --out DIR [--phone] [--pose name]
// --what boats: every gozzo and yacht full (sea.boatFar(1e9)) against the far boats from 800 m (the shipped setting, or --far N), and from 800 m; prints per pose how many boats are in view beyond the far distance, the pixels that differ
// by more than 2 and by more than 8 levels of 255 and the largest difference, and writes <pose>-full.png, -lod.png, -diff.png (differences x 8 on black), plus a 4x crop of the busiest spot of the difference.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), phone = !!arg('phone', false), FAR = +arg('far', 800), only = arg('pose', '');
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const POSES = JSON.parse(arg('poses', 'null')) || {
  basin_from_roof: { at: '15,6,0', cam: '150,70,-250', look: '650,0,-600' },
  basin_from_quay: { at: '15,6,0', cam: '300,25,-420', look: '700,0,-640' },
  foro_italico: { at: '15,6,0', cam: '400,40,-100', look: '1000,0,-500' },
  qc_roof_sea: { at: '15,6,0', cam: '0,70,0', look: '1000,0,-420' },
  qc_roof_sea_far: { at: '15,6,0', cam: '-250,90,-60', look: '1000,0,-500' },
  port_ferries: { at: '15,6,0', cam: '0,120,-900', look: '500,0,-1450' },
};
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const cmp = await b.newPage();
for (const [name, P] of Object.entries(POSES)) {
  if (only && only !== name) continue;
  const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
  await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1 });
  await p.goto(base + `?help=0&debug&play&p2p=off&peds=0&clean&weather=clear&time=12&at=${P.at}&campos=${P.cam}&look=${P.look}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 }); await wait(3000);
  await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); await wait(9000);
  const shots = await p.evaluate(async FAR => {
    const G = window.game, T = await import('three'), cv = G.renderer.domElement, cam = G.camera;
    const grab = () => new Promise(res => requestAnimationFrame(() => { res(null); }));
    await grab();
    const out = {}, fr = new T.Frustum(); cam.updateMatrixWorld(); fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let boats = 0, near = 0, tris = [0, 0], dmin = 1e9, dmax = 0; const pts = [];
    G.scene.traverse(o => { if (!o.isInstancedMesh || !o.geometry.attributes.iCol1 || !o.visible) return; const g = o.geometry, per = (g.index ? g.index.count : g.attributes.position.count) / 3; for (let i = 0; i < o.count; i++) { const e = o.instanceMatrix.array, x = e[i * 16 + 12], y = e[i * 16 + 13], z = e[i * 16 + 14], d = Math.hypot(x - cam.position.x, z - cam.position.z); if (per > 150 && per < 400 && fr.containsPoint(new T.Vector3(x, y, z))) { boats++; if (d < FAR) near++; dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); } } });
    const R = G.renderer;
    G.sea.boatFar(1e9); R.render(G.scene, cam); out.full = cv.toDataURL('image/png'); G.sea.boatFar(1e9); R.render(G.scene, cam); out.again = cv.toDataURL('image/png');
    R.info.reset?.(); G.sea.boatFar(FAR); R.render(G.scene, cam); out.lod = cv.toDataURL('image/png');
    R.info.autoReset = false; R.info.reset(); R.render(G.scene, cam); const t1 = R.info.render.triangles; R.info.autoReset = true;
    G.sea.boatFar(1e9); R.info.autoReset = false; R.info.reset(); R.render(G.scene, cam); const t2 = R.info.render.triangles; R.info.autoReset = true; G.sea.boatFar(FAR);
    out.stat = { fullBoatsInView: boats, nearerThanFar: near, dmin: Math.round(dmin), dmax: Math.round(dmax), trisLod: t1, trisFull: t2 };
    return out;
  }, FAR);
  if (arg('frames', false)) {   // frame time at a slowed CPU (--cpu N, 4 is a phone), the two levels in turn in the same page: the mean and the 95th percentile of 150 animation frames, 4 rounds each
    const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: +arg('cpu', 4) }); await wait(1000);
    const run = () => p.evaluate(() => new Promise(res => { const d = []; let l = performance.now(); const f = () => { const n = performance.now(); d.push(n - l); l = n; d.length < 150 ? requestAnimationFrame(f) : res(d); }; requestAnimationFrame(f); }).then(d => { d.shift(); d.sort((a, b) => a - b); return [d.reduce((a, b) => a + b, 0) / d.length, d[Math.floor(d.length * 0.95)]]; }));
    const acc = { full: [], lod: [] };
    for (let k = 0; k < 4; k++) for (const lv of ['full', 'lod']) { await p.evaluate((lv, FAR) => window.game.sea.boatFar(lv === 'full' ? 1e9 : FAR), lv, FAR); await wait(800); acc[lv].push(await run()); }
    const m = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => Math.sqrt(m(a.map(v => (v - m(a)) ** 2)));
    for (const lv of ['full', 'lod']) console.log(name.padEnd(18), 'cpu x' + arg('cpu', 4), lv.padEnd(5), 'frame mean', m(acc[lv].map(x => x[0])).toFixed(2), '+-', sd(acc[lv].map(x => x[0])).toFixed(2), 'ms, p95', m(acc[lv].map(x => x[1])).toFixed(2));
    await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  fs.writeFileSync(path.join(OUT, name + '-full.png'), Buffer.from(shots.full.split(',')[1], 'base64')); fs.writeFileSync(path.join(OUT, name + '-lod.png'), Buffer.from(shots.lod.split(',')[1], 'base64'));
  const noise = await cmp.evaluate(async (ua, ub) => {   // the same level twice: what moves on its own between two renders
    const img = u => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = u; });
    const [ia, ib] = [await img(ua), await img(ub)], w = ia.width, h = ia.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h); let n = 0;
    for (let i = 0; i < da.data.length; i += 4) if (Math.max(Math.abs(da.data[i] - db.data[i]), Math.abs(da.data[i + 1] - db.data[i + 1]), Math.abs(da.data[i + 2] - db.data[i + 2])) > 8) n++;
    return n;
  }, shots.full, shots.again);
  const r = await cmp.evaluate(async (ua, ub) => {
    const img = u => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = u; });
    const [ia, ib] = [await img(ua), await img(ub)], w = ia.width, h = ia.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h), o = g.createImageData(w, h);
    let over2 = 0, over8 = 0, max = 0, sum = 0, bx = 0, bz = 0, bw = 0; const cell = new Map();
    for (let i = 0; i < da.data.length; i += 4) { const d = Math.max(Math.abs(da.data[i] - db.data[i]), Math.abs(da.data[i + 1] - db.data[i + 1]), Math.abs(da.data[i + 2] - db.data[i + 2])); sum += d; if (d > 2) { over2++; const k = (((i / 4) % w) >> 6) + ',' + (((i / 4 / w) | 0) >> 6); cell.set(k, (cell.get(k) || 0) + d); } if (d > 8) over8++; if (d > max) max = d; o.data[i] = o.data[i + 1] = o.data[i + 2] = Math.min(255, d * 8); o.data[i + 3] = 255; }
    let bk = null, bv = 0; for (const [k, v] of cell) if (v > bv) { bv = v; bk = k; }
    g.putImageData(o, 0, 0); const diff = c.toDataURL('image/png');
    let crop = null; if (bk) { const [cx, cy] = bk.split(',').map(Number), x0 = Math.max(0, cx * 64 - 32), y0 = Math.max(0, cy * 64 - 32), c2 = document.createElement('canvas'); c2.width = 128 * 4 * 2; c2.height = 128 * 4; const g2 = c2.getContext('2d'); g2.imageSmoothingEnabled = false; g2.drawImage(ia, x0, y0, 128, 128, 0, 0, 512, 512); g2.drawImage(ib, x0, y0, 128, 128, 512, 0, 512, 512); crop = c2.toDataURL('image/png'); }
    return { w, h, over2, over8, max, mean: sum / (w * h), diff, crop };
  }, shots.full, shots.lod);
  fs.writeFileSync(path.join(OUT, name + '-diff.png'), Buffer.from(r.diff.split(',')[1], 'base64')); if (r.crop) fs.writeFileSync(path.join(OUT, name + '-crop.png'), Buffer.from(r.crop.split(',')[1], 'base64'));
  console.log(name.padEnd(18), `${r.w}x${r.h}`, 'boats beyond view/near', JSON.stringify(shots.stat), 'over 2:', r.over2, 'over 8:', r.over8, '(same level twice:', noise, ') max', r.max, 'mean', r.mean.toFixed(5));
  await p.close();
}
await b.close(); srv.server.close(); process.exit(0);
