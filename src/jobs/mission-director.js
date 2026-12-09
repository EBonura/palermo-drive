// The director: jobs are no longer people waiting on fixed kerbs, they reach the lapa as calls while it drives (the owner's overhaul of 22 Nov 2026).
// The rule of the house is that something happens every BEAT seconds of free driving. On a beat the director draws a job type from a shuffled deck (one card per type, dealt
// until it is empty, then shuffled again: every type comes up as often as any other however many places it has, and never twice in a row), looks for a place of that type near
// the lapa and rings: the call card (src/jobs/call-card.js) says who it is, where, and what it pays. Answer, and the caller is at their place, with the route to them; ignore it and
// nothing is lost. The encounters (the pen sellers, the races, the rave, the landfill, the pubs) are not jobs: they stay at their places and never ring.
// A circle on the ground asks too: stopping in an encounter's (a pub, a race, the rave...) brings up the same card, and it starts only on a yes (knock).
// createDirector(X, { slots, fares, card }) -> { update(dt, idle, sfida), knock(slot, offer), taken(), cancel(), add(type, find), place(kind, far, ok), face(slot), state }
//   A new job type is one module that calls director.add (and, when it runs its own event, sets X.kinds[kind] = { start(slot), update(dt), stop(), tick(dt) }): see docs/missions-director.md.
//   X.offer is the slot whose call was answered: src/events/event-calls.js puts a caller on a job's kerb only for that one.
// Test link: ?call rings 3 s after the start instead of FIRST (and ?call=<type> asks for that type first: food, fare, urgent or one a module added; &street makes every ride one from anywhere).
import { JOBS, KIND_COLOR } from '../events/event-calls.js';
import { PAY_X } from '../progress/economy.js';
import { createStreetFares } from './fare-street.js';

const BEAT = 40, FIRST = 15, AFTER = 25;     // seconds of free driving before a call: the rule, the first one of a session, the one after a job
const RING = 9;                              // seconds the card stays
const NEAR = 90, FAR = 900, BEST = 350;      // metres: how close and how far the place of a call may be, and the distance liked best
const FAR_OUT = 1800;                        // when no job of any type is within FAR (the outer quarters have few places), one this far will do
const LOST_D = 500, LOST_T = 200;            // an answered call is lost when the lapa is this much farther from the caller than it was, or after this long
const STREET = 0.35;                         // how often a ride is one from anywhere (src/jobs/fare-street.js) even when a fixed kerb is within reach
const FOOD_MAX = 18 * PAY_X;                 // what a full food hunt pays (src/events/event-food.js: ten items at 1.2 and the bonus of 6, times PAY_X)

