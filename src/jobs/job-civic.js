// Senzu cìvicu: small acts of bad civic behaviour that turn up on a street near the player, anywhere in the city, to be put right on foot with the Cafuḍḍa (the owner, 5 December 2026:
// "punish bad behaviours: rubbish thrown in the street, the man in triple file, the monopattino on the pavement"). An encounter in the world like the roadworks (src/jobs/job-roadworks.js):
// no call, no route. Design: the "On-foot civic missions" doc of the project.
//
// Rhythm: as often as the phone calls of the drive (src/jobs/mission-director.js: first at 15 s, then 40 s of free driving; the owner, 6 Dec 2026): the first offence 15 to 20 s into free roam, then one every 35 to 45 s, one alive at a time, never while a job or event runs. The type comes from a shuffled deck (never the same
// twice running); a type that finds no place near the player gives its turn to the next card. It is placed 110 to 260 m away, ahead of the player where it can be, and is marked with a red "!"
// over the offender (visible from far) and a pin on the minimap. It ends by itself after EXPIRE seconds, or when the player is FAR_OUT metres away: nothing is lost.
//
// The types:
//   munnizza     a person on the pavement throws a bin bag into the street when the player comes near, and strolls off. Pick the bag up on foot (walk over it) and slap him: with his own
//                bag in hand it bursts over him (the bonus). Slapped without it, he goes back and picks it up himself.
//   tripla       a car of the traffic stops in the lane with its hazards on, the driver walks off to have a coffee. Slap the car: from the Timpulata on it flies (basic pay); with the Buaffa it only
//                rocks and the driver comes running. Slap the driver (the bonus): he runs to his car and drives off.
//   monopattino  a rider on the pavement, twice as fast as the others and with no slowing for people (src/traffic/traffic.js v.reckless). Stand in his way and slap him off it: the scooter stays behind.
//
// Rules: the offender, his bag and his car are fair game, their slaps send no 'pd-chaos' (no police heat). Hitting someone else of the crowd while an offence is near ends it:
// the offender gets away. Slap an offender twice more after he has given in and a vigile writes the player a fine. Nobody is hurt: stars, an arc, a boing, and up again.
// Pay: final euro of the card (base numbers times PAY_X of src/progress/economy.js), through 'pd-fare'. Events for the goals and secrets: 'pd-civic' { type, bonus, clean }.
// Words: Palermitan DRAFTS for the owner, written to assets/ORTOGRAFIA.md. Test link: ?civic=munnizza|tripla|monopattino asks for one a second into the drive and again twice a second until it is made: 30 to 70 m away, or for the vehicles anywhere within reach (a car of the traffic is stopped wherever it is when no street fits).
import { alertMap, hazardMap } from './street-icons.js';
import { litterKit } from './civic-litter.js';
import * as THREE from 'three';
import { strikeHooks, aroundHooks } from './civic-hook.js';
import { sfx } from '../audio/sfx.js';
import { esc } from '../core/esc.js';
import { garage } from '../garage/garage.js';
import { PAY_X } from '../progress/economy.js';
import { areaAt } from '../city/danger.js';
import { nearAlbero, QUIET_R } from '../landmarks/albero-falcone.js';
const ALBERO_KEEP = QUIET_R + 30;   // no offence starts this close to the Albero Falcone (src/landmarks/albero-falcone.js), and one that comes within QUIET_R + 5 of it is called off

const ONLINE_SCOOTERS = true;   // false: no scooter calls while the street is shared, the other kinds go on
const ONLINE_TRIPLA = false;   // off while the street is shared: a car stopped on one of 6 m, or on a two-way one of 8 m, held the traffic up for a minute; on one-way ones of 8 m only a bus and a patrol car waited, 16 and 27 s
const FIRST = [15, 20], EVERY = [35, 45], NEAR = [110, 260], TEST_NEAR = [30, 70], LOOSE = [80, 320], TEST_LOOSE = [8, 260], EXPIRE = 90, FAR_OUT = 400, ENGAGE = 35, HELD_RING = [80, 130], HELD_MS = 180000, HELD_W = 8;
const PAY = { munnizza: [3, 3], tripla: [3, 5], monopattino: [4, 2] };   // [basic, bonus] before PAY_X
const CLEAN = 1, FINE = 5;
const NOT_CARS = /vespa|monopatt|ape|carr|bus|polizia|police|carab|arrotino|sulky|bummul/i;   // a car of the traffic, old models or the new families: no two-wheelers, Apes, carriages, buses or police
const isCar = v => !v.ty.scooter && !NOT_CARS.test(v.name) && (v.ty.mass || 1) <= 2.5 && v.ty.W > 1.3;
const LITTERERS = ['ragazzo', 'ragazzo2', 'tuta', 'suit', 'coppola', 'signora2', 'teen'];
const DRIVERS = ['suit', 'suit2', 'coppola', 'borsa', 'tuta'];
const WITNESS = ['nonna', 'nonna2', 'nonna3'];

