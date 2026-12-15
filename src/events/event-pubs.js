// The pub errand, a night event: the pub has lost its stock ("Mi hanno rubato le casse di Moretti!"). A timed hunt for the lost crates spread over the
// streets around it (positions baked into src/streetlife/pub-routes.js by assets/missions/snap-pubs.mjs), then bring them back to the door. Each venue has its own
// item, caller lines and pay (src/streetlife/pub-places.js). Offered by src/streetlife/pubs.js (a caller outside the door, only in the venue's hours); the guide arrow, the
// minimap markers, the card and the toasts are the ones of the other events (src/events/missions.js X, src/events/event-hud.js).
// createErrand(X) -> { start(venue), update(dt), stop(), active() }
import * as THREE from 'three';
import { PAY_X } from '../progress/economy.js';
import { pickupPrint } from './pub-print.js';
import { itemGeo } from './pub-pickups.js';
import { ITEMS } from '../streetlife/pub-places.js';
import { esc } from '../core/esc.js';

const R_PICK2 = 3.6 * 3.6;
const pick = a => a[(Math.random() * a.length) | 0];

export function createErrand(X) {
  const { scene, car, vehicle, T, hud, eur, speed, say, groundAt } = X;
  const iname = it => T(it.it, it.en);   // the name of the item in the language shown (the card's label already says it that way)
  let e = null;
  const beamGeo = new THREE.CylinderGeometry(0.3, 0.5, 60, 8, 1, true).translate(0, 30, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  let art;   // one lazily painted canvas, shared between errands
  const homeBeacon = X.makeBeacon('#6bbf59', 8); homeBeacon.beam.scale.set(0.35, 1, 0.35);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

  const lineOf = l => (Array.isArray(l) ? (X.lang() === 'en' && l[1] ? l[1] : l[0]) : l);
  const T2 = a => T(a[0], a[1]);
  const headOf = () => { const p = e.venue.caller ? X.pedestrians.info(e.venue.caller) : null; return p ? { x: p.x, y: p.y + 1.95, z: p.z } : { x: e.venue.door.x + e.venue.n.x * 1.7, y: groundAt(e.venue.door.x, e.venue.door.z) + 2.2, z: e.venue.door.z + e.venue.n.z * 1.7 }; };

  function setItems() {
    // Keep the route in guide order. Compact only the two render buffers.
    // The beams are stationary until an item disappears.
    const count = e.total - e.got;
    const beamsChanged = e.beams.count !== count;
    e.mesh.count = e.beams.count = count;
    e.mesh.visible = e.beams.visible = count > 0;
    if (!count) return;
    const now = X.now();
    let index = 0;
    for (const it of e.items) {
      if (it.got) continue;
      const t = now + it.ph, y = it.y + Math.sin(t * 2.4) * 0.14;
      _q.setFromAxisAngle(_up, t * 1.6); _p.set(it.x, y, it.z); _m.compose(_p, _q, _s); e.mesh.setMatrixAt(index, _m);
      if (beamsChanged) {
        _m.makeTranslation(it.x, it.y - .6, it.z);
        e.beams.setMatrixAt(index, _m);
      }
      index++;
    }
    e.mesh.instanceMatrix.needsUpdate = true;
    if (beamsChanged) e.beams.instanceMatrix.needsUpdate = true;
  }
  function nearestLeft() {
    let b = null, bd = 1e12;
    for (const it of e.items) if (!it.got) { const d = (it.x - car.x) ** 2 + (it.z - car.z) ** 2; if (d < bd) { bd = d; b = it; } }
    return b || e.venue.slot;
  }

  function start(venue) {
    const E = venue.def.errand, item = ITEMS[E.item], I = venue.route.items;
    e = { venue, E, item, phase: 'hunt', got: 0, items: [], total: I.length / 2, t: 0, thanks: 0, pay: 0 };
    e.time = Math.max(90, Math.min(200, Math.round(venue.route.tourLen / 8.5 + 25))); e.left = e.time;
    art ||= pickupPrint(); art.set(item.shape);
    e.mesh = new THREE.InstancedMesh(itemGeo(item.shape), art.material, e.total); e.beams = new THREE.InstancedMesh(beamGeo, beamMat, e.total);
    e.mesh.frustumCulled = e.beams.frustumCulled = false; e.beams.renderOrder = 5;
    e.mesh.count = e.beams.count = 0;   // no frame of unplaced items at the origin
    scene.add(e.mesh, e.beams);
    for (let k = 0; k + 1 < I.length; k += 2) e.items.push({ x: I[k], z: I[k + 1], y: groundAt(I[k], I[k + 1]), ph: Math.random() * 6, got: false, marker: X.addMarker(I[k], I[k + 1], '#ffb02e', 5, 'diamond') });
    X.calls.hideBeacon();
    X.setPhase('hunt'); X.seek(e.items);   // the way to the nearest one, on the road and on the map (src/events/missions.js seek)
    hud.toast(T2(E.start), venue.def.name);
    say(pick(E.call), headOf, 0);
  }

  function startReturn() {
    e.phase = 'return'; X.setPhase('return'); X.seek(null);
    for (const it of e.items) if (!it.got && it.marker) { X.dropMarker(it.marker); it.marker = null; }
    for (const it of e.items) it.got = true;                      // what is left on the road is gone
    e.mesh.count = e.beams.count = 0;
    e.mesh.visible = e.beams.visible = false;
    const v = e.venue;
    if (e.got === 0) { say(pick(e.E.none), headOf, 0); finish(false); return; }
    X.guide.to(v.slot.x, v.slot.z);   // the way back to the pub, worked out from where the car is
    homeBeacon.set(v.slot.x, v.slot.z); homeBeacon.show(true); e.homeMarker = X.addMarker(v.slot.x, v.slot.z, '#6bbf59', 8, 'target');
    hud.toast(T((e.item.art === 'le' ? 'Riportale da ' : 'Riportali da ') + v.def.name, 'Take them back to ' + v.def.name), e.got + ' ' + iname(e.item));
  }

  function finish(ok) {
    e.phase = 'done'; e.thanks = 5.5; X.setPhase('done'); X.guide.off();
    homeBeacon.show(false); X.dropMarker(e.homeMarker); e.homeMarker = null;
    if (!ok) { hud.result(`<h3>${T('Nianti ri puaittari', 'Nothing to bring back')}</h3>`, 3); e.pay = 0; return; }
    const base = Math.round(e.got * e.E.pay * PAY_X * 2) / 2, bonus = e.got >= e.total ? e.E.bonus * PAY_X : 0, total = base + bonus; e.pay = total;
    X.addFare(total, 'food');   // 'food' (not a fare): the pay counts in the wallet but not in the ride count
    say(pick(e.E.thanks), headOf, 0.6);
    X.pubs?.cheer(e.venue);
    hud.result(`<h3>${esc(e.venue.def.name)}</h3>
      <div class="row"><span>${T('Puaittati narrè', 'Brought back')} ${iname(e.item)}</span><span>${e.got} / ${e.total}</span></div>
      <div class="row"><span>${T('Paga', 'Pay')}</span><span>${eur(base)}</span></div>
      ${bonus ? `<div class="row"><span>${T('Tutti quanti!', 'All of them!')}</span><span>+ ${eur(bonus)}</span></div>` : ''}
      <div class="row tot"><span>${T('Totale', 'Total')}</span><span>${eur(total)}</span></div>`, 4.2);
    hud.burst();
  }

  function collect() {
    for (const it of e.items) {
      if (it.got) continue;
      const dx = it.x - car.x, dz = it.z - car.z;
      if (dx * dx + dz * dz < R_PICK2) {
        it.got = true; e.got++;
        if (it.marker) { X.dropMarker(it.marker); it.marker = null; }
        hud.toast('+1', iname(e.item) + ' ' + e.got + '/' + e.total);
        for (let k = 0; k < 3; k++) vehicle.puff(it.x + (Math.random() - 0.5), it.y + 0.8, it.z + (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.5);
      }
    }
  }

  function update(dt) {
    if (!e) return;
    e.t += dt;
    if (e.phase === 'hunt') { collect(); setItems(); }
    const v = e.venue;
    if (e.phase === 'hunt') {
      e.left -= dt;
      if (e.left <= 0 || e.got >= e.total) startReturn();
      else {
        const nl = X.seekAt() || nearestLeft(); X.aim(nl.x, nl.z, true);
        const m = Math.max(0, e.left);
        hud.set({ label: T('Attruova ' + e.item.it, 'Find the ' + e.item.en), title: iname(e.item) + '  ' + e.got + ' / ' + e.total, sub: v.def.name, time: Math.floor(m / 60) + ':' + String(Math.floor(m % 60)).padStart(2, '0'), low: m < 15, frac: e.left / e.time, target: nl });
      }
    } else if (e.phase === 'return') {
      X.aim(v.slot.x, v.slot.z, true);
      hud.set({ label: T('Puàittali narrè', 'Take them back'), title: v.def.name, sub: e.got + ' ' + iname(e.item), time: '', frac: null, target: v.slot });
      if (Math.hypot(car.x - v.slot.x, car.z - v.slot.z) < homeBeacon.R && speed() < 6) finish(true);
    } else {
      X.aim(0, 0, false);
      hud.set({ label: T('Grazzi!', 'Thank you!'), title: v.def.name, sub: '', time: '', frac: null, target: null });
      if ((e.thanks -= dt) <= 0) X.endEvent(e.pay > 0);
    }
  }
  function stop() {
    if (!e) return;
    for (const it of e.items) if (it.marker) X.dropMarker(it.marker);
    scene.remove(e.mesh, e.beams); e.mesh.geometry.dispose(); e.mesh.dispose?.(); e.beams.dispose?.();
    homeBeacon.show(false); if (e.homeMarker) X.dropMarker(e.homeMarker);
    e = null;
  }
  return { start, update, stop, active: () => !!e, get state() { return e; } };
}
