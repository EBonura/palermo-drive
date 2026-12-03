// The director: jobs are no longer people waiting on fixed kerbs, they reach the lapa as calls while it drives (the owner's overhaul of 22 Nov 2026).
// The rule of the house is that something happens every BEAT seconds of free driving. On a beat the director draws a job type from a shuffled deck (one card per type, dealt
// until it is empty, then shuffled again: every type comes up as often as any other however many places it has, and never twice in a row), looks for a place of that type near
// the lapa and rings: the call card (src/call-card.js) says who it is, where, and what it pays. Answer, and the caller is at their place, with the route to them; ignore it and
// nothing is lost. The encounters (the pen sellers, the races, the rave, the landfill, the pubs) are not jobs: they stay at their places and never ring.
// createDirector(X, { slots, fares, card }) -> { update(dt, idle), taken(), cancel(), add(type, find, order), place(kind, far, ok), face(slot), state }
//   A new job type is one module that calls director.add (and, when it runs its own event, sets X.kinds[kind] = { start(slot), update(dt), stop(), tick(dt) }): see docs/missions-director.md.
//   X.offer is the slot whose call was answered: src/event-calls.js puts a caller on a job's kerb only for that one.
// Test link: ?call rings 3 s after the start instead of FIRST (and ?call=<type> asks for that type first: food, fare, urgent or one a module added; &street makes every ride one from anywhere).
import { availableByTime, createMissionSlot, JOBS, KIND_COLOR } from './event-calls.js';
import eventRoutes from '../assets/missions/event-routes.json' with { type: 'json' };
import eventPlacesData from '../assets/missions/event-places.json' with { type: 'json' };
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import huntRules from '../assets/missions/collect-hunts.json' with { type: 'json' };

const { PAY_X } = economyData;

const BEAT = 40, FIRST = 15, AFTER = 25;     // seconds of free driving before a call: the rule, the first one of a session, the one after a job
const RING = 9;                              // seconds the card stays
const NEAR = 90, FAR = 900, BEST = 350;      // metres: how close and how far the place of a call may be, and the distance liked best
const FAR_OUT = 1800;                        // when no job of any type is within FAR (the outer quarters have few places), one this far will do
const LOST_D = 500, LOST_T = 200;            // an answered call is lost when the lapa is this much farther from the caller than it was, or after this long
const STREET = 0.35;                         // how often a ride is one from anywhere even when a fixed kerb is within reach
const { count, payPerItem, allItemsBonus } = huntRules.food;
const FOOD_MAX = (count * payPerItem + allItemsBonus) * PAY_X;

const STREET_NEAR = 180, STREET_FAR = 420, ROAD_K = 1.4;
const RIDE_RANGE = [700, 3800], URGENT_RANGE = [1200, 6500];
const { TAXI_DESTS, URGENT } = eventPlacesData;
const snappedTaxiStops = TAXI_DESTS.filter(dest => eventRoutes.SNAP['dest:' + dest.id]);
const taxiStops = snappedTaxiStops.filter(dest => dest.id !== 'aeroporto');
const stopPoints = new Map(snappedTaxiStops.map(dest => [dest.id, eventRoutes.SNAP['dest:' + dest.id]]));

function pickOffer(entries, limit, ranked = false) {
  if (!entries.length) return null;
  if (ranked) entries.sort((a, b) => a[0] - b[0]);
  return entries[(Math.random() * Math.min(limit, entries.length)) | 0];
}

