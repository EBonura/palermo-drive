import { cyclePanel, saddle, finishCycle } from './cycle-panels.js';
// Procedural low-poly builder for two-wheel vehicles (scooters, motorcycles, bicycles, e-scooters).
// Coordinate convention matches Palermo Drive vehicle rigs:
// origin on the ground (y = 0) under the middle of the vehicle, +z forward, +x left, +y up.
import * as THREE from 'three';
import { advanceWheelSpin } from './moving-parts.js';
import { attachLicensePlatePair, generatePlateText } from './plate-generator.js';
import { getWheelieProfile } from './two-wheel-dynamics.js';
import rawTwoWheelers from '../../assets/vehicles/two-wheelers.json' with { type: 'json' };

const PI = Math.PI;
const TAU = PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export const TWO_WHEEL_MODELS = deepFreeze(rawTwoWheelers);

export function listTwoWheelModels(category) {
  const all = Object.values(TWO_WHEEL_MODELS);
  return category ? all.filter(model => model.category === category) : all;
}

export function getTwoWheelModel(id) {
  return TWO_WHEEL_MODELS[id] ?? null;
}

export function getRiderPose(id) {
  const model = getTwoWheelModel(id);
  if (!model) return null;
  return {
    id: model.id,
    category: model.category,
    posture: model.posture,
    riderAnchors: model.riderAnchors,
  };
}

