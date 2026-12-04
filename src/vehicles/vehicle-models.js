// The seven vehicles and the tamarro parts, as merged-geometry templates. Owned by the driving work.
//   buildVehicleModel({ type, livery, parts }) -> a rig for one vehicle (used for the local car and for remote players, src/online/online.js)
// A rig is { root, lean, tilt, bar, wheels, meshes, ... , pose(p), dispose() }, see instantiate() at the bottom.
// Everything is built from boxes, cylinders and spheres in car-frame coordinates (origin on the ground under the middle of the
// vehicle, +z forward, +x left, y up) by src/vehicles/vehicle-kit.js, one merged mesh per material per group. A few thousand triangles each.
import * as THREE from 'three';
import { Kit, box, cyl, cylX, cylZ, bikeTyre, sph, tor, plane, prism, PI } from './vehicle-kit.js';
import { MAT, colMat, paintedSet, paintSet, acquirePaintedSet, releasePaintedSet, neonMats, stkUV, plainMat, makePalette, dropPalette, paintMaterial } from './vehicle-art.js';
import customization from '../../assets/vehicles/customization.json' with { type: 'json' };
import wheelProfiles from '../../assets/vehicles/wheels.json' with { type: 'json' };
import { accessoryProfiles, cleanLook, partById } from './garage.js';
import { accessoryArithmetic } from '../../assets/traffic/garage-schema.js';
import { driver } from './driver.js';
import { entries } from '../engine/assets/compiled-garage.js';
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

// Recipes contain numbers, named mount dimensions and arithmetic over them.
function accessoryValue(value, dimensions) {
  if (typeof value === 'string') {
    if (!Object.hasOwn(dimensions, value)) throw new RangeError('Unknown vehicle accessory dimension: ' + value);
    return dimensions[value];
  }
  if (!Array.isArray(value)) return value;
  const [operator, left, right] = value;
  return accessoryArithmetic[operator](accessoryValue(left, dimensions), accessoryValue(right, dimensions));
}

function emitAccessory(K, components, dimensions, mounts, paint) {
  const values = (fields, scope = dimensions) => fields.map(value => accessoryValue(value, scope));
  for (const piece of components) {
    if (piece.assembly) {
      for (const instance of piece.instances) {
        const offsets = Object.fromEntries(Object.entries(instance).map(([field, value]) => [field, accessoryValue(value, dimensions)]));
        emitAccessory(K, accessoryProfiles.assemblies[piece.assembly], { ...dimensions, ...offsets }, mounts, paint);
      }
    } else if (piece.repeat) {
      const [[field, steps]] = Object.entries(piece.repeat);
      for (const step of steps) emitAccessory(K, piece.components, { ...dimensions, [field]: step }, mounts, paint);
    } else {
      const target = mounts[piece.mount ?? 'tilt'];
      if (piece.kind === 'decal') {
        const attachment = dimensions.attachments?.[piece.attachment];
        if (piece.attachment && !attachment) continue;
        const local = attachment ? { ...dimensions, ...attachment } : dimensions;
        decalFlip(target, piece.decal, ...values(piece.transform, local), ...values(piece.size, local), piece.face, piece.flip);
      } else {
        const material = piece.material === 'trim-or-dark' ? (paint.trim ? 'paint:trim' : 'stock:dark')
          : piece.material === 'exhaust-shell' ? dimensions.shell : piece.material;
        if (piece.points) {
          const [start, end, ...tube] = piece.points;
          addRigPiece(K, target, { kind: piece.kind, material, points: [values(start), values(end), ...values(tube)] }, paint);
        } else {
          const [shape, ...size] = piece.geometry;
          addRigPiece(K, target, { kind: 'mesh', material, geometry: [shape, ...values(size)], transform: values(piece.transform) }, paint);
        }
      }
    }
  }
}

