// The rules of a Sfida, the turn-based street duel (design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r, step 1 of the build: the rules in a test ring).
// Pure: no three.js and no DOM, so a whole fight can be played in node. src/sfida.js puts it on the street.
//   Pacienza  what a fighter can take before giving up (nobody is hurt: they run out of patience and walk off)
//   Sciatu    the player's breath, paid for the stronger moves: SCIATU_START at the start, +SCIATU_TURN at the start of each of the player's later turns, at most SCIATU_MAX
//   styles    manu beats vuci, vuci beats testa, testa beats manu; cori stands outside the circle (the player's own style for now: neutral to everything)
//             a hit on the style it beats does 1.5x and earns a Bis (one more action this turn, at most one a turn); on the style that beats it 0.5x
// Nothing is random: base damage is fixed, and the opponent follows its type's cycle, whose next step intent() shows before the player chooses.
// All the Sicilian names are DRAFTS for the owner to check (Cademia Siciliana spelling).

export const BEATS = { manu: 'vuci', vuci: 'testa', testa: 'manu' };
export const mult = (atk, def) => (BEATS[atk] === def ? 1.5 : BEATS[def] === atk ? 0.5 : 1);
export const SCIATU_MAX = 10, SCIATU_START = 4, SCIATU_TURN = 2;

export const STYLE_NAME = { manu: ['Manu', 'Hands'], vuci: ['Vuci', 'Voice'], testa: ['Testa', 'Wits'], cori: ['Cori', 'Heart'] };

// dmg: per hit; hits: how many (the Tempiesta); push: the target's next move does that much less; drain: the target loses that much Sciatu. cost: Sciatu (the player's moves only)
export const MOVES = {
  buaffa: { it: 'Buaffa', en: 'Buaffa', style: 'manu', cost: 0, dmg: 5, kind: 'slap', d_it: 'Na buaffa. Nun costa nenti.', d_en: 'A slap. Costs nothing.' },
  timpulata: { it: 'Timpulata', en: 'Timpulata', style: 'manu', cost: 2, dmg: 8, push: 2, kind: 'slap', d_it: 'Ô limiti râ rota: a so prossima mossa fa 2 menu.', d_en: 'Back to the line: their next move does 2 less.' },
  tempiesta: { it: 'Tempiesta', en: 'Tempiesta', style: 'manu', cost: 4, dmg: 3, hits: 3, kind: 'slap', d_it: 'Tri timpulati ri fila.', d_en: 'Three slaps in a row.' },
  finta: { it: 'Finta', en: 'Feint', style: 'testa', cost: 2, dmg: 4, kind: 'trick', d_it: 'Fai finta e chiddu sbatti.', d_en: 'A feint, and they stumble.' },   // TEST move of step 1: shows the style circle against a Manu opponent
  // the picciottu's own
  vuciata: { it: 'Vuciata', en: 'Shout', style: 'vuci', cost: 0, dmg: 4, drain: 1, kind: 'shout', d_it: 'Ti fa perdiri u sciatu.', d_en: 'Takes 1 of your breath.' },
  timpuluni: { it: 'Timpuluni', en: 'Big slap', style: 'manu', cost: 0, dmg: 8, kind: 'slap' },
};

// the opponents. variants: the street cast entries (assets/peds/sprites.js) that can play them; cycle: the moves they make in turn; lines: [it, en] said at the start, on a win and on a loss
export const TYPES = {
  picciottu: {
    it: 'Picciottu', en: 'Picciotto', variants: ['ragazzo', 'tuta'], style: 'manu', pac: 28, cycle: ['buaffa', 'vuciata', 'timpuluni'],
    hello: ['E allura? Facemu na sfida!', 'Well then? Let’s settle it!'], won: ['E chistu fussi u sfidanti?', 'And that was the challenger?'], lost: ['Bbonu, bbonu, mi nni vaju!', 'Fine, fine, I am going!'],
  },
};
export const PLAYER = { style: 'cori', pac: 40, moves: ['buaffa', 'timpulata', 'tempiesta', 'finta'] };

export function createDuel(type, { youFirst = true } = {}) {
  const t = TYPES[type]; if (!t) throw new Error('no such opponent: ' + type);
  return {
    type,
    you: { side: 'you', style: PLAYER.style, pac: PLAYER.pac, max: PLAYER.pac, sciatu: SCIATU_START, moves: PLAYER.moves.slice(), weak: 0 },
    them: { side: 'them', style: t.style, pac: t.pac, max: t.pac, step: 0, weak: 0 },
    turn: youFirst ? 'you' : 'them', bis: false, over: null, turns: 0,
  };
}
const other = d => side => (side === 'you' ? d.them : d.you);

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
export const canUse = (d, moveId) => d.turn === 'you' && !d.over && d.you.moves.includes(moveId) && MOVES[moveId].cost <= d.you.sciatu;

// one action. side 'them' ignores moveId and plays its intent. Returns what happened, for the show:
// { side, move, hits: [n, ...], total, m, bis, drained, over, next } (next: whose turn it is now)
export function act(d, side, moveId) {
  if (d.over || d.turn !== side) return null;
  const atk = side === 'you' ? d.you : d.them, def = other(d)(side);
  if (side === 'them') { moveId = intent(d).move; d.them.step++; }
  else { if (!canUse(d, moveId)) return null; d.you.sciatu -= MOVES[moveId].cost; }
  const mv = MOVES[moveId], dm = damage(moveId, atk, def), hits = Array(dm.hits).fill(dm.per);
  hits[0] = Math.max(0, hits[0] - atk.weak); if (dm.hits === 1) hits[0] = dm.total;   // the push of a Timpulata comes off the first hit
  atk.weak = 0;
  def.pac = Math.max(0, def.pac - dm.total);
  if (mv.push) def.weak = mv.push;
  let drained = 0;
  if (mv.drain && def.side === 'you') { drained = Math.min(mv.drain, def.sciatu); def.sciatu -= drained; }
  const ev = { side, move: moveId, hits, total: dm.total, m: dm.m, bis: false, drained, over: null, next: side };
  if (def.pac <= 0) { d.over = side; ev.over = side; ev.next = null; return ev; }
  if (dm.m > 1 && !d.bis) { d.bis = true; ev.bis = true; return ev; }   // the same side goes again
  d.bis = false; d.turn = side === 'you' ? 'them' : 'you'; d.turns++;
  if (d.turn === 'you') d.you.sciatu = Math.min(SCIATU_MAX, d.you.sciatu + SCIATU_TURN);
  ev.next = d.turn; return ev;
}
// leaving the ring: the other side wins, nothing else is lost
export function flee(d) { if (d.over) return false; d.over = 'fled'; return true; }
