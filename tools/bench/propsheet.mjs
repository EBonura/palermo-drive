// One picture per prop model and distance (the nearest point of the model at 3, 10, 30 m from a driver's eye), and the triangle count of every model and its far versions. node propsheet.mjs --out DIR [--root DIR] [--models a,b] [--dists 3,10,30] [--far] (--far draws the .lo version)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), phone = !!arg('phone', false);
const SP = String(arg('models', 'bin_over,bin_big,mega0,mega_burnt0,bag_pile3,bag_pile2,bag_pile1,bag_pile0,rubble2,rubble1,planter1,pot0,pot2,cafe_set,cafe_set_b,signal_arm,candelabra,smart,van')).split(','), LEVEL = arg('level', 'auto'), MOD = String(arg('module', 'props.js'));
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 1 } : { width: 960, height: 540, deviceScaleFactor: 2 });
p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
await p.goto(base + `?help=0&debug&play&p2p=off&clean${phone ? '&gfx=low' : ''}&campos=-1385,46,-4250&look=-1405,52,-4266`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); await wait(8000);
await p.evaluate(async (base, MOD) => {
  const THREE = await import('three'), PR = await import(base + 'src/props/' + MOD), TM = await import(base + 'assets/traffic/models.js'), G = window.game;
  const mats = { std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), dbl: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), veh: TM.makeMaterial() };
  G.scene.traverse(o => { if (o.isInstancedMesh && /^prop_(signal_arm|signal)$/.test(o.name) && !mats.sig) mats.sig = o.material; });
  const cam = G.camera, look = cam.lookAt.bind(cam); cam.position.set(1070, 30, -1500); look(1070, 30, -1600); cam.position.set = () => cam.position; cam.lookAt = () => {}; window.__look = look;
  window.__ts = { THREE, M: PR.PROP_MODELS, mats, cur: null };
}, base, MOD);
const cnt = await p.evaluate(() => Object.fromEntries(Object.entries(window.__ts.M).map(([n, m]) => [n, [m.geo, m.lo, m.lo2].map(g => g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0)])));
fs.writeFileSync(path.join(OUT, 'tris.json'), JSON.stringify(cnt, null, 1));
const EYE = +arg('eye', 1.3), DISTS = String(arg('dists', '3,10,30')).split(',').map(Number);
for (const sp of SP) {
  const files = [];
  for (const d of DISTS) {
    const ok = await p.evaluate((sp, d, EYE, LEVEL) => {
      const { THREE, M, mats } = window.__ts, G = window.game; if (window.__ts.cur) G.scene.remove(window.__ts.cur);
      if (!window.__ts.floor) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f6d68', roughness: 1 })); fl.receiveShadow = true; fl.position.set(1070, 30 - EYE - 0.02, -1500 - 150); G.scene.add(fl); window.__ts.floor = fl; }
      const m = M[sp]; if (!m) return false; const want = LEVEL === 'auto' ? (d >= (m.d2 || 140) ? 2 : d >= (m.d1 || 40) ? 1 : 0) : +LEVEL, geo = (want >= 2 && m.lo2) || (want >= 1 && m.lo) || m.geo; geo.computeBoundingBox(); const bb = geo.boundingBox;
      const im = new THREE.InstancedMesh(geo, mats[m.mat] || mats.std, 1); im.frustumCulled = false; im.userData.noFade = true;
      im.castShadow = true; im.receiveShadow = true;
      im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1070 - (bb.min.x + bb.max.x) / 2, 30 - EYE, -1500 - d - bb.max.z)); im.setColorAt(0, m.mat === 'veh' ? new THREE.Color('#b33') : new THREE.Color(1, 1, 1)); im.instanceMatrix.needsUpdate = true;
      G.scene.add(im); window.__ts.cur = im; window.__look(1070, 30 - EYE + Math.min(1.0, (bb.max.y) * 0.45), -1500 - d - bb.max.z * 0.5);
      return true;
    }, sp, d, EYE, LEVEL);
    if (!ok) { console.log('no model', sp); break; }
    await wait(500);
    const f = path.join(OUT, `${sp}-${d}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); files.push(f);
  }
  console.log(sp, 'tris full/lo/lo2', (cnt[sp] || []).join('/'));
}
await b.close(); srv.server.close(); process.exit(0);
