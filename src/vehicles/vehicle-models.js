// The seven vehicles and the tamarro parts, as merged-geometry templates. Owned by the driving work.
//   buildVehicleModel({ type, livery, parts }) -> a rig for one vehicle (used for the local car and for remote players, src/online/online.js)
// A rig is { root, lean, tilt, bar, wheels, meshes, ... , pose(p), dispose() }, see instantiate() at the bottom.
// Everything is built from boxes, cylinders and spheres in car-frame coordinates (origin on the ground under the middle of the
// vehicle, +z forward, +x left, y up) by src/vehicles/vehicle-kit.js, one merged mesh per material per group. A few thousand triangles each.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, box, cyl, cylX, cylZ, bikeTyre, sph, tor, plane, hexa, prism, PI, TAU } from './vehicle-kit.js';
import { MAT, colMat, paintedSet, paintSet, acquirePaintedSet, releasePaintedSet, neonMats, stkUV, plainMat, makePalette, dropPalette, paintMaterial } from './vehicle-art.js';
import customization from '../../assets/vehicles/customization.json' with { type: 'json' };
import wheelProfiles from '../../assets/vehicles/wheels.json' with { type: 'json' };
import { cleanLook, partById } from './garage.js';
import { driver } from './driver.js';
import { entries } from '../engine/assets/compiled.js';
import { validatePlayerVehicleRig, PLAYER_VEHICLE_RIG, PLAYER_VEHICLE_ASSEMBLY } from './vehicle-rig-data.js';
import { attachLicensePlatePair, generatePlateText } from './plate-generator.js';

// ---------- shared assemblies ----------
// One wheel: tyre + rim, in the wheel's own frame (the axle is the origin). style: 'lapa' whitewall, 'bike' alloy, 'car' flashy.
function addWheel(K, W, style, rimOpt, M) {
  const { r, w, s: spin, x: spinner } = W;
  const { stock, tyreSegments, rimRadius } = wheelProfiles.styles[style];
  const material = key => key === 'pink' ? PINKM : key === 'trim' ? M.trim : MAT[key];
  const rim = (group, { radius, extraWidth, segments, material: key }) =>
    group.add(material(key), cylX(r * radius, r * radius, w + extraWidth, segments));
  const spokes = (group, { count, length, width, extraWidth, material: key }, offset = 0) => {
    for (let k = 0; k < count; k++) group.add(material(key), box(extraWidth, r * width, r * length), offset, 0, 0, k * PI / count);
  };
  if (!tyreSegments) {
    for (const [radius, tube, radialSegments, segments, key] of stock.rings)
      spin.add(material(key), tor(r * radius, r * tube, radialSegments, segments).clone().rotateY(PI / 2));
    spokes(spin, { ...stock.spokes, extraWidth: w * stock.spokes.widthScale });
    rim(spin, stock.hub);
    return;
  }
  spin.add(MAT.tyre, style === 'bike' ? bikeTyre(r, w, tyreSegments) : cylX(r, r, w, tyreSegments));
  const finish = wheelProfiles.finishes[rimOpt];
  if (finish) {
    const { dish, hub, spokes: tunedSpokes, stripe } = wheelProfiles.tuned;
    K.stage = 1;
    rim(spin, { ...dish, radius: rimRadius, material: finish.dish });
    rim(spin, { ...hub, material: finish.hub });
    spokes(spin, { ...tunedSpokes, material: finish.hub, extraWidth: w + tunedSpokes.extraWidth });
    if (finish.stripe) spin.add(colMat(...stripe.color), tor(r * stripe.radius, r * stripe.tube, ...stripe.segments).clone().rotateY(PI / 2), 0, 0, 0);
    K.stage = null;
  } else {
    for (const piece of stock) {
      if (piece.count) spokes(spin, { ...piece, extraWidth: w + piece.extraWidth });
      else if (piece.box) spin.add(material(piece.material), box(w + piece.extraWidth, piece.height, r * piece.length));
      else rim(spin, piece);
    }
  }
  if (finish?.spinner) {
    K.stage = 1;
    const { blades, hub } = wheelProfiles.spinner;
    const sides = Math.abs(W.cx) < 0.02 ? [-1, 1] : [Math.sign(W.cx)];
    for (const side of sides) spokes(spinner, blades, side * (w / 2 + blades.offset));
    for (const side of sides) spinner.add(material(hub.material), cylX(r * hub.radius, r * hub.radius, hub.width, hub.segments), side * (w / 2 + hub.offset), 0, 0);
    K.stage = null;
  }
}

