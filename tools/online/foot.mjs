// On foot and in a stolen street car, as the other players see it (src/online/street-codes.js): the info's vehicle byte says on foot (255) or which street
// model (128 + i, its colour in the livery byte), so no relay change. Anna gets out, then takes a street car; Bob, next to her, sees a person, then that car;
// Bob on foot walks into Anna's car and is pushed aside. The wire is checked in Node against the page from before, which must read the new bytes as a lapa.
//   node tools/build/build.mjs --test-relay --out <dist>;  tools/release/withbrowser.sh node tools/online/foot.mjs --root <dist> [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', '');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };

// ---- the bytes, in Node ----
{
  const { FOOT, STREET_MODELS, streetCode, streetModel, packColor, unpackColor } = await import('../../src/online/street-codes.js');
  const { packInfo, readInfo } = await import('../../src/online/wire.js');
  ok('codes: on foot is 255, the street models fit between 128 and 254', FOOT === 255 && streetCode(STREET_MODELS[STREET_MODELS.length - 1]) <= 254 && streetModel(streetCode('punto')) === 'punto' && streetModel(3) === null);
  const c = unpackColor(packColor(0xd23c28)); ok('a colour survives the byte closely enough', Math.abs((c >> 16) - 0xd2) < 40 && Math.abs(((c >> 8) & 255) - 0x3c) < 40, c.toString(16));
  const i = readInfo(packInfo(FOOT, 0, 'Anna'), 0); ok('an info that says on foot reads back', i && i.vehicle === 255 && i.name === 'Anna');
}

const h = await start();
const st = (P, id) => P.page.evaluate(id => { const r = [...window.__p2p.remotes.values()][0]; return r ? { type: r.type, drawn: !!r.model, x: r.pose && Math.round(r.pose.x), z: r.pose && Math.round(r.pose.z) } : null; }, id);
const shot = (P, n) => shots && P.page.screenshot({ path: `${shots}/${n}.png` });
try {
  const A = await player(h, { name: 'Anna', x: 160, z: -190, size: [900, 500], isolated: true, extra: 'cloud=off&parts=swim:galleggianti,fly:ali' });
  const B = await player(h, { name: 'Bob', x: 166, z: -178, th: Math.PI, size: [900, 500], isolated: true, extra: 'cloud=off' });
  ok('Bob draws Anna in her vehicle', !!(await until(async () => (await st(B))?.drawn, 60000, 300)), JSON.stringify(await st(B)));
  const before = (await st(B))?.type;
  await A.page.keyboard.press('KeyE');
  const foot = await until(async () => (await st(B))?.type === 'foot', 15000, 250);
  ok('Anna gets out: Bob sees a person', !!foot, `${before} -> ${JSON.stringify(await st(B))}`);
  if (shots) {   // a picture from Bob, standing some metres off and looking at her
    await B.page.keyboard.press('KeyE'); await sleep(1200);
    const a = await A.page.evaluate(() => [window.game.car.x, window.game.car.z]);
    await B.page.evaluate(([x, z]) => { const c = window.game.car; c.x = x + 7; c.z = z + 3; c.th = Math.atan2(x - c.x, z - c.z) + 0.3; window.game.vehicle.resetFootView?.(); }, a);   // a little to one side, so his own sprite does not hide her
    
    const bp = await B.page.evaluate(() => [window.game.car.x, window.game.car.z, window.game.car.th]);
    await A.page.evaluate(([x, z, th]) => { const c = window.game.car; c.x = x + Math.sin(th + 0.35) * 5; c.z = z + Math.cos(th + 0.35) * 5; c.th = th + 2.4; }, bp);   // in the open, a few metres in front of Bob's camera
    await sleep(2500); await shot(B, 'foot-bob-sees-anna-walking');
    console.log('  walker as Bob draws her', JSON.stringify(await B.page.evaluate(() => { const r = [...window.__p2p.remotes.values()][0], m = r.model, mesh = m.meshes[0], cv = mesh.material.map.image, px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) n++;
      const v = m.root.position.clone().project(window.game.camera); return { painted: n, vis: m.root.visible, alpha: r.alpha, pos: [m.root.position.x, m.root.position.y, m.root.position.z].map(Math.round), screen: [v.x.toFixed(2), v.y.toFixed(2), v.z.toFixed(3)], bob: [window.game.car.x, window.game.car.z].map(Math.round) }; })));
    await B.page.keyboard.press('KeyQ'); await sleep(1200);
  }
  // Anna takes the nearest street car she can (the search of tools: move round until a prompt says there is one)
  const found = await A.page.evaluate(async () => {
    const g = window.game, x0 = g.car.x, z0 = g.car.z;
    for (let r = 3; r < 140; r += 3) for (let a = 0; a < 16; a++) {
      g.car.x = x0 + Math.sin(a / 16 * 6.283) * r; g.car.z = z0 + Math.cos(a / 16 * 6.283) * r;
      await new Promise(res => setTimeout(res, 150));
      const s = g.pedestrianState; if (s.target && s.target !== 'abandoned') return s.targetInfo?.model || s.target;
    }
    return null;
  });
  ok('Anna finds a street vehicle to take', !!found, found);
  if (found) {
    await A.page.keyboard.press('KeyE');
    const where = await A.page.evaluate(() => [window.game.car.x, window.game.car.z, window.game.car.th]);
    await B.page.evaluate(([x, z, th]) => { const c = window.game.car; c.x = x + Math.sin(th) * 9; c.z = z + Math.cos(th) * 9; c.th = th + Math.PI; c.vx = c.vz = 0; }, where);   // Bob in front of her
    const street = await until(async () => /^street:/.test((await st(B))?.type || ''), 15000, 250);
    if (arg('relay','')) {
      const equipped = await until(() => B.page.evaluate(() => !![...window.__p2p.remotes.values()][0]?.model?.root.getObjectByName('street-travel-kit')), 8000, 250);
      ok('Bob sees the travel kit on the borrowed vehicle', !!equipped);
    }
    ok('Bob sees the street vehicle Anna took', !!street, JSON.stringify(await st(B)));
    await B.page.evaluate(([x, z, th]) => { const c = window.game.car; c.x = x + Math.sin(th) * 12 + Math.cos(th) * 4; c.z = z + Math.cos(th) * 12 - Math.sin(th) * 4; c.th = Math.atan2(x - c.x, z - c.z) + 0.25; c.vx = c.vz = 0; window.game.vehicle.resetFootView?.(); }, where);
    await sleep(2500); await shot(B, 'foot-bob-sees-anna-stolen');
    // Bob gets out and walks into the car: he is pushed aside, not through it
    await B.page.keyboard.press('KeyE'); await sleep(1200);
    const res = await B.page.evaluate(async ([x, z]) => {
      const g = window.game, c = g.car;
      for (let i = 0; i < 40; i++) { c.x += (x - c.x) * 0.2; c.z += (z - c.z) * 0.2; await new Promise(r => setTimeout(r, 50)); }
      return Math.hypot(c.x - x, c.z - z);
    }, where);
    ok('Bob on foot cannot stand inside Anna\'s car', res > 0.6, res.toFixed(2) + ' m from its centre');
  }
  ok('no page errors', !A.errs.length && !B.errs.length, JSON.stringify([...A.errs, ...B.errs].slice(0, 3)));
} finally { await h.close(); }
console.log(bad ? `${bad} FAILED` : 'all OK'); process.exit(bad ? 1 : 0);
