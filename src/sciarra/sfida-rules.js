import { foodTurn, drinkPower, shieldHits } from './spisa-rules.js';
// The rules of a Sciarra, the street fight (the owner named it, 6 Dec 2026; design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r). The code still calls it sfida.
// One player against one or more foes (d.foes): the more people the player slapped, the more come, and others join during the fight (src/sciarra/sfida.js).
// Pure: no three.js and no DOM, so a whole fight can be played in node. src/sciarra/sfida.js puts it on the street and runs the clock.
//   ATB       (the owner, 6 December 2026: "Can we use an ATB?") each fighter has a time bar that fills in atb seconds; a full bar is one action.
//             The bars belong to src/sciarra/sfida.js; here are only the numbers (atb) and what happens when one fills (charge) or is spent (act).
//   Pacienza  what a fighter can take before giving up (nobody is hurt: they run out of patience, go down KO and walk off later)
//   Sciatu    the player's breath, paid for every move (the least a move costs is 1): SCIATU_START at the start, at most SCIATU_MAX. It comes by tapping "Pigghia ciatu" as fast as you can
//             (the owner, 11 Dec 2026: "ditch the ATB completely ... mash a button to charge, release it as a move"): SCIATU_TAPS taps a breath (tap), or by holding it, slower, one
//             every SCIATU_HOLD seconds (breathe: for who cannot mash). The foes never wait. The player has no time bar to wait for, only a short pause after a move (PLAYER.atb,
//             shorter with Velocitudini). Breath left over when a move goes makes it hit harder (over): 1 for a strong hit, 2 for a charged one
//   styles    manu beats vuci, vuci beats testa, testa beats manu; cori is neutral. In every fight the last attack determines the current style.
//             a winning matchup adds 25% to base damage. Only explicit breath moves refund anything.
// Nothing is random: base damage is fixed, and intent() uses only the opponent's cycle and resolved attacks.
// All the Sicilian names are DRAFTS for the owner to check (Cademia Siciliana spelling).

export const BEATS = { manu: 'vuci', vuci: 'testa', testa: 'manu' };
export const COUNTER = 1.25;
export const REPEAT_PUSH = 2;
export const mult = (atk, def, pvp = false) => BEATS[atk] === def ? COUNTER : BEATS[def] === atk ? (pvp ? 0.85 : 0.65) : 1;
export const SCIATU_MAX = 10, SCIATU_START = 2, SCIATU_HOLD = 1.6, SCIATU_TAPS = 8;   // 8 taps a breath, or 1.6 s held (5 taps a second's worth), at Ciatu 1 (the bots of 11 Dec 2026, 3 to 12 taps a second: at 6 the taps hardly mattered, at 10 a small fight was 140 taps). The Ciatu stat gives more a tap (perks.ciatuBar)

export const STYLE_NAME = { manu: ['Manu', 'Hands'], vuci: ['Vuci', 'Voice'], testa: ['Testa', 'Wits'], cori: ['Cori', 'Heart'] };

