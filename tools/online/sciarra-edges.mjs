// The edges of a Sciarra between players, with three real pages (src/online/sciarra-net.js, src/sciarra/sfida.js): a no, a challenge nobody answers, one asked and accepted at the wheel,
// a third player who asks one of the two while they fight, a player who pauses in the middle, one who runs, one whose page goes. What each side is told and what goes on the records.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/sciarra-edges.mjs --root <dist> [--shots <dir>] [--only no,silent,wheel,pause,flee,gone]
import { start, player, sleep, until, arg } from './lib.mjs';
import fs from 'node:fs';
const shots = arg('shots', ''), only = arg('only', ''); if (shots) fs.mkdirSync(shots, { recursive: true });
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(78), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const want = k => !only || only.split(',').includes(k);
const h = await start();
const [sx, sz] = arg('at', '776,156').split(',').map(Number);
const ev = (P, fn, a) => P.page.evaluate(fn, a);
async function mk(name, x, z) {
  const P = await player(h, { name, x, z, th: 0, size: [640, 400], isolated: true, extra: 'cloud=off&time=12' });
  await ev(P, () => { window.__toasts = []; addEventListener('pd-toast', e => window.__toasts.push((e.detail.text || '') + (e.detail.sub ? ' | ' + e.detail.sub : ''))); addEventListener('pd-shout', e => window.__toasts.push('shout: ' + e.detail.text)); });
  P.voids = []; P.page.on('console', m => { if (/fight void/.test(m.text())) P.voids.push(m.text()); });
  return P;
}
const foot = (P, on = true) => ev(P, on => window.game.setOnFoot(on), on);
const place = (P, x, z, th) => ev(P, ([x, z, th]) => { const c = window.game.car; c.x = x; c.z = z; c.th = th; c.vx = c.vz = c.vf = 0; window.game.vehicle.resetFootView?.(); c.footViewHeading = th; }, [x, z, th]);
const sc = P => ev(P, () => window.__p2p.sciarra());
const toasts = P => ev(P, () => window.__toasts.splice(0));
const said = async (P, re, ms = 8000) => { const all = []; const hit = await until(async () => { all.push(...await toasts(P)); return all.find(t => re.test(t)); }, ms, 200); return hit || ('(none of: ' + all.join(' / ') + ')'); };
const dbg = P => ev(P, () => { const d = window.game.sfida.debug(); return d && { phase: d.phase, over: d.duel.over, you: d.duel.you.pac, them: d.duel.foes[0]?.pac }; });
const endCard = P => ev(P, () => { const e = document.querySelector('.sf-end'); return e && { h: e.querySelector('h2')?.textContent, p: [...e.querySelectorAll('p')].map(x => x.textContent) }; });
const record = P => ev(P, () => JSON.parse(localStorage.getItem('pd.sfida.pvp') || '{"w":0,"l":0}'));
const card = P => ev(P, () => { const c = document.querySelector('.pd-drinkcard'); return c ? c.textContent : null; });
const out = async (...Ps) => { for (const P of Ps) await ev(P, () => document.querySelector('.sf-end [data-do=out]')?.click()); await until(async () => { for (const P of Ps) if (await ev(P, () => window.game.sfida.active())) return false; return true; }, 15000); };
const shot = async (P, name) => { if (shots) await P.page.screenshot({ path: `${shots}/${name}.png` }); };
// from asks to (the nearest to `from` must be `to`), `to` says yes; both rings open
async function open(from, to, label) {
  const sent = await ev(from, () => window.__p2p.challenge());
  const got = sent && await until(async () => (await sc(to)).incoming, 6000);
  if (!got) { ok(label + ': the challenge arrives', false, JSON.stringify([sent, await sc(from), await sc(to), await toasts(from)])); return false; }
  await ev(to, () => window.__p2p.answerSciarra(true));
  const both = await until(async () => { const a = await dbg(from), b = await dbg(to); return a && b && a.phase === 'fight' && b.phase === 'fight'; }, 25000, 200);
  ok(label + ': the ring opens on both sides', !!both, JSON.stringify([await dbg(from), await dbg(to), await sc(to), await ev(to, () => { const c = window.game.car; return { foot: c.onFoot, flying: c.flying, wet: c.wet, agl: c.agl, st: window.__p2p.gameState(), busy: window.game.sfida.busy() }; }), await toasts(to)]));
  return !!both;
}
const hitFor = async (P, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const d = await dbg(P); if (!d || d.phase !== 'fight') return; await ev(P, () => window.game.sfida.choose(0)); await sleep(160); } };
try {
  const A = await mk('Anna', sx, sz), B = await mk('Bob', sx + 3, sz + 3), C = await mk('Cara', sx + 6, sz + 6);
  await foot(A);   // Bob and Cara stay at the wheel for the first case
  await sleep(2500);
  const spot = await ev(A, () => [window.game.car.x, window.game.car.z]);
  // Anna and Bob 3 m apart; Cara 9 m behind Bob (her nearest is Bob, Anna's nearest is Bob, Bob's nearest is Anna)
  const stand = async () => { await place(A, spot[0], spot[1], 0); await place(B, spot[0], spot[1] + 3, Math.PI); await place(C, spot[0], spot[1] + 12, Math.PI); };
  await stand();
  ok('the three see each other', !!(await until(async () => { for (const P of [A, B, C]) if ((await ev(P, () => [...window.__p2p.remotes.values()].filter(r => r.pose && r.shown).length)) < 2) return false; return true; }, 40000, 300)));
  await sleep(2500); for (const P of [A, B, C]) await toasts(P);

  if (want('wheel')) {
    ok('Cara asks from the wheel, Bob accepts at the wheel', await open(C, B, 'at the wheel'));
    ok('both are on foot in the ring', (await ev(B, () => window.game.car.onFoot)) && (await ev(C, () => window.game.car.onFoot)));
    await sleep(1500); await shot(A, 'third-player-view-of-a-pvp-fight'); await shot(B, 'bob-in-the-ring');
    // Anna, standing by, asks Bob in the middle of it
    await ev(A, () => window.__p2p.challenge());
    const t = await said(A, /occupatu/); ok('a third player who asks one of them is told he is busy', /occupatu/.test(t), t);
    ok('nothing came up over Bob\'s fight', !(await card(B)));
    if (want('pause')) {
      // Bob pauses in the middle; Cara goes on hitting
      const rB = await record(B), rC = await record(C);
      await hitFor(C, 1500);
      await B.page.bringToFront(); await B.page.keyboard.press('KeyP');
      ok('Bob pauses in the middle of the fight', (await ev(B, () => window.__p2p.gameState())) === 'pause', await ev(B, () => window.__p2p.gameState()));
      const t0 = Date.now(); let ec = null;
      while (Date.now() - t0 < 40000 && !(ec = await endCard(C))) { await ev(C, () => window.game.sfida.choose(0)); await sleep(200); }
      console.log(`  Cara after ${((Date.now() - t0) / 1000).toFixed(0)} s:`, JSON.stringify(ec), JSON.stringify(C.voids));
      ok('Cara, who stayed, wins (Bob went away)', !!ec && /Vincisti|won/i.test(ec.h), JSON.stringify(ec));
      await B.page.keyboard.press('KeyP'); let eb = null; for (let i = 0; i < 40 && !(eb = await endCard(B)); i++) await sleep(250);
      console.log('  Bob back from the pause:', JSON.stringify(eb));
      ok('Bob, who paused, does not win', !!eb && !/Vincisti|won/i.test(eb.h), JSON.stringify(eb));
      const rB1 = await record(B), rC1 = await record(C);
      ok('the records: a win for Cara, a loss for Bob', rC1.w === rC.w + 1 && rB1.l === rB.l + 1 && rB1.w === rB.w, JSON.stringify([rB, rB1, rC, rC1]));
      await shot(C, 'pause-cara-end'); await shot(B, 'pause-bob-end');
    }
    await out(B, C); await ev(B, () => window.game.sfida.close()); await ev(C, () => window.game.sfida.close());
    for (const P of [B, C]) await foot(P);
    await sleep(11000); await stand(); await sleep(1500);   // (the new places have to reach the others before anybody asks the nearest)
  }
  if (want('no')) {
    const sent = await ev(A, () => window.__p2p.challenge());
    if (!sent) console.log('  challenge not sent:', JSON.stringify([await ev(A, () => [window.__p2p.gameState(), window.game.sfida.active(), window.game.sfida.busy()]), await sc(A), await toasts(A), await ev(B, () => [window.__p2p.gameState(), window.game.sfida.active(), window.game.sfida.busy()]), await sc(B)]));
    ok('a challenge: the card comes up on Bob', !!(await until(async () => (await card(B)), 6000)), String(await card(B)));
    if (!(await card(B))) console.log('  no card:', JSON.stringify([await ev(A, () => [...window.__p2p.peers.values()].map(o => [o.name, Math.round(o.x), Math.round(o.z), o.shown, Math.round(performance.now() - o.lastRx), o.handle, !!window.__p2p.remotes.get(o.handle), Math.round(Math.hypot(o.x - window.game.car.x, o.z - window.game.car.z))])), await Promise.all([A, B, C].map(P => ev(P, () => [Math.round(window.game.car.x), Math.round(window.game.car.z), window.game.car.onFoot]))), sent, await sc(A), await toasts(A), await sc(B), await toasts(B), await ev(B, () => [window.__p2p.gameState(), window.game.sfida.active(), window.game.sfida.busy()])]));
    await shot(B, 'card');
    await ev(B, () => window.__p2p.answerSciarra(false));
    ok('Bob says no: Anna is told', /un ci va/.test(await said(A, /un ci va/)), '');
    await sleep(700);
    ok('no card left on Bob, nothing pending on either', !(await card(B)) && !(await sc(A)).mine && !(await sc(B)).incoming);
    await sleep(11000);
    await ev(A, () => window.__p2p.challenge());
    ok('asked again within the minute: a no without a card on Bob', /un ci va/.test(await said(A, /un ci va/)) && !(await card(B)));
    await sleep(11000);
  }
  if (want('silent')) {
    await ev(C, () => window.__p2p.challenge());
    ok('Cara asks Bob: the card comes up', !!(await until(async () => (await card(B)), 6000)));
    const t = await said(C, /un rispunn[iì]u/, 22000);
    ok('nobody answers: Cara is told after the card\'s time', /un rispunn[iì]u/.test(t), t);
    await sleep(1200);
    ok('and the card is gone from Bob', !(await card(B)) && !(await sc(B)).incoming);
    await sleep(11000);
  }
  if (want('flee')) {
    await sleep(1000); const rA = await record(A), rB = await record(B);
    if (await open(B, A, 'run')) {
      await A.page.bringToFront(); await A.page.keyboard.down('KeyR');
      const gone = await until(async () => (await endCard(A)) && (await endCard(B)), 30000, 300);
      await A.page.keyboard.up('KeyR');
      const ea = await endCard(A), eb = await endCard(B);
      ok('Anna runs: she is told she ran, Bob that he won because she ran', !!gone && /Scappasti|ran/i.test(ea?.h) && /Vincisti|won/i.test(eb?.h) && /scappò|ran off/.test(eb?.p?.[0] || ''), JSON.stringify([ea, eb]));
      const rA1 = await record(A), rB1 = await record(B);
      ok('a loss for the one who ran, a win for the other', rA1.l === rA.l + 1 && rB1.w === rB.w + 1, JSON.stringify([rA, rA1, rB, rB1]));
      await out(A, B);
    }
    await sleep(11000); await stand(); await sleep(1500);   // (the new places have to reach the others before anybody asks the nearest)
  }
  if (want('gone')) {
    const rB = await record(B);
    if (await open(B, A, 'page closed')) {
      await sleep(1500); await A.page.close();
      const eb = await until(() => endCard(B), 30000, 300);
      ok('Anna\'s page goes in the middle: Bob wins, told she left', !!eb && /Vincisti|won/i.test(eb.h) && /si nni iù|left/.test(eb.p?.[0] || ''), JSON.stringify(eb));
      const rB1 = await record(B); ok('and it is a win on his record', rB1.w === rB.w + 1, JSON.stringify([rB, rB1]));
      await out(B);
      ok('Bob is back on the street, on foot, free to be asked again', !(await ev(B, () => window.game.sfida.active())) && !(await sc(B)).fight, JSON.stringify(await sc(B)));
    }
  }
  for (const P of [B, C]) ok(P.name + ': no page errors', !P.errs.filter(e => !/ERR_|Failed to load|fight void/.test(e)).length, P.errs.join(' | ').slice(0, 300));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
