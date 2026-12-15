import { distanceMesh, vehicleTier, vehicleSpan, budgets } from '../vehicles/detail.js';
// The police canotti: inflatable police boats that go after a lapa on its Garage floats (src/player/vehicle-water.js). Owned by the traffic work; driven by src/police/police.js.
//
// A police car never drives into the sea (src/police/police.js refuses a step onto water). While the lapa is on the water with the police after it, up to three canotti are launched from the
// shore on the side nearest to it (out of view where there is such a place, else the farthest one the spawn range allows) and take the same slots round it as the cars do (box in:
// front, flanks, rear), at a speed a little under the lapa's own top speed on its floats, so it can get away but they keep up. They go on water only: a step onto land is refused and
// they brake. Back on land, or the heat gone, they stay where they are for a while at the shore, then motor off, and go once out of view. They float: one InstancedMesh (a few
// hundred triangles a boat, built the first time one is needed) with the cheap heave, pitch and roll the pedalò of src/jobs/job-pedalo.js has, and a flat foam V behind each (a second
// instanced mesh, longer the faster it goes); the blue light on the mast is a glow of the light-bar beacons (createBeacons in src/police/police.js). No allocation per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA_Y } from '../environment/sea.js';
import { SPEED_SCALE as SS } from '../player/vehicle.js';

const hyp = (a, b) => Math.sqrt(a * a + b * b);   // Math.hypot boxes a number per call (docs/PERF.md)
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

const MAXB = 3;
const VMAX = 23.5 * SS / 1.5;   // m/s: the lapa on its floats holds 25 at SPEED_SCALE 1.5 (src/jobs/job-pedalo.js), so a little under that
const RMIN = 3.2;             // the tightest turn, metres
const LB_Y = 1.72, LB_Z = -0.25;   // the blue light on its mast: height over the waterline and place along the boat
const IDLE = 10;              // seconds they wait at the shore, with nothing to chase, before they motor off
const WANT = [0, 1, 2, 2, 3, 3];   // boats by the heat level 0..5 (the escalation, 7 Dec 2026)

