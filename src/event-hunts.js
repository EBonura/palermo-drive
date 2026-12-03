// Food and pub hunts share pickup, return and cleanup. Rave leaves reuse the pickups before a timed hand-off.
import { randomChoice } from './rng.js';
import * as THREE from 'three';
import { formatClock } from './hud.js';
import { createMissionCollection, beginMissionResult, setMissionPhase, updateMissionResult, runMissionCleanup } from './mission-engine.js';
import { buildCollectible, FOOD_ART } from './item-art.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import missionLines from '../assets/missions/lines.json' with { type: 'json' };
import pubPlaces from '../assets/missions/pub-places.json' with { type: 'json' };
import huntModels from '../assets/missions/hunt-geometry.json' with { type: 'json' };
import huntRules from '../assets/missions/collect-hunts.json' with { type: 'json' };

const { PAY_X } = economyData;
const { FOOD } = missionLines;
const { pickupRadius, handoffRadius, handoffSpeed, food, pub } = huntRules;
const pickupDistanceSquared = pickupRadius ** 2;

function huntGeometry(group, { shape, c }) {
  const variants = huntModels[group];
  if (group === 'pub' && Object.hasOwn(huntModels.crateVariants, shape)) {
    const { rimHeight, palette } = huntModels.crateVariants[shape];
    const { lift, scale, parts: [base, rim, bottles] } = variants.crate;
    const [width, , depth] = rim.size;
    return buildCollectible({
      parts: [base, { ...rim, size: [width, rimHeight, depth] }, bottles],
      lift, scale, palette, lit: false,
    });
  }
  const model = Object.hasOwn(variants, shape) ? variants[shape] : variants.fallback;
  return buildCollectible({ ...model, palette: c, lit: false });
}

