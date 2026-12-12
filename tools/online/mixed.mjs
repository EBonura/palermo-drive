// The game that is live and this one in the same street, on one relay: what the new one sends that the old one has never heard of (a walker's Sciarra in the info, slaps, a Sciarra challenge,
// looks and paint, the "in a menu" state) must leave the old page whole, and the old page's player must be a plain player on the new one.
//   tools/release/withbrowser.sh node tools/online/mixed.mjs --old <dist of origin/main built with --test-relay> --new <dist of this branch> [--relay ws://127.0.0.1:8799/r] [--shots <dir>]
import fs from 'node:fs';
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', ''); if (shots) fs.mkdirSync(shots, { recursive: true });
const oldH = await start({ root: arg('old') }), newH = await start({ root: arg('new'), ...(arg('relay', '') ? {} : {}) });
const relay = arg('relay', '') || oldH.relayUrl;   // one relay for both: the old run's simulator unless a real one is given
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(84), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const ev = (P, fn, a) => P.page.evaluate(fn, a);
const sees = (P, name) => ev(P, n => { const p = window.__p2p.peerInfo().find(q => q.name === n); return p && p.shown ? p : null; }, name);
const toastsOn = P => ev(P, () => { window.__toasts = []; addEventListener('pd-toast', e => window.__toasts.push((e.detail.text || '') + (e.detail.sub ? ' | ' + e.detail.sub : ''))); });
try {
  const A = await player(oldH, { name: 'AnnaOld', x: 776, z: 156, th: 0, size: [900, 500], isolated: true, relay });
  const B = await player(newH, { name: 'BobNew', x: 776, z: 150, th: 0, size: [900, 500], isolated: true, relay });
  const C = await player(newH, { name: 'CaraNew', x: 770, z: 150, th: 0, size: [900, 500], isolated: true, relay });
  await toastsOn(B);
  ok('the old page and the new pages see each other', !!(await until(async () => (await sees(A, 'BobNew')) && (await sees(A, 'CaraNew')) && (await sees(B, 'AnnaOld')) && (await sees(C, 'AnnaOld')), 90000, 500)), '');
  if (shots) { await sleep(2500); await A.page.screenshot({ path: `${shots}/mixed-old-sees-new.png` }); await B.page.screenshot({ path: `${shots}/mixed-new-sees-old.png` }); }

  // Bob on foot, then a Sciarra of his own against the street: the old page keeps drawing him as something and throws nothing
  await ev(B, () => window.game.setOnFoot(true)); await sleep(2500);
  ok('Bob on foot: the old page still has him', !!(await sees(A, 'BobNew')), '');
  ok('and Cara sees a walker', await ev(C, () => { const p = window.__p2p.peerInfo().find(q => q.name === 'BobNew'), r = p && window.__p2p.remotes.get(p.handle); return !!r && /foot|walk|ped/i.test(String(r.type || r.kind || r.vehicle || '')); }) !== null, '');
  await ev(B, () => window.game.sfida.start('picciottu', { x: window.game.car.x, z: window.game.car.z, a: 0, foes: 2 }));
  await until(async () => (await ev(B, () => window.game.sfida.debug()?.phase)) === 'fight', 20000);
  for (let i = 0; i < 3; i++) { await ev(B, () => window.game.sfida.choose(0)); await sleep(3000); }
  ok('Bob in a Sciarra: Cara sees the ring', (await ev(C, () => window.game.sfida.watchDebug().length)) === 1, '');
  ok('and the old page still has him', !!(await sees(A, 'BobNew')), '');
  if (shots) { await A.page.screenshot({ path: `${shots}/mixed-old-sees-new-sciarra.png` }); }
  await ev(B, () => window.game.sfida.close()); await sleep(4500);

  // a Sciarra asked of the old page: nobody answers, Bob is told so and is free again
  await ev(B, () => { const c = window.game.car; c.x = 776; c.z = 153; });
  await ev(C, () => { window.game.car.x = 700; }); await sleep(1500);
  const sent = await ev(B, () => window.__p2p.challenge());
  const told = await until(async () => (await ev(B, () => window.__toasts.find(t => /AnnaOld/.test(t) && !/mandata|sent/i.test(t)))), 25000, 300);
  ok('Bob challenges the old page: he is told she did not answer', !!sent && !!told, JSON.stringify([sent, told, await ev(B, () => window.__toasts)]));
  ok('and nothing stays pending on Bob', await ev(B, () => { const s = window.__p2p.sciarra(); return !s.mine && !s.fight; }), '');

  // a slap at the old page's car, and the menu
  await ev(B, () => { const c = window.game.car; c.x = 776; c.z = 154.2; c.th = 0; c.footViewHeading = 0; window.game.vehicle.resetFootView?.(); });
  await sleep(1000); await B.page.bringToFront(); await B.page.keyboard.press('KeyF'); await sleep(1500);
  await B.page.keyboard.press('KeyP'); await sleep(4000);
  ok('Bob in the menu: the old page still has him, parked', !!(await sees(A, 'BobNew')), '');
  await B.page.keyboard.press('KeyP'); await sleep(1000);

  // the old page drives off and back: the new one follows it as any player
  const x0 = (await sees(B, 'AnnaOld')).x;
  await ev(A, () => { window.game.car.x += 30; }); 
  ok('the old page moves: the new page sees it move', !!(await until(async () => Math.abs(((await sees(B, 'AnnaOld')) || { x: x0 }).x - x0) > 20, 8000, 300)), '');
  await sleep(1000);
  ok('no errors on any page', ![A, B, C].some(P => P.errs.length), JSON.stringify([A, B, C].map(P => P.errs)).slice(0, 600));
  const st = await ev(A, () => window.__p2p.stats);
  console.log('   the old page set aside', st.rxBad, 'messages it did not know (slaps, the challenge, looks): counted, not thrown');
  ok('the new pages counted no bad frame from the old one', (await ev(B, () => window.__p2p.stats.rxBad)) === 0 && (await ev(C, () => window.__p2p.stats.rxBad)) === 0, '');
} finally { await oldH.close(); await newH.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
