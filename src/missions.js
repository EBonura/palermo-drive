// Free roam: the objectives of the world, plus the stigghiulari (grill vendors with smoke plumes and nitro refills), the pollanche vendors on
// Monte Pellegrino and the night gags of src/missions-night.js. Owned by the missions work.
//
// There are no modes any more. Events start when people call the lapa: a character waves and shouts from the kerb (src/event-calls.js); stop next
// to them to accept. Every event place is a slot built from assets/missions/event-places.json (lat/lon, owner-editable) and assets/missions/event-routes.json (baked by
// assets/missions/snap-places.mjs: road points, taxi routes, hunt items, race tracks).
//   fares (src/event-fares.js)  tourists in the centro, regular taxi rides, "a pulle" (Viale Diana, the old A Favorita), urgent long runs; timer + tip
//   food (src/event-hunts.js)   "Benny ha perso le sue pizzette": hunt the items close by, bring them back; one event type for many places
//   races (src/races.js)        sprint and lap races with a grid start, plus the night Corse clandestine
// The overlay is src/event-hud.js (top centre). Screen changes go through src/transition.js.
//
// createMissions(env) -> { mode ('free'), setMode() (no-op, kept for compatibility), update(dt), stop(), events(), progress(), busy() }
//   events() -> [{ id, kind: 'fare'|'urgent'|'food'|'race', name, title?, x, z, night? }]  (x, z: a road point next to the caller; the start map pins them; name is the place, title (the clienti) the mission's own name)
//   progress() -> { food: { done, total }, races: { won, total }, fares }   (localStorage 'palermoDrive.events.v1')
//   busy() -> true while an event runs
//   status(id) -> { done, tried, best }, ready(id) -> [x, z, th] (the caller is there at once and accepts without a drive-off first): used by the Missioni screen (src/ui.js); the done events are also kept in prog.done
//   stand(id) -> [x, z, th]: the same spot, the caller there, but nothing starts: the big map (src/ui.js) asks first, ready(id) is the yes. arrive(): any other jump from the map, a caller next to it does not accept either
//   env: { scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D, shout, game, vehicle, pedestrians, traffic, mapMarkers, mapRoute, world, placeAt, proj }
// Test links: ?event=food:benny | fare:qc | urgent:u-stadio | race:olimpo | penna:massimo puts the lapa at that event (add &auto to accept at once; race:corse forces night).
// Speech uses env.shout (src/shouts.js). Lines live in assets/missions/lines.json (review copy: lines.md).
import { createFoodVendorBuilder, createVendorStopUpdater } from './food-vendors.js';
import { randomBetween, randomChoice } from './rng.js';
import { clamp, distanceToSegment } from './math.js';
import { lifeFor } from './shouts.js';
import * as THREE from 'three';
import { SHARE } from './mat-share.js';
import { hooks } from './core.js';
import { createNightLife } from './missions-night.js';
import { createEventHud } from './event-hud.js';
import { createCalls, JOBS, createMissionSlot } from './event-calls.js';
import { createDirector } from './mission-director.js';
import { createCallCard } from './call-card.js';
import { createFares } from './event-fares.js';
import { createFood } from './event-hunts.js';
import { createRaces } from './races.js';
import { createPubs } from './pubs.js';
import { createFriendStops } from './friend-stops.js';
import { createWanderer } from './wanderer.js';
import { createRave } from './rave.js';
import { createRaveEvents } from './event-rave.js';
import { createHornsEvents } from './event-horns.js';
import { createDiscarica } from './discarica.js';
import { createDumpEvents, DUMP_TITLE } from './event-dump.js';
import { createPennaEvents, PENNA_TITLE, PENNA_COOL } from './event-penna.js';
import { createAchievements } from './achievements.js';
import eventRoutes from '../assets/missions/event-routes.json' with { type: 'json' };
import { createGuide, GUIDE } from './route-guide.js';
import { transition } from './transition.js';
import { disposeOwnedMeshTree, requestMissionWorldPosition, runMissionCleanup } from './mission-engine.js';
import { sfx } from './sfx.js';
import missionLinesData from '../assets/missions/lines.json' with { type: 'json' };
import eventPlacesData from '../assets/missions/event-places.json' with { type: 'json' };

const { SNAP, ROUTES, HUNT, TRACKS } = eventRoutes;

const { DRIVER, VENDOR, VENDOR_SERVE, DESTS, VENDORS, STIGGHIOLA_FAR, POLLANCHE, GRANITA, FAVORITA } = missionLinesData;
const { ITEMS, FOOD_PLACES, HUNT_PLACES: huntPlaces, TAXI_DESTS, FARE_SPOTS, PULLE_DEST, URGENT, RACES, RAVE, HORNS, DUMP, PENNA } = eventPlacesData;
const HUNT_PLACES = new Set(huntPlaces);

// Jobs register independently after the director is available.
// Offer order follows this list after the three built-in call types; the modules can finish loading in any order.
const jobModules = {
  hit: () => import('./job-hit.js'),         // hit so many people
  quiet: () => import('./job-quiet.js'),       // the quiet job, by night in the worst quarters
  delivery: () => import('./job-delivery.js'),    // Tekkamancia deliveries
  roadworks: () => import('./job-roadworks.js'),   // streets closed for works
  pedalo: () => import('./job-pedalo.js'),      // the pedalò of Mondello
  festino: () => import('./job-festino.js'),     // the Festino di Santa Rosalia
  wanderer: () => import('./job-wanderer.js'),    // the Sicilian Wanderer: a drive for his video, and back to do it again
};

const TAU = Math.PI * 2;
const eur = v => (v < 0 ? '−€ ' : '€ ') + Math.abs(v).toFixed(2).replace('.', ',');   // below zero (a wallet in debt, src/event-penna.js): a minus sign in front
const PROG_KEY = 'palermoDrive.events.v1';

export function createMissions(env) {
  const api = { mode: 'free', setMode() {}, update() {}, stop() {}, dispose() {}, events: () => [], progress: () => ({ food: { done: 0, total: 0 }, races: { won: 0, total: 0 }, fares: 0 }), busy: () => false };
  try { return build(env); } catch (e) { console.error('[missions] disabled:', e); return api; }
}

