// A Sciarra between two players, end to end with two real pages (src/online/sciarra-net.js, the pvp parts of src/sciarra/sfida.js): the challenge, the yes, the ring on both
// sides, both players picking moves as fast as the game lets them until one is down, and what each side says at the end. The limits on what the other game may send
// (pvpIn: hit, fast, ouch, pac, silent) must never end an honest fight as "not valid", whatever the two players' stats.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/pvp.mjs --root <dist> [--rounds 3] [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
import fs from 'node:fs';
const trace = process.argv.includes('--trace'), shots = arg('shots', ''), rounds = +arg('rounds', 3), only = arg('only', '');
if (shots) fs.mkdirSync(shots, { recursive: true });
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(74), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start();
const [sx, sz] = arg('at', '776,156').split(',').map(Number);
const voids = [];
async function mk(name, x, z, extra = '') {
  const P = await player(h, { name, x, z, th: 0, size: [640, 400], isolated: true, extra: 'cloud=off&time=12' + (extra ? '&' + extra : '') });
  P.page.on('console', m => { if (/fight void/.test(m.text())) voids.push(name + ': ' + m.text()); });
  // --trace: every message of the fight this page sends and gets (TO frames with a first byte of 20 to 23 or 29), with the time and the fight's state
  if (trace) await P.page.evaluate(() => {
    const T = window.__pvpTrace = [], seen = new WeakSet(), st = () => { const d = window.game.sfida.debug(); return d ? `${d.phase} cur=${d.cur} q=${d.queue} foe=${JSON.stringify(d.foes[0])} you=${d.duel.you.pac}` : '-'; };
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (b) {
      if (!seen.has(this)) { seen.add(this); this.addEventListener('message', e => { const u = new Uint8Array(e.data); if (u[0] === 6 && ((u[3] >= 20 && u[3] <= 23) || u[3] === 29)) T.push(`${(performance.now() / 1000).toFixed(2)} rx ${[...u.slice(3)]} | ${st()}`); }); }
      const u = b instanceof Uint8Array ? b : new Uint8Array(b); if (u[0] === 5 && ((u[3] >= 20 && u[3] <= 23) || u[3] === 29)) T.push(`${(performance.now() / 1000).toFixed(2)} tx ${[...u.slice(3)]} | ${st()}`);
      return send.call(this, b);
    };
  });
  return P;
}
const ev = (P, fn, a) => P.page.evaluate(fn, a);
const foot = async P => { if (!(await ev(P, () => window.game.car.onFoot))) { await P.page.bringToFront(); await P.page.keyboard.press('KeyE'); await until(() => ev(P, () => window.game.car.onFoot), 6000); } };
const place = (P, x, z, th) => ev(P, ([x, z, th]) => { const c = window.game.car; c.x = x; c.z = z; c.th = th; c.vx = c.vz = c.vf = 0; window.game.vehicle.resetFootView?.(); c.footViewHeading = th; }, [x, z, th]);
const stats = (P, lv) => ev(P, lv => { localStorage.setItem('pd.sfida.stats', JSON.stringify(lv)); }, lv);
const moves = (P, list) => ev(P, list => { localStorage.setItem('pd.sfida.bought', JSON.stringify(list)); localStorage.setItem('pd.sfida.moves', JSON.stringify(list.slice(0, 4))); }, list);
const sc = P => ev(P, () => window.__p2p.sciarra());
const dbg = P => ev(P, () => { const d = window.game.sfida.debug(); return d && { phase: d.phase, over: d.duel.over, you: d.duel.you.pac, them: d.duel.foes[0]?.pac, max: d.duel.foes[0]?.max }; });
const endCard = P => ev(P, () => { const e = document.querySelector('.sf-end'); return e && { h: e.querySelector('h2')?.textContent, p: [...e.querySelectorAll('p')].map(x => x.textContent) }; });
const record = P => ev(P, () => JSON.parse(localStorage.getItem('pd.sfida.pvp') || '{"w":0,"l":0}'));
const sees = (P, n = 1) => until(() => ev(P, n => [...window.__p2p.remotes.values()].filter(r => r.pose && r.shown).length >= n, n), 40000, 300);
const reset = P => ev(P, () => { const d = window.__p2p; d.resetOffers(); });
const shot = async (P, name) => { if (shots) await P.page.screenshot({ path: `${shots}/${name}.png` }); };