// ---------------------------------------------------------------------------------------------------- the model
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e2 = new THREE.Euler();
// a primitive baked into a list: geometry g, centre (x, y, z), turn (rx, ry, rz), size (sx, sy, sz), its own colour
function put(list, g, x, y, z, rx, ry, rz, sx, sy, sz, col) {
  const q = g.toNonIndexed(); q.deleteAttribute('uv');
  q.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e2.set(rx, ry, rz)), _s.set(sx, sy, sz)));
  const n = q.attributes.position.count, cc = new Float32Array(n * 3); _c.set(col);
  for (let i = 0; i < n; i++) { cc[i * 3] = _c.r; cc[i * 3 + 1] = _c.g; cc[i * 3 + 2] = _c.b; }
  q.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  list.push(q);
}
// one canotto, origin on the waterline under the middle, +z the bow: two grey tubes meeting at the bow with a blue stripe, a dark floor and a transom, an outboard with its leg in the
// water, a console with a screen, and a mast with the lamp. The two officers aboard are sprites of the crowd (createCanotti), never part of the model
function canottoGeometry() {
  const SPH = new THREE.SphereGeometry(1, 10, 5), BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
  const L = [], TUBE = '#555b63', STRIPE = '#2f67b8', DECK = '#2c2f33', MOTOR = '#1d2024';
  for (const sx of [-1, 1]) {
    put(L, SPH, sx * 0.78, 0.2, -0.05, 0, 0, 0, 0.36, 0.33, 2.1, TUBE);                 // a tube
    put(L, SPH, sx * 0.5, 0.26, 1.85, 0, sx * -0.5, 0, 0.34, 0.31, 0.9, TUBE);           // the tube turning in at the bow
    put(L, BOX, sx * 0.97, 0.32, -0.1, 0, 0, 0, 0.05, 0.1, 3.0, STRIPE);                 // the blue stripe along the outside
  }
  put(L, SPH, 0, 0.27, 2.28, 0, 0, 0, 0.3, 0.3, 0.42, TUBE);                             // the bow, closed
  put(L, BOX, 0, 0.12, -0.05, 0, 0, 0, 1.3, 0.07, 3.8, DECK);                            // the floor
  put(L, BOX, 0, 0.42, -2.05, 0, 0, 0, 1.6, 0.6, 0.14, TUBE);                            // the transom
  put(L, BOX, 0, 0.62, -2.2, 0, 0, 0, 0.34, 0.5, 0.42, MOTOR);                           // the outboard
  put(L, CYL, 0, 0.0, -2.25, 0, 0, 0, 0.07, 0.7, 0.07, MOTOR);                           // its leg, down into the water
  put(L, BOX, 0, 0.5, -0.35, 0, 0, 0, 0.56, 0.42, 0.34, '#d9dde2');                      // the console
  put(L, BOX, 0, 0.84, -0.18, -0.5, 0, 0, 0.5, 0.26, 0.04, '#3b4a63');                   // its screen
  put(L, CYL, 0, 1.2, LB_Z - 0.0, 0, 0, 0, 0.025, 1.0, 0.025, '#8d949c');                // the mast
  put(L, SPH, 0, LB_Y - 0.2, LB_Z, 0, 0, 0, 0.1, 0.1, 0.1, '#3d78ff');                   // the lamp
  const g = mergeGeometries(L, false); for (const q of L) q.dispose(); SPH.dispose(); BOX.dispose(); CYL.dispose(); return g;
}
// Two wash lines and the wider outboard churn share a scrolling, mipmapped
// foam strip. The vertex alpha tapers to zero, so only the streaks move.
// Keep the coloured water between the arms clear of transparent overdraw.
function foamGeometry() {
  const positions = [], uv = [], colors = [], indices = [];
  function ribbon(x, end, length, halfWidth, spread, phase) {
    const a = positions.length / 3;
    for (const far of [false,true]) for (const side of [-1,1]) {
      positions.push(far ? end + side*spread : x + side*halfWidth, 0, far ? -length : 0);
      uv.push(side<0 ? 0 : 1, phase + (far ? length*.32 : 0));
      colors.push(255,255,255,far ? 0 : 255);
    }
    indices.push(a,a+1,a+2, a+1,a+3,a+2);
  }
  ribbon(-.85,-2.65,6,.24,.62,.13);
  ribbon(.85,2.65,6,.24,.62,.51);
  ribbon(0,0,4,.42,1.08,.8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Uint8BufferAttribute(colors,4,true));
  g.setIndex(indices);
  return g;
}
function foamMaterial() {
  const width = 32, height = 96, data = new Uint8Array(width*height*4);
  let seed = 795;
  for (let y=0; y<height; y++) {
    const t = 2*Math.PI*y/height;
    const drift = .13*Math.sin(3*t)+.08*Math.sin(11*t);
    for (let x=0; x<width; x++) {
      const i = (y*width+x)*4;
      seed = Math.imul(seed,1664525)+1013904223 >>> 0;
      const grain = seed / 4294967296;
      const d = Math.abs((x+.5)*2/width - 1 - drift);
      const wash = Math.max(0, 1 - d*(1.6 + .5*Math.sin(5*t)));
      data[i] = data[i+1] = data[i+2] = 255;
      data[i+3] = Math.min(255, wash*(45 + 295*grain) + Math.max(0,grain-.72)*Math.max(0,1-d)*720);
    }
  }
  const map = new THREE.DataTexture(data,width,height);
  map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map, color: 0xf4fbff, vertexColors: true, transparent: true, opacity: .78, depthWrite: false });
}

