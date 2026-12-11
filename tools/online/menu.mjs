// A player in a menu or the Garage stays on the others' street and map (src/online/online.js sendAway), parked where they were, with the menu badge over them.
// Anna pauses, then opens the Garage and stays past the 30 s idle rule; Bob goes on seeing her. Back in the game the badge goes.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/menu.mjs --root <dist> [--shots <dir>] [--at=x,z]
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', '');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };

const h = await start();
try {
  const [sx, sz] = (process.argv.find(a => a.startsWith('--at=')) || '--at=160,-190').slice(5).split(',').map(Number);
  const at = (name, x, z, th) => player(h, { name, x, z, th, size: [960, 540], isolated: true, extra: 'cloud=off&time=12' });
  const A = await at('Anna', sx, sz + 7, Math.PI / 2), B = await at('Bob', sx, sz, 0);
  const see = () => B.page.evaluate(() => { const r = [...window.__p2p.remotes.values()][0]; return r && r.shown && r.model && r.pose ? { away: !!r.away, badge: !!r.badge, x: +r.pose.x.toFixed(1), z: +r.pose.z.toFixed(1), marker: window.__p2p.remotes.size } : null; });
  const stats = () => A.page.evaluate(() => ({ ...window.__p2p.stats }));
  const shot = async n => shots && B.page.screenshot({ path: `${shots}/${n}.png` });
  const first = await until(see, 40000);
  ok('Bob sees Anna, not in a menu', first && !first.away && !first.badge);
  await sleep(3000); await shot('1-playing');
  await A.page.bringToFront(); await A.page.keyboard.press('Escape');
  const paused = await until(async () => { const s = await see(); return s && s.badge ? s : null; }, 5000);
  ok('Anna pauses: the badge is over her, where she was', paused && Math.hypot(paused.x - first.x, paused.z - first.z) < 1.5, JSON.stringify(paused));
  await sleep(1500); await shot('2-in-menu');
  const s0 = await stats(), t = 20; await sleep(t * 1000); const s1 = await stats();
  console.log(`  Anna in the pause menu, ${t} s: ${s1.tx - s0.tx} frames, ${s1.txBytes - s0.txBytes} bytes up`);
  await A.page.click('#pd-ui [data-hub="garage"]');
  if (shots) await A.page.screenshot({ path: shots + '/anna-garage.png' });
  ok('Anna is in the Garage', !!(await until(() => A.page.evaluate(() => document.documentElement.classList.contains('pd-in-garage')), 8000)));
  await sleep(40000);
  const garaged = await see();
  ok('40 s in the Garage: still there, with the badge', garaged && garaged.badge, JSON.stringify(garaged));
  await shot('3-garage');
  for (let i = 0; i < 4; i++) { await A.page.keyboard.press('Escape'); await sleep(900); if (await A.page.evaluate(() => window.__p2p.gameState() === 'play')) break; }
  const back = await until(async () => { const s = await see(); return s && !s.away && !s.badge ? s : null; }, 6000);
  ok('Back in the game: the badge goes', !!back, JSON.stringify(back || await see()));
  // the cone of light under a player's name goes when the player goes (to a dot on the maps, or off the game): it was left standing
  const cones = () => B.page.evaluate(() => { let n = 0; window.game.scene.traverse(o => { if (o.geometry && o.geometry.type === 'ConeGeometry' && o.renderOrder === 19) n++; }); return n; });
  ok('one cone of light while Anna is near', (await cones()) === 1);
  await A.page.evaluate(() => { window.game.car.x += 900; });
  ok('Anna drives far off: no cone is left behind', !!(await until(async () => (await cones()) === 0, 10000)), 'cones ' + await cones());
  await A.page.evaluate(() => { window.game.car.x -= 900; });
  ok('Anna comes back: the cone again', !!(await until(async () => (await cones()) === 1, 10000)));
  await A.page.close();
  ok('Anna leaves the game: no cone is left behind', !!(await until(async () => (await cones()) === 0, 15000)), 'cones ' + await cones());
  for (const P of [B]) ok(P.name + ': no page errors', !P.errs.filter(e => !/ERR_|Failed to load/.test(e)).length, P.errs.join(' | ').slice(0, 300));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
