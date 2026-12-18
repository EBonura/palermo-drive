import { railTime, railObservers } from '../online/street-clock.js';
import { tramSchedule, tramAt } from './tram-schedule.js';
// Palermo's tram: tracks, platforms, catenary poles and wire, and the trams themselves.
//
//   * per tile (tile.tram, tools/tram.py; the black iron railing along the median is in tile.fences): buildTram(tr, key) returns one Group: the rails
//     (a strip of track concrete with two rails, laid just above whatever street layer the track lies in), the platforms with shelters and benches at the stops
//     (st.w the half width of an island platform OSM maps as an area, else 1.3 m),
//     the dark red catenary poles (instanced) and the wire (one line mesh). Catenary pole spacing is a design value (30 m): nothing says where the real
//     poles stand.
//   * the trams: assets/traffic/tram-lines.js has the seven line patterns (path along the OSM tracks, stops with their chainage, the timetable headway).
//     Every pattern gets a few trams (as many as the headway asks for, at most five), each of three articulated modules following the path; they
//     slow to every stop, wait, and at the end of the line start on the other direction. They are solid: the lapa bounces off a module, and a tram
//     stops for a car on the track ahead. Trams run from the physics step (hooks.tick) and collide from hooks.fall, wrapped here; the world draws them once a frame (drawTrams).
import * as THREE from 'three';
import { tramAtlas, tramTrack } from './tram-atlas.js';
import { platforms, poleModel, tramBody } from './tram-models.js';
import { tramTrackGeometry } from './tram-track.js';
import { groundY, hooks } from '../core/core.js';
import { TRAM_PATTERNS } from '../../assets/traffic/tram-lines.js';

let raisedFn = () => false, root = null;
export function initTrams({ raised, scene }) { raisedFn = raised; root = scene; startTrams(); }

const hh = Math.hypot;
const LIFT = 0.05, LIFT_RAISED = 0.2;

