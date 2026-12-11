// Every two-wheeler another player rides has somebody on it: the Garage's and the stolen street ones.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/riders.mjs --root <dist> [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', '');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(60), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start();
try {
  const at = (name, x, z, th) => player(h, { name, x, z, th, size: [960, 540], isolated: true, extra: 'cloud=off&time=12' });
  const A = await at('Anna', 158, -187, 0), B = await at('Bob', 160, -190, 0);
  const rider = () => B.page.evaluate(() => { const r = [...window.__p2p.remotes.values()][0]; if (!r?.model || !r.shown) return null; let n = 0; r.model.root.traverse(o => { if (o.isMesh && o.onBeforeRender && o.geometry.type === 'PlaneGeometry' && o.visible) n++; }); return { type: r.type, n }; });
  await until(rider, 40000);
  if (shots) await B.page.evaluate(() => { window.game.filmCam = cam => { const q = [...window.__p2p.remotes.values()][0]?.pose; if (!q) return; const y = window.game.groundY(q.x, q.z); cam.position.set(q.x - 3.4, y + 2.4, q.z - 3.4); cam.lookAt(q.x, y + 0.9, q.z); }; });
  for (const [kind, id] of [['garage', 'motorino'], ['garage', 'vespa'], ['garage', 'scooterone'], ['street', 'vespa'], ['street', 'vespaB'], ['street', 'monopattino']]) {
    await A.page.evaluate(([kind, id]) => { const v = window.game.vehicle; if (kind === 'street') v.takeStreetVehicle(id === 'monopattino' ? 'motorino' : 'vespa', { model: id, geometry: v.rig.meshes[0].geometry, material: v.rig.meshes[0].material }); else { v.restoreOwn?.(); window.game.car.type = id; } }, [kind, id]);
    const want = kind === 'street' ? 'street:' + id : id;
    const got = await until(async () => { const r = await rider(); return r && r.type === want ? r : null; }, 12000);
    await sleep(1500);
    ok(`${kind} ${id}: Anna is on it`, got && got.n === 1, JSON.stringify(got || await rider()));
    if (shots) await B.page.screenshot({ path: `${shots}/rider-${kind}-${id}.png`, clip: { x: 240, y: 60, width: 480, height: 360 } });
  }
  ok('Bob: no page errors', !B.errs.filter(e => !/ERR_|Failed to load/.test(e)).length, B.errs.join(' | ').slice(0, 300));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
