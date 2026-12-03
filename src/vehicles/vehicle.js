// Player vehicle: seven vehicles (three lape, three two-wheelers, a tamarro hatchback), handling with drift/nitro/two-wheel lift
// for the lape, leaning and wheelies for the bikes, tamarro tuning parts, synthesised engines, collision response and chase camera.
// Owned by the driving work. Models are built in src/vehicles/vehicle-models.js, sound in src/vehicle-audio.js, the saved look and wallet in src/garage.js.
// main.js owns input (env.keys), the world and the render loop; it calls physics(dt) at a fixed 120 Hz, then updateVisual(dt) and
// updateCamera(dt) once per frame.
//
// Handling is an arcade bicycle model tuned for fun on a keyboard or phone pads (feel inspired by classic arcade street racers): lots of
// grip and a speed-sensitive steering lock for normal driving, and a separate drift state (handbrake, brake-tap-and-turn, or a big slide)
// in which steering sets the slip angle you hold instead of the yaw rate. Velocity is rotated towards the nose by a capped "tyre" rate, so
// grip loss, slides and drifts all come from one rule. Lape are tall, so they roll a lot and tip onto two wheels in hard fast turns.
// Bikes bank into corners instead, pop wheelies on a launch and can be high-sided by a big pothole. The car just grips more.
// The rolling-ball model in src/vehicle-sphere.js is the default for the yaw, grip, movement and wall part (same inputs and car fields); ?physics=classic gets the bicycle model.
// ?speed=N scales every vehicle's speed and acceleration (default 1.5, 1 is the original feel); see SPEED_SCALE.
import { entries } from '../engine/assets/compiled.js';
import { getPlayerDrivingTuning } from './vehicle-tuning.js';

import * as THREE from 'three';
import { D, groundY, hooks } from '../core.js';
import { garage, cleanLook, lookKey, LIVERIES as ALL_LIVERIES, VEHICLES } from './garage.js';
import { clamp, smoothstep as sstep } from '../math.js';
import { advanceWheelSpin } from './wheel-motion.js';
import { tickShared } from './vehicle-art.js';
import { buildVehicleModel, buildLocalRig, repaint, geoKey } from './vehicle-models.js';
import { buildTwoWheeler, getTwoWheelerDrivingProfile, getTwoWheelModel } from './two-wheel-builder.js';
import { attachSeatSprite } from './driver.js';
import { attachDecalToTarget, generateVehicleAppearance, writeTrafficPanelOverride } from './appearance-engine.js';
import { VEHICLE_FAMILIES } from './parametric-vehicles.js';
import { defineChassisReference } from './vehicle-construction.js';
import { createTrafficDecalVisual } from './traffic-decals.js';
import { createVehicleAudio } from './vehicle-audio.js';
import { MOVING_PART_PROFILES, computeAckermannAngles, createMovingPartsController, createVehicleLightingController } from './moving-parts.js';
import { resolveVehiclePartTarget } from '../interaction-engine.js';
import { createRadioTablet, createNavigationPhone, createCockpitMirrors, createCarCabin, createBusCabin, layoutCockpitDisplays } from '../cockpit-display.js';
import { createVehicleEvents } from './vehicle-events.js';
import { createSphere } from './vehicle-sphere.js';
import { createWater, WET_TOP, WET_GRIP } from './vehicle-water.js';   // floats: drive on the sea (src/vehicle-water.js)
import { createAir, CAP as AIR_CAP } from './vehicle-air.js';   // wings: fly (src/vehicle-air.js)
import { createTrails } from './vehicle-trails.js';   // vapour from the wing tips while flying (src/vehicle-trails.js)
import { QUALITY } from '../mobile.js';
import { vp } from '../viewport.js';
import { createCameraClear } from '../camera-clear.js';   // the chase camera stays under tunnel roofs, gate vaults and flyover decks
import { sfx } from '../sfx.js';
import { PLAYER_CONTROLLER } from '../player-controller.js';
import { createCollisionScratch, resolveVehicleWallContact2D } from '../physics/collision-foundation.js';
const _classicScratch = createCollisionScratch();
const _streetMat4 = new THREE.Matrix4();
const _streetPos = new THREE.Vector3();
const _streetQuat = new THREE.Quaternion();
const _streetScale = new THREE.Vector3();
const _streetColor = new THREE.Color(0xffffff);
import { attachLicensePlatePair, generatePlateText } from './plate-generator.js';
import { getWheelieProfile, stepWheelie } from './two-wheel-dynamics.js';
import PLAYER_LIGHTING from '../../assets/vehicles/player-lighting.json' with { type: 'json' };

const PI = Math.PI, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => a - TAU * Math.floor((a + PI) / TAU);

// ---------- tuning ----------
// BASE is the Calessino. Each vehicle overrides what makes it feel different (see PRESET).
const { base: BASE, presets: PRESET } = getPlayerDrivingTuning(entries).classic;

// Owner request: everything faster. SPEED_SCALE multiplies top speeds, engine and nitro acceleration; braking, coasting drag, grip and the speed-sensitive
// steering lock scale with it so the handling keeps its character (see applyPreset). ?speed=1 gives the original feel. races.js reads it for the opponents.
export const SPEED_SCALE = +new URLSearchParams(location.search).get('speed') || 1.5;
const SS = SPEED_SCALE;
const T = { ...BASE };
let wheelieProfile = getWheelieProfile('calessino');
const wheelieOutput = { angle: 0, landing: false, landingImpulse: 0, riderLean: 0 };
const MODEL_LEN = 3.1;
const CAR_MOVING_PART_IDS = ['frontLeftDoor', 'frontRightDoor', 'hood', 'trunk'];

