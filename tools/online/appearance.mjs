// What another player sees of a player beyond the Garage's vehicle (src/online/appearance.js): their own Autista (on foot as the person, in a vehicle as the driver in the seat) and a custom paint.
// Anna makes a driver and a custom paint; Bob, next to her on a relay of this machine, must end with the same 7 bytes of look, the same paint, the person drawn from that look and the seat picture swapped.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/appearance.mjs --root <dist> [--shots <dir>]
import fs from 'node:fs';
import { start, player, sleep, until, arg } from './lib.mjs';
import { packLook, unpackLook, LOOK_BYTES } from '../../src/sciarra/look-wire.js';
const shots = arg('shots', '');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const manifest = JSON.parse(fs.readFileSync(new URL('../../assets/peds/lpc/driver/driver.json', import.meta.url)));
const SPEC = { v: 1, body: 'female', old: false, skin: 'bronze', eye: 'green', hair: 'long', hairCol: 'red', beard: 'none', glasses: 'round', hat: 'cap', hatCol: 'rosanero', top: 'polo', topCol: 'teal', bottom: 'skirt', botCol: 'maroon', shoes: 'boots', shoeCol: 'black', scarf: true, chain: true, earring: true, tattoo: false, leather: false };
const bytes = packLook(SPEC, manifest);
{   // the 7 bytes lose nothing
  const back = unpackLook(bytes, manifest); ok('a look survives its 7 bytes', Object.keys(SPEC).every(k => k === 'v' || back[k] === SPEC[k]), JSON.stringify(Object.keys(SPEC).filter(k => k !== 'v' && back[k] !== SPEC[k])));
}
const h = await start();
const shot = (P, n) => shots && P.page.screenshot({ path: `${shots}/${n}.png` });
try {
  const A = await player(h, { name: 'Anna', x: 160, z: -190, size: [900, 500], isolated: true, extra: 'cloud=off&veh=vespa&liv=cff3366-ffffff' });
  await A.page.evaluate(spec => { localStorage.setItem('pd.driver', JSON.stringify({ v: 2, eyes: 1, boots: 1, spec, png: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' })); }, SPEC);
  await A.page.reload({ waitUntil: 'domcontentloaded' });
  await A.page.waitForFunction(() => window.game && window.__p2p && !document.querySelector('#loading:not(.gone)'), { timeout: 300000, polling: 250 });
  await A.page.evaluate(() => { const c = window.game.car; c.x = 160; c.z = -190; c.th = 0; c.vx = c.vz = 0; });
  const B = await player(h, { name: 'Bob', x: 166, z: -178, th: Math.PI, size: [900, 500], isolated: true, extra: 'cloud=off' });
  const peer = P => P.page.evaluate(() => { const p = [...window.__p2p.peers.values()][0], r = p && window.__p2p.remotes.get(p.handle); return p && { shown: p.shown, look: p.look && Array.from(p.look).join(), paint: p.paint || null, vehicle: p.vehicle, livery: r && r.livery, seat: r && r.seatFor && r.seatFor.key, tex: !!(r && r.seatTex), type: r && r.type }; });
  ok('they meet', !!(await until(async () => (await peer(B))?.shown, 90000, 300)));
  const want = Array.from(bytes).join();
  const got = await until(async () => { const p = await peer(B); return p && p.look && p.paint ? p : null; }, 20000, 300);
  ok('Bob has the 7 bytes of Anna\'s look', got && got.look === want, got && got.look);
  ok('and her custom paint', got && got.paint === 'cff3366-ffffff', JSON.stringify(got));
  ok('her vespa is drawn in it (not the first stock finish)', got && got.livery === 'cff3366-ffffff', got && String(got.livery));
  ok('the driver in her seat is her own picture', !!(await until(async () => (await peer(B))?.tex, 20000, 300)), JSON.stringify(await peer(B)));
  await B.page.evaluate(() => { const c = window.game.car; c.x = 163; c.z = -183; c.th = Math.PI + 0.5; c.vx = c.vz = 0; });
  await sleep(2500); await shot(B, 'bob-sees-anna-vespa');
  await A.page.keyboard.press('KeyE');
  ok('Anna gets out: Bob sees a person', !!(await until(async () => (await peer(B))?.type === 'foot', 15000, 250)));
  await sleep(3500);
  const a = await A.page.evaluate(() => [window.game.car.x, window.game.car.z]);
  await B.page.evaluate(([x, z]) => { const c = window.game.car; c.x = x + 4.5; c.z = z + 5.5; c.th = Math.atan2(x - c.x, z - c.z) + 0.3; }, a);
  await sleep(2500); await shot(B, 'bob-sees-anna-on-foot');
  const sp = await B.page.evaluate(() => { const r = [...window.__p2p.remotes.values()][0], cv = r.model.meshes[0].material.map.image, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return { painted: n, pk: r.pk }; });
  ok('the walker is painted and its key holds her look', sp.painted > 500 && sp.pk.includes(want.replaceAll(',', ',')), JSON.stringify(sp).slice(0, 120));
  ok('no errors on either page', !A.errs.length && !B.errs.length, JSON.stringify([...A.errs, ...B.errs]).slice(0, 300));
} finally { await h.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
