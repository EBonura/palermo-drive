// A Sciarra between two players online (the owner, 7 Dec 2026: "now that we have the sciarra we can have player battle!"). Mockups: https://claude.ai/artifact/4jzfN41epWjWspkiiPpQC4
// Nothing changes on the relay: every message is a TO frame's direct field (1 to 8 bytes, only to a player near enough to be held), like the drinks (4 to 7) and the bumps (8).
// Old clients drop these first bytes as bad frames. The challenge and its answer live here; the fight's own messages (HIT, OUCH, PAC, KO) are src/sciarra/sfida.js's (pvpIn).
//   CHAL  [16, id, pacienza, wins, losses, velocitudini]   challenger -> other: the card top left, with the record. Velocitudini: the stat's level (1 to 10), for the time bar the other game shows
//   ACC   [17, id, pacienza, wins, losses, velocitudini]   the yes
//   FOOD  [29, id, version] immediately after CHAL advertises item support. Old peers
//   ignore it and reply with the usual six bytes. A trailing version on ACC
//   and START confirms both peers support items before anyone spends stock.
//   LOOK  [24, 7 bytes]                       the sender's Autista (src/sciarra/look-wire.js), right after a CHAL and after an ACC: the fight draws them as themselves (src/sciarra/rival-sprite.js)
//   START [18, id, x lo, x hi, z lo, z hi, axis]   the challenger found the ring: centre in half metres (int16), axis in 256ths of a turn. Each side then frames it from where its camera has room
//                                                  (the other side starts from the axis turned round, so where both cameras fit each stands on the other's far mark)
//   NO    [19, id, why]                       no thanks (0), busy (1), too far (2), no room for a ring (3), not on foot (4)
// Each game counts its own Pacienza and judges its own parries (src/sciarra/sfida.js). No money for a win against a player (no farming); the record is kept (src/sciarra/mossi.js pvpRecord).
// All the Sicilian lines are DRAFTS (Cademia Siciliana check).
import { PVP, PLAYER, BLESS_PAC } from '../sciarra/sfida-rules.js';
import { perks, level, EFFECT, MAX_LEVEL } from '../sciarra/skills.js';
import { driver } from '../garage/driver.js';
import { packLook, LOOK_BYTES } from '../sciarra/look-wire.js';
import { pvpRecord } from '../sciarra/mossi.js';
import { createAsk } from '../ui/hud-ask.js';
import { createJoinBanner } from '../sciarra/join-banner.js';

const ITEM_VERSION = 2; // reduced meal and combo heals, delayed Setteveli, fruit
const R = 25, FAR = 40, TTL_MS = 15000, GAP_MS = 10000, WAIT_MS = 6000, LOST_MS = 10000, AWAY_MS = 6000, MUTE_MS = 60000;   // LOST_MS, AWAY_MS: nothing heard from the one I fight, or their game in a menu, for this long: they left (both under the 15 s after which a hit with no answer makes the fight not valid, src/sciarra/sfida.js PVP_OUCH_S)
const NO_NO = 0, NO_BUSY = 1, NO_FAR = 2, NO_RING = 3, NO_FOOT = 4;
const FIST = '<path d="M6.5 12V8.5a1.5 1.5 0 0 1 3 0V11M9.5 10.5V7a1.5 1.5 0 0 1 3 0v3.5M12.5 10.5V7.5a1.5 1.5 0 0 1 3 0v3.5M15.5 11V9.5a1.5 1.5 0 0 1 3 0V14c0 3.5-2.6 6-6 6s-6-2-6-5.2V12.5a1.5 1.5 0 0 0-2.5-1"/>';