// THE BALANCE OF 11 DEC 2026 (the owner: "balance ... EVERYTHING, be sure each mossa is balanced and they can all be used"): 60,000 random fights, every loadout of four with one
// favourite move (~/.cache/palermo-drive/progression-study/sim/rand.mjs). A breath buys about 6 damage on one foe, a little more on the dearer moves since waiting costs hits taken;
// a move on all foes about half that each; push and heal are in the same doubled numbers as the hits (HIT). As a favourite every move now wins within 9 points of the average.
// Round two, the same night (the owner: "one more balancing round, try to be more accurate"): bots that play like people (rand2.mjs: reaction time, imperfect picks, impatience) and a tuner,
// 4,000 fights a move a round. Damage may be a half (the doubling makes it whole). The foes have a quarter more Pacienza and softer hits, so the easiest fight is not over in two moves.
// dmg: per hit; hits: how many (the Timpesta); push: the target's next move does that much less; drain: the target loses that much Sciatu. cost: Sciatu (the player's moves only)
// target (who it hits, the owner's pick 9 Dec 2026; every move has one, shown as a small icon on the cards): 'one' the chosen foe only; 'all' every foe standing takes it (dmg and push are per foe, so an all-foes move
// has less dmg than a one-foe move of its cost; the chosen foe is ev.i and the others come back in ev.splash); 'self' no target, heal Pacienza back and gain Sciatu.
// spread: a move of several hits (the Timpesta) with two or more foes standing sends hit 1 to the chosen foe, hit 2 to the next one standing, and so on round (ev.targets: each hit's foe), each hit with its own style
// multiplier (ev.ms); with one foe, all hits on it. refill: the time bar comes back this full; need: 'ride' only with your vehicle parked by the ring;
// line: [it, en] what the player shouts. kind: how src/sciarra/sfida.js plays it (slap: steps in and slaps; trick: a feint and he stumbles; shout: rings of voice; stare; horn; breath; throw: a sock in an arc; kick: a barefoot high kick; bonk: a closed fist down on the head)
// All names and lines are DRAFTS (Cademia Siciliana check).
export const MOVES = {
  buaffa: { it: 'Buaffa', en: 'Buaffa', style: 'manu', cost: 0, dmg: 6, target: 'one', kind: 'slap' },
  arriviessa: { it: 'Buaffa ’arriviessa', en: 'Backhand', style: 'manu', cost: 2, dmg: 13.5, target: 'one', kind: 'slap' },   // the owner's, 7 Dec 2026
  timpulata: { it: 'Timpulata', en: 'Timpulata', style: 'manu', cost: 2, dmg: 10, push: 6, target: 'one', kind: 'slap', big: true },
  timpesta: { it: 'Timpesta ri timpulati', en: 'Storm of slaps', style: 'manu', cost: 4, dmg: 13.5, hits: 3, target: 'all', spread: true, kind: 'slap' },   // the owner's full name for it, 6 Dec 2026
  scuppuluni: { it: 'Scuppuluni', en: 'Head flick', style: 'manu', cost: 0, dmg: 3.5, refill: 0.45, target: 'one', kind: 'slap' },   // a quick flick on the back of the head: 45% of a breath comes back
  taliata: { it: 'Malataliata', en: 'The stare', style: 'testa', cost: 1, dmg: 3, push: 7, target: 'one', kind: 'stare', line: ['Talìami bonu.', 'Look at me. Closely.'] },   // his next hit is 4 softer
  abbanniata: { it: 'Abbanniata', en: 'Market cry', style: 'vuci', cost: 2, dmg: 4.5, target: 'all', kind: 'shout', line: ['Frischi frischi, tutti ppì vuavutri!', 'Fresh, fresh, all for you lot!'] },
  sfuttuta: { it: 'Pigghiata pû culu', en: 'Mockery', style: 'vuci', cost: 2, dmg: 12.5, target: 'one', kind: 'shout', line: ['Talìa a chistu, pari un babbaluci!', 'Look at him, slow as a snail!'] },
  clacsonata: { it: 'Clacsonata', en: 'Horn blast', style: 'vuci', cost: 2, dmg: 6, need: 'ride', target: 'all', kind: 'horn' },   // your ride's horn, from the design doc: only with it parked by the ring
  rifiatu: { it: 'Reddibull', en: 'Reddibull', style: 'cori', cost: 2, heal: 12, gain: 0, target: 'self', kind: 'breath' },
  quasiatta: { it: 'Quasiatta', en: 'Sock throw', style: 'testa', cost: 2, dmg: 4, push: 2, target: 'all', kind: 'throw', line: ['Mi liavu a scaippa e ti tiru a quasiatta!', 'Off comes my shoe, here comes my sock!'] },   // the owner's, 8 Dec 2026: the stink reaches every foe standing (4 each, was 6 on one: an all-foes move does less per foe) and leaves their next hit softer
  unghiu: { it: 'Unghiu rû piari', en: 'Toenail kick', style: 'manu', cost: 3, dmg: 26.5, target: 'one', kind: 'kick', line: ['Taggha faccia cu l’unghiu rû piari!', 'I’ll slice your face with my toenail!'] },   // the owner's, 9 Dec 2026: a barefoot high kick across the face. Numbers are drafts
  tubbiciantu: { it: 'Tubb’i ciantu', en: 'Tubb’i ciantu', style: 'manu', cost: 4, dmg: 10.5, push: 4, target: 'all', kind: 'tube' },
  pignatello: { it: 'Pignatieiddu', en: 'Hammer fist', style: 'manu', cost: 3, dmg: 21.5, push: 12, target: 'one', kind: 'bonk' },   // the owner's, 9 Dec 2026: a closed fist brought down from above onto the head; he sees stars and his next hit is softer. Numbers are drafts
  finta: { it: 'Finta', en: 'Feint', style: 'testa', cost: 2, dmg: 4, target: 'one', kind: 'trick' },   // TEST move: shows the style circle against a Manu opponent
  // the foes' own. Boccia (the owner, 7 Dec 2026): with two or more of them up, every third move of each is everyone piling in to slap you
  boccia: { it: 'Boccia', en: 'Pile-on', style: 'manu', cost: 2, dmg: 3, hits: 3, target: 'one', kind: 'slap', pile: true },
  vuciata: { it: 'Vuciata', en: 'Shout', style: 'vuci', cost: 1, dmg: 4, drain: 1, target: 'one', kind: 'shout' },
  timpuluni: { it: 'Timpuluni', en: 'Big slap', style: 'manu', cost: 2, dmg: 8, target: 'one', kind: 'slap', big: true },
  tistata: { it: 'Tistata', en: 'Headbutt', style: 'testa', cost: 2, dmg: 11, push: 3, target: 'one', kind: 'headbutt', big: true },
  tappina: { it: 'Cuipp’i tappina', en: 'Cuipp’i tappina', style: 'testa', cost: 2, dmg: 5.5, hits: 2, target: 'one', kind: 'slipper' },
};

