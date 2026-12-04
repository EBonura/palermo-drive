import { footBox, FOOT_RADIUS, FOOT_MAX_PUSH } from '../vehicles/vehicle-contact.js';
import { resolveCircleObb2D, createCollisionScratch } from '../physics/collision-foundation.js';
import { sfx } from '../sfx.js';
import debrisProfiles from '../../assets/props/debris-profiles.json' with { type: 'json' };

const _obbScratch = createCollisionScratch();

// Parked cars retain their moved or taken state when the source tile is streamed out.
export const PARKED_MOVED = new Map();
export const PARKED_TAKEN = new Set();
// Procedural scooter locations are gameplay approximations, not official parking data.
const TWO_WHEEL_TAKEN = new Set();
const twoWheelKey = c => `${Math.round(c.x0 * 10)},${Math.round(c.z0 * 10)}`;
// The traffic's side (src/traffic.js): parked cars as obstacles beside its lanes, and what happens when a vehicle runs into one.
//   near(x, z, r, out)  fills `out` (the caller's own scratch array) with the parked cars (standing, not flying) in the grid cells within r and returns how many: car.x, car.z, car.rot (nose direction), car.sp.L / W / m / c
//   bump(car, nx, nz, pen, rel, vx, vz, mv, quiet)  a vehicle of mass mv overlaps `car` by pen, (nx, nz) pointing from the parked car to the vehicle, closing at rel m/s
//     with velocity (vx, vz): 0 nothing, 1 the car was pushed (share of the overlap by mass), 2 it was launched (quiet: raises no police chaos)
const parkedDefaults = { near() { return 0; }, bump() { return 0; }, take() { return false; }, nearbyScooters() { return 0; }, showScooter() {}, takeScooter() { return false; } };
export const parked = { ...parkedDefaults };

import { clamp, wrapPi, hyp2 } from '../math.js';
export { hyp2 };

// which recording a metal thing makes when the lapa hits it (src/sfx.js: one for each kind of metal). A metal thing not listed here sounds like a sign, the lightest and most general of the four.
const METAL = {
  bin_big: 'metal-bin', bin_over: 'metal-bin', bin_small: 'metal-bin',   // the wheelie bins and the small street bin
  busstop: 'metal-sign', scooter: 'metal-sign',                           // a sign on a thin pole, and thin sheet metal that clatters
  lamp_pole: 'metal-pole', candelabra: 'metal-pole', utility_pole: 'metal-pole', signal: 'metal-pole', signal_arm: 'metal-pole', bollard: 'metal-pole', fontanella: 'metal-pole',
};

