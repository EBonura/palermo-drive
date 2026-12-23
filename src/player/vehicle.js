import { settleBody, touchDown } from './vehicle-suspension.js';
import { clearsVehicle } from '../walls/clearance.js';
import { drivenWheels } from '../vehicles/wheel-motion.js';
// Player vehicle: seven vehicles (three lape, three two-wheelers, a tamarro hatchback), handling with drift/nitro/two-wheel lift
// for the lape, leaning and wheelies for the bikes, tamarro tuning parts, synthesised engines, collision response and chase camera.
// Owned by the driving work. Models are built in src/player/vehicle-models.js, sound in src/player/vehicle-audio.js, the saved look and wallet in src/garage/garage.js.
// main.js owns input (env.keys), the world and the render loop; it calls physics(dt) at a fixed 120 Hz, then updateVisual(dt) and
// updateCamera(dt) once per frame.
//
// Handling is an arcade bicycle model tuned for fun on a keyboard or phone pads (feel inspired by classic arcade street racers): lots of
// grip and a speed-sensitive steering lock for normal driving, and a separate drift state (handbrake, brake-tap-and-turn, or a big slide)
// in which steering sets the slip angle you hold instead of the yaw rate. Velocity is rotated towards the nose by a capped "tyre" rate, so
// grip loss, slides and drifts all come from one rule. Lape are tall, so they roll a lot and tip onto two wheels in hard fast turns.
// Bikes bank into corners instead, pop wheelies on a launch and can be high-sided by a big pothole. The car just grips more.
// The rolling-ball model in src/player/vehicle-sphere.js is the default for the yaw, grip, movement and wall part (same inputs and car fields); ?physics=classic gets the bicycle model.
// ?speed=N scales every vehicle's speed and acceleration (default 1.5, 1 is the original feel); see SPEED_SCALE.
import { VehicleRoot } from '../vehicles/detail.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { D, groundY, hooks, typing } from '../core/core.js';
import { garage, cleanLook, lookKey, LIVERIES as ALL_LIVERIES, VEHICLES, STATS } from '../garage/garage.js';
import { fitStreetKit, buildVehicleModel, buildLocalRig, repaint, tickShared, geoKey } from './vehicle-models.js';
import { createVehicleAudio } from './vehicle-audio.js';
import { createRiderDial, createRadioTablet, createNavigationPhone, createCockpitMirrors, createCarCabin, createBusCabin, layoutCockpitDisplays } from './cockpit-display.js';
import { SURF, VSURF } from '../vehicles/surface.js';
import { VEHICLE_FAMILIES } from '../vehicles/parametric-vehicles.js';
import { defineChassisReference } from '../vehicles/vehicle-construction.js';
import { MOVING_PART_PROFILES, computeAckermannAngles, createMovingPartsController, createVehicleLightingController } from '../vehicles/moving-parts.js';
import PLAYER_LIGHTING from '../../assets/vehicles/player-lighting.json' with { type: 'json' };
const CAR_MOVING_PART_IDS = ['frontLeftDoor', 'frontRightDoor', 'hood', 'trunk'];
import { createVehicleEvents } from './vehicle-events.js';
import { createSphere } from './vehicle-sphere.js';
import { createCoast } from './vehicle-coast.js';   // the empty vehicle that rolls on after a driver gets out at speed
import { createWater, WET_TOP, WET_GRIP } from './vehicle-water.js';   // floats: drive on the sea (src/player/vehicle-water.js)
import { createAir, CAP as AIR_CAP } from './vehicle-air.js';   // wings: fly (src/player/vehicle-air.js)
import { createTyreSmoke } from './vehicle-smoke.js';
import { createTrails } from './vehicle-trails.js';   // vapour from the wing tips while flying (src/player/vehicle-trails.js)
import { QUALITY } from '../ui/mobile.js';
import { vp } from '../core/viewport.js';
import { facadeOffset } from './camera-sides.js';
import { createCameraClear } from './camera-clear.js';   // the chase camera stays under tunnel roofs, gate vaults and flyover decks
import { sfx } from '../audio/sfx.js';
import { footprintOf } from './player-footprint.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => a - TAU * Math.floor((a + PI) / TAU);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- tuning ----------
// BASE is the Calessino. Each vehicle overrides what makes it feel different (see PRESET).
const HB_V = 7, HB_STEER = 0.55;   // the one brake becomes the handbrake above this speed (m/s, about 25 km/h) and this much steering (0 to 1), as the pad's LT always did
const BASE = {
  L: 1.85,           // wheelbase for the kinematic yaw rate, m
  lock: 0.72,        // full steering lock at standstill, rad
  lockV: 12,         // steering lock = lock / (1 + (v / lockV)^2), halved at 12 m/s
  aGrip: 12.5,       // max lateral acceleration with full grip, m/s^2 (about 1.3 g)
  aDrift: 8.5,       // max lateral acceleration while drifting
  kGrip: 16,         // how hard grip pulls the velocity towards the nose (1/s)
  kDrift: 2.4,
  sigMax: 0.6,       // drift angle a full steering input asks for, rad (about 34 degrees)
  scrubSlip: 4.0,    // speed lost per unit of sin(slip angle) while sliding, m/s^2
  scrubDrift: 0.8,   // constant speed scrub while in drift state
  driftV: 5,   // minimum speed (m/s) for a handbrake drift (the one brake turns into the handbrake only from HB_V)
  nG: 5,
  gearV: [0, 7, 12, 18.5, 24.5, 30],      // speed at the rev limiter in each gear, m/s (top about 108 km/h)
  gearA: [0, 9.2, 7.0, 5.2, 4.0, 3.1],    // peak engine acceleration in each gear, m/s^2
  cvt: false,        // scooters: one smooth gear, rpm follows the throttle
  brake: 14, hbrake: 4.5, reverseV: 6, reverseA: 5,
  drag: 0.0012, roll: 0.35,
  nosTime: 3.4,      // seconds of boost from a full bar
  nosThrust: 6.0, nosTop: 1.17, nosTorque: 1.3,   // about 124 km/h flat out with nitro
  nosDriftFill: 0.45, nosSpeedFill: 0.04, nosDriftSlip: 0.2, nosDriftV: 7,   // nitro refill: a drift fills 0.45 of the bar per second (a typical 1.2 s handbrake drift is worth about half a bar) once the slip angle reaches nosDriftSlip rad and the speed nosDriftV m/s; below those it ramps in linearly. TUNABLE
  tipA0: 8.5, tipA1: 3, tipMax: 0.17, tipGrip: 0.12,   // lateral accel where the inner wheels start to lift, range, max extra lean (rad), grip lost at full lift
  rollGain: 0.0085, rollMax: 0.16, pitchK: 0.0075, pitchMax: 0.09,
  bike: false, bankGain: 0, bankMax: 0.6, wheelie: 0, wheelV: 14,   // bikes: lean per m/s^2, max lean, max wheelie (rad), speed where it fades
  R: 0.74, AXLE: 0.72,   // collision: two circles of radius R, AXLE metres ahead of and behind the centre
  probes: [1, -1],       // where the circles are, in AXLE (a long vehicle has more than two, or a pole would pass between them)
  nose: 0.3,             // how far ahead of the centre the bonnet camera stands, m
  pivot: 0,              // how far behind the centre the vehicle turns about, m (the bus: its rear axle, so the nose swings wide and the tail swings out the other way; 0: about its middle)
  camK: 1, camH: 1.3, eye: 1.55,   // chase camera scale, look-at height, bonnet camera height
  // camNear / camFar: [distance, height] of the near and far chase views for a long vehicle (the camion and the autobus), in place of camK's scale, which put a
  // 12 m bus 24 to 31 m back and 12 to 17 m up; camAhead: how far ahead of the middle it looks (3.5 for the rest), towards the cab. Unset for every other vehicle.
  glk: 1,            // share of the grip lost to potholes, gravel and kerbs that bites (Stability ticks from the Garage parts lower it, see applyPreset)
};
const PRESET = {
  calessino: {},
  // loaded cargo lapa: heavier, slower, tips sooner, long wheelbase
  cassone: { L: 2.1, lock: 0.66, aGrip: 13.25, aDrift: 9.15, gearV: [0, 7.32, 12.8, 19.51, 26.21, 31.7], gearA: [0, 9.8, 7.55, 5.56, 4.24, 3.31], brake: 14, tipA0: 10.03, tipMax: 0.2, nosThrust: 6, AXLE: 0.82, camK: 1.12, camH: 1.5, eye: 1.62, nosTime: 3.4 },
  // small, light and nimble, but weak and tippy
  lapa50: { L: 1.55, lock: 0.82, aGrip: 13.25, aDrift: 8.99, gearV: [0, 7.2, 12, 18, 24, 30], gearA: [0, 9.8, 7.23, 5.37, 4.08, 3.15], tipA0: 8.5, tipMax: 0.2, R: 0.64, AXLE: 0.58, camK: 0.92, camH: 1.25, eye: 1.45, nosThrust: 6, nosTime: 3.4, brake: 14 },
  // Vespa: quick off the line, leans, pops a wheelie, tops out at about 100 km/h
  vespa: { bike: true, nG: 4, gearV: [0, 8.35, 15.51, 25.05, 33.4], gearA: [0, 10.4, 7.8, 5.63, 4.23], L: 1.2, lock: 0.55, aGrip: 14, aDrift: 9.98, kGrip: 18, tipGrip: 0, tipA0: 99, rollGain: 0, rollMax: 0, bankGain: 0.047, bankMax: 0.62, wheelie: 0.34, wheelV: 13, pitchK: 0.016, pitchMax: 0.17, R: 0.46, AXLE: 0.5, camK: 0.84, camH: 1.15, eye: 1.62, brake: 14, hbrake: 4, scrubSlip: 3.2, nosTime: 3.94, nosThrust: 6 },
  // big-wheel scooter: smooth CVT, stable, fast, hardly wheelies
  scooterone: { bike: true, nG: 1, cvt: true, gearV: [0, 35], gearA: [0, 10.4], L: 1.4, lock: 0.5, aGrip: 14.75, aDrift: 10.38, kGrip: 18, tipGrip: 0, tipA0: 99, rollGain: 0, rollMax: 0, bankGain: 0.04, bankMax: 0.58, wheelie: 0.13, wheelV: 11, pitchK: 0.016, pitchMax: 0.15, R: 0.5, AXLE: 0.56, camK: 0.88, camH: 1.25, eye: 1.7, brake: 14, nosThrust: 6.4, nosTime: 3.94 },
  // little naked bike: revvy, twitchy, big wheelies
  motorino: { bike: true, nG: 5, gearV: [0, 7.86, 13.75, 19.65, 26.52, 33.4], gearA: [0, 10.4, 7.75, 5.86, 4.54, 3.59], L: 1.3, lock: 0.5, aGrip: 13.25, aDrift: 9.11, kGrip: 19, tipGrip: 0, tipA0: 99, rollGain: 0, rollMax: 0, bankGain: 0.05, bankMax: 0.72, wheelie: 0.62, wheelV: 17, pitchK: 0.018, pitchMax: 0.18, R: 0.44, AXLE: 0.52, camK: 0.84, camH: 1.15, eye: 1.55, brake: 14, nosThrust: 6.6, sigMax: 0.65, nosTime: 3.67 },
  // horse and sulky (the night race, not in the garage): fast in a straight line, understeers through wide turns, no tipping
  sulky: { L: 3.2, lock: 0.45, lockV: 18, aGrip: 8.5, aDrift: 6.5, kGrip: 9, sigMax: 0.5, nG: 1, cvt: true, gearV: [0, 25], gearA: [0, 8.8], brake: 9, hbrake: 3.5, tipA0: 99, tipMax: 0, tipGrip: 0, rollGain: 0.002, rollMax: 0.04, pitchK: 0.004, R: 0.6, AXLE: 1.0, camK: 1.25, camH: 1.6, eye: 1.9, nosThrust: 4, nosTop: 1.1 },
  // tamarro hatchback: grippy, quick, flat, a long wheelbase for stability
  tascia: { L: 2.4, lock: 0.62, aGrip: 15.5, aDrift: 10.8, kGrip: 18, gearV: [0, 8, 14, 21, 28, 35], gearA: [0, 11, 8.53, 6.51, 5.05, 4.04], tipA0: 99, tipMax: 0, tipGrip: 0, rollGain: 0.0042, rollMax: 0.08, pitchK: 0.006, R: 0.8, AXLE: 0.95, camK: 1.1, camH: 1.2, eye: 1.25, brake: 16, hbrake: 5.5, nosThrust: 6.4, nosTime: 4.22 },
  // the lorry: 8.9 m long. A long wheelbase (twice the hatchback's turning circle), a steering lock that fades sooner with speed, a body that rolls and nods on its
  // springs; it never tips. Four circles for its length, the camera twice as far back. It drives to its Garage stats 7, 7, 7, 9, 7 (the owner, 5 Dec 2026): the Cassone's gears,
  // first gear 9.8, grip 14, nitro 3.94 s, brakes 14; how heavy it feels (slow heading, tail that hardly steps out) is src/player/vehicle-sphere.js TUNE.camion
  camion: { L: 4.75, lock: 0.7, lockV: 10, aGrip: 14, aDrift: 9.77, kGrip: 11, kDrift: 2, sigMax: 0.45, gearV: [0, 7.32, 12.81, 19.51, 26.21, 31.7], gearA: [0, 9.8, 7.73, 5.84, 4.52, 3.58], brake: 14, hbrake: 3, reverseV: 4, reverseA: 3.2,
    tipA0: 99, tipMax: 0, tipGrip: 0, rollGain: 0.012, rollMax: 0.13, pitchK: 0.022, pitchMax: 0.08, R: 1.2, AXLE: 3.1, probes: [1, 0.36, -0.36, -1], camK: 1.9, camH: 2.0, camNear: [8.8, 3.7], camFar: [11.4, 5], camAhead: 5.4, eye: 2.3, nose: 4.6, nosThrust: 6, nosTime: 3.94 },
  // the city bus: 11.8 m, the longest thing there is to drive. Axles 6.02 m apart and it turns about the rear one (pivot: the middle of the bus is 2.82 m ahead of
  // it), so the nose and the 2.7 m of overhang ahead of the front axle sweep wide and the 3.1 m of tail swings out the other way; little lock at speed. It drives to
  // its Garage stats 8, 8, 8, 9, 8 (the owner, 5 Dec 2026: after the Camion and better than it, as every unlock): the Camion's gears scaled to a top gear of 33.4 and a
  // first gear of 10.4, grip 14.75, brakes 15 and nitro 4.22 s, a step above the Camion's. A body that rolls on its air springs and nods when it stops (little of it: at
  // 0.035 rad the nose is already 0.2 m down); it never tips. Seven circles of 1.25 m for its length, the camera 2.4 times as far. A bus taken from the street drives as this (src/main.js).
  autobus: { L: 6.02, pivot: 2.82, lock: 0.72, lockV: 8, aGrip: 14.75, aDrift: 10.29, kGrip: 10, kDrift: 2, sigMax: 0.35, gearV: [0, 7.71, 13.5, 20.56, 27.62, 33.4], gearA: [0, 10.4, 8.2, 6.2, 4.8, 3.8], brake: 15, hbrake: 2.4, reverseV: 3, reverseA: 2.4,
    driftV: 9, tipA0: 99, tipMax: 0, tipGrip: 0, rollGain: 0.013, rollMax: 0.11, pitchK: 0.02, pitchMax: 0.035, R: 1.25, AXLE: 4.65, probes: [1, 0.667, 0.333, 0, -0.333, -0.667, -1], camK: 2.4, camH: 2.3, camNear: [10.4, 4.1], camFar: [13, 5.4], camAhead: 6.4, eye: 2.4, nose: 5.95, nosThrust: 6.2, nosTime: 4.22 },
};
// Shared traffic must leave exactly the same space for a local vehicle
// and a remote driver. Build the immutable garage shapes only once.
export const GARAGE_FOOTPRINTS = Object.freeze(Object.fromEntries(
  Object.entries(PRESET).map(([type, preset]) => [type, footprintOf(preset)])
));
export const BOOST_K = 1.15, BOOST_S = 60;   // the push after a good mission (src/events/missions.js X.boostRow): +15% top speed and acceleration while car.boostT (seconds, counts down in update) is above 0; 60 s, a design choice to tune by playing
const BLESS = 2;   // stat ticks the Santuzza's miracle adds to the ride for its minute
// Owner request: everything faster. SPEED_SCALE multiplies top speeds, engine and nitro acceleration; braking, coasting drag, grip and the speed-sensitive
// steering lock scale with it so the handling keeps its character (see applyPreset). ?speed=1 gives the original feel. races.js reads it for the opponents.
export const SPEED_SCALE = +new URLSearchParams(location.search).get('speed') || 1.5;
const SS = SPEED_SCALE;
const T = { ...BASE };
const MODEL_LEN = 3.1;
// the paint schemes of the current vehicle: [{ id, name_it, name_en, color }]; ui and net read this
export const LIVERIES = ALL_LIVERIES.calessino;

