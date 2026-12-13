// The card that asks a passer-by to join somebody else's Sciarra (src/sciarra/join-banner.js): a made-up fighter on foot with a Sciarra open (info byte 0x80), the passer-by far, then just inside the ring.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/joinbanner.mjs --root <dist> [--shots <dir>] [--phone]
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', ''), phone = process.argv.includes('--phone');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start();
try {
  const B = await player(h, { name: 'Bob', x: 160, z: -190, th: 0, size: phone ? [844, 390] : [900, 500], phone, isolated: true, extra: 'cloud=off' });
  await B.page.keyboard.press('KeyE'); await sleep(1500);   // on foot
  if (phone) await B.page.evaluate(() => { window.game.car.onFoot = true; });
  const info = () => B.page.evaluate(() => { const e = document.querySelector('#pd-join'); return e && { on: e.classList.contains('on'), near: e.classList.contains('near'), q: e.querySelector('.jb-q').textContent, s: e.querySelector('.jb-s').textContent, d: e.querySelector('.jb-d').textContent }; });
  // a fighter 34 m ahead, on his mark; the puppet keeps itself alive with move()
  await B.page.evaluate(() => {
    const c = window.game.car, th = 0, fx = c.x + 5, fz = c.z + 34;
    const pp = window.__p2p.puppet(901, 'Salvo', 'foot', 0); window.__pup = pp;
    const p = window.__p2p.peers.get(901); p.fight = 0x80; p.th = th; p.fightRoll = 0; p.fightFl = 7;
    window.__pupT = setInterval(() => { p.fight = 0x80; p.th = th; p.x = fx; p.z = fz; p.fightRoll = 0; p.fightFl = 7; pp.move({ x: fx, z: fz, th, v: 0, h: 0 }); }, 100);
  });
  ok('far: the card is up with the name and a distance', !!(await until(async () => { const i = await info(); return i && i.on && /Salvo/.test(i.q) && /\d+ m/.test(i.d); }, 20000, 300)), JSON.stringify(await info()));
  await sleep(800); if (shots) await B.page.screenshot({ path: `${shots}/join-far${phone ? '-phone' : ''}.png` });
  // walk up to the ring: on the far side from the foe, beyond slap reach
  await B.page.evaluate(() => { const c = window.game.car; c.x = c.x + 5; c.z = c.z + 34 - 1.8; c.th = 0; });
  ok('near: the ring offers a join button', !!(await until(async () => { const i = await info(); return i && i.on && i.near && /Trasi|Join/.test(i.s); }, 20000, 300)), JSON.stringify(await info()));
  await sleep(800); if (shots) await B.page.screenshot({ path: `${shots}/join-near${phone ? '-phone' : ''}.png` });
  await B.page.evaluate(() => { clearInterval(window.__pupT); });
  await B.page.evaluate(() => { window.__p2p.peers.get(901).fight = 0; });
  ok('the fight is over: the card goes', !!(await until(async () => !(await info()).on, 15000, 300)));
  ok('no errors', !B.errs.length, JSON.stringify(B.errs).slice(0, 300));
} finally { await h.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