// the opponents. variants: the street cast entries (assets/peds/sprites.js) that can play them; cycle: the moves they make in turn; atb: seconds to fill the bar;
// lines: [it, en] said at the start, when they win and when they lose
export const TYPES = {
  picciottu: {
    it: 'Picciuattu', en: 'Picciuattu', the: ['U picciuattu', 'The picciuattu'], variants: ['ragazzo', 'tuta'], style: 'manu', pac: 35, atb: 3.1, cycle: ['buaffa', 'vuciata', 'timpuluni'],
    hello: ['E allura? Facemu na sfida!', 'Well then? Let’s settle it!'], won: ['E chistu fussi u sfidanti?', 'And that was the challenger?'], lost: ['Bbonu, bbonu, mi nni vaju!', 'Fine, fine, I am going!'],
  },
  // two more kinds of people who fight back (joiners and the second and third foe of a street fight are one of the three at random)
  vucciaru: {   // shown as Tasciu (the owner, 8 Dec 2026: "vucciaru" is not Sicilian); the key stays for saves and links
    it: 'Tasciu', en: 'Lout', the: ['U tasciu', 'The lout'], variants: ['vendor', 'coppola'], style: 'vuci', pac: 30, atb: 3.3, cycle: ['vuciata', 'sfuttuta', 'vuciata', 'timpuluni'],
    hello: ['Uara t’u fazzu sèntiri iu!', 'Now you’ll hear me!'], won: ['Zittu e camina!', 'Hush and walk on!'], lost: ['Mi passò a vuci…', 'I lost my voice…'],
  },
  spertu: {   // shown as Spiertu, the Palermitan vowel (the owner, 8 Dec 2026)
    it: 'Spiertu', en: 'Wise guy', the: ['U spiertu', 'The wise guy'], variants: ['teen', 'skinny'], style: 'testa', pac: 28, atb: 2.9, cycle: ['taliata', 'buaffa', 'sfuttuta'],
    hello: ['Iu sugnu cchiù spiertu ri tia.', 'I’m smarter than you.'], won: ['Ti l’avìa dittu.', 'Told you so.'], lost: ['Va beni, va beni, vincisti tu.', 'Fine, fine, you win.'],
  },
};
export const FOE_TYPES = ['picciottu', 'vucciaru', 'spertu'];
// another player online (src/online/sciarra-net.js): their own Pacienza comes over the wire, they move when their HIT comes (actRemote), never by a cycle. both start neutral
TYPES.rivale = {
  it: 'Rivali', en: 'Rival', the: ['U rivali', 'The rival'], variants: ['ragazzo', 'tuta', 'teen', 'skinny'], style: 'cori', pac: 40, atb: 2.6, cycle: ['buaffa'],
  hello: ['Facemu i cunti!', 'Let’s settle this!'], won: ['E chistu fussi?', 'Is that it?'], lost: ['Sta vuata vincisti tu.', 'You win this time.'],
};
export const PLAYER = { style: 'cori', pac: 40, atb: 5, moves: ['buaffa', 'timpulata', 'taliata', 'sfuttuta'] };
// every move the player can equip (four at a time)
export const POOL = ['buaffa', 'arriviessa', 'scuppuluni', 'timpulata', 'timpesta', 'finta', 'taliata', 'abbanniata', 'sfuttuta', 'rifiatu', 'quasiatta', 'unghiu', 'pignatello', 'tubbiciantu', 'tappina', 'tistata'];   // (new moves go at the end: an online fight sends a move as its place in this list)   // (no Clacsonata: the owner took it out, 7 Dec 2026)

