// Tekkamancia deliveries (the director's job type 'delivery', docs/missions-director.md). Tekkamancia is an invented delivery company (a stand-in for the real ones, no brand is named
// anywhere): all its riders are busy, so its dispatcher rings the lapa. The order is a food place near the lapa (the owner stands outside as the caller, once the call is answered),
// the customer a place across town: the Palazzo di Giustizia, or one of the TAXI_DESTS. The signature run is the pani ca meusa to the tribunale.
//   call: answer it (Q, a tap, X on a pad), the route leads to the shop. Stop next to the owner: the parcel goes on the lapa (a Tekkamancia box with the place's own food on it,
//   one small merged mesh, built when the job starts and thrown away when it ends), the clock starts, the guide leads to the customer, the ring is the destination: stop in it.
//   pay: a taxi ride of the same length, plus a bonus for the time left (src/event-fares.js basePay and speedTip, without the small tips): base = (4 + len / 110) * PAY_X, to the half
//   euro; bonus = base * 0.9 * (time left / time given). The card shows the base. Late is a clean failure: the food is cold, no pay.
//   len is not baked for these rides (the baked routes are the fares'), so it is the straight line times ROAD_K, the same number gives the pay and the time (len / 8.4 + 25 seconds).
// DELIVERY_SHOPS: the FOOD_PLACES that are delivery pickups. HUNT_PLACES (assets/missions/event-places.json): the ones that keep the lost food hunt (src/event-hunts.js); Rocky and Nino are both. The hunt used to be at 41
// places and dominated the director; src/missions.js makes the hunt slots from HUNT_PLACES only. Nothing is built while the job is not running (setup makes plain slot records only).
// Words are [italian, english] pairs; the first is Palermitan in the owner's spelling, drafted from his rulings and passed by him on 22 Nov 2026 (the document "new mission lines to rewrite").
import { randomChoice } from './rng.js';
import { clamp } from './math.js';
import * as THREE from 'three';
import { formatClock, missionDistance, resultCard } from './hud.js';
import { createMissionEngine } from './mission-engine.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { JOBS, KIND_COLOR } from './event-calls.js';
import eventRoutes from '../assets/missions/event-routes.json' with { type: 'json' };
import { esc } from './esc.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import eventPlacesData from '../assets/missions/event-places.json' with { type: 'json' };
import profile from '../assets/missions/job-delivery.json' with { type: 'json' };

const { SNAP } = eventRoutes;

const { PAY_X } = economyData;
const { FOOD_PLACES, TAXI_DESTS, ITEMS, HUNT_PLACES } = eventPlacesData;

const {
  additionalShops: BOTH, accentColor: COL, courthouse: GIUSTIZIA,
  roadLengthFactor: ROAD_K, averageSpeed: V_AVG, extraSeconds: SLACK,
  minimumDistance: MIN_D, maximumDistance: MAX_D, courthouseMinimumDistance: TRIB_MIN,
  courthouseMaximumDistance: TRIB_MAX, courthouseChance: TRIB_P, loadingSeconds: LOAD_T,
  resultSeconds: DROP_T, ownerPool: OWNER_POOL, callLines: CARD,
  pickupLines: SHOUT, handoffLines: HAND, thanksLines: THANKS,
  labels: L,
} = profile;
export const DELIVERY_SHOPS = FOOD_PLACES.map(p => p.id).filter(id => !HUNT_PLACES.includes(id) || BOTH.includes(id));


const fill = (s, o) => s.replace('{items}', o.items).replace('{shop}', o.shop).replace('{dest}', o.dest);

// the parcel: a Tekkamancia box with the place's own colours on it, one geometry, vertex colours (the shapes of src/event-hunts.js are not exported, so a box and a tray)
function parcelGeo(c0, c1) {
  const part = (w, h, d, x, y, z, hex) => {
    let g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  };
  return mergeGeometries([part(0.9, 0.62, 0.8, 0, 0.31, 0, COL), part(0.94, 0.07, 0.84, 0, 0.62, 0, '#0b3a34'), part(0.5, 0.1, 0.42, 0.05, 0.71, 0, c0), part(0.38, 0.07, 0.3, 0.05, 0.79, 0, c1), part(0.9, 0.1, 0.02, 0, 0.3, 0.41, '#ffffff')]);
}