// [palermitan, english]: DRAFTS
const L = {
  toss: [['Tantu u Cumuni a scupa!', 'The council sweeps it anyway!'], ['E chi è, un sacchettu sulu!', 'It is only one bag!']],
  witness: [['Talìa a chistu! Ccà un è a discarica!', 'Look at him! This is not the landfill!']],
  bagSorry: [['Va bbuonu, va bbuonu, a pigghiu iu!', 'All right, all right, I will pick it up!']],
  bagBurst: [['Mi ricrìu tuttu!', 'Covered in it!']],
  coffee: [['Un minutu sulu, mi pigghiu u cafè!', 'Just one minute, I am having a coffee!']],
  queue: [['Cu è u patruni ri sta màchina?!', 'Whose car is this?!']],
  running: [['Unn’a tuccari a me màchina!', 'Do not touch my car!']],
  levu: [['A levu, a levu!', 'I am moving it, I am moving it!']],
  flewCar: [['A me màchina!!!', 'My car!!!']],
  rider: [['Livàtivi ri mmienzu, ca passu!', 'Out of the way, I am coming through!'], ['Sciò, sciò!', 'Shoo, shoo!']],
  riderDown: [['Unn’è u me monopattinu?!', 'Where is my scooter?!']],
  escaped: [['Ah ah, un m’acchiappi cchiù!', 'Ha ha, you will never catch me now!']],
  vigile: [['Puru tu, giuvanottu! Cincu euru ri multa.', 'You too, young man! Five euro fine.']],
};
const TITLE = { munnizza: ['Munnizza riturnata ô mittenti', 'Rubbish returned to sender'], tripla: ['Tripla fila, tripla timpulata', 'Triple parking, triple slap'], monopattino: ['Fermata obbligatoria', 'Compulsory stop'] };
// said on a toast when one turns up, so the "!" means something (DRAFTS)
// the vigile who points it out (the owner, 6 Dec 2026: the "!" should come from someone visible, like the police): [palermitan, english] DRAFTS
// the owner, 7 Dec 2026: no vigili, the player is the citizen who slaps whoever breaks the law; these are the player's own words on the card: [palermitan, english] DRAFTS
const REPORT = { munnizza: [['Ḍḍà unu jetta a munnizza nterra. Ci a dugnu iu na lizzioni.', 'Someone over there is dumping rubbish. I will teach him a lesson.']], tripla: [['Una ’n tripla fila ca attuppa a strata. Ci pensu iu.', 'Someone in triple parking, blocking the street. I will deal with it.']], monopattino: [['Chiḍḍu cû monopattinu supra u marciapieri. U fermu iu.', 'That one on the scooter on the pavement. I will stop him.']] };
const REP_T = 4;   // seconds the "!" stays over the vigile before it goes to the offender
const NEWS = { munnizza: ['Unu jetta a munnizza nterra', 'Someone is dumping rubbish in the street'], tripla: ['Na màchina ’n tripla fila', 'A car in triple parking'], monopattino: ['Monopattinu supra u marciapieri', 'A scooter on the pavement'] };
const BONUS = { munnizza: ['Cû so stissu sacchettu', 'With his own bag'], tripla: ['L’autista mannatu a casa', 'The driver sent packing'], monopattino: ['Firmatu pulitu', 'A clean stop'] };

const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];

