// The rules of a Sciarra, the street fight (the owner named it, 6 Dec 2026; design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r). The code still calls it sfida.
// One player against one or more foes (d.foes): the more people the player slapped, the more come, and others join during the fight (src/sfida.js).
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
    it: 'Picciottu', en: 'Picciotto', the: ['U picciottu', 'The picciotto'], variants: ['ragazzo', 'tuta'], style: 'manu', pac: 28, atb: 3.1, cycle: ['buaffa', 'vuciata', 'timpuluni'],
    hello: ['E allura? Facemu na sfida!', 'Well then? Let’s settle it!'], won: ['E chistu fussi u sfidanti?', 'And that was the challenger?'], lost: ['Bbonu, bbonu, mi nni vaju!', 'Fine, fine, I am going!'],
  },
};
export const PLAYER = { style: 'cori', pac: 40, atb: 2.6, moves: ['buaffa', 'timpulata', 'tempiesta', 'finta'] };

// blessed: the Santuzza's miracle is on (src/job-festino.js, the owner's pick 6 Dec 2026): BLESS_PAC more Pacienza and the Sciatu full from the start
export const BLESS_PAC = 10;
export const MAX_FOES = 4;
// a foe: k is its place in d.foes (and in the ring); joined: came in during the fight (a little slower, so a crowd is not a wall of hits)
function newFoe(d, type, joined) {
  const t = TYPES[type]; if (!t) throw new Error('no such opponent: ' + type);
  const k = d.foes.length, slow = 1 + 0.2 * k;
  return { side: 'them', k, type, style: t.style, pac: t.pac, max: t.pac, step: k, weak: 0, atb: t.atb * slow, down: false, joined: !!joined };
}
export function createDuel(type, { blessed = false, foes = 1 } = {}) {
  const pac = PLAYER.pac + (blessed ? BLESS_PAC : 0);
  const d = {
    blessed,
    type,
    you: { side: 'you', style: PLAYER.style, pac, max: pac, sciatu: blessed ? SCIATU_MAX : SCIATU_START, app: 0, moves: PLAYER.moves.slice(), weak: 0, atb: PLAYER.atb },
    foes: [],
    over: null, actions: 0,
  };
  for (let i = 0; i < Math.max(1, Math.min(MAX_FOES, foes)); i++) d.foes.push(newFoe(d, type, false));
  return d;
}
// someone joins the fight ("X chiamò so cucinu"): returns the new foe's index, or -1 when the ring is full or the fight is over
export function addFoe(d, type) {
  if (d.over || alive(d).length >= MAX_FOES || d.foes.length >= 8) return -1;
  d.foes.push(newFoe(d, type, true)); return d.foes.length - 1;
}
export const alive = d => d.foes.filter(f => !f.down);

// what a move would take off the target now: { per, hits, total, m }
export function damage(moveId, atk, def) {
  const mv = MOVES[moveId], m = mult(mv.style, def.style), per = Math.max(1, Math.round(mv.dmg * m)), hits = mv.hits || 1;
  return { per, hits, total: Math.max(1, per * hits - atk.weak), m };
}
// foe i's next move, as its balloon shows it: { move, total, m }
export function intent(d, i) {
  const f = d.foes[i], cyc = TYPES[f.type].cycle, move = cyc[f.step % cyc.length], dm = damage(move, f, d.you);
  return { move, total: dm.total, m: dm.m };
}
export const canUse = (d, moveId) => !d.over && (moveId === FINALE ? d.you.app >= APPLAUSU_MAX : d.you.moves.includes(moveId) && MOVES[moveId].cost <= d.you.sciatu);
const applaud = (d, n) => { d.you.app = Math.min(APPLAUSU_MAX, d.you.app + n); };
// a bar has filled: the player catches their breath
export function charge(d, side) { if (side === 'you') d.you.sciatu = Math.min(SCIATU_MAX, d.you.sciatu + SCIATU_CHARGE); }
function settle(d, ev, def) {
  if (def.side === 'you') { if (def.pac <= 0) { d.over = 'them'; ev.over = 'them'; } return; }
  if (def.pac <= 0) { def.down = true; ev.down = true; if (!alive(d).length) { d.over = 'you'; ev.over = 'you'; } }
}

