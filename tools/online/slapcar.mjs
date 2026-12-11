// A slap on another player's car (src/online/online.js slapHit/onSlap): Anna on foot slaps Bob's car; Bob's car is shoved and rocks. No relay change.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/slapcar.mjs --root <dist> [--shots <dir>]
import fs from 'node:fs';
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', '');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start();
try {
  const A = await player(h, { name: 'Anna', x: 150, z: -196, th: 0, size: [640, 400], isolated: true, extra: 'cloud=off&time=12' });
  const B = await player(h, { name: 'Bob', x: 150, z: -193, th: Math.PI, size: [640, 400], isolated: true, extra: 'cloud=off&time=12' });
  await A.page.bringToFront(); await A.page.keyboard.press('KeyE'); await sleep(3000);
  const spot = await A.page.evaluate(() => [window.game.car.x, window.game.car.z]);
  await A.page.evaluate(([x, z]) => { const c = window.game.car; c.x = x; c.z = z; c.th = 0; c.footViewHeading = 0; }, spot);
  await B.page.evaluate(([x, z]) => { const c = window.game.car; c.x = x; c.z = z + 2.6; c.th = Math.PI; c.vx = c.vz = c.vf = 0; }, spot);
  ok('Anna sees Bob\'s car', !!(await until(() => A.page.evaluate(() => { const r = [...window.__p2p.remotes.values()][0]; return r && r.type !== 'foot' && r.shown && r.pose; }), 30000)));
  await sleep(1500);
  if (shots) await A.page.evaluate(([x, z]) => { window.game.filmCam = cam => { const y = window.game.groundY(x, z); cam.position.set(x + 5.5, y + 2.4, z + 0.2); cam.lookAt(x, y + 0.8, z + 1.3); }; }, spot);
  if (shots) await A.page.addStyleTag({ content: 'body *:not(canvas) { visibility: hidden !important }' });
  let n = 0; const cdp = shots ? await A.page.createCDPSession() : null, times = [];
  if (cdp) { fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true }); cdp.on('Page.screencastFrame', async f => { const name = `${shots}/f${String(n++).padStart(5, '0')}.jpg`; fs.writeFileSync(name, Buffer.from(f.data, 'base64')); times.push([name, f.metadata.timestamp]); await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); }); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 }); }
  const v0 = await B.page.evaluate(() => ({ x: window.game.car.x, z: window.game.car.z }));
  await sleep(1500); const still = await B.page.evaluate(() => ({ x: window.game.car.x, z: window.game.car.z })); const ctrl = Math.hypot(still.x - v0.x, still.z - v0.z);
  await A.page.keyboard.press('KeyF');
  let peak = 0; for (let i = 0; i < 25; i++) { await sleep(60); peak = Math.max(peak, await B.page.evaluate(() => Math.hypot(window.game.car.vx, window.game.car.vz))); }
  await sleep(800); const v1 = await B.page.evaluate(() => ({ x: window.game.car.x, z: window.game.car.z }));
  if (cdp) { await cdp.send('Page.stopScreencast'); fs.writeFileSync(shots + '/list.txt', times.map(([f, t], i) => `file '${f}'\nduration ${((times[i + 1]?.[1] ?? t + 0.033) - t).toFixed(4)}`).join('\n')); }
  ok('Bob\'s car is shoved by Anna\'s slap', Math.hypot(v1.x - still.x, v1.z - still.z) > 0.3 && ctrl < 0.1, `standing ${ctrl.toFixed(2)} m, after the slap ${Math.hypot(v1.x - still.x, v1.z - still.z).toFixed(2)} m`);
  for (const P of [A, B]) ok(P.name + ': no page errors', !P.errs.filter(e => !/ERR_|Failed to load/.test(e)).length, P.errs.join(' | ').slice(0, 300));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
