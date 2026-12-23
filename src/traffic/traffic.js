import { playerSpace, walkerBlocksRewind } from './player-space.js';
import { bodySolver, entryClearance, privateDeparture, leavingLane, mergeCreep } from './body-clearance.js';
import { CAR_LAUNCH, liftCar, throwCar, spinCar } from '../core/impact.js';
import { pursuitFeed } from '../online/pursuit.js';
import { bindWheelPool, wheelMaterials, wheelbase, steeringAngle } from '../vehicles/wheel-motion.js';
import { bindCoachPool, coachMaterials } from '../vehicles/horse-motion.js';
// Traffic: vehicles driving the OSM road graph. Owned by the traffic work.
// createTraffic(env) with env = { scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D }.
// Returns { update(dt, camera), collidePlayer(car), agents(), setVolume(v) }.
//
// Design in one paragraph: the road centrelines of the full-detail world tiles become a directed graph (src/traffic/traffic-graph.js: it
// grows and shrinks with the tiles, borders join on the clipped endpoints, one-ways respected). Each vehicle holds a short route of directed edges, follows the lane line of
// its current edge with pure pursuit, and brakes with the Intelligent Driver Model for leaders (found
// along its route, in a forward corridor, and the player), corners, junction priority (rank of the road
// class, then yield to the right). Vehicles are spawned out of
// view around the camera, despawned out of view, and drawn with one InstancedMesh per model. A knot that nobody can untie (each waits for the next, round in a
// ring) is broken by unjam(); a vehicle that has stood in one place too long is taken away once nobody sees it (cull). tools/perf/gridlock.mjs counts gridlocks.
// A vehicle stopped behind something that is not going to move (the lapa standing still, a double-parked car, a bus at its stop) goes round it when there is room (planOt).
import { drawnOnly, refillLevels, vehicleTier, vehicleSpan, budgets } from '../vehicles/detail.js';
import * as THREE from 'three';
import { activePools } from './active-pools.js';
import { headingCache } from './heading-cache.js';
import { junctionGap, yieldAtTie, busPassWindow, crossingGap, crossingBrake, debrisBrake } from './priority.js';
import { driverGrid, GRID_MIN } from './driver-grid.js';
import { shadowReach, trafficView } from './shadow-view.js';
import { hooks, proj, freeCanvas, unweld } from '../core/core.js';
import { topY } from '../roads/bridges.js';   // the highest deck at a point: traffic on a bridge road drives on it
import { parkingQuery } from './parking-query.js';
import { parkingAvoidance } from './parking-avoidance.js';
import { narrowPass } from './narrow-pass.js';
import { standoffs } from './standoff.js';
import { parked } from '../props/props.js';   // the cars parked along the kerbs: obstacles to steer round, and to run into
import { footBlocksVehicleStep, FOOT_RADIUS } from '../player/foot-collisions.js';
import { resolveParkedContact } from '../player/vehicle-contact.js';
import { createGraph, CLASS } from './traffic-graph.js';
import { signalSites, light as signalLight, clock as signalClock, STOP_BACK } from './signals.js';   // the signals: which approach each one governs, and its light on the shared wall clock
import { buildModelSet } from './model-set.js';
import { makeMaterial, busSignGeometry } from '../../assets/traffic/models.js';
import { VEHICLE_FAMILIES } from '../vehicles/parametric-vehicles.js';
import { TWO_WHEEL_MODELS } from '../vehicles/two-wheel-builder.js';
import { OCCUPANTS } from '../vehicles/surface.js';
import { seatPeople } from '../vehicles/cabin-people.js';   // Marco's car families: traffic draws only their outside (shell)
import { busDisplay } from './bus-display.js';
import { BUS_ROUTES, BUS_STOPS } from '../../assets/traffic/bus-routes.js';
import { makePoliceDecal } from '../../assets/traffic/police-models.js';
import { makeCarrettoDecal } from '../../assets/traffic/carretto-art.js';   // the painted boards of the Sicilian cart
import { createPolice, createBeacons } from '../police/police.js';   // wanted system, police chase, siren, HUD
import { observedSpeed, updateLanePace, playerClearance, stoppedDriver, yieldContact } from './driver-response.js';
import { FOOT } from '../player/player-footprint.js';                    // the player's collision circles (car.foot: the lorry has four)
import { createGags } from './gags.js';                         // lookouts, the team bus, double-parking quarrels
import { createCarrozze } from './carrozze.js';                 // the tourist carrozze: their loop, coachman and passengers
import { streetNow } from '../online/street-clock.js';
import { sharedDensity } from './shared-admission.js';
import { pairedSteps, laneDrawTravel } from './paired-steps.js';
import { laneSchedule, mix, streetFocus } from './lane-schedule.js';
import { vendorSchedule } from './vendor-schedule.js';
import { createVendors } from './vendors.js';                   // the Apes and carrozze that call out now and then
import { SURF } from '../vehicles/surface.js';
import { rearLenses, drawStops } from './brake-lights.js';
import { sfx } from '../audio/sfx.js';                                 // a hit car makes a noise (Nov 2026: it made none)
import { createArrotini } from './arrotini.js';             // the knife-grinders: several, each on a loop of his own in a quarter of the city, by day only
import { vehicleRecord } from './vehicle-record.js';

// ---------- tuning ----------
const hyp2 = (a, b) => Math.sqrt(a * a + b * b); // [perf pass] Math.hypot boxes a heap number per call; this runs thousands of times per frame
const R_SPAWN_MIN = 35, R_SPAWN_MAX = 215, R_FAR = 125, R_DESPAWN = 235, R_KEEP_UNSEEN = 150; // out of view: spawn within R_KEEP_UNSEEN, despawn beyond it
const STEP = 1 / 30;
const LANE_PER_CAR = 36; // metres of drivable lane (weighted by road class) per vehicle within 140 m of the camera

// Vehicle types. L, W in metres, circ = collision circles [z offset, radius], mass relative to the player (1).
const hatchCols = [['#f2f2f0', 30], ['#c3c6cb', 22], ['#6e7378', 16], ['#1f2124', 12], ['#b3241e', 9], ['#8fb3cc', 6], ['#3d5a45', 3]];
const TYPES = {
  panda: { model: 'panda', L: 3.65, W: 1.64, mass: 0.95, circ: [[1.0, 0.85], [-1.0, 0.85]], cols: hatchCols },
  punto: { model: 'punto', L: 4.06, W: 1.69, mass: 1.1, circ: [[1.2, 0.9], [-1.2, 0.9]], cols: hatchCols },
  smart: { model: 'smart', L: 2.69, W: 1.56, mass: 0.8, circ: [[0.55, 0.8], [-0.55, 0.8]], cols: hatchCols, rmin: 3.2 },
  taxi: { model: 'taxi', L: 4.5, W: 1.78, mass: 1.3, circ: [[1.4, 0.95], [0, 0.95], [-1.4, 0.95]], cols: [['#ffffff', 1]], rmin: 4.8 },
  van: { model: 'van', L: 4.45, W: 1.82, mass: 2.0, circ: [[1.3, 0.95], [0, 0.95], [-1.3, 0.95]], vf: 0.92, a: 2.0, rmin: 5.5, ped: true, minW: 3.5,
    cols: [['#f2f2f0', 70], ['#c3c6cb', 12], ['#8fb3cc', 8], ['#d8d2b8', 10]] },
  bus: { model: 'bus', L: 11.8, W: 2.5, mass: 11, circ: [[4.4, 1.3], [2.2, 1.3], [0, 1.3], [-2.2, 1.3], [-4.4, 1.3]], vf: 0.85, a: 1.4, b: 3.0, T: 1.3, s0: 2.5,
    rmin: 9.5, vcap: 11, bus: true, transit: true, minW: 6, cols: [['#f4f3ee', 6], ['#eceae2', 3], ['#e3e1d8', 1]],
    yeetV: 14, yeetK: 0.3, yeetJ: 0.5 },   // heavy: pushed like the rest (it barely budges), but only knocked over (tipped, a short hop) above 14 m/s of closing speed; the lapa loses 0.5 of it
  vespa: { model: 'vespa', L: 1.8, W: 0.7, mass: 0.28, circ: [[0.5, 0.45], [-0.4, 0.45]], vf: 1.08, a: 3.4, T: 0.7, s0: 1.2, rmin: 2.8, scooter: true, ped: true,
    cols: [['#c8301f', 3], ['#2f6f9a', 3], ['#e6e2d0', 3], ['#2a2a2c', 3], ['#5a7a4a', 1], ['#d9a21f', 1], ['#bcbcbc', 2]] },
  apePick: { model: 'apePick', L: 3.2, W: 1.4, mass: 0.8, circ: [[0.8, 0.78], [-0.7, 0.78]], vf: 0.75, a: 1.5, rmin: 3.6, vcap: 9, ped: true,
    cols: [['#e9e4d2', 3], ['#7fa3c0', 3], ['#c2362c', 2], ['#4e7a4c', 2], ['#f4f4f0', 3]] },
  apeCrate: { model: 'apeCrate', L: 3.2, W: 1.4, mass: 0.9, circ: [[0.8, 0.78], [-0.7, 0.78]], vf: 0.7, a: 1.4, rmin: 3.6, vcap: 8.5, ped: true,
    cols: [['#e9e4d2', 3], ['#d6a24a', 2], ['#7fa3c0', 2], ['#4e7a4c', 2]] },
  apeFrutta: { model: 'apeFrutta', hy: 2.1, L: 3.2, W: 1.4, mass: 0.9, circ: [[0.8, 0.78], [-0.7, 0.78]], vf: 0.7, a: 1.4, rmin: 3.6, vcap: 8.5, ped: true,
    cols: [['#e9e4d2', 3], ['#d6a24a', 2], ['#7fa3c0', 2], ['#4e7a4c', 2], ['#c2362c', 1]] },
  apeSfincione: { model: 'apeSfincione', hy: 2.7, L: 3.2, W: 1.4, mass: 1.0, circ: [[0.8, 0.78], [-0.7, 0.78]], vf: 0.65, a: 1.3, rmin: 3.6, vcap: 8, ped: true,
    cols: [['#efe3c8', 3], ['#e8c46a', 2], ['#8fb3a0', 1]] },
  apeFood: { model: 'apeFood', hy: 2.7, L: 3.2, W: 1.4, mass: 1.0, circ: [[0.8, 0.78], [-0.7, 0.78]], vf: 0.65, a: 1.3, rmin: 3.6, vcap: 8, ped: true,
    cols: [['#efe3c8', 3], ['#e8c46a', 2], ['#c2362c', 1]] },
  carrozza: { model: 'carrozzaTour', hy: 2.5, L: 6.7, W: 1.3, mass: 1.5, circ: [[2.6, 0.7], [0.8, 0.8], [-0.8, 0.8]], vf: 0.4, vcap: 2.7, a: 0.8, b: 2.2, T: 1.4, s0: 2.0, rmin: 6, ped: true,
    cols: [['#5a3a24', 4], ['#2a2220', 2], ['#8a5a34', 3], ['#a9a49a', 1]] },
  carretto: { model: 'carretto', hy: 2.9, L: 5.9, W: 1.9, mass: 1.2, circ: [[1.9, 0.7], [0.0, 0.85], [-0.85, 0.85]], vf: 0.4, vcap: 2.3, a: 0.8, b: 2.2, T: 1.4, s0: 2.0, rmin: 5, ped: true,
    cols: [['#2e2a26', 2], ['#6a4a30', 2]] },
};
TYPES.vespaB = { ...TYPES.vespa, model: 'vespaB' };
// The police on two wheels (src/police/police.js, the escalation of 7 Dec 2026): the vigili's moped at one siren (it follows and calls it in, no copV so it never boxes you in), the police scooters
// from two (copV: they box you in like the cars). The same Vespa model in the force's colours; the rider is the crowd's sprite of the force (riderV).
TYPES.vespaVig = { ...TYPES.vespa, cols: [['#f2f2ee', 1]], riderV: 'vigile' };
TYPES.vespaPol = { ...TYPES.vespaB, cols: [['#1f4fa0', 1]], riderV: 'carabiniere', copV: 17 };
TYPES.bus.hy = 3.6;
TYPES.busOld = { ...TYPES.bus, model: 'busOld', cols: [['#ece3c2', 3], ['#e6dcb8', 1]] };   // the cream bus of before (the 806 to Mondello): another model, the same bus in every other way (a vehicle's name stays 'bus')
// Police (src/police/police.js): copV is the speed they reach when boxing the lapa in off the road graph.
TYPES.polizia = { model: 'polizia', L: 4.5, W: 1.78, mass: 1.3, circ: [[1.4, 0.95], [0, 0.95], [-1.4, 0.95]], cols: [['#4a86c0', 1]], rmin: 4.8, copV: 25 };
TYPES.carab = { ...TYPES.polizia, model: 'carab', cols: [['#1f2f5c', 1]] };
TYPES.apePol = { model: 'apePol', L: 3.2, W: 1.4, mass: 0.9, circ: [[0.8, 0.78], [-0.7, 0.78]], vf: 0.75, a: 1.8, rmin: 3.6, vcap: 12, ped: true, copV: 12, cols: [['#e3ebf3', 1]] };
// Lookouts and the team bus (src/traffic/gags.js)
TYPES.monopattino = { model: 'monopattino', L: 1.2, W: 0.55, mass: 0.2, circ: [[0.3, 0.4], [-0.2, 0.4]], vf: 1.15, a: 3.0, T: 0.7, s0: 1.0, rmin: 2.2, scooter: true, ped: true, hy: 1.95,
  cols: [['#c23b3b', 2], ['#2f6f9a', 2], ['#2a2a2c', 2], ['#d8c36a', 1], ['#5a7a4a', 1], ['#e8559a', 1]] };
TYPES.tourCoach = { ...TYPES.bus, model:'tourCoach', transit:false, minW:6.5, cols:[['#fffef2',4],['#bdcfdf',2],['#ded1ae',1]] };
TYPES.teamBus = { ...TYPES.bus, model: 'teamBus', cols: [['#3c3c40', 1]] };   // the team's coach, matt black
TYPES.arrotino = { ...TYPES.apeCrate, cols: [['#c2362c', 1]], vcap: 7 };   // l'arrotino, the knife-grinder (src/traffic/arrotini.js, his loudspeaker is src/audio/city-audio.js): an Ape that goes round a loop of its own
// u bummularu, the gas seller (assets/traffic/models.js scooterGas, apeGas): a vespa with a bottle strapped over the tail, or an Ape full of bottles; both call out (src/traffic/vendors.js)
TYPES.bummularu = { ...TYPES.vespa, model: 'bummularu', mass: 0.34, vf: 0.95 };
TYPES.bummularuB = { ...TYPES.bummularu, model: 'bummularuB' };
TYPES.apeBummuli = { ...TYPES.apePick, model: 'apeBummuli', mass: 1.1, vf: 0.68, vcap: 8, cols: [['#e9e4d2', 3], ['#7fa3c0', 2], ['#4e7a4c', 2], ['#c9cdd0', 2]] };
// Marco's six car families (assets/vehicles/vehicle-families.json), with the same paint choices as the hatchbacks
const FAMILIES = Object.values(VEHICLE_FAMILIES).filter(f => f.traffic);
for (const { id, dimensions: [W, hy, L], traffic } of FAMILIES) TYPES[id] = { ...traffic, model: id, W, hy, L, cols: hatchCols };
TYPES.monopattino.mono = true;
// Marco's eleven two-wheelers (assets/vehicles/two-wheelers.json, built by src/vehicles/two-wheel-builder.js): three scooters, three motorbikes, three bicycles and two
// electric scooters. Each drives as the two-wheeler of the traffic it is closest to: the scooters as the vespa, the motorbikes a little quicker, the bicycles at a
// cyclist's pace, the electric scooters as the monopattino (pavement and all). The rider is the crowd's sprite, as on the vespa: rdY is the height its feet rest at
// (the footboard, the pegs, the pedals, the deck), rdZ how far ahead of the middle. The frame takes the instance colour: the model's own colour most often.
const TWO_WHEEL = Object.values(TWO_WHEEL_MODELS).filter(m => m.traffic);
const TW_KIND = {
  scooter: () => ({ ...TYPES.vespa }),
  motorcycle: () => ({ ...TYPES.vespa, vf: 1.18, a: 4.2 }),
  bicycle: () => ({ ...TYPES.vespa, vf: 0.5, vcap: 5.5, a: 1.4, T: 0.8, rmin: 2.4, bike: true }),
  'e-scooter': () => ({ ...TYPES.monopattino }),
};
const TW_COLS = { scooter: TYPES.vespa.cols, motorcycle: [['#2a2a2c', 3], ['#c8301f', 2], ['#e6e2d0', 1], ['#2f6f9a', 1], ['#bcbcbc', 1]], bicycle: [['#c23b3b', 1], ['#e6e2d0', 1], ['#2a2a2c', 2], ['#5a7a4a', 1], ['#d9a21f', 1]], 'e-scooter': [['#2a2a2c', 3], ['#bcbcbc', 1]] };
for (const m of TWO_WHEEL) {
  const [W, , L] = m.dimensions, A = m.riderAnchors, feet = [A.leftFoot, A.rightFoot], mono = m.category === 'e-scooter';
  TYPES[m.id] = { ...TW_KIND[m.category](), model: m.id, L, W, mass: m.traffic.mass, hy: 1.95, tw: m.category, cols: [[m.frameColor, 5], ...TW_COLS[m.category]],
    circ: mono ? [[0.3, 0.4], [-0.2, 0.4]] : [[L * 0.27, 0.42], [-L * 0.22, 0.42]],
    rdY: A.deck ? A.deck[1] : Math.min(feet[0][1], feet[1][1]) + (m.category === 'scooter' ? 0.04 : 0.06), rdZ: mono ? 0.04 : m.category === 'scooter' ? -0.12 : m.category === 'bicycle' ? -0.16 : -0.2 };
}
const twW = (cat, k) => TWO_WHEEL.filter(m => m.category === cat).map(m => [m.id, m.traffic.spawnWeight * k]);   // the json's own weights, scaled per kind
for (const t of Object.values(TYPES)) {
  Object.assign(t, { vf: 1, a: 2.6, b: 3.2, T: 0.95, s0: 1.6, rmin: 4.2, vcap: 99, minW: 0 }, { ...t });
  t.halfDiagonal = Math.hypot(t.L, t.W) * .5 + 1e-6;
  t.drawRadius = Math.hypot(t.L * 0.5, t.W * 0.5, 2.4) + 1;
  t.contactRadius = Math.max(...t.circ.map(([z, r]) => Math.abs(z) + r));
  t.cls = t.bus ? 2 : t.ped ? (t.vcap < 15 || t.scooter ? 3 : 1) : 0; // 0 cars (no pedestrian streets), 1 walking-pace capable (vans), 2 buses, 3 slow ones (apes, scooters, carts: no motorways)
}

// The ambient monopattini (the owner tunes these): their weight in the spawn lottery on ordinary roads (vespa has 10) and on pedestrian streets (vespa has 2) (28 and 10 before the electric scooters of the two-wheelers took their share, 13 Dec 2026), the share of them
// that ride on the pavement where there is one, the speed they keep up there, and the slower one at which they go round a person (m/s).
const MONOPATTINO_ROAD = 20, MONOPATTINO_PED_STREET = 7, PAVEMENT_SHARE = 1 / 3, PAVEMENT_SPEED = 3, PAVEMENT_PASS_SPEED = 1.5, RECKLESS_SPEED = 7;

