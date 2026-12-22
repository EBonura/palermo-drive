import { garageDesigns, streetDesigns } from './travel-designs.js';
import { buildHorse } from '../vehicles/horse.js';
import { cyclePanel, saddle, mudguard } from '../vehicles/cycle-panels.js';
import { apePanels, transitPanels } from '../vehicles/commercial-body.js';
// The garage vehicles and the tamarro parts, as merged-geometry templates. Owned by the driving work.
//   buildVehicleModel({ type, livery, parts }) -> a rig for one vehicle (used for the local car and for remote players, src/online/online.js)
// A rig is { root, lean, tilt, bar, wheels, meshes, ... , pose(p), dispose() }, see instantiate() at the bottom.
// Everything is built from boxes, cylinders and spheres in car-frame coordinates (origin on the ground under the middle of the
// vehicle, +z forward, +x left, y up) by src/player/vehicle-kit.js, one merged mesh per material per group. A few thousand triangles each.
import { commercialCab, freight, cycleTrim, hatchTrim, lorryTrim, transitTrim, padded, rounded } from './coachwork.js';
import { cabDoors, batchCab, mountCab } from './lapa-cab.js';
import { passengerCab, cushion } from './calessino.js';
import { attachShell } from '../vehicles/shell.js';
import { streetBody, TRIM } from '../vehicles/street-body.js';
import { vehicleLOD, VehicleRoot } from '../vehicles/detail.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, box, cyl, cylX, linerX, cylZ, sph, tor, plane, hexa, prism, PI, TAU } from './vehicle-kit.js';
import { MAT, colMat, paintedSet, paintSet, clonedSet, neonMats, stkUV, plainMat, makePalette, dropPalette, paintMaterial, SURFACE, coatOf, setCoat, BRIGHT_TRIM, PAINT_MIRROR, SEE_IN } from './vehicle-art.js';
import { SURF_PAL, SURF, mirrorOf, bakeShade } from '../vehicles/surface.js';
import { cleanLook, lookKey, busLine } from '../garage/garage.js';
import { busShell } from '../../assets/traffic/models.js';   // the city bus is the traffic's own, face for face
import { ledBoard, LED } from '../vehicles/led-board.js';
import { driver } from '../garage/driver.js';

// ---------- shared assemblies ----------
// One wheel: tyre + rim, in the wheel's own frame (the axle is the origin). style: 'lapa' whitewall, 'bike' alloy, 'car' flashy (alloy below).
function addWheel(K, W, style, rimOpt, M) {
  const r = W.r, w = W.w, S = W.s, X = W.x;
  if (K.compact) {
    S.add(MAT.tyre,cylX(r,r,w,12));
    for (const side of [-1,1]) {
      S.add(rimOpt === 'oro' ? MAT.gold : rimOpt === 'neri' ? MAT.black : rimOpt === 'rosa' ? PINKM : rimOpt ? MAT.chrome : MAT.white,new THREE.CircleGeometry(r*.74,10),side*(w/2+.004),0,0,0,side*PI/2);
      if (W.cx && side !== Math.sign(W.cx)) continue;
      if (rimOpt === 'spinner') for (let k = 0; k < 2; k++)
        W.x.add(MAT.chrome,plane(r*1.3,r*.12),side*(w/2+.013),0,0,0,side*PI/2,k*PI/2);
      S.add(MAT.chrome,new THREE.CircleGeometry(r*.4,8),side*(w/2+.007),0,0,0,side*PI/2);
      S.add(MAT.dark,new THREE.CircleGeometry(r*.19,6),side*(w/2+.01),0,0,0,side*PI/2);
    }
    return;
  }
  if (style === 'cart') {
    // Narrow, lightweight racing wheels with paired wire spokes.
    S.add(MAT.tyre,tor(r*.955,r*.045,5,24).clone().rotateY(PI/2));
    S.add(M.trim,tor(r*.904,r*.026,3,24).clone().rotateY(PI/2));
    for(let k=0;k<8;k++) S.add(MAT.chrome,box(.011,.01,r*1.8),0,0,0,k*PI/8);
    S.add(M.trim,cylX(.054,.054,w+.053,8));
    return;
  }
  if (style === 'car') { alloy(K, W, rimOpt); return; }
  if (style === 'moped') S.add(MAT.tyre, tor(r * 0.9, r * 0.1, 6, 22).clone().rotateY(PI / 2)); else {
    // Rolled shoulders, a flat contact band and sidewalls meeting the rim.
    const profile = [[.01,-.47],[.76,-.47],[.92,-.5],[1,-.33],[1,.33],[.92,.5],[.76,.47],[.01,.47]];
    const tyre = new THREE.LatheGeometry(profile.map(([a,b])=>new THREE.Vector2(a*r,b*w)),12);
    S.add(MAT.tyre, tyre.rotateZ(PI / 2));
  }
  const rm = rimOpt === 'oro' ? MAT.gold : rimOpt === 'neri' ? MAT.black : (rimOpt === 'cromati' || rimOpt === 'spinner') ? MAT.chrome : rimOpt === 'rosa' ? PINKM : rimOpt === 'bianchi' ? MAT.white : null;
  const spokes = (mat, n = 3, len = 1.3, wd = 0.12) => { for (let k = 0; k < n; k++) S.add(mat, box(w + 0.03, r * wd, r * len), 0, 0, 0, k * PI / n); };
  if (rm) { // a chosen rim (a tuning part: it vanishes with the others when the vehicle is stripped, leaving the bare tyre)
    K.stage = 1;
    S.add(rimOpt === 'neri' ? MAT.dark : rm, cylX(r * (style === 'lapa' ? 0.78 : 0.72), r * (style === 'lapa' ? 0.78 : 0.72), w + 0.012, 14));
    S.add(rimOpt === 'bianchi' ? MAT.chrome : rm, cylX(r * 0.22, r * 0.22, w + 0.034, 10)); spokes(rimOpt === 'bianchi' ? MAT.chrome : rm, 3, 1.36, 0.14);
    if (rimOpt === 'neri') S.add(colMat('#f27aa8', 0.5, 0.2), tor(r * 0.7, r * 0.03, 4, 18).clone().rotateY(PI / 2), 0, 0, 0);
    K.stage = null;
  } else if (style === 'lapa') {
    S.add(MAT.white, cylX(r * 0.78, r * 0.78, w + 0.012, 14)); S.add(MAT.chrome, cylX(r * 0.4, r * 0.4, w + 0.026, 10)); S.add(MAT.dark, box(w + 0.03, 0.03, r * 0.5));
  } else if (style === 'ape') { // the Ape's little steel wheel: a fat tyre, a pressed rim sunk into it, a dark hub cap and the ring of nuts. The rim is of a material that casts a shadow like the tyre, so a wheel is one mesh
    S.add(RIM_STEEL, cylX(r * 0.6, r * 0.6, w + 0.008, 12)); S.add(RIM_WELL, cylX(r * 0.4, r * 0.4, w + 0.016, 10)); S.add(RIM_STEEL, cylX(r * 0.17, r * 0.17, w + 0.04, 8));
  } else if (style === 'moped') { // thin chrome rim, a small hub and crossing wire spokes (the tyre is narrow: the rim shows through from both sides)
    S.add(MAT.chrome, tor(r * 0.8, r * 0.035, 3, 12).clone().rotateY(PI / 2)); S.add(MAT.alu, cylX(r * 0.14, r * 0.14, w + 0.04, 8)); spokes(MAT.chrome, 8, 1.58, 0.016);
  } else if (style === 'bike') {
    S.add(MAT.alu, cylX(r * 0.74, r * 0.74, w + 0.01, 14)); S.add(MAT.chrome, cylX(r * 0.2, r * 0.2, w + 0.03, 10)); spokes(MAT.dark, 3, 1.3, 0.1);
  }
  if (rimOpt === 'spinner') { K.stage = 1; // free-spinning blades on the outside (they keep turning when the wheel stops)
    const sides = Math.abs(W.cx) < 0.02 ? [-1, 1] : [Math.sign(W.cx)];
    for (const sd of sides) for (let k = 0; k < 3; k++) X.add(MAT.chrome, box(0.02, r * 0.17, r * 1.62), sd * (w / 2 + 0.02), 0, 0, k * PI / 3);
    for (const sd of sides) X.add(MAT.gold, cylX(r * 0.16, r * 0.16, 0.04, 8), sd * (w / 2 + 0.03), 0, 0);
    K.stage = null;
  }
}

// The Macchina tascia's wheels: a low tyre, a wide polished lip and five split spokes over a dark dish, a gold cap. A chosen rim is the same alloy in its own finish.
function alloy(K, W, rimOpt) {
  const r = W.r, w = W.w, S = W.s, X = W.x, sd = Math.sign(W.cx) || 1, h = w / 2, at = x => sd * (h + x), ry = sd * PI / 2;
  const tyre = [[.74, -.5], [.95, -.5], [1, -.34], [1, .34], [.95, .5], [.76, .5]];
  S.add(MAT.tyre, new THREE.LatheGeometry(tyre.map(([a, b]) => new THREE.Vector2(a * r, b * w)), 12).rotateZ(PI / 2));
  const chosen = rimOpt && rimOpt !== 'spinner', rm = rimOpt === 'oro' ? MAT.gold : rimOpt === 'neri' ? MAT.black : rimOpt === 'rosa' ? PINKM : rimOpt === 'bianchi' ? MAT.white : MAT.chrome;
  S.add(MAT.dark, new THREE.CircleGeometry(r * .76, 14), at(-.03), 0, 0, 0, ry);
  S.add(MAT.dark, new THREE.CircleGeometry(r * .76, 8), -sd * h * .98, 0, 0, 0, -ry);
  if (rimOpt) K.stage = 1;
  S.add(rimOpt === 'neri' ? PINKM : rm, new THREE.RingGeometry(r * .66, r * .77, 14, 1), at(.002), 0, 0, 0, ry);
  const pos = [];
  for (let k = 0; k < 5; k++) for (const o of [-1, 1]) {
    const a = k * TAU / 5, p = (rr, q, x) => [at(x), r * (rr * Math.cos(a) - q * Math.sin(a)), r * (rr * Math.sin(a) + q * Math.cos(a))];
    const c = [p(.12, o * .02, .012), p(.12, o * .11, .012), p(.69, o * .19, .001), p(.69, o * .07, .001)];
    if (sd * o > 0) c.reverse();
    pos.push(...c[0], ...c[1], ...c[2], ...c[0], ...c[2], ...c[3]);
  }
  S.add(rm, runGeo(pos));
  S.add(chosen && rimOpt !== 'bianchi' ? rm : MAT.gold, new THREE.CircleGeometry(r * .15, 8), at(.016), 0, 0, 0, ry);
  if (rimOpt === 'spinner') {   // free-spinning blades on the outside (they keep turning when the wheel stops)
    for (let k = 0; k < 3; k++) X.add(MAT.chrome, box(.02, r * .17, r * 1.5), sd * (h + .03), 0, 0, k * PI / 3);
    X.add(MAT.gold, cylX(r * .16, r * .16, .04, 8), sd * (h + .04), 0, 0);
  }
  K.stage = null;
}

const RIM_STEEL = new THREE.MeshStandardMaterial({ color: '#c9ccce', roughness: 0.5, metalness: 0.35 }), RIM_WELL = new THREE.MeshStandardMaterial({ color: '#3a3c40', roughness: 0.7, metalness: 0.2 });
setCoat(RIM_STEEL, mirrorOf(SURF.steel));

// Decal quad on a flat surface. face: 'x+' 'x-' 'z-' 'z+' 'y+'. w along the reading direction, h across.
function decal(T, key, cx, cy, cz, w, h, face) {
  const g = plane(w, h).clone(), [u0, v0, u1, v1] = stkUV(key), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  const rot = { 'x+': [0, PI / 2, 0], 'x-': [0, -PI / 2, 0], 'z-': [0, PI, 0], 'z+': [0, 0, 0], 'y+': [-PI / 2, 0, 0] }[face];
  T.add(MAT.sticker, g, cx, cy, cz, rot[0], rot[1], rot[2]);
}

// ===================================================================================================================
// LAPE
// ===================================================================================================================
// Merge the shared bodywork by material before handing it to the kit.
function commercialPanels(T,M,draw) {
  const mats={black:MAT.black,silver:MAT.chrome,blue:M.trim,orange:BUS_ORANGE,
    amber:MAT.orange,lamp:MAT.lamp,tail:MAT.tail,door:BUS_DOOR,body:M.body,glass:MAT.glaze};
  const batches=new Map();
  draw((key,a,b,c,d)=>{
    const mat=mats[key];
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat).push(...a,...b,...c,...a,...c,...d);
  });
  for(const [mat,pos] of batches)T.add(mat,runGeo(pos));
}

// The enclosed cab, shared by the Cassone and Lapa 50 (drawn after the real thing): a tub narrower than the load behind it that tapers to a blunt prow with one headlamp, a big
// raked windscreen, the single front wheel in the open under the nose with its deep mudguard, the handlebar, the seat. Model units (the kit scales them: the Lapa 50
// by 0.86): the wheels, the seat, the handlebar and the pivots are where the first lape had them, so the driver, the physics and the tuning parts are untouched.
//   o.closed  a hard roof, glazed doors, a back wall (the van and the pickup); else open sides and a bare screen frame (the Calessino)
//   o.flank   the material of the cab's flanks (the Calessino's painted cab), o.post of the screen posts, o.wheel the wheel style
function apeCab(K, M, P, o = {}) {
  const T = K.on('tilt'), B = K.on('bar'), flankM = o.flank || M.body, postM = o.post || M.body, GLASS = MAT.glaze, BRIGHT = BRIGHT_TRIM;   // o.bright: the bright trim of a vehicle on src/vehicles/surface.js (the lamp's rim, the bumper bar, the handles, the mirror's back)
  const Z0 = -0.14, Z1 = 0.84, ZW = 1.3, ZN = 1.6;                                              // cab back, wheel recess, windscreen foot, nose tip
  const hw = z => 0.62 - (z - Z0) * (0.12 / (ZW - Z0)), yaw = Math.atan2(0.12, ZW - Z0);        // half width of the cab at z (it narrows forwards), and the angle of its flanks
  const ring = (y, za, zb, xa = hw(za), xb = hw(zb)) => [[-xa, y, za], [xa, y, za], [xb, y, zb], [-xb, y, zb]];
  const solid = (mat, lo, hi) => T.add(mat, hexa([...lo, ...hi]));
  // chassis and seat stay on a stripped vehicle; everything else is bodywork (stage 1)
  T.add(MAT.dark, box(0.96, 0.1, 2.3), 0, 0.27, -0.35);
  const seat=K.operable ? (K.s<1 ? .651 : .726) : .92;
  T.add(...padded(.55, K.operable ? .15 : .28, .45),0,seat,.18);
  T.add(...padded(.55,.42,.09),0,seat+.28,-.07);
  K.stage = 1;
  commercialCab(T,B,K.operable);
  if(K.operable)cabDoors(K,M);
  // --- tub, raised nose over the front wheel, formed prow, thin flanks up to the waist ---
  solid(M.body, ring(0.34, Z0, Z1), ring(K.operable ? .422 : .8, Z0, Z1));
  if (o.flank) { const sides = [flankM, flankM, M.body, M.body, M.body, M.body], g = new THREE.BoxGeometry(0.012, 0.46, Z1 - Z0 - 0.01);   // the painted flanks: a skin with a box's own faces and uvs
    for (const sx of [-1, 1]) T.add(sides, g, sx * (hw((Z0 + Z1) / 2) + 0.001), 0.57, (Z0 + Z1) / 2, 0, -sx * yaw, 0); }
  solid(M.body, ring(0.52, Z1, ZW), ring(0.8, Z1, ZW));
  for (const sx of [-1, 1]) {
    const ox = z => sx * hw(z), ix = z => sx * (hw(z) - 0.04);
    if(K.operable) T.add(M.body,box(.044,.226,.413),sx*.493,.91,1.092,0,-sx*yaw);
    else T.add(M.body, hexa([[ox(Z0), 0.8, Z0], [ox(ZW), 0.8, ZW], [ix(ZW), 0.8, ZW], [ix(Z0), 0.8, Z0], [ox(Z0), 1.02, Z0], [ox(ZW), 1.02, ZW], [ix(ZW), 1.02, ZW], [ix(Z0), 1.02, Z0]]));
    // the screen post; on a closed cab the rear post, the side glass with its quarter-light bar, door seams and handle
    T.limb(postM, [sx * 0.475, 1.0, ZW - 0.01], [sx * 0.455, 1.86, 0.87], 0.06);
    if (o.closed) {
      T.limb(M.body, [sx * 0.595, 1.0, Z0 + 0.03], [sx * 0.575, 1.86, Z0 + 0.01], 0.06);
    }
    if(o.closed && !K.operable) {
      const gx = (z, top) => sx * ((top ? 0.6 - (z - Z0) * 0.11 : hw(z)) - 0.02);
      T.add(GLASS, hexa([[gx(Z0), 1.02, Z0 + 0.04], [gx(ZW), 1.02, ZW - 0.04], [gx(ZW) - sx * 0.012, 1.02, ZW - 0.04], [gx(Z0) - sx * 0.012, 1.02, Z0 + 0.04],
        [gx(Z0, 1), 1.85, Z0 + 0.03], [gx(0.86, 1), 1.85, 0.86], [gx(0.86, 1) - sx * 0.012, 1.85, 0.86], [gx(Z0, 1) - sx * 0.012, 1.85, Z0 + 0.03]]));
      T.limb(MAT.dark, [sx * (hw(0.9) - 0.012), 1.02, 0.9], [sx * (0.6 - 1.0 * 0.11 - 0.012), 1.85, 0.72], 0.025);
      for (const z of [0, 0.86]) T.add(MAT.dark, box(0.012, 0.62, 0.016), sx * (hw(z) + 0.001), 0.7, z, 0, -sx * yaw, 0);
      T.add(MAT.dark, box(0.012, 0.016, 0.86), sx * (hw(0.43) + 0.001), 0.39, 0.43, 0, -sx * yaw, 0);
      T.add(BRIGHT, box(0.03, 0.03, 0.1), sx * (hw(0.1) + 0.01), 0.82, 0.1, 0, -sx * yaw, 0);
    }
    // the mirror on its stalk, the indicator
    T.limb(MAT.dark, [sx * 0.5, 1.12, 1.2], [sx * 0.69, 1.3, 1.24], 0.018); T.add(BRIGHT, box(0.1, 0.16, 0.03), sx * 0.72, 1.36, 1.24);
    T.add(MAT.orange, box(0.09, 0.06, 0.03), sx * 0.354, 0.8, 1.546, 0, sx * 0.74, 0);
  }
  if (o.closed) {   // roof (a crowned lid with a brow over the screen) and back wall
    commercialPanels(T,M,emit=>apePanels(emit,true,K.operable));
    T.add(MAT.black,plane(1.08,.45),0,1.504,Z0-.034,0,PI);
    T.add(MAT.glaze,plane(1,.37),0,1.504,Z0-.038,0,PI);
    T.add(M.body, box(1.2, 0.86, 0.05), 0, 1.43, Z0 - 0.005);
  }
  // windscreen in its rubber, wiper, dash, steering column
  { const rake = Math.atan2(ZW - 0.02 - 0.87, 0.84), W = K.on('tilt', 0, 1.02, ZW - 0.02, -rake, 0, 0);
    W.add(GLASS, box(0.9, 0.92, 0.016), 0, 0.47, 0);
    W.add(MAT.dark, box(0.96, 0.04, 0.03), 0, 0.01, 0); W.add(o.closed ? MAT.dark : postM, box(o.closed ? 0.92 : 0.98, o.closed ? 0.03 : 0.05, o.closed ? 0.03 : 0.05), 0, 0.925, 0);
    W.add(MAT.dark, box(0.42, 0.014, 0.014), 0.14, 0.1, 0.02, 0, 0, 0.16); W.add(MAT.dark, box(0.02, 0.05, 0.03), -0.06, 0.05, 0.015); }
  T.add(MAT.dark, box(0.9, 0.05, 0.2), 0, 1.0, 1.19); T.limb(MAT.dark, [0, 1.06, 0.66], [0, 0.8, 1.02], 0.035);
  // nose: the one headlamp in its dark bezel, the bumper bar under it
  T.add(MAT.black, box(0.36, 0.17, 0.026), 0, 0.76, ZN+.008); T.add(MAT.lamp, box(0.3, 0.12, 0.03), 0, 0.76, ZN + 0.004);
  T.add(BRIGHT, box(0.56, 0.07, 0.07), 0, 0.59, ZN - 0.005); T.add(BRIGHT, box(0.07, 0.07, 0.2), 0.3, 0.59, ZN - 0.11, 0, 0.66, 0); T.add(BRIGHT, box(0.07, 0.07, 0.2), -0.3, 0.59, ZN - 0.11, 0, -0.66, 0);
  K.stage = null;
  // handlebar (turns with the front wheel)
  B.add(MAT.chrome, cylX(0.015, 0.015, 0.7, 8), 0, 0, 0); B.add(MAT.chrome, box(0.03, 0.2, 0.03), 0, -0.1, 0);
  for (const sx of [-1, 1]) B.add(MAT.dark, cylX(0.022, 0.022, 0.1, 8), sx * 0.36, 0, 0);
  // front wheel with its fork and the deep mudguard that turns with it
  const wf = K.wheel(0, 0.23, 1.15, 0.23, 0.15, true);
  for (const sx of [-1, 1]) wf.p.add(MAT.dark, box(0.025, 0.5, 0.04), sx * 0.1, 0.25, 0);
  wf.p.add(o.arch || M.body, cylX(0.285, 0.285, 0.204, 14, true, -0.25, PI * 0.82), 0, 0, 0);
  wf.p.add(MAT.dark, linerX(0.282, 0.21, 4, -0.25, PI * 0.82), 0, 0, 0);   // its inside, seen from under the nose
  addWheel(K, wf, o.wheel || 'ape', P.rims);
  return { T, Z0, ZW, ZN, hw, yaw };
}
// A rear wheel under the load, with the open lip of its arch.
function apeRearWheels(K, M, P, o = {}) {
  const T = K.on('tilt');
  for (const sx of [-1, 1]) {
    const wr = K.wheel(sx * 0.66, 0.23, -0.7, 0.23, 0.15, false); addWheel(K, wr, o.wheel || 'ape', P.rims);
    K.stage = 1; T.add(o.arch || M.body, cylX(0.3, 0.3, 0.2, 12, true, 0, PI), sx * 0.66, 0.23, -0.7); T.add(MAT.dark, linerX(0.297, 0.2), sx * 0.66, 0.23, -0.7); K.stage = null;   // the lip, and its inside
  }
}
const apeChrome = ZN => (C, m) => { C.add(m, box(0.035, 0.44, 0.035), 0.2, 0.74, ZN + 0.04); C.add(m, box(0.035, 0.44, 0.035), -0.2, 0.74, ZN + 0.04); };