// challenge and yes; both rings open. Returns false if it did not start
async function open(A, B, label) {
  await sleep(400);
  const sent = await ev(A, () => window.__p2p.challenge());
  if (!sent) { ok(label + ': the challenge goes out', false, JSON.stringify(await sc(A))); return false; }
  const got = await until(async () => (await sc(B)).incoming, 6000);
  if (!got) { ok(label + ': the card comes up on the other side', false, JSON.stringify(await sc(B))); return false; }
  await ev(B, () => window.__p2p.answerSciarra(true));
  const both = await until(async () => { const a = await dbg(A), b = await dbg(B); return a && b && a.phase === 'fight' && b.phase === 'fight'; }, 25000, 200);
  ok(label + ': the ring opens on both sides', !!both, JSON.stringify([await dbg(A), await dbg(B), await sc(A), await sc(B)]).slice(0, 300));
  if (shots && both) {
    await sleep(500);
    await shot(A, 'facing-A');
    await shot(B, 'facing-B');
  }
  return !!both;
}
// both pick moves until the fight is over on both sides. pick(P) -> index 0..3 or -1 for none
async function brawl(A, B, label, { pickA = () => Math.random() * 4 | 0, pickB = pickA, max = 240000, tick = 140 } = {}) {
  const t0 = Date.now(), v0 = voids.length, r0 = h.relay.stats(), recA0 = await record(A), recB0 = await record(B);
  let a, b, n = 0;
  for (;;) {
    a = await dbg(A); b = await dbg(B);
    if ((!a || a.phase === 'end') && (!b || b.phase === 'end')) break;
    if (Date.now() - t0 > max) break;
    const ia = pickA(n), ib = pickB(n); n++;
    if (a && a.phase === 'fight' && ia >= 0) await ev(A, i => window.game.sfida.choose(i), ia);
    if (b && b.phase === 'fight' && ib >= 0) await ev(B, i => window.game.sfida.choose(i), ib);
    if (shots && n === 25) { await shot(A, label.replace(/\W+/g, '-') + '-A'); await shot(B, label.replace(/\W+/g, '-') + '-B'); }
    await sleep(tick);
  }
  await sleep(1500);
  const ea = await endCard(A), eb = await endCard(B), r1 = h.relay.stats(), recA = await record(A), recB = await record(B), secs = ((Date.now() - t0) / 1000).toFixed(0);
  if (shots) { await shot(A, label.replace(/\W+/g, '-') + '-end-A'); await shot(B, label.replace(/\W+/g, '-') + '-end-B'); }
  const info = `${secs} s · A "${ea?.h}" ${a?.you}/${a?.them} · B "${eb?.h}" ${b?.you}/${b?.them} · relay dropped ${r1.rateDropped - r0.rateDropped}`;
  ok(label + ': the fight ends on both sides', !!ea && !!eb, info);
  ok(label + ': no honest fight is called not valid', voids.length === v0, voids.slice(v0).join(' | '));
  if (trace && voids.length > v0) for (const P of [A, B]) console.log(`--- ${P.name}\n` + (await ev(P, () => window.__pvpTrace.slice(-60))).join('\n'));
  if (trace) for (const P of [A, B]) await ev(P, () => { window.__pvpTrace.length = 0; });
  const aw = /Vincisti|won/i.test(ea?.h || ''), bw = /Vincisti|won/i.test(eb?.h || ''), al = /Persi|lost/i.test(ea?.h || ''), bl = /Persi|lost/i.test(eb?.h || '');
  const draw = /Pari|draw/i.test(ea?.h || '') && /Pari|draw/i.test(eb?.h || ''), same = JSON.stringify(recA) === JSON.stringify(recA0) && JSON.stringify(recB) === JSON.stringify(recB0);
  if (draw) { console.log('  (both went down: a draw)'); ok(label + ': a draw is on nobody\'s record', same, JSON.stringify([recA0, recA, recB0, recB])); }
  else {
    ok(label + ': one wins and the other loses', (aw && bl) || (al && bw), info);
    ok(label + ': the records count it once each', recA.w - recA0.w + recA.l - recA0.l === 1 && recB.w - recB0.w + recB.l - recB0.l === 1 && (recA.w - recA0.w) === (recB.l - recB0.l), JSON.stringify([recA0, recA, recB0, recB]));
  }
  ok(label + ': the relay dropped none of the fight\'s messages', r1.rateDropped - r0.rateDropped === 0, `${r1.rateDropped - r0.rateDropped} frames over a limit`);
  for (const P of [A, B]) await ev(P, () => document.querySelector('.sf-end [data-do=out]')?.click());
  const out = await until(async () => !(await ev(A, () => window.game.sfida.active())) && !(await ev(B, () => window.game.sfida.active())), 15000);
  ok(label + ': both are back on the street', !!out);
  await sleep(1500);
  const back = await ev(A, () => [...window.__p2p.remotes.values()].some(r => r.model?.root.visible)) && await ev(B, () => [...window.__p2p.remotes.values()].some(r => r.model?.root.visible));
  ok(label + ': each sees the other again afterwards', back);
  return { ea, eb };
}
const TOP = { forza: 10, pacienza: 10, ciatu: 10, lestizza: 10, parata: 10 }, BASE = { forza: 1, pacienza: 1, ciatu: 1, lestizza: 1, parata: 1 };
const ALL = ['buaffa', 'arriviessa', 'timpulata', 'scuppuluni', 'timpesta', 'taliata', 'sfuttuta', 'abbanniata', 'rifiatu', 'unghiu', 'pignatieddu'];
const want = k => !only || only.split(',').includes(k);
try {
  const cash = want('items') ? 'cash=125' : '';
  const A = await mk('Anna', sx, sz, cash), B = await mk('Bob', sx + 3, sz + 3, cash);
  for (const P of [A, B]) await foot(P);
  await sleep(2500);
  const spot = await ev(A, () => [window.game.car.x, window.game.car.z]);
  const stand = async () => { await place(A, spot[0], spot[1], 0); await place(B, spot[0], spot[1] + 3, Math.PI); };
  await stand();
  ok('each sees the other on foot', !!(await sees(A)) && !!(await sees(B)));
  await sleep(2500);
  if (want('items')) {
    // Buy through the real wallet. Both peers spend from their own bag, then
    // finish the fight to check buffed hits, acknowledgements and records.
    const stock = {ceres:1, sticca:1, cafe:1};
    for (const P of [A,B]) {
      await stats(P, BASE);
      ok(P.name+' stocked', await ev(P, c=>game.spisa.buy({items:Object.keys(c)}, c)===true, stock));
    }
    if (await open(A,B,'Sacchiatta')) {
      for (const [P,id] of [[A,'ceres'],[B,'sticca']]) {
        await P.page.waitForSelector('.sf-fight .sf-bag:enabled',{visible:true,timeout:16000});
        await P.page.keyboard.press('5');
        await P.page.click('.sf-pantry:not([hidden]) [data-item='+id+']');
        ok(P.name+' spent '+id, await ev(P,k=>game.spisa.count(k)===0,id));
      }
      for (const P of [A,B]) ok(P.name+' capped after one item', await ev(P,glasses=>{
        const y=game.sfida.debug().duel.you;
        return y.food.uses===1 && y.food.glasses===glasses && game.spisa.count('cafe')===1 && document.querySelector('.sf-bag').disabled;
      },P===A?2:0));
      await brawl(A,B,'Sacchiatta');
    }
    await stand(); for (const P of [A,B]) await reset(P);
    if (want('base')) await sleep(11000);
  }
  // Strip only the version from the capability offer, matching a challenger from the
  // previous release. Neither side should spend items in a mixed fight.
  if (only==='legacy') {
    await ev(A,()=>{
      const send=WebSocket.prototype.send;
      WebSocket.prototype.send=function(bytes){
        const b=new Uint8Array(bytes);
        if (b.length===6 && b[0]===5 && b[3]===29) return send.call(this,b.slice(0,5));
        return send.call(this,bytes);
      };
    });
    if (await open(A,B,'legacy')) {
      for(const P of [A,B]) ok(P.name+' legacy fallback',await ev(P,()=>!game.sfida.debug().duel.you.food && !document.querySelector('.sf-bag')));
      await brawl(A,B,'legacy');
    }
  }
  if (want('base')) for (let i = 0; i < rounds; i++) {
    await stats(A, BASE); await stats(B, BASE); await stand(); for (const P of [A, B]) await reset(P); await sleep(11000 * (i > 0));
    if (await open(i % 2 ? B : A, i % 2 ? A : B, `base ${i + 1}`)) await brawl(A, B, `base ${i + 1}`);
  }
  if (want('styles')) {
    for (const P of [A,B]) {
      await stats(P, TOP);
      await moves(P, ['buaffa', 'sfuttuta', 'taliata', 'quasiatta']);
      await reset(P);
    }
    await stand(); await sleep(11000);
    if (await open(A, B, 'styles')) {
      ok('Neutral opening without a repeat penalty', await ev(A, () => document.querySelector('.sf-who .current')?.dataset.style === 'cori' && !document.querySelector('.sf-card.spent')));
      await ev(A, () => window.game.sfida.choose(0));
      const read = await until(() => ev(B, () => {
        const d = window.game.sfida.debug()?.duel;
        return d?.foes[0].style === 'manu' && !document.querySelector('.sf-card.counter, .sf-card .rim') &&
          document.querySelector('.sf-card[data-m="taliata"] .c.dmg')?.textContent === '7';
      }), 10000);
      ok('Counter preview shows damage without recommending a card', !!read);
      ok('Both players see Manu after the first slap', await ev(A, () => document.querySelector('.sf-who .current')?.dataset.style === 'manu') && await ev(B, () => document.querySelector('.stance')?.dataset.style === 'manu'));
      if (shots) await shot(B, 'answer');
      ok('Repeat attack marked on the attacker screen', await ev(A, () => document.querySelector('.sf-card.spent .result')?.textContent.includes('−30%')));
      await brawl(A, B, 'styles', {pickA:n => n % 4, pickB:n => n < 20 ? 2 : (n+1)%4});
    }
    for (const P of [A,B]) await ev(P, () => { localStorage.removeItem('pd.sfida.bought'); localStorage.removeItem('pd.sfida.moves'); });
  }
  if (want('top')) for (let i = 0; i < rounds; i++) {
    await stats(A, TOP); await stats(B, TOP); await stand(); for (const P of [A, B]) await reset(P); await sleep(11000);
    if (await open(A, B, `top stats ${i + 1}`)) await brawl(A, B, `top stats ${i + 1}`);
  }
  if (want('mixed')) {
    await stats(A, TOP); await stats(B, BASE); await stand(); for (const P of [A, B]) await reset(P); await sleep(11000);
    if (await open(A, B, 'top against base')) await brawl(A, B, 'top against base');
    await stats(A, BASE); await stats(B, { ...BASE, lestizza: 10, ciatu: 10 }); await stand(); for (const P of [A, B]) await reset(P); await sleep(11000);
    if (await open(B, A, 'fast against base')) await brawl(A, B, 'fast against base');
  }
  if (want('heal')) {   // the moves that give Panza back and the ones bought later
    for (const P of [A, B]) { await stats(P, TOP); await moves(P, ['rifiatu', 'scuppuluni', 'timpesta', 'buaffa']); }
    await stand(); for (const P of [A, B]) await reset(P); await sleep(11000);
    if (await open(A, B, 'heals and storms')) await brawl(A, B, 'heals and storms', { pickA: n => (n % 3 === 0 ? 0 : Math.random() * 4 | 0) });
  }
  if (want('idle')) {   // one side never picks a move: it must still end, with a loser
    for (const P of [A, B]) { await stats(P, BASE); await ev(P, () => { localStorage.removeItem('pd.sfida.bought'); localStorage.removeItem('pd.sfida.moves'); }); }
    await stand(); for (const P of [A, B]) await reset(P); await sleep(11000);
    if (await open(A, B, 'one side stands still')) await brawl(A, B, 'one side stands still', { pickB: () => -1 });
  }
  for (const P of [A, B]) ok(P.name + ': no page errors', !P.errs.filter(e => !/ERR_|Failed to load|fight void/.test(e)).length, P.errs.join(' | ').slice(0, 400));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
