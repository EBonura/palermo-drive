// The two rave missions (night). "Casse pû rave": the sound man at the centro sociale ExKarcere (Via San Basilio) needs two speaker stacks taken up to the rave in the woods of Monte Pellegrino
// (src/rave.js): a timed delivery of fragile cargo; every hard knock costs some of the speakers' health, at nothing left or with the clock out the rave is off; delivered, the
// stage goes full power for the night (louder, brighter, more people) and the pay follows the health that is left and the time. "Fuogghi allegri": a friend at the rave sends you
// to Via Cipressi (11.8 km away, back down the mountain) for the happy leaves: drive there, hunt them close by, hand them to a pal on the street. Same pieces as the other events: slots and callers from
// src/missions.js and src/event-calls.js, baked routes and hunt items (assets/missions/event-routes.json, assets/missions/snap-places.mjs), the card, the arrow and the minimap of src/event-hud.js.
// The text is Palermitan, written by an agent: it is all in assets/missions/lines.json (RAVE_LINES, CALL.rave, CALL.leaf) and in the T(...) calls below, for the owner to correct.
// createRaveEvents(X, rave) -> { start(slot), update(dt), stop(), active() }
import { showMissionTarget, stopMissionRoute } from './route-guide.js';
import { disposeOwnedMeshTree, takeMissionCallers, createMissionCollection, createMissionEngine, startMissionRoute, createMissionSubscription, approachMissionVehicle, beginMissionResult, updateMissionResult, setMissionPhase } from './mission-engine.js';
import { randomChoice } from './rng.js';
import { clamp } from './math.js';
import * as THREE from 'three';
import { missionDistanceTo, timedRouteCard } from './hud.js';
import eventRoutes from '../assets/missions/event-routes.json' with { type: 'json' };
import { leafArt } from './item-art.js';
import { createHuntItems } from './event-hunts.js';
import huntRules from '../assets/missions/collect-hunts.json' with { type: 'json' };
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import missionLinesData from '../assets/missions/lines.json' with { type: 'json' };
import eventPlacesData from '../assets/missions/event-places.json' with { type: 'json' };
import { assetDefinition } from './engine/assets/compiled-street.js';

const RAVE_CARGO = assetDefinition('mission-rave-cargo');

const { SNAP } = eventRoutes;

const { PAY_X } = economyData;
const { RAVE_LINES: RL } = missionLinesData;
const { RAVE } = eventPlacesData;

const { leaf } = huntRules;
const { count: LEAF_COUNT, huntSeconds: HUNT_TIME, handoffSeconds: HAND_TIME } = leaf;