// The Calessino: the Ape with open sides that carries the tourists. The Ape's nose and screen, no doors, a wood-sided tub with a bench for two behind the driver,
// half doors of canvas between chrome rails, a canvas roof on four poles from the screen to the back with a clear panel behind, whitewall tyres.
// Stretch the hood across five hoops. Share the rear edge with the window surround.
function calessinoHood(T, M) {
  const roof = new THREE.PlaneGeometry(1, 1, 8, 8), p = roof.attributes.position;
  const curtain = new THREE.Shape();
  curtain.moveTo(-.66, .86);
  for (let i = 0; i < p.count; i++) {
    const u = 2*p.getX(i), v = .5-p.getY(i);
    const x = .715*Math.sin(1.4*u)/Math.sin(1.4);
    const y = 1.94+.12*v-.125*(Math.abs(x)/.715)**3-.027*Math.sin(PI*v*4)**2-.08*Math.max(0,(v-.87)/.13)**2;
    p.setXYZ(i, x, y, -1.60+2.5*v);
    if (!v) curtain.lineTo(x, y);
  }
  roof.computeVertexNormals();
  T.add(M.roof, roof);
  for (const side of [0,8]) {
    const hem = new THREE.PlaneGeometry(1,1,8,1), q = hem.attributes.position;
    for (let i=0; i<=8; i++) {
      const k = 9*i+side;
      q.setXYZ(i,p.getX(k),p.getY(k),p.getZ(k));
      q.setXYZ(i+9,p.getX(k)*.993,p.getY(k)-.082,p.getZ(k));
    }
    hem.computeVertexNormals();
    T.add(M.roof,hem);
  }
  curtain.lineTo(.66,.86);
  curtain.closePath();
  function windowPath(path,w,h) {
    const r = .09, b = 1.46-h, t = 1.46+h;
    path.moveTo(-w+r,b);
    path.lineTo(w-r,b); path.quadraticCurveTo(w,b,w,b+r);
    path.lineTo(w,t-r); path.quadraticCurveTo(w,t,w-r,t);
    path.lineTo(-w+r,t); path.quadraticCurveTo(-w,t,-w,t-r);
    path.lineTo(-w,b+r); path.quadraticCurveTo(-w,b,-w+r,b);
    return path;
  }
  const seal = windowPath(new THREE.Shape(),.514,.305);
  curtain.holes.push(windowPath(new THREE.Path(),.50,.29));
  seal.holes.push(windowPath(new THREE.Path(),.486,.276));
  const back=new THREE.ShapeGeometry(curtain,2), uv=back.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/1.43+.5,(uv.getY(i)-.86)/1.08);
  T.add(M.roof,back,0,0,-1.60);
  T.add(MAT.dark,new THREE.ShapeGeometry(seal,2),0,0,-1.604,0,PI);
  T.add(MAT.plastic,plane(1.02,.6),0,1.46,-1.596);
  for (const s of [-1,1]) {
    T.add(MAT.dark,box(.046,.145,.02),s*.57,.958,-1.607);
    T.add(MAT.chrome,new THREE.CircleGeometry(.016,6),s*.57,.93,-1.62,0,PI);
  }
}

function buildCalessino(K, M, P, A) {
  K.compact = true;
  K.spec.tiltPivot = [0, 0.45, 0]; K.spec.barPos = [0, 1.12, 0.62];
  K.group('tilt', [0, 0.45, 0]).group('bar', [0, 1.12, 0.62]);
  const T = K.on('tilt'), ZB = -1.565, BW = 0.66;
  const Z0 = -.14, ZN = 1.6;
  passengerCab(K,M,P,addWheel);
  apeRearWheels(K, M, P, { arch: M.arch, wheel: 'lapa' });
  K.stage = 1;
  if(K.operable)cabDoors(K,M,true);
  // the passengers' tub: wood (or painted) sides and back, the floor, the bench
  T.add([M.rear, M.rear, MAT.floor, M.body, M.body, M.rear], new THREE.BoxGeometry(2 * BW, 0.5, Z0 - ZB), 0, 0.59, (Z0 + ZB) / 2);
  T.add(...cushion(1.12, 0.28, 0.5), 0, 0.94, -1.2); T.add(...cushion(1.12, 0.5, 0.11), 0, 1.09, -1.48);
  T.add(M.body, box(2 * BW + 0.02, 0.05, 0.06), 0, 0.86, ZB - 0.0);   // the rail along the top of the back
  calessinoHood(T, M);
  for (const sx of [-1, 1]) {
    for (const z of [-1.5, -0.2]) T.tube(MAT.chrome,[sx*.64,.84,z],[sx*.64,z < -1 ? 1.839 : 1.89,z],.017);
    // half door of the passengers' tub, and the grab rail by the driver
    T.add(M.door, box(0.035, 0.36, 0.86), sx * 0.67, 1.0, -0.86);
    T.add(MAT.chrome, box(0.05, 0.03, 0.9), sx * 0.67, 1.19, -0.86); T.add(MAT.dark, box(0.052, 0.07, 0.2), sx * 0.67, 1.06, -0.6);
    T.tube(MAT.chrome,[sx*.581,.84,-.099],[sx*.64,1.285,-.2],.012);
    for (const z of [-1.35,-.31]) {
      T.add(MAT.chrome,box(.031,.477,.045),sx*.668,.59,z);
      for(const y of [.448,.737]) T.add(MAT.dark,plane(.02,.02),sx*.686,y,z,0,sx*PI/2);
    }
    T.add(MAT.chrome, box(.035,.46,.028),sx*.625,.59,ZB-.013);
    T.add(MAT.chrome, cylX(.022,.022,.145,5,true),sx*.31,.395,ZB-.024);
    T.add(MAT.dark, box(.095,.11,.104),sx*.45,.34,ZB-.03);
    T.add(MAT.white, box(.076,.044,.023),sx*.403,.55,ZB-.022);
    for (const [y,r,lens] of [[.55,.073,MAT.tail],[.73,.044,MAT.orange]]) {
      T.add(MAT.chrome,cylZ(r+.014,r+.014,.05,8,true),sx*.527,y,ZB-.021);
      T.add(lens,new THREE.CircleGeometry(r,8),sx*.527,y,ZB-.054,0,PI);
    }
  }
  T.add(MAT.dark,plane(.344,.15),0,.526,ZB-.025,0,PI);
  T.add(MAT.white,plane(.32,.126),0,.526,ZB-.038,0,PI);
  // PA 88, printed on the plate in the existing dark trim batch.
  const digits = ['7557444','2575555','7557557','7557557'];
  for (let i=0; i<4; i++) for (let j=0; j<7; j++) for (let k=0; k<3; k++) {
    if (Number(digits[i][j]) & (4>>k))
      T.add(MAT.dark,plane(.015,.014),(.5-i%2)*.061+(i<2?.072:-.072)+(1-k)*.014,.526+(3-j)*.013,ZB-.048,0,PI);
  }
  T.add(MAT.chrome,box(.22,.036,.055),0,.625,ZB-.032);
  T.add(MAT.chrome,box(1.29,.063,.08),0,.33,ZB-.02);
  K.stage = null;
  Object.assign(A, {
    kind: 'lapa', spoil: { y: 1.9, z: -1.6, w: 1.3, h: 0.16 }, neon: { x: 0.64, z0: -1.5, z1: 1.2, y: 0.24 }, glow: { w: 2.6, l: 4.0, z: -0.1 },
    roof: { y: 2.04, z: 0.55, w: 0.9 }, rack: { y: 1.94, z: -0.7, w: 1.1, l: 1.2 },
    flank: { x: 0.665, y: 0.59, z: -0.85, l: 1.36, h: 0.4 }, top: null, back: { y: 0.95, z: -1.58, w: 0.9, h: 0.3 }, front: { y: 0.76, z: ZN, w: 0.3, h: 0.3 },
    cockpitEye: { x: 0, y: 1.455, z: .113 }, cabin: true, nativeDash: true,
    heads: [[0,.784,1.658]], headRound: .113, decals: { flank: { x: 0.672, y: 0.59, z: -0.85, l: 1.3, h: 0.4 }, back: { y: 0.6, z: ZB - 0.012, w: 0.9, h: 0.3 }, front: { y: 0.91, z: ZN + 0.004, w: 0.11, h: 0.1 } },
    exh: [[0.32, 0.3, -1.6], [-0.32, 0.3, -1.6]], roundTails: true, tails: [[-.527, .55, ZB-.077], [.527, .55, ZB-.077]], sub: { x: 0, y: 0.7, z: -1.8, w: 0.9, h: 0.4, d: 0.34 },
    seats: [{ x: -0.26, z: -1.1, y: 1.04 }, { x: 0.26, z: -1.1, y: 1.04 }], barK: 0.9, steerMax: 0.62, tipMax: 0.17, track: 0.66, rearTrack: 0.66, wheelR: 0.23, len: 3.1,
    chrome(C, m) { C.add(m, box(0.06, 0.06, 1.5), 0.7, 0.36, -0.82); C.add(m, box(0.06, 0.06, 1.5), -0.7, 0.36, -0.82); C.add(m, box(1.1, 0.06, 0.06), 0, 0.42, -1.63); apeChrome(ZN)(C, m); C.add(m, box(0.86, 0.04, 0.04), 0, 1.92, 0.84); },
  });
}

// The Lapa Cassone: the Ape pickup. The closed cab, and behind it a flat bed with ribbed drop sides and a tailgate in the body's colour over the rear wheels,
// loaded with crates of oranges and lemons.
function buildCassone(K, M, P, A) {
  K.compact = true;
  K.spec.tiltPivot = [0, 0.45, 0]; K.spec.barPos = [0, 1.12, 0.62];
  K.group('tilt', [0, 0.45, 0]).group('bar', [0, 1.12, 0.62]);
  const T = K.on('tilt'), ZB = -1.8, BW = 0.7, yF = 0.6, yS = 0.96;   // tail, half width of the bed, its floor and the top of its sides
  const { Z0, ZN } = apeCab(K, M, P, { closed: true });
  apeRearWheels(K, M, P);
  const zc = (Z0 - 0.04 + ZB) / 2, len = Z0 - 0.04 - ZB;
  K.stage = 1;
  T.add(M.body, box(2 * BW, 0.07, len), 0, yF - 0.035, zc); T.add(MAT.dark, box(1.1, 0.12, len - 0.2), 0, 0.46, zc);                      // bed floor on its frame
  for (const sx of [-1, 1]) {
    T.add(M.body, box(0.04, yS - yF, len), sx * (BW - 0.02), (yS + yF) / 2, zc);                                                        // drop side, its top rail, three ribs, the catches
    T.add(M.trim, box(0.055, 0.04, len + 0.02), sx * (BW - 0.02), yS, zc);
    for (const k of [0.2, 0.5, 0.8]) T.add(M.body, box(0.02, yS - yF - 0.08, 0.05), sx * (BW + 0.008), (yS + yF) / 2, ZB + len * k);
    for (const z of [ZB + 0.06, Z0 - 0.12]) T.add(MAT.dark, box(0.03, 0.09, 0.03), sx * (BW + 0.006), yS - 0.08, z);
    T.add(MAT.tail, box(0.14, 0.07, 0.03), sx * 0.56, 0.5, ZB + 0.01); T.add(MAT.dark, box(0.03, 0.2, 0.04), sx * 0.56, 0.47, ZB + 0.03);
  }
  T.add(M.body, box(2 * BW, yS - yF, 0.04), 0, (yS + yF) / 2, ZB + 0.02); T.add(M.trim, box(2 * BW + 0.015, 0.04, 0.055), 0, yS, ZB + 0.02);   // tailgate
  for (const x of [-0.3, 0.3]) T.add(M.body, box(0.05, yS - yF - 0.08, 0.02), x, (yS + yF) / 2, ZB - 0.008);
  T.add(M.body, box(2 * BW, 0.5, 0.04), 0, yF + 0.25, Z0 - 0.07);                                                                         // headboard against the cab
  T.add(MAT.white, box(0.3, 0.1, 0.02), 0, 0.47, ZB + 0.0); T.add(MAT.dark, box(1.2, 0.06, 0.06), 0, 0.4, ZB + 0.03);
  freight(T,M,false);
  // a heap of fruit crates
  const crate = (x, y, z, w = 0.52, h = 0.3, d = 0.42) => { T.add(MAT.wood, box(w, h, d), x, y, z);
    for(const s of [-1,1]) {
      for(const k of [-1,1]) T.add(MAT.wood, plane(.042,h),x+s*(w/2-.018),y,z+k*(d/2+.002),0,k<0?PI:0);
      T.add(MAT.dark,plane(w-.01,.012),x,y-.014,z+s*(d/2+.002),0,s<0?PI:0);
      T.add(MAT.dark,plane(d-.012,.014),x+s*(w/2+.002),y-.033,z,0,s*PI/2);
      T.add(MAT.dark,plane(.14,.034),x,y+.063,z+s*(d/2+.003),0,s<0?PI:0);
    } T.add(MAT.dark, box(w + 0.01, 0.03, d + 0.01), x, y + h / 2 - 0.02, z); };
  crate(-0.31, 0.75, -0.58); crate(0.31, 0.75, -0.58); crate(-0.31, 0.75, -1.04); crate(0.31, 0.75, -1.04); crate(0, 1.05, -0.8, 0.56, 0.3, 0.46);
  { const fr = [MAT.orange, MAT.orange, MAT.lemon, MAT.orange, MAT.leaf]; let k = 0;
    for (const [x, z] of [[-0.18, -0.64], [0, -0.64], [0.18, -0.64], [-0.18, -0.8], [0, -0.8], [0.18, -0.8], [-0.18, -0.96], [0, -0.96], [0.18, -0.96]]) T.add(fr[k++ % fr.length], sph(.075,5,3), x, 1.23, z); }
  K.stage = null;
  Object.assign(A, {
    kind: 'lapa', spoil: { y: 1.95, z: -0.2, w: 1.24, h: 0.14 }, neon: { x: 0.64, z0: -1.6, z1: 1.2, y: 0.24 }, glow: { w: 2.6, l: 4.2, z: -0.2 },
    roof: { y: 1.93, z: 0.34, w: 0.9 }, rack: { y: 1.32, z: -1.0, w: 1.1, l: 1.3 },
    flank: { x: BW + 0.012, y: 0.78, z: -0.97, l: 1.5, h: 0.26 }, top: null, back: { y: 0.78, z: ZB - 0.012, w: 0.9, h: 0.26 }, front: { y: 0.76, z: ZN, w: 0.3, h: 0.3 },
    heads: [[0, 0.76, ZN - 0.02]], decals: { flank: { x: BW + 0.012, y: 0.78, z: -0.97, l: 1.5, h: 0.26 }, back: { y: 0.78, z: ZB - 0.012, w: 0.9, h: 0.26 }, front: { y: 0.91, z: ZN + 0.004, w: 0.11, h: 0.1 } },
    exh: [[0.32, 0.3, -1.72], [-0.32, 0.3, -1.72]], tails: [[-0.56, 0.5, ZB], [0.56, 0.5, ZB]], sub: { x: 0, y: 1.14, z: -1.12, w: 0.9, h: 0.5, d: 0.36, inBed: true },
    seats: [{ x: -0.26, z: -0.9, y: 0.7 }, { x: 0.26, z: -0.9, y: 0.7 }], barK: 0.9, steerMax: 0.62, tipMax: 0.2, track: 0.66, rearTrack: 0.66, wheelR: 0.23, len: 3.6,
    chrome(C, m) { C.add(m, box(0.06, 0.06, 1.6), 0.72, 0.5, -0.97); C.add(m, box(0.06, 0.06, 1.6), -0.72, 0.5, -0.97); C.add(m, box(0.86, 0.04, 0.04), 0, 1.92, 0.84); apeChrome(ZN)(C, m); C.add(m, box(1.42, 0.04, 0.04), 0, 1.0, ZB); },
  });
}

