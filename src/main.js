import './diagnostics/gl-recorder.js';   // first of all: with ?glrec it wraps the WebGL contexts before any is made (it does nothing without the parameter)
import { canvasStats } from './diagnostics/canvas-tally.js';   // first of all: notes every canvas, for the ?coords box
import { onViewport } from './viewport.js';
import { prewarmAudio } from './audio-recover.js';   // first: wraps AudioContext so every context the game makes is resumed when the page comes back (phones)
import { SHADE, CHUNKS0 } from './shading.js';   // cheaper shader chunks, before anything compiles (src/shading.js)
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { D, FLOOR, LAT0, LON0, KX, KZ, proj, HAS_NEAR, NEAR, nearH, farH, inNear, groundY,
  Buf, pairs, signedArea, triUp, fillPoly, canvasTex, rnd, speckle, setCanvasRenderer, SegmentBuckets } from './core.js';
import { hooks } from './core.js';
import { T } from './lang.js';   // one language at a time (src/lang.js)
import { CURB } from './streets.js';
import { createWorld } from './world.js';
import { buildBuildings } from './buildings.js';
import { buildProps, parked } from './props.js';
import { createSignageEngine } from './signage/engine.js';
import { prepareLandmarks } from './landmarks.js';   // the centro landmarks themselves are built by the streamer (world.js, CENTRO_LANDMARKS)
import { QUALITY, setupMobile } from './mobile.js';
import { createVehicle } from './vehicles/vehicle.js';
import { driver } from './vehicles/driver.js';
import { setupUI } from './ui.js';
import { setupGamepad } from './gamepad.js';   // a controller drives and navigates everything (src/gamepad.js)
import { InputEngine } from './input/index.js';
import { createTraffic } from './traffic.js';
import { createParkedTwoWheelers } from './vehicles/parked-two-wheelers.js';
import { footBox, collideFootTraffic, FOOT_RADIUS } from './foot-collisions.js';
import {
  createCollisionScratch,
  resolveCircleSegment2D,
  sweepCircleSegment2D,
  segmentIntersect2D,
  closestPointOnSegment2D,
} from './physics/collision-foundation.js';
import { advanceFootMotion, PLAYER_CONTROLLER } from './player-controller.js';
import { createVehiclePrompt } from './vehicles/vehicle-prompt.js';
import { createInteractionEngine } from './interaction-engine.js';
import { resolveParkedContact } from './vehicles/vehicle-contact.js';
import { setBakingRenderer, getBakingDiagnostics } from './baking/baking-runtime.js';
import { createPedestrians } from './pedestrians.js';
import { createMissions } from './missions.js';
import { createWarm } from './warm.js';   // shader programs linked before the first draw that needs them (src/warm.js)
import { createDrunk } from './drunk.js';   // a drink at a pub's door or at the rave: the screen wobbles (src/drunk.js)
import { createShouts } from './shouts.js';
import { createAmbience } from './ambience.js';   // rain, the scirocco, the sea, gulls, cicadas, crickets, bells, trams and hooves
import { setSfxSource } from './sfx.js';   // the game's short sounds and beds, on the radio's AudioContext
import { createCityAudio } from './city-audio.js';   // traffic noise, horns, l'arrotino, the market voices
import { createMarkets } from './markets.js';   // Ballaro, the Vucciria and the Capo as living markets: stall lines along the real streets, awnings, crates, vendors
import { createCloudSave } from './cloud-save.js';   // progress saved to the server by itself, restored with a code (Options)
import { createRamps } from './ramps.js';   // ramps and a car transporter trailer in the streets: the lapa leaves the ground from them (src/vehicle-sphere.js)
import { createCarrettoProp } from './carretto.js';   // the painted Sicilian cart that stands near the Cattedrale and the Quattro Canti
import { createStadium } from './stadium.js';   // the Barbera's crowd cheers while the lapa is on the pitch
import { createRoadWear } from './roadwear.js';
import { createHorn } from './horn.js';
import { createSuca } from './suca.js'; // SUCA wall tags to collect (src/suca.js)
import { createTapes } from './tapes.js'; // cassette tapes to collect, each plays a Short (src/tapes.js)
import { createSea } from './sea.js';
import { createRadio } from './radio.js';
import { createCoords } from './diagnostics/coords.js'; // ?coords or Options: position on screen for bug reports
import { createWalletHud } from './wallet-hud.js'; // the money you hold, always on the street (src/wallet-hud.js)
import { garage as wallet } from './vehicles/garage.js';
import { createHitPop } from './hit-pop.js'; // the reward floating up from the hit point (src/hit-pop.js)
import { createHitPay } from './hit-pay.js'; // a few cents for a person knocked over or a car sent flying (src/hit-pay.js, numbers in assets/gameplay/economy.json)
import { watchVersion } from './version.js'; // "new version" button on the title screen (src/version.js)
import { createPerf } from './perf.js'; // Auto graphics: holds 60 fps on any device by moving resolution, draw distance, shadows and crowd (src/perf.js, docs/PERF.md)
import { createClouds } from './clouds.js';   // 3D fair-weather cumulus round the camera, one draw (src/clouds.js)
import { createDayNight } from './daynight.js'; // day/night cycle: sun, sky, fog, lamps, windows, headlights (src/daynight.js)
import { createWeather } from './weather.js';   // the day's weather: clear, cumulus, overcast, scirocco, rain (src/weather.js), stepped by the day/night cycle
import { createMinimap } from './minimap.js'; // round minimap, per-tile pieces (src/minimap.js)
import { zone } from './hud.js'; // the HUD's zones: one place for each kind of message (src/hud.js)
import { watchGlContext } from './glcontext.js';
import { createPlayLog } from './playlog.js'; // anonymous play and performance counts to our own service, off until assets/online/endpoints.json has an address (src/playlog.js)
import { townAt } from './districts.js';   // (?rec names the district a stutter happened in)
import { areaAt } from './danger.js';
import { createLeanEngine, cutoutsLast } from './engine-lean.js'; // street-canyon culling, cached shadow map (docs/PERF-ENGINE.md); ?engine=off for comparing
import pubPlacesData from '../assets/missions/pub-places.json' with { type: 'json' };
import startPoints from '../assets/gameplay/start-points.json' with { type: 'json' };

const { POI_SPOTS } = pubPlacesData;

// Preserve the start order for numeric shortcuts and the map list.
const { quarters: QUARTIERI, spots, towns, landfill } = startPoints;
const SPOTS = [...spots, ...POI_SPOTS, ...towns, landfill];

// ---------- renderer / scene ----------
const canvas = document.getElementById('view');
// The browser composites this canvas under the HUD every frame. An opaque canvas is laid down without blending and nothing behind it is drawn; a canvas with alpha is blended over the page's background, all of it.
// three asks for alpha: true whatever it is given (and keeps the picture opaque with a clear alpha of 1), so the context is made here, with the attributes three would ask for but alpha, and handed to it.
// In the address: ?ctx=old is three's own context as before, for comparing; ?ctx=desync (desynchronized), ?ctx=hp and ?ctx=lp (powerPreference high-performance, low-power) are for measuring only. docs/PERF.md
const ctxQ = (new URLSearchParams(location.search).get('ctx') || '').split(','), aaQ = new URLSearchParams(location.search).get('aa'), antialias = aaQ === '1';   // no MSAA on any device (measured 1 to 2.5 ms a frame on a phone); ?aa=1 turns it on, for comparison
const context = ctxQ.includes('old') ? null : canvas.getContext('webgl2', { alpha: false, depth: true, stencil: false, antialias, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false,
  powerPreference: ctxQ.includes('hp') ? 'high-performance' : ctxQ.includes('lp') ? 'low-power' : 'default', desynchronized: ctxQ.includes('desync') });
// No 3D at all: the browser has blocked WebGL for the site (after the graphics chip crashed or reset once, Chrome says "Web page caused context loss and was blocked"
// until it is restarted) or the device has none. The loading screen says what to do instead of hanging.
function noWebGL(e) {
  const el = document.getElementById('loading'), it = !/^en/i.test(navigator.language || '');
  if (el) el.innerHTML = `<div style="max-width:min(88vw,560px);text-align:center;line-height:1.35;text-transform:none;letter-spacing:0;color:#fff">${it
    ? '<b style="font-size:1.2em">Il browser ha bloccato la grafica 3D</b><br><br>Chiudi del tutto il browser (tutte le finestre, o chiudi l\'app) e riaprilo, poi torna su palermo-drive.it.'
    : '<b style="font-size:1.2em">Your browser has blocked 3D graphics</b><br><br>Close the browser completely (every window, or quit the app), reopen it and come back to palermo-drive.it.'}</div>`;
  throw e;
}
let renderer;
try { renderer = new THREE.WebGLRenderer(context ? { canvas, context, antialias } : { canvas, antialias }); }   // no WebGL 2: three says so itself
catch (e) { noWebGL(e); }
renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY.pixelRatio));
// [perf pass] The production build defines __PD_PROD__: skipping the per-program compile/link status query lets the browser compile shaders in parallel.
if (typeof __PD_PROD__ !== 'undefined') renderer.debug.checkShaderErrors = false;
const perf = createPerf({ renderer, apply: L => applyLevel(L), gate: () => game.state === 'play' && !game.garage }); // gate: frames are only measured while driving (not on the title, in menus or in the Garage)
{ const maxA = renderer.capabilities.getMaxAnisotropy(); renderer.capabilities.getMaxAnisotropy = () => Math.min(4, maxA); } // [perf pass] cap anisotropic filtering at 4x whatever the modules ask for, on every device // [perf pass] moves the pixel ratio up to the ceiling set in applySettings()
setCanvasRenderer(renderer);   // (after the anisotropy cap above: the painted textures of the modules go up now)
setBakingRenderer(renderer);
if (location.search.includes('debug')) window.__bakingDiag = getBakingDiagnostics;
renderer.shadowMap.enabled = true;
// PCFSoftShadowMap was folded into PCFShadowMap in r182 (PCFShadowMap is the soft one now). [perf pass]
renderer.shadowMap.type = +THREE.REVISION >= 182 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;

const HAZE = new THREE.Color('#a9c4da'); // distance haze, towards the hazed-blue mountains
const scene = new THREE.Scene();
scene.background = HAZE;
scene.fog = new THREE.FogExp2(HAZE, 0.00014);

const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 40000);

// Late afternoon sun from the west-south-west, over Monreale.
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 26), -1.18);
const sky = new Sky();
sky.scale.setScalar(30000);
sky.material.uniforms.turbidity.value = 1.4;
sky.material.uniforms.rayleigh.value = 3.2;
sky.material.uniforms.mieCoefficient.value = 0.003;
sky.material.uniforms.mieDirectionalG.value = 0.84;
sky.material.uniforms.sunPosition.value.copy(SUN_DIR);
// [day/night] The sky shader patch (day look scaled by 0.42, twilight gradient, stars, moon) and the environment map now live in src/daynight.js.
scene.add(sky);
// [day/night] The ambient/reflection map (a smooth sky gradient, re-baked as the sky changes) is made by src/daynight.js.

const hemi = new THREE.HemisphereLight('#c9cfd4', '#9a8566', 0.4); // [day/night] colours/intensity are driven by src/daynight.js
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe4bd', 2.9); // warm sun, the stone glows gold
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); // the default tier (medium) on every device
Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 700 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.5;
scene.add(sun, sun.target);