export function createSciarraNet({ others, rm, car, game, sfida, send, nameOf, toast, tr, note, chirp, inMission, getOut }) {   // getOut(): out of the vehicle, on foot where it stands (a Sciarra asked or accepted at the wheel)
  let mine = null, incoming = null, fight = null, lastAt = -1e9, seq = 0, card = null;
  const ask = createAsk({ id: 'sciarra', icon: FIST });
  const joinBanner = createJoinBanner({ tr, car, onJoin: w => { if (free() && !incoming && !mine && !fight) sfida.coop.ask(peer(w.h)); }, touch: () => document.documentElement.classList.contains('touch') });
  const myPac = () => Math.min(255, PLAYER.pac + (perks().pac || 0));
  const PAC_MAX = PLAYER.pac + EFFECT.pacienza[MAX_LEVEL - 1] + BLESS_PAC;   // no Panza above what the top stat gives (the owner, 11 Dec 2026): a challenge or a yes that claims more is not answered
  const mySpeed = () => level('lestizza');
  // my Autista, packed once the creator's lists have loaded (the default man until then, and for a player who never made one)
  let lookBytes = null, lookFor = null;
  const prepLook = () => import('../garage/driver-compose.js').then(async c => { const spec = driver.spec(), m = await c.loadManifest(); lookBytes = packLook(c.cleanSpec(spec || c.defaultSpec()), m); lookFor = spec; }).catch(() => {});
  function myLook(h) {
    const spec = driver.spec();
    if (lookBytes && lookFor === spec) return to(h, [PVP.LOOK, ...lookBytes]);
    import('../garage/driver-compose.js').then(async c => { const m = await c.loadManifest(); lookBytes = packLook(c.cleanSpec(spec || c.defaultSpec()), m); lookFor = spec; to(h, [PVP.LOOK, ...lookBytes]); }).catch(() => {});
    return true;
  }
  const rec = () => { const r = pvpRecord(); return [Math.min(255, r.w), Math.min(255, r.l)]; };
  const dist = h => { const p = others.get(h); return p && Number.isFinite(p.x) ? Math.hypot(p.x - car.x, p.z - car.z) : Infinity; };
  const here = h => { const p = others.get(h); return !!(p && p.shown && rm.remotes.get(h)); };
  const onFoot = h => others.get(h)?.vehicle === 'foot';
  const free = () => game.state === 'play' && !sfida.busy() && !sfida.active() && !inMission();   // on foot or at the wheel (the owner, 11 Dec 2026: it should happen mostly while driving): whoever is in a vehicle gets out as the ring opens (begin)
  const peer = h => ({ h, name: nameOf(h), send: bytes => to(h, bytes) });
  const to = (h, bytes) => send(h, Uint8Array.from(bytes));

  // the talk wheel's "Ciaicchi aggaddu?" (the owner's line, 7 Dec 2026): the nearest player on foot within R
  function challenge(to_ = null) {   // to_: that player (the Online list's button); none: the nearest
    const now = performance.now();
    if (!free()) return false;
    if (mine || now - lastAt < GAP_MS) { toast(tr('Aspiatta na picca', 'Wait a moment'), mine ? tr(`Aspiattu a ${mine.name}`, `Waiting for ${mine.name}`) : '', true); return false; }
    let best = null, bd = R;
    if (to_ != null) { if (here(to_) && dist(to_) < R) best = to_; } else for (const [h] of others) { if (!here(h)) continue; const d = dist(h); if (d < bd) { bd = d; best = h; } }
    if (!best) { toast(tr('Nuḍḍu vicinu', 'Nobody close by'), tr(`Entro ${R} m`, `Within ${R} m`), true); return false; }
    const id = (seq = (seq + 1) & 255), [w, l] = rec();
    if (!to(best, [PVP.CHAL, id, myPac(), w, l, mySpeed()])) return false;
    if (game.spisa) to(best, [PVP.FOOD, id, ITEM_VERSION]);
    myLook(best);
    lastAt = now; mine = { to: best, id, name: nameOf(best), until: now + TTL_MS };
    note(tr(`Sfida mandata a ${mine.name}`, `Challenge sent to ${mine.name}`));
    return true;
  }
  function closeCard() { if (card) { const c = card; card = null; ask.hide(); setTimeout(() => c.remove(), 340); } }
  function showCard(o) {
    closeCard(); card = document.createElement('div'); card.className = 'pd-online pd-drinkcard'; card.setAttribute('role', 'alertdialog');
    const q = document.createElement('div'); q.className = 'dk-q'; q.textContent = tr(`${o.name} ciaicca aggaddu`, `${o.name} challenges you to a Sciarra`)   // the owner's line, 11 Dec 2026;
    const z = document.createElement('div'); z.className = 'dk-z';
    const a = document.createElement('span'); a.textContent = tr(`Vinciu ${o.w} · Persi ${o.l}`, `Won ${o.w} · Lost ${o.l}`);
    const b = document.createElement('b'); b.style.color = '#fff'; b.textContent = tr(`Panza ${o.pac}`, `Patience ${o.pac}`); z.append(a, b);
    const mk = (txt, yes) => { const bt = document.createElement('button'); bt.type = 'button'; bt.innerHTML = `<i class="pdk" data-k="${yes ? 'A' : 'B'}"></i><span></span>`; bt.lastChild.textContent = txt; bt.className = yes ? 'pa-yes' : 'pa-no';
      bt.dataset.act = yes ? 'yes' : 'no'; bt.addEventListener('click', () => { bt.blur(); answer(yes); }); return bt; };
    const bar = document.createElement('div'); bar.className = 'pd-online-bar'; bar.style.cssText = 'position:absolute;left:0;bottom:0;height:3px;background:#e8559a';
    const pa = document.createElement('div'); pa.className = 'pa'; pa.append(mk(tr('Accetta', 'Accept'), true), mk(tr('Un mi va', 'No thanks'), false));
    if (o.slap) {
      q.textContent = tr(o.name + ' · Ti vo sciarriari?', o.name + ' · Fight back?');
      pa.lastChild.remove();
      card.append(q, pa, bar);
    } else card.append(q, z, pa, bar);
    ask.show(card, q.textContent, TTL_MS, o.slap);
  }
  function answer(yes) {
    const o = incoming; closeCard(); if (!o || o.accepted) return;
    if (!yes) { to(o.from, [PVP.NO, o.id, NO_NO]); incoming = null; const p = others.get(o.from); if (p) p.sciarraMute = performance.now() + MUTE_MS; return; }
    if (!free()) { to(o.from, [PVP.NO, o.id, NO_BUSY]); incoming = null; return; }
    if (!car.onFoot) getOut?.();   // out of the vehicle now: a yes from somebody who then cannot get out (a call ringing, in the air, on the sea, no room beside the vehicle) left the other alone in the ring
    if (!car.onFoot) { to(o.from, [PVP.NO, o.id, NO_BUSY]); incoming = null; toast(tr('Uara un si pò scìnniri', 'You can’t get out right now'), '', true); return; }   // (the line: the owner's OK, 12 Dec 2026)
    const [w, l] = rec();
    myLook(o.from);   // before the yes, so it is there when their ring opens
    const accept = [PVP.ACC, o.id, myPac(), w, l, mySpeed()];
    if (o.items) accept.push(ITEM_VERSION);
    if (!to(o.from, accept)) { incoming = null; toast(tr(`${o.name} un c’è cchiù`, `${o.name} is gone`), '', true); return; }
    o.accepted = true; o.waitUntil = performance.now() + WAIT_MS;
  }
  function begin(h, name, pac, x, z, a, tight, speed, items) {
    const p = others.get(h);
    if (!car.onFoot) getOut?.();   // the vehicle stays where it stopped
    if (!car.onFoot) return false;
    fight = { h, at: performance.now() };
    const ok = sfida.start('rivale', { x, z, a, tight, trans: true, pvp: { handle: h, name, pac, max: pac, speed, items, look: p?.sciarraLook || null, send: bytes => send(h, bytes), onEnd: () => { show(h, true); fight = null; } } });
    if (!ok) { fight = null; return false; }
    if (p) p.lastRx = Math.max(p.lastRx || 0, performance.now());
    return true;
  }
  const qa = a => Math.round(a / (Math.PI * 2) * 256) & 255, ua = v => v / 256 * Math.PI * 2;
  const i16 = v => { const n = Math.max(-32768, Math.min(32767, Math.round(v * 2))); return [n & 255, (n >> 8) & 255]; };
  const r16 = (lo, hi) => { let n = lo | (hi << 8); if (n > 32767) n -= 65536; return n / 2; };
  function why(code, name) {
    return code === NO_NO ? tr(`${name}: un ci va`, `${name} said no`) : code === NO_FAR ? tr(`${name} è truappu luntanu`, `${name} is too far`) : code === NO_RING ? tr('Ccà un c’è spaziu ppì na sciarra', 'No room for a fight here') : code === NO_FOOT ? tr(`${name} un è a piari`, `${name} is not on foot`) : tr(`${name} è occupatu`, `${name} is busy`);
  }
  // b: the direct bytes from player p (first byte 16 to 23). Nothing here may throw.
  sfida.helpOut?.((h, k) => { to(h, [PVP.HELP, k & 7]); });   // my slap on a foe of somebody's Sciarra
  function receive(p, b, now) {
    const h = p.handle;
    if (b[0] === 28) return sfida.coop.receive(peer(h), b, p, !inMission());
    if (b[0] === PVP.LOOK) { if (b.length !== 1 + LOOK_BYTES) return false; p.sciarraLook = b.slice(1); return true; }
    if (b[0] === PVP.HELP) {   // a passer-by's slap on one of my foes: only from somebody drawn beside my ring
      if (b.length !== 2 || !(Math.hypot((p.x ?? 1e9) - car.x, (p.z ?? 1e9) - car.z) < 14)) return false;
      return sfida.helpIn(nameOf(h), b[1] & 7);
    }
    if (b[0] === PVP.FOOD && b.length === 3 && b[2] === ITEM_VERSION) {
      if (!incoming || incoming.accepted || incoming.from !== h || incoming.id !== b[1]) return false;
      incoming.items = !!game.spisa;
      return true;
    }
    if (b[0] >= PVP.HIT) { if (fight && fight.h === h) { p.lastRx = now; return sfida.pvpIn(b); } return false; }   // the fight's own: only from the one I fight
    if (b[0] === PVP.CHAL && b.length === 6) {
      if (now - (p.lastChal || -1e9) < GAP_MS * 0.8) return false; p.lastChal = now;
      if ((p.sciarraMute || 0) > now) { to(h, [PVP.NO, b[1], NO_NO]); return true; }
      if (incoming || mine || fight || !free() || !p.shown) { to(h, [PVP.NO, b[1], NO_BUSY]); return true; }
      if (dist(h) > FAR) { to(h, [PVP.NO, b[1], NO_FAR]); return true; }
      if (b[2] > PAC_MAX) { to(h, [PVP.NO, b[1], NO_BUSY]); return true; }
      prepLook();   // packed by the time the card is answered, so the LOOK goes before the yes
      incoming = { from: h, id: b[1], name: p.name || 'Player', pac: Math.max(1, b[2]), w: b[3], l: b[4], speed: b[5], until: now + TTL_MS, accepted: false, waitUntil: 0 };
      incoming.slap = now - (p.slapAt ?? -Infinity) < 1500;
      showCard(incoming); chirp('offer'); return true;
    }
    if (b[0] === PVP.ACC && (b.length === 6 || (b.length === 7 && b[6] === ITEM_VERSION))) {
      if (!mine || mine.to !== h || mine.id !== b[1]) return false;
      const o = mine; mine = null; note(null);
      if (b[2] > PAC_MAX) { to(h, [PVP.NO, o.id, NO_BUSY]); return true; }
      if (!here(h) || dist(h) > FAR) { to(h, [PVP.NO, o.id, NO_FAR]); toast(why(NO_FAR, o.name), '', true); return true; }
      if (!free()) { to(h, [PVP.NO, o.id, NO_BUSY]); return true; }
      if (!car.onFoot) getOut?.();
      if (!car.onFoot) { to(h, [PVP.NO, o.id, NO_BUSY]); toast(tr('Uara un si pò scìnniri', 'You can’t get out right now'), '', true); return true; }
      const ring = sfida.findRing((car.x + p.x) / 2, (car.z + p.z) / 2) || sfida.findRing(car.x, car.z);
      if (!ring) { to(h, [PVP.NO, o.id, NO_RING]); toast(why(NO_RING), '', true); return true; }
      const ax = qa(ring.a), [x0, x1] = i16(ring.x), [z0, z1] = i16(ring.z);
      const items = !!game.spisa && b[6] === ITEM_VERSION;
      const start = [PVP.START, o.id, x0, x1, z0, z1, ax];
      if (items) start.push(ITEM_VERSION);
      if (!to(h, start)) return false;
      begin(h, o.name, Math.max(1, b[2]), r16(x0, x1), r16(z0, z1), ua(ax), !!ring.tight, b[5], items);
      return true;
    }
    if (b[0] === PVP.START && (b.length === 7 || (b.length === 8 && b[7] === ITEM_VERSION))) {
      const o = incoming; if (!o || o.from !== h || o.id !== b[1] || !o.accepted) return false;
      incoming = null;
      if (!free()) { to(h, [PVP.KO, 2]); return true; }   // (it never started here: their side ends at once)
      begin(h, o.name, o.pac, r16(b[2], b[3]), r16(b[4], b[5]), ua(b[6]) + Math.PI, true, o.speed, !!o.items && b[7] === ITEM_VERSION);
      return true;
    }
    if (b[0] === PVP.NO && b.length === 3) {
      if (mine && mine.to === h && mine.id === b[1]) { const n = mine.name; mine = null; note(null); toast(why(b[2], n), '', true); return true; }
      if (incoming && incoming.from === h && incoming.id === b[1]) { closeCard(); const n = incoming.name; incoming = null; toast(why(b[2], n), '', true); return true; }
      return false;
    }
    return false;
  }
  // the other player's own figure is not drawn while we fight: they are the one in the ring
  function show(h, on) {
    const r = rm.remotes.get(h); if (!r) return;
    if (r.model) r.model.root.visible = on && r.shown;
    if (r.tag) r.tag.visible = on;
    if (r.mk) r.mk.visible = on && r.shown;
  }
  function update(now) {
    sfida.coop.tick(here);
    const w = game.state === 'play' && !mine && !incoming && !inMission() ? sfida.watchNear?.() : null;
    joinBanner.set(w && { ...w, name: nameOf(w.h), pending: sfida.coop.pending() });
    if (mine && (!here(mine.to) || now > mine.until)) { const n = mine.name; const gone = !here(mine.to); mine = null; note(null); toast(gone ? tr(`${n} un c’è cchiù`, `${n} is gone`) : tr(`${n} un rispunnìu`, `${n} didn’t answer`), '', true); }
    if (incoming) {
      if (incoming.accepted) { if (now > incoming.waitUntil) { const n = incoming.name; incoming = null; toast(tr(`${n} un c’è cchiù`, `${n} is gone`), '', true); } }
      else if (now > incoming.until || !here(incoming.from) || game.state !== 'play') { if (game.state !== 'play' && here(incoming.from)) to(incoming.from, [PVP.NO, incoming.id, NO_BUSY]); closeCard(); incoming = null; }
    }
    if (fight) {
      if (!sfida.active() && now - fight.at > 4000) { show(fight.h, true); fight = null; return; }   // (the transition is over and no ring opened)
      const p = others.get(fight.h), r = rm.remotes.get(fight.h);
      if (r?.away && game.state === 'play') fight.awayAt = fight.awayAt || now; else fight.awayAt = 0;   // their game is in a menu (src/online/online.js sendAway) while mine runs
      if (!p || now - (p.lastRx || 0) > LOST_MS || (fight.awayAt && now - fight.awayAt > AWAY_MS)) { if (p) to(fight.h, [PVP.KO, 3]); sfida.pvpGone(); return; }   // gone, silent or away: I win, and their game is told so for when it is back
      show(fight.h, false);
    }
  }
  const state = () => ({ mine: mine && { ...mine }, incoming: incoming && { ...incoming }, fight: fight && { ...fight }, card: !!card });
  // can this player be challenged now (the Online list shows its Sciarra button)
  const can = h => here(h) && dist(h) < R && !mine && !incoming && !fight && free() && performance.now() - lastAt >= GAP_MS;
  return { can, R, fighting: () => !!fight || sfida.coop.active(), dropped: () => { sfida.coop.drop(); if (fight) sfida.pvpLost(); }, challenge, receive, update, state, answer, label: l => (l === 'en' ? 'Fancy a fight?' : 'Ciaicchi aggaddu?'), tag: () => { const r = pvpRecord(); return `${r.w}–${r.l}`; } };
}
