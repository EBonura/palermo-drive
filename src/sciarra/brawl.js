// On foot while a quarter hunts you: the picciotti who reach you leave their scooter and slap you (the owner, 4 December 2026). src/police/police.js says who got off ('pd-mob-off') and when they
// all go home ('pd-mob-home'). Each fighter is one of the crowd's scripted people (no new draw call), at most MAX of them, and nothing here runs while there are none.
// Slapping one sends him flying and he comes back; three of theirs and it is the fermo, the same one as when the scooters box the lapa in.
// Slapped twice, a picciotto stays down and goes home ('pd-picciotto-ko' { n, need }); out cold as many as the quarter needs (NEED by its level) and the hunt is beaten: 'pd-gang-beaten'
// (src/city/danger.js forgets the quarter's score, src/jobs/job-civic.js pays the purse). The owner's friend's idea, 5 December 2026: get out and slap the gargi.
import { createSlap } from './slap.js';
import { sfx } from '../audio/sfx.js';
import { gang, dangerAt } from '../city/danger.js';

const NEED = [2, 3, 3, 4, 4], OUT = 2;   // picciotti out cold to beat a hunt, by the quarter's level 1..5 (never more than MAX: the police let at most four off); slaps that put one out
const MAX = 4, RUN = 3.4, REACH = 1.35, WINDUP = 0.4, BETWEEN = 1.5, STUN = 0.9, HITS = 3, FORGET = 9;
const SAY = [['Ooooou cucììììì!', 'Oiiii, cousin!'], ['Fieimmati cos’inutile!', 'Stop, you useless thing!']];   // the owner's own lines, as shouted from the scooters (src/police/police.js)