export function createHuntItems(X, color) {
  const { car, groundAt, scene, speed, vehicle } = X;
  const beamGeo = new THREE.CylinderGeometry(0.3, 0.5, 60, 8, 1, true).translate(0, 30, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  const itemMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const home = X.makeBeacon('#6bbf59', handoffRadius);
  home.beam.scale.set(0.35, 1, 0.35);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), position = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), scale = new THREE.Vector3(1, 1, 1);
  const states = new Set();
  let destroyed = false;

  function spawn(state, geometry, coordinates, capacity, countByPlacements = false) {
    if (destroyed) { geometry.dispose?.(); return; }
    states.add(state);
    const mesh = state.mesh = new THREE.InstancedMesh(geometry, itemMat, capacity);
    const beams = state.beams = new THREE.InstancedMesh(beamGeo, beamMat, capacity);
    mesh.frustumCulled = beams.frustumCulled = false;
    beams.renderOrder = 5;
    if (countByPlacements) mesh.count = beams.count = 0;
    scene.add(mesh, beams);
    for (let i = 0; i + 1 < coordinates.length && state.items.length < capacity; i += 2) {
      const x = coordinates[i], z = coordinates[i + 1];
      state.items.push({ x, z, y: groundAt(x, z), ph: Math.random() * 6, got: false, marker: X.addMarker(x, z, color, 5, 'diamond') });
    }
    if (countByPlacements) mesh.count = beams.count = state.items.length;
  }

  function updateMatrices({ mesh, beams, items }) {
    if (destroyed || !mesh || !beams) return;
    for (let i = 0; i < items.length; i++) {
      const { x, y, z, ph, got } = items[i];
      if (got) {
        matrix.makeScale(0, 0, 0);
        mesh.setMatrixAt(i, matrix); beams.setMatrixAt(i, matrix);
        continue;
      }
      const t = X.now() + ph;
      rotation.setFromAxisAngle(up, t * 1.6); position.set(x, y + Math.sin(t * 2.4) * 0.14, z);
      matrix.compose(position, rotation, scale); mesh.setMatrixAt(i, matrix);
      position.set(x, y - 0.6, z); rotation.identity();
      matrix.compose(position, rotation, scale); beams.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
  }

  function update(state, onPickup) {
    if (destroyed) return;
    for (const it of state.items) {
      if (it.got || !((it.x - car.x) ** 2 + (it.z - car.z) ** 2 < pickupDistanceSquared)) continue;
      it.got = true;
      if (it.marker) { X.dropMarker(it.marker); it.marker = null; }
      onPickup(it);
      for (let k = 0; k < 3; k++) vehicle.puff(it.x + (Math.random() - 0.5), it.y + 0.8, it.z + (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.5);
    }
    updateMatrices(state);
  }

  function aimAtNext(items, fallback) {
    const target = X.seekAt() || nearest(items, fallback);
    X.aim(target.x, target.z, true);
    return target;
  }

  function nearest(items, fallback) {
    let best = fallback, distance = 1e12;
    for (const it of items) if (!it.got) {
      const d = (it.x - car.x) ** 2 + (it.z - car.z) ** 2;
      if (d < distance) { distance = d; best = it; }
    }
    return best;
  }

  function clearMarkers(items) {
    for (const it of items ?? []) if (it.marker) { X.dropMarker(it.marker); it.marker = null; }
  }

  function dispose(state) {
    if (!state || !states.delete(state)) return;
    const { mesh, beams } = state;
    state.mesh = state.beams = null;
    const cleanup = (state.items ?? []).flatMap(item => {
      const marker = item.marker; item.marker = null;
      return marker ? [() => X.dropMarker(marker)] : [];
    });
    if (mesh) cleanup.push(
      () => scene.remove(mesh, beams),
      () => mesh.geometry.dispose(),
      () => mesh.dispose?.(),
      () => beams?.dispose?.(),
    );
    runMissionCleanup(cleanup);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    const cleanup = [...states].map(state => () => dispose(state));
    cleanup.push(() => home.dispose?.(), () => beamGeo.dispose(), () => beamMat.dispose(), () => itemMat.dispose());
    runMissionCleanup(cleanup);
  }

  function showReturn(state, x, z) {
    if (destroyed) return;
    home.set(x, z);
    home.show(true);
    state.homeMarker = X.addMarker(x, z, '#6bbf59', 8, 'target');
  }

  function hideReturn(state, alwaysDrop = false) {
    if (destroyed) return;
    home.show(false);
    if (state.homeMarker || alwaysDrop) X.dropMarker(state.homeMarker);
    state.homeMarker = null;
  }

  function canHandOff({ x, z }) {
    return Math.hypot(car.x - x, car.z - z) < home.R && speed() < handoffSpeed;
  }

  return { spawn, updateMatrices, update, aimAtNext, clearMarkers, dispose, destroy, showReturn, hideReturn, canHandOff };
}

function createReturnHunt(X, isPub) {
  const { T, hud, eur, say, groundAt } = X;
  const pickups = createHuntItems(X, isPub ? '#ffb02e' : '#ffd24a');
  let e = null;
  let destroyed = false;
  const collection = createMissionCollection();
  const iname = it => T(it.it, it.en);
  const tookItem = () => {
    collection.pickup();
    hud.toast('+1', iname(e.item) + ' ' + e.got + '/' + e.total);
  };

  function callerHead(state) {
    if (!isPub) {
      const { x, z } = state.slot.kerb;
      return { x, y: groundAt(x, z) + 2, z };
    }
    const { caller, door, n } = state.venue;
    const p = caller ? X.pedestrians.info(caller) : null;
    return p ? { x: p.x, y: p.y + 1.95, z: p.z } : { x: door.x + n.x * 1.7, y: groundAt(door.x, door.z) + 2.2, z: door.z + n.z * 1.7 };
  }

  function start(subject) {
    if (destroyed) return;
    if (e) { if (e.phase === 'hunt') X.seek(null); stop(); }
    collection.stop();
    if (isPub) {
      const { def, route } = subject, E = def.errand, item = pubPlaces.ITEMS[E.item];
      const limit = Math.max(pub.minSeconds, Math.min(pub.maxSeconds, Math.round(route.tourLen / pub.tourSpeed + pub.extraSeconds)));
      e = { venue: subject, E, item, phase: 'hunt', items: [], total: route.items.length / 2, t: 0, resultLeft: 0, pay: 0, limit, left: limit };
      pickups.spawn(e, huntGeometry('pub', item), route.items, e.total);
    } else {
      const item = X.ITEMS[subject.item], H = X.HUNT[subject.pid];
      e = { slot: subject, item, phase: 'hunt', left: food.seconds, items: [], t: 0, resultLeft: 0, limit: food.seconds };
      pickups.spawn(e, FOOD_ART[subject.item] ? FOOD_ART[subject.item]() : huntGeometry('food', item), H.hunt, food.count, true);
      e.total = e.items.length;
    }
    Object.defineProperty(e, 'got', { enumerable: true, get: () => collection.count() });
    if (!isPub) Object.defineProperty(e, 'huntGot', { enumerable: true, get: () => collection.count() });
    const id = isPub ? 'pub-collection' : 'food-collection';
    collection.start(id, e.left, isPub ? e.total : food.count);
    X.calls.hideBeacon(); X.setPhase('hunt'); X.seek(e.items);
    if (isPub) {
      hud.toast(T(e.E.start[0], e.E.start[1]), subject.def.name);
      const state = e;
      say(randomChoice(e.E.call), () => callerHead(state), 0);
    } else hud.toast(T('Attruova ' + e.item.it + '!', 'Find the ' + e.item.en + '!'), subject.name);
  }

  function startReturn(slot, who) {
    setMissionPhase(X, e, 'return'); X.seek(null);
    if (!isPub) X.guide.off();
    pickups.clearMarkers(e.items);
    for (const it of e.items) it.got = true;
    pickups.updateMatrices(e);
    if (e.got === 0) {
      const state = e;
      say(isPub ? randomChoice(e.E.none) : randomChoice(FOOD.none)[0], () => callerHead(state), 0);
      finish(false);
      return;
    }
    X.guide.to(slot.x, slot.z);
    pickups.showReturn(e, slot.x, slot.z);
    const verb = isPub ? (e.item.art === 'le' ? 'Riportale da ' : 'Riportali da ') : 'Puaittali a ';
    hud.toast(T(verb + who, 'Take them back to ' + who), e.got + ' ' + iname(e.item));
  }

  function finish(ok) {
    beginMissionResult(X, e, 5.5); X.guide.off();
    pickups.hideReturn(e, true);
    if (!ok) { hud.result(T('Nianti ri puaittari', 'Nothing to bring back'), [], 3); e.pay = 0; return; }
    const rate = isPub ? e.E.pay : food.payPerItem, allItemsBonus = isPub ? e.E.bonus : food.allItemsBonus;
    const base = Math.round(e.got * rate * PAY_X * 2) / 2, bonus = e.got >= e.total ? allItemsBonus * PAY_X : 0;
    const total = base + bonus; e.pay = total;
    X.addFare(total, 'food');
    const state = e;
    say(isPub ? randomChoice(e.E.thanks) : randomChoice(FOOD.thanks)[0], () => callerHead(state), 0.6);
    if (isPub) X.pubs?.cheer(e.venue);
    hud.result(isPub ? e.venue.def.name : e.slot.name, [
      [`${isPub ? T('Puaittati narrè', 'Brought back') : T('Attruvati', 'Found')} ${iname(e.item)}`, `${e.got} / ${e.total}`],
      [T('Paga', 'Pay'), eur(base)],
      bonus && [T('Tutti quanti!', 'All of them!'), `+ ${eur(bonus)}`],
      [T('Totale', 'Total'), eur(total), true],
    ], 4.2);
    hud.burst();
  }

  function update(dt) {
    if (destroyed || !e) return;
    e.t += dt;
    const slot = isPub ? e.venue.slot : e.slot, who = isPub ? e.venue.def.name : slot.who;
    if (e.phase === 'hunt') {
      pickups.update(e, tookItem);
      if (collection.update(e, dt)) { startReturn(slot, who); return; }
      const target = pickups.aimAtNext(e.items, isPub ? slot : { x: slot.x, z: slot.z });
      const remaining = Math.max(0, e.left), limit = e.limit, count = isPub ? e.total : food.count;
      const time = formatClock(remaining);
      hud.set({ label: T('Attruova ' + e.item.it, 'Find the ' + e.item.en), title: iname(e.item) + '  ' + e.got + ' / ' + count,
        sub: isPub ? who : slot.name, time, low: remaining < 15, frac: e.left / limit, target });
    } else if (e.phase === 'return') {
      X.aim(slot.x, slot.z, true);
      hud.set({ label: T('Puaittali narrè', 'Take them back'), title: who, sub: e.got + ' ' + iname(e.item), target: slot });
      if (pickups.canHandOff(slot)) finish(true);
    } else {
      X.aim(0, 0, false);
      hud.set({ label: T('Grazzi!', 'Thank you!'), title: who });
      updateMissionResult(X, e, dt, e.pay > 0);
    }
  }

  function stop() {
    collection.stop();
    if (!e) return;
    pickups.dispose(e);
    pickups.hideReturn(e);
    if (!isPub) X.guide.off();
    e = null;
  }

  function dispose() {
    if (destroyed) return;
    destroyed = true;
    runMissionCleanup([stop, () => pickups.destroy()]);
  }

  const methods = { start, update, stop, dispose, active: () => !!e };
  return isPub ? { ...methods, get state() { return e; } }
    : { ...methods, get got() { return e ? e.got : 0; }, get items() { return e ? e.items : []; }, get state() { return e; } };
}

export const createFood = X => createReturnHunt(X, false);
export const createErrand = X => createReturnHunt(X, true);