// The Lapa 50 is the little Ape van (the "furgoncino"): the closed cab at 0.86 of the size and a plain box with two rear doors. The body is as long as the 2.7 m the
// game takes it for (A.len).
function buildLapa50(K, M, P, A) {
  K.compact = true;
  const s = 0.86; K.s = s;
  K.spec.tiltPivot = [0, 0.45 * s, 0]; K.spec.barPos = [0, 1.12 * s, 0.62 * s];
  K.group('tilt', [0, 0.45 * s, 0]).group('bar', [0, 1.12 * s, 0.62 * s]);
  const T = K.on('tilt'), ZB = -1.6, BW = 0.66, BH = 1.82;   // box tail; half width and height of the box
  const { Z0, ZN, hw, yaw } = apeCab(K, M, P, { closed: true });
  const BRIGHT = BRIGHT_TRIM;
  apeRearWheels(K, M, P);
  K.stage = 1;
  for (const sx of [-1, 1]) {
    // the waist stripe along the box and the door, the box's rain gutter, tail lamp, door handle and hinges
    T.add(M.trim, box(0.016, 0.1, Z0 - 0.14 - ZB), sx * (BW + 0.002), 0.93, (Z0 - 0.04 + ZB) / 2); if(!K.operable) T.add(M.trim, box(0.012, 0.1, 0.82), sx * (hw(0.43) + 0.002), 0.93, 0.43, 0, -sx * yaw, 0);
    T.add(M.body, box(0.02, 0.03, Z0 - 0.04 - ZB), sx * (BW + 0.004), BH - 0.14, (Z0 - 0.04 + ZB) / 2);
    T.add(MAT.tail, box(0.14, 0.07, 0.03), sx * 0.52, 0.7, ZB - 0.004); T.add(BRIGHT, box(0.05, 0.04, 0.03), sx * 0.2, 1.0, ZB - 0.006);
    for (const y of [0.62, 1.5]) T.add(MAT.dark, box(0.03, 0.07, 0.03), sx * (BW - 0.03), y, ZB - 0.004);
  }
  freight(T,M,true);
  // --- load box: sides down to just over the wheels, a crowned roof, two doors with their seam, hinges, handles, the number plate ---
  T.add(M.body, prism([-BW, BW, ZB, Z0 - 0.04], 0.42, [-BW, BW, ZB, Z0 - 0.04], BH - 0.07));
  T.add(M.body, prism([-BW, BW, ZB, Z0 - 0.04], BH - 0.07, [-BW + 0.07, BW - 0.07, ZB + 0.05, Z0 - 0.09], BH));
  T.add(MAT.dark, box(0.016, 1.2, 0.016), 0, 1.1, ZB - 0.002); T.add(MAT.dark, box(1.22, 0.016, 0.016), 0, 0.49, ZB - 0.002);
  T.add(MAT.white, box(0.3, 0.1, 0.02), 0, 0.57, ZB - 0.004);
  T.add(BRIGHT, box(1.1, 0.07, 0.06), 0, 0.4, ZB + 0.01);
  K.stage = null;
  const k = s;
  Object.assign(A, {
    kind: 'lapa', spoil: { y: (BH + 0.06) * k, z: (ZB - 0.04) * k, w: 1.2, h: 0.14 }, neon: { x: 0.57, z0: -1.3, z1: 0.7, y: 0.22 }, glow: { w: 2.3, l: 3.4, z: -0.1 },
    roof: { y: 1.93, z: 0.34, w: 0.9 }, rack: { y: BH + 0.01, z: -0.88, w: 1.1, l: 1.2 },   // the roof and rack anchors are in model units (the kit scales them)
    flank: { x: 0.675 * k, y: 1.06 * k, z: -0.88 * k, l: 1.1, h: 0.6 * k }, top: null, back: { y: 1.0 * k, z: (ZB - 0.02) * k, w: 0.8, h: 0.5 * k }, front: { y: 0.76 * k, z: ZN * k, w: 0.3, h: 0.3 },
    heads: [[0, 0.76 * k, ZN * k - 0.026]],   // the one lamp, on the nose
    // the van box's own skin, in model units like all the geometry: on the tall panel over the side stripe, on the doors above their handles, and a small one over the headlamp
    decals: { flank: { x: BW + 0.012, y: 1.3, z: -0.88, l: 1.3, h: 0.44 }, back: { y: 1.36, z: ZB - 0.015, w: 0.9, h: 0.3 }, front: { y: 0.91, z: ZN + 0.004, w: 0.11, h: 0.1 } },
    exh: [[0.28, 0.28, -1.42], [-0.28, 0.28, -1.42]], tails: [[-0.52 * k, 0.7 * k, -1.34], [0.52 * k, 0.7 * k, -1.34]], sub: { x: 0, y: 0.62, z: -1.6, w: 0.8, h: 0.36, d: 0.3 },
    seats: [{ x: -0.22, z: -0.4, y: 0.75 }, { x: 0.22, z: -0.4, y: 0.75 }], barK: 0.9, steerMax: 0.66, tipMax: 0.2, track: 0.66 * k, rearTrack: 0.66 * k, wheelR: 0.23 * k, len: 2.7,
    chrome(C, m) { C.add(m, box(0.05, 0.05, 1.5), 0.68, 0.38, -0.85); C.add(m, box(0.05, 0.05, 1.5), -0.68, 0.38, -0.85); C.add(m, box(0.86, 0.04, 0.04), 0, 1.92, 0.84); apeChrome(ZN)(C, m); },
  });
}

// ===================================================================================================================
// BIKES (the tilt group pivots about the rear axle so a wheelie lifts the front; the lean group banks about the ground)
// ===================================================================================================================
function bikeFrame(K, rearY, rearZ, barPos) {
  K.spec.tiltPivot = [0, rearY, rearZ]; K.spec.barPos = barPos; K.spec.wheelsIn = 'tilt'; K.spec.leanMode = 'bank';
  K.group('tilt', [0, rearY, rearZ]).group('bar', barPos);
}

// The Vispinu: the small-frame scooter of the seventies that every boy in Palermo wanted. A leg shield in three facets leaning back from the floor to a square
// headset with its rectangular lamp, the horn cover down its middle, a flat floor with runners, the pear of the body with a bulging cowl each side of the rear
// wheel, a long saddle, little steel wheels, the front one under a rounded mudguard on its single arm.
function buildVespa(K, M, P, A) {
  bikeFrame(K, 0.2, -0.6, [0, 0.98, 0.5]);
  const T = K.on('tilt'), B = K.on('bar'), H = (m, pts) => T.add(m, hexa(pts));
  // floor with its runners and the hump of the tunnel
  T.add(M.body, prism([-0.2, 0.2, -0.24, 0.47], 0.17, [-0.2, 0.2, -0.24, 0.47], 0.225));
  for (const x of [-0.13, 0.13]) T.add(MAT.alu, box(0.03, 0.012, 0.52), x, 0.231, 0.15);
  T.add(M.body, prism([-0.06, 0.06, -0.24, 0.42], 0.22, [-0.04, 0.04, -0.24, 0.4], 0.27));
  // leg shield: a middle panel and two wings swept back, rounded at the shoulders; the horn cover and its slot
  H(M.body, [[-0.13, 0.2, 0.44], [0.13, 0.2, 0.44], [0.13, 0.2, 0.48], [-0.13, 0.2, 0.48], [-0.12, 0.95, 0.335], [0.12, 0.95, 0.335], [0.12, 0.95, 0.375], [-0.12, 0.95, 0.375]]);
  for (const sx of [-1, 1]) H(M.body, [[sx * 0.13, 0.2, 0.44], [sx * 0.25, 0.22, 0.38], [sx * 0.25, 0.22, 0.41], [sx * 0.13, 0.2, 0.48], [sx * 0.12, 0.95, 0.335], [sx * 0.21, 0.84, 0.29], [sx * 0.21, 0.84, 0.32], [sx * 0.12, 0.95, 0.375]]);
  H(M.body, [[-0.05, 0.3, 0.47], [0.05, 0.3, 0.47], [0.05, 0.3, 0.54], [-0.05, 0.3, 0.54], [-0.04, 0.86, 0.385], [0.04, 0.86, 0.385], [0.04, 0.82, 0.44], [-0.04, 0.82, 0.44]]);
  T.add(MAT.dark, box(0.05, 0.1, 0.012), 0, 0.72, 0.458, -0.14);
  T.limb(M.body, [0, 0.9, 0.39], [0, 1.0, 0.42], 0.11, 0.07);   // the steering column's shroud up to the headset
  // body: the spine under the saddle, a cowl each side, the tail
  T.add(M.body, prism([-0.15, 0.15, -0.9, -0.2], 0.22, [-0.13, 0.13, -0.88, -0.24], 0.66));

  H(M.body, [[-0.13, 0.34, -0.9], [0.13, 0.34, -0.9], [0.07, 0.4, -1.09], [-0.07, 0.4, -1.09], [-0.12, 0.66, -0.9], [0.12, 0.66, -0.9], [0.07, 0.58, -1.09], [-0.07, 0.58, -1.09]]);
  T.add(M.trim, saddle(.29,.107,.743),0,.701,-.53);
  T.add(MAT.alu, saddle(.29,.036,.72),0,.671,-.53);
  for(const s of [-1,1]) T.add(M.body,cyclePanel([[-.352,.032,.028,.071],[-.282,.022,.069,.144],[-.109,0,.099,.18],[.098,.015,.094,.16],[.235,.035,.068,.122],[.335,.068,.027,.067]],12,.81),s*.18,.441,-.603);
  T.add(MAT.tail, box(0.11, 0.07, 0.03), 0, 0.5, -1.092); T.add(MAT.white, box(0.16, 0.1, 0.015), 0, 0.37, -1.07, 0.3);
  // stock small exhaust under the right cowl
  T.add(MAT.alu, cylZ(0.05, 0.05, 0.4, 8), -0.2, 0.2, -0.72);
  // wheels: the front one on its single arm under the mudguard (they turn with it)
  const wf = K.wheel(0, 0.2, 0.62, 0.2, 0.1, true), wr = K.wheel(0, 0.2, -0.6, 0.2, 0.1, false);
  addWheel(K, wf, 'ape', P.rims); addWheel(K, wr, 'ape', P.rims);
  wf.p.limb(MAT.alu, [-0.075, 0, 0], [-0.07, 0.3, -0.07], 0.03, 0.045); wf.p.limb(MAT.alu, [-0.03, 0.28, -0.07], [0, 0.72, -0.16], 0.04);
  wf.p.add(M.body, mudguard(.2,.169));
  // headset: a wedge of a housing with the rectangular lamp, the speedometer, the bar and grips, the mirrors
  B.add(M.body, hexa([[-0.1, -0.05, -0.1], [0.1, -0.05, -0.1], [0.13, -0.04, 0.15], [-0.13, -0.04, 0.15], [-0.09, 0.07, -0.1], [0.09, 0.07, -0.1], [0.12, 0.08, 0.15], [-0.12, 0.08, 0.15]]));
  B.add(MAT.lamp, box(0.19, 0.085, 0.02), 0, 0.02, 0.152); B.add(MAT.dark, cyl(0.04, 0.04, 0.012, 8), 0, 0.082, 0);
  B.add(MAT.chrome, cylX(0.014, 0.014, 0.62, 6), 0, 0.03, -0.04); for (const sx of [-1, 1]) { B.add(MAT.dark, cylX(0.024, 0.024, 0.1, 6), sx * 0.34, 0.03, -0.04); K.stage = 1; B.tube(MAT.chrome, [sx * 0.2, 0.04, -0.04], [sx * 0.24, 0.28, -0.1], 0.008, 4); B.add(MAT.chrome, box(0.1, 0.07, 0.015), sx * 0.24, 0.3, -0.1); K.stage = null; }
  K.stage = 1; cycleTrim(T,B,0); K.stage = null;
  Object.assign(A, {
    kind: 'bike', spoil: { y: 0.66, z: -0.97, w: 0.42, h: 0.12 }, neon: { x: 0.2, z0: -0.5, z1: 0.5, y: 0.15, bike: true }, glow: { w: 1.5, l: 2.6, z: 0 },
    roof: { x: 0.17, y: 0.6, z: -0.88 }, tail: { y: 0.7, z: -0.95, w: 0.36 }, bag: { x: 0.26, y: 0.42, z: -0.8, l: 0.4, h: 0.26 }, screen: { y: 0.17, z: 0.08, w: 0.34 },
    flank: { x: 0.256, y: 0.42, z: -0.6, l: 0.4, h: 0.22 }, top: null, back: null, front: { y: 0.6, z: 0.5, w: 0.2, h: 0.2, tilt: true },
    heads: [[0, 1.0, 0.655]], exh: [[-0.2, 0.2, -0.94], [0.2, 0.2, -0.94]], tails: [[0, 0.5, -1.105]], sub: { x: 0, y: 0.5, z: -1.2, w: 0.5, h: 0.3, d: 0.26 },
    seats: [{ x: 0, z: -0.62, y: 0.82 }], barK: 1, steerMax: 0.45, tipMax: 0.62, track: 0, rearTrack: 0, wheelR: 0.2, len: 1.9,
    chrome(C, m) { C.add(m, box(0.3, 0.025, 0.4), 0, 0.74, -0.97); C.tube(m, [-0.14, 0.62, -0.94], [-0.14, 0.76, -1.08], 0.012); C.tube(m, [0.14, 0.62, -0.94], [0.14, 0.76, -1.08], 0.012); C.add(m, box(0.22, 0.02, 0.1), 0, 0.84, -1.08); C.add(m, box(0.03, 0.5, 0.02), 0, 0.58, 0.5, -0.14); },
  });
}

// The Scooterone: the big-wheeled scooter half the city commutes on. A slim pointed shield with the headlamp in its beak, a handlebar cowl with a smoked screen,
// a flat floor, a tail that rises sharply under a long stepped saddle, a grab rail and the top box, a fat silencer on the right.
function buildScooterone(K, M, P, A) {
  bikeFrame(K, 0.26, -0.68, [0, 1.02, 0.5]);
  const T = K.on('tilt'), B = K.on('bar'), H = (m, pts) => T.add(m, hexa(pts));
  // floor and the dark belly under it
  T.add(M.body, prism([-0.21, 0.21, -0.2, 0.44], 0.25, [-0.21, 0.21, -0.2, 0.44], 0.3)); T.add(MAT.dark, prism([-0.13, 0.13, -0.3, 0.4], 0.14, [-0.19, 0.19, -0.3, 0.44], 0.25));
  // shield: the inner panel behind the knees, and the pointed fairing ahead of it with the lamp in its beak
  T.add(M.body,cyclePanel([[.30,.68,.128,.245],[.354,.634,.188,.354],[.411,.606,.21,.309],[.486,.605,.188,.255],[.551,.637,.148,.194],[.579,.713,.093,.088]],12,.61));
  T.add(MAT.dark, box(0.19, 0.14, 0.02), 0, 0.73, 0.578, -0.1); T.add(MAT.lamp, box(0.16, 0.1, 0.02), 0, 0.73, 0.586, -0.1);
  for (const sx of [-1, 1]) T.add(MAT.orange, box(0.05, 0.035, 0.02), sx * 0.13, 0.9, 0.48, -0.5, sx * 0.5, 0);
  // tail: the body rising from the floor to under the saddle, sharp at the back; a dark panel each side; the stepped saddle
  T.add(M.body,cyclePanel([[-1.158,.714,.062,.049],[-1.052,.681,.134,.094],[-.874,.624,.188,.184],[-.631,.596,.207,.205],[-.412,.531,.197,.252],[-.21,.532,.153,.252],[-.063,.435,.129,.148],[.074,.31,.078,.037]],12));
  T.add(MAT.black,cyclePanel([[-1.01,.847,.107,.033],[-.91,.841,.158,.078],[-.63,.832,.168,.076],[-.474,.803,.164,.077],[-.278,.787,.143,.069],[.016,.766,.121,.079],[.089,.75,.079,.039]],12,.55));
  for(const s of [-1,1]){
    T.add(M.trim,cyclePanel([[-.384,.048,.013,.023],[-.23,.035,.033,.067],[.038,.018,.031,.104],[.245,-.034,.019,.073],[.359,-.07,.012,.018]]),s*.179,.594,-.619);
    T.tube(MAT.chrome,[s*.179,.73,-.878],[s*.183,.671,-.495],.011,6);
  }
  // grab rail, top box on its plate, tail lamp, plate on the rear mudguard
  for (const sx of [-1, 1]) T.tube(MAT.alu, [sx * 0.17, 0.86, -0.62], [sx * 0.15, 0.93, -1.1], 0.014, 5);
  T.add(MAT.dark, box(0.3, 0.025, 0.36), 0, 0.935, -1.0);
  T.add(M.body,rounded(.402,.19,.44,.065),0,1.044,-1);
  T.add(MAT.black,rounded(.4,.159,.425,.074),0,1.19,-1);
  T.add(MAT.chrome,box(.09,.023,.018),0,1.123,-1.22);
  T.add(MAT.tail, box(0.2, 0.035, 0.012), 0, 1.06, -1.214);
  T.add(MAT.tail, box(0.14, 0.06, 0.03), 0, 0.72, -1.165); T.limb(MAT.dark, [0, 0.62, -0.98], [0, 0.44, -1.1], 0.1, 0.02); T.add(MAT.white, box(0.18, 0.12, 0.012), 0, 0.46, -1.11, 0.3);
  // silencer with its heat shield
  T.add(MAT.dark, cylZ(0.07, 0.06, 0.52, 8), 0.2, 0.36, -0.82); T.add(MAT.alu, box(0.012, 0.09, 0.34), 0.268, 0.38, -0.8);
  const wf = K.wheel(0, 0.26, 0.74, 0.26, 0.12, true), wr = K.wheel(0, 0.26, -0.68, 0.26, 0.12, false);
  addWheel(K, wf, 'bike', P.rims); addWheel(K, wr, 'bike', P.rims);
  wf.s.add(MAT.dark, cylX(0.12, 0.12, 0.014, 10), 0.062, 0, 0);
  for (const sx of [-1, 1]) wf.p.limb(MAT.dark, [sx * 0.085, 0, 0], [sx * 0.075, 0.6, -0.11], 0.035);
  wf.p.add(M.body, mudguard(.26,.177));
  // handlebar cowl with the clocks, a smoked screen, bar ends and mirrors
  B.add(M.body, hexa([[-0.15, -0.06, -0.12], [0.15, -0.06, -0.12], [0.11, -0.08, 0.08], [-0.11, -0.08, 0.08], [-0.17, 0.08, -0.14], [0.17, 0.08, -0.14], [0.12, 0.04, 0.08], [-0.12, 0.04, 0.08]]));
  B.add(MAT.dark, box(0.2, 0.012, 0.1), 0, 0.075, -0.06, 0.4); B.add(MAT.smoke,cyclePanel([[-.023,.307,.114,.01],[.01,.261,.144,.023],[.064,.149,.16,.024],[.096,.066,.116,.02]],10));
  for (const sx of [-1, 1]) { B.add(MAT.dark, cylX(0.026, 0.026, 0.2, 6), sx * 0.27, 0.02, -0.12); K.stage = 1; B.tube(MAT.black, [sx * 0.2, 0.06, -0.12], [sx * 0.28, 0.3, -0.12], 0.008, 4); B.add(MAT.black, box(0.11, 0.07, 0.015), sx * 0.29, 0.32, -0.12); K.stage = null; }
  K.stage = 1; cycleTrim(T,B,1); K.stage = null;
  Object.assign(A, {
    kind: 'bike', spoil: { y: 1.27, z: -1.2, w: 0.4, h: 0.1 }, neon: { x: 0.22, z0: -0.6, z1: 0.55, y: 0.17, bike: true }, glow: { w: 1.6, l: 2.8, z: 0 },
    roof: { x: 0.15, y: 1.26, z: -1.0 }, tail: { y: 1.27, z: -1.0, w: 0.36 }, bag: { x: 0.27, y: 0.45, z: -0.82, l: 0.42, h: 0.28 }, screen: { y: 0.3, z: 0.0, w: 0.36 },
    flank: { x: 0.205, y: 0.64, z: -0.62, l: 0.6, h: 0.2 }, top: null, back: null, front: { y: 0.52, z: 0.5, w: 0.2, h: 0.2, tilt: true },
    heads: [[0, 0.73, 0.59]], exh: [[0.2, 0.36, -1.1], [-0.2, 0.36, -1.1]], tails: [[0, 0.72, -1.18]], sub: { x: 0, y: 1.1, z: -1.24, w: 0.4, h: 0.3, d: 0.1, onBox: true },
    seats: [{ x: 0, z: -0.66, y: 0.94 }], barK: 1, steerMax: 0.45, tipMax: 0.58, track: 0, rearTrack: 0, wheelR: 0.26, len: 2.0,
    chrome(C, m) { C.add(m, box(0.44, 0.03, 0.44), 0, 0.945, -1.0); C.add(m, box(0.03, 0.16, 0.5), 0.21, 0.62, -0.6); C.add(m, box(0.03, 0.16, 0.5), -0.21, 0.62, -0.6); C.add(m, box(0.3, 0.03, 0.03), 0, 0.99, 0.37, -0.12); },
  });
}

