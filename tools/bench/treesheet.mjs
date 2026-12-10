// One contact sheet per tree species: the model as the game draws it at 5, 20, 60 and 150 m (full, full, lo, lo2) in front of a fixed camera. node treesheet.mjs --out DIR [--root DIR] [--phone] [--species a,b]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), phone = !!arg('phone', false);
const SP = String(arg('species', 'plane,stone,ficus,holm,tree,orange,aleppo,jacaranda,palm_fan_a,palm_date_a')).split(',');
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 1 } : { width: 960, height: 540 });
p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
await p.goto(base + `?help=0&debug&play&p2p=off&clean${phone ? '&gfx=low' : ''}&campos=-1385,46,-4250&look=-1405,52,-4266`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); await wait(8000);
await p.evaluate(async (base) => {
  const THREE = await import('three'), TG = await import(base + 'src/props/treegeo.js'), G = window.game;
  let mat = null; G.scene.traverse(o => { if (!mat && o.isInstancedMesh && /^prop_(plane|tree|holm|stone|ficus)/.test(o.name) && o.material) mat = o.material; });
  const cam = G.camera, look = cam.lookAt.bind(cam); cam.position.set(1070, 30, -1500); look(1070, 30, -1600); cam.position.set = () => cam.position; cam.lookAt = () => {}; window.__look = look;
  window.__ts = { THREE, TG, mat: mat || null, cur: null };
}, base);
console.log(await p.evaluate(() => { const n = {}; window.game.scene.traverse(o => { if (o.isInstancedMesh) n[o.name] = (n[o.name] || 0) + 1; }); return JSON.stringify(n).slice(0, 10); }));
await p.evaluate(a => { window.__aim = a; }, +arg('aim', 0));
const have = await p.evaluate(() => !!window.__ts.mat); console.log('material', have);
for (const sp of SP) {
  const files = [];
  const EYE = +arg('eye', 7), DISTS = arg('dists', false) ? String(arg('dists')).split(',').map(x => [+x, false]) : [[5, false], [20, false], [60, true], [150, 2]];
  for (const [d, lvl] of DISTS) {
    await p.evaluate((sp, d, lvl, EYE) => {
      const { THREE, TG, mat } = window.__ts, G = window.game; if (window.__ts.cur) { G.scene.remove(window.__ts.cur); }
      const geo = TG.treeGeo(sp, lvl), im = new THREE.InstancedMesh(geo, mat, 1); im.frustumCulled = false; im.userData.noFade = true;
      im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1070, 30 - EYE, -1500 - d)); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceMatrix.needsUpdate = true;
      G.scene.add(im); window.__ts.cur = im; if (window.__aim) window.__look(1070, 30 - EYE + window.__aim, -1500 - d);
    }, sp, d, lvl, EYE);
    await wait(700);
    const f = path.join(OUT, `${sp}-${d}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); files.push(f);
  }
  const tris = await p.evaluate((sp) => [false, true, 2].map(l => { const g = window.__ts.TG.treeGeo(sp, l); return (g.index ? g.index.count : g.attributes.position.count) / 3; }), sp);
  console.log(sp, 'tris full/lo/lo2', tris.join('/'));
}
await b.close(); srv.server.close(); process.exit(0);
