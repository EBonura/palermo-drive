import { avatarsEnabled, remoteDriver } from './remote-driver.js';
import { vehicleTypeForStreetModel } from './street-codes.js';
import { drivenWheels } from '../vehicles/wheel-motion.js';
// Other players drawn in the world: their own vehicle (a lapa unless the feed names another) with a name tag and a minimap dot, positions interpolated from a few snapshots.
// Used by src/online/online.js. They feed it: ensure(id), setInfo(r, name, livery[, vehicle]), addSnap(r, snap),
// retire(r) / remove(id) when somebody leaves; the owner calls update(dt, now) every frame.
// A snapshot is { t (performance.now), x, z, th, v, steer, roll, lean, fl }: fl bit0 nitro. A snapshot with ts (the sender's own clock, ms) also has k (the curvature of its
// path, 1/m) and a (its acceleration, m/s2): the sender sends it only when the car's path stops following predict() (src/online/predict.js, src/online/online.js), so the receiver draws it just behind
// its latest snapshot, carried on by predict(), and its buffer follows the network's jitter, not the time between snapshots.
import { VehicleRoot } from '../vehicles/detail.js';
import * as THREE from 'three';
import { driverFacing, putDriverWalk, putDriverPose } from '../garage/driver-sheet.js';
import { LIVERIES as ALL_LIVERIES } from '../garage/garage.js';
import { predict } from './predict.js';
import { createSlap } from '../sciarra/slap.js';
import { sfx } from '../audio/sfx.js';
import { LPC_PX, LPC_GROUND } from '../../assets/peds/lpc/cast.js';
import { unpackLook } from '../sciarra/look-wire.js';
import { driver } from '../garage/driver.js';   // the crowd's scale: another player on foot is the size of everybody else on foot (src/main.js pedestrian)

const DELAY = 150;             // interpolation buffer, ms: the least. Each remote's own buffer follows how often its snapshots really come (gap and jitter, below), so a car
const JIT_CAP = 400;           // ms: a snapshot later than this says the line stood still, not that it is uneven, and must not hold the buffer at its longest for half a minute after
const DELAY_MAX = 400;         // at most this far behind: every link is direct or through TURN at the full rate (the 3 a second relay fallback is gone), so a longer buffer only adds lag
const EXTRAP = 250;            // longest extrapolation, ms (or one and a half times the usual gap between snapshots, if longer, up to EXTRAP_MAX)
const EXTRAP_MAX = 800;
const DELAY_SYNC = 30;         // the least buffer for a car with the sender's clock (ts): the latest snapshot is carried on by predict(), so the buffer only takes the network's jitter
const EXTRAP_SYNC = 1500;      // how far predict() carries such a car past its latest snapshot (the sender sends at least once a second while moving, src/online/online.js)
const SMOOTH = 0.2;            // seconds: when a new snapshot moves the path (a guess that was wrong, a late one), the car glides to it over about this long instead of jumping
const FADE = 0.5;              // seconds
const TAU = Math.PI * 2;
const PINK = '#ff6fae', PINK_D = '#e8559a';
// How another player is marked from afar: the name high above them (PM_H m), bigger and seen through buildings, with a cone of light from it down to them
// (2, the owner's choice, 21 Nov 2026). ?pmark=1 a dotted line instead, 3 the dots and a ring on the ground, 0 the old low tag.
const PMQ = new URLSearchParams(location.search).get('pmark'), PMARK = PMQ === null ? 2 : +PMQ, PM_H = 7;
export const PLAYER_DOT = '#00e1ff';   // other players on the maps: a cyan RING, a colour and a shape nothing else on the minimap or the big map uses (mission marks are filled green, orange, yellow, purple and pink discs, diamonds, triangles and crosses)

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrapPI = a => a - TAU * Math.floor((a + Math.PI) / TAU);