export function createBrawl({ scene, camera, car, pedestrians, groundY, shout, cam, onFermo }) {
  const list = [], hand = createSlap({ scene, camera });
  let hits = 0, since = 0, next = 0, stun = 0, kx = 0, kz = 0, swinger = null, kos = 0;
  const drop = f => pedestrians.remove(f.id);
  function clear() { for (const f of list) drop(f); list.length = 0; hits = 0; stun = 0; swinger = null; hand.cancel(); gang.box = 0; kos = 0; }
  addEventListener('pd-mob-home', clear);
  addEventListener('pd-mob-off', e => {
    const { x, z, variant } = e.detail;
    if (list.length >= MAX) return;
    const id = pedestrians.spawnScripted(variant, x, z); if (id < 0) return;
    list.push({ id, c: pedestrians.puppet(id), air: 0, vx: 0, vz: 0, spin: 1, took: 0, out: false });
    if (list.length === 1) next = 0.8;
    shout(x, groundY(x, z) + 1.9, z, SAY[(Math.random() * SAY.length) | 0][document.documentElement.lang === 'en' ? 1 : 0]);
  });

  // Living streets (src/streetlife/pedestrians.js, 'pd-grudge'): someone of the crowd you slapped or bumped comes back for one slap of their own, then goes on their way. No fermo, no gang count.
  // This is the hook for the street battle rings (thread "Design street battle rings"): a listener added before this one can take the person over instead and set detail.ok.
  // registered a tick late, so that src/sciarra/sfida.js's listener (made after this one in src/main.js) hears it first: at the window, Chrome calls the listeners in the order they were
  // added whatever their capture flag, and this one took every grudge before the Sciarra ring could
  setTimeout(() => addEventListener('pd-grudge', e => {
    const d = e.detail; if (d.ok || list.length >= MAX) return;
    const id = pedestrians.spawnScripted(d.v, d.x, d.z); if (id < 0) return;
    list.push({ id, c: pedestrians.puppet(id), air: 0, vx: 0, vz: 0, spin: 1, took: 0, out: false, grudge: true, ttl: 10 });
    d.ok = true; if (next < 0.6) next = 0.6;
    shout(d.x, groundY(d.x, d.z) + 1.9, d.z);   // no text: an insult of the place (src/streetlife/shouts.js)
  }), 0);
  // a grudge settled (or given up): off they go, and out of the crowd once far
  function leave(f) {
    const i = list.indexOf(f); if (i >= 0) list.splice(i, 1);
    if (swinger === f) { swinger = null; hand.cancel(); }
    const id = f.id, a = Math.atan2(f.c.x - car.x, f.c.z - car.z); f.c.state = 'stand';
    pedestrians.walkTo(id, f.c.x + Math.sin(a) * 25, f.c.z + Math.cos(a) * 25, 1.3, () => pedestrians.remove(id));
    setTimeout(() => pedestrians.remove(id), 20000);
  }

  // the player's slap: the nearest fighter in front goes flying. Returns the point hit, or null
  function strike(x, z, fx, fz, r = 2) {
    let best = null, bd = r * r;
    for (const f of list) {
      const dx = f.c.x - x, dz = f.c.z - z, d2 = dx * dx + dz * dz;
      if (f.air > 0 || f.out || d2 >= bd || dx * fx + dz * fz < 0.1) continue;
      best = f; bd = d2;
    }
    if (!best) return null;
    const at = { x: best.c.x, y: best.c.y + 1.25, z: best.c.z }, a = Math.atan2(best.c.x - x, best.c.z - z) + 0.8;
    if (++best.took >= (best.grudge ? 1 : OUT)) best.out = true;
    best.air = 0.001; best.vx = Math.sin(a) * 5.5; best.vz = Math.cos(a) * 5.5; best.spin = Math.random() < 0.5 ? 1 : -1; best.c.state = 'stand';
    if (swinger === best) { swinger = null; hand.cancel(); }
    return at;
  }

  const AIR = 1.3, LIE = 1.6;   // seconds in the air, then on the ground
  function fall(f, dt) {
    const c = f.c; f.air += dt;
    if (f.air < AIR) {
      const u = f.air / AIR; c.x += f.vx * dt; c.z += f.vz * dt; c.lift = 10.4 * u * (1 - u); c.roll = f.spin * u * Math.PI * 4.5; c.size = 1.35;
    } else {
      if (f.air - dt < AIR) sfx('boing', 0.9);
      c.lift = 0; c.size = 1; c.roll = f.spin * Math.PI / 2;
      if (f.air > AIR + LIE) { f.air = 0; c.roll = 0; if (f.out) knockedOut(f); }
    }
  }
  // out cold: he limps off home, and the count goes up; enough of them and the hunt is beaten
  function knockedOut(f) {
    const i = list.indexOf(f); if (i >= 0) list.splice(i, 1);
    if (swinger === f) { swinger = null; hand.cancel(); }
    shout(f.c.x, groundY(f.c.x, f.c.z) + 1.9, f.c.z, document.documentElement.lang === 'en' ? 'Fine, fine, I am going!' : 'Bbonu, bbonu, mi nni vaju!');   // DRAFT for the owner
    const id = f.id, a = Math.atan2(f.c.x - car.x, f.c.z - car.z); pedestrians.walkTo(id, f.c.x + Math.sin(a) * 25, f.c.z + Math.cos(a) * 25, 1.2, () => pedestrians.remove(id));
    setTimeout(() => pedestrians.remove(id), 20000);
    if (f.grudge) return;   // a passer-by, not the gang: nothing to count
    kos++;
    const need = Math.min(MAX, NEED[Math.max(0, dangerAt(car.x, car.z) - 1)] || 3);
    dispatchEvent(new CustomEvent('pd-picciotto-ko', { detail: { n: Math.min(kos, need), need } }));
    if (kos >= need) { const n = kos; for (const o of list) drop(o); list.length = 0; hits = 0; stun = 0; swinger = null; hand.cancel(); gang.box = 0; gang.close = false; kos = 0; dispatchEvent(new CustomEvent('pd-gang-beaten', { detail: { n } })); }
  }

  function playerHit(f) {
    const dx = car.x - f.c.x, dz = car.z - f.c.z, d = Math.hypot(dx, dz) || 1;
    if (d > REACH + 0.7) return null;   // you got out of the way
    stun = STUN; kx = dx / d * 4.5; kz = dz / d * 4.5; since = 0; next = BETWEEN;
    sfx('slap', 1); cam({ trauma: 0.5 });
    const at = { x: car.x, y: groundY(car.x, car.z) + 1.4, z: car.z };
    if (f.grudge) { f.ttl = Math.min(f.ttl, 1.2); return at; }   // one slap back is enough: they go on their way
    hits++;
    if (hits >= HITS) { clear(); onFermo(); }
    return at;
  }

  return {
    strike, clear,
    count: () => list.length,
    // what the walker does while slapped: a velocity to carry them off and how far over they lean (radians), or null
    fighting: () => list.reduce((n, f) => n + (f.out ? 0 : 1), 0),   // picciotti still on their feet (src/main.js: two quick slaps are two slaps for them, not A Boccia)
    stunned: () => (stun > 0 ? { vx: kx * stun / STUN, vz: kz * stun / STUN, lean: Math.sin((1 - stun / STUN) * Math.PI) * 1.2 * Math.sign(kx || 1) } : null),
    update(dt, onFoot) {
      if (stun > 0) stun -= dt;
      if (!list.length) return;
      if (!onFoot) { clear(); return; }
      if (hits && (since += dt) > FORGET) hits = 0;
      if (list.some(f => !f.grudge)) { gang.box = hits / HITS; gang.close = true; }
      next -= dt;
      for (const f of list) {
        const c = f.c;
        if (f.air > 0) { fall(f, dt); if (!list.includes(f)) break; continue; }
        if (f.grudge && f !== swinger && (f.ttl -= dt) <= 0) { leave(f); break; }
        const dx = car.x - c.x, dz = car.z - c.z, d = Math.hypot(dx, dz) || 1;
        c.th = Math.atan2(dx, dz);
        if (f === swinger) { c.state = 'stand'; continue; }
        if (d > REACH) {   // straight at you; two of them never stand in the same spot
          c.state = 'walk'; c.tx = car.x - dx / d * REACH * 0.9; c.tz = car.z - dz / d * REACH * 0.9; c.speed = RUN;
          for (const o of list) { if (o === f || o.air > 0) continue; const ox = c.x - o.c.x, oz = c.z - o.c.z, od = Math.hypot(ox, oz); if (od > 0.01 && od < 0.7) { c.x += ox / od * (0.7 - od) * 0.5; c.z += oz / od * (0.7 - od) * 0.5; } }
        } else {
          c.state = 'stand';
          if (next <= 0 && !swinger && stun <= 0) { swinger = f; next = BETWEEN; f.wind = WINDUP; }
        }
      }
      if (swinger) {
        const f = swinger;
        if (f.wind > 0) {   // he leans back first: time to hit him or step away
          f.wind -= dt; f.c.lift = 0.12 * Math.sin((1 - f.wind / WINDUP) * Math.PI);
          if (f.wind <= 0) { f.c.lift = 0; if (hand.start(() => playerHit(f))) sfx('swish', 0.8); }
        } else if (!hand.busy()) swinger = null;
      }
      const s = swinger || list[0];
      if (s) hand.update(dt, s.c.x, s.c.y, s.c.z, s.c.th);
    },
  };
}