const primitiveBuilders = { box, cylinder: cyl, 'cylinder-x': cylX, 'cylinder-z': cylZ, sphere: sph, torus: tor, prism, canopy };

function canopy(width, height, depth, widthSegments, heightSegments, depthSegments, slope, crown, foldAt, foldSlope) {
  const geo = new THREE.BoxGeometry(width, height, depth, widthSegments, heightSegments, depthSegments);
  const position = geo.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    position.setY(i, position.getY(i) + z * slope - x * x * crown - (z > foldAt ? (z - foldAt) * foldSlope : 0));
  }
  geo.computeVertexNormals();
  return geo;
}

const rigDefinitions = new Map(), assemblies = new Map();
for (const { definition } of entries) {
  if (definition.generator === PLAYER_VEHICLE_RIG) rigDefinitions.set(definition.vehicle, definition);
  else if (definition.generator === PLAYER_VEHICLE_ASSEMBLY) assemblies.set(definition.id, definition);
}

function pieceMaterial(reference, paint, upgrade) {
  if (typeof reference !== 'string') {
    if (reference.paint) return paint[reference.paint.find(key => paint[key])];
    return colMat(...reference.color);
  }
  if (reference === 'upgrade') return upgrade;
  if (reference.startsWith('paint:')) return paint[reference.slice(6)];
  return MAT[reference.slice(6)];
}

function addRigPiece(K, group, piece, paint, upgrade, tailZ) {
  const previous = K.stage;
  if (piece.stripStage !== undefined) K.stage = piece.stripStage;
  const material = Array.isArray(piece.material) ? piece.material.map(value => pieceMaterial(value, paint, upgrade)) :
    pieceMaterial(piece.material, paint, upgrade);
  if (piece.kind === 'mesh') {
    const [shape, ...args] = piece.geometry;
    let geometry = primitiveBuilders[shape](...args);
    if (piece.rotateGeometryY !== undefined) geometry = geometry.clone().rotateY(piece.rotateGeometryY);
    let transform = piece.transform ?? [];
    if (piece.tailOffset !== undefined) {
      transform = transform.slice();
      transform[2] = piece.tailOffset === 0 ? tailZ : tailZ + piece.tailOffset;
    }
    group.add(material, geometry, ...transform);
  } else group[piece.kind](material, ...piece.points);
  K.stage = previous;
}

function assembleRig(K, M, P, A, definition) {
  const { scale, mounts, anchors, components, chrome } = definition;
  K.s = scale;
  Object.assign(K.spec, mounts);
  K.group('tilt', mounts.tiltPivot).group('bar', mounts.barPos);
  const targets = new Map(), wheels = [];
  const bindWheel = wheel => {
    wheels.push(wheel);
    targets.set('w' + wheel.i, wheel.p);
    targets.set('w' + wheel.i + 's', wheel.s);
    targets.set('w' + wheel.i + 'x', wheel.x);
  };
  const assemble = (pieces, tailZ) => {
    for (const piece of pieces) {
      switch (piece.kind) {
        case 'assembly': {
          const shared = assemblies.get(piece.ref);
          if (!shared) throw new Error('Missing compiled vehicle assembly: ' + piece.ref);
          assemble(shared.components, piece.tailZ);
          break;
        }
        case 'wheel': {
          const [x, y, z] = piece.position;
          bindWheel(K.wheel(x, y, z, piece.radius, piece.width, piece.steers));
          break;
        }
        case 'wheel-model':
          addWheel(K, wheels[piece.mount], piece.style, piece.style === 'cart' ? '' : P.rims, M);
          break;
        case 'joint':
          targets.set('a:' + piece.name, K.anim(piece.name, piece.origin, piece.motion));
          break;
        default: {
          const mounted = targets.get(piece.mount);
          const group = piece.frame ? (mounted ? mounted.child(...piece.frame) : K.on(piece.mount, ...piece.frame)) :
            mounted ?? K.on(piece.mount);
          addRigPiece(K, group, piece, M, undefined, tailZ);
        }
      }
    }
  };
  assemble(components);
  Object.assign(A, anchors);
  if (chrome) A.chrome = (target, material) => {
    for (const piece of chrome) {
      const group = piece.frame ? target.child(...piece.frame) : target;
      addRigPiece(K, group, piece, M, material);
    }
  };
}