export function makePhysics(env, { THREE, models, specs, scaledModels, obbs = null, playSound = sfx, math: Math = globalThis.Math }) {
  const { inB, gy, scene } = env;
  let nColl = 0;
  const PR = 0.74, PAX = 0.72, I_YAW = 1.7, E = 0.25, G = 9.8;
  const up = new THREE.Vector3(0, 1, 0), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), sA = new THREE.Vector3();
  const cellIJ = (i, j) => (i + 4096) * 8192 + (j + 4096);   // whole city: x within +-6.7 km, z within -12 .. +5.6 km
  const cellK = (x, z) => cellIJ(Math.floor(x / 8), Math.floor(z / 8));
  const grid = new Map();
  const pgrid = new Map();   // the parked cars alone, in the same cells and the same order: the traffic asks for them at every vehicle and step (parked.near), and they are one prop in many
  const isPark = c => c.sp !== undefined && c.sp.kind === 'park';
  const pocc = new Uint16Array(65536);   // how many of them stand in each cell, the cells folded onto a 2 km square: most cells asked about hold none, and a zero here says so without a Map lookup
  const pslot = k => ((k >> 13) & 255) << 8 | (k & 255);
  const gAdd = c => { const k = cellK(c.x, c.z); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(c); c.gk = k; if (isPark(c)) { let b = pgrid.get(k); if (!b) pgrid.set(k, b = []); b.push(c); pocc[pslot(k)]++; } };
  const gDel = c => {
    const a = grid.get(c.gk); if (a) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); }
    const b = pgrid.get(c.gk); if (b) { const i = b.indexOf(c); if (i >= 0) { b.splice(i, 1); pocc[pslot(c.gk)]--; } }
  };
  let simT = 0, tick = 0, lastShout = -9, camPos = null;
  const dirty = new Set(), dyn = [], broken = new Set(), goneHedge = new Set();   // goneHedge: hedge blocks burst this session, by position (they survive the tile unloading)
  const hedgeKey = c => Math.round(c.x0 * 4) + ',' + Math.round(c.z0 * 4);
  const stats = { yeeted: 0, tipped: 0, trees: 0, bent: 0, scooters: 0 };

  // ---- debris pools: bags, cardboard sheets, bottles (all stay until their owner resets), leaves and litter bits (expire)
  // `count` starts at 0 and grows with what has been spawned (spawnIdx): nothing is drawn for an empty pool, instead of every instance at scale 0 through the vertex shader
  const mkPool = (geo, n, castShadow, tinted = true) => {
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 0.9, side: THREE.DoubleSide }), n);
    im.frustumCulled = false; im.castShadow = castShadow; im.receiveShadow = true; im.count = 0; im.userData.cap = n;
    const white = new THREE.Color(1, 1, 1);
    mA.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, mA); if (tinted) im.setColorAt(i, white); }
    scene.add(im); return im;
  };
  const spawnIdx = (im, n) => { const i = n % im.userData.cap; if (i >= im.count) im.count = i + 1; return i; };
  const rnd = Math.random, r2 = (a, b) => a + rnd() * (b - a);
  const bagGeo = (() => { const g = new THREE.IcosahedronGeometry(0.2, 0); g.scale(1.15, 0.8, 1); return g; })();
  const boardGeo = new THREE.BoxGeometry(0.7, 0.025, 0.5);
  const bottleGeo = (() => { const g = new THREE.CylinderGeometry(0.035, 0.035, 0.24, 5); g.rotateZ(Math.PI / 2); return g; })();   // lies along x
  const leafGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.12, 0, -0.08, 0.12, 0, -0.08, 0.12, 0, 0.1, -0.12, 0, -0.08, 0.12, 0, 0.1, -0.12, 0, 0.1], 3)); g.computeVertexNormals(); return g; })();
  const leafPool = mkPool(leafGeo, debrisProfiles.leaf.capacity, false);
  const leaves = []; let leafN = 0;
  const palette = values => values.map(value => new THREE.Color(value));
  const leafColors = palette(debrisProfiles.leaf.palette);
  const litterColors = palette(debrisProfiles.litter.palette);
  const DEB = {};
  for (const [kind, geometry] of [['bag', bagGeo], ['board', boardGeo], ['bottle', bottleGeo]]) {
    const profile = debrisProfiles[kind];
    DEB[kind] = { im: mkPool(geometry, profile.capacity, false), items: [], n: 0, dirty: false,
      profile, cols: palette(profile.palette) };
  }

  function spawnDeb(pool, owner, initial) {
    const idx = spawnIdx(pool.im, pool.n++);
    // The slot allocator fills indices in order and then wraps, so no search is needed.
    const piece = pool.items[idx] ??= { idx };
    Object.assign(piece, { rest: false, hidden: false, owner, tilt: 0, tv: 0, spin: 0, roll: 0, rot: rnd() * 6.28, s: 1 }, initial);
    pool.im.setColorAt(idx, initial.col || pool.cols[(rnd() * pool.cols.length) | 0]);
    pool.im.instanceColor.needsUpdate = true;
    pool.dirty = true;
    return piece;
  }

  // The collision normal points from the prop to the car.
  const burstV = (nx, nz, vc, k, pc) => [-nx * vc * k + pc.vx * 0.3 + (rnd() - 0.5) * 3, -nz * vc * k + pc.vz * 0.3 + (rnd() - 0.5) * 3];
  function spawnBurst(kind, owner, count, nx, nz, speed, car, small = false) {
    const pool = DEB[kind];
    const { velocity, spread, height, lift, size, smallSize, spin, tilting } = pool.profile;
    for (let i = 0; i < count; i++) {
      const [vx, vz] = burstV(nx, nz, speed, velocity[0] + rnd() * velocity[1], car);
      const x = owner.x + (rnd() - 0.5) * spread;
      let y = gy(owner.x, owner.z) + height[0];
      if (height.length > 1) y += rnd() * height[1];
      const z = owner.z + (rnd() - 0.5) * spread;
      const initial = { x, y, z, vx, vy: lift[0] + rnd() * lift[1], vz };
      if (tilting) {
        initial.tv = (rnd() - 0.5) * tilting[0];
        initial.tilt = rnd() * tilting[1];
        initial.spin = (rnd() - 0.5) * spin;
      }
      initial.s = size ? r2(...(small ? smallSize : size)) : 1;
      if (spin && !tilting) initial.spin = (rnd() - 0.5) * spin;
      spawnDeb(pool, owner, initial);
    }
  }

  const spawnBits = (c, n, nx, nz, vc, pc) => {   // light litter puffs up and flutters down
    for (let i = 0; i < n; i++) {
      const idx = spawnIdx(leafPool, leafN++), l = leaves[idx] ??= { idx };
      const [vx, vz] = burstV(nx, nz, vc, 0.3 + rnd() * 0.5, pc);
      Object.assign(l, { x: c.x + (rnd() - 0.5), y: gy(c.x, c.z) + 0.2, z: c.z + (rnd() - 0.5), vx, vy: 1.5 + rnd() * 3, vz, rot: rnd() * 6, spin: (rnd() - 0.5) * 12, age: 0, life: 3 + rnd() * 2.5, s: r2(0.5, 0.9), gone: false });
      leafPool.setColorAt(idx, litterColors[(rnd() * litterColors.length) | 0]); leafPool.instanceColor.needsUpdate = true;
    }
  };
  const spawnLeaves = (c, dx, dz, n = 16, big = 1) => {
    const sp = c.sp;
    for (let i = 0; i < n; i++) {
      const idx = spawnIdx(leafPool, leafN++), a = Math.random() * 6.283, r = Math.random() * sp.crown * c.s * 0.7;
      const l = leaves[idx] ??= { idx };
      Object.assign(l, { x: c.x + Math.cos(a) * r, y: gy(c.x, c.z) + sp.H * c.s * (0.6 + Math.random() * 0.4), z: c.z + Math.sin(a) * r, vx: dx * Math.random() * 4 + (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: dz * Math.random() * 4 + (Math.random() - 0.5) * 4, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 9, age: 0, life: 2.5 + Math.random() * 2, s: (0.9 + Math.random() * 0.8) * big, gone: false });
      leafPool.setColorAt(idx, leafColors[(Math.random() * leafColors.length) | 0]); leafPool.instanceColor.needsUpdate = true;
    }
  };

  // ---- poses
  const baseMatrix = (c, m) => m.compose(vA.set(c.x0, c.y0, c.z0), qA.setFromAxisAngle(up, c.rot0), sA.setScalar(c.s));
  const goneMatrix = (c, m) => { const k = c.sp.remain || 0; return m.compose(vA.set(c.x0, c.y0, c.z0), qA.setFromAxisAngle(up, c.rot0), k ? sA.set(c.s * 1.1, c.s * k, c.s * 1.1) : sA.set(0, 0, 0)); };
  function tiltMatrix(c, m) {
    const sn = Math.sin(c.ang), a = vB.set(c.dz, 0, -c.dx);
    qB.setFromAxisAngle(up, c.rot0); qA.setFromAxisAngle(a, c.ang).multiply(qB);
    return m.compose(vA.set(c.x0 + c.dx * (c.slide || 0) * sn, c.y0 + (c.lift || 0) * sn, c.z0 + c.dz * (c.slide || 0) * sn), qA, sA.setScalar(c.s));
  }
  function flyMatrix(c, m) {
    qA.copy(c.q); m.compose(vA.set(c.px, c.py, c.pz), qA, sA.setScalar(c.s));
    return m.multiply(mB.makeTranslation(0, -c.sp.hc, 0));
  }
  // a parked car in the air or tumbling: yaw h, pitch and roll as the traffic writes them (src/traffic.js writeInstances)
  function parkMatrix(c, m) {
    const h = c.h, cc = Math.cos(h), s = Math.sin(h), cr = Math.cos(c.roll), sr = Math.sin(c.roll), pi = c.pitch, cp = Math.cos(pi), sp = Math.sin(pi), e = m.elements;
    e[0] = cc * cr + s * sr * sp; e[1] = sr * cp; e[2] = -s * cr + cc * sr * sp; e[3] = 0;
    e[4] = -cc * sr + s * cr * sp; e[5] = cr * cp; e[6] = s * sr + cc * cr * sp; e[7] = 0;
    e[8] = s * cp; e[9] = -sp; e[10] = cc * cp; e[11] = 0;
    e[12] = c.x; e[13] = gy(c.x, c.z) + c.fl.y; e[14] = c.z; e[15] = 1;
    return m;
  }
  function poseInstance(c) {
    if (c.st === 0) baseMatrix(c, mA); else if (c.st === 'gone') goneMatrix(c, mA); else if (c.st === 'fall' || c.st === 'down') tiltMatrix(c, mA); else if (c.st === 'pfly') parkMatrix(c, mA); else flyMatrix(c, mA);
    c.im.setMatrixAt(c.i, mA); dirty.add(c.im);
  }
  const moved = new Set();
  const grow = c => { if (!moved.has(c.im)) { moved.add(c.im); c.im.boundingSphere.radius += 60; } dirty.add(c); };   // the mesh's culling sphere has to cover where the car may go
  parked.nearbyScooters = (x, z, r, out) => {
    let n = 0;
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) {
      const list = grid.get(cellIJ(i, j)); if (!list) continue;
      for (const c of list) if (!c.dead && c.st === 0 && c.sp?.kind === 'scooter' && (c.x - x) ** 2 + (c.z - z) ** 2 <= r * r) out[n++] = c;
    }
    out.length = n;
    return n;
  };
  parked.showScooter = (c, visible) => {
    if (!c?.im || c.dead || c.st !== 0) return false;
    if (visible) baseMatrix(c, mA); else mA.makeScale(0, 0, 0);
    c.im.setMatrixAt(c.i, mA); c.im.instanceMatrix.needsUpdate = true;
    return true;
  };
  parked.takeScooter = c => {
    if (!c?.im || c.dead || c.st !== 0 || c.sp?.kind !== 'scooter') return false;
    TWO_WHEEL_TAKEN.add(twoWheelKey(c));
    c.st = 'gone'; gDel(c); mA.makeScale(0, 0, 0); c.im.setMatrixAt(c.i, mA); c.im.instanceMatrix.needsUpdate = true;
    return true;
  };
  const touch = c => { if (!moved.has(c.im)) { moved.add(c.im); c.im.boundingSphere.radius += 45; } broken.add(c); c.tb = simT; dirty.add(c); };

  // ---- state changes
  function startFall(c, nx, nz, vc, target, o = {}) {   // n points from obstacle to car; thing falls away from the car
    const dx = -nx, dz = -nz;
    Object.assign(c, { st: 'fall', dx, dz, ang: 0, av: 0.6 + vc * 0.12, tgt: target, slide: o.slide || 0, lift: o.lift || 0 });
    gDel(c); dyn.push(c); touch(c);
  }
  // sets c flying away from the car with a spin (n points from the thing to the car, vc is the closing speed); o scales it for a loose piece: v speed, up lift, spin, side random sideways speed
  const SCOOT = { up: 1.2 };
  function launch(c, nx, nz, vc, pc, o = {}) {
    const sp = c.sp, mv = sp.m * 0.6, e = 0.55, vo = vc * (1 + e) / (1 + mv) * 1.25 * (o.v || 1), sd = o.side || 0;
    // fly from the current pose
    if (c.st === 0) { c.q = new THREE.Quaternion().setFromAxisAngle(up, c.rot0); c.px = c.x0; c.py = c.y0 + sp.hc * c.s; c.pz = c.z0; }
    Object.assign(c, { st: 'fly', vx: -nx * vo + pc.vx * 0.25 + (Math.random() - 0.5) * sd, vz: -nz * vo + pc.vz * 0.25 + (Math.random() - 0.5) * sd, vy: clamp(2.6 + vc * 0.32, 3, 9) * (o.up || 1), settle: 0 });
    const k = clamp(vc * 0.35, 1, 5) * (o.spin || 1);
    c.w = new THREE.Vector3((Math.random() - 0.5) * k * 1.6 + nz * k * 0.8, (Math.random() - 0.5) * k * 1.2, (Math.random() - 0.5) * k * 1.6 - nx * k * 0.8);
  }
  function yeet(c, nx, nz, vc, pc) {
    const sp = c.sp, mv = sp.m * 0.6, e = 0.55;
    launch(c, nx, nz, vc, pc, sp.kind === 'scooter' ? SCOOT : undefined);
    gDel(c); if (!dyn.includes(c)) dyn.push(c); touch(c); stats.yeeted++;
    // player loses momentum
    const dv = vc * (1 - mv * e) / (1 + mv), loss = vc - dv;
    pc.vx += nx * loss; pc.vz += nz * loss; pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th);
    if (simT - lastShout > 1.2) { lastShout = simT; try { dispatchEvent(new CustomEvent('pd-shout', { detail: { x: c.x, y: c.py || c.y0 + 1, z: c.z, follow: () => c.dead ? null : { x: c.x, y: c.py || c.y0 + 1, z: c.z } } })); } catch (err) { /* no events */ } }
  }
  // A loose piece that is not a tile prop (a market stall's frame, canopy and crates, src/markets.js): p = { im, i, x0, y0, z0, rot0, s, sp: { m, he, hc, ghost } }, an instance of any
  // InstancedMesh. Thrown like a yeeted object (same speeds and spin, o scales them), it lands and lies where it falls: it is never put back, and nothing hits it again.
  function throwPiece(p, nx, nz, vc, pc, o) {
    launch(p, nx, nz, vc, pc, o); if (!dyn.includes(p)) dyn.push(p); grow(p); stats.yeeted++;
  }
  // a lump of loose goods (an orange, a fish, a ham): one of the bag pool's balls, s times a bag, in a colour; it lies where it lands
  const lump = (x, y, z, vx, vy, vz, s, col) => spawnDeb(DEB.bag, null, { x, y, z, vx, vy, vz, s, spin: (rnd() - 0.5) * 9, col });
  // ---- parked cars: the traffic's yeet (src/traffic.js launch / stepFly), then they stay where they land
  const shoutAt = c => {
    try { dispatchEvent(new CustomEvent('pd-shout', { detail: { x: c.x, y: gy(c.x, c.z) + 1.4, z: c.z, follow: () => c.dead ? null : { x: c.x, y: gy(c.x, c.z) + (c.fl ? c.fl.y : 0) + 1.4, z: c.z } } })); } catch (err) { /* no events */ }
  };
  const keepSlot = c => PARKED_MOVED.set(c.slot, { x: c.x, z: c.z, h: c.st === 'pfly' ? c.h : c.rot });
  // quiet: a vehicle of the traffic did it, not the lapa: no police chaos (the lapa's yeet and its chain reactions raise it, as with a traffic car)
  function startParkFly(c, vx, vz, vy, chain, quiet) {
    const sg = () => rnd() < 0.5 ? -1 : 1;
    c.st = 'pfly'; gDel(c); if (!dyn.includes(c)) dyn.push(c);
    c.fl = { vx, vz, vy, y: 0.15, yaw: sg() * (2 + rnd() * 4), sp: (rnd() - 0.5) * 7, sr: sg() * (3 + rnd() * 6), bounces: 0, phase: 0, t: 0, chain, hit: new Set(), quiet };
    c.h = c.rot; c.pitch = 0; c.roll = 0; grow(c); stats.yeeted++;
    if (!quiet) { try { dispatchEvent(new CustomEvent('pd-yeet', { detail: { kind: chain ? 'chain' : 'yeet' } })); } catch (err) { /* no events */ } }
  }
  // (vx, vz): the velocity of whatever hit it, rel: the closing speed
  function launchParkV(c, nx, nz, rel, vx, vz, pen, quiet) {
    const sc = c.sp.m <= 1.3 ? 1 : 0.65, pv = hyp2(vx, vz) || 1;
    let ux = -nx * 0.45 + vx / pv * 0.55, uz = -nz * 0.45 + vz / pv * 0.55; const um = hyp2(ux, uz) || 1; ux /= um; uz /= um;
    const hs = clamp(rel * 1.3 + 3, 6, 28) * sc;
    startParkFly(c, ux * hs, uz * hs, clamp(4.5 + rel * 0.55, 5.5, 12.5) * sc, 0, quiet);
    c.x -= nx * pen; c.z -= nz * pen;
    shoutAt(c);
  }
  function launchPark(c, nx, nz, rel, pc, pen) {
    launchParkV(c, nx, nz, rel, pc.vx, pc.vz, pen, false);
    const j = 0.1 * rel; pc.vx += nx * j; pc.vz += nz * j; pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th);   // the lapa only gets a light knock
  }
  parked.near = (x, z, r, out) => {
    out.length = 0;
    const i0 = Math.floor((x - r) / 8), i1 = Math.floor((x + r) / 8), j0 = Math.floor((z - r) / 8), j1 = Math.floor((z + r) / 8);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = cellIJ(i, j); if (pocc[pslot(k)] === 0) continue;
      const lst = pgrid.get(k); if (lst === undefined) continue;
      for (let q = 0; q < lst.length; q++) { const c = lst[q]; if (c.st === 0 && c.sp.kind === 'park' && !c.dead) out.push(c); }
    }
    return out.length;
  };
  parked.take = c => {
    if (!c || c.dead || c.st !== 0 || c.sp?.kind !== 'park' || !c.im) return false;
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3(), color = new THREE.Color(0xffffff);
    c.im.getMatrixAt(c.i, matrix); matrix.decompose(position, rotation, scale); c.im.getColorAt(c.i, color);
    const stolen = { model: c.model, x: c.x, y: c.y0, z: c.z, rot: c.rot, geometry: c.im.geometry, material: c.im.material, color, scale: [scale.x, scale.y, scale.z], length: c.sp.L * Math.abs(scale.z), width: c.sp.W * Math.abs(scale.x) };
    PARKED_TAKEN.add(c.slot);
    c.st = 'gone'; c.dead = true; gDel(c); poseInstance(c);
    return stolen;
  };
  parked.bump = (c, nx, nz, pen, rel, vx, vz, mv, quiet) => {
    if (c.st !== 0 || c.dead) return 0;
    if (rel * Math.min(1, mv / c.sp.m) >= (quiet ? 7 : c.sp.thr)) { launchParkV(c, nx, nz, rel, vx, vz, pen, quiet); return 2; }   // (a scooter does not launch a car, and a car scraping past one at walking speed only pushes it: it takes a ram, 7 m/s, to launch)
    const x = c.x - nx * pen * (mv / (mv + c.sp.m)), z = c.z - nz * pen * (mv / (mv + c.sp.m));
    if (inB(x, z)) return 0;
    c.x = x; c.z = z; c.x0 = x; c.z0 = z; c.y0 = gy(x, z);
    const k = cellK(x, z); if (k !== c.gk) { gDel(c); gAdd(c); }
    grow(c); keepSlot(c);
    return 1;
  };
  // below the launch speed a parked car is pushed (the lapa and the car share the overlap by mass), unless a wall is behind it
  function nudgePark(c, nx, nz, pen, arm, pc) {
    const mv = c.sp.m, shV = 1 / (1 + mv), shP = mv / (1 + mv), x = c.x - nx * pen * shV, z = c.z - nz * pen * shV;
    if (inB(x, z)) { solid(pc, c, nx, nz, pen, arm); return; }
    solid(pc, c, nx, nz, pen * shP, arm);
    c.x = x; c.z = z; c.x0 = x; c.z0 = z; c.y0 = gy(x, z);
    const k = cellK(x, z); if (k !== c.gk) { gDel(c); gAdd(c); }
    grow(c); keepSlot(c);
  }
  function stepPark(c, dt) {
    const f = c.fl, sp = c.sp;
    f.t += dt;
    const restY = 0.5 * (Math.abs(Math.sin(c.roll)) * sp.W * 0.9 + Math.abs(Math.sin(c.pitch)) * sp.L * 0.2);
    if (f.phase === 0) {   // in the air or sliding
      f.vy -= G * dt; f.y += f.vy * dt;
      c.x += f.vx * dt; c.z += f.vz * dt;
      c.h += f.yaw * dt; c.pitch += f.sp * dt; c.roll += f.sr * dt;
      const speed = hyp2(f.vx, f.vz);
      if (f.y <= restY) {
        f.y = restY;
        if (f.vy < -1.8) { f.vy = -f.vy * 0.42; f.vx *= 0.72; f.vz *= 0.72; f.yaw *= 0.6; f.sp *= 0.5; f.sr *= 0.55; f.bounces++; }
        else {
          f.vy = 0; const k = Math.exp(-2.4 * dt); f.vx *= k; f.vz *= k; f.yaw *= Math.exp(-3 * dt); f.sp *= Math.exp(-5 * dt); f.sr *= Math.exp(-5 * dt);
          if (speed < 0.6) { f.phase = 1; f.t = 0; c.roll = wrapPi(c.roll); c.pitch = wrapPi(c.pitch); }
        }
      }
      if (f.y < 1.2 && speed > 5 && f.chain < 3) {   // chain reaction: it hits the next parked car on the way
        const i0 = Math.floor(c.x / 8), j0 = Math.floor(c.z / 8);
        hunt: for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
          const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
          for (const o of lst) {
            if (o === c || o.st !== 0 || o.sp.kind !== 'park' || f.hit.has(o)) continue;
            const dx = o.x - c.x, dz = o.z - c.z, rr = (sp.L + o.sp.L) * 0.32;
            if (dx * dx + dz * dz > rr * rr) continue;
            f.hit.add(o);
            const k = (o.sp.m <= 1.3 ? 0.8 : 0.5) * (sp.m >= 1.5 ? 1.1 : 1), d = hyp2(dx, dz) || 1;
            startParkFly(o, (f.vx * 0.7 + dx / d * speed * 0.3) * k, (f.vz * 0.7 + dz / d * speed * 0.3) * k, (3.2 + speed * 0.25) * k, f.chain + 1, f.quiet);
            f.vx *= 0.55; f.vz *= 0.55; shoutAt(o);
            break hunt;
          }
        }
      }
      if (inB(c.x, c.z)) { c.x -= f.vx * dt; c.z -= f.vz * dt; f.vx *= -0.3; f.vz *= -0.3; }   // houses stop it
    } else if (f.phase === 1) {   // lying there for a moment, then it rights itself with a hop (and stays where it is)
      if (f.t > (Math.abs(c.roll) > 0.35 || Math.abs(c.pitch) > 0.35 ? 1.8 : 0.5)) { f.phase = 2; f.t = 0; f.r0 = c.roll; f.p0 = c.pitch; }
    } else {
      const u = Math.min(1, f.t / 0.7), e = u * u * (3 - 2 * u);
      c.roll = f.r0 * (1 - e); c.pitch = f.p0 * (1 - e); f.y = 0.45 * Math.sin(u * Math.PI);
      if (u >= 1) {   // parked again, here: it can be hit once more, and it is still here when its tile is built again
        c.st = 0; c.fl = null; c.roll = 0; c.pitch = 0; c.rot = c.rot0 = wrapPi(c.h);
        c.x0 = c.x; c.z0 = c.z; c.y0 = gy(c.x, c.z); gAdd(c);
        const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
        keepSlot(c); dirty.add(c);
        return;
      }
    }
    dirty.add(c);
  }
  function solid(pc, c, nx, nz, pen, arm) {
    pc.x += nx * pen; pc.z += nz * pen;
    const vn = pc.vx * nx + pc.vz * nz;
    if (vn < 0) {
      const j = -(1 + E) * vn / (1 + arm * arm / I_YAW);
      pc.vx += j * nx; pc.vz += j * nz; pc.w = clamp((pc.w || 0) + clamp(j * arm / I_YAW * 0.7, -1.6, 1.6), -3.2, 3.2);
      pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th);
    }
  }
  const slow = (pc, nx, nz, f) => { const vn = pc.vx * nx + pc.vz * nz; if (vn < 0) { pc.vx -= vn * nx * f; pc.vz -= vn * nz * f; pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th); } };

  function junk(pc, c, nx, nz, vc) {
    const sp = c.sp;
    if (sp.kind === 'object') { yeet(c, nx, nz, vc, pc); stats.junk = (stats.junk || 0) + 1; return; }
    c.st = 'gone'; gDel(c); touch(c); stats.junk = (stats.junk || 0) + 1;
    if (sp.kind === 'bags') {
      spawnBurst('bag', c, sp.n, nx, nz, vc, pc, true);
      if (sp.mega) { spawnBurst('board', c, 3, nx, nz, vc, pc); spawnBurst('bottle', c, 4, nx, nz, vc, pc); spawnBits(c, 14, nx, nz, vc, pc); }
      else if (rnd() < 0.5) spawnBits(c, 4, nx, nz, vc, pc);
      slow(pc, nx, nz, sp.slow || 0.04);
    } else if (sp.kind === 'board') { spawnBurst('board', c, 3, nx, nz, vc, pc); slow(pc, nx, nz, 0.03); }
    else { spawnBits(c, 9, nx, nz, vc, pc); if (sp.bottles) spawnBurst('bottle', c, sp.bottles, nx, nz, vc, pc); }
  }
  function hit(pc, c, nx, nz, pen, arm) {
    const sp = c.sp, vc = -(pc.vx * nx + pc.vz * nz);
    const snd = name => playSound(name, clamp(0.35 + vc / 14, 0.35, 1.2));   // louder with the speed of the blow
    const clang = () => snd(METAL[models[c.model]?.base ?? c.model] || 'metal-sign');
    switch (sp.kind) {
      case 'veh':
        if (c.st === 0 && vc >= sp.thr) { snd('crunch'); yeet(c, nx, nz, vc, pc); return; }
        break;
      case 'park':
        if (c.st === 0 && vc >= sp.thr) { snd('crunch'); launchPark(c, nx, nz, vc, pc, pen); return; }
        if (c.st === 0) { nudgePark(c, nx, nz, pen, arm, pc); return; }
        break;
      case 'scooter':
        if (c.st === 0 && vc >= (sp.fly)) { clang(); yeet(c, nx, nz, vc, pc); return; }
        if (c.st === 0 && vc >= sp.thr) {
          clang();
          // topple sideways, away from the side the lapa came from
          const rx = Math.cos(c.rot), rz = -Math.sin(c.rot), side = (nx * rx + nz * rz) > 0 ? -1 : 1;
          startFall(c, rx * side * -1 * -1, rz * side * -1 * -1, vc, 1.5, { lift: 0.3, slide: 0.2 });
          c.dx = rx * side; c.dz = rz * side; stats.scooters++; slow(pc, nx, nz, 0.15); return;
        }
        break;
      case 'bin':
        if (c.st === 0 && sp.fly && vc >= sp.fly) { clang(); spawnBurst('bag', c, sp.bags, nx, nz, vc, pc); yeet(c, nx, nz, vc, pc); stats.tipped++; return; }   // hard enough: the whole bin goes
        if (c.st === 0 && vc >= sp.thr) {
          clang(); startFall(c, nx, nz, vc, 1.57, { lift: 0.55, slide: 0.9 }); spawnBurst('bag', c, sp.bags, nx, nz, vc, pc); stats.tipped++; slow(pc, nx, nz, 0.12); return;
        }
        break;
      case 'bags': case 'board': case 'bits': case 'object':
        if (c.st === 0 && vc >= sp.thr) { snd(sp.kind === 'bags' ? 'rustle' : 'tock'); junk(pc, c, nx, nz, vc); return; }
        if (sp.kind !== 'object') return;    // soft: the lapa just drives through rubbish below the threshold
        break;
      case 'soft':   // a bush: through it, slowed, a puff of leaves
        if (c.st === 0 && vc >= sp.thr && simT - (c.tsoft || -9) > 1) { c.tsoft = simT; snd('rustle'); spawnLeaves(c, -nx, -nz); stats.soft = (stats.soft || 0) + 1; }
        slow(pc, nx, nz, 0.012); return;
      case 'hedge':   // a clipped hedge block: bursts into a puff of leaves and a few clumps, the gap stays for the session (the tile puts it back gone when it loads again)
        if (c.st === 0 && Math.hypot(vc, 0.55 * Math.sqrt(Math.max(0, pc.vx * pc.vx + pc.vz * pc.vz - vc * vc))) >= sp.thr) {   // effective speed: the glancing part counts too
          snd('rustle'); c.st = 'gone'; gDel(c); goneHedge.add(hedgeKey(c)); poseInstance(c);
          spawnLeaves(c, -nx, -nz, 30, 1); spawnLeaves(c, -nx, -nz, 7, 2.6); slow(pc, nx, nz, 0.12); stats.hedges = (stats.hedges || 0) + 1;
          try { dispatchEvent(new CustomEvent('pd-fence', { detail: { x: c.x, z: c.z, kind: 'hedge' } })); } catch (err) { /* no events */ }
          return;
        }
        break;
      case 'tree':
        if (c.st === 0 && vc >= sp.thr) { snd('rustle'); startFall(c, nx, nz, vc, 1.5); spawnLeaves(c, -nx, -nz); stats.trees++; slow(pc, nx, nz, 0.4); return; }
        break;
      case 'bend':
        if (c.st === 0 && sp.fly && vc >= sp.fly) { clang(); yeet(c, nx, nz, vc, pc); stats.bent++; return; }   // the light ones (signs on thin poles, the small bin) are torn out
        if (c.st === 0 && vc >= sp.thr) { clang(); startFall(c, nx, nz, vc, sp.tilt); stats.bent++; slow(pc, nx, nz, 0.18); return; }
        break;
      default: break;
    }
    solid(pc, c, nx, nz, pen, arm);
  }

  // ---- dynamics
  const qd = new THREE.Quaternion(), ax = new THREE.Vector3(), mm = new THREE.Matrix4();
  function stepFly(c, dt) {
    c.vy -= G * dt;
    let nx = c.px + c.vx * dt, nz = c.pz + c.vz * dt;
    if (inB(nx, nz)) { c.vx *= -0.3; c.vz *= -0.3; nx = c.px; nz = c.pz; }
    c.px = nx; c.pz = nz; c.py += c.vy * dt;
    const wl = c.w.length();
    if (wl > 1e-4) { qd.setFromAxisAngle(ax.copy(c.w).multiplyScalar(1 / wl), wl * dt); c.q.premultiply(qd); }
    const he = c.sp.he; mm.makeRotationFromQuaternion(c.q); const e = mm.elements;
    const low = Math.abs(e[1]) * he[0] + Math.abs(e[5]) * he[1] + Math.abs(e[9]) * he[2];
    const ground = gy(c.px, c.pz);
    if (c.py - low < ground) {
      c.py = ground + low;
      if (c.vy < 0) c.vy = -c.vy * 0.28;
      c.vx *= 0.82; c.vz *= 0.82; c.w.multiplyScalar(0.7);
      if (Math.abs(c.vy) < 1.1 && hyp2(c.vx, c.vz) < 2.2) c.settle = (c.settle || 0) + dt;
    }
    if (c.settle > 0.15) { // blend to the nearest resting pose
      c.vx *= 0.9; c.vz *= 0.9; c.vy = 0; c.w.set(0, 0, 0);
      let best = 0, sg = 1, bi = 1;
      for (let k = 0; k < 3; k++) { const v = Math.abs(e[k * 4 + 1]); if (v > best) { best = v; bi = k; sg = Math.sign(e[k * 4 + 1]) || 1; } }
      const axw = vA.set(e[bi * 4], e[bi * 4 + 1], e[bi * 4 + 2]).multiplyScalar(sg);
      qd.setFromUnitVectors(axw, up); const target = qd.multiply(c.q.clone());
      c.q.slerp(target, 0.15);
      c.py += (ground + he[bi] - c.py) * 0.2;
      if (best > 0.995 && hyp2(c.vx, c.vz) < 0.2) { // at rest: now a solid wreck
        const ghost = c.sp.ghost; c.st = 'rest'; c.x = c.px; c.z = c.pz; c.circ = [[0, 0, Math.max(he[0], he[2]) * 0.8]]; c.sp = { kind: 'solid', c: c.circ, he: he, hc: c.sp.hc }; if (!ghost) gAdd(c);
        const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
      }
    }
    dirty.add(c);
  }
  function stepFall(c, dt) {
    c.av += (3.2 + 5 * Math.sin(c.ang + 0.15)) * dt; c.ang += c.av * dt;
    if (c.ang >= c.tgt) { c.ang = c.tgt; c.st = 'down'; const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1); }
    dirty.add(c);
  }
  function stepDebris(dt) {
    for (const k in DEB) {
      const D2 = DEB[k], profile = D2.profile;
      for (const b of D2.items) {
        if (b.rest || b.hidden) continue;
        b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (inB(b.x, b.z)) { b.x -= b.vx * dt; b.z -= b.vz * dt; b.vx *= -0.3; b.vz *= -0.3; }
        const g0 = gy(b.x, b.z) + profile.groundOffset * (profile.scaled ? b.s : 1);
        if (k === 'board') b.tilt += b.tv * dt;
        b.rot += b.spin * dt;
        if (b.y < g0) {
          b.y = g0; b.vy = -b.vy * profile.restitution;
          const f = profile.friction; b.vx *= f; b.vz *= f; b.spin *= 0.9;
          if (k === 'board') { b.tv *= 0.5; b.tilt += (Math.round(b.tilt / Math.PI) * Math.PI - b.tilt) * 0.3; }
          if (k === 'bottle') { const sp = hyp2(b.vx, b.vz); b.roll += sp * dt / 0.035; if (sp > 0.05) b.rot = Math.atan2(b.vx, b.vz); if (sp < 0.12 && Math.abs(b.vy) < 0.5) b.rest = true; }
          else if (Math.abs(b.vy) < 0.6 && hyp2(b.vx, b.vz) < 0.8) { b.rest = true; if (k === 'board') b.tilt = Math.round(b.tilt / Math.PI) * Math.PI; }
        } else if (k === 'bottle') b.roll += 6 * dt;
        b.dirty = true; D2.dirty = true;
      }
    }
    for (const l of leaves) {
      if (l.age >= l.life) continue;
      l.age += dt; l.vy += (-2.2 - l.vy * 1.6) * dt; l.vx *= 1 - 0.8 * dt; l.vz *= 1 - 0.8 * dt;
      l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; l.rot += l.spin * dt;
      const g0 = gy(l.x, l.z) + 0.03; if (l.y < g0) { l.y = g0; l.vy = 0; l.spin *= 0.9; l.vx *= 0.8; l.vz *= 0.8; }
      leafDirty = true;
    }
  }
  let leafDirty = false;

  function reset(c) {
    broken.delete(c); const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
    if (c.st === 'rest' || c.st === 0 || c.gk !== undefined) gDel(c);
    c.st = 0; c.x = c.x0; c.z = c.z0; c.sp = specs[c.model]; c.circ = c.sp.c; gAdd(c);
    for (const k in DEB) for (const b of DEB[k].items) if (b.owner === c) { b.owner = null; b.rest = true; b.hidden = true; b.dirty = true; DEB[k].dirty = true; }
    baseMatrix(c, mA); c.im.setMatrixAt(c.i, mA); dirty.add(c.im);
  }

  function collidePlayer(pc, dt = 1 / 120) {
    simT += dt;
    if (dyn.length) for (let k = dyn.length - 1; k >= 0; k--) { const c = dyn[k]; if (c.st === 'fly') stepFly(c, dt); else if (c.st === 'fall') stepFall(c, dt); else if (c.st === 'pfly') stepPark(c, dt); }
    if (DEB.bag.n || DEB.board.n || DEB.bottle.n || leaves.length) stepDebris(dt);
    if (broken.size && (++tick % 60) === 0 && camPos) {
      for (const c of broken) if (!c.dead && simT - c.tb > 25 && c.st !== 'fly' && c.st !== 'fall' && hyp2(c.x0 - camPos.x, c.z0 - camPos.z) > 80 && hyp2(c.x - camPos.x, c.z - camPos.z) > 80) reset(c);
    }
    const sn = Math.sin(pc.th), cs = Math.cos(pc.th);
    for (let sg = 1; sg >= -1; sg -= 2) {
      const a = sg * PAX, px = pc.x + sn * a, pz = pc.z + cs * a;
      const i0 = Math.floor((px - 4) / 8), i1 = Math.floor((px + 4) / 8), j0 = Math.floor((pz - 4) / 8), j1 = Math.floor((pz + 4) / 8);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
        for (let q = lst.length - 1; q >= 0; q--) {
          const c = lst[q]; if (!c || c.dead || c.st === 'down' || c.st === 'fall' || c.st === 'fly' || c.st === 'pfly' || c.st === 'gone') continue;
          const cr = Math.cos(c.rot), sr = Math.sin(c.rot), ss = c.s;
          const obbList = c.st === 0 ? (obbs?.[c.model] || (c.sp?.kind === 'park' && c.sp.L && c.sp.W ? [{ ox: 0, oz: 0, W: c.sp.W, L: c.sp.L }] : null)) : null;
          if (obbList) {
            const propScale = (c.sp?.kind === 'park' || scaledModels.has(c.model)) ? ss : 1;
            let hitProp = false;
            for (let oi = 0; oi < obbList.length; oi++) {
              const ob = obbList[oi];
              const wx = c.x + (ob.ox * cr + ob.oz * sr) * propScale;
              const wz = c.z + (-ob.ox * sr + ob.oz * cr) * propScale;
              if (!resolveCircleObb2D(px, pz, PR, wx, wz, c.rot, ob.L * propScale, ob.W * propScale, _obbScratch)) continue;
              const nx = _obbScratch.nx, nz = _obbScratch.nz, pen = _obbScratch.pen;
              const arm = a * (cs * nx - sn * nz);
              hit(pc, c, nx, nz, pen, arm);
              hitProp = true;
              break;
            }
            if (hitProp) continue;
          } else {
            for (const [ox, oz, r0] of c.circ) {
              const r = scaledModels.has(c.model) ? r0 * ss : r0;
              const wx = c.x + (ox * cr + oz * sr) * (c.st === 'rest' ? 0 : 1), wz = c.z + (-ox * sr + oz * cr) * (c.st === 'rest' ? 0 : 1);
              let nx = px - wx, nz = pz - wz, d = hyp2(nx, nz); const rs = PR + r;
              if (d >= rs) continue;
              if (d < 1e-4) { nx = sn; nz = cs; d = 1e-4; } else { nx /= d; nz /= d; }
              const arm = a * (cs * nx - sn * nz);
              hit(pc, c, nx, nz, rs - d, arm);
              break;
            }
          }
        }
      }
    }
  }

  // called once per rendered frame: writes the matrices of everything that moved
  function flush(cam) {
    camPos = cam;
    if (dirty.size) {
      for (const d of dirty) { if (d.isInstancedMesh) d.instanceMatrix.needsUpdate = true; else poseInstance(d); }
      for (const d of dirty) if (d.isInstancedMesh) d.instanceMatrix.needsUpdate = true;
      dirty.clear();
    }
    for (const k in DEB) {
      const D2 = DEB[k]; if (!D2.dirty) continue;
      for (const b of D2.items) {
        if (!b.dirty) continue; b.dirty = false;
        if (b.hidden) { mA.makeScale(0, 0, 0); D2.im.setMatrixAt(b.idx, mA); continue; }
        qA.setFromAxisAngle(up, b.rot);
        if (k === 'board') qA.multiply(qB.setFromAxisAngle(vB.set(1, 0, 0), b.tilt)); else if (k === 'bottle') qA.multiply(qB.setFromAxisAngle(vB.set(1, 0, 0), b.roll));
        mA.compose(vA.set(b.x, b.y, b.z), qA, sA.setScalar(b.s)); D2.im.setMatrixAt(b.idx, mA);
      }
      D2.im.instanceMatrix.needsUpdate = true; D2.dirty = false;
    }
    if (leafDirty) {
      let live = false;
      for (const l of leaves) {
        if (l.age >= l.life) { if (!l.gone) { l.gone = true; mA.makeScale(0, 0, 0); leafPool.setMatrixAt(l.idx, mA); live = true; } continue; }
        l.gone = false; live = true;
        qB.setFromEuler(new THREE.Euler(l.age * 3 + l.rot, l.rot, l.age * 2)); mA.compose(vA.set(l.x, l.y, l.z), qB, sA.setScalar(l.s * Math.min(1, (l.life - l.age) * 2)));
        leafPool.setMatrixAt(l.idx, mA);
      }
      leafPool.instanceMatrix.needsUpdate = true; if (!live) leafDirty = false;
    }
  }
  // tiles bring and take their colliders (c.im is the tile's instanced mesh for that model and cell)
  function add(list, meshOf) {
    for (const c of list) {
      c.im = meshOf[c.model + '|' + c.key];
      if (c.im) {
        gAdd(c); nColl++;
        if (c.sp?.kind === 'scooter' && TWO_WHEEL_TAKEN.has(twoWheelKey(c))) {
          c.st = 'gone'; gDel(c); mA.makeScale(0, 0, 0); c.im.setMatrixAt(c.i, mA); c.im.instanceMatrix.needsUpdate = true;
        } else if (c.model === 'hedge' && goneHedge.has(hedgeKey(c))) { c.st = 'gone'; gDel(c); poseInstance(c); }
      }
    }
  }
  function remove(list) {
    for (const c of list) {
      if (c.st === 'pfly') keepSlot(c);   // a car in the air when its tile goes: it comes back where it was
      c.dead = true; if (c.gk !== undefined) gDel(c);
      const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
      broken.delete(c); dirty.delete(c); if (c.im) { dirty.delete(c.im); moved.delete(c.im); } nColl--;
    }
    for (const k in DEB) { const D2 = DEB[k]; for (const b of D2.items) if (b.owner && b.owner.dead && !b.hidden) { b.owner = null; b.rest = true; b.hidden = true; b.dirty = true; D2.dirty = true; } }
  }
  // The chase camera's pull-in (src/vehicle.js): where along the car -> camera segment does a prop that stands tall enough to hide the car get in the way?
  // 1 = clear. Trunks, poles, kiosks and shelters count (a thin one at least 0.35 m wide, so a lamp post is seen to cross the view); low things (bins, cars, benches,
  // hedges) and anything knocked over do not. Props the car is touching are ignored: they are in the picture anyway. Reads the collision grid, no allocation.
  const TALL = new Set(['jacaranda', 'holm_b', 'plane_b', 'plane_bare_b', 'pine_b', 'kiosk', 'shelter', 'monument', 'monument_s', 'phone', 'ficus', 'tree', 'holm', 'orange', 'pine', 'plane', 'plane_bare', 'aleppo', 'palm_fan_a', 'palm_fan_b', 'palm_fan_c', 'palm_date_a', 'palm_date_b', 'lamp_pole', 'utility_pole', 'candelabra', 'signal', 'busstop', 'signal_arm', 'billboard']);
  function occlude(x0, z0, x1, z1) {
    const rx = x1 - x0, rz = z1 - z0, L2 = rx * rx + rz * rz; if (L2 < 1e-6) return 1;
    let tMin = 1;
    const i0 = Math.floor(Math.min(x0, x1) / 8), i1 = Math.floor(Math.max(x0, x1) / 8), j0 = Math.floor(Math.min(z0, z1) / 8), j1 = Math.floor(Math.max(z0, z1) / 8);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) {
        const c = lst[q]; if (!c || c.dead || c.st !== 0 || !TALL.has(models[c.model]?.base ?? c.model)) continue;
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        for (const [ox, oz, r0] of c.circ) {
          const r = Math.max(0.35, scaledModels.has(c.model) ? r0 * c.s : r0);
          const wx = c.x + ox * cr + oz * sr, wz = c.z - ox * sr + oz * cr;
          const ax = wx - x0, az = wz - z0;
          if (ax * ax + az * az < (r + 1.2) * (r + 1.2)) continue;   // beside the car
          const tc = (ax * rx + az * rz) / L2; if (tc <= 0) continue;
          const px = ax - rx * tc, pz = az - rz * tc, d2 = px * px + pz * pz; if (d2 >= r * r) continue;
          const t = tc - Math.sqrt((r * r - d2) / L2); if (t > 0 && t < tMin) tMin = t;
        }
      }
    }
    return tMin;
  }
  // is there a prop of one of these models (a Set) within r metres of a spot: the crowd of the beaches keeps its sunbathers off the sunbeds and the umbrella poles (src/pedestrians.js)
  function nearModel(x, z, r, models) {
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) { const c = lst[q]; if (c && !c.dead && c.st === 0 && models.has(c.model) && (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z) < r * r) return true; }
    }
    return false;
  }
  // Reuses the prop collision grid and simplified circles; parked vehicles use
  // their full footprint so the gaps between their vehicle collision circles
  // cannot be walked through. `query` tests exit points without moving them.
  function collideFoot(p, radius = FOOT_RADIUS, query = false, ignore = null) {
    let hit = false;
    const i0 = Math.floor((p.x - 4) / 8), i1 = Math.floor((p.x + 4) / 8), j0 = Math.floor((p.z - 4) / 8), j1 = Math.floor((p.z + 4) / 8);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = grid.get(cellIJ(i, j)); if (!list) continue;
      for (const c of list) {
        if (!c || c === ignore || !c.sp || !c.circ || c.dead || c.st === 'gone' || c.st === 'down' || c.st === 'fly' || c.st === 'pfly' || c.st === 'fall') continue;
        // y0 is the ground position used by baseMatrix and updated when a
        // parked vehicle is moved; a settled airborne prop instead uses py.
        // Only apply the floor filter when the caller provides a known height.
        const propY = c.st === 'rest' && Number.isFinite(c.py) ? c.py : c.y0;
        if (Number.isFinite(p.footY) && Number.isFinite(propY) && Math.abs(p.footY - propY) > 2.6) continue;
        const kind = c.sp.kind;
        if (kind === 'soft' || kind === 'bags' || kind === 'board' || kind === 'bits') continue;
        if (kind === 'park' && c.st === 0 && c.sp.L && c.sp.W) {
          if (footBox(p, c.x, c.z, c.rot, c.sp.L * c.s, c.sp.W * c.s, radius, query)) { hit = true; if (query) return true; }
          continue;
        }
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        const propObbList = c.st === 0 ? obbs?.[c.model] : null;
        if (propObbList) {
          const propScale = scaledModels.has(c.model) ? c.s : 1;
          for (let oi = 0; oi < propObbList.length; oi++) {
            const ob = propObbList[oi];
            const wx = c.x + (ob.ox * cr + ob.oz * sr) * propScale, wz = c.z + (-ob.ox * sr + ob.oz * cr) * propScale;
            if (footBox(p, wx, wz, c.rot, ob.L * propScale, ob.W * propScale, radius, query)) { hit = true; if (query) return true; }
          }
          continue;
        }
        for (const [ox, oz, r0] of c.circ) {
          const scale = c.st === 'rest' ? 0 : 1, wx = c.x + (ox * cr + oz * sr) * scale, wz = c.z + (-ox * sr + oz * cr) * scale;
          const dx = p.x - wx, dz = p.z - wz, d = Math.hypot(dx, dz), r = radius + r0 * (scaledModels.has(c.model) ? c.s : 1);
          if (d < r) {
            hit = true; if (query) return true;
            const push = Math.min(r - d, FOOT_MAX_PUSH);
            if (d > 1e-6) { p.x += dx / d * push; p.z += dz / d * push; }
            else p.x += push;
          }
        }
      }
    }
    return hit;
  }
  // Debug only: the callback receives the same simplified colliders as the
  // pedestrian solver. No objects are collected or allocated during gameplay.
  function debugFootNear(x, z, range, emit) {
    const r2 = range * range;
    for (let i = Math.floor((x - range - 4) / 8); i <= Math.floor((x + range + 4) / 8); i++) for (let j = Math.floor((z - range - 4) / 8); j <= Math.floor((z + range + 4) / 8); j++) {
      const list = grid.get(cellIJ(i, j)); if (!list) continue;
      for (const c of list) {
        if (!c || !c.sp || !c.circ || c.dead || c.st === 'gone' || c.st === 'down' || c.st === 'fly' || c.st === 'pfly' || c.st === 'fall') continue;
        const kind = c.sp.kind;
        if (kind === 'soft' || kind === 'bags' || kind === 'board' || kind === 'bits') continue;
        if ((c.x - x) ** 2 + (c.z - z) ** 2 > r2) continue;
        if (kind === 'park' && c.st === 0 && c.sp.L && c.sp.W) {
          emit('box', c.x, c.z, c.rot, c.sp.L * c.s, c.sp.W * c.s, c);
          continue;
        }
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot), k = c.st === 'rest' ? 0 : 1;
        const propObbList = c.st === 0 ? obbs?.[c.model] : null;
        if (propObbList) {
          const propScale = scaledModels.has(c.model) ? c.s : 1;
          for (let oi = 0; oi < propObbList.length; oi++) {
            const ob = propObbList[oi];
            emit('box', c.x + (ob.ox * cr + ob.oz * sr) * propScale, c.z + (-ob.ox * sr + ob.oz * cr) * propScale, c.rot, ob.L * propScale, ob.W * propScale, c);
          }
          continue;
        }
        for (const [ox, oz, r0] of c.circ) emit('circle', c.x + (ox * cr + oz * sr) * k, c.z + (-ox * sr + oz * cr) * k, 0, scaledModels.has(c.model) ? r0 * c.s : r0, 0, c);
      }
    }
  }
  const parkedBindings = { ...parked };
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const pool of [leafPool, ...Object.values(DEB).map(item => item.im)]) {
      pool.removeFromParent();
      pool.dispose();
      pool.geometry.dispose();
      pool.material.dispose();
    }
    grid.clear(); pgrid.clear(); dirty.clear(); broken.clear(); dyn.length = 0;
    for (const key of Object.keys(parkedDefaults)) if (parked[key] === parkedBindings[key]) parked[key] = parkedDefaults[key];
  }
  // is any solid prop (a parked car, a bin, a tree, a bench, a stall) within r metres of a spot: the folk dancers look for a bare patch of paving (src/dancers.js)
  function solidWithin(x, z, r) {
    for (let i = Math.floor((x - r - 4) / 8); i <= Math.floor((x + r + 4) / 8); i++) for (let j = Math.floor((z - r - 4) / 8); j <= Math.floor((z + r + 4) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) {
        const c = lst[q]; if (!c || c.dead || c.st === 'gone' || !c.circ) continue;
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        for (let k = 0; k < c.circ.length; k++) { const o = c.circ[k], wx = c.x + o[0] * cr + o[1] * sr, wz = c.z - o[0] * sr + o[1] * cr, rr = r + o[2]; if ((wx - x) * (wx - x) + (wz - z) * (wz - z) < rr * rr) return true; }
      }
    }
    return false;
  }
  return { collidePlayer, collideFoot, debugFootNear, flush, stats, add, remove, dispose, count: () => nColl, grid, occlude, throwPiece, lump, nearModel, solidWithin };
}
