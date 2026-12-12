// Nothing of another player is left standing when what they are changes (src/online/remotes.js setInfo): out of the vehicle and back in, their own Autista arriving after the
// made-up one was drawn, a street vehicle taken and given back, gone far and come back, gone for good. Bob counts the people and the one-off street vehicles in his scene that
// belong to no player he holds: there must be none at any step (a person was left frozen where they got in, and one for every look that came).
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/ghosts.mjs --root <dist> [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
import fs from 'node:fs';
const shots = arg('shots', ''); if (shots) fs.mkdirSync(shots, { recursive: true });
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start();
// what stands in Bob's scene that looks like a remote player's person or street vehicle, and is no live remote's model
const count = P => P.page.evaluate(() => {
  const live = new Set([...window.__p2p.remotes.values()].map(r => r.model && r.model.root).filter(Boolean));
  let people = 0, street = 0;
  for (const g of window.game.scene.children) {
    if (!g.isGroup || live.has(g) || !g.visible || !g.children.length) continue;
    const c = g.children[0];
    if (c.isMesh && !c.isInstancedMesh && c.geometry?.type === 'PlaneGeometry' && c.renderOrder === 3 && c.material?.map?.image?.width === 64 * 24) people++;
    else if (c.isInstancedMesh && c.count === 1 && c.frustumCulled === false && c.castShadow) street++;
  }
  const r = [...window.__p2p.remotes.values()][0];
  return { people, street, type: r ? r.type : null, shown: !!(r && r.shown), far: !!(r && r.far), remotes: window.__p2p.remotes.size };
});
try {
  const at = (name, x, z, th) => player(h, { name, x, z, th, size: [960, 540], isolated: true, extra: 'cloud=off&time=12' });
  const B = await at('Bob', 160, -190, 0);
  await sleep(2000);
  const base = await count(B);
  const A = await at('Anna', 158, -184, 0);
  const step = async (label, want, ms = 15000) => {
    const got = await until(async () => { const c = await count(B); return want(c) ? c : null; }, ms, 250);
    await sleep(4000);   // (her Autista's 7 bytes come a moment after she is first drawn, and the person is drawn again from them)
    const c = await count(B);
    ok(label, !!got && c.people === base.people && c.street === base.street, JSON.stringify(c) + ' base ' + JSON.stringify({ people: base.people, street: base.street }));
    if (shots) await B.page.screenshot({ path: `${shots}/${label.replace(/\W+/g, '-').slice(0, 40)}.png` });
  };
  await step('Anna in her vehicle: nothing extra in Bob\'s scene', c => c.shown && c.type && c.type !== 'foot', 60000);
  const foot = on => A.page.evaluate(on => window.game.setOnFoot(on), on);
  await foot(true);
  await step('Anna gets out: one person, hers', c => c.type === 'foot');
  await foot(false);
  await step('Anna gets back in: no person left standing', c => c.type && c.type !== 'foot');
  await foot(true);
  await step('out again', c => c.type === 'foot');
  await A.page.evaluate(() => { const v = window.game.vehicle; window.game.setOnFoot(false); v.takeStreetVehicle('vespa', { model: 'vespa', geometry: v.rig.meshes[0].geometry, material: v.rig.meshes[0].material }); });
  await step('Anna takes a street vespa: no person left', c => /^street:/.test(c.type || ''));
  await A.page.evaluate(() => { const v = window.game.vehicle; v.takeStreetVehicle('motorino', { model: 'monopattino', geometry: v.rig.meshes[0].geometry, material: v.rig.meshes[0].material }); });
  await step('she swaps it for another: the first is not left', c => c.type === 'street:monopattino');
  await A.page.evaluate(() => { window.game.vehicle.restoreOwn?.(); });
  await step('back in her own: no street vehicle left', c => c.type && !/^street:|foot/.test(c.type));
  await foot(true);
  await step('on foot once more', c => c.type === 'foot');
  await A.page.evaluate(() => { window.game.car.x += 900; });
  await step('Anna far away (a dot on the maps): nothing left on the street', c => c.far, 20000);
  await A.page.evaluate(() => { window.game.car.x -= 900; });
  await step('Anna back: one person', c => !c.far && c.type === 'foot', 20000);
  await A.page.close();
  await step('Anna leaves the game: nothing left', c => c.remotes === 0, 20000);
  ok('Bob: no page errors', !B.errs.filter(e => !/ERR_|Failed to load/.test(e)).length, B.errs.join(' | ').slice(0, 300));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
