// Food and pub hunts share pickup, return and cleanup. Rave leaves reuse the pickups before a timed hand-off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { esc } from './esc.js';
import { FOOD_ART } from './item-art.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import missionLines from '../assets/missions/lines.json' with { type: 'json' };
import pubPlaces from '../assets/missions/pub-places.json' with { type: 'json' };
import huntRules from '../assets/missions/collect-hunts.json' with { type: 'json' };

const { PAY_X } = economyData;
const { FOOD } = missionLines;
const { pickupRadius, handoffRadius, handoffSpeed, food, pub } = huntRules;
const pickupDistanceSquared = pickupRadius ** 2;
const pick = list => list[(Math.random() * list.length) | 0];

const col = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };

function foodGeometry(shape, c0, c1) {
  const at = (g, x, y, z) => g.translate(x, y, z);
  const P = [];
  switch (shape) {
    case 'disc': P.push(col(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 16), c0), col(at(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 16), 0, 0.09, 0), c1)); break;
    case 'cone': P.push(col(at(new THREE.ConeGeometry(0.46, 0.95, 12), 0, 0.1, 0), c0), col(at(new THREE.TorusGeometry(0.3, 0.05, 6, 12).rotateX(Math.PI / 2), 0, 0.05, 0), c1)); break;
    case 'slab': P.push(col(new THREE.BoxGeometry(1.0, 0.16, 0.72), c0), col(at(new THREE.BoxGeometry(0.82, 0.05, 0.56), 0, 0.1, 0), c1)); break;
    case 'log': P.push(col(new THREE.CylinderGeometry(0.2, 0.2, 0.95, 10).rotateZ(Math.PI / 2), c0), col(at(new THREE.CylinderGeometry(0.205, 0.205, 0.1, 10).rotateZ(Math.PI / 2), 0.2, 0, 0), c1)); break;
    case 'tube': P.push(col(new THREE.CylinderGeometry(0.17, 0.17, 1.0, 10).rotateZ(Math.PI / 2).rotateY(0.4), c0), col(at(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 10).rotateZ(Math.PI / 2).rotateY(0.4), 0.46, 0, 0.19), c1), col(at(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 10).rotateZ(Math.PI / 2).rotateY(0.4), -0.46, 0, -0.19), c1)); break;
    case 'dome': P.push(col(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c0), col(at(new THREE.SphereGeometry(0.11, 8, 6), 0, 0.5, 0), c1)); break;
    case 'ball': P.push(col(new THREE.SphereGeometry(0.42, 12, 10), c0), col(new THREE.TorusGeometry(0.4, 0.05, 6, 14).rotateX(Math.PI / 2), c1)); break;
    default: P.push(col(new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.6, 1), c0), col(at(new THREE.SphereGeometry(0.28, 10, 6).scale(1, 0.5, 1), 0, 0.28, 0), c1)); // bun
  }
  const g = mergeGeometries(P); g.translate(0, 0.62, 0); g.scale(1.5, 1.5, 1.5); return g;
}