function build(env) {
  const { scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D, game, vehicle, pedestrians, traffic, mapMarkers, shout } = env;
  const mapRoute = env.mapRoute || [];
  pedestrians.bindGame?.(game);   // the crowd reads game.time (day/night) from here
  const params = new URLSearchParams(location.search);
  const DRIVABLE = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian']);
  const groundAt = (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0);
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'it');
  const T = (it, en) => (lang() === 'en' ? en : it);
  const now = () => performance.now() / 1000;
  const isNight = () => !!(pedestrians.night && pedestrians.night().night);   // day/night via the pedestrians module (game.time), daytime if unknown


  // ------------------------------------------------------------------------------------ places
  const segs = [];
  for (const r of D.roads) {
    if (!DRIVABLE.has(r.k)) continue;
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) segs.push([p[i], p[i + 1], p[i + 2], p[i + 3], r.w || 6, r.k]);
  }
  // nearest point on a drivable centreline: { x, z, dx, dz (unit direction), w, d }
  function snapRoad(x, z) {
    let best = null, bd = Infinity;
    for (const s of segs) {
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
      const t = l2 ? clamp(((x - s[0]) * dx + (z - s[1]) * dz) / l2, 0, 1) : 0;
      const qx = s[0] + dx * t, qz = s[1] + dz * t, d = Math.hypot(x - qx, z - qz) + (s[5] === 'pedestrian' ? 4 : 0);
      if (d < bd) { bd = d; const l = Math.sqrt(l2) || 1; best = { x: qx, z: qz, dx: dx / l, dz: dz / l, w: s[4], d }; }
    }
    return best || { x, z, dx: 0, dz: 1, w: 6, d: 0 };
  }
  const wallDist = (x, z) => {
    let m = 3;
    walls2d.query(x - 3, z - 3, x + 3, z + 3, s => { const [qx, qz] = closestOnSeg(x, z, s); m = Math.min(m, Math.hypot(x - qx, z - qz)); });
    return m;
  };
  // a spot beside the road, on the side that is pavement (or at least not against a wall)
  function sideSpot(sn, off) {
    let best = null, bs = -Infinity;
    for (const s of [1, -1]) {
      const x = sn.x - sn.dz * s * off, z = sn.z + sn.dx * s * off;
      const sc = (raisedMask(x, z) ? 1.5 : 0) + Math.min(wallDist(x, z), 1.6);
      if (sc > bs) { bs = sc; best = { x, z, s, sc }; }
    }
    return best;
  }
  const place = (o, extra) => {
    const [vx, vz] = env.proj(o.lat, o.lon), sn = snapRoad(vx, vz);
    return { ...o, ...extra, vx, vz, x: sn.x, z: sn.z, road: sn };
  };

  // ------------------------------------------------------------------------------------ the event overlay (src/event-hud.js)
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const hud = createEventHud({ camera, car, groundY, signal });
  let hudUsed = false;
  const hudSetRaw = hud.set; hud.set = o => { hudUsed = true; hudSetRaw(o); };   // a module that wants the card calls set() every frame, otherwise it is hidden
  const toast = hud.toast, burst = hud.burst;

  // ------------------------------------------------------------------------------------ speech (env.shout)
  const talkQ = []; let talkClock = 0, lastTalk = -9, talkWait = 2.2;
  // lines: array of strings or [text, gloss]; pos(): { x, y, z } anchor, delay in seconds
  function say(line, pos, delay = 0, ttl = 5) {   // ttl: seconds a line may wait for its turn before it is dropped (what a passenger asks for waits longer: it is the one thing they must say)
    if (!shout || !line) return;
    talkQ.push({ at: talkClock + delay, text: Array.isArray(line) ? (lang() === 'en' && line[1] ? line[1] : line[0]) : line, pos, ttl });   // [text, gloss]: the gloss in English, when there is one (a tourist's line has none: tourists do not speak Palermitan)
  }
  // a fare (phases board / ride / drop, src/event-fares.js) puts the balloons in focus: only the passenger (seatPos) speaks, one line at a time
  const fareTalk = () => !!S.ev && (S.phase === 'board' || S.phase === 'ride' || S.phase === 'drop');
  function updateTalk(dt) {
    talkClock += dt;
    const focus = fareTalk(); shout?.focus?.(focus);
    if (!talkQ.length || talkClock - lastTalk < (focus ? talkWait : 0.55)) return;
    const i = talkQ.findIndex(q => q.at <= talkClock);
    if (i < 0) return;
    const q = talkQ.splice(i, 1)[0];
    if (talkClock - q.at > q.ttl) return;
    if (focus && q.pos !== seatPos) return;
    const p = q.pos();
    shout(p.x, p.y, p.z, q.text, q.pos, focus ? { pax: true } : undefined);   // the balloon stays with whoever speaks
    lastTalk = talkClock; talkWait = lifeFor(q.text);   // the passenger's next line waits until this one has been read

  }
  const driverPos = () => ({ x: car.x, y: groundY(car.x, car.z) + car.lift - 0.3, z: car.z });
  const seatPos = () => ({ x: car.x, y: groundY(car.x, car.z) + car.lift - 0.1, z: car.z });

  // ------------------------------------------------------------------------------------ beacons: ground ring + light beam
  const RING_V = `attribute vec2 aP; varying vec2 vP; void main() { vP = aP; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const RING_F = `uniform float uTime; uniform vec3 uCol; uniform float uAlpha; varying vec2 vP;
    void main() {
      float r = length(vP);
      float rim = smoothstep(0.84, 0.9, r) * (1.0 - smoothstep(0.985, 1.0, r));
      float halo = exp(-max(r - 1.0, 0.0) * 9.0) * step(1.0, r);
      float inner = 1.0 - smoothstep(0.0, 0.86, r);
      float wave = 0.5 + 0.5 * sin(uTime * 3.2 - r * 7.0);
      float rip = smoothstep(0.045, 0.0, abs(r - (0.2 + 0.7 * fract(uTime * 0.55)))) * 0.55 * (1.0 - fract(uTime * 0.55));
      float a = rim * 0.95 + halo * (0.45 + 0.25 * wave) + inner * (0.14 + 0.10 * wave) + rip;
      vec3 c = mix(uCol, vec3(1.0), clamp(rim * 0.55 + halo * 0.25 + rip, 0.0, 1.0));
      gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uAlpha);
      #include <colorspace_fragment>
    }`;
  const BEAM_V = `varying float vH; void main() { vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const BEAM_F = `uniform float uTime; uniform vec3 uCol; uniform float uAlpha; varying float vH;
    void main() {
      float a = smoothstep(0.0, 0.12, vH) * pow(1.0 - vH, 1.2) * 0.55 * (0.8 + 0.2 * sin(uTime * 2.0 + vH * 9.0));
      gl_FragColor = vec4(uCol, a * uAlpha);
      #include <colorspace_fragment>
    }`;
  const beacons = new Set();
  function makeBeacon(col, R, opt = {}) {
    const group = new THREE.Group(); group.visible = false; scene.add(group);
    const seg = 44, fr = [0, 0.35, 0.7, 0.88, 0.96, 1.0, 1.06, 1.2, 1.4], nv = 1 + (fr.length - 1) * seg;
    const pos = new Float32Array(nv * 3), ap = new Float32Array(nv * 2), idx = [];
    for (let i = 0; i < fr.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU, f = fr[i + 1];
      ap[(1 + i * seg + j) * 2] = Math.cos(a) * f; ap[(1 + i * seg + j) * 2 + 1] = Math.sin(a) * f;
      const j2 = (j + 1) % seg, v0 = i === 0 ? 0 : 1 + (i - 1) * seg, a0 = i === 0 ? 0 : v0 + j, a1 = i === 0 ? 0 : v0 + j2, b0 = 1 + i * seg + j, b1 = 1 + i * seg + j2;
      if (i === 0) idx.push(0, b1, b0); else idx.push(a0, a1, b1, a0, b1, b0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aP', new THREE.BufferAttribute(ap, 2)); geo.setIndex(idx);
    const u = { uTime: { value: 0 }, uCol: { value: new THREE.Color(col) }, uAlpha: { value: 1 } };
    const ring = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: RING_V, fragmentShader: RING_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    ring.frustumCulled = SHARE; ring.renderOrder = 3; group.add(ring);   // the ring's sphere is worked out in set(); it was never culled, so every ring of the city was drawn from anywhere (?mats=off)
    let beam = null;
    if (opt.beam !== false) {
      const H = opt.height || 90, bg = new THREE.CylinderGeometry(1.8, 1.3, H, 20, 1, true); bg.translate(0, H / 2, 0);
      beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({ uniforms: u, vertexShader: BEAM_V, fragmentShader: BEAM_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
      beam.frustumCulled = SHARE; beam.renderOrder = 4; group.add(beam);
    }
    const b = {
      x: 0, z: 0, R, group, u, ring, beam,
      set(x, z) {
        b.x = x; b.z = z;
        const p = geo.attributes.position.array;
        p.set([x, groundAt(x, z) + 0.14, z], 0);
        for (let i = 0; i < fr.length - 1; i++) for (let j = 0; j < seg; j++) {
          const a = (j / seg) * TAU, f = fr[i + 1], px = x + Math.cos(a) * f * R, pz = z + Math.sin(a) * f * R;
          p.set([px, groundAt(px, pz) + 0.14, pz], (1 + i * seg + j) * 3);
        }
        geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
        if (beam) beam.position.set(x, groundAt(x, z), z);
      },
      show(on) { group.visible = on; },
      dispose() {
        if (!beacons.delete(b)) return;
        scene.remove(group);
        disposeOwnedMeshTree(group);
      },
    };
    ring.onBeforeRender = () => { u.uTime.value = now() % 1000; };
    beacons.add(b);
    return b;
  }

  // ------------------------------------------------------------------------------------ guidance
  // The route (a baked polyline from assets/missions/event-routes.json, or one worked out from the car's place, guide.to) is followed and, when the car
  // strays, recalculated by src/route-guide.js. The big arrow over the lapa points GUIDE.AHEAD m ahead along it, so it turns with the streets,
  // and the minimap draws the part still to drive (mapRoute). Without a route the arrow points straight at the target.
  const guide = createGuide({ car, mapRoute, graph: () => traffic && traffic.graph });
  // One guidance for everything there is to reach (the owner, 22 Nov 2026: "le frecce a terra ... usate ovunque dobbiamo raggiungere qualcosa, insieme alla segnalazione sulla mappa,
  // parte dello stesso sistema"). A place is led to by the guide: its route is the line on the minimap, the marks on the road (src/ground-guide.js draws them along mapRoute, as it
  // does in blue for a player we follow) and what the big arrow over the lapa follows. Things to pick up in any order (the items of a hunt) are led to the same way, one at a time:
  // seek(list) takes the list ({ x, z, got } each) and keeps the guide on the nearest one still there, moving on as they are picked up; seek(null) ends it. seekAt() is that one.
  const seeking = { list: null, cur: null, t: 0 };
  function seek(list) { if (!list && seeking.list) guide.off(); seeking.list = list || null; seeking.cur = null; seeking.t = 0; }
  function updateSeek(dt) {
    const L = seeking.list; if (!L) return;
    seeking.t -= dt;
    let cur = seeking.cur && !seeking.cur.got ? seeking.cur : null;
    if (!cur || seeking.t <= 0) {   // the nearest still there; another one has to be clearly nearer to take the lead (two at the same distance do not swap back and forth)
      seeking.t = 0.6; let b = null, bd = Infinity;
      for (let i = 0; i < L.length; i++) { const it = L[i]; if (it.got) continue; const d = Math.hypot(it.x - car.x, it.z - car.z); if (d < bd) { bd = d; b = it; } }
      if (b && cur && b !== cur && bd > 0.75 * Math.hypot(cur.x - car.x, cur.z - car.z)) b = cur;
      cur = b;
    }
    if (cur === seeking.cur) return;
    seeking.cur = cur;
    if (cur) guide.to(cur.x, cur.z); else { seeking.list = null; }   // none left: whoever asked sets the next way (back to the shop) itself
  }
  const aim = { on: false, x: 0, z: 0 };

  // 3D guide arrow hovering over the lapa. It points along the computed route ~32 m ahead (so it turns
  // with the streets), or straight at the target until a route exists. Drawn on top of everything.
  const arrow3d = new THREE.Group();
  {
    const sh = new THREE.Shape();
    sh.moveTo(0, 1.25); sh.lineTo(0.95, 0.05); sh.lineTo(0.38, 0.05); sh.lineTo(0.38, -1.0);
    sh.lineTo(-0.38, -1.0); sh.lineTo(-0.38, 0.05); sh.lineTo(-0.95, 0.05); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 0); // lies flat, tip towards -z after rotateX; flip to +z below
    geo.rotateY(Math.PI);
    // outline (inverted hull) first, pink body on top: with depthTest off, draw order decides
    const mk = (color, scale, side, order) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 }));
      m.scale.setScalar(scale); m.renderOrder = order; return m;
    };
    arrow3d.add(mk('#120a0e', 1.14, THREE.BackSide, 50), mk('#ff4fa3', 1.0, THREE.FrontSide, 51));
    arrow3d.scale.setScalar(0.36);
  }
  arrow3d.visible = false; arrow3d.renderOrder = 50; scene.add(arrow3d);
  let arrowYaw = 0, arrowT = 0;
  const _ad = new THREE.Vector3(), _an = new THREE.Vector3(), _ax = new THREE.Vector3(), _am = new THREE.Matrix4();
  const _arrowTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.42);
  function updateArrow3d(dt, show, tx, tz) {
    arrow3d.visible = show;
    if (!show) return;
    arrowT += dt;
    let ax = tx, az = tz;
    const rp = guide.ahead(GUIDE.AHEAD); if (rp) { ax = rp.x; az = rp.z; }
    const want = Math.atan2(ax - car.x, az - car.z);
    let d = want - arrowYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    arrowYaw += clamp(d * Math.min(1, dt * 6), -dt * 5, dt * 5);   // eased, and never faster than 5 rad/s: a new route turns the arrow round, it does not whip it
    arrow3d.position.set(car.x, groundY(car.x, car.z) + (car.lift || 0) + 3.1 + Math.sin(arrowT * 3) * 0.1, car.z);
    // Face the camera (y axis = towards the eye) and turn the chevron within that plane towards the route
    // heading projected onto it: straight on points up, a left turn points left, behind points down.
    // A flat arrow pointing along the road is foreshortened to a bar from the chase camera; this never is.
    _ad.set(Math.sin(arrowYaw), 0, Math.cos(arrowYaw));
    _an.copy(camera.position).sub(arrow3d.position).normalize();
    _ad.addScaledVector(_an, -_ad.dot(_an));
    if (_ad.lengthSq() < 1e-6) _ad.set(0, 1, 0).addScaledVector(_an, -_an.y); // heading straight at the camera
    _ad.normalize();
    _ax.crossVectors(_an, _ad);
    _am.makeBasis(_ax, _an, _ad);
    arrow3d.quaternion.setFromRotationMatrix(_am).multiply(_arrowTilt); // small roll shows the extruded thickness
  }
  // ------------------------------------------------------------------------------------ minimap markers
  const ownedMarkers = new Set();
  const addMarker = (x, z, color, size, shape, icon) => {
    const marker = { x, z, color, size, shape, icon };
    mapMarkers.push(marker); ownedMarkers.add(marker);
    return marker;
  };
  const dropMarker = marker => {
    if (!marker) return;
    ownedMarkers.delete(marker);
    const index = mapMarkers.indexOf(marker);
    if (index >= 0) mapMarkers.splice(index, 1);
  };

  // ------------------------------------------------------------------------------------ stigghiulari
  const vendors = [];
  const vendorArt = createFoodVendorBuilder(), { glowTex } = vendorArt;
  const std = (c, r = 0.85, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
  function registerVendorFootprint([x0, z0, x1, z1], toWorld) {
    const corners = [toWorld(x0, z0), toWorld(x1, z0), toWorld(x1, z1), toWorld(x0, z1)];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      walls2d.addSeg([ax, az, bx, bz], ax, az, bx, bz);
    }
  }

  // A cart or a kiosk stands still: with a box in world space the street-canyon culling (src/engine-lean.js, userData.leanMover, as for the boats in src/sea.js) leaves it out
  // while the buildings hide it, instead of drawing its 17 or so parts from across the quarter. Padded, so a sprite or an opening shutter is always inside. Again when the ground under it settles.
  const leanBox = g => {
    g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g), P = 0.6;
    g.userData.leanMover = { box: [b.min.x - P, b.min.z - P, b.max.x + P, b.max.z + P, b.max.y + P, b.min.y - P], parts: null };
  };
  function buildVendor(o) {
    const pl = place(o);
    const sn = pl.road, side = sideSpot(sn, sn.w / 2 + 1.3);
    return buildVendorAt(o, pl, side.x, side.z, Math.atan2(sn.dx, sn.dz) + (side.s < 0 ? Math.PI : 0));
  }
  // kind 'pollanche': the same cart with corn cobs instead of skewers (Monte Pellegrino, whole-city tiles; see the pollanche block below)
  function buildVendorAt(o, pl, px, pz, theta, kind) {
    const gy = groundAt(px, pz);
    const g = new THREE.Group(); g.position.set(px, gy, pz); g.rotation.y = theta; scene.add(g);
    const { coal, glow } = vendorArt.buildGrill(g, kind === 'pollanche' ? 'pollanche' : 'stigghiola');
    // vendor
    const vx0 = Math.sin(theta + Math.PI / 2), vz0 = Math.cos(theta + Math.PI / 2);   // world direction of local +x
    const cid = pedestrians.spawnScripted(o.skin || 'vendor', px - vx0 * 0.95, pz - vz0 * 0.95);
    if (cid >= 0) pedestrians.face(cid, px + vx0, pz + vz0);
    const cs = Math.cos(theta), sn = Math.sin(theta);
    registerVendorFootprint(vendorArt.grillFootprint, (x, z) => [px + x * cs + z * sn, pz - x * sn + z * cs]);
    const v = { o, pl, kind: kind || 'stigghiola', x: px, z: pz, gy, g, coal, glow, cid, cd: 0, ring: null, marker: null, shoutT: randomBetween(2, 8), seed: Math.random() * 10 };
    v.ring = makeBeacon('#ff9d2e', 4.5, { beam: false }); v.ring.set(px + vx0 * 1.7, pz + vz0 * 1.7); v.ring.show(true);
    v.sx = px + vx0 * 1.7; v.sz = pz + vz0 * 1.7;
    v.marker = o.marker || addMarker(px, pz, '#ff7a1a', 4, undefined, 'grill');
    leanBox(g);
    return v;
  }
  for (const o of VENDORS) { try { vendors.push(buildVendor(o)); } catch (e) { console.warn('[missions] vendor', o.id, e); } }

  // U Barettu (Mondello), a small granita kiosk (sources, and the doubt about its exact spot: GRANITA in assets/missions/lines.json and places.md). Local frame like the carts:
  // +x is the road side, z runs along the front. Boxes and cylinders, the sign is drawn on a canvas, nothing is a photo.
  // o.sign [name, what it sells, stripe colour] and o.accent (a colour) dress it for another kiosk (the cornetto kiosks, src/friend-stops.js); o.hot puts a tray of hot cornetti on the counter
  // instead of the granita tubs; o.shutter adds a roll-down shutter over the hatch (v.parts.shutter, v.parts.lamp: the module opens and closes it); o.late: the seller is not spawned here (v.mkSeller).
  function buildKiosk(o, px, pz, theta) {
    const gy = groundAt(px, pz);
    const g = new THREE.Group(); g.position.set(px, gy, pz); g.rotation.y = theta; scene.add(g);
    const { lamp } = vendorArt.buildKiosk(g, o);
    const vx0 = Math.sin(theta + Math.PI / 2), vz0 = Math.cos(theta + Math.PI / 2);   // world direction of local +x (towards the road)
    const cs = Math.cos(theta), sS = Math.sin(theta), wl = (a, b) => [px + a * cs + b * sS, pz - a * sS + b * cs];   // local (x, z) to world, as the group's rotation does
    const [vsx, vsz] = wl(0.1, 0.8);
    const mkSeller = () => { const id = pedestrians.spawnScripted(o.skin || 'vendor2', vsx, vsz); if (id >= 0) pedestrians.attachTo(id, out => { out.x = vsx; out.y = gy + 0.6; out.z = vsz; out.th = Math.atan2(vx0, vz0); }); return id; };   // standing on the raised floor behind the counter, facing the road
    const cid = o.late ? -1 : mkSeller();
    const shutter = o.shutter ? vendorArt.addShutter(g) : null;
    registerVendorFootprint(vendorArt.kioskFootprint, wl);
    const v = { o, pl: null, kind: 'granita', x: px, z: pz, gy, g, coal: null, glow: null, cid, cd: 0, ring: null, marker: o.marker || addMarker(px, pz, '#59c9e8', 5, 'triangle', 'granita'), shoutT: randomBetween(2, 8), seed: Math.random() * 10, mkSeller, parts: { shutter, lamp }, vx0, vz0, wl };
    v.sx = px + vx0 * 6.0; v.sz = pz + vz0 * 6.0;   // the stop: the carriageway edge in front of the counter
    v.ring = makeBeacon(o.ring || '#59c9e8', 4.5, { beam: false }); v.ring.set(v.sx, v.sz); v.ring.show(true);
    leanBox(g);
    return v;
  }

  // smoke plumes: GPU-animated camera-facing quads, one instance per puff
  const PUFFS = 110, PLUME_H = 120;
  // pts: [{ x, y, z }], one smoke column each; returns { mesh, setY(i, y) } (the base height can follow terrain that streams in)
  let plumeShared = null;   // the smoke of every vendor site, the far sites and the pollanche: one material and one set of uniforms (they were three, with the same numbers in each)
  function makePlume(pts) {
    const n = pts.length * PUFFS, geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const base = new Float32Array(n * 3), seed = new Float32Array(n * 3);
    pts.forEach((v, vi) => { for (let i = 0; i < PUFFS; i++) { const k = vi * PUFFS + i; base.set([v.x, v.y, v.z], k * 3); seed.set([(i + Math.random() * 0.9) / PUFFS, Math.random(), Math.random()], k * 3); } });
    const iBase = new THREE.InstancedBufferAttribute(base, 3); geo.setAttribute('iBase', iBase); geo.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 3)); geo.instanceCount = n;
    const u = SHARE && plumeShared ? plumeShared.u : { uTime: { value: 0 }, uH: { value: PLUME_H }, uWind: { value: new THREE.Vector2(0.3, 0.1) }, uFog: { value: new THREE.Color('#a9c4da') }, uFogD: { value: 0.00014 }, uLight: { value: 1 } };
    const plumeMat = SHARE && plumeShared ? plumeShared.mat : new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `
        attribute vec3 iBase; attribute vec3 iSeed; uniform float uTime; uniform float uH; uniform vec2 uWind;
        varying vec2 vUv; varying float vA; varying float vT; varying float vDist;
        void main() {
          float age = fract(uTime / 30.0 + iSeed.x);
          vec3 p = iBase + vec3(0.0, age * uH, 0.0);
          p.xz += uWind * (age * age * uH) + vec2(sin(uTime * 0.4 + iSeed.y * 6.28), cos(uTime * 0.33 + iSeed.z * 6.28)) * (0.4 + age * 6.0);
          float size = mix(2.0, 40.0, pow(age, 0.5)) * (0.75 + 0.5 * iSeed.y);
          vec3 c = (viewMatrix * vec4(p, 1.0)).xyz;
          float ang = iSeed.z * 6.283 + uTime * (0.08 + iSeed.y * 0.1);
          vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * position.xy;
          gl_Position = projectionMatrix * vec4(c + vec3(q * size, 0.0), 1.0);
          vDist = length(c); vUv = uv; vT = age;
          vA = smoothstep(0.0, 0.05, age) * pow(1.0 - age, 1.1) * 0.9 * smoothstep(2.5, 15.0, vDist);
        }`,
      fragmentShader: `
        uniform vec3 uFog; uniform float uFogD; uniform float uLight; varying vec2 vUv; varying float vA; varying float vT; varying float vDist;
        void main() {
          float d = length(vUv * 2.0 - 1.0); if (d > 1.0) discard;
          float a = smoothstep(1.0, 0.0, d) * vA;
          vec3 col = mix(vec3(0.30, 0.28, 0.27), vec3(0.80, 0.80, 0.82), smoothstep(0.0, 0.55, vT));
          col *= uLight;   // smoke is lit by the sky: dark at night, when only the glow of the coals lights its base
          col += vec3(0.55, 0.24, 0.08) * (1.0 - uLight) * pow(1.0 - vT, 2.2);
          col = mix(col, uFog, 1.0 - exp(-uFogD * uFogD * vDist * vDist));
          gl_FragColor = vec4(col, a);
        }`,
    });
    if (SHARE && !plumeShared) plumeShared = { u, mat: plumeMat };
    const plume = new THREE.Mesh(geo, plumeMat);
    // culled like any mesh, from a sphere that holds every column whole: its height, the wind's drift at the top (0.3 of it), the sway (6.4 m) and the widest puff (50 m across)
    const bound = () => { let cx = 0, cy = 0, cz = 0, r = 0; for (let k = 0; k < n; k++) { cx += base[k * 3]; cy += base[k * 3 + 1]; cz += base[k * 3 + 2]; } cx /= n; cy /= n; cz /= n; for (let k = 0; k < n; k += PUFFS) r = Math.max(r, Math.hypot(base[k * 3] - cx, base[k * 3 + 1] - cy, base[k * 3 + 2] - cz)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy + PLUME_H / 2, cz), r + PLUME_H / 2 + PLUME_H * 0.32 + 6.4 + 36); };
    bound(); plume.renderOrder = 6;
    plume.onBeforeRender = () => {
      u.uTime.value = now() % 5000;
      if (scene.fog) { u.uFogD.value = scene.fog.density; if (scene.fog.color) { u.uFog.value.copy(scene.fog.color); u.uLight.value = Math.min(1, Math.max(0.1, (0.3 * scene.fog.color.r + 0.59 * scene.fog.color.g + 0.11 * scene.fog.color.b) / 0.65)); } }   // follows the day/night haze
    };
    scene.add(plume);
    return { mesh: plume, setY(vi, y) { for (let i = 0; i < PUFFS; i++) base[(vi * PUFFS + i) * 3 + 1] = y; iBase.needsUpdate = true; bound(); } };
  }
  const plumeStig = vendors.length ? makePlume(vendors.map(v => ({ x: v.x, y: v.gy + 1.1, z: v.z }))) : null;


  // ------------------------------------------------------------------------------------ pollanche (corn on the cob), Monte Pellegrino
  // Carts at the Santuario di Santa Rosalia, built like the stigghiulari: brazier, umbrella, a vendor sprite, a minimap marker, a smoke
  // plume you can see from the city, "POLLANCHEEEE" now and then, and a nitro top-up when you stop. They live in the whole-city tiles,
  // so they are built lazily: the plume and the marker at once, the cart and the vendor when the lapa comes within 420 m.
  const polls = [];
  let pollPlume = null, farPlume = null;
  {
    for (const o of POLLANCHE.sites) {
      const [px0, pz0] = env.proj(o.lat, o.lon);
      polls.push({ o, x: px0, z: pz0, gy: groundAt(px0, pz0), built: false, v: null, marker: addMarker(px0, pz0, '#ff7a1a', 5, 'triangle', 'grill') });
    }
    pollPlume = makePlume(polls.map(p => ({ x: p.x, y: p.gy + 1.1, z: p.z })));
    polls.forEach((p, i) => { p.plume = [pollPlume, i]; });
    for (const o of GRANITA.sites) {   // the granita kiosks join the same lazy list, after the pollanche (no plume: the plume index is the list index)
      const [gx0, gz0] = env.proj(o.lat, o.lon);
      polls.push({ o, kind: 'granita', x: gx0, z: gz0, gy: groundAt(gx0, gz0), built: false, v: null, marker: addMarker(gx0, gz0, '#59c9e8', 5, 'triangle', 'granita') });
    }
    const far = STIGGHIOLA_FAR.sites.map(o => { const [sx0, sz0] = env.proj(o.lat, o.lon); return { o, kind: 'stigghiola', x: sx0, z: sz0, gy: groundAt(sx0, sz0), built: false, v: null, marker: addMarker(sx0, sz0, '#ff7a1a', 5, 'triangle', 'grill') }; });   // the stigghiolari outside the centro: their own plume, built at once
    farPlume = makePlume(far.map(p => ({ x: p.x, y: p.gy + 1.1, z: p.z })));
    far.forEach((p, i) => { p.plume = [farPlume, i]; polls.push(p); });
  }
  let pollT = 0;
  function updatePoll(dt) {
    if (!polls.length) return;
    pollT -= dt; if (pollT > 0) return;
    pollT = 1.5;
    polls.forEach((p, i) => {
      const gy = groundAt(p.x, p.z);
      if (Math.abs(gy - p.gy) > 0.25) { p.gy = gy; if (p.plume) p.plume[0].setY(p.plume[1], gy + 1.1); if (p.v) { p.v.g.position.y = gy; leanBox(p.v.g); } }   // terrain refines as tiles stream in
      if (!p.built && Math.hypot(car.x - p.x, car.z - p.z) < 420) {
        p.built = true;
        try { const th = Math.atan2(p.o.rx, p.o.rz) - Math.PI / 2, v = p.kind === 'granita' ? buildKiosk({ ...p.o, marker: p.marker }, p.x, p.z, th) : buildVendorAt({ ...p.o, marker: p.marker }, null, p.x, p.z, th, p.kind === 'stigghiola' ? undefined : 'pollanche'); vendors.push(v); p.v = v; }
        catch (e) { console.warn('[missions] pollanche', p.o.id, e); }
      }
    });
  }


  // ------------------------------------------------------------------------------------ spots for characters
  const segCross = (ax, az, bx, bz, w) => {
    const d1x = bx - ax, d1z = bz - az, d2x = w[2] - w[0], d2z = w[3] - w[1], den = d1x * d2z - d1z * d2x;
    if (Math.abs(den) < 1e-9) return false;
    const t = ((w[0] - ax) * d2z - (w[1] - az) * d2x) / den, u = ((w[0] - ax) * d1z - (w[1] - az) * d1x) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  };
  function pathClear(ax, az, bx, bz) {
    let ok = true;
    walls2d.query(Math.min(ax, bx) - 0.5, Math.min(az, bz) - 0.5, Math.max(ax, bx) + 0.5, Math.max(az, bz) + 0.5, w => { if (ok && segCross(ax, az, bx, bz, w)) ok = false; });
    return ok;
  }
  // a free spot for a character, minD..maxD from the lapa, with a clear straight path to it; pavement preferred, ahead of the lapa if asked.
  // Position-based on purpose: the baked road list only covers the centro, the streamed tiles do not appear in it.
  function findSpot(minD, maxD, ahead) {
    let best = null, bs = -Infinity;
    for (let k = 0; k < 48; k++) {
      let x, z;
      if (ahead) { const d = randomBetween(minD, maxD), lat = (Math.random() < 0.5 ? 1 : -1) * randomBetween(3.5, 6.5); x = car.x + Math.sin(car.th) * d + Math.cos(car.th) * lat; z = car.z + Math.cos(car.th) * d - Math.sin(car.th) * lat; }   // beside the road ahead
      else { const a = randomBetween(0, TAU), d = randomBetween(minD, maxD); x = car.x + Math.sin(a) * d; z = car.z + Math.cos(a) * d; }
      const wd = wallDist(x, z); if (wd < 0.9 || !pathClear(car.x, car.z, x, z)) continue;
      const sc = (raisedMask(x, z) ? 3 : 0) + Math.min(wd, 2.5) + randomBetween(0, 0.6);
      if (sc > bs) { bs = sc; best = { x, z }; }
    }
    return best;
  }

  // ------------------------------------------------------------------------------------ events
  const prog = { fares: 0, food: {}, races: {}, pubs: {}, done: {}, earned: 0 };   // done: id -> { n, best } for every event that was paid (the Missioni screen); food, races and pubs keep their own maps too
  try { const p = JSON.parse(localStorage.getItem(PROG_KEY) || 'null'); if (p && typeof p === 'object') { if (Number.isFinite(p.fares)) prog.fares = p.fares; if (p.food && typeof p.food === 'object') prog.food = p.food; if (p.races && typeof p.races === 'object') prog.races = p.races; if (p.pubs && typeof p.pubs === 'object') prog.pubs = p.pubs; if (p.done && typeof p.done === 'object') prog.done = p.done; } } catch (e) { /* storage unavailable */ }
  const saveProg = () => { try { localStorage.setItem(PROG_KEY, JSON.stringify({ fares: prog.fares, food: prog.food, races: prog.races, pubs: prog.pubs, done: prog.done })); } catch (e) { /* ignore */ } };
  let session = 0;
  const S = { ev: null, phase: 'off', t: 0 };
  const speed = () => Math.hypot(car.vx, car.vz);
  const dline = (key, delay = 1.4) => say(randomChoice(DRIVER[key]), driverPos, delay);
  const charHead = id => () => { const i = pedestrians.info(id); return i ? { x: i.x, y: i.y + 1.95, z: i.z } : { x: car.x, y: groundAt(car.x, car.z) + 2.4, z: car.z }; };
  async function teleportRaceStart(x, z, heading) {
    const event = S.ev;
    if (!event || event.ending) return;
    event.cancelTeleport?.();
    const request = requestMissionWorldPosition(env.world, x, z);
    event.cancelTeleport = request.cancel;
    const ready = await request.ready;
    if (event.cancelTeleport === request.cancel) event.cancelTeleport = null;
    if (ready && S.ev === event && !event.ending) vehicle.teleport(x, z, heading);
  }
  const SEAT_X = [-0.26, 0.26], SEAT_Z = -1.1, SEAT_Y = 1.04;
  const seatFn = i => out => {
    // Seats come from the vehicle being driven (src/vehicle.js: lape have two on the bench, bikes have one pillion seat); the constants are the fallback.
    const vs = vehicle && vehicle.seats, sv = vs && vs.length ? vs[i % vs.length] : null;
    const sn = Math.sin(car.th), cs = Math.cos(car.th), lx = sv ? sv.x : SEAT_X[i % 2], sz = sv ? sv.z : SEAT_Z, sy = sv ? sv.y : SEAT_Y;
    out.x = car.x + sn * sz + cs * lx; out.z = car.z + cs * sz - sn * lx;
    out.y = groundY(car.x, car.z) + car.lift + sy + Math.sin(now() * 17 + i) * 0.012 * clamp(speed() / 10, 0, 1); out.th = car.th;
  };
  const destBeacon = makeBeacon('#ffb3d9', 8.5); destBeacon.beam.scale.set(0.35, 1, 0.35);   // thin: a wide column fills half the screen when the lapa stops in the ring
  const destInfo = id => {
    const d = DESTS.find(x => x.id === id) || TAXI_DESTS.find(x => x.id === id) || (id === PULLE_DEST.id ? PULLE_DEST : null) || (FARE_SPOTS.find(f => f.dest && f.dest.id === id) || {}).dest;
    const s = SNAP['dest:' + id], [vx, vz] = env.proj(d.lat, d.lon);
    return { ...d, id, x: s[0], z: s[1], dx: s[2], dz: s[3], vx, vz };
  };
  const URGENT_DEF = Object.fromEntries(URGENT.map(u => ['urgent:' + u.id, u]));
  const slots = [];
  // The missions that are not in the main game: the rides to the pulle and the two night clients after the same, and the happy leaves. They exist only with ?vm18 in the address
  // (no pin, no caller, no line in the Missioni list without it). U cuinnutu says nothing explicit and stays in.
  const VM18 = params.has('vm18'), vm18 = o => o.kind === 'leaf' || o.sub === 'pulle' || (o.sub === 'nightc' && o.nc !== 'cuinnutu');
  const mkSlot = (o, key) => { if (!VM18 && vm18(o)) return; const s = SNAP[key]; if (!s) { console.warn('[missions] no road point for', key, '(run assets/missions/snap-places.mjs)'); return; } slots.push(createMissionSlot({ ...o, key, x: s[0], z: s[1], dx: s[2], dz: s[3], w: s[4], road: s[5] })); };
  FOOD_PLACES.forEach((p, i) => HUNT_PLACES.has(p.id) && mkSlot({ id: 'food:' + p.id, kind: 'food', sub: 'food', num: i, item: p.item, who: p.who, g: p.g, name: p.name, food: p, pid: p.id }, 'food:' + p.id));
  FARE_SPOTS.forEach(f => mkSlot({ id: 'fare:' + f.id, kind: 'fare', sub: f.kind, name: f.name, ...(f.title ? { title: f.title } : {}), ...(f.ped ? { ped: f.ped } : {}), ...(f.nc ? { nc: f.nc, night: !f.day } : {}) }, 'fare:' + f.id));   // nc: a night client (assets/missions/lines.json NIGHT_CLIENTS)
  URGENT.forEach(u => mkSlot({ id: 'urgent:' + u.id, kind: 'urgent', sub: 'urgent', name: u.name }, 'urgent:' + u.id));
  // the rave missions (night): the sound man at the centro sociale ExKarcere, and the friend at the rave (docs/rave.md). Each brings its own leash area: the line between its two places and a
  // radius wide enough for the baked road, which climbs and winds a long way from the straight line (the mountain road to the rave swings 1 km out to the east): the radius is the farthest
  // the baked route strays from the line plus 300 m, never under the 650 and 700 m of a plain city run (the same rule as the fares, `leashArea`).
  const raveLeash = (id, from, to, base) => { let r = 0; return () => {
    const a = SNAP[from], b = SNAP[to], p = ROUTES[id] && ROUTES[id][0] && ROUTES[id][0][2] || [];
    if (!r) { r = base; for (let i = 0; i + 1 < p.length; i += 2) r = Math.max(r, distanceToSegment(p[i], p[i + 1], a[0], a[1], b[0], b[1]) + 300); }
    return { a: [a[0], a[1]], b: [b[0], b[1]], r };
  }; };
  mkSlot({ id: 'rave:karcere', kind: 'rave', sub: 'rave', name: RAVE.karcere.name, night: true, leash: raveLeash('rave:karcere', 'rave:karcere', 'rave:site', 650) }, 'rave:karcere');
  mkSlot({ id: 'leaf:rave', kind: 'leaf', sub: 'leaf', name: 'Fuogghi allegri', night: true, leash: raveLeash('rave:leaf', 'rave:site', 'rave:leaf', 700) }, 'rave:site');
  // the horns mission (day or night): the citizen in Piazza Pretoria, the arch of Cutò (docs/horns.md)
  mkSlot({ id: 'horns:cuto', kind: 'horns', sub: 'horns', name: 'U Sinnacu a primavera', leash: () => { const a = SNAP['horns:start'], b = SNAP['horns:arch']; return { a: [a[0], a[1]], b: [b[0], b[1]], r: 330 }; } }, 'horns:start');
  // the landfill mission (day or night): a caller on Via Bellolampo, the pit of the landfill of Bellolampo up the service road (docs/discarica.md); its area is the line from the caller to the rim and the baked road's own bends
  mkSlot({ id: 'dump:bellolampo', kind: 'dump', sub: 'dump', name: DUMP.site.name, title: DUMP_TITLE, leash: raveLeash('dump', 'dump:start', 'dump:rim', 650) }, 'dump:start');
  // Fratelli La Penna (by day): three pen sellers in front of the Teatro Massimo stop the lapa as it passes (src/event-penna.js); `cool`: the same long cooldown whatever the ending
  mkSlot({ id: 'penna:' + PENNA.id, kind: 'penna', sub: 'penna', name: PENNA.name, title: PENNA_TITLE, day: true, cool: PENNA_COOL }, 'penna:' + PENNA.id);   // the usual 520 m leash round the spot
  for (const r of RACES) if (TRACKS[r.id]) mkSlot({ id: 'race:' + r.id, kind: 'race', sub: 'race', def: r, name: r.name, night: !!r.night }, 'race:' + r.id);
  // the shell asks for the pins in the language it shows
  const secrets = createAchievements({ game, car, groundY, signal });   // secret achievements (src/achievements.js), listed in Collezioni through progress().secrets
  let pubs = null;   // the pubs and their night errands (src/pubs.js), made below once X exists
  const pins = [];   // live map pins that jobs add and remove (X.pins)
  const events = () => [...slots.filter(s => !s.street).map(s => ({ id: s.id, kind: s.kind, name: s.kind === 'race' ? T(s.def.name, s.def.en) : s.name, ...(s.title ? { title: s.title } : {}), x: s.x, z: s.z, ...(s.night ? { night: true } : {}), ...(s.day ? { day: true } : {}), ...(JOBS.has(s.kind) ? { call: true } : {}) })),   // call: a job that comes as a call (no pin on the map, no Vai)
    ...(pubs ? pubs.slots.filter(s => s.hours).map(s => ({ id: s.id, kind: 'pub', name: s.name, x: s.x, z: s.z, night: true })) : []),
    ...pins.map(p => ({ ...p }))];   // pins: places that move and are only on the map (the Festino carro, src/job-festino.js), plain: no mission behind them
  // the Missioni screen (src/ui.js): done / tried / best pay of one event by id, and ready(id) so the caller is there at once (an event just left or finished waits out a cooldown)
  const status = id => {
    const k = id.slice(0, id.indexOf(':')), r = k === 'race' ? prog.races[id.slice(5)] : 0, d = prog.done[id];
    return { done: r === 1 || !!d || (k === 'food' && !!prog.food[id.slice(5)]) || (k === 'pub' && !!prog.pubs[id]), tried: r === 2, best: d && d.best > 0 ? d.best : 0 };
  };
  // What a mission asks of the player, in one sentence [palermitan, english], for the card that asks whether to start it (src/ui.js). Where a mission already says it (the toasts of its
  // own module, the errand lines of the pubs, the caller of the rave) the sentence is made of those words; the fares, the urgent runs and the races have DRAFT Palermitan sentences for the owner to correct.
  const bare = t => t.replace(/[!.]+$/, '');
  const destName = id => (TAXI_DESTS.find(d => d.id === id) || {}).name || '';
  const describe = id => {
    const s = slots.find(x => x.id === id), v = !s && pubs && pubs.venues.find(x => x.slot.id === id);
    if (v) { const st = v.def.errand.start; return [bare(st[0]) + ' e puaittali narrè.', bare(st[1]) + ' and take them back.']; }
    if (!s) return null;
    switch (s.kind) {
      case 'food': return ['Attruova ' + ITEMS[s.item].it + ' e puaittali narrè.', 'Find the ' + ITEMS[s.item].en + ' and take them back.'];
      case 'rave': return ['Carica i casse e puaittali ’n cima ô Pellegrinu, ma araciu, ca sunnu dilicati.', 'Load the speakers and take them up on Pellegrino, nice and slow: they are delicate.'];
      case 'leaf': return ['Va’ a via Cipressi, attruova i fuogghi allegri e puaittali ô cumpari.', 'Go to via Cipressi, find the happy leaves and take them to the pal.'];
      case 'dump': return ['Acchiana â discarica ri Bellolampo e ieccati nta vasca cû lapa.', 'Climb up to the Bellolampo landfill and throw the lapa and yourself into the cell.'];
      case 'horns': return ['Mittiti i cuainna e passa sutta l’Arcu ri Cutò.', 'Put on the horns and drive under the Arch of Cutò.'];
      case 'penna': return ['Passa ravanti ô Teatru Massimu. Si ti fiaimmanu, o paghi a pinna o scappi.', 'Drive past the Teatro Massimo. If they stop you, pay for the pen or get away.'];   // DRAFT
      case 'race': return ['Fermati ccà e curri cu nuavutri: i primi tri vincinu i picciuli.', 'Stop here and race: the first three win a prize.'];   // DRAFT; the first half is the line the racers shout
      case 'urgent': { const u = URGENT.find(x => 'urgent:' + x.id === id), d = u ? destName(u.to) : ''; return d ? ['Curri! Puaitta u passiggeri a ' + d + ' e un fari taiddu.', 'Hurry! Take the passenger to ' + d + ' and do not be late.'] : null; }   // DRAFT
      case 'fare': {
        if (s.sub === 'tourist') return ['Puaittali a manciari e un fari taiddu.', 'Take the tourists to a place to eat, and do not be late.'];   // DRAFT; "Puaittali a manciari" is the label of the ride
        const d = s.sub === 'pulle' ? PULLE_DEST.name.split(',')[0] : s.sub === 'nightc' ? ((FARE_SPOTS.find(f => 'fare:' + f.id === id) || {}).dest || {}).name : '';
        return d ? ['Puaitta u passiggeri a ' + d + ' e un fari taiddu.', 'Take the passenger to ' + d + ', and do not be late.']   // DRAFT
          : ['Puaitta u passiggeri unni voli annari e un fari taiddu.', 'Take the passenger where they want to go, and do not be late.'];   // DRAFT
      }
    }
    return null;
  };
  const arrive = () => { calls.disarm(); pubs?.disarm(); };
  const stand = id => {   // -> [x, z, th]: where the lapa stands, in the road at the caller's spot
    const s = slots.find(x => x.id === id) || (pubs && pubs.slots.find(x => x.id === id)); if (!s) return null;
    s.coolUntil = 0; arrive(); X.held = s; if (JOBS.has(s.kind)) { director.cancel(); X.offer = s; }   // held: this one waits for the answer, and does not take a "no" back until the lapa has left (update below)
    for (const o of [...slots, ...(pubs ? pubs.slots : [])]) if (o !== s && o.kind !== 'race' && Math.hypot(o.x - s.x, o.z - s.z) < 30) o.coolUntil = Math.max(o.coolUntil, now() + 60);   // another caller on the same spot does not take the lapa first
    return [s.x, s.z, Math.atan2(s.dx, s.dz)];   // the middle of the road: at the lane offset of the ?event link a wall was 0.7 m away on a narrow street
  };
  const ready = id => { const at = stand(id); X.held = null; calls.arm(); pubs?.arm(); return at; };
  const progress = () => ({ secrets: secrets.list(), pubs: { done: pubs ? pubs.slots.filter(s => s.hours && prog.pubs[s.id]).length : 0, total: pubs ? pubs.slots.filter(s => s.hours).length : 0 }, food: { done: FOOD_PLACES.filter(p => HUNT_PLACES.has(p.id) && prog.food[p.id]).length, total: HUNT_PLACES.size }, races: { won: RACES.filter(r => prog.races[r.id] === 1).length, total: RACES.length }, fares: prog.fares });

  const X = {
    scene, camera, car, vehicle, pedestrians, traffic, params, world: env.world, groundAt, T, lang, now, isNight, hud, eur, speed, say, driverPos, seatPos, seatFn, toast,
    pins, makeBeacon, addMarker, dropMarker, guide, destBeacon, destMarker: null, vendors, charHead, ITEMS, ROUTES, HUNT, TRACKS, URGENT_DEF, destInfo, transition, phone: !!(window.matchMedia && matchMedia('(pointer: coarse)').matches),
    URGENT_TIGHT: Object.fromEntries(URGENT.map(u => ['urgent:' + u.id, u.tight])), FAVORITA_FLAG: FAVORITA.client.flag,
    sideSpot, pathClear, teleportRaceStart,
    aim: (x, z, on) => { aim.x = x; aim.z = z; aim.on = on; },
    setPhase: p => { S.phase = p; },
    earned: () => session,
    addFare(total, what) { session += total; if (what !== 'food') { prog.fares++; saveProg(); } dispatchEvent(new CustomEvent('pd-fare', { detail: { amount: total } })); },   // the Garage wallet listens (src/garage.js)
    addRaceResult(id, won) { if (won) prog.races[id] = 1; else if (!prog.races[id]) prog.races[id] = 2; saveProg(); },
    endEvent: (ok, aborted) => endEvent(ok, aborted),
    seek, seekAt: () => seeking.cur,   // the things to pick up, led to one at a time (above, at the guide)
  };
  const calls = X.calls = createCalls(X);
  calls.setSlots(slots);
  const rave = createRave({ scene, camera, car, game, pedestrians, groundY: groundAt, isNight, walls2d });   // the rave in the woods of the Favorita: dance floor, stage, lights, crowd and music at night
  const fares = createFares(X), food = createFood(X), races = createRaces(X), raves = createRaveEvents(X, rave), horns = createHornsEvents(X, { game });
  const dump = createDiscarica({ scene, camera, car, game, groundY: groundAt, isNight, walls2d, vehicle }), dumps = createDumpEvents(X, dump);   // the landfill: yard, pit, rubbish; the plunge over its rim is the ball model's (src/vehicle-sphere.js hooks.plunge)
  hooks.plunge = dump.plunge;
  { const [px, pz] = env.proj(DUMP.site.lat, DUMP.site.lon); addMarker(px, pz, '#8a6a3a', 6, 'triangle', 'dump'); }   // the landfill on the minimap, always: brown, like the callers of its mission
  const pennas = createPennaEvents(X);
  X.kinds = {}; X.slots = slots; X.start = slot => startEvent(slot); X.snapRoad = snapRoad; X.findSpot = findSpot; X.walls2d = walls2d; X.game = game; X.proj = env.proj;   // the shared event-controller registry and job setup surface
  const director = X.director = createDirector(X, { slots, fares, card: createCallCard({ T, eur }) });   // the jobs come as calls (src/mission-director.js)
  pubs = createPubs(X, { game });
  Object.assign(X.kinds, {
    fare: fares, urgent: fares, food,
    pub: { start: pubs.start, update: pubs.updateEvent, stop: pubs.stop },
    rave: raves, leaf: raves, horns, dump: dumps, penna: pennas,
    race: { start: races.start, stop: aborted => { if (aborted) races.stop(); } },
  });
  const ambientJobs = [];
  let jobsReady, jobsLoaded = false, disposed = false;
  function preloadJobs() {
    if (disposed) return Promise.resolve();
    const loadJob = async ([kind, load]) => {
      try {
        const { default: setup } = await load();
        if (disposed) return;
        setup(X);
        if (X.kinds[kind]?.tick) ambientJobs.push(X.kinds[kind]);
      } catch (error) { if (params.has('debug')) console.warn('[missions] job module not loaded:', error?.message); }
    };
    return jobsReady ??= Promise.all(Object.entries(jobModules).map(loadJob)).then(() => { jobsLoaded = true; });
  }
  races.buildSlots(slots.filter(s => s.kind === 'race'));
  for (const s of slots) if (s.kind === 'race') s.coolUntil = 0;

  function startEvent(slot) {
    if (disposed || S.ev) return;
    const controller = X.kinds[slot.kind];
    if (!controller) return;
    director.taken(slot);
    calls.release(slot);
    const event = S.ev = { slot, controller, s0: session };
    sfx('start');
    dispatchEvent(new CustomEvent('pd-event-busy', { detail: true }));   // src/vehicle-events.js: the ZEN gag waits
    if (S.ev !== event) return;
    talkQ.length = 0;
    try {
      controller.start(slot);
    } catch (error) {
      if (S.ev === event) {
        try { endEvent(false, true); }
        catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Mission start and cleanup failed'); }
      }
      throw error;
    }
  }
  function endEvent(ok, aborted) {
    const ev = S.ev; if (!ev || ev.ending) return;
    ev.ending = true;
    const kind = ev.slot.kind;
    try {
      runMissionCleanup([
        () => ev.cancelTeleport?.(),
        () => seek(null),
        () => kind === 'race' ? ev.controller.stop(aborted) : ev.controller.stop?.(),
        // Reset the join indicators for the other ambient encounters.
        () => { if (kind !== 'pub') pubs.stop(); },
        () => { if (kind !== 'pedalo') X.kinds.pedalo?.stop(); },
      ]);
    } catch (error) {
      publishEnd(ev, false);
      throw error;
    }
    if (ok && ev.slot.kind !== 'race') {
      const { kind, id, pid } = ev.slot;
      if (kind === 'food') prog.food[pid] = 1;
      if (kind === 'pub') prog.pubs[id] = 1;
      const completion = prog.done[id] ??= { n: 0, best: 0 };
      completion.n++;
      completion.best = Math.max(completion.best, Math.round((session - ev.s0) * 100) / 100);
      saveProg();
    }
    publishEnd(ev, ok);
  }
  function publishEnd(ev, ok) {
    ev.slot.coolUntil = now() + (ev.slot.cool || (ok ? (ev.slot.kind === 'race' ? 12 : 150) : 40));
    dispatchEvent(new CustomEvent('pd-event-end', { detail: { id: ev.slot.id, ok: !!ok } }));   // src/playlog.js counts how events end (the id and the result, nothing else)
    dispatchEvent(new CustomEvent('pd-event-busy', { detail: false }));
    calls.disarm(); S.ev = null; S.phase = 'off'; aim.on = false; guide.off(); hud.clear(); hud.leash(false); leash.out = false; leash.t = LEASH_T; destBeacon.show(false);
  }
  // Driving into the sea (src/sea.js) ends the current ride like running out of time: no fare.
  addEventListener('pd-drowned', () => fares.drowned(), { signal });

  // ------------------------------------------------------------------------------------ stigghiola
  // the nitro treat of the stigghiola and the granita is the same: 0.8 on top of what you have, past a full bar (an overcharge, src/vehicle.js), then 50 s before the next one
  function nitroTreat(v, title, sub, serve) {
    v.cd = 50;
    car.nos = Math.min(car.nosMax, car.nos + 0.8); car.nosLock = false;   // a pollanche is 0.5 up to full
    toast(title, sub); burst(); sfx('treat');
    say(randomChoice(serve), () => ({ x: v.x, y: v.gy + 0.2, z: v.z }), 0);
  }
  function eatStigghiola(v) {
    nitroTreat(v, 'STIGGHIOLA!', T('Nitro in più, anche oltre il pieno', 'Extra nitro, even past full'), VENDOR_SERVE);
    dline('stig', 2.0);
    fares.stigghiola();
  }
  function eatGranita(v) {
    nitroTreat(v, 'GRANITA!', T(GRANITA.toast[0], GRANITA.toast[1]), GRANITA.serve);
    say(randomChoice(GRANITA.driver), driverPos, 2.0);
  }
  function eatPollanche(v) {   // a small bonus: half a tank of nitro
    v.cd = 45;
    car.nos = Math.min(1, car.nos + 0.5); car.nosLock = false;
    toast('POLLANCHE!', T('Un po\' di nitro', 'A bit of nitro')); sfx('treat');
    say(randomChoice(POLLANCHE.serve), () => ({ x: v.x, y: v.gy + 0.2, z: v.z }), 0);
  }
  const KINDS = {   // what each kind of vendor does: the pin colour, how far its cries carry, and what you get
    stigghiola: { pin: '#ff7a1a', hear: 38, cry: VENDOR, eat: eatStigghiola },
    pollanche: { pin: '#e8b92e', hear: 80, cry: POLLANCHE.cry, eat: eatPollanche },
    granita: { pin: '#59c9e8', hear: 45, cry: GRANITA.cry, eat: eatGranita },
  };
  const vendorHead = vendor => () => ({ x: vendor.x, y: vendor.gy + 0.3, z: vendor.z });
  const updateVendor = Object.fromEntries(Object.entries(KINDS).map(([kind, K]) => [kind, createVendorStopUpdater({
    car, pin: K.pin, hear: K.hear, cry: K.cry, eat: K.eat, say, head: vendorHead, randomBetween, randomChoice,
  })]));
  function updateVendors(dt) {
    const sp = speed();
    for (const v of vendors) {
      v.seed += dt;
      // coals breathe
      if (v.glow) v.glow.material.opacity = 0.75 + 0.2 * Math.sin(v.seed * 7) * Math.sin(v.seed * 2.3);
      updateVendor[v.kind](v, dt, sp);
    }
    coalPulse();
  }
  let coalT = 0;
  function coalPulse() { coalT = now(); vendorArt.coalMaterial.color.setRGB(1, 0.32 + 0.16 * Math.sin(coalT * 6.3) * Math.sin(coalT * 2.1), 0.1); }

  // ------------------------------------------------------------------------------------ the leash (every event)
  // Each event has an area (a ride: the corridor from the pick-up to the destination; the food and pub hunts: the place; a race: its track; the rave missions say their own, slot.leash()).
  // Leave it by more than the radius and the HUD tells you to come back, with a countdown; the countdown runs out and the mission is over (a failure: no pay, the usual result card).
  const LEASH_T = 20, LEASH_BACK = 45;   // seconds to come back; metres of margin to be counted as back inside
  const leash = { t: LEASH_T, out: false };
  function leashArea(s) {
    if (s.leash) return s.leash();
    if (s.kind === 'fare' || s.kind === 'urgent') {   // the corridor from the pick-up to the destination, wide enough for the baked road, which can bend far from the straight line
      const f = fares.state, d = f && f.dest, A = [s.x, s.z], B = d ? [d.x, d.z] : A;
      if (f && f.pts && !f.leashR) { let m = 0; for (let i = 0; i + 1 < f.pts.length; i += 2) m = Math.max(m, distanceToSegment(f.pts[i], f.pts[i + 1], A[0], A[1], B[0], B[1])); f.leashR = Math.max(520, m + 300); }
      return { a: A, b: B, r: f && f.leashR || 520 };
    }
    if (s.kind === 'race') { const T0 = TRACKS[s.def.id], p = T0 && T0.pts; if (p && p.length > 1) { let cx = 0, cz = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } cx /= p.length / 2; cz /= p.length / 2; let r = 0; for (let i = 0; i < p.length; i += 2) r = Math.max(r, Math.hypot(p[i] - cx, p[i + 1] - cz)); return { a: [cx, cz], b: [cx, cz], r: r + 320 }; } }
    return { a: [s.x, s.z], b: [s.x, s.z], r: s.kind === 'pub' ? 480 : 520 };
  }
  function failEvent() {   // too far for too long: the card, a short pause, then the event is over like any failed one
    const ev = S.ev; if (!ev || ev.failT > 0) return;
    ev.failT = 3.6; leash.t = LEASH_T; leash.out = false; hud.leash(false); aim.on = false; S.phase = 'done';
    hud.result(T('Finiu a missioni', 'Mission over'), [[T("Ma runni stai iennu? Cos’inutili!", 'Where are you going? You useless thing!')]], 3.2);
    say(randomChoice(LEASH_LINES), driverPos, 0.2);
    ev.controller.leashed?.();
  }
  const LEASH_LINES = [['Unni stai iennu?! Era ri dda banna!', 'Where are you going?! It was somewhere else!'], ['Vabbè, lassamu piaiddiri. Un mi puazzu firari i nuddu.', 'Fine, I give up. You cannot count on anyone.']];
  function updateLeash(dt) {
    const ev = S.ev; if (!ev || S.phase === 'done' || ev.failT > 0) { if (leash.out) { leash.out = false; leash.t = LEASH_T; hud.leash(false); } return; }
    const A = leashArea(ev.slot), d = distanceToSegment(car.x, car.z, A.a[0], A.a[1], A.b[0], A.b[1]);
    if (!leash.out && d > A.r) { leash.out = true; leash.t = LEASH_T; }
    else if (leash.out && d < A.r - LEASH_BACK) { leash.out = false; leash.t = LEASH_T; hud.leash(false); }
    if (!leash.out) return;
    leash.t -= dt;
    hud.leash(true, T("Cosa ’nutile unni stai ieannu? ", 'Where are you going, you useless thing? ') + Math.max(0, Math.ceil(leash.t)), T('Tuinna ccà ai a finiri a missioni!!!', 'Come back, you have to finish the mission!!!') + ' · ' + Math.round(Math.max(0, d - A.r + LEASH_BACK) / 10) * 10 + ' m');
    if (leash.t <= 0) failEvent();
  }

  // ------------------------------------------------------------------------------------ test links: ?event=kind:id
  const wantEv = params.get('event');
  let evSlot = null, evPlaced = false, placement = null;
  async function placeAtEvent(slot) {
    const th = Math.atan2(slot.dx, slot.dz);
    const request = requestMissionWorldPosition(env.world, slot.x, slot.z, 15000);
    placement = request;
    if (!await request.ready || placement !== request) return;
    placement = null;
    vehicle.teleport(slot.x - slot.dz * slot.w * 0.18, slot.z + slot.dx * slot.w * 0.18, th);
    slot.testReady = S.t + 2.5;
  }

  // ------------------------------------------------------------------------------------ main update
  function update(dt) {
    if (disposed) return;
    if (!jobsReady) preloadJobs();
    dt = clamp(dt, 0, 0.1);
    S.t += dt; hudUsed = false; aim.on = false;
    if (X.held && Math.hypot(car.x - X.held.x, car.z - X.held.z) > 40) X.held = null;
    if (wantEv && !evPlaced && S.t > 1.2) {
      evSlot = slots.find(s => s.id === wantEv) || pubs.slots.find(s => s.id === wantEv) || null;
      if (evSlot) {
        evPlaced = true;
        if (JOBS.has(evSlot.kind)) { director.cancel(); X.offer = evSlot; }
        placeAtEvent(evSlot);
      } else if (jobsLoaded) {
        evPlaced = true;
        console.warn('[missions] ?event=', wantEv, 'is not an event; ids:', slots.map(s => s.id).join(' '));
      }
    }
    updateVendors(dt); updatePoll(dt); friend.update(dt); wanderer.update(dt); secrets.update(dt); rave.update(dt); dump.update(dt); pennas.tick(dt);
    night.update(dt, !S.ev);
    const idle = !S.ev;
    const accepted = calls.update(dt, idle), raceGo = races.update(dt, idle), pubGo = pubs.update(dt, idle);
    director.update(dt, idle); for (const controller of ambientJobs) controller.tick(dt, idle);
    if (idle) {
      if (evSlot && evSlot.testReady && S.t > evSlot.testReady && params.has('auto') && (evSlot.kind === 'race' || evSlot.kind === 'pub' || evSlot.callers.length)) { const s = evSlot; evSlot = null; startEvent(s); }
      else if (accepted) startEvent(accepted);
      else if (raceGo) startEvent(raceGo);
      else if (pubGo) startEvent(pubGo);
    } else if (S.ev?.failT > 0) { if ((S.ev.failT -= dt) <= 0) endEvent(false, S.ev.slot.kind === 'race'); }
    else if (S.ev) {
      // Horn effects also advance outside their own controller's active phase.
      if (S.ev.controller !== horns) horns.update(dt);
      S.ev.controller.update?.(dt);
      updateLeash(dt);
    }
    updateTalk(dt);
    hud.update(dt);
    if (!hudUsed) hud.hide();
    updateSeek(dt); guide.update(dt);
    updateArrow3d(dt, aim.on && S.phase !== 'board' && S.phase !== 'finish' && S.phase !== 'done', aim.x, aim.z);
  }

  function setMode() { /* no modes any more: kept so older callers keep working */ }
  // stop(): end whatever runs (the shell calls it when leaving the game or changing the start point)
  function stop() {
    runMissionCleanup([
      () => { placement?.cancel(); placement = null; },
      () => S.ev ? endEvent(false, true) : races.stop(),
      director.cancel,
      calls.clear,
      () => guide.off(),
      () => { aim.on = false; },
      () => hud.clear(),
      () => { talkQ.length = 0; },
    ]);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    runMissionCleanup([
      stop,
      () => lifetime.abort(),
      ...Object.keys(jobModules).map(kind => () => X.kinds[kind]?.dispose?.()),
      () => races.dispose(),
      () => director.dispose(),
      () => runMissionCleanup(Array.from(beacons, beacon => () => beacon.dispose())),
      () => { for (const marker of ownedMarkers) dropMarker(marker); },
      () => { ambientJobs.length = 0; },
      () => { if (window.__missions?.X === X) delete window.__missions; },
    ]);
  }

  const night = createNightLife({ env, signal, say, groundAt, findSpot, isNight, driverPos, charHead });
  // Ganci, the shrines of Santa Rosalia and the night cornetto kiosks (src/friend-stops.js); they share the drawing helpers and the nitro treat of the vendors above
  const friend = createFriendStops({ env, signal, scene, car, game, pedestrians, walls2d, groundAt, hud, toast, burst, T, say, isNight, busy: () => !!S.ev, speed, driverPos, makeBeacon, addMarker, dropMarker, buildKiosk, nitroTreat, std, glowTex, vendorArt });
  const wanderer = createWanderer({ env, car, pedestrians, params, scene });   // the Sicilian Wanderer, a likeness cameo standing in the Vucciria (src/wanderer.js)
  X.wanderer = wanderer;   // src/job-wanderer.js
  if (params.has('debug') || params.has('event') || params.has('pedalo') || params.has('works')) preloadJobs();
  const api = { mode: 'free', setMode, update, stop, dispose, events, progress, busy: () => !!S.ev, state: S, pubs, rave, status, describe, ready, stand, arrive, preloadJobs };   // pubs and rave: src/drunk.js reads their doors and the stage
  if (params.has('debug')) window.__missions = { wanderer, S, slots, prog, polls, api, night, friend, vendors, calls, fares, food, races, pubs, secrets, X, director, rave, raves, horns, dump, dumps, pennas };
  return api;
}
