// node tools/bench/sciarra-rules.mjs
import assert from 'node:assert/strict';
import { canUse, intent, createDuel, addFoe, act, actRemote, guard, damage, maxBlow, FOE_TYPES, POOL, MOVES, STYLE_NAME, DISTRICTS } from '../../src/sciarra/sfida-rules.js';
import { perks, STATS, winPay } from '../../src/sciarra/skills.js';

import { KIT, loadout, owns, bought, priceOf } from '../../src/sciarra/mossi.js';

const save = new Map();
globalThis.localStorage = { getItem: k => save.get(k) ?? null, setItem: (k, v) => save.set(k, v) };
assert.deepEqual(KIT, ['buaffa', 'timpulata', 'taliata', 'sfuttuta']);
assert.deepEqual(loadout(), KIT);
assert.deepEqual(createDuel('picciottu').you.moves, KIT);
assert.ok(KIT.every(owns));
assert.equal(POOL.indexOf('tistata'), 15); // Last index in the co-op move field.
assert.ok(owns('tistata'));
for (const rival of [null, {}]) {
  const d = createDuel(rival ? 'rivale' : 'picciottu', {rival, moves:['tistata', ...KIT.slice(1)]});
  d.you.sciatu=2;
  const hit=act(d,'you','tistata',0);
  assert.equal(hit.move,'tistata');
  assert.ok(hit.total>0);
  assert.equal(d.you.sciatu,0);
  assert.equal(d.foes[0].weak,3);
}
for (const style of ['manu', 'testa', 'vuci']) {
  const d = createDuel('picciottu');
  assert.ok(KIT.some(id => damage(id, d.you, {style}).m > 1));
}
const legacy = ['buaffa', 'arriviessa', 'timpulata', 'scuppuluni'];
save.set('pd.sfida.moves', JSON.stringify(legacy));
assert.deepEqual(loadout(), legacy);
save.set('pd.sfida.bought', JSON.stringify(['taliata', 'timpesta']));
save.set('pd.sfida.moves', JSON.stringify(['timpesta', ...legacy.slice(1)]));
assert.deepEqual(loadout(), ['timpesta', ...legacy.slice(1)]);
assert.deepEqual(bought(), ['taliata', 'timpesta']);
delete globalThis.localStorage;

const stats = n => perks(Object.fromEntries(STATS.map(s => [s.id, n])));
for (const type of FOE_TYPES) {
  let prev;
  for (const {level: danger} of DISTRICTS) {
    const ring = lv => createDuel(type, {danger, perks:stats(lv)});
    const d = ring(1), f = d.foes[0];
    assert.deepEqual(d.foes, ring(10).foes);
    assert.ok(f.max <= 63);
    if (prev) {
      assert.ok(f.max > prev.max);
      assert.ok(winPay(2,danger) > winPay(2,danger-1));
    }
    const extra = addFoe(d, type);
    assert.equal(d.foes[extra].max, f.max);
    assert.equal(d.foes[extra].perks.dmgK, f.perks.dmgK);
    prev = f;
  }
}
const fight = (lv, moves) => createDuel('rivale', {rival:{pac:67}, danger:5, perks:stats(lv), moves});
const a = fight(10), b = fight(1,['taliata','sfuttuta','timpesta','buaffa']);
assert.equal(a.you.max,67);
assert.equal(b.you.max,40);
assert.equal(b.you.moves[0],'taliata');
assert.equal(a.district,null);
const first = act(a,'you','buaffa',0);
const hit = actRemote(b,0,first.move,first.hits);
assert.equal(hit.total,first.total);
assert.equal(b.foes[0].style,'manu');
assert.ok(damage('buaffa',a.you,a.foes[0]).total < first.total);
b.you.sciatu = 3;
const reply = act(b,'you','taliata',0);
assert.ok(reply.counter && reply.m === 1.25);
const incoming = actRemote(a,0,reply.move,reply.hits,MOVES[reply.move].push);
guard(a,incoming,'strong');
assert.ok(incoming.total < reply.total);
assert.equal(a.foes[0].style,'testa');
assert.ok(damage('sfuttuta',a.you,a.foes[0]).m > 1);
for (const move of POOL.filter(m => MOVES[m].dmg)) {
  for (const style of Object.keys(STYLE_NAME)) for (const repeat of [false,true]) {
    const d = fight(10,[move,'buaffa','arriviessa','taliata']);
    d.you.sciatu = 10;
    d.foes[0].style = style;
    if (repeat) d.you.lastAttack = move;
    const preview = damage(move,d.you,d.foes[0]);
    d.you.weak = 12;
    const ev = act(d,'you',move,0);
    assert.equal(ev.total,Math.max(1,preview.total-12));
    assert.equal(ev.hits.reduce((a,b)=>a+b),ev.total);
    assert.ok(preview.per <= maxBlow(move,2,false));
    assert.ok(!repeat || !ev.counter);
  }
}
console.log('Passed districts, reinforcements, co-op packing, rewards, real stats, counters, repeats and multi-hit totals.');