export function createCanotti({ scene, camera, car, sea, T, slotTarget, los, peds }) {   // peds: () => the crowd (src/streetlife/pedestrians.js) once it is bound, for the officers
  const isWater = sea && sea.isWater ? sea.isWater : () => false;
  const shore = sea && sea.shoreAt ? sea.shoreAt : () => 1000;
  const pool = [];
  for (let i = 0; i < MAXB; i++) pool.push({ on: false, leave: false, x: 0, z: 0, h: 0, v: 0, yaw: 0, ex: 0, ez: 0, slot: i, tx: 0, tz: 0, ph: i * 2.1, los: false, idleT: 0 });
  const levels = [], batches = new Set();
  let span;
  let mesh = null, foam = null, time = 0, nextSpawn = 0, active = false;
  // The two officers aboard a canotto: carabinieri of the crowd's cast, sprites seated behind the console (the hips CREW_Y above the waterline), placed with the boat
  // every frame like the coachman of a carrozza (src/traffic/carrozze.js). People are never modelled.
  const CREW_X = 0.34, CREW_Y = 0.45, CREW_Z = -0.9;
  for (const b of pool) {
    b.y = SEA_Y; b.crew = [-1, -1];
    b.seat = [-1, 1].map(sx => o => { const s = Math.sin(b.h), c = Math.cos(b.h); o.x = b.x + c * sx * CREW_X + s * CREW_Z; o.z = b.z - s * sx * CREW_X + c * CREW_Z; o.y = b.y + CREW_Y; o.th = b.h; });
  }
  function embark(b) {
    const P = peds && peds(); if (!P || !P.spawnScripted || !P.attachTo) return;
    for (let k = 0; k < 2; k++) { const id = b.crew[k] = P.spawnScripted('carabiniere', b.x, b.z); if (id >= 0) { P.setSize?.(id, 0.84); P.attachTo(id, b.seat[k], { seated: true }); } }
  }
  function land(b) { const P = peds && peds(); for (let k = 0; k < 2; k++) { if (b.crew[k] >= 0 && P) P.remove(b.crew[k]); b.crew[k] = -1; } }

  function build() {   // the first time one is needed
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mesh = new THREE.InstancedMesh(canottoGeometry(), mat, MAXB);
    span = vehicleSpan(mesh.geometry);
    batches.add(mesh);
    for (const budget of budgets) {
      const g = distanceMesh(mesh.geometry,budget);
      const batch = levels.find(m=>m.geometry===g) || (g===mesh.geometry ? mesh : new THREE.InstancedMesh(g,mat,MAXB));
      levels.push(batch); batches.add(batch);
    }
    foam = new THREE.InstancedMesh(foamGeometry(), foamMaterial(), MAXB); foam.renderOrder = -9;
    for (const m of [...batches, foam]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; scene.add(m); }
  }

  // ---- where they come in
  // The nearest shore to the lapa: down the signed distance (src/environment/sea.js shoreAt, + over water) in a few steps; the answer lands in OUT (x, z, and the direction out to sea).
  const OUT = { x: 0, z: 0, nx: 0, nz: 0, ok: false };
  function nearestShore(px, pz) {
    let x = px, z = pz; OUT.ok = false;
    for (let i = 0; i < 8; i++) {
      const s = shore(x, z), gx = shore(x + 2, z) - shore(x - 2, z), gz = shore(x, z + 2) - shore(x, z - 2), gl = hyp(gx, gz);
      if (gl < 0.2) return;
      OUT.nx = gx / gl; OUT.nz = gz / gl;   // towards deeper water
      if (s < 3) { OUT.x = x; OUT.z = z; OUT.ok = true; return; }
      x -= OUT.nx * (s - 2); z -= OUT.nz * (s - 2);
    }
  }
  // a place in the water to launch from: close to the shore on the side nearest the lapa, out of view when there is one (the sort is by distance, plus a penalty for being seen)
  let bx = 0, bz = 0;
  function launchSpot() {
    let best = 1e9; bx = bz = 0;
    nearestShore(car.x, car.z);
    const sx = OUT.ok ? OUT.x : car.x, sz = OUT.ok ? OUT.z : car.z;
    for (let k = 0; k < 36; k++) {   // spots round the lapa, 55 to 135 m out, each tried as it is (water, close to a shore) and as the point on the shore side of it
      const a = k * 0.1745 + 0.3, r = 55 + 40 * (k % 3), x = car.x + Math.cos(a) * r, z = car.z + Math.sin(a) * r;
      if (!isWater(x, z)) continue;
      const s = shore(x, z), near = s > 2 && s < 45;
      const score = hyp(x - sx, z - sz) * 0.5 + r * 0.5 + (near ? 0 : 400) + (T.inView(x, 1, z, 6) ? 700 : 0);
      if (score < best) { best = score; bx = x; bz = z; }
    }
    return best < 1e9;
  }
  function spawn() {
    let b = null; for (const o of pool) if (!o.on) { b = o; break; }
    if (!b || !launchSpot()) return false;
    b.on = true; b.leave = false; b.idleT = 0; b.v = 4; b.yaw = 0; b.ex = b.ez = 0; b.los = false;
    b.x = bx; b.z = bz; b.h = Math.atan2(car.x - bx, car.z - bz);
    if (!mesh) build();
    b.y = SEA_Y; embark(b);
    return true;
  }
  function remove(b) { b.on = false; land(b); }

  // a step that keeps a boat on the water: its next place is water, and a couple of metres off the shore unless it is already closer and the step does not take it nearer
  const afloat = (x, z, nx, nz) => { if (!isWater(nx, nz)) return false; const s1 = shore(nx, nz); return s1 > 2 || s1 >= shore(x, z); };

  // ---- the chase: the same slot steering as the cars in the box-in mode (drive in src/police/police.js), per frame, on the water only
  function steer(b, dt, chase) {
    let dx, dz;
    if (chase) { slotTarget(b); dx = b.tx - b.x; dz = b.tz - b.z; }
    else { dx = b.x - car.x; dz = b.z - car.z; if (hyp(dx, dz) < 1) dz = 1; }   // away from the lapa
    const d = hyp(dx, dz), err = wrapPi(Math.atan2(dx, dz) - b.h), maxYaw = Math.max(b.v, 1.6) / RMIN;
    b.yaw = clamp(err * 3.2, -maxYaw, maxYaw); b.h += b.yaw * dt;
    const psp = hyp(car.vx, car.vz), pd = hyp(car.x - b.x, car.z - b.z);
    let vd = chase ? Math.min(d * 1.1, VMAX) : VMAX * 0.5;
    if (Math.abs(err) > 1.0) vd *= 0.5;
    if (chase && pd < 14) vd = Math.min(vd, psp + 5.5);   // close in gently: they box the lapa in, they do not ram it
    b.v += clamp(vd - b.v, -9 * dt, 5 * dt);
    const nx = b.x + (Math.sin(b.h) * b.v + b.ex) * dt, nz = b.z + (Math.cos(b.h) * b.v + b.ez) * dt;
    if (afloat(b.x, b.z, nx, nz)) { b.x = nx; b.z = nz; } else { b.v *= 0.6; b.ex *= 0.5; b.ez *= 0.5; }   // the shore: brake and wait
    const damp = Math.exp(-4 * dt); b.ex *= damp; b.ez *= damp;
    if (chase) {   // keep clear of the lapa (it is not pushed) and of each other
      const ox = b.x - car.x, oz = b.z - car.z, od = hyp(ox, oz);
      if (od < 3.2 && od > 1e-3 && isWater(b.x + ox / od * (3.2 - od), b.z + oz / od * (3.2 - od))) { b.x += ox / od * (3.2 - od); b.z += oz / od * (3.2 - od); }
      for (const o of pool) {
        if (o === b || !o.on) continue;
        const px = b.x - o.x, pz = b.z - o.z, pdd = hyp(px, pz);
        if (pdd < 3.4 && pdd > 1e-3 && isWater(b.x + px / pdd * 0.5, b.z + pz / pdd * 0.5)) { b.x += px / pdd * 0.5 * 0.5; b.z += pz / pdd * 0.5 * 0.5; }
      }
    }
  }

  // ---- once a frame: launch, steer, draw
  function update(dt, lv, calm) {   // lv: the heat level; calm: no chase on the water now (a busted card, a quarter hunting the lapa)
    time += dt;
    active = lv > 0 && !calm && !car.flying && !!car.floats && isWater(car.x, car.z);
    let n = 0; for (const b of pool) if (b.on) n++;
    if (active && n < WANT[lv] && time >= nextSpawn) { if (spawn()) n++; nextSpawn = time + 2.5; }
    if (!n && !mesh) return;
    let k = 0;
    for (const m of batches) m.count = 0;
    for (const b of pool) {
      if (!b.on) continue;
      if (active) { b.idleT = 0; b.leave = false; } else if (b.v < 3 && (b.idleT += dt) > IDLE) b.leave = true;   // nothing to chase: once stopped at the shore, wait a while, then motor off
      steer(b, dt, !b.leave);
      const d = hyp(b.x - car.x, b.z - car.z);
      if ((b.leave || d > 320) && !T.inView(b.x, 1, b.z, 5)) { remove(b); continue; }   // gone once out of view (or left far behind)
      const t = time + b.ph, sp = clamp(b.v / VMAX, 0, 1);
      const heave = 0.05 * Math.sin(t * 1.9) + 0.025 * Math.sin(t * 3.1 + 1.3), pitch = 0.035 * Math.sin(t * 1.4 + 0.7) - 0.06 * sp, roll = 0.045 * Math.sin(t * 1.15 + 2.0) - b.yaw * 0.05 * sp;
      const y = b.y = SEA_Y + 0.02 + heave;
      _m.compose(_p.set(b.x, y, b.z), _q.setFromEuler(_e.set(pitch, b.h, roll)), _s.set(1, 1, 1));
      b.tier = vehicleTier(b.tier,span,b.x,y,b.z,camera);
      const batch = levels[b.tier];
      batch.setMatrixAt(batch.count++, _m);
      // Scale aft from the transom, never from midships. The outboard
      // stays at -2.25 m regardless of the length of its wash.
      const w = clamp(b.v / 4 - .15, 0, 1.6);
      if (w > .03) {
        _p.set(b.x - Math.sin(b.h)*2.15, SEA_Y + .045, b.z - Math.cos(b.h)*2.15);
        _m.compose(_p, _q.setFromEuler(_e2.set(0,b.h,0)), _s.set(1,1,w));
        foam.setMatrixAt(k++, _m);
      }
    }
    if (mesh) {
      foam.count = k; foam.visible = k > 0;
      if (k) {
        foam.material.map.offset.y = -(time * 1.25 % 1);
        foam.instanceMatrix.needsUpdate = true;
      }
      for (const m of batches) {
        m.visible = m.count > 0;
        if (m.count) m.instanceMatrix.needsUpdate = true;
      }
    }
  }
  // the flashing blue and red of the mast lamp: the glow of the light bars (createBeacons)
  function glow(fx, night, t) {
    const pulse = night ? 1 : 0.65, size = night ? 2.4 : 1.8; let j = 0;
    for (const b of pool) {
      if (!b.on) continue;
      const ph = Math.floor((t * 6 + j++ * 0.37) % 2) === 0, sn = Math.sin(b.h), cs = Math.cos(b.h);
      fx.add(b.x + sn * LB_Z, SEA_Y + LB_Y + 0.1, b.z + cs * LB_Z, ph ? 0.2 : 1, ph ? 0.4 : 0.15, ph ? 1 : 0.15, size * pulse * 1.15);
    }
  }
  // the line of sight to the lapa (a few times a second, src/police/police.js tick): true when any canotto sees it
  function look() {
    let any = false;
    for (const b of pool) {
      if (!b.on) continue;
      const d = hyp(b.x - car.x, b.z - car.z); b.los = d < 75 && los(b.x, b.z, car.x, car.z); if (b.los) any = true;
    }
    return any;
  }
  const near = r => { let n = 0; for (const b of pool) if (b.on && hyp(b.x - car.x, b.z - car.z) < r) n++; return n; };   // how many are within r of the lapa
  const release = () => { for (const b of pool) if (b.on) b.leave = true; };   // busted or the heat gone: they motor off (and are removed out of view)
  return { update, glow, look, near, release, active: () => active, count: () => { let n = 0; for (const b of pool) if (b.on) n++; return n; }, pool, VMAX };
}
