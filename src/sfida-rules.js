// The rules of a Sfida, the street duel (design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r).
// Pure: no three.js and no DOM, so a whole fight can be played in node. src/sfida.js puts it on the street and runs the clock.
//   ATB       (the owner, 6 December 2026: "Can we use an ATB?") each fighter has a time bar that fills in atb seconds; a full bar is one action.
//             The bars belong to src/sfida.js; here are only the numbers (atb) and what happens when one fills (charge) or is spent (act).
//   Pacienza  what a fighter can take before giving up (nobody is hurt: they run out of patience, go down KO and walk off later)
//   Sciatu    the player's breath, paid for the stronger moves: SCIATU_START at the start, +SCIATU_CHARGE each time the player's bar fills, at most SCIATU_MAX
//   styles    manu beats vuci, vuci beats testa, testa beats manu; cori stands outside the circle (the player's own style for now: neutral to everything)
//             a hit on the style it beats does 1.5x and is a Bis: the attacker's bar comes back half full (BIS_REFILL) instead of empty; on the style that beats it 0.5x
// Nothing is random: base damage is fixed, and the opponent follows its type's cycle, whose next step intent() shows all the time.
// All the Sicilian names are DRAFTS for the owner to check (Cademia Siciliana spelling).

export const BEATS = { manu: 'vuci', vuci: 'testa', testa: 'manu' };
export const mult = (atk, def) => (BEATS[atk] === def ? 1.5 : BEATS[def] === atk ? 0.5 : 1);
export const SCIATU_MAX = 10, SCIATU_START = 2, SCIATU_CHARGE = 2, BIS_REFILL = 0.5;
export const APPLAUSU_MAX = 100, FINALE = 'granfinali';   // the crowd's meter (design doc): full unlocks the finisher, which empties it
export const APP_GAIN = { act: 6, bis: 12, hurt: 4, precisu: 10, paratu: 10 };   // a good turn (a hit on time, a Bis) is about a fifth of the meter
export const PRECISU = 2;   // a tap on time on your own hit adds this much; a tap on time on his (Paratu) takes half the hit off

export const STYLE_NAME = { manu: ['Manu', 'Hands'], vuci: ['Vuci', 'Voice'], testa: ['Testa', 'Wits'], cori: ['Cori', 'Heart'] };

// dmg: per hit; hits: how many (the Tempiesta); push: the target's next move does that much less; drain: the target loses that much Sciatu. cost: Sciatu (the player's moves only)
// kind: how src/sfida.js plays it (slap: steps in and slaps; trick: a feint and he stumbles; shout: rings of voice)
export const MOVES = {
  buaffa: { it: 'Buaffa', en: 'Buaffa', style: 'manu', cost: 0, dmg: 5, kind: 'slap' },
  timpulata: { it: 'Timpulata', en: 'Timpulata', style: 'manu', cost: 2, dmg: 8, push: 2, kind: 'slap', big: true },
  tempiesta: { it: 'Tempiesta', en: 'Tempiesta', style: 'manu', cost: 4, dmg: 3, hits: 3, kind: 'slap' },
  finta: { it: 'Finta', en: 'Feint', style: 'testa', cost: 2, dmg: 4, kind: 'trick' },   // TEST move: shows the style circle against a Manu opponent
  // the picciottu's own
  vuciata: { it: 'Vuciata', en: 'Shout', style: 'vuci', cost: 0, dmg: 4, drain: 1, kind: 'shout' },
  timpuluni: { it: 'Timpuluni', en: 'Big slap', style: 'manu', cost: 0, dmg: 8, kind: 'slap', big: true },
  // the finisher of the test kit (step 5 makes it the build's own, A Boccia from the Cafudda tree): needs a full Applausu, no Sciatu
  granfinali: { it: 'Gran Finali', en: 'Grand Finale', style: 'cori', cost: 0, dmg: 12, kind: 'finale', big: true },
};

// the opponents. variants: the street cast entries (assets/peds/sprites.js) that can play them; cycle: the moves they make in turn; atb: seconds to fill the bar;
// lines: [it, en] said at the start, when they win and when they lose
export const TYPES = {
  picciottu: {
    it: 'Picciottu', en: 'Picciotto', variants: ['ragazzo', 'tuta'], style: 'manu', pac: 28, atb: 3.1, cycle: ['buaffa', 'vuciata', 'timpuluni'],
    hello: ['E allura? Facemu na sfida!', 'Well then? Let’s settle it!'], won: ['E chistu fussi u sfidanti?', 'And that was the challenger?'], lost: ['Bbonu, bbonu, mi nni vaju!', 'Fine, fine, I am going!'],
  },
};
export const PLAYER = { style: 'cori', pac: 40, atb: 2.6, moves: ['buaffa', 'timpulata', 'tempiesta', 'finta'] };