// ===================================================================================================================
// PARTS
// ===================================================================================================================
const PINKM = colMat('#f27aa8', 0.45, 0.1);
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
  A.drop = customization.stance[A.kind]?.[P.stance] ?? 0;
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
  const F = A.flank;
  if (P.stickers && F) {
    const sides = (key, y, z, w, h, flip = false) => {
      D(key, F.x, y, z, w, h, 'x+'); D(key, -F.x, y, z, w, h, 'x-', flip);
    };
    const st = P.stickers;
    if (st === 'palermo') {
      sides('palermo', F.y, F.z, Math.min(F.l, F.h * 5), Math.min(F.l, F.h * 5) / 5.12);
      if (A.back) D('palermo', 0, A.back.y, A.back.z, A.back.w, A.back.w / 5.12, 'z-');
      if (A.top) D('palermo', 0, A.top.y, A.top.z, A.top.l, A.top.l / 5.12, 'y+z');
    } else if (st === 'rosanero' || st === 'scacchi') {
      const key = st === 'scacchi' ? 'chequer' : 'stripe', l = F.l, h = l / 9.3;
      sides(key, F.y - F.h * 0.1, F.z, l, h * 1.3);
      sides(key, F.y + F.h * 0.12, F.z, l, h * 0.8);
      if (A.top) for (const sx of [-0.14, 0.14]) D(key, sx, A.top.y, A.top.z, A.top.l, 0.12, 'y+z');
      if (A.hood) for (const sx of [-0.14, 0.14]) D(key, sx, A.hood.y, A.hood.z, A.hood.l, 0.12, 'y+z');
    } else if (st === 'trinacria') {
      const hh = Math.min(F.h * 1.05, F.l / 1.42), ww = hh * 1.42;
      sides('sun', F.y, F.z, ww, hh);
      if (A.hood) D('sun', 0, A.hood.y, A.hood.z, 0.7, 0.7 / 1.42, 'y+');
      if (A.front) D('sun', 0, A.front.y, A.front.z, A.front.w * 1.42, A.front.h, 'z+');
    } else if (st === 'fiamme') {
      const w = Math.min(F.l * 0.7, 1.3), hh = w * 0.24, z = F.z + F.l * 0.5 - w * 0.5 - 0.02;
      sides('flames', F.y - F.h * 0.1, z, w, hh, true);
    } else if (st === 'numero') {   // a race-number roundel on both flanks, the bonnet and the tail
      const d = Math.min(F.h * 1.35, F.l * 0.55, 0.5);
      sides('numero', F.y, F.z, d, d);
      if (A.hood) D('numero', 0, A.hood.y, A.hood.z, 0.5, 0.5, 'y+');
      if (A.back) D('numero', 0, A.back.y, A.back.z, Math.min(d, A.back.w * 0.5), Math.min(d, A.back.w * 0.5), 'z-');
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
    B.add(MAT.glass, box(SC.w, h, 0.012), 0, y, SC.z, -0.4); B.add(MAT.chrome, box(SC.w + 0.02, 0.015, 0.02), 0, SC.y, SC.z + 0.005);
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
  // --- the two endgame upgrades: orange floats and an outboard (drive on the sea), feathered wings (fly) ---
  if (P.swim && A.flank) addFloats(K, T, A);
  if (P.fly && A.flank) addWings(T, A);
  K.stage = null;
}
// Floats: a pontoon either side of the wheels on two struts, and a little outboard on the tail with its propeller just above the road (src/vehicle-water.js).
function addFloats(K, T, A) {
  const F = A.flank, bike = A.kind === 'bike', car = A.kind === 'car', r = bike ? 0.085 : car ? 0.17 : 0.15, xo = F.x + (bike ? 0.36 : 0.3), L = A.len * (bike ? 0.55 : 0.64), z0 = F.z * 0.45, y = 0.2;
  for (const sx of [-1, 1]) {
    T.add(MAT.orange, cylZ(r, r, L - 2 * r, 12), sx * xo, y, z0);
    for (const e of [-1, 1]) T.add(MAT.orange, sph(r, 10, 8), sx * xo, y, z0 + e * (L / 2 - r), 0, 0, 0, 1, 1, e > 0 ? 1.9 : 1.2);
    T.add(MAT.white, tor(r * 1.02, r * 0.18, 5, 14), sx * xo, y, z0 + L * 0.16, 0, PI / 2, 0);
    for (const e of [-0.28, 0.3]) T.limb(MAT.chrome, [sx * (F.x - 0.04), y + 0.16, z0 + L * e], [sx * xo, y + 0.02, z0 + L * e], 0.022);
  }
  const rear = (A.back ? A.back.z : -A.len / 2) - (bike ? 0.28 : 0.2);
  for (const piece of customization.outboard) addRigPiece(K, T, piece, null, null, rear);
}
// Wings: an angel's pair of five-feather fans on the shoulders, white with rosanero tips (src/vehicle-air.js).
function addWings(T, A) {
  const F = A.flank, bike = A.kind === 'bike', car = A.kind === 'car', y0 = bike ? 1.2 : car ? 1.05 : F.y + 0.8, x0 = bike ? 0.12 : car ? F.x - 0.04 : F.x - 0.02, z0 = bike ? -0.36 : car ? -0.55 : F.z * 0.4, sc = bike ? 0.8 : 1;
  const LEN = customization.featherLengths;
  for (let i = 0; i < LEN.length; i++) {
    const a = 0.95 - i * 0.34, len = LEN[i] * sc;
    for (const sx of [-1, 1]) T.add(i > 2 ? PINKM : MAT.white, box(len, 0.17 * sc, 0.022), sx * (x0 + Math.cos(a) * len / 2), y0 + Math.sin(a) * len / 2, z0 - 0.014 * i, 0, 0, sx * a);
  }
  for (const sx of [-1, 1]) T.add(MAT.dark, box(0.2, 0.16, 0.12), sx * (x0 - 0.02), y0 - 0.02, z0 + 0.04);   // the harness
  A.wing = { x: x0 + Math.cos(0.95 - 2 * 0.34) * LEN[2] * sc, y: y0 + Math.sin(0.95 - 2 * 0.34) * LEN[2] * sc, z: z0 - 0.028 };   // the tip of the longest feather (right wing, mirrored for the left): where src/vehicle-trails.js starts a ribbon
}
const NEON = Object.fromEntries(partById('neon').opts.map(({ id, color }) => [id, id === 'arcobaleno' ? '#18e6ff' : color]));

// ===================================================================================================================
// TEMPLATES AND RIGS
// ===================================================================================================================
const GEO_PARTS = ['spoiler', 'neon', 'chrome', 'rims', 'stickers', 'exhaust', 'sub', 'stance', 'roof', 'load', 'box', 'screen', 'swim', 'fly'];   // the parts that change geometry (not the horn)
const tplKey = l => l.type + '|' + GEO_PARTS.map(k => l.parts[k] || '').join(',');
const tplCache = new Map();
// The plain materials of a template (vehicle-art.js plainMat) become, in each group, at most two geometries (casts a shadow, does not) whose vertices carry the
// slot of their material in aPal; pal lists the materials by slot. The geometry is shared by every instance, which gives each its own palette (instantiate).
function packPlain(groups) {
  const pal = [];
  for (const name in groups) {
    const keep = [], by = [[], []];
    for (const b of groups[name]) {
      if (!plainMat(b.mat)) { keep.push(b); continue; }
      let i = pal.indexOf(b.mat); if (i < 0) i = pal.push(b.mat) - 1;
      b.geom.deleteAttribute('uv');
      b.geom.setAttribute('aPal', new THREE.BufferAttribute(new Float32Array(b.geom.attributes.position.count).fill(i), 1));
      by[b.shadow ? 0 : 1].push(b.geom);
    }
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
function buildTemplate(look, key, definition) {
  const K = new Kit(), A = {}, M = paintedSet(look.type);
  assembleRig(K, M, look.parts, A, definition);
  addParts(K, M, look.parts, A);
  A.type = look.type;
  const groups = K.finish(), pal = packPlain(groups);
  const t = { key, type: look.type, A, groups, pal, wheels: K.wheels, anims: K.anims, spec: { wheelsIn: 'lean', leanMode: 'tip', len: A.len, ...K.spec }, users: 0 };
  return t;
}

function disposeTemplate(template) {
  for (const layer of Object.values(template.groups)) for (const { geom } of layer) geom.dispose();
}

function template(look) {
  const key = tplKey(look); let t = tplCache.get(key);
  if (t) { tplCache.delete(key); tplCache.set(key, t); return t; }   // most recently used last
  const definition = rigDefinitions.get(look.type);
  if (!definition) throw new Error('Missing compiled player vehicle rig: ' + look.type);
  t = buildTemplate(look, key, definition);
  tplCache.set(key, t);
  if (tplCache.size > 14) for (const [k, o] of tplCache) { if (tplCache.size <= 12) break; if (o.users <= 0 && o !== t) { disposeTemplate(o); tplCache.delete(k); } }
  return t;
}
export const geoKey = l => tplKey(cleanLook(l));

const _glowGeo = plane(1, 1).clone().rotateX(-PI / 2);
const cl01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
// local: true uses the shared painted materials (recoloured in place by the owner); false gives a private livery copy.
function instantiate(tpl, livery, local) {
  tpl.users++;
  const paints = local ? null : acquirePaintedSet(tpl.type, livery);
  const mat = m => paints?.materials.get(m) ?? m;
  const sp = tpl.spec, tp = sp.tiltPivot, A = tpl.A;
  const root = new THREE.Group(), lean = new THREE.Group(), tilt = new THREE.Group(), meshes = [];
  root.userData.honestLight = true;   // src/daynight.js leaves vehicles out of its night wash
  root.add(lean); lean.add(tilt); tilt.position.set(tp[0], tp[1] - (A.drop || 0), tp[2]);   // A.drop: lowered or lifted suspension
  const P = tpl.pal.length ? makePalette(tpl.pal.map(mat)) : null, paint = P && paintMaterial(P);   // one material for the plain surfaces
  const fill = (parent, list) => { if (!list) return; for (const b of list) { const m = new THREE.Mesh(b.geom, b.pal ? paint : mat(b.mat)); m.castShadow = b.shadow; if (b.pal && !b.shadow) m.renderOrder = -1; parent.add(m); meshes.push(m); } };
  const Pm = { tilt }, stripObjs = [];
  const plateWidth = A.kind === 'car' ? 0.46 : 0.28, plateHeight = A.kind === 'car' ? 0.12 : 0.075;
  const plates = attachLicensePlatePair(tilt, generatePlateText(`player:${tpl.type}`), {
    width: plateWidth, height: plateHeight,
    front: { x: 0, y: (A.front?.y ?? (A.kind === 'car' ? 0.5 : 0.64)) - tp[1], z: Math.max(A.front?.z ?? 0, (A.len || 2) * 0.5 + 0.012) - tp[2] },
    rear: { x: 0, y: (A.back?.y ?? A.tails?.[0]?.[1] ?? 0.52) - tp[1], z: Math.min(A.back?.z ?? A.tails?.[0]?.[2] ?? 0, -(A.len || 2) * 0.5 - 0.012) - tp[2] },
  });
  const driver = Pm.driver = new THREE.Group(); tilt.add(driver);
  const bar = Pm.bar = new THREE.Group(); bar.position.set(sp.barPos[0] - tp[0], sp.barPos[1] - tp[1], sp.barPos[2] - tp[2]); tilt.add(bar);
  let sub = null, cone = null;
  if (tpl.groups.sub) { const B = A.sub; sub = Pm.sub = new THREE.Group(); sub.position.set(B.x - tp[0], B.y - tp[1], B.z - tp[2]); tilt.add(sub);
    cone = Pm.cone = new THREE.Group(); cone.position.set(B.x - tp[0], B.y - tp[1], B.z - B.d / 2 - tp[2]); tilt.add(cone); stripObjs.push(sub, cone); }
  const wheels = tpl.wheels.map((w, i) => {
    const pivot = Pm['w' + i] = new THREE.Group(), spin = Pm['w' + i + 's'] = new THREE.Group(), spinner = Pm['w' + i + 'x'] = new THREE.Group();
    if (sp.wheelsIn === 'tilt') { pivot.position.set(w.x - tp[0], w.y - tp[1], w.z - tp[2]); tilt.add(pivot); } else { pivot.position.set(w.x, w.y, w.z); lean.add(pivot); }
    pivot.add(spin); pivot.add(spinner);
    return { pivot, spin, spinner, front: w.front, r: w.r, x: w.x, y: w.y, z: w.z };
  });
  const rearWheel = tpl.wheels.filter(w => !w.front).reduce((best, wheel) => !best || wheel.z < best.z ? wheel : best, null);
  const rearContactY = rearWheel?.y ?? A.wheelR ?? 0.3, rearContactZ = rearWheel?.z ?? -(A.AXLE || A.len * 0.3);
  const pivotEuler = new THREE.Euler(), pivotRotation = new THREE.Quaternion();
  const pivotContact = new THREE.Vector3(rearWheel?.x || 0, rearContactY, rearContactZ), pivotCenter = new THREE.Vector3(), pivotWorldContact = new THREE.Vector3(), pivotWorldCenter = new THREE.Vector3();
  // animated limbs (the horse)
  const anims = (tpl.anims || []).map(a => { const g = Pm['a:' + a.name] = new THREE.Group(); g.position.set(a.origin[0] - tp[0], a.origin[1] - tp[1], a.origin[2] - tp[2]); tilt.add(g); return { g, oy: g.position.y, ...a }; });
  for (const name in tpl.groups) {
    const i = name.indexOf('#'), base = i < 0 ? name : name.slice(0, i), parent = Pm[base]; if (!parent) continue;
    if (i < 0) fill(parent, tpl.groups[name]);
    else { const sg = new THREE.Group(); parent.add(sg); fill(sg, tpl.groups[name]); stripObjs.push(sg); }   // meshes the ZEN strips off
  }
  // underglow decal on the road: a soft additive quad that does not lean with the body (one extra draw call, no lights)
  let glow = null;
  const neonId = tpl.key.split('|')[1].split(',')[GEO_PARTS.indexOf('neon')];
  if (neonId && A.glow) {
    const g = A.glow;
    glow = new THREE.Mesh(_glowGeo, neonMats(neonId, NEON[neonId] || '#ff2f9e').glow);
    glow.scale.set(g.w, 1, g.l); glow.position.set(0, 0.06, g.z); glow.renderOrder = 2; glow.frustumCulled = false; root.add(glow); stripObjs.push(glow);
  }
  const tipMax = A.tipMax, steerK = A.steerMax / 0.62, track = A.track, bank = sp.leanMode === 'bank';
  let disposed = false;
  const rig = {
    root, lean, tilt, bar, wheels, meshes, driver, sub, cone, glow, plates, A, PIV: tp[1], tipMax, kind: A.kind, type: tpl.type, livery, tpl, stripped: false,
    // pose({ pitch, roll, lean (-1..1, sign = side), steer (rad), spin (rad), t (seconds, for spinners), speed (m/s, for the horse's gait), lockRear })
    pose(p) {
      const wheelieAngle = A.kind === 'bike' ? Math.max(0, Math.min(0.9, p.wheelieAngle || 0)) : 0;
      tilt.rotation.set((p.pitch || 0) - wheelieAngle, 0, p.roll || 0);
      if (wheelieAngle > 1e-5) {
        pivotEuler.copy(tilt.rotation); pivotRotation.setFromEuler(pivotEuler);
        pivotContact.set(rearWheel?.x || 0, rearContactY, rearContactZ).applyQuaternion(pivotRotation);
        pivotCenter.set(tp[0], tp[1] - (A.drop || 0), tp[2]).applyQuaternion(pivotRotation);
        tilt.position.set((rearWheel?.x || 0) - pivotContact.x + pivotCenter.x,
          rearContactY - pivotContact.y + pivotCenter.y,
          rearContactZ - pivotContact.z + pivotCenter.z);
      } else tilt.position.set(tp[0], tp[1] - (A.drop || 0), tp[2]);
      const wheelieSin = Math.sin(wheelieAngle), wheelieCos = Math.cos(wheelieAngle);
      if (sp.wheelsIn !== 'tilt') for (const wheel of wheels) if (wheel.front) {
        const span = wheel.z - rearContactZ;
        wheel.pivot.position.set(wheel.x, wheel.y + span * wheelieSin, wheel.z + span * (wheelieCos - 1));
      }
      const l = p.lean || 0;
      if (bank) { lean.rotation.z = -l * tipMax; lean.position.set(0, 0, 0); }
      else if (tipMax) { const th = l * tipMax, px = -track * Math.sign(l); lean.rotation.z = th; lean.position.set(px * (1 - Math.cos(th)), -px * Math.sin(th), 0); }
      const st = (p.steer || 0) * steerK;
      for (const w of wheels) { if (w.front) w.pivot.rotation.y = st; if (!(p.lockRear && !w.front)) w.spin.rotation.x = p.spin || 0; w.spinner.rotation.x = (p.spin || 0) * 0.45 + (p.t || 0) * 2.4; }
      bar.rotation[A.kind === 'car' ? 'z' : 'y'] = st * A.barK * (bank ? 1.3 : 1);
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
    setStripped(b) { rig.stripped = !!b; for (const o of stripObjs) o.visible = !b; },
    dispose() {
      if (disposed) return;
      disposed = true;
      plates?.userData.dispose?.();
      tpl.users--;
      if (P) { dropPalette(P); paint.dispose(); }
      if (root.parent) root.parent.remove(root);
      if (paints) releasePaintedSet(paints);
    },
  };
  return rig;
}

// Public: a model of any vehicle for any look: { type, livery, parts: { spoiler: 'gt', neon: 'rosa', ... } }. The caller poses it with rig.pose().
export function buildVehicleModel(look, own = false) { const l = cleanLook(look); const rig = instantiate(template(l), l.livery, false); driver.dress(rig, own); return rig; }   // every rig has a driver sprite (src/driver.js): own = the player's (a saved one, or the default), otherwise always the default
// The local car's rig: painted with the shared materials (recolour them with repaint()), so a livery change does not rebuild anything.
export function buildLocalRig(look) { const l = cleanLook(look); paintSet(l.type, paintedSet(l.type), l.livery); const rig = instantiate(template(l), l.livery, true); driver.dress(rig, true); return rig; }

// Inspector previews own their templates. The normal renderer and pose code are shared.
export function previewPlayerVehicleRig(definition, look = {}) {
  validatePlayerVehicleRig(definition, (field, message) => { throw new Error(field + ': ' + message); });
  const clean = cleanLook({ ...look, type: definition.vehicle, parts: look.parts ?? {} });
  if (clean.type !== definition.vehicle) throw new Error('Unknown player vehicle: ' + definition.vehicle);
  const tpl = buildTemplate(clean, tplKey(clean), definition);
  const rig = instantiate(tpl, clean.livery, false);
  driver.dress(rig);
  rig.root.name = clean.type;
  rig.lean.name = 'Lean';
  rig.tilt.name = 'Tilt';
  rig.bar.name = 'Steering';
  rig.driver.name = 'Driver';
  for (const [index, wheel] of rig.wheels.entries()) {
    wheel.pivot.name = 'Wheel ' + (index + 1);
    wheel.spin.name = 'Wheel spin';
    wheel.spinner.name = 'Independent spinner';
  }
  const dispose = rig.dispose;
  let disposed = false;
  rig.dispose = () => {
    if (disposed) return;
    disposed = true;
    dispose();
    disposeTemplate(tpl);
  };
  return rig;
}

export function repaint(type, livery) { return paintSet(type, paintedSet(type), livery); }