export function createVehicle(env) {
  const { scene, camera, keys, input, walls2d, closestOnSeg, raisedMask, CURB, roadVerts, viewBlock, sea, world } = env;   // viewBlock(x0, z0, x1, z1): where tall props hide the car from the chase camera (props.js occlude), optional
  let baseFov = camera.fov;   // the player's field of view (Options, api.setFov); speed and nitro widen it from here
  const audio = createVehicleAudio({ keys });

  // ---------- the rig: the vehicle model currently driven (rebuilt when the vehicle or a geometry part changes) ----------
  // rig.root (world position and yaw) > lean (tips or banks) > tilt (pitch, roll) > [driver, bar, wheels, parts]. See vehicle-models.js.
  let rig = null, curLook = null, savedLook = null, previewing = false, vehicleVisible = true, streetVisual = null, streetData = null, parkedPose = null;
  let twoWheelerRig = null, twoWheelerModelId = null, twoWheelerProfile = null, twoWheelerOptions = null, twoWheelerRider = null;
  const attachedDecals = [];
  let streetDecals = null;
  function clearAttachedDecals() {
    streetDecals?.dispose();
    streetDecals = null;
    while (attachedDecals.length) {
      const mesh = attachedDecals.pop();
      if (mesh.userData?.dispose) { mesh.userData.dispose(); continue; }
      if (mesh.parent) mesh.parent.remove(mesh);
      mesh.geometry?.dispose?.();
      if (Array.isArray(mesh.material)) mesh.material.forEach(m => m?.dispose?.());
      else mesh.material?.dispose?.();
    }
  }
  function applyPlateText(plateText) {
    if (!plateText) return;
    if (rig?.plates) rig.plates.userData.setText(plateText);
    else if (twoWheelerRig?.plates) twoWheelerRig.plates.userData.setText(plateText);
    else streetVisual?.userData.setPlateText?.(plateText);
  }
  function applyVehicleAppearance(appearance) {
    clearAttachedDecals();
    car.appearance = appearance || null;
    if (!appearance) return;
    if (appearance.plateText) {
      car.plateText = appearance.plateText;
      applyPlateText(appearance.plateText);
    }
    const target = streetVisual || twoWheelerRig?.lean || rig?.tilt;
    if (streetVisual && VEHICLE_FAMILIES[streetData?.model]) {
      streetDecals = createTrafficDecalVisual(streetData.model, appearance);
      streetDecals.root.name = 'street-decal-visual';
      streetVisual.add(streetDecals.root);
      return;
    }
    if (target && Array.isArray(appearance.decals)) {
      for (const decalSpec of appearance.decals) {
        const partTarget = decalSpec.targetComponent && movingParts.getObject(decalSpec.targetComponent);
        const mesh = attachDecalToTarget(partTarget || target, decalSpec);
        if (mesh) attachedDecals.push(mesh);
      }
    }
  }
  function applyVehicleVisibility() {
    if (rig?.root) rig.root.visible = vehicleVisible && ((!streetVisual && !twoWheelerRig) || previewing) && !interiorActive;
    if (streetVisual) streetVisual.visible = vehicleVisible && !previewing && !twoWheelerRig && !interiorActive;
    if (twoWheelerRig?.root) twoWheelerRig.root.visible = vehicleVisible && !previewing && !interiorActive;
  }
  function clearStreetVisual() {
    if (!streetVisual) return;
    clearAttachedDecals();
    streetVisual.userData.disposePlate?.();
    scene.remove(streetVisual);
    streetVisual.traverse(node => { if (node.isInstancedMesh) node.dispose(); });
    for (const geometry of streetVisual.userData.ownedGeometries || []) geometry.dispose();
    streetVisual = null;
    streetData = null;
    applyVehicleVisibility();
  }
  function dismountTwoWheeler() {
    if (!twoWheelerRig) return false;
    clearAttachedDecals();
    twoWheelerRider?.dispose();
    twoWheelerRider = null;
    twoWheelerRig.dispose();
    twoWheelerRig = null;
    twoWheelerModelId = null;
    twoWheelerProfile = null;
    twoWheelerOptions = null;
    car.capabilities = null;
    car.riderPosture = null;
    if (curLook) applyPreset(curLook.type);
    applyVehicleVisibility();
    return true;
  }
  function mountTwoWheeler(modelId, options = {}) {
    const profile = getTwoWheelerDrivingProfile(modelId);
    if (!profile) return null;
    dismountTwoWheeler();
    clearStreetVisual();
    const model = getTwoWheelModel(modelId);
    const plateText = options.plateText || generatePlateText(`two-wheel:${options.vehicleId || modelId}`);
    const tw = buildTwoWheeler(modelId, { ...options, plateText });
    twoWheelerRig = tw;
    twoWheelerModelId = modelId;
    twoWheelerProfile = profile;
    twoWheelerOptions = { ...options, plateText };
    car.plateText = plateText;
    if (!model.capabilities.supportsStanding && tw.riderAnchors?.seat) {
      twoWheelerRider = attachSeatSprite(tw.lean, { own: true, seat: tw.riderAnchors.seat });
    }
    T.nG = 1; T.cvt = true;
    T.gearV = [0, profile.maxSpeed * SS];
    T.gearA = [0, profile.accel * SS];
    T.brake = profile.brake * SS;
    T.lock = profile.maxSteer;
    const categoryGrip = model.category === 'motorcycle' ? 1.1 : model.category === 'bicycle' ? 2.1 : model.category === 'e-scooter' ? 1.8 : 1.45;
    T.aGrip = clamp(profile.accel * categoryGrip * SS, 6, 18);
    T.aDrift = T.aGrip * (model.category === 'motorcycle' ? 0.7 : 0.76);
    T.kGrip = T.aGrip * 1.35; T.kDrift = Math.max(1.2, T.kGrip * 0.2);
    T.lockV = Math.max(7, profile.maxSpeed * 0.38); T.sigMax = profile.maxSteer;
    T.bankMax = Math.max(0.2, profile.maxLean); T.bankGain = profile.maxLean * 0.075;
    T.tipGrip = 0.06; T.R = model.wheelRadius * 1.45;
    wheelieProfile = getWheelieProfile(modelId);
    T.bike = true; T.wheelie = wheelieProfile.maxAngle; T.wheelV = wheelieProfile.maxSpeed;
    T.L = model.wheelbase; T.AXLE = model.wheelbase * 0.5;
    car.gear = 1;
    scene.add(tw.root);
    if (rig?.root) {
      tw.root.position.copy(rig.root.position);
      tw.root.rotation.y = rig.root.rotation.y;
    } else {
      tw.root.position.set(car.x, groundY(car.x, car.z) + (car.lift || 0), car.z);
      tw.root.rotation.y = car.th || 0;
    }
    car.capabilities = tw.capabilities;
    car.riderPosture = tw.posture;
    if (tw.capabilities?.hasCockpit === false) hideCockpit();
    applyVehicleVisibility();
    return tw;
  }
  function setStreetVisual(data) {
    if (!data?.geometry || !data.material) { clearStreetVisual(); return; }
    const geometry = data.wheelRadius || data.geometry.attributes.panelSlot ? data.geometry.clone() : data.geometry;
    if (data.wheelRadius) {
      geometry.setAttribute('wheelSpin', new THREE.InstancedBufferAttribute(new Float32Array([data.wheelSpin || 0]), 1));
      geometry.setAttribute('wheelSteer', new THREE.InstancedBufferAttribute(new Float32Array([data.wheelSteer || 0]), 1));
    }
    if (geometry.attributes.panelSlot) {
      const values = new Float32Array(4);
      writeTrafficPanelOverride(data.appearance, values);
      geometry.setAttribute('panelOverride', new THREE.InstancedBufferAttribute(values, 4));
    }
    clearStreetVisual();
    streetData = geometry === data.geometry ? data : { ...data, geometry };
    const root = new THREE.Group(), mesh = new THREE.InstancedMesh(geometry, data.material, 1);
    root.name = 'player-street-vehicle';
    const sc = data.scale;
    _streetScale.set(sc ? sc[0] : 1, sc ? sc[1] : 1, sc ? sc[2] : 1);
    _streetMat4.compose(_streetPos.set(0, 0, 0), _streetQuat.identity(), _streetScale);
    mesh.setMatrixAt(0, _streetMat4); mesh.setColorAt(0, data.color || _streetColor); mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false; root.add(mesh);
    root.userData.ownedGeometries = geometry === data.geometry ? [] : [geometry];
    for (const part of data.extras || []) {
      let geometry = part.geometry;
      if (!geometry || !part.material) continue;
      if (part.row !== undefined) {
        geometry = geometry.clone();
        geometry.setAttribute('row', new THREE.InstancedBufferAttribute(new Float32Array([part.row]), 1));
        root.userData.ownedGeometries.push(geometry);
      }
      const extra = new THREE.InstancedMesh(geometry, part.material, 1);
      extra.setMatrixAt(0, m); extra.instanceMatrix.needsUpdate = true; extra.frustumCulled = false; root.add(extra);
    }
    const plateText = data.plateText || data.appearance?.plateText || generatePlateText(`traffic:${data.trafficId || data.id || data.seed || data.model}`);
    car.plateText = plateText;
    const plateWidth = (data.width || 1.6) < 1 ? 0.16 : 0.46, plateHeight = plateWidth < 0.2 ? 0.05 : 0.12;
    const plateY = (data.height || 1.2) > 2.5 ? 0.65 : 0.5, halfLength = (data.length || 3.6) * 0.5;
    const frontPlate = { x: 0, y: plateY, z: halfLength + 0.025 }, rearPlate = { x: 0, y: plateY, z: -halfLength - 0.025 };
    const plates = attachLicensePlatePair(root, plateText, { front: frontPlate, rear: rearPlate, width: plateWidth, height: plateHeight });
    root.userData.setPlateText = text => plates?.userData.setText(text);
    root.userData.disposePlate = () => plates?.userData.dispose?.();
    scene.add(root); streetVisual = root; applyVehicleVisibility();
  }
  const flameOuter = new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flameInner = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flameGeo = (r, h) => { const g = new THREE.ConeGeometry(r, h, 10, 1, true); g.translate(0, h / 2, 0); g.rotateX(-PI / 2); return g; };
  const FLAME_O = flameGeo(0.1, 1), FLAME_I = flameGeo(0.05, 0.7);
  const lights = createVehicleLightingController();
  const movingParts = createMovingPartsController(MOVING_PART_PROFILES.car);
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const headLamps = [];
  const HEAD_G = new THREE.PlaneGeometry(...PLAYER_LIGHTING.front.lens);
  const HEAD_CASE_G = new THREE.BoxGeometry(...PLAYER_LIGHTING.front.housing);
  const HEAD_REFLECTOR_G = new THREE.PlaneGeometry(...PLAYER_LIGHTING.front.reflector);
  const HEAD_LENS_G = new THREE.PlaneGeometry(...PLAYER_LIGHTING.front.lens);
  const TAIL_CASE_G = new THREE.BoxGeometry(...PLAYER_LIGHTING.rear.housing);
  const TAIL_LENS_G = new THREE.PlaneGeometry(...PLAYER_LIGHTING.rear.lens);
  const headCaseMat = new THREE.MeshStandardMaterial({ color: '#171a20', roughness: 0.5, metalness: 0.24 });
  const headReflectorMat = new THREE.MeshStandardMaterial({ color: '#dfe6e8', roughness: 0.2, metalness: 0.7 });
  const headLensMat = new THREE.MeshPhysicalMaterial({ color: '#d9e9f1', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide });
  const tailCaseMat = new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.55, metalness: 0.18 });
  const tailLensMat = new THREE.MeshStandardMaterial({ color: '#8d2022', roughness: 0.2, metalness: 0.08, emissive: '#4b0809', emissiveIntensity: 0.12 });
  const leftIndMat = new THREE.MeshBasicMaterial({ color: '#ff9b1a', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const rightIndMat = new THREE.MeshBasicMaterial({ color: '#ff9b1a', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const leftIndLamps = [];
  const rightIndLamps = [];
  const IND_G = new THREE.BoxGeometry(0.09, 0.06, 0.04);
  const brakeMat = new THREE.MeshBasicMaterial({ color: '#ff1a10', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const brakeLamps = [];   // their meshes: left out of the draw while the lamps are dark (opacity 0 draws nothing, but each was a draw and a change of material every frame)
  const BRAKE_G = new THREE.PlaneGeometry(0.15, 0.07);
  const reverseMat = new THREE.MeshBasicMaterial({ color: '#f4f8ff', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const reverseLamps = [];
  const REV_G = new THREE.PlaneGeometry(0.08, 0.055);
  const EXH_PIPE_G = (() => { const g = new THREE.CylinderGeometry(0.055, 0.065, 0.28, 12); g.rotateX(PI / 2); return g; })();
  const EXH_BORE_G = (() => { const g = new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10); g.rotateX(PI / 2); return g; })();
  const EXH_RIM_G = new THREE.TorusGeometry(0.054, 0.009, 6, 14);
  const exhaustSteelMat = new THREE.MeshStandardMaterial({ color: '#c4cad2', roughness: 0.28, metalness: 0.85 });
  const exhaustBoreMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.9, metalness: 0.1 });
  const panelFallbackMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.45, metalness: 0.35 });
  const panelTrimMat = new THREE.MeshStandardMaterial({ color: '#191c22', roughness: 0.72, metalness: 0.2 });
  const engineBlockMat = new THREE.MeshStandardMaterial({ color: '#7c848e', roughness: 0.42, metalness: 0.72 });
  const engineAccentMat = new THREE.MeshStandardMaterial({ color: '#b82820', roughness: 0.5, metalness: 0.3 });
  const cargoCarpetMat = new THREE.MeshStandardMaterial({ color: '#262930', roughness: 0.92, metalness: 0.05 });
  const runtimeDisposables = [];
  let engineBay = null, cargoBay = null;
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(160,210,255,0.7)'); gr.addColorStop(0.6, 'rgba(255,140,40,0.25)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  glow.visible = false;
  let flames = [], rearZ = 0.7, rearTrack = 0.66, hornCustom = false, stripped = false, holdSimFlag = false, swapLock = false, events = null;


  // tyre smoke: one Points object with a ring buffer of puffs
  const SMOKE_N = 56;
  const smoke = (() => {
    const pos = new Float32Array(SMOKE_N * 3), life = new Float32Array(SMOKE_N).fill(1), size = new Float32Array(SMOKE_N);
    const vel = new Float32Array(SMOKE_N * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float aLife; attribute float aSize; uniform float uScale; varying float vLife;\nvoid main(){ vLife=aLife; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*(1.0+aLife*2.2)*uScale/max(0.5,-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float vLife;\nvoid main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=(1.0-smoothstep(0.35,1.0,r))*(1.0-vLife)*0.42*step(vLife,0.999); if(a<0.01) discard; gl_FragColor=vec4(vec3(0.82,0.8,0.78),a); }',
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
    return { pts, pos, life, size, vel, i: 0, mat };
  })();
  function puff(x, y, z, vx, vz, sz) {
    const s = smoke, i = s.i; s.i = (i + 1) % SMOKE_N;
    s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z;
    s.vel[i * 3] = vx; s.vel[i * 3 + 1] = 0.7 + Math.random() * 0.5; s.vel[i * 3 + 2] = vz;
    s.life[i] = 0; s.size[i] = sz;
    s.pts.visible = true; s.pts.geometry.attributes.position.needsUpdate = true; s.pts.geometry.attributes.aLife.needsUpdate = true; s.pts.geometry.attributes.aSize.needsUpdate = true;   // a puff made after this frame's update (the events, the dump) is drawn in this frame all the same
  }

  // ---------- state ----------
  const car = {
    x: 0, z: 0, th: 0, vx: 0, vz: 0, vf: 0, steer: 0, roll: 0, pitch: 0, lastVf: 0, lift: 0,
    w: 0, sIn: 0, thr: 0, slip: 0, drift: 0, rpm: 0.15, gear: 1, shiftT: 0, nos: 0.6, nosMax: 1.8, nosAmt: 0, nosOn: false, nosLock: false, nosFreeT: 0,
    psiPrev: 0, psiDot: 0, dLatch: 0, ax: 0, ay: 0, braking: false, scrape: 0, tip: 0, livery: 'blu', type: 'calessino', kind: 'lapa',
    hop: 0, hopV: 0, gripLoss: 0, kickT: 0, kickSgn: 0, skid: 0,   // road wear: bounce spring, grip lost to a pothole, forced two-wheel lean / high-side, tyre scrub 0..1
    lean: 0,           // signed visual lean -1..1 (lapa: tip * side, bike: bank). net.js sends this.
    bank: 0, bankV: 0, wheelie: 0, hsT: 0, hsSgn: 0, hsCool: 0, spin: 0, bass: 0,   // bikes
    lightsOn: false, highBeam: false, lights, movingParts,
    capabilities: null, riderPosture: null, appearance: null, plateText: null,
  };
  let ticks = 0, seenTicks = 0, idleFrames = 99;
  let hitMag = 0, hitId = 0, nosStartId = 0;

  function nearestRoad(x, z) {
    let best = null, bd = Infinity;
    for (const v of roadVerts) { const d = (v[0] - x) ** 2 + (v[1] - z) ** 2; if (d < bd) { bd = d; best = v; } }
    return best;
  }
  function placeAt(x, z, th) {   // th given: exactly there, facing th (test link ?at=x,z,th: the stadium's pitch, a roof...); else on the nearest road vertex
    const v = th === undefined ? nearestRoad(x, z) : [x, z, th];
    Object.assign(car, { x: v[0], z: v[1], th: v[2], vx: 0, vz: 0, vf: 0, steer: 0, w: 0, sIn: 0, slip: 0, drift: 0, dLatch: 0, gear: 1, shiftT: 0, psiDot: 0, scrape: 0, hop: 0, hopV: 0, gripLoss: 0, kickT: 0, skid: 0, bank: 0, bankV: 0, wheelie: 0, hsT: 0, hsCool: 0 });
    camState.init = false;
    sphere.reset(); air.reset(); water.reset();
  }

  // ---------- collision ----------
  // Two circles along the car against the building wall segments. A contact is resolved with an
  // impulse (small bounce, tangential friction so the car scrapes along instead of stopping, a bit of
  // yaw) and a position push. Called on sub-steps of at most 0.35 m so nothing can tunnel.
  const I_YAW = 1.7;
  // ground under the classic model's car: the terrain, or the bridge deck / tunnel floor it is on (hooks.level, src/bridges.js); car.deck is its height over the terrain
  const gB = (x, z) => { if (hooks.level && car.deck) { const y = hooks.level(x, z, groundY(car.x, car.z) + car.deck + 0.3); if (y === y) return y; } return groundY(x, z); };
  function collide(prevX = car.x, prevZ = car.z) {
    const sn = Math.sin(car.th), cs = Math.cos(car.th);
    let touched = false;
    for (const sgn of [1, -1]) {
      const a = T.AXLE * sgn;
      const cx = car.x + sn * a, cz = car.z + cs * a;
      const pcx = prevX + sn * a, pcz = prevZ + cs * a;
      let px = 0, pz = 0;
      const minX = Math.min(pcx, cx) - T.R, maxX = Math.max(pcx, cx) + T.R;
      const minZ = Math.min(pcz, cz) - T.R, maxZ = Math.max(pcz, cz) + T.R;
      walls2d.query(minX, minZ, maxX, maxZ, s => {
        if (s.lv !== undefined && (Math.abs(groundY(car.x, car.z) + (car.deck || 0) - s.lv) > 2.6 || car.vault > 0)) return;   // a parapet or tunnel wall on another level, or a car in the air
        if (car.flying && s.lv === undefined && car.fy > (s.top !== undefined ? s.top : groundY((s[0] + s[2]) * 0.5, (s[1] + s[3]) * 0.5) + 4) - 1.2) return;   // flying: a wall stops the lapa only below its top (as in src/vehicle-sphere.js)
        const curCx = cx + px, curCz = cz + pz;
        if (!resolveVehicleWallContact2D(pcx, pcz, curCx, curCz, T.R, s, _classicScratch)) return;
        const nx = _classicScratch.nx, nz = _classicScratch.nz, push = _classicScratch.pen;
        if (s.fn && hooks.breakFence) { const vs = -(car.vx * nx + car.vz * nz); if (vs > 0 && hooks.breakFence(s, vs, nx, nz, car)) return; }   // a fence panel: smashed above a speed (src/fences.js)
        // a jump bridge (LANDMARK_ZONES in src/bridges.js): fast and fairly square on, the parapet is vaulted and the car flies off the deck
        if (s.jump && Math.hypot(car.vx, car.vz) > 11 && (car.vx * nx + car.vz * nz) < -4.5) { car.vault = 2.5; car.dfv = 2.5; return; }
        px += nx * push; pz += nz * push;
        touched = true;
        hooks.onContact?.('veh-wall-classic', curCx, groundY(car.x, car.z) + (car.deck || 0), curCz, nx, nz, push);
        // velocity of the contact point: translation plus yaw about the centre (lateral = l = (cs, -sn))
        const lx = cs, lz = -sn;
        const vpx = car.vx + car.w * a * lx, vpz = car.vz + car.w * a * lz;
        const vn = vpx * nx + vpz * nz;
        if (vn < 0) {
          const ln = lx * nx + lz * nz, arm = a * ln;
          const inv = 1 + arm * arm / I_YAW;
          const j = -(1 + 0.16) * vn / inv;
          car.vx += j * nx; car.vz += j * nz; car.w += clamp(j * arm / I_YAW * 0.7, -1.6, 1.6);
          // scrape: friction along the wall, never more than a fraction of the normal impulse
          const tx = -nz, tz = nx, vt = (car.vx + car.w * a * lx) * tx + (car.vz + car.w * a * lz) * tz;
          const jt = clamp(-vt, -0.3 * j, 0.3 * j);
          car.vx += jt * tx; car.vz += jt * tz;
          if (-vn > hitMag) hitMag = -vn;
        }
      });
      car.x += px; car.z += pz;
    }
    car.w = clamp(car.w, -3.2, 3.2);
    const [x0, z0, x1, z1] = hooks.bounds; // world streaming (src/world.js) widens this to the whole city; defaults to D.bounds
    if (car.x < x0 || car.x > x1) { car.x = clamp(car.x, x0, x1); car.vx = 0; }
    if (car.z < z0 || car.z > z1) { car.z = clamp(car.z, z0, z1); car.vz = 0; }
    return touched;
  }

  // ---------- physics ----------
  const torque = r => r < 0.5 ? 0.7 + 0.6 * r : r < 0.82 ? 1 : 1 - 0.5 * (r - 0.82) / 0.18;

  // Test links: ?drive=KeyW,KeyD holds those keys; &freeze=2.5 stops the simulation after 2.5 s of driving (for screenshots).
  const qs = new URLSearchParams(location.search), freezeAt = qs.has('freeze') ? +qs.get('freeze') : -1;
  const SIDECAM = qs.has('sidecam') ? +qs.get('sidecam') || 4.5 : 0;
  let simT = 0, frozen = false;
  // the sphere model (src/vehicle-sphere.js, the default) replaces the yaw, grip, movement and wall response below; everything else is shared
  let SPHERE = qs.get('physics') !== 'classic';   // switchable at run time: api.setPhysics('classic' | 'sphere')
  const water = createWater({ car, sea });
  const sphere = createSphere({ car, T, walls2d, closestOnSeg, raisedMask, CURB, groundY, hooks, onHit: m => { if (m > hitMag) hitMag = m; }, waterAt: water.floorAt, rampAt: env.rampAt, onLand: hit => landed(hit) });
  const trails = createTrails({ scene });
  const air = createAir({ car, keys, input, groundY, floorAt: sphere.floorAt, roofAt: (x, z) => world ? world.roofAt(x, z) : NaN, detailAt: (x, z) => world ? world.detailAt(x, z) : 2, isWater: water.isWater, onEvent: (kind, a, b, x, z) => airEvent(kind, a, b, x, z) });
  if (qs.get('drive')) for (const k of qs.get('drive').split(',')) keys[k.length === 1 ? 'Key' + k.toUpperCase() : k] = true;
  let prevFlying = false;
  function physics(dt) {
    ticks++;
    if (frozen || holdSimFlag) return;
    if (freezeAt >= 0 && (simT += dt) >= freezeAt) { frozen = true; console.warn('[veh]', JSON.stringify({ type: car.type, vf: +car.vf.toFixed(1), wheelie: +car.wheelie.toFixed(2), pitch: +car.pitch.toFixed(2), bank: +car.bank.toFixed(2), tip: +car.tip.toFixed(2), ay: +car.ay.toFixed(1), gear: car.gear })); }
    const up = input ? input.getValue('accelerate') : (keys.KeyW || keys.ArrowUp ? 1 : 0);
    const down = input ? input.getValue('brake') : (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const sIn = input ? input.getAxis('steerRight', 'steerLeft') : ((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0));
    const hb = input ? input.isPressed('handbrake') : !!keys.Space;
    const nosKey = input ? input.isPressed('nitro') : (keys.ShiftLeft || keys.ShiftRight);

    // smoothed inputs (digital pads ramp in, opposite input flips quickly)
    const rate = sIn === 0 ? 10 : (car.sIn === 0 || Math.sign(sIn) === Math.sign(car.sIn) ? 6.5 : 13);
    car.sIn += (sIn - car.sIn) * Math.min(1, rate * dt);
    car.thr += ((up ? 1 : 0) - car.thr) * Math.min(1, 9 * dt);

    let sn = Math.sin(car.th), cs = Math.cos(car.th);
    let vf = car.vx * sn + car.vz * cs, vl = car.vx * cs - car.vz * sn;
    const v0 = Math.hypot(vf, vl);
    car.slip = v0 > 2 && vf > 0.5 ? clamp(Math.atan2(-vl, vf), -1.4, 1.4) : 0;   // + = nose left of the velocity

    // ----- nitro -----
    if (car.nosFreeT > 0) car.nosFreeT = Math.max(0, car.nosFreeT - dt);   // a miracle of the Santuzza (src/job-festino.js): the nitro never runs out for car.nosFreeT seconds
    const nosFree = (car.flying && car.agl > 1) || car.nosFreeT > 0;   // up in the air the nitro never runs out (src/vehicle-air.js)
    if (!nosKey || nosFree) car.nosLock = false;
    const nosWant = !!nosKey && (nosFree || (car.nos > 0.002 && !car.nosLock)) && vf > -1;
    if (nosKey && !nosFree && car.nos <= 0.002) car.nosLock = true;
    if (nosWant && !car.nosOn) nosStartId++;
    car.nosOn = nosWant;
    car.nosAmt += ((nosWant ? 1 : 0) - car.nosAmt) * Math.min(1, (nosWant ? 12 : 3) * dt);
    const nm = car.nosAmt;

    // ----- drift state -----
    const sa = Math.abs(car.slip);
    const against = sIn !== 0 && sa > 0.06 && Math.sign(sIn) !== Math.sign(car.slip);
    const brakeTurn = down && !up && vf > T.brakeTurnV && Math.abs(car.sIn) > 0.55;
    if (vf > T.driftV && (hb || brakeTurn)) car.dLatch = 0.35;
    car.dLatch = Math.max(0, car.dLatch - dt);
    let dT = 0;
    if (vf > T.driftV && (car.dLatch > 0 || (sa > (SPHERE ? 0.42 : 0.24) && !against))) dT = 1;
    car.drift += (dT - car.drift) * Math.min(1, (dT > car.drift ? 10 : 5) * dt);
    const d = car.drift;

    // ----- floats and wings (src/vehicle-water.js, src/vehicle-air.js): how wet we are, and the height while we fly -----
    water.step(dt);
    if (car.wings || car.flying) air.step(dt, SPHERE ? sphere.state.y : groundY(car.x, car.z) + car.lift);
    const wet = car.wet || 0, flying = !!car.flying;

    // ----- longitudinal -----
    const thrOn = up || nosWant;
    let g = car.gear;
    const vMul = (1 + (T.nosTop - 1) * nm) * (1 - (1 - WET_TOP) * wet);   // on the water the gears top out lower
    let aDrive = 0, brakeA = 0;
    if (car.shiftT > 0) car.shiftT -= dt;
    else {
      const r = Math.abs(vf) / (T.gearV[g] * vMul);
      if (g < T.nG && r > 0.95 && thrOn && vf > 0) { g++; car.shiftT = 0.1; }
      else if (g > 1 && r < 0.45) g--;
      car.gear = g;
    }
    let rr = Math.abs(vf) / (T.gearV[g] * vMul);
    car.braking = false;
    if (thrOn) {
      if (vf < -0.6) { brakeA = T.brake; car.braking = true; }
      else {
        aDrive = T.gearA[g] * torque(rr) * (car.shiftT > 0 ? 0 : 1) * (1 + (T.nosTorque - 1) * nm);
        if (rr > 1) aDrive *= Math.max(0, 1 - (rr - 1) * 25);
        aDrive += T.nosThrust * nm;
      }
    } else if (down) {
      if (vf > 0.6) { brakeA = T.brake; car.braking = true; }
      else if (vf > -T.reverseV) { aDrive = -T.reverseA; car.gear = g = 1; }
    }
    if (hb) brakeA += T.hbrake * (SPHERE ? 0.45 : 1);   // sphere: the handbrake is mostly a yaw flick and a grip cut, not a brake
    if (car.gripLoss > 0) { aDrive *= 1 - 0.4 * car.gripLoss; brakeA *= 1 - 0.5 * car.gripLoss; }   // e6: gravel, sand and grass (src/world.js drivePlayer) and potholes: the tyres spin and lock before they bite
    // in the air nothing rolls or brakes the engine, so the speed holds when the throttle is let go; on the water what is above the water top speed is dragged off
    const jumping = SPHERE && sphere.state.air;   // off a ramp (the sphere model): the wheels spin on nothing
    if (jumping) { aDrive *= 0.15; brakeA = 0; }
    const coast = flying || jumping ? 0.25 + 0.5 * T.drag * vf * vf : (thrOn ? 0 : 1.1 * SS) + T.roll + T.drag * vf * vf + wet * 0.55 * Math.max(0, Math.abs(vf) - WET_TOP * T.gearV[T.nG]);
    // Gravity along the slope: the Cassaro really does climb towards Porta Nuova.
    const slope = flying ? 0 : (gB(car.x + sn * 1.2, car.z + cs * 1.2) - gB(car.x - sn * 1.2, car.z - cs * 1.2)) / 2.4;
    vf += (aDrive - 9.81 * slope) * dt;
    if (flying && car.agl > 3 && vf > AIR_CAP) vf -= (vf - AIR_CAP) * Math.min(1, 4 * dt);   // the tile streamer cannot build the city faster than this (measured, see CAP in src/vehicle-air.js)
    const resist = (brakeA + coast) * dt;
    vf = Math.abs(vf) <= resist ? 0 : vf - Math.sign(vf) * resist;
    // rpm for the gauge and the engine sound
    rr = Math.abs(vf) / (T.gearV[g] * vMul);
    const rpmT = T.cvt ? clamp(0.3 + 0.45 * Math.max(car.thr, car.nosAmt) + 0.25 * rr, 0.14, 1.02) : clamp(Math.max(0.16 + 0.12 * car.thr, rr), 0.14, 1.02) * (car.shiftT > 0 ? 0.88 : 1);
    car.rpm += (rpmT - car.rpm) * Math.min(1, 14 * dt);
    car.ax += ((vf - car.lastVf) / dt - car.ax) * Math.min(1, 8 * dt);
    car.lastVf = vf;

    // nitro bar: burns while boosting, refills with speed and (a lot) with drifting; a stigghiola overcharges it past 1 (up to car.nosMax), which only burns off, never refills
    if (nosWant && !nosFree) car.nos = Math.max(0, car.nos - dt / T.nosTime);
    else {
      const sp01 = clamp(vf / (28 * SS), 0, 1);
      if (car.nos < 1) car.nos = Math.min(1, car.nos + (T.nosSpeedFill * sp01 + T.nosDriftFill * d * clamp(sa / 0.35, 0, 1) * clamp(vf / 10, 0, 1)) * dt);
    }

    // rebuild world velocity after the drive forces
    car.vx = sn * vf + cs * vl; car.vz = cs * vf - sn * vl;

    if (SPHERE) sphere.step(dt, { hb, d, against });
    else {
      // ----- yaw -----
      const v1 = Math.hypot(car.vx, car.vz);
      const delta = T.lock / (1 + (v1 / T.lockV) ** 2);
      const wCap = T.aGrip * 0.92 * (1 - T.tipGrip * car.tip) * (1 - 0.75 * car.gripLoss) / Math.max(Math.abs(vf), 3);
      const wheelLift = T.bike && wheelieProfile.maxAngle > 1e-4 ? clamp(car.wheelie / wheelieProfile.maxAngle, 0, 1) : 0;
      const wN = clamp(vf * Math.tan(delta * car.sIn) / T.L, -wCap, wCap) * (1 - 0.5 * wheelLift);
      let wT = wN;
      if (d > 0.01) {
        const psiV = Math.atan2(car.vx, car.vz);
        if (v1 > 3) car.psiDot += (wrap(psiV - car.psiPrev) / dt - car.psiDot) * Math.min(1, 25 * dt); else car.psiDot = 0;
        car.psiPrev = psiV;
        let sigT;
        if (against) sigT = 0;                                   // counter-steer: straighten up
        else if (sIn !== 0) sigT = car.sIn * T.sigMax;           // steering into the slide sets the angle
        else sigT = car.slip * (1 - (up ? 0.45 : 1.1) * dt);     // hands off: the angle holds, then fades
        const wD = car.psiDot + 5.5 * wrap(sigT - car.slip);
        wT = lerp(wN, clamp(wD, -2.8, 2.8), d);
      } else car.psiPrev = Math.atan2(car.vx, car.vz);
      car.w += (wT - car.w) * Math.min(1, (d > 0.5 ? 9 : 12) * dt);
      car.th += car.w * dt;
      car.steer += (clamp(car.sIn * 0.5 - car.slip * 0.8 * d, -0.62, 0.62) - car.steer) * Math.min(1, 12 * dt);

      // ----- grip: rotate the velocity towards the nose at a capped rate, scrub speed while sliding -----
      sn = Math.sin(car.th); cs = Math.cos(car.th);
      let v = Math.hypot(car.vx, car.vz);
      if (v > 0.3) {
        let psi = Math.atan2(car.vx, car.vz);
        const fwd = car.vx * sn + car.vz * cs >= 0;
        const e = wrap((fwd ? car.th : car.th + PI) - psi);
        const wetG = 1 - WET_GRIP * wet, aCap = lerp(T.aGrip, T.aDrift, d) * (1 - T.tipGrip * car.tip) * (1 - 0.75 * car.gripLoss) * wetG, kG = lerp(T.kGrip, T.kDrift, d) * wetG;
        const rMax = aCap / Math.max(v, 4);
        let dpsi = clamp(e * kG, -rMax, rMax) * dt;
        if (Math.abs(dpsi) > Math.abs(e)) dpsi = e;
        psi += dpsi;
        v = Math.max(0, v - (T.scrubDrift * d + T.scrubSlip * Math.abs(Math.sin(e))) * dt);
        car.vx = Math.sin(psi) * v; car.vz = Math.cos(psi) * v;
      }

      // ----- move with sub-steps <= 0.28m, passing previous position for swept anti-tunneling -----
      const n = Math.max(1, Math.min(14, Math.ceil(v * dt / 0.28)));
      const sdt = dt / n;
      let touched = false;
      for (let i = 0; i < n; i++) {
        const ox = car.x, oz = car.z;
        car.x += car.vx * sdt; car.z += car.vz * sdt;
        if (collide(ox, oz)) touched = true;
      }
      car.scrape = touched ? Math.hypot(car.vx, car.vz) : 0;

    }

    sn = Math.sin(car.th); cs = Math.cos(car.th);
    car.vf = car.vx * sn + car.vz * cs;
    car.ay += (car.w * car.vf - car.ay) * Math.min(1, 10 * dt);

    // Body sits on the terrain, plus cosmetic weight transfer: roll out of the corner, dive and squat.
    const lx = cs, lz = -sn;
    const side = SPHERE ? sphere.state.side : (gB(car.x + lx * 0.8, car.z + lz * 0.8) - gB(car.x - lx * 0.8, car.z - lz * 0.8)) / 1.6;
    if (T.bike) {
      // Lean into corners. Give a small lift on launch, with a larger lift on request.
      const bt = clamp(car.ay * T.bankGain, -T.bankMax, T.bankMax) * sstep(1.5, 5, Math.abs(vf));
      car.bankV += (-90 * (car.bank - bt) - 12 * car.bankV) * dt; car.bank += car.bankV * dt; car.bank = clamp(car.bank, -1.1, 1.1);
      stepWheelie(car, wheelieProfile, {
        speed: vf, throttle: Math.max(car.thr, car.nosAmt), requested: (input ? input.isPressed('wheelie') : !!keys.KeyX) && !!up,
        braking: !!down || hb || car.braking, wet: wet > 0.05, airborne: flying || jumping, steer: car.sIn,
      }, dt, wheelieOutput);
      car.wheelie = wheelieOutput.angle;
      if (wheelieOutput.landing) {
        car.hopV = Math.min(2.6, car.hopV + wheelieOutput.landingImpulse);
        sfx('thump', clamp(0.22 + wheelieOutput.landingImpulse * 0.35, 0.22, 0.65));
      }
      // high-side: a big pothole hit (roadwear sets kickT) dips the bike, then flicks it hard to the other side; it never falls over
      car.hsCool -= dt;
      if (car.hsT > 0) {
        const t0 = car.hsT; car.hsT -= dt; car.gripLoss = Math.max(car.gripLoss, 0.55);
        if (t0 > 0.8 && car.hsT <= 0.8) { car.bankV -= car.hsSgn * 7.5; car.w += -car.hsSgn * 1.4; car.vx *= 0.84; car.vz *= 0.84; car.hopV = Math.min(2.6, car.hopV + 1.2); cam.trauma = Math.max(cam.trauma, 0.85); }
      } else if (car.kickT > 0.3 && vf > 7 && car.hsCool <= 0) {
        car.hsT = 1.1; car.hsSgn = car.kickSgn || (Math.random() < 0.5 ? 1 : -1); car.hsCool = 2.5; car.bankV += car.hsSgn * 3.2;
      }
      const wheelieTip = wheelieProfile.enabled ? clamp(car.wheelie / Math.max(0.01, wheelieProfile.maxAngle), 0, 1) : 0;
      car.tip += (wheelieTip - car.tip) * Math.min(1, 8 * dt);   // "two wheels" for the missions bonus is the wheelie
      car.lean = clamp(car.bank / T.bankMax, -1, 1);
    } else {
      const tipT = Math.max(clamp((Math.abs(car.ay) - T.tipA0) / T.tipA1, 0, 1) * sstep(7, 12, Math.abs(vf)) * (1 - 0.8 * d), car.kickT);
      car.tip += (tipT - car.tip) * Math.min(1, (tipT > car.tip ? 7 : 4) * dt);
      const sg = Math.abs(car.ay) < 1 && car.kickT > 0 ? car.kickSgn : Math.sign(car.ay);
      car.lean = car.tip * sg;
    }
    // in the air the lapa banks into its turns (a left turn rolls it left, the other way round to a lapa on the road) and its nose follows the climb
    const rollT = flying ? -car.sIn * 0.5 : clamp(car.ay * T.rollGain, -T.rollMax, T.rollMax) + Math.atan(side) * (T.bike ? 0.4 : 1);
    const pitchT = flying ? -clamp(car.fvy * 0.03, -0.5, 0.42) : SPHERE && sphere.state.air ? -clamp(Math.atan2(sphere.state.fv, Math.max(6, Math.abs(vf))), -0.5, 0.5) : clamp(-car.ax * T.pitchK, -T.pitchMax, T.pitchMax) - Math.atan(SPHERE ? sphere.state.slopeF : slope) - (T.bike ? 0 : car.wheelie);
    car.roll += (rollT - car.roll) * Math.min(1, 7 * dt);
    car.pitch += (pitchT - car.pitch) * Math.min(1, 7 * dt);
    if (!SPHERE) {   // the sphere model sets car.lift (and car.deck) itself
      // a bridge deck or tunnel floor under the car (hooks.level): car.deck is its height over the terrain; leaving it sideways or off the end is a free fall
      const gb = groundY(car.x, car.z);
      if (prevFlying && !flying && hooks.level) { const l = hooks.level(car.x, car.z, car.fy + 1.2); if (l === l) car.deck = l - gb; }   // touched down on a bridge deck: the deck logic below takes over from its height
      const tele = car.px !== undefined && Math.hypot(car.x - car.px, car.z - car.pz) > 6;   // placed somewhere new: take the highest deck there
      const d0 = tele ? 0 : (car.deck || 0), ly = hooks.level ? hooks.level(car.x, car.z, tele ? 1e9 : gb + d0 + 0.3) : NaN, tgt = ly === ly ? ly - gb : 0;
      car.px = car.x; car.pz = car.z;
      if (tele) car.deck = tgt;
      if (car.vault > 0) car.vault -= dt;
      if (tele) { car.dfv = 0; car.vault = 0; car.lift = car.deck + (raisedMask(car.x, car.z) ? CURB : 0); }
      else if (tgt >= d0 - 0.6 && !(car.vault > 1.8)) { car.deck = d0 + (tgt - d0) * Math.min(1, 20 * dt); car.dfv = 0; }
      else { car.dfv = (car.dfv || 0) - 22 * dt; car.deck = Math.max(tgt, d0 + car.dfv * dt); if (car.deck <= tgt + 0.01) { car.dfv = 0; car.vault = 0; } }
      if (Math.abs(car.deck) < 0.002) car.deck = 0;
      const wf = water.floorAt(car.x, car.z);   // wings and floats (the sphere model does this itself): on floats the body rides the water, in flight the height is the air module's
      if (wf === wf && wf > gb && !flying) car.lift += (wf - gb - car.lift) * Math.min(1, 12 * dt);
      else car.lift += ((raisedMask(car.x, car.z) ? CURB : 0) + car.deck - car.lift) * Math.min(1, 25 * dt);
      if (flying) { car.lift = car.fy - gb; car.deck = 0; car.dfv = 0; car.vault = 0; }
      if (hooks.fall) hooks.fall(car, { y: gb + car.deck, air: (car.dfv || 0) < -1 && car.deck > tgt + 0.5 });
      if (hooks.tick) hooks.tick(dt);   // smashed fence panels in flight (src/fences.js)
    }
    if (!flying) car.agl = 0;
    prevFlying = flying;
    // road wear (src/roadwear.js): bounce spring after a pothole, grip and forced lean fade, and how hard the rear tyres scrub
    car.hopV += (-170 * car.hop - 8 * car.hopV) * dt; car.hop += car.hopV * dt;
    car.gripLoss = Math.max(0, car.gripLoss - dt / 0.7); car.kickT = Math.max(0, car.kickT - dt / 0.9);
    car.skid = vf > 3 ? Math.max(d * clamp((sa - 0.1) * 4, 0, 1), hb ? 0.9 : 0, brakeA >= T.brake && vf > 9 ? clamp((vf - 9) / 10, 0, 1) * 0.8 : 0) : 0;
    car.spin += car.vf * dt / (rig ? rig.A.wheelR : 0.23);
  }


  // events of the air module (src/vehicle-air.js): a hop and dust on take-off and touch-down, the driver's line as a balloon
  function airEvent(kind, a, b, x, z) {
    if (kind === 'say') {
      dispatchEvent(new CustomEvent('pd-shout', { detail: { x: car.x, y: groundY(car.x, car.z) + car.lift + 2.7, z: car.z, text: a, follow: () => ({ x: car.x, y: groundY(car.x, car.z) + car.lift + 2.7, z: car.z }) } }));
      return;
    }
    const hit = kind === 'land' ? a : 1;
    car.hopV = Math.min(2.6, car.hopV + 0.5 + 0.12 * hit);
    cam.trauma = Math.max(cam.trauma, kind === 'land' ? clamp(0.1 + hit / 22, 0, 0.7) : 0.2);
    if (kind === 'land') sfx(b === 'water' ? 'splash' : 'thump', clamp(0.3 + hit / 10, 0.3, 1.2));
    if (b !== 'water' && !(kind === 'up' && car.wet > 0.5)) {   // dust at the wheels
      const y = groundY(car.x, car.z) + car.lift + 0.15, sn = Math.sin(car.th), cs = Math.cos(car.th);
      for (let i = 0; i < 10; i++) { const sg = i % 2 ? 1 : -1, r = 0.3 + Math.random() * 0.5; puff(car.x - sn * rearZ + cs * rearTrack * sg, y, car.z - cs * rearZ - sn * rearTrack * sg, cs * sg * r * 2 + (Math.random() - 0.5), -sn * sg * r * 2 + (Math.random() - 0.5), 1.0 + Math.random() * 0.8); }
    }
    if (kind === 'land' && hit > 8) { car.vx *= 0.7; car.vz *= 0.7; }   // a hard landing (fast and steep) costs speed, never the lapa
  }

  // touch-down after a ramp (src/ramps.js, the sphere model's air): the body bounces, the camera shakes, a thump and dust, and a very hard one costs some speed
  function landed(hit) {
    airEvent('land', Math.min(hit, 8), 'ground');
    if (hit > 12) { const k = 1 - Math.min(0.2, (hit - 12) * 0.02); car.vx *= k; car.vz *= k; }
  }

  // A wheel dropped into a pothole (src/roadwear.js): s = severity (about 0.1 small hole, 1 big hole at speed), side +1 left / -1 right,
  // pitch +1 front wheel (nose dips) / -1 rear. Bounces the body and camera; the caller handles speed, yaw, grip and tipping.
  function bump(s, side = 0, pitch = 0) {
    s = clamp(s, 0, 1.6);
    car.hopV = Math.min(2.2, car.hopV + 0.35 + 1.0 * s);
    car.pitch += pitch * 0.035 * s; car.roll += side * 0.05 * s;
    cam.trauma = Math.max(cam.trauma, Math.min(0.85, 0.12 + 0.5 * s));
  }

  // ---------- nitro bar (own DOM element, outside the HUD corners) ----------
  const nosEl = document.createElement('div');
  nosEl.className = 'nosbar'; nosEl.hidden = true;
  nosEl.innerHTML = '<span class="nosbar-l">NOS</span><span class="nosbar-t"><i></i><b></b></span>';
  document.body.appendChild(nosEl);
  const nosFill = nosEl.querySelector('i'), nosOver = nosEl.querySelector('b');
  let nosShown = -1, overShown = -1, nosHidden = true;

  // ---------- camera ----------
  const camState = { mode: 0, init: false, pos: new THREE.Vector3() };
  let cockpit = null, carCabin = null, busCabin = null, tablet = null, phone = null, mirrors = null, lastCameraMode = null, interiorActive = false;
  const carCameraNames = ['Esterna', 'Interna', 'Cofano', 'Distante', 'Interna con tablet', 'Interna con specchietti', 'Dall’alto'];
  const otherCameraNames = ['Esterna', 'Distante', 'Cofano', 'Dall’alto'];
  const carCameraEnglish = ['Chase', 'Cockpit', 'Hood', 'Far chase', 'Cockpit with tablet', 'Cockpit with mirrors', 'Top-down'];
  const otherCameraEnglish = ['Chase', 'Far chase', 'Hood', 'Top-down'];
  // Model-space driver eye, below the roof and behind the front glass.
  // The taxi and the two police models use the same sedan shell.
  const sedanEye = { x: 0.34, y: 1.24, z: -0.28 };
  const busEye = { x: 0.64, y: 2.26, z: 4.62 };
  const streetCockpitEyes = new Map([
    ['panda', { x: 0.31, y: 1.33, z: -0.33 }],
    ['punto', { x: 0.32, y: 1.27, z: -0.22 }],
    ['smart', { x: 0.28, y: 1.34, z: 0.02 }],
    ['taxi', sedanEye], ['polizia', sedanEye], ['carab', sedanEye],
    ['bus', busEye], ['teamBus', busEye],
    ...Object.entries(VEHICLE_FAMILIES).map(([id, family]) => {
      const [x, y, z] = defineChassisReference(family).cockpit.driverEye;
      return [id, { x, y, z }];
    }),
  ]);
  function cockpitAnchor() {
    if (!previewing && car.capabilities?.hasCockpit === false) return null;
    return streetData && !previewing ? streetCockpitEyes.get(streetData.model) : rig?.A?.cockpitEye;
  }
  const camClear = createCameraClear({ scene, groundY });
  const cam = { pull: 1, ang: 0, fov: baseFov, trauma: 0, kick: 0, mom: 0, nosEnv: 0, roll: 0, t: 0, lastNosId: 0, lastHit: 0, look: new THREE.Vector3(), up: new THREE.Vector3() };
  function wallHit(x0, z0, x1, z1) {
    let tMin = 1;
    walls2d.query(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), s => {
      if (s.lv !== undefined) return;   // parapets and tunnel walls never block the camera
      const rx = x1 - x0, rz = z1 - z0, sx = s[2] - s[0], sz = s[3] - s[1], den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) return;
      const t = ((s[0] - x0) * sz - (s[1] - z0) * sx) / den, u = ((s[0] - x0) * rz - (s[1] - z0) * rx) / den;
      if (t >= 0 && t < tMin && u >= 0 && u <= 1) tMin = t;
    });
    return tMin;
  }
  const _p = new THREE.Vector3(), _c = new THREE.Vector3();
  function normalizeCameraMode(mode, carViews) {
    const index = Math.max(0, Math.trunc(mode) || 0);
    if (carViews) return index % carCameraNames.length;
    if (index === 6) return 3;
    return index < otherCameraNames.length ? index : 0;
  }
  function cycleCamera() {
    if (car.onFoot) { resetFootView(); return; }
    const carViews = !!cockpitAnchor();
    camState.mode = (normalizeCameraMode(camState.mode, carViews) + 1) % (carViews ? carCameraNames.length : otherCameraNames.length);
  }
  function resetFootView() {
    car.footViewHeading = car.th;
    car.footViewPitch = 0;
    if (!Number.isFinite(car.footCameraDistance)) car.footCameraDistance = PLAYER_CONTROLLER.camera.distance;
  }
  function turnFootView(yaw, pitch = 0) {
    car.footViewHeading = wrap(car.footViewHeading + yaw);
    car.footViewPitch = clamp((car.footViewPitch || 0) + pitch, PLAYER_CONTROLLER.camera.minPitch, PLAYER_CONTROLLER.camera.maxPitch);
  }
  function drawCockpitDisplays(renderer, radioView, now, drawPedestrians, minimap, street, units) {
    if (!cockpit?.visible) return;
    if (busCabin?.root.visible) busCabin.update(car, units);
    if (tablet?.root.visible) tablet.update(radioView);
    if (phone?.root.visible) phone.update(minimap, street, now);
    if (mirrors && cockpit?.visible) mirrors.prewarm?.(renderer, scene);
    if (mirrors?.root.visible) mirrors.render(renderer, scene, camera, car, cockpit, now, drawPedestrians);
  }
  function hideCockpit() {
    if (cockpit) cockpit.visible = false;
    if (interiorActive) { interiorActive = false; applyVehicleVisibility(); }
  }
  function updateCamera(dt) {
    dt = clamp(dt, 0, 0.1);
    cam.t += dt;
    const anchor = cockpitAnchor(), carViews = !!anchor;
    const busLength = anchor === busEye ? streetData.length : 0;
    const m = camState.mode = normalizeCameraMode(camState.mode, carViews);
    const walking = !!car.onFoot;
    const showMirrors = carViews && m === 5;
    const showDisplays = carViews && (m === 4 || showMirrors);
    const interior = !walking && carViews && (m === 1 || showDisplays);
    const overhead = !walking && m === (carViews ? 6 : 3);
    const interiorChanged = interior !== interiorActive;
    if (interiorChanged) { interiorActive = interior; applyVehicleVisibility(); }
    if (cockpit) cockpit.visible = interior;
    if (!walking && lastCameraMode !== m) {
      if (lastCameraMode !== null) {
        camState.pos.copy(camera.position);
        camState.init = !overhead && !(busLength && (interiorChanged || m === 2 || lastCameraMode === 2));
        const english = document.documentElement.lang === 'en';
        const names = carViews ? (english ? carCameraEnglish : carCameraNames) : (english ? otherCameraEnglish : otherCameraNames);
        const label = busLength && m === 2 ? (english ? 'Front' : 'Frontale') : names[m];
        dispatchEvent(new CustomEvent('pd-toast', { detail: { text: label, ms: 1500 } }));
      }
      lastCameraMode = m;
    }
    if (SIDECAM) { camera.position.set(car.x + Math.cos(car.th) * SIDECAM, groundY(car.x, car.z) + 0.9, car.z - Math.sin(car.th) * SIDECAM); camera.lookAt(car.x, groundY(car.x, car.z) + 0.8, car.z); camState.init = true; return; }
    const v = Math.hypot(car.vx, car.vz), sp01 = clamp(v / (32 * SS), 0, 1);
    if (hitId !== cam.lastHit) { cam.lastHit = hitId; cam.trauma = Math.max(cam.trauma, clamp(lastHitMag / 22, 0, 1) * 0.9); }
    if (nosStartId !== cam.lastNosId) { cam.lastNosId = nosStartId; cam.kick = 1; }
    cam.trauma = Math.max(0, cam.trauma - 1.6 * dt);
    cam.kick = Math.max(0, cam.kick - 2.8 * dt);
    cam.nosEnv += (car.nosAmt - cam.nosEnv) * Math.min(1, 6 * dt);

    // heading the camera follows: towards the direction of travel while sliding, lagging in turns
    let hT = walking ? car.footViewHeading : car.th;
    if (!walking && car.vf > 0 && v > 4) hT = car.th + wrap(Math.atan2(car.vx, car.vz) - car.th) * 0.65 * sstep(4, 10, v);
    if (!camState.init) cam.ang = hT;
    cam.ang += wrap(hT - cam.ang) * (1 - Math.exp(-(walking ? PLAYER_CONTROLLER.camera.transitionRate : 5) * dt));
    const ca = (!walking && m === 2) || interior ? car.th : cam.ang;
    const f = _c.set(Math.sin(ca), 0, Math.cos(ca));

    const gy0 = groundY(car.x, car.z), gy = gy0 + (car.flying || car.jump || car.wet > 0.02 ? car.lift : car.deck || 0);   // car.deck: a bridge deck or tunnel floor under the car (src/bridges.js); in the air or on the water the body's own height
    // field of view: speed, nitro punch
    const fovT = baseFov + (walking ? 0 : sp01 * 11 + cam.nosEnv * 10 + cam.kick * 6 + cam.mom * 9);
    cam.fov += (fovT - cam.fov) * Math.min(1, 7 * dt);
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

    // shake: constant faint buzz at speed, bursts on impacts and nitro
    const tr = cam.trauma, amp = tr * tr * 0.45 + (0.006 + 0.028 * sp01 * sp01) * (1 + cam.nosEnv * 1.6);
    const tt = cam.t;
    const sx = (Math.sin(tt * 41) + Math.sin(tt * 67 + 1.3)) * 0.5 * amp, sy = (Math.sin(tt * 53 + 2.1) + Math.sin(tt * 79)) * 0.5 * amp * 0.7;
    const sz = (Math.sin(tt * 47 + 0.7) + Math.sin(tt * 71 + 4)) * 0.5 * amp;
    const rollT = overhead ? 0 : clamp(-car.w * 0.016, -0.05, 0.05) + (tr * tr) * Math.sin(tt * 33) * 0.03;
    cam.roll += (rollT - cam.roll) * Math.min(1, 8 * dt);

    if (interior) {
      if (!cockpit) {
        cockpit = new THREE.Group(); cockpit.name = 'player-cockpit'; scene.add(cockpit);
      }
      if (busLength && !busCabin) busCabin = createBusCabin(cockpit);
      if (!busLength && !carCabin) carCabin = createCarCabin(cockpit);
      if (busCabin) busCabin.root.visible = !!busLength;
      if (carCabin) carCabin.root.visible = !busLength;
      if (showDisplays && !tablet) tablet = createRadioTablet(cockpit);
      if (!phone) phone = createNavigationPhone(cockpit);
      if (!mirrors) mirrors = createCockpitMirrors(cockpit);
      const horizontalScale = Math.min(1, camera.aspect / 1.55);
      cockpit.scale.x = horizontalScale;
      layoutCockpitDisplays(tablet, phone, busLength ? 'bus' : 'car', showDisplays);
      if (mirrors) { mirrors.root.visible = showMirrors; if (showMirrors) mirrors.setBusLength(busLength); }
      const street = previewing ? null : streetData;
      const scale = street?.scale;
      const side = anchor.x * (scale?.[0] ?? 1), forward = anchor.z * (scale?.[2] ?? 1) - (showDisplays ? 0.18 : 0);
      const eye = anchor.y * (scale?.[1] ?? 1) + (showDisplays ? 0.06 : 0);
      _p.set(car.x + Math.cos(car.th) * side + f.x * forward, gy + eye, car.z - Math.sin(car.th) * side + f.z * forward);
      if (!camState.init) camState.pos.copy(_p); else camState.pos.lerp(_p, 1 - Math.exp(-12 * dt));
      camera.position.copy(camState.pos);
      const lookDown = busLength ? 2.1 : showDisplays ? 1.2 : 0;
      camera.lookAt(_p.x + f.x * 24, _p.y - lookDown, _p.z + f.z * 24);
      camera.rotateZ(cam.roll * 0.5 + car.roll * 0.35);
      setNear(0.08); cockpit.position.copy(camera.position); cockpit.quaternion.copy(camera.quaternion); cockpit.visible = true;
      if (!busLength) carCabin.update(car);
      camState.init = true;
      return;
    }
    if (m === 2 && !walking) { // bonnet
      const front = busLength ? busLength / 2 + 0.15 : 0.3;
      const eye = busLength ? busEye.y : T.eye;
      _p.set(car.x + f.x * front + sx, gy0 + car.lift + car.hop * 0.7 + eye + sy, car.z + f.z * front + sz);
      if (!camState.init) camState.pos.copy(_p); else camState.pos.lerp(_p, 1 - Math.exp(-12 * dt));
      camera.position.copy(camState.pos);
      camera.lookAt(car.x + f.x * 20, gy + 1.2 + (groundY(car.x + f.x * 20, car.z + f.z * 20) - gy0), car.z + f.z * 20);
      camera.rotateZ(cam.roll + car.roll * 0.5);
      setNear(0.5);   // the bonnet is right under the camera
      camState.init = true;
      if (rig) rig.driver.visible = false;
      return;
    }
    if (rig) rig.driver.visible = !walking;
    let dist0 = 5.8 * T.camK, h = 2.7 * T.camK;
    if (walking) { dist0 = clamp(car.footCameraDistance || PLAYER_CONTROLLER.camera.distance, PLAYER_CONTROLLER.camera.minDistance, PLAYER_CONTROLLER.camera.maxDistance); h = PLAYER_CONTROLLER.camera.height; }
    else if (overhead) { dist0 = 3; h = 130; }
    else if (carViews && m === 3) { dist0 = 10 * T.camK; h = 5 * T.camK; }
    else if (!carViews && m === 1) { dist0 = 13 * T.camK; h = 7 * T.camK; }
    if (busLength && !walking && !overhead) { dist0 += busLength * 0.29; h += 0.65; }
    const hi = car.flying ? sstep(0, 25, car.agl) : 0;   // up in the air the camera backs off a little, to show the city under the wings
    const chaseEffects = !walking && m < 2;
    const dist = dist0 + (chaseEffects ? sp01 * 1.8 + cam.nosEnv * 0.7 + hi * 3.5 + cam.mom * 7 : 0);   // cam.mom: a scripted moment (api.camMoment) backs the camera off
    const dx = car.x - f.x * dist, dz = car.z - f.z * dist, dy = gy + h + (chaseEffects ? sp01 * 0.5 + hi * 1.6 + cam.mom * 4 : 0);
    if (!camState.init) { camState.pos.set(dx, dy, dz); camState.init = true; }
    const kh = 1 - Math.exp(-(overhead ? 3 : walking ? PLAYER_CONTROLLER.camera.transitionRate : 22) * dt);
    const kv = 1 - Math.exp(-(overhead ? 3 : walking ? PLAYER_CONTROLLER.camera.transitionRate : 6) * dt);
    camState.pos.x += (dx - camState.pos.x) * kh; camState.pos.z += (dz - camState.pos.z) * kh; camState.pos.y += (dy - camState.pos.y) * kv;
    const p = _p.copy(camState.pos);
    if (!overhead && !(car.flying && car.agl > 8)) {   // (up in the air the walls and trunks below do not matter)
      let t = wallHit(car.x, car.z, p.x, p.z);
      if (viewBlock) t = Math.min(t, viewBlock(car.x, car.z, p.x, p.z));   // trunks, poles, kiosks: the same pull-in as a wall
      const kT = t < 1 ? Math.max(0.15, t * 0.85) : 1;
      cam.pull += (kT - cam.pull) * (kT < cam.pull ? 1 : Math.min(1, 5 * dt));   // in at once, back out over a fraction of a second: a pole going by is a nudge, not a jolt
      if (cam.pull < 0.995) { const k = cam.pull; p.x = car.x + (p.x - car.x) * k; p.z = car.z + (p.z - car.z) * k; p.y += (1 - k) * 2.5; }
    }
    if (!overhead && !car.flying) camClear.apply(p, car, gy, dt, Math.abs(sy) + car.hop * 0.6);   // under the roof of a tunnel, a gate or a flyover (src/camera-clear.js)
    const lvC = car.flying || !hooks.level ? NaN : hooks.level(p.x, p.z, gy + 1.2);   // the deck or tunnel floor under the camera itself: the car may be out of the tunnel while the camera is still in it, or the other way round
    p.y = Math.max(p.y, (lvC === lvC ? lvC : groundY(p.x, p.z) + (car.flying ? 0 : car.deck || 0)) + 1.2);   // (on a deck the camera stays above the deck, in a tunnel under the roof)
    camera.position.set(p.x + sx, p.y + sy + (overhead ? 0 : car.hop * 0.6), p.z + sz);
    if (walking) {
      const pitch = car.footViewPitch || 0, ahead = PLAYER_CONTROLLER.camera.lookAhead * Math.cos(pitch);
      _p.set(car.x + f.x * ahead, gy + PLAYER_CONTROLLER.camera.eyeHeight + PLAYER_CONTROLLER.camera.lookAhead * Math.sin(pitch), car.z + f.z * ahead);
    } else {
      _p.set(car.x + f.x * (overhead ? 0 : 3.5), gy + T.camH, car.z + f.z * (overhead ? 0 : 3.5));
    }
    camera.lookAt(_p);
    if (cam.roll) camera.rotateZ(cam.roll);
    // Near plane: depth precision far away grows with it, so it sits as far out as the view allows (0.5 m let distant walls fight on phones with a coarse
    // depth buffer). A third of the way to the car keeps the lapa whole when a wall pulls the camera in; overhead, nothing is close.
    const cp = camera.position; setNear(overhead ? 10 : clamp(0.3 * Math.hypot(cp.x - car.x, cp.z - car.z, cp.y - gy), 0.5, 1.5));   // (p is the look-at point by now)
  }
  function setNear(n) { if (Math.abs(camera.near - n) > 0.05) { camera.near = n; camera.updateProjectionMatrix(); } }

  // ---------- mounting a look (vehicle + livery + parts) ----------
  // the ZEN gag strips the vehicle to its frame and wheels (cosmetic only: the garage and the saved look are untouched)
  function applyStrip() {
    rig.setStripped(stripped); car.stripped = stripped;
    hornCustom = !!curLook.parts.horn && !stripped; audio.setVoice(curLook.type, stripped ? '' : curLook.parts.exhaust);
  }
  function applyPreset(type) {
    Object.assign(T, BASE, PRESET[type] || {});
    wheelieProfile = getWheelieProfile(type);
    if (T.bike) { T.wheelie = wheelieProfile.enabled ? wheelieProfile.maxAngle : 0; T.wheelV = wheelieProfile.maxSpeed || T.wheelV; }
    if (SS !== 1) {   // speeds and accelerations x SS; braking, resistance, tyre force and tip thresholds (all accelerations) x SS too, drag per speed squared / SS, steering lock speed x SS
      T.gearV = T.gearV.map(v => v * SS); T.gearA = T.gearA.map(a => a * SS);
      for (const k of ['nosThrust', 'brake', 'hbrake', 'reverseV', 'reverseA', 'roll', 'aGrip', 'aDrift', 'scrubSlip', 'scrubDrift', 'tipA0', 'tipA1', 'lockV', 'wheelV']) T[k] *= SS;
      for (const k of ['drag', 'rollGain', 'bankGain', 'pitchK']) T[k] /= SS;   // lean and dive follow the (now larger) accelerations, so the look stays
    }
    sphere.tune(type);
    car.gear = Math.min(car.gear, T.nG);
  }
  function mount(look) {
    look = cleanLook(look);
    const prev = rig;
    if (prev && prev.type === look.type && prev.geo === geoKey(look)) { // only the paint or the horn changed: no rebuild
      if (look.livery !== prev.livery) { repaint(look.type, look.livery); prev.livery = look.livery; }
      curLook = look; car.livery = look.livery; applyStrip();
      return;
    }
    clearAttachedDecals();
    while (runtimeDisposables.length) runtimeDisposables.pop().dispose();
    for (const id of CAR_MOVING_PART_IDS) movingParts.bind(id, null);
    engineBay = null;
    cargoBay = null;
    rig = buildLocalRig(look); rig.geo = geoKey(look); curLook = look;
    const tp = rig.tpl.spec.tiltPivot, A = rig.A;
    // headlights, turn indicators, brake and reverse lamps; nitro flames and glow at the exhaust
    headLamps.length = 0;
    leftIndLamps.length = 0;
    rightIndLamps.length = 0;
    brakeLamps.length = 0;
    reverseLamps.length = 0;
    const addInd = (side, x, y, z) => {
      const m = new THREE.Mesh(IND_G, side === 'left' ? leftIndMat : rightIndMat);
      m.position.set(x - tp[0], y - tp[1], z - tp[2]);
      m.visible = false;
      rig.tilt.add(m);
      (side === 'left' ? leftIndLamps : rightIndLamps).push(m);
    };
    const headPositions = A.heads?.length ? A.heads
      : A.kind === 'car' ? [[-Math.max(0.38, (A.track || 0.78) * 0.67), 0.55, (A.len || 3.6) * 0.488], [Math.max(0.38, (A.track || 0.78) * 0.67), 0.55, (A.len || 3.6) * 0.488]]
      : A.kind === 'lapa' ? [[0, (A.front?.y ?? 0.74) + 0.06, (A.front?.z ?? (A.len || 3.1) * 0.46) + 0.02]]
      : A.kind === 'bike' ? [[0, 0.9, (A.len || 1.9) * 0.42]]
      : [];
    for (const [x, y, z] of headPositions) {
      const size = A.kind === 'car' ? 1 : 0.72;
      const hz = Math.max(z + PLAYER_LIGHTING.front.bodyOffset, (A.len || 2) * 0.5 + PLAYER_LIGHTING.front.bodyOffset);
      const housing = new THREE.Mesh(HEAD_CASE_G, headCaseMat);
      housing.position.set(x - tp[0], y - tp[1], hz - tp[2]);
      housing.scale.set(size, size, 1);
      const reflector = new THREE.Mesh(HEAD_REFLECTOR_G, headReflectorMat);
      reflector.position.set(x - tp[0], y - tp[1], hz - tp[2] + PLAYER_LIGHTING.front.housing[2] * 0.5 + PLAYER_LIGHTING.front.sectionGap);
      reflector.scale.set(size, size, 1);
      const lensZ = hz + PLAYER_LIGHTING.front.housing[2] * 0.5 + PLAYER_LIGHTING.front.sectionGap * 2;
      const lens = new THREE.Mesh(HEAD_LENS_G, headLensMat);
      lens.position.set(x - tp[0], y - tp[1], lensZ - tp[2]); lens.scale.set(size, size, 1);
      rig.tilt.add(housing, reflector, lens);
      const h = new THREE.Mesh(HEAD_G, headMat);
      h.position.set(x - tp[0], y - tp[1], lensZ - tp[2] + PLAYER_LIGHTING.front.sectionGap);
      h.scale.set(size, size, 1);
      h.visible = headMat.opacity > 0;
      rig.tilt.add(h);
      headLamps.push(h);
      if (Math.abs(x) > 0.05) {
        addInd(x > 0 ? 'left' : 'right', x + Math.sign(x) * 0.16, y, z + 0.02);
      } else {
        const ix = A.kind === 'lapa' ? 0.44 : 0.18;
        addInd('left', ix, y - 0.06, z);
        addInd('right', -ix, y - 0.06, z);
      }
    }
    for (const [x, y, z] of A.tails) {
      const size = A.kind === 'car' ? 1 : 0.72;
      const tz = Math.min(z - PLAYER_LIGHTING.rear.bodyOffset, -(A.len || 2) * 0.5 - PLAYER_LIGHTING.rear.bodyOffset);
      const housing = new THREE.Mesh(TAIL_CASE_G, tailCaseMat);
      housing.position.set(x - tp[0], y - tp[1], tz - tp[2]); housing.scale.set(size, size, 1); housing.rotation.y = PI;
      const lens = new THREE.Mesh(TAIL_LENS_G, tailLensMat);
      lens.position.set(x - tp[0], y - tp[1], tz - tp[2] - PLAYER_LIGHTING.rear.housing[2] * 0.5 - PLAYER_LIGHTING.rear.sectionGap); lens.scale.set(size, size, 1); lens.rotation.y = PI;
      rig.tilt.add(housing, lens);
      const dynamicZ = lens.position.z - PLAYER_LIGHTING.rear.sectionGap;
      const m = new THREE.Mesh(BRAKE_G, brakeMat); m.position.set(x - tp[0], y - tp[1], dynamicZ); m.scale.set(size, size, 1); m.rotation.y = PI; m.visible = brakeMat.opacity > 0; rig.tilt.add(m); brakeLamps.push(m);
      const r = new THREE.Mesh(REV_G, reverseMat); r.position.set((x - tp[0]) * 0.84, y - tp[1] - 0.01, dynamicZ - PLAYER_LIGHTING.rear.sectionGap); r.scale.set(size, size, 1); r.rotation.y = PI; r.visible = reverseMat.opacity > 0; rig.tilt.add(r); reverseLamps.push(r);
      if (Math.abs(x) > 0.05) {
        addInd(x > 0 ? 'left' : 'right', x + Math.sign(x) * 0.15, y, z - 0.025);
      } else if (A.kind === 'bike') {
        addInd('left', 0.14, y, z - 0.025);
        addInd('right', -0.14, y, z - 0.025);
      }
    }
    const plateText = car.appearance?.plateText || generatePlateText(`player:${look.type}`);
    car.plateText = plateText;
    rig.plates?.userData.setText(plateText);
    if (A.kind === 'car') {
      if (A.exh?.length && !curLook?.parts?.exhaust) {
        for (const [ex, ey, ez] of A.exh) {
          const pipe = new THREE.Mesh(EXH_PIPE_G, exhaustSteelMat);
          pipe.position.set(ex - tp[0], ey - tp[1], ez - tp[2] + 0.08);
          const bore = new THREE.Mesh(EXH_BORE_G, exhaustBoreMat);
          bore.position.set(ex - tp[0], ey - tp[1], ez - tp[2] - 0.055);
          const rim = new THREE.Mesh(EXH_RIM_G, exhaustSteelMat);
          rim.position.set(ex - tp[0], ey - tp[1], ez - tp[2] - 0.066);
          rig.tilt.add(pipe, bore, rim);
        }
      }
    }
    if (A.kind === 'car') {
      const bodyMat = rig.tpl?.pal?.[0] || panelFallbackMat;
      const halfW = A.flank?.x ?? (A.track || 0.78) + 0.03;
      const doorY = (A.flank?.y ?? 0.42) + 0.14;
      const doorFrontZ = (A.flank?.z ?? -0.1) + 0.52;
      const doorLen = Math.min(1.08, Math.max(0.78, (A.flank?.l || 1.3) * 0.65)), doorH = Math.min(0.42, (A.flank?.h || 0.4) + 0.04);
      const buildDoor = (id, side) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * (halfW - 0.02) - tp[0], doorY - tp[1], doorFrontZ - tp[2]);
        const outerG = new THREE.BoxGeometry(0.022, doorH, doorLen);
        const outer = new THREE.Mesh(outerG, bodyMat);
        outer.position.set(side * 0.009, 0, -doorLen * 0.5);
        const innerG = new THREE.BoxGeometry(0.012, doorH - 0.12, doorLen - 0.16);
        const inner = new THREE.Mesh(innerG, panelTrimMat);
        inner.position.set(-side * 0.008, -0.015, -doorLen * 0.5);
        const handleG = new THREE.BoxGeometry(0.018, 0.026, 0.11);
        const handle = new THREE.Mesh(handleG, panelTrimMat);
        handle.position.set(side * 0.018, doorH * 0.18, -doorLen * 0.72);
        const seamG = new THREE.BoxGeometry(0.005, doorH * 0.88, 0.008);
        const frontSeam = new THREE.Mesh(seamG, panelTrimMat), rearSeam = new THREE.Mesh(seamG, panelTrimMat);
        frontSeam.position.set(side * 0.014, 0, -doorLen * 0.04);
        rearSeam.position.set(side * 0.014, 0, -doorLen * 0.96);
        pivot.add(outer, inner, handle, frontSeam, rearSeam);
        rig.tilt.add(pivot);
        runtimeDisposables.push(outerG, innerG, handleG, seamG);
        movingParts.bind(id, pivot);
      };
      buildDoor('frontLeftDoor', 1);
      buildDoor('frontRightDoor', -1);

      const hoodY = (A.hood?.y ?? 0.745) + 0.008;
      const hoodLen = A.hood?.l ?? 0.86;
      const hoodW = Math.max(1.16, A.hood?.w ?? 1.24);
      const hoodRearZ = (A.hood?.z ?? 1.05) - hoodLen * 0.5;
      const hoodPivot = new THREE.Group();
      hoodPivot.position.set(-tp[0], hoodY - tp[1], hoodRearZ - tp[2]);
      const hoodPanelG = new THREE.BoxGeometry(hoodW, 0.032, hoodLen);
      const hoodPanel = new THREE.Mesh(hoodPanelG, bodyMat);
      hoodPanel.position.set(0, 0.01, hoodLen * 0.5);
      const hoodUnderG = new THREE.BoxGeometry(hoodW - 0.08, 0.014, hoodLen - 0.08);
      const hoodUnder = new THREE.Mesh(hoodUnderG, panelTrimMat);
      hoodUnder.position.set(0, -0.008, hoodLen * 0.5);
      hoodPivot.add(hoodPanel, hoodUnder);
      rig.tilt.add(hoodPivot);
      runtimeDisposables.push(hoodPanelG, hoodUnderG);
      movingParts.bind('hood', hoodPivot);

      engineBay = new THREE.Group();
      engineBay.position.set(-tp[0], hoodY - 0.06 - tp[1], (A.hood?.z ?? 1.05) - tp[2]);
      const bayFloorG = new THREE.BoxGeometry(hoodW - 0.1, 0.02, hoodLen - 0.08);
      const engBlockG = new THREE.BoxGeometry(0.46, 0.14, 0.42);
      const engCoverG = new THREE.BoxGeometry(0.32, 0.04, 0.34);
      const radBarG = new THREE.BoxGeometry(hoodW - 0.18, 0.07, 0.06);
      const bayFloor = new THREE.Mesh(bayFloorG, panelTrimMat);
      const engBlock = new THREE.Mesh(engBlockG, engineBlockMat); engBlock.position.set(0, 0.06, -0.02);
      const engCover = new THREE.Mesh(engCoverG, engineAccentMat); engCover.position.set(0, 0.135, -0.02);
      const radBar = new THREE.Mesh(radBarG, engineBlockMat); radBar.position.set(0, 0.05, hoodLen * 0.36);
      engineBay.add(bayFloor, engBlock, engCover, radBar);
      engineBay.visible = movingParts.getProgress('hood') > 0.01;
      rig.tilt.add(engineBay);
      runtimeDisposables.push(bayFloorG, engBlockG, engCoverG, radBarG);

      const trunkW = Math.max(1.1, (A.back?.w ?? 1.2) * 0.96);
      const trunkLen = 0.48;
      const trunkY = 0.83;
      const trunkFrontZ = (A.back?.z ?? -1.8) + trunkLen;
      const trunkPivot = new THREE.Group();
      trunkPivot.position.set(-tp[0], trunkY - tp[1], trunkFrontZ - tp[2]);
      const trunkLidG = new THREE.BoxGeometry(trunkW, 0.032, trunkLen);
      const trunkLid = new THREE.Mesh(trunkLidG, bodyMat);
      trunkLid.position.set(0, 0.01, -trunkLen * 0.5);
      const trunkLipG = new THREE.BoxGeometry(trunkW - 0.08, 0.014, trunkLen - 0.08);
      const trunkLip = new THREE.Mesh(trunkLipG, panelTrimMat);
      trunkLip.position.set(0, -0.008, -trunkLen * 0.5);
      trunkPivot.add(trunkLid, trunkLip);
      rig.tilt.add(trunkPivot);
      runtimeDisposables.push(trunkLidG, trunkLipG);
      movingParts.bind('trunk', trunkPivot);

      cargoBay = new THREE.Group();
      cargoBay.position.set(-tp[0], trunkY - 0.08 - tp[1], trunkFrontZ - trunkLen * 0.5 - tp[2]);
      const cargoFloorG = new THREE.BoxGeometry(trunkW - 0.1, 0.02, trunkLen - 0.06);
      const spareG = new THREE.CylinderGeometry(0.18, 0.18, 0.07, 12);
      const cargoFloor = new THREE.Mesh(cargoFloorG, cargoCarpetMat);
      const spare = new THREE.Mesh(spareG, panelTrimMat); spare.position.set(-0.18, 0.045, 0);
      cargoBay.add(cargoFloor, spare);
      cargoBay.visible = movingParts.getProgress('trunk') > 0.01;
      rig.tilt.add(cargoBay);
      runtimeDisposables.push(cargoFloorG, spareG);
    }
    flames = [];
    const ex = A.kind === 'bike' ? A.exh.slice(0, 1) : A.exh;
    if (ex.length) {
    for (const [x, y, z] of ex) {
      const mk = (g, mat) => { const m = new THREE.Mesh(g, mat); m.position.set(x - tp[0], y - tp[1], z - tp[2] - 0.055); m.visible = false; m.frustumCulled = false; rig.tilt.add(m); return m; };
      flames.push([mk(FLAME_O, flameOuter), mk(FLAME_I, flameInner)]);
    }
    const ez = Math.min(...ex.map(e => e[2])) - 0.35, ey = ex.reduce((s, e) => s + e[1], 0) / ex.length;
    glow.position.set(0, ey - tp[1], ez - tp[2]); rig.tilt.add(glow);
    }
    scene.add(rig.root);
    applyVehicleVisibility();
    if (prev) prev.dispose();
    rearZ = -Math.min(...rig.tpl.wheels.map(w => w.z)); rearTrack = A.rearTrack;
    car.wheelPts = rig.tpl.wheels.map(w => ({ lx: w.x, fz: w.z, side: Math.abs(w.x) < 0.05 ? 0 : Math.sign(w.x), pitch: w.z > 0 ? 1 : -1 }));
    if (car.type !== look.type) car.wheelie = 0;
    car.type = look.type; car.kind = A.kind; car.livery = look.livery;
    document.documentElement.classList.toggle('pd-bike', A.kind === 'bike');
    applyStrip();
    applyPreset(look.type);
    if (look.type === 'tascia' && !car.appearance) {
      const appearance = generateVehicleAppearance({
        vehicleId: 'tascia', seed: 'player:tascia', family: 'player',
        overrides: { plateText: generatePlateText('player:tascia') },
      });
      applyVehicleAppearance(appearance);
      if (previewing) car.appearance = null;
    }
    camState.init = false;
  }
  function syncSaved() {
    const nextLook = garage.look();
    // Cash and ownership changes also notify garage listeners. Only an actual
    // change of the selected look should replace a stolen street vehicle.
    const lookChanged = savedLook && JSON.stringify(savedLook) !== JSON.stringify(nextLook);
    if (lookChanged) {
      dismountTwoWheeler();
      clearStreetVisual();
      clearAttachedDecals();
      car.appearance = null;
    }
    savedLook = nextLook; if (!previewing) mount(savedLook);
    if (streetVisual) { applyVehicleVisibility(); return; }
    car.wings = !!savedLook.parts.fly; car.floats = !!savedLook.parts.swim;   // what the lapa on the road wears (not the look the Garage previews)
    document.documentElement.classList.toggle('pd-wings', car.wings);          // the touch pad VOLA shows only with wings (src/mobile.css)
    if (!car.wings) air.reset();
  }
  garage.onChange(syncSaved);
  // The garage shows unsaved looks while you browse (and unowned parts): preview(look) shows one, preview(null) goes back to the saved look.
  function preview(look) { if (look) { previewing = true; mount(look); } else { previewing = false; mount(savedLook); } applyVehicleVisibility(); }

  // The default horn lives in src/horn.js and polls keys.KeyH. When a bought horn is fitted this module plays it instead, so KeyH
  // reads false for the default horn while the real key state is kept here (the touch CLACSON pad and the keyboard both write keys.KeyH).
  let rawH = !!keys.KeyH, hornTest = 0, showcase = false;
  Object.defineProperty(keys, 'KeyH', { configurable: true, enumerable: true, get: () => (hornCustom ? false : rawH), set: v => { rawH = !!v; } });

  let lastHitId = 0, lastHitT = 0, lastHitMag = 0;
  function pollHit() {
    if (hitId !== lastHitId) {
      lastHitId = hitId;
      const now = performance.now();
      if (lastHitMag > 1.5 && now - lastHitT > 120) { audio.impact(lastHitMag); lastHitT = now; }
    }
  }

  // Swap vehicle in the street: V on the keyboard. Cycles through the owned vehicles; everyone else picks one in the Garage.
  function cycleVehicle() {
    const owned = VEHICLES.filter(v => garage.ownsVehicle(v.id)); if (owned.length < 2 || idleFrames >= 4 || swapLock || car.flying || car.wet > 0.2) return;   // (not in the air or on the water: the next one may have no wings or floats)
    garage.setVehicle(owned[(owned.findIndex(v => v.id === garage.type) + 1) % owned.length].id);
  }
  function cycleLights() {
    const mode = lights.cycleLights();
    car.lightsOn = mode > 0;
    car.highBeam = mode === 2;
    return mode;
  }
  function toggleDoors() {
    if (car.capabilities?.hasDoors === false || car.kind !== 'car' || Math.abs(car.vf) >= 1.2) return false;
    const l = movingParts.getState('frontLeftDoor'), r = movingParts.getState('frontRightDoor');
    const nextOpen = !(l === 'open' || l === 'opening' || r === 'open' || r === 'opening');
    movingParts.setTarget('frontLeftDoor', nextOpen);
    movingParts.setTarget('frontRightDoor', nextOpen);
    return nextOpen;
  }
  function toggleHoodTrunk() {
    if ((car.capabilities?.hasHood === false && car.capabilities?.hasTrunk === false) || car.kind !== 'car' || Math.abs(car.vf) >= 1.2) return false;
    const h = car.capabilities?.hasHood === false ? null : movingParts.getState('hood');
    const t = car.capabilities?.hasTrunk === false ? null : movingParts.getState('trunk');
    if (h == null && t == null) return false;
    const nextOpen = !(h === 'open' || h === 'opening' || t === 'open' || t === 'opening');
    if (h != null) movingParts.setTarget('hood', nextOpen);
    if (t != null) movingParts.setTarget('trunk', nextOpen);
    return nextOpen;
  }
  function getVehiclePartPose() {
    const pose = parkedPose || car;
    const y = parkedPose
      ? (parkedPose.y ?? groundY(pose.x, pose.z))
      : groundY(pose.x, pose.z) + (car.lift || 0);
    return { x: pose.x, y, z: pose.z, yaw: pose.th || 0 };
  }
  function getNearestPartPrompt(playerPos) {
    if (car.capabilities?.hasDoors === false || car.kind !== 'car' || Math.abs(car.vf) >= 1.2) return null;
    const { x, y, z, yaw } = getVehiclePartPose();
    return resolveVehiclePartTarget(playerPos, { x, y, z }, yaw, movingParts);
  }
  function interactNearestPart(playerPos) {
    if (car.capabilities?.hasDoors === false || car.kind !== 'car' || Math.abs(car.vf) >= 1.2) return null;
    const target = getNearestPartPrompt(playerPos);
    if (!target) return null;
    const state = movingParts.toggle(target.partId);
    if (!state) return null;
    return { ...target, state, isOpen: state === 'open' || state === 'opening' };
  }
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyV') cycleVehicle();
    else if (e.code === 'KeyL' && !car.onFoot) cycleLights();
    else if (e.code === 'BracketLeft' && !car.onFoot) lights.toggleIndicator('left');
    else if (e.code === 'BracketRight' && !car.onFoot) lights.toggleIndicator('right');
    else if (e.code === 'KeyX' && !car.onFoot && !T.bike) lights.toggleHazard();
    else if (e.code === 'KeyO' && !car.onFoot) toggleDoors();
    else if (e.code === 'KeyK' && !car.onFoot) toggleHoodTrunk();
  });

  // ---------- visual ----------
  const _pose = { speed: 0, pitch: 0, roll: 0, lean: 0, steer: 0, spin: 0, t: 0, lockRear: false }, _au = { rpm: 0, thr: 0, nosAmt: 0, active: false, vf: 0, slip: 0, drift: 0, hb: false, scrape: 0 }, _actorPosition = new THREE.Vector3();
  function updateVisual(dt) {
    // is the simulation running (not on the title screen or paused)?
    if (ticks !== seenTicks) { seenTicks = ticks; idleFrames = 0; } else idleFrames++;
    const active = idleFrames < 4;
    if (hitMag > 0) { lastHitMag = hitMag; hitMag = 0; hitId++; car.pitch += clamp(lastHitMag * 0.003, 0, 0.05) * (car.vf > 0 ? 1 : -1); }

    const g = rig.root, now = performance.now() / 1000;
    const wv = car.wet || 0;   // floats: the body bobs and sways on the water
    const visualPose = parkedPose || car;
    g.position.set(visualPose.x, parkedPose ? (parkedPose.y ?? groundY(visualPose.x, visualPose.z)) : groundY(visualPose.x, visualPose.z) + car.lift + car.hop + wv * 0.07 * Math.sin(now * 2.3), visualPose.z); g.rotation.y = visualPose.th;
    if (streetVisual) {
      streetVisual.position.copy(g.position);
      const pitch = T.bike && !parkedPose && !previewing ? -car.wheelie : 0;
      streetVisual.rotation.set(pitch, visualPose.th, 0, 'YXZ');
      if (pitch) {
        // The traffic mesh is baked as one piece. Rotate it about its rear tyre.
        const rear = streetData.length * 0.32;
        const longitudinal = rear * (Math.cos(pitch) - 1);
        streetVisual.position.x += Math.sin(visualPose.th) * longitudinal;
        streetVisual.position.y -= Math.sin(pitch) * rear;
        streetVisual.position.z += Math.cos(visualPose.th) * longitudinal;
      }
      if (streetData?.wheelRadius && !parkedPose) {
        streetData.wheelSpin = advanceWheelSpin(streetData.wheelSpin, car.vf * dt, streetData.wheelRadius);
        streetData.wheelSteer = clamp(car.steer * 0.55, -0.55, 0.55);
        const geometry = streetVisual.children[0].geometry;
        geometry.attributes.wheelSpin.array[0] = streetData.wheelSpin; geometry.attributes.wheelSpin.needsUpdate = true;
        geometry.attributes.wheelSteer.array[0] = streetData.wheelSteer; geometry.attributes.wheelSteer.needsUpdate = true;
      }
    }
    if (twoWheelerRig) {
      twoWheelerRig.root.position.copy(g.position);
      twoWheelerRig.root.rotation.y = visualPose.th;
      if (twoWheelerRider) twoWheelerRider.mesh.visible = !parkedPose && !previewing && vehicleVisible;
      const speed = parkedPose ? 0 : car.vf;
      const distance = speed * dt;
      const maxSteer = twoWheelerProfile?.maxSteer ?? 0.55;
      const maxLean = twoWheelerProfile?.maxLean ?? 0.45;
      const steer = parkedPose ? 0 : clamp(car.steer || 0, -maxSteer, maxSteer);
      const leanAngle = parkedPose ? 0 : clamp((car.lean || 0) * maxLean, -maxLean, maxLean);
      const pedaling = !parkedPose && (input ? input.isPressed('accelerate') : !!(keys.KeyW || keys.ArrowUp));
      twoWheelerRig.pose({
        distance,
        dt,
        speed,
        steer,
        leanAngle,
        wheelieAngle: !parkedPose && !previewing ? car.wheelie : 0,
        pedaling,
      });
    }
    const parkedBike = parkedPose && T.bike;
    const P = _pose; P.speed = Math.abs(car.vf); P.pitch = parkedBike ? 0 : car.pitch + wv * 0.03 * Math.sin(now * 1.7); P.roll = car.roll + wv * 0.04 * Math.sin(now * 1.3 + 1); P.lean = parkedBike ? 0 : car.lean; P.steer = car.steer; P.spin = car.spin; P.t = now; P.lockRear = (input ? input.isPressed('handbrake') : !!keys.Space) && Math.abs(car.vf) > 1; P.wheelieAngle = !parkedPose && !previewing && T.bike ? car.wheelie : 0;
    rig.pose(P);
    if (rig.wheels?.length) {
      const frontWheels = rig.wheels.filter(w => w.front || w.s);
      if (frontWheels.length === 2) {
        const steerK = (rig.A?.steerMax || 0.5) / 0.62;
        const wheelbase = rig.A?.len ? rig.A.len * 0.61 : undefined;
        const trackWidth = rig.A?.track ? rig.A.track * 2 : undefined;
        const ack = computeAckermannAngles((car.steer || 0) * steerK, wheelbase, trackWidth);
        for (const w of frontWheels) {
          const target = w.pivot || w;
          const isLeft = (target.position?.x ?? 0) > 0;
          target.rotation.y = isLeft ? ack.left : ack.right;
        }
      }
    }
    if (Math.abs(car.vf) > 2.5) {
      for (const id of CAR_MOVING_PART_IDS) {
        const st = movingParts.getState(id);
        if (st === 'open' || st === 'opening') movingParts.close(id);
      }
    }
    if (movingParts.isAnyAnimating()) {
      movingParts.step(dt);
      if (engineBay) engineBay.visible = movingParts.getProgress('hood') > 0.01;
      if (cargoBay) cargoBay.visible = movingParts.getProgress('trunk') > 0.01;
    }
    tickShared(now);
    const braking = active && (car.braking || (input ? input.isPressed('handbrake') : keys.Space));
    const reversing = active && (car.vf < -0.5 || ((input ? input.isPressed('brake') : (keys.ArrowDown || keys.KeyS)) && car.vf <= 0.1));
    const ambientNight = (car.tailGlow || 0) > 0.25;
    const lightState = lights.getState(now, { braking, reversing, ambientNight });
    car.lightsOn = lightState.lightsMode > 0;
    car.highBeam = lightState.lightsMode === 2;
    headMat.opacity = lightState.highBeam ? 0.95 : (lightState.lowBeam ? 0.65 : 0);
    const headLit = headMat.opacity > 0;
    for (const m of headLamps) m.visible = headLit;
    brakeMat.opacity = lightState.brakeLights ? 0.85 : Math.max(car.tailGlow || 0, lightState.tailLights ? 0.65 : 0) * 0.45;
    const lit = brakeMat.opacity > 0;
    for (const m of brakeLamps) m.visible = lit; // tail lamps stay dimly lit at night (src/daynight.js sets car.tailGlow)
    reverseMat.opacity = lightState.reverseLights ? 0.9 : 0;
    for (const m of reverseLamps) m.visible = lightState.reverseLights;
    leftIndMat.opacity = lightState.leftBlinker ? 0.95 : 0;
    for (const m of leftIndLamps) m.visible = lightState.leftBlinker;
    rightIndMat.opacity = lightState.rightBlinker ? 0.95 : 0;
    for (const m of rightIndLamps) m.visible = lightState.rightBlinker;

    // nitro flames
    const n = car.nosAmt, fl = n > 0.05;
    glow.visible = fl;
    for (const [o, i] of flames) {
      o.visible = i.visible = fl;
      if (fl) {
        const flick = 0.8 + Math.random() * 0.4;
        o.scale.set(1.3, 1.3, (0.7 + 2.2 * n) * flick); i.scale.set(1.3, 1.3, (0.5 + 1.6 * n) * flick);
      }
    }
    if (fl) { glow.scale.setScalar(1.0 + 1.6 * n * (0.85 + Math.random() * 0.3)); glow.material.opacity = 0.9 * n; }

    // tyre smoke while sliding, braking hard with the handbrake, or scraping
    const sp = Math.abs(car.vf);
    const slideAmt = Math.max(clamp((Math.abs(car.slip) - 0.18) * 3, 0, 1) * (car.drift > 0.3 ? 1 : 0), (input ? input.isPressed('handbrake') : keys.Space) && sp > 6 ? 0.8 : 0) * clamp(sp / 10, 0, 1);
    if (active && slideAmt > 0.1) {
      if (!(car.wet > 0.05)) smokeAcc += dt * 38 * slideAmt;   // no tyre smoke on the water
      const sn = Math.sin(car.th), cs = Math.cos(car.th);
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const sgn = Math.random() < 0.5 ? 1 : -1;
        puff(car.x - sn * rearZ + cs * rearTrack * sgn + (Math.random() - 0.5) * 0.3, g.position.y + 0.15, car.z - cs * rearZ - sn * rearTrack * sgn + (Math.random() - 0.5) * 0.3,
          car.vx * 0.25 + (Math.random() - 0.5) * 0.8, car.vz * 0.25 + (Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.5);
      }
    }
    {
      const s = smoke; let live = 0;
      for (let i = 0; i < SMOKE_N; i++) {
        if (s.life[i] >= 1) continue;
        s.life[i] += dt / 0.9;
        if (s.life[i] >= 1) { s.life[i] = 1; continue; }
        live++;
        s.pos[i * 3] += s.vel[i * 3] * dt; s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt; s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
        s.vel[i * 3] *= 0.97; s.vel[i * 3 + 2] *= 0.97;
      }
      s.pts.visible = live > 0;   // with no puff alive the shader throws every point away: no draw, and its three buffers are not sent again
      if (live) { s.pts.geometry.attributes.position.needsUpdate = true; s.pts.geometry.attributes.aLife.needsUpdate = true; s.pts.geometry.attributes.aSize.needsUpdate = true; }
      const cv = document.getElementById('view'), pr = cv && vp.h ? cv.height / vp.h : 1;   // the canvas is as tall as the window (renderer.setSize(innerWidth, innerHeight) in main.js)
      s.mat.uniforms.uScale.value = vp.h * pr / (2 * Math.tan(camera.fov * PI / 360));
    }

    // sound: engine, tyres, impacts, a bought horn, the subwoofer
    const A = _au; A.rpm = car.rpm; A.thr = car.thr; A.nosAmt = car.nosAmt; A.active = active; A.vf = car.vf; A.slip = car.slip; A.drift = car.drift; A.hb = input ? input.isPressed('handbrake') : !!keys.Space; A.scrape = car.scrape;
    audio.update(A);
    pollHit();
    hornTest = Math.max(0, hornTest - dt);
    audio.hornUpdate(stripped ? '' : (curLook.parts.horn || ''), (rawH && active) || hornTest > 0, dt, car.x, car.z);
    audio.bassUpdate(!!curLook.parts.sub && !stripped && (active || showcase), dt, car.x, car.z);
    const bp = curLook.parts.sub && !stripped ? audio.bass.pulse : 0;
    car.bass = bp;
    if (rig.cone) { rig.cone.scale.set(1 + 0.12 * bp, 1 + 0.12 * bp, 1 + 0.9 * bp); rig.sub.scale.setScalar(1 + 0.025 * bp); if (bp > 0.3) cam.trauma = Math.max(cam.trauma, 0.05 * bp); }

    if (events) events.update(dt, active);
    trails.update(dt, car, rig, camera, air.state.rest);   // (resting on a roof is driving, not flying)

    // bar
    if (active === nosHidden) { nosEl.hidden = !active; nosHidden = !active; }
    const aloft = (car.flying && car.agl > 1) || car.nosFreeT > 0, q = aloft ? 1 : Math.round(Math.min(1, car.nos) * 200) / 200;   // the bar reads full while the nitro is free in the air
    if (q !== nosShown) { nosShown = q; nosFill.style.transform = `scaleX(${q})`; }
    const ov = Math.round(clamp((Math.max(aloft ? 1 : 0, car.nos) - 1) / (car.nosMax - 1), 0, 1) * 200) / 200;   // the overcharge from a stigghiola: a gold layer over the full bar
    if (ov !== overShown) { overShown = ov; nosOver.style.transform = `scaleX(${ov})`; nosEl.classList.toggle('over', ov > 0); }
    nosEl.classList.toggle('on', car.nosAmt > 0.3);
    nosEl.classList.toggle('low', car.nos < 0.15 && car.nosAmt < 0.3);
    nosEl.classList.toggle('full', car.nos > 0.995);
    return car.onFoot ? _actorPosition.set(car.x, groundY(car.x, car.z) + (car.deck || 0), car.z) : g.position;
  }
  let smokeAcc = 0;

  function setVolume(v) { audio.setVolume(v); }

  // ---------- remote players (src/online/online.js) ----------
  // buildVehicleModel({ type, livery, parts }) returns a rig for any vehicle (see src/vehicles/vehicle-models.js): pose it with
  // rig.pose({ pitch, roll, lean, steer, spin, t }) and add it to the scene. buildLapa(liveryId) is the old Calessino-only call.
  const buildLapa = id => buildVehicleModel({ type: 'calessino', livery: id });

  if (qs.has('strip')) stripped = true;   // test link: start stripped like after the ZEN
  syncSaved();
  function prewarmCockpit(renderer) {
    if (!cockpit) {
      cockpit = new THREE.Group(); cockpit.name = 'player-cockpit'; cockpit.visible = false; scene.add(cockpit);
    }
    if (!carCabin) carCabin = createCarCabin(cockpit);
    if (!tablet) { tablet = createRadioTablet(cockpit); tablet.root.visible = false; }
    if (!phone) phone = createNavigationPhone(cockpit);
    if (!mirrors) { mirrors = createCockpitMirrors(cockpit); mirrors.root.visible = false; }
    if (renderer) mirrors.prewarm?.(renderer, scene);
  }
  const api = {
    car, camState, placeAt, physics, updateVisual, updateCamera, cycleCamera, resetFootView, turnFootView, drawCockpitDisplays, hideCockpit, prewarmCockpit,
    cycleLights, toggleDoors, toggleHoodTrunk, getNearestPartPrompt, interactNearestPart,
    mountTwoWheeler, dismountTwoWheeler,
    needsMirrorFrame(now) { return !!(cockpit?.visible && mirrors?.root.visible && mirrors.needsFrame(now)); },
    setVolume, buildLapa, buildVehicleModel, bump,
    get LIVERIES() { return ALL_LIVERIES[curLook.type] || ALL_LIVERIES.calessino; },
    VEHICLES, setLivery: id => garage.setLivery(id), garage, preview, look: () => curLook,
    setShowcase: v => { showcase = !!v; },
    testHorn: () => { hornTest = 1.6; },
    unlockAudio: audio.gesture,
    get rig() { return rig; }, get seats() { return rig.A.seats; }, audio,
  };
  api.setVehicleVisible = visible => { vehicleVisible = !!visible; applyVehicleVisibility(); };
  api.parkAt = pose => { parkedPose = pose; };
  let parkedId = 1, activeVehicleId = 1;
  api.activeVehicleId = () => activeVehicleId;
  api.getDimensions = (out = {}) => {
    const model = twoWheelerModelId && getTwoWheelModel(twoWheelerModelId);
    out.length = model?.dimensions[2] || streetData?.length || rig?.A?.len || 3.2;
    out.width = model?.dimensions[0] || streetData?.width || Math.max(1, (rig?.A?.track || 0.7) * 2.2);
    return out;
  };
  api.streetInfo = () => streetData ? { id: activeVehicleId, model: streetData.model, color: streetData.color?.getHex?.() ?? null, ...api.getDimensions() } : null;
  // An abandoned vehicle owns its visual separately from the active driving rig.
  api.detachParked = pose => {
    const look = cleanLook(curLook), data = streetData;
    let root, parkedRig = null, parkedDecals = null, ownedGeometries = [];
    const parkedAttachedDecals = [];
    const twoWheeler = twoWheelerModelId ? { modelId: twoWheelerModelId, options: { ...twoWheelerOptions } } : null;
    if (twoWheeler) {
      parkedRig = buildTwoWheeler(twoWheeler.modelId, twoWheeler.options); root = parkedRig.root;
    } else if (streetVisual) {
      root = new THREE.Group();
      for (const child of streetVisual.children) if (child.name !== 'street-decal-visual' && !child.name.startsWith('decal:')) root.add(child.clone(true));
      if (VEHICLE_FAMILIES[data?.model]) {
        parkedDecals = createTrafficDecalVisual(data.model, car.appearance);
        root.add(parkedDecals.root);
      }
      const originals = streetVisual.userData.ownedGeometries || [];
      root.traverse(node => { if (node.isMesh && originals.includes(node.geometry)) { node.geometry = node.geometry.clone(); ownedGeometries.push(node.geometry); } });
    } else {
      parkedRig = buildVehicleModel(look, true); root = parkedRig.root;
      parkedRig.setStripped(stripped);
      if (parkedRig.driver) parkedRig.driver.visible = false;
    }
    if (!parkedDecals && Array.isArray(car.appearance?.decals)) {
      const target = parkedRig?.lean || parkedRig?.tilt || root;
      for (const spec of car.appearance.decals) {
        const mesh = attachDecalToTarget(target, spec);
        if (mesh) parkedAttachedDecals.push(mesh);
      }
    }
    root.position.set(pose.x, pose.y ?? groundY(pose.x, pose.z), pose.z); root.rotation.y = pose.th;
    root.visible = true; scene.add(root);
    const dimensions = api.getDimensions();
    return { id: activeVehicleId, root, rig: parkedRig, parkedDecals, parkedAttachedDecals, ownedGeometries, look, streetData: data, twoWheeler, appearance: car.appearance, stripped, pose: { ...pose }, ...dimensions };
  };
  api.disposeParked = record => {
    if (!record?.root) return;
    scene.remove(record.root);
    record.parkedDecals?.dispose();
    for (const mesh of record.parkedAttachedDecals || []) mesh.userData?.dispose?.();
    if (record.rig) record.rig.dispose();
    else record.root.traverse(node => { if (node.isInstancedMesh) node.dispose(); });
    for (const geometry of record.ownedGeometries || []) geometry.dispose();
    record.root = null;
  };
  api.attachParked = record => {
    if (!record?.root) return false;
    dismountTwoWheeler();
    const look = record.look, data = record.streetData, appearance = record.appearance || null;
    previewing = false; stripped = record.stripped; garage.setVehicle(look.type); mount(look);
    setStreetVisual(data); parkedPose = null;
    if (record.twoWheeler) mountTwoWheeler(record.twoWheeler.modelId, record.twoWheeler.options);
    if (appearance) applyVehicleAppearance(appearance);
    activeVehicleId = record.id;
    api.disposeParked(record); applyVehicleVisibility();
    return true;
  };
  api.takeStreetVehicle = (type, street = null) => {
    if (!VEHICLES.some(v => v.id === type)) return false;
    dismountTwoWheeler();
    activeVehicleId = ++parkedId;
    // A stolen street car becomes the active vehicle. Persist the selected base
    // so a later sync (or re-entry after walking) cannot restore the old garage car.
    previewing = false;
    stripped = false;
    let nextAppearance = street?.appearance || generateVehicleAppearance({
      vehicleId: street?.model || type,
      seed: street?.seed ?? `${street?.model || type}:${activeVehicleId}`,
      family: street?.model || type,
    });
    if (street?.plateText && nextAppearance.plateText !== street.plateText) nextAppearance = { ...nextAppearance, plateText: street.plateText };
    if (street?.color && !street.appearance) {
      // Parked props currently render only their instance color. Do not invent
      // unseen replacement panels when transferring one to the player.
      nextAppearance = { ...nextAppearance, mainColor: `#${street.color.getHexString()}`, mainColorName: null, colorTier: null, componentColors: {}, mismatchedPanel: null, decals: [] };
    }
    garage.setVehicle(type);
    if (curLook.type !== type) mount(cleanLook({ type, livery: ALL_LIVERIES[type]?.[0]?.id, parts: {} }));
    applyStrip();
    car.wings = false; car.floats = false; air.reset(); water.reset();
    document.documentElement.classList.remove('pd-wings');
    setStreetVisual(street);
    applyVehicleAppearance(nextAppearance);
    applyVehicleVisibility();
    return true;
  };
  api.takeTwoWheeler = record => {
    if (!getTwoWheelModel(record?.modelId)) return false;
    if (!api.takeStreetVehicle('motorino')) return false;
    const id = record.trafficId ?? record.vehicleId ?? record.id;
    if (Number.isFinite(Number(id))) { activeVehicleId = Number(id); parkedId = Math.max(parkedId, activeVehicleId); }
    const options = { ...record.options, vehicleId: id, plateText: record.appearance?.plateText || record.plateText || record.options?.plateText };
    mountTwoWheeler(record.modelId, options);
    applyVehicleAppearance(record.appearance || null);
    return true;
  };
  // used by src/vehicle-events.js (the ZEN gag and the night race)
  api.holdSim = b => { holdSimFlag = !!b; if (b) { car.vx = car.vz = 0; } };
  api.setStripped = b => { stripped = !!b; applyStrip(); };
  Object.defineProperty(api, 'stripped', { get: () => stripped });
  api.lockSwap = b => { swapLock = !!b; };
  // line of sight over the building footprints: the garage camera uses it to swing round walls instead of through them
  api.sightClear = (ax, az, bx, bz, levelY = NaN) => {
    let ok = true;
    walls2d.query(Math.min(ax, bx) - 0.5, Math.min(az, bz) - 0.5, Math.max(ax, bx) + 0.5, Math.max(az, bz) + 0.5, s => {
      if (!ok) return;
      // Walls are shared by stacked streets. A wall on another deck must not
      // block pedestrian access or exits on this one.
      if (Number.isFinite(levelY) && Number.isFinite(s.lv) && Math.abs(levelY - s.lv) > 2.6) return;
      const d1x = bx - ax, d1z = bz - az, d2x = s[2] - s[0], d2z = s[3] - s[1], den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-9) return;
      const ex = s[0] - ax, ez = s[1] - az, t = (ex * d2z - ez * d2x) / den, u = (ex * d1z - ez * d1x) / den;
      if (t > 0 && t < 1 && u > 0 && u < 1) ok = false;
    });
    return ok;
  };
  api.puff = puff;
  api.camFx = ({ trauma = 0, kick = 0, hop = 0 } = {}) => { cam.trauma = Math.max(cam.trauma, trauma); cam.kick = Math.max(cam.kick, kick); if (hop) car.hopV = Math.min(2.6, car.hopV + hop); };   // a shake and a field-of-view punch (the landfill plunge, src/discarica.js)
  api.camMoment = k => { cam.mom = clamp(+k || 0, 0, 1); };   // 0..1: the chase camera backs off and rises, the field of view opens (src/event-dump.js sets it while the lapa falls)
  api.air = air; api.water = water;   // test hooks and the wake (src/main.js)
  api.teleport = (x, z, th) => {
    Object.assign(car, { x, z, th, vx: 0, vz: 0, vf: 0, w: 0, slip: 0, drift: 0, dLatch: 0, psiDot: 0, psiPrev: th, hop: 0, hopV: 0, gripLoss: 0, kickT: 0, bank: 0, bankV: 0, wheelie: 0, hsT: 0, steer: 0, sIn: 0 });
    camState.init = false;
    sphere.reset(); air.reset(); water.reset();
  };
  // Live switch between the bicycle model ('classic') and the rolling-ball model ('sphere'); position, heading and speed carry over.
  api.setPhysics = mode => {
    const on = mode === 'sphere'; if (on === SPHERE) return;
    SPHERE = on; sphere.reset(); car.psiPrev = Math.atan2(car.vx, car.vz); car.psiDot = 0; car.hop = car.hopV = 0;
  };
  // the player's field of view: applied to the camera at once, so the view behind the Options panel changes while the slider moves (the game is paused there and updateCamera does not run)
  api.setFov = deg => {
    const v = clamp(+deg || 60, 40, 100), d = v - baseFov; baseFov = v;
    if (!d) return;
    cam.fov += d; camera.fov += d; camera.updateProjectionMatrix();
  };
  api.physicsMode = () => SPHERE ? 'sphere' : 'classic';
  api.fly = () => ({ wings: !!car.wings, floats: !!car.floats, flying: !!car.flying, agl: car.agl, y: car.fy, wet: car.wet });
  events = createVehicleEvents({ scene, camera, car, groundY, roadVerts, api, audio, mobile: QUALITY });
  api.events = events;
  if (qs.has('debug') || qs.has('pdveh')) window.pdVehicle = api;   // test hook
  return api;
}