export function getTwoWheelerDrivingProfile(modelId) {
  const model = getTwoWheelModel(modelId);
  if (!model) return null;
  const { maxSpeed, accel, brake, maxLean, maxSteer } = model.movement;
  return {
    maxSpeed,
    accel,
    brake,
    maxLean,
    maxSteer,
    wheelRadius: model.wheelRadius,
    posture: model.posture,
    capabilities: model.capabilities,
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createBuilderContext(model, options) {
  // lite: the traffic's version (src/vehicles/traffic-geometry.js), seen from a car's distance, dozens at once: round parts with fewer sides, tyres with a
  // four-sided section, no rim rings and none of the parts under 4 cm. The Garage's and the player's are built whole.
  const lite = !!options.lite, sides = n => lite ? Math.max(4, Math.min(10, Math.round(n * .7))) : n;
  const geometries = new Set();
  const materials = new Set();

  const trackGeo = geo => {
    geometries.add(geo);
    return geo;
  };

  const trackMat = mat => {
    materials.add(mat);
    return mat;
  };

  const makeMat = (color, props = {}) => trackMat(new THREE.MeshStandardMaterial({
    color,
    roughness: props.roughness ?? 0.55,
    metalness: props.metalness ?? 0.15,
    emissive: props.emissive ?? 0x000000,
    emissiveIntensity: props.emissiveIntensity ?? 0,
    transparent: props.transparent ?? false,
    opacity: props.opacity ?? 1,
    side: props.side ?? THREE.FrontSide,
  }));

  const frameHex = options.frameColor || model.frameColor;
  const accentHex = options.accentColor || model.accentColor;

  const mats = {
    frame: makeMat(frameHex, { roughness: 0.36, metalness: 0.25 }),
    accent: makeMat(accentHex, { roughness: 0.42, metalness: 0.18 }),
    dark: makeMat('#1f2329', { roughness: 0.72, metalness: 0.15 }),
    rubber: makeMat('#181a1e', { roughness: 0.88, metalness: 0.04 }),
    seat: makeMat(model.id === 'urban-scooter' || model.id === 'city-bike' ? '#5c3b28' : '#24262b', { roughness: 0.78, metalness: 0.05 }),
    chrome: makeMat('#d9dfe6', { roughness: 0.2, metalness: 0.88 }),
    alloy: makeMat('#9aa3ad', { roughness: 0.34, metalness: 0.72 }),
    engine: makeMat('#5a626b', { roughness: 0.48, metalness: 0.65 }),
    glass: makeMat('#cfe4f2', { roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.45 }),
    smokedGlass: makeMat('#26323d', { roughness: 0.16, metalness: 0.15, transparent: true, opacity: 0.65 }),
    headlight: makeMat('#fff8dc', { roughness: 0.15, metalness: 0.1, emissive: '#ffefc2', emissiveIntensity: 0.65 }),
    taillight: makeMat('#d62424', { roughness: 0.2, metalness: 0.1, emissive: '#ff2b2b', emissiveIntensity: 0.55 }),
    display: makeMat('#183642', { roughness: 0.2, metalness: 0.1, emissive: '#3ee6c8', emissiveIntensity: 0.5 }),
    indicator: makeMat('#e89a26', { roughness: 0.28, metalness: 0.08, emissive: '#ff8a16', emissiveIntensity: 0.35 }),
  };

  for(const [key,mat] of Object.entries(mats)) mat.userData.cycleSurface=key;
  // Every primitive is immutable after attachment. Keep identical parts within
  // a rig on the same buffers so one rig owns and disposes each geometry once.
  const primitives = new Map();
  function primitive(key, create) {
    let geometry = primitives.get(key);
    if (!geometry) primitives.set(key, geometry = create());
    return geometry;
  }

  function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    const mesh = new THREE.Mesh(trackGeo(geo), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    parent.add(mesh);
    return mesh;
  }

  function addBox(parent, w, h, d, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
    if (lite && mat===mats.seat) return addMesh(parent,saddle(w,h,d),mat,pos,rot);
    const geometry = primitive(`box|${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
    return addMesh(lite && Math.max(w, h, d) < 0.04 ? new THREE.Group() : parent, geometry, mat, pos, rot);   // (lite: a tiny part is made, for whoever names or turns it, and not attached)
  }

  function cylinder(top, bottom, length, segments) {
    segments = sides(segments);
    return primitive(`cylinder|${top}|${bottom}|${length}|${segments}`,
      () => new THREE.CylinderGeometry(top, bottom, length, segments));
  }

  function addCyl(parent, rTop, rBot, len, segs, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
    return addMesh(lite && Math.max(rTop, rBot) * 2 < 0.04 && len < 0.04 ? new THREE.Group() : parent, cylinder(rTop, rBot, len, segs), mat, pos, rot);
  }

  function addSphere(parent, radius, wSegs, hSegs, mat, pos = [0, 0, 0], scale = [1, 1, 1]) {
    if (lite) { wSegs = Math.min(wSegs, 6); hSegs = Math.min(hSegs, 4); }
    const geometry = primitive(`sphere|${radius}|${wSegs}|${hSegs}`, () => new THREE.SphereGeometry(radius, wSegs, hSegs));
    return addMesh(lite && radius < 0.02 ? new THREE.Group() : parent, geometry, mat, pos, [0, 0, 0], scale);
  }

  function addTube(parent, p0, p1, radius, mat, segs = 8) {
    const a = new THREE.Vector3(p0[0], p0[1], p0[2]);
    const b = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const dir = b.clone().sub(a);
    const length = dir.length();
    if (length < 1e-5) return null;
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const geo = trackGeo(cylinder(radius, radius, length, lite ? 8 : segs));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    parent.add(mesh);
    return mesh;
  }

  return { geometries, materials, primitives, mats, trackGeo, addMesh, addBox, addCyl, addSphere, addTube, lite };
}

function buildWheel(ctx, wheelGroup, model, isFront) {
  const { mats, addMesh, addBox, addCyl } = ctx;
  const { wheelRadius: r, wheelWidth: w, category } = model;
  const bicycle = category === 'bicycle', electric = category === 'e-scooter';
  const tireTube = bicycle ? Math.max(0.014, w * 0.48) : Math.min(w * 0.48, r * 0.34);
  const majorR = r - tireTube;
  const addRing = (radius, tube, rings, segments, material) =>
    addMesh(wheelGroup, ctx.lite ? new THREE.TorusGeometry(radius, tube, material===mats.rubber ? 6 : 3, bicycle ? 22 : 18).rotateY(PI / 2) : new THREE.TorusGeometry(radius, tube, rings, segments).rotateY(PI / 2), material);
  addRing(majorR, tireTube, bicycle || electric ? 8 : 10, electric ? 18 : 22, mats.rubber);

  if (bicycle) {
    addRing(majorR - tireTube * 0.75, tireTube * 0.42, 6, 20, mats.alloy);

    // Knobby tread lugs on mountain-bike
    if (model.id === 'mountain-bike') {
      const lugCount = ctx.lite ? 0 : 16;
      for (let i = 0; i < lugCount; i++) {
        const a = (i / lugCount) * TAU;
        addBox(wheelGroup, w * 0.85, 0.016, 0.024, mats.rubber, [0, Math.cos(a) * (r - 0.004), Math.sin(a) * (r - 0.004)], [a, 0, 0]);
      }
      // Disc rotor
      addCyl(wheelGroup, r * 0.28, r * 0.28, 0.006, 12, mats.chrome, [w * 0.55, 0, 0], [0, 0, PI / 2]);
    }

    // One instanced draw per wheel keeps the fine wire spokes inexpensive.
    const spokeCount = ctx.lite ? 11 : 8;
    const spokeGeometry = ctx.trackGeo(new THREE.BoxGeometry(ctx.lite ? 0.008 : 0.004, ctx.lite ? 0.008 : 0.004, (majorR - tireTube * 0.8) * 2));
    const spokes = new THREE.InstancedMesh(spokeGeometry, mats.chrome, spokeCount);
    const spokeTransform = new THREE.Object3D();
    for (let i = 0; i < spokeCount; i++) {
      spokeTransform.rotation.x = (i / spokeCount) * PI;
      spokeTransform.updateMatrix();
      spokes.setMatrixAt(i, spokeTransform.matrix);
    }
    spokes.name = 'spokes';
    wheelGroup.add(spokes);
    // Hub
    addCyl(wheelGroup, 0.022, 0.022, w * 1.4, 10, mats.alloy, [0, 0, 0], [0, 0, PI / 2]);
    return;
  }

  if (electric) {
    // Enclosed hub motor on rear, alloy hub on front
    const hubMat = isFront ? mats.alloy : mats.dark;
    addCyl(wheelGroup, majorR * 0.82, majorR * 0.82, w * 0.78, 14, hubMat, [0, 0, 0], [0, 0, PI / 2]);
    addCyl(wheelGroup, majorR * 0.42, majorR * 0.42, w * 0.92, 12, mats.accent, [0, 0, 0], [0, 0, PI / 2]);
    return;
  }

  // Scooters & Motorcycles
  const rimR = majorR - tireTube * 0.62;
  const spokeMat = model.id === 'classic-moto' ? mats.chrome : mats.alloy;
  addRing(rimR, tireTube * 0.28, 6, 18, spokeMat);
  const spokeCount = category === 'motorcycle' ? 6 : 5;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * PI;
    addBox(wheelGroup, w * 0.24, 0.018, rimR * 1.95, spokeMat, [0, 0, 0], [a, 0, 0]);
  }

  addCyl(wheelGroup, r * 0.18, r * 0.18, w * 0.95, 12, mats.dark, [0, 0, 0], [0, 0, PI / 2]);
  if (isFront || model.category === 'motorcycle') {
    addCyl(wheelGroup, r * 0.44, r * 0.44, 0.008, 14, mats.chrome, [w * 0.48, 0, 0], [0, 0, PI / 2]);
  }
}

function addForkLegPair({ addTube }, fork, from, to, radius, material) {
  for (const side of [1, -1]) {
    addTube(fork, [side * from[0], from[1], from[2]], [side * to[0], to[1], to[2]], radius, material);
  }
}

function addGripPair({ addCyl }, handlebar, x, radius, length, material) {
  for (const side of [1, -1]) addCyl(handlebar, radius, radius, length, 8, material, [side * x, 0, 0], [0, 0, PI / 2]);
}

function buildScooter(ctx, rig, model) {
  const { mats, addBox, addCyl, addSphere, addTube } = ctx;
  const { lean, fork, handlebar } = rig;
  const wb = model.wheelbase;
  const halfWb = wb / 2;
  const r = model.wheelRadius;
  const [W, , L] = model.dimensions;

  // Common step-through footboard & underbody
  const deckY = r + 0.02;
  addBox(lean, W * 0.48, 0.06, wb * 0.46, mats.frame, [0, deckY, 0.06]);
  addBox(lean, W * 0.42, 0.015, wb * 0.42, mats.rubber, [0, deckY + 0.036, 0.06]);

  // Rear engine/CVT case & swingarm
  addBox(lean, 0.16, 0.14, 0.44, mats.engine, [0.10, r + 0.02, -halfWb + 0.18]);
  addCyl(lean, 0.032, 0.032, 0.26, 8, mats.chrome, [0.13, r + 0.16, -halfWb + 0.06], [0.22, 0, 0]);

  if (model.id === 'urban-scooter') {
    if(ctx.lite) {
      ctx.addMesh(lean, cyclePanel([[-.29,.39,.154,.282],[-.24,.375,.195,.329],[-.185,.327,.211,.339],[-.117,.205,.204,.219],[-.082,.098,.161,.098]]),mats.frame,[0,deckY,halfWb]);
    } else {
      // Vespa-inspired curved leg shield (stepped curved apron)
      addBox(lean, W * 0.56, 0.34, 0.08, mats.frame, [0, deckY + 0.20, halfWb - 0.14], [-0.28, 0, 0]);
      addBox(lean, W * 0.52, 0.32, 0.08, mats.frame, [0, deckY + 0.48, halfWb - 0.22], [-0.14, 0, 0]);
    }
    // Front horn-cast tie
    addBox(lean, 0.12, 0.44, 0.09, mats.accent, [0, deckY + 0.36, halfWb - 0.15], [-0.2, 0, 0]);
    if(ctx.lite) {
      ctx.addMesh(lean,cyclePanel([[-.926,.531,.054,.072],[-.816,.533,.158,.161],[-.61,.503,.232,.201],[-.422,.502,.238,.222],[-.235,.522,.168,.206],[-.106,.498,.132,.174],[-.024,.48,.108,.118]],12,.79),mats.frame);
    } else {
      // Bulbous rear side cowls
      addSphere(lean, 0.24, 12, 10, mats.frame, [0, deckY + 0.28, -halfWb + 0.18], [0.95, 0.85, 1.85]);
      addBox(lean, W * 0.56, 0.24, 0.62, mats.frame, [0, deckY + 0.26, -halfWb + 0.22]);
    }
    // Stepped retro saddle
    addBox(lean, 0.28, 0.11, 0.62, mats.seat, [0, 0.74, -0.24]);
    // Chrome rear grab rail
    addTube(lean, [0.14, 0.76, -0.52], [0.14, 0.78, -0.68], 0.012, mats.chrome);
    addTube(lean, [-0.14, 0.76, -0.52], [-0.14, 0.78, -0.68], 0.012, mats.chrome);
    addTube(lean, [0.14, 0.78, -0.68], [-0.14, 0.78, -0.68], 0.012, mats.chrome);
    // Side exhaust
    addCyl(lean, 0.042, 0.048, 0.42, 10, mats.chrome, [-0.16, r + 0.02, -halfWb + 0.10], [PI / 2 - 0.08, 0, 0]);
    // Taillight
    addBox(lean, 0.10, 0.07, 0.04, mats.taillight, [0, 0.64, -L / 2 + 0.12]);
  } else if (model.id === 'sport-scooter') {
    // Sharp angular front fairing & beak
    if(!ctx.lite)addBox(lean, W * 0.54, 0.48, 0.22, mats.frame, [0, deckY + 0.36, halfWb - 0.14], [-0.36, 0, 0]);
    addBox(lean, W * 0.36, 0.12, 0.28, mats.accent, [0, deckY + 0.24, halfWb + 0.02], [0.15, 0, 0]);
    // Twin sport headlights integrated in fairing
    addBox(lean, 0.10, 0.06, 0.04, mats.headlight, [0.10, deckY + 0.42, halfWb - 0.01], [-0.3, 0, 0]);
    addBox(lean, 0.10, 0.06, 0.04, mats.headlight, [-0.10, deckY + 0.42, halfWb - 0.01], [-0.3, 0, 0]);
    // Smoked flyscreen
    addBox(lean, 0.30, 0.20, 0.02, mats.smokedGlass, [0, 1.06, halfWb - 0.16], [-0.45, 0, 0]);
    // Center tunnel spine
    addBox(lean, 0.15, 0.14, wb * 0.42, mats.accent, [0, deckY + 0.09, 0.06]);
    // Sharp tapered rear tail
    if(ctx.lite) ctx.addMesh(lean,cyclePanel([[-.933,.68,.092,.064],[-.69,.658,.184,.124],[-.488,.615,.192,.157],[-.212,.531,.162,.182],[-.041,.477,.137,.121]]),mats.frame);
    else addBox(lean, W * 0.46, 0.24, 0.78, mats.frame, [0, deckY + 0.30, -halfWb + 0.24], [0.12, 0, 0]);
    addBox(lean, W * 0.48, 0.08, 0.56, mats.accent, [0, deckY + 0.18, -0.02]);
    // Split sport saddle
    addBox(lean, 0.27, 0.10, 0.38, mats.seat, [0, 0.76, -0.14]);
    addBox(lean, 0.24, 0.11, 0.32, mats.seat, [0, 0.83, -0.46], [0.08, 0, 0]);
    // Upswept sport exhaust
    addCyl(lean, 0.048, 0.036, 0.48, 10, mats.dark, [-0.17, r + 0.12, -halfWb + 0.12], [PI / 2 - 0.32, 0, 0]);
    addCyl(lean, 0.052, 0.048, 0.06, 10, mats.chrome, [-0.17, r + 0.20, -halfWb - 0.10], [PI / 2 - 0.32, 0, 0]);
    // Taillight
    addBox(lean, 0.16, 0.05, 0.04, mats.taillight, [0, 0.72, -L / 2 + 0.06]);
  } else {
    // delivery-scooter: practical leg shield, windscreen, wide mirrors, rear thermal cargo box
    if(ctx.lite)ctx.addMesh(lean,cyclePanel([[-.281,.753,.134,.135],[-.194,.673,.182,.247],[-.118,.562,.211,.286],[-.054,.481,.181,.166],[-.024,.431,.078,.093]]),mats.frame,[0,0,halfWb]);
    else addBox(lean, W * 0.54, 0.54, 0.12, mats.frame, [0, deckY + 0.34, halfWb - 0.14], [-0.22, 0, 0]);
    addBox(lean, 0.42, 0.36, 0.02, mats.glass, [0, 1.18, halfWb - 0.18], [-0.18, 0, 0]);
    // Rear body & utility seat
    if(ctx.lite)ctx.addMesh(lean,cyclePanel([[-.805,.604,.083,.071],[-.652,.59,.184,.138],[-.391,.554,.194,.169],[-.138,.53,.143,.158],[-.028,.457,.122,.124]]),mats.frame);
    else addBox(lean, W * 0.48, 0.24, 0.62, mats.frame, [0, deckY + 0.28, -halfWb + 0.28]);
    addBox(lean, 0.28, 0.10, 0.42, mats.seat, [0, 0.76, -0.06]);
    // Rear tubular cargo rack
    addBox(lean, 0.46, 0.03, 0.48, mats.dark, [0, 0.76, -halfWb + 0.04]);
    addTube(lean, [0.18, 0.56, -halfWb + 0.12], [0.20, 0.76, -halfWb - 0.08], 0.014, mats.dark);
    addTube(lean, [-0.18, 0.56, -halfWb + 0.12], [-0.20, 0.76, -halfWb - 0.08], 0.014, mats.dark);
    // Thermal delivery cargo box
    const boxY = 1.06;
    const boxZ = -halfWb + 0.02;
    addBox(lean, 0.52, 0.54, 0.54, mats.accent, [0, boxY, boxZ]);
    addBox(lean, 0.54, 0.06, 0.56, mats.frame, [0, boxY + 0.26, boxZ]);
    addBox(lean, 0.46, 0.04, 0.02, mats.chrome, [0, boxY - 0.04, boxZ - 0.28]);
    // Exhaust & taillight
    addCyl(lean, 0.038, 0.042, 0.40, 10, mats.dark, [-0.16, r + 0.02, -halfWb + 0.12], [PI / 2 - 0.06, 0, 0]);
    addBox(lean, 0.12, 0.06, 0.04, mats.taillight, [0, 0.64, -L / 2 + 0.16]);
  }

  // Small amber lenses make the front and rear ends read clearly in traffic.
  const rearSignalZ = model.id === 'delivery-scooter' ? -halfWb - 0.30 : -L / 2 - 0.025;
  const rearSignalY = model.id === 'delivery-scooter' ? 0.86 : 0.66;
  for (const side of [-1, 1]) {
    const suffix = side > 0 ? 'L' : 'R';
    addBox(lean, 0.045, 0.035, 0.035, mats.indicator,
      [side * W * 0.31, deckY + 0.30, halfWb - 0.08]).name = `frontIndicator${suffix}`;
    addBox(lean, 0.04, 0.035, 0.035, mats.indicator,
      [side * (model.id === 'delivery-scooter' ? 0.24 : 0.14), rearSignalY, rearSignalZ]).name = `rearIndicator${suffix}`;
  }

  // Front fork & mudguard (children of fork, centered at z = +wheelbase/2)
  addForkLegPair(ctx, fork, [0.07, r, 0], [0.07, 0.94, -0.14], 0.022, mats.alloy);
  if(!ctx.lite)addBox(fork, model.wheelWidth + 0.05, 0.04, r * 1.4, mats.frame, [0, r * 2 + 0.03, 0.02], [-0.15, 0, 0]);

  // Handlebar assembly (child of fork)
  const halfBarW = model.riderAnchors.leftHand[0];
  addTube(handlebar, [-halfBarW, 0, 0], [halfBarW, 0, 0], 0.016, mats.dark);
  addGripPair(ctx, handlebar, halfBarW - 0.05, 0.022, 0.12, mats.rubber);

  if (model.id === 'urban-scooter') {
    addSphere(handlebar, 0.11, 10, 8, mats.frame, [0, 0.02, 0.04], [1.1, 0.75, 1.0]);
    addCyl(handlebar, 0.065, 0.065, 0.04, 12, mats.headlight, [0, 0.02, 0.13], [PI / 2, 0, 0]);
    // Chrome mirrors
    addTube(handlebar, [0.18, 0.02, 0.02], [0.28, 0.16, 0.02], 0.008, mats.chrome);
    addTube(handlebar, [-0.18, 0.02, 0.02], [-0.28, 0.16, 0.02], 0.008, mats.chrome);
    addCyl(handlebar, 0.045, 0.045, 0.02, 10, mats.chrome, [0.30, 0.17, 0.02], [PI / 2, 0, 0]);
    addCyl(handlebar, 0.045, 0.045, 0.02, 10, mats.chrome, [-0.30, 0.17, 0.02], [PI / 2, 0, 0]);
  } else if (model.id === 'delivery-scooter') {
    addBox(handlebar, 0.24, 0.12, 0.14, mats.frame, [0, 0.02, 0.04]);
    addBox(handlebar, 0.13, 0.07, 0.03, mats.headlight, [0, 0.02, 0.11]);
    // Wide delivery mirrors
    addTube(handlebar, [0.22, 0.02, 0.02], [0.38, 0.18, 0.02], 0.009, mats.dark);
    addTube(handlebar, [-0.22, 0.02, 0.02], [-0.38, 0.18, 0.02], 0.009, mats.dark);
    addBox(handlebar, 0.11, 0.07, 0.025, mats.dark, [0.40, 0.19, 0.02]);
    addBox(handlebar, 0.11, 0.07, 0.025, mats.dark, [-0.40, 0.19, 0.02]);
  } else {
    // Sport scooter instrument binnacle
    addBox(handlebar, 0.22, 0.08, 0.12, mats.accent, [0, 0.03, 0.05]);
    addBox(handlebar, 0.12, 0.04, 0.02, mats.display, [0, 0.05, 0.00], [-0.4, 0, 0]);
  }

  // Ensure overall length/height match dimensions cleanly via subtle rear fender/plate
  addBox(lean, 0.14, 0.12, 0.02, mats.dark, [0, r + 0.14, -L / 2 + 0.02], [0.25, 0, 0]);
}

function buildMotorcycle(ctx, rig, model) {
  const { mats, addBox, addCyl, addSphere, addTube } = ctx;
  const { lean, fork, handlebar } = rig;
  const wb = model.wheelbase;
  const halfWb = wb / 2;
  const r = model.wheelRadius;

  // Common rear swingarm & monoshock
  addTube(lean, [0.10, r, -halfWb], [0.10, r + 0.06, -0.14], 0.024, mats.alloy);
  addTube(lean, [-0.10, r, -halfWb], [-0.10, r + 0.06, -0.14], 0.024, mats.alloy);
  addCyl(lean, 0.032, 0.032, 0.28, 8, mats.accent, [0, r + 0.22, -0.26], [0.45, 0, 0]);

  // Engine block
  addBox(lean, 0.28, 0.30, 0.36, mats.engine, [0, r + 0.12, 0.04]);
  addCyl(lean, 0.10, 0.10, 0.30, 10, mats.dark, [0, r + 0.08, 0.02], [0, 0, PI / 2]);

  // Footpegs
  const fp = model.riderAnchors.leftFoot;
  addTube(lean, [-fp[0], fp[1], fp[2]], [fp[0], fp[1], fp[2]], 0.012, mats.alloy);

  if (model.id === 'naked-moto') {
    // Exposed tubular trellis frame
    for (const s of [-1, 1]) {
      const x = s * 0.14;
      addTube(lean, [x, 0.86, halfWb - 0.24], [x, 0.42, -0.14], 0.017, mats.accent);
      addTube(lean, [x, 0.72, halfWb - 0.28], [x, 0.72, -0.16], 0.016, mats.accent);
      addTube(lean, [x, 0.72, -0.16], [x * 0.8, 0.84, -halfWb + 0.04], 0.015, mats.dark);
    }
    if(ctx.lite) {
      ctx.addMesh(lean,cyclePanel([[-.14,.818,.082,.066],[-.066,.86,.149,.118],[.105,.887,.192,.157],[.236,.903,.197,.132],[.36,.889,.141,.108],[.421,.863,.076,.067]],12,.71),mats.frame);
      for(const s of [-1,1])ctx.addMesh(lean,cyclePanel([[-.116,.01,.022,.015],[.022,0,.053,.072],[.132,.04,.011,.099]],8),mats.accent,[s*.158,.788,.255]);
    } else {
      // Sculpted angular fuel tank
      addBox(lean, 0.34, 0.22, 0.48, mats.frame, [0, 0.86, 0.14], [0.14, 0, 0]);
      addBox(lean, 0.38, 0.14, 0.26, mats.accent, [0, 0.80, 0.26], [-0.22, 0, 0]);
    }
    // Radiator
    addBox(lean, 0.30, 0.22, 0.05, mats.dark, [0, r + 0.26, 0.34], [-0.25, 0, 0]);
    // Minimalist saddle & short tail
    addBox(lean, 0.24, 0.09, 0.38, mats.seat, [0, 0.78, -0.24]);
    addBox(lean, 0.20, 0.10, 0.34, mats.frame, [0, 0.86, -0.58], [0.18, 0, 0]);
    // Side exhaust
    addTube(lean, [-0.14, r + 0.04, 0.22], [-0.18, r + 0.02, -0.22], 0.022, mats.chrome);
    addCyl(lean, 0.052, 0.042, 0.42, 10, mats.dark, [-0.19, r + 0.10, -0.44], [PI / 2 - 0.24, 0, 0]);
    // Round exposed headlight on fork
    addCyl(fork, 0.095, 0.095, 0.09, 14, mats.dark, [0, 0.82, -0.02], [PI / 2, 0, 0]);
    addCyl(fork, 0.082, 0.082, 0.02, 14, mats.headlight, [0, 0.82, 0.03], [PI / 2, 0, 0]);
    // Taillight
    addBox(lean, 0.12, 0.04, 0.03, mats.taillight, [0, 0.88, -0.76]);
  } else if (model.id === 'sport-moto') {
    // Full aerodynamic side fairings & belly pan
    if(ctx.lite) ctx.addMesh(lean,cyclePanel([[-.174,.483,.137,.138],[-.021,.51,.203,.237],[.238,.539,.22,.274],[.41,.616,.192,.216],[.55,.695,.115,.098]]),mats.frame);
    else addBox(lean, 0.42, 0.42, 0.68, mats.frame, [0, r + 0.24, 0.26], [-0.12, 0, 0]);
    addBox(lean, 0.34, 0.14, 0.62, mats.accent, [0, r - 0.02, 0.12]);
    // Sharp aerodynamic nose cowl & tinted bubble windscreen
    if(ctx.lite) ctx.addMesh(lean,cyclePanel([[-.342,.854,.12,.077],[-.203,.873,.185,.139],[-.052,.829,.204,.153],[.097,.8,.17,.089],[.158,.774,.064,.048]]),mats.frame,[0,0,halfWb]);
    else addBox(lean, 0.36, 0.28, 0.42, mats.frame, [0, 0.82, halfWb - 0.06], [-0.35, 0, 0]);
    if(ctx.lite) ctx.addMesh(lean,cyclePanel([[-.327,1.114,.104,.018],[-.206,1.061,.15,.027],[-.045,.949,.15,.023],[.014,.891,.116,.022]]),mats.smokedGlass,[0,0,halfWb]);
    else addBox(lean, 0.28, 0.24, 0.32, mats.smokedGlass, [0, 1.00, halfWb - 0.18], [-0.62, 0, 0]);
    // Twin integrated headlights
    addBox(lean, 0.11, 0.045, 0.03, mats.headlight, [0.10, 0.78, halfWb + 0.14], [-0.35, 0, 0]);
    addBox(lean, 0.11, 0.045, 0.03, mats.headlight, [-0.10, 0.78, halfWb + 0.14], [-0.35, 0, 0]);
    // Racing fuel tank
    addSphere(lean, 0.22, 12, 10, mats.frame, [0, 0.88, 0.12], [0.90, 0.70, 1.25]);
    // High-set racing seat & sharp tail cowl
    addBox(lean, 0.23, 0.07, 0.34, mats.seat, [0, 0.80, -0.26]);
    if(!ctx.lite) addBox(lean, 0.22, 0.14, 0.46, mats.frame, [0, 0.92, -0.62], [0.24, 0, 0]);
    if(!ctx.lite) addBox(lean, 0.16, 0.05, 0.18, mats.accent, [0, 0.99, -0.68], [0.24, 0, 0]);
    // Upswept sport exhaust
    addCyl(lean, 0.055, 0.038, 0.52, 10, mats.alloy, [-0.18, r + 0.20, -0.44], [PI / 2 - 0.44, 0, 0]);
    // Taillight
    addBox(lean, 0.14, 0.04, 0.03, mats.taillight, [0, 0.96, -0.84]);
  } else {
    // classic-moto: teardrop tank, cooling-fin twin block, chrome twin pipes, flat bench seat
    // Double cradle frame
    for (const s of [-1, 1]) {
      const x = s * 0.12;
      addTube(lean, [x, 0.82, halfWb - 0.26], [x, 0.30, 0.26], 0.016, mats.dark);
      addTube(lean, [x, 0.30, 0.26], [x, 0.30, -0.16], 0.016, mats.dark);
      addTube(lean, [x, 0.74, -0.14], [x, 0.74, -halfWb - 0.04], 0.015, mats.dark);
      // Twin rear shocks
      addCyl(lean, 0.026, 0.026, 0.34, 8, mats.chrome, [s * 0.14, r + 0.22, -halfWb + 0.08], [0.24, 0, 0]);
    }
    // Cooling fins on cylinder heads
    for (let i = 0; i < 4; i++) {
      addBox(lean, 0.36, 0.016, 0.26, mats.chrome, [0, r + 0.18 + i * 0.04, 0.06]);
    }
    // Teardrop fuel tank with chrome knee pads
    if(ctx.lite) ctx.addMesh(lean,cyclePanel([[-.164,.84,.079,.064],[-.042,.856,.146,.121],[.144,.866,.179,.139],[.306,.86,.161,.121],[.41,.85,.064,.067]],10,.91),mats.frame);
    else addSphere(lean, 0.21, 12, 10, mats.frame, [0, 0.85, 0.14], [0.85, 0.68, 1.38]);
    if(!ctx.lite) addBox(lean, 0.37, 0.10, 0.24, mats.accent, [0, 0.84, 0.16]);
    // Flat ribbed bench seat
    addBox(lean, 0.26, 0.10, 0.72, mats.seat, [0, 0.76, -0.34]);
    // Chrome twin megaphone exhaust pipes (left & right)
    for (const s of [-1, 1]) {
      addTube(lean, [s * 0.15, r + 0.14, 0.22], [s * 0.18, r - 0.02, 0.06], 0.02, mats.chrome);
      addCyl(lean, 0.046, 0.028, 0.72, 10, mats.chrome, [s * 0.19, r - 0.01, -0.34], [PI / 2, 0, 0]);
    }
    // Chrome rear fender & round taillight
    addBox(lean, 0.16, 0.03, 0.44, mats.chrome, [0, r * 2 + 0.03, -halfWb - 0.06], [0.35, 0, 0]);
    addCyl(lean, 0.036, 0.036, 0.05, 10, mats.taillight, [0, r * 2 + 0.06, -halfWb - 0.24], [PI / 2, 0, 0]);
    // Round chrome headlight & twin gauge pods on fork
    addCyl(fork, 0.10, 0.09, 0.10, 14, mats.chrome, [0, 0.84, -0.02], [PI / 2, 0, 0]);
    addCyl(fork, 0.088, 0.088, 0.02, 14, mats.headlight, [0, 0.84, 0.035], [PI / 2, 0, 0]);
    addCyl(fork, 0.042, 0.042, 0.05, 10, mats.chrome, [0.055, 0.96, -0.10], [0.4, 0, 0]);
    addCyl(fork, 0.042, 0.042, 0.05, 10, mats.chrome, [-0.055, 0.96, -0.10], [0.4, 0, 0]);
  }

  // Telescopic front fork tubes & front fender (children of fork)
  const forkTopY = model.id === 'sport-moto' ? 0.88 : 0.96;
  const forkTopZ = -0.22;
  const forkColor = model.id === 'sport-moto' ? mats.accent : mats.chrome;
  addForkLegPair(ctx, fork, [0.10, r, 0], [0.10, forkTopY, forkTopZ], 0.022, forkColor);
  addBox(fork, 0.24, 0.04, 0.06, mats.dark, [0, forkTopY - 0.02, forkTopZ]);
  if(!ctx.lite)addBox(fork, model.wheelWidth + 0.03, 0.03, r * 1.15, model.id === 'classic-moto' ? mats.chrome : mats.frame, [0, r * 2 + 0.025, 0.02], [-0.18, 0, 0]);

  // Handlebar (child of fork)
  const halfBarW = model.riderAnchors.leftHand[0];

  if (model.id === 'sport-moto') {
    // Low angled clip-ons
    addTube(handlebar, [0.08, 0.03, 0.03], [halfBarW, -0.02, -0.04], 0.014, mats.dark);
    addTube(handlebar, [-0.08, 0.03, 0.03], [-halfBarW, -0.02, -0.04], 0.014, mats.dark);
  } else {
    addTube(handlebar, [-halfBarW, 0, 0], [halfBarW, 0, 0], 0.015, model.id === 'classic-moto' ? mats.chrome : mats.dark);
  }
  addGripPair(ctx, handlebar, halfBarW - 0.05, 0.021, 0.13, mats.rubber);
}

function buildBicycle(ctx, rig, model) {
  const { mats, addBox, addCyl, addTube } = ctx;
  const { lean, fork, handlebar, crankset } = rig;
  const wb = model.wheelbase;
  const halfWb = wb / 2;
  const r = model.wheelRadius;

  // Parametric frame key points
  const rearAxle = [0, r, -halfWb];
  const bb = [0, r - 0.02, -0.04]; // bottom bracket
  const seatCluster = [0, r + 0.42, -0.18];
  const headBot = [0, r + 0.30, halfWb - 0.14];
  const headTop = [0, r + 0.46, halfWb - 0.20];
  const tubeR = model.id === 'mountain-bike' ? 0.021 : 0.015;

  // Rear triangle (chainstays & seatstays)
  for (const s of [-1, 1]) {
    addTube(lean, [s * 0.045, rearAxle[1], rearAxle[2]], [s * 0.028, bb[1], bb[2]], tubeR * 0.65, mats.frame);
    addTube(lean, [s * 0.045, rearAxle[1], rearAxle[2]], [s * 0.018, seatCluster[1], seatCluster[2]], tubeR * 0.6, mats.frame);
  }
  // Seat tube & head tube
  addTube(lean, bb, seatCluster, tubeR, mats.frame);
  addTube(lean, headBot, headTop, tubeR * 1.15, mats.frame);
  // Down tube
  addTube(lean, bb, headBot, tubeR * 1.1, mats.frame);

  if (model.id === 'city-bike') {
    // Step-through low second tube instead of high top tube
    addTube(lean, [0, bb[1] + 0.12, bb[2] - 0.04], [0, headBot[1] + 0.08, headBot[2] - 0.03], tubeR * 0.9, mats.frame);
    // Mudguards / fenders
    if(!ctx.lite)addBox(lean, model.wheelWidth + 0.02, 0.018, r * 1.35, mats.accent, [0, r * 2 + 0.025, -halfWb - 0.04], [0.22, 0, 0]);
    if(!ctx.lite)addBox(fork, model.wheelWidth + 0.02, 0.018, r * 1.25, mats.accent, [0, r * 2 + 0.025, 0.02], [-0.22, 0, 0]);
    // Rear rack
    addBox(lean, 0.15, 0.016, 0.38, mats.alloy, [0, r * 2 + 0.08, -halfWb - 0.02]);
    for (const s of [-1, 1]) {
      addTube(lean, [s * 0.06, r, -halfWb], [s * 0.065, r * 2 + 0.08, -halfWb - 0.12], 0.007, mats.alloy);
      addTube(lean, [s * 0.065, r * 2 + 0.08, -halfWb + 0.14], [s * 0.02, seatCluster[1], seatCluster[2]], 0.007, mats.alloy);
    }
    // Chain guard
    addBox(lean, 0.016, 0.09, halfWb - 0.02, mats.accent, [-0.04, bb[1] + 0.01, (-halfWb + bb[2]) / 2]);
    // Front dynamo headlight
    addCyl(fork, 0.028, 0.024, 0.05, 10, mats.chrome, [0, r * 2 + 0.09, -0.02], [PI / 2, 0, 0]);
    addCyl(fork, 0.024, 0.024, 0.01, 10, mats.headlight, [0, r * 2 + 0.09, 0.01], [PI / 2, 0, 0]);
  } else if (model.id === 'mountain-bike') {
    // Sloping top tube
    addTube(lean, [0, seatCluster[1] - 0.06, seatCluster[2] + 0.02], headTop, tubeR, mats.frame);
    // Suspension fork crown & thick stanchions
    addBox(fork, 0.14, 0.032, 0.04, mats.dark, [0, r * 2 + 0.05, -0.08]);
  } else {
    // trekking-bike: classic horizontal lightweight diamond frame + bottle cage + slim rear rack
    addTube(lean, seatCluster, headTop, tubeR * 0.9, mats.frame);
    // Water bottle on down tube
    addCyl(lean, 0.034, 0.034, 0.18, 10, mats.accent, [0, bb[1] + 0.18, 0.12], [0.85, 0, 0]);
    // Slim rear rack
    addBox(lean, 0.12, 0.012, 0.34, mats.dark, [0, r * 2 + 0.06, -halfWb - 0.02]);
    for (const s of [-1, 1]) {
      addTube(lean, [s * 0.05, r, -halfWb], [s * 0.05, r * 2 + 0.06, -halfWb - 0.10], 0.006, mats.dark);
    }
    // Front touring lamp
    addCyl(fork, 0.022, 0.022, 0.045, 10, mats.dark, [0, headTop[1] + 0.10, -0.14], [PI / 2, 0, 0]);
    addCyl(fork, 0.018, 0.018, 0.01, 10, mats.headlight, [0, headTop[1] + 0.10, -0.115], [PI / 2, 0, 0]);
  }

  // Seatpost & saddle
  const seatY = model.riderAnchors.seat[1];
  addTube(lean, seatCluster, [0, seatY - 0.03, seatCluster[2] - 0.02], 0.012, mats.alloy);
  const saddleW = model.id === 'city-bike' ? 0.18 : 0.13;
  addBox(lean, saddleW, 0.045, 0.25, mats.seat, [0, seatY - 0.01, seatCluster[2] - 0.01]);

  // Fork legs (children of fork, origin at z = +halfWb)
  const forkLegR = model.id === 'mountain-bike' ? 0.018 : 0.012;
  const forkLegMat = model.id === 'mountain-bike' ? mats.dark : mats.frame;
  const localHeadBot = [0, headBot[1], headBot[2] - halfWb];
  const localHeadTop = [0, headTop[1], headTop[2] - halfWb];
  addForkLegPair(ctx, fork, [0.052, r, 0], [0.045, localHeadBot[1], localHeadBot[2]], forkLegR, forkLegMat);
  addTube(fork, localHeadBot, [0, model.riderAnchors.leftHand[1] - 0.02, localHeadTop[2] - 0.02], 0.014, mats.alloy);

  // Handlebar (child of fork)
  const halfBarW = model.riderAnchors.leftHand[0];

  if (model.id === 'city-bike') {
    // Upright swept-back bars
    addTube(handlebar, [-halfBarW * 0.6, 0, 0.06], [halfBarW * 0.6, 0, 0.06], 0.011, mats.chrome);
    addTube(handlebar, [halfBarW * 0.6, 0, 0.06], [halfBarW, -0.02, -0.05], 0.011, mats.chrome);
    addTube(handlebar, [-halfBarW * 0.6, 0, 0.06], [-halfBarW, -0.02, -0.05], 0.011, mats.chrome);
    addCyl(handlebar, 0.016, 0.016, 0.10, 8, mats.seat, [halfBarW * 0.92, -0.016, -0.03], [0, 0.4, PI / 2]);
    addCyl(handlebar, 0.016, 0.016, 0.10, 8, mats.seat, [-halfBarW * 0.92, -0.016, -0.03], [0, -0.4, PI / 2]);
  } else if (model.id === 'mountain-bike') {
    // Wide flat bars
    addTube(handlebar, [-halfBarW, 0, 0], [halfBarW, 0, 0], 0.013, mats.dark);
    addGripPair(ctx, handlebar, halfBarW - 0.05, 0.018, 0.12, mats.rubber);
  } else {
    // Drop / touring handlebars
    addTube(handlebar, [-halfBarW, 0.04, -0.04], [halfBarW, 0.04, -0.04], 0.011, mats.dark);
    for (const s of [-1, 1]) {
      addTube(handlebar, [s * halfBarW, 0.04, -0.04], [s * halfBarW, 0.02, 0.07], 0.011, mats.dark);
      addTube(handlebar, [s * halfBarW, 0.02, 0.07], [s * halfBarW, -0.09, 0.04], 0.011, mats.rubber);
      addTube(handlebar, [s * halfBarW, -0.09, 0.04], [s * halfBarW, -0.09, -0.05], 0.011, mats.rubber);
    }
  }

  // Crankset (chainring + opposite crank arms + pedals) positioned at bottom bracket
  crankset.position.set(bb[0], bb[1], bb[2]);
  addCyl(crankset, 0.085, 0.085, 0.008, 16, mats.alloy, [-0.032, 0, 0], [0, 0, PI / 2]);
  addCyl(crankset, 0.022, 0.022, 0.08, 10, mats.dark, [0, 0, 0], [0, 0, PI / 2]);
  // Left crank arm down, right crank arm up
  const crankLen = 0.16;
  addBox(crankset, 0.014, crankLen, 0.022, mats.alloy, [0.05, -crankLen / 2, 0]);
  const leftPedal = new THREE.Group();
  leftPedal.name = 'leftPedal';
  leftPedal.position.set(0.095, -crankLen, 0);
  crankset.add(leftPedal);
  addBox(leftPedal, 0.085, 0.018, 0.068, mats.dark);
  addBox(crankset, 0.014, crankLen, 0.022, mats.alloy, [-0.05, crankLen / 2, 0]);
  const rightPedal = new THREE.Group();
  rightPedal.name = 'rightPedal';
  rightPedal.position.set(-0.095, crankLen, 0);
  crankset.add(rightPedal);
  addBox(rightPedal, 0.085, 0.018, 0.068, mats.dark);
  rig.pedals = { left: leftPedal, right: rightPedal };

  // Brake controls and cable hint follow the steered handlebar.
  for (const side of [-1, 1]) {
    addTube(handlebar, [side * (halfBarW - 0.08), 0, 0.01], [side * (halfBarW - 0.04), -0.035, -0.08], 0.005, mats.alloy, 6);
  }
}

function buildEScooter(ctx, rig, model) {
  const { mats, addBox, addCyl, addTube } = ctx;
  const { lean, fork, handlebar } = rig;
  const wb = model.wheelbase;
  const halfWb = wb / 2;
  const r = model.wheelRadius;
  const isCommuter = model.id === 'commuter-e-scooter';

  const deckW = isCommuter ? 0.21 : 0.15;
  const deckH = isCommuter ? 0.065 : 0.048;
  const deckL = wb * 0.72;
  const deckY = r + 0.015;

  // Deck + integrated under-deck battery housing
  addBox(lean, deckW, deckH, deckL, mats.frame, [0, deckY, -0.02]);
  addBox(lean, deckW - 0.02, 0.01, deckL - 0.04, mats.rubber, [0, deckY + deckH / 2 + 0.005, -0.02]);
  addBox(lean, deckW * 0.84, 0.024, deckL * 0.82, mats.dark, [0, deckY - deckH / 2 - 0.01, -0.02]);

  if (isCommuter) {
    // Accent side rails
    addBox(lean, 0.014, 0.022, deckL * 0.9, mats.accent, [deckW / 2 + 0.005, deckY, -0.02]);
    addBox(lean, 0.014, 0.022, deckL * 0.9, mats.accent, [-deckW / 2 - 0.005, deckY, -0.02]);
  }

  // Neck connecting deck to steering head
  const neckTop = [0, deckY + 0.14, halfWb - 0.08];
  addTube(lean, [0, deckY + 0.01, deckL / 2 - 0.04], neckTop, isCommuter ? 0.028 : 0.022, mats.frame);
  // Folding latch collar
  addCyl(lean, 0.032, 0.032, 0.05, 10, mats.accent, [0, deckY + 0.12, halfWb - 0.075], [-0.2, 0, 0]);

  // Rear wheel fork & brake-light fender
  addTube(lean, [0.042, r, -halfWb], [0.042, deckY, -deckL / 2 + 0.02], 0.014, mats.dark);
  addTube(lean, [-0.042, r, -halfWb], [-0.042, deckY, -deckL / 2 + 0.02], 0.014, mats.dark);
  addBox(lean, model.wheelWidth + 0.025, 0.018, r * 1.4, mats.frame, [0, r * 2 + 0.018, -halfWb - 0.01], [0.22, 0, 0]);
  addBox(lean, 0.036, 0.018, 0.016, mats.taillight, [0, r * 2 + 0.01, -halfWb - r * 0.72]);

  // Steering stem & front fork (children of fork, origin at z = +halfWb)
  const stemBaseY = deckY + 0.12;

  if (isCommuter) {
    // Twin-leg front suspension fork with spring collars
    addForkLegPair(ctx, fork, [0.046, r, 0], [0.042, stemBaseY + 0.04, -0.04], 0.016, mats.dark);
    addCyl(fork, 0.022, 0.022, 0.06, 10, mats.accent, [0.044, r + 0.09, -0.02], [-0.15, 0, 0]);
    addCyl(fork, 0.022, 0.022, 0.06, 10, mats.accent, [-0.044, r + 0.09, -0.02], [-0.15, 0, 0]);
    addBox(fork, model.wheelWidth + 0.025, 0.018, r * 1.2, mats.frame, [0, r * 2 + 0.018, 0.01], [-0.16, 0, 0]);
  } else {
    // Compact single-crown front fork
    addForkLegPair(ctx, fork, [0.038, r, 0], [0.032, stemBaseY + 0.02, -0.03], 0.012, mats.dark);
  }

  // Tall steering stem up to handlebar
  addTube(fork, [0, stemBaseY, -0.04], [0, handlebar.position.y, handlebar.position.z], isCommuter ? 0.022 : 0.017, mats.frame);

  // Handlebar (child of fork)
  const halfBarW = model.riderAnchors.leftHand[0];
  addTube(handlebar, [-halfBarW, 0, 0], [halfBarW, 0, 0], 0.013, mats.dark);
  addGripPair(ctx, handlebar, halfBarW - 0.045, 0.018, 0.10, mats.rubber);
  addTube(handlebar, [halfBarW - 0.07, 0, 0], [halfBarW - 0.03, -0.025, -0.08], 0.005, mats.alloy, 6);
  // Folded kickstand is kept clear of the ground while riding.
  addTube(lean, [-deckW * 0.45, deckY - 0.02, -0.12], [-deckW * 0.45, deckY - 0.03, -0.28], 0.006, mats.dark, 6);

  // Headlight on stem head
  addBox(handlebar, 0.045, 0.028, 0.03, mats.headlight, [0, -0.01, 0.03]);

  // Stem display console (prominent on commuter, minimal on urban)
  if (isCommuter) {
    addBox(handlebar, 0.08, 0.03, 0.11, mats.dark, [0, 0.025, 0.01], [-0.35, 0, 0]);
    addBox(handlebar, 0.06, 0.008, 0.08, mats.display, [0, 0.042, 0.01], [-0.35, 0, 0]);
  } else {
    addBox(handlebar, 0.05, 0.02, 0.06, mats.dark, [0, 0.018, 0.01]);
    addBox(handlebar, 0.032, 0.006, 0.04, mats.display, [0, 0.03, 0.01]);
  }
}

function computeStats(root) {
  let triangles = 0;
  let vertices = 0;
  root.traverse(node => {
    if (!node.isMesh || !node.geometry) return;
    const pos = node.geometry.attributes?.position;
    if (!pos) return;
    const instances = node.isInstancedMesh ? node.count : 1;
    vertices += pos.count * instances;
    triangles += (node.geometry.index ? node.geometry.index.count / 3 : pos.count / 3) * instances;
  });
  return { triangles: Math.round(triangles), vertices };
}

export function buildTwoWheeler(modelId, options = {}) {
  const model = getTwoWheelModel(modelId);
  if (!model) {
    throw new Error(`Unknown two-wheel model: ${modelId}`);
  }

  const ctx = createBuilderContext(model, options);

  const root = new THREE.Group();
  root.name = model.id;

  const lean = new THREE.Group();
  lean.name = 'lean';
  root.add(lean);

  const fork = new THREE.Group();
  fork.name = 'fork';
  fork.position.set(0, 0, model.wheelbase / 2);
  lean.add(fork);

  const handlebar = new THREE.Group();
  handlebar.name = 'handlebar';
  const [, handY, handZ] = model.riderAnchors.leftHand;
  handlebar.position.set(0, handY, handZ - model.wheelbase / 2);
  fork.add(handlebar);

  const frontWheel = new THREE.Group();
  frontWheel.name = 'frontWheel';
  frontWheel.position.set(0, model.wheelRadius, 0);
  fork.add(frontWheel);

  const rearWheel = new THREE.Group();
  rearWheel.name = 'rearWheel';
  rearWheel.position.set(0, model.wheelRadius, -model.wheelbase / 2);
  lean.add(rearWheel);

  let crankset = null;
  if (model.category === 'bicycle') {
    crankset = new THREE.Group();
    crankset.name = 'crankset';
    lean.add(crankset);
  }

  const rigGroups = { root, lean, fork, handlebar, frontWheel, rearWheel, crankset, pedals: null };

  buildWheel(ctx, frontWheel, model, true);
  buildWheel(ctx, rearWheel, model, false);

  // Rotors are children of the wheels; calipers stay on the steered fork/frame.
  if (model.category === 'motorcycle' || model.category === 'scooter' || model.id === 'mountain-bike') {
    const x = model.wheelWidth * (model.id === 'mountain-bike' ? 0.58 : 0.52);
    const size = model.wheelRadius * 0.18;
    const caliper = ctx.addBox(fork, 0.025, size, size * 0.85, ctx.mats.dark,
      [x, model.wheelRadius + model.wheelRadius * 0.28, 0]);
    caliper.name = 'frontBrakeCaliper';
    if (model.category === 'motorcycle') {
      const rearCaliper = ctx.addBox(lean, 0.025, size, size * 0.85, ctx.mats.dark,
        [x, model.wheelRadius + model.wheelRadius * 0.28, -model.wheelbase / 2]);
      rearCaliper.name = 'rearBrakeCaliper';
    }
  }

  if (model.category === 'scooter') {
    buildScooter(ctx, rigGroups, model);
  } else if (model.category === 'motorcycle') {
    buildMotorcycle(ctx, rigGroups, model);
  } else if (model.category === 'bicycle') {
    buildBicycle(ctx, rigGroups, model);
  } else if (model.category === 'e-scooter') {
    buildEScooter(ctx, rigGroups, model);
  }

  if (ctx.lite) finishCycle(ctx,rigGroups,model);
  const plateWidth = model.category === 'motorcycle' || model.category === 'scooter' ? 0.2 : 0.14;
  const plateHeight = model.category === 'motorcycle' || model.category === 'scooter' ? 0.06 : 0.05;
  const plateText = options.plateText || generatePlateText(options.vehicleId || model.id);
  const plates = options.plates === false ? null : attachLicensePlatePair(lean, plateText, {
    width: plateWidth, height: plateHeight,
    front: { x: 0, y: Math.max(0.42, model.dimensions[1] * 0.48), z: model.wheelbase * 0.5 + 0.14 },
    rear: { x: 0, y: Math.max(0.38, model.dimensions[1] * 0.3), z: -model.dimensions[2] * 0.5 - 0.035 },
  });

  const stats = computeStats(root);
  const { maxLean, maxSteer } = model.movement;
  const wheelie = getWheelieProfile(modelId), rearContactY = model.wheelRadius, rearContactZ = -model.wheelbase / 2;
  const wheelieEuler = new THREE.Euler(), wheelieRotation = new THREE.Quaternion();
  const rearContact = new THREE.Vector3(0, rearContactY, rearContactZ), rotatedContact = new THREE.Vector3();

  let wheelSpin = 0;
  let crankSpin = 0;
  let disposed = false;

  function pose(state = {}) {
    const dt = state.dt || 0;
    const speed = state.speed || 0;
    const travel = state.distance !== undefined ? state.distance : speed * dt;

    wheelSpin = advanceWheelSpin(wheelSpin, travel, model.wheelRadius);
    frontWheel.rotation.x = wheelSpin;
    rearWheel.rotation.x = wheelSpin;

    const steer = clamp(state.steer || 0, -maxSteer, maxSteer);
    fork.rotation.y = steer;

    const leanAngle = clamp(state.leanAngle || 0, -maxLean, maxLean);
    lean.rotation.set(0, 0, leanAngle);
    const wheelieAngle = wheelie.enabled ? clamp(state.wheelieAngle || 0, 0, wheelie.maxAngle) : 0;
    lean.rotation.x = -wheelieAngle;
    if (wheelieAngle > 1e-5) {
      wheelieEuler.copy(lean.rotation); wheelieRotation.setFromEuler(wheelieEuler);
      rotatedContact.copy(rearContact).applyQuaternion(wheelieRotation);
      lean.position.set(rearContact.x - rotatedContact.x, rearContact.y - rotatedContact.y, rearContact.z - rotatedContact.z);
    } else lean.position.set(0, 0, 0);

    if (crankset && state.pedaling && speed > 0.1) {
      const crankTravel = travel !== 0 ? travel : speed * dt;
      crankSpin = advanceWheelSpin(crankSpin, crankTravel, model.wheelRadius * 1.6);
      crankset.rotation.x = crankSpin;
      rigGroups.pedals.left.rotation.x = -crankSpin;
      rigGroups.pedals.right.rotation.x = -crankSpin;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    plates?.userData.dispose?.();
    root.traverse(node => {
      if (node.isInstancedMesh) node.dispose();
    });
    for (const geo of ctx.geometries) geo.dispose();
    for (const mat of ctx.materials) mat.dispose();
    ctx.geometries.clear();
    ctx.primitives.clear();
    ctx.materials.clear();
    if (root.parent) root.parent.remove(root);
  }

  return {
    root,
    lean,
    fork,
    handlebar,
    frontWheel,
    rearWheel,
    crankset,
    pedals: rigGroups.pedals,
    capabilities: model.capabilities,
    riderAnchors: model.riderAnchors,
    posture: model.posture,
    stats,
    plates,
    pose,
    dispose,
  };
}