// The picture follows the one measured size of the page (src/viewport.js): the canvas fills the page by CSS (index.html: fixed, inset 0, 100%), and its pixels are set here.
onViewport(({ w, h }) => {
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
});

// ---------- palettes ----------
const ROAD_COL = {
  primary: '#4b4a4e', secondary: '#4b4a4e', tertiary: '#504f53', unclassified: '#56555a', residential: '#56555a',
  living_street: '#8f8678', service: '#5e5d61', pedestrian: '#d3c6ac', footway: '#c6baa4', path: '#c6baa4',
  cycleway: '#a86a5a', pier: '#a29e95',
};
const SIDEWALK = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service']);
const DRIVABLE = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian']);

// Raised-ground lookup so the car bumps up onto sidewalks.
let world = null; // world streamer (src/world.js): the whole city in 500 m tiles
// the tiles bring the raised-ground masks (src/world.js buildRaised); the baked centro's own street slab (D.streets.raised) is no longer used: the centro's tiles
// have the Comune's pavements, a slab of "everything near a building" would make the car climb onto courtyards
const raisedMask = (x, z) => world !== null && world.raised(x, z);

const MOUNTAIN_HAZE = new THREE.Color('#7297b4');

// The sea surface, shoreline foam and the drowning game over live in src/sea.js.
const sea = createSea({ scene, camera, renderer, sun, SUN_DIR, D, groundY, getWorld: () => world });

// ---------- modules ----------
let freeCam = null;
let filmCam = null;   // a camera a capture tool drives (tools/film/shoot.mjs sets it through the debug handle): called in place of the chase camera, before anything is culled or streamed for the frame
const ctx = { scene, renderer, skip: new Set(), raisedMask, CURB };
prepareLandmarks(ctx);
// Props may return { collidePlayer(car, dt) } for parked cars, bins, scooters, breakable trees.
const propsApi = buildProps(ctx) || {};

// ---------- spatial grids ----------
class Grid extends SegmentBuckets {
  addSeg(seg, x0, z0, x1, z1) { this.insertSegment(seg, x0, z0, x1, z1); }
  query(x0, z0, x1, z1, fn) {
    if (this.ext) this.ext.query(x0, z0, x1, z1, fn); // world: per-tile segments (src/world.js)
    super.query(x0, z0, x1, z1, fn);
  }
  // query that stops at the first segment fn says yes to: is there one in the box?
  some(x0, z0, x1, z1, fn) {
    if (this.ext && this.ext.some(x0, z0, x1, z1, fn)) return true;
    return super.some(x0, z0, x1, z1, fn);
  }
}

const walls2d = new Grid(16);
// No wall along the coast: driving into the sea is allowed, and it's game over (src/sea.js).

const streets = new Grid(30), roadVerts = [];
for (const r of D.roads) {
  const p = pairs(r.p);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    if (r.n) streets.addSeg([a[0], a[1], b[0], b[1], r.n, r.w], a[0], a[1], b[0], b[1]);
    if (DRIVABLE.has(r.k)) roadVerts.push([a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])]);
  }
}

// ---------- world streaming (src/world.js) ----------
// Streams the whole-city tiles around the camera: terrain, streets, buildings, per-tile walls/road names/road vertices.
world = createWorld({ scene, camera, renderer, ctx, walls2d, streets, roadVerts, DRIVABLE, isViewHidden: () => game.noRender });
propsApi.attachWorld?.(world); // street props are built per tile as it reaches full detail (src/props.js)

const _walkScratch = createCollisionScratch();
function closestOnSeg(px, pz, s) {
  closestPointOnSegment2D(px, pz, s[0], s[1], s[2], s[3], _walkScratch);
  return [_walkScratch.qx, _walkScratch.qz];
}

const keys = {};
const input = new InputEngine().syncLegacyKeys(keys).mount(window);
input.setContext('drive');
input.on('camera', ({ phase }) => { if (phase === 'press') vehicle.cycleCamera(); });
input.on('resetCar', ({ phase }) => { if (phase === 'press') placeAt(car.x, car.z); });
input.on('controls', ({ phase }) => { if (phase === 'press') dispatchEvent(new Event('pd-controls')); });
addEventListener('keydown', e => {
  if (onFoot && e.ctrlKey && /^Key[WASD]$/.test(e.code)) e.preventDefault();
  if (e.code === 'Slash' || e.code === 'F1') e.preventDefault();
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= SPOTS.length) { dispatchEvent(new Event('pd-drunk-reset')); const [x, z] = proj(SPOTS[n - 1][1], SPOTS[n - 1][2]); placeAt(x, z); world?.teleport(x, z, () => placeAt(x, z)); }
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});

// ---------- player car (src/vehicle.js) ----------
const ramps = createRamps({ scene, camera, groundY, walls2d, raisedMask, CURB });
{ const near = parked.near, bump = parked.bump;   // the traffic steers round the work zones of the ramps as round parked cars (src/ramps.js)
  parked.near = (x, z, r, out) => { near(x, z, r, out); return ramps.zonesNear(x, z, r, out); };
  parked.bump = (c, ...a) => c.ramp ? 1 : bump(c, ...a); }
const vehicle = createVehicle({ rampAt: ramps.surfaceAt, scene, camera, keys, input, walls2d, closestOnSeg, raisedMask, CURB, roadVerts, viewBlock: propsApi.occlude, sea, world });   // sea, world: floats and wings (src/vehicle-water.js, src/vehicle-air.js)
const { car, camState, placeAt, physics, updateCamera } = vehicle;
let onFoot = false;
let footDebug = null, footCollision = false;
const footPerf = /[?&]footperf(?:&|$)/.test(location.search)
  ? { collisionMs: 0, collisionSteps: 0, interactionMs: 0, interactionRefreshes: 0 } : null;