function pubGeometry(shape) {
  const P = [];
  if (shape === 'crate') {   // a red plastic crate of green bottles with gold caps
    P.push(col(new THREE.BoxGeometry(0.62, 0.32, 0.42).translate(0, 0.16, 0), '#c8312a'), col(new THREE.BoxGeometry(0.66, 0.05, 0.46).translate(0, 0.33, 0), '#8a1f1a'));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = -0.2 + i * 0.2, z = -0.1 + j * 0.2;
      P.push(col(new THREE.CylinderGeometry(0.05, 0.055, 0.28, 8).translate(x, 0.5, z), '#1f6b3a'), col(new THREE.CylinderGeometry(0.02, 0.05, 0.1, 8).translate(x, 0.69, z), '#1f6b3a'), col(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8).translate(x, 0.76, z), '#e0b84a'));
    }
  } else if (shape === 'pcrate') {   // Dal polacco: a white crate with a red rim (the Polish colours) of brown bottles with gold caps
    P.push(col(new THREE.BoxGeometry(0.62, 0.32, 0.42).translate(0, 0.16, 0), '#ece8e0'), col(new THREE.BoxGeometry(0.66, 0.06, 0.46).translate(0, 0.33, 0), '#c8202e'));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = -0.2 + i * 0.2, z = -0.1 + j * 0.2;
      P.push(col(new THREE.CylinderGeometry(0.05, 0.055, 0.28, 8).translate(x, 0.5, z), '#6a3a14'), col(new THREE.CylinderGeometry(0.02, 0.05, 0.1, 8).translate(x, 0.69, z), '#6a3a14'), col(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8).translate(x, 0.76, z), '#e0b84a'));
    }
  } else if (shape === 'beer') {   // Drunks: a black six-pack carrier with a yellow band (the colours of its sign) of brown bottles with yellow labels
    P.push(col(new THREE.BoxGeometry(0.5, 0.22, 0.34).translate(0, 0.11, 0), '#1a1a1c'), col(new THREE.BoxGeometry(0.52, 0.05, 0.36).translate(0, 0.2, 0), '#e8c21e'), col(new THREE.BoxGeometry(0.06, 0.3, 0.3).translate(0, 0.37, 0), '#1a1a1c'));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = -0.16 + i * 0.16, z = -0.08 + j * 0.16;
      P.push(col(new THREE.CylinderGeometry(0.05, 0.055, 0.3, 8).translate(x, 0.37, z), '#5a2e10'), col(new THREE.CylinderGeometry(0.056, 0.056, 0.1, 8).translate(x, 0.34, z), '#f0c828'), col(new THREE.CylinderGeometry(0.02, 0.05, 0.1, 8).translate(x, 0.57, z), '#5a2e10'));
    }
  } else if (shape === 'bottle') {   // three amber bottles with black labels in a cardboard case
    P.push(col(new THREE.BoxGeometry(0.6, 0.25, 0.3).translate(0, 0.12, 0), '#a9803f'));
    for (let i = 0; i < 3; i++) { const x = -0.18 + i * 0.18; P.push(col(new THREE.CylinderGeometry(0.06, 0.065, 0.34, 8).translate(x, 0.42, 0), '#9a5a14'), col(new THREE.CylinderGeometry(0.025, 0.06, 0.12, 8).translate(x, 0.65, 0), '#9a5a14'), col(new THREE.BoxGeometry(0.13, 0.14, 0.135).translate(x, 0.4, 0), '#161212'), col(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8).translate(x, 0.73, 0), '#d8b848')); }
  } else if (shape === 'flask') {   // a straw-bound wine flask with red wine
    P.push(col(new THREE.SphereGeometry(0.28, 12, 10).scale(1, 1.1, 1).translate(0, 0.32, 0), '#7a1822'), col(new THREE.CylinderGeometry(0.06, 0.1, 0.3, 8).translate(0, 0.74, 0), '#7a1822'), col(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 8).translate(0, 0.92, 0), '#d8b848'),
      col(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 12).translate(0, 0.12, 0), '#c8a45a'), col(new THREE.TorusGeometry(0.29, 0.025, 6, 14).rotateX(Math.PI / 2).translate(0, 0.3, 0), '#8a6a30'));
  } else if (shape === 'vinyl') {   // a record leaning out of its sleeve
    P.push(col(new THREE.BoxGeometry(0.66, 0.66, 0.03).translate(0, 0.4, 0), '#2a2a30'), col(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 20).rotateX(Math.PI / 2).translate(0.12, 0.46, 0.02), '#0c0c0e'), col(new THREE.CylinderGeometry(0.1, 0.1, 0.022, 14).rotateX(Math.PI / 2).translate(0.12, 0.46, 0.022), '#d94abf'));
  } else if (shape === 'keg') {   // a steel beer keg with two bands
    P.push(col(new THREE.CylinderGeometry(0.27, 0.27, 0.62, 14).translate(0, 0.31, 0), '#aeb4ba'), col(new THREE.TorusGeometry(0.27, 0.03, 6, 16).rotateX(Math.PI / 2).translate(0, 0.08, 0), '#6c7278'), col(new THREE.TorusGeometry(0.27, 0.03, 6, 16).rotateX(Math.PI / 2).translate(0, 0.54, 0), '#6c7278'), col(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8).translate(0, 0.65, 0), '#2a2a2e'));
  } else if (shape === 'guitar') {   // an electric guitar leaning up, body and neck
    P.push(col(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 14).scale(1, 1, 1.25).rotateX(Math.PI / 2).translate(0, 0.3, 0), '#c8312a'), col(new THREE.CylinderGeometry(0.15, 0.15, 0.085, 12).rotateX(Math.PI / 2).translate(0, 0.52, 0), '#c8312a'), col(new THREE.BoxGeometry(0.07, 0.6, 0.05).translate(0, 0.9, 0), '#7a4a22'), col(new THREE.BoxGeometry(0.1, 0.14, 0.05).translate(0, 1.26, 0), '#2a2a2e'), col(new THREE.BoxGeometry(0.12, 0.04, 0.1).translate(0, 0.32, 0.03), '#d8d4c8'));
  } else if (shape === 'mug') {   // a glass beer mug with a foam head and a handle
    P.push(col(new THREE.CylinderGeometry(0.17, 0.15, 0.4, 12).translate(0, 0.2, 0), '#e8a82a'), col(new THREE.CylinderGeometry(0.175, 0.175, 0.1, 12).translate(0, 0.45, 0), '#f6f2e4'), col(new THREE.TorusGeometry(0.1, 0.03, 6, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.17, 0.22, 0), '#d8dce0'));
  } else if (shape === 'barrel') {   // half-barrel of a table: wood staves, iron hoops
    P.push(col(new THREE.CylinderGeometry(0.34, 0.3, 0.7, 14).translate(0, 0.35, 0), '#8a5e30'), col(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 14).translate(0, 0.72, 0), '#b88a50'), col(new THREE.TorusGeometry(0.32, 0.025, 6, 14).rotateX(Math.PI / 2).translate(0, 0.14, 0), '#3a3a3e'), col(new THREE.TorusGeometry(0.325, 0.025, 6, 14).rotateX(Math.PI / 2).translate(0, 0.56, 0), '#3a3a3e'));
  } else P.push(col(new THREE.SphereGeometry(0.4, 10, 8).translate(0, 0.5, 0), '#e0b84a'));
  const g = mergeGeometries(P); g.translate(0, 0.62, 0); const k = shape === 'vinyl' ? 2.1 : shape === 'guitar' ? 1.2 : 1.5; g.scale(k, k, k); return g;
}