export function createVehicle(env) {
  const { scene, camera, keys, walls2d, closestOnSeg, raisedMask, CURB, roadVerts, viewBlock, sea, world } = env;   // viewBlock(x0, z0, x1, z1): where tall props hide the car from the chase camera (props.js occlude), optional
  let baseFov = camera.fov;   // the player's field of view (Options, api.setFov); speed and nitro widen it from here
  const audio = createVehicleAudio({ keys });

  // ---------- the rig: the vehicle model currently driven (rebuilt when the vehicle or a geometry part changes) ----------
  // rig.root (world position and yaw) > lean (tips or banks) > tilt (pitch, roll) > [driver, bar, wheels, parts]. See vehicle-models.js.
  let borrowed = false, borrowedLook = null;   // driving a vehicle taken from the street (or one left on the street and taken back): the Garage's own choice stays in the save, untouched
  // Roll condition once per theft, in stock stat ticks. Keep it through
  // dismounts, garage previews and temporary boost recalculations.
  let streetCondition = null;
  let streetWheels = null;
  let streetKit = null;
  let rig = null, curLook = null, savedLook = null, previewing = false, vehicleVisible = true, streetVisual = null, streetData = null, parkedPose = null;
  let driverHome = null;   // where the rider sits on your own rig while it rides a stolen two-wheeler's street model
  function applyVehicleVisibility() {
    if (rig?.root) rig.root.visible = vehicleVisible && (!streetVisual || previewing) && (!interiorActive || !!rig.A?.cabin);   // a vehicle with a modelled cabin stays: its bonnet is seen from the seat
    if (streetVisual) streetVisual.visible = vehicleVisible && !previewing && !interiorActive;
  }
  function clearStreetVisual() {
    if (!streetVisual) return;
    if (driverHome && rig?.driver?.parent === streetVisual) driverHome.add(rig.driver);   // the rider goes back on your own vehicle's rig
    driverHome = null;
    scene.remove(streetVisual);
    streetWheels?.dispose(); streetWheels=null;
    streetVisual.traverse(node => { if (node.isInstancedMesh) node.dispose(); });
    for (const geometry of streetVisual.userData.ownedGeometries || []) geometry.dispose();
    streetKit = null;
    streetVisual = null;
    streetData = null;
    applyVehicleVisibility();
  }
  function setStreetVisual(data) {
    clearStreetVisual(); if (!data?.geometry || !data.material) return;
    streetData = data;
    car.foot = footprintOf(PRESET[car.type],data);
    // A few parked models (e.g. the passenger Ape) have no occupied
    // equivalent. Recess their glazing on this instance only, never in the
    // shared parked pool. Returning the car releases its temporary geometry.
    const root = new VehicleRoot(), m = new THREE.Matrix4();
    root.userData.ownedGeometries = [];
    let geometry = data.geometry;
    if (VSURF && !geometry.userData.seats && geometry.attributes.surf && rig?.kind !== 'bike') {
      const surf = geometry.attributes.surf;
      for (let i = 0; i < surf.count; i++) if (surf.getX(i) === SURF.glass) {
        if (geometry === data.geometry) {
          geometry = geometry.clone();
          root.userData.ownedGeometries.push(geometry);
        }
        geometry.attributes.surf.setX(i,SURF.pane);
      }
    }
    const mesh = new THREE.InstancedMesh(geometry, data.material, 1);
    m.compose(new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(...(data.scale || [1, 1, 1])));
    mesh.setMatrixAt(0, m); mesh.setColorAt(0, data.color || new THREE.Color(0xffffff)); mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    streetWheels=drivenWheels(mesh);
    mesh.frustumCulled = false; root.add(mesh); root.track(mesh);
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
    streetKit = fitStreetKit(root, data, curLook.type, curLook.parts);
    // The street model has no rider. Reattach on both takeover and re-entry.
    if (rig?.driver && rig.A.kind === 'bike') {
      driverHome = rig.driver.parent;
      root.add(rig.driver);
    }
    scene.add(root); streetVisual = root; applyVehicleVisibility();
  }
  const flameOuter = new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flameInner = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flameGeo = (r, h) => { const g = new THREE.ConeGeometry(r, h, 10, 1, true); g.translate(0, h / 2, 0); g.rotateX(-PI / 2); return g; };
  const FLAME_O = flameGeo(0.1, 1), FLAME_I = flameGeo(0.05, 0.7);
  // lights, indicators, opening doors, bonnet and boot (Marco's work, from feature/gameplay-e-diagnostica)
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
  const headLensMat = new THREE.MeshPhysicalMaterial({ color: '#d9e9f1', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });   // (a flat lens: three's two passes for a see-through double face drew it twice and set its program up again both times, every frame)
  const tailCaseMat = new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.55, metalness: 0.18 });
  const tailLensMat = new THREE.MeshStandardMaterial({ color: '#8d2022', roughness: 0.2, metalness: 0.08, emissive: '#4b0809', emissiveIntensity: 0.12 });
  const leftIndMat = new THREE.MeshBasicMaterial({ color: '#ff9b1a', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const rightIndMat = new THREE.MeshBasicMaterial({ color: '#ff9b1a', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const leftIndLamps = [];
  const rightIndLamps = [];
  const IND_G = new THREE.BoxGeometry(0.09, 0.06, 0.04);
  const brakeMat = new THREE.MeshBasicMaterial({ color: '#ff1a10', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const brakeLamps = [];   // their meshes: left out of the draw while the lamps are dark (opacity 0 draws nothing, but each was a draw and a change of material every frame)
  const ROUND_BRAKE_G = new THREE.CircleGeometry(.062,12).rotateY(PI);
  const ROUND_IND_G = new THREE.CircleGeometry(.038,12).rotateY(PI);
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


  const { puff, update: updateSmoke } = createTyreSmoke(scene, camera, vp);

  // ---------- state ----------
  const car = {
    x: 0, z: 0, th: 0, vx: 0, vz: 0, vf: 0, steer: 0, roll: 0, pitch: 0, rollV: 0, pitchV: 0, lastVf: 0, lift: 0,
    w: 0, sIn: 0, thr: 0, slip: 0, drift: 0, rpm: 0.15, gear: 1, shiftT: 0, nos: 0.6, nosMax: 1.8, nosAmt: 0, nosOn: false, nosLock: false, nosFreeT: 0, boostT: 0,
    psiPrev: 0, psiDot: 0, dLatch: 0, ax: 0, ay: 0, braking: false, scrape: 0, tip: 0, livery: 'blu', type: 'calessino', kind: 'lapa',
    hop: 0, hopV: 0, gripLoss: 0, kickT: 0, kickSgn: 0, skid: 0,   // road wear: bounce spring, grip lost to a pothole, forced two-wheel lean / high-side, tyre scrub 0..1
    lean: 0,           // signed visual lean -1..1 (lapa: tip * side, bike: bank). net.js sends this.
    bank: 0, bankV: 0, wheelie: 0, hsT: 0, hsSgn: 0, hsCool: 0, spin: 0, bass: 0,   // bikes
    lightsOn: false, highBeam: false, lights, movingParts,
  };
  let ticks = 0, seenTicks = 0, idleFrames = 99, footTicks = 0, seenFoot = 0, footIdle = 99;   // footTicks: the walking steps (src/main.js calls api.footStep), so the gang and the drinks keep their clock on foot
  let hitMag = 0, hitId = 0, nosStartId = 0;

  function nearestRoad(x, z) {
    let best = null, bd = Infinity;
    for (const v of roadVerts) { const d = (v[0] - x) ** 2 + (v[1] - z) ** 2; if (d < bd) { bd = d; best = v; } }
    return best;
  }
  function placeAt(x, z, th) {   // th given: exactly there, facing th (test link ?at=x,z,th: the stadium's pitch, a roof...); else on the nearest road vertex
    const v = th === undefined ? nearestRoad(x, z) : [x, z, th];
    Object.assign(car, { x: v[0], z: v[1], th: v[2], vx: 0, vz: 0, vf: 0, steer: 0, w: 0, sIn: 0, slip: 0, drift: 0, dLatch: 0, gear: 1, shiftT: 0, psiDot: 0, scrape: 0, hop: 0, hopV: 0, gripLoss: 0, kickT: 0, skid: 0, bank: 0, bankV: 0, wheelie: 0, hsT: 0, hsCool: 0 });
    car.rollV = car.pitchV = car.ax = car.ay = car.lastVf = 0;
    camState.init = false;
    sphere.reset(); air.reset(); water.reset();
  }

  // ---------- collision ----------
  // Two circles along the car against the building wall segments. A contact is resolved with an
  // impulse (small bounce, tangential friction so the car scrapes along instead of stopping, a bit of
  // yaw) and a position push. Called on sub-steps of at most 0.35 m so nothing can tunnel.
  const I_YAW = 1.7;
  // ground under the classic model's car: the terrain, or the bridge deck / tunnel floor it is on (hooks.level, src/roads/bridges.js); car.deck is its height over the terrain
  const gB = (x, z) => { if (hooks.level && car.deck) { const y = hooks.level(x, z, groundY(car.x, car.z) + car.deck + 0.3); if (y === y) return y; } return groundY(x, z); };
  function collide() {
    const sn = Math.sin(car.th), cs = Math.cos(car.th);
    let touched = false;
    for (const sgn of T.probes) {
      const a = T.AXLE * sgn;
      const cx = car.x + sn * a, cz = car.z + cs * a;
      let px = 0, pz = 0;
      walls2d.query(cx - T.R, cz - T.R, cx + T.R, cz + T.R, s => {
        if (s.rampGate && !s.rampGate(car.x, car.z, car.flying ? car.fy : undefined)) return;   // the steel of a ramp (src/roads/ramps.js); this model has no climb, so only the footprint counts
        if (s.lv !== undefined && (Math.abs(groundY(car.x, car.z) + (car.deck || 0) - s.lv) > 2.6 || car.vault > 0)) return;   // a parapet or tunnel wall on another level, or a car in the air
        const [qx, qz] = closestOnSeg(cx + px, cz + pz, s);
        const dx = cx + px - qx, dz = cz + pz - qz, d = Math.hypot(dx, dz);
        if (d >= T.R) return;
        if ((s.lv === undefined || s.crest !== undefined) && (car.flying || (s.crest !== undefined && car.vault > 0)) && clearsVehicle(s, qx, qz, car.flying ? car.fy : groundY(car.x,car.z) + (car.deck || 0), groundY)) return;
        if (s.fn && hooks.breakFence) { const nn = d > 1e-4 ? [dx / d, dz / d] : [0, 0], vs = -(car.vx * nn[0] + car.vz * nn[1]); if (vs > 0 && hooks.breakFence(s, vs, nn[0], nn[1], car)) return; }   // a fence panel: smashed above a speed (src/walls/fences.js)
        // a jump bridge (LANDMARK_ZONES in src/roads/bridges.js): fast and fairly square on, the parapet is vaulted and the car flies off the deck
        if (s.jump && Math.hypot(car.vx, car.vz) > 11 && (car.vx * dx + car.vz * dz) / d < -4.5) { car.vault = 2.5; car.dfv = 2.5; return; }
        let nx, nz;
        if (d > 1e-4) { nx = dx / d; nz = dz / d; }
        else { const ex = s[2] - s[0], ez = s[3] - s[1], el = Math.hypot(ex, ez) || 1; nx = -ez / el; nz = ex / el; }
        const push = T.R - d;
        px += nx * push; pz += nz * push;
        touched = true;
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
    const [x0, z0, x1, z1] = hooks.bounds; // world streaming (src/city/world.js) widens this to the whole city; defaults to D.bounds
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
  // the sphere model (src/player/vehicle-sphere.js, the default) replaces the yaw, grip, movement and wall response below; everything else is shared
  let SPHERE = qs.get('physics') !== 'classic';   // switchable at run time: api.setPhysics('classic' | 'sphere')
  const water = createWater({ car, sea });
  const sphere = createSphere({ car, T, walls2d, closestOnSeg, raisedMask, CURB, groundY, hooks, onHit: m => { if (m > hitMag) hitMag = m; }, waterAt: water.floorAt, rampAt: env.rampAt, onLand: hit => landed(hit) });
  let lastTune = null;   // the arguments of the last sphere.tune (applyPreset): the rolling empty vehicle is tuned the same
  const coast = createCoast({ car, T, hooks, groundY, ss: SS, deps: { walls2d, closestOnSeg, raisedMask, CURB, groundY, waterAt: water.floorAt, rampAt: env.rampAt } });
  const trails = createTrails({ scene });
  const air = createAir({ car, keys, groundY, floorAt: sphere.floorAt, roofAt: (x, z) => world ? world.roofAt(x, z) : NaN, detailAt: (x, z) => world ? world.detailAt(x, z) : 2, isWater: water.isWater, onEvent: (kind, a, b, x, z) => airEvent(kind, a, b, x, z) });
  if (qs.get('drive')) for (const k of qs.get('drive').split(',')) keys[k.length === 1 ? 'Key' + k.toUpperCase() : k] = true;
  let prevFlying = false, descentHeld = false;
  function physics(dt) {
    ticks++;
    if (frozen || holdSimFlag) return;
    if (freezeAt >= 0 && (simT += dt) >= freezeAt) { frozen = true; console.warn('[veh]', JSON.stringify({ type: car.type, vf: +car.vf.toFixed(1), wheelie: +car.wheelie.toFixed(2), pitch: +car.pitch.toFixed(2), bank: +car.bank.toFixed(2), tip: +car.tip.toFixed(2), ay: +car.ay.toFixed(1), gear: car.gear })); }
    // One brake for every controller (the owner, 8 Dec 2026: the phone only has FRENO, and that is how the game is played): S, the down arrow, Space, the pad's LT and the phone's
    // FRENO are the same button. Straight or nearly so it brakes (and reverses from a stop); held while turning hard at speed it is the handbrake instead, a drift that keeps the
    // speed (the pad's LT has worked like this since the start, src/ui/gamepad.js). hb and down are decided below, once the speed and the smoothed steering are known.
    // Keep the suspension and collisions live while the driver climbs in.
    const brakeHeld = !car.boarding && !!(keys.KeyS || keys.ArrowDown || keys.Space);
    const wasAirborne = car.flying && !air.state.rest;
    // ----- floats and wings (src/player/vehicle-water.js, src/player/vehicle-air.js): how wet we are, and the height while we fly -----
    water.step(dt);
    if (car.wings || car.flying) air.step(dt, SPHERE ? sphere.state.y : groundY(car.x, car.z) + car.lift, brakeHeld);
    const wet = car.wet || 0, flying = !!car.flying;

    // The horn becomes a horizontal brake from liftoff. A held press stays
    // a brake on touchdown (including roofs) until the driver releases it.
    const airborne = wasAirborne || (flying && !air.state.rest);
    if (airborne && rawH) airBrake = true;
    const up = !car.boarding && !airBrake && (keys.KeyW || keys.ArrowUp);
    // A held descent can brake after landing. Reverse needs a fresh press.
    descentHeld = brakeHeld && (airborne || descentHeld);
    const brakeKey = brakeHeld && !airborne && !airBrake;
    const left = keys.KeyA || keys.ArrowLeft, right = keys.KeyD || keys.ArrowRight;
    const nosKey = !car.boarding && !airBrake && (keys.ShiftLeft || keys.ShiftRight);
    // Sticks are positive right. Vehicle yaw is positive left.
    const sIn = car.boarding ? 0 : left || right ? Number(!!left) - Number(!!right) : -(car.touchSteer || car.padSteer || 0);

    // smoothed inputs (digital pads ramp in, opposite input flips quickly)
    const rate = sIn === 0 ? 10 : (car.sIn === 0 || Math.sign(sIn) === Math.sign(car.sIn) ? 6.5 : 13);
    car.sIn += (sIn - car.sIn) * Math.min(1, rate * dt);
    car.thr += ((up ? 1 : 0) - car.thr) * Math.min(1, 9 * dt);

    let sn = Math.sin(car.th), cs = Math.cos(car.th);
    let vf = car.vx * sn + car.vz * cs, vl = car.vx * cs - car.vz * sn;
    // the brake turns into the handbrake above HB_V m/s with the steering past HB_STEER (a little less to stay in it, so a drift does not flicker in and out); a full lock takes about
    // 0.1 s to build from a key, so braking and steering at the same moment drifts, and a brake in a straight line, or a slow corner, is a brake
    const hb = brakeKey && vf > HB_V && Math.abs(car.sIn) > (car.hb ? HB_STEER - 0.2 : HB_STEER), down = brakeKey && !hb;
    car.hb = hb;
    const v0 = Math.hypot(vf, vl);
    car.slip = v0 > 2 && vf > 0.5 ? clamp(Math.atan2(-(vl - T.pivot * car.w), vf), -1.4, 1.4) : 0;   // + = nose left of the velocity

    // ----- nitro -----
    if (car.nosFreeT > 0) car.nosFreeT = Math.max(0, car.nosFreeT - dt);   // a miracle of the Santuzza (src/jobs/job-festino.js): the nitro never runs out for car.nosFreeT seconds
    if ((car.nosFreeT > 0) !== blessed) { blessed = car.nosFreeT > 0; if (curLook) applyPreset(curLook.type); }   // and its stat ticks come and go with it (applyPreset reads car.nosFreeT)
    if (car.boostT > 0) car.boostT = Math.max(0, car.boostT - dt);   // the push after a good mission: the same, its factor is in T (applyPreset reads car.boostT)
    if ((car.boostT > 0) !== boosted) { boosted = car.boostT > 0; if (curLook) applyPreset(curLook.type); }
    const nosFree = (car.flying && car.agl > 1) || car.nosFreeT > 0;   // up in the air the nitro never runs out (src/player/vehicle-air.js)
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
    if (vf > T.driftV && hb) car.dLatch = 0.35;   // (the brake-tap drift of a separate brake is now this same handbrake, see brakeKey)
    car.dLatch = Math.max(0, car.dLatch - dt);
    let dT = 0;
    if (vf > T.driftV && (car.dLatch > 0 || (sa > (SPHERE ? 0.42 : 0.24) && !against))) dT = 1;
    car.drift += (dT - car.drift) * Math.min(1, (dT > car.drift ? 10 : 5) * dt);
    const d = car.drift;

    // ----- longitudinal -----
    const thrOn = up || nosWant;
    let g = car.gear;
    const vMul = (car.spisaSlow ? .9 : 1) * (1 + (T.nosTop - 1) * nm) * (1 - (1 - WET_TOP) * wet);   // on the water the gears top out lower
    let aDrive = 0, brakeA = 0;
    if (car.shiftT > 0) car.shiftT -= dt;
    else {
      const r = Math.abs(vf) / (T.gearV[g] * vMul);
      if (g < T.nG && r > 0.95 && thrOn && vf > 0) { g++; car.shiftT = 0.1; }
      else if (g > 1 && r < 0.45) g--;
      car.gear = g;
    }
    let rr = Math.abs(vf) / (T.gearV[g] * vMul);
    car.braking = airBrake;
    if (thrOn) {
      if (vf < -0.6) { brakeA = T.brake; car.braking = true; }
      else {
        aDrive = T.gearA[g] * torque(rr) * (car.shiftT > 0 ? 0 : 1) * (1 + (T.nosTorque - 1) * nm);
        if (rr > 1) aDrive *= Math.max(0, 1 - (rr - 1) * 25);
        aDrive += T.nosThrust * nm;
      }
    } else if (down) {
      if (vf > 0.6) { brakeA = T.brake; car.braking = true; }
      else if (!descentHeld && vf > -T.reverseV) { aDrive = -T.reverseA; car.gear = g = 1; }
    }
    if (hb) brakeA += T.hbrake * (SPHERE ? 0.45 : 1);   // sphere: the handbrake is mostly a yaw flick and a grip cut, not a brake
    if (car.gripLoss > 0) { aDrive *= 1 - 0.4 * car.gripLoss * T.glk; brakeA *= 1 - 0.5 * car.gripLoss * T.glk; }   // e6: gravel, sand and grass (src/city/world.js drivePlayer) and potholes: the tyres spin and lock before they bite
    // in the air nothing rolls or brakes the engine, so the speed holds when the throttle is let go; on the water what is above the water top speed is dragged off
    const jumping = SPHERE && sphere.state.air;   // off a ramp (the sphere model): the wheels spin on nothing
    car.airT = jumping ? (car.airT || 0) + dt : 0;   // how long this jump has lasted (src/progress/show-off.js pays for a long one near people)
    if (jumping) { aDrive *= 0.15; brakeA = 0; }
    const coast = flying || jumping ? 0.25 + 0.5 * T.drag * vf * vf : (thrOn ? 0 : 1.1 * SS) + T.roll + T.drag * vf * vf + wet * 0.55 * Math.max(0, Math.abs(vf) - WET_TOP * T.gearV[T.nG]);
    // Gravity along the slope: the Cassaro really does climb towards Porta Nuova.
    // (the sphere model reads the floor at the ball's own height: from the open cutting before a tunnel's mouth the terrain 1.2 m ahead is the hill over the portal,
    // a "slope" of 500 % that stopped the car dead at the mouths of the Monte Ercta tunnel and of a car park ramp, x -891, z -380; the same off the end of a deck onto its embankment)
    const gS = SPHERE && sphere.state.ready ? (x, z) => sphere.floorAt(x, z, sphere.state.y) : gB;
    const slope = flying ? 0 : (gS(car.x + sn * 1.2, car.z + cs * 1.2) - gS(car.x - sn * 1.2, car.z - cs * 1.2)) / 2.4;
    vf += (aDrive - 9.81 * slope) * dt;
    if (flying && car.agl > 3 && vf > AIR_CAP) vf -= (vf - AIR_CAP) * Math.min(1, 4 * dt);   // the tile streamer cannot build the city faster than this (measured, see CAP in src/player/vehicle-air.js)
    const resist = (brakeA + coast) * dt;
    vf = Math.abs(vf) <= resist ? 0 : vf - Math.sign(vf) * resist;
    if (airBrake) {
      // Slow along the actual velocity, even when banking or flying backwards.
      // From the 45 m/s flight cap this takes about 1.8 s. Never overshoot zero.
      const speed = Math.hypot(vf, vl);
      const keep = speed > 0 ? Math.max(0, 1 - 25 * dt / speed) : 0;
      vf *= keep; vl *= keep;
    }
    // rpm for the gauge and the engine sound
    rr = Math.abs(vf) / (T.gearV[g] * vMul);
    const rpmT = T.cvt ? clamp(0.3 + 0.45 * Math.max(car.thr, car.nosAmt) + 0.25 * rr, 0.14, 1.02) : clamp(Math.max(0.16 + 0.12 * car.thr, rr), 0.14, 1.02) * (car.shiftT > 0 ? 0.88 : 1);
    car.rpm += (rpmT - car.rpm) * Math.min(1, 14 * dt);
    car.ax += ((vf - car.lastVf) / dt - car.ax) * Math.min(1, 8 * dt);
    car.lastVf = vf;

    // The drift refill: measured with a handbrake drift at city speed (15 to 23 m/s) it used to give only about 0.08 of the bar per second over the first second, and 0.26 at best once the
    // slip had built up, because the slip had to reach 0.35 rad (it needs about 0.8 s of the handbrake to get there, the car yaws slowly at first) and a drift rarely lasts that long before the
    // car has spun round or hit something. The ramps are now shorter (0.2 rad, 7 m/s) and the rate higher, so a typical drift (about 1.2 s before the car has swung round) is worth about half a bar and a short one
    // still pays (the owner asked for drifting to refill the nitro, 8 Dec 2026). The Style multiplier (styleK) and the cap at 1 (an overcharge from a stigghiola never refills) are unchanged.
    // nitro bar: burns while boosting, refills with speed and (a lot) with drifting; a stigghiola overcharges it past 1 (up to car.nosMax), which only burns off, never refills
    if (nosWant && !nosFree) car.nos = Math.max(0, car.nos - dt / T.nosTime);
    else {
      const sp01 = clamp(vf / (28 * SS), 0, 1);
      const dFill = T.nosDriftFill * d * clamp(sa / T.nosDriftSlip, 0, 1) * clamp(vf / T.nosDriftV, 0, 1);
      car.nosCharge = car.nos < 1 && dFill > 0.08;   // the bar glows pink while a drift is filling it (src/ui.css .nosbar.charge)
      if (car.nos < 1) car.nos = Math.min(1, car.nos + (T.nosSpeedFill * sp01 + dFill) * (T.styleK || 1) * dt);
    }
    if (nosWant && !nosFree) car.nosCharge = false;

    // rebuild world velocity after the drive forces
    car.vx = sn * vf + cs * vl; car.vz = cs * vf - sn * vl;

    if (SPHERE) sphere.step(dt, { hb, d, against });
    else {
      // ----- yaw -----
      const v1 = Math.hypot(car.vx, car.vz);
      const delta = T.lock / (1 + (v1 / T.lockV) ** 2);
      const wCap = T.aGrip * 0.92 * (1 - T.tipGrip * car.tip) * (1 - 0.75 * car.gripLoss * T.glk) / Math.max(Math.abs(vf), 3);
      const wN = clamp(vf * Math.tan(delta * car.sIn) / T.L, -wCap, wCap) * (1 - 0.5 * car.wheelie / (T.wheelie || 1));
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
        const e = wrap((fwd ? car.th + (T.pivot ? Math.atan2(T.pivot * car.w, Math.max(v, 1)) : 0) : car.th + PI) - psi);   // (pivot: the middle of a bus moves towards the inside of the bend as its tail holds the line)
        const wetG = 1 - WET_GRIP * wet, aCap = lerp(T.aGrip, T.aDrift, d) * (1 - T.tipGrip * car.tip) * (1 - 0.75 * car.gripLoss * T.glk) * wetG, kG = lerp(T.kGrip, T.kDrift, d) * wetG;
        const rMax = aCap / Math.max(v, 4);
        let dpsi = clamp(e * kG, -rMax, rMax) * dt;
        if (Math.abs(dpsi) > Math.abs(e)) dpsi = e;
        psi += dpsi;
        v = Math.max(0, v - (T.scrubDrift * d + T.scrubSlip * Math.abs(Math.sin(e))) * dt);
        car.vx = Math.sin(psi) * v; car.vz = Math.cos(psi) * v;
      }

      // ----- move with sub-steps, then collide -----
      const n = Math.min(10, Math.ceil(v * dt / 0.35));
      const sdt = dt / n;
      let touched = false;
      for (let i = 0; i < n; i++) {
        car.x += car.vx * sdt; car.z += car.vz * sdt;
        if (collide()) touched = true;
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
      // lean into the corner: a damped spring on the bank angle (so a pothole can kick it); wheelie from the throttle at low speed
      const bt = clamp(car.ay * T.bankGain, -T.bankMax, T.bankMax) * sstep(1.5, 5, Math.abs(vf));
      car.bankV += (-90 * (car.bank - bt) - 12 * car.bankV) * dt; car.bank += car.bankV * dt; car.bank = clamp(car.bank, -1.1, 1.1);
      const wT = T.wheelie * Math.max(car.thr, car.nosAmt) * (car.gear <= 2 ? 1 : 0) * (1 - sstep(T.wheelV * 0.5, T.wheelV, vf)) * (vf > -0.5 && !car.braking ? 1 : 0) * (1 + 0.4 * car.nosAmt);
      car.wheelie += (wT - car.wheelie) * Math.min(1, (wT > car.wheelie ? 4.5 : 2.5) * dt);
      // high-side: a big pothole hit (roadwear sets kickT) dips the bike, then flicks it hard to the other side; it never falls over
      car.hsCool -= dt;
      if (car.hsT > 0) {
        const t0 = car.hsT; car.hsT -= dt; car.gripLoss = Math.max(car.gripLoss, 0.55);
        if (t0 > 0.8 && car.hsT <= 0.8) { car.bankV -= car.hsSgn * 7.5; car.w += -car.hsSgn * 1.4; car.vx *= 0.84; car.vz *= 0.84; car.hopV = Math.min(2.6, car.hopV + 1.2); cam.trauma = Math.max(cam.trauma, 0.85); }
      } else if (car.kickT > 0.3 && vf > 7 && car.hsCool <= 0) {
        car.hsT = 1.1; car.hsSgn = car.kickSgn || (Math.random() < 0.5 ? 1 : -1); car.hsCool = 2.5; car.bankV += car.hsSgn * 3.2;
      }
      car.tip += (car.wheelie / T.wheelie - car.tip) * Math.min(1, 8 * dt);   // "two wheels" for the missions bonus is the wheelie
      car.lean = clamp(car.bank / T.bankMax, -1, 1);
    } else {
      const tipT = Math.max(clamp((Math.abs(car.ay) - T.tipA0) / T.tipA1, 0, 1) * sstep(7, 12, Math.abs(vf)) * (1 - 0.8 * d), car.kickT);
      car.tip += (tipT - car.tip) * Math.min(1, (tipT > car.tip ? 7 : 4) * dt);
      const sg = Math.abs(car.ay) < 1 && car.kickT > 0 ? car.kickSgn : Math.sign(car.ay);
      car.lean = car.tip * sg;
    }
    // in the air the lapa banks into its turns (a left turn rolls it left, the other way round to a lapa on the road) and its nose follows the climb
    const transfer = T.bike || (SPHERE && sphere.state.air) || flying ? 1 : 1.35;
    const rollT = flying ? -car.sIn * 0.5 : clamp(car.ay * T.rollGain * transfer, -T.rollMax, T.rollMax) + Math.atan(side) * (T.bike ? 0.4 : 1);
    const pitchT = flying ? -clamp(car.fvy * 0.03, -0.5, 0.42) : SPHERE && sphere.state.air ? -clamp(Math.atan2(sphere.state.fv, Math.max(6, Math.abs(vf))), -0.5, 0.5) : clamp(-car.ax * T.pitchK * transfer, -T.pitchMax, T.pitchMax) - Math.atan(SPHERE ? sphere.state.slopeF : slope) - car.wheelie;
    settleBody(car,T,rollT,pitchT,dt);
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
      if (hooks.tick) hooks.tick(dt);   // smashed fence panels in flight (src/walls/fences.js)
    }
    if (!flying) car.agl = 0;
    prevFlying = flying;
    // road wear (src/roads/roadwear.js): bounce spring after a pothole, grip and forced lean fade, and how hard the rear tyres scrub
    car.hopV += (-170 * car.hop - 8 * car.hopV) * dt; car.hop += car.hopV * dt;
    car.gripLoss = Math.max(0, car.gripLoss - dt / 0.7); car.kickT = Math.max(0, car.kickT - dt / 0.9);
    car.skid = vf > 3 && !flying && wet < 0.05 && !car.jump ? Math.max(d * clamp((sa - 0.1) * 4, 0, 1), hb ? 0.9 : 0, brakeA >= T.brake && vf > 9 ? clamp((vf - 9) / 10, 0, 1) * 0.8 : 0) : 0;
    if(streetWheels && !previewing) streetWheels.pose.x += car.vf*dt;
    car.spin += car.vf * dt / (rig ? rig.A.wheelR : 0.23);
  }


  // events of the air module (src/player/vehicle-air.js): a hop and dust on take-off and touch-down, the driver's line as a balloon
  function airEvent(kind, a, b, x, z) {
    if (kind === 'say') {
      dispatchEvent(new CustomEvent('pd-shout', { detail: { x: car.x, y: groundY(car.x, car.z) + car.lift + 2.7, z: car.z, text: a, follow: () => ({ x: car.x, y: groundY(car.x, car.z) + car.lift + 2.7, z: car.z }) } }));
      return;
    }
    const hit = kind === 'land' ? a : 1;
    if (kind === 'land') touchDown(car,hit,b === 'water',b === 'ramp');
    else car.hopV = Math.min(2.6, car.hopV + .62);
    cam.trauma = Math.max(cam.trauma, kind === 'land' ? clamp(0.1 + hit / 22, 0, 0.7) : 0.2);
    if (kind === 'land') sfx(b === 'water' ? 'splash' : 'thump', clamp(0.3 + hit / 10, 0.3, 1.2));
    if (b !== 'water' && !(kind === 'up' && car.wet > 0.5)) {   // dust at the wheels
      const y = groundY(car.x, car.z) + car.lift + 0.15, sn = Math.sin(car.th), cs = Math.cos(car.th);
      for (let i = 0; i < 10; i++) { const sg = i % 2 ? 1 : -1, r = 0.3 + Math.random() * 0.5; puff(car.x - sn * rearZ + cs * rearTrack * sg, y, car.z - cs * rearZ - sn * rearTrack * sg, cs * sg * r * 2 + (Math.random() - 0.5), -sn * sg * r * 2 + (Math.random() - 0.5), 1.0 + Math.random() * 0.8); }
    }
  }

  // touch-down after a ramp (src/roads/ramps.js, the sphere model's air): the body bounces, the camera shakes, a thump and dust, and a very hard one costs some speed
  function landed(hit) {
    if ((car.airT || 0) > 0.45) dispatchEvent(new CustomEvent('pd-stunt', { detail: { kind: 'jump', t: car.airT } }));   // a real jump off a ramp, not a kerb hop
    car.airT = 0;
    airEvent('land', hit, 'ramp');
  }

  // A wheel dropped into a pothole (src/roads/roadwear.js): s = severity (about 0.1 small hole, 1 big hole at speed), side +1 left / -1 right,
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
  const camState = { mode: -1, init: false, pos: new THREE.Vector3(), lookY: 0, lookLag: false, airPull: 0 };
  let cockpit = null, carCabin = null, busCabin = null, tablet = null, phone = null, mirrors = null, lastCameraMode = null, interiorActive = false;
  const carCameraNames = ['Ri fora', 'Ri rintra', 'Cofanu', 'Luntanu', 'Tablet', 'Specchi', 'Ri supra'];   // the same names as the camera row in Opzioni (src/ui/ui.js cam0-cam6)
  const otherCameraNames = ['Ri fora', 'Luntanu', 'In prima', 'Ri supra'];
  const carCameraEnglish = ['Chase', 'Cockpit', 'Hood', 'Far chase', 'Tablet', 'Mirrors', 'Top-down'];
  const otherCameraEnglish = ['Chase', 'Far chase', 'First person', 'Top-down'];
  // Model-space driver eye, below the roof and behind the front glass.
  // The taxi and the two police models use the same sedan shell.
  const sedanEye = { x: 0.34, y: 1.24, z: -0.28 };
  const busEye = { x: 0.64, y: 2.26, z: 4.62 };   // the bus driver's seat, high and right at the front
  const streetCockpitEyes = new Map([
    ['panda', { x: 0.31, y: 1.33, z: -0.33 }],
    ['punto', { x: 0.32, y: 1.27, z: -0.22 }],
    ['smart', { x: 0.28, y: 1.34, z: 0.02 }],
    ['taxi', sedanEye], ['polizia', sedanEye], ['carab', sedanEye],
    ['van',{x:.43,y:1.65,z:1.02}], ['tourCoach', busEye], ['bus', busEye], ['busOld', busEye], ['teamBus', busEye],
    ...Object.entries(VEHICLE_FAMILIES).map(([id, family]) => { const [x, y, z] = defineChassisReference(family).cockpit.driverEye; return [id, { x, y, z }]; }),   // Marco's car families, stolen from traffic
  ]);
  function isCameraCar() { return streetData && !previewing ? streetCockpitEyes.has(streetData.model) : !!rig?.A?.cockpitEye; }
  function cameraBusLength() {
    if (previewing) return 0;
    if (streetData) return streetCockpitEyes.get(streetData.model) === busEye ? (streetData.length || 11.8) : 0;
    return rig?.A?.busCab ? rig.A.len : 0;
  }
  const camClear = createCameraClear({ scene, groundY });
  const cam = { pull: 1, ang: 0, fov: baseFov, trauma: 0, kick: 0, mom: 0, nosEnv: 0, roll: 0, t: 0, lastNosId: 0, lastHit: 0, look: new THREE.Vector3(), up: new THREE.Vector3() };
  let leftGap = 0, rightGap = 0, cameraSlide = 0;
  function wallHit(x0, z0, x1, z1, lens, forward, clearance) {
    let tMin = 1;
    const margin = lens ? 6 : 0;
    walls2d.query(Math.min(x0, x1 - margin), Math.min(z0, z1 - margin), Math.max(x0, x1 + margin), Math.max(z0, z1 + margin), s => {
      if (lens) {
        const push = facadeOffset(s, lens, forward, clearance);
        leftGap = Math.min(leftGap, push);
        rightGap = Math.max(rightGap, push);
      }
      if (s.lv !== undefined) return;   // parapets and tunnel walls never block the camera
      if (s.rampGate) return;   // nor does the steel of a ramp (the camera behind a lapa that has just jumped off one would be pulled in at its lip)
      const rx = x1 - x0, rz = z1 - z0, sx = s[2] - s[0], sz = s[3] - s[1], den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) return;
      const t = ((s[0] - x0) * sz - (s[1] - z0) * sx) / den, u = ((s[0] - x0) * rz - (s[1] - z0) * rx) / den;
      if (t >= 0 && t < tMin && u >= 0 && u <= 1) tMin = t;
    });
    return tMin;
  }
  const _p = new THREE.Vector3(), _c = new THREE.Vector3();
  const COCKPIT_FOV = 60;   // the lens the cabins were laid out for (assets/vehicles/cockpit-cabins.json)
  // camState.mode (and the saved Opzioni choice) always counts in the car's seven views: 0 Ri fora, 1 Ri rintra, 2 Cofanu, 3 Luntanu, 4 Tablet,
  // 5 Specchi, 6 Ri supra, or -1 for the default (Luntanu). It is never rewritten here: a vehicle with no cabin shows the nearest of its four
  // views (Ri fora, Luntanu, Cofanu, Ri supra; a cabin view becomes first person) and getting back in a car finds the choice as it was.
  // (It used to be rewritten with the four-view number, and those numbers mean other views: Luntanu, 3, came back as Ri supra after the lapa.)
  const OTHER_VIEWS = [0, 3, 2, 6];   // the four views of a vehicle with no cabin, as car view numbers, in their own order
  function normalizeCameraMode(mode, carViews) {
    const index = mode < 0 ? 3 : Math.max(0, Math.trunc(mode) || 0) % carCameraNames.length;   // -1, the default until the player picks one in Opzioni: Luntanu (the owner, 5 December 2026)
    if (carViews) return index;
    return index === 0 ? 0 : index === 3 ? 1 : index === 6 ? 3 : 2;
  }
  function cycleCamera() {
    if (car.onFoot) { resetFootView(); return; }
    const carViews = isCameraCar(), m = normalizeCameraMode(camState.mode, carViews);
    camState.mode = carViews ? (m + 1) % carCameraNames.length : OTHER_VIEWS[(m + 1) % OTHER_VIEWS.length];
    dispatchEvent(new CustomEvent('pd-camera', { detail: camState.mode }));   // src/ui/ui.js keeps it as the saved choice, as if picked in Opzioni
  }
  function resetFootView() {
    car.footViewHeading = car.th;
    car.footViewPitch = 0;
    camState.init = false;
  }
  function turnFootView(yaw, pitch = 0) {
    car.footViewHeading = wrap(car.footViewHeading + yaw);
    car.footViewPitch = clamp((car.footViewPitch || 0) + pitch, -0.3, 0.75);
  }
  function ensureCabin(wantCar, wantBus, displays, rear) {
    if (!cockpit) {
      cockpit = new THREE.Group();
      cockpit.name = 'player-cockpit';
      cockpit.frustumCulled = false;
      cockpit.visible = false;
      scene.add(cockpit);
    }
    if (wantCar && !carCabin) carCabin = createCarCabin(cockpit);
    if (wantBus && !busCabin) busCabin = createBusCabin(cockpit);
    if (displays && !tablet) tablet = createRadioTablet(cockpit);
    if (!phone) phone = createNavigationPhone(cockpit);
    if (rear && !mirrors) mirrors = createCockpitMirrors(cockpit);
  }
  // Ask for the cabins' programs with all the others, so warmCabin finds them linked instead of waiting for them one by one.
  const cabinEye = () => {
    const eye = new THREE.PerspectiveCamera(80, 2, .01, 10);
    eye.position.copy(cockpit.position);
    eye.quaternion.copy(cockpit.quaternion);
    return eye;
  };
  function prepareCabin(renderer) {
    ensureCabin(true, true, true, true);
    renderer.compile(cockpit, cabinEye(), scene);   // with the street's fog and light: it is drawn as part of the street
  }
  // Prepare just the driver overlays under the loading cover.
  const cabinScene = new THREE.Scene();   // the cabins alone, in the street's fog, or they would link programs that are never used again
  function warmCabin(renderer) {
    ensureCabin(true, true, true, true);
    // Exercise the actual rear framebuffer once while covered. On Metal
    // allocating it alone still leaves first-use pipeline stalls on switch.
    mirrors.render(renderer, scene, camera, car, cockpit, performance.now());
    // Upload both cabins and screens in one tiny main-colour-space draw.
    // Preserve the active layout when starting in a saved interior view.
    const parts = [cockpit, carCabin.root, busCabin.root, tablet.root, phone.root, mirrors.root];
    const visible = parts.map(o => o.visible);
    const scissor = renderer.getScissor(new THREE.Vector4());
    const test = renderer.getScissorTest();
    const eye = cabinEye();
    try {
      for (const o of parts) o.visible = true;
      cabinScene.children = [cockpit];   // lent, not moved: its parent stays the street
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      cabinScene.fog = scene.fog; cabinScene.environment = scene.environment;
      renderer.render(cabinScene, eye);
    } finally {
      renderer.setScissor(scissor);
      renderer.setScissorTest(test);
      parts.forEach((o,i) => { o.visible = visible[i]; });
    }
  }
  function drawCockpitDisplays(renderer, radioView, now, drawPedestrians, minimap, street, units) {
    if (!cockpit?.visible) return;
    if (busCabin?.root.visible) busCabin.update(car, units);
    if (tablet?.root.visible) tablet.update(radioView);
    if (phone?.root.visible) phone.update(minimap, street, now);
    if (mirrors?.root.visible) mirrors.render(renderer, scene, camera, car, cockpit, now, drawPedestrians);
  }
  // Keep the real bonnet and cab at the selected lens while the world
  // widens. Scale camera-space X/Y only for the main draw, preserving depth,
  // mirror passes and simulation transforms. No second scene or render target.
  let fixedBody = null, riderDial = null, riderCockpit = false;
  const lensSpace = new THREE.Matrix4(), lensScale = new THREE.Matrix4();
  function beginBodyLens() {
    if (!fixedBody?.visible || Math.abs(camera.fov - baseFov) < .02) return;
    const k = Math.tan(camera.fov*Math.PI/360) / Math.tan(baseFov*Math.PI/360);
    camera.updateMatrixWorld();
    lensSpace.multiplyMatrices(camera.matrixWorld,lensScale.makeScale(k,k,1)).multiply(camera.matrixWorldInverse);
    fixedBody.updateMatrix();
    fixedBody.matrix.premultiply(lensSpace);
    fixedBody.matrixAutoUpdate = false;
    return fixedBody;
  }
  function endBodyLens(body) {
    if (!body) return;
    body.matrixAutoUpdate = true;
    body.updateMatrixWorld(true);
  }
  function hideCockpit() {
    fixedBody = null;
    if (riderDial) riderDial.root.visible = false;
    // Film, free and scripted cameras bypass updateCamera0. Do not inherit
    // a stale seated sprite when the player gets out or leaves cockpit view.
    if (rig) rig.driver.visible = !rig.cab?.enabled && !car.onFoot && !car.hopIn;
    riderCockpit=false;
    if (rig?.cab) rig.cab.cockpit=false;
    if (cockpit) cockpit.visible = false;
    if (interiorActive) { interiorActive = false; applyVehicleVisibility(); }
  }
  // Getting in or out (the owner, 6 Dec 2026: "the camera should transition smoothly"): camBlend(sec) keeps the view of that moment and glides from it to wherever the new view is,
  // eased, over sec seconds. It works on the final camera, after any view (chase, foot, cockpit, bonnet) has placed it, so every pair of views blends the same way.
  const blend = { t: 0, T: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60 };
  function camBlend(sec = 0.7) { blend.t = 0; blend.T = sec; blend.p.copy(camera.position); blend.q.copy(camera.quaternion); blend.fov = camera.fov; }
  function updateCamera(dt) {
    fixedBody = null;
    if (riderDial) riderDial.root.visible = false;
    updateCamera0(dt);
    // A glide through the rear seats would expose the inside of the shell.
    if (interiorActive || fixedBody) blend.t = blend.T;
    if (blend.t >= blend.T) return;
    blend.t += clamp(dt, 0, 0.1); const u = clamp(blend.t / blend.T, 0, 1), k = u * u * (3 - 2 * u);   // smoothstep
    camera.position.lerpVectors(blend.p, camera.position, k);
    camera.quaternion.slerpQuaternions(blend.q, camera.quaternion.clone(), k);
    const fv = blend.fov + (camera.fov - blend.fov) * k; if (Math.abs(fv - camera.fov) > 0.02) { camera.fov = fv; camera.updateProjectionMatrix(); }
    if (u < 1 && camera.near > 0.3) { camera.near = 0.3; camera.updateProjectionMatrix(); }   // passing close to the walker or the cab
  }
  function updateCamera0(dt) {
    dt = clamp(dt, 0, 0.1);
    cam.t += dt;
    const carViews = isCameraCar();
    const busLength = cameraBusLength();
    const m = normalizeCameraMode(camState.mode, carViews);   // the view this vehicle shows; camState.mode keeps the player's choice as it is
    const walking = !!car.onFoot;
    const showMirrors = carViews && m === 5;
    const showDisplays = carViews && (m === 4 || showMirrors);
    // A flat-front bus has no bonnet. Keep the lower controls in view
    // even in the forward, windscreen-focused camera.
    const forwardBus = !!busLength && m === 2;
    const interior = !walking && carViews && (m === 1 || showDisplays || forwardBus);
    const overhead = !walking && m === (carViews ? 6 : 3);
    if (!camState.init || lastCameraMode !== m || car.flying || walking) cameraSlide = 0;
    riderCockpit=interior || (!walking && m===2);
    if (rig?.cab) rig.cab.cockpit=riderCockpit;
    if (interior !== interiorActive) { interiorActive = interior; applyVehicleVisibility(); }
    if (rig) rig.root.inspect = interior || (!walking && m === 2) || previewing || showcase;
    if (streetVisual) streetVisual.inspect = interior || (!walking && m === 2);
    if (cockpit) cockpit.visible = interior;
    if (!walking && lastCameraMode !== m) {
      if (lastCameraMode !== null) {
        camState.pos.copy(camera.position);
        camState.init = !overhead && dt > 0;   // paused (dt 0, the camera row in Opzioni): jump to the new view at once, or the glide would never move and the menu would show the old view
        const english = document.documentElement.lang === 'en';
        const names = carViews ? (english ? carCameraEnglish : carCameraNames) : (english ? otherCameraEnglish : otherCameraNames);
        dispatchEvent(new CustomEvent('pd-toast', { detail: { text: busLength && m === 2 ? (english ? 'Windscreen' : 'Parabrezza') : names[m], ms: 1500 } }));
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
    cam.ang += wrap(hT - cam.ang) * (1 - Math.exp(-5 * dt));
    const ca = (!walking && m === 2) || interior ? car.th : cam.ang;
    const f = _c.set(Math.sin(ca), 0, Math.cos(ca));

    const gy0 = groundY(car.x, car.z), gy = car.flying ? car.fy : gy0 + (car.jump || car.wet > 0.02 ? car.lift : car.deck || 0);   // car.deck: a bridge deck or tunnel floor under the car (src/roads/bridges.js); in the air or on the water the body's own height
    // field of view: speed, nitro punch
    const fovT = baseFov + sp01 * 11 + cam.nosEnv * 10 + cam.kick * 6 + cam.mom * 9;
    cam.fov += (fovT - cam.fov) * Math.min(1, 7 * dt);
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

    // Road vibration stops at takeoff. Keep the short impact impulse.
    const tr = cam.trauma, amp = tr * tr * 0.45 + (car.flying ? 0 : (0.006 + 0.028 * sp01 * sp01) * (1 + cam.nosEnv * 1.6));
    const tt = cam.t;
    const sx = (Math.sin(tt * 41) + Math.sin(tt * 67 + 1.3)) * 0.5 * amp, sy = (Math.sin(tt * 53 + 2.1) + Math.sin(tt * 79)) * 0.5 * amp * 0.7;
    const sz = (Math.sin(tt * 47 + 0.7) + Math.sin(tt * 71 + 4)) * 0.5 * amp;
    const rollT = overhead ? 0 : clamp(-car.w * 0.016, -0.05, 0.05) + (tr * tr) * Math.sin(tt * 33) * 0.03;
    cam.roll += (rollT - cam.roll) * Math.min(1, 8 * dt);

    if (interior) {
      const nativeDash = !streetData && !!rig?.A?.nativeDash;
      ensureCabin(!busLength && !nativeDash, !!busLength, showDisplays, showMirrors);
      if (busCabin) busCabin.root.visible = !!busLength;
      if (carCabin) carCabin.root.visible = !busLength && !nativeDash;
      const horizontalScale = Math.min(1, camera.aspect / 1.55);
      // Campu visivu (and the speed widening) is for the street only: the cabin is stretched across and up by the same ratio the wider lens shrinks it, so it fills the screen as it does at 60 degrees
      const fovK = Math.tan(camera.fov * Math.PI / 360) / Math.tan((forwardBus ? 67 : COCKPIT_FOV) * Math.PI / 360);
      cockpit.scale.set(horizontalScale * fovK, fovK, 1);
      if (busLength) busCabin.fit(horizontalScale);
      else if (!nativeDash) carCabin.fit(horizontalScale);
      layoutCockpitDisplays(tablet, phone, busLength ? 'bus' : 'car', showDisplays, horizontalScale);
      if (nativeDash && showDisplays) {
        // Keep the centre dial visible, including on narrow screens.
        tablet.root.position.set(-.56,-.365,-1.4);
        phone.root.position.set(.52,-.36,-1.45);
      }
      if (mirrors) { mirrors.root.visible = showMirrors; if (showMirrors) mirrors.setBusLength(busLength,horizontalScale); }
      const street = previewing ? null : streetData;
      const anchor = street ? streetCockpitEyes.get(street.model) : rig.A.cockpitEye;
      const scale = street?.scale;
      const side = anchor.x * (scale?.[0] ?? 1), forward = anchor.z * (scale?.[2] ?? 1);
      const eye = anchor.y * (scale?.[1] ?? 1);
      // Follow the rendered pose directly. Smoothing absolute coordinates
      // leaves the eye several metres behind the driver at motorway speed.
      if (rig.root.visible && rig.A.cabin) {
        const pivot = rig.tpl.spec.tiltPivot;
        rig.tilt.localToWorld(camera.position.set(side-pivot[0],eye-pivot[1],forward-pivot[2]));
        rig.tilt.getWorldQuaternion(camera.quaternion);
        camera.rotateY(Math.PI);
        camera.rotateX(-Math.atan((nativeDash ? 3.9 : 0.9)/24));
        fixedBody = rig.root;
      } else {
        camera.position.set(car.x + Math.cos(car.th)*side + f.x*forward, rig.root.position.y + eye, car.z - Math.sin(car.th)*side + f.z*forward);
        camera.lookAt(camera.position.x + f.x*24, camera.position.y - (busLength ? 2.1 : 0.9), camera.position.z + f.z*24);
        camera.rotateZ(cam.roll * .5 + car.roll * .35);
      }
      camState.pos.copy(camera.position);
      setNear(0.08); cockpit.position.copy(camera.position); cockpit.quaternion.copy(camera.quaternion); cockpit.visible = true;
      if (!busLength && !nativeDash) carCabin.update(car);
      if (rig) rig.driver.visible = false;   // (the eye is in the driver's head: a model that stays in this view, A.cabin, is drawn without them)
      camState.init = true;
      return;
    }
    if (m === 2 && !walking) { // bonnet
      const streetModel = streetData?.model || '';
      const bike = rig.A.kind === 'bike';
      const cart = /^(carrozza|carretto)/.test(streetModel) || curLook.type === 'sulky';
      if (!carViews) {
        // Open vehicles keep their own animated fork, instruments, reins
        // and front bodywork. The eye travels with the frame during a lean.
        const standing = /monopattino|e-scooter/.test(streetModel);
        const cycle = /-bike$/.test(streetModel);
        const bar = rig.tpl.spec.barPos;
        const eye = cart ? 1.95 : bike ? (standing ? 1.61 : cycle ? 1.44 : bar[1]+.51) : 1.47;
        const seat = cart ? -.86 : bike ? (streetVisual ? (cycle || standing ? -.46 : -.32) : bar[2]-.77) : .08;
        fixedBody = streetVisual || rig.root;
        if (streetVisual) {
          camera.position.set(car.x+f.x*seat,streetVisual.position.y+eye,car.z+f.z*seat);
          camera.quaternion.copy(streetVisual.quaternion);
        } else {
          const pivot=rig.tpl.spec.tiltPivot;
          rig.tilt.localToWorld(camera.position.set(-pivot[0],eye-pivot[1],seat-pivot[2]));
          rig.tilt.getWorldQuaternion(camera.quaternion);
        }
        camera.rotateY(Math.PI);
        camera.rotateX(cart ? -.13 : bike ? -.245 : -.17);
        if (bike) {
          // Horizontal and vertical camera axes projected on world up.
          // Remove 75% of the horizon roll around the optical axis only.
          const {x,y,z,w}=camera.quaternion;
          const roll=Math.atan2(2*(x*y+w*z),1-2*(x*x+z*z));
          camera.rotateZ(-.75*roll);
        }
        if (bike && !streetVisual) {
          riderDial ||= createRiderDial();
          if (riderDial.root.parent !== rig.bar) rig.bar.add(riderDial.root);
          riderDial.root.visible=true;
          riderDial.root.position.set(0,curLook.type==='motorino' ? .075 : .12,-.075);
          riderDial.update(car.vf);
        }
        camState.pos.copy(camera.position);
        setNear(.065);
        camState.init=true;
        rig.driver.visible=false;
        return;
      }
      const front = Math.max(T.nose, (streetData?.length || rig.A.len || 3.6)*.28);
      const eyeH = T.eye;
      fixedBody = streetVisual || rig.root;
      camState.pos.set(car.x + f.x*front, rig.root.position.y + eyeH, car.z + f.z*front);
      camera.position.copy(camState.pos);
      const tx=car.x+f.x*20,tz=car.z+f.z*20;
      const roadAhead=car.flying ? gy : hooks.level?.(tx,tz,gy+1.2);
      const rise=Number.isFinite(roadAhead) ? roadAhead-gy : car.deck ? 0 : groundY(tx,tz)-gy0;
      camera.lookAt(tx,gy+1.2+clamp(rise,-4,4),tz);
      camera.rotateZ(cam.roll + car.roll * 0.5);
      setNear(0.5);   // the bonnet is right under the camera
      camState.init = true;
      if (rig) rig.driver.visible = false;
      return;
    }
    if (rig) rig.driver.visible = !rig.cab?.enabled && !walking && !car.hopIn;   // hopping in (src/main.js hop): the seated driver shows only once the walker has landed in the seat, never two figures
    let dist0 = 5.8 * T.camK, h = 2.7 * T.camK;
    if (walking) { dist0 = 6.4; h = 3.3 + (car.footViewPitch || 0) * 3; }
    else if (overhead) { dist0 = 3; h = 130; }
    else if (carViews && m === 3) { dist0 = 10 * T.camK; h = 5 * T.camK; }
    else if (!carViews && m === 1) { dist0 = 13 * T.camK; h = 7 * T.camK; }
    if (T.camNear && !walking && !overhead) { const far = carViews ? m === 3 : m === 1, v = far ? T.camFar : T.camNear; dist0 = v[0]; h = v[1]; }   // a long vehicle: framed from just above and behind, like a bus in a city game
    if (busLength && T.camK < 1.5 && !walking && !overhead) { dist0 += busLength * 0.29; h += 0.65; }   // a bus is long: the chase camera sits further back and higher (the bus's own preset, autobus, already says so: camK)
    // Smooth the zoom independently of changes in the terrain below the flight path.
    const targetPull = car.flying ? sstep(0, 25, car.agl) : 0;
    camState.airPull += (targetPull - camState.airPull) * (camState.init ? 1 - Math.exp(-4 * dt) : 1);
    const hi = camState.airPull;   // up in the air the camera backs off a little, to show the city under the wings
    const chaseEffects = !walking && m < 2;
    const dist = dist0 + (chaseEffects ? sp01 * 1.8 + cam.nosEnv * 0.7 + hi * 3.5 + cam.mom * 7 : 0);   // cam.mom: a scripted moment (api.camMoment) backs the camera off
    const dx = car.x - f.x * dist, dz = car.z - f.z * dist, dy = gy + h + (chaseEffects ? sp01 * 0.5 + hi * 1.6 + cam.mom * 4 : 0);
    if (!camState.init) { camState.pos.set(dx, dy, dz); camState.lookY = gy + T.camH; camState.lookLag = false; camState.init = true; }
    const kh = 1 - Math.exp(-(overhead ? 3 : 22) * dt), kv = 1 - Math.exp(-(overhead ? 3 : 6) * dt);
    camState.pos.x += (dx - camState.pos.x) * kh; camState.pos.z += (dz - camState.pos.z) * kh; camState.pos.y += (dy - camState.pos.y) * kv;
    // the height looked at: in the air it trails the climb as the camera's own height does, so a tap of ACCHIANA moves the view up or down as a whole and does not tip it (the camera
    // lagging while the point it looks at jumped swung the view about 1 m and 4 degrees at each press or release, 2 Dec 2026); after landing it catches up the same way, then
    // follows the car at once on the ground as before
    const lyT = gy + T.camH;
    if (car.flying && !overhead && !walking) camState.lookLag = true; else if (Math.abs(lyT - camState.lookY) < 0.02 || overhead || walking) camState.lookLag = false;
    camState.lookY = camState.lookLag ? camState.lookY + (lyT - camState.lookY) * kv : lyT;
    const p = _p.copy(camState.pos);
    // Frame the door on the open side, before applying wall and tunnel clearance.
    const doorView = !overhead && camState.doorView || 0;
    const doorForward = camState.doorForward || 0;
    if (doorView) {
      const side = doorView*(doorForward ? 3.9 : 2.4);
      const forward = Math.abs(doorView)*(doorForward ? dist+doorForward-4.3 : 2.5);
      p.x += f.z*side + f.x*forward;
      p.z += -f.x*side + f.z*forward;
      p.y += (gy+2.1-p.y)*Math.abs(doorView);
    }
    if (!overhead && !(car.flying && car.agl > 8)) {   // (up in the air the walls and trunks below do not matter)
      // A wide high chase view needs space for the near plane plus the
      // overhang. Never feed this temporary offset back into the chase spring.
      const slide = !walking && !car.flying && h > 3.7;
      leftGap = rightGap = 0;
      const clearance = slide ? Math.min(3.3, 1.2 + 1.5 * camera.aspect * Math.tan(camera.fov * Math.PI / 360)) : 0;
      let t = wallHit(car.x, car.z, p.x, p.z, slide ? p : null, f, clearance);
      if (!slide || t < 1) cameraSlide = 0;
      else {
        const want = (leftGap + rightGap) * sstep(3.5, 4.4, p.y - gy);
        cameraSlide += (want - cameraSlide) * (1 - Math.exp(-13 * dt));
        if (Math.abs(cameraSlide) > .01) {
          const x = p.x - f.z * cameraSlide, z = p.z + f.x * cameraSlide;
          // Never let the correction put the car behind another wall.
          if (wallHit(car.x, car.z, x, z) === 1) { p.x = x; p.z = z; }
        }
      }
      if (viewBlock) t = Math.min(t, viewBlock(car.x, car.z, p.x, p.z));   // trunks, poles, kiosks: the same pull-in as a wall
      const kT = t < 1 ? Math.max(0.15, t * 0.85) : 1;
      cam.pull += (kT - cam.pull) * (kT < cam.pull ? 1 : Math.min(1, 5 * dt));   // in at once, back out over a fraction of a second: a pole going by is a nudge, not a jolt
      if (cam.pull < 0.995) { const k = cam.pull; p.x = car.x + (p.x - car.x) * k; p.z = car.z + (p.z - car.z) * k;
        if (walking) p.y -= (1 - k) * Math.max(0, p.y - gy - 2.5);   // on foot a wall behind brings the camera in and down to just over the head: from straight above the walker was a flat disc
        else p.y += (1 - k) * 2.5; }
    }
    if (!overhead && !car.flying) camClear.apply(p, car, gy, dt, Math.abs(sy) + car.hop * 0.6);   // under the roof of a tunnel, a gate or a flyover (src/player/camera-clear.js)
    const lvC = car.flying || !hooks.level ? NaN : hooks.level(p.x, p.z, gy + 1.2);   // the deck or tunnel floor under the camera itself: the car may be out of the tunnel while the camera is still in it, or the other way round
    p.y = Math.max(p.y, (lvC === lvC ? lvC : groundY(p.x, p.z) + (car.flying ? 0 : car.deck || 0)) + 1.2);   // (on a deck the camera stays above the deck, in a tunnel under the roof)
    camera.position.set(p.x + sx, p.y + sy + (overhead ? 0 : car.hop * 0.6), p.z + sz);
    const look = f.clone().multiplyScalar(walking ? 1.8 * cam.pull * cam.pull : overhead ? 0 : T.camAhead || 3.5).add(_p.set(car.x, walking ? gy + 1.0 : camState.lookY, car.z));
    if (doorView) look.lerp(_p.set(car.x+f.x*doorForward,gy+1,car.z+f.z*doorForward),Math.abs(doorView));
    camera.lookAt(look);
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
  let blessed = false, boosted = false;   // the Santuzza's stat ticks are in T (see applyPreset)
  function applyPreset(type) {
    Object.assign(T, BASE, PRESET[type] || {});
    // Use the actual wall probes, including single-track vehicles.
    car.navWidthDm = Math.ceil(10 * (2 * T.R + (T.probes?.length > 2 ? 1.1 : 0.7)));
    car.foot = streetData ? footprintOf(PRESET[type],streetData) : GARAGE_FOOTPRINTS[type] || GARAGE_FOOTPRINTS.calessino;   // what the traffic collides with (src/player/player-footprint.js)
    if (SS !== 1) {   // speeds and accelerations x SS; braking, resistance, tyre force and tip thresholds (all accelerations) x SS too, drag per speed squared / SS, steering lock speed x SS
      T.gearV = T.gearV.map(v => v * SS); T.gearA = T.gearA.map(a => a * SS);
      for (const k of ['nosThrust', 'brake', 'hbrake', 'reverseV', 'reverseA', 'roll', 'aGrip', 'aDrift', 'scrubSlip', 'scrubDrift', 'tipA0', 'tipA1', 'lockV', 'wheelV']) T[k] *= SS;
      for (const k of ['drag', 'rollGain', 'bankGain', 'pitchK']) T[k] /= SS;   // lean and dive follow the (now larger) accelerations, so the look stays
    }
    // the Garage upgrades (src/garage/garage.js TREES): each tick of a stat the fitted parts add changes these by STATS' per percent of this vehicle's own values
    // the Santuzza's miracle (src/jobs/job-festino.js) blesses the ride: BLESS ticks more on every stat while its free nitro lasts (the owner's pick, 6 December 2026)
    const street = borrowed && !previewing;
    const bless = car.nosFreeT > 0 ? BLESS : 0, b0 = street ? streetCondition : garage.bonusOf(type), b = Object.fromEntries(Object.keys(b0).map(k => [k, b0[k] + bless])), pc = Object.fromEntries(STATS.map(s => [s.id, s.per / 100]));
    const f = k => Math.max(0.5, 1 + pc[k] * (b[k] || 0));
    const bk = car.boostT > 0 ? BOOST_K : 1;
    T.gearV = T.gearV.map(v => v * f('V') * bk); T.gearA = T.gearA.map(a => a * f('R') * bk);
    T.aGrip *= f('T'); T.aDrift *= f('T');
    T.tipA0 *= 1 + 0.06 * (b.T || 0); T.glk = Math.max(0.3, 1 - 1.3 * 0.06 * (b.T || 0));   // Tinuta holds the old Stabilità too (7 Dec 2026): +6% a tick before a lapa lifts, about 8% less grip lost on rough ground
    T.nosTime *= f('N'); T.nosThrust *= 1 + 0.03 * (b.N || 0);
    T.styleK = 1 + 0.06 * ((street ? 0 : garage.styleTicks(type)) + bless);   // Style: the nitro bar refills 6% faster a tick (the owner's pick, 5 December 2026)
    sphere.tune(type, { grip: f('T'), bump: T.glk }); lastTune = [type, { grip: f('T'), bump: T.glk }];
    car.gear = Math.min(car.gear, T.nG);
  }
  function groupAt(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    return group;
  }

  function addMeshAt(parent, geometry, material, x, y, z, visible = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.visible = visible;
    parent.add(mesh);
    return mesh;
  }

  function runtimeBox(width, height, length) {
    const geometry = new THREE.BoxGeometry(width, height, length);
    runtimeDisposables.push(geometry);
    return geometry;
  }

  // The fixed small parts under one parent that share an opaque material are one mesh: each was a draw of its own, every frame. Only for parents holding nothing that is
  // shown, hidden or moved by itself (a door or lid still swings, as its parent).
  function mergeStill(parent) {
    const by = new Map();
    for (const m of parent.children) if (m.isMesh && m.visible && !m.children.length && !m.material.transparent) { const l = by.get(m.material); if (l) l.push(m); else by.set(m.material, [m]); }
    for (const [material, meshes] of by) {
      if (meshes.length < 2) continue;
      const copies = meshes.map(m => { m.updateMatrix(); return m.geometry.clone().applyMatrix4(m.matrix); });
      const geometry = mergeGeometries(copies);
      for (const g of copies) g.dispose();
      if (!geometry) continue;
      runtimeDisposables.push(geometry);
      parent.remove(...meshes);
      parent.add(new THREE.Mesh(geometry, material));
    }
  }

  function mountLid(id, pivot, bodyMat, width, length, offset) {
    addMeshAt(pivot, runtimeBox(width, 0.032, length), bodyMat, 0, 0.01, offset);
    addMeshAt(pivot, runtimeBox(width - 0.08, 0.014, length - 0.08), panelTrimMat, 0, -0.008, offset);
    mergeStill(pivot);
    rig.tilt.add(pivot);
    movingParts.bind(id, pivot);
  }

  function mount(look) {
    look = cleanLook(look);
    const prev = rig;
    if (prev && prev.type === look.type && prev.geo === geoKey(look)) { // only the paint or the horn changed: no rebuild
      if (look.livery !== prev.livery) { repaint(look.type, look.livery); prev.livery = look.livery; }
      curLook = look; car.livery = look.livery; applyStrip();
      applyPreset(look.type);   // an upgrade that draws the same (src/garage/garage.js TREES) still changes the handling
      return;
    }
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
    const addInd = (side, x, y, z, geometry = IND_G) => {
      const left = side === 'left';
      const lamps = left ? leftIndLamps : rightIndLamps;
      const lamp = addMeshAt(rig.tilt,geometry,left ? leftIndMat : rightIndMat,x-tp[0],y-tp[1],z-tp[2],false);
      lamps.push(lamp);
      return lamp;
    };
    const fixed = new THREE.Group(); rig.tilt.add(fixed);   // lamp bodies and exhaust pipes: nothing switches them (mergeStill)
    const headPositions = A.heads?.length ? A.heads
      : A.kind === 'car' ? [[-Math.max(0.38, (A.track || 0.78) * 0.67), 0.55, (A.len || 3.6) * 0.488], [Math.max(0.38, (A.track || 0.78) * 0.67), 0.55, (A.len || 3.6) * 0.488]]
      : A.kind === 'lapa' ? [[0, (A.front?.y ?? 0.74) + 0.06, (A.front?.z ?? (A.len || 3.1) * 0.46) + 0.02]]
      : A.kind === 'bike' ? [[0, 0.9, (A.len || 1.9) * 0.42]]
      : [];
    // A.headRound: round lamps of that radius (the lorry) in place of the rectangular ones of assets/vehicles/player-lighting.json
    const round = A.headRound > 0 ? (() => { const r = A.headRound, c = new THREE.CylinderGeometry(r * 1.12, r * 1.12, PLAYER_LIGHTING.front.housing[2], 14).rotateX(PI / 2), g = [c, new THREE.CircleGeometry(r * 0.9, 14), new THREE.CircleGeometry(r, 14)]; runtimeDisposables.push(...g); return g; })() : null;
    for (const [x, y, z] of headPositions) {
      if (A.nativeDash) {
        // The fluted glass, bezel and reflector are already part of the cab.
        headLamps.push(addMeshAt(rig.tilt,round[2],headMat,x-tp[0],y-tp[1],z-tp[2],false));
        for (const sign of [-1,1]) addInd(sign>0?'left':'right',sign*.463,.795,1.384,ROUND_IND_G).rotation.y = PI+sign*.92;
        continue;
      }
      const size = round ? 1 : A.kind === 'car' ? 1 : 0.72;
      const hz = A.heads?.length ? z + PLAYER_LIGHTING.front.bodyOffset : Math.max(z + PLAYER_LIGHTING.front.bodyOffset, (A.len || 2) * 0.5 + PLAYER_LIGHTING.front.bodyOffset);   // a model that says where its lamps are (A.heads: the face they sit on) is taken at its word
      const housing = new THREE.Mesh(round ? round[0] : HEAD_CASE_G, headCaseMat);
      housing.position.set(x - tp[0], y - tp[1], hz - tp[2]);
      housing.scale.set(size, size, 1);
      const reflector = new THREE.Mesh(round ? round[1] : HEAD_REFLECTOR_G, headReflectorMat);
      reflector.position.set(x - tp[0], y - tp[1], hz - tp[2] + PLAYER_LIGHTING.front.housing[2] * 0.5 + PLAYER_LIGHTING.front.sectionGap);
      reflector.scale.set(size, size, 1);
      const lensZ = hz + PLAYER_LIGHTING.front.housing[2] * 0.5 + PLAYER_LIGHTING.front.sectionGap * 2;
      const lens = new THREE.Mesh(round ? round[2] : HEAD_LENS_G, headLensMat);
      lens.position.set(x - tp[0], y - tp[1], lensZ - tp[2]); lens.scale.set(size, size, 1);
      fixed.add(housing, reflector); rig.tilt.add(lens);
      const h = new THREE.Mesh(round ? round[2] : HEAD_G, headMat);
      h.position.set(x - tp[0], y - tp[1], lensZ - tp[2] + PLAYER_LIGHTING.front.sectionGap);
      h.scale.set(size, size, 1);
      h.visible = headMat.opacity > 0;
      rig.tilt.add(h);
      headLamps.push(h);
      if (Math.abs(x) > 0.05) {
        addInd(x > 0 ? 'left' : 'right', x + Math.sign(x) * (round ? A.headRound + 0.12 : 0.16), y, hz + (round ? -0.035 : 0.03));   // at the face of the lamp housing, not inside the body
      } else {
        const ix = A.kind === 'lapa' ? 0.44 : 0.18;
        addInd('left', ix, y - 0.06, hz + 0.03);
        addInd('right', -ix, y - 0.06, hz + 0.03);
      }
    }
    for (const [x, y, z] of A.tails) {
      if (A.roundTails) {
        // The Calessino already has physical lens and bezel meshes in its body.
        brakeLamps.push(addMeshAt(rig.tilt, ROUND_BRAKE_G, brakeMat, x-tp[0], y-tp[1], z-tp[2], brakeMat.opacity>0));
        const reverse = addMeshAt(rig.tilt, REV_G, reverseMat, Math.sign(x)*.403-tp[0], y-tp[1], z+.04-tp[2], reverseMat.opacity>0);
        reverse.rotation.y = PI;
        reverseLamps.push(reverse);
        addInd(x>0 ? 'left' : 'right', x, y+.18, z, ROUND_IND_G);
        continue;
      }
      const size = A.kind === 'car' ? 1 : 0.72;
      const tz = Math.min(z - PLAYER_LIGHTING.rear.bodyOffset, -(A.len || 2) * 0.5 - PLAYER_LIGHTING.rear.bodyOffset);
      const housing = new THREE.Mesh(TAIL_CASE_G, tailCaseMat);
      housing.position.set(x - tp[0], y - tp[1], tz - tp[2]); housing.scale.set(size, size, 1); housing.rotation.y = PI;
      const lens = new THREE.Mesh(TAIL_LENS_G, tailLensMat);
      lens.position.set(x - tp[0], y - tp[1], tz - tp[2] - PLAYER_LIGHTING.rear.housing[2] * 0.5 - PLAYER_LIGHTING.rear.sectionGap); lens.scale.set(size, size, 1); lens.rotation.y = PI;
      fixed.add(housing, lens);
      const dynamicZ = lens.position.z - PLAYER_LIGHTING.rear.sectionGap;
      const m = new THREE.Mesh(BRAKE_G, brakeMat); m.position.set(x - tp[0], y - tp[1], dynamicZ); m.scale.set(size, size, 1); m.rotation.y = PI; m.visible = brakeMat.opacity > 0; rig.tilt.add(m); brakeLamps.push(m);
      const r = new THREE.Mesh(REV_G, reverseMat); r.position.set((x - tp[0]) * 0.84, y - tp[1] - 0.01, dynamicZ - PLAYER_LIGHTING.rear.sectionGap); r.scale.set(size, size, 1); r.rotation.y = PI; r.visible = reverseMat.opacity > 0; rig.tilt.add(r); reverseLamps.push(r);
      if (Math.abs(x) > 0.05) {
        addInd(x > 0 ? 'left' : 'right', x + Math.sign(x) * 0.15, y, tz - 0.03);
      } else if (A.kind === 'bike') {
        addInd('left', 0.14, y, tz - 0.03);
        addInd('right', -0.14, y, tz - 0.03);
      }
    }
    if (A.kind === 'car') {
      if (A.exh?.length && !curLook?.parts?.exhaust) {
        for (const [ex, ey, ez] of A.exh) {
          const pipe = new THREE.Mesh(EXH_PIPE_G, exhaustSteelMat);
          pipe.position.set(ex - tp[0], ey - tp[1], ez - tp[2] + 0.08);
          const bore = new THREE.Mesh(EXH_BORE_G, exhaustBoreMat);
          bore.position.set(ex - tp[0], ey - tp[1], ez - tp[2] - 0.055);
          const rim = new THREE.Mesh(EXH_RIM_G, exhaustSteelMat);
          rim.position.set(ex - tp[0], ey - tp[1], ez - tp[2] - 0.066);
          fixed.add(pipe, bore, rim);
        }
      }
    }
    if (A.kind === 'car' && A.lids !== false) {   // (lids: false: a model with no opening doors, bonnet or boot, the lorry)
      const bodyMat = rig.tpl?.bodyMat || rig.tpl?.pal?.[0] || panelFallbackMat;   // the body paint itself: slot 0 of the palette is whatever plain material the builder happened to add first
      const halfW = A.flank?.x ?? (A.track || 0.78) + 0.03;
      const doorY = (A.flank?.y ?? 0.42) + 0.14;
      const doorFrontZ = (A.flank?.z ?? -0.1) + 0.52;
      const doorLen = Math.min(1.08, Math.max(0.78, (A.flank?.l || 1.3) * 0.65)), doorH = Math.min(0.42, (A.flank?.h || 0.4) + 0.04);
      const doorOuter = runtimeBox(0.022, doorH, doorLen);
      const doorInner = runtimeBox(0.012, doorH - 0.12, doorLen - 0.16);
      const doorHandle = runtimeBox(0.018, 0.026, 0.11);
      const doorSeam = runtimeBox(0.005, doorH * 0.88, 0.008);
      for (const [id, side] of [['frontLeftDoor', 1], ['frontRightDoor', -1]]) {
        const pivot = groupAt(side * (halfW - 0.02) - tp[0], doorY - tp[1], doorFrontZ - tp[2]);
        addMeshAt(pivot, doorOuter, bodyMat, side * 0.009, 0, -doorLen * 0.5);
        addMeshAt(pivot, doorInner, panelTrimMat, -side * 0.008, -0.015, -doorLen * 0.5);
        addMeshAt(pivot, doorHandle, panelTrimMat, side * 0.018, doorH * 0.18, -doorLen * 0.72);
        addMeshAt(pivot, doorSeam, panelTrimMat, side * 0.014, 0, -doorLen * 0.04);
        addMeshAt(pivot, doorSeam, panelTrimMat, side * 0.014, 0, -doorLen * 0.96);
        mergeStill(pivot);
        rig.tilt.add(pivot);
        (rig.doorPanels ||= {})[side]=pivot;
        movingParts.bind(id, pivot);
      }

      const hoodY = (A.hood?.y ?? 0.745) + 0.008;
      const hoodLen = A.hood?.l ?? 0.86;
      const hoodW = Math.max(1.16, A.hood?.w ?? 1.24);
      const hoodRearZ = (A.hood?.z ?? 1.05) - hoodLen * 0.5;
      const hoodPivot = groupAt(-tp[0], hoodY - tp[1], hoodRearZ - tp[2]);
      mountLid('hood', hoodPivot, bodyMat, hoodW, hoodLen, hoodLen * 0.5);

      engineBay = groupAt(-tp[0], hoodY - 0.06 - tp[1], (A.hood?.z ?? 1.05) - tp[2]);
      addMeshAt(engineBay, runtimeBox(hoodW - 0.1, 0.02, hoodLen - 0.08), panelTrimMat, 0, 0, 0);
      addMeshAt(engineBay, runtimeBox(0.46, 0.14, 0.42), engineBlockMat, 0, 0.06, -0.02);
      addMeshAt(engineBay, runtimeBox(0.32, 0.04, 0.34), engineAccentMat, 0, 0.135, -0.02);
      addMeshAt(engineBay, runtimeBox(hoodW - 0.18, 0.07, 0.06), engineBlockMat, 0, 0.05, hoodLen * 0.36);
      mergeStill(engineBay);
      engineBay.visible = movingParts.getProgress('hood') > 0.01;
      rig.tilt.add(engineBay);

      const trunkW = Math.max(1.1, (A.back?.w ?? 1.2) * 0.96);
      const trunkLen = 0.48;
      const trunkY = 0.83;
      const trunkFrontZ = (A.back?.z ?? -1.8) + trunkLen;
      const trunkPivot = groupAt(-tp[0], trunkY - tp[1], trunkFrontZ - tp[2]);
      mountLid('trunk', trunkPivot, bodyMat, trunkW, trunkLen, -trunkLen * 0.5);

      cargoBay = groupAt(-tp[0], trunkY - 0.08 - tp[1], trunkFrontZ - trunkLen * 0.5 - tp[2]);
      addMeshAt(cargoBay, runtimeBox(trunkW - 0.1, 0.02, trunkLen - 0.06), cargoCarpetMat, 0, 0, 0);
      const spare = new THREE.CylinderGeometry(0.18, 0.18, 0.07, 12);
      addMeshAt(cargoBay, spare, panelTrimMat, -0.18, 0.045, 0);
      runtimeDisposables.push(spare);
      mergeStill(cargoBay);
      cargoBay.visible = movingParts.getProgress('trunk') > 0.01;
      rig.tilt.add(cargoBay);
    }
    flames = [];
    const ex = A.kind === 'bike' ? A.exh.slice(0, 1) : A.exh;
    if (ex.length) {
    for (const [x, y, z] of ex) {
      const mk = (g, mat) => { const m = new THREE.Mesh(g, mat); m.position.set(x - tp[0], y - tp[1], z - tp[2] - 0.2); m.visible = false; m.frustumCulled = false; rig.tilt.add(m); return m; };
      flames.push([mk(FLAME_O, flameOuter), mk(FLAME_I, flameInner)]);
    }
    const ez = Math.min(...ex.map(e => e[2])) - 0.35, ey = ex.reduce((s, e) => s + e[1], 0) / ex.length;
    glow.position.set(0, ey - tp[1], ez - tp[2]); rig.tilt.add(glow);
    }
    mergeStill(fixed);
    rig.tilt.traverse(m => { if (m.isMesh && m.visible && !rig.meshes.includes(m)) rig.adopt(m); });
    scene.add(rig.root);
    applyVehicleVisibility();
    if (prev) prev.dispose();
    rearZ = -Math.min(...rig.tpl.wheels.map(w => w.z)); rearTrack = A.rearTrack;
    car.wheelPts = rig.tpl.wheels.map(w => ({ lx: w.x, fz: w.z, side: Math.abs(w.x) < 0.05 ? 0 : Math.sign(w.x), pitch: w.z > 0 ? 1 : -1 }));
    car.type = look.type; car.kind = A.kind; car.livery = look.livery;
    applyStrip();
    applyPreset(look.type);
    camState.init = false;
  }
  function syncSaved() {
    const nextLook = garage.look();
    // Cash and ownership changes also notify garage listeners. Only an actual
    // change of the selected look should replace a stolen street vehicle.
    const lookChanged = savedLook && JSON.stringify(savedLook) !== JSON.stringify(nextLook);
    if (lookChanged) { clearStreetVisual(); borrowed = false; }
    savedLook = nextLook;
    if (borrowed) { applyVehicleVisibility(); return; }   // a cash or ownership change while driving a borrowed vehicle keeps it
    if (!previewing) mount(savedLook);
    if (streetVisual) { applyVehicleVisibility(); return; }
    car.wings = !!savedLook.parts.fly; car.floats = !!savedLook.parts.swim;   // what the lapa on the road wears (not the look the Garage previews)
    syncFlightPad();          // the touch pad ACCHIANA shows only with wings (src/mobile.css)
    if (!car.wings) air.reset();
  }
  garage.onChange(syncSaved);
  // The garage shows unsaved looks while you browse (and unowned parts): preview(look) shows one, preview(null) goes back to the saved look.
  function preview(look) { if (look) { previewing = true; mount(look); } else { previewing = false; mount(borrowed && borrowedLook || savedLook); } applyVehicleVisibility(); }

  // The default horn lives in src/player/horn.js and polls keys.KeyH. When a bought horn is fitted this module plays it instead, so KeyH
  // reads false for the default horn while the real key state is kept here (the touch CLACSON pad and the keyboard both write keys.KeyH).
  let rawH = !!keys.KeyH, airBrake = false, hornTest = 0, showcase = false;
  Object.defineProperty(keys, 'KeyH', {
    configurable: true, enumerable: true,
    get: () => rawH && !hornCustom && !airBrake,
    set: v => {
      rawH = !!v;
      airBrake = rawH && (airBrake || !!(car.flying && !air.state.rest));
    },
  });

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
    if (car.capabilities?.hasDoors === false || rig?.A?.lids === false || car.kind !== 'car' || Math.abs(car.vf) >= 1.2) return false;
    const l = movingParts.getState('frontLeftDoor'), r = movingParts.getState('frontRightDoor');
    const nextOpen = !(l === 'open' || l === 'opening' || r === 'open' || r === 'opening');
    movingParts.setTarget('frontLeftDoor', nextOpen);
    movingParts.setTarget('frontRightDoor', nextOpen);
    return nextOpen;
  }
  function toggleHoodTrunk() {
    if ((car.capabilities?.hasHood === false && car.capabilities?.hasTrunk === false) || rig?.A?.lids === false || car.kind !== 'car' || Math.abs(car.vf) >= 1.2) return false;
    const h = car.capabilities?.hasHood === false ? null : movingParts.getState('hood');
    const t = car.capabilities?.hasTrunk === false ? null : movingParts.getState('trunk');
    if (h == null && t == null) return false;
    const nextOpen = !(h === 'open' || h === 'opening' || t === 'open' || t === 'opening');
    if (h != null) movingParts.setTarget('hood', nextOpen);
    if (t != null) movingParts.setTarget('trunk', nextOpen);
    return nextOpen;
  }
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    if (e.code === 'KeyV') cycleVehicle();
    else if (e.code === 'KeyL' && !car.onFoot) cycleLights();
    else if (e.code === 'BracketLeft' && !car.onFoot) lights.toggleIndicator('left');
    else if (e.code === 'BracketRight' && !car.onFoot) lights.toggleIndicator('right');
    else if (e.code === 'KeyX' && !car.onFoot && !T.bike) lights.toggleHazard();
    else if (e.code === 'KeyO' && !car.onFoot) toggleDoors();
    else if (e.code === 'KeyJ' && !car.onFoot) toggleHoodTrunk();   // (K is the radio station here)
  });

  // ---------- visual ----------
  const _pose = { speed: 0, pitch: 0, roll: 0, lean: 0, steer: 0, spin: 0, t: 0, lockRear: false }, _au = { rpm: 0, thr: 0, nosAmt: 0, active: false, vf: 0, slip: 0, drift: 0, hb: false, scrape: 0, grounded: true, air: false }, _actorPosition = new THREE.Vector3();
  function updateVisual(dt) {
    // is the simulation running (not on the title screen or paused)?
    if (ticks !== seenTicks) { seenTicks = ticks; idleFrames = 0; } else idleFrames++;
    const active = idleFrames < 4;
    if (footTicks !== seenFoot) { seenFoot = footTicks; footIdle = 0; } else footIdle++;
    if (hitMag > 0) { lastHitMag = hitMag; hitMag = 0; hitId++; car.pitch += clamp(lastHitMag * 0.003, 0, 0.05) * (car.vf > 0 ? 1 : -1); }

    const g = rig.root, now = performance.now() / 1000;
    const wv = car.wet || 0;   // floats: the body bobs and sways on the water
    const visualPose = parkedPose || car;
    g.position.set(visualPose.x, parkedPose ? (parkedPose.y ?? groundY(visualPose.x, visualPose.z)) : groundY(visualPose.x, visualPose.z) + car.lift + car.hop + wv * 0.07 * Math.sin(now * 2.3), visualPose.z); g.rotation.y = visualPose.th;
    if (streetVisual) { streetVisual.position.copy(g.position); if (T.pivot && !parkedPose) streetVisual.rotation.set(car.pitch, visualPose.th, car.roll, 'YXZ'); else streetVisual.rotation.set(0, visualPose.th, 0); }   // (a bus taken from the street rolls and nods as your own does)
    const rolling = parkedPose?.coast ? parkedPose : null;   // left rolling by its driver (vehicle-coast.js): its own speed, pitch and roll, not the walker's
    const P = _pose; P.speed = Math.abs(rolling ? rolling.vf : car.vf); P.pitch = (rolling ? rolling.pitch : car.pitch) + wv * 0.03 * Math.sin(now * 1.7); P.roll = (rolling ? rolling.roll : car.roll) + wv * 0.04 * Math.sin(now * 1.3 + 1); P.lean = rolling ? rolling.lean : car.lean; P.steer = rolling ? rolling.steer : car.steer; P.spin = car.spin; P.t = now; P.lockRear = !!car.hb && Math.abs(car.vf) > 1;
    if(streetWheels && !previewing){
      if(rolling) streetWheels.pose.x+=rolling.vf*dt;
      streetWheels.pose.y=P.steer;
    }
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
    const braking = active && (car.braking || car.hb);
    const reversing = active && (car.vf < -0.5 || ((keys.ArrowDown || keys.KeyS) && car.vf <= 0.1));
    const ambientNight = (car.tailGlow || 0) > 0.25;
    const lightState = lights.getState(now, { braking, reversing, ambientNight });
    car.lightsOn = lightState.lightsMode > 0;
    car.highBeam = lightState.lightsMode === 2;
    headMat.opacity = lightState.highBeam ? 0.95 : (lightState.lowBeam ? 0.65 : 0);
    const headLit = headMat.opacity > 0;
    for (const m of headLamps) m.visible = headLit;
    brakeMat.opacity = lightState.brakeLights ? 0.85 : Math.max(car.tailGlow || 0, lightState.tailLights ? 0.65 : 0) * 0.45;
    const lit = brakeMat.opacity > 0;
    for (const m of brakeLamps) m.visible = lit; // tail lamps stay dimly lit at night (src/environment/daynight.js sets car.tailGlow)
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
    const slideAmt = Math.max(clamp((Math.abs(car.slip) - 0.18) * 3, 0, 1) * (car.drift > 0.3 ? 1 : 0), car.hb && sp > 6 ? 0.8 : 0) * clamp(sp / 10, 0, 1);
    const tyresDown = !car.flying && !car.jump && !(car.wet > 0.05);   // tyres on the ground: in flight, in a jump or on the floats there is nothing to screech or smoke
    if (active && slideAmt > 0.1 && tyresDown) {
      smokeAcc += dt * 38 * slideAmt;
      const sn = Math.sin(car.th), cs = Math.cos(car.th);
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const sgn = Math.random() < 0.5 ? 1 : -1;
        puff(car.x - sn * rearZ + cs * rearTrack * sgn + (Math.random() - 0.5) * 0.3, g.position.y + 0.15, car.z - cs * rearZ - sn * rearTrack * sgn + (Math.random() - 0.5) * 0.3,
          car.vx * 0.25 + (Math.random() - 0.5) * 0.8, car.vz * 0.25 + (Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.5);
      }
    }
    updateSmoke(dt);

    // sound: engine, tyres, impacts, a bought horn, the subwoofer
    const A = _au; A.rpm = car.rpm; A.thr = car.thr; A.nosAmt = car.nosAmt; A.active = active; A.vf = car.vf; A.slip = car.slip; A.drift = car.drift; A.hb = !!car.hb; A.scrape = car.scrape; A.grounded = tyresDown; A.air = !!car.flying;
    audio.update(A);
    pollHit();
    hornTest = Math.max(0, hornTest - dt);
    audio.hornUpdate(stripped ? '' : (curLook.parts.horn || ''), (rawH && !airBrake && active && !car.onFoot) || hornTest > 0, dt, car.x, car.z);
    audio.bassUpdate(!!curLook.parts.sub && !stripped && (active || showcase), dt, car.x, car.z);
    const bp = curLook.parts.sub && !stripped ? audio.bass.pulse : 0;
    car.bass = bp;
    if (rig.cone) { rig.cone.scale.set(1 + 0.12 * bp, 1 + 0.12 * bp, 1 + 0.9 * bp); rig.sub.scale.setScalar(1 + 0.025 * bp); if (!car.flying && bp > 0.3) cam.trauma = Math.max(cam.trauma, 0.05 * bp); }

    if (events) events.update(dt, active || footIdle < 4);
    trails.update(dt, car, streetKit || rig, camera, air.state.rest);   // (resting on a roof is driving, not flying)

    // bar
    if (active === nosHidden) { nosEl.hidden = !active; nosHidden = !active; }
    const aloft = (car.flying && car.agl > 1) || car.nosFreeT > 0, q = aloft ? 1 : Math.round(Math.min(1, car.nos) * 200) / 200;   // the bar reads full while the nitro is free in the air
    if (q !== nosShown) { nosShown = q; nosFill.style.transform = `scaleX(${q})`; }
    const ov = Math.round(clamp((Math.max(aloft ? 1 : 0, car.nos) - 1) / (car.nosMax - 1), 0, 1) * 200) / 200;   // the overcharge from a stigghiola: a gold layer over the full bar
    if (ov !== overShown) { overShown = ov; nosOver.style.transform = `scaleX(${ov})`; nosEl.classList.toggle('over', ov > 0); }
    nosEl.classList.toggle('on', car.nosAmt > 0.3);
    nosEl.classList.toggle('low', car.nos < 0.15 && car.nosAmt < 0.3);
    nosEl.classList.toggle('full', car.nos > 0.995);
    nosEl.classList.toggle('charge', !!car.nosCharge);
    return car.onFoot ? _actorPosition.set(car.x, groundY(car.x, car.z) + (car.deck || 0), car.z) : g.position;
  }
  let smokeAcc = 0;

  function setVolume(v) { audio.setVolume(v); }

  // ---------- remote players (src/online/online.js) ----------
  // buildVehicleModel({ type, livery, parts }) returns a rig for any vehicle (see src/player/vehicle-models.js): pose it with
  // rig.pose({ pitch, roll, lean, steer, spin, t }) and add it to the scene. buildLapa(liveryId) is the old Calessino-only call.
  const buildLapa = id => buildVehicleModel({ type: 'calessino', livery: id });

  if (qs.has('strip')) stripped = true;   // test link: start stripped like after the ZEN
  syncSaved();
  function syncFlightPad() {
    document.documentElement.classList.toggle('pd-wings', car.wings && !car.flightLocked);
  }
  const api = {
    // Keep the fitted kit intact, even if the player swaps vehicles mid-job.
    setMissionActive(active) { car.flightLocked = active; syncFlightPad(); },
    footStep: () => { footTicks++; },
    walk: camClear.walk, updateWalk: camClear.updateWalk,
    car, camState, placeAt, physics, updateVisual, updateCamera, camBlend, cycleCamera, cameraCar: isCameraCar, cameraBusLength, resetFootView, turnFootView, prepareCabin, warmCabin, drawCockpitDisplays, hideCockpit, beginBodyLens, endBodyLens,
    needsMirrorFrame(now) { return !!(cockpit?.visible && mirrors?.root.visible && mirrors.needsFrame(now)); },
    setVolume, buildLapa, buildVehicleModel, bump,
    get LIVERIES() { return ALL_LIVERIES[curLook.type] || ALL_LIVERIES.calessino; },
    VEHICLES, fitStreetKit, borrowedParts: () => borrowedLook?.parts, setLivery: id => garage.setLivery(id), garage, preview, look: () => curLook,
    setShowcase: v => { showcase = !!v; },
    testHorn: () => { hornTest = 1.6; },
    unlockAudio: audio.gesture,
    lapaCab: () => streetData || previewing ? null : rig?.cab || null,
    get riderCockpit() { return riderCockpit; },
    get riderBody() { return previewing ? null : streetVisual; },
    get riderId() { return previewing ? null : streetData?.model; },
    get rig() { return rig; }, get seats() { return rig.A.seats; }, audio,
  };
  api.setVehicleVisible = visible => { vehicleVisible = !!visible; applyVehicleVisibility(); };
  api.parkAt = pose => { parkedPose = pose; };
  api.coast = { get active() { return coast.active; }, get ghost() { return coast.ghost; }, get pose() { return coast.pose; }, get speed() { return coast.speed; }, step: coast.step, sync: coast.sync, stop: coast.stop, bind: coast.bind, snapshot: () => coast.snapshot(lastTune, sphere.state) };   // the vehicle left rolling (src/main.js setOnFoot, stepCoast)
  let parkedId = 1, activeVehicleId = 1;
  api.activeVehicleId = () => activeVehicleId;
  api.getDimensions = (out = {}) => {
    out.length = streetData?.length || rig?.A?.len || 3.2;
    out.width = streetData?.width || Math.max(1, (rig?.A?.track || 0.7) * 2.2);
    return out;
  };
  api.streetInfo = () => streetData ? { id: activeVehicleId, model: streetData.model, color: streetData.color?.getHex?.() ?? null, ...api.getDimensions() } : null;
  // An abandoned vehicle owns its visual separately from the active driving rig.
  api.detachParked = pose => {
    const look = cleanLook(curLook), data = streetData;
    let root, parkedRig = null, ownedGeometries = [];
    if (streetVisual) {
      root = new VehicleRoot();
      for (const child of streetVisual.children) {
        if (child === rig?.driver) continue;
        const copy = child.clone(true);
        if (child === streetVisual.children[0]) {
          // Parked copies outlive the driver's private motion uniforms.
          copy.material=data.material;
          copy.customDepthMaterial=undefined;
          copy.geometry = data.geometry;
          root.track(copy);
        }
        root.add(copy);
      }
      const originals = streetVisual.userData.ownedGeometries || [];
      root.traverse(node => { if (node.isMesh && originals.includes(node.geometry)) { node.geometry = node.geometry.clone(); ownedGeometries.push(node.geometry); } });
    } else {
      parkedRig = buildVehicleModel(look, true); root = parkedRig.root;
      parkedRig.setStripped(stripped);
      if (parkedRig.driver) parkedRig.driver.visible = false;
    }
    root.position.set(pose.x, pose.y ?? groundY(pose.x, pose.z), pose.z); root.rotation.y = pose.th;
    root.visible = true; scene.add(root);
    const dimensions = api.getDimensions();
    return { id: activeVehicleId, root, rig: parkedRig, ownedGeometries, look, streetData: data, condition: borrowed ? streetCondition : null, stripped, pose: { ...pose }, ...dimensions };
  };
  api.disposeParked = record => {
    if (!record?.root) return;
    scene.remove(record.root);
    if (record.rig) record.rig.dispose();
    else record.root.traverse(node => { if (node.isInstancedMesh) node.dispose(); });
    for (const geometry of record.ownedGeometries || []) geometry.dispose();
    record.root = null;
  };
  api.attachParked = record => {
    if (!record?.root) return false;
    const look = record.look, data = record.streetData;
    previewing = false; stripped = record.stripped; streetCondition = record.condition; borrowed = !!streetCondition;
    clearStreetVisual();
    mount(borrowed ? look : savedLook); if (borrowed) borrowedLook = curLook;   // your own vehicle comes back as the Garage has it now (it may have changed while you were on foot)
    setStreetVisual(data); parkedPose = null;
    car.wings = !!curLook.parts.fly; car.floats = !!curLook.parts.swim;
    syncFlightPad();
    if (!car.wings) air.reset();
    activeVehicleId = record.id;
    api.disposeParked(record); applyVehicleVisibility();
    return true;
  };
  api.takeStreetVehicle = (type, street = null) => {
    if (!VEHICLES.some(v => v.id === type)) return false;
    activeVehicleId = ++parkedId;
    // A stolen street car becomes the active vehicle for now: the save keeps your Garage vehicle (it used to be overwritten by the nearest
    // garage type, so a stolen car came back after a reload as a tascia you never bought); syncSaved leaves a borrowed vehicle alone.
    previewing = false;
    stripped = false;
    borrowed = true;
    // Stock parts, with up to ±4% speed/grip and ±5% acceleration.
    const tick = () => 2 * Math.random() - 1;
    streetCondition = { V:tick(), R:tick(), T:tick(), N:0, St:0 };
    const parts = {};
    clearStreetVisual();
    mount(cleanLook({type, livery: ALL_LIVERIES[type]?.[0]?.id, parts}));
    borrowedLook = curLook;
    applyStrip();
    car.wings = car.floats = false;
    air.reset(); water.reset();
    syncFlightPad();
    setStreetVisual(street);
    applyVehicleVisibility();
    return true;
  };
  // back in your own Garage vehicle, as the Garage has it now (a teleport, or the call for your vehicle when the last one was borrowed)
  api.restoreOwn = () => { clearStreetVisual(); borrowed = false; previewing = false; stripped = false; activeVehicleId = ++parkedId; savedLook = null; syncSaved(); applyStrip(); applyVehicleVisibility(); };
  api.borrowed = () => borrowed;
  // used by src/player/vehicle-events.js (the ZEN gag and the night race)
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
  api.camFx = ({ trauma = 0, kick = 0, hop = 0 } = {}) => { cam.trauma = Math.max(cam.trauma, trauma); cam.kick = Math.max(cam.kick, kick); if (hop) car.hopV = Math.min(2.6, car.hopV + hop); };   // a shake and a field-of-view punch (the landfill plunge, src/events/discarica.js)
  api.camMoment = k => { cam.mom = clamp(+k || 0, 0, 1); };   // 0..1: the chase camera backs off and rises, the field of view opens (src/events/event-dump.js sets it while the lapa falls)
  api.air = air; api.water = water;   // test hooks and the wake (src/main.js)
  api.teleport = (x, z, th) => {
    Object.assign(car, { x, z, th, vx: 0, vz: 0, vf: 0, w: 0, slip: 0, drift: 0, dLatch: 0, psiDot: 0, psiPrev: th, hop: 0, hopV: 0, gripLoss: 0, kickT: 0, bank: 0, bankV: 0, wheelie: 0, hsT: 0, steer: 0, sIn: 0 });
    car.rollV = car.pitchV = car.ax = car.ay = car.lastVf = 0;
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