const pickW = (list, u=Math.random()) => {
  let t = 0; for (const e of list) t += e[1];
  let r = u * t;
  for (const e of list) if ((r -= e[1]) <= 0) return e[0];
  return list[0][0];
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export function createTraffic(env) {
  const { scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D } = env;
  const { abandonedVehicles = [], getLastVehiclePose } = env;
  const avoidance = parkingAvoidance(parked,getLastVehiclePose,abandonedVehicles,TYPES,groundY);
  const parkedContact = { x: 0, z: 0, th: 0, vx: 0, vz: 0 };
  const lastParked = { pose: null, length: 0, width: 0 };
  function nearParkedPose(v, p, length, width) {
    const reach = (v.ty.L + v.ty.W + length + width) / 2;
    return Math.abs(v.x - p.x) < reach && Math.abs(v.z - p.z) < reach;
  }
  function collideAbandoned(v) {
    const last = getLastVehiclePose?.();
    if (!last && !abandonedVehicles.length) return;
    const nearLast = last && nearParkedPose(v, last, last.length, last.width);
    if (!nearLast) {
      let near = false;
      for (const parkedVehicle of abandonedVehicles) {
        if (nearParkedPose(v, parkedVehicle.pose, parkedVehicle.length, parkedVehicle.width)) { near = true; break; }
      }
      if (!near) return;
    }
    const y = baseY(v);
    const sin = Math.sin(v.h), cos = Math.cos(v.h), speed = v.v - v.rv;
    Object.assign(parkedContact, { x: v.x, z: v.z, th: v.h, vx: sin * speed + v.ex, vz: cos * speed + v.ez });
    let hit = false;
    if (nearLast) {
      lastParked.pose = last;
      lastParked.length = last.length;
      lastParked.width = last.width;
      hit = resolveParkedContact(parkedContact, v.ty.L, v.ty.W, lastParked, y);
    }
    for (const parkedVehicle of abandonedVehicles) {
      if (resolveParkedContact(parkedContact, v.ty.L, v.ty.W, parkedVehicle, y)) hit = true;
    }
    if (!hit) return;
    v.x = parkedContact.x;
    v.z = parkedContact.z;
    const forward = parkedContact.vx * sin + parkedContact.vz * cos;
    v.v = Math.max(0, forward);
    v.rv = Math.max(0, -forward);
    v.ex = parkedContact.vx - forward * sin;
    v.ez = parkedContact.vz - forward * cos;
    v.stopT = Math.max(v.stopT, 0.3);
  }
  // one profile for every device (docs/PERF.md): same traffic on desktop and phone
  const MAXV = 60;
  const OCC_R = 48, OCC_FADE = 1 / (OCC_R * OCC_R - 38 * 38);   // metres from the camera: all there within 38 m, thinned out to nothing at 48 (a head is 4 pixels there)
  const CAPS = { bus: 3, carrozza: 2, carretto: 1 };

  // ---------- road graph ----------
  // Tiles stream in and out (env.world.onTile); their roads are added in time slices and the vehicles on a dropped tile go with it.
  const world = env.world;
  const G = createGraph();
  const { NX, NZ, NOUT, NIN, NDEG, NBOX, NOCC, EDGES } = G;
  if (D.roads) G.setBaked(D.roads);   // the baked centro roads know the one-ways and roundabouts that the tile roads lack
  const baseAllowed = G.baseAllowed;
  const addQ = [], building = new Set();   // tiles waiting for their roads / being built
  let graphDirty = false, dirtyAt = 0, stepping = null;
  // ---------- AMAT bus lines (OSM route relations, baked in assets/traffic/bus-routes.js) ----------
  // Each route piece is matched onto the graph into a plan: the directed edges in travel order, plus the stops that lie on it.
  // Buses only run these plans. Plans are rebuilt whenever tiles under the routes come or go; a route that runs into a tile that
  // is not loaded just ends there (the bus stops and is removed once nobody sees it). The routes are baked for the centro only.
  const findEdge = (a, b) => NOUT[a].find(c => c.b === b);
  const findNode = (x, z) => G.nearestNode(x, z, 6, false);
  function gapPath(a, b) { // shortest hop path over any edges, to bridge a missing link in a route
    const prev = new Map([[a, null]]); let front = [a];
    for (let h = 0; h < 12 && front.length; h++) {
      const nf = [];
      for (const n of front) for (const c of NOUT[n]) if (!prev.has(c.b)) { prev.set(c.b, c); if (c.b === b) { const out = []; for (let e = c; e; e = prev.get(e.a)) out.unshift(e); return out; } nf.push(c.b); }
      front = nf;
    }
    return null;
  }
  let PLANS = [];
  const ROWS = [];
  for (const r of BUS_ROUTES) if (ROWS.findIndex(q => q.ref === r.ref && q.to === r.to) < 0) ROWS.push({ ref: r.ref, to: r.to });
  function* planJob() {   // a generator: the caller steps it a little each frame (the routes now cover the whole city)
    const plans = []; let t0 = performance.now();
    const tired = () => performance.now() - t0 > 1.5;
    for (const r of BUS_ROUTES) {
      const row = ROWS.findIndex(q => q.ref === r.ref && q.to === r.to);
      const rstops = r.stops;
      for (const pc of r.pieces) {
        let edges = [];
        const flush = () => { if (edges.length >= 6) plans.push({ ref: r.ref, to: r.to, row, edges, stops: [], rstops }); edges = []; };
        let prevN = -1, lti = 1e9, ltj = 1e9, res = false;
        for (let i = 0; i + 1 < pc.length; i += 2) {
          const ti = Math.floor(pc[i] / 500), tj = Math.floor(pc[i + 1] / 500);
          if (ti !== lti || tj !== ltj) { lti = ti; ltj = tj; res = G.tiles.has(ti + '_' + tj); }
          const n = res ? findNode(pc[i], pc[i + 1]) : -1;
          if (n < 0) { if (prevN >= 0) flush(); prevN = -1; continue; }   // not resident: the plan ends here
          if (n === prevN) continue;
          if (prevN >= 0) {
            const e = findEdge(prevN, n);
            if (e) edges.push(e);
            else { const g = gapPath(prevN, n); if (g) edges.push(...g); else flush(); }
          }
          prevN = n;
        }
        flush();
        if (tired()) { yield; t0 = performance.now(); }
      }
    }
    for (const pl of plans) {
      if (tired()) { yield; t0 = performance.now(); } // stops: the relation's own plus every OSM bus stop within a few metres of the line
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const e of pl.edges) { x0 = Math.min(x0, NX[e.a]); x1 = Math.max(x1, NX[e.a]); z0 = Math.min(z0, NZ[e.a]); z1 = Math.max(z1, NZ[e.a]); }
      // Visit route stops first, then city stops, in their baked order.
      // Don't allocate a copy of every stop in Palermo for each route fragment.
      const found = [];
      for (let pass = 0; pass < 2; pass++) {
        const stops = pass ? BUS_STOPS : pl.rstops;
        for (let k = 0; k + 1 < stops.length; k += 2) {
          const sx = stops[k], sz = stops[k + 1];
          if (sx < x0 - 30 || sx > x1 + 30 || sz < z0 - 30 || sz > z1 + 30) continue;
          let best = null, bd = 100;
          for (let i = 0; i < pl.edges.length; i++) {
            const e = pl.edges[i];
            if (Math.abs(NX[e.a] - sx) > e.len + 12 && Math.abs(NX[e.b] - sx) > e.len + 12) continue;
            const t = clamp((sx - NX[e.a]) * e.dx + (sz - NZ[e.a]) * e.dz, 0, e.len), d = (NX[e.a] + e.dx * t - sx) ** 2 + (NZ[e.a] + e.dz * t - sz) ** 2;
            if (d < bd) { bd = d; best = { i, t: clamp(t, 3, Math.max(3, e.len - 3)) }; }
          }
          if (best && bd < 100) found.push(best);
        }
      }
      found.sort((a, b) => a.i - b.i || a.t - b.t);
      for (const f of found) { const l = pl.stops[pl.stops.length - 1]; if (!l || l.i !== f.i || f.t - l.t > 20) pl.stops.push(f); }
      pl.closed = pl.edges[pl.edges.length - 1].b === pl.edges[0].a;
      delete pl.rstops;
    }
    PLANS = plans;
  }

  // ---------- instanced meshes ----------
  const SET = env.models || buildModelSet(), MAT = makeMaterial(), MODELS = {};   // built ahead by a worker (src/traffic/model-set.js) or here
  for (const name in SET) MODELS[name] = SET[name].model || { userData: SET[name].userData };
  // The driving camera also keeps cars whose shadows might cross its view.
  // Test each model against the actual light (including the fading shadow
  // map) or mirror camera, using the current poses without reordering slots.
  const modelPose = new THREE.Matrix4(), modelSphere = new THREE.Sphere();
  function intersectsTraffic(frustum) {
    const g = this.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    for (let i = 0; i < this.count; i++) {
      this.getMatrixAt(i, modelPose);
      modelSphere.copy(g.boundingSphere).applyMatrix4(modelPose).applyMatrix4(this.matrixWorld);
      if (frustum.intersectsSphere(modelSphere)) return true;
    }
    return false;
  }
  const coaches=coachMaterials(MAT), wheels=wheelMaterials(MAT);
  const CAP = MAXV + 16, MESH = {}, tiers = {}, pools = activePools();
  for (const name of Object.keys(MODELS)) {
    const shapes = SET[name].levels, source = shapes[0];
    const m = new THREE.InstancedMesh(source, MAT, CAP);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.intersectsFrustum = intersectsTraffic; m.castShadow = true; m.receiveShadow = true;
    m.userData.seats = MODELS[name].userData.seats || null; m.userData.crew = MODELS[name].userData.crew || 0;   // a car whose cabin shows: where its people sit and who they are (writeInstances)
    m.userData.viewMaterial = MAT;
    m.name = 'traffic_' + name; scene.add(m); MESH[name] = m;
    const levels = tiers[name] = [m];
    m.userData.lenses = rearLenses(m.geometry, SURF.tail);
    m.userData.span = vehicleSpan(m.geometry);
    // Reuse a batch wherever two budgets choose the same geometry. Signs,
    // occupants and decals share the first batch's instance slots.
    for (let i = 1; i < budgets.length; i++) {
      const low = shapes[i];
      const same = levels.find(obj => obj.geometry === low);
      if (same) { levels.push(same); continue; }
      const far = new THREE.InstancedMesh(low,MAT,CAP);
      far.name = m.name + '_lod' + i + '_far';
      far.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP*3),3).setUsage(THREE.DynamicDrawUsage);
      far.count = 0; far.intersectsFrustum = intersectsTraffic;
      far.castShadow = i < 4; far.receiveShadow = true;
      far.userData.viewMaterial = MAT;
      far.userData.seats = m.userData.seats;
      far.userData.crew = m.userData.crew;
      scene.add(far); levels.push(far);
      drawnOnly(m.geometry, low);
    }
    if(source.attributes.hitch){
      for(const pool of new Set(levels)) bindCoachPool(pool,coaches,CAP);
    } else if(source.attributes.wheelPivot){
      const span=wheelbase(source);
      for(const pool of new Set(levels)) bindWheelPool(pool,wheels,span);
    }
  }
  // A theft and another player's vehicle want the model as a plain triangle list. The set has none (some 20 MB of numbers that nobody read): the list is made from
  // the street's copy the first time somebody takes that model.
  function exterior(model) {
    let g = MODELS[model];
    if (!g.attributes) { g = unweld(SET[model].levels[0]); g.userData = MODELS[model].userData; MODELS[model] = g; }
    return g;
  }
  document.getElementById('view')?.addEventListener('webglcontextrestored', refillLevels);
  const DECAL = makePoliceDecal(MESH.apePol, CAP); scene.add(DECAL);   // the word POLIZIA on the lapino
  const CART_DECAL = makeCarrettoDecal(MESH.carretto, CAP); scene.add(CART_DECAL);   // the painted boards of the Sicilian cart
  DECAL.name = CART_DECAL.name = 'traffic_decal';
  const TEAM_ROW = ROWS.length; if (BUS_ROUTES.length) ROWS.push({ ref: '', to: 'ROSANERO' });   // the team bus's LED board
  // LED destination boards: one atlas row per line, picked per instance
  const SIGN_ROW = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
  const SIGN_ROW_O = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);   // the old bus's
  let SIGN = null, SIGN_T = null, SIGN_O = null;
  if (ROWS.length) {
    const mat = busDisplay(ROWS, freeCanvas);
    const geo = busSignGeometry(); geo.setAttribute('row', SIGN_ROW);
    SIGN = new THREE.InstancedMesh(geo, mat, CAP);
    SIGN.instanceMatrix = MESH.bus.instanceMatrix; SIGN.count = 0; SIGN.frustumCulled = false;
    SIGN_ROW.setUsage(THREE.DynamicDrawUsage); scene.add(SIGN);
    const geoO = busSignGeometry(); geoO.setAttribute('row', SIGN_ROW_O);
    SIGN_O = new THREE.InstancedMesh(geoO, mat, CAP);
    SIGN_O.instanceMatrix = MESH.busOld.instanceMatrix; SIGN_O.count = 0; SIGN_O.frustumCulled = false; SIGN_ROW_O.setUsage(THREE.DynamicDrawUsage); scene.add(SIGN_O);
    const geoT = busSignGeometry(true); geoT.setAttribute('row', new THREE.InstancedBufferAttribute(new Float32Array(CAP).fill(TEAM_ROW), 1));
    SIGN_T = new THREE.InstancedMesh(geoT, mat, CAP);
    SIGN_T.instanceMatrix = MESH.teamBus.instanceMatrix; SIGN_T.count = 0; SIGN_T.frustumCulled = false; scene.add(SIGN_T);
    SIGN.name = SIGN_T.name = SIGN_O.name = 'traffic_sign';
  }
  for (const t of Object.values(TYPES)) t.colObjs = t.cols.map(([h, w]) => [new THREE.Color(h), w]);

  // ---------- state ----------
  const vs = [];
  const pursuits = pursuitFeed(TYPES);
  let time = 0, nextCand = 0, candCum = [], candEdges = [], candX = 1e9, candZ = 1e9, frames = 0;
  const frustum = new THREE.Frustum(), fm = new THREE.Matrix4(), fs = new THREE.Sphere(new THREE.Vector3(), 5), inv = new THREE.Matrix4();
  const counts = {};
  let nextId = 0;
  const agentsOut = [];
  const PK_OBS = [], PK_NEAR = [];   // scratch: the parked cars beside a vehicle's lane
  let police = null, gags = null, arrotini = null, peds = null;   // created at the end of createTraffic (peds: src/streetlife/pedestrians.js, bound later)

  const allowed = (c, ty) => baseAllowed(c, ty.cls) && G.alive[ty.cls][c.id] === 1 && (c.ped || c.w >= ty.minW);
  function pickNext(e, ty, v) {
    const outs = NOUT[e.b]; let tot = 0, any = null;
    const ws = [], guided = v && v.rt && !v.rt.lost;   // a knife-grinder on his loop may take any road of it that the class allows, alive or not: near the edge of the resident tiles the graph has dead ends that are not real
    for (const c of outs) {
      if (c.id === e.rev || !(guided ? baseAllowed(c, ty.cls) : allowed(c, ty))) { ws.push(0); continue; }
      const cos = e.dx * c.dx + e.dz * c.dz;
      let w = ty.bus ? 1 : c.pw;
      w *= cos > 0.9 ? 2.2 : cos > 0.3 ? 1.0 : cos > -0.3 ? 0.9 : cos > -0.5 ? 0.35 : 0.01;   // a turn sharper than 120 degrees only when there is no other way: a car cannot make it inside its lane, it swings into the oncoming one and the two lock
      if (c.name && c.name === e.name) w *= 1.8;
      if (c.ped) w *= 0.4;
      ws.push(w); tot += w; any = c;
    }
    if (v) { biasRoute(v, outs, ws); if (guided && v.rt.lost) for (let i = 0; i < outs.length; i++) if (ws[i] > 0 && !allowed(outs[i], ty)) ws[i] = 0; tot = 0; for (const w of ws) tot += w; }   // (a knife-grinder who has lost his loop roams like the rest)
    if (tot <= 0) {   // a bus off its line (replan) with no bus road on: a road a car may take, straight on or a main road (tertiary and up), never a sharp turn into a back street
      if (!(ty.bus && v && !v.plan)) return null;
      let best = null, bs = -9;
      for (const c of outs) {
        const cos = e.dx * c.dx + e.dz * c.dz, sc = cos + (c.rank >= 3 ? 0.5 : 0);
        if (c.id !== e.rev && (cos > 0.7 || (c.rank >= 3 && cos > -0.3)) && sc > bs && allowed(c, TYPES.panda)) { bs = sc; best = c; }
      }
      return best;
    }
    let r = Math.random() * tot;
    for (let i = 0; i < outs.length; i++) if ((r -= ws[i]) <= 0 && ws[i] > 0) return outs[i];
    return any;
  }
  // Route choice with an aim: police head for the lapa, scared lookouts away from it, lookouts at ease stay near their market.
  function biasRoute(v, outs, ws) {
    if (v.rt && arrotini) { arrotini.guide(v, outs, ws); return; }   // a knife-grinder keeps to his loop (src/traffic/arrotini.js)
    let gx, gz, away = false;
    if (v.cop && v.cop.pursue) { const a = v.cop.mob ? car : police.aim(); gx = a.x; gz = a.z; }   // the police drive to where they last saw you, the picciotti know their streets
    else if (v.flee) { gx = car.x; gz = car.z; away = true; }
    else if (v.home && (v.x - v.home[0]) ** 2 + (v.z - v.home[1]) ** 2 > 90 * 90) { gx = v.home[0]; gz = v.home[1]; }
    else return;
    let lo = 1e9, hi = 0; const ds = [];
    for (let i = 0; i < outs.length; i++) if (ws[i] > 0) { const d = ds[i] = hyp2(NX[outs[i].b] - gx, NZ[outs[i].b] - gz); if (d < lo) lo = d; if (d > hi) hi = d; }
    for (let i = 0; i < outs.length; i++) if (ws[i] > 0) ws[i] *= away ? Math.exp(-(hi - ds[i]) / 40) : Math.exp(-(ds[i] - lo) / 30);
  }
  function extendRoute(v) {
    const r = v.route;
    if (v.plan) {
      const pl = v.plan;
      while (r.length < 4) {
        let i = v.pidx + 1;
        if (i >= pl.edges.length) { if (!pl.closed) break; i = 0; }
        if (pl.edges[i].dead) break;
        r.push(pl.edges[i]); v.pidx = i;
      }
    } else {
      while (r.length < 4) { const n = pickNext(r[r.length - 1], v.ty, v); if (!n) break; r.push(n); }
    }
    // Routes change only here, including after a shift, a turn around or
    // a bus replan. Keep just the geometric factor. Speed limits, junction
    // priority and boosts are still evaluated on each physics tick.
    const turns = v.turns || (v.turns = [0, 0, 0]);
    for (let k = 0; k + 1 < r.length; k++) {
      const a = r[k], b = r[k + 1];
      const angle = Math.acos(clamp(a.dx * b.dx + a.dz * b.dz, -1, 1));
      turns[k] = angle < 0.12 ? 0 : 1 - 0.75 * Math.min(1, (angle - 0.12) / 1.3);
    }
  }
  // A bus whose line ran out (its plan was matched while the tiles further on were not in): onto the line's new plan if that goes on from where it is, else it drives
  // on like any other vehicle, its board unchanged. Without this it stands at the end of its old plan with a queue behind it until it is culled.
  function replan(v) {
    const r = v.route, last = r[r.length - 1], old = v.plan;
    if (old.closed || (v.pidx + 1 < old.edges.length && !old.edges[v.pidx + 1].dead)) return;
    for (const pl of PLANS) {
      if (pl === old || pl.ref !== old.ref || pl.to !== old.to) continue;
      const i = pl.edges.indexOf(last); if (i < 0 || (i + 1 >= pl.edges.length && !pl.closed)) continue;
      const n = pl.edges.length; v.plan = pl; v.pidx = i; v.cur = ((i - (r.length - 1)) % n + n) % n;
      v.si = 0; while (v.si < pl.stops.length && pl.stops[v.si].i <= v.cur) v.si++;
      return;
    }
    v.row = old.row; v.plan = null;
  }
  const laneOff = (e, v) => e.oneLane !== undefined ? e.oneLane : e.ow ? (e.w < 7 ? 0.55 : v.pref * Math.min(e.w / 4, 2.6)) : Math.min(e.w / 4, 2.6);

  // ---------- spawning ----------
  let candAcc = 0, candLane = 0, candCx = 0, candCz = 0;
  const candVisit = e => { // one edge near the camera: counts towards the traffic target and the spawn lottery
    if (!e.alive) return;
    const mx = (NX[e.a] + NX[e.b]) / 2 - candCx, mz = (NZ[e.a] + NZ[e.b]) / 2 - candCz, d2 = mx * mx + mz * mz;
    if (!e.ped && d2 < 140 * 140) candLane += e.len * e.den;
    if (d2 < R_SPAWN_MIN * R_SPAWN_MIN || d2 > R_SPAWN_MAX * R_SPAWN_MAX) return;
    candAcc += e.len * e.pw; candEdges.push(e); candCum.push(candAcc);
  };
  function rebuildCandidates(cx, cz) {
    candEdges.length = 0; candCum.length = 0; candAcc = 0; candLane = 0; candCx = cx; candCz = cz;
    G.eachEdgeNear(cx, cz, R_SPAWN_MAX, candVisit);
    candX = cx; candZ = cz;
    target = clamp(Math.round(candLane / LANE_PER_CAR), 6, Math.max(6, MAXV));
  }
  // the eleven two-wheelers in the lottery: on the roads all of them (the vespa gave up 6 of its 21, the monopattino 8 of its 28), in the pedestrian streets the bicycles and the electric scooters
  const TW_ROAD = [...twW('scooter', 1), ...twW('motorcycle', 1), ...twW('bicycle', 1), ...twW('e-scooter', 2)], TW_PED = [...twW('bicycle', 0.5), ...twW('e-scooter', 0.7)];
  // Vendors have a global timetable. Only nearby ones occupy traffic slots.
  // A stable id also fixes passenger selection, independently of spawn order.
  const sellers = vendorSchedule((vendorId,name) => {
    const ty = TYPES[name];
    const v = vehicleRecord({ vendorId, name, ty, id: 1000000 + vendorId,
      col: ty.colObjs[(vendorId * 7 + Math.floor(vendorId / 3)) % ty.colObjs.length][0],
      route: [], t: 0, ex: 0, ez: 0, rv: 0, yaw: 0, roll: 0, age: 0,
      honkAt: -1, jamT: 0, stuck: 0, wait: 0 });
    counts[name] = (counts[name] || 0) + 1;
    vs.push(v);
    return v;
  });
  // Nearby reactions use the same player positions on both clients, with
  // temporary lane offsets and time debt rather than a networked AI tick.
  const obstacles=[];
  let obstacleCount=0;
  let nextReaction=0, samplePlayers=true, lastPlayerX, lastPlayerZ;
  function observePlayers(){
    obstacleCount=0;
    lastPlayerX=car.x;lastPlayerZ=car.z;
    if(!(car.agl>3)){
      playerSpace(obstacles[obstacleCount++] ||= {}, car.x,car.z,car.th,car.onFoot?'foot':car.type,car.foot,env.garageFootprints,TYPES,car.lift);
    }
    if(env.streetPeers)for(const p of env.streetPeers())if(p.shown&&!p.away&&!(p.h>3)){
      playerSpace(obstacles[obstacleCount++] ||= {}, p.x,p.z,p.th,p.vehicle,null,env.garageFootprints,TYPES,p.h);
    }
  }
  // A scheduled driver's queue check reaches 18 m. The ordinary driver
  // grid also serves 30 m searches, so it cannot be narrowed in place.
  const queueGrid=driverGrid(20), standoff=standoffs(), narrow=narrowPass();
  function react(active,now,dt){
    if(samplePlayers){
      // Stay on the shared 10 Hz grid. Adding 100 ms to a late frame
      // would shift every following reaction by the missed fraction.
      nextReaction=(Math.floor(now/100)+1)*100;
      // A follower checks every peer car against local obstacles as well
      // as its own departures. Index even medium fleets (e.g. Francia).
      let useGrid=false;
      if(vs.length>=(lanes.peerLane.sources.length ? 20 : GRID_MIN)){
        queueGrid.update(vs);
        // In a tightly packed junction a scan can still be cheaper.
        useGrid=queueGrid.near(vs[0].x,vs[0].z)<vs.length;
      }
      for(const v of active.values()){
        if(!v.inLane||v.fly||v.driverOut||v.grinder||v.stranded)continue;
        if(v.held){
          v.parkingGap=0;v.desiredOffset=(v.swerve||0)-(v.base||0);
          if(v.parkingHold?.awaitingGap)v.parkingHold.awaitingGap=false;
          standoff.note(v,null,false,now);
          continue;
        }
        const e=v.route[0], half=v.ty.L*.5;
        let gap=Infinity,sw=0,queue=Infinity,holder=null,crossing=false;
        let behind=NDEG[e.a]>2 ? v.t-half-NBOX[e.a] : v.t-half, back=0;   // room behind it, and how far the one in front wants to back up into it
        if(e.sg && signalLight(e.sg.site,e.sg.g,now/1000)!==0)
          gap=Math.max(0,e.len-v.t-STOP_BACK-half);
        // A delayed car advances on its own clock, so its regular timetable
        // can no longer enforce the red light until it has caught up.
        if(v.parkingHold) queue=gap;
        // Keep the box clear: nobody enters a junction to stand in the middle of it because the road out is full.
        let box=-1,out=null,then=null;
        if(NDEG[e.b]>2 && e.rank!==6 && e.len-v.t<30 && !(now-v.stoodAt>12000)){
          box=e.len-v.t-half-NBOX[e.b];
          if(box>-.3){
            const legs=v.path.legs,i=v.leg+1;
            out=legs[i]?.e || v.path.next?.legs[0].e;
            if(out?.len<10)then=legs[i] ? legs[i+1]?.e : v.path.next?.legs[1]?.e;
          }
        }
        // Queue behind traffic on the same lane, including stopped buses.
        const nearby=useGrid?queueGrid.near(v.x,v.z):vs.length;
        for(let j=0;j<nearby;j++){
          const o=vs[useGrid?queueGrid.ids[j]:j];
          if(o===v||o.fly||o.dead||(!sharing&&privateDeparture(o))||v.pass?.past.has(o)||o.aside)continue;
          const before=queue;
          const dx=o.x-v.x,dz=o.z-v.z;
          if(!(Math.abs(dx)<=18 && Math.abs(dz)<=18) || leavingLane(o) || !Number.isFinite(o.h))continue;
          const speed=observedSpeed(o);
          if(out && speed<1 && o.route[0] && (o.route[0]===out || o.route[0]===then) &&
             o.t+(o.route[0]===out ? 0 : out.len)-o.ty.L*.5<NBOX[e.b]+v.ty.L+1 && Math.max(0,box)<queue){
            queue=Math.max(0,box);holder=o;crossing=false;
          }
          if(o.inLane && !o.grinder && o.route[0]!==e) {
            queue=Math.min(queue,junctionGap(v,o,dx,dz));
            if(queue<before){holder=o;crossing=true;}
          }
          // Finite time debt cannot hold a queue. Reserve the actual
          // projected body and brake on the fragment clock at all speeds.
          const aheadBody=dx*v.laneDx+dz*v.laneDz;
          if(v.v<.05 && Math.abs(dx*v.laneDz-dz*v.laneDx)<(v.ty.W+o.ty.W)*.5+.15){
            const between=Math.abs(aheadBody)-half-o.ty.L*.5-.45;
            if(aheadBody<0)behind=Math.min(behind,between);
            else if(o.backFor>between && Math.sin(o.h)*v.laneDx+Math.cos(o.h)*v.laneDz>.7)back=Math.max(back,o.backFor-between);   // (one that faces this way backs away from it)
          }
          if(v.parkingHold && v.v<1 && Math.abs(dx*v.laneDz-dz*v.laneDx)<1.55 &&
            mergeCreep(v,o,dx,dz,aheadBody)) {
            queue=Math.min(queue,.25);
            continue;
          }
          if(aheadBody>0 && Math.abs(dx*v.laneDz-dz*v.laneDx)<v.ty.W*.5+o.ty.halfDiagonal+.2) {
            const c=Math.cos(o.h-v.h),s=Math.abs(Math.sin(o.h-v.h));
            if(c>.5 && Math.abs(dx*v.laneDz-dz*v.laneDx)<(v.ty.W+c*o.ty.W+s*o.ty.L)*.5+.12 &&
              (!!e.br===!!o.route[0]?.br || Math.abs(baseY(v)-baseY(o))<2.5)) {
              const room=aheadBody-half-(c*o.ty.L+s*o.ty.W)*.5-.55;
              if(room<Math.max(1.5,(v.v*v.v-speed*speed)/12+v.v*.16))
                {queue=Math.min(queue,Math.max(0,room));if(queue<before && !(crossing && holder===o)){holder=o;crossing=false;}}
            }
          }
          if(speed>v.v+1)continue;
          const ahead=dx*v.laneDx+dz*v.laneDz;
          if(ahead<=0||Math.abs(dz*v.laneDx-dx*v.laneDz)>1.55||Math.abs(wrapPi(o.h-v.h))>1)continue;
          const stop=ahead-half-o.ty.L*.5-1;
          if((o.parkingHold || o.dwell>0) && speed<v.v+1){
            if(stop<queue){holder=o;crossing=false;}
            queue=Math.min(queue,Math.max(0,stop));
          }
          else if(v.ty.scooter&&e.w>=6&&speed<2)sw=-1.8;
          else gap=Math.min(gap,stop+speed*.85);
        }
        v.line=lanes.line;
        v.desiredOffset=avoidance.offset(v,e,sw,obstacles,obstacleCount);
        narrow.note(v,e,now);
        const free=narrow.room(v,e,now,active.values());
        if(free<queue){queue=free;holder=null;crossing=false;}
        // Too close behind something to turn out past it: back up until there is room to, and whoever is right behind backs up too.
        if(v.v<.05 && v.parkingHold){
          if(v.passEnd>0 && Math.min(queue,v.parkingGap)<.05){
            let need=Math.abs(v.desiredOffset-(v.swerve||0)+(v.base||0))*3+.6-v.passStart;
            if(now-v.stoodAt>4000 && v.parkingGap<.05 && !v.passSince)need=Math.max(need,1.2);   // nearly out, but a corner touches: a metre back clears it
            if(need>(v.backFor>0 ? .1 : 1) && now-v.stoodAt>1200)back=Math.max(back,need);
          }
          for(let i=0;back>0 && i<obstacleCount;i++){
            const p=obstacles[i],dx=p.x-v.x,dz=p.z-v.z,al=dx*v.laneDx+dz*v.laneDz;
            if(al<0 && Math.abs(dx*v.laneDz-dz*v.laneDx)<v.ty.W*.5+p.w+.3)behind=Math.min(behind,-al-half-Math.max(p.l,p.w)-.6);
          }
        }
        v.backFor=back>.1 ? Math.min(back,8) : 0;v.backRoom=Math.max(0,behind);
        v.desired=clamp(gap/Math.max(3,e.v*.7),0,1);
        // Shared departures bypass local driver control. Use their existing
        // 10 Hz queue check and stopping envelope for walkers as well.
        if ((v.x-focus.x)**2+(v.z-focus.z)**2 < 40**2) {
          let clear=crossingGap(v,e,peds,Math.sin(v.h),Math.cos(v.h),undefined,now);
          // Where people never stop crossing a driver edges on after a while, at walking pace, and they step round him.
          if(clear<.7 && now-v.stoodAt>6000)v.pushyUntil=now+5000;
          if(v.pushyUntil>now)clear=Math.max(clear,.43);
          if(clear-.35<queue)holder=null;
          queue=Math.min(queue,Math.max(0,clear-.35));
        }
        standoff.note(v,v.parkingGap<queue?null:holder,crossing,now);
        v.parkingGap=Math.min(queue,v.parkingGap);
        if(v.parkingHold?.awaitingGap)v.parkingHold.awaitingGap=false;
      }
    }
    if(samplePlayers)standoff.settle(vs,now);
    for(const v of active.values())if(v.inLane&&!v.fly&&!v.grinder&&!v.stranded){
      updateLanePace(v,dt);
    }
  }
  let sharing = false;
  // The edge in view at materialisation differs between clients. Use the
  // baked route class for a stable model even across width/transit changes.
  const sharedClass=[{w:3.5},{ped:true},{fast:true},{w:6.5}];
  function sharedModel(streetId,kind){
    const row=kind-4, roll=mix(streetId)/4294967296;
    return kind===-1?'carrozza':kind===-2?'carretto':kind===-3?'arrotino':row>=0 ? ROWS[row]?.ref==='806'||roll<.2?'busOld':'bus'
      : (kind===2||kind===3) && roll<.052 ? 'tourCoach' : chooseType(sharedClass[kind],roll);
  }
  const entryProbe={route:[null]}, probeLine={off:0,slope:0};
  const lanes = laneSchedule(G,(streetId,kind,e)=>{
    const row=kind-4, name=sharedModel(streetId,kind), ty=TYPES[name];
    const v = vehicleRecord({streetId,id:streetId+2000000,name,ty,row,route:e?[e]:[],tour:kind===-1||kind===-2,t:0,
      col:pickW(ty.colObjs,mix(streetId^0x94a3)/4294967296), pref:1, lat:0,latT:0,drv:1,
      ex:0,ez:0,rv:0,yaw:0,roll:0,age:0,honkAt:-1,blockT:0,jamT:0,stuck:0,wait:0,
      sigW:0,otW:0,otNext:0,gap:1e9,stopT:0,acc:0,street:true,
      // Takeover and ordinary departures add these fields in different
      // orders. Reserve the same layout before either path first places it.
      peerTick:-1,parkingHold:null,parkingGap:Infinity,pace:1,lag:0,
      desiredOffset:undefined,swerve:0,steerSlope:0});
    counts[name]=(counts[name]||0)+1;
    vs.push(v);
    return v;
  },react,(v,arrivalMs)=>dispatchEvent(new CustomEvent('pd-bus-stop',{
    detail:{x:v.x,z:v.z,h:v.h,t:v.dwell,streetId:v.streetId,arrivalMs}
  })),v=>v.ty?inView(v.x,baseY(v),v.z,v.ty.L*.6+2):inView(v.x,groundY(v.x,v.z),v.z,7),(id,kind,pos)=>{
    // The road graph can arrive before the kerbside collision grid.
    // Do not admit a new departure into a space that may be occupied.
    if(world?.parkingPendingAt?.(pos.x,pos.z))return Infinity;
    const p=entryProbe;
    p.streetId=id;
    p.path=pos.path;p.sampleTime=pos.sampleTime;p.departureMs=pos.departureMs;
    p.route[0]=pos.e;p.t=pos.t;p.ty=TYPES[sharedModel(id,kind)];
    if(!lanes.line.ready(pos.path))return Infinity;
    p.line=lanes.line;
    p.base=pos.base=lanes.line.here(pos.path,pos,p.ty,probeLine).off;
    p.h=Math.atan2(pos.dx-pos.dz*probeLine.slope,pos.dz+pos.dx*probeLine.slope);
    if(!avoidance.approach(p,pos,obstacles,obstacleCount))return 1;
    p.berth=pos.berth;
    return entryClearance(p,vs,baseY,!sharing);
  },{near:(x,z,r,out)=>parked.near(x,z,r,out),type:(id,kind)=>TYPES[sharedModel(id,kind)],
    pending:(x,z)=>!!world?.parkingPendingAt?.(x,z)});
  function chooseType(e, u) {
    const choose = list=>pickW(list,u);
    if (e.ped) {
      if (e.transit) return choose([['apePick', 2], ['van', 1], ['vespa', 2]]);
      return choose([['apeCrate', 2], ['apePick', 2], ['van', 3], ['vespa', 2], ['monopattino', MONOPATTINO_PED_STREET], ['bummularu', 0.6], ['apeBummuli', 0.8], ...TW_PED]);
    }
    if (e.fast) return choose([['panda', 12], ['punto', 11], ['smart', 3], ['taxi', 4], ['van', 4], ['city-micro', 4], ['modern-hatch', 9], ['compact-suv', 6], ['station-wagon', 5], ['urban-coupe', 4], ['delivery-minivan', 4]]);
    const opts = [['panda', 12], ['punto', 11], ['smart', 6], ['taxi', 5], ['van', e.w >= 3.5 ? 4 : 0], ['city-micro', 6], ['modern-hatch', 9], ['compact-suv', 5], ['station-wagon', 4], ['urban-coupe', 3], ['delivery-minivan', e.w >= 3.5 ? 3 : 0], ['vespa', 10], ['vespaB', 5], ['monopattino', MONOPATTINO_ROAD], ...TW_ROAD,
      ['apePick', 2.2], ['apeCrate', 1.4], ['bummularu', 1.4], ['bummularuB', 0.9], ['apeBummuli', 1.2]];   // the carrozze are not here: they run their own loop (tourPlan below)
    return choose(opts);
  }
  function inView(x, y, z, r) { fs.center.set(x, y, z); fs.radius = r; return frustum.intersectsSphere(fs); }
  function trySpawn() {
    if (!candEdges.length) return false;
    const tot = candCum[candCum.length - 1];
    let lo = 0, hi = candCum.length - 1; const r = Math.random() * tot;
    while (lo < hi) { const m = (lo + hi) >> 1; if (candCum[m] < r) lo = m + 1; else hi = m; }
    const e = candEdges[lo], name = chooseType(e), ty = TYPES[name];
    if (!allowed(e, ty)) return false;
    const t = Math.min(e.len - 0.5, ty.L * 0.5 + 0.5 + Math.random() * Math.max(0, e.len - ty.L - 1));
    const pref = Math.random() < 0.55 ? 1 : -1;
    const stub = { pref, ty };
    const off = laneOff(e, stub);
    const x = NX[e.a] + e.dx * t + e.rx * off, z = NZ[e.a] + e.dz * t + e.rz * off;
    const dc = hyp2(x - camera.position.x, z - camera.position.z);
    if (dc < R_SPAWN_MIN) return false;
    if (dc < R_FAR && inView(x, groundY(x, z) + 1, z, ty.L * 0.6 + 3)) return false;
    if (dc > R_KEEP_UNSEEN - 10 && !inView(x, groundY(x, z) + 1, z, ty.L * 0.6 + 3)) return false; // would be culled at once
    if (hyp2(x - car.x, z - car.z) < 18) return false;
    for (const o of vs) if (Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14 && hyp2(o.x - x, o.z - z) < (ty.L + o.ty.L) * 0.5 + 4) return false;
    const v = vehicleRecord({
      ambient:true, id: ++nextId, ty, name, x, z, h: Math.atan2(e.dx, e.dz), v: Math.min(e.v * ty.vf, ty.vcap) * 0.7, ex: 0, ez: 0, route: [e], t, pref,
      lat: 0, latT: 0, drv: 0.88 + Math.random() * 0.26, stopT: 0, honkAt: -1, blockT: 0, wait: 0, stuck: 0, sigW: 0, sigHold: false, rv: 0, ot: null, otW: 0, otNext: 0, gap: 1e9,
      yaw: 0, roll: 0, col: pickW(ty.colObjs), age: 0, blocker: null,
    });
    if (ty.mono) onPavement(v, Math.random() < PAVEMENT_SHARE);   // (not a lookout of the gags: those are v.look)
    extendRoute(v);
    if (v.route.length < 2 && e.len < 40) return false;
    vs.push(v); counts[name] = (counts[name] || 0) + 1;
    return true;
  }
  let busCand = [], busStopCand = [], nextCoach = 0, nextBus = 0, target = 30;
  function rebuildBusCandidates(cx, cz) {
    busCand.length = 0; busStopCand.length = 0;
    for (const pl of PLANS) for (let i = 0; i < pl.edges.length; i++) {
      const e = pl.edges[i], dx = (NX[e.a] + NX[e.b]) / 2 - cx, dz = (NZ[e.a] + NZ[e.b]) / 2 - cz, d2 = dx * dx + dz * dz;
      if (!e.dead && d2 > R_SPAWN_MIN * R_SPAWN_MIN && d2 < R_SPAWN_MAX * R_SPAWN_MAX && e.len > 14) { busCand.push([pl, i]); if (pl.stops.some(st => st.i > i && st.i <= i + 2)) busStopCand.push([pl, i]); }
    }
  }
  function trySpawnBus(name = 'bus', cands = null) {   // cands: [plan, edge index] pairs to choose from instead of the bus lines (the tourist carrozze)
    if (!cands && !busCand.length) return false;
    const list = cands || (name === 'bus' && busStopCand.length && Math.random() < 0.7 ? busStopCand : busCand); // most buses start a little before a stop
    const [pl, i] = list[(Math.random() * list.length) | 0], e = pl.edges[i];
    if (name === 'tourCoach' && (e.w < 6.5 || e.len < 18 || e.ped)) return false;
    const ty = name === 'bus' && ((pl.old ??= ROWS[pl.row]?.ref === '806') || Math.random() < 0.2) ? TYPES.busOld : TYPES[name];   // the 806 is always the old cream bus, and one in five elsewhere
    const t = ty.L * 0.5 + 1 + Math.random() * Math.max(0, e.len - ty.L - 2);
    const x = NX[e.a] + e.dx * t + e.rx * Math.min(e.w / 4, 2.6), z = NZ[e.a] + e.dz * t + e.rz * Math.min(e.w / 4, 2.6);
    const dc = hyp2(x - camera.position.x, z - camera.position.z);
    if (dc < R_SPAWN_MIN || hyp2(x - car.x, z - car.z) < 25) return false;
    if (dc < R_FAR && inView(x, groundY(x, z) + 1.5, z, 9)) return false;
    if (dc > R_KEEP_UNSEEN - 10 && !inView(x, groundY(x, z) + 1.5, z, 9)) return false;
    for (const o of vs) if (hyp2(o.x - x, o.z - z) < (ty.L + o.ty.L) * 0.5 + 5) return false;
    let si = 0; while (si < pl.stops.length && (pl.stops[si].i < i || (pl.stops[si].i === i && pl.stops[si].t < t + 8))) si++;
    const v = vehicleRecord({
      ambient:true, id: ++nextId, ty, name, x, z, h: Math.atan2(e.dx, e.dz), v: Math.min(e.v * ty.vf, ty.vcap) * 0.7, ex: 0, ez: 0, route: [e], t, pref: 1,
      lat: 0, latT: 0, drv: 0.92 + Math.random() * 0.16, stopT: 0, honkAt: -1, blockT: 0, wait: 0, stuck: 0, sigW: 0, sigHold: false, rv: 0, ot: null, otW: 0, otNext: 0, gap: 1e9, yaw: 0, roll: 0,
      col: pickW(ty.colObjs), age: 0, blocker: null, plan: pl, cur: i, pidx: i, si: name === 'bus' ? si : pl.stops.length, dwell: 0,
    });
    // Start on a verified bus corridor, then choose turns freely.
    if (name === 'tourCoach') v.plan = null;
    extendRoute(v); vs.push(v); counts[name] = (counts[name] || 0) + 1;
    return v;
  }
  // The person on a monopattino is a sprite of the crowd (src/streetlife/pedestrians.js spawnRider), standing on the deck with its feet at the deck's height, placed each frame where writeInstances puts the scooter
  // (the same look-ahead of the step, the kerb lift, a bridge deck, the height of a flight) and facing the way it points; it goes with the scooter, flying included, and is gone when the scooter is.
  // The driver of a vespa is a sprite of the crowd too, in the same pose, seated: far enough back for the soles to rest on the floor behind the leg shield (0.33 above the ground) and the fists to close on the grips (1.0 up, 0.45 ahead of the middle).
  const RIDER_DECK = 0.19, RIDER_BACK = -0.04, VESPA_DECK = 0.36, VESPA_BACK = 0.18;
  function placeRider(v, o) {
    o.standingRide = v.ty.model === 'monopattino';
    const ty = v.ty, mono = ty.model === 'monopattino', c = Math.cos(v.h), s = Math.sin(v.h), ahead = (v.fly || v.street ? 0 : v.v * acc) + (ty.rdZ !== undefined ? ty.rdZ : -(mono ? RIDER_BACK : VESPA_BACK)), px = v.x + s * ahead, pz = v.z + c * ahead;
    const dk = v.route[0] && v.route[0].br ? topY(px, pz) : NaN;
    o.x = px; o.z = pz; o.y = (dk === dk ? dk : groundY(px, pz)) + (v.fly ? v.fly.y : 0) + (v.ky || 0) + (ty.rdY !== undefined ? ty.rdY : mono ? RIDER_DECK : VESPA_DECK); o.th = v.h;
  }
  const onPavement = (v, pavy) => Object.assign(v, { amb: true, pavy, pavO: 0, pavD: 0, pavDT: 0, pavNext: 0, sideT: 0, walkNo: 0, ky: 0 });
  // The shared traffic goes through this one, so it does not wait for the shared traffic either.
  const goesThrough = v => v.ignored && (v.exitTail || v.throughUntil > 0);
  function giveRider(v) { if (v.rid === undefined) v.rid = -1; if (v.rid < 0) { v.rid = peds.spawnRider(v.x, v.z, v.rf || (v.rf = o => placeRider(v, o)), v.ty.riderV, v.streetId); } }
  function removeAt(i) {
    const v = vs[i];
    if (v.exitReservation) v.exitReservation.pending = false;
    if (v.rid > 0) peds.remove(v.rid);
    v.dead = true; counts[v.name]--; vs[i] = vs[vs.length - 1]; vs.pop();
  }

  // ---------- driving ----------
  // Do the two paths through the junction cross or merge? Each path is a polyline in-lane, through
  // the node, out-lane (lane offsets from the road widths).
  const baseOff = e => e.ow ? (e.w < 7 ? 0.55 : 0) : Math.min(e.w / 4, 2.6);
  const PA = new Float64Array(6), PB = new Float64Array(6);
  function path(e, en, P) {
    const n = e.b, oi = baseOff(e), oo = en ? baseOff(en) : oi, ox = en ? en.dx : e.dx, oz = en ? en.dz : e.dz, orx = en ? en.rx : e.rx, orz = en ? en.rz : e.rz;
    P[0] = NX[n] - e.dx * 9 + e.rx * oi; P[1] = NZ[n] - e.dz * 9 + e.rz * oi;
    P[2] = NX[n] + (e.rx * oi + orx * oo) * 0.5; P[3] = NZ[n] + (e.rz * oi + orz * oo) * 0.5;
    P[4] = NX[n] + ox * 9 + orx * oo; P[5] = NZ[n] + oz * 9 + orz * oo;
  }
  const ccw = (ax, az, bx, bz, cx, cz) => (cz - az) * (bx - ax) > (bz - az) * (cx - ax);
  const segX = (a, i, b, j) => ccw(a[i], a[i + 1], b[j], b[j + 1], b[j + 2], b[j + 3]) !== ccw(a[i + 2], a[i + 3], b[j], b[j + 1], b[j + 2], b[j + 3]) &&
    ccw(a[i], a[i + 1], a[i + 2], a[i + 3], b[j], b[j + 1]) !== ccw(a[i], a[i + 1], a[i + 2], a[i + 3], b[j + 2], b[j + 3]);
  function pathsCross(e, en, oe, ot) {
    if (en && ot && en === ot) return true; // merging into the same road
    path(e, en, PA); path(oe, ot, PB);
    for (let i = 0; i < 4; i += 2) for (let j = 0; j < 4; j += 2) if (segX(PA, i, PB, j)) return true;
    return false;
  }
  const S = v => v.jamT || 0;   // jam time (integrate): unlike stuck it is not reset by a moment's creep, so a breaker that lets a vehicle go keeps letting it go until it has moved
  function mustHold(v, e, rem, exitSpace) {
    const n = e.b, ty = v.ty, sg = e.sg;   // sg: the junction is signalled, and the light is green for this vehicle (red and amber stop it before it gets here)
    if (NDEG[n] < 3 || goesThrough(v)) return false;
    if (sg ? S(v) > 3.5 : v.wait > 9) return false;               // gridlock breaker (at a signal: stopped for 3.5 s on green, the green is not to be wasted)
    const gh = v.ghost && v.ghost.until > time ? v.ghost.set : v.pass ? v.pass.past : null;
    if (exitSpace < ty.L + 1.2 && v.wait < 2 && !(gh && gh.has(v.exitO))) { v.why2 = v.exitO; return true; } // keep the box clear, briefly
    const occ = NOCC[n]; if (!occ) return false;
    const en = v.route[1];
    const eager = v.wait > 2.5;
    for (let i = 0; i < occ.length; i++) {
      const o = occ[i]; if (o === v || (gh && gh.has(o))) continue;
      const oe = o.route[0];
      if (oe.b !== n) { // already past the node and still inside it
        if (oe.a === n && o.t < 4.5 && oe !== en && o.v > 0.3 && Math.abs(oe.dx * e.dx + oe.dz * e.dz) < 0.75 && v.wait < 6) { v.why2 = o; return true; }
        continue;
      }
      if (oe === e) continue;
      const remO = oe.len - o.t, ot = o.route[1];
      if (o.sigHold) continue;                                          // it waits at its red light: it is not coming
      if (remO > 3 && remO / Math.max(o.v, 2.5) > 3.8) continue;       // far away
      if (!pathsCross(e, en, oe, ot)) continue;                         // nothing to give way to
      if (remO < 2.5 && (o.v > 0.3 || remO < 1.2)) { if (!eager) { v.why2 = o; return true; } continue; } // it is in the box already
      if (eager) continue;
      if (sg) {   // the other phases wait at their lights; what is left is this phase's own turns: straight on goes before a turn across it, otherwise first come
        const og = oe.sg; if (og && og.g !== sg.g) continue;
        const vs = !en || e.dx * en.dx + e.dz * en.dz > 0.85, os = !ot || oe.dx * ot.dx + oe.dz * ot.dz > 0.85;
        if (vs && !os) continue;
        if (!vs && os) { v.why2 = o; return true; }
        const d = (remO / Math.max(o.v, 2.5) - o.wait) - (rem / Math.max(v.v, 2.5) - v.wait);
        if (d < -0.4 || (d < 0.4 && o.id < v.id)) { v.why2 = o; return true; }
        continue;
      }
      const rightDot = oe.dx * e.rx + oe.dz * e.rz;
      if (oe.rank > e.rank) { v.why2 = o; return true; }
      if (oe.rank === e.rank) { // first come first served, the right-hand rule breaks ties
        const d = (remO / Math.max(o.v, 2.5) - o.wait) - (rem / Math.max(v.v, 2.5) - v.wait);
        if (yieldAtTie(d, rightDot, v.id, o.id)) { v.why2 = o; return true; }
      }
    }
    return false;
  }

  // ---------- going round a stopped obstacle ----------
  // In Palermo nobody waits behind a double-parked car or an Ape that has stopped: after a beat (and often a horn) they pull out round it. The first vehicle stopped right
  // behind something that will stand there a while (stopped) asks planOt for a way round: on a two-way road through the oncoming lane, on a one-way road on whichever side
  // has room. There is none when the asphalt is too narrow, a parked car, a wall or someone on foot is in the way, the oncoming lane is not clear for long enough, or there
  // is no free room to get back into its lane past the obstacle before the next junction (so it never jumps a queue at a light or a give-way: the queue is in that room).
  // Anything stopped in that room is gone round in the same go. v.ot then holds the manoeuvre (stepOt): ph 0 backs off a metre or two when it stopped too close to swing
  // out, 1 out and past (it gives up while its nose is not yet past the obstacle if the oncoming lane fills or the obstacle moves off), 2 back into its lane.
  let pStill = 0;   // seconds the lapa has stood still
  const OT = { tried: 0, started: 0, done: 0, aborted: 0, why: {}, no: {} };   // (?debug: traffic.debug.OT; why: the reasons for giving up, counted)
  const otGiveUp = k => { OT.aborted++; OT.why[k] = (OT.why[k] || 0) + 1; };
  const otNo = k => { OT.no[k] = (OT.no[k] || 0) + 1; return null; };   // (why a look for a way round found none, counted)
  const oX = o => o === 'player' ? car.x : o.x, oZ = o => o === 'player' ? car.z : o.z, oV = o => o === 'player' ? hyp2(car.vx, car.vz) : o.v;
  const otExt = (o, dx, dz) => {   // half extents along and across a road of direction (dx, dz)
    const h = o === 'player' ? car.th : o.h, hl = o === 'player' ? (car.foot || FOOT).hl : o.ty.L / 2, hw = o === 'player' ? (car.foot || FOOT).hw : o.ty.W / 2;
    const cj = Math.abs(Math.sin(h) * dx + Math.cos(h) * dz), sj = Math.sqrt(Math.max(0, 1 - cj * cj));
    return [cj * hl + sj * hw, sj * hl + cj * hw];
  };
  function stopped(o) {   // it will stand there a while: the lapa still for 3 s, a double-parked car, a bus at its stop, a vehicle stood for 8 s with nothing in front of it
    if (o === 'player') return pStill > 3;
    if (o.fly || o.cop || o.ot) return false;
    if (o.hold2 === 2 || o.dwell > 0) return true;
    return o.v < 0.3 && S(o) > 8 && !o.sigHold && !o.hold && o.gap > 8 && !!o.route[1];
  }
  function laneFree(v, p, short) {   // nothing in the strip it passes along: oncoming that would get there before it is back in, anything ahead in the strip, anything coming up fast behind
    const ty = v.ty, L2 = ty.L / 2, tv = (v.x - p.ax) * p.dx + (v.z - p.az) * p.dz, end = p.front + ty.L + 3 - tv, T = short ? (p.front + 2 - tv) / 3 + 1 : end / 3 + 2;   // (short: already on its way out, is it still worth going on)
    const inWay = (x, z, h, sp, hl0, hw0) => {
      const a = (x - p.ax) * p.dx + (z - p.az) * p.dz - tv, b = (x - p.ax) * p.rx + (z - p.az) * p.rz;
      const cj0 = Math.sin(h) * p.dx + Math.cos(h) * p.dz, cj = Math.abs(cj0), sj = Math.sqrt(Math.max(0, 1 - cj * cj)), ha = cj * hl0 + sj * hw0, hw = sj * hl0 + cj * hw0;
      if (Math.abs(b - p.lat) >= hw + ty.W / 2 + 0.4) return false;
      if (cj0 < -0.3) return a + ha > -L2 && a - ha < (short ? p.front + 2 - tv : end) + sp * T + 6;
      if (a + ha < -L2) return cj0 > 0.3 && sp > 1.5 && a + ha > -L2 - (p.turn ? 1 + sp * sp * .12 : 3 + sp * 2.5);   // (a queue standing behind it is not in its way; after six seconds of letting them by, nor is one that can still brake)
      return !(p.turn && cj0 > .7 && sp > 1) && a - ha < end + 2;
    };
    for (let i = 0; i < vs.length; i++) {
      const o = vs[i]; if (o === v || p.o.includes(o)) continue;
      if (Math.abs(o.x - v.x) > 110 || Math.abs(o.z - v.z) > 110) continue;
      if (inWay(o.x, o.z, o.h, o.v, o.ty.L / 2, o.ty.W / 2)) return false;
    }
    return p.o.includes('player') || !inWay(car.x, car.z, car.th, hyp2(car.vx, car.vz), (car.foot || FOOT).hl, (car.foot || FOOT).hw);
  }
  // Would a bus still get past, on one side or the other, if this vehicle stopped here? Between the parked cars and the edges of the road.
  function wayRound(v) {
    const e = v.route[0], half = e.w / 2, own = (v.x - NX[e.a]) * e.rx + (v.z - NZ[e.a]) * e.rz;
    let left = -half, right = half;
    const n = avoidance.near(v.x, v.z, v.ty.L / 2 + 9, PK_NEAR, true);
    for (let i = 0; i < n; i++) {
      const c = PK_NEAR[i], al = (c.x - v.x) * e.dx + (c.z - v.z) * e.dz, lat = (c.x - NX[e.a]) * e.rx + (c.z - NZ[e.a]) * e.rz;
      const cj = Math.abs(Math.sin(c.rot) * e.dx + Math.cos(c.rot) * e.dz), sj = Math.sqrt(Math.max(0, 1 - cj * cj));
      if (al < -v.ty.L / 2 - 6 - c.sp.L / 2 || al > v.ty.L / 2 + 14 + c.sp.L / 2) continue;
      const w = sj * c.sp.L / 2 + cj * c.sp.W / 2;
      if (lat < own) left = Math.max(left, lat + w); else right = Math.min(right, lat - w);
    }
    return Math.max(own - v.ty.W / 2 - left, right - own - v.ty.W / 2) > 3.1;
  }
  // Does anybody come the other way within the 28 m it takes to go round a parked car? One that stands there may be waiting for this one.
  function oncoming(v, e0, nearby, indexed) {
    for (let k = 0; k < nearby; k++) {
      const o = vs[indexed ? drivers.ids[k] : k]; if (o === v || o.dead || o.fly || o.v < .5) continue;
      const dx = o.x - v.x, dz = o.z - v.z, al = dx * e0.dx + dz * e0.dz;
      if (al < 0 || al > 28 || Math.abs(dx * e0.rx + dz * e0.rz) > e0.w) continue;
      if (Math.sin(o.h) * e0.dx + Math.cos(o.h) * e0.dz < -.5) return true;
    }
    return false;
  }
  function planOt(v, e0, o0) {
    OT.tried++; v.backFor = 0;
    const turn = v.otW > 6;   // it has let the others by long enough: closer past, and not put off by who drives on ahead of it or can still brake behind it
    const ty = v.ty, L2 = ty.L / 2, ax = NX[e0.a], az = NZ[e0.a], dx = e0.dx, dz = e0.dz, rx = e0.rx, rz = e0.rz, own = laneOff(e0, v), tv = v.t;
    // back in before the next junction and its stop line (or the one after, when the road only bends at a vertex)
    const n = e0.b, e1 = v.route[1];
    let lim = e0.len - Math.max(NBOX[n], 2) - 2 - (e0.sg ? STOP_BACK : 0);
    if (e1 && NDEG[n] === 2 && e1.dx * dx + e1.dz * dz > 0.94 && e1.ow === e0.ow) lim = e0.len + e1.len - Math.max(NBOX[e1.b], 2) - 2 - (e1.sg ? STOP_BACK : 0);
    // the obstacle, and whatever else stands in its lane in the room it needs to get back in: stopped, it is gone round too; anything else, there is no way back in
    const set = [o0];
    let back = 1e9, front = -1e9, lo = 1e9, hi = -1e9;
    const take = o => { const [ha, hw] = otExt(o, dx, dz), c = (oX(o) - ax) * dx + (oZ(o) - az) * dz, l = (oX(o) - ax) * rx + (oZ(o) - az) * rz;
      back = Math.min(back, c - ha); front = Math.max(front, c + ha); lo = Math.min(lo, l - hw); hi = Math.max(hi, l + hw); };
    take(o0);
    for (let it = 0; ; it++) {
      let add = null, bad = false;
      const chk = o => {
        if (set.includes(o)) return 0;
        const ox = oX(o), oz = oZ(o); if (Math.abs(ox - v.x) > 80 || Math.abs(oz - v.z) > 80) return 0;
        const [ha, hw] = otExt(o, dx, dz), c = (ox - ax) * dx + (oz - az) * dz, l = (ox - ax) * rx + (oz - az) * rz;
        if (c - ha > front + ty.L + 4 || c + ha < front - 0.5) return 0;
        if (l + hw < own - ty.W / 2 - 0.3 || l - hw > own + ty.W / 2 + 0.3) return 0;
        if (stopped(o)) { add = o; return 1; }
        if (turn && o !== 'player' && o.v > 1 && Math.sin(o.h) * dx + Math.cos(o.h) * dz > .7) return 0;
        bad = true; return -1;
      };
      for (let i = 0; i < vs.length && !add && !bad; i++) if (vs[i] !== v) chk(vs[i]);
      if (!add && !bad) chk('player');
      if (bad || (add && it >= 3)) return otNo('queue');
      if (!add) break;
      set.push(add); take(add);
    }
    if (!busPassWindow(set, front - tv, ty.L)) return otNo('departing');
    if (front + ty.L + 4 > lim) return otNo('junction');
    if (back - tv - L2 < 1.2 && !roomBehind(v)) { v.backFor = 2; return otNo('close'); }   // (who stands right behind it backs up: react)
    // which side: the oncoming lane on a two-way road, either on a one-way road; on the asphalt with a margin from the kerb
    const hwR = e0.w / 2 - 0.3, clear = turn ? .35 : .7, left = lo - clear - ty.W / 2, right = hi + clear + ty.W / 2;   // (0.7 m clear of it: a car at an angle sticks out)
    const sides = [];
    if (left - ty.W / 2 >= -hwR) sides.push(left);
    if (e0.ow && right + ty.W / 2 <= hwR) sides.push(right);
    if (sides.length === 2 && Math.abs(sides[1] - own) < Math.abs(sides[0] - own)) sides.reverse();
    const s0 = tv - L2, s1 = front + ty.L + 3, mid = (s0 + s1) / 2;
    next: for (const lat of sides) {
      // parked cars along the strip
      const nc = avoidance.near(ax + dx * mid + rx * lat, az + dz * mid + rz * lat, (s1 - s0) / 2 + 4, PK_NEAR, true);
      for (let ci = 0; ci < nc; ci++) {
        const c = PK_NEAR[ci]; if (c.of === v) continue;
        const oa = (c.x - ax) * dx + (c.z - az) * dz, ol = (c.x - ax) * rx + (c.z - az) * rz;
        // Either projection is at most the half diagonal. Reject cars
        // outside the passing strip before evaluating their orientation.
        const extent = (c.sp.L + c.sp.W) * .5 + 1e-6;
        if (oa + extent < s0 || oa - extent > s1 || Math.abs(ol - lat) > extent + ty.W / 2 + .25) continue;
        const sn = Math.sin(c.rot), cs = Math.cos(c.rot);
        const cj = Math.abs(sn * dx + cs * dz), sj = Math.abs(sn * rx + cs * rz);
        if (oa + cj * c.sp.L / 2 + sj * c.sp.W / 2 < s0 || oa - cj * c.sp.L / 2 - sj * c.sp.W / 2 > s1) continue;
        if (Math.abs(ol - lat) < sj * c.sp.L / 2 + cj * c.sp.W / 2 + ty.W / 2 + 0.25) { otNo('parked'); continue next; }
      }
      // walls (the road widths of the map are not always right), and people on foot
      const r = ty.W / 2 + 0.25;
      let ok = true;
      for (let s = s0; s <= s1 + 0.01 && ok; s += 2) {
        const px = ax + dx * s + rx * lat, pz = az + dz * s + rz * lat;
        walls2d.query(px - r, pz - r, px + r, pz + r, seg => { if (!ok || seg.lv !== undefined) return; const q = closestOnSeg(px, pz, seg); if (hyp2(px - q[0], pz - q[1]) < r) ok = false; });
        if (ok && peds && peds.near(px, pz, r + 0.8) > 0) ok = false;
      }
      if (ok && peds) for (const sc of gags.scenes) for (const id of [sc.ida, sc.idb]) {   // the drivers of a double-parking quarrel, out on the road
        const i = id > 0 && sc.state !== 'done' ? peds.info(id) : null; if (!i) continue;
        const a = (i.x - ax) * dx + (i.z - az) * dz, b = (i.x - ax) * rx + (i.z - az) * rz;
        if (a > s0 - 1 && a < s1 + 1 && Math.abs(b - lat) < r + 0.8) ok = false;
      }
      if (!ok) { otNo('wall/foot'); continue; }
      const p = { o: set, lat, ax, az, dx, dz, rx, rz, back, front, ph: back - tv - L2 < 3 ? 0 : 1, t0: time, tb: time, com: false, vmax: 2.5, st: 0, backs: 0, re: false, turn };
      if (!laneFree(v, p)) { otNo('lane'); continue; }
      return p;
    }
    return sides.length ? null : otNo('narrow');
  }
  function circGap(v, o, ahead) {   // the least distance between the collision circles of v (moved ahead metres on) and of o (the lapa: its two circles)
    const s = Math.sin(v.h), c = Math.cos(v.h), vx = v.x + s * ahead, vz = v.z + c * ahead, pl = o === 'player', os = Math.sin(pl ? car.th : o.h), oc = Math.cos(pl ? car.th : o.h), oc2 = pl ? null : o.ty.circ, F = car.foot || FOOT;
    let m = 1e9;
    for (const [zo, r] of v.ty.circ) for (let j = 0, nj = pl ? F.a.length : oc2.length; j < nj; j++) {
      const zo2 = pl ? F.a[j] : oc2[j][0], r2 = pl ? F.r : oc2[j][1], ox = (pl ? car.x : o.x) + os * zo2, oz = (pl ? car.z : o.z) + oc * zo2;
      const d = hyp2(vx + s * zo - ox, vz + c * zo - oz) - r - r2; if (d < m) m = d;
    }
    return m;
  }
  function swingGap(v, o) {   // how far v may go on along its present heading before it comes within 0.08 m of o (its collision circles: a little fat at the corners)
    for (let s = 0; s <= 3; s += 0.25) if (circGap(v, o, s) < 0.08) return s;
    return 99;
  }
  const otTouch = (v, p) => { let m = 1e9; for (const o of p.o) if (o === 'player' || !o.dead) m = Math.min(m, circGap(v, o, 0)); return m; };
  function roomBehind(v) {   // room to back off a little: not into the junction behind, the vehicle behind or the lapa
    const e = v.route[0], L2 = v.ty.L / 2;
    if (v.t - L2 < 2.5) return false;
    for (const o of e.veh) if (o !== v && o.t < v.t && v.t - L2 - (o.t + o.ty.L / 2) < 1.2) return false;
    const dx = car.x - v.x, dz = car.z - v.z, fx = Math.sin(v.h), fz = Math.cos(v.h), al = dx * fx + dz * fz;
    return !(al < 0 && al > -(L2 + 2 + (car.foot || FOOT).hl) && Math.abs(dx * fz - dz * fx) < 1.25 + (car.foot || FOOT).hw);
  }
  function stepOt(v, p) {   // false: done or given up (v.ot is cleared)
    const L2 = v.ty.L / 2;
    if (time - p.t0 > 25) { otGiveUp('time'); return false; }
    const vA = (v.x - p.ax) * p.dx + (v.z - p.az) * p.dz;
    if (p.ph === 0) {
      const gap = p.back - vA - L2, room = roomBehind(v);
      if (p.re ? time - p.tb > 1.5 || !room || otTouch(v, p) > 0.7 : gap >= 3.6 || time - p.tb > 3 || !room) {
        if (!p.re && gap < 1.2) { otGiveUp('close'); v.otNext = time + 3; return false; }
        p.ph = 1; p.st = 0;
      } else v.rv = 0.9;
      return true;
    }
    if (p.ph === 1) {
      if (v.v < 0.1 && (v.parkingGap < .05 || otTouch(v, p) < 0.2)) {   // stuck with a corner against it: back off a little and try again, twice at most
        if (!p.st) p.st = time;
        else if (time - p.st > 1.5) { if (++p.backs > 2) { otGiveUp('stall'); v.otNext = time + 4; return false; } p.ph = 0; p.re = true; p.tb = time; return true; }
      } else p.st = 0;
      p.vmax = vA - L2 > p.back ? 7 : 2.5;   // slowly until its tail is past the obstacle's
      if (!p.com) {
        if (vA + L2 > p.back - 0.8) p.com = true;   // up to it with the nose out: it goes
        else {
          let gone = false; for (const o of p.o) if (o !== 'player' && (o.dead || o.fly)) gone = true; else if (oV(o) > 1) gone = true;
          if (gone || ((stepN + v.id) % 3 === 0 && !laneFree(v, p, true))) { otGiveUp(gone ? 'moved' : 'lane'); v.otNext = time + 2; return false; }
        }
      }
      if (vA - L2 > p.front + 1.2) p.ph = 2;
      return true;
    }
    if (Math.abs(v.lat) < 0.3 || vA - L2 > p.front + 25) { OT.done++; return false; }
    return true;
  }

  // ---------- riders on the pavement ----------
  // A rider that keeps to the pavement stays on its road edge and sits further out sideways: pavementLine finds the line beside the road where the walking mask (src/streetlife/pedestrians.js)
  // says pavement under the rider and for a few metres ahead, and the rider eases out to it and back to its lane like any other sideways move. Where the mask has no pavement (it ends,
  // a side street, a wall, a tile whose mask is not drawn yet) the line is 0 and the rider is back in the lane before it gets there. (The widths of the graph's edges are not the
  // roads' real ones, so the pavement is looked for in the mask, not at the edge's width.)
  const PAVE_REACH = 11, PAVE_AHEAD = 16, PAVE_GAP = 8, PAVE_SIDE = [-0.3, 0, 0.3];   // how far out from the centre line to look for it, how far ahead the line must hold, the longest break in it that is ridden across, and the width that must be clear
  // is the pavement under the line l (metres across the edge) at s metres along it, with the width of the rider clear?
  const paveAt = (e0, ax, az, s, l) => {
    for (let q = 0; q < 3; q++) if (!peds.pavementAt(ax + e0.dx * s + e0.rx * (l + PAVE_SIDE[q]), az + e0.dz * s + e0.rz * (l + PAVE_SIDE[q]))) return false;
    return true;
  };
  function pavementLine(v, e0) {
    if (e0.br || e0.ped || !peds) return 0;   // (a pedestrian street is all pavement: the rider is among the people in its lane)
    const side = laneOff(e0, v) < 0 ? -1 : 1, ax = NX[e0.a] + e0.dx * v.t, az = NZ[e0.a] + e0.dz * v.t;
    let a = 0, o = 0;   // where the nearest pavement on that side starts, and where it ends
    for (let l = 0.5; l <= PAVE_REACH && !a; l += 0.5) if (peds.pavementAt(ax + e0.rx * side * l, az + e0.rz * side * l)) a = l;
    if (a) {
      let b = a; while (b < PAVE_REACH + 3 && peds.pavementAt(ax + e0.rx * side * (b + 0.5), az + e0.rz * side * (b + 0.5))) b += 0.5;
      o = side * (a + Math.min(1, (b - a) / 2));   // a metre in from the kerb, or the middle of a narrow one
    } else if (v.pavO * side > 0) o = v.pavO;   // none under it: it is in a break of the pavement (a side street's mouth), and keeps its line if the pavement is there again soon
    if (!o) return 0;
    let gap = 0;
    for (let s = 0.5; s <= PAVE_AHEAD; s++) {
      if (paveAt(e0, ax, az, s, o)) gap = 0; else if (++gap >= PAVE_GAP) return 0;
    }
    return o;
  }
  // The rider's way round a person on its line: a line a little to either side that is pavement all the way past them and has nobody on it. 0 when there is none.
  const GO_ROUND = [0.6, -0.6, 1.2, -1.2, 1.8, -1.8];
  function lineRound(v, e0, fx, fz, len, half) {
    const ax = NX[e0.a] + e0.dx * v.t, az = NZ[e0.a] + e0.dz * v.t, lc = (v.x - NX[e0.a]) * e0.rx + (v.z - NZ[e0.a]) * e0.rz;
    for (const k of GO_ROUND) {
      const l = v.pavO + k;
      if (!(paveAt(e0, ax, az, 0.5, l) && paveAt(e0, ax, az, len * 0.5, l) && paveAt(e0, ax, az, len + 1.5, l)) || !(paveAt(e0, ax, az, 0.5, l + 0.3 * Math.sign(k)) && paveAt(e0, ax, az, len + 1.5, l + 0.3 * Math.sign(k)))) continue;   // (and a little more room on the side of the kerb or the wall)
      if (peds.walkerAhead(v.x + e0.rx * (l - lc), v.z + e0.rz * (l - lc), fx, fz, len, half, v) >= 1e9) return l;
    }
    return 0;
  }
  function pavement(v, e0) {
    if (time >= v.pavNext || e0 !== v.pavE) { if (e0 !== v.pavE) v.pavD = 0; v.pavNext = time + 0.3; v.pavE = e0; v.pavO = pavementLine(v, e0); }   // (a line round a person is across the old edge: not kept onto the next)
    if (v.pavD && (!v.pavO || time >= v.pavDT)) v.pavD = 0;   // back to the line once it is past
    v.pav = v.pavO !== 0 && Math.abs((v.x - NX[e0.a]) * e0.rx + (v.z - NZ[e0.a]) * e0.rz - (v.pavD || v.pavO)) < 0.5;   // on it, not just on its way there: only then it is out of the road's queues and keeps the pavement's pace
  }

  // Drivers decide serially before any vehicle moves. Reuse the leader
  // calculation instead of allocating a closure for every driver every tick.
  const leader = { minI: 0, minGap: 1e9, blocker: null };
  function interact(state, ty, sp, sab, ot, gap, vl, o) {
    if (o && !ot && (o === 'player' ? pStill > 3 : o.hold2 === 2 || o.dwell > 0)) gap -= 2;   // stop two metres further back from what will stand there a while: room to pull out round it
    const sStar = ty.s0 + Math.max(0, sp * ty.T + sp * (sp - vl) / sab), g = gap > 0.05 ? gap : 0.05;
    const term = -ty.a * (sStar / g) * (sStar / g);
    if (term < state.minI) state.minI = term;
    if (gap < state.minGap) { state.minGap = gap; state.blocker = o; }
  }
  function control(v, dt, slot) {
    v.bodyGap=Infinity;
    const ty = v.ty, route = v.route, e0 = route[0], rem = e0.len - v.t, L2 = ty.L / 2;
    const sp = v.v, a = ty.a, b = ty.b, sab = 2 * Math.sqrt(a * b);
    v.rv = 0;
    if (v.pavy) pavement(v, e0);
    const bo = v.boost || 1; // police and scared lookouts drive faster than the road allows
    let v0 = Math.min(e0.v * ty.vf * v.drv * bo, ty.vcap * bo);
    const vbase = v0;
    let dist = rem;
    for (let k = 0; k + 1 < route.length; k++) {
      const ek = route[k], en = route[k + 1];
      const factor = v.turns[k];
      let vt = factor === 0 ? 99 : Math.max(3.2, vbase * factor);
      // Short OSM links often split an approach just before a give-way.
      // Look through them so braking starts before the last link.
      if (ek.slowJ && !ek.sg && !v.cop?.pursue) vt = Math.min(vt, ek.giveWay ? 5.5 : 7.5);
      vt = Math.min(vt, en.v * ty.vf * 1.05 * bo, ty.vcap * bo);
      v0 = Math.min(v0, Math.sqrt(vt * vt + (ty.bus ? 3.6 : 6) * Math.max(0, dist - L2)));
      dist += en.len;
      if (dist > 70) break;
    }
    if (v.hornT > 0) { v.hornT -= dt; v0 *= 0.55; }
    if (v.pav) v0 = Math.min(v0, v.reckless ? RECKLESS_SPEED : v.pavD ? PAVEMENT_PASS_SPEED : PAVEMENT_SPEED);   // reckless: the civic offence of src/jobs/job-civic.js
    v0 = Math.max(v0, 0.6);
    if (v.hold2) { v.acc = v.hold2 === 2 ? -Math.min(b * 2.2, sp * 4 + 1) : -clamp(sp * 1.1 + 0.6, 0, 4.5); return; } // double-parked (src/traffic/gags.js): 1 pulling up, 2 stopped
    if (v.stopT > 0) { v.acc = -Math.min(b * 2.2, sp * 4 + 1); return; }
    if (v.dwell > 0) {
      v.dwell -= dt;
      if (v.dwell <= 0) {
        // A pass may still be underway if a driver slowed mid-manoeuvre.
        // Let them merge first, with a bounded extension for stalled traffic.
        const limit = v.departLimit;
        if (time < limit && vs.some(o => o.ot?.com && o.ot.o.includes(v))) v.dwell = 0.25;
        else v.si++;
      }
      v.acc = -Math.min(b * 2.2, sp * 4 + 1); return;
    }

    leader.minI = 0; leader.minGap = 1e9; leader.blocker = null;
    let exitSpace = 1e9;
    const filt = ty.scooter && v.filtO && Math.abs(v.lat) > 1.0;
    const ot = v.ot && v.ot.ph ? v.ot.o : null;   // going round these (planOt): not leaders on the route, and close up to them while the nose swings out
    // leaders along the route
    const gh = v.ghost && v.ghost.until > time ? v.ghost.set : v.pass ? v.pass.past : null;   // a deadlock being broken (unjam): the vehicles of the knot do not see one another for a moment
    const leaving = goesThrough(v);
    let base = -v.t;
    for (let k = 0; k < route.length && k < 3 && !v.pav; k++) {   // (a rider on the pavement has no leader in the road)
      const list = route[k].veh;
      for (let i = 0; i < list.length; i++) {
        const o = list[i]; if (o === v) continue;
        const d = base + o.t;
        if (k === 0 && d <= 0) continue;
        if (gh && gh.has(o) || leaving && o.street || o.held) continue;   // (held: gone round like a parked car, below)
        if (k === 1 && o.v < 2 && o.t - o.ty.L / 2 < exitSpace) { exitSpace = o.t - o.ty.L / 2; v.exitO = o; } // free room past the node
        if ((filt && o === v.filtO) || (o.hold && o.why2 === v) || (v.stuck > 20 && o.stuck > 10 && !o.qP) || (ot && ot.includes(o))) continue;
        interact(leader, ty, sp, sab, ot, d - L2 - o.ty.L / 2, o.v, o);
      }
      base = k === 0 ? rem : base + route[k].len;
    }
    // leaders and obstacles in the forward corridor (crossers, merging traffic)
    const fx = forward.sin[slot], fz = forward.cos[slot], rx = -fz, rz = fx;
    const reach = 6 + sp * 1.4;
    const nearby = indexed ? drivers.near(v.x, v.z) : vs.length;
    for (let k = 0; k < nearby; k++) {
      const i = indexed ? drivers.ids[k] : k;
      const dx = PX[i] - v.x, dz = PZ[i] - v.z;
      if (dx > 30 || dx < -30 || dz > 30 || dz < -30) continue;
      const o = vs[i]; if (o === v || (o.fly && o.fly.y > 2.6) || leaving && o.street || o.held) continue;
      const al = dx * fx + dz * fz; if (al <= 0 || al > reach + L2 + o.ty.L / 2) continue;
      const lt = dx * rx + dz * rz;
      if (Math.abs(lt) > o.ty.halfDiagonal + ty.W / 2 + .15) continue;
      const ofx = forward.sin[i], ofz = forward.cos[i], cj = ofx * fx + ofz * fz, sj = Math.abs(ofx * rx + ofz * rz), acj = Math.abs(cj);
      const hl = acj * o.ty.L / 2 + sj * o.ty.W / 2, hw = sj * o.ty.L / 2 + acj * o.ty.W / 2;
      if (Math.abs(lt) >= hw + ty.W / 2 + 0.15) continue;
      if (cj>.55 && al-L2-hl<1.5 && Math.abs(lt)<hw+ty.W/2+.05 &&
          Math.abs(baseY(v)-baseY(o))<2.5) {
        v.bodyGap=Math.min(v.bodyGap,Math.max(0,al-L2-hl-.36));
      }
      if (gh && gh.has(o)) continue;
      if (ot && ot.includes(o)) { interact(leader, ty, sp, sab, ot, swingGap(v, o) + ty.s0 - 0.2, 0, o); continue; }   // the nose is not out yet: on as long as its line takes it clear
      if ((filt && o === v.filtO) || (o.hold && o.why2 === v) || (v.stuck > 20 && o.stuck > 10 && !o.qP)) continue;
      if (cj < 0.45 && S(v) > 3 && v.id < o.id) continue; // crossing or oncoming standoff: the lower id drives on
      interact(leader, ty, sp, sab, ot, al - L2 - hl, (o.v) * cj, o);
    }
    // One shared impact and player snapshot per traffic tick. The crossing
    // prediction uses the actual velocity, including skids and reversing.
    let caution = debrisUntil > time ? debrisBrake(v, fx, fz, hooks.streetImpact, debrisUntil-time) : 0;
    {
      const dx = car.x - v.x, dz = car.z - v.z;
      const horizon = Math.min(48, Math.max(30, sp * 1.65 + L2 + 6));
      if (Math.abs(dx) < horizon && Math.abs(dz) < horizon) {
        const al = dx * fx + dz * fz;
        if (al > 0 && al < Math.max(reach, sp * 1.65) + L2 + playerRadius) {
          const cj = Math.abs(playerSin * fx + playerCos * fz), sj = Math.abs(playerSin * rx + playerCos * rz);
          const F = car.foot || FOOT, hl = car.onFoot ? FOOT_RADIUS : cj * F.hl + sj * F.hw;
          const hw = car.onFoot ? FOOT_RADIUS : sj * F.hl + cj * F.hw, lt = dx * rx + dz * rz;
          const width = hw + ty.W / 2 + .2, vl = car.vx * fx + car.vz * fz;
          const inLane = Math.abs(lt) < width;
          const brake = inLane || v.cop?.pursue || v.reckless || ot ? 0 :
            crossingBrake(al, lt, sp-vl, car.vx*rx+car.vz*rz, L2+hl, width, sp);
          if ((inLane || brake) && playerLevel(v, e0)) {
            if (inLane) {
              const gap = !car.onFoot && ot && ot.includes('player') ? swingGap(v, 'player') + ty.s0 - .2 : al - L2 - hl;
              interact(leader, ty, sp, sab, ot, gap, vl, 'player');
            } else caution = Math.max(caution, brake);
          }
        }
      }
    }
    // parked cars (src/props/props.js) beside the lane: steer round them (psh: the sideways shift that clears all of them, towards the edge's right when positive),
    // stop short of them when there is not room for it. All in the frame of the edge the vehicle is on (a vehicle that is turning at a junction would see the
    // cars of the cross street straight ahead); the cars of the next edge count once it is on it.
    let psh = 0; v.parkingGap=v.bodyGap;
    if (!e0.br) {   // (a bridge deck is above them)
      let ub = 1e9, lb = -1e9, cg = 1e9, ok = false;
      const obs = PK_OBS; let nObs = 0;
      // The shift is asked of the line it follows, not of where it is now: one still turning in would ask for more each step, until it stands at the kerb.
      const from = v.filtO ? v.lat : 0, base = v.pav ? v.pavD || v.pavO : v.ot?.ph === 1 ? v.ot.lat : laneOff(e0, v) + from;
      const ax = NX[e0.a], az = NZ[e0.a], vl = (v.x - ax) * e0.rx + (v.z - az) * e0.rz, rr = reach + L2 + 5;
      const ahead = v.parkingAhead || (v.parkingAhead = parkingQuery());
      const nc = avoidance.near(v.x + fx * rr * 0.5, v.z + fz * rr * 0.5, rr * 0.5 + 6, ahead.cars, ahead);
      for (let ci = 0; ci < nc; ci++) {
        const c = ahead.cars[ci]; if (c.of === v) continue;
        const pL = c.sp.L, pW = c.sp.W, oa = (c.x - ax) * e0.dx + (c.z - az) * e0.dz, al = oa - v.t;
        if (oa < -pL / 2 || oa > e0.len + pL / 2 || al > reach + L2 + pL / 2 || al < -(L2 + pL / 2)) continue;
        const side = (c.x - ax) * e0.rx + (c.z - az) * e0.rz, lt = side - vl, off = side - base, apart = Math.min(Math.abs(lt), Math.abs(off));
        // parked.near returns whole cells. The road axes are unit vectors,
        // so both direction cosines in need are bounded by one.
        if (apart > (pL + pW + ty.W) * .5 + 2.500001) continue;
        const ofx = Math.sin(c.rot), ofz = Math.cos(c.rot), cj = Math.abs(ofx * e0.dx + ofz * e0.dz), sj = Math.abs(ofx * e0.rx + ofz * e0.rz);
        const need = sj * pL / 2 + cj * pW / 2 + ty.W / 2;   // lateral distance that just clears it (plus MARGIN below)
        if (apart >= need + 2.5) continue;
        obs[nObs++] = off; obs[nObs++] = need; if (Math.abs(lt) < need && al > 0.5) cg = Math.min(cg, al - L2 - (cj * pL / 2 + sj * pW / 2));
      }
      for (let other = 0; nObs && !ok && other < 2; other++) {   // on the side it is on already, then, where that leaves no room, on the other side of what is in its way
        psh = 0;
        for (let mi = 0; mi < 3; mi++) {   // as much room as it can have (0.35 m), down to a scrape
          const margin = 0.35 - mi * 0.225; ub = 1e9; lb = -1e9;
          for (let i = 0; i < nObs; i += 2) {
            const lt = obs[i], need = obs[i + 1] + margin, right = lt >= 0;
            if (right !== (other > 0 && Math.abs(lt) < need)) ub = Math.min(ub, lt - need); else lb = Math.max(lb, lt + need);
          }
          if (lb <= ub && Math.abs(clamp(0, lb, ub)) <= 2.75) { psh = clamp(0, lb, ub); ok = true; break; }
        }
        if (psh !== 0) {
          // Its own half of a two-way street, or over the middle when nobody comes the other way (or it is over already).
          const radius=ty.W/2+.08, left=radius-e0.w/2, own=e0.ow ? left : radius;
          const least=psh<own-base && (vl<own-.3 || !oncoming(v,e0,nearby,indexed)) ? left : own;
          const safe=Math.min(e0.w/2-radius-base,Math.max(least-base,psh));
          if (safe<lb || safe>ub) ok=false;
          psh=safe;
        }
      }
      if (nObs && !ok && cg < 1e9) {
        v.parkingGap=Math.min(v.parkingGap,Math.max(0,cg-.6));
        interact(leader,ty,sp,sab,ot,v.parkingGap,0,null);
      } else if (cg < 4) v0 = Math.min(v0, 3);   // not out yet: slowly, so that it gets out in time
      if (psh !== 0) psh += from;
    }
    if (v.pav && psh !== 0) { v.pavO = 0; v.pavNext = time + 6; v.pav = false; }   // a parked car in the way on the pavement: the road's way round it, and the pavement again later
    if (v.amb && (v.pav || e0.ped)) v.walkHold = false;
    if (v.amb && !v.reckless && (v.pav || e0.ped) && time >= v.walkNo) {   // people on foot ahead, on the pavement or in a pedestrian street: the crowd does not step aside for a rider, so the rider goes round them where the pavement has room, else slows
      const half = ty.W / 2 + 0.3, len = 2 + sp * 1.2;
      const lc = (v.x - NX[e0.a]) * e0.rx + (v.z - NZ[e0.a]) * e0.rz, sh = v.pav ? (v.pavD || v.pavO) - lc : 0;   // (the strip is asked along the line it is following)
      const wd = peds ? peds.walkerAhead(v.x + e0.rx * sh, v.z + e0.rz * sh, fx, fz, len, half, v) : 1e9;
      if (wd < 1e9) {
        const l = v.pav && time >= v.sideT ? lineRound(v, e0, fx, fz, len, half) : 0;
        if (l) { v.pavD = l; v.pavDT = time + clamp((wd + 2) / PAVEMENT_PASS_SPEED, 1, 4); v.sideT = time + 0.3; }
        else {
          if (v.pav) v.sideT = time + 0.5;
          v.parkingGap=Math.min(v.parkingGap,Math.max(0,wd-L2-.65));
          interact(leader, ty, sp, sab, ot, wd - L2 - 0.5, 0, null);   // (a gap of its own to show)
          if (v.stuck > 2) { v.walkNo = time + 4; v.pavO = 0; v.pavNext = time + 8; }   // held up too long: down to the road, or on through slowly where there is no road to go to
        }
      }
    } else if (!(v.amb && e0.ped)) {
      const gap = crossingGap(v, e0, peds, fx, fz, stepN);
      if (gap < 2.5 && v.stuck > 6) v.pushyUntil = streetNow() + 5000;   // (people who never stop crossing: on at walking pace, and they step round it)
      if (gap < Infinity && v.pushyUntil > streetNow()) v0 = Math.min(v0, 1);
      else if (gap < Infinity) {
        v.parkingGap=Math.min(v.parkingGap,Math.max(0,gap-.35));
        interact(leader, ty, sp, sab, ot, gap, 0, null);
      }
    }
    // junction: hold at the stop line when someone has priority, the light is red or the exit is blocked
    let hold = false;
    if (rem < 40 && !(v.cop && v.cop.pursue)) hold = mustHold(v, e0, rem, exitSpace); // sirens skip the stop lines
    if (hold) {
      const sg = rem - L2 - NBOX[e0.b];
      if (sg > -1.2 && sp * sp / (2 * Math.max(sg, 0.1)) < 6.5) interact(leader, ty, sp, sab, ot, sg, 0, null);
      if (sp < 0.5 && sg < 4) v.wait += dt;
    } else if (sp > 3) v.wait = 0;   // (not at once: when a breaker below lets it go it must stay let go, or it holds again the next step and never moves; reset as it passes the node)
    // traffic signals: stop at the line on red, and on amber when it can be done without standing on the brake. A light that has held a vehicle for a minute lets it go: a jam
    // that never clears is worse than one run light, and the queue behind it must not outlast the clock.
    let lit = false;
    if (!(v.cop && v.cop.pursue)) {
      for (let k = 0, dd = rem; k < 2 && k < route.length && dd < 70; k++) {
        const sg = route[k].sg;
        if (sg) {
          const st = signalLight(sg.site, sg.g, sigT);
          if (st && v.sigW < 60) {
            const gap = dd - L2 - STOP_BACK - 0.4;
            if (gap > -0.5 && sp * sp / (2 * Math.max(gap, 0.1)) < (st === 1 ? 4 : 6.5)) { interact(leader, ty, sp, sab, ot, gap, 0, null); lit = true; break; }
          }
        }
        if (k + 1 < route.length) dd += route[k + 1].len;
      }
    }
    if (lit) v.sigW += dt; else if (v.sigW < 60) v.sigW = 0; else if ((v.sigW += dt) > 66) v.sigW = 0;
    v.sigHold = lit;
    if (route.length < 4 && (stepN + v.id) % 30 === 0) { if (v.plan && !v.tour) replan(v); extendRoute(v); }   // a route cut short (the road on was not loaded yet, or not judged usable yet): look again now and then
    if (!route[1] && rem < 60) interact(leader, ty, sp, sab, ot, rem - L2 - 0.4, 0, null); // end of the road
    if (v.plan) { // the next bus stop on the line: pull up with the front door at the pole, wait, go on
      const pl = v.plan, n = pl.edges.length;
      let st = pl.stops[v.si];
      while (st && st.i < v.cur) st = pl.stops[++v.si];
      if (st) for (let k = 0, d0 = -v.t; k < route.length && d0 < 70; k++) {
        if ((v.cur + k) % n === st.i) {
          const gap = d0 + st.t - L2 + 3.5;
          if (gap < -2) v.si++;
          else if (gap < 70) {
            // Brake comfortably from the approach, then let the normal
            // car-following controller position the door at the pole.
            v0 = Math.min(v0, Math.sqrt(3.2 * Math.max(0, gap-ty.s0)) + .65);
            interact(leader, ty, sp, sab, ot, gap, 0, null); if (sp < 0.4 && gap < 4) { v.dwell = 6 + Math.random() * 6; v.departLimit = time + v.dwell + 3; dispatchEvent(new CustomEvent('pd-bus-stop', { detail: { x: v.x, z: v.z, h: v.h, t: v.dwell } })); } }   // the people at the stop get on (src/streetlife/pedestrians.js)
          break;
        }
        d0 = k === 0 ? rem : d0 + route[k].len; // distance to the start of route[k + 1]
      }
    }
    const { blocker, minGap, minI } = leader;
    v.blocker = blocker; v.hold = hold; v.gap = minGap;
    // One that is leaving a shared street still waits for the others there, and they for it.
    if (sharing && !v.cop?.pursue) standoff.note(v, lit ? null : blocker ? (blocker === 'player' ? null : blocker) : hold ? v.why2 : null, hold, streetNow());
    v.qP = blocker === 'player' || !!(blocker && (blocker.qP || blocker.hold2));   // in a queue behind the lapa or a double-parked car: the ones behind do not give up on it and drive through
    if (!v.filtO) { // make room for a honking lapa: edge towards the kerb where the road allows
      let room = 0; if (v.hornT > 0) room = clamp(e0.w / 2 - 0.45 - ty.W / 2 - laneOff(e0, v), 0, 1.3);
      v.latT = room;
    }
    if (psh !== 0) v.latT = clamp(psh, -2.4, 2.4);
    if (v.pavO) v.latT = (v.pavD || v.pavO) - laneOff(e0, v);   // out to the pavement line, or to the line round a person
    // scooters slip past slow traffic where the road is wide enough
    if (ty.scooter && !v.pavO) {
      const fo = v.filtO;
      if (fo) {
        if ((fo.x - v.x) * fx + (fo.z - v.z) * fz < -(fo.ty.L / 2 + 1.5) || fo.dead) { v.filtO = null; v.latT = 0; }
      } else if (!lit && !hold && !v.walkHold && blocker && blocker !== 'player' && !blocker.ty.scooter &&
                 !(blocker.dwell > 0) && minGap < 12 && blocker.v < 0.65 * v0 && e0.w >= 6 &&
                 rem > minGap + blocker.ty.L + ty.L + NBOX[e0.b] + 3) {
        const off = laneOff(e0, v), half = e0.w / 2 - 0.5;
        let want = 0;
        if (Math.abs(off + 1.75) < half && (e0.ow || e0.w >= 8)) want = 1.75;
        else if (e0.ow && Math.abs(off - 1.75) < half) want = -1.75;
        if (want) { v.latT = want; v.filtO = blocker; }
      }
    }
    // going round a stopped obstacle: a beat behind it first, then out when planOt finds the room and the lane clear
    if (v.ot) {
      const p = v.ot;
      if (!stepOt(v, p)) v.ot = null;
      else if (p.ph === 0) v0 = 0.6;
      else { v.filtO = null; v.latT = p.ph === 1 ? clamp(p.lat - laneOff(e0, v), -5, 5) : 0; if (p.ph === 1) v0 = Math.min(v0, p.vmax); }
    } else if (!v.walkHold && blocker && minGap < 9 && sp < 1 && !hold && !lit && !v.cop && !v.hold2 && !v.dp && !v.filtO && !e0.br && e0.oneLane === undefined && stopped(blocker)) {
      v.otW = (v.otW || 0) + dt;   // the beat: 1.2 to 2.8 s, longer behind a double-parker (time for the quarrel of src/traffic/gags.js)
      if (v.otW > 1.2 + (v.id % 5) * 0.4 + (blocker.dp ? 3.5 : 0) && time >= (v.otNext || 0)) {
        v.otNext = time + 0.6;
        const p = planOt(v, e0, blocker);
        if (p) { v.ot = p; OT.started++; v.backFor = 0; if (!(blocker === 'player' || blocker.dp) && Math.random() < 0.5) honk(v); }   // (behind the lapa and a double-parker it honks already)
      }
    } else if (sp > 1 || hold || lit) { v.otW = 0; v.backFor = 0; }   // (somebody who drives past in front of it doesn't start its wait again)
    let acc = a * (1 - Math.pow(sp / v0, 4)) + minI;
    if (v.ot && v.ot.ph === 0) acc = -3;
    if (caution > 0) acc = Math.min(acc, -caution);
    v.acc = clamp(acc, -9, a);
  }

  function integrate(v, dt, slot, damp) {
    if (v.fly) { v.playerBlocked=false; stepFly(v, dt); return; }
    if (v.vendorId===undefined && !v.grinder && !v.stranded && !v.down && !(v.pinT>0) && !v.cop?.pursue && !v.cop?.mob) {
      const gap=playerClearance(v,car,playerSin,playerCos,car.foot||FOOT,playerRadius,playerLevel);
      // Regular traffic uses IDM and can reverse to pull out. The final
      // metre of clearance is a hard stop if it cannot turn out in time.
      if (!v.street && gap<5 && !(v.rv>0)) {
        const room=Math.max(0,gap-(v.ot?.ph===1 ? .1 : .65));
        v.parkingGap=Math.min(v.parkingGap??Infinity,room);
      }
      stoppedDriver(v,gap,pStill>0,dt,honk);
    } else if(v.playerBlocked) v.playerBlocked=false;
    if (v.driverOut) {
      v.v=v.rv=v.ex=v.ez=v.acc=v.yaw=0;
      return;
    }
    if (v.street && !(v.pinT>0)) {
      if(v.stranded && v.settle){
        const {x,z}=v.settle, f=Math.min(1,dt*6);
        v.x+=(x-v.x)*f;v.z+=(z-v.z)*f;
        if((x-v.x)**2+(z-v.z)**2<.001){v.x=x;v.z=z;v.settle=null;}
      }
      if(v.honkAt>0 && time>=v.honkAt){v.honkAt=-1;honk(v);}
      v.stopT=Math.max(0,v.stopT-dt);
      return;
    }
    if (v.vendorId !== undefined && !(v.pinT > 0)) return;
    if (v.pinT > 0) { v.pinT -= dt; v.v = 0; v.acc = 0; v.stuck = 0; return; }   // ringed by the crowd of A Boccia (src/boccia.js)
    if (v.cop && v.cop.mode === 'direct') {
      const x=v.x, z=v.z;
      police.drive(v, dt);
      v.metres=(v.metres||0)+(v.x-x)*Math.sin(v.h)+(v.z-z)*Math.cos(v.h);
      collideAbandoned(v); return;
    }   // boxing the lapa in, off the road graph
    const ty = v.ty, route = v.route;
    v.stopT = Math.max(0, v.stopT - dt);
    v.v = Math.max(0, v.v + (v.acc || 0) * dt);
    if (v.parkingGap<Infinity) {
      v.v=Math.min(v.v,Math.sqrt(10*v.parkingGap),v.parkingGap/dt);
      v.parkingGap=Math.max(0,v.parkingGap-v.v*dt);
    }
    if (v.v < 0.25) v.stuck += dt; else if (v.v > 1) v.stuck = 0;
    if (v.hold2 || v.sigHold) v.stuck = 0;   // (held at a red light is not stuck)
    // steer: pure pursuit on the lane line
    let e0 = route[0];
    v.lat += (v.latT - v.lat) * Math.min(1, 3 * dt);
    const Ld = v.ot && v.ot.ph === 1 && !v.ot.com ? 1.6 : Math.max(2.5, 2.0 + v.v * 0.55), s = v.t + Ld;   // (pulling out round an obstacle: a sharper turn)
    let tx, tz;
    if (s <= e0.len || !route[1]) {
      const o = laneOff(e0, v) + v.lat;
      tx = NX[e0.a] + e0.dx * s + e0.rx * o; tz = NZ[e0.a] + e0.dz * s + e0.rz * o;
    } else {
      const e1 = route[1], s2 = Math.min(s - e0.len, e1.len), o = laneOff(e1, v) + v.lat;
      tx = NX[e1.a] + e1.dx * s2 + e1.rx * o; tz = NZ[e1.a] + e1.dz * s2 + e1.rz * o;
    }
    const err = wrapPi(Math.atan2(tx - v.x, tz - v.z) - v.h), maxYaw = v.v / ty.rmin;
    v.yaw = clamp(err * 3.5, -maxYaw, maxYaw);
    const heading = v.h + v.yaw * dt;
    // rv is the small reverse speed while going round an obstruction.
    forward.set(slot, heading);
    const x = v.x + (forward.sin[slot] * (v.v - v.rv) + v.ex) * dt;
    const z = v.z + (forward.cos[slot] * (v.v - v.rv) + v.ez) * dt;
    const pedestrianReach = (ty.L + ty.W) / 2 + FOOT_RADIUS;
    if (car.onFoot && Math.abs(car.x - x) <= pedestrianReach + Math.abs(x - v.x) &&
        Math.abs(car.z - z) <= pedestrianReach + Math.abs(z - v.z) &&
        Math.abs(baseY(v) - (groundY(car.x, car.z) + (car.deck || 0))) <= 2.6 &&
        footBlocksVehicleStep(car, v, x, z, heading)) {
      v.v = v.ex = v.ez = v.rv = v.yaw = 0;
      v.stopT = Math.max(v.stopT, 0.35);
    } else {
      // Exclude lateral collision impulses and corrections to the lane.
      v.metres = (v.metres || 0) + (v.v - v.rv) * dt;
      v.x = x; v.z = z; v.h = heading;
    }
    collideAbandoned(v);
    v.ex *= damp; v.ez *= damp;
    // progress along the route
    let t = (v.x - NX[e0.a]) * e0.dx + (v.z - NZ[e0.a]) * e0.dz;
    for (let g = 0; g < 2 && t > e0.len - 0.3 && route[1]; g++) {
      route.shift(); v.wait = 0; if (v.plan) { v.cur = (v.cur + 1) % v.plan.edges.length; if (v.cur === 0) v.si = 0; } extendRoute(v); e0 = route[0];
      t = (v.x - NX[e0.a]) * e0.dx + (v.z - NZ[e0.a]) * e0.dz;
    }
    v.t = t;
    // jam time: how long it has stood within 6 m of one spot, not counting a red light, a bus stop or pulling up to double-park
    if (!(Math.abs(v.x - v.jx) < 6 && Math.abs(v.z - v.jz) < 6)) { v.jx = v.x; v.jz = v.z; v.jamT = 0; }
    else if (!(v.sigHold || v.hold2 || v.dwell > 0)) v.jamT += dt;
    if (v.amb) v.ky += ((raisedMask(v.x, v.z) ? CURB : 0) - v.ky) * Math.min(1, 14 * dt);   // up the kerb, eased: the ground under a rider on the pavement is the kerb's height above the road
    if (ty.scooter) v.roll += (clamp(-v.yaw * v.v * 0.05, -0.38, 0.38) - v.roll) * Math.min(1, 6 * dt);
    v.age += dt;
    // honks: the player is in the way, or a delayed one after a bump
    if (v.v < 0.5 && !v.hold2 && v.blocker?.dp) { // stuck behind a double-parker
      v.blockT += dt;
      if (v.blockT > 2.2) { v.blockT = -1.2; honk(v); if (Math.random() < 0.5) shoutAt(v); }
    } else if (v.blockT > 0) v.blockT = 0; else if (v.blockT < 0) v.blockT = Math.min(0, v.blockT + dt);
    if (v.honkAt > 0 && time >= v.honkAt) { v.honkAt = -1; honk(v); }
  }

  function buildOcc(needed) {
    for (const n of touchedNodes) NOCC[n].length = 0;
    touchedNodes.length = 0;
    for (const e of touchedEdges) e.veh.length = 0;
    touchedEdges.length = 0;
    if(!needed)return;
    // Capture positions and directions on the same pass through the fleet.
    forward.reserve(vs.length);
    if (PX.length < vs.length) { PX = new Float64Array(vs.length * 2); PZ = new Float64Array(vs.length * 2); }
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      PX[i] = v.x; PZ[i] = v.z;
      forward.set(i, v.h);
      if (v.grinder || v.vendorId !== undefined || v.fly || v.pav || (v.cop && v.cop.mode === 'direct')) continue;   // (a rider on the pavement is in nobody's way on the road)
      const e = v.route[0];
      if (!e.veh.length) touchedEdges.push(e);
      e.veh.push(v);
      if (e.len - v.t < 34) occAdd(e.b, v);
      if (v.t < 9) occAdd(e.a, v);
    }
  }
  const touchedEdges = [], touchedNodes = [];
  function occAdd(n, v) {
    const l = NOCC[n] || (NOCC[n] = []);
    if (!l.length) touchedNodes.push(n);
    l.push(v);
  }

  // ---------- horn ----------
  const audio = { ctx: null, master: null, vol: 0.8, last: -9 };
  function startAudio() {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { audio.ctx = new AC(); audio.master = audio.ctx.createGain(); audio.master.gain.value = audio.vol * 0.12; audio.master.connect(audio.ctx.destination); } catch (e) { audio.ctx = null; }
  }
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, startAudio, { passive: true });
  function honk(v) {
    const a = audio, ctx = a.ctx;
    if (!ctx || ctx.state !== 'running' || a.vol <= 0) return;
    const now = ctx.currentTime;
    if (now - a.last < 0.8) return;
    const d = hyp2(v.x - camera.position.x, v.z - camera.position.z), g = Math.max(0, 1 - d / 90);
    if (g < 0.05) return;
    a.last = now;
    const f0 = v.ty.bus ? 185 : v.ty.scooter ? 520 : 330 + Math.random() * 70, beeps = Math.random() < 0.4 ? 2 : 1;
    for (let k = 0; k < beeps; k++) {
      const t0 = now + k * 0.3, dur = beeps === 2 ? 0.14 : 0.26 + Math.random() * 0.12;
      const out = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1500;
      out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(g * g, t0 + 0.02); out.gain.setValueAtTime(g * g, t0 + dur); out.gain.linearRampToValueAtTime(0, t0 + dur + 0.05);
      lp.connect(out); out.connect(a.master);
      for (const f of [f0, f0 * 1.26]) {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(lp); o.start(t0); o.stop(t0 + dur + 0.08);
      }
    }
  }

  // ---------- the player's horn: vehicles ahead make room and sometimes answer ----------
  let answerAt=0;
  function hearHorn({detail:d}) {
    if (d?.first===false) return;
    if (time<answerAt || !Number.isFinite(d?.x) || !Number.isFinite(d.z)) return;
    const th=d.th??car.th, fx=Math.sin(th), fz=Math.cos(th);
    let closest=null, best=28*28;
    for (const v of vs) {
      if (v.fly || v.dead || v.hide || v.down || v.driverOut || v.noRider || v.stranded) continue;
      const dx=v.x-d.x, dz=v.z-d.z, d2=dx*dx+dz*dz;
      if (d2>28**2 || dx*fx+dz*fz<1 || Math.abs(dx*fz-dz*fx)>5) continue;
      if (Math.abs(baseY(v)-groundY(d.x,d.z)-(d.th==null ? car.deck||0 : 0))>2.6) continue;
      v.hornT=3.2;
      if(d2<best) {closest=v;best=d2;}
    }
    if(!closest) return;
    answerAt=time+2.2;
    // One reply, even in a queue. Don't postpone it with every audio pulse.
    closest.honkAt=time+.32;
    if (best<12**2) shoutAt(closest,'E unni àiu a iri?!');
  }
  addEventListener('pd-horn',hearHorn);
  addEventListener('pd-remote-horn',hearHorn);

  // ---------- step ----------
  const drivers = driverGrid(), forward = headingCache();
  let indexed = false, PX = new Float64Array(80), PZ = new Float64Array(80);
  let playerSin, playerCos, playerRadius, playerY, debrisSeq, debrisUntil = 0;
  function playerLevel(v, edge) {
    if (!car.onFoot && !edge.br && !car.flying && !car.deck && Math.abs(car.lift || 0) < 2.6) return true;
    if (playerY === undefined) playerY = car.flying ? car.fy :
      groundY(car.x, car.z) + (car.onFoot ? car.deck || 0 : car.lift || car.deck || 0);
    return Math.abs(baseY(v) - playerY) <= (v.ty.bus ? 3.4 : 2.6);
  }
  const localDriver=v=>!v.street && v.vendorId===undefined;
  function stepAll(dt) {
    time += dt; sigT = signalClock.now();
    pStill = hyp2(car.vx, car.vz) < 0.5 ? pStill + dt : 0;
    playerSin = Math.sin(car.th); playerCos = Math.cos(car.th);
    const F = car.foot || FOOT;
    playerRadius = car.onFoot ? FOOT_RADIUS : F.hl + F.hw;
    playerY = undefined;
    const impact = hooks.streetImpact;
    if (!impact) debrisUntil = 0;
    else if (debrisSeq !== impact.seq) {
      debrisSeq = impact.seq;
      debrisUntil = time + Math.min(1.3, .45 + impact.speed * .035);
    }
    // The scheduled drivers use react(), not control(). Retain the full
    // traffic index whenever a police chase or other local driver needs it.
    const driversNeeded=!sharing || vs.some(localDriver);
    buildOcc(driversNeeded);
    stepN++;
    // Nobody moves, joins or leaves while the drivers decide.
    indexed = driversNeeded && vs.length >= GRID_MIN;
    if (indexed) drivers.update(vs);
    // the driver of a vehicle far away or out of view thinks at half the rate (it goes on moving on its last decision): nobody can see the difference, and this is most of the cost of the traffic
    if (driversNeeded) for (let i = 0; i < vs.length; i++) { const v = vs[i]; if (localDriver(v) && !v.driverOut && !v.fly && !(v.cop && v.cop.mode === 'direct')) { if (!v.lazy) control(v, dt, i); else if ((v.id + stepN) & 1) control(v, dt * 2, i); } }
    const damp = Math.exp(-4 * dt);
    for (let i = 0; i < vs.length; i++) integrate(vs[i], dt, i, damp);
    if (peds) for (let i = 0; i < vs.length; i++) if (vs[i].ty.scooter && !vs[i].noRider && !(vs[i].rid > 0)) giveRider(vs[i]);   // (retried while the riders' places are full)
    for (let i = 0; i < vs.length; i++) { const v = vs[i]; if (!v.street && v.vendorId === undefined && !v.driverOut && !v.fly && (!v.lazy || ((v.id + stepN) & 1))) bumpParked(v, i); }
    if (driversNeeded && stepN % 15 === 0) unjam();
  }
  // Deadlock: follow who each standing vehicle waits for (the leader it brakes for, else the one it gives way to at the junction). When that comes back round to
  // itself, every vehicle in the ring has stood for seconds and none is at a red light or behind the lapa, nobody in the ring will ever move: they stop seeing
  // one another for a few seconds and drive on (only right of way is relaxed, physical bodies still block).
  const CHAIN = [];
  let ujStamp = 0;
  function unjam() {
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i]; if (!(v.jamT > 5) || (v.ghost && v.ghost.until > time)) continue;
      CHAIN.length = 0; ujStamp++;
      for (let o = v, k = 0; k < 64; k++) {   // (a ring can be long: a one-way loop round a square full of cars)
        const at = o.ujS === ujStamp ? o.ujK : -1;
        if (at >= 0) {
          const ring = CHAIN.slice(at);
          if (ring.length > 1 && ring.every(m => m.jamT > 4 && !m.sigHold)) { const set = new Set(ring); for (const m of ring) m.ghost = { until: time + 4, set }; }
          break;
        }
        o.ujS = ujStamp; o.ujK = CHAIN.length; CHAIN.push(o);
        const nx = o.blocker === 'player' ? null : o.blocker || (o.hold ? o.why2 : null);
        if (!nx || nx.dead || nx.sigHold || nx.fly || nx.hold2 || nx.dwell > 0) break;   // (a red light, a double-parked car, a bus at its stop: they will move)
        o = nx;
      }
    }
  }
  function markLazy(cx, cz, camY) {
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i], dx = v.x - cx, dz = v.z - cz, d2 = dx * dx + dz * dz;
      if(v.street || v.vendorId!==undefined)continue;
      v.lazy = !v.cop && d2 > 70 * 70 && (d2 > 150 * 150 || !inView(v.x, camY, v.z, v.ty.L * 0.6 + 8));
    }
  }
  // a vehicle that does run into a parked car (it came out of a turn, was boxed in, the police ram): the car is pushed, or launched at 7 m/s and more, and the
  // vehicle loses speed. Quiet: no police chaos, the lapa did not do it.
  function bumpParked(v, slot) {
    if (v.route[0].br) return;
    forward.set(slot, v.h);
    const ty = v.ty, s = forward.sin[slot], c = forward.cos[slot], circ = ty.circ;
    const contact = v.parkingContact || (v.parkingContact = parkingQuery());
    const nc = parked.near(v.x, v.z, ty.L / 2 + 3.5, contact.cars, contact);
    for (let ci = 0; ci < nc; ci++) {
      // Grid cells extend well beyond contact. Recheck from the current position after each bump.
      const pc = contact.cars[ci], dx = v.x - pc.x, dz = v.z - pc.z;
      const reach = ty.contactRadius + pc.sp.contactRadius + 0.001;
      if (dx * dx + dz * dz > reach * reach) continue;
      const ps = Math.sin(pc.rot), pcs = Math.cos(pc.rot), pcirc = pc.sp.c;
      next: for (let i = 0; i < circ.length; i++) {
        const zo = circ[i][0], r = circ[i][1], cx = v.x + s * zo, cz = v.z + c * zo;
        for (let j = 0; j < pcirc.length; j++) {
          const pzo = pcirc[j][1], pr = pcirc[j][2];
          let nx = cx - (pc.x + ps * pzo), nz = cz - (pc.z + pcs * pzo), d = hyp2(nx, nz);
          const rs = r + pr; if (d >= rs) continue;
          if (d < 1e-4) { nx = -s; nz = -c; d = 1e-4; } else { nx /= d; nz /= d; }
          const pen = rs - d, vvx = s * v.v + v.ex, vvz = c * v.v + v.ez, rel = Math.max(0, -(vvx * nx + vvz * nz));
          const res = parked.bump(pc, nx, nz, pen, rel, vvx, vvz, ty.mass, true), k = pc.sp.m / (ty.mass + pc.sp.m);
          if (res) { v.x += nx * pen * k; v.z += nz * pen * k; v.v *= res === 2 ? 0.55 : 0.9; if (res === 2) v.honkAt = time + 0.3; }
          break next;   // one contact per parked car and step
        }
      }
    }
  }
  function cull(cx, cz) {
    for (let i = vs.length - 1; i >= 0; i--) {
      const v = vs[i], dx = v.x - cx, dz = v.z - cz, d2 = dx * dx + dz * dz;
      if (v.vendorId === undefined && !Number.isFinite(d2 + v.h) && Number.isFinite(cx + cz)) { removeAt(i); continue; }   // it lost its place: gone rather than broken for good
      if(v.street) {
        // Continue an open route through its terminal intersection if it
        // ends in view. Retire the car once it turns out of sight.
        if(sharing&&v.finishing&&!v.inLane&&!v.fly&&!v.grinder&&!v.stranded&&!v.down&&d2<90*90&&inView(v.x,baseY(v),v.z,5)){
          v.street=false;v.hide=true;v.exitTail=true;v.streetId=undefined;v.parkingHold=null;
          extendRoute(v);
          continue;
        }
        // Looking away must never put a wreck back on its route. A distant
        // unload reserves its slot until the same deadline as a visible one.
        if (!sharing) removeAt(i);
        else if(v.stranded || v.down){
          if(d2>215**2 || streetNow()>=v.wreckUntil){
            lanes.retire(v.streetId,v.wreckUntil);
            removeAt(i);
          }
        }else if(!v.inLane&&!v.fly) removeAt(i);
        continue;
      }
      if (v.vendorId !== undefined) {
        if (!v.vendorInRange) removeAt(i);
        continue;
      }
      const keep = v.wanted || (v.cop && v.cop.keep) || (v.lifeEnd && d2 < 360 * 360) || (v.roam && d2 < 330 * 330);   // the vehicle of a civic offence (src/jobs/job-civic.js) and police in a chase stay however far they are; the team bus tours the city, the knife-grinder is heard from a few streets away
      let kill = (!keep && d2 > R_DESPAWN * R_DESPAWN) || v.route[0].dead;
      const lat = Math.abs((v.x - NX[v.route[0].a]) * v.route[0].rx + (v.z - NZ[v.route[0].a]) * v.route[0].rz);
      if (lat > Math.max(8, Math.abs(v.pavO || 0) + 2) && !(v.cop && v.cop.mode === 'direct')) kill = true;
      // the safety net: stopped for 35 s, or less than 6 m on in 30 s (jamT), goes as soon as it is out of sight; after 140 s even in sight, unless the camera is right there
      if (!kill && !v.wanted && (v.stuck > 35 || v.jamT > 30 || (!v.route[1] && v.stuck > 6) || v.age > 600)) {
        const vis = d2 < 45 * 45 || inView(v.x, 1, v.z, v.ty.L * 0.6);
        if (!vis || v.stuck > 140 || v.jamT > 140 || (v.exitTail && v.stuck > 10)) kill = d2 > 30 * 30;
      }
      if (!kill && !keep && d2 > R_KEEP_UNSEEN * R_KEEP_UNSEEN && !inView(v.x, groundY(v.x, v.z) + 1, v.z, v.ty.L * 0.6 + 2)) kill = true;
      if (v.hide && !inView(v.x, groundY(v.x, v.z) + 1, v.z, v.ty.L * 0.6)) kill = true;
      if (kill) removeAt(i);
    }
  }

  // the circles the other systems steer round (every vehicle, seen or not): written in the step's frame, the camera has no say
  function writeAgents() {
    let nOut = 0;
    forward.reserve(vs.length);
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      forward.set(i, v.h);
      const c = forward.cos[i], s = forward.sin[i];
      for (let q = 0, circ = v.ty.circ; q < circ.length; q++) {   // (objects kept from frame to frame: this runs for every vehicle in every frame)
        const a = agentsOut[nOut] || (agentsOut[nOut] = { x: 0, z: 0, r: 0 }); nOut++;
        a.x = v.x + s * circ[q][0]; a.z = v.z + c * circ[q][0]; a.r = circ[q][1];
      }
    }
    agentsOut.length = nOut;
  }
  // The pools' matrices, for the camera as it is placed now (src/main.js calls this after the camera moved, every frame). A vehicle that neither the camera nor the sun's shadow can show is
  // left out: the shadow is the vehicle's sphere swept along the light down to the ground (the longest it can reach: 80 m), tested against the same view. loose (a wobbling camera, src/streetlife/drunk.js) keeps all.
  const dFr = new THREE.Frustum(), dFm = new THREE.Matrix4(), dInv = new THREE.Matrix4(), reach = new Float64Array(6);
  // A culled mesh can miss several draws. Extend its pending span until Three uploads it.
  function dirtySlot(attr, slot) {
    const size = attr.itemSize, start = slot * size, range = attr.updateRanges[0];
    if (!range) attr.addUpdateRange(start, size);
    else {
      const end = Math.max(range.start + range.count, start + size);
      range.start = Math.min(range.start, start);
      range.count = end - range.start;
    }
    attr.needsUpdate = true;
  }
  function writeInstances(cam, sunDir, loose) {
    fx.resume();
    pools.begin();
    const cull = !!cam && !loose;
    // Render nearby cabin occupants from the same matrix as their vehicle.
    // Each vehicle ID fixes its passengers, even while the driver is out.
    const occ = OCCUPANTS && cam && peds && peds.occupant ? peds : null, ocx = cam ? cam.position.x : 0, ocz = cam ? cam.position.z : 0;
    if (occ) occ.occupantsBegin(cam);
    const drawCount = vs.length + pursuits.cars.length;
    forward.reserve(drawCount);
    let roadSweep = 80;
    if (cull) {
      cam.updateMatrixWorld(); dInv.copy(cam.matrixWorld).invert(); dFm.multiplyMatrices(cam.projectionMatrix, dInv); dFr.setFromProjectionMatrix(dFm);
      shadowReach(dFr.planes, sunDir, reach);
      if (sunDir.y > 0.0625) roadSweep = Math.min(80, 4.5 / sunDir.y);
    }
    for (let i = 0; i < drawCount; i++) {
      const v = i < vs.length ? vs[i] : pursuits.cars[i - vs.length];
      forward.set(i, v.h);
      const c = forward.cos[i], s = forward.sin[i];
      let seen = true;   // false: only its shadow can show
      const speed = v.fly || v.pinT > 0 ? 0 : v.v - (v.rv || 0);
      const ahead = v.street ? laneDrawTravel(v,speed,sharedSteps.remainder) : v.vendorId === undefined ? speed * acc : 0;
      const px = v.x + s * ahead, pz = v.z + c * ahead;
      const dk = v.route[0] && v.route[0].br ? topY(px, pz) : NaN, py = (dk === dk ? dk : groundY(px, pz)) + (v.fly ? v.fly.y : 0) + (v.ky || 0);
      if (cull) {
        const view = trafficView(dFr.planes, reach, px, py + 2, pz, v.ty.drawRadius,
          v.fly ? (sunDir.y > 0.0625 ? Math.min(80, 60 / sunDir.y) : 80) : roadSweep);
        if (!view) continue;
        seen = view === 2;
      }
      // Only the near pool feeds the line boards and livery decals. Each pool
      // owns its slot colours so moving a vehicle never borrows another paint.
      const levels = tiers[v.ty.model];
      v.tier = cam ? vehicleTier(v.tier,levels[0].userData.span,px,py,pz,cam) : 0;
      const m = levels[v.tier]; if (m.count >= CAP) continue;   // (a model's pool is full: the vehicle is not drawn rather than written past the buffers)
      const n = pools.reserve(m);
      let rl = v.roll, pi = v.pitch || 0;
      if (v.rk) { const t = (performance.now() - v.rk.t0) / 1000; if (t > 1.6) v.rk = null; else { const w = Math.exp(-3 * t) * Math.sin(t * 14); rl += v.rk.a * w; pi += v.rk.p * w; } }   // rocking on its springs after a slap (nudge)
      const o = n * 16, A = m.instanceMatrix.array;
      // Most vehicles only yaw. Keep signed zeros in the matrix when level.
      const cr = rl === 0 ? 1 : Math.cos(rl), sr = rl === 0 ? rl : Math.sin(rl);
      const cp = pi === 0 ? 1 : Math.cos(pi), sp = pi === 0 ? pi : Math.sin(pi);
      A[o] = c * cr + s * sr * sp; A[o + 1] = sr * cp; A[o + 2] = -s * cr + c * sr * sp; A[o + 3] = 0;
      A[o + 4] = -c * sr + s * cr * sp; A[o + 5] = cr * cp; A[o + 6] = s * sr + c * cr * sp; A[o + 7] = 0;
      A[o + 8] = s * cp; A[o + 9] = -sp; A[o + 10] = c * cp; A[o + 11] = 0;
      // the simulation steps 30 times a second: on a faster screen the vehicle is drawn where it has got to since the last step, or it would judder against the camera
      A[o + 12] = px; A[o + 13] = py; A[o + 14] = pz; A[o + 15] = 1;
      if (seen && cam && !v.fly && m.userData.lenses &&
          (v.acc < -1.1 || (v.v < .5 && (v.stopT > 0 || v.acc < -.1)))) {
        const dx = px - ocx, dz = pz - ocz;
        if (dx*s + dz*c > 0 && dx*dx + dz*dz < 2500) drawStops(fx,m.userData.lenses,A,o);
      }
      const travel=m.userData.horseTravel;
      if(travel){
        const distance=(v.metres||0)+ahead, weight=Math.min(1,Math.abs(speed)*2.5);
        if(travel.getX(n)!==Math.fround(distance)||travel.getY(n)!==Math.fround(weight)){
          travel.setXY(n,distance,weight);
          dirtySlot(travel,n);
        }
      }
      const motion=m.geometry.attributes.wheelMotion;
      if(motion) motion.setXY(n,(v.metres||0)+ahead,steeringAngle(speed,v.yaw,m.userData.wheelbase));
      const S = m.userData.seats;
      if (S && occ && seen) {
        const dx = px - ocx, dz = pz - ocz, d2 = dx * dx + dz * dz;
        if (d2 < OCC_R * OCC_R) {
          seatPeople(occ, S, v.id, A, o, v.h, Math.min(1, (OCC_R * OCC_R - d2) * OCC_FADE), m.userData.crew, v.driverOut);
        }
      }
      if (v.name === 'bus' && m === levels[0]) {
        const attr = m === MESH.bus ? SIGN_ROW : SIGN_ROW_O, row = v.plan ? v.plan.row : v.row || 0;
        if (attr.array[n] !== row) { attr.array[n] = row; dirtySlot(attr, n); }
      }
      const O = m.userData.owner || (m.userData.owner = new Int32Array(CAP));   // (a colour only goes to the GPU when another vehicle takes the slot)
      if (O[n] !== v.id) { O[n] = v.id; const C = m.instanceColor.array; C[n * 3] = v.col.r; C[n * 3 + 1] = v.col.g; C[n * 3 + 2] = v.col.b; dirtySlot(m.instanceColor, n); }
    }
    fx.end();
    pools.upload();
    if (SIGN) { SIGN.count = MESH.bus.count; SIGN_O.count = MESH.busOld.count; SIGN_T.count = MESH.teamBus.count; }
    DECAL.count = MESH.apePol.count; CART_DECAL.count = MESH.carretto.count;
    if (occ) occ.occupantsEnd();
  }

  // ---------- tiles: roads in as tiles reach full detail, out when they drop ----------
  let plansDirty = false, planGen = null;   // bus plans are rebuilt (in slices) after any change of the road graph
  function killOnDeadEdges() {
    for (let i = vs.length - 1; i >= 0; i--) { const r = vs[i].route; for (let k = 0; k < r.length; k++) if (r[k].dead) { removeAt(i); break; } }
  }
  // ---------- traffic signals (src/traffic/signals.js) ----------
  // The sites of every resident tile; each approach edge of a signal's node carries sg = { site, g } (the phase group) so that a vehicle finds its light in one lookup. Node and
  // edge ids are recycled when tiles drop, so the tags are laid again whenever the graph changes.
  const sigSites = new Map(), sigEdges = [];
  let sigVer = -1, sigT = 0;
  function tagSignals() {
    for (const e of sigEdges) e.sg = null;
    sigEdges.length = 0; sigVer = G.version;
    for (const sites of sigSites.values()) for (const site of sites) {
      const n = G.nearestNode(site.x, site.z, 1.2, false); if (n < 0 || NDEG[n] < 2) continue;
      for (const e of NIN[n]) {
        if (e.ped || e.rank === 6) continue;   // (not on a pedestrian street, nor at a roundabout)
        let bi = -1, bd = 0.93;
        for (let i = 0; i < site.legs.length; i++) { const l = site.legs[i]; if (!l.inb) continue; const d = -(e.dx * l.ax + e.dz * l.az); if (d > bd) { bd = d; bi = i; } }
        if (bi >= 0) { e.sg = { site, g: site.legs[bi].g }; sigEdges.push(e); }
      }
    }
  }
  world.onTile((kind, t) => {
    const key = t.i + '_' + t.j;
    if (kind === 'full') {
      if (t.data && t.data.roads && t.data.roads.length) {
        addQ.push(t);
        const items = t.data.props && t.data.props.items;
        if (items && items.some(i => i.k === 'signal')) sigSites.set(key, signalSites(t.data.roads, items));
      }
      return;
    }
    sigSites.delete(key);
    const qi = addQ.indexOf(t); if (qi >= 0) addQ.splice(qi, 1);
    if (stepping && stepping.key === key) stepping = null;
    if (G.dropTile(key)) { killOnDeadEdges(); if (!graphDirty) dirtyAt = time; graphDirty = true; plansDirty = true; planGen = null; }
  });
  let tileMs = 0, aliveMs = 0, aliveMax = 0;
  function tiles(cx, cz) {
    if (!stepping && addQ.length) { // nearest waiting tile first
      let bi = 0, bd = 1e18;
      for (let i = 0; i < addQ.length; i++) { const t = addQ[i], dx = (t.i + 0.5) * 500 - cx, dz = (t.j + 0.5) * 500 - cz, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
      const t = addQ.splice(bi, 1)[0];
      stepping = G.addTile(t.i + '_' + t.j, t.data.roads, t.i * 500, t.j * 500); stepping.src = t; planGen = null;
    }
    if (stepping) {
      const t0 = performance.now();
      if (G.stepTile(stepping, 2)) { if (!graphDirty) dirtyAt = time; graphDirty = true; plansDirty = true; planGen = null; stepping = null; }
      tileMs = performance.now() - t0;
    } else tileMs = 0;
    // judge the new roads once the burst of tiles is in (or after a second at the latest)
    if (graphDirty && !stepping && (!addQ.length || time - dirtyAt > 1.5)) {
      const t0 = performance.now(); G.recomputeAlive(); graphDirty = false; nextCand = 0;
      aliveMs = performance.now() - t0; if (aliveMs > aliveMax) aliveMax = aliveMs;
    }
    if (sigVer !== G.version && !stepping) tagSignals();
    if (plansDirty && !stepping && !addQ.length && !graphDirty) { planGen = planJob(); plansDirty = false; }
    if (planGen && !stepping && planGen.next().done) planGen = null;
  }

  const focus={paired:false},sharedSteps={tick:-1,first:-1,remainder:0};
  const density=sharedDensity(G,LANE_PER_CAR,MAXV);
  let admissionTarget=0, acc = 0, stepN = 0;
  function update(dt, cam) {
    frames++;
    cam = cam || camera;
    cam.updateMatrixWorld();
    inv.copy(cam.matrixWorld).invert();
    fm.multiplyMatrices(cam.projectionMatrix, inv); frustum.setFromProjectionMatrix(fm);
    const cx = cam.position.x, cz = cam.position.z;
    const now=streetNow();
    const synced=!!env.sharedStreets?.();
    // A queue can form before the first peer appears. Start on the same
    // 30 Hz clock and player-centred grid, then sample new neighbours on
    // the very next tick instead of waiting for the next 10 Hz reaction.
    const paired=focus.paired;
    focus.paired=false;
    streetFocus(focus,car,synced && env.streetPeers?.(),cx,cz,synced);
    if(paired!==focus.paired)nextReaction=0;
    sellers.update(focus.x,focus.z,now,synced?null:vs,baseY);
    // Held still by a player (holdStreet), here or on another phone: gone round like a parked car.
    if(synced)for(const v of vs)if(v.street)v.held=v.aside=v.heldUntil>now || now-v.heldSeen<300;
    if(synced)for(const v of vs)if(!v.street && v.vendorId===undefined){
      const own=!v.fly && !v.grinder && !v.dwell && !v.sigHold && !v.driverOut;
      // One that drives on past the end of its shared route is on this phone alone, and
      // often turns across a queue: it and the shared traffic would wait for each other.
      const tail=own && v.exitTail;
      // A patrol car that is stuck: face to face with a shared vehicle where the two do not fit, across its way, behind another patrol car
      // that is, or at a parked car it cannot get past. Only this player has it, so the street would wait here and nobody else would see for what.
      // Behind the player, or in a queue that goes its way, it is where it should be.
      const met=v.hold ? v.why2 : v.blocker;
      const patience=!met ? 5 : met!=='player' && (met.throughUntil>now || met.street && Math.cos(met.h-v.h)<.5) ? 2.5 : 15;
      if(own && !tail && v.stuck>patience)v.throughUntil=now+3000;
      const through=own && v.throughUntil>now;
      v.aside=v.solo || own && v.stuck>(tail ? 1 : 4) || through;   // solo: only this player sees it, so the shared traffic takes no notice of it at all
      v.ignored=v.solo || own && v.stuck>15 || through || tail && (v.ignored || v.stuck>2.5);   // no way round it either: through it rather than a street that never moves again
    }
    avoidance.refresh(synced, synced && env.streetPeers?.(), synced && vs);
    let reserved=0, tails=0, vendorsInRange=0, solo=0;
    // The opening frame still contains the outgoing private fleet.
    // Do not charge those cars to the shared budget or wait behind them.
    // Two spare instance slots cover visible end-of-route handovers.
    // Looking away from one must not admit an unrelated shared departure.
    if(synced) for(const v of vs)if((!v.street||v.fly||v.stranded||v.down) &&
      (sharing||!privateDeparture(v)) && (!v.exitTail || ++tails>2)) {
      // A vendor entering the outer 235 m streaming ring must not
      // evict an unrelated car halfway through a shared intersection.
      if(v.vendorId!==undefined && !v.vendorInRange)continue;
      // Only this player has it (a job's): it needs a slot to be drawn, but it must not cost the street a vehicle the others have.
      if(v.solo)solo++;
      if(focus.shared && v.vendorId!==undefined)vendorsInRange++;
      reserved++;
    }
    // Admission happens before reactions. A player already standing on
    // the street must be in the very first collision test after a jump.
    const capacity=Math.max(0,MAXV-reserved);
    // The ones another player decides for must all fit, whatever this phone has of its own (patrol cars, vendors):
    // with 54 there and room for 53 here, the last in the queue was on one screen only. They take the spare instances.
    const room=Math.max(capacity,Math.min(MAXV,CAP-4-reserved));
    admissionTarget=focus.shared?density(focus.x,focus.z):target;
    const slots=Math.min(capacity,Math.max(0,admissionTarget-reserved+vendorsInRange+solo));
    const moved=Math.abs(car.x-lastPlayerX)>12 || Math.abs(car.z-lastPlayerZ)>12;
    pairedSteps(sharedSteps,now,focus.shared,!sharing || !lanes.active.size || moved, synced && !lanes.active.size && !moved);
    const {first,tick}=sharedSteps;
    let enabled=sharing;
    for(let i=first;i<=tick;i++){
      const stamp=focus.shared?i*100/3:now;
      samplePlayers=!sharing || stamp>=nextReaction || stamp<nextReaction-200 || moved;
      if(synced && samplePlayers)observePlayers();
      enabled=synced && lanes.update(cx,cz,stamp,slots,focus.x,focus.z,focus.shared,capacity,room);
      if(i<tick)separateBodies(vs,focus.x,focus.z,STEP);
    }
    if(enabled&&!sharing)for(let i=vs.length-1;i>=0;i--)if(privateDeparture(vs[i]))removeAt(i);
    sharing=enabled;
    acc += Math.min(dt, 0.1);
    if (acc >= STEP) markLazy(cx, cz, cam.position.y);
    while (acc >= STEP) { acc -= STEP; stepAll(STEP); }
    tiles(cx, cz);
    if(sharing) arrotini.update(Math.min(dt,0.1));
    cull(cx, cz);
    // Private and mission spawns still require the pruned graph.
    if (time>=nextCand || hyp2(cx-candX,cz-candZ)>40) {
      rebuildCandidates(cx,cz);nextCand=time+.7;
    }
    if (!sharing && PLANS.length && (counts.bus || 0) < CAPS.bus && time >= nextBus) {
      nextBus = time + 1.2;
      rebuildBusCandidates(cx, cz);
      for (let k = 0; k < 8; k++) if (trySpawnBus()) break;
    }
    // Allow a second coach in busy areas, within the existing traffic budget.
    // Unlike an AMAT service it follows the bus road graph without a stop plan.
    if (!sharing && time >= nextCoach && (counts.tourCoach || 0) < (target >= 30 ? 2 : 1) && vs.length < target && candEdges.length) {
      let coach = spawnOffscreen('tourCoach', R_SPAWN_MIN, R_KEEP_UNSEEN - 10, (_x,_z,e)=>e.len>21 && e.w>=7);
      if (!coach && PLANS.length) {
        rebuildBusCandidates(cx,cz);
        for (let k=0;k<8 && !coach;k++) coach=trySpawnBus('tourCoach');
      }
      // The generic offscreen spawner also serves missions. Only this
      // background coach should leave when shared traffic takes over,
      // just like the bus-plan fallback and the other private vehicles.
      if (coach) coach.ambient = true;
      nextCoach = time + (coach ? 4 + 3*Math.random() : 1.8);
    }
    const deficit = target - vs.length;
    if (!sharing && deficit > 0) {
      let tries = deficit > 12 ? 40 : 6, made = deficit > 12 ? 10 : 2;
      while (tries-- > 0 && made > 0) if (trySpawn()) made--;
    }
    if(!sharing) arrotini.update(Math.min(dt, 0.1));   // the knife-grinders: where each one is on his loop, and one that comes within range takes shape on the road (src/traffic/arrotini.js)
    fx.begin();
    if (pursuits.cars.length) pursuits.step(performance.now(), dt, fx, groundY);
    police.update(Math.min(dt, 0.1), fx); gags.update(Math.min(dt, 0.1), fx); fx.mark();
    carrozze.update(Math.min(dt, 0.1)); vendors.update(Math.min(dt, 0.1));
    if(first<=tick)separateBodies(vs,focus.x,focus.z,focus.shared?STEP:dt);
    writeAgents();
  }

  // ---------- speech balloons ----------
  const headY = v => groundY(v.x, v.z) + (v.fly ? v.fly.y : 0) + (v.ty.hy || 1.4);
  const shoutAt = (v, text) => env.shout?.(v.x, headY(v), v.z, text, () => v.dead ? null : { x: v.x, y: headY(v), z: v.z });

  // ---------- yeet: a hit vehicle is launched, tumbles, bounces, slides, rights itself ----------
  const GRAV = 9.81;
  function launch(v, vx, vz, vy, chain, tame = 1, remote = false) {   // tame < 1: a heavy vehicle (bus) rocks over rather than tumbling
    if (v.street && !remote) {
      // Simulate the same quantized impulse the other clients receive.
      vx = Math.round(vx * 2) / 2; vz = Math.round(vz * 2) / 2; vy = Math.round(vy * 4) / 4;
    }
    tame *= spinCar(vy);
    if(v.exitReservation)v.exitReservation.recoverable=false;
    if(v.street){v.wreckUntil=streetNow()+24000;v.repaired=remote;v.remoteWreck=remote;v.settle=null;v.wreckSent=-Infinity;}
    if(v.street&&!remote)api.onStreetEvent?.(v.streetId,'hit',vx,vz,vy,v.x,v.z);
    let seed=v.streetId;
    const random=v.street ? ()=>mix(++seed)/4294967296 : Math.random;
    const sg = () => random() < 0.5 ? -1 : 1;
    if (v.vendorId !== undefined && !remote) api.onVendorEvent?.(v,'launch',vx,vz,vy);
    v.fly = { vx, vz, vy, remote, y: 0.15, yaw: sg() * (2 + random() * 4) * tame, sp: (random() - 0.5) * 7 * tame, sr: sg() * (3 + random() * 6) * tame,
      bounces: 0, phase: 0, t: 0, chain, hit: new Set() };
    v.v = 0; v.dwell = 0; v.filtO = null; v.stopT = 0; v.latT = 0; v.ot = null; v.rv = 0;
  }
  // The Timpulata sends vehicles flying too (main.js): the nearest within reach of (x, z), in front of (fx, fz) or all round when they are 0. Returns where it was, or null.
  // only: that vehicle and no other, and no chaos for the police (an offender's car, src/jobs/job-civic.js)
  function slap(x, z, fx, fz, reach, only) {
    let best = null, bd = 1e9;
    for (const o of only ? [only] : vs) {
      if (o.fly || o.dead || o.ty.mass > 5) continue;   // (not a bus)
      const dx = o.x - x, dz = o.z - z, d = hyp2(dx, dz) - o.ty.L * 0.4;
      if (d >= reach || d >= bd || dx * fx + dz * fz < 0) continue;
      best = o; bd = d;
    }
    if (!best) return null;
    return yeet(best, x, z, 8.5, !!only);
  }
  // v sent flying away from (x, z), as the Timpulata does (and the end of A Boccia, src/boccia.js). Returns where it was. quiet: no chaos for the police (an offender's car, src/jobs/job-civic.js)
  function yeet(v, x, z, up = 8.5, quiet = false) {
    if (v.fly || v.dead) return null;
    v.pinT = 0;
    const dx = v.x - x, dz = v.z - z, d = hyp2(dx, dz) || 1, hs = v.ty.mass <= 1.3 ? 13 : 10;
    const at = { x: v.x, y: baseY(v) + 1.1, z: v.z };
    launch(v, dx / d * hs, dz / d * hs, up, 0);
    shoutAt(v); v.honkAt = time + 0.5; if (!quiet && !(v.cop && v.cop.mob)) police.chaos(v.cop ? 'hitcop' : 'yeet'); sfx('crunch', 0.5);
    return at;
  }
  // The Buaffa on a vehicle (main.js; and the Timpulata on a bus, which never flies): no flight, a shove of a hand's width and a rock on its springs, so it shows it was
  // slapped (the owner, 7 Dec 2026). The heavier, the less it moves. Returns where the hand landed, or null.
  function nudge(x, z, fx, fz, reach) {
    let v = null, bd = 1e9;
    for (const o of vs) {
      if (o.fly || o.dead) continue;
      const dx = o.x - x, dz = o.z - z, d = hyp2(dx, dz) - o.ty.L * 0.4;
      if (d >= reach || d >= bd || dx * fx + dz * fz < 0) continue;
      if (Math.abs(baseY(o)-groundY(x,z)-(car.deck||0))>2.6) continue;
      v = o; bd = d;
    }
    if (!v) return null;
    const dx = v.x - x, dz = v.z - z, d = hyp2(dx, dz) || 1, nx = dx / d, nz = dz / d, k = 1 / Math.max(0.7, Math.sqrt(v.ty.mass));
    v.ex += nx * 1.8 * k; v.ez += nz * 1.8 * k;   // (ex/ez die away at 4/s: about 0.45 m for a car)
    const side = -nx * Math.cos(v.h) + nz * Math.sin(v.h), fwd = nx * Math.sin(v.h) + nz * Math.cos(v.h);   // along its right and its nose
    v.rk = { t0: performance.now(), a: side * 0.13 * k, p: -fwd * 0.07 * k };
    v.honkAt = time + 0.35; if (Math.random() < 0.6) shoutAt(v);
    api.driverScenes?.provoke(v);
    const r = Math.min(d, (v.ty.W || 1.6) * 0.5);
    return { x: v.x - nx * r, y: baseY(v) + 1.0, z: v.z - nz * r };
  }
  // A slap knocks the rider off a vespa, a scooter or a monopattino (main.js; the owner, 7 Dec 2026): the rider's sprite flies as anyone of the street does
  // (src/streetlife/pedestrians.js fling, then gets up and walks on), and the scooter tips over and lies there until nobody is looking. Returns where the rider was, or null.
  function knockRider(x, z, fx, fz, reach) {
    let v = null, bd = 1e9;
    for (const o of vs) {
      if (!o.ty.scooter || !(o.rid > 0) || o.fly || o.dead) continue;
      const dx = o.x - x, dz = o.z - z, d = hyp2(dx, dz);
      if (d >= reach || d >= bd || dx * fx + dz * fz < -0.3 * d) continue;
      v = o; bd = d;
    }
    const r = v && peds ? peds.puppet(v.rid) : null; if (!r) return null;
    const variant = r.v, rx = r.x, rz = r.z, ry = r.y || baseY(v);
    peds.remove(v.rid); v.rid = -1; v.noRider = true;
    const dx = rx - x, dz = rz - z, d = hyp2(dx, dz) || 1, nx = dx / d, nz = dz / d;
    peds.fling(variant, rx, rz, nx, nz);
    const sg = -nx * Math.cos(v.h) + nz * Math.sin(v.h) < 0 ? -1 : 1, fs = v.v * 0.6;
    launch(v, nx * 2.2 + Math.sin(v.h) * fs, nz * 2.2 + Math.cos(v.h) * fs, 1.6, 0);
    Object.assign(v.fly, { sr: sg * 3.8, sp: 0, yaw: (Math.random() - 0.5) * 2 });
    v.down = true;
    if (v.cop && !v.cop.mob) police.chaos('hitcop');
    sfx('crunch', 0.35);
    return { x: rx, y: ry + 1.25, z: rz };
  }
  // A Boccia (src/boccia.js): the nearest vehicle that can be slapped, within reach of (x, z) and in front of (fx, fz) when there is one there, else all round. Buses are left alone, as by the Timpulata.
  function pick(x, z, fx, fz, reach, skip) {   // skip(x, z, v): leave that one alone
    let ahead = null, ad = reach, any = null, nd = reach;
    for (const o of vs) {
      if (o.fly || o.dead || o.ty.mass > 5 || (skip && skip(o.x, o.z, o))) continue;
      const dx = o.x - x, dz = o.z - z, d = hyp2(dx, dz);
      if (d < nd) { nd = d; any = o; }
      if (d < ad && dx * fx + dz * fz > 0) { ad = d; ahead = o; }
    }
    return ahead ? { v: ahead, d: ad, ahead: true } : any ? { v: any, d: nd, ahead: false } : null;
  }
  // held where it stands for s seconds, rocking a little (the crowd of A Boccia is round it); 0 lets it go
  function pin(v, s) { v.pinT = s; if (s > 0) { v.v = 0; v.acc = 0; } }
  // is there a building wall (walls2d, not a bridge or tunnel wall) within r of the point the flying car moves to
  function hitsWall(x0, z0, x, z, r) {
    let hit = false;
    walls2d.query(x - r, z - r, x + r, z + r, seg => { if (hit || seg.lv !== undefined) return; const q = closestOnSeg(x, z, seg); if (hyp2(x - q[0], z - q[1]) < r && hyp2(x0 - q[0], z0 - q[1]) >= hyp2(x - q[0], z - q[1]) - 1e-3) hit = true; });
    return hit;
  }
  function stepFly(v, dt) {
    const f = v.fly, ty = v.ty;
    f.t += dt;
    const restY = 0.5 * (Math.abs(Math.sin(v.roll)) * ty.W * 0.9 + Math.abs(Math.sin(v.pitch || 0)) * ty.L * 0.2);
    if (f.phase === 0) { // in the air or sliding
      f.vy -= GRAV * dt; f.y += f.vy * dt;
      if (f.y < 6 && hitsWall(v.x, v.z, v.x + f.vx * dt, v.z + f.vz * dt, Math.max(1, (v.ty.W || 1.6) * 0.5))) { f.vx *= -0.3; f.vz *= -0.3; f.yaw *= -0.5; }   // a building wall: back off it (the owner, 6 Dec 2026: cars vanished into buildings)
      v.x += f.vx * dt; v.z += f.vz * dt;
      v.h += f.yaw * dt; v.pitch = (v.pitch || 0) + f.sp * dt; v.roll += f.sr * dt;
      const speed = hyp2(f.vx, f.vz);
      if (f.y <= restY) {
        f.y = restY;
        if (f.vy < -1.8) { f.vy = -f.vy * 0.42; f.vx *= 0.72; f.vz *= 0.72; f.yaw *= 0.6; f.sp *= 0.5; f.sr *= 0.55; f.bounces++; }
        else {
          f.vy = 0; const k = Math.exp(-2.4 * dt); f.vx *= k; f.vz *= k; f.yaw *= Math.exp(-3 * dt); f.sp *= Math.exp(-5 * dt); f.sr *= Math.exp(-5 * dt);
          if (speed < 0.6) { f.phase = 1; f.t = 0; v.roll = wrapPi(v.roll); v.pitch = wrapPi(v.pitch); }
        }
      }
      if (f.y < 1.2 && speed > 5) { // chain reaction: hit another vehicle on the way
        for (const o of vs) {
          if (o === v || o.fly || f.hit.has(o.id) || f.chain >= 3 || o.ty.mass > 5) continue;
          const dx = o.x - v.x, dz = o.z - v.z, rr = (ty.L + o.ty.L) * 0.32;
          if (dx * dx + dz * dz > rr * rr) continue;
          f.hit.add(o.id);
          const k = (o.ty.mass <= 1.3 ? 0.8 : 0.5) * (ty.mass >= 1.5 ? 1.1 : 1), d = hyp2(dx, dz) || 1;
          // Let the originating simulation choose which shared cars were hit.
          // A remote replay can still slow this car but must not invent victims.
          if(!(f.remote && o.street)) launch(o, (f.vx * 0.7 + dx / d * speed * 0.3) * k, (f.vz * 0.7 + dz / d * speed * 0.3) * k, (3.2 + speed * 0.25) * k, f.chain + 1,1,f.remote);
          f.vx *= 0.55; f.vz *= 0.55;
          shoutAt(o); if(!f.remote) police.chaos(o.cop ? 'hitcop' : 'chain');
          break;
        }
      }
      if (f.y <= restY + 0.01) wallPush(v);
    } else if (f.phase === 1) { // lying there for a moment, then the driver rights it with a hop
      if (v.down) { v.hide = true; return; }   // nobody to right it: a scooter whose rider was slapped off lies there until it goes
      const tilted = Math.abs(v.roll) > 0.35 || Math.abs(v.pitch) > 0.35;
      if (f.t > (tilted ? 1.8 : 0.5)) { f.phase = 2; f.t = 0; f.r0 = v.roll; f.p0 = v.pitch; }
    } else {
      const u = Math.min(1, f.t / 0.7), e = u * u * (3 - 2 * u);
      v.roll = f.r0 * (1 - e); v.pitch = f.p0 * (1 - e);
      f.y = 0.45 * Math.sin(u * Math.PI);
      if (u >= 1) {
        v.fly = null; v.roll = 0; v.pitch = 0; v.v = 0; v.stopT = 0.4; v.stuck = 0; v.honkAt = time + 0.3;
        // Never snap a wreck back across buildings to a slot already far away.
        if(v.street){v.stranded=true;if(!v.repaired)api.onWreckSettled?.();return;}
        if (v.vendorId !== undefined) return;
        const e0 = v.route[0], lat = Math.abs((v.x - NX[e0.a]) * e0.rx + (v.z - NZ[e0.a]) * e0.rz);
        if (lat > 6) v.hide = true; // too far off the road: goes away once nobody is looking
      }
    }
  }

  // ---------- the player ----------
  const E = 0.25;   // the player's circles and yaw inertia: car.foot (src/player/player-footprint.js)
  function wallPush(v) {
    const s = Math.sin(v.h), c = Math.cos(v.h);
    for (const [zo, r] of v.ty.circ) {
      const cx = v.x + s * zo, cz = v.z + c * zo;
      walls2d.query(cx - r, cz - r, cx + r, cz + r, seg => {
        if (seg.lv !== undefined) return;   // a parapet or tunnel wall on its own level (src/roads/bridges.js)
        const q = closestOnSeg(v.x + s * zo, v.z + c * zo, seg);
        const dx = v.x + s * zo - q[0], dz = v.z + c * zo - q[1], d = hyp2(dx, dz);
        if (d < r && d > 1e-4) { v.x += dx / d * (r - d); v.z += dz / d * (r - d); }
      });
    }
  }
  function collidePlayer(pc) {
    police.collide(pc);
    const sn = Math.sin(pc.th), cs = Math.cos(pc.th), F = pc.foot || FOOT, FA = F.a, NA = FA.length, PR = F.r, I_YAW = F.iy;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i], ty = v.ty, dx = v.x - pc.x, dz = v.z - pc.z, reach = ty.L / 2 + F.reach;
      if (v.fly || !(dx * dx + dz * dz <= reach * reach) || !Number.isFinite(v.h)) continue;   // (one without a valid place never touches the player)
      let touched = false;
      const vsn = Math.sin(v.h), vcs = Math.cos(v.h);
      for (let sg = 0; sg < NA; sg++) {
        const a = FA[sg];
        for (let k = 0; k < ty.circ.length; k++) {
          const px = pc.x + sn * a, pz = pc.z + cs * a, zo = ty.circ[k][0], r = ty.circ[k][1];
          let nx = px - (v.x + vsn * zo), nz = pz - (v.z + vcs * zo), d = hyp2(nx, nz);
          const rs = PR + r;
          if (d >= rs) continue;
          if (d < 1e-4) { nx = sn; nz = cs; d = 1e-4; } else { nx /= d; nz /= d; }
          const mob = v.cop && (v.cop.mob || v.cop.pursue), pen = rs - d, mp = 1, mv = mob ? (v.cop.mob ? 1.6 : 2.4) : ty.mass, lx = cs, lz = -sn;   // a hunting picciotto or a chasing police car rides like a wall: heavier than the lapa, never sent flying (the owner, 22 Nov 2026)
          if (!mob && yieldContact(v,pc,nx,nz,vsn,vcs,pen)) continue;
          touched = true;
          const vn = (pc.vx + pc.w * a * lx - (vsn * v.v + v.ex)) * nx + (pc.vz + pc.w * a * lz - (vcs * v.v + v.ez)) * nz;
          const heavy = mv >= 5;   // a bus: knocked over only by a real hit (ty.yeetV), a short hop, tipping rather than tumbling
          if (!mob && vn < -(heavy ? ty.yeetV || 1e9 : CAR_LAUNCH)) { // YEET: the vehicle is launched, the lapa only gets a light knock
            const rel = -vn, sc = heavy ? ty.yeetK : mv <= 1.3 ? 1 : 0.65, pv = hyp2(pc.vx, pc.vz) || 1;
            let ux = -nx * 0.45 + pc.vx / pv * 0.55, uz = -nz * 0.45 + pc.vz / pv * 0.55; const um = hyp2(ux, uz) || 1; ux /= um; uz /= um;
            const hs = throwCar(rel) * sc;
            launch(v, ux * hs, uz * hs, liftCar(rel) * sc, 0, heavy ? 0.35 : 1);
            v.x -= nx * pen; v.z -= nz * pen;
            const j = (ty.yeetJ || 0.1) * rel; pc.vx += nx * j; pc.vz += nz * j; pc.vf = pc.vx * sn + pc.vz * cs;
            shoutAt(v); v.honkAt = time + 0.5; if (!(v.cop && v.cop.mob)) police.chaos(v.cop ? 'hitcop' : 'yeet');   // a picciotto sent flying is self-defence: no chaos sfx('crunch', clamp(0.6 + rel / 16, 0.6, 1.4));
            return;
          }
          const shP = mv / (mp + mv), shV = mp / (mp + mv);
          pc.x += nx * pen * shP; pc.z += nz * pen * shP; v.x -= nx * pen * shV; v.z -= nz * pen * shV;
          if (vn < 0) {
            if (vn < -1.2) sfx('crunch', clamp(-vn / 6, 0.25, 0.9));   // a shunt: quieter than sending it flying
            const arm = a * (lx * nx + lz * nz), j = -(1 + E) * vn / (1 / mp + 1 / mv + arm * arm / I_YAW);
            pc.vx += j / mp * nx; pc.vz += j / mp * nz; pc.w = clamp(pc.w + clamp(j * arm / I_YAW * 0.7, -1.6, 1.6), -3.2, 3.2);
            pc.vf = pc.vx * sn + pc.vz * cs;
            const dvx = -j / mv * nx, dvz = -j / mv * nz, along = dvx * vsn + dvz * vcs;
            v.v = Math.max(0, v.v + along); v.ex += dvx - along * vsn; v.ez += dvz - along * vcs;
          }
        }
      }
      if (touched) {
        if (v.dp) gags.bump(v);
        if (v.cop && !v.cop.mob && hyp2(pc.vx, pc.vz) > 6) police.chaos('hitcop');
        if (v.stopT <= 0) { v.honkAt = time + 0.35 + Math.random() * 0.3; shoutAt(v); }
        v.stopT = Math.max(v.stopT, 1.0 + Math.random() * 0.8);
        wallPush(v);
      }
    }
  }

  // ---------- the tourist carrozze (src/traffic/carrozze.js): a closed loop between the Cattedrale, the Quattro Canti and the Teatro Massimo ----------
  // Out along the shortest way the horse may take, back by other streets where there are any (else the same street's other lane). Found in the resident graph when asked for, kept until the graph changes.
  // Two loops of the same kind: the carrozze (Cattedrale, Quattro Canti, Teatro Massimo) and the Sicilian cart's, short, in the market quarter: Piazza Sant'Anna (the Ballaro side), Piazza Garraffello and Piazza Caracciolo (the Vucciria). Ballaro's own node cannot be a stop: the graph only lets you leave it.
  const TOURS = {
    carrozza: { stops: [proj(38.1146, 13.3558), proj(38.115684, 13.36146), proj(38.1199, 13.3573)], pl: null, ver: -1 },
    carretto: { stops: [proj(38.1149181, 13.3651434), proj(38.1179401, 13.3649292), proj(38.1183, 13.3637)], pl: null, ver: -1 },
  };
  function shortest(a, b, ty, banned) {   // Dijkstra over the edges a carrozza may use, skipping the banned edge ids; the edges in order, or null
    const dist = new Map([[a, 0]]), prev = new Map(), open = [[0, a]];
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, n] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (n === b) break;
      if (d > dist.get(n) || dist.size > 4000) continue;
      for (const c of NOUT[n]) { if (c.dead || !allowed(c, ty) || (banned && banned.has(c.id))) continue; const nd = d + c.len; if (nd < (dist.get(c.b) ?? 1e9)) { dist.set(c.b, nd); prev.set(c.b, c); open.push([nd, c.b]); } }
    }
    if (!prev.has(b)) return null;
    const out = []; for (let e = prev.get(b); e; e = prev.get(e.a)) out.unshift(e); return out;
  }
  function tourPlan(kind = 'carrozza') {
    const T_ = TOURS[kind];
    if (T_.pl && T_.ver === G.version && !T_.pl.edges.some(e => e.dead)) return T_.pl;
    T_.pl = null; T_.ver = G.version;
    const ty = TYPES[kind], ns = T_.stops.map(p => G.nearestNode(p[0], p[1], 70, false));
    if (ns.some(n => n < 0) || ns[0] === ns[1] || ns[1] === ns[2]) return null;
    const out = [...(shortest(ns[0], ns[1], ty) || []), ...(shortest(ns[1], ns[2], ty) || [])];
    if (out.length < 4) return null;
    const ban = new Set(); for (const e of out) { ban.add(e.id); if (e.rev >= 0) ban.add(e.rev); }
    const back = shortest(ns[2], ns[0], ty, ban) || [...(shortest(ns[2], ns[1], ty) || []), ...(shortest(ns[1], ns[0], ty) || [])];
    const edges = [...out, ...back];
    if (back.length < 2 || edges[edges.length - 1].b !== edges[0].a) return null;
    return (T_.pl = { edges, stops: [], closed: true, row: 0 });
  }
  function spawnTour(kind = 'carrozza') {   // a carrozza (or the Sicilian cart) on its loop, out of view
    const pl = tourPlan(kind); if (!pl) return null;
    const cands = [], cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < pl.edges.length; i++) {
      const e = pl.edges[i], dx = (NX[e.a] + NX[e.b]) / 2 - cx, dz = (NZ[e.a] + NZ[e.b]) / 2 - cz, d2 = dx * dx + dz * dz;
      if (!e.dead && e.len > 14 && d2 > R_SPAWN_MIN * R_SPAWN_MIN && d2 < R_SPAWN_MAX * R_SPAWN_MAX) cands.push([pl, i]);
    }
    if (!cands.length) return null;
    for (let k = 0; k < 8; k++) { const v = trySpawnBus(kind, cands); if (v) { v.tour = true; return v; } }
    return null;
  }
  const baseY = v => { const dk = v.route[0] && v.route[0].br ? topY(v.x, v.z) : NaN; return (dk === dk ? dk : groundY(v.x, v.z)) + (v.fly ? v.fly.y : 0); };   // where the vehicle's wheels are (bridge decks too)

  const separateBodies=bodySolver(baseY,lanes.rewind,(v,x,z)=>
    v.inLane && focus.paired ? walkerBlocksRewind(v,x,z,obstacles,obstacleCount,baseY,groundY) :
    car.onFoot && Math.abs(car.x-x)<v.ty.halfDiagonal+1 && Math.abs(car.z-z)<v.ty.halfDiagonal+1 &&
    Math.abs(baseY(v)-car.footY)<2.6 && footBlocksVehicleStep(car,v,x,z,v.h));

  // ---------- police, lookouts, team bus, double parking: they steer ordinary vehicles through this small interface ----------
  function spawnOffscreen(name, dmin, dmax, edgeOk, hidden) { // a new vehicle out of view, dmin..dmax metres from the lapa, on an edge edgeOk(midX, midZ, edge) accepts; hidden(x, z), if given, replaces 'out of view' (a roadblock round a corner ahead)
    if (!candEdges.length) return null;
    const ty = TYPES[name], tot = candCum[candCum.length - 1];
    for (let k = 0; k < 40; k++) {
      let lo = 0, hi = candCum.length - 1; const r = Math.random() * tot;
      while (lo < hi) { const m = (lo + hi) >> 1; if (candCum[m] < r) lo = m + 1; else hi = m; }
      const e = candEdges[lo]; if (!allowed(e, ty) || (ty.copV && e.ped)) continue;
      if (edgeOk && !edgeOk((NX[e.a] + NX[e.b]) / 2, (NZ[e.a] + NZ[e.b]) / 2, e)) continue;
      const t = Math.min(e.len - 0.5, ty.L * 0.5 + 0.5 + Math.random() * Math.max(0, e.len - ty.L - 1)), pref = Math.random() < 0.55 ? 1 : -1;
      const off = laneOff(e, { pref, ty }), x = NX[e.a] + e.dx * t + e.rx * off, z = NZ[e.a] + e.dz * t + e.rz * off;
      const dp = hyp2(x - car.x, z - car.z); if (dp < dmin || dp > dmax) continue;
      if (hyp2(x - camera.position.x, z - camera.position.z) < R_SPAWN_MIN || (hidden ? !hidden(x, z) : inView(x, groundY(x, z) + 1, z, ty.L * 0.6 + 3))) continue;
      let clear = true; for (const o of vs) if (hyp2(o.x - x, o.z - z) < (ty.L + o.ty.L) * 0.5 + 4) { clear = false; break; }
      if (!clear) continue;
      const v = vehicleRecord({ id: ++nextId, ty, name, x, z, h: Math.atan2(e.dx, e.dz), v: Math.min(e.v * ty.vf, ty.vcap) * 0.7, ex: 0, ez: 0, route: [e], t, pref,
        lat: 0, latT: 0, drv: 0.9 + Math.random() * 0.15, stopT: 0, honkAt: -1, blockT: 0, wait: 0, stuck: 0, sigW: 0, sigHold: false, rv: 0, ot: null, otW: 0, otNext: 0, gap: 1e9, yaw: 0, roll: 0, col: pickW(ty.colObjs), age: 0, blocker: null });
      extendRoute(v);
      if (v.route.length < 2 && e.len < 40) continue;
      vs.push(v); counts[name] = (counts[name] || 0) + 1;
      return v;
    }
    return null;
  }
  function spawnAt(name, e, t, init) { // a new vehicle on edge e, t metres along it, not in the lapa's way nor in view close by (the knife-grinders take shape on their loops, src/traffic/arrotini.js); init(v) runs before its route is built
    const ty = TYPES[name]; if (!allowed(e, ty)) return null;
    const pref = Math.random() < 0.55 ? 1 : -1, off = laneOff(e, { pref, ty }), x = NX[e.a] + e.dx * t + e.rx * off, z = NZ[e.a] + e.dz * t + e.rz * off;
    const dc = hyp2(x - camera.position.x, z - camera.position.z);
    if (dc < R_SPAWN_MIN || hyp2(x - car.x, z - car.z) < 18 || (dc < R_FAR && inView(x, groundY(x, z) + 1, z, ty.L * 0.6 + 3))) return null;
    for (const o of vs) if (Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14 && hyp2(o.x - x, o.z - z) < (ty.L + o.ty.L) * 0.5 + 4) return null;
    const v = vehicleRecord({ id: ++nextId, ty, name, x, z, h: Math.atan2(e.dx, e.dz), v: Math.min(e.v * ty.vf, ty.vcap) * 0.7, ex: 0, ez: 0, route: [e], t, pref,
      lat: 0, latT: 0, drv: 0.9 + Math.random() * 0.15, stopT: 0, honkAt: -1, blockT: 0, wait: 0, stuck: 0, sigW: 0, sigHold: false, rv: 0, ot: null, otW: 0, otNext: 0, gap: 1e9, yaw: 0, roll: 0, col: pickW(ty.colObjs), age: 0, blocker: null });
    if (init) init(v);
    extendRoute(v); vs.push(v); counts[name] = (counts[name] || 0) + 1;
    return v;
  }
  // put a vehicle that left the graph (police boxing in) back on the nearest edge pointing its way
  function snap(v) {
    let best = null, bs = 1e9, bt = 0; const fx = Math.sin(v.h), fz = Math.cos(v.h);
    G.eachEdgeNear(v.x, v.z, 16, e => {
      if (!allowed(e, v.ty)) return;
      const ax = NX[e.a], az = NZ[e.a], t = (v.x - ax) * e.dx + (v.z - az) * e.dz;
      if (t < 0 || t > e.len) return;
      const cs = e.dx * fx + e.dz * fz; if (cs < 0.2) return;
      const al = Math.abs((v.x - ax) * e.rx + (v.z - az) * e.rz - laneOff(e, v)); if (al > 14) return;
      const sc = al + (1 - cs) * 8; if (sc < bs) { bs = sc; best = e; bt = t; }
    });
    if (!best) return false;
    v.route = [best]; v.t = bt; v.lat = 0; v.latT = 0; v.wait = 0; v.stuck = 0; v.blocker = null; extendRoute(v);
    return true;
  }
  const fx = createBeacons(scene, camera);
  const T = { vs, TYPES, car, camera, groundY, shoutAt, inView, snap, wallPush, stepFly, spawnOffscreen, spawnAt,
    spawnOn: (name, dmin, dmax, ok, hidden) => spawnOffscreen(name, dmin, dmax, (mx, mz) => ok(mx, mz), hidden),   // out of view where ok(x, z) says, either way along its road (the police roadblocks)
    spawnWhere: (name, dmin, dmax, ok) => spawnOffscreen(name, dmin, dmax, (mx, mz, e) => ok(mx, mz) && hyp2(NX[e.b] - car.x, NZ[e.b] - car.z) < hyp2(NX[e.a] - car.x, NZ[e.a] - car.z) - 3),   // the picciotti of a quarter (src/police/police.js): out of view, on a road inside it, heading for the lapa   // the picciotti of a quarter (src/police/police.js): out of view, on a road inside it
    spawnCop: (name, dmin, dmax, toward) => spawnOffscreen(name, dmin, dmax, toward ? (mx, mz, e) => hyp2(NX[e.b] - car.x, NZ[e.b] - car.z) < hyp2(NX[e.a] - car.x, NZ[e.a] - car.z) - 5 : null),
    uturn(v) { // a police car heading away from the lapa swings round on a two-way road
      const e = v.route[0]; if (!e || e.rev < 0 || v.cop.mode !== 'road') return false;
      const r = EDGES[e.rev]; v.route = [r]; v.t = clamp(r.len - v.t, 0, r.len); v.pref = -v.pref; v.blocker = null; extendRoute(v); return true;
    },
    spawnTeamBus() { rebuildBusCandidates(camera.position.x, camera.position.z); for (let k = 0; k < 12; k++) { const v = trySpawnBus('teamBus'); if (v) return v; } return null; },
    spawnTour, baseY, sharing:()=>sharing, grinder:lanes.grinder,
    removeVehicle(v) { const i = vs.indexOf(v); if (i >= 0) removeAt(i); },
    // a picciotto gets off his scooter (src/police/police.js): the rider's sprite goes, and who it was comes back so the same person walks on; ride() puts one back on
    unride(v) { const r = peds && v.rid > 0 ? peds.puppet(v.rid) : null; if (!r) return null; peds.remove(v.rid); v.rid = -1; v.noRider = true; return r.v; },
    ride(v) { v.noRider = false; } };
  police = createPolice(env, T);
  addEventListener('pd-yeet', e => police.chaos((e.detail && e.detail.kind) || 'yeet'));
  addEventListener('pd-fence', e => police.chaos((e.detail && e.detail.kind) || 'fence'));   // a smashed fence panel, garden wall or hedge (src/walls/fences.js, src/props/props.js): a little chaos   // the lapa launched a parked car (src/props/props.js): the same chaos as launching a traffic car
  gags = createGags(env, T, police);
  const carrozze = createCarrozze(env, T), vendors = createVendors(env, T);
  arrotini = createArrotini(T, { NX, NZ, NOUT, nearestNode: G.nearestNode });

  const api = {
    update, draw: writeInstances, collidePlayer, slap, nudge, knockRider, yeet, pick, pin,
    unride: v => T.unride(v),   // the civic scooter rider slapped off (src/jobs/job-civic.js): it called this on the api, where it was missing
    drop(v) { const i = vs.indexOf(v); if (i < 0 || v.cop || v.civ || v.fly) return false; removeAt(i); return true; },   // taken off the street at once (src/sciarra/sfida.js: a car standing in a Sciarra ring when it opens); not a police car or a civic offence, they have their own endings
    agents: () => agentsOut,
    spawnNamed: (name, dmin = 25, dmax = 120) => spawnOffscreen(name, dmin, dmax),   // one of a type out of view near the lapa: for the capture and test tools (through the debug handle)
    sharing: () => sharing,
    // an electric scooter with its rider for the civic duty job (src/jobs/job-civic.js) while the streets are shared: this player's own, never in the shared traffic; null when no road or no rider is free
    spawnScooter(dmin, dmax, ok) {
      const v = peds && spawnOffscreen('monopattino', dmin, dmax, ok); if (!v) return null;
      onPavement(v, true); v.solo = v.aside = v.ignored = true; giveRider(v);
      if (v.rid > 0) return v;
      T.removeVehicle(v); return null;
    },
    pursuits, chasing: () => police.heat() > 0,
    vehicles: vs, vehicleY: baseY, arrotini: arrotini.list, bindClock: arrotini.bindClock,   // src/audio/city-audio.js: the vehicles to hear, and the knife-grinders (each on duty has x, z, h and v, his vehicle once he is near enough to have one); bindClock(game.time): they work the DAY hours, 04:00 to 19:00
    // what another player's stolen street vehicle looks like (src/online/remotes.js): the same geometry and material as the one taken, nothing removed from the street
    streetLook(model) {
      if (!MODELS[model]) return null;
      const extras = [];
      if (model === 'bus' && SIGN) extras.push({ geometry: SIGN.geometry, material: SIGN.material, row: 0 });
      if (model === 'busOld' && SIGN_O) extras.push({ geometry: SIGN_O.geometry, material: SIGN_O.material, row: 0 });
      if (model === 'teamBus' && SIGN_T) extras.push({ geometry: SIGN_T.geometry, material: SIGN_T.material, row: TEAM_ROW });
      if (model === 'apePol') extras.push({ geometry: DECAL.geometry, material: DECAL.material });
      if (model === 'carretto') extras.push({ geometry: CART_DECAL.geometry, material: CART_DECAL.material });
      const ty = TYPES[model === 'carrozzaTour' ? 'carrozza' : model];
      return { model, length: ty?.L, width: ty?.W, line: (model === 'bus' || model === 'busOld') ? ROWS[0] : undefined, geometry: exterior(model), material: MAT, extras };
    },
    streetVehicles: lanes.active, peerLane:lanes.peerLane, junction:lanes.junction, alignQueue:lanes.alignQueue, seedQueue:lanes.seedQueue, alignDriver: lanes.alignDriver,
    restoreWreck(id,x,z,ttl,sx,sz){
      const v=lanes.active.get(id);
      if(!sharing||!v||v.dead||v.down||v.grinder||
         !((x-sx)**2+(z-sz)**2<=50**2) || !((x-v.x)**2+(z-v.z)**2<=215**2))return false;
      if(v.fly||v.stranded){
        // Keep the local bounce, then ease out the replay error. Only the
        // original crash sends a resting position, never its replicas.
        if(!v.remoteWreck || (x-v.x)**2+(z-v.z)**2>25**2)return false;
        v.settle={x,z};v.remoteWreck=false;v.wreckUntil=streetNow()+ttl;
        return true;
      }
      v.x=x;v.z=z;v.v=0;v.stranded=true;v.repaired=true;v.wreckUntil=streetNow()+ttl;
      return true;
    },
    // A job stops a vehicle of the shared traffic: every player sees it stand there, for ms or until it
    // is let go. False if this one cannot be stopped here: try another. If this player leaves, or goes further than 160 m, it drives on by itself.
    holdStreet(id,ms) {
      const v=lanes.active.get(id);
      if(!sharing||!v?.inLane||v.dead||v.fly||v.down||v.stranded||v.grinder||v.driverOut||v.held||!(ms>0))return false;
      // Whoever follows needs the room to pull out round it: not with somebody right behind.
      for(const o of lanes.active.values())if(o!==v && o.inLane && o.route[0]?.a===v.route[0].a && o.route[0].b===v.route[0].b && o.t<v.t && v.t-o.t<16)return false;
      if(!wayRound(v))return false;
      v.holdMine=true;v.heldUntil=streetNow()+Math.min(ms,180000);
      return true;
    },
    releaseStreet(id) {
      const v=lanes.active.get(id);
      if(!v?.holdMine)return false;
      v.holdMine=false;v.heldUntil=0;
      return true;
    },
    applyStreetTiming(id,lagMs,pace) {
      const v=lanes.active.get(id);
      if(!sharing||!v||v.dead||v.fly||v.stranded||v.grinder||!Number.isFinite(lagMs+pace))return false;
      v.syncAt=streetNow();v.syncUntil=v.syncAt+1100;
      v.syncLag=clamp(lagMs,0,850);v.syncPace=clamp(pace,0,1);
      return true;
    },
    applyStreetEvent(id,kind,vx,vz,vy,x,z,age=0,peer) {
      const v=lanes.active.get(id);
      if(!sharing||!v||v.dead||v.fly||!Number.isFinite(x+z)||(x-v.x)**2+(z-v.z)**2>35**2)return false;
      if(kind==='taken'){
        const i=vs.indexOf(v);
        if(i<0)return false;
        if(peer)api.driverScenes?.taken(v,peer,MODELS[v.ty.model]?.userData);
        lanes.taken(id,streetNow());removeAt(i);
      }else if(kind==='hit'&&Number.isFinite(vx+vz+vy)&&Math.hypot(vx,vz)<=35&&vy>=0&&vy<=18){
        // Undo the ordinary motion since the reported contact, then replay
        // the same bounded fixed steps used by the local launch.
        let elapsed=Number.isFinite(age)?clamp(age,0,.45):0;
        v.x-=Math.sin(v.h)*v.v*elapsed;
        v.z-=Math.cos(v.h)*v.v*elapsed;
        launch(v,vx,vz,vy,0,v.ty.mass>=5?.35:1,true);
        v.wreckUntil-=elapsed*1000;
        while(elapsed>0&&v.fly){
          const dt=Math.min(STEP,elapsed);
          stepFly(v,dt);elapsed-=dt;
        }
      }else return false;
      return true;
    },
    receiveVendorEvent(id,kind,x,z,vx,vz,vy,peer) {
      const v = sellers.get(id);
      if (!v || v.dead || v.fly || !Number.isFinite(x+z) || (x-v.x)**2+(z-v.z)**2 > 20**2) return false;
      if (kind === 'taken') {
        const i = vs.indexOf(v);
        if (i < 0) return false;
        if(peer)api.driverScenes?.taken(v,peer,MODELS[v.ty.model]?.userData);
        sellers.taken(id,streetNow());
        removeAt(i);
      } else if (kind === 'launch' && Number.isFinite(vx+vz+vy)) launch(v,vx,vz,vy,0,1,true);
      else return false;
      return true;
    },
    takeVehicle(v) {
      const i = vs.indexOf(v); if (i < 0 || v.dead || v.fly || !MODELS[v.ty.model]) return null;
      const model = v.ty.model, extras = [];
      if ((model === 'bus' || model === 'busOld') && SIGN) extras.push({ geometry: SIGN.geometry, material: SIGN.material, row: v.plan ? v.plan.row : v.row || 0 });
      if (model === 'teamBus' && SIGN_T) extras.push({ geometry: SIGN_T.geometry, material: SIGN_T.material, row: TEAM_ROW });
      if (model === 'apePol') extras.push({ geometry: DECAL.geometry, material: DECAL.material });
      if (model === 'carretto') extras.push({ geometry: CART_DECAL.geometry, material: CART_DECAL.material });
      const deckY = v.route[0]?.br ? topY(v.x, v.z) : NaN;
      const y = Number.isFinite(deckY) ? deckY : groundY(v.x, v.z);
      const stolen = { model, line: (model === 'bus' || model === 'busOld') ? ROWS[v.plan?.row ?? v.row ?? 0] : undefined, x: v.x, z: v.z, y, deck: y - groundY(v.x, v.z), rot: v.h, length: v.ty.L, width: v.ty.W, geometry: exterior(model), material: MAT, color: v.col.clone(), scale: [1, 1, 1], extras };
      // taking a patrol's car brings the police (at least three sirens); taking a picciotto's scooter counts with his quarter, not with them
      if (v.cop && v.cop.mob) dispatchEvent(new CustomEvent('pd-chaos', { detail: { kind: 'steal', amt: 8 } }));
      else if (v.cop || model === 'polizia' || model === 'carab' || model === 'apePol') police.chaos('steal');
      if (v.vendorId !== undefined) {
        api.onVendorEvent?.(v,'taken');
        sellers.taken(v.vendorId,streetNow());
      }
      if(v.street){
        api.onStreetEvent?.(v.streetId,'taken',0,0,0,v.x,v.z);
        lanes.taken(v.streetId,streetNow());
      }else if(v.exitReservation)lanes.taken(v.exitReservation.id,streetNow());
      api.driverScenes?.taken(v,undefined,MODELS[model].userData);
      removeAt(i);
      return stolen;
    },
   // 'low' halves the cap on cars (the cars already there leave as they pass out of range); low / medium / high from main.js applySettings
    setVolume(v) { audio.vol = clamp(+v || 0, 0, 1); if (audio.master) audio.master.gain.value = audio.vol * 0.12; police.setVolume(v); },
    bindPedestrians(api) { peds = api; police.bindPedestrians(api); gags.bindPedestrians(api); carrozze.bindPedestrians(api); },   // called by pedestrians.js once it is built
    // The cross-tile road graph, for routing (missions, minimap route line). Only tiles at full detail are in it.
    //   nearestNode(x, z, maxDist = 60, drivable = true) -> node id or -1
    //   nodePos(n) -> [x, z]
    //   path(x0, z0, x1, z1) -> { pts: [x, z, ...], len (m), complete, nodes } | null: A* over drivable edges, one-ways respected; when the
    //     destination is not resident (or unreachable) the path ends at the reachable node closest to it and complete is false
    //   plan(x, z, hx, hz, targets, opts), edgeFor(x, z, hx, hz, maxd, out), tileLoaded(x, z): the guidance queries of src/guide/route-guide.js (see traffic-graph.js)
    //   ready(x, z, r = 120) -> true when drivable roads are resident within r metres
    //   version: bumps whenever tiles are added or dropped; stats() -> { nodes, edges, tiles, vehicles, tileMs }
    debug: { lanes, standoff: standoff.stats, vs, police, gags, carrozze, vendors, arrotini, tourPlan, TYPES, G, TOURS, shortest, OT },   // ?debug probes
    graph: {
      nearestNode: G.nearestNode, path: G.path, nodePos: n => [NX[n], NZ[n]],
      plan: G.plan, edgeFor: G.edgeFor, tileLoaded: G.tileLoaded,   // route guidance (src/guide/route-guide.js): the way on from the car to several targets, with a head start each
      ready(x, z, r = 120) { let ok = false; G.eachEdgeNear(x, z, r, e => { if (!e.ped) ok = true; }); return ok; },
      get version() { return G.version; },
      stats: () => { let ow = 0, alive = 0; for (const e of EDGES) if (e) { if (e.ow) ow++; if (e.alive) alive++; } return { nodes: NX.length, edges: EDGES.length, oneway: ow, alive, tiles: G.tiles.size, vehicles: vs.length, target: sharing ? admissionTarget : target, cands: candEdges.length, plans: PLANS.length, buses: counts.bus || 0, tileMs, aliveMs: +aliveMs.toFixed(1), aliveMax: +aliveMax.toFixed(1) }; },
    },
  };
  if (location.search.includes('debug')) window.pdTraffic = api;   // test hook (the chase tests drive the lapa along graph.path)
  return api;
}
