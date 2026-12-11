// Shadow stills and caster counts at fixed places and hours, for comparing two checkouts. Run it with
//   ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node tools/bench/shadowshots.mjs --root DIR --out DIR --tag live [--pose a,b] [--time 10,18.3] [--flag x=1]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), flag = arg('flag', ''), tag = arg('tag', 'x');
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
// A pose is a named spot of the game (?spot=N, src/main.js SPOTS): --prep reads where the car lands there and writes poses.json, the stills then put the car exactly there with a camera pinned behind it.
const SPOT = { quattrocanti: 1, massimo: 2, cattedrale: 3, stazione: 7, marina: 9, politeama: 13, liberta: 14, mondello: 19, giardino: 25, ballaro: 35 };
const PJ = path.join(OUT, 'poses.json'), prep = !!arg('prep', false), POSES = prep ? {} : JSON.parse(fs.readFileSync(PJ, 'utf8'));
const poses = String(arg('pose', Object.keys(prep ? SPOT : POSES).join(','))).split(','), times = String(arg('time', '9.5,17.5,22')).split(','), foot = !!arg('foot', false), drive = !!arg('drive', false), phone = !!arg('phone', false);
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const STATS = () => {
  const G = window.game, sc = G.scene, R = G.renderer, by = {}; let sun = null, hemi = null, n = 0, tris = 0, inst = 0;
  sc.traverse(o => { if (o.isDirectionalLight && o.castShadow && o.name !== 'lean-ghost' && (!sun || o.intensity > sun.intensity)) sun = o; if (o.isHemisphereLight) hemi = o; });
  const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const sp = sun.shadow.camera, cx = sun.target.position.x, cz = sun.target.position.z, half = sp.right;
  sc.traverse(o => {
    if (!o.isMesh || !o.castShadow || !vis(o) || !o.geometry) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const e = o.matrixWorld.elements, s = g.boundingSphere;
    if (!o.isInstancedMesh) { const x = e[12] + s.center.x, z = e[14] + s.center.z; if (Math.abs(x - cx) > half + s.radius || Math.abs(z - cz) > half + s.radius) return; }
    const k = o.isInstancedMesh ? o.count : 1, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * k, key = (o.name || o.parent?.name || o.type).replace(/[-:_ ]?[-\d.,]+.*$/, '') || '?';
    n++; tris += t; inst += k; const r = by[key] ||= { n: 0, tris: 0 }; r.n++; r.tris += t;
  });
  return { hour: G.time?.hour ?? null, casters: n, casterTris: Math.round(tris), sunI: +sun.intensity.toFixed(3), shInt: sun.shadow.intensity, map: sun.shadow.mapSize.x, half, far: sp.far, bias: sun.shadow.bias, nb: sun.shadow.normalBias, hemiI: hemi && +hemi.intensity.toFixed(3), expo: R.toneMappingExposure,
    top: Object.entries(by).sort((a, c) => c[1].tris - a[1].tris).slice(0, 40).map(([k, v]) => `${k} ${v.n}/${Math.round(v.tris)}`) };
};
const all = {};
const ready = async p => { await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 }); await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); };
const Q0 = 'help=0&debug&play&p2p=off&relay=ws://127.0.0.1:9&clean&weather=clear';
if (prep) {
  for (const name of poses) {
    const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
    await p.goto(base + `?${Q0}&time=12&spot=${SPOT[name]}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await ready(p); await wait(3000);
    const c = await p.evaluate(() => { const c = window.game.car; return { x: c.x, y: c.y ?? window.game.groundY(c.x, c.z), z: c.z, th: c.th }; });
    POSES[name] = c; console.log(name, JSON.stringify(c)); await p.close();
  }
  fs.writeFileSync(PJ, JSON.stringify(POSES, null, 1)); await b.close(); srv.server.close(); process.exit(0);
}
const r1 = v => v.toFixed(2);
for (const name of poses) for (const t of times) {
  const c = POSES[name], p = await b.newPage(), errs = [], fx = Math.sin(c.th), fz = Math.cos(c.th), B = +arg('back', 14), U = +arg('up', 7);
  const q = drive ? `at=${r1(c.x)},${r1(c.z)},${c.th.toFixed(4)}` : `at=${r1(c.x)},${r1(c.z)},${c.th.toFixed(4)}&campos=${r1(c.x - fx * B)},${r1(c.y + U)},${r1(c.z - fz * B)}&look=${r1(c.x + fx * 8)},${r1(c.y + 1)},${r1(c.z + fz * 8)}`;
  await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { width: 1280, height: 720 });
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  const tsh = arg('treeshadow', '');   // a trial from outside the game: 'solid' = the leaf cards cast whole, a number = the leaves' cut-out threshold in the shadow pass
  if (tsh) await p.evaluateOnNewDocument(mode => { let dm = null, T = null; const seen = new WeakSet(); setInterval(async () => { const G = window.game; if (!G?.scene) return; T ||= await import('three'); G.scene.traverse(o => { const m = o.material; if (!o.isMesh || seen.has(o) || !m || !m.map || !(m.alphaTest > 0) || !m.vertexColors || !o.castShadow) return; seen.add(o); window.__tsh = (window.__tsh || 0) + 1; if (mode === 'off') o.castShadow = false; else if (mode === 'solid') o.customDepthMaterial = dm ||= new T.MeshDepthMaterial({ side: T.DoubleSide }); else o.customDepthMaterial = dm ||= new T.MeshDepthMaterial({ side: T.DoubleSide, map: m.map, alphaTest: +mode }); }); }, 300); }, tsh);
  await p.goto(base + `?${Q0}&time=${t}&${q}${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await ready(p); await wait(5000);
  if (foot) { await p.keyboard.press('KeyE'); await wait(600); for (const k of ['KeyD', 'KeyW']) { await p.keyboard.down(k); await wait(700); await p.keyboard.up(k); } await wait(1500); }
  const f = `${name}${foot ? '_foot' : ''}${phone ? '_phone' : ''}-${t}-${tag}`;
  if (drive) { await p.screenshot({ path: path.join(OUT, f + '-d0.jpg'), type: 'jpeg', quality: 92 }); await p.evaluate(() => { window.game.keys.KeyW = window.game.keys.ArrowUp = true; }); await p.keyboard.down('KeyW'); for (const k of [1, 2, 3]) { await wait(2500); await p.screenshot({ path: path.join(OUT, f + '-d' + k + '.jpg'), type: 'jpeg', quality: 92 }); } await p.keyboard.up('KeyW'); }
  await p.screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 92 });
  let mask = null;
  if (arg('mask', false)) {   // the same frame with the sun's shadows switched off (their intensity at 0: nothing recompiles), and where the two differ: the share of the picture in cast shadow and a picture of only the shadows
    const A = await p.screenshot({ type: 'png', encoding: 'base64' });
    await p.evaluate(() => window.game.scene.traverse(o => { if (o.isDirectionalLight && o.shadow) { o.shadow.__i = o.shadow.intensity; o.shadow.intensity = 0; } })); await wait(400);
    const Bn = await p.screenshot({ type: 'png', encoding: 'base64' });
    mask = await p.evaluate(async (a, b) => {
      const load = async d => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob()); const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
      const [X, Y] = [await load(a), await load(b)], n = X.width * X.height, out = new ImageData(X.width, X.height); let sh = 0, dark = 0, ground = 0, gsh = 0;
      for (let i = 0; i < n; i++) { const j = i * 4, la = 0.299 * X.data[j] + 0.587 * X.data[j + 1] + 0.114 * X.data[j + 2], lb = 0.299 * Y.data[j] + 0.587 * Y.data[j + 1] + 0.114 * Y.data[j + 2], r = lb > 8 ? la / lb : 1, s = r < 0.93; if (s) { sh++; dark += 1 - r; } const low = i > n * 0.45; if (low) { ground++; if (s) gsh++; } const v = Math.max(0, Math.min(255, 255 * Math.min(1, r))); out.data[j] = out.data[j + 1] = out.data[j + 2] = v; out.data[j + 3] = 255; }
      const c = new OffscreenCanvas(X.width, X.height); c.getContext('2d').putImageData(out, 0, 0); const bl = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), u8 = new Uint8Array(await bl.arrayBuffer()); let bin = ''; for (let k = 0; k < u8.length; k += 8192) bin += String.fromCharCode(...u8.subarray(k, k + 8192));
      return { share: +(100 * sh / n).toFixed(1), lower: +(100 * gsh / ground).toFixed(1), depth: +(100 * dark / Math.max(1, sh)).toFixed(1), jpg: btoa(bin) };
    }, A, Bn);
    fs.writeFileSync(path.join(OUT, f + '-mask.jpg'), Buffer.from(mask.jpg, 'base64')); fs.writeFileSync(path.join(OUT, f + '-noshadow.png'), Buffer.from(Bn, 'base64')); delete mask.jpg;
    await p.evaluate(() => window.game.scene.traverse(o => { if (o.isDirectionalLight && o.shadow && o.shadow.__i !== undefined) o.shadow.intensity = o.shadow.__i; }));
  }
  const s = await p.evaluate(STATS).catch(e => ({ err: String(e).slice(0, 200) })); s.onFoot = await p.evaluate(() => !!window.game.car.onFoot); s.tsh = await p.evaluate(() => window.__tsh || 0); if (mask) s.mask = mask; all[f] = s;
  console.log(f, JSON.stringify({ ...s, top: undefined }), errs.length ? errs.slice(0, 2) : ''); await p.close();
}
fs.writeFileSync(path.join(OUT, `stats-${tag}-${Date.now()}.json`), JSON.stringify(all, null, 1));
await b.close(); srv.server.close(); process.exit(0);