if (footPerf) window.__footPerf = footPerf;
let lastVehiclePose = null;
let ownInteractionAt = 0, ownInteractionVisible = false;
const abandonedVehicles = [];
const drivenDimensions = {};
function collideDrivenWithAbandoned() {
  if (!abandonedVehicles.length) return;
  const { length, width } = vehicle.getDimensions(drivenDimensions);
  const y = groundY(car.x, car.z) + car.lift + car.hop;
  for (const parkedVehicle of abandonedVehicles) {
    if (resolveParkedContact(car, length, width, parkedVehicle, y)) {
      car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
    }
  }
}
let abandonedCleanupAt = 0;
const INTERACTION_REACH = PLAYER_CONTROLLER.interaction.distance, INTERACTION_KEEP = INTERACTION_REACH + 0.3;
const nearbyParkedVehicles = [];
const nearbyTwoWheelers = [];
const parkedTwoWheelers = createParkedTwoWheelers(scene, parked);
let twoWheelerRefreshAt = 0;
function insideVehicle(x, z, v, margin = 0) {
  const p = v.pose || v, h = p.th ?? p.rot ?? p.h ?? 0, c = Math.cos(h), s = Math.sin(h);
  const dx = x - p.x, dz = z - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < (v.width || v.sp?.W || v.ty?.W || 1.6) * 0.5 + margin && Math.abs(lz) < (v.length || v.sp?.L || v.ty?.L || 3.5) * 0.5 + margin;
}
// Test the approach to a door as a small capsule, excluding only the target.
// This prevents using a vehicle through another car, a tree or a bollard.
function clearVehicleApproach(x, z, target, kind) {
  const approachY = groundY(car.x, car.z) + (car.deck || 0);
  if (!vehicle.sightClear(car.x, car.z, x, z, approachY)) return false;
  const dx = x - car.x, dz = z - car.z, steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.28));
  const p = { x: 0, z: 0, footY: approachY }, radius = 0.16;
  for (let i = 1; i <= steps; i++) {
    p.x = car.x + dx * i / steps; p.z = car.z + dz * i / steps;
    const level = hooks.level?.(p.x, p.z, approachY + 0.3);
    p.footY = Number.isFinite(level) ? level : groundY(p.x, p.z);
    if (propsApi.collideFoot?.(p, radius, true, kind === 'parked' ? target : kind === 'twoWheeler' ? target.source : null)) return false;
    if (collideFootTraffic(p, traffic.vehicles, radius, true, traffic.vehicleY, target)) return false;
    for (const v of abandonedVehicles) {
      if (v === target || !v.root) continue;
      if (Number.isFinite(v.pose.y) && Math.abs(v.pose.y - p.footY) > 2.6) continue;
      if (footBox(p, v.pose.x, v.pose.z, v.pose.th, v.length, v.width, radius, true)) return false;
    }
    if (kind !== 'own' && lastVehiclePose && Math.abs(lastVehiclePose.y - p.footY) <= 2.6 && footBox(p, lastVehiclePose.x, lastVehiclePose.z, lastVehiclePose.th, lastVehiclePose.length, lastVehiclePose.width, radius, true)) return false;
  }
  return true;
}
function vehicleAccess(v, pose, length, width, reach, kind) {
  const h = pose.th ?? pose.rot ?? pose.h ?? 0, c = Math.cos(h), s = Math.sin(h);
  const dx = car.x - pose.x, dz = car.z - pose.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
  const doorZ = Math.max(-length * 0.3, Math.min(length * 0.3, lz));
  let best = Infinity;
  if (pose.exit) {
    const d = Math.hypot(car.x - pose.exit.x, car.z - pose.exit.z);
    if (d <= 0.6 && clearVehicleApproach(pose.exit.x, pose.exit.z, v, kind)) best = d;
  }
  for (const side of lx < 0 ? [-1, 1] : [1, -1]) {
    const doorX = side * (width * 0.5 + 0.2), x = pose.x + doorX * c + doorZ * s, z = pose.z - doorX * s + doorZ * c;
    const d = Math.hypot(car.x - x, car.z - z);
    if (d <= reach && d < best && clearVehicleApproach(x, z, v, kind)) best = d;
  }
  // When both doors are blocked, getting out at a bumper must still let the
  // player immediately return to the same vehicle from that safe point.
  if ((kind === 'own' || kind === 'abandoned') && Math.abs(lz) >= length * 0.5) {
    const endZ = Math.sign(lz) * (length * 0.5 + 0.2);
    const endX = Math.max(-width * 0.5, Math.min(width * 0.5, lx));
    const x = pose.x + endX * c + endZ * s, z = pose.z - endX * s + endZ * c;
    const d = Math.hypot(car.x - x, car.z - z);
    if (d <= reach && d < best && clearVehicleApproach(x, z, v, kind)) best = d;
  }
  return best;
}
function canEnterOwnVehicle() {
  const v = lastVehiclePose;
  if (!v) return false;
  const playerY = groundY(car.x, car.z) + (car.deck || 0);
  if (Math.abs(v.y - playerY) > 2.6) return false;
  return Number.isFinite(vehicleAccess(v, v, v.length, v.width, INTERACTION_KEEP, 'own'));
}
function safeExitPoint() {
  const dims = vehicle.getDimensions(), s = Math.sin(car.th), c = Math.cos(car.th), w = dims.width * 0.5 + FOOT_RADIUS + 0.3, l = dims.length * 0.5 + FOOT_RADIUS + 0.3;
  for (const [side, forward] of [[w, 0], [-w, 0], [0, -l], [0, l]]) {
    const x = car.x + c * side + s * forward, z = car.z - s * side + c * forward;
    const bounds = hooks.bounds || D.bounds;
    if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3]) continue;
    const here = groundY(car.x, car.z) + (car.deck || 0), surface = hooks.level?.(x, z, here + 0.3);
    if (!Number.isFinite(surface) && world?.manifest && !world.isLand(x, z)) continue;
    const floor = Number.isFinite(surface) ? surface : groundY(x, z);
    if (Math.abs(floor - here) > 0.65) continue;
    if (!clearVehicleApproach(x, z, null, 'own')) continue;
    let blocked = false;
    const minX = Math.min(car.x, x) - FOOT_RADIUS, maxX = Math.max(car.x, x) + FOOT_RADIUS;
    const minZ = Math.min(car.z, z) - FOOT_RADIUS, maxZ = Math.max(car.z, z) + FOOT_RADIUS;
    walls2d.query(minX, minZ, maxX, maxZ, wall => {
      if (blocked) return;
      if (wall.lv !== undefined && Math.abs(here - wall.lv) > 2.6) return;
      if (resolveCircleSegment2D(x, z, FOOT_RADIUS, wall, _walkScratch) ||
          segmentIntersect2D(car.x, car.z, x, z, wall[0], wall[1], wall[2], wall[3], _walkScratch)) {
        blocked = true;
      }
    });
    if (!blocked && world?.insideSolidBuilding?.(x, z, floor)) blocked = true;
    if (blocked || abandonedVehicles.some(v => (!Number.isFinite(v.pose.y) || Math.abs(v.pose.y - here) <= 2.6) && insideVehicle(x, z, v, FOOT_RADIUS))) continue;
    const probe = { x, z, footY: floor };
    if (collideFootTraffic(probe, traffic.vehicles, FOOT_RADIUS, true, traffic.vehicleY) || propsApi.collideFoot?.(probe, FOOT_RADIUS, true)) continue;
    return { x, z, floor };
  }
  return null;
}
let footJump = 0, footJumpV = 0, footJumpHeld = false, footJumpRequested = false, footFallVelocity = 0;
const footMotion = { vx: 0, vz: 0, heading: 0 };
const pedestrian = (() => {
  const h = PLAYER_CONTROLLER.actor.height;
  const geo = new THREE.PlaneGeometry(1.65, h).translate(0, h * 0.5, 0), uv = geo.attributes.uv;
  const mat = new THREE.MeshBasicMaterial({ map: driver.streetTexture(), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const sprite = new THREE.Mesh(geo, mat); sprite.frustumCulled = false; sprite.renderOrder = 3; sprite.visible = false; scene.add(sprite);
  sprite.name = 'player-on-foot';
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), new THREE.MeshBasicMaterial({ color: 0x17151a, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; shadow.visible = false; shadow.renderOrder = 1; scene.add(shadow);
  return { sprite, shadow, uv, t: 0, rate: PLAYER_CONTROLLER.animation.walkRate, cell: -1, flip: null, ready: false };
})();
function setOnFoot(on) {
  if (on === onFoot) return;
  if (on && (car.flying || car.wet > 0.05 || car.agl > 2)) return;
  if (on && Math.hypot(car.vx, car.vz) > 1) return;
  const exit = on ? safeExitPoint() : null;
  if (on && !exit) { dispatchEvent(new CustomEvent('pd-shout', { detail: { x: car.x, z: car.z, text: T('Un c\u2019è spazio pi scinniri!', 'No room to get out!') } })); return; }
  onFoot = on;
  car.onFoot = on;
  input.setContext(on ? 'onFoot' : 'drive');
  document.documentElement.classList.toggle('pd-on-foot', on);
  car.vx = car.vz = car.vf = 0;
  car.wheelie = 0;
  footJump = footJumpV = 0;
  footFallVelocity = 0;
  footJumpHeld = input.isPressed('jump');
  footJumpRequested = false;
  if (on) {
    const dimensions = vehicle.getDimensions();
    lastVehiclePose = { x: car.x, z: car.z, y: groundY(car.x, car.z) + car.lift + car.hop, deck: car.deck || 0, th: car.th, exit, ...dimensions };
    vehicle.parkAt(lastVehiclePose);
    vehicle.resetFootView();
    car.x = exit.x; car.z = exit.z;
    car.deck = exit.floor - groundY(exit.x, exit.z);
    car.lift = car.deck + (raisedMask(exit.x, exit.z) ? CURB : 0);
    ownInteractionAt = 0;
  } else {
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    vehicle.parkAt(null);
  }
  vehicle.setVehicleVisible(true);
  pedestrian.sprite.visible = on && pedestrian.ready;
  pedestrian.shadow.visible = on;
  if (on) driver.ensureStreetSprite().then(() => { pedestrian.ready = true; if (onFoot) pedestrian.sprite.visible = true; }).catch(e => console.warn('[player] sprite composition failed', e));
  camState.init = false;
  updateFootButton();
}
function updateFootButton() {
  const label = onFoot ? T('Q · ACCHIANA', 'Q · GET IN') : T('E · SCINNI', 'E · GET OUT');
  const aria = onFoot ? T('Acchiana in auto', 'Get into a car') : T('Scinni dalla macchina', 'Get out of the car');
  const disabled = !onFoot && (car.flying || car.wet > 0.05 || car.agl > 2 || Math.hypot(car.vx, car.vz) > 1);
  if (actionButton.textContent !== label) actionButton.textContent = label;
  if (actionButton.getAttribute('aria-label') !== aria) actionButton.setAttribute('aria-label', aria);
  if (actionButton.disabled !== disabled) actionButton.disabled = disabled;
  const title = disabled ? T('Aspetta di essere a terra', 'Wait until you are on the ground') : '';
  if (actionButton.title !== title) actionButton.title = title;
  if (onFoot) {
    const now = performance.now();
    if (now >= ownInteractionAt) {
      ownInteractionAt = now + 120;
      ownInteractionVisible = canEnterOwnVehicle();
      if (footPerf) { footPerf.interactionMs += performance.now() - now; footPerf.interactionRefreshes++; }
    }
  }
  const actionHidden = game.state !== 'play' || (onFoot && !ownInteractionVisible);
  if (actionButton.hidden !== actionHidden) actionButton.hidden = actionHidden;
  jumpButton.hidden = !onFoot || game.state !== 'play';
  punchButton.hidden = !onFoot || game.state !== 'play';
  const wheelieHintVisible = !QUALITY.mobile && !onFoot && game.state === 'play' && car.kind === 'bike';
  wheelieHint.hidden = !wheelieHintVisible;
  if (wheelieHintVisible) {
    const active = car.wheelie > 0.18;
    const text = active ? T('IMPENNATA! · lascia X per scendere', 'WHEELIE! · release X to lower') : T('TIENI W + X · IMPENNA', 'HOLD W + X · WHEELIE');
    if (wheelieHint.textContent !== text) wheelieHint.textContent = text;
    wheelieHint.classList.toggle('is-active', active);
  }
  updateStealPrompt();
}
addEventListener('pd-lang', updateFootButton);
driver.onChange(() => {
  if (!onFoot) return;
  pedestrian.ready = false; pedestrian.sprite.visible = false;
  driver.ensureStreetSprite().then(() => { pedestrian.ready = true; if (onFoot) pedestrian.sprite.visible = true; }).catch(e => console.warn('[player] sprite update failed', e));
});
const interactionEngine = createInteractionEngine();
const PLAYER_VEHICLE_PART_TARGET = 'player-vehicle-part';
const PART_PROMPT_LABELS = {
  frontLeftDoor: {
    openIt: 'Apri portiera', closeIt: 'Chiudi portiera',
    openEn: 'Open door', closeEn: 'Close door',
    subIt: 'Sportello sinistro', subEn: 'Left door',
  },
  frontRightDoor: {
    openIt: 'Apri portiera', closeIt: 'Chiudi portiera',
    openEn: 'Open door', closeEn: 'Close door',
    subIt: 'Sportello destro', subEn: 'Right door',
  },
  hood: {
    openIt: 'Apri cofano', closeIt: 'Chiudi cofano',
    openEn: 'Open hood', closeEn: 'Close hood',
    subIt: 'Cofano', subEn: 'Hood',
  },
  trunk: {
    openIt: 'Apri bagagliaio', closeIt: 'Chiudi bagagliaio',
    openEn: 'Open trunk', closeEn: 'Close trunk',
    subIt: 'Bagagliaio', subEn: 'Trunk',
  },
};
function getPlayerPartPos() {
  return { x: car.x, y: groundY(car.x, car.z) + (car.lift || 0) + 0.78, z: car.z };
}
function getInteractionPlayerState() {
  return {
    onFoot,
    inVehicle: !onFoot,
    moving: Math.abs(car.vf || 0) >= 1.2,
    inMenu: game.state !== 'play' || !!game.garage,
  };
}
function describePartTarget(target) {
  if (!target) return null;
  const copy = PART_PROMPT_LABELS[target.partId];
  if (!copy) return null;
  return {
    kind: 'vehicle-part',
    partId: target.partId,
    isOpen: !!target.isOpen,
    keyLabel: 'O',
    actionLabelIt: target.isOpen ? copy.closeIt : copy.openIt,
    actionLabelEn: target.isOpen ? copy.closeEn : copy.openEn,
    subtitleIt: target.labelIt || copy.subIt,
    subtitleEn: target.labelEn || copy.subEn,
  };
}
interactionEngine.registerAction('vehicle.part.toggle', ({ context }) => {
  const pos = context?.playerPos || getPlayerPartPos();
  return vehicle.interactNearestPart?.(pos) ?? null;
});
interactionEngine.registerAction('vehicle.enter', () => enterOwnCar());
interactionEngine.registerAction('vehicle.steal', () => stealNearbyCar());
let stealTarget = null, stealPromptInfo = null, stealCheckAt = 0;
let partTarget = null, partPromptInfo = null;
function closestParkedCar(radius = 3.1) {
  const around = [], n = parked.near(car.x, car.z, radius, around);
  let best = null, bd = 3.7 * 3.7;
  bd = radius * radius;
  for (let i = 0; i < n; i++) { const p = around[i], d = (p.x - car.x) ** 2 + (p.z - car.z) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
function vehicleTypeForStreetModel(model) {
  if (/^(vespa|vespaB)$/.test(model)) return 'vespa';
  if (/motorino|monopattino/.test(model)) return 'motorino';
  if (/scooter/.test(model)) return 'scooterone';
  if (/^(ape|apetaxi|apePick|apeCrate|apeFrutta|apeSfincione|apeFood|apePol)$/.test(model)) return 'calessino';
  if (/^(van|bus|teamBus)$/.test(model)) return 'lapa50';
  return 'tascia';
}
function closestStealableVehicle(preferred = null) {
  let best = null, bd = Infinity;
  const playerY = groundY(car.x, car.z) + (car.deck || 0);
  const consider = (kind, v, pose, length, width) => {
    const reach = (length + width) * 0.5 + INTERACTION_KEEP + 0.2;
    if (Math.abs(car.x - pose.x) > reach || Math.abs(car.z - pose.z) > reach) return;
    const targetY = kind === 'traffic' ? traffic.vehicleY(v) : kind === 'parked' ? v.y0 : pose.y;
    if (Number.isFinite(targetY) && Math.abs(targetY - playerY) > 2.6) return;
    const keep = preferred?.kind === kind && preferred.vehicle === v;
    const d = vehicleAccess(v, pose, length, width, keep ? INTERACTION_KEEP : INTERACTION_REACH, kind);
    if (!Number.isFinite(d)) return;
    const score = d - (keep ? 0.25 : 0);
    if (score < bd) { bd = score; best = { kind, vehicle: v }; }
  };
  const pn = parked.near(car.x, car.z, 9, nearbyParkedVehicles);
  for (let i = 0; i < pn; i++) {
    const v = nearbyParkedVehicles[i]; if (!v || v.dead || v.ramp || v.sp?.kind !== 'park') continue;
    consider('parked', v, v, (v.sp.L || 3.5) * (v.s || 1), (v.sp.W || 1.6) * (v.s || 1));
  }
  for (const v of traffic.vehicles) if (!v.dead && !v.fly && v.ty && Math.abs(v.v || 0) < 4) consider('traffic', v, v, v.ty.L, v.ty.W);
  const tn = parkedTwoWheelers.near(car.x, car.z, 9, nearbyTwoWheelers);
  for (let i = 0; i < tn; i++) { const v = nearbyTwoWheelers[i]; consider('twoWheeler', v, v.pose, v.length, v.width); }
  for (const v of abandonedVehicles) if (v.root) consider('abandoned', v, v.pose, v.length, v.width);
  return best;
}
function updateStealPrompt() {
  if (!onFoot || game.state !== 'play') {
    stealTarget = stealPromptInfo = null;
    partTarget = partPromptInfo = null;
    interactionEngine.unregisterTarget(PLAYER_VEHICLE_PART_TARGET);
    vehiclePrompt.show(null);
    return;
  }
  const now = performance.now();
  if (now >= stealCheckAt) {
    stealCheckAt = now + 120;
    const previous = stealTarget;
    stealTarget = closestStealableVehicle(stealTarget);
    if (previous?.vehicle !== stealTarget?.vehicle || previous?.kind !== stealTarget?.kind) stealPromptInfo = describeStealTarget(stealTarget);
    const playerPos = getPlayerPartPos();
    const rawPart = vehicle.getNearestPartPrompt?.(playerPos) ?? null;
    let nextPart = null;
    if (rawPart) {
      interactionEngine.registerTarget({
        id: PLAYER_VEHICLE_PART_TARGET,
        interactionId: rawPart.interactionId,
        x: playerPos.x,
        y: playerPos.y,
        z: playerPos.z,
        meta: rawPart,
      });
      const resolved = interactionEngine.findNearest(playerPos, getInteractionPlayerState());
      if (resolved?.targetId === PLAYER_VEHICLE_PART_TARGET) nextPart = rawPart;
    } else {
      interactionEngine.unregisterTarget(PLAYER_VEHICLE_PART_TARGET);
    }
    if (partTarget?.partId !== nextPart?.partId || partTarget?.isOpen !== nextPart?.isOpen) {
      partPromptInfo = describePartTarget(nextPart);
    }
    partTarget = nextPart;
    if (footPerf) { footPerf.interactionMs += performance.now() - now; footPerf.interactionRefreshes++; }
  }
  vehiclePrompt.show(stealPromptInfo || partPromptInfo);
}
function describeStealTarget(target) {
  if (!target) return null;
  const v = target.vehicle;
  return { model: v.ty?.model || v.model || v.streetData?.model || v.look?.type, recover: target.kind === 'abandoned' };
}
function cleanupAbandonedVehicles() {
  if (!abandonedVehicles.length) return;
  if (performance.now() < abandonedCleanupAt) return;
  const now = performance.now(); abandonedCleanupAt = now + 2000;
  camera.updateMatrixWorld(true);
  cleanupAbandonedVehicles.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  cleanupAbandonedVehicles.frustum.setFromProjectionMatrix(cleanupAbandonedVehicles.viewProjection);
  for (let i = abandonedVehicles.length - 1; i >= 0; i--) {
    const v = abandonedVehicles[i], dx = v.pose.x - car.x, dz = v.pose.z - car.z;
    cleanupAbandonedVehicles.sphere.center.set(v.pose.x, v.pose.y ?? groundY(v.pose.x, v.pose.z), v.pose.z);
    cleanupAbandonedVehicles.sphere.radius = Math.hypot(v.length, v.width) * 0.5 + 1;
    const visible = cleanupAbandonedVehicles.frustum.intersectsSphere(cleanupAbandonedVehicles.sphere);
    const far = dx * dx + dz * dz > 180 * 180, expired = now - (v.abandonedAt || now) > 180000;
    // Keep what remains in view. Age out distant offscreen clones, and apply a
    // soft cap to bound geometry retained by repeated vehicle swaps.
    if (visible || !far || (!expired && abandonedVehicles.length <= 12)) continue;
    vehicle.disposeParked(v); abandonedVehicles.splice(i, 1);
  }
}
cleanupAbandonedVehicles.viewProjection = new THREE.Matrix4();
cleanupAbandonedVehicles.frustum = new THREE.Frustum();
cleanupAbandonedVehicles.sphere = new THREE.Sphere(new THREE.Vector3(), 1);
function stealNearbyCar() {
  const expected = stealTarget;
  if (!expected) return false;
  const target = closestStealableVehicle(expected);
  if (!target || target.kind !== expected.kind || target.vehicle !== expected.vehicle) return false;
  const v = target.vehicle, street = target.kind === 'abandoned' ? null : target.kind === 'parked' ? parked.take(v) : target.kind === 'twoWheeler' ? parkedTwoWheelers.take(v) : traffic.takeVehicle(v);
  if (target.kind !== 'abandoned' && !street) return false;
  const trafficTwoWheeler = street?.twoWheeler ? {
    ...street.twoWheeler,
    appearance: street.appearance || street.twoWheeler.appearance,
    trafficId: street.trafficId || street.id,
    plateText: street.plateText || street.twoWheeler.plateText,
  } : null;
  const old = lastVehiclePose && vehicle.detachParked(lastVehiclePose);
  if (old) { old.abandonedAt = performance.now(); abandonedVehicles.push(old); }
  const pose = target.kind === 'abandoned' ? v.pose : target.kind === 'twoWheeler' ? street.pose : { x: street.x, z: street.z, y: street.y, deck: street.deck, th: street.rot };
  if (target.kind === 'abandoned') { vehicle.attachParked(v); abandonedVehicles.splice(abandonedVehicles.indexOf(v), 1); }
  else if (target.kind === 'twoWheeler' || trafficTwoWheeler) vehicle.takeTwoWheeler(trafficTwoWheeler || street);
  else vehicle.takeStreetVehicle(vehicleTypeForStreetModel(street.model), street);
  car.x = pose.x; car.z = pose.z; car.th = Number.isFinite(pose.th) ? pose.th : car.th;
  car.deck = Number.isFinite(pose.deck) ? pose.deck : 0;
  car.lift = Number.isFinite(pose.y) ? pose.y - groundY(car.x, car.z) : 0;
  lastVehiclePose = null;
  stealTarget = stealPromptInfo = null;
  partTarget = partPromptInfo = null;
  interactionEngine.unregisterTarget(PLAYER_VEHICLE_PART_TARGET);
  vehiclePrompt.show(null);
  setOnFoot(false);
  return true;
}
function interactNearbyVehiclePart() {
  if (!onFoot || game.state !== 'play' || game.garage) return false;
  const playerPos = getPlayerPartPos();
  const candidate = vehicle.getNearestPartPrompt?.(playerPos) ?? null;
  if (!candidate) {
    partTarget = partPromptInfo = null;
    interactionEngine.unregisterTarget(PLAYER_VEHICLE_PART_TARGET);
    vehiclePrompt.show(stealPromptInfo || null);
    return false;
  }
  interactionEngine.registerTarget({
    id: PLAYER_VEHICLE_PART_TARGET,
    interactionId: candidate.interactionId,
    x: playerPos.x,
    y: playerPos.y,
    z: playerPos.z,
    meta: candidate,
  });
  const res = interactionEngine.dispatch(PLAYER_VEHICLE_PART_TARGET, {
    playerPos,
    playerState: getInteractionPlayerState(),
  });
  if (!res.ok || !res.result) return false;
  partTarget = res.result;
  partPromptInfo = describePartTarget(partTarget);
  stealCheckAt = performance.now() + 120;
  vehiclePrompt.show(stealPromptInfo || partPromptInfo);
  return true;
}
function punchOnFoot() {
  const fx = Math.sin(car.th), fz = Math.cos(car.th);
  if (pedestrians.strikeNearest?.(car.x, car.z, fx, fz, 1.7)) return;
  const target = closestParkedCar(1.9); if (!target) return;
  const dx = car.x - target.x, dz = car.z - target.z, d = Math.hypot(dx, dz) || 1;
  parked.bump(target, dx / d, dz / d, 0.24, 1.7, 0, 0, 8, false);
}
function enterOwnCar() {
  if (!canEnterOwnVehicle()) return false;
  car.x = lastVehiclePose.x; car.z = lastVehiclePose.z; car.th = lastVehiclePose.th;
  car.deck = lastVehiclePose.deck || 0; car.lift = lastVehiclePose.y - groundY(car.x, car.z);
  setOnFoot(false);
  lastVehiclePose = null;
  return true;
}
input.on('interact', ({ phase }) => {
  if (phase !== 'press' || game.state !== 'play') return;
  if (!onFoot && !actionButton.disabled) setOnFoot(true);
  else if (onFoot) stealNearbyCar();
});
input.on('enterCar', ({ phase }) => { if (phase === 'press' && game.state === 'play' && onFoot) enterOwnCar(); });
input.on('vehiclePart', ({ phase }) => { if (phase === 'press' && game.state === 'play' && onFoot) interactNearbyVehiclePart(); });
input.on('punch', ({ phase }) => { if (phase === 'press' && game.state === 'play' && onFoot) punchOnFoot(); });
input.on('jump', ({ phase }) => { if (phase === 'press' && game.state === 'play' && onFoot) footJumpRequested = true; });
const actionButton = document.createElement('button');
actionButton.type = 'button'; actionButton.className = 'pd-act'; actionButton.textContent = 'E · SCINNI'; actionButton.hidden = true;
actionButton.setAttribute('aria-label', 'Scinni dalla macchina');
actionButton.addEventListener('click', () => { if (game.state !== 'play') return; if (onFoot) enterOwnCar(); else if (!actionButton.disabled) setOnFoot(true); });
zone('act').appendChild(actionButton);
const vehiclePrompt = createVehiclePrompt({
  parent: zone('act'),
  language: () => document.documentElement.lang,
  isTouch: () => document.documentElement.classList.contains('touch'),
  onUse: info => {
    if (game.state !== 'play' || !onFoot) return;
    if (info?.kind === 'vehicle-part') interactNearbyVehiclePart();
    else stealNearbyCar();
  },
});
const punchButton = document.createElement('button');
  punchButton.type = 'button'; punchButton.className = 'pd-act'; punchButton.textContent = T('F · FUTTI A LIGNATI', 'F · THROW HANDS'); punchButton.hidden = true;
  punchButton.setAttribute('aria-label', T('Futti a lignati', 'Throw hands'));
punchButton.addEventListener('click', () => { if (game.state === 'play' && onFoot) punchOnFoot(); });
zone('act').appendChild(punchButton);
const jumpButton = document.createElement('button');
jumpButton.type = 'button'; jumpButton.className = 'pd-act pd-jump'; jumpButton.textContent = T('SPACE · SALTA', 'SPACE · JUMP'); jumpButton.hidden = true;
jumpButton.setAttribute('aria-label', T('Salta', 'Jump'));
jumpButton.addEventListener('click', () => { if (game.state === 'play' && onFoot) footJumpRequested = true; });
zone('act').appendChild(jumpButton);
const wheelieHint = document.createElement('div');
wheelieHint.className = 'pd-wheelie-hint';
wheelieHint.setAttribute('role', 'status');
wheelieHint.setAttribute('aria-live', 'polite');
wheelieHint.hidden = true;
zone('act').appendChild(wheelieHint);
function walkPhysics(dt) {
  const look = Number(input.isPressed('wheelie')) - Number(!!keys.KeyZ);
  if (look) vehicle.turnFootView(look * PLAYER_CONTROLLER.camera.keyboardYawSensitivity * dt);
  const forward = input.getAxis('moveBackward', 'moveForward');
  const strafe = input.getAxis('moveLeft', 'moveRight');
  const viewAngle = filmCam || freeCam
    ? Math.atan2(car.x - camera.position.x, car.z - camera.position.z)
    : car.footViewHeading;
  const run = input.isPressed('sprint'), sprint = run && !!(keys.ControlLeft || keys.ControlRight);
  advanceFootMotion(car, forward, strafe, run, sprint, viewAngle, dt, footMotion);
  car.vx = footMotion.vx; car.vz = footMotion.vz;
  car.th += Math.atan2(Math.sin(footMotion.heading - car.th), Math.cos(footMotion.heading - car.th));
  const jumpDown = input.isPressed('jump');
  if ((footJumpRequested || (jumpDown && !footJumpHeld)) && footJump <= 0.02 && footFallVelocity === 0) footJumpV = 5.2;
  footJumpRequested = false;
  footJumpHeld = jumpDown;
  if (footJump > 0 || footJumpV > 0) {
    footJump = Math.max(0, footJump + footJumpV * dt);
    footJumpV -= 14 * dt;
    if (footJump === 0) footJumpV = 0;
  }
  const intendedSpeed = Math.hypot(car.vx, car.vz);
  const collisionStart = footPerf ? performance.now() : 0;
  const ox = car.x, oz = car.z;
  const oldFloor = groundY(ox, oz) + (car.deck || 0);
  // Substep pedestrian horizontal displacement so high sprint speeds / low FPS cannot tunnel thin walls or clip diagonal corners.
  const totalDx = car.vx * dt, totalDz = car.vz * dt;
  const stepDist = Math.hypot(totalDx, totalDz);
  const substeps = Math.max(1, Math.min(8, Math.ceil(stepDist / 0.16)));
  const subDx = totalDx / substeps, subDz = totalDz / substeps;
  let px = ox, pz = oz;
  for (let sub = 0; sub < substeps; sub++) {
    const startX = px, startZ = pz;
    let cx = px + subDx, cz = pz + subDz;
    const minX = Math.min(startX, cx) - FOOT_RADIUS - 0.05;
    const maxX = Math.max(startX, cx) + FOOT_RADIUS + 0.05;
    const minZ = Math.min(startZ, cz) - FOOT_RADIUS - 0.05;
    const maxZ = Math.max(startZ, cz) + FOOT_RADIUS + 0.05;
    // Continuous sweep check prevents thin-segment crossing in a single step
    let bestToi = 2, bestNx = 0, bestNz = 0;
    walls2d.query(minX, minZ, maxX, maxZ, s => {
      if (s.lv !== undefined && Math.abs(oldFloor - s.lv) > 2.6) return;
      if (sweepCircleSegment2D(startX, startZ, cx - startX, cz - startZ, FOOT_RADIUS, s, _walkScratch) && _walkScratch.toi > 0 && _walkScratch.toi < bestToi) {
        bestToi = _walkScratch.toi;
        bestNx = _walkScratch.nx;
        bestNz = _walkScratch.nz;
      }
    });
    if (bestToi <= 1) {
      const hitX = startX + (cx - startX) * Math.max(0, bestToi - 0.005);
      const hitZ = startZ + (cz - startZ) * Math.max(0, bestToi - 0.005);
      const remX = cx - hitX, remZ = cz - hitZ;
      const vn = remX * bestNx + remZ * bestNz;
      if (vn < 0) {
        cx = hitX + (remX - bestNx * vn);
        cz = hitZ + (remZ - bestNz * vn);
      }
    }
    // Two-pass discrete relaxation cleanly handles internal/concave corners without directional oscillation
    for (let iter = 0; iter < 2; iter++) {
      walls2d.query(cx - FOOT_RADIUS, cz - FOOT_RADIUS, cx + FOOT_RADIUS, cz + FOOT_RADIUS, s => {
        if (s.lv !== undefined && Math.abs(oldFloor - s.lv) > 2.6) return;
        if (resolveCircleSegment2D(cx, cz, FOOT_RADIUS, s, _walkScratch)) {
          cx += _walkScratch.nx * _walkScratch.pen;
          cz += _walkScratch.nz * _walkScratch.pen;
          hooks.onContact?.('foot-wall', cx, oldFloor, cz, _walkScratch.nx, _walkScratch.nz, _walkScratch.pen);
        }
      });
    }
    if (world?.insideSolidBuilding?.(cx, cz, oldFloor)) {
      break;
    }
    px = cx; pz = cz;
  }
  const terrainAtCandidate = groundY(px, pz);
  const candidateLevel = hooks.level?.(px, pz, oldFloor + PLAYER_CONTROLLER.movement.maxStepHeight);
  const candidateFloor = Number.isFinite(candidateLevel) ? candidateLevel : terrainAtCandidate + (car.deck || 0);
  const horizontalStep = Math.hypot(px - ox, pz - oz);
  const rise = candidateFloor - oldFloor;
  if (rise > PLAYER_CONTROLLER.movement.maxStepHeight ||
      (rise > 0.12 && horizontalStep > 0.02 && rise / horizontalStep > PLAYER_CONTROLLER.movement.maxSlope)) {
    px = ox; pz = oz;
  }
  let leavingLand = false;
  if (world?.manifest && !world.isLand(px, pz)) {
    const level = hooks.level?.(px, pz, oldFloor + 0.3);
    leavingLand = !Number.isFinite(level) || Math.abs(level - oldFloor) > 0.65;
  }
  const bounds = hooks.bounds || D.bounds;
  if (!leavingLand && px >= bounds[0] && px <= bounds[2] && pz >= bounds[1] && pz <= bounds[3]) { car.x = px; car.z = pz; }
  car.footY = oldFloor;
  footCollision = !!propsApi.collideFoot?.(car);
  if (lastVehiclePose && Math.abs(lastVehiclePose.y - car.footY) <= 2.6) footCollision = footBox(car, lastVehiclePose.x, lastVehiclePose.z, lastVehiclePose.th, lastVehiclePose.length, lastVehiclePose.width) || footCollision;
  for (const v of abandonedVehicles) if (!Number.isFinite(v.pose.y) || Math.abs(v.pose.y - car.footY) <= 2.6) footCollision = footBox(car, v.pose.x, v.pose.z, v.pose.th, v.length, v.width) || footCollision;
  footCollision = collideFootTraffic(car, traffic.vehicles, FOOT_RADIUS, false, traffic.vehicleY) || footCollision;
  if (footPerf) { footPerf.collisionMs += performance.now() - collisionStart; footPerf.collisionSteps++; }
  // Follow streamed bridge and tunnel levels; when leaving a deck, integrate
  // the drop instead of carrying the old deck offset across the whole city.
  const terrain = groundY(car.x, car.z);
  const level = hooks.level ? hooks.level(car.x, car.z, oldFloor + 0.3) : NaN;
  const destinationFloor = Number.isFinite(level) ? level : terrain;
  if (destinationFloor > oldFloor + PLAYER_CONTROLLER.movement.maxStepHeight) {
    car.x = ox; car.z = oz; footFallVelocity = 0;
  } else {
    let floor = destinationFloor;
    if (destinationFloor < oldFloor - 0.04) {
      footFallVelocity = Math.min(20, footFallVelocity + 18 * dt);
      floor = Math.max(destinationFloor, oldFloor - footFallVelocity * dt);
    } else footFallVelocity = 0;
    car.deck = floor - terrain;
    car.lift = car.deck + (raisedMask(car.x, car.z) ? CURB : 0);
  }
  car.vx = (car.x - ox) / dt; car.vz = (car.z - oz) / dt;
  // A depenetration is positional correction, not a burst of walking speed.
  const actualSpeed = Math.hypot(car.vx, car.vz), maxSpeed = intendedSpeed;
  if (actualSpeed > maxSpeed && actualSpeed > 0) { car.vx *= maxSpeed / actualSpeed; car.vz *= maxSpeed / actualSpeed; }
  car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
}
ramps.bindCar(car);   // the cones and the barrier boards of the work zones fly when the lapa hits them (src/ramps.js)
zone('gauges').append(document.querySelector('.nosbar'));   // the nitro bar: inside the gauges pill, along its bottom edge (src/ui.css)
const walletHud = createWalletHud({ garage: wallet });
const hitPops = createHitPop(camera);
createHitPay({ garage: wallet, onPay: amt => hitPops.pop(car.x + Math.sin(car.th) * 1.8 - Math.cos(car.th) * 1.2, groundY(car.x, car.z) + 1.3, car.z + Math.cos(car.th) * 1.8 + Math.sin(car.th) * 1.2, amt) });   // a little ahead of the nose and 1.2 m to the right, so it sits beside the path, not in it
world?.bind({ placeAt }); // world: lets ?at=x,z / world.teleport place the car once the destination has streamed in

// ---------- traffic and pedestrians (src/traffic.js, src/pedestrians.js) ----------
// update(dt, camera) runs every frame while playing or on the title flyover; collidePlayer(car) runs
// after each fixed physics step and may push the player (car.x/z/vx/vz) like a wall hit.
// shout(x, y, z, text?) pops a swearing balloon over whoever the lapa just hit (src/shouts.js).
const shouts = createShouts(camera);
// Modules without env access (props) can raise a balloon with a 'pd-shout' event.
addEventListener('pd-shout', e => { const d = e.detail || {}; shouts.shout(d.x, d.y, d.z, d.text, d.follow); });   // follow: a parked car in the air keeps its balloon (src/props.js)
let horn; // created once game settings exist (volume)
let clouds = null, weather = null, cloudTier = 'medium'; // src/clouds.js, made after the day/night cycle; applyLevel may run first and only leaves the tier here
const worldEnv = { scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D, shout: shouts.shout, world }; // world: the tile streamer, see docs/TILES.md for onTile
const stadium = createStadium({ ...worldEnv, vehicle });
const traffic = createTraffic({ ...worldEnv, abandonedVehicles, getLastVehiclePose: () => lastVehiclePose });
const pedestrians = createPedestrians({ ...worldEnv, traffic, props: propsApi });   // props: the sunbeds and umbrellas, which the sunbathers keep off
const carretto = createCarrettoProp({ ...worldEnv, proj }); carretto.bindPedestrians(pedestrians);
const markets = createMarkets({ ...worldEnv, proj, props: propsApi }); markets.bindPedestrians(pedestrians);
// Potholes, patches and tyre marks on the asphalt; collidePlayer jolts the lapa over holes.
const roadwear = createRoadWear({ ...worldEnv, vehicle });
const mapMarkers = []; // { x, z, color, size } drawn on the minimap
const mapRoute = []; // [x, z] points of the current route, drawn as a line on the minimap

// ---------- minimap (src/minimap.js) ----------
const followRoute = []; // the way to the player we follow (src/online/online.js), blue on the minimap
const minimap = createMinimap({ canvas: document.getElementById('mini'), car, world, DRIVABLE, mapMarkers, mapRoute, followRoute });
let groundGuide = null;   // marks on the road along the route to the next objective (src/ground-guide.js): a mission's way (pink) or a player we follow (blue)
{ const q = new URLSearchParams(location.search), gg = q.get('gg'), to = (q.get('ggto') || '').split(',').map(Number);   // ?gg=1..4: another design; ?ggto=x,z: a test route from the car to there
  if (gg !== '0') Promise.all([import('./ground-guide.js'), import('./route-guide.js')]).then(([m, rg]) => {
    const testRoute = [], tg = rg.createGuide({ car, mapRoute: testRoute, graph: () => traffic.graph });
    let asked = !(to.length === 2 && to.every(Number.isFinite));
    groundGuide = m.createGroundGuide({ scene, car, groundY, heightAt: (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0), routes: [[testRoute, '#ff8ac0'], [mapRoute, '#ff8ac0'], [followRoute, '#5fe3ff']], design: +gg || 4 });
    const upd = groundGuide.update; groundGuide.update = dt => { if (!asked && game.state === 'play') { asked = true; tg.to(to[0], to[1]); } if (testRoute.length) tg.update(dt); upd(dt); };
    if (window.game) { window.game.gg = groundGuide; window.game.ggTo = (x, z) => { asked = true; tg.to(x, z); }; window.game.ggPath = pts => { asked = true; tg.path(pts, { fixed: true }); }; }
  }); }

// ---------- HUD ----------
const elStreet = document.getElementById('street'), elLand = document.getElementById('landmark'), elSpeed = document.getElementById('speed');
let hudTimer = 0, hudSpd = -1, hudUnit = '', hudStreet = '', hudLand = '', hudGone = 0;
function updateHud(dt) {
  cleanupAbandonedVehicles();
  updateFootButton();
  const v = Math.abs(car.vf || 0) * 3.6, mph = game.settings.units === 'mph', n = Math.round(mph ? v * 0.6214 : v), u = mph ? 'mph' : 'km/h';
  // [perf pass] text only when it changes: a DOM write every frame, even of the same string, restyles the page (about 0.4 ms a frame at 4x CPU)
  if (n !== hudSpd) { hudSpd = n; elSpeed.firstChild.nodeValue = n; }
  if (u !== hudUnit) { hudUnit = u; elSpeed.lastChild.textContent = u; }
  if ((hudTimer -= dt) > 0) return;
  hudTimer = 0.25;
  let best = null, bd = Infinity;
  streets.query(car.x - 30, car.z - 30, car.x + 30, car.z + 30, s => {
    const [qx, qz] = closestOnSeg(car.x, car.z, s), d = Math.hypot(car.x - qx, car.z - qz) - s[5] / 2;
    if (d < bd) { bd = d; best = s[4]; }
  });
  // a street that is gone for a moment (a junction, a gap in the data) keeps its name for a second, so the card does not jump on and off the row
  const found = best && bd < 8 ? best : '';
  hudGone = found ? 0 : hudGone + 1;
  { const t = found || (hudGone < 4 ? hudStreet : ''); if (t !== hudStreet) { hudStreet = t; elStreet.textContent = t; } }
  let lm = null, ld = Infinity;
  for (const l of D.labels) { const d = Math.hypot(l.x - car.x, l.z - car.z) / l.r; if (d < 1 && d < ld) { ld = d; lm = l.n; } }
  { const t = lm || ''; if (t !== hudLand) { hudLand = t; elLand.textContent = t; } }
}

// ---------- loop ----------
// Touch controls, landscape prompt and HUD layout for phones write into the same keys map.
const mobile = setupMobile({ keys, input, camState, renderer, camera });
placeAt(0, 0);
{ // ?spot=2&cam=1&turn=135 starts at a teleport spot, camera mode and heading offset in degrees
  const q = new URLSearchParams(location.search), spot = +q.get('spot'), turn = +q.get('turn');
  if (spot >= 1 && spot <= SPOTS.length) { // far spots wait for their tiles before the lapa looks for a road
    const [x, z] = proj(SPOTS[spot - 1][1], SPOTS[spot - 1][2]);
    placeAt(x, z); world?.teleport(x, z, () => { placeAt(x, z); if (turn) car.th += turn * Math.PI / 180; });
  }
  if (turn) car.th += turn * Math.PI / 180;
  if (q.has('cam')) camState.mode = +q.get('cam');
  // ?campos=x,y,z&look=x,y,z pins a free camera (for screenshots); proj() gives x,z from lat/lon.
  if (q.has('campos')) {
    const [p, l] = ['campos', 'look'].map(k => (q.get(k) || '0,0,0').split(',').map(Number));
    const aerial = q.has('aerial'); // ?aerial: no haze and a far clip plane, for whole-map overview shots
    freeCam = () => {
      camera.position.set(...p); camera.lookAt(...l);
      if (aerial) { if (camera.far < 90000) { camera.far = 90000; camera.updateProjectionMatrix(); } if (scene.fog) scene.fog.density = 0.000004; }
    };
    if (!q.has('hud')) document.querySelectorAll('.hud').forEach(e => e.style.display = 'none');
  }
  // ?clean: the picture only, no HUD, menu, minimap or toasts (the share images, assets/ui/make-cover.sh)
  if (q.has('clean')) { const st = document.createElement('style'); st.textContent = 'body > :not(#view) { visibility: hidden !important; }'; document.head.appendChild(st); }
}
const signageParams = new URLSearchParams(location.search);
const signage = createSignageEngine({ scene, world, car, groundY, raisedMask, curb: CURB,
  preview: signageParams.has('signagePreview'), showStats: signageParams.has('signageStats'),
  vertical: signageParams.get('signageVertical') !== 'off', bays: signageParams.get('signageBays') !== 'off',
  controls: signageParams.get('signageControls') !== 'off' });
if (location.search.includes('debug')) window.game = { ramps, perf, world, car, keys, physics, renderer, scene, camera, placeAt, proj, updateCamera, groundY, walls2d, markets, shout: shouts.shout, props: propsApi, signage, hooks, pedestrians, vehicle, get pedestrianState() { const target = stealTarget?.vehicle; let color = target?.col?.getHex?.() ?? null; if (stealTarget?.kind === 'parked' && target.im?.instanceColor) { const c = new THREE.Color(); target.im.getColorAt(target.i, c); color = c.getHex(); } return { onFoot, current: lastVehiclePose && { ...lastVehiclePose }, target: stealTarget?.kind || null, targetInfo: target ? { id: target.id ?? null, model: target.ty?.model || target.model || target.streetData?.model || target.look?.type, color } : null, abandoned: abandonedVehicles.map(v => ({ id: v.id, pose: { ...v.pose }, length: v.length, width: v.width, model: v.streetData?.model || v.look?.type })) }; }, set filmCam(f) { filmCam = typeof f === 'function' ? f : null; } };   // props, hooks: tools/route-check reads the solid props and the bridge levels
// ---------- game state and settings (title screen, menus and options live in src/ui.js) ----------
if (window.game) window.game.mapRoute = mapRoute;
// state: 'title' (menus over a flyover, no driving), 'play', 'pause'. ui.js may set game.titleCam
// to a function (camera, seconds) that moves the camera while not playing.
const game = {
  state: 'title', titleCam: null, noRender: false, garage: null, // garage: set while the Garage is open (src/garage-scene.js): its own scene, the city is neither simulated nor drawn
  time: { hour: 16.5, isNight: false, night: 0, dusk: 0 }, // [day/night] filled in by src/daynight.js every frame; modules may also listen for 'pd-time'
  settings: { quality: 'high', drawDistance: 1, volume: 0.8, units: 'kmh', camera: 0, ...{} },
  start() { this.state = 'play'; camState.mode = this.settings.camera; camState.init = false; showKeyHint(); },
  pause() { if (this.state === 'play') this.state = 'pause'; },
  resume() { if (this.state === 'pause') { this.state = 'play'; last = performance.now(); } },
};
// One place where options touch the renderer; ui.js calls it after changing game.settings.
// One look for everyone: every device gets the full graphics, the same on a phone and a desktop (the owner's decision, 4 Nov), and the work goes into making that run well.
// ?gfx=auto|low|medium|high is left for the tests and the benchmarks, players have no choice to make.
function applySettings() {
  const st = game.settings, q = params.get('gfx') || 'high';
  if (q === 'auto') perf.configure({ auto: true, ceil: Math.min(devicePixelRatio, 2) });
  else {
    const hi = [2, 1024];   // half the shadow map on every device (a quarter of the texels, about 45 MB less GPU memory); ?sh=2048 brings it back for comparing
    const tier = { low: [1, 0], medium: [1.5, 1024], high: hi }[q] || hi;
    // ?pr= ?sh= ?crowd= ?road= ?aa=0: one thing at a time, to find on a real phone what costs the frames
    perf.configure({ auto: false, ratio: Math.min(devicePixelRatio, +params.get('pr') || tier[0]) });
    applyLevel({ dd: 1, sh: params.has('sh') ? +params.get('sh') : tier[1], crowd: params.get('crowd') || q, road: params.get('road') || q });
  }
  vehicle.setVolume?.(st.volume);
  traffic.setVolume?.(st.volume);
}
// L: { dd: draw distance factor, sh: shadow map size (0 = off), crowd: 'low'|'medium'|'high' for pedestrians and traffic, road: roadwear tier }. Only what changed costs anything:
// a new shadow size reallocates the map, shadows on or off recompiles every program (perf.js does that during a screen transition when it can).
function applyLevel(L) {
  scene.fog.density = 0.00014 / L.dd;
  if (camera.far !== 40000 * L.dd) { camera.far = 40000 * L.dd; camera.updateProjectionMatrix(); }
  const on = L.sh > 0;
  if (on && sun.shadow.mapSize.x !== L.sh) { sun.shadow.mapSize.set(L.sh, L.sh); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  if (renderer.shadowMap.enabled !== on) { renderer.shadowMap.enabled = on; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  pedestrians.setQuality?.(L.crowd);
  traffic.setQuality?.(L.crowd);
  roadwear.setQuality?.(L.road || 'medium');
  cloudTier = L.crowd; clouds?.setQuality(L.crowd); weather?.setQuality(L.crowd);   // Low draws about half the puffs and half the rain
}
// First drive on a keyboard: say once where the controls are, then get out of the way.
function showKeyHint() {
  if (QUALITY.mobile || document.getElementById('keyhint')) return;
  try { if (localStorage.getItem('palermoDrive.keyhint')) return; localStorage.setItem('palermoDrive.keyhint', '1'); } catch (e) { /* private mode: show it anyway */ }
  const el = document.createElement('div');
  el.id = 'keyhint';
  el.textContent = T('Premi ? per i comandi', 'Press ? for controls');
  zone('act').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 700); }, 4500);
}
const params = new URLSearchParams(location.search);
if (params.has('footdebug') || params.has('colldebug')) import('./foot-debug.js').then(m => { footDebug = m.createFootDebug({ scene, groundY, props: propsApi, camera, walls2d, world, hooks }); }).catch(e => console.warn('[footdebug]', e));
if (params.has('bench')) try { performance.setResourceTimingBufferSize(4000); } catch (e) { /* the default of 250 files then */ }   // the bench reads the browser's record of every file to say what the loading was spent on
horn = createHorn({ keys, input, car, getVolume: () => game.settings.volume ?? 0.8 });
// Game audio starts inside the user's tap: the shell dispatches 'pd-gesture' on the title tap, Drive and Resume (src/ui.js gesture(), which also calls vehicle.unlockAudio; the radio listens to the event too),
// and the horn's own context is made here as well, so that the first honk does not create it outside a gesture.
addEventListener('pd-gesture', () => { vehicle.unlockAudio?.(); horn.unlock(); });
for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(ev, () => horn.unlock(), { passive: true });
// Screenshot/debug links skip the title screen.
if (['spot', 'campos', 'debug', 'play', 'bench'].some(k => params.has(k))) game.state = 'play';
// ---------- game modes and multiplayer (src/missions.js, src/online/online.js) ----------
// Both get the world, the player and the shell state. update(dt) runs every frame (missions only while
// playing); they draw their own DOM and push minimap markers into mapMarkers.
const missions = createMissions({ ...worldEnv, game, vehicle, pedestrians, traffic, mapMarkers, mapRoute, placeAt, proj });
// Multiplayer goes through one relay (src/online/online.js, docs/ONLINE.md), and nothing connects until the player says yes on its name card. ?p2p=off leaves it out: the game then has no multiplayer UI at all.
const net = (typeof __PD_ONLINE__ === 'undefined' || __PD_ONLINE__) && params.get('p2p') !== 'off' ? (await import('./online/online.js')).createOnline({ ...worldEnv, game, vehicle, mapMarkers, getDrunk: () => drunk, missions, traffic, followRoute }) : {};
const playlog = createPlayLog({ game, car, renderer, perf, getName: () => net.statsName?.() || '', getPlayers: () => net.players?.().length || 0, getMissionId: () => missions.state?.ev?.slot?.id, getShadow: () => renderer.shadowMap.enabled ? sun.shadow.mapSize.x : 0, getGfx: () => params.get('gfx') || 'high' });
const suca = createSuca({ scene, D, skip: ctx.skip, drivable: DRIVABLE, mapMarkers, world, getVolume: () => game.settings.volume ?? 0.8 });
if (window.game) window.game.suca = suca;
let radio = null;   // (made below, after the UI)
const tapes = createTapes({ scene, car, groundY, proj, mapMarkers, getRadio: () => radio, getVolume: () => game.settings.volume ?? 0.8, QUARTIERI });
if (window.game) window.game.tapes = tapes;
const drunk = createDrunk({ game, car, camera, missions });
if (window.game) window.game.drunk = drunk;
if (window.game) window.game.traffic = traffic;
traffic.bindClock(game.time);   // the knife-grinders work from 07:30 to 20:00 (src/arrotini.js)
// With the streamed world, a far start spot has to load before the lapa can find a road there. Returns a Promise that resolves once the start
// tile is at full detail and the lapa stands on its road (or after 12 s, so a shell transition never stays covered for ever).
const placeStart = (x, z) => new Promise(done => {
  try { placeAt(x, z); } catch (e) { /* no road yet */ }
  if (!world) return done();
  const t = setTimeout(done, 12000);
  world.teleport(x, z, () => { placeAt(x, z); clearTimeout(t); done(); });
});
const cloud = createCloudSave(); cloud.start();
setupUI({ cloud, game, input, applySettings, missions, suca, tapes, mapMarkers, getRadio: () => radio, world, net, camera, renderer, scene, vehicle, placeAt: placeStart, SPOTS, QUARTIERI, proj, groundY, D });
setupGamepad({ game, car, input, turnFootView: (yaw, pitch) => vehicle.turnFootView(
  yaw * PLAYER_CONTROLLER.camera.gamepadYawSensitivity / 2.7,
  pitch * PLAYER_CONTROLLER.camera.gamepadPitchSensitivity / 1.5,
) });
let footLookDrag = null;
const canLookOnFoot = () => game.state === 'play' && !game.garage && car.onFoot && !freeCam && !filmCam;
canvas.addEventListener('pointerdown', e => {
  if (!canLookOnFoot() || footLookDrag || (e.button !== 0 && e.button !== 2)) return;
  if (e.pointerType === 'mouse' && e.button === 0 && document.pointerLockElement !== canvas && canvas.requestPointerLock) {
    try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* pointer lock is optional */ }
    return;
  }
  footLookDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  if (!canLookOnFoot()) { document.exitPointerLock?.(); return; }
  vehicle.turnFootView(e.movementX * PLAYER_CONTROLLER.camera.mouseSensitivity,
    -e.movementY * PLAYER_CONTROLLER.camera.pitchSensitivity);
});
canvas.addEventListener('pointermove', e => {
  if (!footLookDrag || footLookDrag.id !== e.pointerId || !canLookOnFoot()) return;
  vehicle.turnFootView((e.clientX - footLookDrag.x) * PLAYER_CONTROLLER.camera.mouseSensitivity,
    -(e.clientY - footLookDrag.y) * PLAYER_CONTROLLER.camera.pitchSensitivity);
  footLookDrag.x = e.clientX;
  footLookDrag.y = e.clientY;
});
canvas.addEventListener('wheel', e => {
  if (!canLookOnFoot()) return;
  const { camera: cfg } = PLAYER_CONTROLLER;
  car.footCameraDistance = Math.max(cfg.minDistance, Math.min(cfg.maxDistance,
    (car.footCameraDistance || cfg.distance) + Math.sign(e.deltaY) * cfg.wheelZoomStep));
  e.preventDefault();
}, { passive: false });
addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) footLookDrag = null; });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, e => { if (footLookDrag?.id === e.pointerId) footLookDrag = null; });
}
canvas.addEventListener('contextmenu', e => { if (canLookOnFoot()) e.preventDefault(); });
radio = createRadio({ game }); // car radio (src/radio.js): starts on the first tap/key; its controls live in the side menu
setSfxSource(() => radio);
const ambience = createAmbience({ camera, car, game, traffic, groundY, getWorld: () => world });
const cityAudio = createCityAudio({ scene, camera, car, game, traffic, getRadio: () => radio, mapMarkers, groundY });   // on the radio's AudioContext, so also from the first tap
if (window.game) { window.game.cityAudio = cityAudio; window.game.ambience = ambience; import('./sfx.js').then(m => { window.game.sfx = m; }); }
watchVersion(game, { busy: () => missions?.busy?.(), keys });   // a new version: a wall over the game, after the mission in progress (src/version.js)
const coords = createCoords({ game, car, camera, groundY, perf, minimap });
applySettings();
// [day/night] after setupUI so the saved start time and cycle speed are known. SUN_DIR becomes the live light direction (sun, then moon).
weather = createWeather({ scene, renderer, camera, game }); weather.setQuality(cloudTier);
if (window.game) window.game.weather = weather;
const dayNight = createDayNight({ scene, renderer, sun, sky, hemi, camera, game, SUN_DIR, car, vehicle, world, weather });   // world: the streamed tiles' roads for the night light field
if (window.game) window.game.dayNight = dayNight;
clouds = createClouds({ scene, renderer, camera, sky, sun, hemi, game, SUN_DIR }); clouds.setQuality(cloudTier);   // after the day/night cycle: they read its sun, sky light and fog
if (window.game) window.game.clouds = clouds;
renderer.setOpaqueSort(cutoutsLast);   // solid draws, then cut-outs, then (as ever) the transparent ones; ?order=off for three's own order (src/engine-lean.js)
const lean = params.get('engine') !== 'off' ? createLeanEngine({ renderer, scene, camera, sun, world, parts: (params.get('lean') || 'occ,shadow,walk').split(',') }) : null; if (lean && window.game) window.game.lean = lean;   // ?engine=off draws as three.js does on its own (for comparing)
renderer.compile(scene, camera); // [perf pass] issue every program link up front so the driver compiles them in parallel instead of one by one on first use
// and the ones that arrive later (a tile's bridge or fence, a mission's beams, the shadow pass's depth programs, the drink shader) are linked when they join the scene, not at their first draw; ?warm=off for comparing
if (params.get('warm') !== 'off') { const warm = createWarm({ renderer, scene, camera, prewash: dayNight.prewash }); warm.warmDepth(); warm.warmLate(); hooks.prep = warm.prepare; hooks.initTex = t => renderer.initTexture(t);   /* initTex: a texture sent to the GPU now, not at its first draw (src/pubs.js) */ drunk.warm(renderer); if (window.game) window.game.warm = warm; }
// ?bench: the device measures itself and shows the numbers (docs/PERF.md). A file of its own that only this link fetches: without the parameter nothing of it loads or runs.
if (params.has('bench')) import('./diagnostics/bench.js').then(m => m.runBench({ game, renderer, scene, camera, vehicle, world, lean, cutoutsLast, canvasStats, roadVerts, CHUNKS0: SHADE && CHUNKS0, sys: { traffic, pedestrians, world, dayNight, clouds, weather, minimap, sea, cityAudio, missions, roadwear, markets, shouts, net, drunk, suca, stadium, carretto, coords, playlog, horn, vehicle, props: propsApi } }));
// ?rec: the stutter recorder (docs/PERF.md). Also a file of its own that only this link fetches. `rec` stays null without the parameter: the loop below then does what it always did.
let rec = null;
if (params.has('rec')) import('./diagnostics/rec.js').then(m => { rec = m.startRec({ game, renderer, camera, vehicle, world, perf, T, district: (x, z) => townAt(x, z) || areaAt(x, z) || 'Palermo', sys: { traffic, pedestrians, world, dayNight, clouds, minimap, sea, cityAudio, missions, roadwear, markets, shouts, net, drunk, suca, stadium, carretto, coords, playlog, horn, vehicle, props: propsApi } }); });
// The loading screen waits for the painted 2D start map or everything the first 3D view can see (world.visiblePending() is 0 for two frames).
// The flyover clock holds at 0 meanwhile (a moving camera
// would bring new tiles into view), and world.hurry lets the streamer use most of each frame while the screen is covered. The wait is
// capped so a slow phone still gets in.
let titleT0 = -1;
// While the loading screen covers the canvas a drawn frame shows nobody anything, and drawing took a fifth of the load on a slow CPU: one frame in every LOAD_DRAW_MS is drawn (the draw is still what uploads
// textures and buffers and links programs, so it is not stopped; a longer gap made the load slower), the rest of each frame goes to the streamer, and the props builders, which take their turn in a draw, get it in every frame (drawing
// every frame instead built them no sooner). ?loaddraw=0 draws every frame, as before.
const LOAD_DRAW_MS = params.has('loaddraw') ? +params.get('loaddraw') : 250; let loadingUp = true, loadDrawn = -1e9;
if (world) world.hurry = 2;   // 2: the long build budget of the first loading screen (src/world.js cfg.loadMs)
(function waitForCity(t0 = performance.now(), calm = 0) {
  const ready = game.noRender ? game.isStartMapPainted() : !world || world.visiblePending() === 0;
  calm = ready ? calm + 1 : 0;
  if (calm < 2 && performance.now() - t0 < 25000) return requestAnimationFrame(() => waitForCity(t0, calm));
  if (world) world.hurry = false;
  const el = document.getElementById('loading');
  loadingUp = false;
  titleT0 = performance.now(); el.classList.add('out'); setTimeout(() => el.remove(), 500);
  prewarmAudio(1);   // one spare audio context: the first one the page makes opens the audio device (100 to 200 ms, the rest are about 1 ms), so it is made here and not in the first tap (src/audio-recover.js). Not before the lift: that would hold the first screen back
  if (params.get('warm') !== 'off') { game.warm?.setAsync?.(true); vehicle.prewarmCockpit?.(renderer); }
})();
let last = performance.now(), acc = 0, rotHeld = false;
const STEP = 1 / 120;
// What is drawn is the lapa between its last two physics steps, not at the last one: on a display that shows 120 frames a second the steps a frame gets come out 0, 1 or 2 by the hair the refresh
// clock is off, so the lapa would stand still for a frame and jump the next, and the chase camera, which looks at it from behind, would pitch up and down by the jump. The physics is untouched; only
// updateVisual and updateCamera see the blend (drawBlend(true) ... drawBlend(false)), and the true state goes back at once, so everything else (net, sea, missions, the sun) reads the steps as they were.
// ?lerp=off draws the last step as before.
const LERP = new URLSearchParams(location.search).get('lerp') !== 'off';
const BLEND = ['x', 'z', 'th', 'hop', 'lift', 'pitch', 'roll', 'lean', 'steer'], prevPose = {}, curPose = {}, mixed = {};
let blended = false;
const savePose = () => { for (const k of BLEND) prevPose[k] = car[k]; };
function drawBlend(on) {
  if (on) {
    const a = acc / STEP;
    if (!LERP || game.state !== 'play' || !(a > 0) || prevPose.x === undefined || car.flying || Math.abs(car.x - prevPose.x) > 3 || Math.abs(car.z - prevPose.z) > 3) return;
    const dth = Math.atan2(Math.sin(car.th - prevPose.th), Math.cos(car.th - prevPose.th));
    if (Math.abs(dth) > 1) return;
    const f = a > 1 ? 1 : a;
    for (const k of BLEND) { curPose[k] = car[k]; car[k] = k === 'th' ? car.th - dth * (1 - f) : prevPose[k] + (car[k] - prevPose[k]) * f; mixed[k] = car[k]; }
    blended = true;
  } else if (blended) {
    blended = false;
    for (const k of BLEND) car[k] = curPose[k] + (car[k] - mixed[k]);   // (what the drawing changed in the pose, a knock on the pitch, stays)
  }
}
// A lost GL context (phones can do this in the background): the tiles under the car are built again, and the car waits for its ground and walls (under 15 s).
canvas.addEventListener('webglcontextrestored', () => {
  if (!world) return;
  const held = game.state === 'play'; if (held) game.pause();
  world.hurry = true; world.contextRestored();
  (function wait(t0 = performance.now(), calm = 0, n = 0) {
    calm = ++n > 20 && world.visiblePending() === 0 ? calm + 1 : 0;   // (the first frames still see the old tiles)
    if (calm < 3 && performance.now() - t0 < 15000) return requestAnimationFrame(() => wait(t0, calm, n));
    world.hurry = false; if (held && game.state === 'pause') game.resume();
  })();
});
watchGlContext(canvas);   // a context that stays lost: say so and offer a reload (src/glcontext.js)
renderer.setAnimationLoop(now => {
  if (rec) rec.begin(now);
  const skip = perf.frame(now); // [perf pass] true: the 30 fps cap skips this refresh
  if (!skip) frame(now);
  if (rec) rec.end(skip);
});
function frame(now) {
  if (!canLookOnFoot() && document.pointerLockElement === canvas) document.exitPointerLock?.();
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); const away = now - last; last = now; // never negative (headless virtual time)
  input.tick(dt * 1000);
  if (game.state === 'play' && now >= twoWheelerRefreshAt) {
    twoWheelerRefreshAt = now + 500;
    parkedTwoWheelers.update(car.x, car.z);
  }
  if (game.garage) { // the Garage: draw its scene and nothing else, so the street is exactly as it was when we come back (the flyover clock is held too)
    if (titleT0 >= 0) titleT0 += Math.max(0, away);
    acc = 0; game.garage.frame(dt, now / 1000);
    clouds.noShadows?.();   // the vehicles' materials carry the clouds' shadows, and the Garage stands at the city's origin
    renderer.render(game.garage.scene, game.garage.camera);
    return;
  }
  // the "turn your phone" prompt covers the screen in portrait: the game waits behind it (paused, with no menu opened) and goes on when the phone is turned
  if (mobile.rotatePrompt()) { if (game.state === 'play') { game.pause(); rotHeld = true; } } else if (rotHeld) { rotHeld = false; game.resume(); }
  if (game.noRender && game.state === 'title' && titleT0 >= 0) titleT0 += Math.max(0, away);
  if (game.state === 'play') {
    for (acc += dt; acc >= STEP; acc -= STEP) {
      savePose();
      // The props solver assumes the player is the full size and mass of a car.
      // Applying it to the pedestrian pushes the actor back from parked props
      // every fixed step, which can cancel the small walking displacement.
      // Foot movement already has its own wall and map-boundary collision in
      // walkPhysics; keep the vehicle-only props response out of this branch.
      if (onFoot) walkPhysics(STEP);
      else physics(STEP);
      const high = car.agl > 3, wet = car.wet > 0.5;   // up in the air the street cannot touch the lapa (src/vehicle-air.js); on the water there are no potholes or sand
      if (!onFoot) {
        if (!high) { traffic.collidePlayer?.(car); pedestrians.collidePlayer?.(car); net.collidePlayer?.(car); }
        if (!high && !wet) roadwear.collidePlayer?.(car, STEP);
        if (!high) {
          propsApi.collidePlayer?.(car, STEP);
          collideDrivenWithAbandoned();
        }
        if (!high && !wet) world?.drivePlayer(car, STEP); /* world: off-road grip and bumps */
      }
    }
  } else acc = 0;
  if (game.state !== 'pause') { traffic.update?.(dt, camera); pedestrians.update?.(dt, camera); }
  cityAudio.update(dt, game.state === 'pause'); ambience.update(dt);
  if (game.state === 'play') missions.update?.(dt);
  drunk.update(dt);
  if (game.state === 'play') { suca.update(dt, car); tapes.update(dt, car); }
  if (game.state === 'play') { stadium.update(dt); carretto.update(dt); ramps.update(dt); markets.update(dt); }
  coords.update();
  roadwear.update?.(dt);
  net.update?.(dt);
  playlog.update(dt);
  shouts.update(game.state === 'pause' ? 0 : dt);
  hitPops.update(game.state === 'pause' ? 0 : dt);
  horn.update(dt, game.state === 'play');
  // sea.update animates the water; checkPlayer ends the run when the lapa drives into the sea.
  sea.update?.(dt, camera);
  if (!onFoot && car.wet > 0.05 && game.state === 'play') sea.wake?.(car, dt);   // a lapa on floats: foam and spray (src/sea.js)
  // world: the baked coastline only covers the centro, so outside it the manifest's land polygon decides what is dry
  if (!onFoot && game.state === 'play' && !(world && world.isLand(car.x, car.z))) sea.checkPlayer?.({ car, game, vehicle, placeAt, shout: shouts.shout });

  dayNight.update(dt); // advances the clock (play only) and relights everything; rewrites SUN_DIR
  drawBlend(true);
  const carPos = vehicle.updateVisual(dt);
  if (onFoot) {
    const floorY = groundY(car.x, car.z) + (car.deck || 0) + (raisedMask(car.x, car.z) ? CURB : 0);
    const speed = Math.hypot(car.vx, car.vz), moving = speed > 0.12;
    const animationTarget = speed < PLAYER_CONTROLLER.movement.runSpeed ? PLAYER_CONTROLLER.animation.walkRate
      : speed < PLAYER_CONTROLLER.movement.sprintSpeed ? PLAYER_CONTROLLER.animation.runRate : PLAYER_CONTROLLER.animation.sprintRate;
    pedestrian.rate += (animationTarget - pedestrian.rate) * (1 - Math.exp(-PLAYER_CONTROLLER.animation.transitionRate * dt));
    pedestrian.t += dt * (moving ? pedestrian.rate : 0);
    pedestrian.sprite.position.set(car.x, floorY + footJump, car.z);
    pedestrian.shadow.position.set(car.x, floorY + 0.025, car.z);
    const a = Math.atan2(camera.position.x - car.x, camera.position.z - car.z), rel = Math.atan2(Math.sin(a - car.th), Math.cos(a - car.th));
    let dir = 1, flip = false;
    if (Math.abs(rel) < Math.PI / 4) dir = 0;
    else if (Math.abs(rel) > Math.PI * 3 / 4) dir = 2;
    else { dir = 1; flip = rel > 0; }
    const phase = Math.floor(pedestrian.t * 4) % 4, cell = moving ? 3 + phase * 3 + dir : dir;
    if (cell !== pedestrian.cell || flip !== pedestrian.flip) {
      const u0 = cell / 15, u1 = (cell + 1) / 15, l = flip ? u1 : u0, r = flip ? u0 : u1;
      pedestrian.uv.setXY(0, l, 1); pedestrian.uv.setXY(1, r, 1); pedestrian.uv.setXY(2, l, 0); pedestrian.uv.setXY(3, r, 0); pedestrian.uv.needsUpdate = true;
      pedestrian.cell = cell; pedestrian.flip = flip;
    }
    pedestrian.sprite.rotation.y = a;
  }
  if (footDebug) footDebug.update({ actor: car, onFoot, traffic: traffic.vehicles, abandoned: abandonedVehicles, current: onFoot ? lastVehiclePose : { x: car.x, z: car.z, th: car.th, ...vehicle.getDimensions() }, selected: stealTarget, interactionRadius: INTERACTION_REACH, collision: footCollision });
  const sunY = car.flying ? Math.min(carPos.y, groundY(car.x, car.z) + 25) : carPos.y;   // up in the air the shadows stay on the city below (the shadow box is 320 m wide)
  sun.position.set(carPos.x, sunY, carPos.z).addScaledVector(SUN_DIR, 300);
  sun.target.position.set(carPos.x, sunY, carPos.z);

  if (freeCam) { vehicle.hideCockpit(); freeCam(); }
  else if (filmCam && game.state === 'play') { vehicle.hideCockpit(); filmCam(camera, car, dt); }
  else if ((game.state === 'title' || game.state === 'pause') && game.titleCam) { vehicle.hideCockpit(); if (camera.near !== 1.5) { camera.near = 1.5; camera.updateProjectionMatrix(); } game.titleCam(camera, titleT0 < 0 ? 0 : (now - titleT0) / 1000); }   // flyover on the title, the garage turntable from the side menu; high above the roofs, so a far near plane and a sharp depth buffer
  else updateCamera(game.state === 'pause' ? 0 : dt);   // paused, the lapa stands still but keeps its speed: with time going on the camera's buzz (it grows with speed) shook the whole picture
  drawBlend(false);
  if (world) world.overview = game.state === 'title';
  pedestrians.draw(camera); // the crowd's instances, for where the camera is now
  traffic.draw?.(camera, SUN_DIR, (!game.noRender && vehicle.needsMirrorFrame(now)) || drunk.level > 0.001 || drunk.post); // keep rear traffic on frames that refresh the mirrors
  world?.update(dt, camera); // stream tiles around the camera
  clouds.update(dt); // after dayNight.update (it reads the lights and may thicken the fog inside a cloud) and once the camera is placed (the puffs face it and are sorted from it)
  updateHud(dt);
  minimap.draw(dt);
  groundGuide?.update(dt);
  if (loadingUp && LOAD_DRAW_MS > 0) { const tn = performance.now(); if (tn - loadDrawn < LOAD_DRAW_MS) { propsApi.pump?.(camera); return; } loadDrawn = tn; }
  if (!game.noRender) {
    vehicle.drawCockpitDisplays(renderer, radio?.view, now, pedestrians.draw, minimap, hudStreet || hudLand, game.settings.units);
    drunk.render(renderer, scene, camera, !!freeCam);
  }
}