export default function setup(X) {
  const { car, scene, camera, traffic, pedestrians: peds, T, hud, eur, params, groundAt } = X;
  const G = traffic && traffic.debug && traffic.debug.G;
  if (!scene || !peds || !traffic || !G || !traffic.graph) return;
  const shout = X.shout || (() => {});
  const dbg = params.has('debug'), force = params.get('civic');
  const line = l => T(...pick(l));
  const EF = { e: null, t: 0, d: 0 };

  // ------------------------------------------------------------------ the marker: a red "!" over the offender, and a pin on the minimap
  const markTex = alertMap(), lampTex = hazardMap();
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex, depthTest: true, depthWrite: false, transparent: true, toneMapped: false }));
  mark.renderOrder = 7; mark.visible = false; scene.add(mark);   // hidden by the buildings like everything else (the owner, 6 Dec 2026: a "!" showing through walls meant nothing); the minimap pin and the toast say where and what
  let pin = null;
  const lamp = () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampTex, color: 0xffa020, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(0.55); m.visible = false; scene.add(m); return m; };
  const lamps = [lamp(), lamp()];   // the hazard lights of the car in triple file

  // ------------------------------------------------------------------ the bin bag, and its burst
  const { bag, paper, scraps } = litterKit();
  bag.visible = false; scene.add(bag);
  const BITS = 16, bits = new THREE.InstancedMesh(paper, scraps, BITS);
  bits.visible = false; bits.frustumCulled = false; scene.add(bits);
  { const cols = ['#f4f1e6', '#d9c27a', '#7fb35a', '#c9452f', '#8a6b4a', '#e8e8e8']; const c = new THREE.Color(); for (let i = 0; i < BITS; i++) bits.setColorAt(i, c.set(cols[i % cols.length])); }
  const bitV = new Float32Array(BITS * 6); let bitT = -1;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(1, 1, 1);
  function burst(x, y, z) {
    bitT = 0; bits.visible = true;
    for (let i = 0; i < BITS; i++) { const a = Math.random() * 6.283, s = rand(1.5, 4); bitV.set([x, y, z, Math.sin(a) * s, rand(3, 6.5), Math.cos(a) * s], i * 6); }
    sfx('rustle', 1); sfx('bonk', 0.6);
  }
  function stepBits(dt) {
    if (bitT < 0) return;
    bitT += dt; if (bitT > 1.6) { bitT = -1; bits.visible = false; return; }
    for (let i = 0; i < BITS; i++) {
      const o = i * 6; bitV[o + 4] -= 12 * dt; bitV[o] += bitV[o + 3] * dt; bitV[o + 1] = Math.max(groundAt(bitV[o], bitV[o + 2]) + 0.05, bitV[o + 1] + bitV[o + 4] * dt); bitV[o + 2] += bitV[o + 5] * dt;
      E3.set(bitT * (3 + i), bitT * (2 + i * 0.5), 0); bits.setMatrixAt(i, M4.compose(P3.set(bitV[o], bitV[o + 1], bitV[o + 2]), Q.setFromEuler(E3), S3));
    }
    bits.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ people: spawn, say, and the slap's flight (as the picciotti fly, src/sciarra/brawl.js)
  const ids = new Set();
  const vOf = new Map();   // the look each one was spawned with: the Sciarra brings the offender back as its foe
  const spawn = (v, x, z) => { const id = peds.spawnScripted(v, x, z); if (id > 0) { ids.add(id); vOf.set(id, v); } return id; };
  const drop = id => { if (id > 0) { peds.remove(id); ids.delete(id); } };
  const say = (id, text) => { const i = peds.info(id); if (!i || Math.hypot(i.x - camera.position.x, i.z - camera.position.z) > 90) return; shout(i.x, i.y + 1.9, i.z, text, () => { const k = peds.info(id); return k ? { x: k.x, y: k.y + 1.9, z: k.z } : null; }); };
  const flights = [];
  const AIR = 1.3, LIE = 1.6;
  function launch(id, fromX, fromZ, then) {
    const c = peds.puppet(id); if (!c) return null;
    const a = Math.atan2(c.x - fromX, c.z - fromZ) + 0.8, at = { x: c.x, y: c.y + 1.25, z: c.z };
    for (let i = flights.length - 1; i >= 0; i--) if (flights[i].id === id) flights.splice(i, 1);
    c.state = 'stand'; flights.push({ id, c, t: 0, vx: Math.sin(a) * 5.5, vz: Math.cos(a) * 5.5, spin: Math.random() < 0.5 ? 1 : -1, then });
    return at;
  }
  function stepFlights(dt) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], c = f.c; f.t += dt;
      if (!peds.puppet(f.id)) { flights.splice(i, 1); continue; }
      if (f.t < AIR) { const u = f.t / AIR; c.x += f.vx * dt; c.z += f.vz * dt; c.lift = 10.4 * u * (1 - u); c.roll = f.spin * u * Math.PI * 4.5; c.size = 1.35; continue; }
      if (f.t - dt < AIR) sfx('boing', 0.9);
      c.lift = 0; c.size = 1; c.roll = f.spin * Math.PI / 2;
      if (f.t > AIR + LIE) { c.roll = 0; flights.splice(i, 1); f.then?.(); }
    }
  }
  const flying = id => flights.some(f => f.id === id);
  // in front of the player and within reach of (x, z)? a scripted person
  function reachPed(id, x, z, fx, fz, r = 2.3) {
    const c = peds.puppet(id); if (!c || flying(id)) return false;
    const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); return d < r && dx * fx + dz * fz > -0.2 * d;
  }

  // ------------------------------------------------------------------ places
  const inView = (() => { const fr = new THREE.Frustum(), m = new THREE.Matrix4(), s = new THREE.Sphere(new THREE.Vector3(), 2); return (x, y, z) => { camera.updateMatrixWorld(); m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(m); s.center.set(x, y, z); return fr.intersectsSphere(s); }; })();
  const near = () => (force ? TEST_NEAR : NEAR);
  const loose = () => (force ? TEST_LOOSE : LOOSE);   // the vehicles' types look wider when the close ring has none (and a test takes anything in sight)
  // a pavement point beside a street 110 to 260 m away (closer for a test), ahead of the player when one is found there; { x, z, rx, rz, dx, dz } (r: from the road to the pavement)
  function pavementSpot() {
    const [n0, n1] = near();
    for (let n = 0; n < 18; n++) {
      const a = car.th + (n < 12 ? (Math.random() - 0.5) * 2.4 : Math.random() * 6.283), d = rand(n0, n1), qx = car.x + Math.sin(a) * d, qz = car.z + Math.cos(a) * d;
      if (!traffic.graph.edgeFor(qx, qz, 0, 0, 60, EF)) continue;
      const e = EF.e; if (e.fast || e.br || e.svc || e.fr || e.len < 16) continue;
      const t = Math.max(6, Math.min(e.len - 6, EF.t)), x0 = G.NX[e.a] + e.dx * t, z0 = G.NZ[e.a] + e.dz * t;
      for (const sd of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
        for (let o = e.w / 2 + 1; o <= e.w / 2 + 4; o += 0.75) {
          const x = x0 + e.rx * sd * o, z = z0 + e.rz * sd * o;
          if (!peds.pavementAt(x, z) || nearAlbero(x, z, ALBERO_KEEP)) continue;
          if (!force && inView(x, groundAt(x, z) + 1, z) && Math.hypot(x - car.x, z - car.z) < 180) break;
          return { x, z, rx: -e.rx * sd, rz: -e.rz * sd, dx: e.dx, dz: e.dz };
        }
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ the offence that is on, and its common end
  let cur = null, timer = force ? 1 : rand(...FIRST), deck = [], last = '';
  const TYPES = { munnizza: mkMunnizza, tripla: mkTripla, monopattino: mkMonopattino };
  function deal() {
    if (force && TYPES[force]) return force;
    if (!deck.length) { deck = Object.keys(TYPES).sort(() => Math.random() - 0.5); if (deck[deck.length - 1] === last && deck.length > 1) deck.unshift(deck.pop()); }
    return deck.pop();
  }
  function end(o) {   // take everything of the offence away
    if (!o) return;
    if (o.v) { o.v.wanted = false; o.v.home = null; }
    o.clear?.();
    for (const id of [...ids]) if (!o.keep || !o.keep.has(id)) drop(id);
    mark.visible = false; bag.visible = false; for (const l of lamps) l.visible = false;
    if (pin) { X.dropMarker?.(pin); pin = null; }
    if (cur === o) cur = null;
  }
  // the result: basic pay, the bonus if it was earned, a little more for not hitting anybody else on the way
  function win(o, bonus) {
    if (o.called && !o.fought && o.who > 0 && peds.puppet(o.who) && o.state !== 'fight') { fightFor(o, bonus); return; }
    if (o.won) return; o.won = true; o.state = 'done';
    const [b, k] = PAY[o.type], base = b * PAY_X, plus = bonus ? k * PAY_X : 0, clean = o.dirty ? 0 : CLEAN * PAY_X, tot = base + plus + clean;
    dispatchEvent(new CustomEvent('pd-fare', { detail: { amount: tot } }));
    dispatchEvent(new CustomEvent('pd-civic', { detail: { type: o.type, bonus: !!bonus, clean: !o.dirty, area: areaAt(car.x, car.z) || '' } }));
    hud.result(`<h3>${esc(T(...TITLE[o.type]))}</h3>
      <div class="row"><span>${esc(T('Senzu cìvicu', 'Civic duty'))}</span><span>${esc(eur(base))}</span></div>
      ${bonus ? `<div class="row"><span>${esc(T(...BONUS[o.type]))}</span><span>${esc(eur(plus))}</span></div>` : ''}
      ${clean ? `<div class="row"><span>${esc(T('Sienza fari dannu', 'No harm to anyone else'))}</span><span>${esc(eur(clean))}</span></div>` : ''}
      <div class="row tot"><span>${esc(T('Pìcciuli', 'Pay'))}</span><span>${esc(eur(tot))}</span></div>`, 4.2);
    hud.burst?.();
    cheer(o.x, o.z);
    mark.visible = false; if (pin) { X.dropMarker?.(pin); pin = null; }
    o.after = 6;   // seconds before the people go
  }
  function cheer(x, z) {   // the people round about hop for joy, as for the team bus (the crowd's own bounce)
    sfx('win', 0.5);
  }
  // a vigile a few metres from the player, in view, calls out the offence with the "!" over his own cap, turns to point at it, then strolls that way; the "!" then goes over the
  // offender (tick). None when the player is going fast or no pavement in view is near: the toast and the pin still say it.
  function reporter(o, type) {
    if (Math.hypot(car.vx || 0, car.vz || 0) > 9) return 0;
    for (let n = 0; n < 16; n++) {
      const a = car.th + (Math.random() - 0.5) * 1.6, d = rand(6, 13), x = car.x + Math.sin(a) * d, z = car.z + Math.cos(a) * d;
      if (!peds.pavementAt(x, z) || nearAlbero(x, z, ALBERO_KEEP) || !inView(x, groundAt(x, z) + 1, z)) continue;
      const v = spawn('vigile', x, z); if (v <= 0) return 0;
      peds.face(v, car.x, car.z); say(v, line(REPORT[type]));
      setTimeout(() => { if (cur === o) { peds.face(v, o.x, o.z); peds.setBounce(v, true); setTimeout(() => peds.setBounce(v, false), 900); } }, 2200);
      setTimeout(() => { if (cur === o) peds.walkTo(v, x + (o.x - x) * 0.1, z + (o.z - z) * 0.1, 1.1); }, REP_T * 1000);
      return v;
    }
    return 0;
  }
  // slapping an offender who has already given in: twice and the vigile fines the player
  function overdo(o) {
    o.extra = (o.extra || 0) + 1;
    if (o.extra === 2 && !o.fined) {
      o.fined = true;   // no vigile any more (the owner, 7 Dec 2026): the people round about just tell the player off
      hud.toast(T('Basta, abbasta!', 'Enough!'), T('Uara sì tu ca esaggeri', 'Now you are the one overdoing it'), true);
    }
  }
  // someone of the crowd knocked over while an offence is near: the offender gets away
  addEventListener('pd-chaos', e => {
    const o = cur; if (!o || o.state === 'done' || !o.engaged) return;
    const k = e.detail && e.detail.kind; if (k !== 'knock' && k !== 'yeet') return;
    o.dirty = true;
    if (k === 'knock' && car.onFoot) {
      if (o.who > 0) say(o.who, line(L.escaped));
      hud.toast(T('Scappò!', 'He got away!'), T('Pigghiasti a n’avutru', 'You hit someone else'), true);
      o.escape?.(); o.state = 'done'; o.after = 4; mark.visible = false;
    }
  });

  // the slap: the offence's own targets come before the crowd (src/main.js)
  strikeHooks.push((x, z, fx, fz, heavy) => {
    const o = cur; if (!o || o.after <= 0 && o.state === 'gone' || o.state === 'fight') return null;
    if (o.called && !o.fought && o.who > 0 && !/^(wait|arrive|done|gone)$/.test(o.state) && reachPed(o.who, x, z, fx, fz, 2.3)) {   // the offender slapped in person: a Sciarra, every time (the owner, 6 Dec 2026)
      const c = peds.puppet(o.who), at = c ? { x: c.x, y: c.y + 1.25, z: c.z } : null; fightFor(o, o.type === 'munnizza' ? o.held : true); return at;
    }
    return o.strike ? o.strike(x, z, fx, fz, heavy) : null;
  });
  aroundHooks.push((x, z, r) => {
    const o = cur; if (!o || !o.strike) return 0;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; if (o.strike(x, z, Math.sin(a), Math.cos(a), true, r)) return 1; }
    return 0;
  });

  // ================================================================== U Munnizzaru
  function mkMunnizza() {
    const s = pavementSpot(); if (!s) return null;
    const who = spawn(pick(LITTERERS), s.x, s.z); if (who < 0) return null;
    peds.face(who, s.x - s.rx * 5, s.z - s.rz * 5);
    const o = { type: 'munnizza', x: s.x, z: s.z, who, state: 'wait', held: false, bx: 0, bz: 0, by: 0, bvy: 0, bt: -1, wit: 0 };
    const head = () => { const i = peds.info(who); return i ? [i.x, i.y + 2.6, i.z] : null; };
    o.head = head;
    o.update = dt => {
      const i = peds.info(who); if (!i) { o.state = 'gone'; return; }
      o.x = i.x; o.z = i.z;
      const d = Math.hypot(i.x - car.x, i.z - car.z);
      if (o.state === 'wait' && d < 55) {   // the toss, in front of the player
        o.state = 'tossed'; peds.face(who, i.x - s.rx * 3, i.z - s.rz * 3); say(who, line(L.toss)); sfx('swish', 0.7);
        o.bx = i.x; o.bz = i.z; o.by = i.y + 1.3; o.bt = 0; o.tx = i.x - s.rx * 2.2 + s.dx * 0.6; o.tz = i.z - s.rz * 2.2 + s.dz * 0.6; bag.visible = true;
        setTimeout(() => {   // a nonna who saw it
          if (cur !== o || o.state === 'done') return;
          const w = spawn(pick(WITNESS), i.x + s.dx * 5 + s.rx * 0.6, i.z + s.dz * 5 + s.rz * 0.6); o.wit = w;
          if (w > 0) { peds.face(w, i.x, i.z); say(w, line(L.witness)); peds.setBounce(w, true); setTimeout(() => peds.setBounce(w, false), 1600); }
        }, 1300);
        setTimeout(() => { if (cur === o && o.state === 'tossed' && !flying(who)) peds.walkTo(who, i.x + s.dx * 28, i.z + s.dz * 28, 0.9); }, 2200);
      }
      if (o.bt >= 0 && o.bt < 1) {   // the bag in the air
        o.bt = Math.min(1, o.bt + dt / 0.7); const u = o.bt;
        bag.position.set(o.bx + (o.tx - o.bx) * u, o.by + (groundAt(o.tx, o.tz) + 0.35 - o.by) * u + 2.2 * u * (1 - u), o.bz + (o.tz - o.bz) * u);
        if (o.bt >= 1) { sfx('thump', 0.7); o.bx = o.tx; o.bz = o.tz; }
      } else if (o.bt >= 1 && !o.held && o.state !== 'done') {
        bag.position.set(o.bx, groundAt(o.bx, o.bz) + 0.35, o.bz);
        if (car.onFoot && Math.hypot(car.x - o.bx, car.z - o.bz) < 1.5) { o.held = true; sfx('rustle', 0.8); hud.toast(T('U sacchettu è tò', 'You have the bag'), T('Uara ciù porti nnarrè', 'Now take it back to him')); }
      }
      if (o.held && o.state !== 'done') {
        if (!car.onFoot) { o.held = false; o.bx = car.x; o.bz = car.z; }   // back in the vehicle: the bag is left on the road
        else bag.position.set(car.x + Math.sin(car.th + 0.6) * 0.55, groundAt(car.x, car.z) + (car.deck || 0) + 0.85, car.z + Math.cos(car.th + 0.6) * 0.55);
      }
    };
    o.strike = (x, z, fx, fz, heavy, r) => {
      if (!reachPed(who, x, z, fx, fz, r || 2.3)) return null;
      if (o.state === 'done') { overdo(o); return launch(who, x, z); }
      if (o.state === 'wait') return null;   // he has done nothing yet
      const withBag = o.held, at = launch(who, x, z, () => {
        if (withBag) { say(who, line(L.bagBurst)); win(o, true); }
        else {   // he goes back for it himself
          say(who, line(L.bagSorry)); o.state = 'fetch';
          peds.walkTo(who, o.bx, o.bz, 1.6, () => { bag.visible = false; win(o, false); });
        }
      });
      if (withBag) { o.held = false; bag.visible = false; const c = peds.puppet(who); if (c) burst(c.x, c.y + 1.4, c.z); }
      o.state = 'slapped';
      return at;
    };
    o.escape = () => { const i = peds.info(who); if (i) peds.walkTo(who, i.x + s.dx * 40, i.z + s.dz * 40, 3.4); bag.visible = o.bt >= 1; };
    return o;
  }

  // ================================================================== Tripla fila
  function mkTripla() {
    // three tries, each looser: a good street in the ring; a shorter street further out; (a test only) any car of the traffic within reach, wherever it is
    const vs = traffic.vehicles, free = v => isCar(v) && !v.street && !v.fly && !v.cop && !v.hold2 && !v.dp && !v.hide && !v.dead && !(v.stopT > 0) && !nearAlbero(v.x, v.z, ALBERO_KEEP);
    const find = (ring, minV, ok) => { const c = []; for (const v of vs) { if (!free(v) || v.v < minV) continue; const e = v.route && v.route[0]; if (!ok(e, v)) continue; const d = Math.hypot(v.x - car.x, v.z - car.z); if (d >= ring[0] && d <= ring[1]) c.push(v); } return c; };
    let c = find(near(), 2.5, (e, v) => e && !e.ped && !e.fr && e.w >= 6 && e.rank >= 2 && e.len >= 40 && v.t >= 10 && e.len - v.t >= 24);
    if (!c.length) c = find(loose(), 1.5, (e, v) => e && !e.ped && !e.fr && e.w >= 5 && e.len >= 20 && v.t >= 3 && e.len - v.t >= 10);
    if (!c.length && force) c = find([0, 400], 0, e => !e || !e.ped);
    // online the cars are everybody's: one is stopped where it is, every player sees it stand there (traffic.holdStreet: three minutes at most, and within 160 m of here).
    // Only on a one-way street wide enough to get round it: on others both directions stood face to face beside it for over a minute
    const stopOne = () => {
      const ok = [...traffic.streetVehicles.values()].filter(v => { const e = v.route?.[0], d = Math.hypot(v.x - car.x, v.z - car.z); return isCar(v) && e && !e.ped && !e.fr && !e.br && e.ow && e.w >= HELD_W && e.rank >= 2 && v.t >= 17 && e.len - v.t >= 24 && d >= HELD_RING[0] && d <= HELD_RING[1] && !nearAlbero(v.x, v.z, ALBERO_KEEP); });
      while (ok.length) { const v = ok.splice(Math.random() * ok.length | 0, 1)[0]; if (traffic.holdStreet(v.streetId, HELD_MS)) return v; }
      return null;
    };
    let shared = 0;
    if (!c.length && ONLINE_TRIPLA && traffic.sharing()) { const v = stopOne(); if (v) { shared = v.streetId; c.push(v); } }
    if (!c.length) return null;
    let v = pick(c); v.civ = true; if (!shared) { v.hold2 = 1; v.wanted = true; }   // wanted: the traffic does not take it off the street while it is out of sight (cull in src/traffic/traffic.js); it did, within seconds, and the job failed by itself
    const letGo = () => { v.civ = false; if (shared) traffic.releaseStreet(shared); else v.hold2 = 0; };
    const o = { type: 'tripla', v, x: v.x, z: v.z, who: 0, state: 'arrive', t0: 0, honk: 3 };
    o.head = () => [v.x, groundAt(v.x, v.z) + 2.6, v.z];
    const fwd = () => [Math.sin(v.h), Math.cos(v.h)], right = () => [-Math.cos(v.h), Math.sin(v.h)];
    o.update = dt => {
      o.t0 += dt;
      if (shared && o.t0 > 1 && /^(arrive|parked|called)$/.test(o.state) && !v.fly && (v.dead || v.streetId !== shared || !v.held)) {
        // the three minutes are up, or this player went too far and it has driven on. The way there can lead off first: whoever is not near yet gets another one
        letGo();
        const far = o.state !== 'called' && Math.hypot(o.x - car.x, o.z - car.z) > 60, next = far && stopOne();
        if (next) { drop(o.who); o.who = 0; v = o.v = next; shared = v.streetId; v.civ = true; o.state = 'arrive'; o.t0 = o.lost = 0; }
        else if (!far || (o.lost = (o.lost || 0) + dt) > 20) o.state = 'gone';
        return;
      }
      if (v.dead) { o.state = o.state === 'done' ? 'done' : 'gone'; return; }
      o.x = v.x; o.z = v.z;
      if (o.state === 'arrive') {
        if (v.v < 0.4) {   // stopped: hazards on, the driver gets out and goes for a coffee
          if (!shared) v.hold2 = 2;
          o.state = 'parked';
          const [rx, rz] = right(), [fx, fz] = fwd(), off = v.ty.W / 2 + 0.8;
          let px = v.x + rx * off, pz = v.z + rz * off;
          for (let k = 1; k <= 8; k++) { const qx = v.x + rx * (off + k * 0.6), qz = v.z + rz * (off + k * 0.6); if (peds.pavementAt(qx, qz)) { px = qx + fx * 16; pz = qz + fz * 16; break; } }
          o.who = spawn(pick(DRIVERS), v.x + rx * off, v.z + rz * off);
          if (o.who > 0) peds.walkTo(o.who, px, pz, 1.3, () => { if (cur === o && o.state === 'parked') { peds.face(o.who, v.x, v.z); say(o.who, line(L.coffee)); } });
        } else if (o.t0 > 14) { letGo(); o.state = 'gone'; }
        return;
      }
      const on = ((o.t0 * 1.5) % 1) < 0.5 && o.state !== 'gone' && !v.fly, [fx, fz] = fwd(), [rx, rz] = right(), y = groundAt(v.x, v.z) + 0.75;
      for (let k = 0; k < 2; k++) { const s = k ? 1 : -1, l = lamps[k]; l.visible = on && o.state !== 'done'; l.position.set(v.x - fx * v.ty.L * 0.48 + rx * s * v.ty.W * 0.42, y, v.z - fz * v.ty.L * 0.48 + rz * s * v.ty.W * 0.42); }
      if (o.state === 'parked' && (o.honk -= dt) <= 0) {   // the queue behind it lets you know
        o.honk = rand(4, 7);
        for (const q of traffic.vehicles) if (q !== v && q.blocker === v && !q.fly) { sfx('tock', 0); if (Math.hypot(q.x - camera.position.x, q.z - camera.position.z) < 70) shout(q.x, groundAt(q.x, q.z) + 2, q.z, line(L.queue)); break; }
      }
      if (v.fly && o.state !== 'done' && o.state !== 'flown') {   // sent flying by the Timpulata: the basic job
        o.state = 'flown';
        if (o.who > 0) { say(o.who, line(L.flewCar)); peds.setBounce(o.who, true); }
        setTimeout(() => { if (cur === o) win(o, false); }, 1200);
      }
    };
    function leave() {   // the driver back at his car: in, and off
      drop(o.who); o.who = 0; letGo(); if (!shared) v.boost = 1.6; win(o, true);
    }
    o.strike = (x, z, fx, fz, heavy, r) => {
      if (o.who > 0 && reachPed(o.who, x, z, fx, fz, r || 2.3)) {
        if (o.state === 'done') { overdo(o); return launch(o.who, x, z); }
        if (o.state === 'arrive' || o.state === 'flown') return launch(o.who, x, z);
        o.state = 'going';
        return launch(o.who, x, z, () => {
          say(o.who, line(L.levu));
          const [rx, rz] = right(); peds.walkTo(o.who, v.x + rx * (v.ty.W / 2 + 0.4), v.z + rz * (v.ty.W / 2 + 0.4), 3.4, () => { if (cur === o) leave(); });
        });
      }
      if (v.fly || o.state === 'arrive' || o.state === 'done' || o.state === 'going') return null;
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz) - v.ty.L * 0.4;
      if (d > (r || 2.6) || dx * fx + dz * fz < 0) return null;
      if (heavy) { const at = traffic.slap(x, z, fx, fz, (r || 2.6) + 0.5, v); if (at) return at; }
      sfx('crunch', 0.35);   // the Buaffa only rocks it: the driver comes running
      if (o.state === 'parked' && o.who > 0) { o.state = 'called'; say(o.who, line(L.running)); const [rx, rz] = right(); peds.walkTo(o.who, v.x + rx * (v.ty.W / 2 + 1.2), v.z + rz * (v.ty.W / 2 + 1.2), 3.2); }
      return { x: v.x - fx * 0.5, y: groundAt(v.x, v.z) + 1.1, z: v.z - fz * 0.5 };
    };
    o.escape = () => { letGo(); if (o.who > 0) peds.walkTo(o.who, v.x, v.z, 3.4, () => drop(o.who)); };
    o.clear = () => { if (v.civ && (shared || !v.dead)) letGo(); };
    return o;
  }

  // ================================================================== U Monopattinaru
  function findScooter() {
    const [n0, n1] = near(), c = [];
    for (const v of traffic.vehicles) {
      if (v.name !== 'monopattino' || v.street || v.look || v.fly || v.dead || v.hide || !(v.rid > 0)) continue;
      const e = v.route && v.route[0]; if (!e || e.fast || e.br || e.fr) continue;
      const d = Math.hypot(v.x - car.x, v.z - car.z), [m0, m1] = loose(); if (d < Math.min(n0 * 0.6, m0) || d > Math.max(n1, m1) || nearAlbero(v.x, v.z, ALBERO_KEEP)) continue;
      c.push(v);
    }
    // online the scooters of the street are everybody's (v.street): the job brings its own, which only this player sees
    if (!c.length && ONLINE_SCOOTERS && traffic.sharing()) { const v = traffic.spawnScooter(n0, n1, (x, z, e) => !e.fast && !e.br && !e.fr && !nearAlbero(x, z, ALBERO_KEEP)); if (v) c.push(v); }
    if (!c.length) return null;
    const v = pick(c); v.pavy = true; v.reckless = v.wanted = true; v.pavNext = 0;
    v.home = [car.x, car.z];   // stays around where the call came: one that rode off reached the end of the loaded streets and was gone
    return v;
  }
  function mkMonopattino() {
    let v = findScooter(); if (!v) return null;
    const o = { type: 'monopattino', v, x: v.x, z: v.z, who: 0, state: 'ride', bell: 1, said: false };
    o.head = () => (o.who > 0 ? (() => { const i = peds.info(o.who); return i ? [i.x, i.y + 2.6, i.z] : null; })() : [v.x, groundAt(v.x, v.z) + 2.7, v.z]);
    o.update = dt => {
      if (o.state === 'ride') {
        if (v.dead && Math.hypot(o.x - car.x, o.z - car.z) > 60) {   // the way there led off first and the streets it was on were let go: another one, near where this player is now
          const next = findScooter(); if (next) { v = o.v = next; o.said = false; o.lost = 0; } else { if ((o.lost = (o.lost || 0) + dt) > 20) o.state = 'gone'; return; }
        }
        if (v.dead || v.fly) { o.state = 'gone'; return; }
        o.x = v.x; o.z = v.z;
        const d = Math.hypot(v.x - car.x, v.z - car.z);
        if (v.pav && d < 80 && (o.bell -= dt) <= 0) { o.bell = rand(1.2, 2.4); sfx('bell', Math.max(0.2, 1 - d / 80)); if (peds.near(v.x, v.z, 6) > 0) sfx('scatter', 0.5); }
        if (!o.said && d < 40) { o.said = true; shout(v.x, groundAt(v.x, v.z) + 2.1, v.z, line(L.rider), () => (v.dead ? null : { x: v.x, y: groundAt(v.x, v.z) + 2.1, z: v.z })); }
      } else if (o.who > 0) { const i = peds.info(o.who); if (i) { o.x = i.x; o.z = i.z; } }
    };
    o.strike = (x, z, fx, fz, heavy, r) => {
      if (o.who > 0 && reachPed(o.who, x, z, fx, fz, r || 2.3)) { if (o.state === 'done') overdo(o); return launch(o.who, x, z); }
      if (o.state !== 'ride' || v.dead || v.fly) return null;
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
      if (d > (r || 2.8) || dx * fx + dz * fz < -0.3 * d) return null;
      const variant = traffic.unride(v); if (variant == null) return null;
      v.reckless = false; v.hold2 = 2; v.civ = true;
      o.who = spawn(variant, v.x, v.z); o.state = 'off';
      const at = launch(o.who, x, z, () => { say(o.who, line(L.riderDown)); win(o, !o.dirty); });
      return at || { x: v.x, y: groundAt(v.x, v.z) + 1.2, z: v.z };
    };
    o.escape = () => { v.reckless = false; };
    o.clear = () => { if (!v.dead) { v.reckless = false; if (v.civ) { v.hold2 = 0; v.hide = true; } } };
    return o;
  }

  // ================================================================== the tick (every frame, src/events/missions.js)
  const tick = (dt, idle) => {
    stepFlights(dt); stepBits(dt);
    const o = cur;
    if (!o) {
      if (!force || !idle || X.game?.state !== 'play' || car.flying) return;   // they come as calls now (the director, below); ?civic=type still puts one in the street
      if ((timer -= dt) > 0) return;
      timer = rand(...EVERY);
      for (let k = 0; k < 3; k++) {   // a type with no place here passes its turn
        const type = deal(), made = TYPES[type]();
        if (made) { last = type; made.t = 0; made.after = 0; cur = made; made.rep = 0; pin = X.addMarker?.(made.x, made.z, '#ff3b30', 5, 'triangle') || null; hud.toast(T(...NEWS[type]), T('Scinni e dàcci na timpulata: talìa u «!» rossu', 'Get out and slap them: look for the red «!»')); if (dbg) console.log('[civic]', type); break; }
        if (force) { timer = 0.5; break; }   // a test asks again twice a second until the traffic has one
      }
      return;
    }
    o.t += dt; if (o.state !== 'fight') o.update(dt);
    if (o.state !== 'done' && nearAlbero(o.x, o.z, QUIET_R + 5)) { o.escape?.(); end(o); return; }   // an offender who comes to the Albero Falcone is let go: nobody is chased or slapped there
    o.engaged = Math.hypot(o.x - car.x, o.z - car.z) < ENGAGE;
    if (pin) { pin.x = o.x; pin.z = o.z; }
    if (o.state !== 'done' && o.state !== 'gone' && o.state !== 'fight') {
      const rh = o.rep > 0 && o.t < REP_T ? peds.info(o.rep) : null, h = rh ? [rh.x, rh.y + 2.6, rh.z] : o.head(); if (h) { mark.visible = true; const d = Math.hypot(h[0] - camera.position.x, h[2] - camera.position.z); mark.position.set(h[0], h[1] + 0.12 * Math.sin(o.t * 5), h[2]); mark.scale.setScalar(Math.max(1, d * 0.035)); }
    }
    const far = Math.hypot(o.x - car.x, o.z - car.z) > FAR_OUT;
    if (o.state === 'gone' || ((o.t > EXPIRE || far) && o.state !== 'done' && !o.called && o !== offered)) { end(o); return; }   // a called one lasts as long as the job (its leash)
    if (o.state === 'done' && (o.after -= dt) <= 0) {
      for (const id of ids) { const i = peds.info(id); if (i) peds.walkTo(id, i.x + rand(-20, 20), i.z + rand(-20, 20), 1.1); }
      const keep = new Set(ids); o.keep = keep; end(o);
      setTimeout(() => { for (const id of keep) drop(id); }, 9000);
    }
  };
  // ------------------------------------------------------------------ as a call, like every driving job (the owner, 6 Dec 2026: "they should use the same exact modal as driving missions",
  // "the navigation should guide you there and when you slap the sciarra starts automatically"). The card shows the offence in the player's own words, no caller (src/jobs/call-card.js, also on foot: src/jobs/mission-director.js foot types);
  // answered, the route leads to the offender (X.guide, the minimap line, the marks on the road) with the job card on the HUD, and slapping the offender opens a Sciarra (src/sciarra/sfida.js
  // 'pd-sfida-want'): win it and the job pays as before. The offence is made when the call rings, out of sight 110 to 260 m away, and taken away if the call is not answered.
  let offered = null, ev = null;
  const slot = { id: 'civic:1', kind: 'civic', sub: 'civic', name: 'Senzu cìvicu', x: 0, z: 0, dx: 0, dz: 1, w: 6, callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null,
    leash: () => { const o = ev?.o || offered; return { a: [o ? o.x : slot.x, o ? o.z : slot.z], b: [o ? o.x : slot.x, o ? o.z : slot.z], r: 700 }; } };
  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: null, target: null };
  X.director?.add('civic', () => {
    if (cur || X.game?.state !== 'play') return null;
    for (let k = 0; k < 3; k++) {
      const type = deal(), made = TYPES[type](); if (!made) continue;
      last = type; made.t = 0; made.after = 0; made.called = true; cur = offered = made; slot.x = made.x; slot.z = made.z;
      const area = areaAt(made.x, made.z);
      return { slot, instant: true, ped: (made.who > 0 && vOf.get(made.who)) || 'teen', col: '#ff3b30', tag: T('Senzu cìvicu', 'Civic duty'), pay: (PAY[type][0] + PAY[type][1] + CLEAN) * PAY_X, note: T('ô màssimu', 'at most'),
        who: T('Tu, citatinu', 'You, the citizen'), line: T(...REPORT[type][0]), where: area || T('ccà vicinu', 'nearby'),
        drop: () => { if (offered === made) { offered = null; if (cur === made && !ev) end(made); } } };
    }
    return null;
  }, { foot: true });
  addEventListener('pd-sfida-end', e => {
    const o = cur; if (!o || o.state !== 'fight') return;
    if (e.detail?.won || e.detail?.failed) { o.state = 'fought'; win(o, o.bonus); }   // failed: the ring could not open after all, the job ends as it used to
    else { hud.result(`<h3>${esc(T('Ti vinciu iḍḍu', 'He beat you'))}</h3><div class="row"><span>${esc(T(...NEWS[o.type]))}</span><span></span></div>`, 3.4); o.state = 'gone'; }
  });
  function fightFor(o, bonus) {
    const c = peds.puppet(o.who), v = vOf.get(o.who);
    if (!c) { o.fought = true; win(o, bonus); return; }
    const d = { x: c.x, z: c.z, variants: [v], ok: false };
    o.state = 'fight'; o.fought = true; o.bonus = bonus; mark.visible = false;
    dispatchEvent(new CustomEvent('pd-sfida-want', { detail: d }));
    if (!d.ok) { o.state = 'fought'; win(o, bonus); return; }   // nowhere for a ring: the job ends as it used to
    drop(o.who); o.who = 0;   // the Sciarra brings them back as its foe
  }
  X.kinds.civic = {
    tick,
    start(s) {
      const o = offered || cur; offered = null; if (!o) { X.endEvent(false); return; }
      o.called = true; ev = { o, t: 0, gx: o.x, gz: o.z, done: 0, marker: X.addMarker?.(o.x, o.z, '#ff3b30', 8, 'target') || null };
      if (pin) { X.dropMarker?.(pin); pin = null; }
      X.setPhase?.('run'); X.guide.to(o.x, o.z);
      dispatchEvent(new CustomEvent('pd-police-quiet', { detail: { on: true } }));   // no chase while the job runs (src/police/police.js)
    },
    update(dt) {
      if (!ev) return;
      const o = ev.o; ev.t += dt;
      if (o.won) {   // the result card is up (win): a moment, then the job is over
        if (!ev.done) { ev.done = 1; X.guide.off(); X.setPhase?.('done'); }
        if ((ev.done += dt) > 4.4) { ev = null; X.endEvent(true); }
        return;
      }
      if (cur !== o || o.state === 'gone') {   // got away, called off, or the Sciarra was lost
        if (!ev.done) { ev.done = 1; X.guide.off(); if (cur !== o) hud.result(`<h3>${esc(T('Scappò!', 'He got away!'))}</h3>`, 3); }
        if ((ev.done += dt) > 3.2) { ev = null; X.endEvent(false); }
        return;
      }
      if (o.state === 'fight') return;   // the Sciarra has the screen
      if (Math.hypot(o.x - ev.gx, o.z - ev.gz) > 12) { ev.gx = o.x; ev.gz = o.z; X.guide.to(o.x, o.z); }   // he moved (a scooter, a car): the way follows
      if (ev.marker) { ev.marker.x = o.x; ev.marker.z = o.z; }
      const d = X.guide.left ? X.guide.left(o.x, o.z) : Math.hypot(o.x - car.x, o.z - car.z);
      hudO.label = T('Senzu cìvicu', 'Civic duty'); hudO.title = T(...NEWS[o.type]);
      hudO.sub = (d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 5) * 5 + ' m') + '  ·  ' + (car.onFoot ? T('dàcci na timpulata', 'slap them') : T('scinni ri ccà vicinu', 'get out when you are close'));
      hudO.target = { x: o.x, z: o.z }; hud.set(hudO);
      X.aim?.(o.x, o.z, true);
    },
    stop() {
      if (!ev) return; const o = ev.o;
      dispatchEvent(new CustomEvent('pd-police-quiet', { detail: { on: false } }));
      if (ev.marker) X.dropMarker?.(ev.marker); X.guide.off(); X.aim?.(0, 0, false);
      if (cur === o && !o.won && o.state !== 'fight') end(o);
      ev = null;
    },
  };
  if (dbg) window.__civic = { get cur() { return cur; }, spawn(type) { if (cur) end(cur); const m = TYPES[type]?.(); if (m) { m.t = 0; m.after = 0; cur = m; } return m; } };
}
