// node tools/bench/sciarra-rules.mjs
import assert from 'node:assert/strict';
import { createDuel, addFoe, act, actRemote, guard, damage, maxBlow, FOE_TYPES, POOL, MOVES, STYLE_NAME, DISTRICTS } from '../../src/sciarra/sfida-rules.js';
import { perks, STATS, winPay } from '../../src/sciarra/skills.js';

import { KIT, loadout, owns, bought } from '../../src/sciarra/mossi.js';

const save = new Map();
globalThis.localStorage = { getItem: k => save.get(k) ?? null, setItem: (k, v) => save.set(k, v) };
assert.deepEqual(KIT, ['buaffa', 'timpulata', 'taliata', 'sfuttuta']);
assert.deepEqual(loadout(), KIT);
assert.deepEqual(createDuel('picciottu').you.moves, KIT);
assert.ok(KIT.every(owns));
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
      assert.ok(f.max > prev.max && f.atb < prev.atb && f.perks.dmgK > prev.perks.dmgK);
      assert.ok(winPay(2,danger) > winPay(2,danger-1));
    }
    const extra = addFoe(d, type);
    assert.equal(d.foes[extra].max, f.max);
    assert.equal(d.foes[extra].perks.dmgK, f.perks.dmgK);
    prev = f;
  }
}
const fight = (lv, moves) => createDuel('rivale', {rival:{pac:81}, danger:5, perks:stats(lv), moves});
const a = fight(10), b = fight(1,['taliata','sfuttuta','timpesta','buaffa']);
assert.equal(a.you.max,81);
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
assert.ok(reply.bis && reply.m > 1);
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
    assert.ok(!repeat || !ev.bis);
  }
}
console.log('Passed districts, reinforcements, co-op packing, rewards, real stats, counters, repeats and multi-hit totals.');