// ---------- static pieces of a tile ----------
let railMat = null, poleGeo = null, poleMat = null, solidMat = null, wireMat = null;
function assets() {
  if (railMat) return;
  railMat = new THREE.MeshStandardMaterial({ map: tramTrack(), roughness: .95, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  solidMat = new THREE.MeshStandardMaterial({ map: tramAtlas(), side: THREE.DoubleSide, roughness: .8 });
  wireMat = new THREE.LineBasicMaterial({ color: '#2b2b2e' });
  poleGeo = poleModel();
  poleMat = new THREE.MeshStandardMaterial({ map: tramAtlas(), side: THREE.DoubleSide, roughness: .7, metalness: .16 });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

export function buildTram(tr, key) {
  if (!tr) return null;
  assets();
  const g = new THREE.Group(); g.name = 'tram';
  const lift = (x, z) => groundY(x, z) + (raisedFn(x, z) ? LIFT_RAISED : LIFT);
  const { bed, line } = tramTrackGeometry(tr.r, lift);
  if (bed) { const m = new THREE.Mesh(bed, railMat); m.receiveShadow = true; g.add(m); }
  if (line) g.add(new THREE.LineSegments(line, wireMat));
  const stop = platforms(tr.s, groundY);
  if (stop) { const m = new THREE.Mesh(stop, solidMat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  const poles = tr.o?.length || 0;
  if (poles) {
    // world.disposeObj disposes each tile's geometry. Keep the pole template
    // off that path, and release the tile's instance buffer with its clone.
    const im = new THREE.InstancedMesh(poleGeo.clone(), poleMat, poles);
    im.geometry.addEventListener('dispose', () => im.dispose());
    tr.o.forEach(([x, z, yaw], i) => {
      // The baker stores track heading: local X already points across it.
      _e.set(0, yaw, 0, 'YXZ'); _q.setFromEuler(_e);
      _p.set(x, groundY(x, z) + (raisedFn(x, z) ? .15 : 0), z);
      im.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.computeBoundingSphere(); g.add(im);
  }
  g.userData.tris = ((bed?.index.count || 0) + (stop?.index.count || 0) + poles * poleGeo.index.count) / 3;
  return g;
}

// ---------- the trams ----------
const MODULES = 3, MOD_LEN = 8.6, GAP = 0.4, SPEED = 9.0, ACC = 0.9, DEC = 1.1, DWELL = 9;
const trams = [];
let meshes = null;
function pathOf(pt) {
  if (pt.cum) return pt;
  const p = pt.path, n = p.length / 2, cum = new Float32Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + hh(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
  pt.cum = cum; pt.L = cum[n - 1]; return pt;
}
const _a = { x: 0, z: 0, yaw: 0 };
function at(pt, s) { // position and heading at chainage s
  const cum = pt.cum, p = pt.path; s = Math.max(0, Math.min(pt.L, s));
  let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < s) lo = mid; else hi = mid; }
  const t = (s - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  _a.x = p[2 * lo] + (p[2 * hi] - p[2 * lo]) * t; _a.z = p[2 * lo + 1] + (p[2 * hi + 1] - p[2 * lo + 1]) * t;
  _a.yaw = Math.atan2(p[2 * hi] - p[2 * lo], p[2 * hi + 1] - p[2 * lo + 1]);
  return _a;
}
function startTrams() {
  if (meshes || !root) return;
  const pats = TRAM_PATTERNS.map(p => pathOf({ ...p }));
  const mat = new THREE.MeshStandardMaterial({ map: tramAtlas(), roughness: 0.55, metalness: 0.15 });
  const fleetSize = p => Math.max(1, Math.min(5, Math.round(p.L / (p.head * 60 * SPEED))));
  const total = pats.reduce((n,p) => n+fleetSize(p), 0);
  // Share two citywide batches and a single texture. Reverse the rear
  // driving cab instead of putting two windscreens on every module.
  const batch = (centre, count) => {
    const geo = tramBody(MOD_LEN, centre);
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.castShadow = m.receiveShadow = true; m.name = 'trams';
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Bodies only yaw, so a vertical collector does not enlarge the
    // horizontal visibility radius. Include a centimetre for Float32.
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    reach = Math.max(reach, Math.hypot(max.x, Math.max(-min.z, max.z))+.01);
    height = Math.max(height, max.y+.01);
    root.add(m);
    return m;
  };
  meshes = [batch(false, 2*total), batch(true, total)];
  let mi = 0;
  pats.forEach((pt, pi) => {
    const n = fleetSize(pt);
    const col = new THREE.Color(pt.color).lerp(new THREE.Color('#ffffff'), 0.82);
    for (let k = 0; k < n; k++) {
      const T = { pi, pt, s: (pt.L / n) * k + 30, v: SPEED * (k % 2 ? 0.6 : 1), dwell: 0, hold: 0, next: 0, idx: mi, px: new Float64Array(MODULES), pz: new Float64Array(MODULES), pyaw: new Float64Array(MODULES) };
      T.next = pt.stops.findIndex(st => st.s > T.s);
      meshes[0].setColorAt(mi*2, col); meshes[0].setColorAt(mi*2+1, col);
      meshes[1].setColorAt(mi, col);
      mi++; trams.push(T);
    }
  });
  // Test the same per-tram bounds for the camera and each shadow map.
  // One city-wide sphere would always pass, even far from every track.
  const parts = new Float32Array(trams.length * 6), box = new THREE.Box3();
  const mover = { box: [0, 0, 0, 0, 0, 0], parts };
  const intersects = frustum => {
    for (let i = 0; i < parts.length; i += 6) {
      box.min.set(parts[i], parts[i + 5], parts[i + 1]);
      box.max.set(parts[i + 2], parts[i + 4], parts[i + 3]);
      if (frustum.intersectsBox(box)) return true;
    }
    return false;
  };
  for (const m of meshes) {
    m.instanceColor.needsUpdate = true;
    m.userData.leanMover = mover;
    m.intersectsFrustum = intersects;
  }
  const other = pi => pats.findIndex((q, j) => j !== pi && q.line === pats[pi].line);
  pats.forEach((pt,i)=>{pt.schedule=tramSchedule(pt);pt.index=i;});
  for(const T of trams){
    T.origin=T.pt;T.reverse=pats[other(T.pi)];
    T.phase=(T.s-30)/T.pt.L*T.pt.schedule.period;
    T.delay=0;
  }
  const tick = dt => {
    const now=railTime();
    if(now===null)stepTrams(dt,pats,other);
    else sharedTrams(dt,now);
  };
  const prevTick = hooks.tick; hooks.tick = dtt => { if (prevTick) prevTick(dtt); tick(dtt); };
  const prevFall = hooks.fall; hooks.fall = (car, ball) => { if (prevFall) prevFall(car, ball); collideTrams(car); };
  writeInstances();
}

let car0 = null;
// Blocking is a short-lived exception to the schedule. Both drivers see a
// stopped tram, then it recovers the delay gradually. No packets per tram.
function sharedTrams(dt,now) {
  const peers=railObservers(), t=performance.now();
  for(const T of trams){
    let stop=T.hold>0;
    T.hold=Math.max(0,T.hold-dt);
    if(!stop && !T.dwell && car0 && !(car0.agl>3))stop=blocked(T,car0);
    if(!stop && !T.dwell && peers.size)for(const p of peers.values()){
      if(p.shown && !p.away && !(p.h>3) && t-p.lastRx<(p.parked?16000:6000) &&
         Math.abs(p.x-T.px[0])<32 && Math.abs(p.z-T.pz[0])<32 && blocked(T,p)){stop=true;break;}
    }
    const elapsed=now-T.sampleAt;
    if(!(elapsed>=0 && elapsed<1))T.delay=0;
    else if(stop)T.delay=Math.min(2,T.delay+elapsed);
    else T.delay=Math.max(0,T.delay-.35*elapsed);
    T.sampleAt=now;
    const prev=T.dwell;
    tramAt(T,T.origin,T.reverse,now+T.phase-T.delay);
    if(stop && T.delay<2)T.v=0;
    T.pi=T.pt.index;
    if(prev>0 && !T.dwell && elapsed<1)T.bell=true;

  }
  moved=true;
}
function stepTrams(dt, pats, other) {
  for (const T of trams) {
    const pt = T.pt;
    if(T.sampleAt!==undefined){
      T.sampleAt=undefined;T.next=pt.stops.findIndex(st=>st.s>T.s);
    }
    if (T.dwell > 0) { T.dwell -= dt; T.v = 0; if (T.dwell <= 0) { T.next = pt.stops.findIndex(st => st.s > T.s + 5); T.bell = true; } continue; }   // (bell: it rings as it leaves, src/audio/ambience.js)
    if (T.hold > 0) { T.hold -= dt; T.v = Math.max(0, T.v - 6 * dt); }
    else {
      let vt = SPEED;
      const st = pt.stops[T.next];
      if (st) { const d = st.s - T.s; if (d < 1.0) { T.dwell = DWELL; T.v = 0; T.next = -1; continue; } vt = Math.min(vt, Math.sqrt(2 * DEC * Math.max(0, d - 1.5)) + 0.6); }
      if (car0 && blocked(T, car0)) vt = 0;
      T.v += Math.max(-DEC * 1.6 * dt, Math.min(ACC * dt, vt - T.v));
    }
    T.s += T.v * dt;
    if (T.s >= pt.L - 2) {   // the end of the line: wait, then start the other way
      const o = other(T.pi);
      if (o >= 0) { T.pi = o; T.pt = pats[o]; T.s = 4; T.v = 0; T.dwell = 6; T.next = -1; }
      else { T.s = 4; T.dwell = 6; }
    }
  }
  moved = true;
}
function blocked(T, car) { // a car on the track within 14 m ahead of the nose
  const f = at(T.pt, T.s), fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), dx = car.x - f.x, dz = car.z - f.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
  return along > -2 && along < 14 && side < 2.6;
}
// Where module m of a tram is: its centre and heading, from the tram's chainage. The collision asks at every physics step, and only for the trams near the lapa.
function place(T, m) { const a = at(T.pt, T.s - m * (MOD_LEN + GAP) - MOD_LEN / 2); T.px[m] = a.x; T.pz[m] = a.z; T.pyaw[m] = a.yaw; }
// The instances are written once a frame (drawTrams, called from world.update before the frame is drawn), not at each of the 2 to 4 physics steps in it:
// only the last write of a frame was ever seen.
let moved = true, reach = 0, height = 0;
export function drawTrams() { if (moved) writeInstances(); }
function writeInstances() {
  if (!meshes) return;
  moved = false;
  const L = meshes[0].userData.leanMover, B = L.box, P = L.parts; let q = 0;
  B[0] = B[1] = B[5] = Infinity; B[2] = B[3] = B[4] = -Infinity;
  for (const T of trams) {
    let x0 = Infinity, z0 = Infinity, y0 = Infinity, x1 = -Infinity, z1 = -Infinity, y1 = -Infinity;
    for (let m = 0; m < MODULES; m++) {
      const s = T.s - m * (MOD_LEN + GAP) - MOD_LEN / 2, a = at(T.pt, s), x = a.x, z = a.z, yaw = a.yaw;
      _e.set(0, m === 2 ? yaw + Math.PI : yaw, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(x, groundY(x, z) + (raisedFn(x, z) ? LIFT_RAISED : LIFT), z);
      _m.compose(_p, _q, _s);
      if (m === 1) meshes[1].setMatrixAt(T.idx, _m);
      else meshes[0].setMatrixAt(T.idx*2 + (m === 2 ? 1 : 0), _m);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (_p.y < y0) y0 = _p.y; if (_p.y > y1) y1 = _p.y;
    }
    P[q] = x0 - reach; P[q + 1] = z0 - reach; P[q + 2] = x1 + reach; P[q + 3] = z1 + reach; P[q + 4] = y1 + height; P[q + 5] = y0 - .01;
    if (P[q] < B[0]) B[0] = P[q]; if (P[q + 1] < B[1]) B[1] = P[q + 1]; if (P[q + 2] > B[2]) B[2] = P[q + 2]; if (P[q + 3] > B[3]) B[3] = P[q + 3]; if (P[q + 4] > B[4]) B[4] = P[q + 4]; if (P[q + 5] < B[5]) B[5] = P[q + 5];
    q += 6;
  }
  meshes[0].instanceMatrix.needsUpdate = meshes[1].instanceMatrix.needsUpdate = true;
}
const R_CAR = 0.78, R_TRAM = 1.5;
function collideTrams(car) {
  car0 = car;
  if (car.agl > 3) return;   // flying over it (src/player/vehicle-air.js)
  const sn = Math.sin(car.th), cs = Math.cos(car.th);
  for (const T of trams) {
    place(T, 0);
    if (Math.abs(T.px[0] - car.x) > 40 || Math.abs(T.pz[0] - car.z) > 40) continue;
    for (let m = 0; m < MODULES; m++) {
      if (m) place(T, m);
      const yaw = T.pyaw[m], fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (const o of [-3, 0, 3]) {
        const cx = T.px[m] + fx * o, cz = T.pz[m] + fz * o;
        for (const a of [0.72, -0.72]) {
          const px = car.x + sn * a, pz = car.z + cs * a;
          let nx = px - cx, nz = pz - cz, d = hh(nx, nz); const rs = R_CAR + R_TRAM;
          if (d >= rs) continue;
          if (d < 1e-4) { nx = 0; nz = 1; d = 1e-4; } else { nx /= d; nz /= d; }
          car.x += nx * (rs - d); car.z += nz * (rs - d);
          const vn = (car.vx - fx * T.v) * nx + (car.vz - fz * T.v) * nz;
          if (vn < 0) { car.vx -= (1.25) * vn * nx; car.vz -= (1.25) * vn * nz; if (car.vf !== undefined) car.vf = car.vx * sn + car.vz * cs; }
          T.hold = 1.2;
        }
      }
    }
  }
}
export const tramStats = () => ({ trams: trams.length });
// The tram nearest to (x, z), for its sound (src/audio/ambience.js): out = { d, x, z, v, bell }. bell is true once for a tram that has just left a stop within 110 m.
export function tramNear(x, z, out) {
  out.d = 1e9; out.bell = false; let bd = 1e18;
  for (const T of trams) {
    const dx = T.px[0] - x, dz = T.pz[0] - z, d = dx * dx + dz * dz;
    if (T.bell) { T.bell = false; if (d < 110 * 110) out.bell = true; }
    if (d < bd) { bd = d; out.x = T.px[0]; out.z = T.pz[0]; out.v = T.v; }
  }
  if (bd < 1e18) out.d = Math.sqrt(bd);
  return out;
}
export const tramDebug = () => trams.map(T => { place(T, 0); return { line: T.pt.line, dir: T.pt.dir, s: Math.round(T.s), v: +T.v.toFixed(1), x: Math.round(T.px[0]), z: Math.round(T.pz[0]), dwell: Math.round(T.dwell), yaw: T.pyaw[0] }; });