const portableParts = ['roof', 'load', 'box', 'screen', 'sub'];
function addAccessory(K, tilt, paint, part, option, anchors) {
  const recipe = accessoryProfiles.parts[part][option];
  const anchor = recipe && anchors[recipe.anchor];
  if (!anchor) return;
  const mounts = { tilt };
  if (recipe.anchor === 'exh') {
    const exhaustScale = anchors.kind === 'car' ? 1.15 : anchors.kind === 'bike' ? 0.85 : 0.9;
    const exhaustOffset = anchors.kind === 'car' ? 0.06 : 0;
    for (let i = 0; i < recipe.count; i++) {
      const [x, y, z] = anchor[i];
      emitAccessory(K, recipe.components, { x, y, z, exhaustScale, exhaustOffset, shell: recipe.shell }, mounts, paint);
    }
    return;
  }
  const dimensions = recipe.anchor === 'flank'
    ? { ...anchor, attachments: anchors, flankH: anchor.h, flankL: anchor.l }
    : { ...anchor };
  if (recipe.anchor === 'roof') dimensions.aerialX = anchor.x != null ? anchor.x : (anchor.w || 1) * 0.42;
  if (recipe.anchor === 'rack') {
    dimensions.rackScale = Math.min(1, anchor.w / 1.1);
    dimensions.crateSpacing = Math.min(0.26, anchor.l * 0.22);
    dimensions.mattressLength = Math.min(anchor.l, 1.2);
  }
  if (recipe.anchor === 'screen') mounts.bar = K.on('bar');
  if (recipe.anchor === 'sub') {
    const { x, y, z, w, h, d } = anchor;
    dimensions.coneZ = z - d / 2;
    dimensions.coneRadius = Math.min(w, h) * 0.38;
    K.group('sub', [x, y, z]); K.group('cone', [x, y, dimensions.coneZ]);
    mounts.sub = K.on('sub'); mounts.cone = K.on('cone');
  }
  emitAccessory(K, recipe.components, dimensions, mounts, paint);
}

function addParts(K, M, P, A) {
  const T = K.on('tilt');
  K.stage = 1;   // tuning parts vanish when the ZEN strips the vehicle
  // --- suspension: the body sits lower or higher on its wheels (applied to the tilt group when the rig is built, see instantiate) ---
  A.drop = customization.stance[A.kind]?.[P.stance] ?? 0;
  if (P.spoiler) addAccessory(K, T, M, 'spoiler', P.spoiler, A);
  // --- underglow neon: self-lit tubes under the body (the ground glow is added when the rig is instantiated) ---
  if (P.neon) {
    const N = A.neon, tube = neonMats(P.neon, (NEON[P.neon] || '#ff2f9e')).tube, mid = (N.z0 + N.z1) / 2, len = N.z1 - N.z0;
    for (const sx of [-1, 1]) T.add(tube, box(0.045, 0.045, len), sx * N.x, N.y, mid);
    if (!N.bike) { T.add(tube, box(N.x * 2, 0.045, 0.045), 0, N.y, N.z0); T.add(tube, box(N.x * 2, 0.045, 0.045), 0, N.y, N.z1); }
  }
  // --- chrome / gold / black / pink trim ---
  if (P.chrome && A.chrome) A.chrome(T, { cromo: MAT.chrome, oro: MAT.gold, nero: MAT.black, rosa: PINKM }[P.chrome] || MAT.chrome);
  if (P.exhaust) addAccessory(K, T, M, 'exhaust', P.exhaust, A);
  if (P.stickers) addAccessory(K, T, M, 'stickers', P.stickers, A);
  for (const part of portableParts) if (P[part]) addAccessory(K, T, M, part, P[part], A);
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
function buildTemplate(look, key, definition) {
  const K = new Kit(), A = {}, M = paintedSet(look.type);
  assembleRig(K, M, look.parts, A, definition);
  addParts(K, M, look.parts, A);
  A.type = look.type;
  const pal = [], groups = K.finish(plainMat, pal);
  const t = { key, type: look.type, A, groups, pal, wheels: K.wheels, anims: K.anims, spec: { wheelsIn: 'lean', leanMode: 'tip', len: A.len, ...K.spec }, users: 0 };
  return t;
}

function disposeTemplate(template) {
  for (const layer of Object.values(template.groups)) for (const { geom } of layer) geom.dispose();
}

function trimTemplateCache(pending) {
  if (tplCache.size <= 14) return;
  for (const [key, template] of tplCache) {
    if (tplCache.size <= 12) break;
    if (template.users || template === pending) continue;
    tplCache.delete(key);
    disposeTemplate(template);
  }
}

function template(look) {
  const key = tplKey(look); let t = tplCache.get(key);
  if (t) { tplCache.delete(key); tplCache.set(key, t); return t; }   // most recently used last
  const definition = rigDefinitions.get(look.type);
  if (!definition) throw new Error('Missing compiled player vehicle rig: ' + look.type);
  t = buildTemplate(look, key, definition);
  tplCache.set(key, t);
  trimTemplateCache(t);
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
      if (tpl.users === 0 && tplCache.get(tpl.key) === tpl) trimTemplateCache();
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