export function createHuntItems(X, color) {
  const { car, groundAt, scene } = X;
  const beamGeo = new THREE.CylinderGeometry(0.3, 0.5, 60, 8, 1, true).translate(0, 30, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  const itemMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const home = X.makeBeacon('#6bbf59', handoffRadius);
  home.beam.scale.set(0.35, 1, 0.35);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), position = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), scale = new THREE.Vector3(1, 1, 1);

  function spawn(state, geometry, coordinates, capacity, countByPlacements = false) {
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

  function collect(state, onPickup, vehicle) {
    for (const it of state.items) {
      if (it.got || !((it.x - car.x) ** 2 + (it.z - car.z) ** 2 < pickupDistanceSquared)) continue;
      it.got = true;
      state.got++;
      if (state.huntGot !== undefined) state.huntGot++;
      if (it.marker) { X.dropMarker(it.marker); it.marker = null; }
      onPickup();
      for (let k = 0; k < 3; k++) vehicle.puff(it.x + (Math.random() - 0.5), it.y + 0.8, it.z + (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.5);
    }
  }

  function nearest(items, fallback) {
    let best = fallback, distance = 1e12;
    for (const it of items) if (!it.got) {
      const d = (it.x - car.x) ** 2 + (it.z - car.z) ** 2;
      if (d < distance) { distance = d; best = it; }
    }
    return best;
  }

  function dispose({ mesh, beams, items }) {
    for (const it of items ?? []) if (it.marker) X.dropMarker(it.marker);
    if (mesh) { scene.remove(mesh, beams); mesh.geometry.dispose(); mesh.dispose?.(); beams.dispose?.(); }
  }

  return { spawn, updateMatrices, collect, nearest, dispose, home };
}

function createReturnHunt(X, isPub) {
  const { car, vehicle, T, hud, eur, speed, say, groundAt } = X;
  const pickups = createHuntItems(X, isPub ? '#ffb02e' : '#ffd24a');
  const { home } = pickups;
  let e = null;
  const iname = it => T(it.it, it.en);
  const tookItem = () => hud.toast('+1', iname(e.item) + ' ' + e.got + '/' + e.total);

  function callerHead() {
    if (!isPub) {
      const { x, z } = e.slot.kerb;
      return { x, y: groundAt(x, z) + 2, z };
    }
    const { caller, door, n } = e.venue;
    const p = caller ? X.pedestrians.info(caller) : null;
    return p ? { x: p.x, y: p.y + 1.95, z: p.z } : { x: door.x + n.x * 1.7, y: groundAt(door.x, door.z) + 2.2, z: door.z + n.z * 1.7 };
  }

  function start(subject) {
    if (isPub) {
      const { def, route } = subject, E = def.errand, item = pubPlaces.ITEMS[E.item];
      const time = Math.max(pub.minSeconds, Math.min(pub.maxSeconds, Math.round(route.tourLen / pub.tourSpeed + pub.extraSeconds)));
      e = { venue: subject, E, item, phase: 'hunt', got: 0, items: [], total: route.items.length / 2, t: 0, thanks: 0, pay: 0, time, left: time };
      pickups.spawn(e, pubGeometry(item.shape), route.items, e.total);
    } else {
      const item = X.ITEMS[subject.item], H = X.HUNT[subject.pid];
      e = { slot: subject, P: subject.food, item, phase: 'hunt', left: food.seconds, items: [], got: 0, huntGot: 0, cap: food.count, t: 0, thanks: 0, restT: 0 };
      pickups.spawn(e, FOOD_ART[subject.item] ? FOOD_ART[subject.item]() : foodGeometry(item.shape, item.c[0], item.c[1]), H.hunt, food.count, true);
      e.total = e.items.length;
    }
    X.calls.hideBeacon(); X.setPhase('hunt'); X.seek(e.items);
    if (isPub) {
      hud.toast(T(e.E.start[0], e.E.start[1]), subject.def.name);
      say(pick(e.E.call), callerHead, 0);
    } else hud.toast(T('Attruova ' + e.item.it + '!', 'Find the ' + e.item.en + '!'), subject.name);
  }

  function startReturn(slot, who) {
    e.phase = 'return'; X.setPhase('return'); X.seek(null);
    if (!isPub) X.guide.off();
    for (const it of e.items) if (!it.got && it.marker) { X.dropMarker(it.marker); it.marker = null; }
    for (const it of e.items) it.got = true;
    pickups.updateMatrices(e);
    if (e.got === 0) {
      say(isPub ? pick(e.E.none) : pick(FOOD.none)[0], callerHead, 0);
      finish(false);
      return;
    }
    X.guide.to(slot.x, slot.z);
    home.set(slot.x, slot.z); home.show(true); e.homeMarker = X.addMarker(slot.x, slot.z, '#6bbf59', 8, 'target');
    const verb = isPub ? (e.item.art === 'le' ? 'Riportale da ' : 'Riportali da ') : 'Puaittali a ';
    hud.toast(T(verb + who, 'Take them back to ' + who), e.got + ' ' + iname(e.item));
  }

  function finish(ok) {
    e.phase = 'done'; e.thanks = 5.5; X.setPhase('done'); X.guide.off();
    home.show(false); X.dropMarker(e.homeMarker); e.homeMarker = null;
    if (!ok) { hud.result(`<h3>${T('Nianti ri puaittari', 'Nothing to bring back')}</h3>`, 3); e.pay = 0; return; }
    const rate = isPub ? e.E.pay : food.payPerItem, allItemsBonus = isPub ? e.E.bonus : food.allItemsBonus;
    const base = Math.round(e.got * rate * PAY_X * 2) / 2, bonus = e.got >= e.total ? allItemsBonus * PAY_X : 0;
    const total = base + bonus; e.pay = total;
    X.addFare(total, 'food');
    say(isPub ? pick(e.E.thanks) : pick(FOOD.thanks)[0], callerHead, 0.6);
    if (isPub) X.pubs?.cheer(e.venue);
    hud.result(`<h3>${esc(isPub ? e.venue.def.name : e.slot.name)}</h3>
      <div class="row"><span>${isPub ? T('Puaittati narrè', 'Brought back') : T('Attruvati', 'Found')} ${iname(e.item)}</span><span>${e.got} / ${e.total}</span></div>
      <div class="row"><span>${T('Paga', 'Pay')}</span><span>${eur(base)}</span></div>
      ${bonus ? `<div class="row"><span>${T('Tutti quanti!', 'All of them!')}</span><span>+ ${eur(bonus)}</span></div>` : ''}
      <div class="row tot"><span>${T('Totale', 'Total')}</span><span>${eur(total)}</span></div>`, 4.2);
    hud.burst();
  }

  function update(dt) {
    if (!e) return;
    e.t += dt;
    if (e.phase !== 'done') {
      if (!isPub) speed();
      pickups.collect(e, tookItem, vehicle); pickups.updateMatrices(e);
    }
    const slot = isPub ? e.venue.slot : e.slot, who = isPub ? e.venue.def.name : slot.who;
    if (e.phase === 'hunt') {
      e.left -= dt;
      const complete = isPub ? e.got >= e.total : e.huntGot >= food.count && !e.items.some(item => !item.got);
      if (e.left <= 0 || complete) { startReturn(slot, who); return; }
      const target = X.seekAt() || pickups.nearest(e.items, isPub ? slot : { x: slot.x, z: slot.z });
      X.aim(target.x, target.z, true);
      const remaining = Math.max(0, e.left), limit = isPub ? e.time : food.seconds, count = isPub ? e.total : food.count;
      const time = Math.floor(remaining / 60) + ':' + String(Math.floor(remaining % 60)).padStart(2, '0');
      hud.set({ label: T('Attruova ' + e.item.it, 'Find the ' + e.item.en), title: iname(e.item) + '  ' + e.got + ' / ' + count,
        sub: isPub ? who : slot.name, time, low: remaining < 15, frac: e.left / limit, target });
    } else if (e.phase === 'return') {
      X.aim(slot.x, slot.z, true);
      hud.set({ label: T('Puaittali narrè', 'Take them back'), title: who, sub: e.got + ' ' + iname(e.item), time: '', frac: null, target: slot });
      if (Math.hypot(car.x - slot.x, car.z - slot.z) < home.R && speed() < handoffSpeed) finish(true);
    } else {
      X.aim(0, 0, false);
      hud.set({ label: T('Grazzi!', 'Thank you!'), title: who, sub: '', time: '', frac: null, target: null });
      if ((e.thanks -= dt) <= 0) X.endEvent(e.pay > 0);
    }
  }

  function stop() {
    if (!e) return;
    pickups.dispose(e);
    home.show(false); if (e.homeMarker) X.dropMarker(e.homeMarker);
    if (!isPub) X.guide.off();
    e = null;
  }

  const methods = { start, update, stop, active: () => !!e };
  return isPub ? { ...methods, get state() { return e; } }
    : { ...methods, get got() { return e ? e.got : 0; }, get items() { return e ? e.items : []; }, get state() { return e; } };
}

export const createFood = X => createReturnHunt(X, false);
export const createErrand = X => createReturnHunt(X, true);
