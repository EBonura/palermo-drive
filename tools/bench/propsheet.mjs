// One picture per prop model and distance (the nearest point of the model at 3, 10, 30 m from a driver's eye), and the triangle count of every model and its far versions. node propsheet.mjs --out DIR [--root DIR] [--models a,b] [--dists 3,10,30] [--fit] [--models all] [--level auto|0..5] (street models have six tiers, others up to three)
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
await p.goto(base + `?help=0&debug&play&p2p=off&clean&campos=-1385,46,-4250&look=-1405,52,-4266`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); await wait(8000);
await p.evaluate(async (base, MOD) => {
  const THREE = await import('three'), PR = await import(base + 'src/props/' + MOD), TM = await import(base + 'assets/traffic/models.js'), G = window.game;
  const mats = { std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), dbl: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), veh: TM.makeMaterial() };
  G.scene.traverse(o => { if (o.isInstancedMesh && /^prop_(signal_arm|signal)$/.test(o.name) && !mats.sig) mats.sig = o.material; });
  const cam = G.camera, look = cam.lookAt.bind(cam); cam.position.set(1070, 30, -1500); look(1070, 30, -1600); cam.position.set = () => cam.position; cam.lookAt = () => {}; window.__look = look;
  // Old comparison modules may expose only their models. The current
  // registry also supplies the game's textured materials and cutouts.
  const detail = PR.prepareProp && await import(base + 'src/vehicles/detail.js');
  if (detail) for (const name of Object.keys(PR.PROP_MODELS)) PR.prepareProp(name);
  window.__ts = { THREE, detail, scrubBatch: PR.scrubBatch, M: PR.PROP_MODELS, mats: PR.PROP_MATERIALS || mats, cur: null };
}, base, MOD);
const cnt = await p.evaluate(() => Object.fromEntries(Object.entries(window.__ts.M).map(([n, m]) => [n, (m.streetLevels || [m.geo, m.lo, m.lo2]).map(g => g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0)])));
fs.writeFileSync(path.join(OUT, 'tris.json'), JSON.stringify(cnt, null, 1));
const FIT = !!arg('fit', false), EYE = +arg('eye', 1.3), DISTS = FIT ? ['fit'] : String(arg('dists', '3,10,30')).split(',').map(Number);
for (const sp of SP[0] === "all" ? Object.keys(cnt) : SP) {

  for (const d of DISTS) {
    const ok = await p.evaluate((sp, d, EYE, LEVEL) => {
      const { THREE, M, mats } = window.__ts, G = window.game; if (window.__ts.cur) {
        const old = window.__ts.cur;
        G.scene.remove(old);
        if (old.isInstancedMesh) old.dispose(); else old.geometry.dispose();
      }
      if (!window.__ts.floor) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f6d68', roughness: 1 })); fl.receiveShadow = true; fl.position.set(1070, 30 - EYE - 0.02, -1500 - 150); G.scene.add(fl); window.__ts.floor = fl; }
      const m = M[sp]; if (!m) return false;
      // Anchor every tier to the same point so size changes show up in comparisons.
      m.geo.computeBoundingBox();
      const bb = m.geo.boundingBox; let x = 1070 - (bb.min.x + bb.max.x) / 2, y = 30 - EYE, z = -1500 - d - bb.max.z;
      const fit = d === 'fit', yaw = fit ? .58 : 0;
      if (fit) {
        const box = bb.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
        const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
        const tilt = .22, c = Math.cos(tilt), s = Math.sin(tilt);
        const range = .5 * (size.z*c + size.y*s + 1.22 * G.camera.projectionMatrix.elements[5] *
          Math.max(size.y*c + size.z*s, size.x/G.camera.aspect));
        x = 1070 - center.x; y = 30 - s*range - center.y; z = -1500 - c*range - center.z;
        window.__ts.floor.position.y = y + box.min.y - .005;
        window.__look(1070, y + center.y, z + center.z);
      } else window.__look(1070, y + Math.min(1, bb.max.y * .45), -1500 - d - bb.max.z * .5);
      G.camera.updateMatrixWorld(true);
      const { detail } = window.__ts;
      const tier = LEVEL !== 'auto' ? +LEVEL : fit ? 0 : m.streetLevels && detail
        ? detail.vehicleTier(255, detail.vehicleSpan(m.geo), x, y, z, G.camera)
        : d >= (m.d2 || 140) ? 2 : d >= (m.d1 || 40) ? 1 : 0;
      const geo = m.streetLevels?.[tier] || (tier >= 2 && m.lo2) || (tier >= 1 && m.lo) || m.geo;
      const mat = m.finish || (geo.userData.solidTree && mats.solidTree) || mats[m.mat] || mats.std;
      let im;
      if (m.mat === 'sprite' && window.__ts.scrubBatch) {
        im = window.__ts.scrubBatch({m:[x,y,z,0,1], c:[1,1,1]});
      } else {
        if (m.mat === 'poster') mat.userData.need?.({ over: () => false })?.next();
        im = new THREE.InstancedMesh(geo, mat, 1);
        im.setMatrixAt(0, new THREE.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
        im.setColorAt(0, m.paletteOffset || (m.mat === 'veh' ? new THREE.Color('#b33') :
          m.mat === 'poster' ? new THREE.Color(.5/16,0,0) : new THREE.Color(1,1,1)));
        im.castShadow = true;
      }
      im.frustumCulled = false; im.userData.noFade = true; im.receiveShadow = true;
      G.scene.add(im); window.__ts.cur = im;
      return { tier, triangles: (geo.index || geo.attributes.position).count / 3 };
    }, sp, d, EYE, LEVEL);
    if (!ok) { console.log('no model', sp); break; }
    console.log(sp, d, ok);
    await wait(500);
    const f = path.join(OUT, `${sp}-${d}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 88 });
  }
  console.log(sp, 'tris by level', (cnt[sp] || []).join('/'));
}
await b.close(); srv.server.close(); process.exit(0);