export function createRemotes(env) {
  const { scene, camera, groundY, raisedMask, CURB, vehicle, mapMarkers } = env;
  const remotes = new Map(), dying = [];

  function addSnap(r, s) {
    if (s.ts !== undefined) return addSync(r, s);
    const l = r.snaps[r.snaps.length - 1];
    s.arr = s.t;
    let before = null;
    if (r.sync) { r.sync = false; r.gap = 0; }   // the sender's clock stopped coming (its fast channel closed): back to arrival times
    if (l) {
      const gap = s.t - l.arr, d = Math.hypot(s.x - l.x, s.z - l.z);
      // when it was really there: the arrival time carries the network's jitter (on the relays tens of ms in a gap of 300), which would show as a car that surges and brakes.
      // A moving car tells us itself: the distance it went at the speed it reported. Kept within a little of the arrival, so an error cannot add up
      const v = (Math.abs(l.v) + Math.abs(s.v)) / 2;
      if (gap > 150 && v > 3 && d < 25 + 0.045 * gap) s.t = Math.max(l.t + 30, clamp(l.t + d / v * 1000, s.arr - 120, s.arr + 60));
      if (d > 25 + 0.045 * gap) r.snaps.length = 0; // teleport (respawn, or came back from far away)
      else { if (r.model) before = sample(r, s.arr); if (gap > 300 && Math.abs(l.v) < 0.5) r.snaps.push({ ...l, t: Math.max(l.t + 1, s.t - 100) }); }   // it sat still until just now
      if (gap > 0 && gap < 3000) {   // how often snapshots come, and how unevenly: one late snapshot raises the jitter at once, and it comes down slowly, so the buffer is ready for the next one
        if (!r.gap) { r.gap = gap; r.jit = gap * 0.2; } else { const dev = Math.min(JIT_CAP, Math.abs(gap - r.gap)); r.jit += (dev - r.jit) * (dev > r.jit ? 0.3 : 0.02); r.gap += (gap - r.gap) * 0.1; }
      }
    }
    r.snaps.push(s); if (r.snaps.length > 16) r.snaps.shift();
    r.have = true;
    // where the car is drawn must not jump because a snapshot arrived (a guess that was off, or a late one): the difference goes into an offset that fades over SMOOTH seconds. A teleport is not smoothed
    if (before) {
      const after = sample(r, s.arr);
      r.ox += before.x - after.x; r.oz += before.z - after.z; r.oth += wrapPI(before.th - after.th);
      if (Math.hypot(r.ox, r.oz) > 12) r.ox = r.oz = r.oth = 0;
    } else r.ox = r.oz = r.oth = 0;
  }

  // A snapshot with the sender's clock: its time is the sender's, moved onto ours by the smallest delay seen in the last 10 to 20 s (the fastest a message went), so the
  // network's jitter is the lateness of a snapshot over that, and the buffer is sized from it. The time between snapshots does not matter: past the latest one predict() goes on.
  function addSync(r, s) {
    s.arr = s.t;
    const o = s.arr - s.ts;
    if (!r.sync) { r.sync = true; r.offA = r.offB = o; r.offT = s.arr; r.jit = 10; }   // the buffer comes down from where it was at follow()'s pace, never with a jump
    if (s.arr - r.offT > 10000) { r.offB = r.offA; r.offA = o; r.offT = s.arr; }   // two windows, so a lasting change of the path's delay is taken within 20 s
    r.offA = Math.min(r.offA, o);
    const off = Math.min(r.offA, r.offB), late = Math.min(JIT_CAP, o - off);
    r.jit += (late - r.jit) * (late > r.jit ? 0.3 : 0.03);
    s.t = s.ts + off;
    const l = r.snaps[r.snaps.length - 1];
    let before = null;
    if (l) {
      const gap = s.t - l.t, d = Math.hypot(s.x - l.x, s.z - l.z);
      if (gap <= 0) return;   // older than what we have (the channel does not keep the order)
      if (d > 25 + 0.045 * gap) r.snaps.length = 0;   // teleport
      else { if (r.model) before = sample(r, s.arr); if (gap > 300 && Math.abs(l.v) < 0.5) r.snaps.push({ ...l, t: Math.max(l.t + 1, s.t - 100) }); }
    }
    r.snaps.push(s); if (r.snaps.length > 16) r.snaps.shift();
    r.have = true;
    if (before) {
      const after = sample(r, s.arr);
      r.ox += before.x - after.x; r.oz += before.z - after.z; r.oth += wrapPI(before.th - after.th);
      if (Math.hypot(r.ox, r.oz) > 12) r.ox = r.oz = r.oth = 0;
    } else r.ox = r.oz = r.oth = 0;
  }

  const flameGeo = new THREE.ConeGeometry(0.1, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

  function tagTexture(name) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 30px system-ui,-apple-system,sans-serif';
    g.font = f; const w = Math.ceil(g.measureText(name).width) + 30, h = 46;
    c.width = Math.max(w, 60); c.height = h;
    g.font = f; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(13,7,9,0.72)'; g.beginPath(); g.roundRect ? g.roundRect(1.5, 1.5, c.width - 3, h - 3, 12) : g.rect(1.5, 1.5, c.width - 3, h - 3); g.fill();
    g.strokeStyle = PINK_D; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.fillText(name, 15, h / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    return t;
  }

  // A speech bubble: white, rounded, dark text, with a tail pointing down at the car (the name tag stays the dark pink pill)
  function bubbleTexture(text) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 34px system-ui,-apple-system,sans-serif', tail = 22, pad = 22, bh = 62;
    g.font = f; const bw = Math.max(Math.ceil(g.measureText(text).width) + pad * 2, 90);
    c.width = bw + 8; c.height = bh + tail + 8;
    const x = 4, y = 4, r = 22, mx = c.width / 2;
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + bw - r, y); g.quadraticCurveTo(x + bw, y, x + bw, y + r); g.lineTo(x + bw, y + bh - r); g.quadraticCurveTo(x + bw, y + bh, x + bw - r, y + bh);
    g.lineTo(mx + 14, y + bh); g.lineTo(mx, y + bh + tail); g.lineTo(mx - 14, y + bh); g.lineTo(x + r, y + bh); g.quadraticCurveTo(x, y + bh, x, y + bh - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
    g.fillStyle = '#fffaf0'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#1b0f14'; g.lineJoin = 'round'; g.stroke();
    g.font = f; g.fillStyle = '#1b0f14'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, mx, y + bh / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    return t;
  }

  function makeRemote(id) {
    const marker = { x: 0, z: 0, color: PLAYER_DOT, size: 5, shape: 'ring', player: true, name: '' };   // name: plain text, drawn with fillText by the maps
    return { id, name: '', livery: -1, far: false, info: null, snaps: [], have: false, gap: 0, jit: 0, delay: DELAY, ox: 0, oz: 0, oth: 0, qx: 0, qz: 0, hq: false, model: null, type: '', tag: null, flames: null, marker, alpha: 0, target: 1, lift: 0, y: 0, shadow: true, fadeMats: null, spin: 0, shown: false };
  }
  // liv indexes the livery list of `type` (a vehicle id); without a type it is the old relay call: the local vehicle's list, drawn as a lapa.
  // Both come from the network, so an unknown vehicle is a lapa and an unknown livery is the first one of its vehicle.
  // On foot or in a stolen street vehicle (src/online/street-codes.js): a model with the few fields the rest of this file reads from a vehicle's
  const fakeModel = (root, meshes, pose, dispose) => ({ root, tilt: root, A: {}, tpl: { spec: { tiltPivot: [0, 0, 0] } }, wheels: [], meshes, pose, dispose });
  function streetModel(model, hex, travel) {   // the traffic's own geometry and material for that model (src/traffic/traffic.js streetLook), in the colour the sender's one had
    const look = env.traffic?.streetLook?.(model); if (!look) return null;
    const root = new VehicleRoot(), m4 = new THREE.Matrix4(), owned = [], parts = [];
    const body = new THREE.InstancedMesh(look.geometry, look.material, 1); body.setMatrixAt(0, m4); body.setColorAt(0, new THREE.Color(hex)); body.frustumCulled = false; body.castShadow = true; root.add(body); root.track(body); parts.push(body);
    for (const part of look.extras) {
      let g = part.geometry;
      if (part.row !== undefined) { g = g.clone(); g.setAttribute('row', new THREE.InstancedBufferAttribute(new Float32Array([part.row]), 1)); owned.push(g); }
      const x = new THREE.InstancedMesh(g, part.material, 1); x.setMatrixAt(0, m4); x.frustumCulled = false; root.add(x); parts.push(x);
    }
    const type = vehicleTypeForStreetModel(model);
    root.userData.ownedGeometries = owned;
    vehicle.fitStreetKit?.(root, { ...look, color: new THREE.Color(hex) }, type, travel || {});
    const wheels=drivenWheels(body);
    const fm = fakeModel(root, [body], p => wheels?.pose.set(p.metres,p.steer), () => { wheels?.dispose(); for (const x of parts) x.dispose(); for (const g of owned) g.dispose(); });
    // Use the actual shell's recessed panes and front seat. Two-wheelers
    // use their Garage saddle spot without constructing a spare vehicle.
    fm.streetId = model; fm.type = type;
    if (avatarsEnabled) return fm;
    const hip = look.geometry.userData.seats?.[0];
    if (hip || type === 'vespa' || type === 'motorino' || type === 'scooterone') {
      fm.driver = root;
      fm.type = type;
      driver.dress(fm, false, hip);
      fm.driverMesh.frustumCulled = true;
    }
    return fm;
  }
  // a person: the on-foot sprite sheet of src/garage/driver.js (idle front, side, back, then four walking steps of each), a look made up from the player's name so it stays the same
  let composer = null;
  const seeded = str => { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
  // the player's own Autista when its 7 bytes came (src/online/appearance.js), else a look made up from the name
  const specFor = (look, name, manifest) => composer.cleanSpec((look && unpackLook(look, manifest)) || composer.randomSpec(seeded(name)));
  // Keep the nine swing cells off the GPU until the first swing. A
  // late swing composition must never re-upload the fifteen walking cells.
  function personSheet(cells) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 64 * cells, height: 64 });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }
  function personModel(name, look) {
    const FRAME = 64, tex = personSheet(15);
    const S = FRAME * LPC_PX, geo = new THREE.PlaneGeometry(S, S).translate(0, S / 2 - LPC_GROUND * LPC_PX, 0), uv = geo.attributes.uv;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3;
    mesh.visible = false; // no blank sheet while the appearance is loading
    const root = new THREE.Group(); root.add(mesh);
    let gone = false, walk = 0, lastT = 0, cell = -1, flip = null, swingAt = -1, swingMap = null;
    (async () => {
      composer = composer || await import('../garage/driver-compose.js'); const manifest = await composer.loadManifest();
      const spec = specFor(look, name, manifest), out = await composer.compose(spec, { includeWalk: true, includeSeat: false }); if (gone) return;
      putDriverWalk(tex.image.getContext('2d'), out.idle, out.walk);
      mesh.visible = true;
      const hit = await composer.composeSlap(spec); if (gone || !hit) return;
      swingMap = personSheet(9);
      const g = swingMap.image.getContext('2d');
      hit.forEach((pose, ph) => putDriverPose(g, pose, ph));
    })().catch(e => console.warn('[online] walker sprite', e));
    const pose = ({ speed, t }) => {
      const dt = lastT ? Math.min(0.1, Math.max(0, t - lastT)) : 0; lastT = t;
      const moving = speed > 0.12; walk += dt * (moving ? Math.min(1.5, speed / 1.45) : 0);
      const th = root.rotation.y, a = Math.atan2(camera.position.x - root.position.x, camera.position.z - root.position.z);
      mesh.rotation.y = a - th;   // the picture faces the camera; which side of the person it shows follows the way they face
      const facing = driverFacing(a, th), dir = Math.abs(facing), fl = facing < 0;
      let c = moving ? 3 + (Math.floor(walk * 4) % 4) * 3 + dir : dir;
      if (swingAt === 0) swingAt = t;
      if (swingAt > 0) { const u = t - swingAt; if (u >= 0.34) swingAt = -1; else if (swingMap) c = 15 + (u < 0.08 ? 0 : u < 0.255 ? 1 : 2) * 3 + dir; }
      if (c !== cell || fl !== flip) {
        const hitting = c >= 15, cells = hitting ? 9 : 15, frame = hitting ? c - 15 : c;
        // Fades temporarily replace the material with a clone. Keep both in sync.
        mesh.material.map = mat.map = hitting ? swingMap : tex;
        const u0 = frame / cells, u1 = (frame + 1) / cells, l = fl ? u1 : u0, rr = fl ? u0 : u1;
        uv.setXY(0, l, 1); uv.setXY(1, rr, 1); uv.setXY(2, l, 0); uv.setXY(3, rr, 0);
        uv.needsUpdate = true; cell = c; flip = fl;
      }
    };
    const model = fakeModel(root, [mesh], p => { pose(p); mesh.rotation.z = p.lean || 0; }, () => { gone = true; geo.dispose(); mat.dispose(); tex.dispose(); swingMap?.dispose(); });
    model.swing = () => { swingAt = 0; };
    return model;
  }

  // another player's CAFUḌḌA: the same hand and burst as ours, one at a time for everybody, quieter with distance
  let hand = null, swinger = null;
  function swing(r) {
    const m = r?.model; if (!m?.swing || (swinger && hand.busy())) return;
    hand = hand || createSlap({ scene, camera, solid: avatarsEnabled });
    const k = clamp(1 - Math.hypot(m.root.position.x - camera.position.x, m.root.position.z - camera.position.z) / 40, 0, 1);
    const at = () => { const p = m.root.position, th = m.root.rotation.y; if (k > 0) sfx('slap', k); return { x: p.x + Math.sin(th) * 1.1, y: p.y + 1.25, z: p.z + Math.cos(th) * 1.1 }; };
    if (hand.start(at)) { swinger = r; m.swing(); if (k > 0) sfx('swish', k); }
  }

  // The driver in another player's vehicle is that player's own Autista once its 7 bytes have come (src/online/appearance.js): the seated pictures replace the stock man's on this one vehicle
  function seat(r, look) {
    const key = look ? Array.from(look).join() : '', m = r.model; if (!m || !m.driverMesh || (r.seatFor && r.seatFor.m === m && r.seatFor.key === key)) return;
    r.seatFor = { m, key }; if (!look) return;
    (async () => {
      composer = composer || await import('../garage/driver-compose.js'); const manifest = await composer.loadManifest();
      const out = await composer.compose(specFor(look, '', manifest), { includeWalk: false });
      if (r.model !== m || !r.seatFor || r.seatFor.key !== key || !out.idle) return;
      const tex = driver.seatTexture(out.idle); r.seatTex?.dispose(); r.seatTex = tex; m.driverMesh.material.map = tex; m.driverMesh.material.needsUpdate = true;
    })().catch(e => console.warn('[online] seated driver', e));
  }
  function walker(r,name,look) {
    if (!avatarsEnabled) return personModel(name,look);
    // The empty root carries tags, bubbles and the gameplay transform.
    const model=fakeModel(new THREE.Group(),[],()=>{},()=>{});
    model.swing=()=>r.avatar?.swing();
    return model;
  }
  function clearAvatar(r) {
    r.avatar?.dispose();
    r.avatar=null;
  }
  function setInfo(r, name, liv, type, parts, look) {
    r.info = [name, liv, type, parts, look];
    if (r.far) { r.name = name; r.marker.name = name; return; }   // a player far away is a dot with a name on the maps, not a car: nothing is built until setFar(r, false)
    const special = type === 'foot' || (typeof type === 'string' && type.startsWith('street:'));
    const vt = special ? type : type && ALL_LIVERIES[type] && type !== 'sulky' ? type : 'calessino', list = special ? null : type ? ALL_LIVERIES[vt] : vehicle.LIVERIES;
    const lid = special ? '' : typeof liv === 'string' ? liv : (list && list[liv] && list[liv].id) || ALL_LIVERIES[vt][0].id;   // a string is a custom paint (src/online/appearance.js), cleaned by cleanLook
    const pk = (parts ? Object.keys(parts).sort().map(k => k + parts[k]).join() : '') + (!avatarsEnabled && vt === 'foot' && look ? '|' + Array.from(look).join() : '');   // parts from the network were cleaned for this vehicle by the caller (garage.partsFromCodes)
    if (r.livery !== liv || r.type !== vt || r.pk !== pk || !r.model) {
      const old = r.model;
      // (the old one comes off the street too: a person's and a street vehicle's dispose() only frees them, and the person was left standing where they had got in, for good)
      if (old) { old.root.remove(...old.root.children.filter(c => c === r.tag || (r.bubble && c === r.bubble.sprite) || c === r.badge)); scene.remove(old.root); clearFade(r); old.dispose(); r.seatTex?.dispose(); r.seatTex = null; r.seatFor = null; }
      r.livery = liv; r.type = vt; r.pk = pk;
      const own = () => vehicle.buildVehicleModel ? vehicle.buildVehicleModel({ type: special ? 'calessino' : vt, livery: special ? ALL_LIVERIES.calessino[0].id : lid, parts: special ? {} : parts || {} },false,avatarsEnabled) : vehicle.buildLapa(lid);
      r.model = vt === 'foot' ? walker(r,name,look) : special ? streetModel(vt.slice(7), liv, parts) || own() : own();   // a street model this game does not have: the lapa, as for any unknown vehicle
      if (r.model) {
        r.model.root.visible = r.shown; scene.add(r.model.root);   // a rebuilt model of a car that is already on the street stays on it
        const A = r.model.A, tp = r.model.tpl.spec.tiltPivot, ex = A.exh ? (A.kind === 'bike' ? A.exh.slice(0, 1) : A.exh) : [];
        r.flames = ex.map(([x, y, z]) => { const m = new THREE.Mesh(flameGeo, flameMat); m.position.set(x - tp[0], y - tp[1], z - tp[2] - 0.2); m.visible = false; m.frustumCulled = false; r.model.tilt.add(m); return m; });
        if (r.tag) r.model.root.add(r.tag);
        if (r.bubble) r.model.root.add(r.bubble.sprite);
        r.shadow = true; r.model.root.batch?.drop(); for (const me of r.model.meshes) me.userData.sh = me.castShadow;
      }
    }
    if (!avatarsEnabled && r.model && vt !== 'foot') seat(r, look);
    if (avatarsEnabled) {
      const key=look ? Array.from(look).join() : name;
      if (key!==r.avatarKey) {
        r.avatarKey=key;
        r.avatarDirty=true;
      }
    }
    if (name !== r.name || !r.tag) {
      r.name = name; r.marker.name = name;
      if (r.tag) { r.tag.material.map.dispose(); r.tag.material.dispose(); r.model && r.model.root.remove(r.tag); }
      const map = tagTexture(name || '?');
      r.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
      r.tag.scale.set(0.066 * map.image.width / map.image.height, 0.066, 1);
      r.tag.position.set(0, 2.55, 0); r.tag.renderOrder = 20;
      if (PMARK) { r.tag.position.y = PM_H; r.tag.scale.multiplyScalar(1.35); r.tag.center.set(0.5, 0); r.tag.material.depthTest = false; }
      if (r.model) r.model.root.add(r.tag);
    }
  }

  // far: true takes the car and the name tag away (the dot on the maps stays), false brings them back, fading in. Used by src/online/online.js for players far from the camera.
  function setFar(r, far) {
    if (!r || r.far === far) return;
    r.far = far;
    if (far) {
      clearAvatar(r); clearBubble(r); clearBadge(r); clearMark(r);
      if (r.model) { scene.remove(r.model.root); clearFade(r); if (r.model.dispose) r.model.dispose(); r.model = null; r.flames = null; r.seatTex?.dispose(); r.seatTex = null; r.seatFor = null; }
      if (r.tag) { r.tag.material.map.dispose(); r.tag.material.dispose(); r.tag = null; }
      r.livery = -1; r.type = '';
    } else if (r.info) { r.alpha = 0; setInfo(r, ...r.info); }
  }

  // A late appearance packet can replace a still-fading model. Restore
  // shared materials before disposal or returning its parts to the pool.
  function clearFade(r) {
    if (!r.fadeMats) return;
    for (const [mesh, original, clone] of r.fadeMats) {
      mesh.material = original;
      clone.dispose();
    }
    r.fadeMats = null;
  }

  function applyAlpha(r) {
    const a = r.alpha;
    r.avatar?.fade(a);
    if (a >= 0.999) {
      clearFade(r);
    } else if (r.model) {
      if (!r.fadeMats) {
        r.fadeMats = r.model.meshes.map(m => { const o = m.material, c = o.clone(); if (m.customDepthMaterial && m.geometry.attributes.wheelPivot) { c.onBeforeCompile=o.onBeforeCompile; c.customProgramCacheKey=o.customProgramCacheKey; } c.userData.base = o.opacity; c.transparent = true; m.material = c; return [m, o, c]; });
      }
      for (const [, , c] of r.fadeMats) c.opacity = c.userData.base * a;
    }
    if (r.tag) r.tag.material.opacity = a * r.tagA;
    if (r.bubble) r.bubble.sprite.material.opacity = a * Math.max(r.tagA, 0.6);   // a phrase stays readable a little farther out than a name
  }

  function retire(r) { // player left: fade out, then free
    r.target = 0;
    const i = mapMarkers.indexOf(r.marker); if (i >= 0) mapMarkers.splice(i, 1);
    dying.push(r);
  }
  function dispose(r) {
    clearAvatar(r); clearFade(r);
    if (r.model) { scene.remove(r.model.root); if (r.model.dispose) r.model.dispose(); }   // dispose: the shared template is free to go when nobody uses it
    r.seatTex?.dispose();
    if (r.tag) { r.tag.material.map.dispose(); r.tag.material.dispose(); }
    clearBubble(r); clearBadge(r); clearMark(r);
    const i = mapMarkers.indexOf(r.marker); if (i >= 0) mapMarkers.splice(i, 1);
  }
  function dropAll() {
    for (const r of remotes.values()) retire(r);
    remotes.clear();
  }

  function sample(r, now) {
    const s = r.snaps, rt = now - r.delay;
    while (s.length > 2 && s[1].t <= rt) s.shift();
    const a = s[0], b = s[1];
    if (!b || rt >= b.t) {
      const l = s[s.length - 1];
      if (r.sync) { const p = predict(l, clamp(rt - l.t, 0, EXTRAP_SYNC) / 1000); return { x: p.x, z: p.z, th: p.th, v: p.v, steer: l.steer, roll: l.roll, lean: l.lean, fl: l.fl, h: l.h || 0 }; }
      const dt = clamp(rt - l.t, 0, clamp(r.gap * 1.5, EXTRAP, EXTRAP_MAX)) / 1000;
      return { x: l.x + Math.sin(l.th) * l.v * dt, z: l.z + Math.cos(l.th) * l.v * dt, th: l.th, v: l.v, steer: l.steer, roll: l.roll, lean: l.lean, fl: l.fl, h: l.h || 0 };
    }
    if (rt <= a.t) return a;
    const k = (rt - a.t) / (b.t - a.t), m = (p, q) => p + (q - p) * k;
    // the path between two snapshots: a curve that leaves a and arrives at b along their headings (Hermite), so a car sent 3 times a second still goes round a corner instead of
    // cutting it in straight lines; plain straight lines when the headings do not fit the way it went (reversing, a spin, a slide)
    let x = m(a.x, b.x), z = m(a.z, b.z);
    const cx = b.x - a.x, cz = b.z - a.z, c = Math.hypot(cx, cz), T = (b.t - a.t) / 1000;
    if (c > 0.5) {
      const tan = q => { const vx = Math.sin(q.th) * q.v * T, vz = Math.cos(q.th) * q.v * T, n = Math.hypot(vx, vz), f = n > 1.5 * c ? 1.5 * c / n : 1; return [vx * f, vz * f, n > 1e-6 ? (vx * cx + vz * cz) / (n * c) : 0]; };
      const [ax, az, ca] = tan(a), [bx, bz, cb] = tan(b);
      if (ca > 0.5 && cb > 0.5) {
        const k2 = k * k, k3 = k2 * k, h10 = k3 - 2 * k2 + k, h11 = k3 - k2, h01 = 3 * k2 - 2 * k3;
        x = a.x + cx * h01 + ax * h10 + bx * h11; z = a.z + cz * h01 + az * h10 + bz * h11;
      }
    }
    return { x, z, th: a.th + wrapPI(b.th - a.th) * k, v: m(a.v, b.v), steer: m(a.steer, b.steer), roll: m(a.roll, b.roll), lean: m(a.lean, b.lean), fl: b.fl, h: m(a.h || 0, b.h || 0) };
  }
  // the buffer follows the snapshots, gently: every ms it grows is a ms of slow motion and every ms it shrinks one of hurry, so it moves at 150 ms a second up (the car at 85 %)
  // and 60 down (106 %), and only when it is clearly off
  function follow(r, dt) {
    const want = r.sync ? clamp(1.5 * r.jit + 10, DELAY_SYNC, DELAY_MAX) : clamp(r.gap + 2 * r.jit + 30, DELAY, DELAY_MAX), off = want - r.delay;
    if (off > 20) r.delay += Math.min(off, 150 * dt); else if (off < (r.sync ? -10 : -40)) r.delay -= Math.min(-off, 60 * dt);   // with the sender's clock the buffer is small, and comes down closer to what it needs
  }

  let builtThisFrame=false;
  function poseRemote(r, dt, now) {
    const m = r.model; if (!m || !r.snaps.length) return;
    follow(r, dt);
    const p = sample(r, now);
    const fade = Math.exp(-dt / SMOOTH); r.ox *= fade; r.oz *= fade; r.oth *= fade;   // the offset left by a snapshot that moved the path (addSnap)
    p.x += r.ox; p.z += r.oz; p.th += r.oth;
    // height over the ground: a curb, or what the sender says (a bridge deck, a roof, the air), brought along with the same interpolation as x and z, then eased a little
    const gy = groundY(p.x, p.z), lt = Math.max(p.h || 0, raisedMask(p.x, p.z) ? CURB : 0);
    r.lift += (lt - r.lift) * Math.min(1, (p.h > 0.3 || r.lift > 0.6 ? 30 : 12) * dt);
    // The lower ramp falls below the wire threshold for a jump. Both
    // clients already have its slope, so keep feet above it locally.
    if (r.type==='foot' && env.footSurface) r.lift=Math.max(r.lift, env.footSurface(p.x,p.z)-gy);
    m.root.position.set(p.x, gy + r.lift, p.z); m.root.rotation.y = p.th;
    r.metres=(r.metres||0)+p.v*dt;
    r.spin += p.v * dt / ((m.wheels[0] && m.wheels[0].r) || 0.23);
    m.pose({ pitch: 0, roll: p.roll, lean: p.lean, steer: p.steer, spin: r.spin, metres:r.metres, t: now / 1000, speed: Math.abs(p.v) });
    if (r.flames) { const on = (p.fl & 1) === 1; for (const f of r.flames) { f.visible = on; if (on) f.scale.set(1.3, 1.3, 1.6 + Math.random() * 0.8); } }
    r.marker.x = p.x; r.marker.z = p.z; r.pose = p;   // r.pose: where it is drawn, for src/online/bump.js
    if (PMARK) markDeco(r, p.x, gy + r.lift, p.z, now);
    const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
    r.tagA = clamp((330 - d) / 100, 0, 1);
    const sh = d < 90; if (sh !== r.shadow) { r.shadow = sh; m.root.batch?.drop(); for (const me of m.meshes) me.castShadow = sh && me.userData.sh; }
    if (!r.shown) { r.shown = true; m.root.visible = true; mapMarkers.push(r.marker); }
    if (avatarsEnabled) {
      // Build at most one new skin per frame during a burst of arrivals.
      // Distant closed cabs need no skinned mesh until the seat is visible.
      if (d>130 && m.A.kind!=='bike' && !m.streetId && r.type!=='foot' && r.type!=='tascia') {
        if (r.avatar) r.avatar.root.visible=false;
        if (m.driverMesh) m.driverMesh.visible=false;
      } else {
        if (!builtThisFrame && (!r.avatar || r.avatarDirty)) {
          if (r.avatar) r.avatar.change();
          else r.avatar=remoteDriver(env,r);
          builtThisFrame=true;
          r.avatarDirty=false;
        }
        r.avatar?.pose(dt,now,p,d);
      }
    }
  }

  function markDeco(r, x, y, z, now) {
    if (!r.mk) {
      const g = new THREE.Group(); g.renderOrder = 19; scene.add(g); r.mk = g;
      if (PMARK === 1 || PMARK === 3) {   // a dotted line from the tag down to the roof
        const n = 26, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos[i * 3 + 1] = 2.3 + (PM_H - 2.5) * i / (n - 1);
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: PINK, size: PMARK === 3 ? 7 : 9, sizeAttenuation: false, transparent: true, depthTest: false, fog: false }));
        pts.frustumCulled = false; pts.renderOrder = 19; g.add(pts); r.mkDots = pts;
      }
      if (PMARK === 2) {   // a cone of light, wide at the tag, its tip on the car
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, PM_H - 2.4, 24, 1, true).translate(0, (PM_H - 2.4) / 2, 0).rotateX(Math.PI).translate(0, PM_H, 0),
          new THREE.MeshBasicMaterial({ color: PINK, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false }));
        cone.renderOrder = 19; g.add(cone); r.mkCone = cone;
      }
      if (PMARK === 3) {   // a ring on the ground under them, pulsing outwards
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PINK, transparent: true, opacity: 0.8, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
        ring.position.y = 0.08; ring.renderOrder = 19; g.add(ring); r.mkRing = ring;
      }
    }
    r.mk.position.set(x, y, z); r.mk.visible = !!(r.model && r.model.root.visible);
    const t = now / 1000;
    if (r.mkDots) { const pa = r.mkDots.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.array[i * 3 + 1] = 2.3 + (PM_H - 2.5) * (((i / pa.count) + t * 0.35) % 1); pa.needsUpdate = true; }   // the dots slide down towards the player
    if (r.mkCone) {   // someone right behind us has it across the whole view: it fades out as the camera comes near
      const near = clamp((Math.hypot(camera.position.x - x, camera.position.z - z) - 4) / 6, 0, 1);
      r.mkCone.visible = near > 0; r.mkCone.material.opacity = (0.28 + 0.1 * Math.sin(t * 3)) * near;
    }
    if (r.mkRing) { const k = (t * 0.8) % 1; r.mkRing.scale.setScalar(1.2 + 2.6 * k); r.mkRing.material.opacity = 0.85 * (1 - k); }
  }
  // A short phrase above a player's car for a few seconds (the p2p phrase picker). The text is drawn on a canvas, never inserted as HTML.
  function clearBubble(r) {
    if (!r.bubble) return;
    if (r.model) r.model.root.remove(r.bubble.sprite);
    r.bubble.sprite.material.map.dispose(); r.bubble.sprite.material.dispose(); r.bubble = null;
  }
  function say(r, text, now, ms = 4500) {
    if (!r || !r.model) return;
    clearBubble(r);
    const map = bubbleTexture(text), sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    sprite.scale.set(0.085 * map.image.width / map.image.height, 0.085, 1); sprite.center.set(0.5, 0); sprite.position.set(0, 3.0, 0); sprite.renderOrder = 21;   // the tail's tip is the anchor, just above the name tag
    r.model.root.add(sprite); r.bubble = { sprite, until: now + ms };
  }

  const ensure = id => { let r = remotes.get(id); if (!r) { r = makeRemote(id); remotes.set(id, r); } return r; };
  const remove = id => { const r = remotes.get(id); if (r) { remotes.delete(id); retire(r); } };

  // a player in a menu (src/online/online.js sendAway): a round badge with the menu's three lines floats over the name
  let badgeMap = null;
  function badgeTexture() {
    if (badgeMap) return badgeMap;
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    g.fillStyle = PINK_D; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(48, 48, 43, 0, Math.PI * 2); g.fill(); g.stroke();
    g.lineWidth = 9; g.lineCap = 'round'; for (const y of [31, 48, 65]) { g.beginPath(); g.moveTo(29, y); g.lineTo(67, y); g.stroke(); }
    badgeMap = new THREE.CanvasTexture(c); badgeMap.colorSpace = THREE.SRGBColorSpace; return badgeMap;
  }
  // the cone of light (markDeco) stands in the scene on its own, so it has to be taken away with the car: left behind, it was a pink triangle from the sky with nobody under it
  function clearMark(r) { if (!r.mk) return; scene.remove(r.mk); for (const c of r.mk.children) { c.geometry.dispose(); c.material.dispose(); } r.mk = r.mkDots = r.mkCone = r.mkRing = null; }
  const BADGE_H = 0.07;
  function clearBadge(r) { if (!r.badge) return; r.badge.removeFromParent(); r.badge.material.dispose(); r.badge = null; }
  function badge(r, now) {
    const t = r.tag;
    if (!r.away || !t || !r.model) return clearBadge(r);
    if (!r.badge) { r.badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture(), sizeAttenuation: false, transparent: true, depthWrite: false, fog: false })); r.badge.scale.set(BADGE_H, BADGE_H, 1); r.badge.renderOrder = 21; }
    const b = r.badge; if (b.parent !== r.model.root) r.model.root.add(b);
    b.position.copy(t.position); b.material.depthTest = t.material.depthTest; b.material.opacity = r.alpha * r.tagA;
    b.center.set(0.5, -((1 - t.center.y) * t.scale.y + 0.012 + 0.006 * Math.sin(now / 320)) / BADGE_H);
  }

  // A name tag never hides behind the map capsule (#pd-card): where it would, it is drawn just under the capsule instead, easing there and back (the owner, 5 Dec 2026)
  const tv = new THREE.Vector3(), ts = new THREE.Vector3();
  let hudBox = null, hudAt = -1, W = innerWidth, H = innerHeight;
  // Where the capsule is, twice a second. An observer answers after the page has laid itself out: asking the element in the middle of a frame made the browser do that then and there,
  // two thirds of the time all the online code took on a slow phone in a crowd.
  const hudEye = new IntersectionObserver(es => { const b = es[es.length - 1].boundingClientRect; hudBox = b.width > 0 ? b : null; W = innerWidth; H = innerHeight; });
  function tagOffHud(r, dt) {
    const t = r.tag; if (!t) return;
    if (t.userData.c0 === undefined) t.userData.c0 = t.center.y;
    const c0 = t.userData.c0; let want = c0;
    const now = performance.now();
    if (now - hudAt > 500) { hudAt = now; hudEye.disconnect(); const el = document.getElementById('pd-card'); if (el) hudEye.observe(el); else hudBox = null; }
    if (hudBox && t.material.opacity > 0.02) {
      t.getWorldPosition(tv).project(camera);
      if (tv.z < 1) {
        const k = H / 2 / Math.tan(camera.fov * Math.PI / 360);
        ts.setFromMatrixScale(t.matrixWorld);
        const h = ts.y * k, w = ts.x * k, sx = (tv.x + 1) / 2 * W, sy = (1 - tv.y) / 2 * H;
        const top = sy - (1 - c0) * h, bot = top + h, gap = 4;
        if (sx + w / 2 > hudBox.left && sx - w / 2 < hudBox.right && bot > hudBox.top && top < hudBox.bottom + gap) want = 1 - (sy - hudBox.bottom - gap) / h;
      }
    }
    t.center.y += (want - t.center.y) * Math.min(1, 12 * dt);
  }

  function update(dt, now) {
    builtThisFrame=false;
    if (swinger) { const m = swinger.model; if (!m) { hand.cancel(); swinger = null; } else { const p = m.root.position; hand.update(dt, p.x, p.y, p.z, m.root.rotation.y); if (!hand.busy()) swinger = null; } }
    if (remotes.size || dying.length) {
      for (const r of remotes.values()) {
        if (r.far) { if (r.have) { const p = sample(r, now); r.marker.x = p.x; r.marker.z = p.z; if (!r.shown) { r.shown = true; mapMarkers.push(r.marker); } } continue; }
        if (r.bubble && now > r.bubble.until) clearBubble(r);
        if (r.have) { r.alpha = Math.min(1, r.alpha + dt / FADE); }
        if (r.tagA === undefined) r.tagA = 0;
        if (!r.have) continue;
        poseRemote(r, dt, now); tagOffHud(r, dt); applyAlpha(r); badge(r, now);
      }
      for (let i = dying.length - 1; i >= 0; i--) {
        const r = dying[i]; r.alpha = Math.max(0, r.alpha - dt / FADE);
        if (r.alpha <= 0) { dispose(r); dying.splice(i, 1); continue; }
        if (r.tagA === undefined) r.tagA = 0;
        applyAlpha(r);
      }
    }
  }

  // the players on the street right now, for the big map: [{ id, name, x, z }] (only those we are connected to and have seen)
  const list = () => [...remotes.values()].filter(r => r.shown).map(r => ({ id: r.id, name: r.name, x: r.marker.x, z: r.marker.z }));
  function park({x,z,th,type,liv,parts}) {
    const m = type.startsWith('street:') ? streetModel(type.slice(7),liv,parts)
      : vehicle.buildVehicleModel({type,livery:liv,parts});
    if (!m) return null;
    m.pose({pitch:0,roll:0,lean:0,steer:0,spin:0,metres:0,t:0,speed:0});
    if (m.driverMesh) m.driverMesh.visible = false;
    if (m.driver && m.driver !== m.root) m.driver.visible = false;
    m.root.position.set(x,groundY(x,z)+(raisedMask(x,z)?CURB:0),z);
    m.root.rotation.y = th;
    scene.add(m.root);
    return { root:m.root, length:m.A?.len || 3.2, width:Math.max(1,(m.A?.track || .7)*2.2), dispose() { scene.remove(m.root); m.dispose(); } };
  }
  return { park, remotes, ensure, remove, setInfo, setFar, addSnap, retire, dropAll, update, say, swing, list };
}