// one action, spending a full bar. side 'you': the player's moveId on foe i; side 'them': foe i plays its intent (moveId ignored). Returns what happened, for the show:
// { side, i, move, hits: [n, ...], total, m, bis, drained, down (foe i went down), over } (bis: the attacker's bar comes back BIS_REFILL full)
export function act(d, side, moveId, i) {
  if (d.over) return null;
  const foe = d.foes[i]; if (!foe || foe.down) return null;
  const atk = side === 'you' ? d.you : foe, def = side === 'you' ? foe : d.you;
  if (side === 'them') { moveId = intent(d, i).move; foe.step++; }
  else { if (!canUse(d, moveId)) return null; d.you.sciatu -= MOVES[moveId].cost; if (moveId === FINALE) d.you.app = 0; }
  const mv = MOVES[moveId], dm = damage(moveId, atk, def), hits = Array(dm.hits).fill(dm.per);
  hits[0] = Math.max(0, hits[0] - atk.weak); if (dm.hits === 1) hits[0] = dm.total;   // the push of a Timpulata comes off the first hit
  atk.weak = 0;
  def.pac = Math.max(0, def.pac - dm.total);
  if (mv.push) def.weak = mv.push;
  let drained = 0;
  if (mv.drain && def.side === 'you') { drained = Math.min(mv.drain, def.sciatu); def.sciatu -= drained; }
  d.actions++;
  const ev = { side, i, move: moveId, hits, total: dm.total, m: dm.m, bis: dm.m > 1, drained, down: false, over: null };
  if (side === 'you' && moveId !== FINALE) applaud(d, APP_GAIN.act + (ev.bis ? APP_GAIN.bis : 0)); else if (side === 'them') applaud(d, APP_GAIN.hurt);
  settle(d, ev, def);
  return ev;
}
// a timed tap on hit k of ev (src/sfida.js judges the timing): 'precisu' on the player's own hit, 'paratu' on a foe's. Changes ev.hits[k], ev.total and the
// defender's Pacienza (a Paratu can take back a KO that act() had given). Returns how much changed
export function tap(d, ev, k, kind) {
  const foe = d.foes[ev.i];
  if (kind === 'precisu' && ev.side === 'you') {
    const n = Math.min(PRECISU, foe.pac); foe.pac -= n; ev.hits[k] += n; ev.total += n; if (ev.move !== FINALE) applaud(d, APP_GAIN.precisu);
    settle(d, ev, foe);
    return n;
  }
  if (kind === 'paratu' && ev.side === 'them') {
    const def = d.you, n = Math.floor(ev.hits[k] / 2); def.pac += n; ev.hits[k] -= n; ev.total -= n; applaud(d, APP_GAIN.paratu);
    if (def.pac > 0 && d.over === 'them') { d.over = null; ev.over = null; }
    return n;
  }
  return 0;
}
// the wind-up of a Timpulata (src/sfida.js: hold, a power bar swings, let go): 'gold' in the gold zone hits harder, 'weak' too soon or too late hits softer, 'good' as is.
// Changes the last hit of ev and the foe's Pacienza like tap(). Returns how much changed
export const POWER = { gold: 4, good: 0, weak: -3 };
export function power(d, ev, q) {
  const foe = d.foes[ev.i], k = ev.hits.length - 1, want = POWER[q] || 0; if (!foe || !want || (want < 0 && foe.down)) return 0;   // a soft one that still KOs stays a KO
  const n = want > 0 ? Math.min(want, foe.pac) : Math.max(want, 1 - ev.hits[k]);
  foe.pac = Math.max(0, foe.pac - n); ev.hits[k] += n; ev.total += n;
  if (q === 'gold') applaud(d, APP_GAIN.precisu);
  settle(d, ev, foe);
  return n;
}
// leaving the ring: nothing else is lost
export function flee(d) { if (d.over) return false; d.over = 'fled'; return true; }
