// node tools/bench/sciarra-balance.mjs [trials per cell]. Fixed seed, no saves or network.
// Approximate animation slots and input latency. Rules, stat curves and daytime
// street odds are the game's. Win rates describe these bots, not live players.
import assert from 'node:assert/strict';
import * as R from '../../src/sciarra/sfida-rules.js';
import { perks, STATS } from '../../src/sciarra/skills.js';
globalThis.location = { search: '' };
globalThis.addEventListener = () => {};
const { STREET } = await import('../../src/city/danger.js');
const N = Number(process.argv[2] || 500);
let seed = 811;
const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const pick = a => a[Math.floor(roll() * a.length)];
const stats = n => perks(Object.fromEntries(STATS.map(s => [s.id, n])));
const starter = R.PLAYER.moves;
const mixed = ['buaffa', 'taliata', 'sfuttuta', 'timpesta'];
const dt = 0.1;
function bot(d) {
  return { d, bar: 0.55, ready: 0, goal: null };
}
function think(b, policy) {
  const { d } = b;
  if (d.you.sciatu < R.SCIATU_MAX && (b.bar += dt / d.you.atb) >= 1) {
    b.bar -= 1; R.fill(d, 'you');
  }
  const moves = d.you.moves;
  if (!b.goal) {
    b.goal = policy === 'repeat' ? 'buaffa' : moves.includes(policy) ? policy : pick(moves);
    b.ready = 0.4 + roll();
  }
  if (policy === 'read') {
    const f = R.alive(d)[0];
    const counter = moves.find(m => R.damage(m, d.you, f).m > 1);
    b.goal = counter || (d.you.lastAttack === 'buaffa' ? 'sfuttuta' : 'buaffa');
  }
  if (R.canUse(d, b.goal)) return (b.ready -= dt) <= 0;
  return false;
}
function attack(b, i) {
  const ev = R.act(b.d, 'you', b.goal, i);
  if (ev.bis) b.bar = Math.max(b.bar, R.BIS_REFILL);
  b.goal = null;
  return ev;
}
function street(tier, lv, moves, policy = 'random') {
  const k = tier - 1, types = Array.from({length:STREET.gang[k]}, (_, i) => i ? pick(R.FOE_TYPES) : 'picciottu');
  const d = R.createDuel(types[0], { danger:tier, types, foes:types.length, moves, perks:stats(lv) });
  const player = bot(d), bars = types.map(() => 0.05 + roll() * 0.25);
  let busy = 0, lastMine = false, join = 4 + roll()*4, time = 0;
  const pending = [];
  while (!d.over && time < 240) {
    time += dt;
    const ready = think(player, policy);
    for (const f of d.foes) {
      if (f.down) continue;
      if ((bars[f.k] += dt / f.atb) >= 1) { bars[f.k] -= 1; R.fill(d, f.k); }
      if (R.foeCan(d, f.k) && !pending.includes(f.k)) pending.push(f.k);
    }
    if ((busy -= dt) > 0) continue;
    if (time >= join) {
      join = time + (8 + roll()*6) * (tier === 5 ? 0.65 : 1);
      if (bars.length < Math.min(STREET.total[k], types.length + STREET.cap[k]) && roll() < STREET.join[k] &&
          R.addFoe(d, pick(R.FOE_TYPES)) >= 0) bars.push(0);
    }
    while (pending.length && !R.foeCan(d, pending[0])) pending.shift();
    if (ready && (!lastMine || !pending.length)) {
      attack(player, R.alive(d)[0].k); busy = 1.5; lastMine = true;
    } else if (pending.length) {
      const i = pending.shift(), ev = R.act(d,'them',null,i);
      if (ev.bis) bars[i] = Math.max(bars[i], R.BIS_REFILL);
      R.guard(d, ev, 'strong'); busy = 2; lastMine = false;
    }
  }
  return [d.over === 'you', time, !d.over];
}
function duel(a, b, policy, other, moves) {
  const players = [a,b].map(lv => bot(R.createDuel('rivale', { rival:{}, perks:stats(lv), moves })));
  let time = 0, busy = 0;
  while (time < 180) {
    time += dt;
    const ready = [think(players[0], policy),think(players[1], other)];
    if ((busy -= dt) > 0 || !ready.some(Boolean)) continue;
    const i = ready.every(Boolean) ? (roll() < 0.5 ? 0 : 1) : +ready[1];
    const ev = attack(players[i], 0), dst = players[1-i].d;
    assert.ok(ev.hits.every((h,j) => h <= R.maxBlow(ev.move,2,j === ev.hits.length-1)));
    assert.equal(ev.hits.reduce((a,b)=>a+b,0),ev.total);
    R.guard(dst, R.actRemote(dst,0,ev.move,ev.hits,R.MOVES[ev.move].push), 'strong');
    players[i].d.foes[0].pac = dst.you.pac;
    if (dst.over) return [i === 0, time, false];
    busy = 1.6;
  }
  return [false,time,true];
}
function run(fn) {
  let wins = 0, secs = 0, timeouts = 0;
  for (let i=0;i<N;i++) {
    const [won,time,timeout] = fn(); wins += +won; secs += time; timeouts += +timeout;
  }
  return (100*wins/N).toFixed(1)+'%/'+Math.round(secs/N)+'s/'+timeouts;
}
console.log(N,'each, win rate / average duration / timeouts');
for (const deck of [starter,mixed]) {
  console.log(deck.join(', '), 'stat levels 1 through 10');
  for (const {level} of R.DISTRICTS) console.log(level,...[1,2,3,4,5,6,7,8,9,10].map(lv=>run(()=>street(level,lv,deck))));
}
for (const [a,b,x,y,m] of [[1,1,'random','random',starter],[5,5,'read','repeat',starter],[5,5,'read','random',starter],[7,7,'random','random',mixed],[5,5,'read','repeat',mixed],[5,5,'read','random',mixed],[5,7,'read','random',mixed],[10,1,'random','random',starter]]) {
  console.log(m === starter ? 'starter' : 'mixed',a,b,x,y,run(()=>duel(a,b,x,y,m)));
}

for (const {level, recommended} of R.DISTRICTS) {
  for (const policy of ['read', ...starter]) console.log('street',level,recommended,policy,run(()=>street(level,recommended,starter,policy)));
}
