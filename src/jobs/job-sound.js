// "U sound system": the Shakalab dancehall of Piazza Magione (src/streetlife/dancehall.js) starts its night unplugged, because DJ Yanez forgot the sound system. From 21:00, while the lapa is
// 1.2 to 4.5 km from the piazza, he rings: he is on a kerb near the lapa with the speakers, the sub and the mixer case, and the lapa has to take them to the dancehall.
//   the crowd is the clock: about 300 wait on the lawn; as the time runs down they go home (the HUD counts them). Time out and most are gone: a failure, no pay, a borrowed rig plays for
//     the few left. Arrive and the lane opens through the crowd (src/streetlife/dancehall.js lane), stop in the ring under the stage: the stacks go up, the bass drops, the crew shout out the lapa.
//   knocks do not end it, they wreck the sound: a hard knock (a sudden loss of speed, as the rave's speakers in src/events/event-rave.js) costs some of the speakers; the night then plays muffled,
//     cutting out, with less jumping (quality, src/streetlife/dancehall.js).
//   pay: the taxi fare of the length times 1.5 (it can fail: the rule of docs on mission pay), times the share of the crowd still there and the speakers' health.
// The pick-up is a street near the lapa found on the traffic graph (as src/jobs/fare-street.js does), the route has no baked line: the guide finds it as the lapa drives (guide.to).
// Words are [palermitan, english] pairs, DRAFTS for the owner to correct (Cademia Siciliana spelling).
import * as THREE from 'three';
import { PAY_X } from '../progress/economy.js';
import { JOBS, KIND_COLOR } from '../events/event-calls.js';
import { DANCEHALL } from '../streetlife/dancehall.js';
import { esc } from '../core/esc.js';

const COL = '#f0b820';                            // the crew's gold (their banner: red, gold, green)
const MIN_D = 1200, MAX_D = 4500;                 // straight metres from the pick-up to the dancehall
const NEAR = 180, FAR = 420;                      // metres from the lapa to the pick-up
const ROAD_K = 1.4, V_AVG = 8.4, SLACK = 45;      // straight line to road length; the speed the time is given for; seconds on top (loading a sound system and finding the lawn)
const LOAD_T = 1.6, KEEP_END = 0.3;               // seconds to load; the share of the crowd still there when the clock runs out
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

const CARD = [
  ['Mi scurdai u sound system! A Magione a genti aspiatta e iu sugnu ccà cu i casse. Mi ci i puàitti?', 'I forgot the sound system! The crowd is waiting at the Magione and I am stuck here with the speakers. Can you take them?'],
  ['Emergenza! A dancehall a Magione e i casse su ccà cu mmia. Curri, prima ca a genti si nni va!', 'Emergency! The dancehall is at the Magione and the speakers are here with me. Hurry, before the people go home!'],
];
const SHOUT = [['Lapa! Ccà! I casse!', 'Lapa! Here! The speakers!'], ['Ah, finalmenti! Carrica, carrica!', 'Ah, at last! Load up, load up!']];
const HAND = [['Araciu chê casse, ca su dilicati! Iu vegnu cu u muturi.', 'Easy with the speakers, they are delicate! I will follow on the scooter.']];
const HIT = [['Crac! I casse!', 'Crack! The speakers!'], ['Ahia, u subbu!', 'Ouch, the sub!'], ['Attientu, ca si rumpinu!', 'Careful, they will break!']];
const L = {
  label: ['U sound system', 'The sound system'], loaded: ['Casse carricati!', 'Speakers loaded!'], people: ['Genti ', 'People '], spk: ['Casse ', 'Speakers '],
  note: ['cchiù a genti ca resta', 'more if the crowd stays'], late: ['A genti si nni iu!', 'The crowd went home!'], lateSub: ['Ristaru quattru gatti', 'Only a handful stayed'],
  done: ['Si abballa a Magione!', 'Dancing at the Magione!'], stayed: ['Genti ristata', 'Crowd that stayed'], base: ['Paga', 'Pay'], total: ['Tutali', 'Total'], tag: ['Dancehall', 'Dancehall'],
};