// The Motorino: the fifty of the seventies and eighties with the fat tube of a frame that is also its tank. The tube runs from the steering head down to the
// saddle, a little finned engine hangs under it with its pedals, a long flat saddle, a chrome pipe swelling into its chamber, thin spoked wheels, a high bar
// and a lamp in a little square cowl.
function buildMotorino(K, M, P, A) {
  bikeFrame(K, 0.3, -0.65, [0, 1.0, 0.42]);
  const T = K.on('tilt'), B = K.on('bar'), H = (m, pts) => T.add(m, hexa(pts));
  // the tube (tank) with its filler cap, the seat rails, the down tube to the engine
  H(M.body, [[-0.065, 0.62, -0.2], [0.065, 0.62, -0.2], [0.07, 0.82, 0.44], [-0.07, 0.82, 0.44], [-0.065, 0.78, -0.2], [0.065, 0.78, -0.2], [0.07, 0.98, 0.4], [-0.07, 0.98, 0.4]]);
  T.add(MAT.chrome, cyl(0.035, 0.035, 0.02, 8), 0, 0.925, 0.2, 0.3); T.add(M.trim, box(0.142, 0.04, 0.4), 0, 0.8, 0.1, -0.3);
  T.limb(MAT.black, [0, 0.72, -0.18], [0, 0.78, -0.82], 0.07, 0.04); T.limb(MAT.black, [0, 0.66, -0.1], [0, 0.34, -0.5], 0.05); T.limb(MAT.black, [0, 0.86, 0.36], [0, 0.44, 0.14], 0.045);
  // engine: crankcase, a leaning finned cylinder, the pedals on their cranks, the chain guard
  T.add(MAT.alu,rounded(.2,.2,.34,.069),0,.38,-.08); T.add(MAT.alu,rounded(.13,.12,.12,.02),0,.5,.1,-.5);
  for (const k of [0, 1]) T.add(MAT.dark, box(0.17, 0.016, 0.15), 0, 0.51 + k * 0.045, 0.105 + k * 0.025, -0.5);
  for (const sx of [-1, 1]) { T.limb(MAT.chrome, [sx * 0.12, 0.38, -0.08], [sx * 0.13, 0.38 - sx * 0.13, -0.08 + sx * 0.06], 0.02); T.add(MAT.dark, box(0.09, 0.02, 0.06), sx * 0.17, 0.38 - sx * 0.13, -0.08 + sx * 0.06); }
  T.limb(M.trim, [0.105, 0.37, -0.1], [0.105, 0.32, -0.62], 0.02, 0.09);
  // saddle, the tail with its lamp, the plate, the rear mudguard
  T.add(MAT.black,saddle(.223,.118,.65),0,.824,-.47);
  H(M.body, [[-0.07, 0.62, -0.74], [0.07, 0.62, -0.74], [0.065, 0.48, -0.98], [-0.065, 0.48, -0.98], [-0.07, 0.655, -0.74], [0.07, 0.655, -0.74], [0.065, 0.51, -1.0], [-0.065, 0.51, -1.0]]);
  T.add(MAT.dark, box(0.12, 0.08, 0.04), 0, 0.8, -0.84); T.add(MAT.tail, box(0.1, 0.05, 0.02), 0, 0.8, -0.865); T.add(MAT.white, box(0.14, 0.1, 0.012), 0, 0.6, -0.92, -0.5);
  // exhaust: down from the cylinder, back along the right into the chamber and the little silencer
  T.tube(MAT.chrome, [-0.07, 0.52, 0.16], [-0.14, 0.3, 0.06], 0.022, 5); T.tube(MAT.chrome, [-0.14, 0.3, 0.06], [-0.16, 0.3, -0.2], 0.024, 5);
  T.tube(MAT.chrome, [-0.16, 0.3, -0.2], [-0.17, 0.36, -0.62], 0.05, 6, 0.03); T.tube(MAT.dark, [-0.17, 0.36, -0.62], [-0.17, 0.4, -0.9], 0.026, 5);
  // swingarm, rear shocks, footrests
  for (const sx of [-1, 1]) { T.limb(MAT.dark, [sx * 0.09, 0.34, -0.2], [sx * 0.09, 0.3, -0.65], 0.03, 0.04); T.tube(MAT.chrome, [sx * 0.12, 0.32, -0.62], [sx * 0.1, 0.74, -0.5], 0.02, 5); }
  const wf = K.wheel(0, 0.3, 0.65, 0.3, 0.07, true), wr = K.wheel(0, 0.3, -0.65, 0.3, 0.08, false);
  addWheel(K, wf, 'moped', P.rims); addWheel(K, wr, 'moped', P.rims);
  for (const sx of [-1, 1]) wf.p.tube(MAT.chrome, [sx * 0.065, 0, 0], [sx * 0.06, 0.68, -0.22], 0.017, 5);
  wf.p.add(M.body, mudguard(.30,.105));
  // the lamp in its square cowl on the steering head (it does not turn), the high bar with its brace, grips and mirrors
  T.add(M.body, box(0.2, 0.16, 0.1), 0, 0.93, 0.5, -0.2); T.add(MAT.lamp, box(0.16, 0.1, 0.02), 0, 0.93, 0.555, -0.2);
  B.tube(MAT.chrome, [-0.06, -0.04, 0], [-0.3, 0.1, -0.04], 0.013, 5); B.tube(MAT.chrome, [0.06, -0.04, 0], [0.3, 0.1, -0.04], 0.013, 5); B.add(MAT.chrome, cylX(0.011, 0.011, 0.36, 5), 0, 0.05, -0.02);
  for (const sx of [-1, 1]) { B.add(MAT.dark, cylX(0.024, 0.024, 0.13, 6), sx * 0.36, 0.1, -0.04); K.stage = 1; B.tube(MAT.chrome, [sx * 0.28, 0.1, -0.03], [sx * 0.33, 0.3, -0.06], 0.007, 4); B.add(MAT.chrome, box(0.09, 0.06, 0.012), sx * 0.33, 0.32, -0.06); K.stage = null; }
  B.add(MAT.dark, box(0.1, 0.05, 0.06), 0, 0.0, -0.02);
  K.stage = 1; cycleTrim(T,B,2); K.stage = null;
  Object.assign(A, {
    kind: 'bike', spoil: { y: 0.9, z: -0.84, w: 0.3, h: 0.1 }, neon: { x: 0.18, z0: -0.45, z1: 0.5, y: 0.2, bike: true }, glow: { w: 1.4, l: 2.6, z: 0 },
    roof: { x: 0.1, y: 0.87, z: -0.76 }, tail: { y: 0.9, z: -0.82, w: 0.26 }, bag: { x: 0.2, y: 0.55, z: -0.7, l: 0.4, h: 0.24 }, screen: { y: 0.15, z: 0.2, w: 0.3 },
    flank: { x: 0.075, y: 0.81, z: 0.1, l: 0.44, h: 0.13 }, top: null, back: null, front: null,
    heads: [[0, 0.93, 0.565]], exh: [[-0.17, 0.4, -0.95], [0.17, 0.4, -0.95]], tails: [[0, 0.8, -0.875]], sub: { x: 0, y: 0.9, z: -0.92, w: 0.26, h: 0.22, d: 0.16 },
    seats: [{ x: 0, z: -0.5, y: 0.9 }], barK: 1, steerMax: 0.5, tipMax: 0.72, track: 0, rearTrack: 0, wheelR: 0.3, len: 1.9,
    chrome(C, m) { C.add(m, box(0.03, 0.03, 0.5), 0.075, 0.8, 0.1, -0.3); C.add(m, box(0.03, 0.03, 0.5), -0.075, 0.8, 0.1, -0.3); C.add(m, box(0.14, 0.03, 0.03), 0, 0.84, -0.86); C.add(m, box(0.03, 0.12, 0.28), 0.115, 0.4, -0.06); C.add(m, box(0.03, 0.12, 0.28), -0.115, 0.4, -0.06); },
  });
}

// ===================================================================================================================
// THE TAMARRO CAR: the square sporting three-door of the eighties (the shape is 'tascia' in src/vehicles/street-body.js), lowered, tinted, flashy rims, a fat exhaust
// ===================================================================================================================
// The tascia's cabin, seen through its smoked glass (MAT.smoke): a tub (floor, door cards with a band of the paint, the shelf under the back glass with its two
// speakers), the dashboard with its binnacle and tunnel, two low sports seats and the bench with a stripe of the paint, the dice on their string. About 230
// triangles, all of plain materials: they go into the body's one palette mesh, so no draw call and no material is added. Car frame; the driver sits at x 0.3.
const CABIN_M = colMat('#2b2a30', 0.9), CABIN_D = colMat('#17171a', 0.9);
const quad = (a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); return g; };
function tasciaCabin(T, M) {
  const X = 0.8, Y0 = 0.2, YB = 0.79, ZF = 0.76, ZR = -1.3;                                     // half width inside the doors, floor, waist, bulkhead, the foot of the back glass
  T.add(CABIN_D, quad([-X, Y0, ZR], [-X, Y0, ZF], [X, Y0, ZF], [X, Y0, ZR]));                   // floor
  for (const s of [-1, 1]) {                                                                    // door cards and the rear quarters, with a band of the paint
    const q = (m, x, y0, y1, z0, z1) => T.add(m, s > 0 ? quad([x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]) : quad([-x, y0, z1], [-x, y1, z1], [-x, y1, z0], [-x, y0, z0]));
    q(CABIN_M, X, Y0, YB, ZR, ZF); q(M.body, X - 0.006, 0.52, 0.68, -0.62, 0.5);
  }
  T.add(CABIN_M, quad([-X, YB - 0.02, ZR], [-X, YB - 0.02, -0.9], [X, YB - 0.02, -0.9], [X, YB - 0.02, ZR]));   // the shelf, two speakers on it
  for (const s of [-1, 1]) { T.add(MAT.chrome, cyl(0.1, 0.1, 0.012, 8), s * 0.45, YB - 0.012, -1.1); T.add(CABIN_D, cyl(0.07, 0.085, 0.014, 8, true), s * 0.45, YB - 0.004, -1.1); }
  // dashboard: a wedge under the screen down to the floor, the binnacle before the driver, the tunnel with the gear lever
  T.add(CABIN_M, hexa([[-X, Y0, 0.56], [X, Y0, 0.56], [X, Y0, ZF], [-X, Y0, ZF], [-X, 0.74, 0.48], [X, 0.74, 0.48], [X, YB, ZF], [-X, YB, ZF]]));
  T.add(CABIN_D, hexa([[0.12, 0.72, 0.46], [0.48, 0.72, 0.46], [0.48, 0.74, 0.66], [0.12, 0.74, 0.66], [0.14, 0.8, 0.5], [0.46, 0.8, 0.5], [0.46, 0.79, 0.66], [0.14, 0.79, 0.66]]));
  T.add(CABIN_D, box(0.2, 0.16, 1.0), 0, Y0 + 0.08, 0.06); T.limb(MAT.chrome, [0, 0.34, 0.22], [0, 0.52, 0.17], 0.022); T.add(MAT.black, box(0.05, 0.05, 0.05), 0, 0.54, 0.165);
  // the two seats: cushion, a low back with a stripe of the paint (no head rest: the chase camera looks at the back of the driver's head)
  for (const s of [-1, 1]) {
    const x = s * 0.3;
    T.add(...padded(0.44, 0.12, 0.46), x, 0.26, 0.04);
    T.add(CABIN_M, hexa([[x - 0.22, 0.26, -0.2], [x + 0.22, 0.26, -0.2], [x + 0.22, 0.26, -0.08], [x - 0.22, 0.26, -0.08], [x - 0.2, 0.84, -0.3], [x + 0.2, 0.84, -0.3], [x + 0.2, 0.84, -0.2], [x - 0.2, 0.84, -0.2]]));
    T.add(M.body, quad([x - 0.07, 0.34, -0.092], [x + 0.07, 0.34, -0.092], [x + 0.07, 0.82, -0.194], [x - 0.07, 0.82, -0.194]));
    T.add(M.body, quad([x + 0.07, 0.82, -0.306], [x + 0.07, 0.4, -0.232], [x - 0.07, 0.4, -0.232], [x - 0.07, 0.82, -0.306]));
  }
  // the bench
  T.add(...padded(1.5, 0.12, 0.42), 0, 0.3, -0.7);
  T.add(CABIN_M, hexa([[-0.75, 0.3, -0.98], [0.75, 0.3, -0.98], [0.75, 0.3, -0.86], [-0.75, 0.3, -0.86], [-0.75, 0.8, -1.06], [0.75, 0.8, -1.06], [0.75, 0.8, -0.96], [-0.75, 0.8, -0.96]]));
  for (const s of [-1, 1]) T.add(M.body, quad([s * 0.36 - 0.07, 0.38, -0.87], [s * 0.36 + 0.07, 0.38, -0.87], [s * 0.36 + 0.07, 0.78, -0.953], [s * 0.36 - 0.07, 0.78, -0.953]));
  // the mirror and the dice
  T.add(MAT.black, box(0.2, 0.05, 0.02), 0, 1.15, 0.2);
  T.add(PINKM, box(0.06, 0.06, 0.06), -0.03, 1.02, 0.2, 0.3, 0.5, 0.2); T.add(MAT.white, box(0.06, 0.06, 0.06), 0.035, 0.98, 0.21, 0.2, 0.2, 0.5); T.add(MAT.black, box(0.008, 0.11, 0.008), 0, 1.08, 0.2);
}
const TASCIA = { dimensions: [1.76, 1.3, 3.62], wheelbase: 2.2, trackWidth: 1.56, wheelRadius: 0.29, wheelWidth: 0.2, beltlineHeight: 0.78, exhaust: false };
function buildTascia(K, M, P, A) {
  K.spec.tiltPivot = [0, 0.3, 0]; K.spec.barPos = [0, 0.8, 0.4];
  K.group('tilt', [0, 0.3, 0]).group('bar', [0, 0.8, 0.4]);
  const T = K.on('tilt'), hw = TASCIA.trackWidth / 2 + TASCIA.wheelWidth / 2 - 0.01;
  K.stage = 1;
  // The shell is the traffic's (src/vehicles/street-body.js), in this rig's materials: the paint and the details take the livery's two colours.
  const by = new Map([[M.body, []]]), shell = (a, b, c, d, colour, kind) => {   // the body paint goes first: slot 0 of the palette is what vehicle.js paints the opening lids with
    const m = kind === SURF.paint ? M.body : colour === TRIM ? M.trim : kind === SURF.glass ? MAT.smoke : kind === SURF.head ? (colour > 0xe00000 ? MAT.lamp : MAT.chrome) : kind === SURF.tail ? MAT.tail
      : kind === SURF.amber ? MAT.orange : kind === SURF.chrome || kind === SURF.steel ? MAT.chrome : MAT.black;
    if (!by.has(m)) by.set(m, []);
    by.get(m).push(...a, ...b, ...c); if (d) by.get(m).push(...a, ...c, ...d);
  };
  const none = () => {}, D = TASCIA;
  streetBody('tascia', [...D.dimensions, D.wheelbase, D.trackWidth, D.wheelRadius, D.wheelWidth], SURF.glass, shell, none, none, none);
  for (const [m, pos] of by) T.add(m, runGeo(pos));
  // the front lip and the skirts, low and proud of the body
  T.add(M.trim, box(1.36, 0.03, 0.16), 0, 0.185, 1.655);
  hatchTrim(T);
  if (SEE_IN) tasciaCabin(T, M);
  K.stage = null;
  // 4 wheels (the front pair steers); wide tyres under low arches
  for (const sz of [1, -1]) for (const sx of [-1, 1]) { const w = K.wheel(sx * 0.78, 0.29, sz * 1.1, 0.29, 0.2, sz > 0); addWheel(K, w, 'car', P.rims); }
  // the bare chassis (what is left after the ZEN): two rails, cross members, a steering wheel on the floor pan
  for (const sx of [-1, 1]) T.add(MAT.dark, box(0.08, 0.08, 3.3), sx * 0.45, 0.3, 0);
  for (const z of [-1.5, -0.3, 0.8, 1.6]) T.add(MAT.dark, box(1.0, 0.06, 0.08), 0, 0.3, z);
  T.add(MAT.dark, box(0.5, 0.04, 0.9), 0.3, 0.34, -0.2); T.tube(MAT.dark, [0.3, 0.4, 0.66], [0.3, 0.8, 0.4], 0.02); T.add(MAT.dark, tor(0.14, 0.02, 4, 14), 0.3, 0.815, 0.39, -0.99, 0, 0);
  // the fat stock exhaust: big oval can with a flared tip, right of centre
  T.add(MAT.chrome, cylZ(0.07, 0.085, 0.22, 12, false), 0.5, 0.235, -1.81); T.add(MAT.dark, cylZ(0.05, 0.05, 0.24, 10, false), 0.5, 0.235, -1.81);
  Object.assign(A, {
    kind: 'car', spoil: { y: 0.83, z: -1.6, w: 1.3, h: 0.16 }, neon: { x: 0.72, z0: -1.5, z1: 1.5, y: 0.17 }, glow: { w: 2.9, l: 5.0, z: 0 },
    roof: { y: 1.305, z: -0.1, w: 0.8 }, rack: { y: 1.305, z: -0.45, w: 0.9, l: 0.6 },
    flank: { x: hw + 0.008, y: 0.4, z: 0.26, l: 1.66, h: 0.38 }, top: { y: 1.305, z: -0.3, w: 0.9, l: 0.8 }, hood: { y: 0.81, z: 1.2, w: 1.2, l: 0.84 }, back: { y: 0.63, z: -1.75, w: 1.2, h: 0.2 }, front: null,
    decals: { flank: { x: hw + 0.02, y: 0.5, z: -0.2, l: 1.3, h: 0.34 }, top: { y: 1.305, z: -0.3, w: 0.9, l: 0.8 }, hood: { y: 0.822, z: 1.2, w: 1.0, l: 0.8 }, back: { y: 0.63, z: -1.765, w: 1.2, h: 0.2 }, front: null },
    banner: { y: 1.12, z: 0.36, w: 1.16, h: 0.2 },
    heads: [[-0.52, 0.535, 1.75], [0.52, 0.535, 1.75]],
    exh: [[0.5, 0.235, -1.86], [-0.5, 0.235, -1.86]], tails: [[-0.56, 0.64, -1.75], [0.56, 0.64, -1.75]], sub: { x: 0, y: 0.95, z: -0.93, w: 0.9, h: 0.3, d: 0.4, inCabin: true },
    seats: [{ x: -0.3, z: -0.5, y: 0.7 }, { x: 0.3, z: -0.5, y: 0.7 }], barK: 0, steerMax: 0.5, tipMax: 0, track: 0.78, rearTrack: 0.78, wheelR: 0.29, len: 3.6,
    cockpitEye: { x: 0.30, y: 1.18, z: 0.02 }, cabin: SEE_IN,   // cabin: the model stays in the picture in the views from the driver's seat (src/player/vehicle.js): your own bonnet, mirrors and dice past the drawn dashboard
    chrome(C, m) { C.add(m, box(0.8, 0.04, 0.05), 0, 0.31, 1.77); C.add(m, box(1.0, 0.03, 0.04), 0, 0.5, -1.82); for (const sx of [-1, 1]) { C.add(m, box(0.04, 0.03, 1.2), sx * (hw + 0.02), 0.3, 0); } C.add(m, box(0.5, 0.04, 0.04), 0, 0.6, 1.76); },
  });
}