// blessed: the Santuzza's miracle is on (src/jobs/job-festino.js, the owner's pick 6 Dec 2026): BLESS_PAC more Pacienza and the Sciatu full from the start
export const BLESS_PAC = 10;
export const MAX_FOES = 4;
// The ring owns the tier for the entire encounter, including late arrivals.
// Tier 4 introduces a second attacker, so individual attacks slow down.
// Keep Panza within the six bits in the co-op roster (35 * 1.8 = 63).
export const DISTRICTS = [
  { level: 1, recommended: 1, hp: 1,    force: 0.74, clock: 3.2 },
  { level: 2, recommended: 2, hp: 1.2,  force: 1.05, clock: 2.35 },
  { level: 3, recommended: 4, hp: 1.42, force: 1.44, clock: 1.56 },
  { level: 4, recommended: 6, hp: 1.53, force: 1.20, clock: 2.18 },
  { level: 5, recommended: 9, hp: 1.8, force: 1.36, clock: 1.92 },
];
function newFoe(d, type, joined) {
  const t = TYPES[type]; if (!t) throw new Error('no such opponent: ' + type);
  const k = d.foes.length, slow = 1 + 0.88 * k;   // each more foe is slower, so a crowd is not a wall of hits (0.2 made 3 foes a wall: the balance sims)
  const district = type === 'rivale' ? null : d.district;
  // In tougher districts, a faster fighter should survive an opening counter.
  const veteran = district?.level >= 3;
  const pac = Math.round((veteran ? Math.max(34, t.pac) : t.pac) * (district?.hp ?? 1));
  return { side: 'them', k, type, danger: district?.level || 0, style: t.style, pac, max: pac, perks: { dmgK: district?.force ?? 1 }, step: k, weak: 0, sciatu: 0, headStart: veteran && !k && type !== 'picciottu' ? 0.45 : 0, atb: t.atb * slow * (district?.clock ?? 1), down: false, joined: !!joined };
}
export function createDuel(type, { blessed = false, foes = 1, moves = null, ride = false, types = null, perks = null, rival = null, danger = 1 } = {}) {
  const pk = perks || {}, pac = PLAYER.pac + (blessed ? BLESS_PAC : 0) + (pk.pac || 0);   // perks: the skill tree's (src/sciarra/skills.js perks())
  const district = rival ? null : DISTRICTS[danger - 1] || DISTRICTS[0];
  const d = {
    blessed, district,
    type,
    ride,   // the player's vehicle is parked by the ring (moves with need: 'ride')
    you: { side: 'you', danger: district?.level || 0, style: PLAYER.style, pac, max: pac, sciatu: blessed ? SCIATU_MAX : SCIATU_START, perks: pk, moves: (moves && moves.length === 4 && moves.every(m => POOL.includes(m)) ? moves : PLAYER.moves).slice(), weak: 0, atb: PLAYER.atb * (pk.atbK || 1) },
    foes: [],
    over: null, actions: 0,
  };
  for (let i = 0; i < Math.max(1, Math.min(MAX_FOES, foes)); i++) d.foes.push(newFoe(d, (types && TYPES[types[i]] && types[i]) || type, false));
  if (rival) { const f = d.foes[0]; f.remote = true; if (rival.atb > 0) f.atb = rival.atb;   /* their bar's time, by the Velocitudini they sent: only for the bar this game shows and the pace it lets their hits come at */ f.max = Math.max(1, rival.max || rival.pac || f.max); f.pac = Math.min(f.max, Math.max(1, rival.pac || f.max)); d.foes.length = 1; }   // PvP: one foe, the other player, whose Pacienza is theirs to count
  return d;
}
// someone joins the fight ("X chiamò so cucinu"): returns the new foe's index, or -1 when the ring is full or the fight is over
export function addFoe(d, type) {
  if (d.over || alive(d).length >= MAX_FOES || d.foes.length >= 8) return -1;
  d.foes.push(newFoe(d, type, true)); return d.foes.length - 1;
}
export const alive = d => d.foes.filter(f => !f.down);

// what a move would take off the target now: { per, hits, total, m }
// HIT: every hit of everybody is this much stronger, so that slow bars do not make long fights (the owner, 11 Dec 2026: the bar is still too quick)
export const HIT = 2;
// Street PvP uses the player's own stats and moves. Heavy finishers leave
// time for a reply, while crowd moves get a single-target role in a duel.
// Values are per hit before Forza, weakness, style and the defender's Parata.