export default function setup(X) {
  const { car, T, hud, eur, speed, say, groundAt, pedestrians } = X;
  const tx = a => T(a[0], a[1]);                                  // a pair in the language shown
  JOBS.add('delivery'); KIND_COLOR.delivery = COL;

  // ---- the shops: one slot each, shaped like the ones mkSlot makes (src/missions.js), on the baked road point of the food place
  const slots = [];
  FOOD_PLACES.forEach((p, i) => {
    if (!DELIVERY_SHOPS.includes(p.id)) return;
    const s = SNAP['food:' + p.id]; if (!s) return;
    const it = ITEMS[p.item], callLine = SHOUT.map(l => [l[0].replace('{items}', it.it), l[1].replace('{items}', it.en)]);   // the owner's own item in both languages (src/event-calls.js only fills {items} for the hunt)
    slots.push({ id: 'delivery:' + p.id, kind: 'delivery', sub: 'delivery', key: 'food:' + p.id, num: i, item: p.item, who: p.who, g: p.g, name: p.name, ped: OWNER_POOL[i % OWNER_POOL.length], callLine,
      x: s[0], z: s[1], dx: s[2], dz: s[3], w: s[4], road: s[5], callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null,
      leash: () => { const r = run; return r ? { a: [r.slot.x, r.slot.z], b: [r.dest.x, r.dest.z], r: Math.max(520, r.d * 0.35 + 250) } : { a: [car.x, car.z], b: [car.x, car.z], r: 520 }; } });
  });
  for (const s of slots) X.slots.push(s);

  // ---- the customers: the tribunale (its road point found once) and the TAXI_DESTS that have one
  let trib = null;
  const tribunale = () => {
    if (!trib) { const [vx, vz] = X.proj(GIUSTIZIA.lat, GIUSTIZIA.lon), sn = X.snapRoad(vx, vz); trib = { id: GIUSTIZIA.id, name: GIUSTIZIA.name, x: sn.x, z: sn.z, dx: sn.dx, dz: sn.dz, w: sn.w }; }
    return trib;
  };
  const taxi = TAXI_DESTS.filter(d => SNAP['dest:' + d.id] && d.id !== 'aeroporto');   // (the airfield is the urgent run's)
  const destOf = d => { const s = SNAP['dest:' + d.id]; return { id: d.id, name: d.name, x: s[0], z: s[1], dx: s[2], dz: s[3], w: s[4] }; };
  // the customer for a shop: the tribunale for meusa when it is a sensible distance, else a random one of the others in range
  function customer(s) {
    const t = tribunale(), dt = Math.hypot(t.x - s.x, t.z - s.z);
    if (s.item === 'meusa' && dt >= TRIB_MIN && dt <= TRIB_MAX && Math.random() < TRIB_P) return t;
    const c = []; for (const d of taxi) { const o = destOf(d), r = Math.hypot(o.x - s.x, o.z - s.z); if (r >= MIN_D && r <= MAX_D) c.push(o); }
    if (dt >= MIN_D && dt <= MAX_D) c.push(t);
    return c.length ? randomChoice(c) : null;
  }
  const pay = len => Math.round((4 + len / 110) * PAY_X * 2) / 2;   // the taxi fare of that length (src/event-fares.js basePay)

  // ---- the call
  let run = null;   // the running job
  X.director.add('delivery', far => {
    const s = X.director.place('delivery', far, k => !!customer(k)); if (!s) return null;
    const dest = customer(s), d = Math.hypot(dest.x - s.x, dest.z - s.z), len = d * ROAD_K, it = ITEMS[s.item];
    s.quoted = { dest, d, len, pay: pay(len) };
    const f = { items: X.lang() === 'en' ? it.en : it.it, shop: s.name, dest: dest.name };
    return { slot: s, ped: X.director.face(s), col: COL, tag: tx(['Cunsigna', 'Delivery']), who: 'Tekkamancia', line: fill(tx(randomChoice(CARD)), f), pay: s.quoted.pay, note: tx(L.note), where: '→ ' + dest.name, drop: () => { s.quoted = null; s.offerPed = null; s.offerV = -1; } };
  });

  // ---- the event
  const beacon = X.destBeacon, hudO = { label: '', title: '', sub: '', time: '', low: false, frac: 0, target: null, ledger: null };

  const missionEngine = createMissionEngine({
    wallet: {
      add: baseAmount => {
        if (!run) return;
        const rem = missionEngine.getRemainingTime();
        const left = rem !== null ? rem : run.left;
        const bonus = Math.round(baseAmount * 0.9 * clamp(left / run.limit, 0, 1) * 2) / 2;
        run.bonus = bonus;
        run.total = baseAmount + bonus;
        X.addFare(run.total);
      },
    },
    onObjectiveComplete: ({ objective }) => {
      if (!run || objective.id !== 'pickup-order' || run.phase !== 'load') return;
      run.phase = 'ride'; run.t = 0; X.setPhase('ride');
      X.guide.to(run.dest.x, run.dest.z); beacon.set(run.dest.x, run.dest.z); beacon.show(true); run.marker = X.addMarker(run.dest.x, run.dest.z, COL, 8, 'target');
      run.ledger = [tx(L.base) + ' ' + eur(run.base)];
    },
    onTransition: ({ to }) => {
      if (!run || run.phase === 'drop') return;
      if (to === 'completed') finish(run, true);
      else if (to === 'failed') finish(run, false);
    },
  });

  X.kinds.delivery = {
    engine: missionEngine,
    start(slot) {
      const q = slot.quoted || (() => { const dest = customer(slot) || tribunale(), d = Math.hypot(dest.x - slot.x, dest.z - slot.z); return { dest, d, len: d * ROAD_K, pay: pay(d * ROAD_K) }; })();
      slot.quoted = null;
      const it = ITEMS[slot.item], g = parcelGeo(it.c[0], it.c[1]), m = new THREE.MeshBasicMaterial({ vertexColors: true }), mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(0.001); mesh.visible = true; X.scene.add(mesh);
      const limit = q.len / V_AVG + SLACK;
      run = { slot, dest: q.dest, d: q.d, len: q.len, base: q.pay, limit, left: limit, phase: 'load', t: 0, mesh, g, m, owner: slot.callers.slice(), customer: -1, marker: null, bonus: 0, total: 0, ok: false, said: false };
      slot.callers = [];   // the owner stays in the world until the job is over (src/event-fares.js does the same with its passengers)
      missionEngine.registerMission({
        id: 'job-delivery',
        titleIt: q.dest.name,
        titleEn: q.dest.name,
        timeLimit: limit,
        reward: q.pay,
        startPosition: { x: car.x, z: car.z },
        objectives: [
          { id: 'pickup-order', type: 'complete-interaction', interactionId: 'load-parcel', target: { x: slot.x, z: slot.z }, labelIt: tx(L.loaded), labelEn: L.loaded[1] },
          { id: 'deliver-order', type: 'deliver-item', itemId: slot.item, target: { x: q.dest.x, z: q.dest.z }, distanceThreshold: beacon.R, labelIt: tx(L.label), labelEn: L.label[1] },
        ],
      });
      missionEngine.start('job-delivery');
      X.calls.hideBeacon(); X.setPhase('board');
      for (const id of run.owner) pedestrians.face(id, car.x, car.z);
      if (run.owner.length) say(tx(randomChoice(HAND)), () => { const i = pedestrians.info(run.owner[0]); return i ? { x: i.x, y: i.y + 1.95, z: i.z } : { x: car.x, y: groundAt(car.x, car.z) + 2.4, z: car.z }; }, 0.2);
      hud.toast(tx(L.loaded), run.dest.name);
    },
    update(dt) {
      const r = run; if (!r) return;
      r.t += dt; place(r);
      if (r.phase === 'load') {
        r.mesh.scale.setScalar(Math.min(1, r.t / 0.35) ** 0.6);   // the parcel pops onto the lapa
        hudO.label = tx(L.label); hudO.title = r.slot.name; hudO.sub = ''; hudO.time = ''; hudO.low = false; hudO.frac = null; hudO.target = null; hudO.ledger = null; hud.set(hudO); X.aim(0, 0, false);
        if (r.t >= LOAD_T) {
          missionEngine.recordEvent('interact', { interactionId: 'load-parcel' });
        }
        return;
      }
      if (r.phase === 'ride') {
        const d = Math.hypot(car.x - r.dest.x, car.z - r.dest.z), v = speed();
        if (d < beacon.R && v < 2.0) {
          missionEngine.recordEvent('deliver', { itemId: r.slot.item });
          return;
        }
        missionEngine.step(dt, v < 2.0 ? { position: { x: car.x, z: car.z } } : {});
        if (!run || r.phase !== 'ride') return;
        const rem = missionEngine.getRemainingTime();
        r.left = rem !== null ? rem : Math.max(0, r.left - dt);
        const m = Math.max(0, r.left);
        hudO.label = tx(L.label); hudO.title = r.dest.name; hudO.sub = ITEMS[r.slot.item][X.lang()] + '  ·  ' + missionDistance(d);
        hudO.time = formatClock(m); hudO.low = m < 12; hudO.frac = r.left / r.limit; hudO.target = r.dest; hudO.ledger = r.ledger; hud.set(hudO);
        X.aim(r.dest.x, r.dest.z, true);
        return;
      }
      if ((r.drop -= dt) <= 0) X.endEvent(r.ok);   // the result card is up
    },
    stop() {
      missionEngine.cancel('stopped');
      const r = run; if (!r) return; run = null;
      X.scene.remove(r.mesh); r.g.dispose(); r.m.dispose();
      for (const id of r.owner) pedestrians.remove(id);
      if (r.customer >= 0) pedestrians.remove(r.customer);
      beacon.show(false); if (r.marker) X.dropMarker(r.marker); X.guide.off();
    },
  };
  addEventListener('pd-drowned', () => { if (run && run.phase === 'ride') missionEngine.fail('drowned'); });   // the sea ends the run like the clock

  // the parcel rides behind the seat, yaw and lift as the passengers do (src/missions.js seatFn)
  function place(r) {
    const vs = X.vehicle && X.vehicle.seats, sv = vs && vs.length ? vs[0] : null, sn = Math.sin(car.th), cs = Math.cos(car.th), sz = (sv ? sv.z : -1.1) - 0.1, sy = (sv ? sv.y : 1.04) - 0.55;
    r.mesh.position.set(car.x + sn * sz, groundAt(car.x, car.z) + car.lift + sy, car.z + cs * sz); r.mesh.rotation.y = car.th;
  }
  function finish(r, ok) {
    r.phase = 'drop'; r.ok = ok; r.drop = ok ? DROP_T : 3.2; X.setPhase('drop');
    beacon.show(false); if (r.marker) { X.dropMarker(r.marker); r.marker = null; } X.guide.off(); X.aim(0, 0, false);
    if (!ok) {
      r.mesh.visible = false;
      hud.result(resultCard(tx(L.late), [[tx(L.cold)]]), 3);
      return;
    }
    const bonus = r.bonus, total = r.total;
    r.mesh.visible = false;
    const d = r.dest, sp = X.sideSpot({ x: d.x, z: d.z, dx: d.dx, dz: d.dz, w: d.w }, d.w / 2 + 1.5);   // the customer waits on the kerb and takes the parcel
    if (sp) { r.customer = pedestrians.spawnScripted(randomChoice(['suit', 'suit2', 'signora', 'ragazzo', 'shopper', 'nonno']), sp.x, sp.z); if (r.customer >= 0) { pedestrians.face(r.customer, car.x, car.z); say(tx(randomChoice(THANKS)), X.charHead(r.customer), 0.4); } }
    hud.result(resultCard(d.name, [[tx(L.base), eur(r.base)], [tx(L.bonus), '+ ' + eur(bonus)], [tx(L.total), eur(total), true]]), 4.2);
    if (bonus >= r.base * 0.5) hud.burst();
  }
}