// ===================================================================================================================
// THE CAMION: the forward-control Italian lorry of the fifties to the seventies that still works the Sicilian markets. A flat-fronted cab on its front axle with a
// split windscreen, the wide barred grille, round lamps low over the bumper, black wings, mirrors on arms; two axles (twin rear wheels) under a wooden-floored
// bed with a headboard, drop sides and a tailgate in the body's colour, a load under its tarpaulin and crates of fruit. 8.9 m long, 2.5 m wide, no badge.
// ===================================================================================================================
const CANVAS_TARP = colMat('#b7a57a', 0.95), ORANGES = colMat('#e8861c', 0.8);
// A lorry wheel: a tall tyre on a painted steel disc, the hub standing proud at the front, twin tyres with a deep dish at the back. One mesh while the rim is stock.
function truckWheel(K, W, rimOpt, M, twin) {
  const r = W.r, w = W.w, S = W.s, sd = Math.sign(W.cx) || 1;
  if (twin) { S.add(MAT.tyre, cylX(r, r, 0.29, 10), sd * (w / 2 - 0.145)); S.add(MAT.tyre, cylX(r, r, 0.29, 8), -sd * (w / 2 - 0.145)); }
  else S.add(MAT.tyre, cylX(r, r, w, 10));
  const rm = rimOpt === 'oro' ? MAT.gold : rimOpt === 'neri' ? MAT.black : (rimOpt === 'cromati' || rimOpt === 'spinner') ? MAT.chrome : rimOpt === 'rosa' ? PINKM : rimOpt === 'bianchi' ? MAT.white : null;
  K.stage = rm ? 1 : 0;   // the stock rim is in the trim paint and stays with the tyre; a chosen one is a tuning part
  const rim = rm || M.trim, hubOut = (a, b, len, x) => S.add(rim, sd > 0 ? cylX(b, a, len, 6) : cylX(a, b, len, 6), sd * x);
  S.add(rim, cylX(r * 0.6, r * 0.6, w + 0.012, 8));
  if (twin) { S.add(RIM_WELL, cylX(r * 0.44, r * 0.44, w + 0.02, 6)); hubOut(r * 0.24, r * 0.24, 0.1, w / 2 - 0.02); }
  else hubOut(r * 0.3, r * 0.17, 0.16, w / 2 + 0.05);
  if (rimOpt === 'spinner') { K.stage = 1;
    for (let k = 0; k < 3; k++) W.x.add(MAT.chrome, box(0.02, r * 0.17, r * 1.5), sd * (w / 2 + 0.14), 0, 0, k * PI / 3);
    W.x.add(MAT.gold, cylX(r * 0.16, r * 0.16, 0.04, 8), sd * (w / 2 + 0.15), 0, 0); }
  K.stage = null;
}
function buildCamion(K, M, P, A) {
  const TP = [0, 0.7, 0], BAR = [0.6, 2.0, 3.72];
  K.spec.tiltPivot = TP; K.spec.barPos = BAR;
  K.group('tilt', TP).group('bar', BAR);
  const T = K.on('tilt'), B = K.on('bar'), H = (m, pts) => T.add(m, hexa(pts));
  const WR = 0.52, ZFA = 3.15, ZRA = -1.6;                                       // wheel radius, front and rear axles (wheelbase 4.75 m)
  const CW = 1.2, ZN = 4.3, ZC = 4.08, ZK = 2.42, yW = 1.86, yR = 2.55;         // cab: half width, nose, where the nose starts to narrow, back wall, waist, roof rail
  const BW = 1.24, ZH = 2.3, ZT = -4.45, yF = 1.32, yS = 1.9;                   // bed: half width, headboard, tail, floor, top of the sides
  const zb = (ZH + ZT) / 2, lb = ZH - ZT;
  // a strip bent round an axle (a wing): n flat pieces between the angles a0 and a1 (from the nose, upwards), x0 to x1 wide
  const arc = (mat, cz, cy, x0, x1, r0, r1, a0, a1, n) => { for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, p = (t, r) => [cy + r * Math.sin(t), cz + r * Math.cos(t)];
    H(mat, [[x0, ...p(a, r0)], [x1, ...p(a, r0)], [x1, ...p(b, r0)], [x0, ...p(b, r0)], [x0, ...p(a, r1)], [x1, ...p(a, r1)], [x1, ...p(b, r1)], [x0, ...p(b, r1)]]); } };

  // ---- what the ZEN leaves: the ladder frame, the axles, the engine under the cab, the tank, the spare under the tail, the steering column ----
  for (const sx of [-1, 1]) T.add(MAT.dark, box(0.1, 0.24, 8.3), sx * 0.43, 0.9, -0.2);
  for (const z of [-4.28, -0.4, 3.9]) T.add(MAT.dark, box(0.86, 0.1, 0.1), 0, 0.9, z);
  T.add(MAT.dark, box(2.0, 0.1, 0.12), 0, WR - 0.02, ZFA); T.add(MAT.dark, box(1.5, 0.17, 0.17), 0, WR, ZRA); T.add(MAT.dark, cylZ(0.25, 0.25, 0.3, 8), 0, WR, ZRA);
  T.tube(MAT.dark, [0, 0.62, 2.7], [0, WR + 0.02, ZRA + 0.15], 0.045, 5);
  T.add(MAT.dark, box(0.74, 0.58, 1.1), 0, 0.98, 3.3);
  T.add(MAT.alu, cylZ(0.27, 0.27, 1.15, 8), 0.84, 0.72, 0.9); T.add(MAT.dark, box(0.46, 0.4, 0.7), -0.84, 0.74, 0.9);
  T.add(MAT.dark, cyl(0.47, 0.47, 0.26, 8), 0, 0.68, -3.45);
  T.limb(MAT.dark, [0.6, 1.3, 4.0], [0.6, 1.99, 3.725], 0.05);
  B.add(MAT.dark, tor(0.23, 0.02, 3, 10), 0, 0, 0, PI / 2, 0, 0); B.add(MAT.dark, box(0.44, 0.02, 0.045), 0, -0.005, 0, 0, PI / 4, 0); B.add(MAT.dark, box(0.44, 0.02, 0.045), 0, -0.005, 0, 0, -PI / 4, 0);

  K.stage = 1;
  // ---- cab: a tub to the waist with its nose narrowing in plan, the apron down to the bumper, the skirt behind the wheel ----
  T.add(M.body, prism([-CW, CW, ZK, ZC], 1.2, [-CW, CW, ZK, ZC], yW));
  H(M.body, [[-CW, 0.8, ZC], [CW, 0.8, ZC], [1.06, 0.8, ZN], [-1.06, 0.8, ZN], [-CW, yW, ZC], [CW, yW, ZC], [1.06, yW, ZN], [-1.06, yW, ZN]]);
  T.add(M.body, prism([-CW, CW, 3.8, ZC], 0.8, [-CW, CW, 3.8, ZC], 1.2)); T.add(M.body, prism([-CW, CW, ZK, 2.55], 0.9, [-CW, CW, ZK, 2.55], 1.2));
  // roof: a rail with a brow over the screen, a crowned lid; the back wall above the waist
  T.add(M.body, prism([-1.15, 1.15, ZK - 0.02, 4.22], yR, [-1.15, 1.15, ZK - 0.02, 4.2], 2.64)); T.add(M.body, prism([-1.15, 1.15, ZK - 0.02, 4.2], 2.64, [-0.98, 0.98, ZK + 0.1, 4.0], 2.74));
  T.add(M.body, box(2.28, yR - yW, 0.05), 0, (yR + yW) / 2, ZK + 0.025);
  T.add(M.trim, box(2.14, 0.025, 0.2), 0, yR + 0.01, 4.3, 0.22);   // the sun visor
  // the split screen: two panes meeting at a post, in their rubber, a wiper each
  T.limb(M.body, [0, yW, ZN - 0.02], [0, yR, 4.2], 0.07);
  for (const sx of [-1, 1]) {
    H(MAT.glaze, [[0, yW, ZN - 0.02], [sx * 1.04, yW, 4.21], [sx * 1.04, yW, 4.195], [0, yW, ZN - 0.035], [0, yR, 4.2], [sx * 1.0, yR, 4.13], [sx * 1.0, yR, 4.115], [0, yR, 4.185]]);
    T.limb(MAT.dark, [sx * 0.03, yW + 0.015, ZN - 0.012], [sx * 1.05, yW + 0.015, 4.218], 0.035);
    T.limb(MAT.dark, [sx * 0.2, yW + 0.05, ZN - 0.02], [sx * 0.62, yW + 0.3, 4.215], 0.02);
    // corner posts, the side glass with its quarter-light bar, the waist line, the door's seams and handle
    T.limb(M.body, [sx * 1.11, yW, 4.15], [sx * 1.07, yR + 0.01, 4.08], 0.11); T.limb(M.body, [sx * 1.15, yW, ZK + 0.05], [sx * 1.1, yR + 0.01, ZK + 0.05], 0.1);
    H(MAT.glaze, [[sx * 1.17, yW, ZK + 0.1], [sx * 1.17, yW, 4.1], [sx * 1.155, yW, 4.1], [sx * 1.155, yW, ZK + 0.1], [sx * 1.12, yR, ZK + 0.1], [sx * 1.12, yR, 4.06], [sx * 1.105, yR, 4.06], [sx * 1.105, yR, ZK + 0.1]]);
    T.limb(MAT.dark, [sx * 1.165, yW, 3.72], [sx * 1.115, yR, 3.7], 0.03);
    T.add(M.trim, box(0.016, 0.08, ZC - ZK), sx * (CW + 0.003), 1.76, (ZC + ZK) / 2);
    for (const z of [2.6, 3.98]) T.add(MAT.dark, box(0.012, 0.62, 0.02), sx * (CW + 0.002), 1.53, z);
    T.add(MAT.alu, box(0.03, 0.03, 0.14), sx * (CW + 0.012), 1.62, 2.76);
    // mirror on its arm, the indicator on the corner, the round lamp in its ring
    T.limb(MAT.dark, [sx * 1.12, 2.0, 4.12], [sx * 1.46, 2.2, 4.2], 0.025); T.add(MAT.dark, box(0.17, 0.3, 0.03), sx * 1.5, 2.2, 4.2);
    T.add(MAT.orange, box(0.07, 0.12, 0.08), sx * 1.135, 1.5, 4.2, 0, sx * 0.55, 0);
    T.add(MAT.chrome, cylZ(0.165, 0.165, 0.05, 10), sx * 0.8, 1.0, ZN); T.add(MAT.lamp, new THREE.CircleGeometry(.125, 10), sx * 0.8, 1.0, ZN+.035);
    // black wings: round over the front wheel, flat over the twins with a flap behind
    arc(MAT.dark, ZFA, WR, sx * 0.8, sx * 1.24, 0.63, 0.68, 0.26, PI - 0.26, 5);
    for (const [za, ya, zc, yc] of [[ZRA + 0.74, 0.74, ZRA + 0.58, 1.14], [ZRA + 0.58, 1.14, ZRA - 0.58, 1.14], [ZRA - 0.58, 1.14, ZRA - 0.74, 0.74]])
      H(MAT.dark, [[sx * 0.66, ya, za], [sx * 1.24, ya, za], [sx * 1.24, yc, zc], [sx * 0.66, yc, zc], [sx * 0.66, ya + 0.04, za], [sx * 1.24, ya + 0.04, za], [sx * 1.24, yc + 0.04, zc], [sx * 0.66, yc + 0.04, zc]]);
    T.add(MAT.dark, box(0.56, 0.42, 0.02), sx * 0.95, 0.55, ZRA - 0.76);
  }
  lorryTrim(T,M);
  // the grille: a dark mouth with three bright bars and the bar down its middle; the waist line carried across, the bumper, the plate
  T.add(MAT.black, box(1.5, 0.44, 0.02), 0, 1.42, ZN + 0.004);
  for (const y of [1.28, 1.42, 1.56]) T.add(MAT.alu, box(1.6, 0.045, 0.035), 0, y, ZN + 0.02);
  T.add(MAT.alu, box(0.08, 0.5, 0.045), 0, 1.42, ZN + 0.022); T.add(M.trim, box(2.06, 0.08, 0.016), 0, 1.76, ZN + 0.004);
  T.add(M.trim, box(2.46, 0.2, 0.1), 0, 0.7, ZN + 0.05); T.add(MAT.white, box(0.5, 0.12, 0.015), 0, 0.7, ZN + 0.105);
  T.add(...padded(2.0, 0.62, 0.1), 0, 2.02, 2.66);
  // ---- bed: bearers on the frame, the plank floor, the headboard, drop sides between iron posts, the tailgate ----
  for (const sx of [-1, 1]) T.add(MAT.dark, box(0.12, 0.13, lb - 0.1), sx * 0.43, 1.085, zb);
  for (const k of [0.04, 0.5, 0.97]) T.add(MAT.dark, box(2 * BW - 0.06, 0.08, 0.1), 0, 1.19, ZT + lb * k);
  T.add(MAT.wood, box(lb - 0.14, 0.09, 2 * BW - 0.08), 0, yF - 0.045, zb - 0.03, 0, PI / 2, 0);
  T.add(M.body, box(2 * BW, 2.62 - yF, 0.06), 0, (2.62 + yF) / 2, ZH - 0.03); T.add(M.trim, box(2 * BW + 0.02, 0.06, 0.08), 0, 2.62, ZH - 0.03);
  for (const sx of [-1, 1]) {
    T.add(M.body, box(0.05, yS - yF + 0.1, lb - 0.06), sx * (BW - 0.025), (yS + yF) / 2 - 0.05, zb - 0.03); T.add(M.trim, box(0.065, 0.045, lb - 0.04), sx * (BW - 0.025), yS, zb - 0.02);
    T.add(MAT.dark, box(0.008, 0.014, lb - 0.1), sx * (BW + 0.002), yF + (yS - yF) * 0.5, zb - 0.03);
    for (const k of [0.01, 0.34, 0.67, 0.99]) T.add(MAT.dark, box(0.04, yS - yF + 0.16, 0.09), sx * (BW + 0.012), (yS + yF) / 2 - 0.06, ZT + lb * k);
    T.add(MAT.dark, box(0.06, yS - yF + 0.62, 0.08), sx * (BW - 0.05), yS + 0.3, ZH - 0.09);
    T.add(MAT.dark, box(0.36, 0.13, 0.03), sx * 1.0, 0.96, ZT + 0.03); T.add(MAT.tail, box(0.2, 0.09, 0.03), sx * 0.95, 0.96, ZT + 0.012);
  }
  T.add(M.body, box(2 * BW - 0.1, yS - yF + 0.1, 0.05), 0, (yS + yF) / 2 - 0.05, ZT + 0.025); T.add(M.trim, box(2 * BW - 0.06, 0.045, 0.065), 0, yS, ZT + 0.025);
  T.add(MAT.dark, box(2 * BW - 0.14, 0.014, 0.008), 0, yF + (yS - yF) * 0.5, ZT - 0.002);
  T.add(MAT.dark, box(2.3, 0.14, 0.08), 0, 0.8, ZT + 0.05); T.add(MAT.white, box(0.5, 0.12, 0.015), 0, 0.96, ZT + 0.005);
  // ---- the load: a heap under its tarpaulin tied down with a rope, and crates of oranges behind it ----
  T.add(CANVAS_TARP, prism([-1.1, 1.1, 0.25, 2.14], yF, [-0.98, 0.98, 0.4, 2.0], 2.22));
  T.limb(MAT.dark, [-1.07, yF + 0.2, 1.2], [-0.99, 2.225, 1.2], 0.025); T.limb(MAT.dark, [-0.99, 2.225, 1.2], [0.99, 2.225, 1.2], 0.025); T.limb(MAT.dark, [1.07, yF + 0.2, 1.2], [0.99, 2.225, 1.2], 0.025);
  const crate = (x, y, z) => { T.add(MAT.wood, box(0.74, 0.36, 0.56), x, y + 0.18, z); T.add(ORANGES, box(0.66, 0.05, 0.48), x, y + 0.365, z); };
  crate(-0.6, yF, -0.2); crate(0.6, yF, -0.2); crate(-0.6, yF, -0.84); crate(0.3, yF + 0.36, -0.22);
  K.stage = null;

  // ---- wheels: the front pair steers, the twins drive ----
  for (const sx of [-1, 1]) truckWheel(K, K.wheel(sx * 1.02, WR, ZFA, WR, 0.3, true), P.rims, M, false);
  for (const sx of [-1, 1]) truckWheel(K, K.wheel(sx * 0.93, WR, ZRA, WR, 0.62, false), P.rims, M, true);

  Object.assign(A, {
    kind: 'car', lids: false,   // lids: false = no opening doors, bonnet or boot (src/player/vehicle.js)
    spoil: { y: 2.74, z: 2.62, w: 1.9, h: 0.16 }, neon: { x: 1.0, z0: -4.2, z1: 4.0, y: 0.4 }, glow: { w: 4.4, l: 10.6, z: 0 },
    roof: { y: 2.74, z: 3.3, w: 1.6 }, rack: { y: yF, z: -3.1, w: 1.1, l: 1.3 },
    flank: { x: BW + 0.014, y: 1.6, z: -1.1, l: 3.6, h: 0.5 }, top: null, hood: null, back: { y: 1.6, z: ZT - 0.012, w: 1.8, h: 0.44 }, front: null,
    decals: { flank: { x: BW + 0.014, y: 1.6, z: -1.1, l: 3.6, h: 0.5 }, back: { y: 1.6, z: ZT - 0.012, w: 1.8, h: 0.44 }, front: null },
    heads: [[-0.8, 1.0, ZN + 0.035], [0.8, 1.0, ZN + 0.035]], headRound: 0.125, beam: { x: 0.8, y: 1.0, z: ZN },   // round lamps (src/player/vehicle.js), and where the beams start (src/environment/daynight.js)
    exh: [[0.62, 0.72, ZT + 0.1], [-0.62, 0.72, ZT + 0.1]], tails: [[-0.95, 0.96, ZT], [0.95, 0.96, ZT]], sub: { x: 0, y: yF + 0.32, z: -3.95, w: 1.6, h: 0.6, d: 0.5, inBed: true },
    wingAt: { x: BW - 0.02, y: 2.3, z: 1.2, sc: 1.6 }, floatR: 0.3,
    seats: [{ x: -0.5, z: -1.9, y: yF + 0.1 }, { x: 0.5, z: -1.9, y: yF + 0.1 }], barK: 1.6, steerMax: 0.5, tipMax: 0, track: 1.02, rearTrack: 0.93, wheelR: WR, len: 8.86,
    cockpitEye: { x: 0.6, y: 2.3, z: 3.3 },
    chrome(C, m) { C.add(m, box(2.5, 0.05, 0.05), 0, 0.83, ZN + 0.09); for (const y of [1.28, 1.42, 1.56]) C.add(m, box(1.62, 0.05, 0.02), 0, y, ZN + 0.04); for (const sx of [-1, 1]) { C.add(m, box(0.05, 0.05, lb - 0.2), sx * (BW + 0.02), yF - 0.02, zb); C.add(m, box(0.03, 0.05, ZC - ZK), sx * (CW + 0.014), 1.2, (ZC + ZK) / 2); } C.add(m, box(2.2, 0.05, 0.05), 0, yF - 0.02, ZT - 0.01); },
  });
}

// ===================================================================================================================
// HORSE AND SULKY (calesse da corsa): the vehicle of the "corse clandestine" night event, not in the garage.
// ===================================================================================================================
function buildSulky(K, M, P, A) {
  K.spec.tiltPivot = [0, 0.5, 0]; K.spec.barPos = [0, 1.2, 0.2]; K.spec.len = 3.6;
  K.group('tilt', [0, 0.5, 0]).group('bar', [0, 1.2, 0.2]);
  const T=K.on('tilt'),cart=M.trim;
  // The seat, shafts and axle stay with the wheels. The harness follows
  // the horse. The existing race camera and driver seat use these anchors.
  for(const s of [-1,1]){
    const wheel=K.wheel(s*.68,.5,-.65,.5,.07,false);
    addWheel(K,wheel,'cart','',M);
    T.tube(cart,[s*.566,.5,-.65],[s*.226,.956,-.734],.031,5);
    T.tube(cart,[s*.566,.5,-.65],[s*.454,.848,-.057],.026,5);
    T.tube(cart,[s*.206,.933,-.776],[s*.454,.848,-.057],.027,5);
    T.tube(cart,[s*.454,.848,-.057],[s*.363,1.258,1.248],.022,5,.031);
    T.tube(MAT.dark,[s*.363,1.258,1.248],[s*.267,1.435,1.318],.025,4);
    T.add(MAT.dark,box(.144,.025,.25),s*.443,.828,-.074,-.25);
    T.tube(MAT.black,[s*.141,1.317,-.484],[s*.349,1.493,1.204],.009,4);
    T.tube(MAT.black,[s*.349,1.493,1.204],[s*.097,1.788,2.326],.009,4);
  }
  T.add(MAT.dark,cylX(.031,.031,1.4,8),0,.5,-.65);
  T.add(cart,cyclePanel([[-.981,1.044,.187,.045],[-.906,.987,.273,.081],
    [-.697,.951,.254,.051],[-.493,.948,.178,.043]],8));
  T.add(MAT.black,saddle(.462,.096,.396),0,1.017,-.702);
  T.tube(MAT.dark,[-.214,1.015,-.932],[-.214,1.923,-.932],.012,4);
  T.add(colMat('#f27aa8',.6),box(.012,.145,.32),-.214,1.84,-1.087);

  const pivot={
    body:[0,1.26,.946],head:[0,1.427,1.512],tail:[0,1.439,.096],
    fl:[.154,1.146,1.453],fr:[-.154,1.146,1.453],
    hl:[.154,1.146,.347],hr:[-.154,1.146,.347]
  };
  const groups={
    body:K.anim('body',pivot.body,{bob:.042}),
    head:K.anim('head',pivot.head,{bob:.042,axis:'x',amp:.064,freq:2,steerY:.31}),
    tail:K.anim('tail',pivot.tail,{axis:'x',bias:-.071,amp:.114,freq:1,phase:.6,idle:.3})
  };
  // Opposite fore and hind legs move together at a trot.
  for(const key of ['fl','fr','hl','hr']){
    groups[key]=K.anim(key,pivot[key],{axis:'x',amp:.562,phase:key==='fl'||key==='hr'?0:PI});
  }
  const palette={coat:M.body,hair:MAT.black,muzzle:MAT.dark,hoof:MAT.dark};
  buildHorse((part,key,g)=>{
    const [x,y,z]=pivot[part];
    groups[part].add(palette[key],g,-x,-y,.1-z);
    g.dispose();
  },true);
  const frame=key=>groups[key].child(...pivot[key].map(v=>-v));
  const body=frame('body'),head=frame('head');
  body.add(cart,cyclePanel([[1.023,1.233,.329,.423],[1.113,1.23,.329,.425]],12,1));
  body.add(MAT.black,saddle(.395,.1,.295),0,1.604,1.092);
  head.add(cart,cyclePanel([[2.284,1.87,.115,.134],[2.35,1.816,.109,.114]],8,1));
  for(const s of [-1,1]){
    head.tube(MAT.black,[s*.123,2.129,2.013],[s*.094,1.781,2.339],.015,4);
    head.add(MAT.chrome,cylX(.035,.035,.022,6),s*.105,1.807,2.334);
    body.tube(cart,[s*.299,1.374,1.069],[s*.108,1.613,1.09],.028,4);
    body.tube(MAT.black,[s*.327,1.332,1.051],[s*.279,1.388,.329],.016,4);
  }
  Object.assign(A, {
    kind: 'horse', neon: null, glow: { w: 2, l: 4, z: 0.4 }, flank: null, exh: [], tails: [], seats: [{ x: 0, z: -0.7, y: 1.0 }], barK: 0, steerMax: 0.62, tipMax: 0, track: 0.68, rearTrack: 0.68, wheelR: 0.5, len: 3.6,
  });
}