export function createRaveEvents(X, rave) {
  const { scene, car, pedestrians, T, hud, eur, speed, say, groundAt, seatPos, seatFn } = X;
  let e = null, pedHit = false, collectionStarted = false, disposed = false;
  const missionEngine = createMissionEngine({
    onOutcome({ ok, reason }) {
      if (e?.kind === 'rave' && e.phase === 'drive') finishRave(ok, reason === 'broken' ? 'broken' : 'late');
      else if (e?.kind === 'leaf' && e.phase === 'go') { if (ok) startHunt(); else finishLeaf(false, 'late'); }
      else if (e?.kind === 'leaf' && e.phase === 'hand') finishLeaf(ok, ok ? null : 'late');
    },
  });
  const collection = createMissionCollection(missionEngine);
  const knocks = createMissionSubscription(fn => pedestrians.onKnock?.(fn), () => { pedHit = true; });
  const clearPedKnocks = () => knocks.stop();
  const watchPedKnocks = () => { pedHit = false; knocks.start(); };
  const pickups = createHuntItems(X, '#7ad65a');
  const headAt = (x, z, h = 2.4) => () => ({ x, y: groundAt(x, z) + h, z });

  // the two speaker stacks on the back of the lapa (they follow the vehicle's pose)
  function makeCargo() {
    const t = RAVE_CARGO;
    const g = new THREE.Group();
    const bm = new THREE.MeshStandardMaterial({ color: t.cabinetMaterial.color, roughness: t.cabinetMaterial.roughness });
    const cm = new THREE.MeshStandardMaterial({ color: t.driverMaterial.color, roughness: t.driverMaterial.roughness });
    for (const sx of t.stackOffsetsX) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(...t.cabinetSize), bm); b.position.set(sx, t.cabinetY, 0); g.add(b);
      for (const y of t.driverOffsetsY) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(t.driverRadius, t.driverRadius, t.driverDepth, t.driverSegments), cm);
        c.rotation.x = Math.PI / 2; c.position.set(sx, y, t.driverZ); g.add(c);
      }
    }
    g.visible = false; scene.add(g); return g;
  }
  function placeCargo() {
    const c = e.cargo, th = car.th;
    c.position.set(car.x - Math.sin(th) * 1.25, groundAt(car.x, car.z) + (car.lift || 0) + 0.95, car.z - Math.cos(th) * 1.25); c.rotation.y = th; c.visible = true;
  }

  // ---------------------------------------------------------------- 1. the delivery
  function startRave(slot) {
    const R = X.ROUTES['rave:karcere'][0], S = SNAP['rave:site'], limit = R[1] / 9 + 55;
    e = { kind: 'rave', slot, phase: 'drive', len: R[1], limit, left: limit, integ: 100, prevV: 0, cool: 0, dest: { x: S[0], z: S[1], name: RAVE.site.name }, cargo: makeCargo(), t: 0, resultLeft: 0, pay: 0 };
    startMissionRoute(missionEngine, { id: 'rave-delivery', titleIt: RAVE.site.name, titleEn: RAVE.site.name, timeLimit: limit, arrival: 'rave-arrival' });
    X.calls.hideBeacon(); X.setPhase('drive'); X.guide.path(R[2]);
    X.destMarker = showMissionTarget(X, S[0], S[1], '#b16bff');
    hud.toast(T('Carica i casse!', 'Load the speakers!'), RAVE.karcere.name);
  }
  function updateRave(dt) {
    if (e.phase === 'drive') {
      e.cool -= dt;
      const v = speed(), dv = e.prevV - v; e.prevV = v; placeCargo();
      if (e.cool <= 0 && dv > 4 && v < 0.75 * (v + dv)) {   // a knock: a sudden loss of speed
        e.integ = Math.max(0, e.integ - Math.min(34, dv * 3.4)); e.cool = 0.7;
        hud.toast(T('Crac!', 'Crack!'), T('Attientu a i casse', 'Mind the speakers'), true); say(randomChoice(RL.hit), X.driverPos, 0.2);
      }
      if (e.integ <= 0) { missionEngine.fail('broken'); return; }
      missionEngine.step(dt); e.left = missionEngine.getObjectiveRemainingTime() ?? 0;
      if (e.phase !== 'drive') return;
      if (Math.hypot(car.x - e.dest.x, car.z - e.dest.z) < 12 && v < 7) { missionEngine.recordEvent('interact', { interactionId: 'rave-arrival' }); return; }
      X.aim(e.dest.x, e.dest.z, true);
      hud.set(timedRouteCard(T('Casse pû rave', 'Speakers for the rave'), e.dest.name, missionDistanceTo(car, e.dest.x, e.dest.z), e.dest, e.left, e.limit, 40, [T('Casse ', 'Speakers ') + Math.round(e.integ) + '%']));
    } else {
      X.aim(0, 0, false);
      hud.set({ label: ok_(e) ? T('Si abballa!', 'Let\'s dance!') : T('Finiu', 'Over'), title: RAVE.site.name });
      updateMissionResult(X, e, dt, e.pay > 0);
    }
  }
  const ok_ = ev => ev.pay > 0;
  function finishRave(ok, why) {
    beginMissionResult(X, e, ok ? 5.5 : 4); stopMissionRoute(X, true); e.cargo.visible = false;
    if (!ok) {
      hud.result(why === 'broken' ? T('Casse rutte!', 'Speakers broken!') : T('Taiddu assai!', 'Far too late!'), [[why === 'broken' ? T('U rave un paiti', 'The rave is off') : T('A genti si ni iu', 'The people went home')]], 3.4);
      say(randomChoice(why === 'broken' ? RL.broken : RL.late), X.driverPos, 0.4); return;
    }
    const base = Math.round((12 + e.len / 500) * PAY_X * 2) / 2, got = Math.round(base * e.integ / 100 * 2) / 2, bonus = Math.round(8 * PAY_X * clamp(e.left / e.limit, 0, 1) * 2) / 2, total = got + bonus;
    e.pay = total; X.addFare(total, 'food'); rave.setPowered(true);
    say(randomChoice(RL.thanks), headAt(rave.stage.x, rave.stage.z, 2.6), 0.8);
    hud.result(T('Rave ô Pellegrinu', 'The rave on Pellegrino'), [
      [T('Casse sani', 'Speakers intact'), `${Math.round(e.integ)}%`],
      [T('Paga', 'Pay'), eur(got)],
      bonus && [T('Priestu!', 'In good time!'), `+ ${eur(bonus)}`],
      [T('Totale', 'Total'), eur(total), true],
    ], 4.4);
    hud.burst();
  }

  // ---------------------------------------------------------------- 2. the leaves
  // The friend at the rave (the caller) rides along in the lapa: boards like a fare's passenger (the seat of src/missions.js), stays on through the hunt, and gets off with the pal at the end.
  // Pay, clocks and the leash are the ones the mission always had; the clock starts when the friend is in.
  function startLeaf(slot) {
    const R = X.ROUTES['rave:leaf'][0], L = SNAP['rave:leaf'], limit = R[1] / 9 + 60;
    collectionStarted = false;
    e = { kind: 'leaf', slot, phase: 'board', len: R[1], limit, left: limit, anchor: { x: L[0], z: L[1], name: RAVE.leaf.name }, items: [], total: 0, t: 0, resultLeft: 0, pay: 0, contact: -1,
      fr: { id: takeMissionCallers(slot)[0] ?? -1, seated: false, next: 0, t: 0, chat: 12, prevScrape: 0, prevSpeed: 0, cool: 0, fast: 0 }, leave: 0 };
    Object.defineProperty(e, 'got', { enumerable: true, get: () => collectionStarted ? (e.collectionCount ?? collection.count()) : 0 });
    watchPedKnocks();
    if (e.fr.id < 0 || !pedestrians.info(e.fr.id)) e.fr.id = pedestrians.spawnScripted('nightboy2', car.x + Math.cos(car.th) * 2.4, car.z - Math.sin(car.th) * 2.4);
    X.calls.hideBeacon(); X.setPhase('board');
    hud.toast(T('Si paiti!', 'Off we go!'), T('I fuogghi allegri', 'The happy leaves'));
  }
  function fsay(key, delay = 0) { const L = RL.friend[key]; if (e && e.fr && L && L.length) say(randomChoice(L), seatPos, delay); }
  function showLeafRoute() {
    const [x, z] = SNAP['rave:leaf'];
    X.guide.path(X.ROUTES['rave:leaf'][0][2]);
    X.destMarker = showMissionTarget(X, x, z, '#7ad65a');
  }
  function seatFriend() {
    const F = e.fr; F.seated = true; pedHit = false; pedestrians.attachTo(F.id, seatFn(0), { seated: true, blend: 0.4 });
    startLeafRoute();
    hud.toast(T('Va’ a via Cipressi', 'Go to via Cipressi'), T('I fuogghi allegri', 'The happy leaves')); fsay('board', 0.4);
  }
  function startLeafRoute() {
    e.left = e.limit; setMissionPhase(X, e, 'go', 'ride'); showLeafRoute();
    startMissionRoute(missionEngine, { id: 'rave-leaf-route', titleIt: RAVE.leaf.name, titleEn: RAVE.leaf.name, timeLimit: e.limit, arrival: 'leaf-hunt-arrival' });
  }
  // the friend gets out and walks (ok: to the pal; else away from the lapa)
  function friendOff(ok) {
    const F = e.fr; if (!F || F.id < 0) return;
    pedestrians.detach(F.id); F.seated = false;
    if (ok && e.contact >= 0 && pedestrians.info(e.contact)) { const c = pedestrians.info(e.contact); pedestrians.walkTo(F.id, c.x + 0.9, c.z + 0.3, 2.4); }
    else pedestrians.walkTo(F.id, car.x + Math.sin(car.th + 1.5) * 9, car.z + Math.cos(car.th + 1.5) * 9, 3.2);
  }
  function updateBoard(dt) {
    const F = e.fr; F.t += dt;
    const info = F.id >= 0 ? pedestrians.info(F.id) : null;
    if (!info) { F.id = -1; X.setPhase('ride'); startLeafRoute(); return; }
    // in at the door, or at once when the lapa pulls away (the friend must not be left behind)
    if (approachMissionVehicle(pedestrians, car, F, info, dt) || F.t > 4 || (speed() > 3.5 && Math.hypot(car.x - e.slot.x, car.z - e.slot.z) > 12)) seatFriend();
    X.aim(0, 0, false);
    hud.set({ label: T('Acchianunu', 'Boarding'), title: e.anchor.name });
  }
  // the friend on the way: chatter, a knock, a hard hit
  function friendTick(dt) {
    const F = e.fr; if (!F.seated || e.phase === 'done') return;
    const sp = speed(); F.cool -= dt; F.fast -= dt; F.chat -= dt;
    if (car.scrape > 5 && F.prevScrape <= 5 && F.prevSpeed > 5 && F.cool <= 0) { F.cool = 3; fsay(F.prevSpeed > 14 ? 'crash' : 'hitWall'); }
    else if (pedHit && F.cool <= 0) { F.cool = 3; fsay('hitPed', 0.4); }
    F.prevScrape = car.scrape; F.prevSpeed = sp; pedHit = false;
    if (sp > 21 && F.fast <= 0) { F.fast = 25; fsay('fast'); }
    if (F.chat <= 0) { F.chat = 14 + Math.random() * 10; if (e.phase !== 'done') fsay('ambient'); }
  }
  function startHunt() {
    const H = X.HUNT.leaf.hunt, n = Math.min(LEAF_COUNT, H.length / 2);
    e.phase = 'hunt'; e.left = HUNT_TIME; stopMissionRoute(X, true, X, 'destMarker', true);
    pickups.spawn(e, leafArt(), H, n);
    e.total = n;
    collectionStarted = true;
    collection.start('rave-leaf-collection', HUNT_TIME, n);
    pickups.updateMatrices(e); X.seek(e.items);
    hud.toast(T('Attruova i fuogghi allegri!', 'Find the happy leaves!'), RAVE.leaf.name); fsay('arrive', 0.6);
  }
  function startHand() {
    const L = SNAP['rave:leaf'];
    e.collectionCount = e.got;
    e.phase = 'hand'; e.left = HAND_TIME;
    startMissionRoute(missionEngine, { id: 'rave-leaf-handoff', titleIt: RAVE.leaf.name, titleEn: RAVE.leaf.name, timeLimit: HAND_TIME, arrival: 'leaf-handoff' });
    pickups.clearMarkers(e.items);
    X.seek(null); for (const it of e.items) if (!it.got) it.got = true; pickups.updateMatrices(e);
    const sp = X.sideSpot({ x: L[0], z: L[1], dx: L[2], dz: L[3], w: L[4] }, L[4] / 2 + 1.6);
    e.contact = pedestrians.spawnScripted('nightboy2', sp.x, sp.z); if (e.contact >= 0) { pedestrians.face(e.contact, L[0], L[1]); pedestrians.setBounce?.(e.contact, true); }
    X.guide.to(L[0], L[1]);   // the way to the pal, worked out from where the car is
    pickups.showReturn(e, L[0], L[1]);
    hud.toast(T('Puaittali ô cumpari', 'Take them to the pal'), e.got + ' ' + T('fuogghi', 'leaves')); fsay('hand', 0.8);
  }
  function tookLeaf() {
    collection.pickup();
    hud.toast('+1', T('Fuogghi ', 'Leaves ') + e.got + '/' + e.total);
    if (e.got % 2 === 1) fsay('leaf', 0.3);
  }
  function updateLeaf(dt) {
    const A = e.anchor;
    if (e.phase === 'board') { updateBoard(dt); return; }
    friendTick(dt);
    if (e.phase === 'go') {
      X.aim(A.x, A.z, true);
      if (Math.hypot(car.x - A.x, car.z - A.z) < 140) {
        e.left = Math.max(0, e.left - dt);
        missionEngine.recordEvent('interact', { interactionId: 'leaf-hunt-arrival' });
        return;
      }
      missionEngine.step(dt); e.left = missionEngine.getObjectiveRemainingTime() ?? 0;
      if (e.phase !== 'go') return;
      hud.set(timedRouteCard(T('I fuogghi allegri', 'The happy leaves'), A.name, missionDistanceTo(car, A.x, A.z), A, e.left, e.limit));
    } else if (e.phase === 'hunt') {
      pickups.update(e, tookLeaf);
      if (collection.update(e, dt)) {
        if (e.got === 0) finishLeaf(false, 'none'); else startHand();
        return;
      }
      const nl = pickups.aimAtNext(e.items, e.anchor);
      hud.set(timedRouteCard(T('Attruova i fuogghi allegri', 'Find the happy leaves'), T('Fuogghi ', 'Leaves ') + e.got + ' / ' + e.total, A.name, nl, e.left, HUNT_TIME, 15));
    } else if (e.phase === 'hand') {
      X.aim(A.x, A.z, true);
      if (pickups.canHandOff(A)) { e.left = Math.max(0, e.left - dt); missionEngine.recordEvent('interact', { interactionId: 'leaf-handoff' }); return; }
      missionEngine.step(dt); e.left = missionEngine.getObjectiveRemainingTime() ?? 0;
      if (e.phase !== 'hand') return;
      hud.set(timedRouteCard(T('Puaittali ô cumpari', 'Take them to the pal'), A.name, e.got + ' ' + T('fuogghi', 'leaves'), A, e.left, HAND_TIME, 15));
    } else {
      X.aim(0, 0, false); hud.set({ label: e.pay > 0 ? T('Grazzi!', 'Thank you!') : T('Finiu', 'Over'), title: A.name });
      if (e.pay > 0 && !e.leave && e.resultLeft < 2.2) { e.leave = 1; leaveTogether(); }
      updateMissionResult(X, e, dt, e.pay > 0);
    }
  }
  // the friend and the pal walk off together along the kerb
  function leaveTogether() {
    const L = SNAP['rave:leaf'], x = L[0] + L[2] * 16, z = L[1] + L[3] * 16, c = pedestrians.info(e.contact), f = e.fr && pedestrians.info(e.fr.id);
    if (c) pedestrians.walkTo(e.contact, x, z, 1.6); if (f) pedestrians.walkTo(e.fr.id, x + 0.8, z + 0.3, 1.7);
  }
  function finishLeaf(ok, why) {
    missionEngine.cancel('collection-ended');
    clearPedKnocks();
    beginMissionResult(X, e, ok ? 5 : 3.6); stopMissionRoute(X, true, X, 'destMarker', true); pickups.hideReturn(e, true);
    if (!ok) { friendOff(false); fsay('fail', 0.5); hud.result(why === 'none' ? T('Nianti da purtari', 'Nothing to bring') : T('Taiddu assai!', 'Far too late!'), [], 3); if (why === 'none') say(randomChoice(RL.leafNone), X.driverPos, 2.6); return; }
    friendOff(true); fsay('off', 0.6);
    const L = SNAP['rave:leaf'], base = Math.round((6 + e.got * 3.5) * PAY_X * 2) / 2, bonus = e.got >= e.total ? 10 * PAY_X : 0, total = base + bonus; e.pay = total; X.addFare(total, 'food');
    say(randomChoice(RL.leafThanks), headAt(L[0], L[1], 2.4), 3);
    hud.result(T('Fuogghi allegri', 'Happy leaves'), [
      [T('Purtati', 'Brought'), `${e.got} / ${e.total}`],
      [T('Paga', 'Pay'), eur(base)],
      bonus && [T('Tutti quanti!', 'All of them!'), `+ ${eur(bonus)}`],
      [T('Totale', 'Total'), eur(total), true],
    ], 4.2);
    hud.burst();
  }

  const finish = (ok, why) => e.kind === 'rave' ? finishRave(ok, why) : finishLeaf(ok, why);
  function start(slot) { if (disposed) return; if (e) { if (e.phase === 'hunt') X.seek(null); stop(); } if (slot.kind === 'rave') startRave(slot); else startLeaf(slot); }
  function update(dt) { if (disposed || !e) return; e.t += dt; if (e.kind === 'rave') updateRave(dt); else updateLeaf(dt); }
  function stop() {
    missionEngine.cancel('stopped');
    clearPedKnocks();
    if (!e) return;
    pickups.dispose(e);
    if (e.cargo) {
      scene.remove(e.cargo);
      disposeOwnedMeshTree(e.cargo);
    }
    if (e.contact >= 0) pedestrians.remove(e.contact);
    if (e.fr && e.fr.id >= 0) { pedestrians.detach(e.fr.id); pedestrians.remove(e.fr.id); }
    pickups.hideReturn(e);
    stopMissionRoute(X); e = null;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    pickups.destroy();
  }
  // the leash ended the mission (src/missions.js failEvent): the friend gets out and complains
  function leashed() { if (e && e.kind === 'leaf' && e.fr && e.fr.seated) { friendOff(false); fsay('fail', 0.8); } }
  return { start, update, stop, dispose, leashed, active: () => !!e, get state() { return e; } };
}
