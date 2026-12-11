// Landmark models in a view: the triangles and draw calls they take against everything in the frustum, and a still. Run it with
//   ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node tools/bench/lmlod.mjs --out DIR [--flag nolmlod] [--phone] [--view name] [--heavy]
// --heavy builds every landmark once in the page and lists the 20 with most triangles (and how many of those are small parts, see src/landmarks/lmc-lod.js).
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), flag = arg('flag', ''), phone = !!arg('phone', false), only = arg('view', ''), tag = arg('tag', '');
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
export const VIEWS = JSON.parse(fs.readFileSync(path.join(HERE, 'lmlod-views.json'), 'utf8'));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const COUNT = async () => {
  const G = window.game, cam = G.camera, sc = G.scene, R = G.renderer;
  cam.updateMatrixWorld(); const fr = new window.__THREE.Frustum(), pm = new window.__THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
  const out = { lm: { calls: 0, tris: 0, meshes: 0 }, all: { calls: 0, tris: 0 }, byModel: {} }, sph = new window.__THREE.Sphere();
  sc.traverseVisible(o => {
    if (!o.isMesh || !o.geometry) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(sph)) return;
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3, calls = Array.isArray(o.material) ? o.material.length : 1;
    out.all.calls += 1; out.all.tris += tris;
    if (o.parent?.userData.lm) { out.lm.calls += 1; out.lm.tris += tris; const m = out.byModel[o.parent.name] ||= { calls: 0, tris: 0 }; m.calls++; m.tris += tris; }
  });
  out.top = Object.entries(out.byModel).sort((a, c) => c[1].tris - a[1].tris).slice(0, 5).map(([n, v]) => n + ' ' + v.tris);
  delete out.byModel; return out;
};
if (arg('heavy', false)) {   // every landmark built once in a page: triangles and meshes of the base and of the detail, and the size histogram by material
  const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
  await p.evaluateOnNewDocument(() => { globalThis.__lmStat = {}; });
  await p.goto(base + `?help=0&debug&play&p2p=off&clean${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
  const r = await p.evaluate(async () => {
    const A = await import('/src/landmarks/landmarks-city.js'), C = await import('/src/landmarks/landmarks.js'), kit = await import('/src/landmarks/lmc-kit.js');
    const rows = [], ctx = { skip: new Set() };
    for (const l of [...C.CENTRO_LANDMARKS, ...A.CITY_LANDMARKS]) {
      try {
        const t0 = performance.now(), g = l.build(ctx); if (!g) continue; const ms = performance.now() - t0;
        let bt = 0, dt = 0, bc = 0, dc = 0; g.traverse(m => { if (!m.isMesh) return; const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; if (m.userData.lmDet) { dt += n; dc++; } else { bt += n; bc++; } });
        rows.push([l.name, Math.round(bt), Math.round(dt), bc, dc, +ms.toFixed(1)]);
        g.traverse(m => m.geometry?.dispose());
      } catch (e) { rows.push([l.name, 'ERR ' + String(e).slice(0, 80)]); }
    }
    return { rows, stat: globalThis.__lmStat };
  });
  fs.writeFileSync(path.join(OUT, 'heavy' + (flag ? '-' + flag : '') + '.json'), JSON.stringify(r));
  const ok = r.rows.filter(x => typeof x[1] === 'number'), tot = ok.reduce((a, x) => a + x[1] + x[2], 0), det = ok.reduce((a, x) => a + x[2], 0);
  console.log('models', ok.length, 'of', r.rows.length, 'tris', tot, 'in detail', det, 'meshes base', ok.reduce((a, x) => a + x[3], 0), 'detail', ok.reduce((a, x) => a + x[4], 0));
  console.log('20 heaviest (name, base tris, detail tris, base meshes, detail meshes, build ms):'); for (const x of ok.sort((a, c) => (c[1] + c[2]) - (a[1] + a[2])).slice(0, 20)) console.log(' ', JSON.stringify(x));
  console.log('errors', r.rows.filter(x => typeof x[1] !== 'number').length, 'build ms total', ok.reduce((a, x) => a + x[5], 0).toFixed(0));
  const ks = Object.entries(r.stat).filter(([k]) => k !== '__m').sort((a, c) => c[1].tris - a[1].tris).slice(0, 25); console.log('materials by triangles (key, tris, alpha, histogram by longest side <0.5 <1 <1.5 <2 <3 <5 <10 more):'); for (const [k, v] of ks) console.log(' ', k, Math.round(v.tris), v.alpha, v.h.map(Math.round).join(' '));
  await b.close(); srv.server.close(); process.exit(0);
}
const results = {};
for (const [name, q] of Object.entries(VIEWS)) {
  if (name === '_heavy' || (only && only !== name)) continue;
  const p = await b.newPage(), errs = [];
  try {
  await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { width: 1280, height: 720 });
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  await p.goto(base + `?help=0&debug&play&p2p=off&clean&${q}${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
  await wait(3000);
  await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {});
  await wait(7000);
  await p.evaluate(async () => { window.__THREE = (await import('three')); }).catch(() => {});
  const r = await p.evaluate(COUNT).catch(e => ({ err: String(e).slice(0, 200) }));
  const info = await p.evaluate(() => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => { const i = window.game.renderer.info.render; res({ calls: i.calls, tris: i.triangles }); }))));
  await p.screenshot({ path: path.join(OUT, name + (phone ? '-phone' : '') + (tag ? '-' + tag : '') + '.jpg'), type: 'jpeg', quality: 90 });
  results[name] = { ...r, renderer: info, errs: errs.slice(0, 3) };
  console.log(name, JSON.stringify(results[name]));
  } catch (e) { console.log(name, 'FAILED', String(e).slice(0, 100)); }
  await p.close();
}
fs.writeFileSync(path.join(OUT, 'counts' + (phone ? '-phone' : '') + (tag ? '-' + tag : '') + '.json'), JSON.stringify(results, null, 1));
await b.close(); srv.server.close(); process.exit(0);
