// Stops of three ideas of a Palermo friend of the owner (Nov 2026), built like the stigghiulari and the granita kiosk of src/missions.js (the shared helpers come in through `h`):
//   "Pezzo nni Ganci"            a small shopfront with a sign at each confirmed branch of the Ganci rosticceria: stop and you get a pezzo, a nitro treat as the stigghiola's (cooldown 50 s)
//   "A preghiera alla santuzza"  a wayside shrine at the foot of the stair of the Santuario di Santa Rosalia, and the Festino carro drawn as a landmark with its own prayer stop. Stay still in the ring
//                                for PRAY_S seconds: the wanted level and the neighbourhood's trouble are wiped ('pd-blessed', src/police.js), then a shared cooldown of COOL_S seconds
//   "Cornetto i menzannuatti"    two cornetto kiosks (the kiosk of U Barettu in src/missions.js, buildKiosk), shuttered by day, open from CORNETTO_HOURS[0] to [1]: seller, a small queue of night people,
//                                a glow, a pin on the minimap and a nitro treat while open
// Where each one stands and where that comes from: assets/missions/friend-places.json and docs/friend-places.md. The lines (all drafts): assets/missions/lines.json GANCI, PREGHIERA, CORNETTO.
// Each kind of stop registers KIND[kind] = { build(s), update(s, dt) } below. A stop is built when the lapa comes within BUILD_R of it (they are all in the whole-city tiles); the pins are there from the
// start. createFriendStops(h) -> { update(dt), stops, debug }
import * as THREE from 'three';
import { createSolidBatch as Bin, createVenueFootprints, createVendorStopUpdater, vendorMaterial } from './food-vendors.js';
import { trouble } from './danger.js';
import missionLinesData from '../assets/missions/lines.json' with { type: 'json' };
import friendPlacesData from '../assets/missions/friend-places.json' with { type: 'json' };

const { GANCI, PREGHIERA, CORNETTO } = missionLinesData;
const { GANCI_SITES, SANTUZZA, COOL_S, PRAY_S, CARRO, CORNETTO_HOURS, CORNETTI } = friendPlacesData;



const BUILD_R = 420;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];