const DUEL_HIT = {
  buaffa: 8, arriviessa: 17, timpulata: 15, scuppuluni: 5, timpesta: 10,
  taliata: 4, abbanniata: 13, sfuttuta: 15, quasiatta: 12, finta: 14,
  unghiu: 26, pignatello: 20, tubbiciantu: 31, tappina: 8, tistata: 15,
};
export function damage(moveId, atk, def) {
  const mv = MOVES[moveId], pvp = !!def.remote;
  const base = pvp ? DUEL_HIT[moveId] ?? mv.dmg * HIT : mv.dmg * HIT;
  // Repeating an attack gives away the opening.
  const repeat = (pvp || atk.danger >= 3) && atk.lastAttack === moveId;
  const matchup = mult(mv.style, def.style, pvp);
  const m = repeat ? 0.7 * Math.min(1, matchup) : matchup;
  const drink=drinkPower(atk.food);
  const raw = base * (atk.perks?.dmgK || 1)*drink;
  const per = Math.max(1, Math.round(raw * m)), hits = mv.hits || 1;
  const push = repeat ? Math.min(REPEAT_PUSH, mv.push || 0) : mv.push || 0;
  return { per, hits, push, total: Math.max(1, per * hits - atk.weak), m, repeat, neutral: Math.round(raw) * hits };
}
// At low danger, learn a pattern. Higher tiers also read *resolved* attacks.
// Every third turn can upgrade a hand or voice move to a two-breath attack.
const PAIRS = {
  picciottu: ['buaffa', 'vuciata'], vucciaru: ['vuciata', 'taliata'], spertu: ['taliata', 'buaffa'],
};
const ROTATION = {
  picciottu: ['buaffa', 'vuciata', 'taliata'],
  vucciaru: ['vuciata', 'taliata', 'buaffa'],
  spertu: ['taliata', 'buaffa', 'vuciata'],
};
const REPLY = { manu: 'taliata', testa: 'vuciata', vuci: 'buaffa' };
function npcMove(f, target) {
  if (f.danger <= 1) {
    const cycle = TYPES[f.type].cycle;
    return cycle[f.step % cycle.length];
  }
  if (f.danger === 2) return PAIRS[f.type][f.step % 2];
  const reply = REPLY[target.style];
  if (reply && (!f.lastAttack || MOVES[reply].style !== f.style) && (f.danger === 5 || (f.danger === 4 && target.repeated))) return reply;
  const cycle = ROTATION[f.type];
  return f.lastAttack && MOVES[cycle[f.step % 3]].style === f.style ? cycle[(f.step + 1) % 3] : cycle[f.step % 3];
}
function commitAttack(atk, id) {
  atk.repeated = atk.lastAttack === id;
  atk.lastAttack = id;
  atk.style = MOVES[id].style;
}
export function intent(d, i) {
  const f = d.foes[i];
  let move = npcMove(f, d.you);
  if (f.danger >= 3 && f.step % 3 === 2) {
    const group = alive(d);
    if (move === 'buaffa') move = group.length > 1 && group[0] === f ? 'boccia' : 'timpuluni';
    else if (move === 'vuciata') move = 'sfuttuta';
  }
  const dm = damage(move, f, d.you);
  return { move, total: dm.total, m: dm.m };
}
// (no Applausu: the owner took the crowd meter and its finisher out, 6 Dec 2026)
export const costOf = (d, moveId) => Math.max(1, MOVES[moveId].cost - (d.you.perks?.costLess?.[MOVES[moveId].style] || 0));   // (Vuci ri mircatu: a Vuci move costs less)
// One can per fighter in PvP. Check separately from cost so a bot can
// save breath for an available move, without waiting for a spent can.
export const healAvailable = d => !d.foes[0].remote || (!d.you.healUsed && d.you.pac < d.you.max);
export const canUse = (d, moveId) => !d.over && (!MOVES[moveId]?.heal || healAvailable(d)) && d.you.moves.includes(moveId) && costOf(d, moveId) <= d.you.sciatu && (!MOVES[moveId].need || !!d[MOVES[moveId].need]);
// THE SIMPLE FIGHT (the owner, 11 Dec 2026: tap to charge "is REALLY unintuitive ... rely back on the ATB and each time it recharges it fills one", "remove the tap to para", "the enemy
// should use the same exact combat system as us"): everybody has a bar that fills by itself, and every time it does it gives one breath (fill) and starts again. A move costs breath
// (at least 1) and goes as soon as it is paid for; a foe plays the next move of its cycle the same way (foeCost, foeCan). Nobody blocks by hand: the Parata stat takes its share off every hit (guard).
// who: 'you' or a foe's place. Returns how many breaths came (the Ciatu stat gives the player a share more each time, which adds up to whole ones)
export function fill(d, who) {
  if (d.over) return 0;
  if (who === 'you') return breathe(d, SCIATU_HOLD);
  const f = d.foes[who]; if (!f || f.down || f.sciatu >= SCIATU_MAX) return 0; f.sciatu = (f.sciatu || 0) + 1; return 1;
}
export const foeCost = (d, i) => Math.max(1, MOVES[intent(d, i).move].cost);
export const foeCan = (d, i) => !d.over && !d.foes[i].down && (d.foes[i].sciatu || 0) >= foeCost(d, i);
export function charge() {}
// the player holds "Pigghia ciatu" for dt seconds with a full bar: the shares of a breath add up in y.sciK (the Ciatu stat makes them 1 + perks.ciatuBar times bigger) and the whole breaths are given.
// Returns how many whole breaths came now. breathK(d) is how far the next one is, 0..1, for the button's bar
export function breathe(d, dt) {
  const y = d.you; if (d.over || y.sciatu >= SCIATU_MAX) { y.sciK = 0; return 0; }
  y.sciK = (y.sciK || 0) + dt / SCIATU_HOLD * (1 + (y.perks?.ciatuBar || 0));
  const n = Math.min(Math.floor(y.sciK + 1e-9), SCIATU_MAX - y.sciatu); y.sciK -= n; y.sciatu += n; if (y.sciatu >= SCIATU_MAX) y.sciK = 0;
  return n;
}
// one tap of Pigghia ciatu (n: a share of a tap, the taps of a block count half): SCIATU_TAPS taps a breath at Ciatu 1. Returns the whole breaths that came
export const tap = (d, n = 1) => breathe(d, SCIATU_HOLD * n / SCIATU_TAPS);
// a move of the player's is about to hit: the breath left over is spent on it, at most 2. Returns the hit's quality for power(): 2 'gold' (charged), 1 'strong', 0 'good'
export function over(d) { const x = Math.min(2, d.you.sciatu); d.you.sciatu -= x; return x >= 2 ? 'gold' : x === 1 ? 'strong' : 'good'; }
export const breathK = d => Math.max(0, Math.min(1, d.you.sciK || 0));
function settle(d, ev, def) {
  if (def.side === 'you') { if (def.pac <= 0) { d.over = 'them'; ev.over = 'them'; } return; }
  if (def.remote) return;   // another player: down only when their KO comes (they judge their own parries)
  if (def.pac <= 0) { def.down = true; ev.down = true; if (!alive(d).length) { d.over = 'you'; ev.over = 'you'; } }
}
// PvP messages (the first byte of a TO frame's direct field, src/online/sciarra-net.js; 4 to 7 are the drinks, 8 a bump): the fight's own, sent by src/sciarra/sfida.js
//   HIT [20, seq, move (index in POOL), hit1, hit2, hit3, push]  OUCH [21, seq, taken, pacienza left]  PAC [22, pacienza, max]  KO [23, why: 0 down, 1 ran, 2 left]
//   LOOK [24, 7 bytes]: the sender's Autista (src/sciarra/look-wire.js), sent with the challenge and with the yes
export const PVP = { CHAL: 16, ACC: 17, START: 18, NO: 19, HIT: 20, OUCH: 21, PAC: 22, KO: 23, LOOK: 24, HELP: 25, FOOD: 29 };   // HELP [25][foe]: a passer-by's slap on one of my foes (src/sciarra/sfida.js helpIn)
// What an honest game can send (the owner, 11 Dec 2026: "no hit bigger than the move allows at top Forza, none faster than the fastest bar, no Panza above the maximum.
// A fight that breaks them ends with no record"). topDmgK: the top Forza's multiplier (src/sciarra/skills.js EFFECT.forza), given by the caller so this file stays pure.
export const maxBlow = (moveId, topDmgK, last) => Math.max(1, Math.round(Math.max(MOVES[moveId].dmg * HIT, (DUEL_HIT[moveId] || 0) * COUNTER) * topDmgK)) + (last ? POWER.gold : 0);   // the charge adds to the last blow only (power())
export const minTaken = hits => hits.reduce((n, h) => n + h - Math.floor(h * 0.9), 0);   // the least a hit can take after the best block (guard(): at most 0.9 of each blow)
// PvP: the other player's hit lands on you, as their game worked it out (hits: what each blow takes off; push: your next hit is that much softer)
export function actRemote(d, i, moveId, hits, push = 0) {
  if (d.over || !MOVES[moveId]) return null;
  const foe = d.foes[i]; if (!foe || foe.down) return null;
  // HIT already contains the resolved damage. Learn their stance when
  // the animation starts, without applying the multiplier a second time.
  if (foe.lastAttack === moveId && (foe.remote || foe.danger >= 3)) push = Math.min(push, REPEAT_PUSH);
  commitAttack(foe, moveId);
  const hs = shieldHits(hits.map(n => Math.max(0, n | 0)), d.you.food), total = hs.reduce((a, b) => a + b, 0), y = d.you, pac0 = y.pac;
  y.pac = Math.max(0, y.pac - total); if (push) y.weak = push;
  d.actions++;
  const ev = { side: 'them', i, move: moveId, hits: hs, total, m: 1, push, counter: false, drained: 0, down: false, over: null, splash: [], pac0 };
  settle(d, ev, y);
  return ev;
}
// PvP: their KO came (or they ran, or left)
export function rivalDown(d, i = 0) { const f = d.foes[i]; if (!f || d.over) return false; f.pac = 0; f.down = true; d.over = 'you'; return true; }