// ===================================================================================================================
// AUTOBUS: the AMAT city bus, twelve metres (the Citymood look of assets/traffic/models.js bus(), the same faces), as a player's vehicle
// ===================================================================================================================
// The shell is the traffic's bus without its wheels, its screen and its driver's window (busShell). Here: the paint (the flanks are the livery's body colour, the
// skirt and bumpers its trim), wheels that turn and steer in the arches, a screen and a driver's window you see through, the cab behind them (floor, dashboard, seat,
// the wall behind the driver: enough that the glass does not show the street through the bus), the big flat steering wheel, and the LED boards: front, both sides
// and the number on the tail, one texture for the line chosen (P.line, src/garage/garage.js PARTS 'line'; src/vehicles/led-board.js).
const BUS_GLASS = colMat('#1c2730', 0.12, 0.35), BUS_ORANGE = colMat('#ec6d12', 0.45, 0.1), BUS_ROOF = colMat('#e6e5e0', 0.6), BUS_DOOR = colMat('#36444f', 0.15, 0.3), BUS_PLATE = colMat('#e9e6d8', 0.7), BUS_SILVER = colMat('#b9bdc2', 0.4, 0.4);
for (const m of [BUS_GLASS, BUS_DOOR]) setCoat(m, mirrorOf(SURF.glass)); for (const m of [BUS_ORANGE, BUS_ROOF]) setCoat(m, PAINT_MIRROR); setCoat(BUS_SILVER, mirrorOf(SURF.chrome));   // the bus's bonded glass is opaque, as the traffic's
const runGeo = pos => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g; };
// a quad of the board: corners a, b (bottom, left to right as read), c, d (top, right to left), showing the columns u0 to u1 of the texture
const ledQuad = (a, b, c, d, u0 = 0, u1 = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1], 2)); g.computeVertexNormals(); return g; };
function busWheel(K, W, rimOpt) {
  const r = W.r, w = W.w, S = W.s, sd = Math.sign(W.cx) || 1;
  S.add(MAT.tyre, cylX(r, r, w, 16));
  const rm = rimOpt === 'oro' ? MAT.gold : rimOpt === 'neri' ? MAT.black : (rimOpt === 'cromati' || rimOpt === 'spinner') ? MAT.chrome : rimOpt === 'rosa' ? PINKM : rimOpt === 'bianchi' ? MAT.white : null;
  K.stage = rm ? 1 : 0;   // the stock steel wheel stays with the tyre; a chosen rim is a tuning part
  S.add(rm || RIM_STEEL, cylX(r * 0.6, r * 0.6, w + 0.012, 12)); S.add(RIM_WELL, cylX(r * 0.42, r * 0.42, w + 0.02, 10)); S.add(rm || RIM_STEEL, cylX(r * 0.2, r * 0.2, w + 0.036, 8));
  if (rimOpt === 'spinner') { K.stage = 1;
    for (let k = 0; k < 3; k++) W.x.add(MAT.chrome, box(0.02, r * 0.15, r * 1.3), sd * (w / 2 + 0.02), 0, 0, k * PI / 3);
    W.x.add(MAT.gold, cylX(r * 0.16, r * 0.16, 0.04, 8), sd * (w / 2 + 0.03), 0, 0); }
  K.stage = null;
}
function buildAutobus(K, M, P, A) {
  const TP = [0, 0.7, 0], BAR = [0.64, 1.5, 5.12];
  K.spec.tiltPivot = TP; K.spec.barPos = BAR;
  K.group('tilt', TP).group('bar', BAR);
  const T = K.on('tilt'), B = K.on('bar');
  const hw = 1.25, f = 5.9, WR = 0.5, ZFA = 3.2, ZRA = -2.82, zc = f - 0.3, xn = hw - 0.14, ZB = 4.2;   // half width, half length, wheels and axles (as the traffic's bus), where the nose's cut corners start, the wall behind the driver

  // ---- what the ZEN leaves: the frame rails and cross members, the axles, the engine at the tail, the driver's seat and the steering column ----
  for (const sx of [-1, 1]) T.add(MAT.dark, box(0.12, 0.22, 11.2), sx * 0.5, 0.62, 0);
  for (const z of [-5.4, -1.2, 1.4, 5.3]) T.add(MAT.dark, box(1.0, 0.1, 0.1), 0, 0.62, z);
  T.add(MAT.dark, box(1.9, 0.12, 0.14), 0, WR, ZFA); T.add(MAT.dark, box(1.7, 0.2, 0.2), 0, WR, ZRA); T.add(MAT.dark, cylZ(0.26, 0.26, 0.32, 8), 0, WR, ZRA);
  T.add(MAT.dark, box(0.9, 0.7, 1.3), 0.1, 0.9, -5.0);
  T.add(...padded(0.5, 0.1, 0.5), 0.64, 1.22, 4.62); T.add(...padded(0.5, 0.74, 0.1), 0.64, 1.62, 4.36); T.add(MAT.dark, box(0.12, 0.5, 0.12), 0.64, 0.92, 4.62);
  T.limb(MAT.dark, [0.64, 0.9, 5.45], [0.64, 1.49, 5.13], 0.05);
  B.add(MAT.dark, tor(0.25, 0.022, 4, 12), 0, 0, 0, PI / 2 - 0.5, 0, 0); B.add(MAT.dark, box(0.48, 0.022, 0.05), 0, -0.005, 0, -0.5, 0, 0); B.add(MAT.dark, box(0.05, 0.022, 0.48), 0, -0.005, 0, -0.5, 0, 0);

  K.stage = 1;
  // ---- the shell, by colour: the flanks are the paint, the blue of the skirt and the bumpers the trim ----
  const of = { '#1b2f96': M.trim, '#ec6d12': BUS_ORANGE, '#1c2730': BUS_GLASS, '#e6e5e0': BUS_ROOF, '#36444f': BUS_DOOR, '#e9e6d8': BUS_PLATE, '#b9bdc2': BUS_SILVER, '#222326': MAT.dark, '#161617': MAT.black, '#f1eedd': MAT.lamp, '#9a1b1b': MAT.tail };
  for (const r of busShell()) T.add(r.tint ? M.body : of[r.hex] || colMat(r.hex), runGeo(r.pos));
  // ---- the cab: floor, the wall behind the driver, the kerb side's lining, the ceiling under the display, the dashboard with its binnacle ----
  T.add(MAT.dark, box(2.44, 0.04, f - ZB), 0, 0.72, (f + ZB) / 2 - 0.02); T.add(MAT.dark, box(2.44, 2.0, 0.04), 0, 1.66, ZB); T.add(MAT.dark, box(0.03, 2.0, f - ZB - 0.3), -1.225, 1.66, (zc + ZB) / 2);
  T.add(MAT.dark, box(0.03, 0.6, zc - ZB), 1.225, 1.0, (zc + ZB) / 2); T.add(MAT.dark, box(2.44, 0.03, f - ZB), 0, 2.645, (f + ZB) / 2 - 0.02);
  T.add(MAT.dark, hexa([[-1.1, 0.74, 5.3], [1.1, 0.74, 5.3], [1.1, 0.74, 5.86], [-1.1, 0.74, 5.86], [-1.1, 1.22, 5.42], [1.1, 1.22, 5.42], [1.1, 1.3, 5.86], [-1.1, 1.3, 5.86]]));
  T.add(MAT.black, box(0.62, 0.16, 0.2), 0.64, 1.34, 5.5, -0.5);
  // The curved windscreen, wipers and door leaves share the street bus surfaces.
  commercialPanels(T,M,transitPanels);
  for (const sx of [-1, 1]) {
    T.add(MAT.glaze, hexa([[sx * hw, 1.18, zc], [sx * xn, 1.18, f], [sx * (xn - 0.01), 1.18, f - 0.012], [sx * (hw - 0.012), 1.18, zc - 0.006], [sx * hw, 2.62, zc], [sx * xn, 2.62, f], [sx * (xn - 0.01), 2.62, f - 0.012], [sx * (hw - 0.012), 2.62, zc - 0.006]]));
    T.limb(MAT.black, [sx * xn, 1.18, f], [sx * xn, 2.62, f], 0.06); T.limb(MAT.black, [sx * hw, 1.18, zc], [sx * hw, 2.62, zc], 0.07);
  }
  T.add(MAT.glaze, box(0.012, 1.16, zc - 4.25), hw, 1.88, (zc + 4.25) / 2); T.limb(MAT.black, [hw, 1.3, 4.25], [hw, 2.46, 4.25], 0.06);

  transitTrim(T);
  // ---- the LED boards: the front one in the display's housing, one high on each flank, the number on the tail ----
  const line = busLine(P), led = ledBoard(line.ref, line.to), un = LED.NUM / LED.COLS;
  T.add(led, ledQuad([-0.92, 2.7, f + 0.03], [0.92, 2.7, f + 0.03], [0.92, 2.96, f + 0.03], [-0.92, 2.96, f + 0.03]));
  T.add(led, ledQuad([hw + 0.012, 2.52, 5.2], [hw + 0.012, 2.52, 3.4], [hw + 0.012, 2.76, 3.4], [hw + 0.012, 2.76, 5.2]));
  T.add(led, ledQuad([-hw - 0.012, 2.52, 3.4], [-hw - 0.012, 2.52, 5.2], [-hw - 0.012, 2.76, 5.2], [-hw - 0.012, 2.76, 3.4]));
  T.add(MAT.black, box(0.6, 0.3, 0.01), 0.55, 2.24, -f - 0.008); T.add(led, ledQuad([0.82, 2.11, -f - 0.016], [0.28, 2.11, -f - 0.016], [0.28, 2.37, -f - 0.016], [0.82, 2.37, -f - 0.016], 0, un));
  K.stage = null;

  // ---- wheels: the front pair steers ----
  for (const sx of [-1, 1]) busWheel(K, K.wheel(sx * (hw - 0.17), WR, ZFA, WR, 0.3, true), P.rims);
  for (const sx of [-1, 1]) busWheel(K, K.wheel(sx * (hw - 0.2), WR, ZRA, WR, 0.36, false), P.rims);

  Object.assign(A, {
    kind: 'car', lids: false, busCab: true,   // lids: false = no opening doors, bonnet or boot; busCab: the views from the seat are the bus's (src/player/vehicle.js)
    spoil: { y: 3.0, z: -5.45, w: 2.0, h: 0.16 }, neon: { x: 1.05, z0: -5.6, z1: 5.5, y: 0.3 }, glow: { w: 4.4, l: 13.8, z: 0 },
    roof: { y: 3.3, z: 2.7, w: 1.6 }, rack: { y: 3.0, z: -0.2, w: 1.1, l: 1.3 },
    flank: { x: hw + 0.016, y: 1.86, z: 2.2, l: 2.8, h: 0.5 }, top: null, hood: null, back: { y: 1.56, z: -f - 0.016, w: 1.6, h: 0.28 }, front: null,
    decals: { flank: { x: hw + 0.016, y: 1.86, z: 2.2, l: 2.8, h: 0.5 }, back: { y: 1.56, z: -f - 0.016, w: 1.6, h: 0.28 }, front: null },
    heads: [[-0.86, 0.96, f + 0.03], [0.86, 0.96, f + 0.03]], beam: { x: 0.86, y: 0.96, z: f },
    exh: [[0.7, 0.4, -f + 0.1], [-0.7, 0.4, -f + 0.1]], tails: [[-1.12, 1.14, -f], [1.12, 1.14, -f]], sub: { x: 0, y: 3.32, z: -4.3, w: 1.6, h: 0.6, d: 0.5, inBed: true },
    wingAt: { x: hw - 0.02, y: 2.7, z: 1.0, sc: 1.9 }, floatR: 0.34,
    seats: [{ x: -0.5, z: 2.0, y: 1.0 }, { x: 0.5, z: 2.0, y: 1.0 }], barK: 1.6, steerMax: 0.42, tipMax: 0, track: hw - 0.17, rearTrack: hw - 0.2, wheelR: WR, len: 2 * f,
    cockpitEye: { x: 0.64, y: 2.26, z: 4.62 },
    chrome(C, m) { for (const z of [f + 0.012, -f - 0.012]) C.add(m, box(2.2, 0.05, 0.03), 0, 0.72, z); for (const sx of [-1, 1]) C.add(m, box(0.03, 0.05, 5.2), sx * (hw + 0.012), 0.72, 0.2); },
  });
}

export const BUILD = { autobus: buildAutobus, sulky: buildSulky, calessino: buildCalessino, cassone: buildCassone, lapa50: buildLapa50, vespa: buildVespa, scooterone: buildScooterone, motorino: buildMotorino, tascia: buildTascia, camion: buildCamion };

// ===================================================================================================================
// PARTS
// ===================================================================================================================
const PINKM = colMat('#f27aa8', 0.45, 0.1);
setCoat(PINKM, PAINT_MIRROR);
function decalFlip(T, key, cx, cy, cz, w, h, face, flip) {
  const g = plane(w, h).clone(), [u0, v0, u1, v1] = stkUV(key), uv = g.attributes.uv;
  const a = flip ? u1 : u0, b = flip ? u0 : u1;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? b : a, uv.getY(i) ? v1 : v0);
  const rot = { 'x+': [0, PI / 2, 0], 'x-': [0, -PI / 2, 0], 'z-': [0, PI, 0], 'z+': [0, 0, 0], 'y+': [-PI / 2, 0, 0], 'y+z': [-PI / 2, 0, PI / 2] }[face];
  T.add(MAT.sticker, g, cx, cy, cz, rot[0], rot[1], rot[2]);
}