// Reuse ordinary call slots for road pickups anywhere in the loaded city.
function createStreetFares(X) {
  const { car, T } = X, EF = { e: null, t: 0, d: 0 };
  const makeSlot = (id, kind, sub) => createMissionSlot({
    id, kind, sub, name: '', key: null, street: true, ride: null, x: 0, z: 0, dx: 0, dz: 1, w: 6, road: '',
  });
  const taxiSlot = makeSlot('fare:street', 'fare', 'taxi'), urgentSlot = makeSlot('urgent:' + URGENT[0].id, 'urgent', 'urgent');
  X.slots.push(taxiSlot, urgentSlot);
  // a street for the pick-up: a few tries ahead of the lapa, then any way round
  function street(s) {
    const tr = X.traffic, G = tr && tr.debug && tr.debug.G; if (!G || !tr.graph) return false;
    const th = car.th;
    for (let n = 0; n < 14; n++) {
      const a = th + (n < 9 ? (Math.random() - 0.5) * 2.2 : Math.random() * 6.283), d = STREET_NEAR + Math.random() * (STREET_FAR - STREET_NEAR), qx = car.x + Math.sin(a) * d, qz = car.z + Math.cos(a) * d;
      if (!tr.graph.edgeFor(qx, qz, 0, 0, 70, EF)) continue;
      const e = EF.e; if (e.ped || e.fast || e.fr || e.br || e.svc || e.dead || e.rank < 2 || e.rank > 5 || e.w < 5 || e.len < 12) continue;
      const t = Math.max(4, Math.min(e.len - 4, EF.t)), x = G.NX[e.a] + e.dx * t, z = G.NZ[e.a] + e.dz * t, dd = Math.hypot(x - car.x, z - car.z);
      if (dd < STREET_NEAR * 0.8 || dd > STREET_FAR * 1.25) continue;
      if (X.slots.some(o => o !== s && !o.street && Math.hypot(o.x - x, o.z - z) < 40)) continue;   // not on top of another caller's kerb
      s.x = x; s.z = z; s.dx = e.dx; s.dz = e.dz; s.w = e.w; s.road = e.name || ''; s.kerb = null; s.coolUntil = 0;
      return true;
    }
    return false;
  }

  function quote(slot, isTaxi) {
    if (slot.callers.length || !street(slot)) return null;
    const [min, max] = isTaxi ? RIDE_RANGE : URGENT_RANGE;
    const candidates = [];
    for (const definition of isTaxi ? taxiStops : URGENT) {
      const id = isTaxi ? definition.id : definition.to;
      const point = stopPoints.get(id);
      if (!point) continue;
      const distance = Math.hypot(point[0] - slot.x, point[1] - slot.z);
      if (distance >= min && distance <= max) candidates.push([distance, id, definition]);
    }
    const chosen = pickOffer(candidates, isTaxi ? 4 : candidates.length, isTaxi);
    if (!chosen) return null;
    const [distance, id, definition] = chosen;
    if (isTaxi) slot.name = slot.road || T('Un passiggeri', 'A passenger');
    else {
      slot.id = 'urgent:' + definition.id;
      slot.name = definition.name;
    }
    slot.ride = [id, distance * ROAD_K, null];
    return slot;
  }
  return { taxi: () => quote(taxiSlot, true), urgent: () => quote(urgentSlot, false) };
}