export function createFriendStops(h) {
  const { env, scene, car, game, pedestrians, walls2d, groundAt, hud, toast, burst, T, say, busy, speed, driverPos, makeBeacon, addMarker, dropMarker, buildKiosk, nitroTreat, std, glowTex, vendorArt } = h;
  const ownsFootprints = !h.footprints, footprints = h.footprints || createVenueFootprints(walls2d);
  const stops = [], KIND = {};
  let disposed = false;
  const nightK = () => (game.time && Number.isFinite(game.time.night) ? game.time.night : 0);
  const headAt = s => () => ({ x: s.x, y: s.gy + 0.4, z: s.z });
  const ownMat = (c, r = 0.85, extra) => std(c, r, extra);

  const paint = id => vendorMaterial(vendorArt.storefront.materials[id]);
  const M = {
    cream: paint('cream'), ivory: ownMat('#f1e8d2', 0.8), marble: paint('marble'), red: paint('red'), wood: paint('wood'), dark: ownMat('#2a2420', 0.95), stone: ownMat('#c3b8a0', 0.95),
    gold: ownMat('#d4a73c', 0.45, { metalness: 0.5 }), rose: ownMat('#e0668f', 0.8), rose2: paint('rose2'), leaf: ownMat('#4f7a3a', 0.9), fry: paint('fry'), candle: ownMat('#f6efe0', 0.8),
    glass: paint('glass'), lamp: paint('lamp'), iron: paint('iron'),
    rosePink: ownMat('#c9507a', 0.8), pot: ownMat('#a8603a', 0.9),
  };
  const glowMat = (c0, op) => new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false, color: c0 });
  const glows = [];   // [{ s: sprite, day, night }]: warm glows that grow with the dark
  function addGlow(parent, x, y, z, sx, sy, day, nightOp, col = 0xffffff) { const s = new THREE.Sprite(glowMat(col, nightOp)); s.scale.set(sx, sy, 1); s.position.set(x, y, z); parent.add(s); const gl = { s, day, night: nightOp }; glows.push(gl); return gl; }
  const wallBox = (_px, _pz, wl, lx, lz) => footprints.add([lx[0], lz[0], lx[1], lz[1]], wl);

  // ---------------------------------------------------------------------------------------------------- a stop: where, the group, the ring, the pin
  function frame(o, kind, extra) {
    const [x, z] = env.proj(o.lat, o.lon);
    const th = Math.atan2(o.rx, o.rz) - Math.PI / 2, vx0 = Math.sin(th + Math.PI / 2), vz0 = Math.cos(th + Math.PI / 2), cs = Math.cos(th), sS = Math.sin(th);
    return { o, kind, x, z, th, vx0, vz0, wl: (a, b) => [x + a * cs + b * sS, z - a * sS + b * cs], gy: groundAt(x, z), built: false, g: null, cd: 0, ring: null, marker: null, shoutT: rand(2, 8), ...extra };
  }
  const place = s => { const g = new THREE.Group(); g.position.set(s.x, s.gy, s.z); g.rotation.y = s.th; scene.add(g); s.g = g; return g; };
  function stopRing(s, front, col, R = 4.5) { s.sx = s.x + s.vx0 * front; s.sz = s.z + s.vz0 * front; s.ring = makeBeacon(col, R, { beam: false }); s.ring.set(s.sx, s.sz); s.ring.show(true); }
  const dist = s => Math.hypot(s.sx - car.x, s.sz - car.z);
  // the nitro treat of a vendor-like stop: stop within 4.5 m of the ring at under 2.2 m/s, then 50 s before the next one; its cries are heard from `hear` m (the same rules as the stigghiola)
  const vendorUpdater = d_ => createVendorStopUpdater({
    car, velocity: speed, pin: d_.pin, hear: d_.hear, cry: d_.L.cry,
    eat: vendor => { nitroTreat(vendor, d_.title, T(d_.L.toast[0], d_.L.toast[1]), d_.L.serve); say(pick(d_.L.driver), driverPos, 2.0); },
    say, head: headAt, randomBetween: rand, randomChoice: pick,
  });

  // ---------------------------------------------------------------------------------------------------- Ganci: a shopfront on the kerb with a sign
  function placeStorefront(s) {
    const g = place(s), { footprint, light, seller, interaction } = vendorArt.storefront;
    vendorArt.buildStorefront(g, s.o.sign, s.o.sub, M);
    addGlow(g, ...light.at, ...light.size, ...light.opacity, light.color);
    const [vsx, vsz] = s.wl(...seller); s.cid = pedestrians.spawnScripted('vendor', vsx, vsz);
    if (s.cid >= 0) { pedestrians.attachTo(s.cid, out => { out.x = vsx; out.y = s.gy; out.z = vsz; out.th = Math.atan2(s.vx0, s.vz0); }); }
    const [x0, z0, x1, z1] = footprint;
    wallBox(s.x, s.z, s.wl, [x0, x1], [z0, z1]);
    stopRing(s, interaction.offset, interaction.color);
  }
  KIND.ganci = { build: placeStorefront, update: vendorUpdater({ pin: '#ff5a36', title: 'PEZZO NNI GANCI!', L: GANCI, hear: 40 }) };
  for (const o of GANCI_SITES) stops.push(frame(o, 'ganci', { marker: addMarker(...env.proj(o.lat, o.lon), '#ff5a36', 5, 'triangle', 'ganci'), label: 'ganci:' + o.id }));

  // ---------------------------------------------------------------------------------------------------- a statue of Santa Rosalia: robe, head, a crown of roses, arms open with roses in the hands
  function statue(B, x, y, z, k) {   // k: scale; y: the feet
    B.cyl(M.ivory, 0.12 * k, 0.4 * k, 1.5 * k, x, y + 0.75 * k, z);                                   // robe
    B.cyl(M.ivory, 0.2 * k, 0.12 * k, 0.28 * k, x, y + 1.6 * k, z);                                   // shoulders
    B.sph(M.marble, 0.15 * k, x, y + 1.88 * k, z);                                                    // head
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; B.sph(M.rosePink, 0.05 * k, x + Math.cos(a) * 0.16 * k, y + 2.0 * k, z + Math.sin(a) * 0.16 * k, {}, 6); }   // the crown of roses
    for (const sd of [-1, 1]) { B.cyl(M.ivory, 0.045 * k, 0.05 * k, 0.7 * k, x, y + 1.45 * k, z + sd * 0.3 * k, { rx: sd * 0.9 }); B.sph(M.rose, 0.08 * k, x, y + 1.2 * k, z + sd * 0.62 * k, {}, 6); }   // the open arms and a rose in each hand
    B.cyl(M.gold, 0.3 * k, 0.3 * k, 0.03 * k, x - 0.1 * k, y + 1.9 * k, z, { rz: Math.PI / 2 }, 14);    // the halo behind the head
  }
  function rosesPot(B, x, z, n = 6) { B.cyl(M.pot, 0.2, 0.15, 0.3, x, 0.15, z); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; B.sph(i % 2 ? M.rose : M.rose2, 0.1, x + Math.cos(a) * 0.14, 0.42 + (i % 3) * 0.04, z + Math.sin(a) * 0.14, {}, 6); } B.sph(M.leaf, 0.2, x, 0.38, z, { sy: 0.6 }, 6); }

  // the shrine of the Santuario: a niche with the statue, a candle rack, roses, a kneeler
  function buildShrine(s) {
    const g = place(s), B = Bin();
    B.box(M.stone, 1.9, 0.3, 1.9, 0, 0.15, 0);                                                        // plinth
    B.box(M.stone, 0.5, 2.7, 1.9, -0.55, 1.65, 0);                                                    // the wall with the niche
    B.box(M.dark, 0.1, 1.9, 0.95, -0.27, 1.55, 0); B.cyl(M.dark, 0.475, 0.475, 0.1, -0.27, 2.5, 0, { rz: Math.PI / 2 }, 14);   // the niche, with a round top (a dark backdrop for the statue)
    B.box(M.rosePink, 0.9, 0.12, 2.2, -0.5, 3.05, 0); B.box(M.gold, 0.12, 0.16, 0.12, -0.5, 3.2, 0);   // a little roof of rose-coloured tiles, a gold finial
    statue(B, -0.02, 0.3, 0, 0.9);
    B.box(M.iron, 0.55, 0.06, 1.3, 0.55, 0.78, 0); for (const sz of [-0.6, 0.6]) B.cyl(M.iron, 0.03, 0.03, 0.78, 0.55, 0.39, sz);          // the candle rack
    for (let i = 0; i < 9; i++) B.cyl(M.candle, 0.035, 0.035, 0.18, 0.4 + (i % 2) * 0.25, 0.9, -0.55 + i * 0.14);
    rosesPot(B, 0.1, -1.0); rosesPot(B, 0.1, 1.0);
    B.box(M.wood, 0.5, 0.42, 1.3, 1.45, 0.21, 0); B.box(M.wood, 0.5, 0.1, 1.3, 1.15, 0.55, 0);        // the kneeler: a low bench with a rest
    B.build(g);
    for (let i = 0; i < 9; i++) addGlow(g, 0.4 + (i % 2) * 0.25, 1.05, -0.55 + i * 0.14, 0.5, 0.5, 0.5, 1, 0xffa840);   // the flames
    addGlow(g, 0.6, 1.3, 0, 3.2, 2.2, 0.0, 0.5, 0xffb870);
    wallBox(s.x, s.z, s.wl, [-0.8, 1.7], [-1.1, 1.1]);
    stopRing(s, 3.6, '#f5d77a', 4);
  }

  // the carro: the Festino float, drawn from the long side (local x towards the road, z along it)
  function buildCarro(s) {
    const g = place(s), B = Bin();
    for (const sx of [-2.6, 2.6]) for (const sz of [-3.6, 3.6]) { B.cyl(M.wood, 1.15, 1.15, 0.4, sx, 1.15, sz, { rz: Math.PI / 2 }, 16); B.cyl(M.gold, 0.35, 0.35, 0.5, sx, 1.15, sz, { rz: Math.PI / 2 }, 10); }   // four big wheels
    B.box(M.wood, 0.35, 0.35, 3.4, 0, 0.9, -7.4);                                                      // the draw-bar
    B.box(M.red, 5.6, 1.1, 11.4, 0, 1.6, 0); B.box(M.gold, 5.75, 0.14, 11.55, 0, 2.2, 0); B.box(M.gold, 5.75, 0.14, 11.55, 0, 1.05, 0);     // the base: red with gold trim
    B.box(M.ivory, 4.6, 3.0, 8.8, 0, 3.7, 0);                                                          // first tier
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) { B.cyl(M.gold, 0.18, 0.18, 3.0, sx * 2.35, 3.7, -4.0 + i * 1.6, {}, 8); B.box(M.rosePink, 0.06, 1.9, 1.15, sx * 2.32, 3.7, -3.2 + i * 1.6); }   // gilded pilasters, rose panels between
    B.box(M.gold, 5.0, 0.25, 9.2, 0, 5.32, 0);                                                         // cornice
    B.box(M.ivory, 3.4, 2.4, 6.2, 0, 6.65, 0);                                                         // second tier
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) B.cyl(M.gold, 0.15, 0.15, 2.4, sx * 1.7, 6.65, -2.6 + i * 1.3, {}, 8);
    B.box(M.gold, 3.8, 0.22, 6.6, 0, 7.96, 0);
    B.cyl(M.stone, 2.3, 2.3, 0.25, 0, 8.2, 0, {}, 20);                                                 // the round temple: a platform, eight columns, a ring, a dome
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; B.cyl(M.gold, 0.12, 0.12, 2.2, Math.cos(a) * 1.75, 9.4, Math.sin(a) * 1.75, {}, 8); }
    B.cyl(M.gold, 2.05, 2.05, 0.25, 0, 10.6, 0, {}, 20);
    B.sph(M.ivory, 1.9, 0, 10.7, 0, { sy: 0.75 }, 16); B.cyl(M.gold, 0.1, 0.1, 0.9, 0, 12.4, 0);
    statue(B, 0, 8.2, 0, 1.0);                                                                         // Santa Rosalia inside the temple, under the dome, roses at her hands
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) statue(B, sx * 2.0, 2.3, sz * 4.3, 0.55);       // four little saints at the corners of the first tier
    for (let i = 0; i < 22; i++) for (const sx of [-1, 1]) { B.sph(i % 3 ? M.rose : M.rose2, 0.2, sx * 2.9, 2.55, -5.3 + i * 0.5, {}, 6); if (i % 2) B.sph(M.leaf, 0.14, sx * 2.9, 2.35, -5.05 + i * 0.5, {}, 5); }   // garlands of roses along the base
    for (let i = 0; i < 18; i++) for (const sx of [-1, 1]) B.sph(M.lamp, 0.07, sx * 2.55, 5.5, -4.4 + i * 0.52, {}, 5);   // bulbs along the cornice (basic: they glow)
    B.build(g);
    for (let i = 0; i < 5; i++) addGlow(g, 0, 4 + i * 1.6, 0, 7, 3.2, 0.0, 0.35, 0xffc890);
    wallBox(s.x, s.z, s.wl, [-3.0, 3.0], [-5.9, 5.9]);
    stopRing(s, 6.8, '#f5d77a', 4.5);
  }

  // the prayer: stay still in the ring for PRAY_S seconds; the blessing wipes the wanted level (src/police.js) and the neighbourhoods' trouble (src/danger.js), then COOL_S seconds for both stops
  let blessCd = 0;
  function bless(s) {
    blessCd = COOL_S; s.pt = 0; s.said = false;
    const hadHeat = !!(env.traffic && env.traffic.debug && env.traffic.debug.police && env.traffic.debug.police.level() > 0), tr = trouble(), hadTrouble = tr.score > 0 || tr.stage > 1;
    dispatchEvent(new CustomEvent('pd-blessed'));   // src/police.js is listening (it also clears the neighbourhood score)
    if (hadHeat || hadTrouble) toast(PREGHIERA.toastDone[0], T(PREGHIERA.toastDone[1][0], PREGHIERA.toastDone[1][1]));
    else { car.nos = Math.min(car.nosMax, car.nos + 0.4); car.nosLock = false; toast(PREGHIERA.toastNone[0], T(PREGHIERA.toastNone[1][0], PREGHIERA.toastNone[1][1])); }
    burst(); say(pick(PREGHIERA.amen), driverPos, 0.6);
  }
  function updatePray(s, dt) {
    const inRing = dist(s) < 5.2 && speed() < 1.4 && !busy();
    s.ring.u.uAlpha.value = blessCd > 0 ? 0.25 : 1;
    if (!inRing) { s.pt = Math.max(0, s.pt - dt * 2); if (s.pt === 0) s.said = false; return; }
    if (blessCd > 0) { s.pt += dt; if (s.pt > 0.8) hud.set({ label: T('Preghiera', 'Prayer'), title: PREGHIERA.title, sub: T(PREGHIERA.cool[0], PREGHIERA.cool[1]) + ' ' + Math.ceil(blessCd) + ' s', time: '', frac: null, target: null }); return; }
    if (!s.said) { s.said = true; say(pick(PREGHIERA.pray), driverPos, 0.3); }
    s.pt += dt;
    hud.set({ label: T('Preghiera', 'Prayer'), title: PREGHIERA.title, sub: T('Fermati e prega', 'Stay still and pray'), time: '', frac: Math.min(1, s.pt / PRAY_S), target: null });
    if (s.pt >= PRAY_S) bless(s);
  }
  KIND.shrine = { build: buildShrine, update: updatePray, tick: dt => { blessCd = Math.max(0, blessCd - dt); } };
  KIND.carro = { build: buildCarro, update: updatePray, radius: 700 };
  const shrine = frame(SANTUZZA, 'shrine', { marker: addMarker(...env.proj(SANTUZZA.lat, SANTUZZA.lon), '#f5d77a', 5, 'diamond', 'shrine'), label: 'pray:' + SANTUZZA.id, pt: 0, said: false });
  stops.push(shrine);
  if (CARRO.on) stops.push(frame(CARRO, 'carro', { marker: addMarker(...env.proj(CARRO.lat, CARRO.lon), '#f5d77a', 5, 'diamond', 'carro'), label: 'pray:' + CARRO.id, pt: 0, said: false }));

  // ---------------------------------------------------------------------------------------------------- cornetto kiosks: shuttered by day, open at night (CORNETTO_HOURS, game hours, wrapping midnight)
  const NIGHT_PEOPLE = ['nightboy', 'nightgirl', 'nightboy2', 'nightgirl2', 'nightgirl3'];
  const hourNow = () => (game.time && Number.isFinite(game.time.hour) ? game.time.hour : null);
  const inHours = (hr, [a, b]) => hr != null && (a <= b ? hr >= a && hr < b : hr >= a || hr < b);
  function buildCornetto(s) {
    const o = s.o, kiosk = buildKiosk({ id: o.id, marker: { color: '#ffb347' }, sign: [o.sign, '', '#8c1f22'], accent: '#8c1f22', hot: true, shutter: true, late: true, skin: 'vendor', ring: '#ffb347' }, s.x, s.z, s.th);
    s.k = kiosk; s.g = kiosk.g; s.ring = kiosk.ring; s.sx = kiosk.sx; s.sz = kiosk.sz;
    s.glow = addGlow(kiosk.g, 1.9, 1.6, 0, 6.5, 3.4, 0, 1, 0xffb86a);
    s.ground = addGlow(kiosk.g, 3.6, 0.6, 0, 9, 5, 0, 0.5, 0xffa850);   // a warm pool of light on the ground in front
    setOpen(s, s.open, true);
  }
  function setOpen(s, on, force) {
    if (!force && s.open === on) return;
    s.open = on;
    if (on && !s.marker) s.marker = addMarker(s.x, s.z, '#ffb347', 5, 'triangle', 'friend');
    if (!on && s.marker) { dropMarker(s.marker); s.marker = null; }
    if (!s.built) return;
    const k = s.k;
    k.parts.shutter.visible = !on; k.parts.lamp.visible = on; s.glow.s.visible = s.ground.s.visible = on; s.ring.show(on);
    if (on && k.cid < 0) k.cid = k.mkSeller();
    if (!on && k.cid >= 0) { pedestrians.remove(k.cid); k.cid = -1; }
    for (const id of s.queue) pedestrians.remove(id); s.queue = [];
    if (on) for (let i = 0; i < 4; i++) {   // a small queue on the kerb beside the hatch, facing it
      const [qx, qz] = k.wl(2.4, 2.5 + i * 0.85), id = pedestrians.spawnScripted(pick(NIGHT_PEOPLE), qx, qz);
      if (id >= 0) { pedestrians.face(id, k.x + k.vx0 * 1.0, k.z + k.vz0 * 1.0); s.queue.push(id); }
    }
  }
  function updateCornettoHours(s, dt) {
    s.slowT = (s.slowT || 0) - dt; if (s.slowT <= 0) { s.slowT = 1; setOpen(s, inHours(hourNow(), CORNETTO_HOURS)); }   // the hours are looked at once a second
    if (s.open && s.built) updateCornetto(s, dt);
  }
  const updateCornetto = vendorUpdater({ pin: '#ffb347', title: 'CORNETTU!', L: CORNETTO, hear: 45 });
  KIND.cornetto = { build: buildCornetto, update: updateCornettoHours, always: true };
  for (const o of CORNETTI) stops.push(frame(o, 'cornetto', { marker: null, open: false, queue: [], label: 'cornetto:' + o.id }));

  // ---------------------------------------------------------------------------------------------------- update
  // On a Festino night the carro is out in the procession (src/job-festino.js says so with 'pd-festino', detail true or false): the one on the lawn is away, with its ring and its pin.
  // There is one carro: the owner's ruling of 22 Nov 2026.
  let carroOut = false; addEventListener('pd-festino', e => { carroOut = !!e.detail; }, { signal: h.signal });
  let slowT = 0;
  function update(dt) {
    if (disposed) return;
    const nk = nightK();
    for (const gl of glows) { const op = gl.day + (gl.night - gl.day) * nk; if (gl.s.material.opacity !== op) gl.s.material.opacity = op; }
    for (const k of Object.values(KIND)) if (k.tick) k.tick(dt);
    slowT -= dt;
    if (slowT <= 0) { slowT = 1; for (const s of stops) if (s.built && s.g) { const gy = groundAt(s.x, s.z); if (Math.abs(gy - s.gy) > 0.25) { const m = s.g.userData.leanMover; if (m) { m.box[4] += gy - s.gy; m.box[5] += gy - s.gy; } s.gy = gy; s.g.position.y = gy; } } }   // the terrain refines as tiles stream in
    for (const s of stops) {
      const K = KIND[s.kind];
      if (!s.built && Math.hypot(car.x - s.x, car.z - s.z) < (K.radius || BUILD_R)) {
        s.built = true; s.gy = groundAt(s.x, s.z); s.out = null;
        try { K.build(s); } catch (e) { console.warn('[friend-stops] build', s.label, e); }
      }
      if (s.kind === 'carro') {
        if (s.out !== carroOut) { s.out = carroOut; if (s.g) s.g.visible = !carroOut; if (s.ring) s.ring.show(!carroOut); if (carroOut && s.marker) { dropMarker(s.marker); s.marker = null; } else if (!carroOut && !s.marker) s.marker = addMarker(s.x, s.z, '#f5d77a', 5, 'diamond', 'carro'); }
        if (carroOut) continue;
      }
      if (s.built || K.always) K.update(s, dt);
    }
  }
  function dispose() {
    if (disposed) return null;
    disposed = true;
    const actors = new Set(), ownedRoot = new THREE.Group();
    for (const stop of stops) {
      if (stop.cid >= 0) actors.add(stop.cid);
      if (stop.k?.cid >= 0) actors.add(stop.k.cid);
      for (const id of stop.queue || []) if (id >= 0) actors.add(id);
      stop.cid = -1;
      if (stop.k) stop.k.cid = -1;
      if (stop.queue) stop.queue.length = 0;
      if (stop.g) { scene.remove(stop.g); ownedRoot.add(stop.g); stop.g = null; }
      stop.built = false;
    }
    for (const id of actors) pedestrians.remove(id);
    scene.remove(ownedRoot);
    if (ownsFootprints) footprints.dispose();
    return { root: ownedRoot, materials: Object.values(M) };
  }
  return { update, dispose, stops, debug: { bless: () => { if (!disposed) { blessCd = 0; bless(shrine); } }, cd: () => blessCd, shrine } };
}