function addParts(K, M, P, A) {
  const T = K.on('tilt');
  K.stage = 1;   // tuning parts vanish when the ZEN strips the vehicle
  const D = (key, cx, cy, cz, w, h, face, flip) => decalFlip(T, key, cx, cy, cz, w, h, face, flip);
  // --- suspension: the body sits lower or higher on its wheels (applied to the tilt group when the rig is built, see instantiate) ---
  A.drop = P.stance ? (({ lapa: { basso: 0.05, raso: 0.1, alto: -0.08 }, car: { basso: 0.04, raso: 0.08, alto: -0.07 } })[A.kind] || {})[P.stance] || 0 : 0;
  // --- spoiler (alettone) ---
  const S = A.spoil;
  if (P.spoiler && S) {
    const sp = P.spoiler;
    if (sp === 'basso') {
      T.add(M.body, box(S.w, 0.035, 0.14), 0, S.y + 0.03, S.z, -0.1);
      for (const sx of [-1, 1]) T.add(MAT.black, box(0.03, 0.07, 0.16), sx * S.w / 2, S.y + 0.04, S.z);
    } else if (sp === 'anatra') {   // ducktail: a short kicked-up lip on the tail
      T.add(M.body, box(S.w * 0.96, 0.04, 0.2), 0, S.y + 0.07, S.z - 0.03, 0.4);
      for (const sx of [-1, 1]) T.add(MAT.black, box(0.03, 0.1, 0.2), sx * S.w * 0.48, S.y + 0.05, S.z - 0.03, 0.4);
    } else if (sp === 'biplano') {  // two stacked wings on tall end plates
      const w = S.w * 1.1;
      T.add(MAT.black, box(w, 0.04, 0.3), 0, S.y + 0.14, S.z, -0.1); T.add(PINKM, box(w, 0.035, 0.26), 0, S.y + 0.42, S.z - 0.03, -0.18);
      for (const sx of [-1, 1]) { T.add(M.body, box(0.035, 0.5, 0.36), sx * w / 2, S.y + 0.28, S.z); T.limb(MAT.black, [sx * w * 0.3, S.y, S.z + 0.03], [sx * w * 0.3, S.y + 0.4, S.z], 0.04); }
    } else {
      const big = sp === 'gigante', w = S.w * (big ? 1.14 : 1), h = S.h + (big ? 0.32 : 0.1), ch = big ? 0.4 : 0.26;
      T.add(MAT.black, box(w, 0.045, ch), 0, S.y + h, S.z, -0.14);
      if (big) { T.add(PINKM, box(w, 0.03, 0.16), 0, S.y + h + 0.13, S.z - 0.08, -0.5); }
      for (const sx of [-1, 1]) {
        T.add(M.body, box(0.035, big ? 0.28 : 0.16, ch + 0.04), sx * w / 2, S.y + h, S.z);
        T.limb(MAT.black, [sx * w * 0.32, S.y, S.z + 0.03], [sx * w * 0.32, S.y + h, S.z], big ? 0.05 : 0.035);
      }
    }
  }
  // --- underglow neon: self-lit tubes under the body (the ground glow is added when the rig is instantiated) ---
  if (P.neon) {
    const N = A.neon, tube = neonMats(P.neon, (NEON[P.neon] || '#ff2f9e')).tube, mid = (N.z0 + N.z1) / 2, len = N.z1 - N.z0;
    for (const sx of [-1, 1]) T.add(tube, box(0.045, 0.045, len), sx * N.x, N.y, mid);
    if (!N.bike) { T.add(tube, box(N.x * 2, 0.045, 0.045), 0, N.y, N.z0); T.add(tube, box(N.x * 2, 0.045, 0.045), 0, N.y, N.z1); }
  }
  // --- chrome / gold / black / pink trim ---
  if (P.chrome && A.chrome) A.chrome(T, { cromo: MAT.chrome, oro: MAT.gold, nero: MAT.black, rosa: PINKM }[P.chrome] || MAT.chrome);
  // --- exhaust ---
  if (P.exhaust && A.exh) {
    const ex = P.exhaust, k = A.kind === 'car' ? 1.15 : A.kind === 'bike' ? 0.85 : 0.9, n = ex === 'doppio' || ex === 'oro' ? 2 : 1, can = ex === 'oro' ? MAT.gold : MAT.chrome, dz = A.kind === 'car' ? 0.06 : 0;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = A.exh[i];
      if (ex === 'tromba') {   // a big flared trumpet with a dark mouth
        const zc = z + 0.2 * k + dz;
        T.add(MAT.chrome, cylZ(0.06 * k, 0.21 * k, 0.62 * k, 14), x, y + 0.02, zc);
        T.add(MAT.dark, cylZ(0.17 * k, 0.17 * k, 0.03, 12), x, y + 0.02, zc - 0.31 * k - 0.005);
        T.add(MAT.gold, tor(0.2 * k, 0.012, 4, 14), x, y + 0.02, zc - 0.28 * k);
        continue;
      }
      T.add(can, cylZ(0.075 * k, 0.095 * k, 0.5 * k, 12), x, y, z + 0.12 * k + dz);
      T.add(MAT.dark, cylZ(0.055 * k, 0.055 * k, 0.5 * k + 0.02, 10), x, y, z + 0.12 * k - 0.1 + dz);
      if (n === 2) T.add(ex === 'oro' ? MAT.chrome : MAT.gold, tor(0.092 * k, 0.012, 4, 12), x, y, z, 0, 0, 0);
    }
  }
  // --- stickers (original designs) ---
  const Q = A.decals || A, F = Q.flank;   // (decals: where a base's stickers go, when the anchors the other parts use are not on its skin)
  if (P.stickers && F) {
    const st = P.stickers;
    if (st === 'palermo') {
      D('palermo', F.x, F.y, F.z, Math.min(F.l, F.h * 5), Math.min(F.l, F.h * 5) / 5.12, 'x+'); D('palermo', -F.x, F.y, F.z, Math.min(F.l, F.h * 5), Math.min(F.l, F.h * 5) / 5.12, 'x-');
      if (Q.back) D('palermo', 0, Q.back.y, Q.back.z, Q.back.w, Q.back.w / 5.12, 'z-');
      if (A.top) D('palermo', 0, A.top.y, A.top.z, A.top.l, A.top.l / 5.12, 'y+z');
    } else if (st === 'rosanero' || st === 'scacchi') {
      const key = st === 'scacchi' ? 'chequer' : 'stripe', l = F.l, h = l / 9.3;
      D(key, F.x, F.y - F.h * 0.1, F.z, l, h * 1.3, 'x+'); D(key, -F.x, F.y - F.h * 0.1, F.z, l, h * 1.3, 'x-');
      D(key, F.x, F.y + F.h * 0.12, F.z, l, h * 0.8, 'x+'); D(key, -F.x, F.y + F.h * 0.12, F.z, l, h * 0.8, 'x-');
      if (A.top) for (const sx of [-0.14, 0.14]) D(key, sx, A.top.y, A.top.z, A.top.l, 0.12, 'y+z');
      if (A.hood) for (const sx of [-0.14, 0.14]) D(key, sx, A.hood.y, A.hood.z, A.hood.l, 0.12, 'y+z');
    } else if (st === 'invidia' || st === '800a') {   // lettering: along both flanks and across the tail
      const inv = st === 'invidia', key = inv ? 'invidia' : 'tag800', as = inv ? 640 / 248 : 320 / 114, car = A.kind === 'car';
      // the phrase is two lines now, as tall as the flank allows (it was one line an eighth of its length high, too small to read)
      const w = Math.min(F.l * (car ? 0.7 : 0.96), F.h * (inv ? 0.92 : 0.85) * as), y = F.y + (A.kind === 'lapa' && !inv ? F.h * 0.18 : 0);   // the tag clear of the wheel arches
      D(key, F.x, y, F.z, w, w / as, 'x+'); D(key, -F.x, y, F.z, w, w / as, 'x-');
      if (Q.back) { const bw = inv ? (Q.back.h ? Math.min(Q.back.w, Q.back.h * 0.92 * as) : Q.back.w) : Math.min(Q.back.w * 0.7, 0.55); D(key, 0, Q.back.y, Q.back.z, bw, bw / as, 'z-'); }
    } else if (st === 'trinacria') {
      const hh = Math.min(F.h * 1.05, F.l / 1.42), ww = hh * 1.42;
      D('sun', F.x, F.y, F.z, ww, hh, 'x+'); D('sun', -F.x, F.y, F.z, ww, hh, 'x-');
      if (A.hood) D('sun', 0, A.hood.y, A.hood.z, 0.7, 0.7 / 1.42, 'y+');
      if (Q.front) D('sun', 0, Q.front.y, Q.front.z, Q.front.w * 1.42, Q.front.h, 'z+');
    } else if (st === 'fiamme') {
      const w = Math.min(F.l * 0.7, 1.3), hh = w * 0.24, z = F.z + F.l * 0.5 - w * 0.5 - 0.02;
      D('flames', F.x, F.y - F.h * 0.1, z, w, hh, 'x+'); D('flames', -F.x, F.y - F.h * 0.1, z, w, hh, 'x-', true);
    } else if (st === 'numero') {   // a race-number roundel on both flanks, the bonnet and the tail
      const d = Math.min(F.h * 1.35, F.l * 0.55, 0.5);
      D('numero', F.x, F.y, F.z, d, d, 'x+'); D('numero', -F.x, F.y, F.z, d, d, 'x-');
      if (A.hood) D('numero', 0, A.hood.y, A.hood.z, 0.5, 0.5, 'y+');
      if (Q.back) D('numero', 0, Q.back.y, Q.back.z, Math.min(d, Q.back.w * 0.5), Math.min(d, Q.back.w * 0.5), 'z-');
    }
  }
  // --- on the roof: loudspeaker horns, a lit taxi sign, or an aerial with a pink-and-black pennant ---
  const R = A.roof;
  if (P.roof && R) {
    const r = P.roof;
    if (r === 'antenna') {
      const x = R.x != null ? R.x : (R.w || 1) * 0.42, top = R.y + 1.0;
      T.tube(MAT.chrome, [x, R.y, R.z], [x, top, R.z], 0.009, 5); T.add(MAT.chrome, sph(0.02, 6, 5), x, top, R.z);
      T.add(PINKM, box(0.012, 0.08, 0.2), x, top - 0.06, R.z - 0.11); T.add(MAT.black, box(0.012, 0.08, 0.12), x, top - 0.06, R.z - 0.27);
      T.add(MAT.dark, cyl(0.03, 0.03, 0.04, 8), x, R.y + 0.02, R.z);
    } else if (r === 'megafono') {
      T.add(MAT.dark, box(0.62, 0.03, 0.24), 0, R.y + 0.015, R.z);
      for (const sx of [-1, 1]) {
        const hx = sx * 0.22, hy = R.y + 0.17, hz = R.z + 0.08;
        T.add(MAT.alu, cylZ(0.13, 0.05, 0.34, 12), hx, hy, hz); T.add(MAT.dark, cylZ(0.11, 0.11, 0.02, 12), hx, hy, hz + 0.172);
        T.add(MAT.black, cylZ(0.06, 0.06, 0.14, 10), hx, hy, hz - 0.2); T.add(MAT.dark, box(0.04, 0.15, 0.04), hx, R.y + 0.09, R.z);
      }
    } else if (r === 'insegna') {
      T.add(MAT.lamp, box(0.56, 0.17, 0.2), 0, R.y + 0.115, R.z); T.add(MAT.dark, box(0.58, 0.02, 0.22), 0, R.y + 0.215, R.z);
      for (const sx of [-1, 1]) T.add(MAT.dark, box(0.05, 0.03, 0.18), sx * 0.2, R.y + 0.015, R.z);
      D('taxi', 0, R.y + 0.115, R.z + 0.102, 0.42, 0.42 * 110 / 300 * 1.1, 'z+'); D('taxi', 0, R.y + 0.115, R.z - 0.102, 0.42, 0.42 * 110 / 300 * 1.1, 'z-');
    }
  }
  // --- load strapped on the roof rack (or heaped on the cargo bed) ---
  const L = A.rack;
  if (P.load && L) {
    const u = Math.min(1, L.w / 1.1), y = L.y, ld = P.load;
    if (ld === 'casse') {
      const crate = (x, yy, z, w = 0.5, h = 0.28, d = 0.4) => { T.add(MAT.wood, box(w * u, h * u, d * u), x * u, yy, z); T.add(MAT.dark, box((w + 0.01) * u, 0.03, (d + 0.01) * u), x * u, yy + h * u / 2 - 0.02, z); };
      const z0 = L.z, dz = Math.min(0.26, L.l * 0.22);
      crate(-0.27, y + 0.14 * u, z0 + dz); crate(0.27, y + 0.14 * u, z0 + dz); crate(-0.27, y + 0.14 * u, z0 - dz); crate(0.27, y + 0.14 * u, z0 - dz);
      crate(0, y + 0.42 * u, z0, 0.56, 0.28, 0.46);
    } else if (ld === 'valigie') {
      const cs = [colMat('#7a3b2a', 0.7), colMat('#2d4a6b', 0.7), colMat('#c9a23a', 0.7)], z0 = L.z;
      T.add(cs[0], box(0.66 * u, 0.2 * u, 0.44 * u), 0, y + 0.1 * u, z0 + 0.12); T.add(cs[1], box(0.54 * u, 0.18 * u, 0.38 * u), 0.04 * u, y + 0.29 * u, z0 + 0.1, 0, 0.2);
      T.add(cs[2], box(0.16 * u, 0.4 * u, 0.44 * u), -0.28 * u, y + 0.2 * u, z0 - 0.26);
      for (const [x, yy, z] of [[0, y + 0.205 * u, z0 + 0.12], [0.04 * u, y + 0.385 * u, z0 + 0.1]]) T.add(MAT.dark, box(0.16, 0.025, 0.05), x, yy, z);
      for (const sx of [-1, 1]) T.add(MAT.dark, box(0.03, 0.1, L.l * 0.92 + 0.02), sx * 0.34 * u, y + 0.02, z0);   // the rack rails
    } else if (ld === 'materasso') {
      const len = Math.min(L.l, 1.2), mat = colMat('#d7e0f2', 0.95), st = colMat('#8fa9d8', 0.95);
      T.add(mat, box(0.84 * u, 0.16, len), 0, y + 0.1, L.z);
      for (const z of [-0.36, -0.12, 0.12, 0.36]) T.add(st, box(0.85 * u, 0.162, 0.035), 0, y + 0.1, L.z + z * len / 1.1);
      for (const z of [-0.3, 0.3]) T.add(MAT.dark, box(0.88 * u, 0.185, 0.035), 0, y + 0.1, L.z + z * len / 1.1);
      for (const sx of [-1, 1]) T.add(MAT.dark, box(0.03, 0.03, L.l * 0.95), sx * 0.38 * u, y + 0.01, L.z);
    }
  }
  // --- bike luggage: a top box on the tail rack, or saddlebags either side of the rear wheel ---
  const TL = A.tail, BG = A.bag;
  if (P.box === 'bauletto' && TL) {
    const w = TL.w + 0.08;
    T.add(M.body, box(w, 0.3, 0.44), 0, TL.y + 0.17, TL.z); T.add(M.trim || MAT.dark, box(w + 0.012, 0.03, 0.452), 0, TL.y + 0.31, TL.z); T.add(MAT.dark, box(w + 0.01, 0.03, 0.45), 0, TL.y + 0.03, TL.z);
    T.add(MAT.chrome, box(0.16, 0.04, 0.012), 0, TL.y + 0.21, TL.z - 0.225);
  }
  if (P.box === 'borse' && BG) {
    const leather = colMat('#4a3226', 0.85);
    for (const sx of [-1, 1]) { T.add(leather, box(0.14, BG.h, BG.l), sx * BG.x, BG.y, BG.z); T.add(MAT.chrome, box(0.145, 0.03, 0.06), sx * BG.x, BG.y + BG.h * 0.2, BG.z + BG.l * 0.3); T.add(MAT.chrome, box(0.145, 0.03, 0.06), sx * BG.x, BG.y + BG.h * 0.2, BG.z - BG.l * 0.3); }
  }
  // --- windscreen on the handlebar (turns with the bar) ---
  const SC = A.screen;
  if (P.screen && SC) {
    const B = K.on('bar'), tall = P.screen === 'alto', h = tall ? 0.34 : 0.17, y = SC.y + h / 2 * 0.9;
    B.add(MAT.glaze, box(SC.w, h, 0.012), 0, y, SC.z, -0.4); B.add(MAT.chrome, box(SC.w + 0.02, 0.015, 0.02), 0, SC.y, SC.z + 0.005);
    for (const sx of [-1, 1]) B.add(MAT.chrome, box(0.012, h, 0.016), sx * SC.w / 2, y, SC.z, -0.4);
  }
  // --- subwoofer: a speaker box on the tail with a woofer cone that pulses (its own group, see rig.cone) ---
  if (P.sub && A.sub) {
    const B = A.sub, z0 = B.z - B.d / 2;
    K.group('sub', [B.x, B.y, B.z]); K.group('cone', [B.x, B.y, z0]);
    const SB = K.on('sub'), CN = K.on('cone');
    SB.add(MAT.black, box(B.w, B.h, B.d)); SB.add(PINKM, box(B.w + 0.01, 0.03, B.d + 0.01), 0, B.h / 2, 0);
    const cr = Math.min(B.w, B.h) * 0.38;
    CN.add(MAT.dark, cylZ(cr, cr * 0.5, 0.07, 14, false), B.x, B.y, z0 - 0.02); CN.add(MAT.chrome, tor(cr, cr * 0.1, 4, 16), B.x, B.y, z0 - 0.052); CN.add(MAT.chrome, cylZ(cr * 0.28, cr * 0.28, 0.05, 8), B.x, B.y, z0 - 0.045);
  }
  if (A.flank) {
    const scale = K.s;
    K.s = 1; // attachment coordinates already include the Lapa 50's scale
    addTravelKit(T, M, P, A);
    K.s = scale;
  }
  K.stage = null;
}
function addTravelKit(T, M, P, A) {
  if (!P.swim && !P.fly) return;
  const design = A.design || garageDesigns[A.type];
  const {span,chord,sweep,rise,length:fraction,shape,float,paint,accent:colour} = design;
  const bike=A.kind==='bike', bus=A.busCab, F=A.flank, W=A.wingAt;
  const body=paint ? colMat(paint) : M.body, trim=M.trim || M.arch || MAT.dark, accent=colMat(colour), white=MAT.white;
  const line=shape==='line' && (A.line || busLine(P));
  const board=line && ledBoard(line.ref,line.to);
  function number(x,y,z,w) {
    if (!board) return;
    const a=w*.5, b=w*.24;
    T.add(board,ledQuad([x+a,y-b,z],[x-a,y-b,z],[x-a,y+b,z],[x+a,y+b,z],0,LED.NUM/LED.COLS));
  }
  const x0=W?.x ?? (bike?.15:F.x-.04), y0=W?.y ?? (bike?1.11:A.kind==='car'?1.01:F.y+.76);
  const z0=W?.z ?? (bike?-.36:A.kind==='car'?-.52:F.z*.4);
  const r=A.floatR || (bike?.103:A.kind==='car'?.184:.158);
  const length=A.len*fraction, y=r+.08, center=bus?0:bike?-.06:-.12;
  for (const side of [-1,1]) {
    if(P.swim) {
      // Inflatable tubes with contrasting welded seams, pointed noses,
      // a rubbing strip, saddle brackets and a route disc on each stern.
      const x=side*(F.x+r+(bike?.15:.095)), half=length*.5;
      // Open ends meet the end caps. Keep the decorative bands clear of the hull.
      const rear=center-half, nose=center+half, dark=MAT.black;
      const ring=(m,z,depth,scale=1.045)=>T.add(m,cylZ(r*scale,r*scale,depth,8,true),x,y,z);
      T.add(body,cylZ(r,r,length,8,true),x,y,center);
      T.add(trim,cylZ(r,.67*r,.62*r,8),x,y,rear-.31*r);
      if(float==='tank'||float==='bottle'||float==='mustard'){
        T.add(body,cylZ(.34*r,r,r,8),x,y,nose+.5*r);
        T.add(accent,cylZ(.39*r,.39*r,.56*r,6),x,y,nose+1.23*r);
        if(float==='tank'){
          T.add(accent,tor(.72*r,.15*r,3,8),x,y,rear-.83*r);
          T.add(white,box(.37*r,1.1*r,.64*r),x,y,rear-.85*r);
        }
      }else if(float==='armband'){
        for(const f of [-.24,.24]){
          T.add(body,box(2.52*r,2.17*r,length*.44),x,y,center+f*length);
          T.add(accent,box(2.58*r,2.22*r,length*.09),x,y,center+f*length);
        }
        T.add(accent,cylZ(.53*r,r,.53*r,8),x,y,nose+.26*r);
      }else{
        T.add(accent,cylZ(.26*r,r,1.45*r,8),x,y+.16*r,nose+.69*r,-.22);
        T.add(trim,box(.13*r,.25*r,length),x+side*r,y,center);
      }
      for(const f of [-.34,.29]) {
        const z=center+length*f;
        if(float!=='armband')ring(f<0?accent:white,z,r*.54);
        T.limb(trim,[side*(F.x*(bike?.15:.64)),y+r*1.3,z],[x,y,z],r*.45);
      }
      if(float==='rescue'||float==='buoy'||float==='barrel'){
        for(const sign of [-1,1])ring(float==='barrel'?trim:accent,center+sign*length*.14,r*.81);
        if(float==='rescue'){
          T.add(white,box(.1*r,1.06*r,.34*r),x+side*r,y,center);
          T.add(white,box(.11*r,.34*r,1.06*r),x+side*r,y,center);
        }
        if(float==='buoy')T.add(accent,tor(.81*r,.29*r,4,9),x,y,rear-.71*r);
      }else if(float==='speaker'||float==='turbo'){
        T.add(accent,cylZ(.72*r,r,.33*r,8),x,y,rear-.73*r);
        T.add(dark,cylZ(.76*r,.76*r,.11*r,8),x,y,rear-.94*r);
        if(float==='speaker')T.add(white,sph(.36*r,6,4),x,y,rear-.97*r);
      }else if(float==='crate'){
        T.add(body,box(1.87*r,1.3*r,length*.52),x,y+.64*r,center);
        for(const f of [-.22,0,.22])T.add(accent,box(1.98*r,1.51*r,.33*r),x,y+.65*r,center+length*f);
      }else if(float==='football'){
        for(const f of [-.34,.34]){
          const z=center+f*length;
          T.add(white,sph(1.59*r,7,4),x,y+.53*r,z);
          for(const [dx,dy,dz] of [[0,0,-1],[side,0,0],[0,1,0]])
            T.add(dark,cylZ(.59*r,.59*r,.12*r,5),x+dx*1.5*r,y+(.53+dy*1.5)*r,z+dz*1.5*r,dy*PI/2,dx*PI/2);
        }
      }else if(['orange','lemon','tomato'].includes(float)){
        const z=rear+.57*r;
        T.add(float==='tomato'?body:accent,sph(1.14*r,7,4),x,y+.89*r,z,0,0,0,1,float==='lemon'?1.23:.91,1);
        T.add(colMat('#348344'),box(1.1*r,.34*r,.6*r),x,y+2*r,z,0,.35,.24);
      }else if(float==='rosette'||float==='lantern'){
        T.add(accent,cylZ(1.1*r,1.1*r,.36*r,8),x,y,rear-.72*r);
        T.add(float==='rosette'?colMat('#288999'):white,box(r,r,.17*r),x,y,rear-.94*r,0,0,PI/4);
      }
      number(x,y,center-half-.72*r,1.67*r);
      if (board) {
        const a=x+side*r*1.09, z=center-half+2*r, d=-side*r;
        T.add(board,ledQuad([a,y-.48*r,z-d],[a,y-.48*r,z+d],[a,y+.48*r,z+d],[a,y+.48*r,z-d],0,LED.NUM/LED.COLS));
      }
      if (float==='duck') {
        const h=y+r*1.34, z=center+half;
        T.add(colMat('#ffda22'),sph(.86*r,6,4),x,h,z);
        T.add(colMat('#ff7220'),box(.97*r,.34*r,.73*r),x,h-.09*r,z+.89*r);
        T.add(MAT.black,box(1.55*r,.24*r,.22*r),x,h+.2*r,z+.33*r);
      }
    }
    if(!P.fly) continue;
    // Tapered airfoil with a swept trailing edge. The tip is also the
    // vapour ribbon socket, including on scaled traffic bodies.
    function blade(lo,hi,lift,depth,paint,offset=0) {
      const section=t=>{
        const x=side*(x0+t*span), y=y0+offset+t*lift, z=z0-t*sweep;
        const d=depth*(1-.57*t), h=.105*d;
        return [[x,y-h,z-d*.55],[x,y-h,z+d*.45],[x,y+h,z+d*.45],[x,y+h,z-d*.55]];
      };
      T.add(paint,hexa([...section(lo),...section(hi)]));
    }
    if (bike || shape==='biplane' || bus || A.kind==='lapa' || A.cart)
      T.limb(trim,[0,y0-(bike?.44:.55),z0],[side*(x0+.14*span),y0+.14*rise*span,z0-.14*sweep],bike?.043:.075);
    const lift=rise*span;
    // Bands are adjoining sections of one airfoil, not decals.
    const bands=(ends,paints)=>{
      let start=0;
      ends.forEach((end,i)=>{blade(start,end,lift,chord,paints[i]);start=end;});
    };
    if(shape==='fan'||shape==='leaf'){
      for(let n=-1;n<=1;n++){
        const end=n===0?1:.78;
        blade(0,end-.15,lift+n*span*.35,chord,n===0?body:shape==='leaf'?accent:white);
        blade(end-.15,end,lift+n*span*.35,chord,n===0?trim:accent);
      }
    }else if(shape==='peel'){
      T.add(colMat('#85522c'),box(.6*span,.13*chord,.18*chord),side*(x0+.26*span),y0+.26*lift,z0-.26*sweep,0,0,side*Math.atan(rise));
      // Tilt the wooden peel towards the chase camera. A slice is still on it.
      const px=side*(x0+.73*span), py=y0+.73*lift, pz=z0-.73*sweep;
      T.add(accent,cyl(1,1,.15*chord,8),px,py,pz,-.42,0,side*Math.atan(rise),span*.31,1,chord*.69);
      T.add(colMat('#bd692c'),box(span*.39,.12*chord,.8*chord),px,py+.13*chord,pz-.06*chord,-.42,0,side*Math.atan(rise));
      T.add(body,box(span*.36,.06*chord,.74*chord),px,py+.21*chord,pz-.1*chord,-.42,0,side*Math.atan(rise));
    }else if(shape==='cardboard'||shape==='box'||shape==='armband'){
      const h=shape==='armband'?.45:.114;
      const slab=(t,w,d,m)=>T.add(m,box(w*span,d*chord,chord*(1+d-h)),side*(x0+t*span),y0+t*lift,z0-t*sweep,0,side*Math.atan(sweep/span),side*Math.atan(rise));
      slab(.49,1.09,h,body);
      for(const t of [.23,.77])slab(t,.1,h+.026,accent);
      if(shape==='cardboard')T.add(trim,box(.11*chord,.18*chord,chord),side*(x0+span),y0+lift,z0-sweep,0,0,.23);
    }else if(shape==='awning'||shape==='scarf'){
      bands([.2,.4,.6,.8,1],[body,accent,body,accent,body]);
    }else if(shape==='seaplane'||shape==='sun'||shape==='cargo'){
      bands([.56,.68,.77,.87,1],[body,accent,shape==='sun'?colMat('#148577'):white,accent,body]);
    }else{
      bands([.68,.78,1],[body,white,accent]);
    }
    const x=side*(x0+span), tip=y0+lift, z=z0-sweep;
    if(shape==='seaplane'){
      const px=side*(x0+span*.49), py=y0+lift*.49, pz=z0-sweep*.49;
      T.add(trim,cylZ(.17*chord,.2*chord,chord,8),px,py,pz);
      T.add(accent,box(.11*chord,.93*chord,.064*chord),px,py,pz+.54*chord,0,0,side*.62);
    }else if(shape==='sun'){
      for(const t of [.29,.92]){
        const radius=(t<.5?.32:.18)*chord;
        T.add(accent,cylZ(radius,radius,chord*(1-.57*t)+.03,8),side*(x0+t*span),y0+t*lift,z0-t*sweep-.05*chord);
        T.add(colMat('#146fa1'),box(radius,radius,chord*(1-.57*t)+.06),side*(x0+t*span),y0+t*lift,z0-t*sweep-.05*chord,0,0,PI/4);
      }
    }else if(shape==='checker'){
      for(let j=0;j<6;j++){
        const t=(j+.5)/6;
        T.add(j%2?trim:white,box(span/6,.23*chord,.08*chord),side*(x0+t*span),y0+t*lift,z0-t*sweep-.55*chord*(1-.57*t));
      }
    }else if(shape==='beacon'||shape==='arrow'||shape==='scarf'||shape==='awning'){
      const h=shape==='scarf'?-.45:.31;
      T.add(shape==='beacon'?colMat('#2362fe'):accent,box(.16*chord,Math.abs(h)*chord,.48*chord),x,tip+h*.5*chord,z);
    }else if(shape==='biplane'){
      blade(0,.94,lift,chord*.86,accent,-chord*.69);
      for(const t of [.28,.8]) T.add(trim,box(.07*chord,.7*chord,.16*chord),side*(x0+t*span),y0+t*lift-.345*chord,z0-t*sweep);
    }else if(shape==='line'||shape==='jet'||shape==='cargo'){
      const w=chord*.56;
      T.add(body,box(w,.52*w,.105),x,tip+.24*w,z);
      T.add(accent,box(w,.08*w,.11),x,tip+.54*w,z);
      if(!line)for(const t of shape==='cargo'?[.37,.77]:[.54]){
        const px=side*(x0+span*t);
        T.add(trim,cylZ(.19*chord,.23*chord,chord,8),px,y0+lift*t-.24*chord,z0-sweep*t);
        T.add(accent,cylZ(.14*chord,.14*chord,.06,8),px,y0+lift*t-.24*chord,z0-sweep*t-chord*.5);
      }
    }
    T.add(side===1?MAT.tail:MAT.lamp,box(.06,.07,.105),x,tip,z+.2*chord);
    A.wing={x:Math.abs(x),y:tip,z};
  }
  if(P.swim){
    const z=-A.len*.5-.14, k=bike?.65:bus?1.6:1;
    for(const side of (bus?[-1,1]:[0])){
      const x=side*.73;
      // Tie the outboard to a rear transom even on the long horse-drawn rigs.
      const reach=A.cart?1.32:bike?.47:.57;
      T.add(trim,box(.12*k,.12*k,reach),x,.13+.39*k,z+reach*.5);
      T.add(trim,box(.16*k,.43*k,.15*k),x,.13+.22*k,z);
      T.add(body,box(.3*k,.26*k,.34*k),x,.13+.5*k,z);
      T.add(accent,box(.31*k,.068*k,.35*k),x,.13+.55*k,z);
      T.add(MAT.chrome,box(.31*k,.048*k,.04),x,.16,z-.1*k,0,0,.52);
    }
  }
}

