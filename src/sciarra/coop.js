import { CODES, initFood, eat } from './spisa-rules.js';
const FOOD_INIT=13, FOOD=14; // ordered guest request, echoed only after host acceptance
// One partner per public NPC ring. Ordered relay messages have eight bytes:
// tag, session, operation, five payload bytes. Only the host advances NPCs.
// Slot numbers stay stable even when the original fight already had casualties.
import { act, actRemote, guard, createDuel, FOE_TYPES, TYPES, MOVES, POOL, mult, SCIATU_MAX } from './sfida-rules.js';
import { levels, perks } from './skills.js';
const ASK = 1, META = 2, START = 3, READY = 4, PICK = 5, LEFT = 6, PING = 7, STATE = 8, HIT = 9, RETRY = 10, LOST = 11;
const WIND = 12; // remaining four bytes carry each NPC’s breath and bar fraction
// Two bits per live slot at join. A host-targeted NPC strike updates
// one slot in the existing state opcode. Guest hits already carry the move.
const STYLES = ['manu','testa','vuci'], STANCE = 16;
const isStance = op => op >= STANCE && op < STANCE + STYLES.length * 4;
const ACK = 64, PARTNER = 128;
const moves = Object.keys(MOVES);
const now = () => performance.now();

export function createCoop({ state, watch, car, radius, available, begin, close, root, notice, playMove, partner, refresh, lose, resolveFood }) {
  let pending, serial = Math.floor(Math.random() * 256);
  function session(peer, id, guest) {
    return { ...peer, id, guest, rx: now(), tx: now(), events: [],
      post(op, ...data) { this.tx = now(); return peer.send([28, id, op, ...data]); } };
  }
  function hud(c, hp) {
    if (!c.label) {
      c.label = document.createElement('div');
      c.label.className = 'sf-ally';
      root.append(c.label);
    }
    c.label.textContent = c.name + '  ♥ ' + hp + '/' + c.max;
  }
  function ask(peer) {
    if (pending || !available() || !car.onFoot) return;
    const lv = levels();
    pending = session(peer, ++serial & 255, true);
    pending.post(ASK, lv.forza, lv.parata, lv.lestizza, lv.pacienza, lv.ciatu);
  }
  function drop() {
    if (pending) { pending = null; notice(); }
    const s = state(), c = s?.coop;
    if (!c || c.ended) return;
    c.ended = true;
    if (c.guest) { close(); notice(); }
    else { c.label?.remove(); s.coop = null; }
  }
  function end(op = LEFT) {
    const c = state()?.coop;
    if (c && !c.ended) { c.ended = true; c.post(op); }
  }
  function tick(here) {
    // INFO is rate-limited to one vehicle change per 2.2s. A fast tap on
    // leaving a car may precede both the foot state and the final position.
    const s = state(), req = s?.arrival;
    if (req && (nearby(req.p, s) || now() >= req.until || !here(req.peer.h))) {
      s.arrival = null;
      accept(req.peer, req.b, req.p, here(req.peer.h));
    }
    if (pending && now() - pending.rx > 5000) { pending.post(LEFT); pending = null; notice(); }
    const c = state()?.coop;
    if (!c || c.ended) return;
    if (!c.guest && !c.helper && now() - c.rx > 5500) return drop();
    if (!here(c.h) || now() - c.rx > 12000 || (c.wait && now() - c.wait > 9000)) return drop();
    if (now() - c.tx > 3500) {
      if (c.guest) c.post(PING);
      else {
        const s = state();
        c.post(WIND, ...c.slots.map(k => (s.duel.foes[k].sciatu << 4) | Math.min(15, Math.round(s.foes[k].bar * 15))));
      }
    }
  }
  function nearby(p, s) {
    return p.shown && p.vehicle === 'foot' && Math.hypot(p.x - s.cx, p.z - s.cz) < radius + 2;
  }
  function accept(peer, b, p, allowed) {
    const s = state(), c = session(peer, b[1], false);
    if (!allowed || !s || s.pvp || s.coop || s.duel.over || !['intro','fight'].includes(s.phase) ||
        !nearby(p, s)) return c.post(LEFT);
    const [, , , forza, parata, lestizza, pacienza, ciatu] = b;
    c.skills = perks({ forza, parata, lestizza, pacienza, ciatu });
    const d = s.duel;
    c.slots = d.foes.filter(f => !f.down).map(f => f.k);
    if (!c.slots.length || c.slots.length > 4) return c.post(LEFT);
    s.coop = c;
    let looks = 0, styles = 0;
    const roster = c.slots.map((k, i) => {
      const f = d.foes[k];
      styles |= STYLES.indexOf(f.style) << (2 * i);
      if (TYPES[f.type].variants.indexOf(s.foes[k].variant) === 1) looks |= 1 << i;
      return (FOE_TYPES.indexOf(f.type) << 6) | f.pac;
    });
    // Four appearance bits in the low nibble. Carry the host ring's
    // district in the high nibble, even on a neighbourhood boundary.
    c.post(META, d.you.max, looks | (d.district.level << 4), Math.round(d.you.perks.lv * 5), styles);
    c.post(START, d.you.pac, ...roster);
  }
  function enter(c, b) {
    const w = watch.near(car.x, car.z), roster = Array.from(b.slice(4));
    pending = null;
    const types = roster.map(v => FOE_TYPES[v >> 6]);
    if (!c.max || !w?.inside || w.h !== c.h || !car.onFoot || !available() || !types.length || types.some(t => !t)) {
      c.post(LEFT); notice(); return;
    }
    const variants = types.map((t, i) => TYPES[t].variants[(c.looks >> i) & 1]);
    watch.dismiss(c.h);
    if (!begin(types[0], { x: w.x, z: w.z, a: w.angle, variants, coop: c, types })) { c.post(LEFT); notice(); return; }
    const s = state(), d = s.duel;
    if (d.foes.length !== types.length) { c.post(LEFT); return drop(); }
    d.foes.forEach((f,i) => { s.foes[i].shown = f.pac = roster[i] & 63;
      if (c.styles != null) f.style = STYLES[(c.styles >> (2 * i)) & 3] || f.style; });
    hud(c, b[3]); refresh();
    const f=d.you.food;
    if (f) c.post(FOOD_INIT,f.bonus,f.glasses,f.heavy);
    c.post(READY, +d.blessed | (+d.ride << 1), ...d.you.moves.map(m => POOL.indexOf(m)));
  }
  function receive(peer, b, p, allowed) {
    const s = state(), op = b[2];
    if (op === ASK && b.length === 8) {
      if (allowed && s && !s.pvp && !s.coop && !s.arrival && !s.duel.over && !nearby(p, s) && p.shown &&
          Math.hypot(p.x - s.cx, p.z - s.cz) < radius + 12) {
        s.arrival = { peer, b: b.slice(), p, until: now() + 2600 };
      } else accept(peer, b, p, allowed);
      return true;
    }
    const c = pending || s?.coop;
    if (!c || c.h !== peer.h || c.id !== b[1] || c.ended) return false;
    c.rx = now();
    if (op === LEFT) {
      if (c.guest && s?.duel.over === 'you') c.ended = true;
      else drop();
      return true;
    }
    if (pending) {
      if (op === META && (b.length === 6 || b.length === 7)) { c.styles = b[6]; c.max = b[3]; c.looks = b[4] & 15; c.danger = b[4] >> 4; }
      if (op === START && b.length >= 5 && b.length <= 8) enter(c, b);
    } else if (c.guest) {
      if (op === WIND && b.length === 3 + s.foes.length) {
        s.foes.forEach((f,i) => { f.bar = (b[i+3] & 15) / 15; s.duel.foes[i].sciatu = b[i+3] >> 4; });
      }
      if (op === RETRY) { c.request=null; c.wait = null; refresh(); }
      if ((op === FOOD && c.request && b.length===5 && b[3]===c.request.code && b[4]===c.request.slot) || op === LOST || (op === HIT && b.length >= 6 && moves[b[4]] && s.foes[b[3]]) ||
          (b.length === 4 + s.foes.length && (op === STATE || (isStance(op) && s.foes[op & 3]) || (op >= ACK && POOL[(op & 63) >> 2] && s.foes[op & 3])))) {
        if (c.events.length >= 16) drop(); else c.events.push(b);
      }
    } else if (op===FOOD_INIT && !c.helper && b.length===6) {
      c.food=[Math.min(20,b[3]),Math.min(5,b[4]),Math.min(3,b[5])];
    } else if (op===FOOD && c.helper?.you.food && !c.pick && b.length===6 && CODES[b[3]] && b[4]<c.slots.length) {
      c.pick=b;
    } else if (op === READY && !c.helper && b.length === 8) {
      const deck = Array.from(b.slice(4), i => POOL[i]);
      if (deck.some(m => !m)) return false;
      c.helper = createDuel(s.type, { danger: s.duel.district.level, perks: c.skills, moves: deck, blessed: !!(b[3] & 1), ride: !!(b[3] & 2) });
      if (c.food) initFood(c.helper,...c.food);
      c.helper.foes = s.duel.foes;
      c.max = c.helper.you.max; c.targetGuest = true;
      hud(c, c.max);
    } else if (op === PICK && c.helper && !c.pick && POOL[b[3]] && b[4] < c.slots.length && b.length === 6) c.pick = b;
    return true;
  }
  function sync(op = STATE) {
    const s = state(), c = s.coop;
    if (c && !c.guest && !c.ended) c.post(op, s.duel.you.pac, ...c.slots.map(k => s.duel.foes[k].pac));
  }
  function after(ev) {
    const c = state().coop;
    if (!c || c.guest || ev.partner) return;
    const slot = c.slots.indexOf(ev.i);
    if (slot < 0) return sync();
    sync(ev.side === 'you' ? PARTNER + POOL.indexOf(ev.move) * 4 + slot
      : STANCE + 4 * STYLES.indexOf(MOVES[ev.move].style) + slot);
  }
  function requestFood(id,slot) {
    const s=state(), c=s.coop;
    c.request={code:CODES.indexOf(id),slot}; c.wait=now();
    c.post(FOOD,c.request.code,slot,s.duel.you.sciatu); refresh();
  }
  function pick(move, foe) {
    const s = state(), c = s.coop;
    c.wait = now(); c.post(PICK, POOL.indexOf(move), foe.k, s.duel.you.sciatu); refresh();
  }
  // Resolve an ally's pick between local animations, against the host's actual opponents.
  function next() {
    const s = state(), c = s.coop, d = s.duel;
    if (!c || c.ended) return false;
    if (!c.guest) {
      if (!c.pick) return false;
      const b = c.pick; c.pick = null;
      const k = c.slots[b[4]], move = POOL[b[3]];
      c.helper.you.sciatu = Math.min(SCIATU_MAX, b[5]);
      if (b[2]===FOOD) {
        if (eat(c.helper,CODES[b[3]],k)===null) { c.post(RETRY); return false; }
        hud(c,c.helper.you.pac);
        c.post(FOOD,b[3],b[4]); return true;
      }
      const ev = act(c.helper, 'you', move, k);
      if (!ev) { c.post(RETRY); return false; }
      d.over = c.helper.over;
      sync(ACK + b[3] * 4 + b[4]); hud(c, c.helper.you.pac);
      partner(s.foes[k], move); return true;
    }
    const b = c.events.shift();
    if (!b) return !!c.wait;
    const op = b[2];
    if (op===FOOD) {
      if (c.request && c.request.code===b[3] && c.request.slot===b[4]) {
        c.request=null; c.wait=null;
        resolveFood(CODES[b[3]],b[4]); refresh();
      }
      return true;
    }
    if (op === LOST) { lose(); return true; }
    if (op === HIT) {
      const move = moves[b[4]], mv = MOVES[move];
      const ev = actRemote(d, b[3], move, Array.from(b.slice(5)), mv.push);
      if (ev) {
        ev.m = mult(mv.style, d.you.style); ev.counter = ev.m > 1;
        ev.drained = Math.min(mv.drain || 0, d.you.sciatu); d.you.sciatu -= ev.drained;
        playMove(ev, s.foes[b[3]]);
      }
      return true;
    }
    hud(c, b[3]);
    const slot = op & 3, move = POOL[(op & 63) >> 2], own = op >= ACK && op < PARTNER;
    if (isStance(op)) d.foes[slot].style = STYLES[(op - STANCE) >> 2];
    // A Vuciata may have drained breath during the round trip. Honour the
    // already accepted pick, then resume the local breath clock.
    if (own) d.you.sciatu = Math.max(d.you.sciatu, Math.max(1, MOVES[move].cost));
    const ev = own && act(d, 'you', move, slot);
    if (own) c.wait = null;
    d.foes.forEach((f,i) => { f.pac = b[4+i]; f.down = !f.pac; });
    d.over = d.foes.every(f => f.down) ? 'you' : null;
    if (ev) playMove(ev, s.foes[slot]);
    else if (op >= PARTNER || d.over) partner(s.foes[slot], move);
    else refresh();
    return true;
  }
  function redirect(foe) {
    const c = state().coop;
    if (!c?.helper || c.helper.over) return false;
    c.targetGuest = !c.targetGuest;
    if (c.targetGuest) return false;
    const ev = act(c.helper, 'them', null, foe.k);
    if (!ev) return false;
    c.post(HIT, c.slots.indexOf(foe.k), moves.indexOf(ev.move), ...ev.hits);
    guard(c.helper, ev, 'strong'); hud(c, c.helper.you.pac);
    partner(foe, ev.move, true);
    return true;
  }
  function defender() {
    const s = state(), c = s.coop;
    return c?.targetGuest && c.helper && !c.helper.over ? c.helper : s.duel;
  }
  return { sync, requestFood, ask, defender, active: () => !!pending || !!state()?.coop, pending: () => !!pending, receive, tick, drop, end, next, pick, after, redirect, lost: () => end(LOST) };
}