export default function setup(X) {
  const { car, T, hud, eur, speed, say, groundAt, pedestrians, scene } = X;
  const tx = a => T(a[0], a[1]);
  JOBS.add('sound'); KIND_COLOR.sound = COL;
  const DH = () => DANCEHALL.api;

  // ---- the slot: one, moved to a street near the lapa each time it is offered (src/jobs/fare-street.js)
  const slot = { id: 'sound:dj', kind: 'sound', sub: 'sound', name: 'DJ Yanez', key: null, street: true, ped: 'dj', callLine: SHOUT, x: 0, z: 0, dx: 0, dz: 1, w: 6, road: '', callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null,
    leash: () => { const d = DH(); return run && d ? { a: [run.slot.x, run.slot.z], b: [d.dest.x, d.dest.z], r: Math.max(560, run.d * 0.35 + 260) } : { a: [car.x, car.z], b: [car.x, car.z], r: 560 }; } };
  X.slots.push(slot);
  const EF = { e: null, t: 0 };
  function street() {
    const tr = X.traffic, G = tr && tr.debug && tr.debug.G, d = DH(); if (!G || !tr.graph || !d) return false;
    for (let n = 0; n < 16; n++) {
      const a = car.th + (n < 10 ? (Math.random() - 0.5) * 2.4 : Math.random() * 6.283), r = NEAR + Math.random() * (FAR - NEAR), qx = car.x + Math.sin(a) * r, qz = car.z + Math.cos(a) * r;
      if (!tr.graph.edgeFor(qx, qz, 0, 0, 70, EF)) continue;
      const e = EF.e; if (e.ped || e.fast || e.fr || e.br || e.svc || e.dead || e.rank < 2 || e.rank > 5 || e.w < 5 || e.len < 12) continue;
      const t = Math.max(4, Math.min(e.len - 4, EF.t)), x = G.NX[e.a] + e.dx * t, z = G.NZ[e.a] + e.dz * t, dd = Math.hypot(x - car.x, z - car.z), dh = Math.hypot(x - d.dest.x, z - d.dest.z);
      if (dd < NEAR * 0.8 || dd > FAR * 1.25 || dh < MIN_D || dh > MAX_D) continue;
      if (X.slots.some(o => o !== slot && !o.street && Math.hypot(o.x - x, o.z - z) < 40)) continue;
      slot.x = x; slot.z = z; slot.dx = e.dx; slot.dz = e.dz; slot.w = e.w; slot.road = e.name || ''; slot.kerb = null; slot.coolUntil = 0;
      return true;
    }
    return false;
  }
  const pay = len => Math.round((4 + len / 110) * PAY_X * 1.5 * 2) / 2;   // the taxi fare of the length (src/events/event-fares.js basePay), x1.5: it can fail

  // ---- the call: only while the dancehall waits for its sound system, and from far enough that the drive is a drive
  let run = null;
  X.director.add('sound', () => {
    const d = DH(); if (!d || !d.open() || slot.callers.length || run) return null;
    const lapaD = Math.hypot(car.x - d.dest.x, car.z - d.dest.z); if (lapaD < MIN_D * 0.8 || lapaD > MAX_D + FAR) return null;
    if (!street()) return null;
    const dd = Math.hypot(d.dest.x - slot.x, d.dest.z - slot.z), len = dd * ROAD_K;
    slot.quoted = { d: dd, len, pay: pay(len) };
    return { slot, ped: X.director.face(slot), col: COL, tag: tx(L.tag), who: 'DJ Yanez', line: tx(pick(CARD)), pay: slot.quoted.pay, note: tx(L.note), where: '→ ' + d.name, drop: () => { slot.quoted = null; slot.offerPed = null; slot.offerV = -1; } };
  });

  // ---- the load: two stacks, a sub across the back and the mixer case on top, sticking out over the tailgate (it follows the vehicle like the rave's speakers)
  function makeCargo() {
    const g = new THREE.Group(), bm = new THREE.MeshLambertMaterial({ color: 0x18171c }), cm = new THREE.MeshLambertMaterial({ color: 0x4d4a55 }), gm = new THREE.MeshLambertMaterial({ color: 0xb8bcc4 }), ym = new THREE.MeshLambertMaterial({ color: COL });
    const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    box(1.15, 0.5, 0.62, 0, 0.25, -0.15, bm);                                         // the sub, across the bed
    for (const sx of [-0.33, 0.33]) {
      box(0.52, 0.86, 0.48, sx, 0.93, -0.05, bm);                                      // a top box on the sub
      for (const y of [0.74, 1.12]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12), cm); c.rotation.x = Math.PI / 2; c.position.set(sx, y, -0.3); g.add(c); }
    }
    box(0.7, 0.24, 0.5, 0, 1.48, -0.05, gm); box(0.72, 0.03, 0.52, 0, 1.6, -0.05, ym);   // the mixer's flight case, a gold stripe
    box(1.17, 0.06, 0.08, 0, 0.5, -0.47, ym);                                          // a strap over the lot
    g.visible = false; scene.add(g); return g;
  }
  function placeCargo(r) {
    const c = r.cargo, th = car.th;
    c.position.set(car.x - Math.sin(th) * 1.25, groundAt(car.x, car.z) + (car.lift || 0) + 0.62, car.z - Math.cos(th) * 1.25); c.rotation.y = th; c.visible = true;
  }

  const beacon = X.destBeacon, hudO = { label: '', title: '', sub: '', time: '', low: false, frac: 0, target: null, ledger: null };
  const mmss = m => Math.floor(m / 60) + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  X.kinds.sound = {
    start(s) {
      const d = DH(); const q = s.quoted || (() => { const dd = d ? Math.hypot(d.dest.x - s.x, d.dest.z - s.z) : 2000; return { d: dd, len: dd * ROAD_K, pay: pay(dd * ROAD_K) }; })();
      s.quoted = null;
      run = { slot: s, d: q.d, len: q.len, base: q.pay, limit: q.len / V_AVG + SLACK, left: 0, phase: 'load', t: 0, integ: 100, prevV: 0, cool: 0, dj: s.callers.slice(), cargo: makeCargo(), marker: null, ok: false, total: 0 };
      s.callers = []; run.left = run.limit;
      X.calls.hideBeacon(); X.setPhase('board');
      for (const id of run.dj) pedestrians.face(id, car.x, car.z);
      if (run.dj.length) say(tx(pick(HAND)), () => { const i = pedestrians.info(run.dj[0]); return i ? { x: i.x, y: i.y + 1.95, z: i.z } : { x: car.x, y: groundAt(car.x, car.z) + 2.4, z: car.z }; }, 0.2);
      hud.toast(tx(L.loaded), d ? d.name : '');
      if (d) d.coming(true);
    },
    update(dt) {
      const r = run; if (!r) return; const d = DH();
      r.t += dt; if (r.phase !== 'drop') placeCargo(r);
      if (r.phase === 'load') {
        r.cargo.scale.setScalar(Math.min(1, r.t / 0.4) ** 0.6);
        Object.assign(hudO, { label: tx(L.label), title: 'DJ Yanez', sub: '', time: '', low: false, frac: null, target: null, ledger: null }); hud.set(hudO); X.aim(0, 0, false);
        if (r.t >= LOAD_T) {
          r.phase = 'ride'; r.t = 0; X.setPhase('ride');
          for (const id of r.dj) pedestrians.walkTo?.(id, car.x + Math.sin(car.th + 1.6) * 14, car.z + Math.cos(car.th + 1.6) * 14, 2.6);   // off to get his scooter
          if (d) { X.guide.to(d.dest.x, d.dest.z); beacon.set(d.dest.x, d.dest.z); beacon.show(true); r.marker = X.addMarker(d.dest.x, d.dest.z, COL, 8, 'target'); }
        }
        return;
      }
      if (r.phase === 'ride') {
        r.left -= dt; r.cool -= dt;
        const v = speed(), dv = r.prevV - v; r.prevV = v;
        if (r.cool <= 0 && dv > 4 && v < 0.75 * (v + dv)) {   // a knock: a sudden loss of speed (src/events/event-rave.js)
          r.integ = Math.max(0, r.integ - Math.min(30, dv * 3)); r.cool = 0.7;
          hud.toast(tx(pick(HIT)), tx(L.spk) + Math.round(r.integ) + '%', true);
        }
        const frac = KEEP_END + (1 - KEEP_END) * clamp(r.left / r.limit, 0, 1), people = d ? Math.round(d.crowd() * frac) : 0;
        if (d) d.waiting(frac);
        if (r.left <= 0 || !d) { finish(r, false); return; }
        const m = Math.max(0, r.left), dist = X.guide.left(d.dest.x, d.dest.z), near = Math.hypot(car.x - d.dest.x, car.z - d.dest.z);
        Object.assign(hudO, { label: tx(L.label), title: d.name, sub: dist >= 1000 ? (dist / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(dist / 5) * 5 + ' m', time: mmss(m), low: m < 30, frac: r.left / r.limit, target: d.dest,
          ledger: [tx(L.people) + people, tx(L.spk) + Math.round(r.integ) + '%'] });
        hud.set(hudO); X.aim(d.dest.x, d.dest.z, true);
        if (near < Math.min(beacon.R || 5, 5) && v < 2.2) finish(r, true, frac);
        return;
      }
      X.aim(0, 0, false);
      if ((r.drop -= dt) <= 0) X.endEvent(r.ok);
    },
    stop() {
      const r = run; if (!r) return; run = null;
      scene.remove(r.cargo); r.cargo.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      for (const id of r.dj) pedestrians.remove(id);
      beacon.show(false); if (r.marker) X.dropMarker(r.marker); X.guide.off();
      if (r.phase !== 'drop') DH()?.coming(false);   // given up half way (the leash): the dancehall keeps waiting, with whoever is still there
    },
  };
  addEventListener('pd-drowned', () => { if (run && run.phase === 'ride') finish(run, false); });

  function finish(r, ok, frac = KEEP_END) {
    const d = DH();
    r.phase = 'drop'; r.ok = ok; r.drop = ok ? 5 : 3.4; X.setPhase('drop');
    beacon.show(false); if (r.marker) { X.dropMarker(r.marker); r.marker = null; } X.guide.off(); r.cargo.visible = false;
    if (!ok) { d?.lost(); hud.result(`<h3>${esc(tx(L.late))}</h3><div class="row"><span>${esc(tx(L.lateSub))}</span></div>`, 3.2); return; }
    const q = r.integ / 100; d?.deliver(q, frac);
    const total = Math.round(r.base * (0.4 + 0.6 * frac) * (0.5 + 0.5 * q) * 2) / 2; r.total = total; X.addFare(total);
    hud.result(`<h3>${esc(tx(L.done))}</h3>
      <div class="row"><span>${esc(tx(L.stayed))}</span><span>${Math.round(frac * 100)}%</span></div>
      <div class="row"><span>${esc(tx(L.spk))}</span><span>${Math.round(r.integ)}%</span></div>
      <div class="row tot"><span>${esc(tx(L.total))}</span><span>${eur(total)}</span></div>`, 4.6);
    if (frac > 0.7 && q > 0.7) hud.burst();
  }
  if (X.params.has('debug')) window.__sound = { slot, get run() { return run; } };
}