// Street bodies use instanced paint rather than the garage palette. Bake
// the fitted accessories into one vertex-colour batch on takeover only.
const streetKitMat = new THREE.MeshLambertMaterial({vertexColors:true});
export function fitStreetKit(root,data,type,parts) {
  if(!parts.fly && !parts.swim)return null;
  const model=data.model, bike=['vespa','scooterone','motorino'].includes(type), bus=type==='autobus';
  const cart=/^carr/.test(model), van=/van/.test(model), ape=/^ape/.test(model);
  const half=(data.width || (bike?.6:bus?2.52:ape?1.45:1.8))*.5;
  const A={type,cart,design:streetDesigns[model],kind:bike?'bike':ape?'lapa':'car',busCab:bus,line:data.line,
    len:data.length || (bike?1.85:bus?11.8:ape?3.2:4),flank:{x:half,y:.6,z:-.6},
    wingAt:bus?{x:half-.04,y:2.62,z:.75}:cart||van?{x:half-.05,y:1.55,z:-.85}:null,
    floatR:bus?.33:cart?.22:0};
  const K=new Kit().group('kit',[0,0,0]);
  const body={color:data.color || new THREE.Color('#f4e2ad')};
  const trim=colMat(bus?(model==='teamBus'?'#17141c':'#1b2f96'):'#282933');
  addTravelKit(K.on('kit'),{body,trim},parts,A);
  const pieces=[];
  function attach(geo,mat){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.name='street-travel-kit';
    root.add(mesh);
    root.userData.ownedGeometries.push(geo);
  }
  for(const {geom,mat} of Object.values(K.finish()).flat()){
    if(mat.map){attach(geom,mat);continue}
    const colors=new Float32Array(geom.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)mat.color.toArray(colors,i);
    geom.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geom.deleteAttribute('uv');
    pieces.push(geom);
  }
  attach(mergeGeometries(pieces,false),streetKitMat);
  for(const g of pieces)g.dispose();
  return {A,tilt:root,tpl:{spec:{tiltPivot:[0,0,0]}}};
}
export const NEON = Object.fromEntries([['rosa', '#ff2f9e'], ['ciano', '#18e6ff'], ['verde', '#37ff6a'], ['viola', '#9b4dff'], ['ambra', '#ffb020'], ['arcobaleno', '#18e6ff']]);

// ===================================================================================================================
// TEMPLATES AND RIGS
// ===================================================================================================================
const GEO_PARTS = ['spoiler', 'neon', 'chrome', 'rims', 'stickers', 'exhaust', 'sub', 'stance', 'roof', 'load', 'box', 'screen', 'swim', 'fly', 'line'];   // the parts that change geometry (not the horn)
const tplKey = l => l.type + '|' + GEO_PARTS.map(k => l.parts[k] || '').join(',');
const tplCache = new Map();
// The plain materials of a template (vehicle-art.js plainMat) become, in each group, at most two geometries (casts a shadow, does not) whose vertices carry the
// slot of their material in aPal; pal lists the materials by slot. The geometry is shared by every instance, which gives each its own palette (instantiate).
function packPlain(groups, K, type) {
  const pal = [], W = SURF_PAL ? 4 : 1, plain = [];   // plain: what goes to the palette material, before it is merged
  for (const name in groups) for (const b of groups[name]) {
    if (!plainMat(b.mat)) continue;
    let i = pal.indexOf(b.mat); if (i < 0) i = pal.push(b.mat) - 1;
    b.geom.deleteAttribute('uv');
    const a = new Float32Array(b.geom.attributes.position.count * W); for (let k = 0; k < a.length; k += W) a[k] = i;
    b.geom.setAttribute('aPal', new THREE.BufferAttribute(a, W));
    plain.push({ name, b, a });
  }
  if (SURFACE[type]) surfacePlain(groups, K, plain, SURFACE[type], paintedSet(type));
  for (const name in groups) {
    const keep = [], by = [[], []];
    for (const b of groups[name]) { if (b.geom.attributes.aPal) by[b.shadow ? 0 : 1].push(b.geom); else keep.push(b); }
    for (const k of [0, 1]) {
      const gs = by[k]; if (!gs.length) continue;
      const geom = gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
      for (const g of gs) if (g !== geom) g.dispose();
      keep.push({ mat: null, geom, shadow: k === 0, pal: true });
    }
    groups[name] = keep;
  }
  return pal;
}
// The surface bake of a player vehicle (src/vehicles/surface.js), once per template: darkening (occlusion, the paint's tone from roof to sill), clear coat and wear into
// aPal.yzw of the plain geometries. Everything opaque shades; what spins (the wheels) is not shaded by the body, it gets its tones round the axle: the tyre's sidewall
// a shade lighter than the tread and the wheel dished to a darker middle, both through the fan of a drum's flat side, so no triangle is added.
function surfacePlain(groups, K, plain, o, set) {
  const painted = new Map(); for (const k in set) painted.set(set[k], o.coat?.[k] ?? PAINT_MIRROR);   // the painted materials, and how much of a mirror each is
  const spins = n => /^w\d+[sx]/.test(n), frame = (geom, org) => { const p = geom.attributes.position.array.slice(); for (let i = 0; i < p.length; i += 3) { p[i] += org[0]; p[i + 1] += org[1]; p[i + 2] += org[2]; } return p; };
  const body = plain.filter(q => !spins(q.name)), occluders = [];
  for (const name in groups) for (const b of groups[name]) if (!b.mat.transparent && b.mat !== MAT.sticker && !body.some(q => q.b === b)) occluders.push(frame(b.geom, K.g[name].o));
  let n = 0; for (const q of body) n += q.b.geom.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), mats = new Array(n); n = 0;
  for (const q of body) { pos.set(frame(q.b.geom, K.g[q.name].o), n * 3); nor.set(q.b.geom.attributes.normal.array, n * 3); const c = q.b.geom.attributes.position.count; mats.fill(q.b.mat, n, n + c); q.at = n; n += c; }
  const { dark, wear } = bakeShade(pos, nor, o, { paint: i => painted.get(mats[i]) > 0, clean: i => mats[i] === MAT.lamp || mats[i] === MAT.tail, bright: i => mats[i] === MAT.chrome, occluders });
  for (const q of body) { const coat = painted.has(q.b.mat) ? painted.get(q.b.mat) : coatOf(q.b.mat); for (let i = 0, c = q.a.length / 4; i < c; i++) { q.a[i * 4 + 1] = dark[q.at + i]; q.a[i * 4 + 2] = coat; q.a[i * 4 + 3] = wear[q.at + i]; } }
  for (const q of plain) if (spins(q.name)) {
    const P = q.b.geom.attributes.position.array, N = q.b.geom.attributes.normal.array, tyre = q.b.mat === MAT.tyre, coat = painted.has(q.b.mat) ? painted.get(q.b.mat) : coatOf(q.b.mat);
    for (let i = 0, c = q.a.length / 4; i < c; i++) {
      q.a[i * 4 + 2] = coat;
      if (Math.abs(N[i * 3]) > 0.6 && Math.hypot(P[i * 3 + 1], P[i * 3 + 2]) < 0.01) q.a[i * 4 + 1] = tyre ? -16 : 0.4;
    }
  }
}
function template(look,local=false) {
  const operable=local && ['calessino','cassone','lapa50'].includes(look.type);
  const key = tplKey(look)+(operable?'|cab':''); let t = tplCache.get(key);
  if (t) { tplCache.delete(key); tplCache.set(key, t); return t; }   // most recently used last
  const K = new Kit(), A = {}, M = paintedSet(look.type);
  K.operable=operable;
  BUILD[look.type](K, M, look.parts, A);
  A.type = look.type;
  addParts(K, M, look.parts, A);
  const groups = K.finish(), pal = packPlain(groups, K, look.type);
  t = { key, type: look.type, A, groups, openCab: operable && batchCab(groups), pal, bodyMat: M.body, wheels: K.wheels, anims: K.anims, spec: { wheelsIn: 'lean', leanMode: 'tip', len: A.len, ...K.spec }, users: 0, tris: 0 };
  for (const name in t.groups) for (const b of t.groups[name]) t.tris += b.geom.attributes.position.count / 3;
  tplCache.set(key, t);
  if (tplCache.size > 14) for (const [k, o] of tplCache) { if (tplCache.size <= 12) break; if (o.users <= 0 && o !== t) { for (const n in o.groups) for (const b of o.groups[n]) b.geom.dispose(); if(o.openCab) for(const b of o.openCab.spare)b.geom.dispose(); tplCache.delete(k); } }
  return t;
}
export const geoKey = l => tplKey(cleanLook(l));
export const templateStats = look => { const t = template(cleanLook(look)); return { tris: Math.round(t.tris), meshes: Object.values(t.groups).reduce((s, g) => s + g.length, 0) }; };

const _glowGeo = plane(1, 1).clone().rotateX(-PI / 2);
const cl01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
// local: true uses the shared painted materials (recoloured in place by the owner); false gives a private livery copy.
function instantiate(tpl, livery, local) {
  tpl.users++;
  const map = local ? null : clonedSet(tpl.type, livery), mat = m => (map && map.get(m)) || m;
  const sp = tpl.spec, tp = sp.tiltPivot, A = tpl.A;
  const root = new VehicleRoot(A.len), lean = new THREE.Group(), tilt = new THREE.Group(), meshes = [];
  root.userData.honestLight = true;   // src/environment/daynight.js leaves vehicles out of its night wash
  root.add(lean); lean.add(tilt); tilt.position.set(tp[0], tp[1] - (A.drop || 0), tp[2]);   // A.drop: lowered or lifted suspension
  const P = tpl.pal.length ? makePalette(tpl.pal.map(mat)) : null, paint = P && paintMaterial(P);   // one material for the plain surfaces
  const fill = (parent, list) => { if (!list) return; for (const b of list) { const m = new THREE.Mesh(b.geom, b.pal ? paint : mat(b.mat)); m.castShadow = b.shadow; if (b.pal && !b.shadow) m.renderOrder = -1; parent.add(m); meshes.push(m); root.track(m); } };
  const Pm = { tilt }, stripObjs = [];
  let closed;
  const driver = Pm.driver = new THREE.Group(); tilt.add(driver);
  const bar = Pm.bar = new THREE.Group(); bar.position.set(sp.barPos[0] - tp[0], sp.barPos[1] - tp[1], sp.barPos[2] - tp[2]); tilt.add(bar);
  let needle;
  if (sp.dial) {
    const pivot = new THREE.Group();
    pivot.position.set(sp.dial[0], sp.dial[1]-tp[1], sp.dial[2]);
    pivot.rotation.x = .34;
    tilt.add(pivot);
    needle = Pm.needle = new THREE.Group();
    pivot.add(needle);
  }
  let sub = null, cone = null;
  if (tpl.groups.sub) { const B = A.sub; sub = Pm.sub = new THREE.Group(); sub.position.set(B.x - tp[0], B.y - tp[1], B.z - tp[2]); tilt.add(sub);
    cone = Pm.cone = new THREE.Group(); cone.position.set(B.x - tp[0], B.y - tp[1], B.z - B.d / 2 - tp[2]); tilt.add(cone); stripObjs.push(sub, cone); }
  const wheels = tpl.wheels.map((w, i) => {
    const pivot = Pm['w' + i] = new THREE.Group(), spin = Pm['w' + i + 's'] = new THREE.Group(), spinner = Pm['w' + i + 'x'] = new THREE.Group();
    if (sp.wheelsIn === 'tilt') { pivot.position.set(w.x - tp[0], w.y - tp[1], w.z - tp[2]); tilt.add(pivot); } else { pivot.position.set(w.x, w.y, w.z); lean.add(pivot); }
    pivot.add(spin); pivot.add(spinner);
    return { pivot, spin, spinner, front: w.front, r: w.r };
  });
  // animated limbs (the horse)
  const anims = (tpl.anims || []).map(a => { const g = Pm['a:' + a.name] = new THREE.Group(); g.position.set(a.origin[0] - tp[0], a.origin[1] - tp[1], a.origin[2] - tp[2]); tilt.add(g); return { g, oy: g.position.y, ...a }; });
  for (const name in tpl.groups) {
    const i = name.indexOf('#'), base = i < 0 ? name : name.slice(0, i), parent = Pm[base]; if (!parent) continue;
    if (i < 0) fill(parent, tpl.groups[name]);
    else { // meshes the ZEN strips off
      const sg = new THREE.Group(); parent.add(sg); stripObjs.push(sg);
      const list=tpl.groups[name];
      if(tpl.openCab && name==='tilt#1'){
        closed=new THREE.Group(); sg.add(closed);
        fill(sg,list.slice(0,-tpl.openCab.count));
        fill(closed,list.slice(-tpl.openCab.count));
      }else fill(sg,list);
    }
  }
  if (vehicleLOD) attachShell(root, tpl, mat(tpl.bodyMat));
  // underglow decal on the road: a soft additive quad that does not lean with the body (one extra draw call, no lights)
  let glow = null;
  const neonId = tpl.key.split('|')[1].split(',')[GEO_PARTS.indexOf('neon')];
  if (neonId && A.glow) {
    const g = A.glow;
    glow = new THREE.Mesh(_glowGeo, neonMats(neonId, NEON[neonId] || '#ff2f9e').glow);
    glow.scale.set(g.w, 1, g.l); glow.position.set(0, 0.06, g.z); glow.renderOrder = 2; glow.frustumCulled = false; root.add(glow); stripObjs.push(glow);
  }
  const tipMax = A.tipMax, steerK = A.steerMax / 0.62, track = A.track, bank = sp.leanMode === 'bank';
  const rig = {
    root, lean, tilt, bar, wheels, meshes, driver, sub, cone, glow, A, PIV: tp[1], tipMax, kind: A.kind, type: tpl.type, livery, tpl, stripped: false,
    // pose({ pitch, roll, lean (-1..1, sign = side), steer (rad), spin (rad), t (seconds, for spinners), speed (m/s, for the horse's gait), lockRear })
    pose(p) {
      tilt.rotation.set(p.pitch || 0, 0, p.roll || 0);
      const l = p.lean || 0;
      if (bank) { lean.rotation.z = -l * tipMax; lean.position.set(0, 0, 0); }
      else if (tipMax) { const th = l * tipMax, px = -track * Math.sign(l); lean.rotation.z = th; lean.position.set(px * (1 - Math.cos(th)), -px * Math.sin(th), 0); }
      if (needle) needle.rotation.z = (cl01(Math.abs(p.speed || 0)*3.6/120)-.5)*4.5;
      const st = (p.steer || 0) * steerK;
      for (const w of wheels) { if (w.front) w.pivot.rotation.y = st; if (!(p.lockRear && !w.front)) w.spin.rotation.x = p.spin || 0; w.spinner.rotation.x = (p.spin || 0) * 0.45 + (p.t || 0) * 2.4; }
      bar.rotation.y = st * A.barK * (bank ? 1.3 : 1);
      if (anims.length) {
        const gp = (p.spin || 0) * 0.4, sa = p.speed == null ? 1 : cl01(p.speed / 4), tt = p.t || 0;
        for (const a of anims) {
          const k = Math.max(sa, a.idle || 0), ph = gp * (a.freq || 1) + (a.phase || 0);
          if (a.axis) a.g.rotation[a.axis] = (a.bias || 0) + (a.amp || 0) * k * Math.sin(ph) + (a.idle ? 0.04 * Math.sin(tt * 2.1) : 0);
          if (a.steerY) a.g.rotation.y = st * a.steerY;
          if (a.bob) a.g.position.y = a.oy + a.bob * sa * Math.abs(Math.sin(gp)) + 0.012 * Math.sin(tt * 2.4);
        }
      }
    },
    // the ZEN gag: hide everything but the frame, the wheels and the driver (the meshes tagged with a strip stage)
    setStripped(b) { root.stripped = rig.stripped = !!b; for (const o of stripObjs) o.visible = !b; },
    dispose() { root.shell?.material.dispose(); tpl.users--; if (P) { dropPalette(P); paint.dispose(); } if (root.parent) root.parent.remove(root); },
  };
  if(closed)rig.cab=mountCab(rig,closed,paint);
  return rig;
}

// Public: a model of any vehicle for any look: { type, livery, parts: { spoiler: 'gt', neon: 'rosa', ... } }. The caller poses it with rig.pose().
export function buildVehicleModel(look, own = false, operable = false) { const l = cleanLook(look); const rig = instantiate(template(l,operable), l.livery, false); driver.dress(rig, own); return rig; }   // every rig has a driver sprite (src/garage/driver.js): own = the player's (a saved one, or the default), otherwise always the default
// The local car's rig: painted with the shared materials (recolour them with repaint()), so a livery change does not rebuild anything.
export function buildLocalRig(look) { const l = cleanLook(look); paintSet(l.type, paintedSet(l.type), l.livery); const rig = instantiate(template(l,true), l.livery, true); driver.dress(rig, true); return rig; }
export function repaint(type, livery) { return paintSet(type, paintedSet(type), livery); }
export { tickShared } from './vehicle-art.js';