export function createDirector(X, { slots, fares, card }) {
  const { car, T, hud, speed } = X;
  let ask = X.params.get('call');
  const st = { mode: 'wait', t: X.params.has('call') ? FIRST - 3 : 0, beat: FIRST, offer: null, slot: null, d0: 0, last: null };
  // The job types. add(type, find): find(far) looks for a job of that type for where the lapa is now and returns an offer, or null when there is none:
  //   { slot, tag (the type's name: the small coloured pill of the card), who, line, pay, note (small words beside the pay), where (shown before the distance), ped (a cast id or a cast number), col (the pill's colour), instant, drop() }
  //   slot: { id, kind, x, z, ... } the event slot that src/events/missions.js starts. A slot with a caller (one of the slots of src/events/event-calls.js, its kind in JOBS) starts when the lapa
  //   stops next to them, as ever. instant: true starts it the moment the call is answered (a job with nobody to meet: X.start(slot), handled by X.kinds[slot.kind]).
  //   drop(): the call was not answered or was lost, undo what find() prepared.
  const makers = [];
  const add = (type, find, opts = {}) => { makers.push({ type, find, foot: !!opts.foot }); };   // opts.foot: this type may ring while the player is on foot (src/jobs/job-civic.js)
  let deck = [], asking = null;   // asking: { slot, x, z }, the circle the card is up for and where the lapa stood
  const dist = s => Math.hypot(car.x - s.x, car.z - s.z);
  function deal() {   // the next type: the deck, shuffled, the first card never the one just played
    if (ask) { const a = ask; ask = null; if (makers.some(m => m.type === a)) return a; }
    if (!deck.length) { deck = makers.map(m => m.type); for (let i = deck.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; } if (deck.length > 1 && deck[deck.length - 1] === st.last) deck.unshift(deck.pop()); }
    return deck.pop();
  }
  // the place of a call: of that kind, open now, not too near and not too far; ahead of the lapa and about BEST metres away is liked best, one of the best three is taken.
  // place(kind, far, ok): ok(slot) narrows it further. Exported on the director for the job modules.
  function place(kind, far = FAR, ok) {
    const t = X.now(), night = X.isNight(), fx = Math.sin(car.th), fz = Math.cos(car.th), c = [];
    for (const s of slots) {
      if (s.kind !== kind || t < s.coolUntil || (s.night && !night) || (s.day && night) || (ok && !ok(s))) continue;
      const d = dist(s); if (d < NEAR || d > far) continue;
      c.push([Math.abs(d - BEST) + (((s.x - car.x) * fx + (s.z - car.z) * fz) < 0 ? 250 : 0), s]);
    }
    c.sort((a, b) => a[0] - b[0]);
    return c.length ? c[(Math.random() * Math.min(3, c.length)) | 0][1] : null;
  }
  // the face on the card is the very person who will stand on the kerb: face(slot) chooses them (slot.offerPed the cast id, slot.offerV the cast number) and returns what the card wants
  function face(s) { s.offerPed = X.calls.variantFor(s); const vs = X.pedestrians.variantsOf?.(s.offerPed) || []; s.offerV = vs.length ? vs[(Math.random() * vs.length) | 0] : -1; return s.offerV >= 0 ? s.offerV : s.offerPed; }
  const unface = s => { s.offerPed = null; s.offerV = -1; s.quoted = null; };
  const streets = createStreetFares(X);
  // the three jobs that were callers on fixed kerbs: a taxi ride, an urgent run, a lost food hunt
  // A ride (taxi or urgent) is also made from anywhere: a passenger put on a road near the lapa, when no fixed kerb is within reach and now and then when one is.
  const TAG = { fare: ['Taxi', 'Taxi'], urgent: ['Urgenti', 'Urgent'], food: ['Cibo', 'Food'] };   // the type's name in the pill of the card (Cibo is the owner's word on the Missioni screen; the other two are drafts for him)
  for (const type of JOBS) add(type, far => {
    let s = place(type, far, o => !o.street);
    if (type !== 'food' && (!s || X.params.has('street') || Math.random() < STREET)) s = (type === 'fare' ? streets.taxi() : streets.urgent()) || s;
    if (!s) return null;
    const q = type === 'food' ? { pay: FOOD_MAX, note: T('ô màssimu', 'at most') } : fares.quote(s); if (!q) return null;
    return { slot: s, ped: face(s), col: KIND_COLOR[s.kind], tag: TAG[type] ? T(TAG[type][0], TAG[type][1]) : '', pay: q.pay, note: q.note || T('cchiù i manci', 'plus tips'), where: q.dest ? '→ ' + q.dest : '', drop: () => unface(s),
      who: type === 'food' ? s.who : s.title || (type === 'urgent' ? s.name : T('Un passiggeri', 'A passenger')), line: X.calls.lineFor(s) };
  });
  function ring(foot = false) {
    const n0 = makers.length;
    for (let n = 0; n < n0 * 2; n++) {   // a type with nothing near here gives its turn to the next card; a whole round with none, and the second round looks farther
      const type = deal(), m = makers.find(k => k.type === type); if (foot && !m?.foot) continue;
      const o = m && m.find(n < n0 ? FAR : FAR_OUT); if (!o) continue;
      const far = o.instant ? '' : Math.round(dist(o.slot) / 10) * 10 + ' m';
      card.show({ ped: o.ped, tag: o.tag || '', col: o.col || KIND_COLOR[o.slot.kind], secs: RING, pay: o.pay, note: o.note || '', who: o.who, line: o.line, where: [o.where, far].filter(Boolean).join('  ·  ') });
      st.mode = 'ring'; st.offer = o; st.slot = o.slot; st.last = type; return true;
    }
    return false;
  }
  const drop = () => { st.offer?.drop?.(); if (X.offer) { X.offer = null; X.guide.off(); } st.offer = st.slot = null; st.mode = 'wait'; st.t = 0; };
  const unask = () => { if (asking) { asking = null; card.hide(); } };
  // called every frame the lapa stands in a circle. A no, or no answer, holds that one back (X.held) until the lapa has left
  let held = false;   // a Sciarra is open (src/sciarra/sfida.js): no call rings or knocks over it, one that was ringing goes away as if let ring out, and the rest waits for the end
  function knock(slot, o) {
    if (held || asking?.slot === slot || X.held === slot) return;
    if (st.mode === 'ring') drop();
    asking = { slot, x: car.x, z: car.z }; card.show({ ...o, secs: RING });
  }
  // The way out of a card that will not close. A press on a button is only taken when update() asks the card for it on the next frame, so a card whose answer is not taken stays up with its button
  // played (the owner saw "Arrispunni" and "No mi siḍḍia" press and the card stay, now and then; not reproduced in a headless run, so this is a net, not a known cause). Half a second after any press,
  // if the card still shows a choice nobody took, the very same update runs once more with the last frame's arguments: the answer is taken and the card goes by its ordinary path.
  let lastIdle = true, lastSfida = false;
  card.onPick = () => setTimeout(() => { if (card.on() && card.picked()) update(0.001, lastIdle, lastSfida); }, 500);
  function update(dt, idle, sfida = false) {
    held = sfida; lastIdle = idle; lastSfida = sfida;
    if (held) { unask(); if (st.mode === 'ring') { card.hide(); drop(); } return; }
    if (asking) {
      if (!idle || Math.hypot(car.x - asking.x, car.z - asking.z) > 12) unask();   // driven away: nothing is said
      else {
        const r = card.update(dt), s = asking.slot;
        if (r === 'yes') { asking = null; X.start(s); return; }
        if (r === 'gone') { asking = null; X.held = s; }
        else if (st.mode !== 'go') return;   // no call rings over it
      }
    }
    if (!idle) { if (st.mode !== 'wait') { card.hide(); drop(); } st.beat = AFTER; return; }
    if (st.mode === 'wait') {
      if (car.type === 'sulky') return;
      const foot = !!car.onFoot;   // on foot only the foot types ring (the civic offences)
      st.t += dt;
      if (st.t >= st.beat && (foot || speed() > 3)) { if (ring(foot)) st.beat = BEAT; else st.t = st.beat - 8; }   // nothing near: ask again in a moment
    } else if (st.mode === 'ring') {
      const r = card.update(dt);
      if (r === 'yes') {
        const o = st.offer, s = o.slot;
        if (o.instant) { st.offer = st.slot = null; st.mode = 'wait'; st.t = 0; X.start(s); }
        else { X.offer = s; s.coolUntil = 0; st.mode = 'go'; st.t = 0; st.d0 = dist(s); X.guide.to(s.x, s.z); }
      } else if (r === 'gone') drop();
    } else {   // the call was answered: the way to the caller, until the lapa stops next to them (src/events/event-calls.js starts the job) or gives up
      const o = st.offer, s = o.slot, d = dist(s); st.t += dt;
      if (d > st.d0 + LOST_D || st.t > LOST_T) { hud.toast(T('Si siḍḍiò r’aspittari', 'Call lost'), '', true); drop(); return; }
      X.aim(s.x, s.z, true);
      hud.set({ label: T('Chiamata', 'Call'), title: o.who, sub: Math.round(d) + ' m  ·  ' + X.eur(o.pay), time: '', frac: null, target: { x: s.x, z: s.z } });
    }
  }
  // a job or an encounter starts: the call, answered or still ringing, is over (the slot keeps what was quoted if it is the one that starts)
  function taken(slot) { asking = null; card.hide(); if (st.offer && st.slot !== slot) st.offer.drop?.(); else if (st.slot) { st.slot.offerPed = null; st.slot.offerV = -1; } if (X.offer) X.guide.off(); X.offer = null; st.offer = st.slot = null; st.mode = 'wait'; st.t = 0; }
  return { update, knock, taken, add, place, face, streets, cancel: () => { asking = null; card.hide(); drop(); }, state: st };
}