// one action, spending a full bar. side 'you': the player's moveId on foe i; side 'them': foe i plays its intent (moveId ignored). Returns what happened, for the show:
// { side, i, move, hits: [n, ...], total, m, counter, drained, down (foe i went down), over }
export function act(d, side, moveId, i) {
  if (d.over) return null;
  const foe = d.foes[i]; if (!foe || foe.down) return null;
  const atk = side === 'you' ? d.you : foe, def = side === 'you' ? foe : d.you;
  if (side === 'them') { moveId = intent(d, i).move; if (foe.sciatu !== undefined && foe.type !== 'rivale') foe.sciatu = Math.max(0, foe.sciatu - Math.max(1, MOVES[moveId].cost)); foe.step++; }
  else { if (!canUse(d, moveId)) return null; d.you.sciatu -= costOf(d, moveId); if (MOVES[moveId].refill && d.you.sciatu < SCIATU_MAX) d.you.sciK = (d.you.sciK || 0) + MOVES[moveId].refill; }   // refill: that share of a breath comes back (it counts with the bar's next one)
  if (MOVES[moveId].target === 'self') {   // a breather: nobody is hit
    const mv = MOVES[moveId], y = d.you, healed = Math.min(mv.heal || 0, y.max - y.pac), gained = Math.min(mv.gain || 0, SCIATU_MAX - y.sciatu);
    if (healed && d.foes[0].remote) y.healUsed = true;
    y.pac += healed; y.sciatu += gained; foodTurn(y, false); d.actions++;
    return { side, i, move: moveId, hits: [], total: 0, m: 1, counter: false, drained: 0, down: false, over: null, self: true, healed, gained, splash: [] };
  }
  if (MOVES[moveId].spread && side === 'you' && alive(d).length >= 2) return spreadAct(d, moveId, i);
  const mv = MOVES[moveId], dm = damage(moveId, atk, def), hits = Array(dm.hits).fill(dm.per);
  if (def.remote || mv.hits === 2) {
    // Apply a debuff across all blows, keeping the transmitted sum exact.
    let left = dm.per * dm.hits - dm.total;
    for (let j = 0; j < hits.length && left > 0; j++) {
      const cut = Math.min(left, hits[j]); hits[j] -= cut; left -= cut;
    }
  } else {
    hits[0] = Math.max(0, hits[0] - atk.weak); if (dm.hits === 1) hits[0] = dm.total;
  }   // the push of a Timpulata comes off the first hit
  atk.weak = 0;
  if (def.food?.shield) {
    shieldHits(hits,def.food);
    dm.total=hits.reduce((a,b)=>a+b,0);
  }
  const pac0 = def.pac;   // (a parry gives back from here: Pacienza stops at 0, so giving back to what is left would make a fighter on a few points unbeatable)
  def.pac = Math.max(0, def.pac - dm.total);
  if (dm.push) def.weak = dm.push;
  let drained = 0;
  if (mv.drain && def.side === 'you') { drained = Math.min(mv.drain, def.sciatu); def.sciatu -= drained; }
  d.actions++;
  const ev = { side, i, move: moveId, hits, total: dm.total, m: dm.m, push: dm.push, repeat: dm.repeat, counter: dm.m > 1, drained, down: false, over: null, splash: [], pac0 };
  if (mv.target === 'all' && side === 'you') for (const f of d.foes) {   // everyone else standing takes it too: { i, n, down }
    if (f === foe || f.down) continue;
    const n = damage(moveId, atk, f).total; f.pac = Math.max(0, f.pac - n); if (dm.push) f.weak = dm.push;
    const s = { i: f.k, n, down: false }; if (f.pac <= 0) { f.down = true; s.down = true; } ev.splash.push(s);
  }
  foodTurn(atk, true);
  commitAttack(atk, moveId);
  settle(d, ev, def);
  return ev;
}
// a many-hit move with two or more foes standing: hit 1 on foe i, hit 2 on the next one standing, and so on round the ring (wrapping, a foe KO'd by an earlier hit is skipped),
// each hit with its own style multiplier. Same event shape as a single-target one, plus targets (each hit's foe index) and ms (each hit's multiplier)
function spreadAct(d, moveId, i) {
  const mv = MOVES[moveId], atk = d.you, n = d.foes.length, order = [], hits = [], targets = [], ms = [];
  for (let o = 0; o < n; o++) { const k = (i + o) % n; if (!d.foes[k].down) order.push(k); }
  let at = 0;
  for (let j = 0; j < (mv.hits || 1); j++) {
    let f = null; for (let t = 0; t < order.length && !f; t++) { const c = d.foes[order[(at + t) % order.length]]; if (c.pac > 0) { f = c; at = (at + t + 1) % order.length; } }
    if (!f) break;
    const dm = damage(moveId, atk, f), h = Math.max(0, j ? dm.per : dm.per - atk.weak);
    f.pac = Math.max(0, f.pac - h); hits.push(h); targets.push(f.k); ms.push(dm.m);
  }
  foodTurn(atk, true);
  commitAttack(atk, moveId);
  atk.weak = 0; d.actions++;
  const total = hits.reduce((a, b) => a + b, 0), ev = { side: 'you', i, move: moveId, hits, targets, ms, total, m: ms[0], repeat: atk.danger >= 3 && atk.repeated, counter: ms.some(m => m > 1), drained: 0, down: false, over: null, splash: [], pac0: d.foes[i].pac };
  for (const k of new Set(targets)) { const f = d.foes[k]; if (f.pac <= 0) { f.down = true; if (k === i) ev.down = true; } }
  if (!alive(d).length) { d.over = 'you'; ev.over = 'you'; }
  return ev;
}
// the charge of the player's own hit (src/sciarra/sfida.js: tap as fast as you can, the owner 7 Dec 2026): 'gold' (charged full) and 'strong' hit harder, 'good' as is.
// Changes the last hit of ev and the foe's Pacienza. Returns how much changed
export const POWER = { gold: 4, strong: 2, good: 0, weak: -3 };
export function power(d, ev, q) {
  const k = ev.hits.length - 1, foe = d.foes[ev.targets ? ev.targets[k] : ev.i], want = POWER[q] || 0; if (!foe || !want || (want < 0 && foe.down)) return 0;   // a soft one that still KOs stays a KO
  const n = want > 0 ? Math.min(want, foe.pac) : Math.max(want, 1 - ev.hits[k]);
  foe.pac = Math.max(0, foe.pac - n); ev.hits[k] += n; ev.total += n;
  settle(d, ev, foe);
  return n;
}
// the block of a foe's hit (src/sciarra/sfida.js: tap as fast as you can while it winds up, the owner 8 Dec 2026, like the charge of your own): 'gold' (full) takes
// the Parata share and a quarter more off every hit of it, 'strong' the Parata share (half at first), 'good' nothing. Changes ev like tap(). Returns how much was blocked
export function guard(d, ev, q) {
  if (ev.side !== 'them') return 0;
  const def = d.you, base = def.perks?.parryK || 0, f = (q === 'gold' ? Math.min(0.9, base + 0.25) : q === 'strong' ? base : 0) * (1 - .06*(def.food?.glasses || 0));   // (q is always 'strong' now: the stat's share, with no tapping)
  if (!f) return 0;
  let n = 0; for (let k = 0; k < ev.hits.length; k++) { const m = Math.floor(ev.hits[k] * f); ev.hits[k] -= m; n += m; }
  if (!n) return 0;
  ev.total -= n;
  def.pac = ev.pac0 !== undefined ? Math.min(def.max, Math.max(0, ev.pac0 - ev.total)) : Math.min(def.max, def.pac + n);
  if (def.perks?.parryCiatu) def.sciatu = Math.min(SCIATU_MAX, def.sciatu + def.perks.parryCiatu);   // (Cuntrattaccu)
  if (def.pac > 0 && d.over === 'them') { d.over = null; ev.over = null; }
  return n;
}
// leaving the ring: nothing else is lost. Scappuatta is held, a second and half a second more for every other foe still standing (the harder the fight, the longer)
export const fleeHold = d => 1 + 0.5 * Math.max(0, d.foes.filter(x => !x.down).length - 1);
export function flee(d) { if (d.over) return false; d.over = 'fled'; return true; }