export function createDirector(X, { slots, fares, card }) {
  const { car, T, hud, speed } = X;
  let ask = X.params.get('call');
  const st = { mode: 'wait', t: X.params.has('call') ? FIRST - 3 : 0, beat: FIRST, offer: null, slot: null, d0: 0, last: null };
  // The job types. add(type, find): find(far) looks for a job of that type for where the lapa is now and returns an offer, or null when there is none:
  //   { slot, tag (the type's name: the small coloured pill of the card), who, line, pay, note (small words beside the pay), where (shown before the distance), ped (a cast id or a cast number), col (the pill's colour), instant, drop() }
  //   slot: { id, kind, x, z, ... } the event slot that src/missions.js starts. A slot with a caller (one of the slots of src/event-calls.js, its kind in JOBS) starts when the lapa
  //   stops next to them, as ever. instant: true starts it the moment the call is answered (a job with nobody to meet: X.start(slot), handled by X.kinds[slot.kind]).
  //   drop(): the call was not answered or was lost, undo what find() prepared. order: stable catalog order for asynchronously loaded jobs.
  const makers = [], makerByType = new Map(), pendingTypes = new Set();
  let nextMakerOrder = 0;
  const add = (type, find, order = nextMakerOrder) => {
    const existing = makerByType.get(type);
    if (existing) { existing.find = find; return; }
    nextMakerOrder = Math.max(nextMakerOrder, order + 1);
    const maker = { type, find, order };
    makerByType.set(type, maker);
    makers.push(maker);
    makers.sort((a, b) => a.order - b.order);
    if (deck.length) pendingTypes.add(type);
  };
  let deck = [];
  const dist = s => Math.hypot(car.x - s.x, car.z - s.z);
  function appendLateMakers() {
    if (!deck.length || !pendingTypes.size) return;
    for (const { type } of makers) if (pendingTypes.delete(type)) deck.unshift(type);
  }
  function deal() {   // the next type: the deck, shuffled, the first card never the one just played
    if (ask) { const a = ask; ask = null; if (makers.some(m => m.type === a)) return a; }
    appendLateMakers();
    if (!deck.length) { deck = makers.map(m => m.type); for (let i = deck.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; } if (deck.length > 1 && deck[deck.length - 1] === st.last) deck.unshift(deck.pop()); }
    return deck.pop();
  }
  // the place of a call: of that kind, open now, not too near and not too far; ahead of the lapa and about BEST metres away is liked best, one of the best three is taken.
  // place(kind, far, ok): ok(slot) narrows it further. Exported on the director for the job modules.
  function place(kind, far = FAR, ok) {
    const t = X.now(), night = X.isNight(), fx = Math.sin(car.th), fz = Math.cos(car.th), c = [];
    for (const s of slots) {
      if (s.kind !== kind || t < s.coolUntil || !availableByTime(s, night) || (ok && !ok(s))) continue;
      const d = dist(s); if (d < NEAR || d > far) continue;
      c.push([Math.abs(d - BEST) + (((s.x - car.x) * fx + (s.z - car.z) * fz) < 0 ? 250 : 0), s]);
    }
    return pickOffer(c, 3, true)?.[1] ?? null;
  }
  // the face on the card is the very person who will stand on the kerb: face(slot) chooses them (slot.offerPed the cast id, slot.offerV the cast number) and returns what the card wants
  function face(s) { s.offerPed = X.calls.variantFor(s); const vs = X.pedestrians.variantsOf?.(s.offerPed) || []; s.offerV = vs.length ? vs[(Math.random() * vs.length) | 0] : -1; return s.offerV >= 0 ? s.offerV : s.offerPed; }
  const streets = createStreetFares(X);
  // the three jobs that were callers on fixed kerbs: a taxi ride, an urgent run, a lost food hunt
  // A ride (taxi or urgent) is also made from anywhere: a passenger put on a road near the lapa, when no fixed kerb is within reach and now and then when one is.
  const TAG = { fare: ['Taxi', 'Taxi'], urgent: ['Urgenti', 'Urgent'], food: ['Cibo', 'Food'] };   // the type's name in the pill of the card (Cibo is the owner's word on the Missioni screen; the other two are drafts for him)
  for (const type of JOBS) add(type, far => {
    let s = place(type, far, o => !o.street);
    if (type !== 'food' && (!s || X.params.has('street') || Math.random() < STREET)) s = (type === 'fare' ? streets.taxi() : streets.urgent()) || s;
    if (!s) return null;
    const q = type === 'food' ? { pay: FOOD_MAX, note: T('ô massimu', 'at most') } : fares.quote(s); if (!q) return null;
    return { slot: s, ped: face(s), col: KIND_COLOR[s.kind], tag: TAG[type] ? T(TAG[type][0], TAG[type][1]) : '', pay: q.pay, note: q.note || T('cchiù i manci', 'plus tips'), where: q.dest ? '→ ' + q.dest : '',
      who: type === 'food' ? s.who : s.title || (type === 'urgent' ? s.name : T('Un passiggeri', 'A passenger')), line: X.calls.lineFor(s) };
  });
  function ring() {
    const n0 = makers.length;
    for (let n = 0; n < n0 * 2; n++) {   // a type with nothing near here gives its turn to the next card; a whole round with none, and the second round looks farther
      const type = deal(), m = makers.find(k => k.type === type), o = m && m.find(n < n0 ? FAR : FAR_OUT); if (!o) continue;
      const far = o.instant ? '' : Math.round(dist(o.slot) / 10) * 10 + ' m';
      card.show({ ped: o.ped, tag: o.tag || '', col: o.col || KIND_COLOR[o.slot.kind], secs: RING, pay: o.pay, note: o.note || '', who: o.who, line: o.line, where: [o.where, far].filter(Boolean).join('  ·  ') });
      st.mode = 'ring'; st.offer = o; st.slot = o.slot; st.last = type; return true;
    }
    return false;
  }
  function releaseOffer(acceptedSlot, taken = false) {
    const accepted = taken && st.slot === acceptedSlot;
    if (!accepted) st.offer?.drop?.();
    if (st.slot) {
      st.slot.offerPed = null; st.slot.offerV = -1;
      if (!accepted) st.slot.quoted = null;
    }
    if (X.offer) {
      if (!taken) X.offer = null;
      X.guide.off();
    }
    X.offer = null;
    st.offer = st.slot = null; st.mode = 'wait'; st.t = 0;
  }
  const drop = () => releaseOffer(null);
  function update(dt, idle) {
    if (!idle) { if (st.mode !== 'wait') { card.hide(); drop(); } st.beat = AFTER; return; }
    if (st.mode === 'wait') {
      if (car.type === 'sulky') return;
      st.t += dt;
      if (st.t >= st.beat && speed() > 3) { if (ring()) st.beat = BEAT; else st.t = st.beat - 8; }   // nothing near: ask again in a moment
    } else if (st.mode === 'ring') {
      const r = card.update(dt);
      if (r === 'yes') {
        const o = st.offer, s = o.slot;
        if (o.instant) { st.offer = st.slot = null; st.mode = 'wait'; st.t = 0; X.start(s); }
        else { X.offer = s; s.coolUntil = 0; st.mode = 'go'; st.t = 0; st.d0 = dist(s); X.guide.to(s.x, s.z); }
      } else if (r === 'gone') drop();
    } else {   // the call was answered: the way to the caller, until the lapa stops next to them (src/event-calls.js starts the job) or gives up
      const o = st.offer, s = o.slot, d = dist(s); st.t += dt;
      if (d > st.d0 + LOST_D || st.t > LOST_T) { hud.toast(T('Si siddiò r’aspittari', 'Call lost'), '', true); drop(); return; }
      X.aim(s.x, s.z, true);
      hud.set({ label: T('Chiamata', 'Call'), title: o.who, sub: Math.round(d) + ' m  ·  ' + X.eur(o.pay), target: { x: s.x, z: s.z } });
    }
  }
  // a job or an encounter starts: the call, answered or still ringing, is over (the slot keeps what was quoted if it is the one that starts)
  function taken(slot) { card.hide(); releaseOffer(slot, true); }
  function dispose() {
    card.dispose();
    makers.length = deck.length = 0;
    makerByType.clear();
    pendingTypes.clear();
  }
  return { update, taken, add, place, face, streets, cancel: () => { card.hide(); drop(); }, dispose, state: st };
}
