// Somebody else's Sciarra seen from the street, and lending a hand (src/sciarra/watch.js): Anna fights two street people, Bob looks on from 14 m and Cara comes late.
// What Bob's game shows must be what Anna's game counts: the ring's place, the number of foes, what each has left after every blow; Bob's slap on a foe takes Pacienza off it in Anna's game;
// when it is over nothing of the ring is left on Bob's street.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/watchfight.mjs --root <dist> [--shots <dir>]
import fs from 'node:fs';
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', ''); if (shots) fs.mkdirSync(shots, { recursive: true });
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(84), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const ev = (P, fn, a) => P.page.evaluate(fn, a);
const spot = [776, 156];
const h = await start();
try {
  const mk = async (name, dz) => { const P = await player(h, { name, x: spot[0], z: spot[1] + dz, th: 0, size: [900, 500], isolated: true });
    await ev(P, () => { window.__toasts = []; addEventListener('pd-toast', e => window.__toasts.push((e.detail.text || '') + (e.detail.sub ? ' | ' + e.detail.sub : ''))); addEventListener('pd-shout', e => window.__toasts.push('shout: ' + e.detail.text)); }); return P; };
  const A = await mk('Anna', 0), B = await mk('Bob', -14);
  for (const P of [A, B]) await ev(P, () => window.game.setOnFoot(true));
  await until(async () => (await ev(B, () => window.__p2p.peerInfo().filter(p => p.shown).length)) === 1, 20000);
  const peds0 = await ev(B, () => window.game.pedestrians?.count?.() ?? null);
  const mine = () => ev(A, () => { const d = window.game.sfida.debug(); return d && { phase: d.phase, over: d.duel.over, you: d.duel.you.pac, youMax: d.duel.you.max, foes: d.foes.map(f => ({ k: f[0], in: f[1], pac: f[2], down: f[3], max: d.duel.foes[f[0]].max })) }; });
  const seen = P => ev(P, () => window.game.sfida.watchDebug());
  const sev = (pac, max) => (pac <= 0 ? 0 : Math.max(1, Math.min(7, Math.ceil(pac / Math.max(1, max) * 7))));

  ok('Anna opens a Sciarra with two', await ev(A, () => window.game.sfida.start('picciottu', { x: window.game.car.x, z: window.game.car.z, a: 0, foes: 2 })), '');
  await until(async () => (await mine())?.phase === 'fight', 20000);
  const w0 = await until(async () => { const w = await seen(B); return w.length && w[0].foes.length === 2 && w; }, 10000);
  ok('Bob sees one ring with two foes', !!w0, JSON.stringify(await seen(B)));
  const pa = await ev(A, () => ({ x: window.game.car.x, z: window.game.car.z, th: window.game.car.th }));
  if (w0) ok('the ring Bob sees is in front of where Anna stands', Math.hypot(w0[0].x - (pa.x + Math.sin(pa.th) * 2), w0[0].z - (pa.z + Math.cos(pa.th) * 2)) < 3.5, JSON.stringify([w0[0].x, w0[0].z, pa]));
  if (shots) { await sleep(2500); await B.page.screenshot({ path: `${shots}/watch-bob-start.png` }); await A.page.screenshot({ path: `${shots}/watch-anna-start.png` }); }

  // a few rounds: after each of Anna's choices, what Bob sees of the last one hit is what Anna's game has
  let agree = 0, rounds = 0, worst = '';
  for (let i = 0; i < 6; i++) {
    const m = await mine(); if (!m || m.phase !== 'fight' || m.over) break;
    await ev(A, () => window.game.sfida.choose(0)); await sleep(3500);
    const m1 = await mine(), w = (await seen(B))[0]; if (!m1 || !w) break;
    rounds++;
    const want = m1.foes.map(f => sev(f.pac, f.max)), got = m1.foes.map(f => w.foes.find(x => x.k === f.k)?.left), touched = m1.foes.map(f => f.pac < f.max);
    const same = want.every((v, k) => !touched[k] || got[k] === v) && (m1.you === m1.youMax || w.you === sev(m1.you, m1.youMax));
    if (same) agree++; else worst = JSON.stringify({ want, got, you: [sev(m1.you, m1.youMax), w.you], m1 });
  }
  ok(`what Bob sees left on everybody is what Anna's game counts (${agree} of ${rounds} rounds)`, rounds >= 3 && agree >= rounds - 1, worst);
  if (shots) { await B.page.screenshot({ path: `${shots}/watch-bob-mid.png` }); await A.page.screenshot({ path: `${shots}/watch-anna-mid.png` }); }

  // Cara comes late
  const C = await mk('Cara', -20); await ev(C, () => window.game.setOnFoot(true));
  const wc = await until(async () => { const w = await seen(C); return w.length && w; }, 20000);
  ok('Cara, who came late, sees the ring too', !!wc, JSON.stringify(await seen(C)));
  { const m = await mine(); if (wc && m) ok('with as many foes as there are', wc[0].foes.length === m.foes.length, JSON.stringify([wc[0].foes.length, m.foes.length])); }

  // Bob walks up to a foe that stands and slaps it
  const before = await mine();
  if (before && before.phase === 'fight' && !before.over) {
    const tgt = (await seen(B))[0].foes.find(f => !f.down && f.x != null);
    await ev(B, t => { const c = window.game.car; c.x = t.x - 1.2 * Math.sin(0); c.z = t.z - 1.2; c.th = 0; c.vx = c.vz = c.vf = 0; window.game.vehicle.resetFootView?.(); c.footViewHeading = 0; }, tgt);
    await sleep(1200); await B.page.bringToFront(); await B.page.keyboard.press('KeyF');
    const after = await until(async () => { const m = await mine(); const f0 = before.foes.find(f => f.k === tgt.k), f1 = m?.foes.find(f => f.k === tgt.k); return f1 && f1.pac < f0.pac && m; }, 5000, 200);
    ok('Bob slaps a foe: it loses Pacienza in Anna\'s game', !!after, JSON.stringify([tgt, before.foes, (await mine())?.foes]));
    await sleep(600);
    ok('Anna is told who lent a hand', /bob ti runa na manu/i.test(await ev(A, () => document.body.innerText)) , '');
    if (shots) { await A.page.screenshot({ path: `${shots}/watch-anna-helped.png` }); await B.page.screenshot({ path: `${shots}/watch-bob-helped.png` }); }
    const more = await until(async () => { const m = await mine(); return m && m.foes.length === before.foes.length + 1; }, 8000, 300);
    ok('the other side calls a cousin', !!more, JSON.stringify((await mine())?.foes));
    ok('and Bob sees the cousin too', !!(await until(async () => (await seen(B))[0]?.foes.length === before.foes.length + 1, 8000, 300)), JSON.stringify(await seen(B)));
  } else ok('the fight was still on for the slap', false, JSON.stringify(before));

  // Anna leaves: nothing of the ring stays on Bob's street
  await ev(A, () => window.game.sfida.close());
  ok('the fight closed: the ring goes from Bob and from Cara', !!(await until(async () => !(await seen(B)).length && !(await seen(C)).length, 12000, 300)), JSON.stringify([await seen(B), await seen(C)]));
  if (peds0 != null) { await sleep(1000); ok('no street people left over on Bob', (await ev(B, () => window.game.pedestrians.count())) <= peds0 + 2, String([peds0, await ev(B, () => window.game.pedestrians.count())])); }
  for (const P of [A, B, C]) ok(`${P.name}: no errors`, !P.errs.length, JSON.stringify(P.errs).slice(0, 300));
} finally { await h.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