// A preview must never change either fighter or tip off the NPC.
for (const {level: danger} of DISTRICTS) {
  const d = createDuel('picciottu', { danger });
  d.you.sciatu = 10;
  const before = JSON.stringify(d);
  damage('taliata', d.you, d.foes[0]);
  assert.equal(JSON.stringify(d), before);
  assert.equal(intent(d,0).move, 'buaffa');
  act(d,'you','buaffa',0);
  assert.equal(d.you.style, 'manu');
  assert.equal(intent(d,0).move, danger === 5 ? 'taliata' : 'buaffa');
  const repeat = act(d,'you','buaffa',0);
  assert.equal(repeat.repeat, danger >= 3);
  assert.equal(repeat.m, danger >= 3 ? 0.7 : 1);
  assert.equal(intent(d,0).move, danger >= 4 ? 'taliata' : 'buaffa');
  const ev = act(d,'them',null,0);
  assert.equal(d.foes[0].style, MOVES[ev.move].style);
  assert.equal(ev.counter, danger >= 4);
  for (const type of FOE_TYPES) {
    const ring = createDuel(type, { danger });
    const styles = [];
    for (let i=0;i<6;i++) {
      ring.you.pac = 999;
      ring.foes[0].sciatu = 10;
      const hit = act(ring,'them',null,0);
      styles.push(ring.foes[0].style);
      assert.equal(styles[i],MOVES[hit.move].style);
    }
    if (danger === 2) assert.equal(new Set(styles).size,2);
    if (danger >= 3) assert.equal(new Set(styles).size,3);
  }
}
const group = createDuel('picciottu',{danger:3,foes:3,moves:['timpesta','taliata','buaffa','rifiatu']});
group.you.sciatu = 10;
group.foes.forEach(f => { f.pac = 999; f.style = 'vuci'; });
assert.ok(act(group,'you','timpesta',0).counter);
assert.equal(group.you.style, 'manu');
act(group,'you','rifiatu',0);
assert.equal(group.you.style, 'manu');
const spread = act(group,'you','timpesta',0);
assert.ok(spread.repeat && !spread.counter && spread.ms.every(m=>m===0.7));
console.log('Passed stance changes, preview isolation, tier reactions, healing and repeated group attacks.');

for (const type of ['rivale','picciottu']) {
  const d = createDuel(type,{danger:3, rival:type==='rivale'?{}:null});
  d.you.sciatu = 10;
  const f = d.foes[0];
  f.style = 'manu';
  assert.equal(act(d,'you','taliata',0).push,7);
  assert.equal(d.you.sciatu,9);
  assert.equal(damage('taliata',d.you,f).push,2);
  assert.equal(act(d,'you','taliata',0).push,2);
  assert.equal(f.weak,2);
  assert.equal(act(d,'you','timpulata',0).push,6);
}
const recv = fight(1);
actRemote(recv,0,'taliata',[4],7);
assert.equal(recv.you.weak,7);
actRemote(recv,0,'taliata',[3],7);
assert.equal(recv.you.weak,2);
assert.equal(fight(1).you.sciatu,2);
assert.equal(fight(10).you.sciatu,2);
console.log('Passed +25% counters, repeated weakening cap, opening breath and resets.');