// blessed: the Santuzza's miracle is on (src/job-festino.js, the owner's pick 6 Dec 2026): BLESS_PAC more Pacienza and the Sciatu full from the start
export const BLESS_PAC = 10;
export function createDuel(type, { blessed = false } = {}) {
  const t = TYPES[type]; if (!t) throw new Error('no such opponent: ' + type);
  const pac = PLAYER.pac + (blessed ? BLESS_PAC : 0);
  return {
    blessed,
    type,
    you: { side: 'you', style: PLAYER.style, pac, max: pac, sciatu: blessed ? SCIATU_MAX : SCIATU_START, app: 0, moves: PLAYER.moves.slice(), weak: 0, atb: PLAYER.atb },
    them: { side: 'them', style: t.style, pac: t.pac, max: t.pac, step: 0, weak: 0, atb: t.atb },
    over: null, actions: 0,
  };
}

// what a move would take off the target now: { per, hits, total, m }
export function damage(moveId, atk, def) {
  const mv = MOVES[moveId], m = mult(mv.style, def.style), per = Math.max(1, Math.round(mv.dmg * m)), hits = mv.hits || 1;
  return { per, hits, total: Math.max(1, per * hits - atk.weak), m };
}
// the opponent's next move, as its balloon shows it: { move, total, m }
export function intent(d) {
  const cyc = TYPES[d.type].cycle, move = cyc[d.them.step % cyc.length], dm = damage(move, d.them, d.you);
  return { move, total: dm.total, m: dm.m };
}
export const canUse = (d, moveId) => !d.over && (moveId === FINALE ? d.you.app >= APPLAUSU_MAX : d.you.moves.includes(moveId) && MOVES[moveId].cost <= d.you.sciatu);
const applaud = (d, n) => { d.you.app = Math.min(APPLAUSU_MAX, d.you.app + n); };
// a bar has filled: the player catches their breath
export function charge(d, side) { if (side === 'you') d.you.sciatu = Math.min(SCIATU_MAX, d.you.sciatu + SCIATU_CHARGE); }

// one action, spending a full bar. side 'them' ignores moveId and plays its intent. Returns what happened, for the show:
// { side, move, hits: [n, ...], total, m, bis, drained, over } (bis: the attacker's bar comes back BIS_REFILL full)
export function act(d, side, moveId) {
  if (d.over) return null;
  const atk = side === 'you' ? d.you : d.them, def = side === 'you' ? d.them : d.you;
  if (side === 'them') { moveId = intent(d).move; d.them.step++; }
  else { if (!canUse(d, moveId)) return null; d.you.sciatu -= MOVES[moveId].cost; if (moveId === FINALE) d.you.app = 0; }
  const mv = MOVES[moveId], dm = damage(moveId, atk, def), hits = Array(dm.hits).fill(dm.per);
  hits[0] = Math.max(0, hits[0] - atk.weak); if (dm.hits === 1) hits[0] = dm.total;   // the push of a Timpulata comes off the first hit
  atk.weak = 0;
  def.pac = Math.max(0, def.pac - dm.total);
  if (mv.push) def.weak = mv.push;
  let drained = 0;
  if (mv.drain && def.side === 'you') { drained = Math.min(mv.drain, def.sciatu); def.sciatu -= drained; }
  d.actions++;
  const ev = { side, move: moveId, hits, total: dm.total, m: dm.m, bis: dm.m > 1, drained, over: null };
  if (side === 'you' && moveId !== FINALE) applaud(d, APP_GAIN.act + (ev.bis ? APP_GAIN.bis : 0)); else if (side === 'them') applaud(d, APP_GAIN.hurt);
  if (def.pac <= 0) { d.over = side; ev.over = side; }
  return ev;
}
// a timed tap on hit k of ev (src/sfida.js judges the timing): 'precisu' on the player's own hit, 'paratu' on the opponent's. Changes ev.hits[k], ev.total and the
// defender's Pacienza (a Paratu can take back a KO that act() had given). Returns how much changed
export function tap(d, ev, k, kind) {
  const def = ev.side === 'you' ? d.them : d.you;
  if (kind === 'precisu' && ev.side === 'you') {
    const n = Math.min(PRECISU, def.pac); def.pac -= n; ev.hits[k] += n; ev.total += n; if (ev.move !== FINALE) applaud(d, APP_GAIN.precisu);
    if (def.pac <= 0) { d.over = 'you'; ev.over = 'you'; }
    return n;
  }
  if (kind === 'paratu' && ev.side === 'them') {
    const n = Math.floor(ev.hits[k] / 2); def.pac += n; ev.hits[k] -= n; ev.total -= n; applaud(d, APP_GAIN.paratu);
    if (def.pac > 0 && d.over === 'them') { d.over = null; ev.over = null; }
    return n;
  }
  return 0;
}
// leaving the ring: nothing else is lost
export function flee(d) { if (d.over) return false; d.over = 'fled'; return true; }