// A full-health tap cannot spend the only PvP heal. The allowance belongs
// to each fighter and resets on the next challenge, even with the same kit.
{
  const moves = ['rifiatu', 'buaffa', 'taliata', 'timpesta'];
  const duel = () => createDuel('rivale', {moves, rival:{max:40}});
  const a = duel(), b = duel();
  assert.equal(act(a, 'you', 'rifiatu', 0), null);
  assert.equal(a.you.sciatu, 2);
  for (const d of [a, b, duel()]) {
    d.you.pac -= 15;
    assert.equal(act(d, 'you', 'rifiatu', 0).healed, 12);
    d.you.sciatu = 2;
    assert.equal(canUse(d, 'rifiatu'), false);
    assert.equal(act(d, 'you', 'rifiatu', 0), null);
    assert.equal(d.you.sciatu, 2);
    assert.ok(act(d, 'you', 'buaffa', 0));
  }
  const street = createDuel('picciottu', {moves});
  street.you.pac -= 24;
  for (let i=0; i<2; i++) {
    street.you.sciatu = 2;
    assert.equal(act(street, 'you', 'rifiatu', 0).healed, 12);
  }
  console.log('Passed PvP heal limit, full health, independent allowances, resets and repeat street heals.');
}

{
  const move = 'tubbiciantu', moves = [move, ...KIT.slice(0, 3)];
  assert.equal(POOL.indexOf(move), 13);
  assert.equal(priceOf(move), 100);
  const d = createDuel('picciottu', { danger: 3, foes: 4, moves });
  d.foes[3].down = true;
  d.foes[3].pac = 0;
  const before = d.foes.map(f => f.pac);
  d.you.sciatu = 3;
  assert.equal(act(d, 'you', move, 1), null);
  d.you.sciatu = 4;
  const ev = act(d, 'you', move, 1);
  assert.equal(d.you.sciatu, 0);
  assert.deepEqual(ev.splash.map(s => s.i), [0, 2]);
  assert.deepEqual(before.map((n,i) => n - d.foes[i].pac), [ev.splash[0].n, ev.total, ev.splash[1].n, 0]);
  assert.deepEqual(d.foes.slice(0,3).map(f => f.weak), [4,4,4]);
  const sender = fight(1, moves), receiver = fight(10);
  sender.you.sciatu = 4;
  const spin = act(sender, 'you', move, 0);
  const got = actRemote(receiver, 0, move, spin.hits, spin.push);
  assert.equal(got.total, spin.total);
  assert.equal(receiver.you.weak, 4);
}

{
  const moves = ['tappina', ...KIT.slice(0, 3)];
  assert.equal(POOL.indexOf('tappina'), 14);
  assert.equal(priceOf('tappina'), 50);
  for (const weak of [0, 12]) {
    const d = createDuel('picciottu', { foes: 3, moves });
    d.foes[1].style = 'testa';
    d.you.weak = weak;
    const before = d.foes.map(f => f.pac);
    const ev = act(d, 'you', 'tappina', 1);
    assert.equal(d.you.sciatu, 0);
    assert.deepEqual(ev.hits, weak ? [0, 10] : [11, 11]);
    assert.deepEqual(before.map((n,i) => n - d.foes[i].pac), [0, ev.total, 0]);
    assert.deepEqual(ev.splash, []);
  }
  const sender = fight(1, moves), receiver = fight(10);
  const pair = act(sender, 'you', 'tappina', 0);
  const got = actRemote(receiver, 0, pair.move, pair.hits);
  assert.equal(got.hits.length, 2);
  assert.equal(got.total, pair.total);
}

// Exhaust each percentile once. Every progression band must offer variety,
// without allowing a surprise jump straight from the easiest to the hardest.
const { rollOpponent, opponentGuide } = await import('../../src/sciarra/opponent.js');
let previousMean = 0;
for (let base = 1; base <= 5; base++) {
  const tiers = Array.from({length:100}, (_,i)=>rollOpponent(base, ()=>(i+0.5)/100));
  assert.ok(new Set(tiers).size >= 3);
  assert.ok(tiers.every(t=>t>=1 && t<=5 && Math.abs(t-base)<=2));
  const mean = tiers.reduce((a,b)=>a+b,0)/100;
  assert.ok(mean > previousMean);
  previousMean = mean;
  for (const en of [false,true]) {
    const guide = opponentGuide(base,en,1);
    assert.ok(guide.reward.includes('€'+winPay(1,base)));
    if (base>1) assert.notEqual(guide.label,opponentGuide(base,en,10).label);
  }
}
console.log('Passed street opponent variation, progression and reward previews.');
