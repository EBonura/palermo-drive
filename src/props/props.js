import { CAR_LAUNCH, liftCar, throwCar, spinCar } from '../core/impact.js';
import { FOOD_VANS } from '../spisa/food-vans.js';
import { FOOD_DOORS } from '../spisa/food-doors.js';
import { streetSlap } from './street-slap.js';
import { streetImpact, startSweep, sweepDebris } from '../walls/street-impact.js';
import { MANCI_SITES } from '../events/friend-places.js';
import { openGates } from '../walls/gate-openings.js';
import { lotRows } from '../city/parking-rows.js';
import { yardAt } from '../city/yard-ground.js';   // tarmac, garden or bare earth, as measured on the aerial photo
import { spaces as fazelloSpaces } from '../city/fazello.js';
import { surveyVerge } from './verge-survey.js';
import { surveyParking } from './survey-parking.js';
import { surveyCanopy, fitSurveyTree } from './survey-canopy.js';
import { facesForoMedian, isForoRow, foroPalm, furnishForoRow } from './foro-street.js';
import { scaleaGardens } from './scalea.js';
import { hasGarden, gardenPlant } from './garden-plants.js';
import { makeIndex, supportsAwning } from './building-index.js';
import { beachEdge } from './surf-setback.js';
import { parasol, lounger, lidoKiosk } from './beach-furniture.js';
import { blocksThroughRoad } from './parking-clearance.js';
import { sameParkingCells } from '../traffic/parking-query.js';
import { compactParked, shareParkedCorners } from './parked-buffers.js';
import { DETAIL_ON } from '../render/detail-tex.js';
import { compactFurniture, finishFurniture, sackTile } from './furniture.js';
import { squareLight, streetLight } from './lighting-hardware.js';
import { poleSetback, wireRuns } from './wire-runs.js';
import { stopPole, stopShelter } from './bus-furniture.js';
import { basin, castFountain, hydrant, streetBin } from './civic-furniture.js';
import { finishPoster } from '../signage/poster-finish.js';
import { SURF } from '../vehicles/surface.js';
import { streetFinish } from '../vehicles/street-finish.js';
import { distanceMesh, vehicleLOD, budgets, vehicleSpan, streetCellTier } from '../vehicles/detail.js';
// Street props and vegetation for the whole city: real OSM street furniture (tile.data.props, baked by tools/tiles.py) plus procedural fill
// along the tile's roads, curbs, buildings and areas, per district (zoneAt). Built per tile when it reaches full detail, disposed when it drops.
// Owned by the props work. Everything is vertex-coloured low-poly in shared InstancedMeshes,
// bucketed into 250 m cells so frustum culling still works.
import { placeWallsIter } from '../walls/wall-place.js';   // the walls as src/walls/fences.js places them, so the weeds and grime at a wall's foot follow the walls that stand
import * as THREE from 'three';
import { markFurniture, intersectsPropCell } from './prop-cell.js';
import { footBox, FOOT_RADIUS, FOOT_MAX_PUSH } from '../player/foot-collisions.js';
import { groundY, hooks, pairs, signedArea, rng, inPoly, proj, rasterMaskIter, freeCanvas, retireCanvas, swapPicture, weldModel } from '../core/core.js';
import { paintAtlas, paintPoster, COLS as POSTER_COLS, ROWS as POSTER_ROWS, CELL_W, CELL_H, COUNT as POSTERS, DW as POSTER_DW, DH as POSTER_DH } from './adverts.js';   // the thirteen adverts on the billboards
import { NIGHT } from '../environment/daynight.js';   // (read only: its shared night uniform lights the billboards)
import { paintStorefronts as paintSigns, storefrontSteps, COLS as SIGN_COLS, ROWS as SIGN_ROWS, CELL_W as SIGN_W, CELL_H as SIGN_H, BRANDS, brandOf } from './supermarkets.js';   // the supermarkets' parody signs
import { zoneAt, ZONES } from '../city/districts.js';
import { SUCA_TAGS } from '../progress/suca-tags.js';   // (the SUCA wall tags are collectibles: a shopfront never covers one)
import { speciesFor, SP } from './species.js';
import { crossingGap, carriageway, TRUNK_CLEAR } from './tree-road.js';   // the one rule: a trunk keeps its radius + 0.6 m off the drawn carriageway, neighbours' asphalt included
import { treeGeo } from './treegeo.js';
import { pavementScan, PAVEMENT_STEP } from './pavement-noise.js';
import { cellLevel, updateLevel } from './cell-level.js';
import { PUB_ROUTES } from '../streetlife/pub-routes.js';
import { cafeMotion, placeSeats } from './cafe-motion.js';
import { releaseCell } from './collider-grid.js';
import { dropCells } from './cell-ranges.js';
import { FREEZE, prepareBuildingFade } from '../render/lodfade.js';   // (the dither fade of a prop cell coming and going)
import { treeDetail, canopyFade } from './tree-detail.js';
import { onPellegrino } from '../landmarks/lmc-out-pins-centro.js';
import { SHORE_SCRUB, shoreScrub, treeCleared, TREE_CLEAR, weedCleared, WEED_CLEAR, inAny, benchModelled } from './tree-clear.js';
import { FIB as PALETTI } from './foro-paletti.js';   // the painted bollards of the Foro Italico cycle path
import { propBlocked } from '../roads/bridges.js';   // cuttings, embankments and decks: nothing of the street stands in them
import { airClear } from './air-clear.js';   // (the Boccadifalco runway, taxiways and apron: no lot scrub or weeds on them)
import { pitchCentre } from '../stadium/stadium-ground.js';   // (the stadium's asphalt apron: no lot scrub or weeds within 175 m of the pitch, see STADIUM_APRON in src/city/world.js)
import { nearStall } from '../guide/market-lanes.js';
import { coach, buildParkedModels, makeMaterial, scooterLevel } from '../../assets/traffic/models.js';   // the traffic cars' own models: parked cars are the same cars
import { BUS_STOPS } from '../../assets/traffic/bus-routes.js';
import { placed as rampZones } from '../roads/ramp-spots.js';   // the road works around the ramps: no parked cars inside (src/roads/ramps.js)
import { signalSites, legPoint, signalMaterial, createSignalLamps, STOP_BACK, clock as signalClock, light as signalLight } from '../traffic/signals.js';   // the traffic signals: where they stand, which road each head faces, the lamp it shows
import { sfx } from '../audio/sfx.js';   // what a thing sounds like when the lapa knocks it over
import { isFastRoad, isLane, builtAt, fastAt } from '../roads/road-class.js';   // the fast roads (the Viale's carriageways, and its lanes where nothing is built beside them): no parked cars, bins or crossings
import { crossingHasPaint, paintRoadStrip, paintZebraCrossing, zebraLengthForRoad } from '../signage/markings.js';
import { stampLetters } from '../signage/controls.js';
import { parkingBayFits, parkingBays, parkingFit, parkingLotBaysIter } from '../signage/parking.js';
import { AMAT_STREETS } from '../signage/amat-streets.js';   // the streets the AMAT zone orders make paid: procedural blue goes on these only
import { reservedCorridors, parkingLaneTest } from '../signage/reserved-lanes.js';
import { assetUrl } from '../core/asset-url.js';
import { collectStops, inWaitingArea } from './stop-weeds.js';
import { tramClearance } from './tram-clearance.js';
import { plantingMask } from './planting-mask.js';
import { channelClearance } from './channel-clearance.js';
import { coastBanks } from './coast-banks.js';
import { riverBanks } from './river-banks.js';   // cane and scrub along the Oreto beside its bridges
import { cemSet, cemMesh } from './cemetery-props.js';   // the tombs and chapels of the big cemeteries (one merged mesh a tile)
import { fuelSet, fuelMeshes } from './fuel-props.js';   // the petrol stations of the fuel points (one merged mesh per tile)
import { yardSet, yardMeshes } from './yard-props.js';   // the lorries, containers and pallets of the industrial yards, and the boats of the Arenella and Acquasanta berths (instanced)

const signageParams = new URLSearchParams(location.search);
const SIGNAGE_BAYS = signageParams.get('signageBays') !== 'off';
// the districts of the AMAT paid-parking belt (src/city/districts.js zones) and the share of their streets with strisce blu (the rest are free, white or unpainted); ?blue=off for none
const BLUE_ZONES = new Set(signageParams.get('blue') === 'off' ? [] : ['politeama', 'viaLib', 'sacco', 'avenue', 'roma', 'centro', 'stazione', 'fiera', 'resut']);   // (not 'calat': Corso Calatafimi, Tukory and Pisani are in none of the AMAT zone orders, and the 2026 photos of the Corso show unpainted kerbs)
const BLUE_SHARE = 0.8;
const SPX = signageParams.has('yellowtest') ? 6 : 1;   // ?yellowtest: six times the yellow bays, to review them
// block letters for the yellow road marks (3 x 5 cells, read from the top row)
const LET = { B: ['110', '101', '110', '101', '110'], U: ['101', '101', '101', '101', '111'], S: ['111', '100', '111', '001', '111'], M: ['101', '111', '111', '101', '101'],
  E: ['111', '100', '111', '100', '111'], R: ['110', '101', '110', '101', '101'], C: ['111', '100', '100', '100', '111'], I: ['111', '010', '010', '010', '111'] };
const BUS_WORD = [...'BUS'].map(c => LET[c]), MERCI = [...'MERCI'].map(c => LET[c]);
// the Barbera's car park (8b): a frame on Viale del Fante beside the covered Tribuna (u along the road, NNE; the stalls run u0..u1) and its bounding box for the tile test
const SBL = (() => { const ox = -1836, oz = -4140, dx = -1762 - ox, dz = -4000 - oz, l = Math.hypot(dx, dz), tx = dx / l, tz = dz / l, u0 = -30, u1 = 140;
  const xs = [], zs = []; for (const u of [u0, u1]) for (const v of [0, 55]) { xs.push(ox + tx * u + tz * v); zs.push(oz + tz * u - tx * v); }
  return { ox, oz, tx, tz, u0, u1, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; })();
const SIGNAGE_VERTICAL = signageParams.get('signageVertical') !== 'off';
const BRONZES = [[-568.7, -974.6], [-560.7, -960.7], [-552.2, -943.8]];
// monuments modelled in src/landmarks/lmc-monuments.js (Vittorio Emanuele II, the Caduti, Garibaldi, the Immacolata, the two Capaci stelae) and OSM nodes that are not obelisks: the mural at the Cala,
// beside the north-east bound stele at Capaci a plaque and a mural, the two artworks in the south pond of the Giardino Inglese (its bronze children are in src/landmarks/lmc-g.js), the two statues in the
// niches of the Palazzo Alliata's portal (src/landmarks/batches/lmc-batchF.js) and the Szymanowski plaque beside the front of the Teatro Massimo. No generic obelisk within
// 4 m of any of these nodes (it still takes its random number and its room, so nothing else in the tile moves)
const MODELLED = [[469.6, 583.9], [-1680.7, -3303.0], [-902.7, -1738.0], [142.5, -332.1], [-10157.7, -7434.5], [-10211.7, -7425.2], [767.3, -429.4], [-10151.7, -7434.1], [-10170.2, -7422.2], [-831.7, -1798.5], [-834.6, -1808.2], [-776.5, -1602.2], [-105.6, 84.6], [-6.1, -6604.0], [-107.0, 109.2], [-109.7, 104.1], [-305.4, -540.7]];
// Named memorials, university aircraft pins and the Foro Italico bandstand.
MODELLED.push([-2128.1,-5944.3],[-3756.2,-914.7],[2531.6,7468.5],[-1133,1214],[-1060.5,1179.2],[1029,-187]);
MODELLED.push([690, -238], [642, -251], [641, -228], [654, -250], [666, -256], [709, -236], [695, -243], [668, -248], [-852, -1783], [580, -311], [-598, -969], [-1189, -1548], [-420, -1002], [682, 121], [-1577, -2553], [-675, -784], [-1263, -806], [-572, -3019], [-5729, -6621], [-802, -259], [-4951, 2656], [6090, 6476], [-4411, -11277], [-6073, 3667], [-6062, 3693], [-6110, 3745], [-475, -1440], [1162, 302], [-530, 368], [-385, -662], [-1689, -860], [1290, 61], [-7505.6, -9213.1]);   // the Villa Garibaldi busts, Cairoli, the Doganella, the Glauco, Padre Pio in the Magione and Viale d'Aosta (src/landmarks/lmc-busts.js), the Balilla and the David (src/landmarks/lmc-piazza.js)
// mapped street lamps that a landmark model draws as what they are, so no grey pole stands there: the two cast iron candelabra before each front of the Quattro Canti (src/landmarks/landmarks.js) and the four
// lantern posts round the Ruggero Settimo monument (src/landmarks/lmc-piazza.js). The tile treats them as lamps in every other way (random numbers, room, the rows that keep their distance).
const DRAWN_LAMPS = [[24.1, -5.6], [18.3, -7.5], [7.7, -2.0], [5.2, 3.8], [17.0, 15.0], [10.7, 13.8], [28.7, 5.2], [27.6, 9.4], [-467.3, -1014.2], [-461.8, -1017.0], [-461.8, -1003.4], [-456.3, -1006.1]];
// The circles that landmark modules add to TREE_CLEAR (every one after the four written in src/props/tree-clear.js) take things away without moving the rest of the tile: a tree or a bollard in one is still
// decided as anywhere else, takes its random numbers and its room, and is only not put. Leaving early instead shifts the tile's random stream, and trees, scooters and cars come out elsewhere.
const OWN_CLEARS = 4;
const hyp2 = (a, b) => Math.sqrt(a * a + b * b); // [perf pass] Math.hypot boxes a heap number per call; this runs thousands of times per frame

const TAU = Math.PI * 2;
const C = h => new THREE.Color(h);
const LOD_D = 40;
const NOFADE = typeof location !== 'undefined' && location.search.includes('nofade');
const LOD_D2 = 140;
const PLOD = signageParams.get('plod');   // ?plod=none: the props that are not drawn with the tree material keep one model; ?plod=nocars: the parked cars do (A/B in tools/bench)
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ geometry builder
class MB {
  constructor() { this.p = []; this.c = []; this.ctr = null; this.nrm = null; }   // nrm: vertex index -> [nx, ny, nz] where a part wants smooth shading (the bags)
  vert(v, col, kk) { this.p.push(v[0], v[1], v[2]); const k = (v[3] === undefined ? 1 : v[3]) * kk; this.c.push(col.r * k, col.g * k, col.b * k); }
  swatch(insert) {
    if (DETAIL_ON) (this.inserts ||= new Map()).set(this.p.length/3,insert);
  }
  // Front-facing printed panel. Keep the insert attached to its face
  // through construction, then bake its UVs before welding the shared mesh.
  panel(x0,y0,x1,y1,z,insert) {
    this.swatch(insert);
    this.face(WHITE,[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]);
  }
  // Polygon fan. With this.ctr set (convex solids) the winding is fixed to face away from it.
  face(col, vs, kk = 1) {
    if (this.ctr) {
      const a = vs[0], b = vs[1], c = vs[2];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const mx = (a[0] + b[0] + c[0]) / 3 - this.ctr[0], my = (a[1] + b[1] + c[1]) / 3 - this.ctr[1], mz = (a[2] + b[2] + c[2]) / 3 - this.ctr[2];
      if (nx * mx + ny * my + nz * mz < 0) vs = vs.slice().reverse();
    }
    for (let i = 1; i < vs.length - 1; i++) { this.vert(vs[0], col, kk); this.vert(vs[i], col, kk); this.vert(vs[i + 1], col, kk); }
  }
  // rect bottom [x0,z0,x1,z1] at y0, rect top at y1 (box when equal)
  frust(y0, r0, y1, r1, col, k0 = 0.78, k1 = 1, bot = true) {
    this.ctr = [(r0[0] + r0[2] + r1[0] + r1[2]) / 4, (y0 + y1) / 2, (r0[1] + r0[3] + r1[1] + r1[3]) / 4];
    const b = [[r0[0], y0, r0[1], k0], [r0[2], y0, r0[1], k0], [r0[2], y0, r0[3], k0], [r0[0], y0, r0[3], k0]];
    const t = [[r1[0], y1, r1[1], k1], [r1[2], y1, r1[1], k1], [r1[2], y1, r1[3], k1], [r1[0], y1, r1[3], k1]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(col, [b[i], b[j], t[j], t[i]]); }
    this.face(col, t); if (bot) this.face(col, b);
    this.ctr = null; return this;
  }
  box(x0, y0, z0, x1, y1, z1, col, k0, k1, bot) { return this.frust(y0, [x0, z0, x1, z1], y1, [x0, z0, x1, z1], col, k0, k1, bot); }
  prism(cx, cz, y0, y1, r0, r1, seg, col, o = {}) {
    const k0 = o.k0 ?? 0.75, k1 = o.k1 ?? 1, rot = o.rot ?? 0.3;
    this.ctr = [cx, (y0 + y1) / 2, cz];
    const ring = (y, r, k) => { const a = []; for (let i = 0; i < seg; i++) a.push([cx + Math.cos(rot + TAU * i / seg) * r, y, cz + Math.sin(rot + TAU * i / seg) * r, k]); return a; };
    const b = ring(y0, r0, k0), t = ring(y1, r1, k1);
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face(col, [b[i], b[j], t[j], t[i]]); }
    if (r1 > 0 && o.cap !== false) this.face(col, t);
    if (o.bot) this.face(col, b);
    this.ctr = null; return this;
  }
  // cylinder along x (wheels)
  cylX(cx, cy, cz, r, w, seg, col, k = 1, outer = 0) {
    this.ctr = [cx, cy, cz];
    const ring = x => { const a = []; for (let i = 0; i < seg; i++) a.push([x, cy + Math.sin(TAU * i / seg + 0.4) * r, cz + Math.cos(TAU * i / seg + 0.4) * r, 1]); return a; };
    const l = ring(cx - w / 2), r2 = ring(cx + w / 2);
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face(col, [l[i], l[j], r2[j], r2[i]], k); }
    if (outer <= 0) this.face(col, l, k);
    if (outer >= 0) this.face(col, r2, k);
    this.ctr = null; return this;
  }
  // lumpy ellipsoid (shared-vertex jitter so it stays watertight); colour darkens towards the bottom
  lump(cx, cy, cz, rx, ry, rz, col, detail = 1, jit = 0.16, kLow = 0.6, seed = 0) {
    const g = new THREE.IcosahedronGeometry(1, detail).toNonIndexed(), pos = g.attributes.position;
    const v = [];
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const j = 1 + (hash3(Math.round(x * 50) + seed, Math.round(y * 50), Math.round(z * 50)) - 0.5) * 2 * jit;
      v.push([cx + x * rx * j, cy + y * ry * j, cz + z * rz * j, kLow + (1 - kLow) * (y * 0.5 + 0.5)]);
    }
    for (let i = 0; i < v.length; i += 3) { const tj = 0.86 + 0.28 * hash3(i * 0.37 + seed, seed * 1.7, i * 0.11); for (let k = 0; k < 3; k++) this.vert(v[i + k], col, tj); }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.inserts) g.userData.inserts=this.inserts;
    if (this.sacks) g.userData.sacks=this.sacks;
    g.computeVertexNormals();
    if (this.nrm) { const n = g.attributes.normal; for (const [i, v] of this.nrm) n.setXYZ(i, v[0], v[1], v[2]); }
    return g;
  }
}

// ------------------------------------------------------------------ models
// Keep wild plants out of the paved strip between the Foro pedine.
for (let i=0;i<PALETTI.length;i+=2) WEED_CLEAR.push([PALETTI[i],PALETTI[i+1],1.35]);
const MODELS = {}; // name -> { geo, mat: 'std'|'dbl', tint }
export { MODELS as PROP_MODELS, MATS as PROP_MATERIALS };   // (read by tools/munnizza-preview.html)
const SPRITE_COLS = 8, SPRITE_ROWS = 3;   // the strip of 2D plants: name -> [column, row, size in metres]
const SPRITES = { spr_grass: [0, 0, 1.3], spr_grass_b: [1, 0, 1.1], spr_oats: [2, 0, 1.6], spr_weed: [3, 0, 1.6], spr_weed_b: [4, 0, 1.7], spr_cane: [5, 0, 3.6], spr_cane_b: [6, 0, 3.2], spr_cane_c: [7, 0, 3.6],
  spr_bush: [0, 1, 2.3], spr_lentisk: [1, 1, 2.4], spr_pear: [2, 1, 2.4], spr_pear_b: [3, 1, 2.0], spr_fennel: [4, 1, 2.3], spr_fennel_b: [5, 1, 2.1], spr_thistle: [6, 1, 1.7], spr_agave: [7, 1, 1.9],
  spr_daisies: [0, 2, 1.1], spr_ailanthus: [1, 2, 2.6] };
// what grows where: on the open lots (mostly the small things), and at the foot of a wall (the tall ones). Picked by a fixed hash, so a name listed twice is twice as common.
const SPR_LOT = ['spr_grass', 'spr_grass', 'spr_grass_b', 'spr_grass_b', 'spr_oats', 'spr_oats', 'spr_weed', 'spr_weed_b', 'spr_daisies', 'spr_daisies', 'spr_fennel', 'spr_fennel_b', 'spr_thistle', 'spr_thistle', 'spr_ailanthus', 'spr_bush', 'spr_lentisk', 'spr_pear', 'spr_pear_b', 'spr_agave'];
const SPR_WALL = ['spr_cane', 'spr_cane_b', 'spr_cane_c', 'spr_cane', 'spr_bush', 'spr_lentisk', 'spr_bush', 'spr_pear', 'spr_pear_b', 'spr_ailanthus', 'spr_ailanthus', 'spr_weed_b', 'spr_fennel_b', 'spr_oats'];
const isPear = kind => kind === 'spr_pear' || kind === 'spr_pear_b';
const SPR_CANE = ['spr_cane', 'spr_cane_b', 'spr_cane_c'];
// in town: what comes up through the cracks at the foot of a house, along a kerb, on a lawn nobody mows
const SPR_GARDEN = ['spr_grass_b', 'spr_grass_b', 'spr_grass', 'spr_bush', 'spr_lentisk', 'spr_bush', 'spr_daisies', 'spr_weed_b'];
const SPR_CRACK = ['spr_grass_b', 'spr_grass_b', 'spr_grass', 'spr_weed', 'spr_weed_b', 'spr_daisies', 'spr_oats', 'spr_thistle', 'spr_fennel_b', 'spr_ailanthus'];
const SPR_LAWN = ['spr_daisies', 'spr_daisies', 'spr_grass_b', 'spr_grass_b', 'spr_weed', 'spr_oats', 'spr_thistle'];
const def = (name, mb, o = {}) => { MODELS[name] = { geo: mb.geo(), mat: o.dbl ? 'dbl' : 'std', tint: !!o.tint }; };

const GLASS = C('#262e35'), TYRE = C('#1a1a1c'), WHITE = C('#ffffff'), BLACKMET = C('#26262b');
const BB_LAMPS = [-1.6, 1.6]; let BB_LAMP_Y = 7;   // the billboard's two lamps (x on the model; the lens height is set where it is built)

// The street prop has no driver or powered lights. Keep the moving
// pool's wheel pivots and lamp classes separate from the parked copy.
function parkedScooter(g) {
  g.deleteAttribute('wheelPivot');
  const surf=g.attributes.surf;
  if(surf) for(let i=0;i<surf.count;i++) {
    const kind=surf.getX(i);
    if(kind===SURF.head) surf.setX(i,SURF.steel);
    if(kind===SURF.tail || kind===SURF.amber) surf.setX(i,SURF.plastic);
  }
  return g;
}

// Parked cars are the traffic cars' own models (windows, wheels, lamps, a body colour tinted per instance), drawn with the traffic material.
{
  const full = buildParkedModels(false);
  for (const name of ['panda','punto','smart','van','ape','apetaxi','scooter']) {
    const geo = distanceMesh(streetFinish(name==='scooter' ? 'vespa' : name,full[name]),budgets[0]);
    if(name==='scooter') parkedScooter(geo);
    MODELS[name] = { geo, parked: true, mat: 'veh', tint: true };
  }
}

// (the Piaggio Ape and the tourists' Ape Calessino are the traffic's models, with the parked cars above)

// The larger bin and its sacks are built with the waste props below.
{
  const sm = new MB(); streetBin(sm);
  def('bin_small', sm);
}

// Lamps
{
  const mb = new MB();
  streetLight(mb);
  def('lamp_pole', mb);
  // a roadside billboard of the fast roads (photos su07, su09, nw30): a 6 x 2.82 m poster on two steel posts, 4 m up, front +z, with a walkway under it and two lamps over it.
  // One model for all thirteen adverts (src/props/adverts.js): the poster quad reads its cell of the advert atlas by the instance colour (posterMat), the rest are vertex colours.
  // uv marks the parts: the poster 0..1, the frame -1, the lamp lenses -2 (lit at night).
  const steel = C('#6d7175'), frame = C('#4a4d50'), bb = new MB(), PY0 = 4.1, PY1 = 4.1 + 6 * POSTER_DH / POSTER_DW;
  const zinc = C('#a1a5a4'), concrete = C('#afa99b');
  for (const x of [-2.2, 2.2]) {
    bb.box(x - 0.27, -0.2, -0.27, x + 0.27, 0.26, 0.27, concrete, 0.55, 1, false);
    bb.box(x - 0.2, 0.26, -0.2, x + 0.2, 0.34, 0.2, frame, 0.7, 1, false);
    bb.box(x - 0.14, 0.34, -0.14, x + 0.14, 4.1, 0.14, steel, 0.7, 1, false);
    // Upright channels project behind the crossbars on the reverse.
    bb.box(x - 0.10, 3.76, -0.44, x + 0.10, PY1 - 0.14, -0.13, steel, 0.55, 1, true);
  }
  bb.box(-3.1, 4.0, -0.22, 3.1, PY1 + 0.1, -0.02, frame, 0.8, 1, true);
  // Folded galvanised sheets. Shade each lip in the shared vertex stream.
  for (let i = 0; i < 6; i++) {
    const x = i - 3;
    bb.face(zinc, [[x,4.08,-0.225,0.57], [x,PY1,-0.225,0.9], [x+0.94,PY1,-0.225,1], [x+0.94,4.08,-0.225,0.7]], i % 2 ? 0.91 : 1);
    bb.face(steel, [[x+0.94,4.08,-0.225], [x+0.94,PY1,-0.225], [x+0.99,PY1,-0.255], [x+0.99,4.08,-0.255]]);
  }
  for (const y of [4.32, PY1 - 0.38]) bb.box(-3.04, y, -0.35, 3.04, y + 0.12, -0.22, frame, 0.63, 1, true);
  bb.box(-3.0, 3.9, -0.03, 3.0, 4.0, 0.7, steel, 0.8, 1, true);   // the walkway under it
  for (const x of BB_LAMPS) {   // a lamp on an arm over the poster, looking down at it
    bb.box(x - 0.03, PY1 + 0.02, -0.06, x + 0.03, PY1 + 0.08, 0.95, steel, 0.9, 1, false);
    bb.box(x - 0.18, PY1 + 0.0, 0.82, x + 0.18, PY1 + 0.14, 1.06, BLACKMET, 0.8, 1, false);
  }
  const nFrame = bb.p.length / 3;
  for (const x of BB_LAMPS) bb.face(WHITE, [[x - 0.15, PY1 - 0.01, 0.85], [x + 0.15, PY1 - 0.01, 0.85], [x + 0.15, PY1 - 0.01, 1.03], [x - 0.15, PY1 - 0.01, 1.03]]);   // the lens, facing down
  const nLens = bb.p.length / 3;
  bb.face(WHITE, [[-3, PY0, 0], [3, PY0, 0], [3, PY1, 0], [-3, PY1, 0]]);   // the poster
  const bg = bb.geo(), uv = new Float32Array(bg.attributes.position.count * 2).fill(-1), pos = bg.attributes.position;
  for (let i = nFrame; i < nLens; i++) uv[i * 2] = uv[i * 2 + 1] = -2;
  for (let i = nLens; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + 3) / 6; uv[i * 2 + 1] = (pos.getY(i) - PY0) / (PY1 - PY0); }
  bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  MODELS.billboard = { geo: bg, mat: 'poster', tint: true };   // tint: the instance colour carries the advert (posterCol)
  BB_LAMP_Y = PY1 - 0.01;
  const wl = new MB(), blk = C('#232326'), glow = C('#f4e6b8');   // wall lantern on a curly bracket, wall is z=0, out is +z
  wl.box(-0.025, 4.41, 0.0, 0.025, 4.52, 0.75, blk, 1, 1);
  wl.frust(4.0, [-0.1, 0.62, 0.1, 0.82], 4.3, [-0.17, 0.57, 0.17, 0.87], glow, 1, 1);
  wl.frust(4.3, [-0.17, 0.57, 0.17, 0.87], 4.42, [-0.04, 0.68, 0.04, 0.76], blk, 1, 1, false);
  def('lamp_wall', wl);
  // black candelabra post with globes (Piazza Pretoria style)
  const cd = new MB();
  squareLight(cd);
  def('candelabra', cd);
  // a supermarket's totem at the entrance of its car park: two posts and a sign box 4.4 to 5.4 m up, front +z; the sign's two faces are in the tile's supermarket mesh (res.smk)
  const tm = new MB(), post = C('#7d8287');
  for (const x of [-0.9, 0.9]) tm.box(x - 0.09, 0, -0.09, x + 0.09, 4.42, 0.09, post, 0.7, 1, false);
  tm.box(-1.68, 4.38, -0.14, 1.68, 5.42, 0.14, C('#34373c'), 0.85, 1, true);
  def('smk_totem', tm);
}

// Utility pole of the power and telephone lines along the roads of the outskirts: a tapered shaft (grey concrete; the instance colour turns it wood brown) with a cross arm and three
// insulators, 9.4 m. The arm runs along z. The wires between the poles are one mesh per tile (generate, 14).
{
  const mb = new MB(), con = C('#b8b4aa'), arm = C('#4a4640'), ins = C('#6e7a74');
  mb.prism(0, 0, 0, 9.4, 0.16, 0.1, 6, con, { k0: 0.7 });
  mb.box(-0.06, 8.72, -1.0, 0.06, 8.84, 1.0, arm, 0.9, 1);
  // The middle insulator was entirely inside the concrete mast.
  for (const z of [-0.8, 0.8]) mb.box(-0.04, 8.84, z - 0.04, 0.04, 8.97, z + 0.04, ins, 1, 1, false);
  def('utility_pole', mb, { tint: true });
}

// A parking ticket meter, front +z. One shared geometry for all mapped meters.
{
  const mb = new MB(), steel = C('#727d82'), blue = C('#28678f');
  const dark = C('#20282b'), white = C('#e5e5d7');
  mb.box(-0.20, 0, -0.16, 0.20, 0.055, 0.16, dark, 0.8, 1, false);
  mb.box(-0.14, 0.055, -0.13, 0.14, 0.82, 0.13, steel, 0.75, 1, false);
  mb.box(-0.21, 0.82, -0.18, 0.21, 1.44, 0.18, blue, 0.78, 1, false);
  mb.frust(1.44, [-0.21, -0.18, 0.21, 0.18], 1.50, [-0.17, -0.14, 0.17, 0.14], steel, 0.9, 1, false);
  const face = (left, bottom, right, top, color, z = 0.183) =>
    mb.face(color, [[left, bottom, z], [right, bottom, z], [right, top, z], [left, top, z]]);
  if (DETAIL_ON) {
    mb.box(-.18,.87,.18,.18,1.21,.205,dark,.7,1,false);
    mb.panel(-.17,.88,.17,1.20,.206,'meter');
    mb.box(-.164,1.14,.205,.164,1.153,.236,steel,.6,1,false);
  } else {
    face(-0.17, 0.88, 0.17, 1.20, steel);
    face(-0.132, 1.075, 0.132, 1.165, dark, 0.185);
    face(-0.106, 1.099, 0.106, 1.143, C('#7f9f92'), 0.187);
    face(-0.115, 0.932, 0.115, 0.977, dark, 0.185);
    face(-0.09, 0.928, 0.09, 0.940, white, 0.187);
  }
  face(-0.073, 1.235, -0.037, 1.409, white);
  face(-0.037, 1.371, 0.075, 1.409, white);
  face(0.039, 1.329, 0.075, 1.371, white);
  face(-0.037, 1.293, 0.075, 1.329, white);
  def('meter', mb);
}

// Bollards, benches, hydrants, phone, post box, cabinet, signals, bus stop
{
  const mb = new MB();
  mb.prism(0, 0, 0, 0.82, 0.09, 0.08, 5, C('#55585a'));
  def('bollard', mb);
  {   // the red and white post of the outskirts' kerbs (street photos of Brancaccio and Sperone): the same post as `bollard`, painted in four bands
    const rw = new MB(), R = C('#c8322c'), Wt = C('#ece8de');
    for (let i = 0; i < 4; i++) rw.prism(0, 0, i * 0.235, (i + 1) * 0.235, 0.05, 0.05, 5, i % 2 ? R : Wt, { cap: i === 3, k0: i ? 1 : 0.75 });
    def('bollard_rw', rw);
  }
  // The Foro Italico paletti ("pedine": a post with a round head, painted in stripes or one colour; they used to be a landmark mesh): paletto0..4 striped, paletto5..10 one colour. Same profile as before, 7 sides.
  const PROF = [[0.17, -0.25], [0.17, 0.05], [0.14, 0.12], [0.11, 0.4], [0.145, 0.48], [0.145, 0.54], [0.08, 0.58], [0.075, 0.64], [0, 0.64]];
  const PCOLS = ['#d63a2f', '#f2c230', '#3a9a4a', '#2f6fc0', '#e8742f', '#ffffff'];
  const PSTR = [['#ffffff', '#d63a2f', '#f2c230'], ['#2f6fc0', '#ffffff', '#e8452f'], ['#3a9a4a', '#f2c230', '#2f6fc0'], ['#f2c230', '#d63a2f', '#3a9a4a'], ['#ffffff', '#2f6fc0', '#3a9a4a']];
  const SIDES = 7;
  const lathe = (m, prof, y0, colAt) => {   // a surface of revolution, faces wound outwards
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, h0] = prof[j], [r1, h1] = prof[j + 1], nr = h1 - h0, ny = -(r1 - r0);
      for (let i = 0; i < SIDES; i++) {
        const a0 = TAU * i / SIDES, a1 = TAU * (i + 1) / SIDES, am = (a0 + a1) / 2, col = colAt(i);
        const A = [Math.cos(a0) * r0, y0 + h0, Math.sin(a0) * r0], B = [Math.cos(a1) * r0, y0 + h0, Math.sin(a1) * r0], Cc = [Math.cos(a1) * r1, y0 + h1, Math.sin(a1) * r1], D = [Math.cos(a0) * r1, y0 + h1, Math.sin(a0) * r1];
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
        const dot = (uy * vz - uz * vy) * Math.cos(am) * nr + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * Math.sin(am) * nr;
        const k = 0.8 + 0.2 * ((h0 + h1) * 0.5 + 0.25);
        // At a pole the two corners on the axis coincide. Emit only
        // the non-degenerate triangle, preserving the original winding.
        const face = dot >= 0 ? [A, B, Cc, D] : [D, Cc, B, A];
        if (r0 < 1e-12 || r1 < 1e-12) face.splice((dot >= 0 ? r0 : r1) < 1e-12 ? 1 : 3, 1);
        m.face(col, face, Math.min(1, k));
      }
    }
  };
  // Three body stripes and a head colour per pedina. With detail on, all
  // eleven designs fit in one instanced draw, even in mirrors and shadows.
  const palette = [], bands = [0, 1, 2, 0, 1, 2, 1];
  for (let v = 0; v < 11; v++) {
    const one = PCOLS[v - 5];
    palette.push(...(PSTR[v] || [one,one,one]).map(C), C(PCOLS[v < 5 ? (v+2)%6 : (v-2)%6]));
  }
  const hp = [];
  for (let q = 0; q <= 6; q++) { const a = -Math.PI / 2 + q * Math.PI / 6; hp.push([Math.max(0, 0.14 * Math.cos(a)), 0.76 + 0.14 * Math.sin(a)]); }
  for (let v = 0; v < 11; v++) {
    const name = 'paletto' + v;
    if (!DETAIL_ON || v === 0) {
      const pm = new MB();
      // R carries shading, G/R the colour slot. Use the original colours
      // directly on the untextured fallback path.
      const band = slot => DETAIL_ON ? new THREE.Color(1,slot,0) : palette[v*4+slot];
      lathe(pm, PROF, 0, i => band(bands[i]));
      const head = pm.p.length;
      lathe(pm, hp, 0, () => band(3));
      if (DETAIL_ON) {
        pm.nrm = [];
        for (let j=head;j<pm.p.length;j+=3) {
          pm.nrm.push([j/3,[pm.p[j]/.14,(pm.p[j+1]-.76)/.14,pm.p[j+2]/.14]]);
        }
      }
      def(name, pm, {tint:DETAIL_ON});
      if (DETAIL_ON) {
        // Preserve the seven painted sectors, separate head and full
        // silhouette height even when the post is only a few pixels tall.
        const reduced = (body, sphere) => {
          const m = new MB();
          lathe(m, body, 0, i => band(bands[i]));
          lathe(m, sphere, 0, () => band(3));
          return m.geo();
        };
        const mid = reduced([PROF[0], PROF[3], PROF[4], PROF[6], PROF[8]], [hp[0],hp[2],hp[4],hp[6]]);
        const far = reduced([PROF[0], [.13,.54], PROF[8]], [hp[0],hp[3],hp[6]]);
        const post = MODELS[name];
        post.streetLevels = [post.geo,post.geo,post.geo,mid,far,far];
      }
    } else MODELS[name] = { ...MODELS.paletto0 };
    if (DETAIL_ON) {
      MODELS[name].palette = palette;
      MODELS[name].paletteOffset = new THREE.Color(4*v,0,0);
    }
  }
  const bn = new MB(), wood = C('#8b6a45'), iron = C('#2a2c2e');   // bench facing +z
  for (let i=0; i<3; i++) {
    const z = -.2 + i*.145, y = .55+i*.124;
    bn.box(-.9,.42,z,.9,.46,z+.13,wood,.78,1,false);
    bn.box(-.9,y,-.22,.9,y+.105,-.17,wood,.84,1);
  }
  for (const x of [-.73,.73]) {
    slab(bn,x-.032,0,-.239,x+.032,.89,-.177,iron);
    slab(bn,x-.032,0,.12,x+.032,.42,.18,iron);
    // Hidden ends meet the legs. Keep the underside visible.
    bn.face(iron, [[x-.032,.36,-.19],[x+.032,.36,-.19],[x+.032,.36,.2],[x-.032,.36,.2]]);
    for (const s of [-1, 1]) {
      const u=x+s*.032, a=s>0?-.19:.2, b=s>0?.2:-.19;
      bn.face(iron, [[u,.36,a],[u,.42,a],[u,.42,b],[u,.36,b]]);
    }
  }
  def('bench', bn);
  const fw = new MB(); castFountain(fw);
  def('fontanella', fw);
  const hy = new MB(); hydrant(hy);
  def('hydrant', hy);
  const ph = new MB(), steel = C('#889197');
  for (const x of [-.415,.415]) {
    for (const z of [-.415,.415]) slab(ph,x-.035,0,z-.035,x+.035,2.2,z+.035,steel);
    ph.box(x-.03,.84,-.39,x+.03,.91,.39,steel);
  }
  ph.box(-.46,2.2,-.46,.46,2.32,.46,C('#bd3324'));
  ph.box(-.39,.05,-.45,.39,2.2,-.4,C('#607985'));
  ph.box(-.22,.94,-.41,.22,1.58,-.2,steel);
  ph.box(-.158,1.13,-.21,-.10,1.49,-.146,iron);
  for(const y of [1.125,1.485])ph.box(-.18,y,-.215,-.08,y+.067,-.125,iron);
  if(DETAIL_ON) ph.panel(-.06,1.15,.191,1.50,-.195,'phone');
  else ph.box(-.04,1.31,-.21,.17,1.47,-.19,C('#263635'));
  def('phone',ph);

  // Two-slot red pillar box. The hood projects past the collection door.
  const pb = new MB(), enamel=C('#bb2426');
  pb.box(-.185,0,-.115,.185,.10,.115,iron,.7,1,false);
  slab(pb,-.11,.10,-.072,.11,.78,.072,enamel);
  pb.box(-.28,.78,-.16,.28,1.35,.16,enamel);
  pb.frust(1.35,[-.30,-.18,.30,.18],1.40,[-.27,-.15,.27,.15],enamel);
  if(DETAIL_ON)pb.panel(-.275,.79,.275,1.345,.164,'post');
  else for(const x of [-.13,.13])pb.box(x-.11,1.1,.16,x+.11,1.16,.17,iron);
  def('postbox',pb);
  const cb = new MB(); cb.box(-0.45, 0, -0.2, 0.45, 1.45, 0.2, C('#8d8f8e'), 0.8, 1); for (const x of [-.21,.21]) {
    cb.box(x-.202,.13,.2,x+.202,1.38,.216,C('#a8aaa7'));
    for (let i=0; i<4; i++) cb.box(x-.13,1+i*.063,.215,x+.13,1.021+i*.063,.235,C('#444743'),.6,1,false);
  }
  def('cabinet',cb);
  // Traffic signals (src/traffic/signals.js): an Italian head is a dark housing with three round lenses of 25 cm under tunnel visors, red on top, on a white-bordered backplate.
  // Poles stand at the right kerb of the approach and the heads face the traffic coming (+z); on wide roads a mast arm carries one more head over the lanes (Corso
  // Calatafimi has them). The lens vertices carry attributes (lamp 1 red, 2 amber, 3 green, and the lens centre) that the material of the heads (signalMaterial) lights.
  const HOUSING = C('#1c1d20'), SPOLE = C('#5b6165'), LENS = [C('#ff0610'), C('#ffa800'), C('#10e46c')], LAMPS = [];
  const strut = (mb, a, b, r, col, SEG = 6) => {   // a hexagonal bar between two points (SEG sides; below 6 it has no end caps)
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]), u = d.map(q => q / L), t = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let v1 = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; const l1 = Math.hypot(...v1); v1 = v1.map(q => q / l1);
    const v2 = [u[1] * v1[2] - u[2] * v1[1], u[2] * v1[0] - u[0] * v1[2], u[0] * v1[1] - u[1] * v1[0]];
    const ring = c => { const o = []; for (let i = 0; i < SEG; i++) { const q = TAU * i / SEG; o.push([c[0] + r * (Math.cos(q) * v1[0] + Math.sin(q) * v2[0]), c[1] + r * (Math.cos(q) * v1[1] + Math.sin(q) * v2[1]), c[2] + r * (Math.cos(q) * v1[2] + Math.sin(q) * v2[2]), 1]); } return o; };
    const A = ring(a), B = ring(b); mb.ctr = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; mb.face(col, [A[i], A[j], B[j], B[i]]); }
    if (SEG >= 6) { mb.face(col, A); mb.face(col, B); } mb.ctr = null;
  };
  // Via Libertà: green enamel cowls, shadowed inside, with a longer peak
  // than cheek. The exposed edge catches light. FrontSide needs both skins.
  const ENAMEL = C('#274442');
  const sigHood = (mb, x, y, z, lite) => {
    const skin = vs => { mb.face(ENAMEL, vs); mb.face(HOUSING, vs.reverse(), .52); };
    if (lite) {
      // Three facets on the twin-head mast, including a black underside.
      const apex = [x, y + .164, z, .8];
      const left = [x - .105, y + .134, z + .098, 1.4], right = [x + .105, y + .134, z + .098, 1.4];
      skin([[x - .165, y + .065, z, .8], left, apex]);
      skin([apex, left, right]);
      skin([apex, right, [x + .165, y + .065, z, .8]]);
      return;
    }
    const first = mb.p.length;
    let root, lip;
    for (let i = 0; i <= 7; i++) {
      const q = (i / 7 - .5) * 4, dx = .16 * Math.sin(q), dy = .16 * Math.cos(q);
      const a = [x + dx, y + dy, z, .75];
      const b = [x + dx, y + dy, z + .15 - .105 * (q / 2) ** 2, 1.38];
      if (i) skin([root, lip, b, a]);
      root = a; lip = b;
    }
    // Shade the two surfaces as a rolled shell. Each six-vertex quad is
    // immediately followed by its dark reverse winding.
    mb.nrm ||= [];
    for (let i = first; i < mb.p.length; i += 3) {
      const nx = mb.p[i] - x, ny = mb.p[i + 1] - y;
      const k = ((i - first) % 36 < 18 ? 1 : -1) / .16;
      mb.nrm.push([i / 3, [nx * k, ny * k, 0]]);
    }
  };
  // The four sloping strips close the backplate all the way to the pole.
  // A convex lens needs no centre vertex: the shader gets its own lampC.
  const sigHead = (mb, x, y0, z0, lite = false) => {
    const LS = lite ? 6 : 8, wf = C('#e8e6dc');
    const rim = (pad, z) => [[x - .31 + pad, y0 - .1 + pad, z], [x + .31 - pad, y0 - .1 + pad, z],
      [x + .31 - pad, y0 + 1.12 - pad, z], [x - .31 + pad, y0 + 1.12 - pad, z]];
    const outer = rim(0, z0 - .075), inner = rim(.03, z0 - .005);
    mb.face(HOUSING, outer.slice().reverse());
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      mb.face(wf, [outer[i], outer[j], inner[j], inner[i]]);
    }
    mb.face(HOUSING, inner);
    mb.box(x - .17, y0, z0 - .005, x + .17, y0 + 1.02, z0 + .27, ENAMEL, .72, 1);
    for (let k = 0; k < 3; k++) {
      const yc = y0 + .855 - k * .345, zf = z0 + .275, start = mb.p.length / 3;
      mb.face(LENS[k], Array.from({ length: LS }, (_, i) => {
        const q = TAU * i / LS;
        return [x + Math.cos(q) * .125, yc + Math.sin(q) * .125, zf];
      }));
      LAMPS.push([start, mb.p.length / 3, k + 1, x, yc, zf]);
      sigHood(mb, x, yc, z0 + .27, lite);
    }
  };
  const sigGeo = mb => {   // the geometry plus the lens attributes
    const g = mb.geo(), n = g.attributes.position.count, id = new Float32Array(n), ctr = new Float32Array(n * 3);
    for (const [a, b, k, cx, cy, cz] of LAMPS) for (let i = a; i < b; i++) { id[i] = k; ctr[i * 3] = cx; ctr[i * 3 + 1] = cy; ctr[i * 3 + 2] = cz; }
    g.setAttribute('lamp', new THREE.BufferAttribute(id, 1)); g.setAttribute('lampC', new THREE.BufferAttribute(ctr, 3)); LAMPS.length = 0; return g;
  };
  const sg = new MB(); sg.prism(0, 0, 0, 3.75, 0.075, 0.06, 6, SPOLE); sg.prism(0, 0, 0, 0.35, 0.1, 0.1, 6, SPOLE);
  sigHead(sg, 0, 2.62, 0.115);
  MODELS.signal = { geo: sigGeo(sg), mat: 'sig', tint: false };
  {   // the mast arm for the wide carriageways: it runs to the left of the traffic (-x), the head hangs near its end
    // [round 5] 432 to about 150 triangles: a six sided pole, three four sided bars for the arm, lite heads
    const L = 6.5, ma = new MB(); ma.prism(0, 0, 0, 5.5, 0.13, 0.085, 6, SPOLE, { k0: 0.7 });
    const top = [0, 5.3, 0], arc = [[-0.6, 5.85, 0]], end = [-L, 5.93, 0];
    let prev = top; for (const q of [...arc, end]) { strut(ma, prev, q, 0.07, SPOLE, 4); prev = q; }
    const hx = -(L - 0.9);
    strut(ma, [hx, 5.93, 0], [hx, 5.62, 0.02], 0.04, SPOLE, 4);
    sigHead(ma, hx, 4.62, 0.115, true);   // the head over the lane, hanging below the arm
    sigHead(ma, 0, 2.62, 0.115, true);    // and the one on the pole
    MODELS.signal_arm = { geo: sigGeo(ma), mat: 'sig', tint: false };
  }
  const bs = new MB(), sh = new MB();
  stopPole(bs, slab, DETAIL_ON);
  stopShelter(sh, slab, DETAIL_ON);
  def('busstop', bs);
  def('shelter', sh, { dbl: true });
  const mn = new MB(), st = C('#cdc6b4');
  mn.box(-0.7, 0, -0.7, 0.7, 1.2, 0.7, st, 0.7, 1); mn.box(-0.55, 1.2, -0.55, 0.55, 1.6, 0.55, st, 0.9, 1);
  mn.prism(0, 0, 1.6, 3.0, 0.22, 0.14, 6, st); mn.lump(0, 3.15, 0, 0.17, 0.2, 0.15, st, 0, 0.08, 0.85);
  mn.box(-0.3, 2.0, -0.05, -0.1, 2.3, 0.35, st, 1, 1);
  def('monument', mn);
  const ms = new MB(), ws = C('#d8d4c6');    // a statue on a low plinth, for the figures round the Fontana Pretoria (OSM maps each as a monument: the obelisk of `monument` stood 4 m high in the middle of the piazza)
  ms.box(-0.45, 0, -0.45, 0.45, 0.9, 0.45, st, 0.7, 1);
  ms.prism(0, 0, 0.9, 2.1, 0.36, 0.2, 6, ws); ms.box(-0.32, 1.95, -0.13, 0.32, 2.2, 0.13, ws, 0.9, 1);
  ms.lump(0, 2.45, 0, 0.15, 0.18, 0.15, ws, 0, 0.08, 0.85); ms.box(0.32, 1.7, -0.06, 0.42, 2.35, 0.06, ws, 1, 1);
  def('monument_s', ms);
  const fn = new MB(); basin(fn);
  def('fountain', fn);
}

// Palms, ficus, pine, orange, generic broadleaf: all in src/props/treegeo.js (canopies of overlapping clumps, forked trunks, fan and date palms with arching fronds); the palms are double sided (fronds are single sheets)
for (const n of ['palm_fan_a', 'palm_fan_b', 'palm_fan_c', 'palm_date_a', 'palm_date_b']) MODELS[n] = { geo: treeGeo(n), mat: 'tree', tint: true };

{
  MODELS.ficus = { geo: treeGeo('ficus'), mat: 'tree', tint: true };      // large Ficus macrophylla / microcarpa
  MODELS.orange = { geo: treeGeo('orange'), mat: 'tree', tint: true };    // bitter orange / citrus street tree
  MODELS.tree = { geo: treeGeo('tree'), mat: 'tree', tint: true };        // generic broadleaf (carob, holm oak, olive, jacaranda...)
  MODELS.pine = { geo: treeGeo('stone'), mat: 'tree', tint: true };       // umbrella pine
  MODELS.plane_bare = { geo: treeGeo('plane_bare'), mat: 'tree', tint: true };   // the same plane without leaves (winter, and the planes of Via Ernesto Basile and Viale Michelangelo in the photos)
  MODELS.holm = { geo: treeGeo('holm'), mat: 'tree', tint: true };        // the holm oak: a very dark, dense, lobed dome
  MODELS.plane = { geo: treeGeo('plane'), mat: 'tree', tint: true };
  MODELS.plane_b = { geo: treeGeo('plane_b'), mat: 'tree', tint: true };   // a second individual of the planes, the bare planes and the stone pines (picked by position in placeTree): a row of trees is not one tree repeated
  MODELS.plane_bare_b = { geo: treeGeo('plane_bare_b'), mat: 'tree', tint: true };
  MODELS.jacaranda = { geo: treeGeo('jacaranda'), mat: 'tree', tint: true };   // lilac in blossom
  MODELS.holm_b = { geo: treeGeo('holm_b'), mat: 'tree', tint: true };
  MODELS.pine_b = { geo: treeGeo('stone_b'), mat: 'tree', tint: true };      // n4: the plane tree (Via della Liberta, the old avenues)
  MODELS.aleppo = { geo: treeGeo('aleppo'), mat: 'tree', tint: true };    // n4: the Aleppo pine (the hills, Monte Gallo, the Favorita)
  MODELS.cypress = { geo: treeGeo('cypress'), mat: 'tree', tint: true };   // the columnar cypress, slim and broad: planted where a landmark asks for one (src/landmarks/lmc-kit.js cypress)
  MODELS.cypress_b = { geo: treeGeo('cypress_b'), mat: 'tree', tint: true };
  MODELS.shrub = { geo: treeGeo('oleander'), mat: 'tree', tint: false };   // oleander: an upright clump of arching stems with pink flower tips (src/props/treegeo.js); and the clipped hedge block
  const hd = new MB(), green = C('#3f6a30');
  // Separate metre-wide faces so the leaves stay the same size around
  // the corners. There are no internal faces between the three sections.
  if (DETAIL_ON) {
    hd.ctr = [0,.55,0];
    const edge = (x,z) => [x,1.08+.025*Math.sin(8*x),z];
    for (let x=-1.5; x<1.5; x++) {
      for (const z of [-.45,.45]) {
        hd.face(green,[[x,0,z,.55],[x+1,0,z,.55],[x+1,.98,z,.92],[x,.98,z,.92]]);
        hd.face(green,[[x,.98,z,.92],[x+1,.98,z,.92],edge(x+1,z*.8),edge(x,z*.8)]);
      }
      hd.face(green,[edge(x,-.36),edge(x+1,-.36),edge(x+1,.36),edge(x,.36)]);
    }
    for (const x of [-1.5,1.5]) hd.face(green,[[x,0,-.45,.55],[x,0,.45,.55],[x,.98,.45],edge(x,.36),edge(x,-.36),[x,.98,-.45]]);
  } else hd.box(-1.5, 0, -.45, 1.5, 1.1, .45, green, .6, 1);
  def('hedge', hd, { tint: true });
  // macchia: a clump of wild scrub (lentisk, bramble, young carob) for the plots of the outskirts, about 240 triangles, near-white so the tint of the place colours it
  MODELS.macchia = { geo: treeGeo('macchia'), mat: 'tree', tint: true };
  // The weeds of the empty lots are 2D: one upright quad each, turned to the camera by its material (MATS.sprite), a cell of the strip assets/textures/sprites/scrub.png
  // (painted by tools/textures/sprites.py; SPRITES lists them)
  { // Every species uses the same upright quad. Its slot in the atlas
    // travels with the tint in scrubBatch, one draw per visible cell.
    const g = new THREE.BufferGeometry(), P = [], U = [], N = [];
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(x - 0.5, y, 0); U.push(x, y); N.push(0, 1, 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    // Share the diagonal corners. The general weld skips meshes this small.
    g.setIndex([0, 1, 2, 0, 2, 3]);
    MODELS.spr = { geo: g, mat: 'sprite', tint: true };
  }
  // the far versions of the leaf-card models (src/props/treegeo.js treeGeo(name, true)): a cell further than LOD_D is drawn with them (instantiate, and the culling in onBeforeRender)
  const LO_SRC = { palm_fan_a: 'palm_fan_a', palm_fan_b: 'palm_fan_b', palm_fan_c: 'palm_fan_c', palm_date_a: 'palm_date_a', palm_date_b: 'palm_date_b', ficus: 'ficus', orange: 'orange', tree: 'tree', pine: 'stone', pine_b: 'stone_b',
    plane_bare: 'plane_bare', plane_bare_b: 'plane_bare_b', holm: 'holm', holm_b: 'holm_b', plane: 'plane', plane_b: 'plane_b', jacaranda: 'jacaranda', aleppo: 'aleppo', cypress: 'cypress', cypress_b: 'cypress_b', shrub: 'oleander', macchia: 'macchia' };
  for (const [n, src] of Object.entries(LO_SRC)) if (MODELS[n]) MODELS[n].lo = treeGeo(src, true);   // (src/props/treegeo.js: leaf cards round dark cores, like the trees)
  for (const [n, src] of Object.entries(LO_SRC)) if (MODELS[n] && !/^palm/.test(n)) MODELS[n].lo2 = treeGeo(src, 2);
}

// Market stall: table, crates of produce, square umbrella, tilted canopy; front is +z
{
  const mb = new MB();
  mb.box(-1.0, 0.7, -0.4, 1.0, 0.76, 0.4, C('#8b7455'), 0.9, 1);
  for (const x of [-0.9, 0.9]) mb.box(x - 0.03, 0, -0.35, x + 0.03, 0.7, 0.35, C('#5a4a38'), 1, 1, false);
  const prod = ['#f8831e', '#de3924', '#8aba39', '#f6cd28'];
  for (let i = 0; i < 4; i++) {
    const x = -.75 + i*.5;
    mb.box(x-.2,.76,-.3,x+.2,.9,.3,C('#a98a5a'),.9,1,false);
    // One shallow crown for each crate. The fruit is baked into the
    // surface so a whole market neither draws nor updates individual fruit.
    const colour=C(prod[i]), peak=[x+.021*Math.sin(i*4),1.01,-.03];
    const rim=[];
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4, scale=1/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)));
      rim.push([x+.185*scale*Math.cos(a),.904+.023*(j%2),.277*scale*Math.sin(a),.8]);
    }
    for(let j=0;j<8;j++){
      mb.swatch('fruit');
      mb.face(colour,[peak,rim[(j+1)%8],rim[j]]);
    }
    if(DETAIL_ON && (i===0 || i===3)){
      mb.box(x-.009,.9,.24,x+.009,1.115,.257,C('#796046'),.7,1,false);
      mb.panel(x-.101,1.015,x+.101,1.153,.26,i===0?'oranges':'lemons');
    }
  }
  mb.prism(-1.0, 0.0, 0, 2.6, 0.03, 0.03, 4, C('#6d6d6d'));
  def('stall_table', mb);
  const um = new MB();
  // Via Maqueda café canvas. A continuous mast reaches the peak.
  // The hem sags between the four raised rib ends. A single two-sided
  // skin leaves the underside open instead of capping each roof tier.
  um.prism(0, 0, 0, 2.94, .034, .025, 4, C('#686362'));
  const apex = [0, 2.9, 0, 1];
  for (const [x,z] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    const edge = (u,y,k) => [x*1.4 - z*u, y, z*1.4 + x*u, k];
    const top = [edge(-1.4,2.43,.98),edge(-.42,2.385,.82),edge(.42,2.385,.86),edge(1.4,2.43,.98)];
    const hem = [edge(-1.4,2.28,.68),edge(-.42,2.19,.81),edge(.42,2.19,.78),edge(1.4,2.28,.68)];
    for (let j=0;j<3;j++) {
      um.face(WHITE, [apex,top[j+1],top[j]]);
      um.face(WHITE, [top[j],top[j+1],hem[j+1],hem[j]]);
    }
  }
  def('umbrella', um, { tint: true, dbl: true });
}

// Cafe set (front +z): a small square wooden table and wooden bentwood chairs, the way the bars of the centro put them on the pavement.
// Photos: Piazza San Domenico from above (Wikimedia Commons "Vista Piazza San Domenico" family), Piazza Marina, Via Maqueda.
const WOOD = C('#7a5434'), WOOD_D = C('#5a3d24'), WOOD_L = C('#95693f'), IRON = C('#2a2a2d');
// Open ends for joined frame members.
function slab(m, x0, y0, z0, x1, y1, z1, col, k0 = 0.8, k1 = 1) {
  m.ctr = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const b = [[x0, y0, z0, k0], [x1, y0, z0, k0], [x1, y0, z1, k0], [x0, y0, z1, k0]], t = [[x0, y1, z0, k1], [x1, y1, z0, k1], [x1, y1, z1, k1], [x0, y1, z1, k1]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.face(col, [b[i], b[j], t[j], t[i]]); }
  m.ctr = null;
}
function chairModel(seat = WOOD_L, frame = WOOD) {
  const m = new MB(), w = 0.2;
  m.box(-w, 0.43, -w, w, 0.47, w, seat, 0.9, 1, false);                                // seat
  for (const x of [-.178,.178]) {
    slab(m,x-.016,0,-.196,x+.016,.85,-.164,frame);
    slab(m,x-.016,0,.16,x+.016,.43,.192,frame);
  }
  for (const y of [.64,.79]) m.box(-w,y,-.196,w,y+.078,-.16,frame,.85,1,false);
  return m;
}
function tableModel(top = WOOD_L, base = WOOD_D, r = 0.34) {
  const m = new MB();
  m.box(-r, 0.7, -r, r, 0.74, r, top, 0.85, 1, false);
  slab(m,-.047,.04,-.047,.047,.7,.047,base);
  m.box(-r*.84,0,-.04,r*.84,.045,.04,base,.68,.89,false);
  m.box(-.04,0,-r*.84,.04,.042,r*.84,base,.68,.89,false);
  return m;
}
{
  def('cafe_table', tableModel());
  def('cafe_chair', chairModel());
  def('cafe_table_b', tableModel(C('#d6cfbf'), C('#2c2a28'), .36));
  def('cafe_chair_b', chairModel(C('#b99a62'), C('#2c2a28')));
  // Cassaro, Mapillary 1022715601812472. Black box-section frames,
  // high wooden seats, and the foot rail between each pair of legs.
  const counter = new MB(), steel=C('#303236'), beech=C('#c19368');
  function highTable(x,w,d,h) {
    counter.box(x-w,h-.043,-d,x+w,h,d,beech,.68,1,false);
    for(const a of [-1,1]) {
      const u=x+a*(w-.024);
      for(const b of [-1,1]) {
        const v=b*(d-.02);
        slab(counter,u-.014,0,v-.014,u+.014,h-.043,v+.014,steel);
      }
      slab(counter,u-.014,.21,-d,u+.014,.24,d,steel);
    }
  }
  highTable(0,.44,.32,1.1);
  highTable(-.64,.165,.165,.73);
  highTable(.64,.165,.165,.73);
  def('cassaro_high',counter);
  // Cassaro menu board, with the face in the same vertex-colour batch.
  const menu = new MB(), oak = C('#ac804e'), ink = C('#332923');
  for (const side of [-1, 1]) {
    menu.frust(.03, [-.3,side*.26-.02,.3,side*.26+.02], 1.04, [-.3,-.02,.3,.02], oak);
    for (let j = 0; j < 8; j++) {
      const y = .39 + j * .073, z = side * (.26 * (1.04-y) + .028);
      const q = j === 7 ? .16 : .21 - .02 * (j % 3);
      menu.box(-q, y, z-.005, q, y+(j === 7 ? .045 : .013), z+.005, ink);
    }
  }
  def('cassaro_menu', menu);
}

// Rectangular planters (fioriere) and terracotta pots, the street dressing of the bars and the churches.
// Photos: Via Maqueda (long dark-green concrete troughs with box and flowers down both sides, Commons "Via maqueda.JPG" and the Teatro Massimo view),
// Piazza Marina (a row of terracotta pots on the cobbles), Piazza San Domenico (pots dotted round the benches), Sant'Anna (pots on the church step).
// Planter along x, 1.1 x 0.42 m, 0.42 m high: a lipped trough, soil, then the plants. Pots stand 0.4 m high with a 0.45 m plant on top.
const GREENS = ['#3f6b34', '#4a7a3a', '#35602e'];
// Overlapping scalloped crowns break up the rim in silhouette. Each
// crown is opaque and shares the trough's draw and shadow pass.
function crown(m,x,y,z,r,h,col,seed,flower=false){
  const n=flower?6:9, ring=[];
  for(let i=0;i<n;i++){
    const a=seed+i*TAU/n, k=r*(.83+.25*hash3(seed,i,3));
    ring.push([x+k*Math.cos(a),y+h*(.47+.25*Math.sin(4*a)),z+k*Math.sin(a)*.87,.83]);
  }
  for(let i=0;i<n;i++){
    const a=ring[i], b=ring[(i+1)%n];
    m.swatch(flower?'bloom':'leaf');
    m.face(col,[[x,y+h,z],b,a]);
    m.swatch(flower?'bloom':'leaf');
    m.face(col,[[x,y,z,.42],a,b]);
  }
}
function flowers(m,x,y,z,white,seed){
  for(let j=0;j<2;j++){
    const a=seed+j*3;
    crown(m,x+.065*Math.cos(a),y+.015*j,z+.072*Math.sin(a),.066,.085,
      C(white?(j?'#fff5d8':'#fffef5'):(j?'#ec372c':'#bc1726')),a,true);
  }
}
function planterModel(kind) {
  const m = new MB(), body = C('#46504a'), rim = C('#5c665e'), soil = C('#3a2c20');
  m.frust(0, [-0.54, -0.2, 0.54, 0.2], 0.4, [-0.55, -0.21, 0.55, 0.21], body, 0.75, 1, false);
  m.box(-0.57, 0.4, -0.23, 0.57, 0.44, 0.23, rim, 0.9, 1, false);   // the lip
  m.face(soil, [[-0.5, 0.45, -0.17], [-0.5, 0.45, 0.17], [0.5, 0.45, 0.17], [0.5, 0.45, -0.17]]);
  const g = C(GREENS[kind % 3]);
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.25, z=.046*Math.cos(i*3), h=(kind===0 ? .36 : .25)+.037*Math.sin(i*4);
    crown(m,x,.42,z,.221,h,g,3.4*i);
    if(kind && i!==2) flowers(m,x,.42+h*.65,z,kind===2,i*1.7);
  }
  return m;
}
function potModel(kind) {
  const m = new MB(), clay = C('#b5653b'), clayD = C('#a15830'), soil = C('#3a2c20');
  const big = kind >= 2, s = big ? 1.55 : 1.2;   // Piazza Marina: the pots are about 0.5 m high and as wide, with a dense shrub twice as wide as the rim
  // Recess the soil and leave the outside of the lip proud of the body.
  m.prism(0, 0, 0, 0.36 * s, 0.14 * s, 0.2 * s, 10, clay, { k0: 0.7, cap:false });
  m.prism(0, 0, 0.36 * s, 0.43 * s, 0.215 * s, 0.215 * s, 10, clayD, { k0: 0.9, cap: false });   // the rolled rim
  const at=(i,r,h)=>[r*s*Math.cos(.3+i*TAU/10),h*s,r*s*Math.sin(.3+i*TAU/10)];
  for(let i=0;i<10;i++){
    const a=at(i,.215,.43), b=at(i+1,.215,.43), c=at(i+1,.18,.407), d=at(i,.18,.407);
    m.face(clay,[a,d,c,b]);
    m.face(soil,[[0,.407*s,0],c,d]);
  }
  if (kind === 0) { m.lump(0, 0.43 * s + 0.22, 0, 0.36, 0.28, 0.36, C(GREENS[0]), 1, 0.08, 0.55, 3); m.lump(0.12, 0.43 * s + 0.38, 0.08, 0.2, 0.17, 0.2, C(GREENS[2]), 0, 0.2, 0.6, 5); }                           // a leafy shrub
  else if (kind === 1) {
    const y=.39*s;
    for(let i=0;i<4;i++){
      const x=.14*Math.cos(i*1.57),z=.14*Math.sin(i*1.57),h=.27+.06*Math.sin(i*2);
      crown(m,x,y,z,.19,h,C(GREENS[1]),i*2);
      if(i!==2) flowers(m,x,y+h*.66,z,false,i*2);
    }
  }
  else if (kind === 2) { m.prism(0, 0, 0.62, 1.02, 0.025, 0.02, 4, C('#5a4632'), { cap: false }); m.lump(0, 1.28, 0, 0.3, 0.28, 0.3, C('#2f5f2e'), 1, 0.055, 0.65, 21); }   // a clipped bay ball on a stem
  else {   // an agave: a rosette of spear leaves leaning out (flat quads, drawn double sided)
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + (i % 2) * 0.3, lean = 0.12 + (i % 3) * 0.09, len = 0.5 + (i % 4) * 0.07, wd = 0.045, col = C(i % 2 ? '#5f7f4c' : '#729160');
      const ca = Math.cos(a), sa = Math.sin(a), px = -sa * wd, pz = ca * wd, b = 0.43 * s, tip = [ca * (lean + 0.18) * len * 1.2, b + len * (1 - lean * 0.5), sa * (lean + 0.18) * len * 1.2];
      m.face(col, [[px, b, pz], [-px, b, -pz], [tip[0] * 0.5 - px * 1.6, b + (tip[1] - b) * 0.45, tip[2] * 0.5 - pz * 1.6], tip, [tip[0] * 0.5 + px * 1.6, b + (tip[1] - b) * 0.45, tip[2] * 0.5 + pz * 1.6]], 1);
    }
  }
  return m;
}
for (let k = 0; k < 3; k++) def('planter' + k, planterModel(k));
for (let k = 0; k < 4; k++) def('pot' + k, potModel(k), { dbl: k === 3 });

// Shop awning, wall at z=0 and out is +z; two-tone stripes via vertex colour
{
  const mb = new MB();
  const W = 3.0, n = 6, drop = 2.5, top = 3.2, out = 1.3;
  for (let i = 0; i < n; i++) {
    const x0 = -W / 2 + W * i / n, x1 = -W / 2 + W * (i + 1) / n, k = i % 2 ? 0.55 : 1;
    mb.face(WHITE, [[x0, top, 0.02], [x1, top, 0.02], [x1, drop, out], [x0, drop, out]], k);
    // Scallop the hem along each stitched stripe.
    mb.face(WHITE, [[x0,drop,out],[x1,drop,out],[x1,drop-.16,out,.85],
      [x1-.1,drop-.23,out,.95],[x0+.25,drop-.26,out],
      [x0+.1,drop-.23,out,.95],[x0,drop-.16,out,.85]],k);
  }
  mb.face(WHITE, [[-W / 2, top, 0.02], [-W / 2, drop, out], [-W / 2, drop, 0.02]], 0.7);
  mb.face(WHITE, [[W / 2, top, 0.02], [W / 2, drop, 0.02], [W / 2, drop, out]], 0.7);
  def('awning', mb, { dbl: true, tint: true });
}


// Rubbish: overflowing cassonetto, bag piles, cardboard, bulky dumped items, litter, market waste
{
  // Palermo's heaps (the photos of Via Arcoleo, Via Saline, the Zen, 2018-2024): mostly white and translucent shopping bags with the handles tied, pale blue, pink, green and yellow ones,
  // fewer black bin bags (glossy), cardboard boxes with the flaps open, plastic crates, polystyrene. Tinted 'pale' entries show their contents through the plastic.
  const BAGP = [['#1b1b1e', 6], ['#2a2a30', 3], ['#3a3d44', 2], ['#e8e8e2', 10], ['#f1efe8', 7], ['#d6dde2', 5], ['#a9c9e0', 4], ['#e3a9bf', 3], ['#9fd09c', 3], ['#e9d36a', 2], ['#d9892a', 1], ['#3f7fb5', 2], ['#5aa05a', 1]];
  const BURNP = [['#0f0e0d', 9], ['#191816', 8], ['#24221f', 6], ['#33302b', 4], ['#4f4b44', 3], ['#6a655c', 2], ['#7a3a1f', 1]];
  const pickP = (pal, h) => { let t = 0; for (const [, w] of pal) t += w; let r = h * t; for (const [c, w] of pal) { if ((r -= w) <= 0) return c; } return pal[0][0]; };
  const DARKS = new Set(['#1b1b1e', '#2a2a30', '#3a3d44']), INSIDE = [C('#b4a284'), C('#8a9a6a'), C('#c88a5a'), C('#7f7a72')];
  const LIT = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
  // A tied bag: a sack of 5 sides wrinkled by a hash, flat bottom, belly, a pinched neck with the knot and the two tied handles (ears) on top. 32 triangles.
  // Laid at (x, y, z) by its lowest point, leaning `tilt` (0 standing, 1.5 lying) towards `yaw`. Glossy bin bags take a bright streak on the faces that see the sky.
  // [round 5] the near sack is three rings of five sides (32 triangles instead of 50) and bigger, so a heap is a few chunky sacks and the vertex colours do the rest; the far ones have four sides (26)
  const bagRings = [[0.05, 0.62], [0.5, 1.0], [0.9, 0.42]];
  let bagN = 5;   // sides of a sack (4 in the far versions)
  const bag = (mb, x, y, z, r, hex, tilt, yaw, seed, burnt) => {
    const col = C(hex), dark = DARKS.has(hex) || burnt, pale = !dark && hex > '#c0', H = r * (dark ? 2.7 : 2.3), N = bagN, R = bagRings.length;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const T = ([px, py, pz]) => { const y1 = py * ct - px * st, x1 = py * st + px * ct; return [x1 * cy - pz * sy, y1, x1 * sy + pz * cy]; };
    const rings = bagRings.map(([t, f], k) => { const a = []; for (let i = 0; i < N; i++) { const an = (i + seed * 0.37) * TAU / N + k * 0.4, j = 1 + (hash3(seed, k, i) - 0.5) * 0.36;
      a.push(T([Math.cos(an) * r * f * j, t * H * (k ? 1 + (hash3(seed, i, k + 9) - 0.5) * 0.12 : 1), Math.sin(an) * r * f * j * 0.92])); } return a; });
    const bot = T([0, 0, 0]), knot = T([r * 0.04, H * 1.0, 0]), earA = T([-r * 0.26, H * 1.07, r * 0.06]), earB = T([r * 0.24, H * 1.08, -r * 0.05]), eB = T([0, H * 0.93, r * 0.12]);
    const tris = [];
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; tris.push([bot, rings[0][j], rings[0][i]]);
      for (let k = 0; k < R - 1; k++) { tris.push([rings[k][i], rings[k][j], rings[k + 1][j]], [rings[k][i], rings[k + 1][j], rings[k + 1][i]]); }
      tris.push([rings[R - 1][i], rings[R - 1][j], knot]); }
    tris.push([knot, earA, eB], [knot, eB, earB]);
    let lo = 1e9; for (const t of tris) for (const v of t) lo = Math.min(lo, v[1]);
    const ox = x, oy = y - lo, oz = z, Lp = new Map();   // smooth normals: out from the sack's own axis, a little up
    const nOf = v => { let q = Lp.get(v); if (q) return q; const ax = [st * H * 0.45, ct * H * 0.45 - 0, 0], rx = v[0] - (ax[0] * cy), ry = v[1] - ax[1], rz = v[2] - (ax[0] * sy);
      const l = Math.hypot(rx, ry * 1.3, rz) || 1; q = [rx / l, ry * 1.3 / l, rz / l]; Lp.set(v, q); return q; };
    if (!mb.nrm) mb.nrm = [];
    tris.forEach((t, n) => {   // wind every face outwards from the sack's axis (the material is double sided and lights a face by its winding)
      const ax = st * H * 0.45, mx = (t[0][0] + t[1][0] + t[2][0]) / 3 - ax * cy, my = (t[0][1] + t[1][1] + t[2][1]) / 3 - ct * H * 0.45, mz = (t[0][2] + t[1][2] + t[2][2]) / 3 - ax * sy;
      const ux = t[1][0] - t[0][0], uy = t[1][1] - t[0][1], uz = t[1][2] - t[0][2], wx = t[2][0] - t[0][0], wy = t[2][1] - t[0][1], wz = t[2][2] - t[0][2];
      if ((uy * wz - uz * wy) * mx + (uz * wx - ux * wz) * my + (ux * wy - uy * wx) * mz < 0) tris[n] = [t[0], t[2], t[1]];
    });
    // One tint per shared vertex. Creases now live in the map, so adjacent
    // faces can share their positions, normals, colours and UVs after welding.
    const coords = DETAIL_ON ? new Float32Array(tris.length*6) : null;
    if (coords) {
      (mb.sacks ||= new Map()).set(mb.p.length/3,{tile:sackTile(burnt,pale),coords});
      for(let k=0;k<R;k++) for(let i=0;i<N;i++){
        const v=rings[k][i];
        v[3]=.5+.47*Math.cos(i*TAU/N+seed);
        v[4]=1-bagRings[k][0];
      }
    }
    const tint=pale ? col.clone().lerp(INSIDE[seed%4],.15) : col;
    let at=0;
    tris.forEach((t,n)=>{
      const ear=n>=tris.length-2;
      for(const v of t){
        const h=(v[1]-lo)/(H*1.1), normal=nOf(v);
        if(!ear)mb.nrm.push([mb.p.length/3,normal]);
        const lit=normal[0]*LIT.x+normal[1]*LIT.y+normal[2]*LIT.z;
        const shine=dark && !ear ? Math.max(0,lit-.5)*(burnt ? .5 : 2.6) : 0;
        mb.vert([ox+v[0],oy+v[1],oz+v[2],.62+.38*Math.min(1,h)],pale && lit<-.22?tint:col,1+shine);
        if(coords){
          coords[at++]=v[3]??.5;
          coords[at++]=v[4]??(v===bot?1:0);
        }
      }
    });
  };
  // A heap that settles: each piece lands on what is already there (a coarse height field), so nothing floats and the bags lean on each other. Blocks (the bins) raise the field.
  class Heap {
    constructor() { this.h = new Map(); }
    key(x, z) { return Math.round(x / 0.15) + ',' + Math.round(z / 0.15); }
    at(x, z, r) { let m = 0; for (let dx = -r; dx <= r + 1e-6; dx += 0.15) for (let dz = -r; dz <= r + 1e-6; dz += 0.15) if (dx * dx + dz * dz <= r * r + 0.01) m = Math.max(m, this.h.get(this.key(x + dx, z + dz)) || 0); return m; }
    put(x, z, r, top) { for (let dx = -r; dx <= r + 1e-6; dx += 0.15) for (let dz = -r; dz <= r + 1e-6; dz += 0.15) { const q = dx * dx + dz * dz; if (q > r * r + 0.01) continue; const k = this.key(x + dx, z + dz), t = top - Math.sqrt(q) / r * Math.min(top, 0.35); if ((this.h.get(k) || 0) < t) this.h.set(k, t); } }
    block(x0, z0, x1, z1, top) { for (let x = x0; x <= x1 + 1e-6; x += 0.15) for (let z = z0; z <= z1 + 1e-6; z += 0.15) this.h.set(this.key(x, z), top); }
  }
  // n bags dropped on an elliptical spot (ox, oz), denser at the middle, no higher than hmax: the first ones lie, the later ones sit up on the heap
  const mound = (mb, n, ox, oz, rx, rz, hmax, y0, seed, pal = BAGP, rmin = 0.2, rmax = 0.32, H = null) => {
    H = H || new Heap(); const burnt = pal === BURNP;
    for (let i = 0; i < n; i++) {
      const hx = pickP(pal, hash3(seed, i, 4)), sz = hash3(seed, i, 3), r = (rmin + sz * sz * (rmax - rmin)) * (DARKS.has(hx) ? 1.2 : 1);
      let x = 0, z = 0, base = 1e9;
      for (let t = 0; t < 4; t++) { const a = hash3(seed, i, 1 + t * 11) * TAU, rr = Math.pow(hash3(seed, i, 2 + t * 11), 0.7) * 0.95, cx = ox + Math.cos(a) * rx * rr, cz = oz + Math.sin(a) * rz * rr, b = Math.max(y0, H.at(cx, cz, r * 0.6) - r * 0.5);
        if (b < base && (t === 0 || b < y0 + hmax || b < base - 0.05)) { x = cx; z = cz; base = b; } if (t >= 1 && base < y0 + hmax) break; }   // a bag rolls off to the lower of two or three spots
      const lying = hash3(seed, i, 6), tilt = burnt ? 1.3 + lying * 0.3 : lying < 0.55 ? 1.25 + lying * 0.6 : lying * 0.9, yaw = hash3(seed, i, 7) * TAU;
      const start = mb.p.length;
      bag(mb, x, base, z, r, hx, tilt, yaw, seed * 7 + i, burnt);
      if (mb.pieces) recordPiece(mb, start, C(hx));
      H.put(x, z, r * 1.05, base + (tilt > 1 ? r * 1.6 : r * 2.1));
    }
    return H;
  };
  // the stones of a rubble heap: rough lumps, settled the same way
  const stones = (mb, n, ox, oz, rx, rz, hmax, seed, pal, rmin, rmax) => {
    const H = new Heap();
    for (let i = 0; i < n; i++) {
      const a = hash3(seed, i, 1) * TAU, rr = Math.sqrt(hash3(seed, i, 2)) * 0.95, r = rmin + hash3(seed, i, 3) * (rmax - rmin), x = ox + Math.cos(a) * rx * rr, z = oz + Math.sin(a) * rz * rr;
      const b = Math.min(hmax, Math.max(0, H.at(x, z, r * 0.6) - r * 0.4)), ry = r * (0.45 + 0.3 * hash3(seed, i, 5));
      const start = mb.p.length;
      mb.lump(x, b + ry * 0.8, z, r * 1.2, ry, r * (0.8 + hash3(seed, i, 5) * 0.4), C(pickP(pal, hash3(seed, i, 4))), 0, 0.4, 0.55, seed + i);
      if (mb.pieces) recordPiece(mb,start,C(pickP(pal,hash3(seed,i,4))));
      H.put(x, z, r, b + ry * 1.6);
    }
  };
  const bottlesOn = (mb, n, ox, oz, spread, seed) => {
    for (let i = 0; i < n; i++) {
      const x = ox + (hash3(seed, i, 7) - 0.5) * spread * 2, z = oz + (hash3(seed, i, 8) - 0.5) * spread, a = hash3(seed, i, 9) * 3;
      const c = Math.cos(a) * 0.1, sn = Math.sin(a) * 0.1;
      mb.face(C(['#9ec4d4', '#3f7a5a', '#d8d8d0', '#7a4a22'][i % 4]), [[x - c, 0.05, z - sn - 0.03], [x + c, 0.05, z + sn - 0.03], [x + c, 0.05, z + sn + 0.03], [x - c, 0.05, z - sn + 0.03]], 1);
    }
  };
  // loose paper, flattened cardboard and a plastic bag or two blown flat round a heap
  const scraps = (mb, n, ox, oz, rx, rz, seed) => {
    for (let i = 0; i < n; i++) {
      const a = hash3(seed, i, 21) * TAU, rr = 0.75 + hash3(seed, i, 22) * 0.5, x = ox + Math.cos(a) * rx * rr, z = oz + Math.sin(a) * rz * rr, w = 0.08 + hash3(seed, i, 23) * 0.18, d = w * (0.5 + hash3(seed, i, 24) * 0.5), ro = hash3(seed, i, 25) * TAU;
      const c = Math.cos(ro), s = Math.sin(ro), col = C(['#ecebe4', '#d9c9a0', '#f2f0ea', '#a98558', '#cfd9e0', '#e3a9bf'][(seed + i) % 6]);
      mb.swatch('paper');
      mb.face(col, [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q], k) => [x + p * c - q * s, 0.014 + (k === 2 ? 0.03 : 0), z + p * s + q * c]), 0.95);
    }
  };
  // a cardboard box with its flaps open, a plastic crate, a polystyrene box: what the shops leave on the heap
  const BOARD = [C('#a98558'), C('#b8966a'), C('#9a7a4e')];
  const box = (mb, x, y, z, w, h, d, rot, seed) => {
    const c = Math.cos(rot), s = Math.sin(rot), P = (px, py, pz) => [x + px * c - pz * s, y + py, z + px * s + pz * c];
    const col = BOARD[seed % 3], in_ = col.clone().multiplyScalar(0.62);
    const v = [P(-w, 0, -d), P(w, 0, -d), P(w, 0, d), P(-w, 0, d), P(-w, h, -d), P(w, h, -d), P(w, h, d), P(-w, h, d)];
    for (const [a, b, e, f, k] of [[0, 1, 5, 4, 0.8], [1, 2, 6, 5, 0.9], [2, 3, 7, 6, 1], [3, 0, 4, 7, 0.85]]) {
      if(a===2 || a===0) mb.swatch('packing');
      mb.face(col, [v[a], v[b], v[e], v[f]], k);
    }
    mb.face(in_, [P(-w, h * 0.3, -d), P(w, h * 0.3, -d), P(w, h * 0.3, d), P(-w, h * 0.3, d)], 1);
    const fl = 0.55 + hash3(seed, 1, 1) * 0.5;   // the four flaps fall open
    mb.face(col, [v[4], v[5], P(w, h + d * Math.cos(fl), -d - d * Math.sin(fl)), P(-w, h + d * Math.cos(fl), -d - d * Math.sin(fl))], 1.05);
    mb.face(col, [v[7], v[6], P(w, h + d * Math.cos(fl + 0.3), d + d * Math.sin(fl + 0.3)), P(-w, h + d * Math.cos(fl + 0.3), d + d * Math.sin(fl + 0.3))], 1.1);
    if (hash3(seed, 2, 2) > 0.4) mb.face(col, [v[5], v[6], P(w + w * 0.7, h + w * 0.6, d), P(w + w * 0.7, h + w * 0.6, -d)], 1.0);
  };
  const crate = (mb, x, y, z, rot, hex) => {
    const w = 0.28, d = 0.2, h = 0.2, c = Math.cos(rot), s = Math.sin(rot), P = (px, py, pz) => [x + px * c - pz * s, y + py, z + px * s + pz * c], col = C(hex), dk = col.clone().multiplyScalar(0.55);
    const v = [P(-w, 0, -d), P(w, 0, -d), P(w, 0, d), P(-w, 0, d), P(-w, h, -d), P(w, h, -d), P(w, h, d), P(-w, h, d)];
    for (const [a, b, e, f] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) { mb.swatch('crate'); mb.face(col, [v[a], v[b], v[e], v[f]], 0.95);
      const m = (A, B, t) => A.map((q, i) => q + (B[i] - q) * t);   // the slots of the crate's sides
      for (const t of [0.35, 0.65]) mb.face(dk, [m(v[a], v[f], t - 0.07), m(v[b], v[e], t - 0.07), m(v[b], v[e], t + 0.07), m(v[a], v[f], t + 0.07)].map(q => q.map((u, i) => i === 1 ? u : u)), 1); }
    mb.face(dk, [v[0], v[1], v[2], v[3]].map(q => [q[0], q[1] + 0.03, q[2]]), 0.8);
  };
  // drop boxes and crates on a heap's field so they sit on the bags
  const onHeap = (H, x, z, r) => H ? Math.max(0, H.at(x, z, r) - 0.12) : 0;

  // Record the settled extents once. Re-rolling a smaller pile at each
  // distance changed the colours, moved the box and filled gaps with stone.
  function recordPiece(m, start, col) {
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(let k=start;k<m.p.length;k+=3){
      x=Math.min(x,m.p[k]); X=Math.max(X,m.p[k]);
      y=Math.min(y,m.p[k+1]); Y=Math.max(Y,m.p[k+1]);
      z=Math.min(z,m.p[k+2]); Z=Math.max(Z,m.p[k+2]);
    }
    m.pieces.push({x,y,z,X,Y,Z,col});
  }
  // A folded panel keeps both triangles joined as the camera turns.
  function distantPiece(m,{x,y,z,X,Y,Z,col}) {
    const u=(X-x)*.09, v=(Z-z)*.09;
    m.face(col,[[x,y,z+v,.7],[X,y,Z-v,.7],[X-u,Y,z],[x+u,Y,Z]]);
  }
  function smallHeap(name, source, d1, d2, H) {
    const mid=new MB(), far=new MB();
    for(const piece of source.pieces) {
      const {x,y,z,X,Y,Z,col}=piece;
      const u=(X-x)*.14,v=(Z-z)*.14,h=Y-y;
      if (name==='rubble2' && h<.55) {
        // Irregular ridge over a low stone, closed on all four sides.
        const corners=[[x,y,z,.74],[X,y,z,.72],[X,y,Z,.66],[x,y,Z,.7]];
        const l=[x+u,Y,z+3*v], r=[X-2*u,Y,Z-2*v];
        mid.face(col,[corners[0],corners[1],r,l]);
        mid.face(col,[corners[2],corners[3],l,r]);
        mid.face(col,[corners[1],corners[2],r]);
        mid.face(col,[corners[3],corners[0],l]);
        far.face(col,[corners[0],corners[2],l]);
      } else {
        mid.frust(y,[x+u*.3,z+v*.3,X-u*.3,Z-v*.3],y+h*.86,
          [x+u,z+v,X-u,Z-v],col,.68,1,false);
        distantPiece(far,piece);
      }
    }
    if(name==='rubble2'){
      for(const m of [mid,far]){
        if (m===mid) m.face(C('#cfcac0'),[[-1.3,.1,.45],[-.1,.1,.45],[-.1,.1,.85],[-1.3,.1,.85]]);
        m.face(C('#b0704f'),[[.5,.16,-1.3],[1.6,.16,-1.3],[1.6,.16,-.55],[.5,.16,-.55]]);
      }
    } else {
      const large=name==='bag_pile3', x=large ? .85:.75,z=large ? .35:.25;
      const y=large?onHeap(H,x,z,.25):onHeap(H,.55,.2,.2);
      const w=large ? .3:.22,h=large ? .48:.39,d=large ? .24:.18;
      mid.box(x-w,y,z-d,x+w,y+h,z+d,BOARD[large?1:2],.8,1,false);
      far.face(BOARD[large?1:2],[[x-w,y,z-d],[x+w,y,z-d],[x+w,y+h,z+d],[x-w,y+h,z+d]]);
      if(large) {
        const base=onHeap(H,-.9,.5,.25);
        mid.box(-1.18,base,.3,-.62,base+.2,.7,C('#4f8a4a'),.8,1,false);
      }
    }
    Object.assign(MODELS[name], {lo:mid.geo(),lo2:far.geo(),d1,d2});
  }

  // [round 5] a third of the sacks, each bigger (the heaps were 358 to 1266 triangles for one pile on a kerb): 3, 4, 5 sacks, a box on the bigger ones, a few scraps
  for (let v = 0; v < 3; v++) { const mb = new MB(); if(v===2) mb.pieces=[];
    const H = mound(mb, 3 + v, 0, 0, 0.5 + v * 0.25, 0.4 + v * 0.15, 0.4 + v * 0.15, 0, 31 + v * 7, BAGP, 0.24, 0.4);
    if (v > 0) box(mb, 0.55 + v * 0.1, onHeap(H, 0.55, 0.2, 0.2), 0.25, 0.22, 0.3, 0.18, 0.4 + v, v);
    scraps(mb, 2 + v, 0, 0, 0.8 + v * 0.25, 0.65 + v * 0.2, 5 + v); bottlesOn(mb, 1 + (v > 1 ? 1 : 0), 0, 0, 0.9 + v * 0.3, 5 + v); def('bag_pile' + v, mb, { dbl: true });
    if (v===2) smallHeap('bag_pile2',mb,45,110,H); }
  // builders' rubble, as it is tipped on every vacant lot of the outskirts (the photos of the ZEN's lots): broken blocks, plaster and tiles in a low grey heap, a slab or two, a few bags
  const RUBP = [['#b9b4a8', 8], ['#a39d90', 6], ['#d8d4c8', 5], ['#8a857a', 4], ['#c8b79a', 3], ['#b0704f', 2], ['#e6e2d8', 2]];
  // [round 5] 4, 5 and 6 big stones (20 triangles each) and two slabs, a sack on the biggest only: 100, 125 and 160 instead of 278, 430 and 582
  for (let v = 0; v < 3; v++) { const mb = new MB(); if(v===2) mb.pieces=[];
    stones(mb, 4 + v, 0, 0, 0.9 + v * 0.55, 0.7 + v * 0.3, 0.3 + v * 0.18, 201 + v * 9, RUBP, 0.22, 0.42);
    mb.box(-0.7 - v * 0.3, 0, 0.45, -0.1, 0.1, 0.85, C('#cfcac0'), 0.8, 1, false); mb.box(0.5, 0, -0.9 - v * 0.2, 1.0 + v * 0.3, 0.16, -0.55, C('#b0704f'), 0.8, 1, false);
    if (v > 1) mound(mb, 1, 0.6 + v * 0.35, 0.5, 0.4, 0.3, 0.2, 0, 231 + v, BAGP, 0.26, 0.34); bottlesOn(mb, 2, 0, 0, 1.6 + v * 0.5, 41 + v); def('rubble' + v, mb, { dbl: true });
    if (v===2) smallHeap('rubble2',mb,45,110); }
  { const mb = new MB(); mb.pieces=[];
    const H = mound(mb, 7, 0, 0, 1.4, 1.0, 0.8, 0, 91, BAGP, 0.26, 0.44);
    box(mb, 0.85, onHeap(H, 0.85, 0.35, 0.25), 0.35, 0.3, 0.38, 0.24, 0.3, 1); crate(mb, -0.9, onHeap(H, -0.9, 0.5, 0.25), 0.5, 1.1, '#4f8a4a');
    scraps(mb, 5, 0, 0, 1.5, 1.2, 17); bottlesOn(mb, 3, 0, 0, 1.4, 17); def('bag_pile3', mb, { dbl: true });
    smallHeap('bag_pile3',mb,55,130,H); }

  // Palermo's cassonetto (photos: munnizza/refs/manny-*.png): the AMIA/RAP side-loader, a big black plastic tub on four castors and a steel tube frame,
  // tapered to the bottom under a thick rim, red and white chevrons on the corners, the light-blue AMIA sticker, the "divieto di sosta" sticker and a few more,
  // grey with dust and drips. Lid: a flat black one hinged at the back (o.lid 'black', o.open in radians), or the chunky light-blue pair of flaps (o.lid 'blue'),
  // closed, or with o.open the front flap thrown over and hanging down the front and the back one standing up. o.burnt: a charred shell (o.col), no stickers.
  // Wall or kerb behind at -z; the front (+z) faces the street. Returns the footprint [x0, z0, x1, z1]; the rim is at CASS_TOP.
  const CASS_TOP = 1.28;
  const cassonetto = (mb, x, o = {}) => {
    const burnt = !!o.burnt, blue = o.lid === 'blue', open = o.open || 0, lite = o.lite || 0;   // [round 5] lite 1: the near model at about a third of the triangles (shape, front chevrons, the AMIA sticker, the lids); lite 2: the far one (shape and lids only)
    const body = C(burnt ? (o.col || '#2a2622') : '#2f3033'), rimC = body.clone().multiplyScalar(1.25), steel = C(burnt ? '#3a3632' : '#5b5e61'), dust = C(burnt ? '#57504a' : '#7d7a72');
    const Y0 = 0.3, Y1 = 1.18, YR = CASS_TOP, HW0 = 0.655, HW1 = 0.71, HD0 = 0.495, HD1 = 0.55, RW = 0.75, RD = 0.6;
    const hw = y => HW0 + (HW1 - HW0) * (y - Y0) / (Y1 - Y0), hd = y => HD0 + (HD1 - HD0) * (y - Y0) / (Y1 - Y0);
    // decals: quads a hair off the front (+z) and the side faces, following the taper. lay = the layer (0 on the plastic, 1 over another decal)
    const F = (col, x0, y0, x1, y1, kb = 1, kt = kb, lay = 0) => { const e = 0.008 + lay * 0.008; mb.face(col, [[x + x0, y0, hd(y0) + e, kb], [x + x1, y0, hd(y0) + e, kb], [x + x1, y1, hd(y1) + e, kt], [x + x0, y1, hd(y1) + e, kt]]); };
    const S = (s, col, z0, y0, z1, y1, kb = 1, kt = kb, lay = 0) => { const e = 0.008 + lay * 0.008; mb.face(col, [[x + s * (hw(y0) + e), y0, z0, kb], [x + s * (hw(y0) + e), y0, z1, kb], [x + s * (hw(y1) + e), y1, z1, kt], [x + s * (hw(y1) + e), y1, z0, kt]]); };
    const G = (cB, cT, q) => { for (const [i, c] of [[0, cB], [1, cB], [2, cT], [0, cB], [2, cT], [3, cT]]) mb.vert(q[i], c, 1); };   // quad, bottom colour to top colour
    const FG = (cB, cT, x0, y0, x1, y1) => G(cB, cT, [[x + x0, y0, hd(y0) + 0.016], [x + x1, y0, hd(y0) + 0.016], [x + x1, y1, hd(y1) + 0.016], [x + x0, y1, hd(y1) + 0.016]]);
    const SG = (s, cB, cT, z0, y0, z1, y1) => G(cB, cT, [[x + s * (hw(y0) + 0.016), y0, z0], [x + s * (hw(y0) + 0.016), y0, z1], [x + s * (hw(y1) + 0.016), y1, z1], [x + s * (hw(y1) + 0.016), y1, z0]]);
    // a box in a frame of its own (T maps [u, v, w] to model space): lids and flaps swung on their hinges
    const tbox = (T, u0, v0, w0, u1, v1, w1, col, kS = 0.8, kT = 1, kB = 0.62) => {
      const P = (u, v, w, k) => { const q = T(u, v, w); q.push(k); return q; };
      mb.ctr = T((u0 + u1) / 2, (v0 + v1) / 2, (w0 + w1) / 2);
      mb.face(col, [P(u0, v0, w1, kT), P(u1, v0, w1, kT), P(u1, v1, w1, kT), P(u0, v1, w1, kT)]); mb.face(col, [P(u0, v0, w0, kB), P(u1, v0, w0, kB), P(u1, v1, w0, kB), P(u0, v1, w0, kB)]);
      mb.face(col, [P(u0, v0, w0, kS), P(u1, v0, w0, kS), P(u1, v0, w1, kS), P(u0, v0, w1, kS)]); mb.face(col, [P(u0, v1, w0, kS), P(u1, v1, w0, kS), P(u1, v1, w1, kS), P(u0, v1, w1, kS)]);
      mb.face(col, [P(u0, v0, w0, kS), P(u0, v1, w0, kS), P(u0, v1, w1, kS), P(u0, v0, w1, kS)], 0.9); mb.face(col, [P(u1, v0, w0, kS), P(u1, v1, w0, kS), P(u1, v1, w1, kS), P(u1, v0, w1, kS)], 0.9);
      mb.ctr = null; };
    // hinge frame: u along x, v from the hinge line (at z = hz, on the rim) towards dir, w up; swung up by a
    const hinge = (hz, dir, a) => { const co = Math.cos(a), si = Math.sin(a); return (u, v, w) => [x + u, YR + v * si + w * co, hz + dir * (v * co - w * si)]; };

    // Each swivel uses a hexagonal tyre in profile and a tapered fork that
    // meets the tub. The old crossed cards stopped short of it by nine cm.
    const castors = small => {
      for (const s of [-1,1]) for (const t of [-1,1]) {
        const wx = x + s * .61, wz = t * .43 + (s * t > 0 ? .03 : -.02);
        if (!small) {
          mb.face(TYRE, [[wx,.01,wz-.055],[wx,.01,wz+.055],[wx,.11,wz+.11],
            [wx,.21,wz+.055],[wx,.21,wz-.055],[wx,.11,wz-.11]], 1.35);
        } else mb.face(TYRE, [[wx,.01,wz-.09],[wx,.01,wz+.09],[wx,.3,wz+.06],[wx,.3,wz-.06]]);
        G(TYRE, steel, [[wx-.05,.01,wz-.023],[wx+.05,.01,wz+.023],[wx+.04,.31,wz+.053],[wx-.04,.31,wz-.018]]);
      }
    };
    // City collection bins, Via Ragusa Moleti. Keep the castors, lid
    // overhang and worn reflectors at the same anchors below 2% screen height.
    if (o.distant) {
      mb.frust(Y0, [x - HW0, -HD0, x + HW0, HD0], Y1, [x - HW1, -HD1, x + HW1, HD1], body, .87, 1, false);
      mb.frust(Y1, [x - RW, -RD, x + RW, RD], YR + .05, [x - .765, -.61, x + .765, .625], rimC, .9, .71, false);
      F(C('#92acae'), -.4, 1, .05, 1.11);
      for (const s of [-1, 1]) {
        const cx = x + .59 * s;
        mb.face(C('#c5807d'), [[cx - .085, .62, hd(.62) + .012], [cx + .085, .62, hd(.62) + .012],
          [cx + .085, 1.12, hd(1.12) + .012], [cx - .085, 1.12, hd(1.12) + .012]]);
      }
      castors(true);
      return;
    }

    // tub, rim
    mb.frust(Y0, [x - HW0, -HD0, x + HW0, HD0], Y1, [x - HW1, -HD1, x + HW1, HD1], body, 0.62, 1, !lite);
    mb.box(x - RW, Y1, -RD, x + RW, YR, RD, rimC, 0.85, 1.05, !lite);
    if (open) mb.face(C('#0b0b0c'), [[x - RW + 0.06, YR + 0.004, -RD + 0.06], [x - RW + 0.06, YR + 0.004, RD - 0.06], [x + RW - 0.06, YR + 0.004, RD - 0.06], [x + RW - 0.06, YR + 0.004, -RD + 0.06]]);   // the mouth
    if (!lite) for (const u of [-0.47, -0.235, 0, 0.235, 0.47]) F(body, u - 0.022, Y0 + 0.05, u + 0.022, Y1 - 0.03, 1.25, 1.75);   // moulded ribs of the front
    // dust and drips
    const dustLo = dust.clone().multiplyScalar(0.8), bodyHi = body.clone().multiplyScalar(0.8), dripC = dust.clone().multiplyScalar(1.05);
    if (lite < 2) FG(dustLo, bodyHi, -hw(Y0), Y0, hw(Y0), Y0 + 0.30); if (!lite) for (const s of [-1, 1]) SG(s, dustLo, bodyHi, -HD0, Y0, HD0, Y0 + 0.3);
    if (!lite) for (const [u, w, len] of [[0.33, 0.035, 0.42], [-0.53, 0.022, 0.3]]) { FG(body, dripC, u - w, Y1 - len, u + w, Y1); mb.face(dripC, [[x + u - w, Y1, RD + 0.008, 1], [x + u + w, Y1, RD + 0.008, 1], [x + u + w * 0.6, YR - 0.01, RD + 0.008, 1.15], [x + u - w * 0.6, YR - 0.01, RD + 0.008, 1.15]]); }
    if (!lite) { SG(1, body, dripC, -0.32, Y1 - 0.5, -0.27, Y1); SG(-1, body, dripC, 0.05, Y1 - 0.35, 0.11, Y1); }
    if (!burnt && lite < 2) {
      // hazard chevrons on the corners: front (both), sides (at the front edge)
      const RED = C('#c9272b'), WHT = C('#ecebe6');
      const band = (P, y0) => {
        mb.face(WHT, [P(0, y0, .72), P(1, y0, .72), P(1, y0 + .5, .86), P(0, y0 + .5, .86)]);
        for (const y of [y0 + .02, y0 + .26]) mb.face(RED, [P(0, y, .85, 1), P(1, y + .11, .94, 1),
          P(1, y + .21, .94, 1), P(0, y + .10, .85, 1)]);
      };
      for (const s of [-1, 1]) {
        band((t, y, k, lay = 0) => [x + s * (hw(y) - 0.025 - t * 0.17), y, hd(y) + 0.008 + lay * 0.008, k], 0.62);
        if (!lite) band((t, y, k, lay = 0) => [x + s * (hw(y) + 0.008 + lay * 0.008), y, hd(y) - 0.03 - t * 0.14, k], 0.62);
      }
      // stickers (front): AMIA, divieto di sosta, the small ones, "alza il pedale"
      const hung = blue && open;   // the blue flap hangs over the top half of the front
      if (!hung) {
        F(C('#3db3dc'), -0.4, 1.0, 0.05, 1.11, 0.95, 1, 1); F(C('#f4f6f2'), -0.3, 1.03, -0.1, 1.08, 1, 1, 2); F(C('#1d4f9a'), -0.07, 1.0, 0.05, 1.11, 1, 1, 2); F(C('#e8c531'), -0.4, 1.0, -0.34, 1.11, 1, 1, 2);
        if (!lite) {
        F(C('#eeeeea'), -0.28, 0.7, -0.08, 0.95, 0.92, 1, 1);
        const oct = (col, r, lay) => { const P = []; for (let i = 0; i < 8; i++) { const a = TAU * (i + 0.5) / 8, yy = 0.855 + Math.sin(a) * r; P.push([x - 0.18 + Math.cos(a) * r, yy, hd(yy) + 0.008 + lay * 0.008]); } mb.face(col, P); };
        oct(C('#cf2a2c'), 0.082, 2); oct(C('#2456b8'), 0.06, 3);
        mb.face(C('#cf2a2c'), [[x - 0.235, 0.895, hd(0.9) + 0.04], [x - 0.22, 0.91, hd(0.9) + 0.04], [x - 0.125, 0.815, hd(0.81) + 0.04], [x - 0.14, 0.8, hd(0.81) + 0.04]].map(p => [p[0], p[1], p[2] - 0.004]));
        F(C('#3d3d40'), -0.26, 0.715, -0.1, 0.745, 1, 1, 2);
        F(C('#46a79c'), -0.5, 0.77, -0.34, 0.9, 0.9, 1, 1); F(C('#e3d95a'), -0.48, 0.86, -0.36, 0.885, 1, 1, 2);
        F(C('#5cbbe6'), -0.02, 0.76, 0.2, 0.87, 0.92, 1, 1); F(C('#d9472f'), 0.01, 0.795, 0.17, 0.835, 1, 1, 2);
        }
      }
      F(C('#2d6db3'), -0.36, 0.43, 0.02, 0.52, 0.85, 1, 2); F(C('#e9ecee'), -0.33, 0.455, -0.12, 0.495, 1, 1, 3);
    }
    // Raised stiffeners on the pressed panels. Leave room for the labels.
    if (lite === 1 && !burnt) {
      for (const y of [.56, .93]) F(body, -.47, y, .47, y + .023, .63, 2.6, 2);
      for (const s of [-1, 1]) for (const y of [.56, .93]) S(s, body, -.48, y, .48, y + .023, .63, 2.6);
    }
    // Folded front rail and a pedal with two links to the chassis.
    mb.face(steel, [[x-.68,.244,.51,.55],[x+.68,.244,.51,.55],[x+.68,.31,.49,1],[x-.68,.31,.49,1]]);
    mb.face(steel, [[x+.12,.09,.64],[x+.62,.09,.64],[x+.62,.13,.64],[x+.12,.13,.64]]);
    mb.face(steel, [[x+.12,.13,.64],[x+.62,.13,.64],[x+.62,.13,.59],[x+.12,.13,.59]]);
    for (const u of [.14,.6]) mb.face(steel, [[x+u-.018,.13,.62],[x+u+.018,.13,.62],
      [x+u+.018,.29,.49,.64],[x+u-.018,.29,.49,.64]]);
    castors(lite === 2);

    // lids
    if (blue) {
      const BL = C(burnt ? '#23272a' : '#2f9fd2'), BLd = C(burnt ? '#15181a' : '#1c6f9c'), L = 0.585, th = 0.075;
      const flap = (T, patt) => { tbox(T, -RW - 0.01, 0, 0, RW + 0.01, L, th, BL, 0.82, 1, 0.7);
        if (!patt || lite > 1) return; const P = (u, v, k) => { const q = T(u, v, -0.008); q.push(k); return q; }, P2 = (u, v, k) => { const q = T(u, v, -0.02); q.push(k); return q; };
        mb.face(BLd, [P(-RW + 0.06, 0.07, 0.75), P(RW - 0.06, 0.07, 0.75), P(RW - 0.06, L - 0.06, 1), P(-RW + 0.06, L - 0.06, 1)]);   // the hollow underside, its webs
        if (lite < 2) for (let i = 0, nW = lite ? 4 : 6; i < nW; i++) { const u = -RW + 0.06 + (i + 0.5) * (2 * RW - 0.12) / nW; mb.face(BL, [P2(u - 0.022, 0.07, 0.85), P2(u + 0.022, 0.07, 0.85), P2(u + 0.022, L - 0.06, 1.05), P2(u - 0.022, L - 0.06, 1.05)]); }
        for (const f of lite ? [0.36, 0.68] : [0.5]) mb.face(BL, [P2(-RW + 0.06, L * f - 0.02, 0.9), P2(RW - 0.06, L * f - 0.02, 0.9), P2(RW - 0.06, L * f + 0.02, 0.9), P2(-RW + 0.06, L * f + 0.02, 0.9)]);   // (the grille: ribs and bars in the lighter blue on the darker hollow, vertex colours only)
        if (!burnt && !lite) mb.face(C('#3b5868'), [P2(-RW + 0.2, 0.012, 0.9), P2(RW - 0.5, 0.012, 0.8), P2(RW - 0.62, 0.075, 0.7), P2(-RW + 0.32, 0.09, 0.8)].map(q => { q[1] += 0; return q; }));   // grime where hands and bags rub
      };
      if (open) { flap(hinge(RD + 0.075, -1, 4.57), true); flap(hinge(-RD + 0.03, 1, 1.63), true); }
      else { flap(hinge(RD, -1, 0), false); flap(hinge(-RD, 1, 0), false);
        if (!lite) for (const dz of [-0.3, 0.3]) mb.box(x - RW + 0.12, YR + th, dz - 0.2, x + RW - 0.12, YR + th + 0.02, dz + 0.2, BL, 0.9, 1.12, false); }
    } else {
      const lidC = burnt ? C('#1c1a18') : C('#242528'), T = hinge(-RD - 0.01, 1, open);
      tbox(T, -RW - 0.015, 0, 0, RW + 0.015, 2 * RD + 0.035, 0.05, lidC, 0.9, 1.25, 0.6);
      if (lite < 2) { const q = (u, v, k) => { const p = T(u, v, 0.058); p.push(k); return p; }; mb.face(dust, [q(-0.55, 0.15, 0.3), q(0.35, 0.12, 0.36), q(0.5, 0.95, 0.6), q(-0.45, 1.05, 0.42)]);
        if (open && !lite) { const u = (a, v, k) => { const p = T(a, v, -0.008); p.push(k); return p; }; mb.face(lidC, [u(-RW + 0.08, 0.08, 0.5), u(RW - 0.08, 0.08, 0.5), u(RW - 0.08, 2 * RD - 0.06, 1.5), u(-RW + 0.08, 2 * RD - 0.06, 1.5)]); mb.face(dust, [u(-0.3, 0.5, 0.35), u(0.45, 0.42, 0.3), u(0.5, 1.0, 0.55), u(-0.2, 1.08, 0.5)].map(q => { q[2] += 0.004; return q; })); } }   // the underside when it stands open   // dust on the lid
    }
    return [x - RW, -RD, x + RW, RD];
  };

  { const mb = new MB(); cassonetto(mb, 0, { lid: 'black', lite: 1 });   // the plain cassonetto: black, flat lid shut
    def('bin_big', mb, { dbl: true });
    const distant = new MB(); cassonetto(distant, 0, { distant: true });
    // Reuse the projected post path so an overturned bin owns one physics
    // slot. Its furthest two levels share a mesh across the entire view.
    const bin = MODELS.bin_big, far = distant.geo();
    bin.streetLevels = [bin.geo, bin.geo, bin.geo, bin.geo, far, far];
    // Keep the tied ends apart. The previous horizontal sack put
    // both knots inside the other bag from a driver's viewing angle.
    const bg = new MB();
    bag(bg, -.045, 0, 0, .3, '#1b1b1e', .32, 3.5, 11);
    bag(bg, .45, 0, .12, .25, '#e8e8e2', .52, 1.05, 12);
    def('bags', bg, { dbl: true });
  }
  const bo = new MB();   // overflowing cassonetto: the blue flaps thrown open, bags on and in it, more spilling in front
  const fb = cassonetto(bo, 0, { lid: 'blue', open: 1, lite: 1 });   // [round 5] 1348 to about 400: the bin without its small print, four sacks on it and four in front
  const Hb = new Heap(); Hb.block(fb[0], fb[1], fb[2], fb[3], CASS_TOP - 0.07);
  // [round 5, the owner: fuller] 17 four sided sacks (26 triangles each) in the colours of the old heap: seven heaped above the rim, ten spread in front, then the box and the scraps; about 600 triangles
  const BINP = [['#e8e8e2', 5], ['#f1efe8', 3], ['#9fd09c', 3], ['#d9892a', 2], ['#a9c9e0', 3], ['#e3a9bf', 2], ['#e9d36a', 2], ['#3f7fb5', 1], ['#1b1b1e', 3]];
  bagN = 4;
  mound(bo, 7, 0, 0.05, 0.6, 0.45, 0.6, CASS_TOP - 0.07, 71, BINP, 0.2, 0.3, Hb);
  mound(bo, 10, 0.1, 1.2, 1.15, 0.5, 0.5, 0, 77, BINP, 0.19, 0.3, Hb);
  bagN = 5;
  box(bo, -0.85, 0, 1.0, 0.25, 0.32, 0.2, 0.3, 0);
  scraps(bo, 5, 0, 1.05, 1.2, 0.7, 77);
  def('bin_over', bo, { dbl: true });
  { // the far version (beyond LOD_D, src/props/props.js instantiate): the same cassonetto and heap with four-sided sacks and fewer of them
    bagN = 4;
    const bf = new MB(), fb2 = cassonetto(bf, 0, { lid: 'blue', open: 1, lite: 2 }), Hf = new Heap(); Hf.block(fb2[0], fb2[1], fb2[2], fb2[3], CASS_TOP - 0.07);   // [round 5] about 150
    mound(bf, 3, 0, 0.0, 0.6, 0.4, 0.35, CASS_TOP - 0.07, 71, BAGP, 0.24, 0.34, Hf);
    mound(bf, 2, 0.1, 1.2, 1.1, 0.5, 0.5, 0, 77, BAGP, 0.24, 0.38, Hf);
    bagN = 5; MODELS.bin_over.lo = bf.geo();
    const b2 = new MB(); b2.frust(0.3, [-0.65, -0.5, 0.65, 0.5], 1.28, [-0.7, -0.55, 0.7, 0.55], C('#2f3033'), 0.7, 1, false); b2.box(-0.75, 1.28, -0.66, 0.75, 1.85, -0.56, C('#2f9fd2'), 0.8, 1, false);
    b2.box(-0.4, 1.2, -0.3, 0.3, 1.75, 0.3, C('#e8e8e2'), 0.8, 1, false); b2.box(-0.3, 0, 0.7, 0.4, 0.5, 1.4, C('#dcdad2'), 0.8, 1, false);   // about 40 triangles: the tub, the standing flap, a heap on it and one in front
    MODELS.bin_over.lo2 = b2.geo(); MODELS.bin_over.d1 = 50; MODELS.bin_over.d2 = 120;
  }

  // Give the recognisable items the same footprint at all distances.
  // Trade the hidden undersides for the fridge seal and recessed pulls.
  function bulkyItem(m, extra, level) {
    if (extra === 'mattress') {
      m.frust(0,[2.6,.55,3.5,.75],1.7,[2.6,.08,3.5,.28],C('#d8d0bb'),.85,1,false);
    } else if (extra === 'fridge') {
      m.box(2.6,0,.3,3.25,1.7,.95,C('#e4e3dc'),.8,1,false);
      if (level===2) return;
      const wood=C('#6d4c30');
      m.box(-3,0,1.3,-2.6,.47,1.7,wood,.9,1,false);
      m.box(-3,.47,1.3,-2.6,.95,1.36,wood,.9,1,false);
      function trim(x,y,w,h) {
        m.face(C('#514940'),[[x,y,.957],[x+w,y,.957],[x+w,y+h,.957],[x,y+h,.957]]);
      }
      trim(2.6,1.105,.65,.025);
      if (!level) { trim(3.13,.81,.047,.235); trim(3.13,1.19,.047,.235); }
    } else if (extra === 'sofa' && level!==2) {
      const char=C('#26221e');
      m.box(2.4,0,.3,3.9,.45,1.2,char,.7,1,false);
      m.box(2.4,.45,.3,3.9,.95,.5,char,.8,1,false);
      if (!level) {
        const seam=C('#0d0c0a');
        m.face(seam,[[2.4,.28,1.207],[3.9,.28,1.207],[3.9,.31,1.207],[2.4,.31,1.207]]);
        m.face(seam,[[3.13,.456,.5],[3.16,.456,.5],[3.16,.456,1.2],[3.13,.456,1.2]]);
      }
    }
  }

  // Signature mega-piles: wall at z=0, out +z. Two bins swallowed by a mound taller than they are, spilling
  // across the pavement, with crates, boxes and bulky junk dumped alongside. The burnt ones are black and scorched.
  const megaPile = (name, seed, burnt, extra, lvl = 0) => {   // lvl 1: the far version (about 300 triangles: lite 2 bins, four sided sacks, no small print)
    if (lvl) bagN = 4;
    const mb = new MB(), pal = burnt ? BURNP : BAGP, H = new Heap();
    if (lvl) mb.pieces=[];
    const binCols = ['#2a2622', '#1f1c19'];   // (burnt shells; unburnt they are the black AMIA bins, one with the blue flaps, one with the black lid)
    [-1.05, 0.5].forEach((x, k) => { const mbB = new MB(); cassonetto(mbB, 0, { lid: k ? 'black' : 'blue', open: k ? 1.3 : 1, burnt, col: binCols[k], lite: lvl ? 2 : 1 });   // the bins (built at the origin, moved back to the wall)
      for (let i = 0; i < mbB.p.length; i += 3) { mb.p.push(mbB.p[i] + x, mbB.p[i + 1], mbB.p[i + 2] + 0.8); } mb.c.push(...mbB.c); H.block(x - 0.75, 0.2, x + 0.75, 1.4, CASS_TOP - 0.07); });
    // [round 5] 3300 to 3500 triangles down to about 900: lite bins, 17 chunky sacks (54 before), fewer boxes
    mound(mb, lvl ? 3 : 5, -0.25, 0.8, 1.7, 0.6, 0.75, CASS_TOP - 0.07, seed, pal, 0.3, 0.46, H);       // on the bins
    mound(mb, lvl ? 5 : 9, 0.1, 1.9, 2.4, 1.0, 0.9, 0, seed + 50, pal, 0.3, 0.46, H);         // sprawl in front
    if (!lvl) mound(mb, 3, 0, 2.8, 2.8, 0.6, 0.2, 0, seed + 99, pal, 0.26, 0.34, H);          // spill fringe
    const yOn = (x, z) => burnt ? 0 : onHeap(H, x, z, 0.3);
    if (!burnt && !lvl) { box(mb, 2.0, 0, 0.8, 0.38, 0.5, 0.3, 0.1, 0); box(mb, -2.1, 0, 1.2, 0.3, 0.36, 0.3, -0.3, 2);
      crate(mb, -1.9, 0, 2.0, 0.2, '#4f8a4a'); }
    else if (burnt) { mb.box(1.7, 0, 0.5, 2.4, 0.4, 1.1, C('#3a342c'), 0.75, 1, false); if (!lvl) mb.box(-2.4, 0, 0.9, -1.8, 0.3, 1.5, C('#2c2822'), 0.75, 1, false); }
    mb.face(C(burnt ? '#3a342c' : '#a98558'), [[-1.6, 0.012, 2.4], [-0.6, 0.012, 2.6], [-0.5, 0.012, 3.2], [-1.7, 0.012, 3.0]], 1);
    if (!burnt && !lvl) scraps(mb, 6, 0, 1.9, 3.0, 1.4, seed);
    if (!lvl) bottlesOn(mb, 3, 0, 2.4, 2.0, seed);
    bulkyItem(mb, extra, lvl);
    if (burnt) { // scorch mark on the ground and a few glowing embers
      const P = []; for (let i = 0; i < 10; i++) { const a = i * TAU / 10, rr = 2.4 + hash3(seed, i, 3) * 1.0; P.push([Math.cos(a) * rr * 1.15 - 0.1, 0.013, 1.5 + Math.sin(a) * rr * 0.7]); }
      mb.face(C('#0c0b0a'), P.slice().reverse(), 1);
      if (!lvl) for (const [x, y, z] of [[0.3, 0.3, 1.9], [-0.6, 0.5, 1.4], [0.9, 0.2, 2.3]]) mb.lump(x, y, z, 0.1, 0.06, 0.1, C('#b5421c'), 0, 0.1, 0.9, seed);
    }
    if (lvl) { bagN = 5; MODELS[name].lo = mb.geo(); megaFar(name, burnt, extra, mb.pieces); } else def(name, mb, { dbl: true });
  };
  // Keep the raised lids and the recognisable bulky item when the
  // pile is only a few pixels across. Reuse the middle tier's sack sites.
  function megaFar(name,burnt,extra,pieces) {
    const m=new MB(), tub=C(burnt?'#282421':'#292b2d');
    for (const x of [-1.05,.5]) {
      m.box(x-.7,.3,.2,x+.7,1.28,1.4,tub,.7,1,false);
      const lid=x<0 && !burnt?C('#2f9fd2'):tub;
      const h=x<0?1.84:2.47;
      m.face(lid,[[x-.75,1.28,.2],[x+.75,1.28,.2],[x+.75,h,.46],[x-.75,h,.46]]);
    }
    for(const piece of pieces) distantPiece(m,piece);
    bulkyItem(m, extra, 2);
    if(burnt){
      m.face(C('#0c0b0a'),[[-3.5,.013,1],[-1.5,.013,-.5],[2,.013,-.5],
        [3.4,.013,1.5],[1.5,.013,3.6],[-2.4,.013,3]]);
      if(extra==='sofa'){
        m.face(tub,[[2.4,0,1.2],[3.9,0,1.2],[3.9,.45,1.2],[2.4,.45,1.2]]);
        m.face(tub,[[2.4,.45,1.2],[3.9,.45,1.2],[3.9,.45,.3],[2.4,.45,.3]]);
        m.face(tub,[[2.4,.45,.3],[3.9,.45,.3],[3.9,.95,.3],[2.4,.95,.3]]);
      }
    }
    MODELS[name].lo2=m.geo();
  }
  megaPile('mega0', 211, false, ''); megaPile('mega1', 233, false, 'mattress'); megaPile('mega2', 257, false, 'fridge');
  megaPile('mega_burnt0', 281, true, 'sofa'); megaPile('mega_burnt1', 303, true, '');
  megaPile('mega0', 211, false, '', 1); megaPile('mega1', 233, false, 'mattress', 1); megaPile('mega2', 257, false, 'fridge', 1);
  megaPile('mega_burnt0', 281, true, 'sofa', 1); megaPile('mega_burnt1', 303, true, '', 1);
  for (const n of ['mega0', 'mega1', 'mega2', 'mega_burnt0', 'mega_burnt1']) { MODELS[n].d1 = 70; MODELS[n].d2 = 160; }   // a big heap: its levels change late

  const cb = new MB();   // cardboard from the shops: boxes with the flaps open, one folded flat, a sheet leaning on the wall
  box(cb, -0.15, 0, -0.05, 0.3, 0.42, 0.26, 0.05, 0); box(cb, -0.12, 0.42, -0.04, 0.22, 0.3, 0.18, -0.2, 1); box(cb, 0.48, 0, 0.0, 0.24, 0.3, 0.22, 0.3, 2);
  cb.face(BOARD[1], [[-0.5, 0.01, 0.4], [0.5, 0.01, 0.5], [0.5, 0.01, 0.95], [-0.45, 0.01, 0.8]], 1); cb.face(BOARD[0], [[0.55, 0.01, 0.15], [1.1, 0.01, 0.3], [1.0, 0.01, 0.7], [0.5, 0.01, 0.55]], 0.9);
  cb.face(BOARD[0], [[-0.6, 0.02, -0.3], [-0.6, 1.0, -0.2], [-0.5, 1.0, 0.0], [-0.5, 0.02, -0.1]], 0.9);
  def('cardboard', cb, { dbl: true });

  const mt = new MB();    // mattress leaning on a wall (wall at z=0, out +z)
  mt.frust(0, [-0.45, 0.5, 0.45, 0.7], 1.9, [-0.45, 0.05, 0.45, 0.25], C('#d8d0bb'), 0.85, 1);
  // Exposed piping follows the recline of the front panel.
  const welt = C('#91876d');
  function seam(x,y,w,h,col) {
    const v=(a,b)=>[a,b,.706-b*(.45/1.9)];
    mt.face(col,[v(x,y),v(x+w,y),v(x+w,y+h),v(x,y+h)]);
  }
  for(const x of [-.444,.422]) seam(x,.018,.022,1.864,welt);
  for(const y of [.018,1.86]) seam(-.422,y,.844,.022,welt);
  for(const y of [.54,1.28]) for(const x of [-.32,.19]) {
    seam(x,y,.13,.046,welt);
    seam(x+.018,y+.01,.094,.026,C('#bdb69e'));
  }
  def('dump_mattress', mt);

  const fr = new MB(), enamel=C('#e4e3dc'), seal=C('#514940');
  fr.box(-.32,0,-.32,.32,1.63,.26,C('#c3beb3'),.63,1,false);
  fr.box(-.316,.068,.26,.316,1.636,.278,seal,.67,1,false);
  for(const [lo,hi,y] of [[.08,1.103,.73],[1.12,1.65,1.18]]) {
    fr.frust(lo,[-.314,.278,.314,.342],hi,[-.314,.278,.314,.332],enamel,.84,1,false);
    fr.box(.202,y,.33,.245,y+.235,.38,C('#666764'),.6,1);
  }
  for(let i=0;i<3;i++) {
    const y=.012+.018*i;
    fr.face(seal,[[-.26,y,.262],[.26,y,.262],[.26,y+.01,.262],[-.26,y+.01,.262]]);
  }
  def('dump_fridge', fr);

  const chr = new MB(), wd = C('#704632');
  chr.frust(.414,[-.205,-.21,.205,.21],.466,[-.22,-.22,.22,.22],C('#90643c'),.68,1,false);
  for(const x of [-.19,.19]){
    for(const z of [-.19,.19]) chr.frust(0,[x-.014,z-.014,x+.014,z+.014],.414,[x-.022,z-.022,x+.022,z+.022],wd,.65,1,false);
    chr.frust(.466,[x-.022,-.182,x+.022,-.14],.95,[x-.02,-.22,x+.02,-.18],wd,.81,1,false);
  }
  for(const y of [.65,.84]){
    const z=-.16-.08*(y-.466);
    chr.frust(y,[-.17,z-.013,.17,z+.013],y+.094,[-.17,z-.021,.17,z+.005],wd,.72,1);
  }
  def('dump_chair', chr);

  const sf = new MB(), fab = C('#853f39'), worn=C('#985046');
  sf.box(-.86,0,-.38,.86,.28,.39,C('#592728'),.54,.95,false);
  sf.frust(.28,[-.89,-.39,.89,-.20],.83,[-.86,-.4,.86,-.29],fab,.55,.94,false);
  for(const k of [-1,1]){
    const x=k*.338, arm=k*.775;
    sf.frust(.28,[x-.331,-.17,x+.331,.45],k<0?.424:.458,
      [x-.302,-.16,x+.302,.416],k<0?worn:fab,.68,1,false);
    sf.frust(.37,[x-.332,-.26,x+.332,-.082],k<0?.9:.865,
      [x-.315,-.365,x+.315,-.19],k<0?fab:worn,.55,1,false);
    sf.frust(.21,[arm-.125,-.36,arm+.125,.415],.63,
      [arm-.119,-.34,arm+.119,.44],fab,.58,1,false);
    sf.frust(.63,[arm-.119,-.34,arm+.119,.44],.7,
      [arm-.073,-.31,arm+.073,.401],worn,.8,1,false);
  }
  def('dump_sofa', sf);
  // Stripped scooter lying on its right side. The high edge is the
  // saddle, the low edge the footboard. Keep the fork visibly empty.
  function strippedScooter(close) {
    const w = new MB(), paint = C('#a43b30'), alloy = C('#9a9383');
    w.prism(-.62,.14,.08,.205,.184,.184,close?12:5,TYRE);
    w.frust(0,[-.67,-.23,-.15,.095],close ? .22 : .31,[-.73,-.24,-.065,.105],paint,.52,1,false);
    if (close) w.frust(.22,[-.73,-.24,-.065,.105],.33,[-.59,-.19,-.135,.04],paint,1,1.28,false);
    w.frust(.04,[-.65,-.344,-.09,-.22],.31,[-.61,-.32,-.055,-.20],BLACKMET,.68,1.5,false);
    w.frust(.024,[-.18,.095,.34,.2],.205,[-.16,.105,.315,.19],BLACKMET,.7,1.5,false);
    w.frust(0,[.215,-.215,.33,.17],.28,[.27,-.23,.335,.19],paint,.7,1.2,false);
    if (close) {
      w.prism(-.62,.14,.204,.218,.112,.099,9,alloy);
      w.prism(-.62,.14,.218,.23,.065,.056,7,BLACKMET);
      w.frust(.22,[-.64,.095,-.225,.155],.268,[-.61,.091,-.235,.137],alloy,.58,1,false);
      w.box(-.74,.095,-.216,-.711,.235,-.105,C('#e17829'));
      w.box(-.12,.205,.113,.28,.212,.126,alloy,1,1,false);
      w.frust(.1,[.29,-.32,.365,-.14],.155,[.33,-.32,.387,-.15],BLACKMET,.9,1,false);
      w.prism(.35,-.3,0,.315,.032,.029,6,BLACKMET);
      w.prism(.35,-.3,.315,.395,.041,.041,6,TYRE);
      w.box(.32,.114,.125,.573,.146,.163,alloy);
      w.box(.54,.109,.111,.59,.165,.169,BLACKMET);
    }
    return w;
  }
  def('dump_wreck', strippedScooter(true), { dbl: true });
  MODELS.dump_wreck.lo = strippedScooter(false).geo();
  MODELS.dump_wreck.d1 = 45;

  // litter clusters: papers, bottles, cans, butts. Flat quads and tiny boxes only.
  const quad = (mb, x, z, w, d, rot, col) => { const c = Math.cos(rot), s = Math.sin(rot); const P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + a * c - b * s, 0.015, z + a * s + b * c]); mb.face(col, P, 1); };
  const litter = (name, n, kinds) => {
    const mb = new MB();
    for (let i = 0; i < n; i++) {
      const x = (hash3(i, name.length, 5) - 0.5) * 1.6, z = (hash3(i, name.length, 6) - 0.5) * 0.9, rot = hash3(i, name.length, 7) * TAU, k = kinds[i % kinds.length];
      if (k === 'paper' || k === 'leaf') mb.swatch(k);
      if (k === 'paper') quad(mb, x, z, 0.1 + hash3(i, 1, 9) * 0.1, 0.07, rot, C(['#e6e3d8', '#cfd6dc', '#d9c9a0'][i % 3]));
      else if (k === 'bottle') mb.box(x - 0.1, 0.0, z - 0.03, x + 0.1, 0.06, z + 0.03, C(['#9ec4d4', '#3f7a5a', '#d8d8d0'][i % 3]), 0.8, 1, false);
      else if (k === 'can') mb.box(x - 0.04, 0.0, z - 0.04, x + 0.04, 0.12, z + 0.04, C(['#b8b8b2', '#b3262a', '#2f5f93'][i % 3]), 0.8, 1, false);
      else if (k === 'butt') quad(mb, x, z, 0.022, 0.008, rot, C('#e9e5d8'));
      else if (k === 'leaf') quad(mb, x, z, 0.14, 0.1, rot, C(['#5f8a3a', '#7aa04a', '#4c7a34'][i % 3]));
      else if (k === 'crate') mb.box(x - 0.25, 0, z - 0.17, x + 0.25, 0.2, z + 0.17, C(['#b79a63', '#4f8a4a', '#c0472f'][i % 3]), 0.7, 1);
      else if (k === 'peel') mb.lump(x, 0.04, z, 0.1, 0.05, 0.08, C(['#d98a2a', '#e0c13a', '#8a3a2a'][i % 3]), 0, 0.2, 0.8, i);
    }
    def(name, mb, { dbl: true });
  };
  litter('litter0', 7, ['paper', 'bottle', 'paper', 'can', 'paper', 'butt', 'paper']);
  litter('litter1', 7, ['paper', 'paper', 'can', 'butt', 'paper', 'bottle', 'paper']);
  litter('litter_cafe', 12, ['butt', 'butt', 'paper', 'butt', 'can', 'butt', 'paper', 'butt', 'butt', 'bottle', 'butt', 'paper']);
  litter('mwaste0', 14, ['leaf', 'leaf', 'crate', 'paper', 'leaf', 'peel', 'leaf', 'crate', 'leaf', 'paper', 'peel', 'leaf', 'leaf', 'paper']);
  litter('mwaste1', 12, ['crate', 'leaf', 'leaf', 'peel', 'paper', 'leaf', 'crate', 'peel', 'leaf', 'leaf', 'paper', 'leaf']);
  const mc = new MB();   // stacked market crates
  mc.box(-0.3, 0, -0.2, 0.3, 0.28, 0.2, C('#b79a63'), 0.7, 1); mc.box(-0.3, 0.28, -0.2, 0.3, 0.56, 0.2, C('#4f8a4a'), 0.8, 1); mc.box(-0.25, 0.56, -0.18, 0.3, 0.84, 0.2, C('#b79a63'), 0.85, 1);
  mc.box(0.4, 0, -0.2, 0.9, 0.26, 0.2, C('#c0472f'), 0.7, 1);
  def('mcrates', mc);
}

// ------------------------------------------------------------------ materials / instancing
// The billboards' material: one atlas of the thirteen adverts (src/props/adverts.js, 512 x 3328: one column, 9.1 MB with its mipmaps, 0.7 MB a poster), painted once and freed after upload like the other painted
// textures. The instance colour's red channel is the advert (posterCol); uv says the part (poster 0..1, frame -1, lamp lens -2). At night (NIGHT.win, daynight.js) the lamps
// glow and the poster takes a soft light, stronger at the top under them. No extra draw: one InstancedMesh per props cell, as before.
// A big picture only some streets use (the adverts, the supermarkets' signs) leaves the GPU a minute after the last mesh that shows it was dropped, and is painted again,
// in slices, before the next one is made. The minute: a U-turn or a street with a gap in it does not paint it twice.
const LEND_MS = +(/[?&]lend=(\d+)/.exec(globalThis.location?.search || '')?.[1] ?? 60000);   // (?lend=ms: for tools/tests/texture-memory.mjs)
function lend(sleep) {
  let users = 0, timer = 0;
  const rest = () => { clearTimeout(timer); timer = users ? 0 : setTimeout(sleep, LEND_MS); };
  return { rest, use(o) {   // o: the mesh or the geometry whose 'dispose' ends the use
    users++; rest();
    o.addEventListener('dispose', function done() { o.removeEventListener('dispose', done); users--; rest(); });
  } };
}
const posterCol = k => new THREE.Color((k + 0.5) / 16, 0, 0);
function posterMaterial() {
  // Warm the shader with a tiny placeholder. Publish only a complete sheet,
  // including if two tile jobs interleave or the first one is cancelled.
  const stub = document.createElement('canvas'); stub.width = stub.height = 1;
  const map = new THREE.CanvasTexture(stub); map.name = 'adverts'; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  let g, next = 0, waiting = false;
  const loan = lend(() => { if (next === POSTERS) { retireCanvas(map); next = 0; } });
  function step() {
    if (!g) {
      const cv = document.createElement('canvas');
      cv.width = POSTER_COLS * CELL_W; cv.height = POSTER_ROWS * CELL_H;
      g = cv.getContext('2d');
    }
    paintPoster(g, next, next % POSTER_COLS * CELL_W, Math.floor(next / POSTER_COLS) * CELL_H, CELL_W, CELL_H);
    if (++next === POSTERS) {
      swapPicture(map, g.canvas); g = null;
      freeCanvas(map, paintAtlas);
      loan.rest();
    }
  }
  // A late web font must not block road generation. Keep its callback
  // bounded too, even if no more tiles request this material.
  function resume() {
    waiting = false;
    const end = performance.now() + 1;
    while (next < POSTERS) {
      step();
      if (performance.now() >= end) break;
    }
    if (next < POSTERS) requestAnimationFrame(resume);
  }
  function* need(budget) {
    if (waiting || next === POSTERS) return;
    if (!next) {
      const probe = stub.getContext('2d');
      probe.font = '40px monospace'; const a = probe.measureText('MWMWiiii').width;
      probe.font = '40px Impact, monospace';
      const font = '700 40px "Barlow Condensed"';
      if (probe.measureText('MWMWiiii').width === a && document.fonts?.load && !document.fonts.check(font)) {
        waiting = true;
        Promise.race([document.fonts.load(font), new Promise(r => setTimeout(r, 4000))]).then(resume, resume);
        return;
      }
    }
    while (next < POSTERS) {
      step();
      if (budget.over()) yield;
    }
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.75, metalness: 0.0 });
  m.userData.need = need; m.userData.use = loan.use;
  m.onBeforeCompile = sh => {
    sh.uniforms.uWin = NIGHT.win;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vPart;')
      .replace('#include <color_vertex>', `vColor = vec4( 1.0 );
#ifdef USE_COLOR
vColor.rgb *= color;
#endif`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
{ float k = floor( instanceColor.r * 16.0 ); vec2 cell = vec2( mod( k, ${POSTER_COLS}.0 ), floor( k / ${POSTER_COLS}.0 ) );
  vPart = uv.x < -1.5 ? -2.0 : uv.x < -0.5 ? -1.0 : uv.y;
  vMapUv = uv.x < -0.5 ? vec2( -1.0 ) : vec2( ( cell.x + 0.002 + uv.x * 0.996 ) / ${POSTER_COLS}.0, 1.0 - ( cell.y + 0.004 + ( 1.0 - uv.y ) * 0.992 ) / ${POSTER_ROWS}.0 ); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWin;\nvarying float vPart;')
      .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D( map, max( vMapUv, 0.0 ) );
if ( vPart >= 0.0 ) diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float nk = smoothstep( 0.0, 0.08, uWin );
  if ( vPart < -1.5 ) totalEmissiveRadiance += vec3( 1.0, 0.86, 0.62 ) * 2.5 * nk;
  else if ( vPart >= 0.0 ) totalEmissiveRadiance += diffuseColor.rgb * ( 0.25 + 0.35 * vPart ) * nk; }`);
  };
  m.customProgramCacheKey = () => 'billboard-poster';
  return finishPoster(m);
}
// The supermarkets' material (generate, 2b): the atlas of the sixteen parody signs (src/props/supermarkets.js, 1024 x 1152, 6 MiB with its mipmaps), made with the first tile that
// has a store and freed after upload like the posters. uv inside 0..1 reads the atlas; uv.x -1 is a part in its vertex colour that glows warm by uv.y at night (the shop
// windows), uv.x -2 one that glows in its own colour by uv.y (the bands, the sign boxes). The sign faces glow as a backlit sign does.
let SIGN_MAT = null, signLoan = null, signsGone = false;
function* signsAgain(budget) {   // before a mesh that shows them is made
  if (!signsGone) return;
  const cv = document.createElement('canvas'); cv.width = SIGN_COLS * SIGN_W; cv.height = (SIGN_ROWS+1) * SIGN_H;
  for (const _ of storefrontSteps(cv.getContext('2d'))) if (budget.over()) yield;
  if (!signsGone) return;   // (another tile's build was quicker)
  swapPicture(SIGN_MAT.map, cv); freeCanvas(SIGN_MAT.map, paintSigns); signsGone = false;
}
function signMat() {
  if (SIGN_MAT) return SIGN_MAT;
  const cv = document.createElement('canvas'); cv.width = SIGN_COLS * SIGN_W; cv.height = (SIGN_ROWS+1) * SIGN_H;
  const map = new THREE.CanvasTexture(cv); map.name = 'supermarkets'; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  paintSigns(cv.getContext('2d')); map.needsUpdate = true; freeCanvas(map, paintSigns);   // (the fonts are the page's own by the time a tile builds)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.6, metalness: 0.0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uWin = NIGHT.win;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWin;')
      .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D( map, max( vMapUv, 0.0 ) );
if ( vMapUv.x >= 0.0 ) diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float nk = smoothstep( 0.0, 0.08, uWin );
  if ( vMapUv.x >= 0.0 ) {
    vec3 glow = vMapUv.y < 1.0 / ${SIGN_ROWS+1}.0 ? vec3(1.48, 1.14, 0.79) : vec3(0.55);
    totalEmissiveRadiance += diffuseColor.rgb * glow * nk;
  }
  else if ( vMapUv.x > -1.5 ) totalEmissiveRadiance += vec3( 1.0, 0.82, 0.58 ) * vMapUv.y * nk;
  else totalEmissiveRadiance += diffuseColor.rgb * vMapUv.y * nk; }`);
  };
  m.customProgramCacheKey = () => 'supermarket-sign';
  signLoan = lend(() => { if (!signsGone) { retireCanvas(map); signsGone = true; } });
  return SIGN_MAT = m;
}
// Grass never collides or rotates independently. Store position, size, tint and
// atlas index directly, without composing a matrix for every blade.
export function scrubBatch(e){
  const n=e.m.length/5, plant=new Float32Array(n*4), tint=new Uint8Array(n*4);
  const g=new THREE.InstancedBufferGeometry(), quad=MODELS.spr.geo;
  // The tile owns these buffers, including the four corners. Disposing
  // a streamed-out cell must never invalidate a neighbour's VAO.
  for(const [name,a] of Object.entries(quad.attributes))g.setAttribute(name,a.clone());
  g.setIndex(quad.index.clone());
  g.instanceCount=n;
  const box=g.boundingBox=new THREE.Box3(), a=box.min,b=box.max;
  for(let i=0,j=0,k=0;i<n;i++,j+=5,k+=4){
    const x=plant[k]=e.m[j],y=plant[k+1]=e.m[j+1],z=plant[k+2]=e.m[j+2];
    // From above, the card can lean away from its root. The half-width
    // and full height together bound any camera-facing orientation.
    const h=plant[k+3]=e.m[j+4],r=h*1.12;
    // Linear highlights on dry grass reach 2.875. Leave headroom while
    // representing neutral white exactly. Alpha is the integer cell id.
    tint[k]=Math.round(80*e.c[i*3]);tint[k+1]=Math.round(80*e.c[i*3+1]);tint[k+2]=Math.round(80*e.c[i*3+2]);
    tint[k+3]=e.m[j+3];
    a.x=Math.min(a.x,x-r);a.y=Math.min(a.y,y);a.z=Math.min(a.z,z-r);
    b.x=Math.max(b.x,x+r);b.y=Math.max(b.y,y+h);b.z=Math.max(b.z,z+r);
  }
  g.setAttribute('plant',new THREE.InstancedBufferAttribute(plant,4));
  g.setAttribute('plantTint',new THREE.InstancedBufferAttribute(tint,4));
  const mesh=new THREE.Mesh(g,MATS.sprite);
  mesh.boundingSphere=g.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
  mesh.matrixAutoUpdate=false;mesh.name='prop_spr';mesh.receiveShadow=true;
  Object.assign(mesh.userData,{sm:true,kind:'spr',maxd:(FAR.spr??300)*PFAR});
  return mesh;
}

// The 2D plants (SPRITES): a cut-out picture on a quad that always faces the camera and stays upright at street level (the instance gives
// the foot and the size; the quad is laid out along the screen's right and the world's up). Lit as the ground it stands on (normal up), and it throws no shadow.
function spriteMaterial() {
  const map = new THREE.TextureLoader().load(assetUrl('textures/sprites/' + (typeof __PD_SCRUB__ === 'undefined' ? 'scrub.png' : __PD_SCRUB__)));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 2;   // filtered, soft-edged: painted like the trees' leaf cards (src/props/tree-detail.js), not pixel art
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec4 plant;\nattribute vec4 plantTint;\nvarying vec3 vPlant;\n'+sh.vertexShader
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
{ vPlant = plantTint.rgb * (1.0 / 80.0);
  float sC = mod( plantTint.w, ${SPRITE_COLS}.0 ), sR = floor( plantTint.w / ${SPRITE_COLS}.0 );
  // Mirror inside the inset. Reflecting geometry reverses triangle winding
  // and a front-sided material would cull roughly half the plants.
  float sx = fract(sin(dot(plant.xz, vec2(12.9898, 78.233))) * 43758.5453) < .5 ? 1. - uv.x : uv.x;
  vMapUv = vec2( ( sC + 0.004 + sx * 0.992 ) / ${SPRITE_COLS}.0, 1.0 - ( sR + 0.004 + ( 1.0 - uv.y ) * 0.992 ) / ${SPRITE_ROWS}.0 ); }`)
      .replace('#include <project_vertex>', `vec4 bbO = modelViewMatrix * vec4( plant.xyz, 1.0 );
// Ease towards the screen at steep pitches. Keep the base planted,
// with enough rise for the tips to clear the terrain even at zenith.
vec3 bbU = normalize( mix( viewMatrix[1].xyz, vec3(0.,1.,0.), 0.58 * smoothstep(.55,.98,abs(viewMatrix[1].z)) ) );
vec3 bbR = normalize( vec3(bbU.y,-bbU.x,0.) );
vec4 mvPosition = bbO + vec4( ( bbR * transformed.x + bbU * transformed.y ) * plant.w, 0.0 );
gl_Position = projectionMatrix * mvPosition;`);
    // Shadow lookups and night lighting need the world-space quad too.
    sh.vertexShader=sh.vertexShader.replace('#include <worldpos_vertex>',
      'transformed = plant.xyz + (bbR * position.x + bbU * position.y) * mat3(viewMatrix) * plant.w;\n#include <worldpos_vertex>');
    sh.fragmentShader='varying vec3 vPlant;\n'+sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb *= vPlant;');
  };
  m.customProgramCacheKey = () => 'scrub-sprite-6';
  return m;
}
// Solid fronds and branches sample only opaque white. Keep wind, bark
// detail and fades, but skip the leaf atlas and alpha test on those levels.
function streetTree(cards) {
  const mat = treeDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide }));
  if (!cards) { mat.map = null; mat.alphaTest = 0; }
  return mat;
}
const MATS = {
  std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 }),
  dbl: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide }),
  tree: streetTree(true),
  solidTree: streetTree(false),
  veh: makeMaterial(),   // the traffic material: instance colour tints only the paintwork
  sig: signalMaterial(),   // traffic signal heads: the red channel of the instance colour says which lens is lit
  sprite: spriteMaterial(),   // the 2D weeds of the lots
  poster: posterMaterial(),   // the billboards: the red channel of the instance colour says which advert
};

// Beach furniture shares the existing atlas, materials and physical profiles.
{
  for(const [name,build] of [['beach_umbrella',parasol],['sunbed',lounger],['kiosk',lidoKiosk]]){
    const mesh=new MB();
    build(mesh,DETAIL_ON);
    def(name,mesh,{tint:true,dbl:true});
  }
}

if (DETAIL_ON) finishFurniture(MODELS);
const shade=MODELS.umbrella;
shade.finish=canopyFade((shade.finish||MATS[shade.mat]).clone());

// which recording a metal thing makes when the lapa hits it (src/audio/sfx.js: one for each kind of metal). A metal thing not listed here sounds like a sign, the lightest and most general of the four.
const METAL = {
  bin_big: 'metal-bin', bin_over: 'metal-bin', bin_small: 'metal-bin',   // the wheelie bins and the small street bin
  busstop: 'metal-sign', scooter: 'metal-sign',                           // a sign on a thin pole, and thin sheet metal that clatters
  lamp_pole: 'metal-pole', candelabra: 'metal-pole', utility_pole: 'metal-pole', signal: 'metal-pole', signal_arm: 'metal-pole', bollard: 'metal-pole', fontanella: 'metal-pole',
};
// ------------------------------------------------------------------ collision specs
// c: circles [ox, oz, r] in model space (z forward). kind: park (a parked car), veh (launchable), scooter, bin, tree, bend, solid.
// thr: closing speed in m/s above which the thing breaks, flies or falls. he/hc: body half extents and centre height for flights.
const CAR_HE = (W, L) => [W / 2, 0.75, L / 2];
const SPECS = {
  // parked cars: yeeted like the traffic (src/traffic/traffic.js launch / stepFly), at 7 m/s of closing speed; below that they are pushed. L, W as the traffic type.
  tourCoach: {kind:'park',c:[-4.5,-2.25,0,2.25,4.5].map(z=>[0,z,1.25]),m:8,thr:9,L:11.8,W:2.5},
  panda: { kind: 'park', c: [[0, 1.0, 0.85], [0, -1.0, 0.85]], m: 0.95, thr: CAR_LAUNCH, L: 3.65, W: 1.64 },
  punto: { kind: 'park', c: [[0, 1.2, 0.9], [0, -1.2, 0.9]], m: 1.1, thr: CAR_LAUNCH, L: 4.06, W: 1.69 },
  smart: { kind: 'park', c: [[0, 0.55, 0.8], [0, -0.55, 0.8]], m: 0.8, thr: CAR_LAUNCH, L: 2.69, W: 1.56 },
  van: { kind: 'park', c: [[0, 1.3, 0.95], [0, 0, 0.95], [0, -1.3, 0.95]], m: 2.0, thr: CAR_LAUNCH, L: 4.45, W: 1.82 },
  ape: { kind: 'park', c: [[0, 0.8, 0.78], [0, -0.7, 0.78]], m: 0.8, thr: CAR_LAUNCH, L: 3.2, W: 1.4 },       // the Ape and the Apetaxi are parked-car yeets too
  apetaxi: { kind: 'park', c: [[0, 0.8, 0.78], [0, -0.7, 0.78]], m: 0.8, thr: CAR_LAUNCH, L: 3.2, W: 1.4 },
  scooter: { kind: 'scooter', c: [[0, 0.35, 0.4], [0, -0.35, 0.4]], m: 0.28, thr: 1.2, fly: 7.5, he: [0.35, 0.55, 0.9], hc: 0.55 },
  // light things: tip or bend below `fly`, knocked flying above it (yeet: same balloon rule as the other flying props); they lie where they land and the tile puts them back after a while
  bin_big: { kind: 'bin', c: [[0, 0, 0.78]], m: 0.9, thr: 2.6, fly: 6, bags: 4, he: [0.45, 0.55, 0.45], hc: 0.55, ghost: true },
  bin_over: { kind: 'bin', c: [[0, 0, 0.78]], m: 0.9, thr: 2.2, fly: 6, bags: 9, he: [0.5, 0.55, 0.5], hc: 0.55, ghost: true },
  bin_small: { kind: 'bend', c: [[0, 0, 0.24]], thr: 3, fly: 5.5, m: 0.3, he: [0.2, 0.45, 0.2], hc: 0.45, ghost: true, tilt: 1.57, H: 0.9 },
  fontanella: { kind: 'bend', c: [[0, 0, 0.26]], thr: 5, tilt: 1.3, H: 1.1 },
  ficus: { kind: 'tree', c: [[0, 0, 1.1]], thr: 13.9, H: 9, crown: 4.8 },
  tree: { kind: 'tree', c: [[0, 0, 0.3]], thr: 9.7, H: 6, crown: 3.4 },
  orange: { kind: 'tree', c: [[0, 0, 0.22]], thr: 8.3, H: 4.5, crown: 1.8 },
  pine: { kind: 'tree', c: [[0, 0, 0.45]], thr: 11, H: 11, crown: 4.5 },
  plane: { kind: 'tree', c: [[0, 0, 0.4]], thr: 12, H: 11, crown: 4.0 },
  plane_bare: { kind: 'tree', c: [[0, 0, 0.36]], thr: 12, H: 7, crown: 3.4 },
  holm: { kind: 'tree', c: [[0, 0, 0.5]], thr: 11, H: 8.5, crown: 4.8 },
  plane_b: { kind: 'tree', c: [[0, 0, 0.4]], thr: 12, H: 11, crown: 4.0 },
  plane_bare_b: { kind: 'tree', c: [[0, 0, 0.36]], thr: 12, H: 7, crown: 3.4 },
  pine_b: { kind: 'tree', c: [[0, 0, 0.45]], thr: 11, H: 11, crown: 4.5 },
  jacaranda: { kind: 'tree', c: [[0, 0, 0.3]], thr: 9.7, H: 7, crown: 3.4 },
  holm_b: { kind: 'tree', c: [[0, 0, 0.5]], thr: 11, H: 8.5, crown: 4.8 },
  aleppo: { kind: 'tree', c: [[0, 0, 0.3]], thr: 10, H: 8.5, crown: 2.6 },
  cypress: { kind: 'tree', c: [[0, 0, 0.34]], thr: 11, H: 17, crown: 2.6 },
  cypress_b: { kind: 'tree', c: [[0, 0, 0.34]], thr: 11, H: 17, crown: 3.3 },
  palm_fan_a: { kind: 'tree', c: [[0, 0, 0.3]], thr: 9.7, H: 9, crown: 2.5 },
  palm_fan_b: { kind: 'tree', c: [[0, 0, 0.3]], thr: 9.7, H: 13, crown: 2.5 },
  palm_fan_c: { kind: 'tree', c: [[0, 0, 0.3]], thr: 9.0, H: 6.5, crown: 2.5 },
  palm_date_a: { kind: 'tree', c: [[0, 0, 0.55]], thr: 11, H: 5, crown: 2.5 },
  palm_date_b: { kind: 'tree', c: [[0, 0, 0.52]], thr: 11, H: 7.5, crown: 2.5 },
  lamp_pole: { kind: 'bend', c: [[0, 0, 0.2]], thr: 7, tilt: 1.05, H: 9 },
  billboard: { kind: 'bend', thr: 5, tilt: 1.48, H: 4, drag: .12, c: [[-2.2, 0, 0.3], [2.2, 0, 0.3]] },
  candelabra: { kind: 'bend', c: [[0, 0, 0.25]], thr: 7.5, tilt: 0.9, H: 4 },
  utility_pole: { kind: 'bend', c: [[0, 0, 0.2]], thr: 10, tilt: 0.7, H: 9.4 },   // a pole of the power line: heavier than a lamp; the wires stay where they are
  signal: { kind: 'bend', c: [[0, 0, 0.2]], thr: 6.5, tilt: 1.1, H: 3.5 },
  signal_arm: { kind: 'bend', c: [[0, 0, 0.25]], thr: 8, tilt: 0.95, H: 5.5 },   // the mast arm: a taller, heavier pole
  bollard: { kind: 'bend', c: [[0, 0, 0.13]], thr: 2.4, drag: .08, tilt: 1.5, H: 0.8 },
  traffic_sign: {kind:'bend', c:[[0,0,.10]], thr:1.3, tilt:1.54, H:3, drag:.045},
  cassaro_menu: {kind:'object', c:[[0,0,.31]], thr:.7, m:.12, he:[.3,.52,.26], hc:.52, ghost:true},
  busstop: { kind: 'bend', c: [[0, 0, 0.12]], thr: 1.5, drag: .06, fly: 5, m: 0.22, he: [0.25, 1.35, 0.25], hc: 1.35, ghost: true, tilt: 1.0, H: 2.7 },   // a sign on a thin pole: light
  bench: { kind: 'object', c: [[-0.7, 0, 0.32], [0.7, 0, 0.32]], thr: 2.3, m: 1.0, he: [0.9, 0.45, 0.25], hc: 0.45, ghost: true },
  stall_table: { kind: 'object', c: [[-0.65, 0, 0.5], [0.65, 0, 0.5]], thr: 2.5, m: 0.8, he: [0.9, 0.45, 0.5], hc: 0.45, ghost: true },
  cafe_table: { kind: 'object', cafe: true, table: true, c: [[0,0,.34]], m: 14, H: .74 },
  cafe_table_b: { kind: 'object', cafe: true, table: true, c: [[0,0,.36]], m: 14, H: .74 },
  cafe_chair: { kind: 'object', cafe: true, c: [[0,0,.21]], m: 5, H: .87 },
  cafe_chair_b: { kind: 'object', cafe: true, c: [[0,0,.21]], m: 5, H: .87 },
  cassaro_high: { kind: 'object', c: [[0,0,.55]], thr:2.2, m:.6, he:[.78,.55,.32], hc:.55, ghost:true },
  planter0: { kind: 'object', c: [[-0.4, 0, 0.25], [0.4, 0, 0.25]], thr: 3.0, m: 1.0, he: [0.57, 0.3, 0.24], hc: 0.3, ghost: true },   // a trough of concrete and earth: heavy
  planter1: { kind: 'object', c: [[-0.4, 0, 0.25], [0.4, 0, 0.25]], thr: 3.0, m: 1.0, he: [0.57, 0.3, 0.24], hc: 0.3, ghost: true },
  planter2: { kind: 'object', c: [[-0.4, 0, 0.25], [0.4, 0, 0.25]], thr: 3.0, m: 1.0, he: [0.57, 0.3, 0.24], hc: 0.3, ghost: true },
  pot0: { kind: 'object', c: [[0, 0, 0.22]], thr: 2.0, m: 0.25, he: [0.22, 0.3, 0.22], hc: 0.3, ghost: true },
  pot1: { kind: 'object', c: [[0, 0, 0.22]], thr: 2.0, m: 0.25, he: [0.22, 0.3, 0.22], hc: 0.3, ghost: true },
  pot2: { kind: 'object', c: [[0, 0, 0.3]], thr: 2.5, m: 0.5, he: [0.3, 0.5, 0.3], hc: 0.5, ghost: true },
  pot3: { kind: 'object', c: [[0, 0, 0.3]], thr: 2.5, m: 0.5, he: [0.3, 0.5, 0.3], hc: 0.5, ghost: true },
  umbrella: { kind: 'object', c: [[0, 0, 0.15]], thr: 2.2, m: 0.4, he: [0.5, 1.0, 0.5], hc: 1.0, ghost: true },       // sits over a cafe set or a stall table: they go together
  sunbed: { kind: 'object', c: [[0, 0, 0.5]], thr: 1.5, m: 0.4, he: [0.35, 0.25, 0.9], hc: 0.25, ghost: true },
  beach_umbrella: { kind: 'object', c: [[0, 0, 0.2]], thr: 2.5, m: 0.4, he: [0.5, 1.1, 0.5], hc: 1.1, ghost: true },
  shelter: { kind: 'bend', thr: 3, tilt: 1.48, H: 2.5, drag: .12, c: [[-1.0, 0, 0.6], [0, 0, 0.6], [1.0, 0, 0.6]] },   // glazed bus shelter: heavy
  shrub: { kind: 'soft', c: [[0, 0, 0.6]], thr: 2.5, H: 1.2, crown: 0.9 },       // a bush: the lapa goes through it, slowed, in a puff of leaves
  hydrant: { kind: 'bend', thr: 4, tilt: 1.48, H: 0.9, drag: .12, c: [[0, 0, 0.18]] },
  meter: { kind: 'bend', thr: 2, tilt: 1.48, H: 1.4, drag: .12, c: [[0, 0, 0.28]] },
  phone: { kind: 'bend', thr: 3, tilt: 1.48, H: 2.2, drag: .12, c: [[0, 0, 0.5]] },
  cabinet: { kind: 'bend', thr: 3.5, tilt: 1.48, H: 1.4, drag: .12, c: [[-0.3, 0, 0.3], [0.3, 0, 0.3]] },
  postbox: { kind: 'bend', thr: 2, tilt: 1.48, H: 1.3, drag: .12, c: [[0, 0, 0.28]] },
  monument: { kind: 'solid', c: [[0, 0, 0.85]] },
  monument_s: { kind: 'solid', c: [[0, 0, 0.85]] },
  kiosk: { kind: 'solid', c: [[-0.8, 0, 1.1], [0.8, 0, 1.1]] },
  macchia: { kind: 'soft', c: [[0, 0, 0.8]], thr: 2.5, H: 1.2, crown: 1.1 },   // wild scrub: driven through like a bush
  hedge: { kind: 'hedge', c: [[-1.0, 0, 0.5], [0, 0, 0.5], [1.0, 0, 0.5]], thr: 1.8, H: 1.1, crown: 1.5 },   // a clipped hedge block (the Libertà ones): bursts into leaves and clumps above 1.8 m/s (effective, see src/walls/fences.js) and leaves a gap for the session
  fountain: { kind: 'solid', c: [[0, 0, 1.6]] },
  smk_totem: { kind: 'bend', thr: 3, tilt: 1.48, H: 5.4, drag: .12, c: [[-0.9, 0, 0.2], [0.9, 0, 0.2]] },
  // rubbish: soft things burst into debris, loose junk is launched like a light prop
  bags: { kind: 'bags', c: [[0, 0, 0.55]], thr: 0.9, n: 3, slow: 0.03 },
  bag_pile0: { kind: 'bags', c: [[0, 0, 0.75]], thr: 0.9, n: 3, slow: 0.03 },
  bag_pile1: { kind: 'bags', c: [[0, 0, 0.8]], thr: 0.9, n: 4, slow: 0.04 },
  bag_pile2: { kind: 'bags', c: [[0, 0, 0.85]], thr: 0.9, n: 5, slow: 0.05 },
  bag_pile3: { kind: 'bags', c: [[0, 0, 1.1]], thr: 0.9, n: 7, slow: 0.07, remain: 0.25 },
  mega0: { kind: 'bags', c: [[0, 1.0, 1.5]], thr: 0.9, n: 16, slow: 0.14, mega: true, remain: 0.4 },
  mega1: { kind: 'bags', c: [[0, 1.0, 1.5]], thr: 0.9, n: 16, slow: 0.14, mega: true, remain: 0.4 },
  mega2: { kind: 'bags', c: [[0, 1.0, 1.5]], thr: 0.9, n: 16, slow: 0.14, mega: true, remain: 0.4 },
  mega_burnt0: { kind: 'bags', c: [[0, 1.0, 1.5]], thr: 0.9, n: 14, slow: 0.14, mega: true, remain: 0.5 },
  mega_burnt1: { kind: 'bags', c: [[0, 1.0, 1.5]], thr: 0.9, n: 14, slow: 0.14, mega: true, remain: 0.5 },
  rubble0: {kind:'bits', c:[[0,0,.7]], thr:1.6, remain:.25, H:.55},
  rubble1: {kind:'bits', c:[[0,0,1]], thr:1.6, remain:.3, H:.8},
  rubble2: {kind:'bits', c:[[0,0,1.3]], thr:1.6, remain:.35, H:1.1},
  cardboard: { kind: 'board', c: [[0.1, 0.2, 0.75]], thr: 0.9 },
  litter0: { kind: 'bits', c: [[0, 0, 0.8]], thr: 1.6, bottles: 2 },
  litter1: { kind: 'bits', c: [[0, 0, 0.8]], thr: 1.6, bottles: 2 },
  litter_cafe: { kind: 'bits', c: [[0, 0, 0.8]], thr: 1.6 },
  mwaste0: { kind: 'bits', c: [[0, 0, 0.9]], thr: 1.6, bottles: 1 },
  mwaste1: { kind: 'bits', c: [[0, 0, 0.9]], thr: 1.6, bottles: 1 },
  mcrates: { kind: 'object', c: [[0.2, 0, 0.6]], thr: 1.2, m: 0.5, he: [0.5, 0.42, 0.25], hc: 0.42, ghost: true },
  dump_mattress: { kind: 'object', c: [[0, 0.4, 0.55]], thr: 0.9, m: 0.6, he: [0.45, 0.95, 0.2], hc: 0.95, ghost: true },
  dump_fridge: { kind: 'object', c: [[0, 0, 0.45]], thr: 3.2, m: 1.2, he: [0.32, 0.83, 0.32], hc: 0.83, ghost: true },
  dump_chair: { kind: 'object', c: [[0, 0, 0.3]], thr: 0.9, m: 0.2, he: [0.22, 0.47, 0.22], hc: 0.47, ghost: true },
  dump_sofa: { kind: 'object', c: [[0, 0, 0.9]], thr: 2.5, m: 1.0, he: [0.9, 0.45, 0.4], hc: 0.45, ghost: true },
  dump_wreck: { kind: 'object', c: [[0, 0, 0.6]], thr: 1.6, m: 0.3, he: [0.6, 0.2, 0.35], hc: 0.2, ghost: true },
};
// the real extent of the tree meshes (src/props/treegeo.js, at scale 1): the radius of the crown, and of the trunk with its buttress roots; SPECS.crown is a nominal value for sizing, not this
const RS_BARE_Z = -4300;   // north of this (z more negative) the Viale Regione Siciliana nord-ovest has no street trees (audit drive, sud/audit/findings.md)
const MESH_R = { ficus: 9.5, plane: 6.5, plane_bare: 4.5, pine: 6.5, holm: 5.2, jacaranda: 4.3, tree: 3.3, aleppo: 3.3, cypress: 3.3, orange: 2.0, palm_date_a: 4.0, palm_date_b: 4.5, palm_fan_a: 3.4, palm_fan_b: 3.4, palm_fan_c: 3.0 };
const BASE_R = { ficus: 2.0, plane: 0.6, plane_bare: 0.6, pine: 0.5, holm: 0.7, jacaranda: 0.4, tree: 0.35, aleppo: 0.35, cypress: 0.35, orange: 0.3, palm_date_a: 0.55, palm_date_b: 0.6, palm_fan_a: 0.35, palm_fan_b: 0.35, palm_fan_c: 0.35 };
const TREE_VARIANT = new Set(['plane', 'plane_bare', 'pine', 'holm']);   // models with a second individual (name + '_b')
const TREE_LIKE = new Set(['cypress', 'cypress_b', 'jacaranda', 'holm_b', 'plane_b', 'plane_bare_b', 'pine_b', 'ficus', 'tree', 'holm', 'orange', 'pine', 'plane', 'plane_bare', 'aleppo', 'palm_fan_a', 'palm_fan_b', 'palm_fan_c', 'palm_date_a', 'palm_date_b']);
const SCALE_R = new Set(['cafe_table','cafe_table_b','cafe_chair','cafe_chair_b','rubble0','rubble1','rubble2','cypress', 'cypress_b', 'macchia', 'jacaranda', 'holm_b', 'plane_b', 'plane_bare_b', 'pine_b', 'shrub', 'ficus', 'tree', 'holm', 'orange', 'pine', 'plane', 'plane_bare', 'aleppo', 'palm_fan_a', 'palm_fan_b', 'palm_fan_c', 'palm_date_a', 'palm_date_b']);


for (const sp of Object.values(SPECS)) {
  if (sp.c) sp.contactRadius = Math.max(...sp.c.map(([x, z, r]) => Math.hypot(x, z) + r));
}

function makePhysics(env) {
  const { inB, gy, scene } = env;
  let nColl = 0;
  const PR = 0.74, PAX = 0.72, I_YAW = 1.7, E = 0.25, G = 9.8;
  const up = new THREE.Vector3(0, 1, 0), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), sA = new THREE.Vector3();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const cellIJ = (i, j) => (i + 4096) * 8192 + (j + 4096);   // whole city: x within +-6.7 km, z within -12 .. +5.6 km
  const cellK = (x, z) => cellIJ(Math.floor(x / 8), Math.floor(z / 8));
  const grid = new Map();
  const pgrid = new Map();   // the parked cars alone, in the same cells and the same order: the traffic asks for them at every vehicle and step (parked.near), and they are one prop in many
  const isPark = c => c.sp !== undefined && c.sp.kind === 'park';
  const pocc = new Uint16Array(65536);   // how many of them stand in each cell, the cells folded onto a 2 km square: most cells asked about hold none, and a zero here says so without a Map lookup
  const pslot = k => ((k >> 13) & 255) << 8 | (k & 255);
  // Dirty only the pedestrian blocks touched by this 8 m grid cell,
  // including both positions when a car moves across a cell boundary.
  let parkingChanged = null;
  let parkingRevision = 0;
  const notifyParking = k => {
    parkingRevision++;
    parkingChanged?.(((k >> 13) - 4096) * 8 + 4, ((k & 8191) - 4096) * 8 + 4);
  };
  const watchParking = fn => { parkingChanged = fn; return parked.near; };
  const gAdd = c => { const k = cellK(c.x, c.z); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(c); c.gk = k; if (isPark(c)) { let b = pgrid.get(k); if (!b) pgrid.set(k, b = []); b.push(c); pocc[pslot(k)]++; notifyParking(k); } };
  const gDel = c => {
    const k = c.gk;
    releaseCell(grid, k, c);
    if (pocc[pslot(k)] && releaseCell(pgrid, k, c)) {
      pocc[pslot(k)]--; notifyParking(k);
    }
  };
  let simT = 0, tick = 0, lastShout = -9, camPos = null;
  const dirty = new Set(), dyn = [], broken = new Set(), goneHedge = new Set();   // goneHedge: hedge blocks burst this session, by position (they survive the tile unloading)
  const hedgeKey = c => Math.round(c.x0 * 4) + ',' + Math.round(c.z0 * 4);
  const stats = { yeeted: 0, tipped: 0, trees: 0, bent: 0, scooters: 0 };

  // ---- debris pools: bags, cardboard sheets, bottles (all stay until their owner resets), leaves and litter bits (expire)
  // `count` starts at 0 and grows with what has been spawned (spawnIdx): nothing is drawn for an empty pool, instead of every instance at scale 0 through the vertex shader
  const mkPool = (geo, n, castShadow, tinted = true) => {
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 0.9, side: THREE.DoubleSide }), n);
    im.frustumCulled = false; im.castShadow = castShadow; im.receiveShadow = true; im.count = 0; im.userData.cap = n;
    mA.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { im.setMatrixAt(i, mA); if (tinted) im.setColorAt(i, new THREE.Color(1, 1, 1)); }
    scene.add(im); return im;
  };
  const spawnIdx = (im, n) => { const i = n % im.userData.cap; if (i >= im.count) im.count = i + 1; return i; };
  const rnd = Math.random, r2 = (a, b) => a + rnd() * (b - a);
  const bagGeo = (() => { const g = new THREE.IcosahedronGeometry(0.2, 0); g.scale(1.15, 0.8, 1); return g; })();
  const boardGeo = new THREE.BoxGeometry(0.7, 0.025, 0.5);
  const bottleGeo = (() => { const g = new THREE.CylinderGeometry(0.035, 0.035, 0.24, 5); g.rotateZ(Math.PI / 2); return g; })();   // lies along x
  const leafGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.12, 0, -0.08, 0.12, 0, -0.08, 0.12, 0, 0.1, -0.12, 0, -0.08, 0.12, 0, 0.1, -0.12, 0, 0.1], 3)); g.computeVertexNormals(); return g; })();
  const leafPool = mkPool(leafGeo, 700, false);
  const leaves = [], liveLeaves = new Set(), leafAngles = new THREE.Euler(); let leafN = 0;
  const BAGC = ['#1b1b1e', '#2a2a30', '#d8d9d4', '#e6e6e0', '#9fc0d8', '#d9a0b0', '#9ec9a0', '#d9892a', '#c9c3b0', '#3a6f9a', '#17181b'].map(h => new THREE.Color(h));
  const BOARDC = ['#a98558', '#b8966a', '#9a7a4e'].map(h => new THREE.Color(h));
  const BOTC = ['#9ec4d4', '#3f7a5a', '#d8d8d0', '#7a4a22'].map(h => new THREE.Color(h));
  const LEAFC = ['#4a7a30', '#5f8a3a', '#7aa04a', '#3f6a2a'].map(h => new THREE.Color(h));
  const BITC = ['#e6e3d8', '#cfd6dc', '#d9c9a0', '#b8966a', '#e9e5d8', '#9ec4d4'].map(h => new THREE.Color(h));
  const mkDebris = (geo, n, kind, cast) => ({ im: mkPool(geo, n, cast), items: [], active: new Set(), n: 0, dirty: false, kind, cols: kind === 'bag' ? BAGC : kind === 'board' ? BOARDC : BOTC });
  const DEB = { bag: mkDebris(bagGeo, 560, 'bag', false), board: mkDebris(boardGeo, 160, 'board', false), bottle: mkDebris(bottleGeo, 140, 'bottle', false) };
  const spawnDeb = (kind, c, init) => {
    const D2 = DEB[kind], idx = spawnIdx(D2.im, D2.n++); const it = D2.items[idx] ||= { idx }; D2.active.add(it);
    Object.assign(it, { rest: false, hidden: false, fruit: false, gradeIn: 0, owner: c, tilt: 0, tv: 0, spin: 0, roll: 0, rot: rnd() * 6.28, s: 1 }, init);
    D2.im.setColorAt(idx, init.col || D2.cols[(rnd() * D2.cols.length) | 0]); D2.im.instanceColor.needsUpdate = true; D2.dirty = true; return it;
  };
  // bursts fly away from the lapa: (nx,nz) points from the prop to the car, v is the car's velocity
  const burstV = (nx, nz, vc, k, pc) => [-nx * vc * k + pc.vx * 0.3 + (rnd() - 0.5) * 3, -nz * vc * k + pc.vz * 0.3 + (rnd() - 0.5) * 3];
  const spawnBags = (c, n, nx, nz, vc = 3, pc = { vx: 0, vz: 0 }, small = false) => {
    for (let i = 0; i < n; i++) {
      const [vx, vz] = burstV(nx, nz, vc, 0.35 + rnd() * 0.5, pc);
      spawnDeb('bag', c, { x: c.x + (rnd() - 0.5) * 1.2, y: gy(c.x, c.z) + 0.5 + rnd() * 0.7, z: c.z + (rnd() - 0.5) * 1.2, vx, vy: 2 + rnd() * 3.5, vz, s: small ? r2(0.45, 0.8) : r2(0.6, 0.95), spin: (rnd() - 0.5) * 8 });
    }
  };
  const spawnBoards = (c, n, nx, nz, vc, pc) => {
    for (let i = 0; i < n; i++) { const [vx, vz] = burstV(nx, nz, vc, 0.3 + rnd() * 0.4, pc); spawnDeb('board', c, { x: c.x + (rnd() - 0.5), y: gy(c.x, c.z) + 0.4 + rnd() * 0.6, z: c.z + (rnd() - 0.5), vx, vy: 2 + rnd() * 3, vz, tv: (rnd() - 0.5) * 14, tilt: rnd() * 3, spin: (rnd() - 0.5) * 7, s: r2(0.7, 1.2) }); }
  };
  const spawnBottles = (c, n, nx, nz, vc, pc) => {
    for (let i = 0; i < n; i++) { const [vx, vz] = burstV(nx, nz, vc, 0.5 + rnd() * 0.6, pc); spawnDeb('bottle', c, { x: c.x + (rnd() - 0.5) * 0.8, y: gy(c.x, c.z) + 0.3, z: c.z + (rnd() - 0.5) * 0.8, vx, vy: 1 + rnd() * 2.5, vz, s: 1 }); }
  };
  const spawnBits = (c, n, nx, nz, vc, pc) => {   // light litter puffs up and flutters down
    for (let i = 0; i < n; i++) {
      const idx = spawnIdx(leafPool, leafN++); const l = leaves[idx] ||= { idx }; liveLeaves.add(l);
      const [vx, vz] = burstV(nx, nz, vc, 0.3 + rnd() * 0.5, pc);
      Object.assign(l, { x: c.x + (rnd() - 0.5), y: gy(c.x, c.z) + 0.2, z: c.z + (rnd() - 0.5), vx, vy: 1.5 + rnd() * 3, vz, rot: rnd() * 6, spin: (rnd() - 0.5) * 12, age: 0, life: 3 + rnd() * 2.5, s: r2(0.5, 0.9), gone: false });
      leafPool.setColorAt(idx, BITC[(rnd() * BITC.length) | 0]); leafPool.instanceColor.needsUpdate = true;
    }
  };
  const spawnLeaves = (c, dx, dz, n = 16, big = 1) => {
    const sp = c.sp;
    for (let i = 0; i < n; i++) {
      const idx = spawnIdx(leafPool, leafN++), a = Math.random() * 6.283, r = Math.random() * sp.crown * c.s * 0.7;
      const l = leaves[idx] ||= { idx }; liveLeaves.add(l);
      Object.assign(l, { x: c.x + Math.cos(a) * r, y: gy(c.x, c.z) + sp.H * c.s * (0.6 + Math.random() * 0.4), z: c.z + Math.sin(a) * r, vx: dx * Math.random() * 4 + (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: dz * Math.random() * 4 + (Math.random() - 0.5) * 4, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 9, age: 0, life: 2.5 + Math.random() * 2, s: (0.9 + Math.random() * 0.8) * big, gone: false });
      leafPool.setColorAt(idx, LEAFC[(Math.random() * LEAFC.length) | 0]); leafPool.instanceColor.needsUpdate = true;
    }
  };

  // ---- poses
  const baseMatrix = (c, m) => m.compose(vA.set(c.x0, c.y0, c.z0), qA.setFromAxisAngle(up, c.rot0), sA.setScalar(c.s));
  const goneMatrix = (c, m) => { const k = c.sp.remain || 0; return m.compose(vA.set(c.x0, c.y0, c.z0), qA.setFromAxisAngle(up, c.rot0), k ? sA.set(c.s * 1.1, c.s * k, c.s * 1.1) : sA.set(0, 0, 0)); };
  function tiltMatrix(c, m) {
    const sn = Math.sin(c.ang), a = vB.set(c.dz, 0, -c.dx);
    qB.setFromAxisAngle(up, c.rot0); qA.setFromAxisAngle(a, c.ang).multiply(qB);
    return m.compose(vA.set(c.x0 + c.dx * (c.slide || 0) * sn, c.y0 + (c.lift || 0) * sn, c.z0 + c.dz * (c.slide || 0) * sn), qA, sA.setScalar(c.s));
  }
  function flyMatrix(c, m) {
    qA.copy(c.q); m.compose(vA.set(c.px, c.py, c.pz), qA, sA.setScalar(c.s));
    return m.multiply(mB.makeTranslation(0, -c.sp.hc, 0));
  }
  // a parked car in the air or tumbling: yaw h, pitch and roll as the traffic writes them (src/traffic/traffic.js writeInstances)
  function parkMatrix(c, m) {
    const h = c.h, cc = Math.cos(h), s = Math.sin(h), cr = Math.cos(c.roll), sr = Math.sin(c.roll), pi = c.pitch, cp = Math.cos(pi), sp = Math.sin(pi), e = m.elements;
    e[0] = cc * cr + s * sr * sp; e[1] = sr * cp; e[2] = -s * cr + cc * sr * sp; e[3] = 0;
    e[4] = -cc * sr + s * cr * sp; e[5] = cr * cp; e[6] = s * sr + cc * cr * sp; e[7] = 0;
    e[8] = s * cp; e[9] = -sp; e[10] = cc * cp; e[11] = 0;
    e[12] = c.x; e[13] = gy(c.x, c.z) + c.fl.y; e[14] = c.z; e[15] = 1;
    return m;
  }
  // The post, board and supplemental plates occupy different artwork
  // batches. Apply one pivot at the foot of the post to all of them.
  function writeInstance(c) {
    // The totem face is part of the shop atlas. Follow the posts, including
    // on reset, without allocating a mesh per shop.
    if(c.label) {
      const l=c.label, p=l.position;
      if(!l.local) {
        const inv=baseMatrix(c,mB).invert();
        l.local=Array.from({length:8},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,l.start+i).applyMatrix4(inv));
      }
      for(let i=0;i<8;i++) {
        vA.copy(l.local[i]).applyMatrix4(mA);
        p.setXYZ(l.start+i,vA.x,vA.y,vA.z);
      }
      p.addUpdateRange(3*l.start,24);
      p.needsUpdate=true;
    }
    if (!c.panels) {
      c.im.setMatrixAt(c.i,mA);
      dirty.add(c.im);
      return;
    }
    for (const panel of c.panels) {
      const {mesh,index,sign,height} = panel;
      mB.copy(mA).multiply(panelOffset.makeTranslation(0,height,0));
      mB.scale(sA.set(sign.width,sign.height,sign.thickness));
      mesh.setMatrixAt(index,mB);
      dirty.add(mesh);
    }
  }
  const panelOffset = new THREE.Matrix4();
  function poseInstance(c) {
    if (c.st === 0 && c.sp.cafe) mA.compose(vA.set(c.x,c.y,c.z),qA.setFromAxisAngle(up,c.rot),sA.setScalar(c.s));
    else if (c.st === 0) baseMatrix(c, mA); else if (c.st === 'gone') goneMatrix(c, mA); else if (c.st === 'fall' || c.st === 'down') tiltMatrix(c, mA); else if (c.st === 'pfly') parkMatrix(c, mA); else flyMatrix(c, mA);
    writeInstance(c);
  }
  const moved = new Set();
  const grow = c => { if (!moved.has(c.im)) { moved.add(c.im); c.im.boundingSphere.radius += 60; } dirty.add(c); };   // the mesh's culling sphere has to cover where the car may go
  const touch = c => { if (!moved.has(c.im)) { moved.add(c.im); c.im.boundingSphere.radius += 45; } broken.add(c); c.tb = simT; dirty.add(c); };

  const cafe = cafeMotion({grid, cellIJ, cellK, gAdd, gDel, gy, inB, touch, sound: sfx});

  // ---- state changes
  function startFall(c, nx, nz, vc, target, o = {}) {   // n points from obstacle to car; thing falls away from the car
    const dx = -nx, dz = -nz;
    Object.assign(c, { st: 'fall', dx, dz, ang: 0, av: 0.6 + vc * 0.12, tgt: target, slide: o.slide || 0, lift: o.lift || 0 });
    gDel(c); dyn.push(c); touch(c);
  }
  // sets c flying away from the car with a spin (n points from the thing to the car, vc is the closing speed); o scales it for a loose piece: v speed, up lift, spin, side random sideways speed
  const SCOOT = { up: 1.2 };
  function launch(c, nx, nz, vc, pc, o = {}) {
    const sp = c.sp, mv = sp.m * 0.6, e = 0.55, vo = vc * (1 + e) / (1 + mv) * 1.25 * (o.v || 1), sd = o.side || 0;
    // fly from the current pose
    if (c.st === 0) { c.q = new THREE.Quaternion().setFromAxisAngle(up, c.rot0); c.px = c.x0; c.py = c.y0 + sp.hc * c.s; c.pz = c.z0; }
    startSweep(c,c.px,c.pz);
    if (pc.remote) c.spent = true;  // Only the striking player sends secondary impacts.
    Object.assign(c, { st: 'fly', vx: -nx * vo + pc.vx * 0.25 + (Math.random() - 0.5) * sd, vz: -nz * vo + pc.vz * 0.25 + (Math.random() - 0.5) * sd, vy: clamp(2.6 + vc * 0.32, 3, 9) * (o.up || 1), settle: 0 });
    const k = clamp(vc * 0.35, 1, 5) * (o.spin || 1);
    c.w = new THREE.Vector3((Math.random() - 0.5) * k * 1.6 + nz * k * 0.8, (Math.random() - 0.5) * k * 1.2, (Math.random() - 0.5) * k * 1.6 - nx * k * 0.8);
  }
  function yeet(c, nx, nz, vc, pc) {
    const sp = c.sp, mv = sp.m * 0.6, e = 0.55;
    launch(c, nx, nz, vc, pc, sp.kind === 'scooter' ? SCOOT : undefined);
    gDel(c); if (!dyn.includes(c)) dyn.push(c); touch(c); stats.yeeted++;
    // player loses momentum
    // Lightweight props cannot absorb the momentum of an entire vehicle,
    // even when several cafe tables or bins are struck in one step.
    const loss = vc * Math.min(sp.ghost ? .18 : 1, mv*(1+e)/(1+mv));
    pc.vx += nx * loss; pc.vz += nz * loss; pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th);
    if (!pc.remote && simT - lastShout > 1.2) { lastShout = simT; try { dispatchEvent(new CustomEvent('pd-shout', { detail: { x: c.x, y: c.py || c.y0 + 1, z: c.z, follow: () => c.dead ? null : { x: c.x, y: c.py || c.y0 + 1, z: c.z } } })); } catch (err) { /* no events */ } }
  }
  // A loose piece that is not a tile prop (a market stall's frame, canopy and crates, src/streetlife/markets.js): p = { im, i, x0, y0, z0, rot0, s, sp: { m, he, hc, ghost } }, an instance of any
  // InstancedMesh. Thrown like a yeeted object (same speeds and spin, o scales them), it lands and lies where it falls: it is never put back, and nothing hits it again.
  function throwPiece(p, nx, nz, vc, pc, o) {
    launch(p, nx, nz, vc, pc, o); if (!dyn.includes(p)) dyn.push(p); grow(p); stats.yeeted++;
  }
  // a lump of loose goods (an orange, a fish, a ham): one of the bag pool's balls, s times a bag, in a colour; it lies where it lands
  const lump = (x, y, z, vx, vy, vz, s, col, fruit=false) => spawnDeb('bag', null, { x, y, z, vx, vy, vz, s, fruit, spin: (rnd() - 0.5) * 9, col });
  // ---- parked cars: the traffic's yeet (src/traffic/traffic.js launch / stepFly), then they stay where they land
  const shoutAt = c => {
    try { dispatchEvent(new CustomEvent('pd-shout', { detail: { x: c.x, y: gy(c.x, c.z) + 1.4, z: c.z, follow: () => c.dead ? null : { x: c.x, y: gy(c.x, c.z) + (c.fl ? c.fl.y : 0) + 1.4, z: c.z } } })); } catch (err) { /* no events */ }
  };
  const keepSlot = c => PARKED_MOVED.set(c.slot, { x: c.x, z: c.z, h: c.st === 'pfly' ? c.h : c.rot });
  // quiet: a vehicle of the traffic did it, not the lapa: no police chaos (the lapa's yeet and its chain reactions raise it, as with a traffic car)
  function startParkFly(c, vx, vz, vy, chain, quiet) {
    const sg = () => rnd() < 0.5 ? -1 : 1;
    c.st = 'pfly'; gDel(c); if (!dyn.includes(c)) dyn.push(c);
    const spin = spinCar(vy);
    c.fl = { vx, vz, vy, y: 0.15, yaw: sg() * (2 + rnd() * 4) * spin, sp: (rnd() - 0.5) * 7 * spin, sr: sg() * (3 + rnd() * 6) * spin, bounces: 0, phase: 0, t: 0, chain, hit: new Set(), quiet };
    c.h = c.rot; c.pitch = 0; c.roll = 0; grow(c); stats.yeeted++;
    if (!quiet) { try { dispatchEvent(new CustomEvent('pd-yeet', { detail: { kind: chain ? 'chain' : 'yeet' } })); } catch (err) { /* no events */ } }
  }
  // (vx, vz): the velocity of whatever hit it, rel: the closing speed
  function launchParkV(c, nx, nz, rel, vx, vz, pen, quiet) {
    const sc = c.sp.m <= 1.3 ? 1 : 0.65, pv = hyp2(vx, vz) || 1;
    let ux = -nx * 0.45 + vx / pv * 0.55, uz = -nz * 0.45 + vz / pv * 0.55; const um = hyp2(ux, uz) || 1; ux /= um; uz /= um;
    const hs = throwCar(rel) * sc;
    startParkFly(c, ux * hs, uz * hs, liftCar(rel) * sc, 0, quiet);
    c.x -= nx * pen; c.z -= nz * pen;
    shoutAt(c);
  }
  function launchPark(c, nx, nz, rel, pc, pen) {
    launchParkV(c, nx, nz, rel, pc.vx, pc.vz, pen, false);
    const j = 0.1 * rel; pc.vx += nx * j; pc.vz += nz * j; pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th);   // the lapa only gets a light knock
  }
  parked.near = (x, z, r, out, reuse = false) => {
    let count = 0;
    const i0 = Math.floor((x - r) / 8), i1 = Math.floor((x + r) / 8), j0 = Math.floor((z - r) / 8), j1 = Math.floor((z + r) / 8);
    // A driver may pass its private scratch list as the reuse option.
    // gAdd/gDel invalidate it on tile changes, theft, flight and landing.
    const query = reuse && reuse.cars === out ? reuse : null;
    if (query && sameParkingCells(query, parkingRevision, i0, i1, j0, j1)) return query.count;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = cellIJ(i, j); if (pocc[pslot(k)] === 0) continue;
      const lst = pgrid.get(k); if (lst === undefined) continue;
      for (let q = 0; q < lst.length; q++) { const c = lst[q]; if (c.st === 0 && c.sp.kind === 'park' && !c.dead) out[count++] = c; }
    }
    if (query) query.count = count;
    // Traffic reads only the returned count. Keep its scratch capacity, releasing references to unloaded tiles.
    if (reuse) {
      for (let i = count; i < out.length && out[i]; i++) out[i] = null;
    } else out.length = count;
    return count;
  };
  parked.take = c => {
    if (!c || c.dead || c.st !== 0 || c.sp?.kind !== 'park' || !c.im) return false;
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3(), color = new THREE.Color(0xffffff);
    c.im.getMatrixAt(c.i, matrix); matrix.decompose(position, rotation, scale); c.im.getColorAt(c.i, color);
    const stolen = { model: c.model, x: c.x, y: c.y0, z: c.z, rot: c.rot, geometry: c.im.userData.streetNear || c.im.geometry, material: c.im.userData.viewMaterial || c.im.material, color, scale: [scale.x, scale.y, scale.z], length: c.sp.L * Math.abs(scale.z), width: c.sp.W * Math.abs(scale.x) };
    PARKED_TAKEN.add(c.slot);
    c.st = 'gone'; c.dead = true; gDel(c); poseInstance(c);
    return stolen;
  };
  parked.bump = (c, nx, nz, pen, rel, vx, vz, mv, quiet) => {
    if (c.st !== 0 || c.dead) return 0;
    if (rel * Math.min(1, mv / c.sp.m) >= (quiet ? 7 : c.sp.thr)) { launchParkV(c, nx, nz, rel, vx, vz, pen, quiet); return 2; }   // (a scooter does not launch a car, and a car scraping past one at walking speed only pushes it: it takes a ram, 7 m/s, to launch)
    const x = c.x - nx * pen * (mv / (mv + c.sp.m)), z = c.z - nz * pen * (mv / (mv + c.sp.m));
    if (inB(x, z)) return 0;
    c.x = x; c.z = z; c.x0 = x; c.z0 = z; c.y0 = gy(x, z);
    const k = cellK(x, z); if (k !== c.gk) { gDel(c); gAdd(c); } else notifyParking(k);
    grow(c); keepSlot(c);
    return 1;
  };
  // below the launch speed a parked car is pushed (the lapa and the car share the overlap by mass), unless a wall is behind it
  function nudgePark(c, nx, nz, pen, arm, pc) {
    const mv = c.sp.m, shV = 1 / (1 + mv), shP = mv / (1 + mv), x = c.x - nx * pen * shV, z = c.z - nz * pen * shV;
    if (inB(x, z)) { solid(pc, c, nx, nz, pen, arm); return; }
    solid(pc, c, nx, nz, pen * shP, arm);
    c.x = x; c.z = z; c.x0 = x; c.z0 = z; c.y0 = gy(x, z);
    const k = cellK(x, z); if (k !== c.gk) { gDel(c); gAdd(c); } else notifyParking(k);
    grow(c); keepSlot(c);
  }
  function stepPark(c, dt) {
    const f = c.fl, sp = c.sp;
    f.t += dt;
    const restY = 0.5 * (Math.abs(Math.sin(c.roll)) * sp.W * 0.9 + Math.abs(Math.sin(c.pitch)) * sp.L * 0.2);
    if (f.phase === 0) {   // in the air or sliding
      f.vy -= G * dt; f.y += f.vy * dt;
      if (inB(c.x + f.vx * dt * 3, c.z + f.vz * dt * 3)) { f.vx *= -0.3; f.vz *= -0.3; f.yaw *= -0.5; }   // a wall: back off it, as the loose props do (stepFly)
      c.x += f.vx * dt; c.z += f.vz * dt;
      c.h += f.yaw * dt; c.pitch += f.sp * dt; c.roll += f.sr * dt;
      const speed = hyp2(f.vx, f.vz);
      if (f.y <= restY) {
        f.y = restY;
        if (f.vy < -1.8) { f.vy = -f.vy * 0.42; f.vx *= 0.72; f.vz *= 0.72; f.yaw *= 0.6; f.sp *= 0.5; f.sr *= 0.55; f.bounces++; }
        else {
          f.vy = 0; const k = Math.exp(-2.4 * dt); f.vx *= k; f.vz *= k; f.yaw *= Math.exp(-3 * dt); f.sp *= Math.exp(-5 * dt); f.sr *= Math.exp(-5 * dt);
          if (speed < 0.6) { f.phase = 1; f.t = 0; c.roll = wrapPi(c.roll); c.pitch = wrapPi(c.pitch); }
        }
      }
      if (f.y < 1.2 && speed > 5 && f.chain < 3) {   // chain reaction: it hits the next parked car on the way
        const i0 = Math.floor(c.x / 8), j0 = Math.floor(c.z / 8);
        hunt: for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
          const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
          for (const o of lst) {
            if (o === c || o.st !== 0 || o.sp.kind !== 'park' || f.hit.has(o)) continue;
            const dx = o.x - c.x, dz = o.z - c.z, rr = (sp.L + o.sp.L) * 0.32;
            if (dx * dx + dz * dz > rr * rr) continue;
            f.hit.add(o);
            const k = (o.sp.m <= 1.3 ? 0.8 : 0.5) * (sp.m >= 1.5 ? 1.1 : 1), d = hyp2(dx, dz) || 1;
            startParkFly(o, (f.vx * 0.7 + dx / d * speed * 0.3) * k, (f.vz * 0.7 + dz / d * speed * 0.3) * k, (3.2 + speed * 0.25) * k, f.chain + 1, f.quiet);
            f.vx *= 0.55; f.vz *= 0.55; shoutAt(o);
            break hunt;
          }
        }
      }
      if (inB(c.x, c.z)) { c.x -= f.vx * dt; c.z -= f.vz * dt; f.vx *= -0.3; f.vz *= -0.3; }   // houses stop it
    } else if (f.phase === 1) {   // lying there for a moment, then it rights itself with a hop (and stays where it is)
      if (f.t > (Math.abs(c.roll) > 0.35 || Math.abs(c.pitch) > 0.35 ? 1.8 : 0.5)) { f.phase = 2; f.t = 0; f.r0 = c.roll; f.p0 = c.pitch; }
    } else {
      const u = Math.min(1, f.t / 0.7), e = u * u * (3 - 2 * u);
      c.roll = f.r0 * (1 - e); c.pitch = f.p0 * (1 - e); f.y = 0.45 * Math.sin(u * Math.PI);
      if (u >= 1) {   // parked again, here: it can be hit once more, and it is still here when its tile is built again
        c.st = 0; c.fl = null; c.roll = 0; c.pitch = 0; c.rot = c.rot0 = wrapPi(c.h);
        c.x0 = c.x; c.z0 = c.z; c.y0 = gy(c.x, c.z); gAdd(c);
        const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
        keepSlot(c); dirty.add(c);
        return;
      }
    }
    dirty.add(c);
  }
  function solid(pc, c, nx, nz, pen, arm) {
    pc.x += nx * pen; pc.z += nz * pen;
    const vn = pc.vx * nx + pc.vz * nz;
    if (vn < 0) {
      const j = -(1 + E) * vn / (1 + arm * arm / I_YAW);
      pc.vx += j * nx; pc.vz += j * nz; pc.w = clamp((pc.w || 0) + clamp(j * arm / I_YAW * 0.7, -1.6, 1.6), -3.2, 3.2);
      pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th);
    }
  }
  const slow = (pc, nx, nz, f) => { const vn = pc.vx * nx + pc.vz * nz; if (vn < 0) { pc.vx -= vn * nx * f; pc.vz -= vn * nz * f; pc.vf = pc.vx * Math.sin(pc.th) + pc.vz * Math.cos(pc.th); } };

  function junk(pc, c, nx, nz, vc) {
    const sp = c.sp;
    if (sp.kind === 'object') { yeet(c, nx, nz, vc, pc); stats.junk = (stats.junk || 0) + 1; return; }
    c.st = 'gone'; gDel(c); touch(c); stats.junk = (stats.junk || 0) + 1;
    if (sp.kind === 'bags') {
      spawnBags(c, sp.n, nx, nz, vc, pc, true);
      if (sp.mega) { spawnBoards(c, 3, nx, nz, vc, pc); spawnBottles(c, 4, nx, nz, vc, pc); spawnBits(c, 14, nx, nz, vc, pc); }
      else if (rnd() < 0.5) spawnBits(c, 4, nx, nz, vc, pc);
      slow(pc, nx, nz, sp.slow || 0.04);
    } else if (sp.kind === 'board') { spawnBoards(c, 3, nx, nz, vc, pc); slow(pc, nx, nz, 0.03); }
    else { spawnBits(c, 9, nx, nz, vc, pc); if (sp.bottles) spawnBottles(c, sp.bottles, nx, nz, vc, pc); }
  }
  function hit(pc, c, nx, nz, pen, arm) {
    const sp = c.sp, vc = -(pc.vx * nx + pc.vz * nz);
    if (sp.cafe) {
      cafe.push(c,-nx,-nz,vc,true);
      if (vc>0) slow(pc,nx,nz,sp.table ? .018 : .008);
      return;
    }
    const impact = vc > 0 ? Math.max(vc, .45*Math.hypot(pc.vx,pc.vz)) : 0;
    const snd = name => sfx(name, clamp(0.35 + vc / 14, 0.35, 1.2));   // louder with the speed of the blow
    const clang = () => snd(METAL[c.model] || 'metal-sign');
    switch (sp.kind) {
      case 'veh':
        if (c.st === 0 && vc >= sp.thr) { snd('crunch'); yeet(c, nx, nz, vc, pc); return; }
        break;
      case 'park':
        if (c.st === 0 && vc >= sp.thr) { snd('crunch'); launchPark(c, nx, nz, vc, pc, pen); return; }
        if (c.st === 0) { nudgePark(c, nx, nz, pen, arm, pc); return; }
        break;
      case 'scooter':
        if (c.st === 0 && vc >= (sp.fly)) { clang(); yeet(c, nx, nz, vc, pc); return; }
        if (c.st === 0 && impact >= sp.thr) {
          clang();
          // topple sideways, away from the side the lapa came from
          const rx = Math.cos(c.rot), rz = -Math.sin(c.rot), side = (nx * rx + nz * rz) > 0 ? -1 : 1;
          startFall(c, rx * side * -1 * -1, rz * side * -1 * -1, vc, 1.5, { lift: 0.3, slide: 0.2 });
          c.dx = rx * side; c.dz = rz * side; stats.scooters++; slow(pc, nx, nz, 0.15); return;
        }
        break;
      case 'bin':
        if (c.st === 0 && sp.fly && vc >= sp.fly) { clang(); spawnBags(c, sp.bags, nx, nz, vc, pc); yeet(c, nx, nz, vc, pc); stats.tipped++; return; }   // hard enough: the whole bin goes
        if (c.st === 0 && impact >= sp.thr) {
          clang(); startFall(c, nx, nz, vc, 1.57, { lift: 0.55, slide: 0.9 }); spawnBags(c, sp.bags, nx, nz, vc, pc); stats.tipped++; slow(pc, nx, nz, 0.12); return;
        }
        break;
      case 'bags': case 'board': case 'bits': case 'object':
        if (c.st === 0 && impact >= sp.thr) { snd(sp.kind === 'bags' ? 'rustle' : 'tock'); junk(pc, c, nx, nz, vc); return; }
        if (sp.kind !== 'object') return;    // soft: the lapa just drives through rubbish below the threshold
        break;
      case 'soft':   // a bush: through it, slowed, a puff of leaves
        if (c.st === 0 && vc >= sp.thr && simT - (c.tsoft || -9) > 1) { c.tsoft = simT; snd('rustle'); spawnLeaves(c, -nx, -nz); stats.soft = (stats.soft || 0) + 1; }
        slow(pc, nx, nz, 0.012); return;
      case 'hedge':   // a clipped hedge block: bursts into a puff of leaves and a few clumps, the gap stays for the session (the tile puts it back gone when it loads again)
        if (c.st === 0 && Math.hypot(vc, 0.55 * Math.sqrt(Math.max(0, pc.vx * pc.vx + pc.vz * pc.vz - vc * vc))) >= sp.thr) {   // effective speed: the glancing part counts too
          snd('rustle'); c.st = 'gone'; gDel(c); goneHedge.add(hedgeKey(c)); poseInstance(c);
          spawnLeaves(c, -nx, -nz, 30, 1); spawnLeaves(c, -nx, -nz, 7, 2.6); slow(pc, nx, nz, 0.12); stats.hedges = (stats.hedges || 0) + 1;
          if (!pc.remote) try { dispatchEvent(new CustomEvent('pd-fence', { detail: { x: c.x, z: c.z, kind: 'hedge' } })); } catch (err) { /* no events */ }
          return;
        }
        break;
      case 'tree':
        if (c.st === 0 && vc >= sp.thr) { snd('rustle'); startFall(c, nx, nz, vc, 1.5); spawnLeaves(c, -nx, -nz); stats.trees++; slow(pc, nx, nz, 0.4); return; }
        break;
      case 'bend': {
        if (c.st === 0 && sp.fly && vc >= sp.fly) { clang(); yeet(c, nx, nz, vc, pc); stats.bent++; return; }   // the light ones (signs on thin poles, the small bin) are torn out
        if (c.st === 0 && impact >= sp.thr) { clang(); startFall(c, nx, nz, impact, sp.tilt); stats.bent++; slow(pc, nx, nz, sp.drag ?? .18); return; }
        break;
      }
      default: break;
    }
    solid(pc, c, nx, nz, pen, arm);
  }

  // ---- dynamics
  const qd = new THREE.Quaternion(), ax = new THREE.Vector3(), mm = new THREE.Matrix4();
  function stepFly(c, dt) {
    c.vy -= G * dt;
    let nx = c.px + c.vx * dt, nz = c.pz + c.vz * dt;
    if (inB(nx, nz)) { c.vx *= -0.3; c.vz *= -0.3; nx = c.px; nz = c.pz; }
    c.px = nx; c.pz = nz; c.py += c.vy * dt;
    sweepDebris(c,nx,c.py,nz,c.vx,c.vz);
    const wl = c.w.length();
    if (wl > 1e-4) { qd.setFromAxisAngle(ax.copy(c.w).multiplyScalar(1 / wl), wl * dt); c.q.premultiply(qd); }
    const he = c.sp.he; mm.makeRotationFromQuaternion(c.q); const e = mm.elements;
    const low = Math.abs(e[1]) * he[0] + Math.abs(e[5]) * he[1] + Math.abs(e[9]) * he[2];
    const ground = gy(c.px, c.pz);
    if (c.py - low < ground) {
      c.py = ground + low;
      if (c.vy < 0) c.vy = -c.vy * 0.28;
      c.vx *= 0.82; c.vz *= 0.82; c.w.multiplyScalar(0.7);
      if (Math.abs(c.vy) < 1.1 && hyp2(c.vx, c.vz) < 2.2) c.settle = (c.settle || 0) + dt;
    }
    if (c.settle > 0.15) { // blend to the nearest resting pose
      c.vx *= 0.9; c.vz *= 0.9; c.vy = 0; c.w.set(0, 0, 0);
      let best = 0, sg = 1, bi = 1;
      for (let k = 0; k < 3; k++) { const v = Math.abs(e[k * 4 + 1]); if (v > best) { best = v; bi = k; sg = Math.sign(e[k * 4 + 1]) || 1; } }
      const axw = vA.set(e[bi * 4], e[bi * 4 + 1], e[bi * 4 + 2]).multiplyScalar(sg);
      qd.setFromUnitVectors(axw, up); const target = qd.multiply(c.q.clone());
      c.q.slerp(target, 0.15);
      c.py += (ground + he[bi] - c.py) * 0.2;
      if (best > 0.995 && hyp2(c.vx, c.vz) < 0.2) { // at rest: now a solid wreck
        const ghost = c.sp.ghost; c.st = 'rest'; c.x = c.px; c.z = c.pz; c.circ = [[0, 0, Math.max(he[0], he[2]) * 0.8]]; c.sp = { kind: 'solid', c: c.circ, he: he, hc: c.sp.hc }; if (!ghost) gAdd(c);
        const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
      }
    }
    dirty.add(c);
  }
  function stepFall(c, dt) {
    c.av += (3.2 + 5 * Math.sin(c.ang + 0.15)) * dt; c.ang += c.av * dt;
    if (c.ang >= c.tgt) { c.ang = c.tgt; c.st = 'down'; const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1); }
    dirty.add(c);
  }
  function stepDebris(dt) {
    for (const k in DEB) {
      const D2 = DEB[k];
      for (const b of D2.active) {
        if (b.rest || b.hidden) { D2.active.delete(b); continue; }
        b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (inB(b.x, b.z)) { b.x -= b.vx * dt; b.z -= b.vz * dt; b.vx *= -0.3; b.vz *= -0.3; }
        const g0 = gy(b.x, b.z) + (k === 'bag' ? (b.fruit ? .17 : .1) * b.s : k === 'board' ? 0.02 : 0.035);
        if (k === 'board') b.tilt += b.tv * dt;
        b.rot += b.spin * dt;
        if (b.y < g0) {
          b.y = g0; b.vy = -b.vy * (b.fruit ? .44 : k === 'bag' ? 0.3 : 0.25);
          const f = b.fruit ? Math.exp(-2.6*dt) : k === 'bottle' ? 0.985 : k === 'board' ? 0.9 : 0.7; b.vx *= f; b.vz *= f; b.spin *= 0.9;
          if (k === 'board') { b.tv *= 0.5; b.tilt += (Math.round(b.tilt / Math.PI) * Math.PI - b.tilt) * 0.3; }
          if (b.fruit) {
            // Follow the grade after the last bounce. Sample the gradient
            // intermittently, keeping the fixed physics ticks inexpensive.
            const speed = hyp2(b.vx,b.vz);
            if (Math.abs(b.vy)<.5) {
              b.vy = 0;
              if (speed<.22) b.rest=true;
              else if ((b.gradeIn-=dt)<=0) {
                b.gradeIn=.12;
                const h=g0-.17*b.s;
                b.vx+=clamp(h-gy(b.x+.4,b.z),-.06,.06)*2;
                b.vz+=clamp(h-gy(b.x,b.z+.4),-.06,.06)*2;
              }
            }
            b.rot=Math.atan2(b.vx,b.vz); b.roll+=speed*dt/(.17*b.s);
          } else if (k === 'bottle') { const sp = hyp2(b.vx, b.vz); b.roll += sp * dt / 0.035; if (sp > 0.05) b.rot = Math.atan2(b.vx, b.vz); if (sp < 0.12 && Math.abs(b.vy) < 0.5) b.rest = true; }
          else if (Math.abs(b.vy) < 0.6 && hyp2(b.vx, b.vz) < 0.8) { b.rest = true; if (k === 'board') b.tilt = Math.round(b.tilt / Math.PI) * Math.PI; }
        } else if (k === 'bottle') b.roll += 6 * dt;
        if (b.rest) D2.active.delete(b);
        b.dirty = true; D2.dirty = true;
      }
    }
    for (const l of liveLeaves) {
      if (l.age >= l.life) continue;
      l.age += dt; l.vy += (-2.2 - l.vy * 1.6) * dt; l.vx *= 1 - 0.8 * dt; l.vz *= 1 - 0.8 * dt;
      l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; l.rot += l.spin * dt;
      const g0 = gy(l.x, l.z) + 0.03; if (l.y < g0) { l.y = g0; l.vy = 0; l.spin *= 0.9; l.vx *= 0.8; l.vz *= 0.8; }
      leafDirty = true;
    }
  }
  let leafDirty = false;

  function reset(c) {
    broken.delete(c); const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1);
    if (c.st === 'rest' || c.st === 0 || c.gk !== undefined) gDel(c);
    if (c.sp.cafe) { c.y = c.y0; c.rot = c.rot0; c.sentX = c.sentZ = 0; }
    c.st = 0; c.x = c.x0; c.z = c.z0; c.sp = SPECS[c.model]; c.circ = c.sp.c; gAdd(c);
    for (const k in DEB) for (const b of DEB[k].items) if (b.owner === c) { b.owner = null; b.rest = true; b.hidden = true; b.dirty = true; DEB[k].dirty = true; }
    baseMatrix(c, mA); writeInstance(c);
  }

  function collidePlayer(pc, dt = 1 / 120) {
    stepLoose(dt);
    const sn = Math.sin(pc.th), cs = Math.cos(pc.th);
    collideCar(pc, sn, cs);
  }
  // what is flying, falling or lying broken moves on (also on foot, src/main.js, so things knocked over by a Sciarra's sweep land)
  function stepLoose(dt) {
    simT += dt;
    cafe.step(dt);
    if (dyn.length) for (let k = dyn.length - 1; k >= 0; k--) { const c = dyn[k]; if (c.st === 'fly') stepFly(c, dt); else if (c.st === 'fall') stepFall(c, dt); else if (c.st === 'pfly') stepPark(c, dt); }
    if (DEB.bag.active.size || DEB.board.active.size || DEB.bottle.active.size || liveLeaves.size) stepDebris(dt);
    if (broken.size && (++tick % 60) === 0 && camPos) {
      for (const c of broken) if (!c.dead && simT - c.tb > 25 && c.st !== 'fly' && c.st !== 'fall' && hyp2(c.x0 - camPos.x, c.z0 - camPos.z) > 80 && hyp2(c.x - camPos.x, c.z - camPos.z) > 80) reset(c);
    }
  }
  function collideCar(pc, sn, cs) {
    for (let sg = 1; sg >= -1; sg -= 2) {
      const a = sg * PAX, px = pc.x + sn * a, pz = pc.z + cs * a;
      const i0 = Math.floor((px - 4) / 8), i1 = Math.floor((px + 4) / 8), j0 = Math.floor((pz - 4) / 8), j1 = Math.floor((pz + 4) / 8);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
        for (let q = lst.length - 1; q >= 0; q--) {
          const c = lst[q]; if (!c || c.dead || c.st === 'down' || c.st === 'fall' || c.st === 'fly' || c.st === 'pfly' || c.st === 'gone') continue;
          // Two probes at 120 Hz. Reject whole footprints before evaluating
          // parked-car subcircles, and skip rotation for centred poles/trunks.
          const ss = c.s, circles = c.circ;
          const scale = SCALE_R.has(c.model) ? ss : 1;
          if (circles.length > 1 && circles === c.sp.c) {
            const reach = PR + c.sp.contactRadius * Math.max(1,scale);
            if (Math.abs(px-c.x)>reach || Math.abs(pz-c.z)>reach) continue;
          }
          let cr, sr;
          for (let k=0; k<circles.length; k++) {
            const circle=circles[k], ox=circle[0], oz=circle[1], rs=PR + circle[2]*scale;
            let wx=c.x, wz=c.z;
            if ((ox || oz) && c.st !== 'rest') {
              if (cr===undefined) { cr=Math.cos(c.rot); sr=Math.sin(c.rot); }
              wx+=ox*cr+oz*sr; wz+=-ox*sr+oz*cr;
            }
            let nx=px-wx, nz=pz-wz;
            const d2=nx*nx+nz*nz;
            if (d2 >= rs*rs) continue;
            let d=Math.sqrt(d2);
            if (pc.flying && pc.fy > c.y0 + (c.sp.H ?? (c.sp.he ? c.sp.hc+c.sp.he[1] : 4))*ss + .03) continue;
            if (d < 1e-4) { nx = sn; nz = cs; d = 1e-4; } else { nx /= d; nz /= d; }
            const arm = a * (cs * nx - sn * nz);
            const intact=c.st===0, closing=-(pc.vx*nx+pc.vz*nz);
            hit(pc, c, nx, nz, rs - d, arm);
            if (intact && c.st!==0) streetImpact(wx,wz,closing);
            break;
          }
        }
      }
    }
  }

  // called once per rendered frame: writes the matrices of everything that moved
  function flush(cam) {
    camPos = cam;
    if (dirty.size) {
      for (const d of dirty) { if (d.isInstancedMesh) d.instanceMatrix.needsUpdate = true; else poseInstance(d); }
      for (const d of dirty) if (d.isInstancedMesh) d.instanceMatrix.needsUpdate = true;
      dirty.clear();
    }
    for (const k in DEB) {
      const D2 = DEB[k]; if (!D2.dirty) continue;
      for (const b of D2.items) {
        if (!b.dirty) continue; b.dirty = false;
        if (b.hidden) { mA.makeScale(0, 0, 0); D2.im.setMatrixAt(b.idx, mA); continue; }
        qA.setFromAxisAngle(up, b.rot);
        if (k === 'board') qA.multiply(qB.setFromAxisAngle(vB.set(1, 0, 0), b.tilt)); else if (k === 'bottle' || b.fruit) qA.multiply(qB.setFromAxisAngle(vB.set(1, 0, 0), b.roll));
        mA.compose(vA.set(b.x, b.y, b.z), qA, sA.setScalar(b.s)); D2.im.setMatrixAt(b.idx, mA);
      }
      D2.im.instanceMatrix.needsUpdate = true; D2.dirty = false;
    }
    if (leafDirty) {
      let live = false;
      for (const l of liveLeaves) {
        if (l.age >= l.life) { liveLeaves.delete(l); if (!l.gone) { l.gone = true; mA.makeScale(0, 0, 0); leafPool.setMatrixAt(l.idx, mA); live = true; } continue; }
        l.gone = false; live = true;
        qB.setFromEuler(leafAngles.set(l.age * 3 + l.rot, l.rot, l.age * 2)); mA.compose(vA.set(l.x, l.y, l.z), qB, sA.setScalar(l.s * Math.min(1, (l.life - l.age) * 2)));
        leafPool.setMatrixAt(l.idx, mA);
      }
      leafPool.instanceMatrix.needsUpdate = true; if (!live) leafDirty = false;
    }
  }
  // tiles bring and take their colliders (c.im is the tile's instanced mesh for that model and cell)
  function registerSigns(entries) {
    const list=[], sp=SPECS.traffic_sign;
    for(const entry of entries) {
      if(!entry.post || !entry.mesh)continue;
      const {x,z,baseY:y,heading:rot,mesh:im,index:i}=entry;
      const c={model:'traffic_sign',im,i,x,y,z,rot,s:1,x0:x,y0:y,z0:z,rot0:rot,
        sp,circ:sp.c,st:0,panels:[entry]};
      for(const plate of entry.plates || []) if(plate.mesh)c.panels.push(plate);
      gAdd(c); nColl++; list.push(c);
    }
    if(list.length)return ()=>remove(list);
  }
  function add(list, meshOf) {
    for (const c of list) {
      c.im = meshOf[c.model + '|' + c.key];
      if (c.im) { gAdd(c); nColl++; if (c.model === 'hedge' && goneHedge.has(hedgeKey(c))) { c.st = 'gone'; gDel(c); poseInstance(c); } }
    }
  }
  function remove(list) {
    for (let n = list.length - 1; n >= 0; n--) {
      const c = list[n];
      if (!c.im) continue;   // add skipped this collider
      if (c.st === 'pfly') keepSlot(c);
      c.dead = true;
      if (c.gk !== undefined) gDel(c);
      if (dyn.length) { const i = dyn.indexOf(c); if (i >= 0) dyn.splice(i, 1); }
      if (broken.size) broken.delete(c);
      if (dirty.size) { dirty.delete(c); dirty.delete(c.im); }
      if (moved.size) moved.delete(c.im);
      nColl--;
    }
    for (const k in DEB) { const D2 = DEB[k]; for (const b of D2.items) if (b.owner && b.owner.dead && !b.hidden) { b.owner = null; b.rest = true; b.hidden = true; b.dirty = true; D2.dirty = true; } }
  }
  // The chase camera's pull-in (src/player/vehicle.js): where along the car -> camera segment does a prop that stands tall enough to hide the car get in the way?
  // 1 = clear. Trunks, poles, kiosks and shelters count (a thin one at least 0.35 m wide, so a lamp post is seen to cross the view); low things (bins, cars, benches,
  // hedges) and anything knocked over do not. Props the car is touching are ignored: they are in the picture anyway. Reads the collision grid, no allocation.
  const TALL = new Set(['cypress', 'cypress_b', 'jacaranda', 'holm_b', 'plane_b', 'plane_bare_b', 'pine_b', 'kiosk', 'shelter', 'monument', 'monument_s', 'phone', 'ficus', 'tree', 'holm', 'orange', 'pine', 'plane', 'plane_bare', 'aleppo', 'palm_fan_a', 'palm_fan_b', 'palm_fan_c', 'palm_date_a', 'palm_date_b', 'lamp_pole', 'utility_pole', 'candelabra', 'signal', 'busstop', 'signal_arm', 'billboard']);
  function occlude(x0, z0, x1, z1) {
    const rx = x1 - x0, rz = z1 - z0, L2 = rx * rx + rz * rz; if (L2 < 1e-6) return 1;
    let tMin = 1;
    const i0 = Math.floor(Math.min(x0, x1) / 8), i1 = Math.floor(Math.max(x0, x1) / 8), j0 = Math.floor(Math.min(z0, z1) / 8), j1 = Math.floor(Math.max(z0, z1) / 8);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) {
        const c = lst[q]; if (!c || c.dead || c.st !== 0 || !TALL.has(c.model)) continue;
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        for (const [ox, oz, r0] of c.circ) {
          const r = Math.max(0.35, SCALE_R.has(c.model) ? r0 * c.s : r0);
          const wx = c.x + ox * cr + oz * sr, wz = c.z - ox * sr + oz * cr;
          const ax = wx - x0, az = wz - z0;
          if (ax * ax + az * az < (r + 1.2) * (r + 1.2)) continue;   // beside the car
          const tc = (ax * rx + az * rz) / L2; if (tc <= 0) continue;
          const px = ax - rx * tc, pz = az - rz * tc, d2 = px * px + pz * pz; if (d2 >= r * r) continue;
          const t = tc - Math.sqrt((r * r - d2) / L2); if (t > 0 && t < tMin) tMin = t;
        }
      }
    }
    return tMin;
  }
  // is there a prop of one of these models (a Set) within r metres of a spot: the crowd of the beaches keeps its sunbathers off the sunbeds and the umbrella poles (src/streetlife/pedestrians.js)
  // a Sciarra opens its ring (src/sciarra/sfida.js): everything loose standing in the circle (parked cars, scooters, bins, bags, boards, small objects) is knocked out of it,
  // outward from the centre at v m/s, as if the lapa had hit it. Parked cars go quietly (no police chaos: nobody drove into them). Fixed things (trees, poles, benches) stay
  const SWEEP = new Set(['veh', 'park', 'scooter', 'bin', 'bags', 'board', 'bits', 'object']);
  function sweep(x, z, r, v = 10) {
    let n = 0; const got = [];
    for (let i = Math.floor((x - r - 4) / 8); i <= Math.floor((x + r + 4) / 8); i++) for (let j = Math.floor((z - r - 4) / 8); j <= Math.floor((z + r + 4) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (const c of lst) if (c && !c.dead && c.st === 0 && c.sp && (SWEEP.has(c.sp.kind) || (c.sp.kind === 'bend' && c.sp.fly)) && hyp2(c.x - x, c.z - z) < r + (c.sp.kind === 'park' || c.sp.kind === 'veh' ? 2 : 0.6) && !got.includes(c)) got.push(c);
    }
    for (const c of got) {
      let nx = x - c.x, nz = z - c.z, d = hyp2(nx, nz); if (d < 1e-3) { nx = 1; nz = 0; d = 1; } nx /= d; nz /= d;
      const pc = { x, z, th: Math.atan2(-nx, -nz), vx: -nx * v, vz: -nz * v, vf: v, vy: 0 };
      if (c.sp.kind === 'park') { if (v >= c.sp.thr) launchParkV(c, nx, nz, v, pc.vx, pc.vz, 0.1, true); else continue; }
      else hit(pc, c, nx, nz, 0.1, 0);
      n++;
    }
    return n;
  }
  // a Sciarra's ring space is cleared of vehicles (src/sciarra/sfida.js; the owner, 10 Dec 2026: "clean the fight ring from all vehicles"): the parked cars and scooters
  // within r of a spot are hidden where they stand (most are too heavy for sweep() to push), and the function returned (null when there were none) puts back those whose tile is still there
  const CLEAR = new Set(['park', 'veh', 'scooter']);
  function clearVehicles(x, z, r, loose) {   // loose: everything sweep() would push goes too (tables, umbrellas, bins: knocked away they landed in front of the fight's camera; the owner, 11 Dec 2026)
    const got = [];
    for (let i = Math.floor((x - r - 4) / 8); i <= Math.floor((x + r + 4) / 8); i++) for (let j = Math.floor((z - r - 4) / 8); j <= Math.floor((z + r + 4) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (const c of lst) if (c && !c.dead && c.st === 0 && c.im && c.sp && (CLEAR.has(c.sp.kind) || (loose && (SWEEP.has(c.sp.kind) || (c.sp.kind === 'bend' && c.sp.fly)))) && hyp2(c.x - x, c.z - z) < r + 2) got.push(c);
    }
    if (!got.length) return null;
    for (const c of got) { c.st = 'gone'; gDel(c); poseInstance(c); }
    return () => { for (const c of got) if (!c.dead && c.st === 'gone') { c.st = 0; gAdd(c); poseInstance(c); } };
  }
  function nearModel(x, z, r, models) {
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) { const c = lst[q]; if (c && !c.dead && c.st === 0 && models.has(c.model) && (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z) < r * r) return true; }
    }
    return false;
  }
  // is any solid prop (a parked car, a bin, a tree, a bench, a stall) within r metres of a spot: the folk dancers look for a bare patch of paving (src/streetlife/dancers.js)
  // anything that stays put (trees, poles, bollards, kiosks, fountains, benches bolted... everything sweep() would not move) within r of a spot: a Sciarra's ring is never opened on one
  function fixedWithin(x, z, r) {
    for (let i = Math.floor((x - r - 4) / 8); i <= Math.floor((x + r + 4) / 8); i++) for (let j = Math.floor((z - r - 4) / 8); j <= Math.floor((z + r + 4) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) {
        const c = lst[q]; if (!c || c.dead || c.st === 'gone' || !c.circ || (c.sp && (SWEEP.has(c.sp.kind) || (c.sp.kind === 'bend' && c.sp.fly)))) continue;
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        for (let k = 0; k < c.circ.length; k++) { const o = c.circ[k], wx = c.x + o[0] * cr + o[1] * sr, wz = c.z - o[0] * sr + o[1] * cr, rr = r + o[2]; if ((wx - x) * (wx - x) + (wz - z) * (wz - z) < rr * rr) return true; }
      }
    }
    return false;
  }
  function solidWithin(x, z, r) {
    for (let i = Math.floor((x - r - 4) / 8); i <= Math.floor((x + r + 4) / 8); i++) for (let j = Math.floor((z - r - 4) / 8); j <= Math.floor((z + r + 4) / 8); j++) {
      const lst = grid.get(cellIJ(i, j)); if (!lst) continue;
      for (let q = 0; q < lst.length; q++) {
        const c = lst[q]; if (!c || c.dead || c.st === 'gone' || !c.circ) continue;
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        for (let k = 0; k < c.circ.length; k++) { const o = c.circ[k], wx = c.x + o[0] * cr + o[1] * sr, wz = c.z - o[0] * sr + o[1] * cr, rr = r + o[2]; if ((wx - x) * (wx - x) + (wz - z) * (wz - z) < rr * rr) return true; }
      }
    }
    return false;
  }
  // Reuses the prop collision grid and simplified circles; parked vehicles use
  // their full footprint so the gaps between their vehicle collision circles
  // cannot be walked through. `query` tests exit points without moving them.
  function collideFoot(p, radius = FOOT_RADIUS, query = false, ignore = null, jump = 0) {
    let hit = false;
    const i0 = Math.floor((p.x - 4) / 8), i1 = Math.floor((p.x + 4) / 8), j0 = Math.floor((p.z - 4) / 8), j1 = Math.floor((p.z + 4) / 8);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = grid.get(cellIJ(i, j)); if (!list) continue;
      for (const c of list) {
        if (!c || c === ignore || !c.sp || !c.circ || c.dead || c.st === 'gone' || c.st === 'down' || c.st === 'fly' || c.st === 'pfly' || c.st === 'fall') continue;
        // y0 is the ground position used by baseMatrix and updated when a
        // parked vehicle is moved; a settled airborne prop instead uses py.
        // Only apply the floor filter when the caller provides a known height.
        if (c.sp.cafe && jump > c.sp.H*c.s) continue;
        const propY = c.sp.cafe ? c.y : c.st === 'rest' && Number.isFinite(c.py) ? c.py : c.y0;
        if (Number.isFinite(p.footY) && Number.isFinite(propY) && Math.abs(p.footY - propY) > 2.6) continue;
        const kind = c.sp.kind;
        if (kind === 'soft' || kind === 'bags' || kind === 'board' || kind === 'bits') continue;
        if (kind === 'park' && c.st === 0 && c.sp.L && c.sp.W) {
          if (footBox(p, c.x, c.z, c.rot, c.sp.L * c.s, c.sp.W * c.s, radius, query)) { hit = true; if (query) return true; }
          continue;
        }
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot);
        for (const [ox, oz, r0] of c.circ) {
          const scale = c.st === 'rest' ? 0 : 1, wx = c.x + (ox * cr + oz * sr) * scale, wz = c.z + (-ox * sr + oz * cr) * scale;
          const dx = p.x - wx, dz = p.z - wz, d = Math.hypot(dx, dz), r = radius + r0 * (SCALE_R.has(c.model) ? c.s : 1);
          if (d < r) {
            hit = true; if (query) return true;
            if (c.sp.cafe && d > 1e-6) cafe.push(c,-dx/d,-dz/d,-(dx*p.vx+dz*p.vz)/d);
            const push = Math.min(r - d, FOOT_MAX_PUSH);
            if (d > 1e-6) { p.x += dx / d * push; p.z += dz / d * push; }
            else p.x += push;
          }
        }
      }
    }
    return hit;
  }
  // Debug only: the callback receives the same simplified colliders as the
  // pedestrian solver. No objects are collected or allocated during gameplay.
  function debugFootNear(x, z, range, emit) {
    const r2 = range * range;
    for (let i = Math.floor((x - range - 4) / 8); i <= Math.floor((x + range + 4) / 8); i++) for (let j = Math.floor((z - range - 4) / 8); j <= Math.floor((z + range + 4) / 8); j++) {
      const list = grid.get(cellIJ(i, j)); if (!list) continue;
      for (const c of list) {
        if (!c || !c.sp || !c.circ || c.dead || c.st === 'gone' || c.st === 'down' || c.st === 'fly' || c.st === 'pfly' || c.st === 'fall') continue;
        const kind = c.sp.kind;
        if (kind === 'soft' || kind === 'bags' || kind === 'board' || kind === 'bits') continue;
        if ((c.x - x) ** 2 + (c.z - z) ** 2 > r2) continue;
        if (kind === 'park' && c.st === 0 && c.sp.L && c.sp.W) {
          emit('box', c.x, c.z, c.rot, c.sp.L * c.s, c.sp.W * c.s, c);
          continue;
        }
        const cr = Math.cos(c.rot), sr = Math.sin(c.rot), k = c.st === 'rest' ? 0 : 1;
        for (const [ox, oz, r0] of c.circ) emit('circle', c.x + (ox * cr + oz * sr) * k, c.z + (-ox * sr + oz * cr) * k, 0, SCALE_R.has(c.model) ? r0 * c.s : r0, 0, c);
      }
    }
  }
  const slaps = streetSlap({grid, cellIJ, scaleR:SCALE_R, hit, cafe, impact:streetImpact});
  return { slaps, cafe, registerSigns, collidePlayer, stepLoose, sweep, watchParking, clearVehicles, collideFoot, debugFootNear, flush, stats, add, remove, count: () => nColl, grid, occlude, throwPiece, lump, nearModel, solidWithin, fixedWithin };
}

// ------------------------------------------------------------------ district tables (zones come from src/city/districts.js zoneAt)
// squalor 0..1 by zone where the centro's street-name rules do not apply
const ZONE_SQ = { zen: 0.95, cep: 0.72, viaLib: 0.18, lido: 0.2, mondello: 0.25, sferra: 0.38, valdesi: 0.3, favorita: 0.3, rural: 0.3, brancaccio: 0.66, noce: 0.6, zisa: 0.6, borgoV: 0.7, villabate: 0.5, monrealeOld: 0.55, monreale: 0.4, isola: 0.45, bellolampo: 0.35, belmonte: 0.5, capaci: 0.45, borgata: 0.4, oreto: 0.65, porto: 0.7, brin: 0.6, corsoMille: 0.55, sperone: 0.55 };
// "effective distance from the old centre" (m) outside 1.1 km: drives how thickly cars, scooters and lanterns are set
const ZONE_DIST = { viaLib: 850, sacco: 900, resut: 1000, fiera: 1000, politeama: 800, stazione: 900, noce: 1000, zisa: 1000, borgoV: 900, villabate: 1000, monrealeOld: 900, monreale: 1000, isola: 1100, bellolampo: 1700, belmonte: 1000, capaci: 1100, borgata: 1300, oreto: 1000, brancaccio: 1100, corsoMille: 1000, sperone: 1000, zen: 1000, cep: 1200, mondello: 1000, lido: 900, sferra: 1100,
  valdesi: 1300, uditore: 1300, rigano: 1300, periph: 1400, vsr: 1400, medaglie: 1400, cepsga: 1400, rural: 3200, favorita: 2600, porto: 1800, brin: 1800, acquasanta: 1200, arenella: 1300, tn: 1300 };
const ZONE_CARS = { rural: 0.3, favorita: 0.4, porto: 0.5, brin: 0.4, lido: 1.25, mondello: 1.25, viaLib: 1.3, sacco: 1.2, zen: 0.9, sferra: 1.1, villabate: 1.15, monrealeOld: 1.3, monreale: 1.2, isola: 1.0, bellolampo: 0.5, belmonte: 1.25, capaci: 1.1, borgata: 0.9 };
// Cohesive fabrics per terrace. Keep the same random draws as independent
// parasols so a colour change never shuffles the rest of a streamed tile.
const SHORE_CLOTH = ['#21668e','#438b95','#f2eee0','#d1e2d9'];
const AVENUE_CLOTH = ['#27483f','#614035','#dccdb4','#f0ebdd'];
const OLD_CLOTH = ['#993622','#cb8431','#f2d895','#efe1c7'];
const CAFE_CLOTH = {
  lido:SHORE_CLOTH, mondello:SHORE_CLOTH, valdesi:SHORE_CLOTH, sferra:SHORE_CLOTH, porto:SHORE_CLOTH, isola:SHORE_CLOTH,
  viaLib:AVENUE_CLOTH, politeama:AVENUE_CLOTH, roma:AVENUE_CLOTH, resut:AVENUE_CLOTH,
  centro:OLD_CLOTH, borgoV:OLD_CLOTH, monrealeOld:OLD_CLOTH, zisa:OLD_CLOTH,
};
const CAFE_OUT = { viaLib: 0.85, lido: 0.9, mondello: 0.9, politeama: 0.8, valdesi: 0.7, sferra: 0.7, villabate: 0.6, monrealeOld: 0.5, monreale: 0.4, isola: 0.6, bellolampo: 0.2, belmonte: 0.4, capaci: 0.5, borgata: 0.3 };   // share of cafes with tables outside
const LIDO_UMB = ['#ffcb23','#ffce32','#f6b928','#ffd734','#f5b92c','#f7c030'];
const BEACH_UMB = ['#e8e4d8', '#2f6fb0', '#d9482a', '#e6c040', '#2a8a8a', '#f2f2ee', '#d9588a', '#1f4f8a'];

// Parked cars: instanced in 100 m cells (a 500 m tile is hundreds of them: the distance cull has to be fine), and the ones the lapa moved are
// remembered for the session by their slot (tile and original spot): tile key + ':' + x + ',' + z  ->  { x, z, h } where they stand now.
const CELL_OF = { panda: 100, punto: 100, smart: 100, van: 100, spr: 125 };   // (the 2D weeds are many and small: smaller cells, so the far ones are not drawn)
// A roadside ficus can otherwise keep a 250 m grove at full detail.
// Keep nearby crowns detailed and let viewBatches combine the smaller cells.
CELL_OF.ficus = 62.5;
MODELS.ficus.d1 = 80;
MODELS.ficus.d2 = 180;
// beyond this distance (m, to the cell's nearest instance) a mesh stops drawing into the shadow map (the shadow pass doubles what it draws). Parked cars at 60 m; [perf pass] so do the
// things narrower than about a metre (their shadow is one to three texels of the 1024 map there, 0.31 m each, and the cell is still drawn), and the ones up to two metres at 80 m.
const SHADOW_D = { panda: 60, punto: 60, smart: 60, van: 60,
  utility_pole: 60, bollard: 60, hydrant: 60, phone: 60, postbox: 60, cabinet: 60, bin_small: 60, fontanella: 60, litter0: 60, litter1: 60, litter_cafe: 60, cardboard: 60, mwaste0: 60, mwaste1: 60, mcrates: 60, busstop: 60,
  bag_pile0: 80, bag_pile1: 80, bag_pile2: 80, bag_pile3: 80, bin_big: 80, bin_over: 80, scooter: 80, cafe_table: 80, cafe_table_b: 80, cafe_chair: 80, cafe_chair_b: 80, cassaro_high: 80, bench: 80, stall_table: 80, planter0: 60, planter1: 60, planter2: 60, pot0: 50, pot1: 50, pot2: 60, pot3: 60 };
const PARKED_MOVED = new Map();
const PARKED_TAKEN = new Set();
// The traffic's side (src/traffic/traffic.js): parked cars as obstacles beside its lanes, and what happens when a vehicle runs into one.
//   near(x, z, r, out)  fills `out` (the caller's own scratch array) with the parked cars (standing, not flying) in the grid cells within r and returns how many: car.x, car.z, car.rot (nose direction), car.sp.L / W / m / c
//   bump(car, nx, nz, pen, rel, vx, vz, mv, quiet)  a vehicle of mass mv overlaps `car` by pen, (nx, nz) pointing from the parked car to the vehicle, closing at rel m/s
//     with velocity (vx, vz): 0 nothing, 1 the car was pushed (share of the overlap by mass), 2 it was launched (quiet: raises no police chaos)
export const parked = { near() { return 0; }, bump() { return 0; }, take() { return false; } };

// Measuring hook (tools: outskirts tree audit): when globalThis.__treeAudit is an array, every tree the tile puts is recorded [tile, model, x, z, scale, rule]; the rule is the line of the placing call.
function auditTree(tk, model, x, z, s, stack) {
  const rule = stack.includes('\n') ? stack.split('\n').filter(l => /props\.js/.test(l)).map(l => (l.match(/:(\d+):\d+\)?$/) || [])[1]).filter(Boolean).join('>') : stack;
  globalThis.__treeAudit.push([tk, model, x, z, s, rule]);
}
// ------------------------------------------------------------------ one source of props = one 500 m tile
// generate() is a generator: it yields now and then so the caller can spread the work over frames (BUD.over()).
// S describes the tile: ctx, data layers (roads, curbs, asphalt, paving, sand, areas, P = OSM furniture), idx (building index), densities.
function* generate(S, BUD) {
  const { raisedMask: worldRaised, CURB } = S.ctx;
  // All procedural decisions must use the owning tile's surfaces. Near
  // seams even a bench at the end of a cafe row can sample an unloaded
  // neighbour, shift the random stream and change later collisions.
  const raisedMask = (x, z) => S.inBounds(x, z) && worldRaised(x, z);
  const P = S.P;
  S.fences = (yield* placeWallsIter(S.fenceIn, S.fenceCtx, undefined, BUD.over, S.tk)) || [];   // (placed here and not in tileSource: a tile's walls took 170 ms at a 4x CPU slowdown, and the fences of the tile may have made them already)
  S.fences = openGates(S.fences, S.tk);
  const CW = carriageway(S.asphalt, S.asphaltN, S.aoi);
  const onCrossing = crossingGap(S.fenceCtx, CW, S.aoi);
  const inChannel = channelClearance(S.fenceCtx);
  const onRails = tramClearance(S);
  // Local axes of the civic doorways in lmc-civic-extra.js. Keep a
  // walkable gap at the kerb. Sample and reserve each candidate normally
  // so the rest of the tile retains its original random sequence.
  const entrance = S.x0===-500 && S.z0===500 ? [-146.35,747.8,.20681,.97838,3.35]
    : S.x0===500 && S.z0===0 ? [919.6,399.95,-.84775,.53039,3.35]
    : S.x0===500 && S.z0===-500 ? [594.8,-199,.93655,.35052,9.25] // Piazza Marina terrace
    : S.x0===0 && S.z0===0 ? [380.15,174.5,-.91884,-.39463,6.05] : null; // theatre
  function civicApron(x,z,park=false){
    const dx=x-entrance[0], dz=z-entrance[1], depth=dx*entrance[2]+dz*entrance[3];
    return depth>-.8 && depth<(park?6.4:4) && Math.abs(dx*entrance[3]-dz*entrance[2])<(park?entrance[4]-.25:entrance[4]);
  }
  // Swept stone aprons at Porta Felice.
  const nearFelice = S.x0<895 && S.x1>858 && S.z0< -411 && S.z1> -460;
  function feliceApron(x,z) {
    const dx=x-875.8, dz=z+435.98;
    const side=Math.abs(.471*dx+.882*dz), depth=.882*dx-.471*dz;
    return side>3.25 && side<19.7 && depth> -7.9 && depth<12.5;
  }
  const noPlants = plantingMask(S.fenceCtx, S.x0, S.z0);
  const rand = rng(S.seed);
  const R = (a, b) => a + rand() * (b - a);
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  const wpick = (items) => { let t = items.reduce((s, i) => s + i[1], 0), r = rand() * t; for (const [v, w] of items) { if ((r -= w) <= 0) return v; } return items[0][0]; };
  const inBounds = S.inBounds, DEN = S.den;
  const gy = (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0);

  // ---------- instance buckets
  const colls = [];
  const buckets = {};
  const stats = {};
  const res = { buckets, colls, stats, decals: [], rails: null, wires: null };
  // Keep the pavement outside the display windows clear. Check only the
  // affected tiles, before registering either a prop or its collision.
  const manci = MANCI_SITES.flatMap(({lat,lon,rx,rz,approach}) => {
    const [x,z] = proj(lat,lon);
    return x>S.x0-12 && x<S.x1+12 && z>S.z0-12 && z<S.z1+12 ? [{x,z,rx,rz,approach}] : [];
  });
  // Keep space for the fixed food Apes and the customer at each hatch.
  const foodVans=Object.values(FOOD_VANS).filter(([x,z])=>
    x>S.x0-8 && x<S.x1+8 && z>S.z0-8 && z<S.z1+8);
  const foodDoors=Object.values(FOOD_DOORS).filter(([x,z])=>
    x>S.x0-10 && x<S.x1+10 && z>S.z0-10 && z<S.z1+10);
  function put(model, x, y, z, rot = 0, s = 1, col = null) {
    const m = MODELS[model]; if (!m) return;
    if (TREE_LIKE.has(model) && (inChannel?.(x,z) || onCrossing?.(x,z))) return;
    // Reject only the final placement. Preserve street seeds and occupancy.
    if (noPlants && model.startsWith('rubble') && noPlants(x, z, true)) return;
    if (noPlants && (TREE_LIKE.has(model) || model === 'shrub' || model === 'macchia' || model === 'spr') && noPlants(x,z)) return;
    if (propBlocked(x, z, 1.6, TREE_LIKE.has(model) || model === 'macchia' || model === 'shrub')) return;   // (decided as anywhere else, only not put)
    const sp = SPECS[model], park = sp && sp.kind === 'park', slot = park ? S.tk + ':' + Math.round(x) + ',' + Math.round(z) : null;
    if (entrance && (park || sp?.kind==='bags' || sp?.kind==='bin' || model==='cardboard' ||
        model.startsWith('dump_')) && civicApron(x,z,park)) return;
    if (nearFelice && (sp?.kind==='bags' || sp?.kind==='bin') && feliceApron(x,z)) return;
    if (foodVans.length) {
      for (const [cx,cz,yaw] of foodVans) {
        const dx=x-cx, dz=z-cz;
        if (dx*dx+dz*dz>64) continue;
        if (sp?.kind==='bags' || sp?.kind==='bin' || model.startsWith('dump_')) return;
        const a=dx*Math.sin(yaw)+dz*Math.cos(yaw), d=dx*Math.cos(yaw)-dz*Math.sin(yaw);
        const pad=park?2.45:.52;
        if (Math.abs(a)<1.7+pad && d> -2.1-pad && d<.82+pad) return;
      }
    }
    if (foodDoors.length && (park || sp?.kind==='bags' || sp?.kind==='bin' ||
        /^(cafe_table|umbrella|bench|planter|mega|cardboard|awning|bin_|shrub)/.test(model))) {
      for (const [cx,cz,nx,nz,w] of foodDoors) {
        const along=Math.abs((x-cx)*nz-(z-cz)*nx), depth=(x-cx)*nx+(z-cz)*nz;
        if (depth>-.9 && depth<(model==='umbrella'?6:4) && along<(depth<1.8||model==='umbrella'?w/2+.5:2.1)) return;
      }
    }
    if (manci.length && (park || model==='shrub' || sp?.kind==='bin' || sp?.kind==='bags' ||
        /^(cafe_table|umbrella|bench|planter|mega|cardboard|awning|bin_)/.test(model))) {
      for (const door of manci) {
        const dx=x-door.x, dz=z-door.z;
        const along=dz*door.rx-dx*door.rz, depth=dx*door.rx+dz*door.rz;
        if (depth>-2.6 && depth<(door.approach ?? (park?4.5:3.6)) && along>-7.8 && along<5) return;
      }
    }
    // Beta has its own tables on Via Malta and a doorway on Piazza Borsa.
    // Project onto the wall and its normal so the neighbouring cafe keeps
    // its seating. Filter after random choices, before adding collisions.
    if (x>284 && x<304 && z>-36 && z<-21 &&
        (model==='cafe_table'||model==='cafe_table_b'||model==='umbrella'||model==='bench'||model.startsWith('planter'))) {
      const dx=x-296.7, dz=z+30.8, along=.445*dx+.896*dz, out=.896*dx-.445*dz;
      const malta=-.891*dx+.463*dz, depth=-.463*dx-.891*dz;
      if (malta>-.3 && malta<10.5 && depth>0 && depth<3.2) return;
      if (along>-.3 && along<4.6 && out>0 && out<3.2) return;
    }
    // Leave the Zsa Zsa gate and its delivery bay clear of generated cars.
    if (park && (x + 2165) ** 2 + (z + 1499) ** 2 < 5.5 ** 2) return;
    if (park && PARKED_TAKEN.has(slot)) return;
    if (sp?.kind === 'bags' || model.startsWith('mega') || model === 'cardboard') {
      if (nearStall(x, z, model.startsWith('mega') ? 5.5 : 2.4)) return;
    }
    // Raised tram beds can look like a pavement to the bin and bag
    // generators. Filter final placement only, keeping the seeded sequence
    // and occupancy intact. Leave scripted dumps and loose physics alone.
    if ((sp?.kind === 'bin' || model === 'bin_small' || (sp?.kind === 'bags' && !sp.mega)) &&
        onRails?.(x, z)) return;
    // Keep generated waste out of store entrances. Reject only the final
    // placement, preserving the tile's random sequence and occupancy.
    if (res.smk && (sp?.kind === 'bags' || model.startsWith('dump_') || model.startsWith('mega') || model === 'cardboard')) {
      const doors = res.smk.fronts, reach = model.startsWith('mega') ? 5.5 : 2.6;
      for (let i=0; i<doors.length; i+=6) {
        const dx = x-doors[i], dz = z-doors[i+2], nx = doors[i+3], nz = doors[i+4];
        const depth = dx*nx+dz*nz;
        if (depth >= -.3 && depth < reach && Math.abs(dx*nz-dz*nx) < reach) return;
      }
    }
    if (globalThis.__treeAudit && TREE_LIKE.has(model)) auditTree(S.tk, model, x, z, s, new Error().stack);   // (measuring hook of tools: nothing runs without it)
    if (park) {   // a parked car the lapa knocked somewhere stays there for the session, also when its tile is built again
      const mv = PARKED_MOVED.get(slot), my = mv ? gy(mv.x, mv.z) : NaN;
      if (mv && my === my) { x = mv.x; z = mv.z; y = my; rot = mv.h; }
    }
    const b = (buckets[model] ||= new Map()), cell = CELL_OF[model] || S.cell, key = Math.floor(x / cell) * 4096 + Math.floor(z / cell);
    let e = b.get(key); if (!e) b.set(key, e = { m: [], c: [] });
    e.m.push(x, y, z, rot, s);
    if (m.tint) e.c.push(col ? col.r : 1, col ? col.g : 1, col ? col.b : 1);
    stats[model] = (stats[model] || 0) + 1;
    if (sp) colls.push({ model, key, i: e.m.length / 5 - 1, x, y, z, rot, s, sp, st: 0, im: null, dead: false, gk: undefined, circ: sp.c, x0: x, z0: z, y0: y, rot0: rot, slot });
    if (sp?.table) placeSeats(put, model, x, y, z, rot, s);
    return true;
  }

  // The woods of the forest tiles (src/city/world.js buildTrees decides where they stand): the same species models, the same three levels as every other tree. Not collidable, no random numbers taken.
  if (S.woods) {
    const MODEL = ['aleppo', 'pine', 'holm', 'holm_b', 'palm_fan_c', 'palm_fan_a', 'palm_fan_b', 'palm_date_b', 'cypress', 'cypress_b', 'ficus'], W = S.woods;
    for (let i = 0; i < W.length; i += 9) {
      let model = MODEL[W[i]]; const x = W[i + 1], z = W[i + 3];
      if (inChannel?.(x,z) || noPlants?.(x,z) || onCrossing?.(x,z)) continue;
      if (model.startsWith('palm') && onPellegrino(x, z)) model = 'pine';   // no palms on Monte Pellegrino
      if (model === 'pine' && hash3(x * 0.73, z * 0.41, 3.7) < 0.5) model = 'pine_b';
      if (globalThis.__treeAudit) auditTree(S.tk, model, x, z, W[i + 5], 'woods');
      const b = (buckets[model] ||= new Map()), cell = CELL_OF[model] || S.cell, key = Math.floor(x / cell) * 4096 + Math.floor(z / cell);
      let e = b.get(key); if (!e) b.set(key, e = { m: [], c: [] });
      e.m.push(x, W[i + 2], z, W[i + 4], W[i + 5]); e.c.push(W[i + 6], W[i + 7], W[i + 8]);
      stats[model] = (stats[model] || 0) + 1;
      if ((i % 900) === 0 && BUD.over()) yield;
    }
  }
  const bl = S.idx.bl, own = bl.slice(0, S.ownCount), inB = S.idx.inB, nearWall = S.idx.nearWall, wallWithin = S.idx.wallWithin;
  // a 2D plant (SPRITES): k scales its size, t1..t3 (0..1) vary its colour a little, warmer or greener or paler
  // the sea and its beaches: nothing of the lots grows there (the sea floor is ground too, to the generator: weeds and scrub stood out of the water off the Arenella).
  // Ground under 1.6 m is shore or sea bed (the terrain's own rule, src/city/terrain-task.js), and the sand polygons are the beaches.
  const sandBox = (S.sand || []).map(r => { const pts = pairs(r); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const v of pts) { if (v[0] < x0) x0 = v[0]; if (v[0] > x1) x1 = v[0]; if (v[1] < z0) z0 = v[1]; if (v[1] > z1) z1 = v[1]; } return { pts, x0, z0, x1, z1 }; });
  const shore = (x, z) => { if (groundY(x, z) < 1.6) return true; for (const q of sandBox) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inPoly(q.pts, x, z)) return true; return false; };
  // (on bare ground a weed stands 0.2 m lower: the terrain is drawn that far under the ground the game answers, src/city/terrain-task.js, and a plant at the answered height hung in the air)
  // put copies the colour immediately. Reuse it instead of allocating
  // a temporary THREE.Color for each tuft. The fourth field carries a
  // sprite index rather than a rotation, since these face the camera.
  const plantColour=new THREE.Color();
  const spr = (kind,x,z,k,t1,t2,t3,tan) => {
    if ((shore(x,z) && !(groundY(x,z)>.25 && shoreScrub(x,z))) || weedCleared(x,z) || (entrance && civicApron(x,z)) || (nearFelice && feliceApron(x,z))) return;
    // Scatter can drift across a kerb from the source plot. Keep planted
    // verges, but leave driveways and paved shop thresholds clear.
    if (asphalt(x,z) || paving(x,z)) return;
    const [column,row,size]=SPRITES[kind];
    // The wide, rigid pads cannot fold through railings like grass.
    // Test once at placement against the whole camera-facing card.
    if (isPear(kind) && nearFence(x,z,.5*size*k+.12)) return;
    // A camera-facing card can turn its full half-width across the tram bed.
    // Cull at placement only, after the species, size and position are fixed.
    if (onRails?.(x, z, 1.5 + .5*size*k)) return;
    if (S.waiting.length && inWaitingArea(S.waiting, x, z, size*k)) return;
    const y=gy(x,z)-(raisedMask(x,z)||asphalt(x,z)?0:.2);
    if(tan)plantColour.setRGB(2.5*(.85+.3*t1),1.75*(.85+.3*t2),.9*(.85+.3*t3));
    else plantColour.setRGB(.82+.3*t1,.86+.24*t2,.74+.3*t3);
    put('spr',x,y,z,row*SPRITE_COLS+column,size*k,plantColour);
  };
  const sprPick = (list, h) => list[Math.floor(h * list.length) % list.length];
  const wallClear = (x, z, r) => !inB(x, z) && !wallWithin(x, z, r);

  // ---------- street masks
  // [perf pass] bit-packed tiled raster (core.js rasterMask) instead of a 66 MB RGBA read-back per call
  const asphalt = S.paintMasks?.asphalt || (yield* rasterMaskIter([S.asphalt], S.aoi, 2));
  const paving = S.paintMasks?.paving || (yield* rasterMaskIter([S.paving], S.aoi, 1));
  const road = (x, z) => asphalt(x, z) && !inB(x, z);

  // ---------- roads
  const DRIVE = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service']);
  const RC = 24, rgrid = new Map(), rkey = (i, j) => (i + 1024) * 2048 + (j + 1024);
  const juncs = new Map();
  S.roads.forEach((r, ri) => {
    if (!DRIVE.has(r.k)) return;
    const p = pairs(r.p);
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], seg = [a[0], a[1], b[0], b[1], ri];
      for (let ix = Math.floor(Math.min(a[0], b[0]) / RC); ix <= Math.floor(Math.max(a[0], b[0]) / RC); ix++)
        for (let iz = Math.floor(Math.min(a[1], b[1]) / RC); iz <= Math.floor(Math.max(a[1], b[1]) / RC); iz++) {
          const k = rkey(ix, iz); let q = rgrid.get(k); if (!q) rgrid.set(k, q = []); q.push(seg);
        }
    }
    for (const v of [p[0], p[p.length - 1], ...p.slice(1, -1)]) {
      const key = Math.round(v[0] * 10) + ',' + Math.round(v[1] * 10); let j = juncs.get(key);
      if (!j) juncs.set(key, j = { x: v[0], z: v[1], roads: new Set(), n: 0 });
      j.roads.add(ri); j.n++;
    }
  });
  const junctions = [...juncs.values()].filter(j => j.roads.size >= 2 || j.n >= 3);
  const jgrid = new Map();
  for (const j of junctions) { const k = rkey(Math.floor(j.x / RC), Math.floor(j.z / RC)); let q = jgrid.get(k); if (!q) jgrid.set(k, q = []); q.push(j); }
  function nearJunction(x, z, r) {
    for (let i = Math.floor((x - r) / RC); i <= Math.floor((x + r) / RC); i++) for (let j = Math.floor((z - r) / RC); j <= Math.floor((z + r) / RC); j++) {
      const a = jgrid.get(rkey(i, j)); if (a) for (const q of a) if (hyp2(q.x - x, q.z - z) < r) return q;
    }
    return null;
  }
  // nearest drivable centreline: {d, px, pz, tx, tz, road}
  function nearRoad(x, z, maxd, accept = null) {
    let best = null;
    for (let i = Math.floor((x - maxd) / RC); i <= Math.floor((x + maxd) / RC); i++) for (let j = Math.floor((z - maxd) / RC); j <= Math.floor((z + maxd) / RC); j++) {
      const a = rgrid.get(rkey(i, j)); if (!a) continue;
      for (const s of a) {
        if (accept && !accept(S.roads[s[4]])) continue;
        const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)), px = s[0] + dx * t, pz = s[1] + dz * t, d = hyp2(x - px, z - pz);
        if (d < maxd && (!best || d < best.d)) { const l = Math.sqrt(l2); best = { d, px, pz, tx: dx / l, tz: dz / l, road: S.roads[s[4]] }; }
      }
    }
    return best;
  }
  const march = (cx, cz, nx, nz, maxd, pred) => { let d = 0; for (let s = 0.3; s <= maxd; s += 0.3) { if (!pred(cx + nx * s, cz + nz * s)) break; d = s; } return d; };

  // ---------- districts: which zone a spot is in (cached per 40 m), and what that changes
  const zcache = new Map();
  function zoneOf(x, z) {
    const k = Math.floor(x / 40) * 4096 + Math.floor(z / 40);
    let v = zcache.get(k);
    if (v === undefined) { const nr = nearRoad(x, z, 40); v = zoneAt(x, z, nr ? nr.road.n : '', nr ? Math.max(0, nr.d - nr.road.w / 2) : 99); zcache.set(k, v); }
    return v;
  }
  const distEff = (x, z) => { const d = hyp2(x, z); return d < 1100 ? d : (ZONE_DIST[zoneOf(x, z)] ?? 1300); };   // beyond the centro the zone says how built-up it is
  const zoneCars = r => ZONE_CARS[zoneOf(r.p[r.p.length >> 2 << 1], r.p[(r.p.length >> 2 << 1) + 1])] ?? 1;
  const burntCar = (x, z) => zoneOf(x, z) === 'zen' && rand() < 0.07 ? C(pick(['#2a2420', '#3a2a20', '#4a3022', '#241f1c'])) : null;
  // How built-up a spot is, 0 (open country) to 1 (a street of houses): the share of the 120 m square around it that is covered by buildings. The district seeds reach only so far;
  // a village or suburb street outside them is "rural" to the zone tables (a third of the cars) though the houses stand on both sides of it.
  const BU = 40, BU0 = 0.05, BU1 = 0.15, bCov = new Map();
  let gardens = false;
  for (let bi = 0; bi < bl.length; bi++) {
    const o = bl[bi], x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2;
    const k = Math.floor(x / BU) * 4096 + Math.floor(z / BU), area = Math.abs(signedArea(o.outer));
    bCov.set(k, (bCov.get(k) || 0) + area);
    if (hasGarden(S.bdata[bi], x, z, area)) gardens = o.garden = true;
    if ((bi & 255) === 255 && BUD.over()) yield;
  }
  // Coverage is fixed once the building pass above finishes. Every plant
  // in a 40 m square asks for the same nine cells and edge correction.
  const coverage = new Map();
  const builtUp = (x, z) => {
    const ci = Math.floor(x / BU), cj = Math.floor(z / BU), key = ci * 4096 + cj;
    const cached = coverage.get(key);
    if (cached !== undefined) return cached;
    let a = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) a += bCov.get(i * 4096 + j) || 0;
    // where the square runs over the tile edge the neighbour's houses are not known (a 6 m margin only): divide by the part that is
    const fx = (Math.min((ci + 2) * BU, S.x1 + 6) - Math.max((ci - 1) * BU, S.x0 - 6)) / (3 * BU), fz = (Math.min((cj + 2) * BU, S.z1 + 6) - Math.max((cj - 1) * BU, S.z0 - 6)) / (3 * BU);
    const density = Math.max(0, Math.min(1, (a / (9 * BU * BU * Math.max(0.35, fx * fz)) - BU0) / (BU1 - BU0)));
    coverage.set(key, density);
    return density;
  };
  // the old centre and the belts of the 1960s grid keep the planting, the cars and the lamps they have (the rules for the outskirts below leave them alone)
  const viale = (r, x, z) => /Regione Siciliana/.test(r.n || '') && !(isLane(r) && builtAt(x, z));   // a stretch of the Viale that is a fast road (its lanes are city streets where houses line them: src/roads/road-class.js)
  const OLD_ZONES = new Set(['corso', 'roma', 'old', 'alberg', 'kalsa', 'centro', 'politeama', 'viaLib', 'sacco', 'avenue', 'calat', 'fiera', 'resut', 'stazione', 'porto']);
  // Plot candidates must pass inBounds. If even the farthest tile corner
  // is inside the central exclusion, none can pass the oldCity test.
  const centreRadius = 2000;
  const centralTile = hyp2(Math.max(Math.abs(S.x0), Math.abs(S.x1)), Math.max(Math.abs(S.z0), Math.abs(S.z1))) < centreRadius;
  const oldCity = (x, z, n = '') => {
    const d = hyp2(x, z); if (d < centreRadius) return true;
    const zn = zoneOf(x, z); return OLD_ZONES.has(zn) && !(zn === 'avenue' && d > 4500 && /Regione Siciliana/.test(n));   // (the far ends of the Viale Regione Siciliana are the outskirts)
  };
  // the tile's mapped fences and walls (their pieces are built and collided in src/walls/fences.js; the line is the same whatever the style): a tree or a pole does not stand in one
  const fgrid = new Map(), FC = 16;
  for (let fi = 0; fi < S.fences.length; fi++) {
    if ((fi & 63) === 63 && BUD.over()) yield;
    const p = S.fences[fi].p; if (!p || p.length < 4) continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const sg = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      for (let ix = Math.floor(Math.min(sg[0], sg[2]) / FC); ix <= Math.floor(Math.max(sg[0], sg[2]) / FC); ix++) for (let iz = Math.floor(Math.min(sg[1], sg[3]) / FC); iz <= Math.floor(Math.max(sg[1], sg[3]) / FC); iz++) {
        const k = ix * 4096 + iz; let a = fgrid.get(k); if (!a) fgrid.set(k, a = []); a.push(sg);
      }
    }
  }
  const nearFence = (x, z, r) => {
    for (let ix = Math.floor((x - r) / FC); ix <= Math.floor((x + r) / FC); ix++) for (let iz = Math.floor((z - r) / FC); iz <= Math.floor((z + r) / FC); iz++) {
      const a = fgrid.get(ix * 4096 + iz); if (!a) continue;
      for (const g of a) {
        const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2));
        if (hyp2(x - g[0] - dx * t, z - g[1] - dz * t) < r) return true;
      }
    }
    return false;
  };
  // under or beside a bridge deck: a pole or a tree that tall would stand through it
  const brSegs = [];
  for (const r of S.roads) if (r.br && r.p.length >= 4) for (let i = 0; i + 3 < r.p.length; i += 2) brSegs.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], (r.w || 8) / 2 + 6]);
  const nearBridge = (x, z) => {
    for (const g of brSegs) {
      const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2));
      if (hyp2(x - g[0] - dx * t, z - g[1] - dz * t) < g[4]) return true;
    }
    return false;
  };

  // the steepest fall of the ground within 2 m of a spot (m per m): a trunk or a pole on a bank stands on the drawn terrain only roughly
  const fall = (x, z) => Math.max(Math.abs(groundY(x + 2, z) - groundY(x - 2, z)), Math.abs(groundY(x, z + 2) - groundY(x, z - 2))) / 4;

  // ---------- squalor: how run-down / market-busy a spot is (0..1). Markets and the old poor quarters are
  // found from street names; elsewhere it follows the road class (grand roads stay clean).
  const MARKET_RE = /Ballar|Vucciria|Caracciolo|Chiappara|Maccheronai|Garraffello|Cassari|Argenteria|Capo\b|Carini|Beati Paoli/;
  const POOR_RE = /Albergheria|Casa Professa|Divisi|Lattarini|Biscottari|Bandiera|Alloro|Cala\b|Sant'Agostino|Schioppettieri|Ponticello|Sant'Anna|Collegio di Maria|Marina/;
  const hotGrid = new Map(), hk = (i, j) => (i + 512) * 1024 + (j + 512);
  const hotAdd = (x, z, v) => { const k = hk(Math.floor(x / 100), Math.floor(z / 100)); let a = hotGrid.get(k); if (!a) hotGrid.set(k, a = []); a.push(x, z, v); };
  for (const r of S.hotRoads) {
    const v = MARKET_RE.test(r.n || '') ? 2 : POOR_RE.test(r.n || '') ? 1 : 0; if (!v) continue;
    const p = pairs(r.p);
    for (let i = 0; i < p.length - 1; i++) { const L = hyp2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); for (let s = 0; s <= L; s += 15) hotAdd(p[i][0] + (p[i + 1][0] - p[i][0]) * s / Math.max(L, 1e-6), p[i][1] + (p[i + 1][1] - p[i][1]) * s / Math.max(L, 1e-6), v); }
    hotAdd(p[p.length - 1][0], p[p.length - 1][1], v);
  }
  const CLASS_SQ = { primary: 0.2, secondary: 0.3, tertiary: 0.5, unclassified: 0.55, residential: 0.65, living_street: 0.5, service: 0.75 };
  function squalor(x, z) {
    let best = 0;
    for (let i = Math.floor((x - 110) / 100); i <= Math.floor((x + 110) / 100); i++) for (let j = Math.floor((z - 110) / 100); j <= Math.floor((z + 110) / 100); j++) {
      const a = hotGrid.get(hk(i, j)); if (!a) continue;
      for (let q = 0; q < a.length; q += 3) { const d = hyp2(a[q] - x, a[q + 1] - z); const f = a[q + 2] === 2 ? (d < 45 ? 1 : d < 110 ? 0.8 : 0) : (d < 90 ? 0.85 : 0); if (f > best) best = f; }
    }
    if (best >= 0.8) return best;
    const nr = nearRoad(x, z, 18);
    const base = nr ? (CLASS_SQ[nr.road.k] ?? 0.4) : 0.35, zs = ZONE_SQ[zoneOf(x, z)];
    return Math.max(best, zs === undefined ? base : zs);
  }
  const binSites = [];

  // ---------- occupancy (avoid stacking props)
  const occ = new Map();
  const okey = (i, j) => (i + 8192) * 16384 + (j + 8192);
  const occAdd = (x, z, r) => { const k = okey(Math.floor(x / 4), Math.floor(z / 4)); let a = occ.get(k); if (!a) occ.set(k, a = []); a.push(x, z, r); };
  function occHit(x, z, r) {
    for (let i = Math.floor((x - r - 3) / 4); i <= Math.floor((x + r + 3) / 4); i++) for (let j = Math.floor((z - r - 3) / 4); j <= Math.floor((z + r + 3) / 4); j++) {
      const a = occ.get(okey(i, j)); if (!a) continue;
      for (let q = 0; q < a.length; q += 3) if (hyp2(a[q] - x, a[q + 1] - z) < a[q + 2] + r) return true;
    }
    return false;
  }

  // pavement furniture: nudge off the carriageway onto the nearest bit of non-asphalt
  function snapOff(x, z) {
    if (inB(x, z)) return null;
    if (!road(x, z)) return [x, z];
    for (let r = 0.6; r <= 6; r += 0.6) for (let a = 0; a < 16; a++) {
      const px = x + Math.cos(a * TAU / 16) * r, pz = z + Math.sin(a * TAU / 16) * r;
      if (!asphalt(px, pz) && !inB(px, pz) && wallClear(px, pz, 0.25)) return [px, pz];
    }
    return null;
  }

  const PAINT = [['#f4f2ec', 28], ['#c9cdd0', 20], ['#8d9296', 13], ['#2a2b2f', 11], ['#f0f0ea', 6], ['#a8181f', 6], ['#27456f', 6], ['#8eb4cf', 4], ['#cdbf9f', 3], ['#4a5b4a', 1], ['#d4a017', 1], ['#5a5d63', 4]];
  const paint = () => C(wpick(PAINT)).multiplyScalar(R(0.92, 1.05));
  // the traffic's own cars and colours (src/traffic/traffic.js TYPES: panda, punto, smart, van)
  const CARS = [['panda', 36], ['punto', 30], ['smart', 14], ['van', 8]];
  const HATCH_COLS = [['#f2f2f0', 30], ['#c3c6cb', 22], ['#6e7378', 16], ['#1f2124', 12], ['#b3241e', 9], ['#8fb3cc', 6], ['#3d5a45', 3]];
  const VAN_COLS = [['#f2f2f0', 70], ['#c3c6cb', 12], ['#8fb3cc', 8], ['#d8d2b8', 10]];
  const APETAXI_COLS = [['#efe6cf', 5], ['#f2f2f0', 3], ['#8fb3cc', 2], ['#9fc4a8', 1]], APE_COLS = [['#f2f2f0', 4], ['#7fa3c0', 2], ['#4e7a4c', 2], ['#c9cdd0', 2], ['#e9e4d2', 2]];   // the Apes of the piazze: cream and white taxis, the working Ape's colours (src/traffic/traffic.js)
  const carPaint = model => C(wpick(model === 'van' ? VAN_COLS : HATCH_COLS)).multiplyScalar(R(0.94, 1.04));
  // the same picks from given random numbers (0..1), for the cars that have to come out the same each time their tile is built
  const pickBy = (list, u) => { let t = 0; for (const c of list) t += c[1]; u *= t; for (const [v, w] of list) { if ((u -= w) <= 0) return v; } return list[0][0]; };
  const paintBy = (model, u, shade) => C(pickBy(model === 'van' ? VAN_COLS : HATCH_COLS, u)).multiplyScalar(0.94 + shade * 0.1);
  const SCOOT = ['#e8e6dc', '#2c2d31', '#b9bec2', '#a2201f', '#27456f', '#e6c040', '#6b7a58', '#d9d9d6'];

  // ---------- 1. real OSM furniture
  const osm = P.items.filter(i => inBounds(i.x, i.z));
  const taken = (it, r) => { occAdd(it.x, it.z, r); };
  const nearAny = (list, x, z, r) => list.some(q => hyp2(q.x - x, q.z - z) < r);
  const lampsReal = [];
  // n4: the species of a tree from where it stands (src/props/species.js): explicit OSM / register species first, then the crown kind, then the mix of the place
  const landList = (S.areas || []).filter(a => a.k === 'orchard' || a.k === 'olive' || a.k === 'farm' || a.k === 'forest' || a.k === 'scrub').map(a => {
    const pts = pairs(a.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const q of pts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
    return { k: a.k, pts, x0, z0, x1, z1 };
  });
  const landAt = (x, z) => { for (const a of landList) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && inPoly(a.pts, x, z)) return a.k; return ''; };
  const TINTS = {}, tintOf = hex => hex ? (TINTS[hex] ||= new THREE.Color(hex)) : null;
  // the planes of Piazza Indipendenza (photo ce12, February) stand bare, like those of Via Ernesto Basile and Viale Michelangelo (CANOPY below): a bare plane is a real thing here for four months of the year, and the survey photos are of all seasons
  const bareAt = (x, z) => Math.hypot(x + 795.7, z - 576.4) < 140;
  const treeSpec = (x, z, it = null) => {
    const code = speciesFor(x, z, groundY(x, z), zoneOf(x, z), it, landList.length ? landAt(x, z) : '');
    const [model, hex] = SP[code];
    let m = model === 'palm_date' ? 'palm_date_b' : model === 'palm_fan' ? pick(['palm_fan_a', 'palm_fan_b']) : model;   // two fan palms and one date palm: every model is one more draw call per cell
    if (m === 'plane' && bareAt(x, z)) m = 'plane_bare';
    if (m.startsWith('palm') && onPellegrino(x, z)) m = 'pine';   // no palms on the mountain (start-pin polish, 12 Dec)
    return { m, t: tintOf(hex), code };
  };
  // the nearest asphalt to a spot within `max` m, as [distance, unit x, unit z] pointing to it: 12 directions in steps of half a metre (distance `max` and no direction when none is that near)
  const asphaltNear = (x, z, max) => {
    if (asphalt(x, z)) return [0, 0, 0];
    for (let d = 0.5; d <= max; d += 0.5) for (let k = 0; k < 12; k++) { const a = k * 0.5236, ca = Math.cos(a), sa = Math.sin(a); if (asphalt(x + ca * d, z + sa * d)) return [d - 0.25, ca, sa]; }
    return [max, 0, 0];
  };
  const treePts = [];   // where the trees stand (the street trees of 13 keep their distance)
  const hushed = (x, z) => inAny(TREE_CLEAR, x, z, OWN_CLEARS);
  const placeTree = (x, z, kind, canopy = 0.95, tc = null, mapped = false, random = R) => {
    const hush = hushed(x, z);
    // A ficus is the giant of the squares: its buttress roots run 4 to 6 m out from the trunk. Where the rules put one beside a street it took the pavement and put its roots across the lane (Via Vergine Maria).
    // Only a mapped ficus stays whatever stands near it; one that the rules chose needs that much free ground off the asphalt, else a holm oak (dark and evergreen like it, a plain trunk) stands there.
    if (kind === 'ficus' && !mapped && CW.count && CW.near(x, z, 4.6 * canopy)) kind = 'holm';
    if (!inBounds(x, z) || road(x, z) || inB(x, z) || (!hush && treeCleared(x, z)) || onRails?.(x, z)) return false;
    const r = { ficus: 3.2, tree: 2.2, jacaranda: 2.2, holm: 2.8, orange: 1.4, pine: 2, plane: 2.4, plane_bare: 2.4, aleppo: 2, shrub: 0.8, macchia: 0.9, hedge: 0.9 }[kind] ?? 0.5;
    if (TREE_VARIANT.has(kind) && hash3(x * 0.73, z * 0.41, 3.7) < 0.5) kind += '_b';   // (by position, not from the random stream of the tile)
    if (occHit(x, z, Math.min(r, 1.6) * 0.6)) return false;
    if (kind !== 'shrub' && kind !== 'macchia' && wallWithin(x, z, 1.1)) return false;
    let s = random(0.85, 1.2) * canopy;
    // Kerb clearance by size (the trees used to be checked only at the trunk point, so a big one at the kerb put its trunk or buttress roots on the carriageway): the trunk and its roots must clear the
    // asphalt by their own radius. A tree that is too close is moved straight away from the road to where it fits (the crown may still lean over the road, as street trees do); if it cannot be moved
    // (a wall or another prop is in the way) a big one is left out and a small one stays. Nothing is shrunk: a stunted tree looks wrong.
    const kk = kind.replace(/_b$/, ''), mr = MESH_R[kk];
    if (mr) {
      const need = (BASE_R[kk] ?? 0.5) * s + 0.3, [d, ax, az] = asphaltNear(x, z, need);
      if (d < need) {
        const m = need - d + 0.3, nx = x - ax * m, nz = z - az * m;
        if (!(ax || az) || !inBounds(nx, nz) || inB(nx, nz) || asphaltNear(nx, nz, need)[0] < need * 0.95 || (kind !== 'shrub' && wallWithin(nx, nz, 1.1)) || occHit(nx, nz, Math.min(r, 1.6) * 0.6)) { if (mr * s > 3) return false; }
        else { x = nx; z = nz; }
      }
    }
    // The shared rule (src/props/tree-road.js), for every tree and the neighbours' roads too: the trunk centre keeps its own radius + 0.6 m off the drawn asphalt. A tree that fails is moved to the kerb side (a step of
    // half a metre at a time, straight away from the asphalt, as far as 3 m) if the spot is free, else left out. Shrubs and hedges are no trunks.
    const bt = BASE_R[kind] ?? BASE_R[kk];   // (the palms' own _b models: kk has lost the suffix and is no palm key)
    if (CW.count && (bt !== undefined || TREE_LIKE.has(kind) || TREE_LIKE.has(kk))) {
      const tn = Math.min((bt ?? 0.4) * s, 1.5) + TRUNK_CLEAR;
      if (CW.near(x, z, tn)) {
        const [ax, az] = CW.away(x, z, tn + 3); let ok = false;
        if (ax || az) for (let k = 1; k <= 6; k++) { const nx = x + ax * 0.5 * k, nz = z + az * 0.5 * k; if (CW.near(nx, nz, tn)) continue; ok = inBounds(nx, nz) && !road(nx, nz) && !inB(nx, nz) && !wallWithin(nx, nz, 1.1) && !occHit(nx, nz, Math.min(r, 1.6) * 0.6); if (ok) { x = nx; z = nz; } break; }
        if (!ok) return false;
      }
    }
    const tint = C('#ffffff').multiplyScalar(random(0.85, 1.12)); if (tc) tint.multiply(tc);
    // Mix dusty olive and cooler greens within a row without advancing
    // the placement RNG or creating another instance batch.
    const warmth = hash3(x, z, 8.4) - .5;
    tint.r *= 1 + warmth*.42;
    tint.b *= 1 - warmth*.36;
    const rot = random(0, TAU);
    if (!hush) put(kind, x, gy(x, z), z, rot, s, tint);
    occAdd(x, z, Math.min(r, 1.6) * 0.6); treePts.push([x, z]);
    return true;
  };
  // Via Roma at the Cassaro, Mapillary 1020085515473390. Claim
  // the recovered pavement before procedural parking fills this bay.
  if (inBounds(216.98,-47)) {
    const free = (x,z) => raisedMask(x,z) && !road(x,z) && !inB(x,z) &&
      !onCrossing?.(x,z) && !onRails?.(x,z) && !wallWithin(x,z,1.15);
    if (free(215.68,-50.2)) placeTree(215.68,-50.2,'holm',.70,null,false,()=>1);
    if (free(216.98,-47) && !occHit(216.98,-47,.38) &&
        !osm.some(o=>o.k==='bin_small' && hyp2(o.x-216.98,o.z+47)<10)) {
      put('bin_small',216.98,gy(216.98,-47),-47);
      occAdd(216.98,-47,.38);
    }
  }
  const verge = surveyVerge(S.x0,S.z0);
  if (verge) {
    const seed = rng(S.seed3+9741), local = (a,b)=>a+(b-a)*seed();
    for (const [x,z,kind,size] of verge) {
      if (!inBounds(x,z) || nearFence(x,z,.9) || paving(x,z) || hushed(x,z) ||
          nearJunction(x,z,6) || noPlants?.(x,z) || onCrossing?.(x,z)) continue;
      placeTree(x,z,kind,size,null,false,local);
    }
  }
  // Traffic signals: one head on its pole (or mast arm) per road that arrives at a mapped signal, at the right kerb by the stop line (src/roads/streets.js), facing the
  // traffic that comes. src/traffic/signals.js says which roads and which phase; the heads are registered with the lamp board when the tile's meshes exist.
  res.sigs = [];
  for (const site of signalSites(S.roads, osm)) {
    const done = [];
    for (const leg of site.legs) {
      if (!leg.inb || done.some(q => q.ax * leg.ax + q.az * leg.az > 0.97)) continue;
      const [px, pz, tx, tz] = legPoint(leg, site, STOP_BACK + 0.5), rx = tz, rz = -tx;   // by the stop line; (rx, rz): the driver's right
      let d = march(px, pz, rx, rz, leg.w / 2 + 3, road); if (d < 0.5 || d > leg.w / 2 + 2.5) d = leg.w / 2;   // the kerb: where the asphalt ends, or the mapped width when the march ran on into a cross street
      let o = d + 0.65, x = px + rx * o, z = pz + rz * o;
      for (let i = 0; i < 5 && (inB(x, z) || occHit(x, z, 0.5)); i++) { o = d + 0.65 - 0.2 * (i + 1); x = px + rx * o; z = pz + rz * o; }   // a wall or another prop: nearer the road, then give up
      if (inB(x, z)) continue;
      done.push(leg);
      const aw = leg.ow ? leg.w : leg.w / 2, model = aw >= 9 ? 'signal_arm' : 'signal';   // a mast arm over a carriageway of three lanes or more
      const nc = colls.length;
      put(model, x, gy(x, z), z, Math.atan2(tx, tz));
      if (colls.length === nc) continue;   // put() refused the spot (a blocked place): no mast, so no lamp to drive
      occAdd(x, z, 0.5);
      res.sigs.push({ coll: colls[colls.length - 1], site, g: leg.g }); stats.signals = (stats.signals || 0) + 1;
    }
  }
  // petrol stations, before the furniture loop so the canopy and the kiosk take their room first (src/props/fuel-props.js)
  res.fu = yield* fuelSet({ S, bl, bAt: S.idx.bAt, inB, nearWall, nearRoad, occHit, occAdd, gy, inBounds }, osm, BUD.over);
  if (res.fu) stats.fuel_stations = res.fu.n;
  let lawnMask=S.paintMasks?.lawn;
  if(!lawnMask && S.green.length && osm.some(it=>it.k==='bikepark'))
    lawnMask=yield* rasterMaskIter([S.green], S.aoi, 1);
  for (const it of osm) {
    if (BUD.over()) yield;
    const k = it.k;
    if (k === 'tree') {
      if (it.kd === 'fruit') {   // a CTR orchard symbol stands for a few trees of the grove (the Conca d'Oro citrus, the olive and almond orchards of the hills): a short irregular row of four
        for (const [dx, dz] of [[0, 0], [6.5, 2], [-4.5, 6], [2.5, -6.5]]) { const x = it.x + dx, z = it.z + dz, sq = treeSpec(x, z, it); placeTree(x, z, sq.m, 0.85, sq.t); }
        continue;
      }
      const survey = !it.ge && !it.sp && surveyCanopy(it.x,it.z);
      if (survey) {
        const local = rng(S.seed3 + Math.round(it.x*31 + it.z*17));
        if (fitSurveyTree(it.x,it.z,survey,
          (x,z) => onCrossing?.(x,z) || noPlants?.(x,z) || hushed(x,z) || inChannel?.(x,z),
          (x,z,kind,size) => placeTree(x,z,kind,size,null,false,(a,b)=>a+local()*(b-a)))) continue;
      }
      const sp = treeSpec(it.x, it.z, it), kd = sp.m, isPalm = kd.startsWith('palm');
      const cs = it.r ? (isPalm && it.h ? Math.max(0.6, Math.min(1.6, it.h / (SPECS[kd] ? SPECS[kd].H : 9))) : Math.max(0.55, Math.min(2.4, it.r / (SPECS[kd] ? SPECS[kd].crown : 2.7)))) : 0.95;
      placeTree(it.x, it.z, kd, cs, sp.t, /Ficus/.test((it.ge || '') + ' ' + (it.sp || '')) || (it.r || 0) >= 6); continue;   // (a ficus the map names, or a mapped crown of 6 m and more, is a real one)
    }
    if (k === 'bollard') { if (!inB(it.x, it.z)) { put(ZONES[zoneOf(it.x, it.z)]?.sub ? 'bollard_rw' : 'bollard', it.x, gy(it.x, it.z), it.z); occAdd(it.x, it.z, 0.2); } continue; }
    if (k === 'bin_big') { if (!inB(it.x, it.z)) { const y = gy(it.x, it.z), a = R(0, TAU); put('bin_big', it.x, y, it.z, a); put('bags', it.x + Math.cos(a) * 0.9, y, it.z - Math.sin(a) * 0.9, R(0, TAU)); occAdd(it.x, it.z, 1); } continue; }
    if (k === 'lamp') {
      const w = nearWall(it.x, it.z, 3), drawn = DRAWN_LAMPS.some(q => hyp2(it.x - q[0], it.z - q[1]) < 0.5);
      if (w && (it.mount === 'wall' || w.d < 1.5)) { const y = groundY(w.px, w.pz) + (raisedMask(w.px + w.nx, w.pz + w.nz) ? CURB : 0); if (!drawn) put('lamp_wall', w.px, y, w.pz, Math.atan2(w.nx, w.nz)); lampsReal.push(it); }
      else { const sp = snapOff(it.x, it.z); if (sp && !occHit(sp[0], sp[1], 0.3)) { const rot = R(0, TAU); if (!drawn) put('lamp_pole', sp[0], gy(sp[0], sp[1]), sp[1], rot); occAdd(sp[0], sp[1], 0.4); lampsReal.push(it); } }
      continue;
    }
    if (k === 'bench') {
      const sp = snapOff(it.x, it.z); if (!sp) continue;
      const w = nearWall(sp[0], sp[1], 3), rot = w ? Math.atan2(w.nx, w.nz) : (it.dir ? +it.dir * Math.PI / 180 : R(0, TAU));
      if (!benchModelled(it.x, it.z)) put('bench', sp[0], gy(sp[0], sp[1]), sp[1], rot); occAdd(sp[0], sp[1], 0.8); continue;
    }
    if (k === 'bin_small') { const sp = snapOff(it.x, it.z); if (sp) put('bin_small', sp[0], gy(sp[0], sp[1]), sp[1]); continue; }
    if (k === 'meter') {
      let sp;
      if (it.placementBasis === 'baked-kerb') {
        if (!raisedMask(it.x, it.z) || road(it.x, it.z) || !wallClear(it.x, it.z, 0.28)) continue;
        sp = [it.x, it.z];
      } else {
        sp = snapOff(it.x, it.z);
      }
      if (!sp || !inBounds(sp[0], sp[1])) continue;
      const nr = nearRoad(sp[0], sp[1], 20), dir = typeof it.dir === 'number' ? it.dir : typeof it.dir === 'string' && /^\s*\d+(?:\.\d+)?\s*$/.test(it.dir) ? Number(it.dir) : NaN;
      const rot = Number.isFinite(dir) && dir >= 0 && dir <= 360 ? Math.PI - dir * Math.PI / 180 : nr ? Math.atan2(nr.px - sp[0], nr.pz - sp[1]) : 0;
      put('meter', sp[0], gy(sp[0], sp[1]), sp[1], rot); occAdd(sp[0], sp[1], 0.3); continue;
    }
    if (k === 'hydrant') { const sp = snapOff(it.x, it.z); if (sp) put('hydrant', sp[0], gy(sp[0], sp[1]), sp[1]); continue; }
    if (k === 'postbox' || k === 'phone') {
      const sp=snapOff(it.x,it.z);
      if (!sp) continue;
      const [x,z]=sp, w=nearWall(x,z,3), r=w?null:nearRoad(x,z,14);
      // Preserve the tile's random sequence. Both fronts must be accessible.
      const fallback=k==='postbox'?R(0,TAU):0;
      put(k,x,gy(x,z),z,w?Math.atan2(w.nx,w.nz):r?Math.atan2(r.px-x,r.pz-z):fallback);
      continue;
    }
    if (k === 'street_cabinet') { const sp = snapOff(it.x, it.z); if (sp) { const w = nearWall(sp[0], sp[1], 3); put('cabinet', sp[0], gy(sp[0], sp[1]), sp[1], w ? Math.atan2(w.nx, w.nz) : R(0, TAU)); } continue; }
    if (k === 'signal') continue;   // placed per approach before this loop
    if (k === 'busstop') {
      const sp = snapOff(it.x, it.z); if (!sp || occHit(sp[0], sp[1], 1)) continue;
      const nr = nearRoad(sp[0], sp[1], 14), y = gy(sp[0], sp[1]);
      if (sp[0] !== it.x || sp[1] !== it.z) S.waiting.push(sp[0],sp[1]);
      put('busstop', sp[0], y, sp[1], nr ? Math.atan2(nr.tx, nr.tz) : 0);
      occAdd(sp[0], sp[1], 1);
      const tnStop = sp[0] > -6700 && sp[0] < -6400 && sp[1] > -8300 && sp[1] < -8020 && /Natale/.test(it.n || '');
      // Centrale has continuous shelters on both boarding rows.
      const station = Math.abs(sp[0]-491)<26 && Math.abs(sp[1]-619.6)<31 &&
        Math.abs((sp[0]-491)*.508+(sp[1]-619.6)*.862+13)<6;
      if (nr && (tnStop || (rand() < 0.25 && wallClear(sp[0], sp[1], 1.6))) && !station) { const rr = Math.atan2(-nr.tz, nr.tx) ; put('shelter', sp[0] + nr.tz * 0.0, y, sp[1], Math.atan2(nr.px - sp[0], nr.pz - sp[1])); occAdd(sp[0], sp[1], 2); }
      continue;
    }
    if (k === 'monument') {
      if (it.tour === 'artwork' && it.support === 'ground' && !it.mem) continue;   // mosaics and the like
      if (inB(it.x, it.z) || road(it.x, it.z)) continue;
      if (BRONZES.some(q => Math.hypot(it.x - q[0], it.z - q[1]) < 4)) continue;   // Nautica, I Senzatetto and Lavoro in Piazza Castelnuovo are modelled (src/landmarks/lmc-piazza.js)
      const dp = it.art === 'statue' ? Math.hypot(it.x - 71.5, it.z - 25.8) : 99;   // Fontana Pretoria (src/landmarks/landmarks.js): the statues of its precinct are figures; the one in the middle of the basin is in the model, behind a fence
      if (dp < 10) continue;
      const rot = R(0, TAU);
      if (!MODELLED.some(q => hyp2(it.x - q[0], it.z - q[1]) < 4)) put(dp < 24 ? 'monument_s' : 'monument', it.x, gy(it.x, it.z), it.z, rot, it.mem === 'bust' ? 0.7 : 1);
      occAdd(it.x, it.z, 1); continue;
    }
    if (k === 'water') { // a drinking tap (OSM drinking_water and the Comune's fontanelle list): on the pavement
      const sp = snapOff(it.x, it.z); if (!sp || occHit(sp[0], sp[1], 0.4)) continue;
      put('fontanella', sp[0], gy(sp[0], sp[1]), sp[1], R(0, TAU)); occAdd(sp[0], sp[1], 0.4); continue;
    }
    if (k === 'fountain') {
      if (hyp2(it.x, it.z) < 70 || hyp2(it.x - proj(38.1151, 13.3622)[0], it.z - proj(38.1151, 13.3622)[1]) < 50) continue; // landmarks handles Quattro Canti and Pretoria
      if (inB(it.x, it.z)) continue;
      put('fountain', it.x, gy(it.x, it.z), it.z, 0); occAdd(it.x, it.z, 2); continue;
    }
    if (k === 'bikepark') {
      // Keep the same paint and random sequence as before. Follow the kerb
      // instead of running the row across the road or through parked cars.
      const nn=3+Math.floor(rand()*3), a0=R(0,Math.PI);
      const nr=nearRoad(it.x,it.z,16);
      const tx=nr ? nr.tx : -Math.sin(a0), tz=nr ? nr.tz : Math.cos(a0);
      const side=nr && (it.x-nr.px)*tz-(it.z-nr.pz)*tx<0 ? -1 : 1;
      const nx=tz*side,nz=-tx*side;
      for(let i=0;i<nn;i++){
        const old=(i-nn/2)*.8;
        if(inB(it.x-Math.sin(a0)*old,it.z+Math.cos(a0)*old))continue;
        const u=(i-(nn-1)/2)*.92, rot=Math.atan2(-nx,-nz)+R(-.075,.075), paint=C(pick(SCOOT));
        const dx=Math.sin(rot),dz=Math.cos(rot);
        for(const move of [0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6,2,-2,2.4,-2.4,2.8,-2.8]){
          const x=it.x+tx*u+nx*move,z=it.z+tz*u+nz*move;
          if(!inBounds(x,z) || road(x,z) || !wallClear(x,z,.4) || occHit(x,z,.35))continue;
          const fx=x+dx*.8,fz=z+dz*.8,rx=x-dx*.9,rz=z-dz*.9;
          if(lawnMask && (lawnMask(x,z)||lawnMask(x+dx*.62,z+dz*.62)||lawnMask(x-dx*.58,z-dz*.58)))continue;
          if(!raisedMask(x,z)&&!paving(x,z))continue;
          if(road(fx,fz)||road(rx,rz)||!wallClear(fx,fz,.28)||!wallClear(rx,rz,.28)||
             occHit(fx,fz,.28)||occHit(rx,rz,.28))continue;
          const front=gy(x+dx*.62,z+dz*.62),rear=gy(x-dx*.58,z-dz*.58);
          if(Math.abs(front-rear)>.09)continue;
          put('scooter',x,(front+rear)*.5,z,rot,1,paint);
          occAdd(x,z,.42); occAdd(fx,fz,.32); occAdd(rx,rz,.32);
          break;
        }
      }
      continue;
    }
  }

  // tree rows
  for (const a of P.areas) {
    if (a.k !== 'tree_row') continue;
    const p = pairs(a.p);
    for (let i = 0; i < p.length - 1; i++) {
      const A = p[i], B = p[i + 1], L = hyp2(B[0] - A[0], B[1] - A[1]);
      const foro = isForoRow(A, B);
      for (let s = 2; s < L; s += 7) {
        let x = A[0] + (B[0] - A[0]) * s / L, z = A[1] + (B[1] - A[1]) * s / L;
        const sp = treeSpec(x, z, { r: 3 });
        if (!foro && road(x, z)) {   // a mapped row that falls on the drawn asphalt by a metre or three (Via Volturno's median): the nearest kerbed ground square to the row
          const ux = -(B[1] - A[1]) / L, uz = (B[0] - A[0]) / L;
          for (let o = 0.5; o <= 4; o += 0.5) { const g = [1, -1].find(q => raisedMask(x + ux * o * q, z + uz * o * q) && !road(x + ux * o * q, z + uz * o * q)); if (g) { x += ux * (o + 0.8) * g; z += uz * (o + 0.8) * g; break; } }
        }
        placeTree(x, z, foro ? foroPalm(x) : sp.m, 1, foro ? null : sp.t);
      }
      if (foro && L > 9.5) furnishForoRow(A, B, L, { inBounds, road, inB, occHit, occAdd, lampsReal, nearAny, gy, put });
    }
  }

  // ---------- 2. shop awnings from real shop positions
  {
    const AW = ['#a8232a', '#2a5b3a', '#1f4f8a', '#d9a62a', '#d9d4c2', '#7a2a3a', '#2f6f8a'];
    const awnTypes = new Set(['greengrocer', 'bakery', 'pastry', 'butcher', 'convenience', 'supermarket', 'clothes', 'shoes', 'florist', 'gift', 'variety_store', 'bag', 'tobacco', 'deli', 'seafood']);
    const placed = [];
    for (const it of osm) {
      if (it.k !== 'shop' || !awnTypes.has(it.shop) || rand() < 0.35) continue;
      const w = nearWall(it.x, it.z, 7); if (!w) continue;
      if (placed.some(q => hyp2(q[0] - w.px, q[1] - w.pz) < 3.2)) continue;
      const ox = w.px + w.nx * 1.5, oz = w.pz + w.nz * 1.5;
      if (inB(ox, oz) || (asphalt(ox, oz) && !raisedMask(ox, oz) && !paving(ox, oz))) continue;   // no awnings over the carriageway
      const ey = groundY(w.px, w.pz) + (raisedMask(ox, oz) ? CURB : 0);
      const col = C(pick(AW));
      if (!(it.shop === 'supermarket' && brandOf(it.n) >= 0) && supportsAwning(S.idx, S.bdata, S.ctx.skip, w))
        put('awning', w.px - w.nx * .04, ey, w.pz - w.nz * .04, Math.atan2(w.nx, w.nz), 1, col);   // a chain's store has its own front (2b); its draws and its spacing stay, so the rest of the tile is as it was
      placed.push([w.px, w.pz]);
    }
  }

  // ---------- 2b. supermarkets: every store of a chain (src/props/supermarkets.js: OSM shop=supermarket, or a building named after the chain) wears the chain's parody on its real
  // building, on the wall that faces its street. On a palazzo's ground floor: a glazed shopfront (lit inside at night), a band of the chain's colour over it and the sign
  // on the band, under the first floor's balconies. On a low hall: the band along the top of the wall and the sign on it, standing a little over the parapet. A car park beside it gets a totem at the
  // entrance. All of it is one merged mesh per tile on the sign atlas (res.smk), plus the totems' posts as props. Nothing here draws from the tile's random stream.
  {
    const SP = [], SC = [], SU = [], SI = [], shops = [], fronts = [], totems = [], labels = [], SK = 0.002;   // positions, colours, uvs (the atlas, or x -1: warm glow y, x -2: own-colour glow y)
    const cellUv = k => { const c = k % SIGN_COLS, r = Math.floor(k / SIGN_COLS); return [(c + SK) / SIGN_COLS, (c + 1 - SK) / SIGN_COLS, 1 - (r + 1 - SK * 4) / (SIGN_ROWS+1), 1 - (r + SK * 4) / (SIGN_ROWS+1)]; };
    const sc3 = new THREE.Color();
    // a frame on a wall: origin (ox, oz), n out of the wall, r = the viewer's right (looking at the wall), y absolute
    const frame = (ox, oz, nx, nz) => { const rx = nz, rz = -nx; return (u, y, w) => [ox + rx * u + nx * w, y, oz + rz * u + nz * w]; };
    const quad = (a, b, c, d, col, ua = null) => {   // a b c d counter-clockwise seen from the front; ua: [u0, u1, v0, v1] over a..d, else [part, glow]
      const start = SP.length / 3;
      SI.push(start,start+1,start+2,start,start+2,start+3);
      for (const [p, i] of [[a, 0], [b, 1], [c, 2], [d, 3]]) {
        SP.push(p[0], p[1], p[2]); SC.push(col.r, col.g, col.b);
        if (ua && ua.length === 4) SU.push(i === 0 || i === 3 ? ua[0] : ua[1], i < 2 ? ua[2] : ua[3]); else SU.push(ua ? ua[0] : -1, ua ? ua[1] : 0);
      }
    };
    // a box in a frame: u0..u1 along the wall, y0..y1, w0..w1 out of it; front: uv of the front face (the sign) or null
    const box = (F, u0, u1, y0, y1, w0, w1, col, part = null, front = null) => {
      quad(F(u0, y0, w1), F(u1, y0, w1), F(u1, y1, w1), F(u0, y1, w1), front ? WHITE : col, front || part);
      const side = col.clone().multiplyScalar(0.8);
      quad(F(u1, y0, w1), F(u1, y0, w0), F(u1, y1, w0), F(u1, y1, w1), side, part);
      quad(F(u0, y0, w0), F(u0, y0, w1), F(u0, y1, w1), F(u0, y1, w0), side, part);
      quad(F(u0, y1, w0), F(u0, y1, w1), F(u1, y1, w1), F(u1, y1, w0), col, part);
      quad(F(u0, y0, w1), F(u0, y0, w0), F(u1, y0, w0), F(u1, y0, w1), side.multiplyScalar(0.7), part);
    };
    const RANK = { primary: 6, secondary: 5, tertiary: 4, unclassified: 2, residential: 2, living_street: 1, service: -2 };
    const Hof = b => b.r !== undefined && b.g !== undefined ? b.r - b.g : (b.h || 6);
    const tags = [], ti = Math.round(S.x0 / 500), tj = Math.round(S.z0 / 500);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const q of SUCA_TAGS[(ti + di) + '_' + (tj + dj)] || []) tags.push(q);
    const sites = [];
    for (let i = 0; i < S.ownCount; i++) {
      const b = S.bdata[i]; if (!b.n || b.n.length > 24) continue;   // (a building named after the chain: a long name is a mall or an office that merely contains the word)
      const k = brandOf(b.n); if (k < 0) continue;
      const o = bl[i], x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2;
      if (inBounds(x, z)) sites.push({ k, o, x, z, own: true, H: Hof(b) });
    }
    for (const it of osm) {
      if (it.k !== 'shop' || it.shop !== 'supermarket') continue;
      const k = brandOf(it.n); if (k < 0 || sites.some(s => s.k === k && hyp2(s.x - it.x, s.z - it.z) < 60)) continue;   // (the node of a store whose building is mapped too)
      let o = S.idx.bAt(it.x, it.z);
      if (!o) { const w = nearWall(it.x, it.z, 15); if (w) o = S.idx.bAt(w.px - w.nx * 0.3, w.pz - w.nz * 0.3); }
      if (!o) continue;
      const bi = bl.indexOf(o), b = S.bdata[bi];
      if (bi >= S.ownCount && b.n && brandOf(b.n) === k) continue;   // the neighbouring tile dresses its own building
      sites.push({ k, o, x: it.x, z: it.z, own: false, H: Hof(b) });
    }
    for (const s of sites) {
      // the wall: long, facing a street close by (the bigger the better), and for a mapped shop the one nearest to it; never a party wall
      const ring = s.o.outer; let best = null;
      for (let q = 0; q < ring.length; q++) {
        const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz); if (L < 4) continue;
        const tx = dx / L, tz = dz / L, mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2; let nx = tz, nz = -tx;
        const tagged = tags.some(q => { const u = (q[1] - A[0]) * tx + (q[2] - A[1]) * tz; return u > -q[4] && u < L + q[4] && Math.abs((q[1] - A[0]) * tz - (q[2] - A[1]) * tx) < 1.5; });   // a SUCA tag on the wall: no glass over it
        if (inB(mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; }
        if (inB(mx + nx * 0.4, mz + nz * 0.4) || inB(mx + nx * 3, mz + nz * 3)) continue;
        const nr = nearRoad(mx + nx * 3, mz + nz * 3, 40); if (!nr) continue;
        const dr = hyp2(nr.px - mx, nr.pz - mz); if (((nr.px - mx) * nx + (nr.pz - mz) * nz) / Math.max(1, dr) < 0.3) continue;
        const t = Math.max(0, Math.min(L, (s.x - A[0]) * tx + (s.z - A[1]) * tz)), dn = s.own ? 0 : hyp2(A[0] + tx * t - s.x, A[1] + tz * t - s.z);
        const sc = Math.min(L, 30) - dr * 0.6 - dn * 1.5 + (RANK[nr.road.k] || 0) - (tagged ? 6 : 0);
        if (!best || sc > best.sc) best = { sc, A, tx, tz, nx, nz, L, t: s.own ? L / 2 : t, tagged };
      }
      if (!best) continue;
      const { A, tx, tz, nx, nz, L } = best, low = s.H < 7.5, br = BRANDS[s.k], band = new THREE.Color(br.band), trim = new THREE.Color(br.trim);
      let hs = Math.min(s.own ? (low ? 20 : 7) : 4.5, L / 2 - 0.3), tc = Math.max(hs + 0.3, Math.min(L - hs - 0.3, best.t));
      const cx = A[0] + tx * tc, cz = A[1] + tz * tc, F = frame(cx, cz, nx, nz), rs = tx * nz - tz * nx > 0 ? 1 : -1;   // rs: the edge runs along the viewer's right (1) or left
      const at = u => { const x = cx + tx * u * rs, z = cz + tz * u * rs; return gy(x + nx * 0.8, z + nz * 0.8); };
      const gw = Math.min(hs, 6), yL = at(-gw), yR = at(gw), y0 = Math.max(yL, yR), yTop = Math.min(at(-hs), at(hs)) + s.H;
      // Keep the actual pavement slope and the tagged walls. Both window widths
      // live below the signs in one extra atlas row, sharing the same sample.
      const gTop = y0 + 2.5;
      if (!best.tagged) {
        const glass = cellUv(SIGN_ROWS * SIGN_COLS + (gw >= 4 ? 1 : 0));
        quad(F(-gw, yL - .04, .07), F(gw, yR - .04, .07), F(gw, gTop, .07), F(-gw, gTop, .07), WHITE, glass);
        for (let u = -gw; u <= gw + 0.01; u += Math.max(1.6, (2 * gw) / Math.max(1, Math.round(2 * gw / 2.4)))) box(F, u - 0.06, u + 0.06, Math.min(yL, yR) - .12, gTop, 0.05, 0.11, sc3.set('#5d6468'));
        // Recess the base behind the glass so slopes cannot expose the old shop.
        quad(F(-gw,yL-.42,.06), F(gw,yR-.42,.06), F(gw,yR,.06), F(-gw,yL,.06), sc3.set('#343638'));
      }
      let sw = Math.min(2 * hs - 0.4, low ? 10 : 4.2), sh = sw / 4, sy;   // (on a palazzo the sign stays under the balconies of the first floor, about 3.8 m up)
      if (low) {   // the band along the top of the hall, the sign on it standing over the parapet by up to 40 % of its height
        const bTop = Math.max(yTop, gTop + 0.9), bBot = bTop - 0.85;
        box(F, -hs, hs, bBot, bTop, 0.02, 0.12, band, [-2, 0.35]);
        sy = Math.max(gTop + 0.25, bTop - sh * 0.6);
        if (sy > gTop + 0.25) box(F, -0.45, 0.45, bBot, sy, 0.1, 0.14, trim);   // a short stand where the sign rises over the band
      } else {   // the band over the shop windows, the sign on it
        // Mask the old lettering where the palazzo's fascia sits higher.
        const cap = Math.min(yTop, gTop + 1.39);
        if(cap>gTop+.85) quad(F(-gw-.3,gTop+.85,.055), F(gw+.3,gTop+.85,.055),
          F(gw+.3,cap,.055), F(-gw-.3,cap,.055), sc3.set('#968776'));
        box(F, -gw - 0.3, gw + 0.3, gTop, gTop + 0.85, 0.02, 0.12, band, [-2, 0.35]);
        sy = gTop + 0.425 - sh / 2;
      }
      box(F, -sw / 2, sw / 2, sy, sy + sh, 0.1, 0.24, trim, [-2, 0.25], cellUv(s.k));
      shops.push(...F(0, y0, 1.2), -1.7); fronts.push(cx, y0, cz, nx, nz, s.k);   // the light the windows spill on the pavement: a lamp for src/environment/daynight.js (userData.lampPts: x, ground y, z, height) whose pool is wanted, its halo sunk under the ground (a halo over the door washed out the sign)
      // the car park nearest the shop's front, within 70 m: a totem where its edge comes closest to a street, facing it
      let lot = null, ld = 70;
      for (const a of P.areas) {
        if (a.k !== 'parking' || a.ptype === 'underground' || a.ptype === 'multi-storey') continue;
        for (let i = 0; i < a.p.length; i += 2) { const d = hyp2(a.p[i] - cx, a.p[i + 1] - cz); if (d < ld) { ld = d; lot = a; } }
      }
      if (!lot || totems.includes(lot)) continue;
      const lp = pairs(lot.p); let tb = null;
      for (let i = 0; i < lp.length - 1; i++) {
        const a = lp[i], b = lp[i + 1], l = hyp2(b[0] - a[0], b[1] - a[1]);
        for (let u = 1; u < l - 1; u += 3) {
          const x = a[0] + (b[0] - a[0]) * u / l, z = a[1] + (b[1] - a[1]) * u / l;
          if (!inBounds(x, z) || inB(x, z) || wallWithin(x, z, 2) || occHit(x, z, 1.5) || road(x, z) || road(x + 1.8, z) || road(x - 1.8, z) || road(x, z + 1.8) || road(x, z - 1.8)) continue;   // (off the asphalt by a car's width: the cars parked along the kerb stay where they were)
          const nr = nearRoad(x, z, 25); if (nr && (!tb || nr.d < tb.d)) tb = { x, z, d: nr.d, px: nr.px, pz: nr.pz };
        }
      }
      if (!tb) continue;
      const fl = hyp2(tb.px - tb.x, tb.pz - tb.z) || 1, fx = (tb.px - tb.x) / fl, fz = (tb.pz - tb.z) / fl, ty = gy(tb.x, tb.z);
      const prior=colls.length;
      put('smk_totem', tb.x, ty, tb.z, Math.atan2(fx, fz));
      if(colls.length===prior)continue;
      const face={start:SP.length/3,local:null};
      labels.push(face);
      colls[prior].label=face;
      occAdd(tb.x, tb.z, 1.2); totems.push(lot);
      for (const sd of [1, -1]) { const T = frame(tb.x, tb.z, fx * sd, fz * sd); quad(T(-1.6, ty + 4.5, 0.145), T(1.6, ty + 4.5, 0.145), T(1.6, ty + 5.3, 0.145), T(-1.6, ty + 5.3, 0.145), WHITE, cellUv(s.k)); }
    }
    if (SP.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(SC, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2));
      g.setIndex(SI);
      for(const label of labels)label.position=g.attributes.position;
      g.computeVertexNormals();
      res.smk = { geo: g, lamps: new Float32Array(shops), fronts };
    }
    stats.supermarkets = sites.length; stats.smk_totems = totems.length;
  }

  // ---------- 3. zebra crossings (decals) from OSM nodes plus junction arms
  const zebras = [];   // where they are: no car parks on a crossing (6b)
  const zebraFootprints = [];
  {
    const zb = new MB(), col = C('#d9d7cc'), colw = C('#bdbcb2');
    let nz = 0, mapped = 0; const done = [];
    const paintable = (x, z) => road(x, z) && !raisedMask(x, z);
    const crossingRoad = r => !r.br && !r.tn;
    const zebra = (cx, cz, tx, tz, rnd = rand, ext = null, mappedRoad = null) => {   // (rnd: the side-street zebras below draw from their own stream, so that adding them moves nothing else in the tile; ext: their measured width)
      // stripes lie along the road (t) and are stacked across it (n)
      const nx = -tz, nzz = tx;
      // Keep the old random draws so other sequentially seeded props retain their positions.
      const wear = [];
      let measured = true;
      let e1 = ext ? ext.e1 : march(cx, cz, nx, nzz, 9, road), e2 = ext ? ext.e2 : march(cx, cz, -nx, -nzz, 9, road);
      if (e1 + e2 >= 4.5 && e1 + e2 <= 16) {
        for (let u = -e2 + 0.45; u <= e1 - 0.45; u += 0.95) wear.push([rnd() < 0.2 ? 0.79 : 1, rnd() < 0.2 ? colw : col]);
      } else {
        // A mapped crossing projected onto an island or a narrow street can lack a continuous
        // asphalt span at its centre. Use only its road envelope, then clip every bar to the mask.
        const roadWidth = mappedRoad?.cw || mappedRoad?.w;
        if (!(roadWidth >= 3 && roadWidth <= 16)) return;
        e1 = e2 = roadWidth / 2;
        measured = false;
      }
      // Don't generate junction crossings on the coach stands. Keep mapped crossings.
      if (!mappedRoad && S.x0 === 500 && S.z0 === 500 && fazelloSpaces.some(b => {
        const dx = cx - b.x, dz = cz - b.z, sn = Math.sin(b.angle), cs = Math.cos(b.angle);
        return Math.abs(dx*sn + dz*cs) < b.length/2 + 1 && Math.abs(dx*cs - dz*sn) < b.width/2 + 1;
      })) return;
      const length = zebraLengthForRoad(mappedRoad);
      const fragments = [];
      const wearScale = Math.abs(cx-266.2)<.5 && Math.abs(cz-82.3)<.5 ? .53 : 1;
      const emit = (corners, bar) => {
        const [shade, color] = wear[bar] || [1, col];
        zb.face(color, corners, shade * wearScale);
      };
      const bars = paintZebraCrossing({ x: cx, z: cz, tx, tz, e1, e2 }, {
        groundY, paintable, length,
        emit: measured ? emit : (corners, bar, start, end) => fragments.push({ corners, bar, start, end }),
      });
      // When the real cross-section is unknown, two adjacent painted stripes must establish
      // the crossing. An isolated stripe on each side of a pavement can look like lane paint.
      const supported = measured || fragments.some(a => fragments.some(b =>
        b.bar === a.bar + 1 && Math.min(a.end, b.end) - Math.max(a.start, b.start) >= 1.2));
      if (bars && supported) {
        if (!measured) for (const fragment of fragments) emit(fragment.corners, fragment.bar);
        nz++;
        if (mappedRoad) mapped++;
        zebraFootprints.push({ x: cx, z: cz, tx, tz, e1, e2, length });
      }
      done.push([cx, cz]); zebras.push([cx, cz]);
    };
    for (const it of osm) {
      if (it.k !== 'crossing') continue;
      zebras.push([it.x, it.z]);   // marked or not: nobody parks on a crossing
      if (!crossingHasPaint(it)) { done.push([it.x, it.z]); continue; }
      if (done.some(d => hyp2(d[0] - it.x, d[1] - it.z) < 10)) continue;
      const nr = nearRoad(it.x, it.z, 5, crossingRoad); if (!nr) continue;
      if (nr.road.k === 'service' && rand() < 0.5 || fastAt(nr.road, nr.px, nr.pz)) continue;
      zebra(nr.px, nr.pz, nr.tx, nr.tz, rand, null, nr.road);
    }
    // the mouth of a side street on a main road: a zebra across the side street just past the flare of its mouth (src/roads/streets.js sideZebrasIter decides where, with the paint, which
    // leaves it clear); drawn here with the junction it belongs to, so the zebras placed after it see it as before
    const side = new Map(), jk = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
    for (const q of S.sideZebras) { const k = jk(q.jx, q.jz); if (!side.has(k)) side.set(k, []); side.get(k).push(q); }
    const zr = rng(S.seed3 + 4241);
    for (const j of junctions) {
      for (const q of side.get(jk(j.x, j.z)) || []) zebra(q.x, q.z, q.tx, q.tz, zr, q);
      // junction arms on real streets
      if (j.roads.size < 3 && j.n < 3) continue;
      for (const ri of j.roads) {
        const r = S.roads[ri]; if (!crossingRoad(r) || !(r.k === 'primary' || r.k === 'secondary' || r.k === 'tertiary')) continue;
        const p = pairs(r.p); let idx = p.findIndex(v => Math.abs(v[0] - j.x) < 0.2 && Math.abs(v[1] - j.z) < 0.2); if (idx < 0) continue;
        const o = idx === 0 ? p[1] : idx === p.length - 1 ? p[p.length - 2] : p[idx + 1]; if (!o) continue;
        const L = hyp2(o[0] - j.x, o[1] - j.z); if (L < 14) continue;
        const tx = (o[0] - j.x) / L, tz = (o[1] - j.z) / L, cx = j.x + tx * 6.5, cz = j.z + tz * 6.5;
        if (done.some(d => hyp2(d[0] - cx, d[1] - cz) < 12) || !road(cx, cz) || rand() < 0.35 || fastAt(r, j.x, j.z)) continue;
        zebra(cx, cz, tx, tz);
      }
    }
    if (nz) {
      const geometry = zb.geo();
      geometry.userData.crossings = { mapped, procedural: nz - mapped };
      res.decals.push(geometry);
    }
    stats.zebra_crossings = nz;
  }

  const QC5 = proj(38.1151, 13.3622);
  // ---------- 4. procedural street lamps
  const lampNear = (x, z, r) => lampsReal.some(q => hyp2(q.x - x, q.z - z) < r) || occHit(x, z, r * 0.5);
  {
    // tall pole lamps along the curbs of the wide streets
    const lampPts = [];
    for (const flat of S.curbs) {
      if (BUD.over()) yield;
      const p = pairs(flat); let acc = R(0, 25);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 0.01) continue;
        const nx = -dz / L, nz = dx / L;
        for (let s = acc; s < L; s += 34 + R(0, 8)) {
          const x = a[0] + dx * s / L - nx * 0.55, z = a[1] + dz * s / L - nz * 0.55;
          acc = s - L;
          if (!inBounds(x, z) || !raisedMask(x, z) || inB(x, z)) continue;
          const nr = nearRoad(x, z, 14); if (!nr || !(nr.road.k === 'primary' || nr.road.k === 'secondary' || nr.road.k === 'tertiary')) continue;
          if (nr.road.k === 'tertiary' && rand() < 0.45) continue;
          if (lampNear(x, z, 20) || lampPts.some(q => hyp2(q[0] - x, q[1] - z) < 22) || wallWithin(x, z, 0.5)) continue;
          if (nearJunction(x, z, 4) || hyp2(x, z) < 45 || hyp2(x - QC5[0], z - QC5[1]) < 50) continue;
          lampPts.push([x, z]);
          // Keep procedural posts clear of the 2.4 m wide tram. Mapped
          // lights, signals, catenary poles and station fittings stay put.
          if (!onRails?.(x, z, 1.55)) put('lamp_pole', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI / 2);
          occAdd(x, z, 0.5);
        }
        acc = Math.max(0, acc);
      }
    }
    stats.lamp_poles_proc = lampPts.length;
  }
  {
    // the fast roads (src/roads/expressway.js) stand under tall double-arm poles beside the rail, every 40 m on the right of the carriageway (photos nw29, nw30, zs12); where a mapped lamp is near, that one is the pole
    let n = 0;
    for (const r of S.roads) {
      if (!isFastRoad(r) || r.k === 'motorway_link' || (r.cw || r.w) < 5.5) continue;
      if (BUD.over()) yield;
      const p = pairs(r.p); let acc = hash3(r.p[0], r.p[1], 9) * 40;   // (not from the shared stream: the rest of the tile builds as it did)
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 0.01) continue;
        const tx = dx / L, tz = dz / L, nx = -tz * (r.o === -1 ? -1 : 1), nz = tx * (r.o === -1 ? -1 : 1);   // right of travel
        let s = acc;
        for (; s < L; s += 40) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (!inBounds(cx, cz) || !road(cx, cz) || nearJunction(cx, cz, 12) || !fastAt(r, cx, cz)) continue;
          const e = march(cx, cz, nx, nz, 12, road), x = cx + nx * (e + 2.4), z = cz + nz * (e + 2.4);
          if (e > 11 || !inBounds(x, z) || road(x, z) || inB(x, z) || wallWithin(x, z, 0.6) || lampNear(x, z, 24)) continue;
          put('lamp_pole', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI / 2); occAdd(x, z, 0.5); n++;
        }
        acc = s - L;
      }
    }
    stats.lamp_poles_fast = n;
  }
  {
    // billboards along the open fast roads (photos su07, su09, nw30; none in the OSM data): now and then, on the right of travel well beyond the rail and the tall lamps, angled to the traffic that comes,
    // one of the thirteen adverts. Never near a junction or a building, on or next to the asphalt (it may stand in a separator wide enough), on a slope or within 40 m of another one. About one in BB_EVERY m of each carriageway.
    const BB_STEP = 30, BB_EVERY = 250, BB_OFF = 5.5;
    const bbs = []; let n = 0;
    for (const r of S.roads) {
      if (!isFastRoad(r) || r.k === 'motorway_link' || r.o === -1) continue;
      if (BUD.over()) yield;
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
        const tx = dx / L, tz = dz / L, nx = -tz, nz = tx;   // right of travel
        for (let s = BB_STEP * hash3(a[0], a[1], 6.1); s < L; s += BB_STEP) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (hash3(cx * 0.13, cz * 0.17, 8.3) > BB_STEP / BB_EVERY || !inBounds(cx, cz) || !road(cx, cz) || nearJunction(cx, cz, 25) || !fastAt(r, cx, cz)) continue;
          const e = march(cx, cz, nx, nz, 12, road); if (e > 11) continue;
          const x = cx + nx * (e + BB_OFF), z = cz + nz * (e + BB_OFF);
          if (!inBounds(x, z) || march(x, z, -nx, -nz, BB_OFF - 1.5, (qx, qz) => !road(qx, qz)) < BB_OFF - 1.8 || road(x + nx * 2, z + nz * 2) || road(x + tx * 3.5, z + tz * 3.5) || road(x - tx * 3.5, z - tz * 3.5) || inB(x, z) || wallWithin(x, z, 4) || occHit(x, z, 3.2) || nearJunction(x, z, 25)) continue;
          if (Math.abs(gy(x, z) - gy(cx, cz)) > 1.5 || bbs.some(q => hyp2(q[0] - x, q[1] - z) < 40)) continue;
          const fx = -tx * 0.85 - nx * 0.53, fz = -tz * 0.85 - nz * 0.53;   // facing the oncoming traffic, turned 32 degrees to the road
          // the advert: a fixed hash of the position (the same for everyone), stepped on past the ones the billboards of this tile within 800 m already show
          const near = bbs.filter(q => hyp2(q[0] - x, q[1] - z) < 800).map(q => q[2]);
          let k = Math.floor(hash3(x, z, 1.7) * POSTERS) % POSTERS;
          for (let j = 0; j < POSTERS && near.includes(k); j++) k = (k + 5) % POSTERS;   // (5 and 13 are coprime: the steps visit every advert)
          yield* MATS.poster.userData.need(BUD); put('billboard', x, gy(x, z), z, Math.atan2(fx, fz), 1, posterCol(k)); occAdd(x, z, 3.2); bbs.push([x, z, k]); n++;
        }
      }
    }
    stats.billboards = n;
  }
  {
    // wall lanterns on street-facing facades, denser towards Quattro Canti
    let n = 0;
    for (const o of own) {
      if (BUD.over()) yield;
      const ring = o.outer;
      for (let q = 0; q < ring.length; q++) {
        const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz);
        if (L < 7) continue;
        const cxm = (A[0] + B[0]) / 2, czm = (A[1] + B[1]) / 2;
        if (!inBounds(cxm, czm)) continue;
        const dist = distEff(cxm, czm), pk = Math.max(0.04, 0.5 - dist / 1700) * DEN;
        let nx = dz / L, nz = -dx / L;
        if (inB(cxm + nx * 0.5, czm + nz * 0.5)) { nx = -nx; nz = -nz; }
        for (let s = R(3, 14); s < L - 3; s += R(22, 38)) {
          if (rand() > pk) continue;
          const x = A[0] + dx * s / L, z = A[1] + dz * s / L;
          if (inB(x + nx * 0.5, z + nz * 0.5) || inB(x + nx * 2.2, z + nz * 2.2)) continue;
          const ox = x + nx * 1.2, oz = z + nz * 1.2;
          if (!asphalt(ox, oz) && !raisedMask(ox, oz) && !paving(ox, oz)) continue;
          if (lampNear(x, z, 14)) continue;
          put('lamp_wall', x, groundY(ox, oz) + (raisedMask(ox, oz) ? CURB : 0), z, Math.atan2(nx, nz));
          occAdd(x, z, 6); n++;
        }
      }
    }
    stats.wall_lanterns_proc = n;
  }

  // candelabra around the larger paved piazze
  {
    let n = 0;
    for (const a of S.areas) {
      if (BUD.over()) yield;
      if (a.k !== 'plaza') continue;
      const pts = pairs(a.p), area = Math.abs(signedArea(pts));
      if (area < 600 || area > 25000) continue;
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      if (!inBounds(cx, cz)) continue;
      for (let i = 0; i < pts.length; i++) {
        const A = pts[i], B = pts[(i + 1) % pts.length], L = hyp2(B[0] - A[0], B[1] - A[1]); if (L < 5) continue;
        const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
        const inward = inPoly(pts, A[0] + (-uz) * 1.5, A[1] + ux * 1.5) ? 1 : -1;
        for (let s = 3; s < L - 2; s += 24) {
          const x = A[0] + ux * s + (-uz) * inward * 1.4, z = A[1] + uz * s + ux * inward * 1.4;
          if (!inBounds(x, z) || inB(x, z) || road(x, z) || wallWithin(x, z, 0.8) || lampNear(x, z, 16)) continue;
          put('candelabra', x, gy(x, z), z, R(0, TAU)); occAdd(x, z, 6); n++;
        }
      }
    }
    stats.candelabra = n;
  }

  // ---------- 5. bollards where paved zones meet traffic
  {
    let n = 0, cap = 260;
    for (const poly of S.paving) {
      const ring = pairs(poly[0]);
      for (let i = 0; i < ring.length && n < cap; i++) {
        const A = ring[i], B = ring[(i + 1) % ring.length], L = hyp2(B[0] - A[0], B[1] - A[1]); if (L < 1) continue;
        const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
        for (let s = 0.5; s < L; s += 6.5) {
          const x = A[0] + ux * s, z = A[1] + uz * s;
          if (!inBounds(x, z)) continue;
          // road must be on one side only, within a metre
          const a1 = asphalt(x - uz * 0.9, z + ux * 0.9), a2 = asphalt(x + uz * 0.9, z - ux * 0.9);
          const hush = hushed(x, z);
          if (a1 === a2 || inB(x, z) || (!hush && treeCleared(x, z))) continue;   // (the access road of the stadium crosses a pavement here: no bollards across it)
          const sx = x + (a1 ? -uz : uz) * 0.1, sz = z + (a1 ? ux : -ux) * 0.1;
          if (road(sx, sz) || occHit(sx, sz, 0.3) || wallWithin(sx, sz, 0.4)) continue;
          if (!hush && !onRails?.(sx, sz, 1.55)) put(ZONES[zoneOf(sx, sz)]?.sub ? 'bollard_rw' : 'bollard', sx, groundY(sx, sz) + (raisedMask(sx, sz) ? CURB : 0.01), sz);
          occAdd(sx, sz, 0.3); n++;
        }
      }
    }
    stats.bollards_proc = n;
  }

  // ---------- 5c. the outskirts: red and white posts along the kerb of a forecourt (street photos of Brancaccio and Sperone: a row of them wherever the ground between the kerb and a row of shutters is
  // wide enough to park on). A kerb stretch with the asphalt on one side and a wall 4 to 12 m behind it, in a zone flagged `sub`; one 24 m stretch in three, a post every 2.4 m, at most 120 a tile. Hashes only.
  {
    let n = 0; const cap = 120;
    for (const flat of S.curbs) {
      if (n >= cap) break;
      const p = pairs(flat); let s0 = 0, blk = -1, on = false, sx = 0, sz = 0, next = 1.6;   // the kerb is walked by length, in 24 m stretches: each is fenced or not as a whole
      for (let i = 0; i < p.length - 1 && n < cap; i++) {
        const A = p[i], B = p[i + 1], L = hyp2(B[0] - A[0], B[1] - A[1]); if (L < 0.05) continue;
        const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
        for (; next < s0 + L && n < cap; next += 2.4) {
          const t = next - s0, x0 = A[0] + ux * t, z0 = A[1] + uz * t, bi = Math.floor(next / 24);
          if (bi !== blk) {
            blk = bi; on = false;
            if (!inBounds(x0, z0) || hash3(p[0][0] * 0.31 + bi, p[0][1] * 0.47, 5.3) > 0.35 || !ZONES[zoneOf(x0, z0)]?.sub) continue;
            const a1 = asphalt(x0 - uz * 0.9, z0 + ux * 0.9), a2 = asphalt(x0 + uz * 0.9, z0 - ux * 0.9); if (a1 === a2) continue;
            sx = a1 ? uz : -uz; sz = a1 ? -ux : ux;   // away from the asphalt
            on = !inB(x0 + sx * 3.5, z0 + sz * 3.5) && wallWithin(x0 + sx * 7, z0 + sz * 7, 8);   // a wall 4 to 15 m behind the kerb, open ground between
          }
          if (!on) continue;
          const x = x0 + sx * 0.3, z = z0 + sz * 0.3;
          if (!inBounds(x, z) || road(x, z) || inB(x, z) || occHit(x, z, 0.3) || nearJunction(x, z, 4) || treeCleared(x, z)) continue;
          if (!hushed(x, z) && !onRails?.(x, z, 1.55)) put('bollard_rw', x, groundY(x, z) + (raisedMask(x, z) ? CURB : 0.01), z);
          occAdd(x, z, 0.3); n++;
        }
        s0 += L;
      }
    }
    stats.bollards_sub = n;
  }

  // ---------- 5b. the painted paletti of the Foro Italico (src/props/foro-paletti.js): breakable props, the look picked by position (no random numbers taken)
  for (let i = 0; i < PALETTI.length; i += 2) {
    const x = PALETTI[i], z = PALETTI[i + 1];
    if (!inBounds(x, z)) continue;
    const variant = 'paletto' + (((i * 1327104081) >>> 0) % 997 % 3 ? ((i * 2654435761 >>> 0) % 997) % 5 : 5 + ((i * 2654435761 >>> 0) % 997) % 6);
    put(DETAIL_ON ? 'paletto0' : variant, x, groundY(x, z), z, 0, 1, MODELS[variant].paletteOffset);
  }

  // ---------- 6. cars, cassonetti, market stalls along the carriageways
  let carCount = 0;
  const parkingSurfaceAt = S.parkingSurfaceAt || ((x, z) => (road(x, z) || paving(x, z)) && !raisedMask(x, z) && !inB(x, z));
  const mappedBays = [];   // (a loop and not a filter: each live fit of an inferred bay reads the street surfaces about thirty times, a tile's worth took 120 ms in one go; baked, it is a lookup)
  const fitA = parkingFit(S.tk, 'a', bay => parkingBayFits(bay, parkingSurfaceAt, 0.45));
  for (const bay of parkingBays(SIGNAGE_BAYS ? S.signage?.bays : undefined)) {
    if (bay.provenance === 'inferred') { if (BUD.over()) yield; if (!fitA(bay)) continue; }
    mappedBays.push(bay);
  }
  const nearbyBays = parkingBays(SIGNAGE_BAYS ? S.nearbyBays : undefined);
  const inferredBays = yield* parkingLotBaysIter(SIGNAGE_BAYS ? S.signage?.lots : undefined, mappedBays.concat(nearbyBays), inPoly,
    parkingFit(S.tk, 'b', bay => parkingBayFits(bay, parkingSurfaceAt)), BUD.over);
  const allBays = mappedBays.concat(inferredBays);
  const reservedBayFootprints = allBays.concat(nearbyBays);
  const mappedSignPosts = SIGNAGE_VERTICAL ? (S.signage?.signs || []).concat(S.nearbySigns || [])
    .filter(sign => sign.mount !== 'wall' && Number.isFinite(sign.x) && Number.isFinite(sign.z)) : [];
  const laneCorridors = parkingLaneTest(reservedCorridors(S.signage?.busCorridors, 'bus')
    .concat(reservedCorridors(S.signage?.cycleCorridors, 'cycle')));
  const reservedLaneMarks = S.signage?.laneMarks?.filter(mark => mark.k === 'cycle') || [];
  const allowsBayCar = (x, z, hx, hz, spec, bay) => {
    for (const end of [-1, 1]) for (const side of [-1, 1]) {
      const px = x + hx * end * spec.L / 2 - hz * side * spec.W / 2;
      const pz = z + hz * end * spec.L / 2 + hx * side * spec.W / 2;
      if (!inPoly(bay.points, px, pz)) return false;
    }
    return true;
  };
  // one car, footprint (body and four corners) wholly on asphalt, off the walls and the other props; (hx, hz) is where its nose points
  // (inset: the sides are tested that far inside the body; the asphalt mask has 0.5 m cells, and a car at the kerb has its wheels on the very edge of the asphalt)
  const placeCar = (x, z, hx, hz, model = wpick(CARS), paint = null, inset = 0, mappedBay = null) => {
    const sp = SPECS[model], L = sp.L, W = sp.W;
    if (mappedBay && !allowsBayCar(x, z, hx, hz, sp, mappedBay)) return false;
    if (laneCorridors?.(x, z, hx, hz, L, W)) return false;
    for (const crossing of zebraFootprints) {
      const dx = x - crossing.x, dz = z - crossing.z;
      if (Math.abs(dx) > 15 || Math.abs(dz) > 15) continue;
      const { tx, tz, e1, e2, length } = crossing;
      const along = dx * tx + dz * tz, across = -dx * tz + dz * tx;
      const alignment = Math.abs(hx * tx + hz * tz), perpendicular = Math.abs(-hx * tz + hz * tx);
      const carAlong = (L * alignment + W * perpendicular) / 2;
      const carAcross = (L * perpendicular + W * alignment) / 2;
      if (Math.abs(along) < length / 2 + carAlong + 0.35 &&
          across > -e2 - carAcross - 0.2 && across < e1 + carAcross + 0.2) return false;
    }
    for (const bay of mappedBay ? nearbyBays : reservedBayFootprints) {
      if (Math.abs(bay.x - x) > 8 || Math.abs(bay.z - z) > 8) continue;
      if (Math.hypot(bay.x - x, bay.z - z) < Math.hypot(bay.length, bay.width) / 2 + L / 2) return false;
    }
    for (const sign of mappedSignPosts) if (Math.abs(sign.x - x) < L && Math.abs(sign.z - z) < L) {
      const dx = sign.x - x, dz = sign.z - z;
      if (Math.abs(dx * hx + dz * hz) < L / 2 + 0.3 && Math.abs(-dx * hz + dz * hx) < W / 2 + 0.3) return false;
    }
    for (const mark of reservedLaneMarks) {
      const dx = x - mark.x, dz = z - mark.z;
      if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;
      if (Math.abs(dx * mark.dx + dz * mark.dz) < 6 + L / 2 &&
          Math.abs(dx * mark.dz - dz * mark.dx) < 0.75 + W / 2) return false;
    }
    const fx = hx * L / 2, fz = hz * L / 2, wx = -hz * (W / 2 + 0.08 - inset), wz = hx * (W / 2 + 0.08 - inset);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const px = x + fx * a + wx * b, pz = z + fz * a + wz * b;
      const supportedSurface = road(px, pz) || (mappedBay && paving(px, pz) && !raisedMask(px, pz) && !inB(px, pz));
      if (!supportedSurface || wallWithin(px, pz, 0.12)) return false;
    }
    if (occHit(x, z, L * 0.4) || occHit(x + hx * L * 0.3, z + hz * L * 0.3, 1) || occHit(x - hx * L * 0.3, z - hz * L * 0.3, 1)) return false;
    if (blocksThroughRoad(x, z, hx, hz, sp.c, nearRoad)) return false;
    put(model, x, groundY(x, z), z, Math.atan2(hx, hz), 1, paint || burntCar(x, z) || carPaint(model));
    occAdd(x, z, L * 0.36); occAdd(x + hx * L * 0.3, z + hz * L * 0.3, 0.9); occAdd(x - hx * L * 0.3, z - hz * L * 0.3, 0.9);
    carCount++; return true;
  };
  const MARKET = /Ballar|Vucciria|Caracciolo|Chiappara|Maccheronai|Garraffello|Cassari|Argenteria/;
  {
    const CAR_CLASSES = { residential: 0.62, tertiary: 0.5, secondary: 0.38, unclassified: 0.6, service: 0.3, living_street: 0.28, primary: 0.3 };
    let bins = 0, stalls = 0;
    // Messina Marine, Mapillary 206728914336452. Two adjacent refuse
    // containers by the seafront kerb. Reserve the pocket before parked cars.
    if (inBounds(2711,1319)) {
      const tx=-.884, tz=-.468, nx=-tz, nz=tx;
      for (const along of [0,1.8,3.6,5.4]) {
        const cx=2711+tx*along, cz=1319.27+tz*along;
        const edge=march(cx,cz,nx,nz,10,road);
        if (edge<4 || edge>9 || nearJunction(cx,cz,6)) continue;
        const x=cx+nx*(edge+.88), z=cz+nz*(edge+.88);
        if (road(x,z) || inB(x,z) || !wallClear(x,z,.8) || occHit(x,z,.8) ||
            onCrossing?.(x,z) || onRails?.(x,z,1.5) || nearFence(x,z,.85) ||
            laneCorridors?.(x,z,tx,tz,1.6,1.2) || Math.abs(gy(x,z)-gy(cx,cz))>.45) continue;
        const over=bins===0;
        put(over?'bin_over':'bin_big',x,gy(x,z),z,Math.atan2(-nx,-nz));
        occAdd(x,z,.8); binSites.push([x,z,nx,nz,tx,tz,over]);
        if (++bins===2) break;
      }
    }
    for (let ri = 0; ri < S.roads.length; ri++) {
      const r = S.roads[ri]; if (BUD.over()) yield;
      const base = CAR_CLASSES[r.k] * zoneCars(r); if (!base) continue;
      const market = MARKET.test(r.n || '');
      const p = pairs(r.p); let carry = R(0, 5);
      let binGap = R(10, 40);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 0.5) continue;
        const tx = dx / L, tz = dz / L, rx = -tz, rz = tx;   // right of travel
        for (let s = carry; s < L; s += 5.7) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (!inBounds(cx, cz, 10)) continue;
          const jn = nearJunction(cx, cz, 8);
          for (let side = 0; side < 2; side++) {
            const sg = side ? -1 : 1, nx = rx * sg, nz = rz * sg;
            const e = march(cx, cz, nx, nz, 9, road), e2 = march(cx, cz, -nx, -nz, 9, road);
            if (e < 1.2) continue;
            if (market) {
              if (e + e2 > 3 && rand() < 0.45 && !jn) {
                const d = e - 1.0, x = cx + nx * d, z = cz + nz * d;
                if (wallClear(x, z, 0.5) && !occHit(x, z, 1.1)) {
                  // stalls face the street centre line
                  put('stall_table', x, groundY(x, z), z, Math.atan2(-nx, -nz)); occAdd(x, z, 1.1); stalls++;
                  if (rand() < 0.75) put('umbrella', x, groundY(x, z), z, R(0, TAU), 1, C(pick(['#ece4ca', '#e8dfc0', '#2f6b49', '#2f5f93', '#b73a2c', '#d9a62a']))), occAdd(x, z, 1.1);
                }
              }
              continue;
            }
          }
          // cassonetti: groups at the kerb every so often
          binGap -= 5.7;
          if (binGap < 0 && !jn && r.k !== 'service' && !fastAt(r, cx, cz)) {
            binGap = R(110, 260);
            const side = rand() < 0.5 ? 1 : -1, nx = rx * side, nz = rz * side, e = march(cx, cz, nx, nz, 9, road);
            if (e > 2.6) {
              const nb = 1 + Math.floor(rand() * 3), d = e + 0.85;   // past the kerb, on the pavement
              let ok = 0;
              // a row like the photos (3 to 5 side by side, 1.55 m apart): the extra bins past the first nb take no random numbers, so the rest of the tile stays where it was
              const nAll = Math.min(5, nb + 1 + Math.floor(hash3(cx * 0.31, cz * 0.31, 7.7) * 3));
              for (let q = 0; q < nAll; q++) {
                const x = cx + nx * d + tx * q * 1.55, z = cz + nz * d + tz * q * 1.55;
                if (q >= nb) { if (road(x, z) || !raisedMask(x, z) || !wallClear(x, z, 0.7) || occHit(x, z, 0.8)) continue;
                  if (Math.abs(x - 267) < 5 && Math.abs(z - 91) < 5) continue;
                const over = hash3(x * 0.7, z * 0.7, 3) < 0.18 + 0.5 * squalor(x, z) * (r.k === 'primary' || r.k === 'secondary' ? 0.4 : 1);
                  put(over ? 'bin_over' : 'bin_big', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI + (hash3(x, z, 5.1) - 0.5) * 0.12); occAdd(x, z, 0.8); ok++; bins++; binSites.push([x, z, nx, nz, tx, tz, over]); continue; }
                if (road(x, z) || !raisedMask(x, z) || !wallClear(x, z, 0.7) || occHit(x, z, 0.8)) continue;   // only where there is pavement room
                if (Math.abs(x - 267) < 5 && Math.abs(z - 91) < 5) continue;
                const over = hash3(x * 0.7, z * 0.7, 3) < 0.18 + 0.5 * squalor(x, z) * (r.k === 'primary' || r.k === 'secondary' ? 0.4 : 1);
                put(over ? 'bin_over' : 'bin_big', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI + R(-0.06, 0.06)); occAdd(x, z, 0.8); ok++; bins++; binSites.push([x, z, nx, nz, tx, tz, over]);
                if (rand() < 0.3) { put('bags', x + nx * 0.2 - tx * 0.4, gy(x, z), z + nz * 0.2 - tz * 0.4, R(0, TAU), R(0.8, 1.1)); }
              }
              if (ok && rand() < 0.3) { const x = cx + nx * d - tx * 1.6, z = cz + nz * d - tz * 1.6; if (wallClear(x, z, 0.5) && !occHit(x, z, 0.7)) put('bags', x, gy(x, z), z, R(0, TAU), R(0.8, 1.2)); }
            }
          }
        }
        carry = ((carry - L) % 5.7 + 5.7) % 5.7;
      }
    }
    stats.cassonetti_proc = bins; stats.stalls = stalls;
  }

  // ---------- 6b. parked cars along the kerbs
  // Nose to tail, as on the real streets: runs of cars with an empty space now and then, on both sides of the residential streets and the avenues, on one
  // side where the carriageway is too narrow for two rows and a car passing between them. OSM parking:lane / parking:both (tiles bake them as r.pk, the
  // left and the right of the way: n none, p parallel, q perpendicular, d diagonal) win where they exist; elsewhere parallel, thinner towards the
  // outskirts. Never: on bridges or in tunnels, within 6 m of a junction (side streets and driveways keep clear), on a crossing, near a bus stop,
  // on tram tracks. They are the traffic's cars (see SPECS: pushed when nudged, launched like the traffic when hit).
  // Outside the old centre the thinning follows the houses along the street (builtUp), not only the district seed that happens to be near: a village street no seed
  // reaches was counted as countryside (a third of the cars), and at the kerb a footprint that fits the asphalt by a hand's width often failed the 0.5 m cells of its mask.
  {
    // A merged junction or parallel carriageways can exceed the 9 m
    // search radius. Verify the next mask cell before calling that a kerb.
    // Mapped parking bays use their own geometry.
    const kerbDistance = (c, nx, nz) => {
      const e = march(c[0], c[1], nx, nz, 9, road);
      return e >= 8.99 && road(c[0] + nx * 9.3, c[1] + nz * 9.3) ? 0 : e;
    };
    const PK_CLASS = { primary: 0.55, secondary: 0.72, tertiary: 0.82, unclassified: 0.78, residential: 0.9, living_street: 0.5, service: 0.35 };
    const PK_CAP = Math.round(900 * S.den / 0.8);
    const stops = P.items.filter(i => i.k === 'busstop').map(i => [i.x, i.z]);
    for (let i = 0; i + 1 < BUS_STOPS.length; i += 2) { const x = BUS_STOPS[i], z = BUS_STOPS[i + 1]; if (x > S.x0 - 40 && x < S.x1 + 40 && z > S.z0 - 40 && z < S.z1 + 40) stops.push([x, z]); }
    const rails = [];   // tram rail segments near the tile
    for (const ln of S.tram || []) for (let i = 0; i + 3 < ln.length; i += 2) {
      const ax = ln[i], az = ln[i + 1], bx = ln[i + 2], bz = ln[i + 3];
      if (Math.max(ax, bx) > S.x0 - 20 && Math.min(ax, bx) < S.x1 + 20 && Math.max(az, bz) > S.z0 - 20 && Math.min(az, bz) < S.z1 + 20) rails.push([ax, az, bx, bz]);
    }
    const RZ = rampZones(), inRampZone = (x, z) => { for (const q of RZ) if (hyp2(q.zx - x, q.zz - z) < q.zl / 2 + 4) return true; return false; };
    const nearList = (list, x, z, r) => { for (const q of list) if (hyp2(q[0] - x, q[1] - z) < r) return true; return false; };
    const nearRail = (x, z, r) => {
      for (const q of rails) {
        const dx = q[2] - q[0], dz = q[3] - q[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / l2));
        if (hyp2(x - q[0] - dx * t, z - q[1] - dz * t) < r) return true;
      }
      return false;
    };
    const blocked = (x, z, hx, hz, L) => {   // the car's centre and its two ends
      for (const k of [0, -0.45, 0.45]) {
        const px = x + hx * L * k, pz = z + hz * L * k;
        if (nearJunction(px, pz, 6) || nearList(zebras, px, pz, 3.2) || nearList(stops, px, pz, 12) || inRampZone(px, pz) || (rails.length && nearRail(px, pz, 2.7))) return true;
      }
      return false;
    };
    if(S.x0===500 && S.z0===500){
      for(const {x,z,angle,model,paint} of fazelloSpaces){
        if(!model)continue;
        if(model==='tourCoach'&&!MODELS.tourCoach){
          const geo=distanceMesh(streetFinish(model,coach(true).geometry()),budgets[0]);
          MODELS.tourCoach={geo,parked:true,mat:'veh',tint:true};
        }
        put(model,x,groundY(x,z),z,angle,1,C(paint));
        for(const [,d,r] of SPECS[model].c)occAdd(x+d*Math.sin(angle),z+d*Math.cos(angle),r);
        carCount++;
      }
    }
    let bayCars = 0;
    for (const bay of allBays) {
      if (BUD.over()) yield;
      if (bay.sourceKind === "fazello" || bay.reserved || !inBounds(bay.x, bay.z) || blocked(bay.x, bay.z, bay.hx, bay.hz, bay.length)) continue;
      const random = rng(S.seed3 + Math.round(bay.x * 17 + bay.z * 41));
      // a paid kerb bay (AMAT) is nearly always taken, as in the photos of Mondello, Sferracavallo and the centre; a lot stall or a free bay less so
      if (random() < (bay.color === 'paid' ? 0.1 : 0.28)) continue;
      const model = bay.length >= 4.3 && random() < 0.6 ? 'punto' : bay.length >= 3.9 ? 'panda' : 'smart';
      let direction = 1;
      const street = bay.parallel ? nearRoad(bay.x, bay.z, 9) : null;
      if (street) {
        const side = Math.sign(-(bay.x - street.px) * street.tz + (bay.z - street.pz) * street.tx) || 1;
        const flow = street.road.o || side;
        if ((bay.hx * street.tx + bay.hz * street.tz) * flow < 0) direction = -1;
      }
      const inset = bay.provenance === 'inferred' ? 0.35 : 0;   // (a kerb bay: the wheels may sit on the very edge of the asphalt, as along the plain kerbs)
      if (placeCar(bay.x, bay.z, bay.hx * direction, bay.hz * direction, model, paintBy(model, random(), random()), inset, bay) ||
          (model !== 'smart' && placeCar(bay.x, bay.z, bay.hx * direction, bay.hz * direction, 'smart', paintBy('smart', random(), random()), inset, bay))) bayCars++;   // a bay too short for the first pick takes a small car
    }
    stats.cars_signage_bays = bayCars;
    // Reserve the photographed rows after mapped bays, before random fill.
    // Keep both the tile cap and the through-lane clearance of ordinary cars.
    let surveyCars = 0;
    for (const {x,z,nx,nz,hx,hz} of surveyParking(S.roads,S.x0,S.z0)) {
      if (carCount >= PK_CAP || surveyCars >= 6) break;
      if (BUD.over()) yield;
      const e = kerbDistance([x,z],nx,nz);
      if (e < 2.7) continue;
      const other = march(x,z,-nx,-nz,9,road);
      const random = rng(Math.imul(Math.round(x*131+z*257+nx*3547),0x9e3779b1));
      const model = random()<.45 ? 'punto' : 'panda', {L,W} = SPECS[model];
      const paint = paintBy(model,random(),random());
      for (const inset of [.28,.68]) {
        // Allow the same setback on the other side, plus a clear lane.
        if (e + other < 2.7 + 2*(W+inset)) break;
        const d = e - W/2 - inset, px=x+nx*d, pz=z+nz*d;
        if (!inBounds(px,pz) || blocked(px,pz,hx,hz,L)) continue;
        if (placeCar(px,pz,hx,hz,model,paint,.15)) { surveyCars++; break; }
      }
    }
    stats.cars_survey = surveyCars;
    // The tile's budget (PK_CAP) used to be spent in the order the roads come in the tile, so in a dense tile the last streets got no car at all (zs22: the cap of 900
    // was reached at road 84 of 92 and both kerbs of Via Guadagna stayed empty). A first pass adds up what the streets would ask for (occupancy x kerb length / a car's
    // pitch, both sides where the mapped carriageway is wide enough, PK_YIELD of the slots ending up as cars) and, when that is over the budget, every street's occupancy
    // is scaled down by the same factor, so the cars thin out evenly over the tile instead of stopping at one street.
    const PK_YIELD = 0.64, plan = [];
    let want = 0;
    for (let ri = 0; ri < S.roads.length; ri++) {
      const r = S.roads[ri]; if ((ri & 63) === 63 && BUD.over()) yield;
      const cls = PK_CLASS[r.k]; if (!cls || r.br || r.tn) { plan.push(null); continue; }
      const p = pairs(r.p); if (p.length < 2) { plan.push(null); continue; }
      const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + hyp2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      const len = cum[cum.length - 1]; if (len < 8) { plan.push(null); continue; }
      let h = len / 2, k = 1; while (k < cum.length - 1 && cum[k] < h) k++;
      const u = (h - cum[k - 1]) / (cum[k] - cum[k - 1] || 1), mid = [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * u, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * u];
      // outside the old centre a street of houses that no district seed reaches counts as built-up (builtUp), as in the photos, and a car may stand with its wheels on the very edge of the asphalt; a fast road keeps what it had
      const fast = (r.ms || 0) >= 60 || viale(r, mid[0], mid[1]), outskirts = !fast && !oldCity(mid[0], mid[1]), bu = outskirts ? builtUp(mid[0], mid[1]) : 0;
      const zc = Math.min(1.3, zoneCars(r)), dE = distEff(mid[0], mid[1]);
      const occ = Math.min(0.93, cls * (zc < 1 ? zc + (1 - zc) * bu : zc) * Math.max(0.6, Math.min(1, 1.2 - (dE > 1300 ? dE + (1300 - dE) * bu : dE) / 4000)) * 1.05);
      plan.push({ p, cum, len, outskirts, occ });
      if (r.pk || !fastAt(r, mid[0], mid[1])) want += occ * len * ((r.cw || r.w || 6) >= (r.o ? 6 : 8) ? 2 : 1) / 5.4 * PK_YIELD;
    }
    const pkScale = want > PK_CAP * 0.95 ? PK_CAP * 0.95 / want : 1;
    stats.parked_scale = Math.round(pkScale * 100) / 100;
    let n = 0;
    // Strisce blu: the paid kerb bays of the AMAT belt (Politeama, Liberta, the 1960s grid, the avenues, Via Roma and the station). The AMAT orders place 3,400 of them
    // (signage.bays, drawn by src/signage); the rest of the belt's streets get theirs here, in the same run of slots the parked cars use, so every car of such a
    // street stands in a painted bay. Photos (Via Liberta side lane, Via Sammartino): light blue lines about 12 cm wide, worn; a long line on the lane side with a tick
    // at each end of a bay toward the kerb, and no line along the kerb itself. Not every street of the belt is paid (BLUE_SHARE), and none within reach of a mapped bay.
    const blueCells = new Map(), BC = 8;   // the mapped bays (AMAT, OSM) by 8 m cell: a slot within 6 m of one is theirs
    for (const bay of allBays.concat(nearbyBays)) { const k = Math.floor(bay.x / BC) * 65536 + Math.floor(bay.z / BC); if (!blueCells.has(k)) blueCells.set(k, []); blueCells.get(k).push(bay); }
    const nearMappedBay = (x, z) => { const i = Math.floor(x / BC), j = Math.floor(z / BC); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of blueCells.get((i + a) * 65536 + j + b) || []) if (hyp2(q.x - x, q.z - z) < Math.hypot(q.length || 5, q.width || 2.5) / 2 + 3.5) return true; return false; };
    const bb = new MB(), blueCols = [C('#3b8bd2'), C('#4a97d8'), C('#5d9fcf'), C('#7ea9c6')];   // fresh, a little faded, sun-bleached, nearly gone
    let blueBays = 0; const paintedBays = new Map();
    const crossBay = (x, z, ri) => { const i = Math.floor(x / BC), j = Math.floor(z / BC); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of paintedBays.get((i + a) * 65536 + j + b) || []) if (q[2] !== ri && hyp2(q[0] - x, q[1] - z) < 6) return true; return false; };
    const bayLine = (x0, z0, x1, z1, col, shade) => paintRoadStrip(x0, z0, x1, z1, 0.06, groundY, 0.03, corners => bb.face(col, corners, shade));
    const yellow = C('#e2b43e'), panel = C('#2f6fb8'), white = C('#e6e4dc');
    const quad = (pts, col, shade = 1) => {   // a flat quad on the ground, wound to face up whatever order its corners come in
      let v = pts.map(([x, z]) => [x, groundY(x, z) + 0.032, z]); if (!v.every(q => Number.isFinite(q[1]))) return;
      if ((v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) < 0) v = v.reverse();
      bb.face(col, v, shade);
    };
    // local frame of a mark: f along the street, g toward the kerb
    const at2 = (mx, mz, tx, tz, nx, nz) => (f, g) => [mx + tx * f + nx * g, mz + tz * f + nz * g];
    const wheelchair = (mx, mz, tx, tz, nx, nz, k) => {   // a blue square with a white wheelchair, about 1.1 m (the newer AMAT bays; the older ones are yellow only)
      const P = at2(mx, mz, tx, tz, nx, nz), hs = 0.55 * k;
      quad([P(-hs, -hs), P(hs, -hs), P(hs, hs), P(-hs, hs)], panel, 0.95);
      const st = (a, b2, w = 0.05) => paintRoadStrip(...P(a[0] * k, a[1] * k), ...P(b2[0] * k, b2[1] * k), w * k, groundY, 0.036, cs => bb.face(white, cs, 1));
      const ring = 10; for (let i = 0; i < ring; i++) { const a0 = Math.PI * (0.25 + 1.6 * i / ring), a1 = Math.PI * (0.25 + 1.6 * (i + 1) / ring); st([-0.08 + Math.cos(a0) * 0.26, -0.06 + Math.sin(a0) * 0.26], [-0.08 + Math.cos(a1) * 0.26, -0.06 + Math.sin(a1) * 0.26], 0.04); }
      st([0.34, -0.15], [0.12, -0.15]); st([0.12, -0.15], [0.12, 0.2]); st([0.12, 0.2], [-0.16, 0.2]); st([-0.16, 0.2], [-0.3, 0.42]);
      st([0.4, -0.15], [0.44, -0.15], 0.07);   // the head
    };
    const letters = (mx, mz, tx, tz, nx, nz, word, sw, rh, col, shade) => {   // block letters (3 x 5 cells), read by a driver coming along +t
      const P = at2(mx, mz, tx, tz, nx, nz);
      stampLetters((s0, s1, f0, f1) => quad([P(f0 - 0.03, s0 - 0.03), P(f1 + 0.03, s0 - 0.03), P(f1 + 0.03, s1 + 0.03), P(f0 - 0.03, s1 + 0.03)], col, shade), word, rh * 2.5, sw, rh);
    };
    for (let ri = 0; ri < S.roads.length; ri++) {   // (past the budget a street of the paid belt still gets its paint; see below)
      const r = S.roads[ri], pl = plan[ri]; if (BUD.over()) yield;
      if (!pl) continue;
      const { p, cum, len, outskirts } = pl, occ = pl.occ * pkScale;
      let seg = 0;
      const at = sv => {
        sv = Math.max(0, Math.min(len, sv));
        while (seg > 0 && cum[seg] > sv) seg--;
        while (seg < p.length - 2 && cum[seg + 1] < sv) seg++;
        const a = p[seg], b = p[seg + 1], l = cum[seg + 1] - cum[seg] || 1, u = (sv - cum[seg]) / l;
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      };
      const pStay = 0.93, pStart = Math.min(0.9, occ * (1 - pStay) / Math.max(0.05, 1 - occ));
      // Every random number here comes from a generator seeded by the tile and the road, and every slot takes the same draws and the same step whether
      // it is filled or not: a tile built again (its neighbours may differ this time: walls, other tiles' props) puts the same cars on the same spots,
      // which is what lets a car the lapa moved be found again (PARKED_MOVED).
      const pk = r.pk || '--', r0 = rng(S.seed3 + ri * 7919), only = r0() < 0.5 ? 1 : -1;   // on a narrow street one side takes the cars
      const rb = rng(S.seed3 + ri * 7919 + 5101), mid = at(len / 2); seg = 0;
      // the AMAT paid belt reaches the avenues only as far as Notarbartolo and Lazio: the Viale Regione Siciliana, Viale Leonardo da Vinci, Viale del Fante and the streets
      // beyond (Strasburgo, San Lorenzo) are free, and the photos show cars on the kerbs and pavements there, no paint
      // and only the streets the AMAT orders list are paid at all: the rest of a zone (Stazione's side streets, Resuttana, a Via Roma in another
      // town) keeps bare kerbs, and nothing paid lies more than 6 km out
      const blueZone = (x, z, n) => { const zn = zoneOf(x, z); return BLUE_ZONES.has(zn) && AMAT_STREETS.has((n || '').toLowerCase()) && hyp2(x, z) < 6000 && !(zn === 'avenue' && hyp2(x, z) > 3000) && !/Regione Siciliana|Leonardo da Vinci|Viale del Fante/.test(n || ''); };
      const blue = SIGNAGE_BAYS && !r.br && !r.tn && blueZone(mid[0], mid[1], r.n) && rb() < BLUE_SHARE;
      const blueCol = blueCols[Math.floor(rb() * 4)], blueShade = 0.8 + rb() * 0.2;
      if (!blue && carCount >= PK_CAP) continue;
      for (const sg of [1, -1]) {
        const tag = pk[sg > 0 ? 1 : 0], mode = tag === '-' ? 'p' : tag;
        if (mode === 'n') continue;
        const rs = rng(S.seed3 + ri * 7919 + (sg > 0 ? 1 : 2));
        let run = rs() < occ, s = 0.5 + rs() * 3.5;
        while (s < len - 2 && (blue || carCount < PK_CAP)) {
          const rm = rs(), rrun = rs(), rflip = rs(), rgap = rs(), rcol = rs(), rshade = rs(), rburn = rs();
          const model = pickBy(CARS, rm), sp = SPECS[model], L = sp.L, W = sp.W;
          const pitch = blue ? (mode === 'q' ? 2.5 : mode === 'd' ? 3.5 : 5.0) : mode === 'q' ? W + 0.8 : mode === 'd' ? (W + 0.7) * 1.41 : L + 0.4;
          const step = pitch + (mode === 'p' && !blue ? rgap * 0.5 : 0);
          const sc = s + pitch / 2; if (sc > len) break;
          run = run ? rrun < pStay : rrun < pStart;
          let painted = false;
          if (blue) {   // the bay is painted whether a car stands in it or not; a slot that takes no bay (a mapped bay is there, a junction, a narrow spot) is a plain slot below
            const c = at(sc), A = at(sc - pitch / 2), B = at(sc + pitch / 2), cl = hyp2(B[0] - A[0], B[1] - A[1]) || 1;
            const tx = (B[0] - A[0]) / cl, tz = (B[1] - A[1]) / cl, nx = -tz * sg, nz = tx * sg, rtx0 = tx, rtz0 = tz;
            const e = kerbDistance(c, nx, nz);
            const e2 = e && march(c[0], c[1], -nx, -nz, 9, road);
            const depth = mode === 'p' ? 2.0 : 4.8, free = r.o ? 2.7 : 4.6;
            const wideB = e + e2 - 2 * (depth + 0.1) >= free;
            const ok = inBounds(c[0], c[1]) && (r.pk || !fastAt(r, c[0], c[1])) && e >= depth && e + e2 - depth >= free && !(!wideB && sg !== only && tag === '-') &&
              !nearMappedBay(c[0], c[1]) && !blocked(c[0] + nx * (e - depth / 2), c[1] + nz * (e - depth / 2), tx, tz, pitch);
            if (ok) {
              const kx = c[0] + nx * e, kz = c[1] + nz * e, ix = c[0] + nx * (e - depth), iz = c[1] + nz * (e - depth);   // the kerb and the lane side of the bay, at its middle
              const h = pitch / 2, skew = mode === 'd' ? 1.75 : 0;   // a diagonal bay's ticks lean with the traffic
              const corner = (px, pz, u) => [px + tx * u, pz + tz * u];
              const [ax, az] = corner(ix, iz, -h), [bx, bz] = corner(ix, iz, h);
              const bmx = c[0] + nx * (e - depth / 2), bmz = c[1] + nz * (e - depth / 2);
              if (road(ax, az) && road(bx, bz) && road(...corner(kx - nx * 0.4, kz - nz * 0.4, -h)) && road(...corner(kx - nx * 0.4, kz - nz * 0.4, h)) &&
                  !crossBay(bmx, bmz, ri)) {   // (at a corner two streets' bays would cross)
                { const k = Math.floor(bmx / BC) * 65536 + Math.floor(bmz / BC); let a2 = paintedBays.get(k); if (!a2) paintedBays.set(k, a2 = []); a2.push([bmx, bmz, ri]); }
                // now and then the bay is a yellow one (photos: Via Lavaggi, Via Arcoleo): for the disabled, with the blue panel and the white wheelchair, or for loading, MERCI
                const ry = rng(S.seed3 + Math.round(c[0] * 13.7 + c[1] * 7.3))(), special = ry < 0.045 * SPX ? 'dis' : ry < 0.075 * SPX ? 'merci' : null;
                const lc = special ? yellow : blueCol, ls = special ? 0.85 + rshade * 0.15 : blueShade;
                bayLine(ax, az, bx, bz, lc, ls);
                for (const u of [-h, h]) { const [p0x, p0z] = corner(ix, iz, u), [p1x, p1z] = corner(kx - nx * 0.15, kz - nz * 0.15, u + skew); bayLine(p0x, p0z, p1x, p1z, lc, ls); }
                if (special) {   // the mark in the middle of the bay, upright for a driver in the lane (forward = along the street, side = toward the kerb)
                  const mx = c[0] + nx * (e - depth / 2), mz = c[1] + nz * (e - depth / 2);
                  if (special === 'dis') wheelchair(mx, mz, tx, tz, nx, nz, Math.min(1, depth / 2.2));
                  else { const f = r.o ? (r.o > 0 ? 1 : -1) : sg; letters(mx, mz, rtx0 * f, rtz0 * f, -rtz0 * f, rtx0 * f, MERCI, 0.13, 0.2, yellow, 0.9); }
                  painted = true; blueBays++; s += step; continue;   // a reserved bay: no car from the street's run
                }
                blueBays++; painted = true;
                if (rrun < Math.min(0.9, Math.max(0.78, occ)) * Math.max(0.6, pkScale) && carCount < PK_CAP * 1.2) {   // a car in most bays: the paid belt is full all day (Manny's street photos: jammed kerbs)
                  let f = r.o ? (r.o > 0 ? 1 : -1) : (sg > 0 ? 1 : -1); if (rflip < 0.06) f = -f;
                  const model = pickBy(CARS, rm), sp = SPECS[model];
                  let hx, hz, d;
                  if (mode === 'q') { hx = nx; hz = nz; d = e - sp.L / 2 - 0.25; }
                  else if (mode === 'd') { hx = (nx + tx * f) * 0.7071; hz = (nz + tz * f) * 0.7071; d = e - (sp.L + sp.W) * 0.35 - 0.25; }
                  else { hx = tx * f; hz = tz * f; d = e - 1.0; }
                  const col = paintBy(model, rcol, rshade);   // a wavy kerb: tried again 0.3 m further out from it, still inside the bay
                  if (placeCar(c[0] + nx * d, c[1] + nz * d, hx, hz, model, col, 0) || placeCar(c[0] + nx * (d - 0.3), c[1] + nz * (d - 0.3), hx, hz, model, col, 0)) n++;
                }
              }
            }
            if (painted) { s += step; continue; }
          }
          if (carCount >= PK_CAP) { s += step; continue; }   // a paid street past the budget: paint only
          if (!run) { s += mode === 'p' ? L * 0.85 : pitch; continue; }
          const c = at(sc), A = at(sc - L * 0.45), B = at(sc + L * 0.45), cl = hyp2(B[0] - A[0], B[1] - A[1]) || 1;
          const tx = (B[0] - A[0]) / cl, tz = (B[1] - A[1]) / cl, nx = -tz * sg, nz = tx * sg;   // sg 1: right of travel
          s += step;
          if (!inBounds(c[0], c[1]) || (!r.pk && fastAt(r, c[0], c[1]))) continue;   // (a fast road has no parked cars, unless OSM maps a parking lane on it)
          if (!r.pk && Math.abs(c[0] - 269) < 9 && Math.abs(c[1] - 87) < 9) continue;
          if (!r.pk && r.n === 'Foro Italico Umberto I' && facesForoMedian(c[0], c[1], nx, nz)) continue;
          const e = kerbDistance(c, nx, nz);
          const e2 = e && march(c[0], c[1], -nx, -nz, 9, road);
          const oneway = r.o ? (r.o > 0 ? 1 : -1) : 0, free = oneway ? 2.7 : 4.6;   // what has to stay open: one lane of one-way traffic, two narrow lanes otherwise (the traffic steers round the cars and keeps flowing)
          const wide = e + e2 - 2 * (W + 0.3) >= free;   // room for a row of cars each side and the lanes between
          if ((!wide && sg !== only && tag === '-') || e < W / 2 + 0.4) { run = false; continue; }
          let hx, hz, d, ext;
          let f = oneway || (sg > 0 ? 1 : -1); if (rflip < 0.06) f = -f;
          if (mode === 'q') { hx = nx; hz = nz; d = e - L / 2 - 0.25; ext = L + 0.5; }
          else if (mode === 'd') { hx = (nx + tx * f) * 0.7071; hz = (nz + tz * f) * 0.7071; d = e - (L + W) * 0.35 - 0.25; ext = (L + W) * 0.71 + 0.3; }
          else { hx = tx * f; hz = tz * f; d = e - W / 2 - 0.17; ext = W + 0.3; }
          if (e + e2 - ext < free) { run = false; continue; }   // the lanes must stay open
          const x = c[0] + nx * d, z = c[1] + nz * d;
          const paint = (rburn < 0.07 && zoneOf(x, z) === 'zen') ? C(['#2a2420', '#3a2a20', '#4a3022', '#241f1c'][Math.floor(rcol * 4) % 4])
            : paintBy(model, rcol, rshade);
          // a car whose outer corners miss the asphalt by a hand's width (the kerb is not quite parallel to the mapped line, the mask has 0.5 m cells) is tried again 0.35 m further
          // in, where the lanes stay open: before, every such miss ended the run, and a wide street with a wavy kerb (zs22) kept only one car in three
          if (blocked(x, z, hx, hz, L) || (!placeCar(x, z, hx, hz, model, paint, outskirts ? 0.3 : 0) && !(e + e2 - ext - 0.35 >= free && placeCar(x - nx * 0.35, z - nz * 0.35, hx, hz, model, paint, outskirts ? 0.3 : 0)))) { run = false; continue; }
          n++;
        }
      }
    }
    // Bus stops: the yellow box of the Codice della Strada (fig. II 446; photo of a Palermo stop with the zigzag and BUS): along the kerb by the stop, 18 m, a zigzag on the
    // lane side and BUS in the middle, upright for the bus that arrives. The stop is the shelter or pole beside the road (P.items busstop, the bus routes' stops).
    let busBoxes = 0;
    const seenStops = [];
    for (const [sx, sz] of stops) {
      if (!inBounds(sx, sz) || seenStops.some(q => hyp2(q[0] - sx, q[1] - sz) < 25)) continue;
      const nr = nearRoad(sx, sz, 16, rr => !rr.br && !rr.tn && rr.k !== 'footway' && rr.k !== 'service'); if (!nr) continue;
      const { px, pz, tx: rtx, tz: rtz } = nr, side = Math.sign(-(sx - px) * rtz + (sz - pz) * rtx) || 1;   // +1: the stop is right of the way's direction
      const dir = nr.road.o ? (nr.road.o > 0 ? 1 : -1) : side;   // a one-way street's stop may be on its left (Via Roma)
      const tx = rtx * dir, tz = rtz * dir, nx = -rtz * side, nz = rtx * side;   // traffic along t, the kerb of the stop toward n
      const e = march(px, pz, nx, nz, 12, road); if (e < 3.2 || fastAt(nr.road, px, pz)) continue;
      const kx = px + nx * (e - 0.15), kz = pz + nz * (e - 0.15), D = 2.6, Lh = 9;
      const P = at2(kx, kz, tx, tz, nx, nz);
      if (![[-Lh, -D], [Lh, -D], [-Lh, 0], [Lh, 0]].every(([f, g]) => road(...P(f, g - 0.3)))) continue;
      const lw = (a, b2) => paintRoadStrip(...a, ...b2, 0.06, groundY, 0.033, cs => bb.face(yellow, cs, 0.9));
      for (let f = -Lh; f < Lh - 0.01; f += 3) { lw(P(f, -D), P(f + 1.5, -0.5)); lw(P(f + 1.5, -0.5), P(f + 3, -D)); }   // the zigzag
      lw(P(-Lh, -D), P(-Lh, 0)); lw(P(Lh, -D), P(Lh, 0));   // its two ends at the kerb
      const g0 = -D / 2 - 0.15; letters(...P(0, g0), tx, tz, -tz, tx, BUS_WORD, 0.2, 0.42, yellow, 0.92);   // (the letters run to the driver's right)
      seenStops.push([sx, sz]); busBoxes++;
    }
    // Bus lanes (corsie preferenziali, OSM busway/lanes:bus baked as signage.busCorridors, kept clear of parked cars above but never painted): a solid yellow line on the
    // traffic side of the lane (photo: Via Roma), BUS every 60 m or so.
    let busLanes = 0;
    for (const cr of S.signage?.busCorridors || []) {
      const p = cr.p; if (!Array.isArray(p) || p.length < 8) continue;
      const pts = []; for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
      const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cz = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      if (!inBounds(cx, cz)) continue;
      let longest = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], l = hyp2(x1 - x0, z1 - z0); longest = Math.max(longest, l);
        if (l < 1.5) continue;
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ox = mx - cx, oz = mz - cz, ol = hyp2(ox, oz) || 1;
        if (ol < 0.8 || !road(mx + ox / ol * 0.6, mz + oz / ol * 0.6) || !road(mx - ox / ol * 0.4, mz - oz / ol * 0.4)) continue;   // the kerb side has no road beyond it; the lane side has traffic
        paintRoadStrip(x0, z0, x1, z1, 0.075, groundY, 0.03, cs => bb.face(yellow, cs, 0.88));
        busLanes++;
      }
    }
    stats.bus_boxes = busBoxes; stats.bus_lane_lines = busLanes;
    stats.parked = n; stats.cars_proc = carCount; stats.blue_bays = blueBays;
    if (blueBays || busBoxes || busLanes) res.decals.push(bb.geo());
  }

  // ---------- 7. scooters along walls and kerbs, Ape taxis in the tourist piazze
  {
    let n = 0;
    const park = (x, z, ax, az, count) => {
      for (let q = 0; q < count; q++) {
        // These scooters face along the wall, so reserve a whole scooter length.
        const u = (q - (count - 1) / 2) * 2.12 + R(-.06,.06), px = x + ax * u, pz = z + az * u;
        if (inB(px, pz) || occHit(px, pz, 0.5) || wallWithin(px, pz, 0.35)) continue;
        if (!(road(px, pz) || raisedMask(px, pz) || paving(px, pz))) continue;
        const rot=Math.atan2(ax,az)+R(-.15,.15)+(rand()<.5?Math.PI:0), paint=C(pick(SCOOT));
        const dx=Math.sin(rot), dz=Math.cos(rot);
        const front=gy(px+dx*.62,pz+dz*.62), rear=gy(px-dx*.58,pz-dz*.58);
        if(Math.abs(front-rear)>.09 || !inBounds(px,pz))continue;
        if(!wallClear(px+dx*.8,pz+dz*.8,.29)||!wallClear(px-dx*.9,pz-dz*.9,.29))continue;
        if(occHit(px+dx*.8,pz+dz*.8,.27)||occHit(px-dx*.9,pz-dz*.9,.27))continue;
        put('scooter',px,(front+rear)*.5,pz,rot,1,paint);
        occAdd(px,pz,.42); occAdd(px+dx*.75,pz+dz*.75,.27); occAdd(px-dx*.8,pz-dz*.8,.27); n++;
      }
    };
    for (const o of own) {
      if (BUD.over()) yield;
      const ring = o.outer;
      for (let q = 0; q < ring.length; q++) {
        const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz);
        if (L < 6) continue;
        const cxm = (A[0] + B[0]) / 2, czm = (A[1] + B[1]) / 2;
        if (!inBounds(cxm, czm, 10)) continue;
        let nx = dz / L, nz = -dx / L;
        if (inB(cxm + nx * 0.5, czm + nz * 0.5)) { nx = -nx; nz = -nz; }
        const dist = distEff(cxm, czm), pk = 0.075 * Math.max(0.2, 1 - dist / 1500) * DEN;
        for (let s = R(1, 10); s < L - 1.5; s += R(18, 40)) {
          if (rand() > pk) continue;
          const x = A[0] + dx * s / L + nx * 0.62, z = A[1] + dz * s / L + nz * 0.62;
          if (nearJunction(x, z, 5)) continue;
          park(x, z, dx / L, dz / L, 1 + Math.floor(rand() * rand() * 6));
        }
      }
    }
    stats.scooters_proc = n;
    // Apetaxi at the cathedral, Quattro Canti and Teatro Massimo piazze
    const spots = [[38.11572, 13.36126], [38.1146, 13.3558], [38.1199, 13.3573], [38.1151, 13.3622]].map(s => proj(s[0], s[1]));
    // The 40 m search can cross a tile seam at Quattro Canti. Sampling a
    // neighbour's kerb depends on when it streamed in, which changes both
    // the taxi slots and every subsequent draw from the tile's random seed.
    const taxiGround = (x, z) => inBounds(x, z) && (paving(x, z) || raisedMask(x, z));
    let a = 0;
    for (const [sx, sz] of spots) if (inBounds(sx, sz)) for (let t = 0; t < 900 && a < 14; t++) {   // each one stands along a front, 2.3 to 3.2 m off the wall and parallel to it: none out in the piazza or across the crossing
      const w = nearWall(sx + R(-40, 40), sz + R(-40, 40), 7); if (!w) continue;
      const off = R(2.3, 3.2), x = w.px + w.nx * off, z = w.pz + w.nz * off, flip = rand() < 0.5 ? 1 : -1;
      if (inB(x, z) || !taxiGround(x, z) || occHit(x, z, 2.4) || wallWithin(x, z, 2) || treeCleared(x, z) || hyp2(x - sx, z - sz) < 14) continue;
      let clear = true; for (const u of [-1.6, 1.6]) { const ex = x - w.nz * u, ez = z + w.nx * u; if (inB(ex, ez) || wallWithin(ex, ez, 1.2) || !taxiGround(ex, ez)) clear = false; }   // both ends of it too
      if (!clear) continue;
      const taxi = rand() < 0.65, hu = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      put(taxi ? 'apetaxi' : 'ape', x, gy(x, z), z, Math.atan2(-w.nz * flip, w.nx * flip) + R(-0.06, 0.06), 1, C(pickBy(taxi ? APETAXI_COLS : APE_COLS, hu)).multiplyScalar(0.95 + (hu * 7 % 1) * 0.08)); occAdd(x, z, 2); a++;
    }
    stats.apetaxi = a;
  }

  // ---------- 7b. cafe tables at real cafe/bar/restaurant positions, and people on foot
  {
    let sets = 0, planters = 0, benches = 0;
    const UMB = ['#ece4ca', '#e8dfc0', '#2f6b49', '#2f5f93', '#b73a2c', '#d9d4c2'];
    // Krust has its own benches. Keep the pavement clear of procedural
    // cafe sets, including the end of a row spilling in from a neighbour.
    const {door:[kx,kz],n:[nx,nz]}=PUB_ROUTES.krust;
    const walkable = (x, z) => {
      const dx=x-kx,dz=z-kz;
      if(Math.abs(dx*nz-dz*nx)<4.45 && Math.abs(dx*nx+dz*nz-3.25)<3.9)return false;
      return !inB(x, z) && (raisedMask(x, z) || paving(x, z));
    };
    for (const it of osm) {
      if (it.k !== 'cafe') continue;
      // Stream order and the density of earlier decoration can vary by
      // device. Give each terrace its own sequence and each seat a stable
      // home, even when a preceding slot was blocked by a tree.
      const rand = rng(Math.imul(Math.round(it.x*100),73856093) ^ Math.imul(Math.round(it.z*100),19349663));
      const R = (a,b) => a+rand()*(b-a);
      const district = zoneOf(it.x, it.z);
      if (rand() > (it.out === 'yes' ? 1 : (CAFE_OUT[district] ?? 0.9))) continue;
      const palette = CAFE_CLOTH[district] || UMB;
      const baseTint = Math.abs(Math.floor(it.x * 7 + it.z * 13)) % palette.length;
      const w = nearWall(it.x, it.z, 9); if (!w) continue;
      // A terrace as in the Piazza San Domenico photo: two rows of tables along the frontage (the second row only where the pavement allows it), an umbrella over most of them,
      // a planter closing each end and a bench against the wall beside it. Sets are skipped one by one where the ground is not walkable, so a narrow pavement gets a single row.
      const tx = -w.nz, tz = w.nx, n = 4 + Math.floor(rand() * 5), GAP = 1.9, rr = rand(), rows = rr < 0.35 ? [1.5, 3.2, 4.9, 6.6] : rr < 0.7 ? [1.5, 3.2, 4.9] : rr < 0.92 ? [1.5, 3.2] : [1.5];   // as deep as the pavement allows: on a piazza the tables run well out from the frontage
      let placed = 0, xmin = 1e9, xmax = -1e9;
      rows.forEach((v, ri) => {
        for (let i = 0; i < n; i++) {
          const u = (i - (n - 1) / 2) * GAP + (ri % 2) * GAP / 2 + R(-0.15, 0.15), x = w.px + w.nx * v + tx * u, z = w.pz + w.nz * v + tz * u;
          const rot = Math.atan2(w.nx, w.nz) + R(-0.35, 0.35);
          const model = rand() < 0.5 ? 'cafe_table' : 'cafe_table_b';
          const shade = rand() < .6, angle = Math.atan2(w.nx, w.nz) + R(-.065,.065);
          const tint = rand() < .76 ? baseTint : (baseTint + (palette.length >> 1)) % palette.length;
          if (!walkable(x, z) || occHit(x, z, 0.7) || wallWithin(x, z, 1.0) || treeCleared(x, z)) continue;
          put(model, x, gy(x, z), z, rot, 1); occAdd(x, z, 0.8); sets++; placed++;
          if (shade) put('umbrella', x, gy(x, z), z, angle, .85, C(palette[tint]));
          if (u < xmin) xmin = u; if (u > xmax) xmax = u;
        }
      });
      // benches against the wall between the terrace and the door, every other table of the first row
      for (let i = 0; i < n; i += 2) {
        const u = (i - (n - 1) / 2) * GAP + GAP / 2, x = w.px + w.nx * 0.6 + tx * u, z = w.pz + w.nz * 0.6 + tz * u;
        if (rand() < 0.5 && walkable(x, z) && !occHit(x, z, 0.15) && !wallWithin(x, z, 0.3)) { put('bench', x, gy(x, z), z, Math.atan2(w.nx, w.nz) + R(-0.1, 0.1)); occAdd(x, z, 0.3); benches++; }
      }
      if (!placed) continue;
      for (const sgn of [-1, 1]) {
        const e = sgn < 0 ? xmin : xmax, ty = Math.atan2(-tz, tx) + R(-0.05, 0.05);
        if (rand() < 0.8) {   // the planter at the end of the terrace
          const x = w.px + w.nx * 1.5 + tx * (e + sgn * 1.35), z = w.pz + w.nz * 1.5 + tz * (e + sgn * 1.35);
          if (walkable(x, z) && !occHit(x, z, 0.5) && !wallWithin(x, z, 0.5)) { put('planter' + Math.floor(rand() * 3), x, gy(x, z), z, ty, 1); occAdd(x, z, 0.7); planters++; }
        }
        if (rand() < 0.8) {  // a bench against the wall beside the terrace, facing the street
          const x = w.px + w.nx * 0.6 + tx * (e + sgn * 2.3), z = w.pz + w.nz * 0.6 + tz * (e + sgn * 2.3);
          if (walkable(x, z) && !occHit(x, z, 0.15) && !wallWithin(x, z, 0.3)) { put('bench', x, gy(x, z), z, Math.atan2(w.nx, w.nz) + R(-0.1, 0.1)); occAdd(x, z, 0.3); benches++; }
        }
      }
    }
    stats.cafe_sets = sets; stats.planters = planters; stats.cafe_benches = benches;
  }

  // ---------- 7c. pots in front of churches and dotted round the piazzas (Sant'Anna, Piazza Marina, Piazza San Domenico photos)
  {
    let pots = 0;
    const walk = (x, z) => !inB(x, z) && (raisedMask(x, z) || paving(x, z));
    const flank = (x, z, tx, tz, nx, nz, big) => {   // a pot or two either side of a door at (x, z)
      for (const sgn of [-1, 1]) {
        const px = x + tx * 1.7 * sgn + nx * 0.55, pz = z + tz * 1.7 * sgn + nz * 0.55;
        if (!walk(px, pz) || occHit(px, pz, 0.5) || (nearJunction && nearJunction(px, pz, 3))) continue;
        put('pot' + (big ? 2 + Math.floor(rand() * 2) : Math.floor(rand() * 2)), px, gy(px, pz), pz, R(0, TAU), big ? R(0.95, 1.1) : R(0.9, 1.1)); occAdd(px, pz, 0.5); pots++;
        if (big && rand() < 0.75) {   // a smaller one beside it, further out
          const qx = x + tx * 2.5 * sgn + nx * 0.5, qz = z + tz * 2.5 * sgn + nz * 0.5;
          if (walk(qx, qz) && !occHit(qx, qz, 0.4)) { put('pot' + Math.floor(rand() * 2), qx, gy(qx, qz), qz, R(0, TAU), R(0.9, 1.1)); occAdd(qx, qz, 0.4); pots++; }
        }
      }
    };
    const wor = i => { const b = S.bdata[i]; return b && (b.k === 'church' || b.t === 'church' || b.t === 'cathedral' || b.am === 'place_of_worship'); };
    for (let i = 0; i < S.ownCount; i++) {
      if (BUD.over()) yield;
      const o = own[i], ring = o && o.outer; if (!ring) continue;
      const church = wor(i);
      // a church: the pair of pots flanking the middle of the longest side that gives onto walkable ground (the door is usually in the middle of the front)
      if (church) {
        let best = null;
        for (let q = 0; q < ring.length; q++) {
          const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz);
          if (L < 6) continue;
          let nx = dz / L, nz = -dx / L; const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
          if (inB(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
          if (!inBounds(mx, mz, 6) || !walk(mx + nx * 1.2, mz + nz * 1.2)) continue;
          if (!best || L > best.L) best = { L, mx, mz, nx, nz, tx: dx / L, tz: dz / L };
        }
        if (best) flank(best.mx + best.nx * 0.5, best.mz + best.nz * 0.5, best.tx, best.tz, best.nx, best.nz, true);
        continue;
      }
      // other fronts on pedestrian stone: a pot beside the door now and then
      const dist = distEff(o.outer[0][0], o.outer[0][1]);
      if (dist > 900) continue;
      for (let q = 0; q < ring.length; q++) {
        const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz);
        if (L < 7 || rand() > 0.07 * DEN) continue;
        let nx = dz / L, nz = -dx / L; const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
        if (!inBounds(mx, mz, 6)) continue;
        if (inB(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
        if (!paving(mx + nx * 1.2, mz + nz * 1.2)) continue;
        flank(mx + nx * 0.4, mz + nz * 0.4, dx / L, dz / L, nx, nz, false);
      }
    }
    // Café furniture sits on the pedestrian asphalt beside the kerb.
    // Coordinates follow the game centreline with an open corridor down
    // the middle. Leave doors, existing terraces and crossings clear.
    if (inBounds(129.5,231.87) || inBounds(-128.06,-288.33)) {
      const terrace = (x,z,rot,model,shade=false) => {
        const r = model==='cafe_table_b' ? .82 : .39;
        if (!inBounds(x,z) || inB(x,z) || nearWall(x,z,r) ||
            onCrossing?.(x,z) || occHit(x,z,r)) return;
        const y = gy(x,z);
        put(model,x,y,z,rot);
        if (shade) put('umbrella',x,y,z,rot,.87,C('#efece1'));
        occAdd(x,z,r);
      };
      // 835577393764395, south of Quattro Canti.
      terrace(128.53,230.01,1.09,'cafe_table_b',true);
      terrace(129.50,231.87,1.09,'cafe_table_b');
      terrace(130.36,233.51,1.09,'cafe_table_b',true);
      terrace(135.89,228.43,0,'bin_small');
      // 580597646443503, toward Teatro Massimo.
      terrace(-128.06,-288.33,.5,'cassaro_menu');
      terrace(-134.04,-285.95,.33,'cassaro_menu');
    }
    // Follow Maqueda itself. The planted troughs sit inside the pedestrian
    // street, which is surfaced in asphalt even where there is no traffic.
    {
      S.roads.forEach(r => {
        if (r.n !== 'Via Maqueda' || r.k !== 'pedestrian') return;
        const p = pairs(r.p);
        for (let i = 0; i < p.length - 1; i++) {
          const A = p[i], B = p[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz); if (L < 3) continue;
          const tx = dx / L, tz = dz / L;
          for (let s = 2 + 3 * hash3(A[0], A[1], 4.4); s < L - 1; s += 15) {
            const cx = A[0] + tx * s, cz = A[1] + tz * s; if (!inBounds(cx, cz) || Math.abs(cz) < 40 || Math.abs(cz) > 460 || nearJunction(cx, cz, 3)) continue;
            for (const side of [-1, 1]) {
              const off = 2.8, x = cx - tz * side * off, z = cz + tx * side * off;
              if ((!walk(x, z) && !road(x, z)) || occHit(x, z, 0.8) || wallWithin(x, z, 0.2)) continue;
              put('planter0', x, gy(x, z), z, Math.atan2(-tz, tx), 1); occAdd(x, z, 0.8); pots++;
            }
          }
        }
      });
    }
    if (inBounds(269.8,91.8) && !road(269.8,91.8) && !occHit(269.8,91.8,.4)) {
      put('candelabra',269.8,gy(269.8,91.8),91.8,0,1.55);
      occAdd(269.8,91.8,.4);
    }
    // Scooters at the foot of the rounded shopfront, off the crossing.
    for (let i = 0; i < 3; i++) {
      const x = 263.62 + i * 1.12, z = 91.8 - i * .39, rot = -.55 + i*.09;
      const dx = Math.sin(rot)*.8, dz = Math.cos(rot)*.8;
      if (!inBounds(x,z) || inB(x,z) || road(x,z) || occHit(x,z,.42)) continue;
      if (!wallClear(x+dx,z+dz,.29) || !wallClear(x-dx,z-dz,.29) ||
          occHit(x+dx,z+dz,.27) || occHit(x-dx,z-dz,.27) || onCrossing?.(x,z)) continue;
      put('scooter', x, gy(x,z), z, rot, 1, C(['#343434','#37566d','#6a2721'][i]));
      occAdd(x,z,.43); occAdd(x+dx,z+dz,.27); occAdd(x-dx,z-dz,.27);
    }
    // Via Roma and Libertà have small litter baskets on the pavement,
    // clear of crossings. Keep the mapped ones and fill gaps near stops.
    const baskets = osm.filter(o => o.k === 'bin_small');
    const addBasket = (x,z) => {
      if (!inBounds(x,z) || road(x,z) || !walk(x,z) || onRails?.(x,z) ||
          wallWithin(x,z,1.15) || occHit(x,z,.38) || nearAny(baskets,x,z,18)) return false;
      put('bin_small',x,gy(x,z),z);
      occAdd(x,z,.32);
      baskets.push({x,z});
      return true;
    };
    for (const [x,z] of [[269.5,90.8],[227.7,-48],[246,32],[-748,-1520]]) {
      if (inBounds(x,z) && addBasket(x,z)) continue;
      if (!inBounds(x,z)) continue;
      const nr = nearRoad(x,z,12);
      if (!nr) continue;
      const sign = (x-nr.px)*nr.tz > (z-nr.pz)*nr.tx ? 1 : -1;
      const nx = nr.tz*sign, nz = -nr.tx*sign;
      const e = march(nr.px,nr.pz,nx,nz,10,road);
      for (const a of [0,1.4,-1.4,2.8,-2.8]) {
        if (addBasket(nr.px+nx*(e+.67)+nr.tx*a,nr.pz+nz*(e+.67)+nr.tz*a)) break;
      }
    }
    for (const it of osm) {
      if (it.k !== 'busstop' || nearAny(baskets,it.x,it.z,22)) continue;
      const nr = nearRoad(it.x,it.z,12);
      if (!nr) continue;
      for (const a of [2.4,-2.4]) {
        if (addBasket(it.x+nr.tx*a,it.z+nr.tz*a)) break;
      }
    }
    // Cassaro, the stretch between the Quattro Canti and Via Roma.
    // The slender tables run along the edge of the pavement, facing the shops.
    for (const r of S.roads) {
      if (r.n !== 'Via Vittorio Emanuele' || r.k !== 'pedestrian') continue;
      const p = r.p;
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i] - p[i-2], dz = p[i+1] - p[i-1], len = hyp2(dx, dz);
        if (!len) continue;
        const tx = dx / len, tz = dz / len;
        for (let a = 1.6; a < len - 1; a += 3) {
          const cx = p[i-2] + tx * a, cz = p[i-1] + tz * a;
          if (cx < 65 || cx > 177 || nearJunction(cx, cz, 3)) continue;
          const side = (cx < 105 || cx > 153 ? 1 : -1) * Math.sign(tx);
          const x = cx - tz * side * 2.85, z = cz + tx * side * 2.85;
          if (!inBounds(x,z) || inB(x,z) || nearWall(x,z,1.1) || occHit(x,z,.92)) continue;
          const pot = Math.floor(cx / 3) % 4 === 0;
          const angle = Math.atan2(-tz,tx);
          if (cx > 141 && cx < 144) put('cassaro_menu', x, gy(x,z), z, angle + 1.35);
          else if(cx>126 && cx<154) put('cassaro_high',x,gy(x,z),z,angle,1);
          else put(pot ? 'planter0' : 'cafe_table_b', x, gy(x,z), z, angle + .13 * Math.sin(cx), pot ? 1 : .93);
          occAdd(x,z,.85);
          if (pot) pots++;
        }
      }
    }
    stats.pots = pots;
  }

  // 8. Surface lots. The offline planner splits rows at tile boundaries.
  // Share the existing decal batch and parked vehicle instances, physics and LOD.
  const rows = lotRows[S.x0/500 + '_' + S.z0/500];
  if (rows) {
    const sl = new MB(), white = C('#d4d1c6'), blue = C('#4588bf');
    const total = rows.reduce((n,r) => n+r[3],0);
    const limit = Math.min(120, Math.max(0, Math.round(900 * DEN / .8) - carCount));
    const density = Math.min(.7, limit / total);
    let n = 0, stalls = 0;
    for (const [ox,oz,angle,count,flags] of rows) {
      const tx = Math.cos(angle), tz = Math.sin(angle), parallel = flags & 1;
      const step = parallel ? 5.5 : 2.55, depth = parallel ? 2.3 : 5.1;
      const color = flags & 2 ? blue : white;
      const line = (u,v,w,h) => paintRoadStrip(ox+tx*u-tz*v,oz+tz*u+tx*v,
        ox+tx*w-tz*h,oz+tz*w+tx*h,.047,groundY,.03,corners => sl.face(color,corners,.88));
      const rl = rng(Math.imul(Math.round(ox*100),131071) ^ Math.round(oz*100));
      // Cluster cars in busier rows while keeping the same expected tile total.
      const fillRate = density < .4 ? density * (rl() < .5 ? .35 : 1.65) : density;
      let joined = false;
      for (let i=0; i<count; i++) {
        if (BUD.over()) yield;
        const u = step*i, x = ox+tx*u, z = oz+tz*u;
        const fill = rl(), model = pickBy(CARS,rl()), sign = rl()<.5 ? -1 : 1;
        const shade = rl(), tint = rl();
        if (!inBounds(x,z) || !road(x,z) || raisedMask(x,z) || inB(x,z)) { joined = false; continue; }
        const a = u-step/2, b = u+step/2, d = depth/2;
        // Skip a whole bay if a newer tile puts an island or a wall beneath it.
        let clear = true;
        for (const side of [-1,1]) for (const end of [-1,1]) {
          const px = x+tx*side*(step/2-.15)-tz*end*(d-.15);
          const pz = z+tz*side*(step/2-.15)+tx*end*(d-.15);
          if (!road(px,pz) || raisedMask(px,pz)) clear = false;
        }
        if (!clear) { joined = false; continue; }
        if (!joined) line(a,-d,a,d);
        line(b,-d,b,d);
        const back = flags & 4 ? d : -d;
        line(a,back,b,back);
        if (parallel) line(a,d,b,d);
        joined = true;
        stalls++;
        if (n>=limit || fill>=fillRate) continue;
        const hx = sign*(parallel ? tx : -tz), hz = sign*(parallel ? tz : tx);
        if (placeCar(x,z,hx,hz,model,paintBy(model,shade,tint))) n++;
      }
    }
    if (stalls) res.decals.push(sl.geo());
    stats.lot_stalls = stalls;
    stats.cars_lots = n;
  }

  // ---------- 8b. the car park of the Stadio Renzo Barbera: the apron between the covered Tribuna and Viale del Fante (aerial photos: rows of nose-in cars in worn white
  // stalls the whole length of the stand, aisles between them, the strip along the road kept for the coaches and the gates). The apron is grey tarmac in the ground shader
  // (STADIUM_APRON in src/city/world.js), not an asphalt polygon, so the stalls and the cars are checked here against the buildings, the road, the kerbs and the trees.
  if (S.x1 > SBL.x0 && S.x0 < SBL.x1 && S.z1 > SBL.z0 && S.z0 < SBL.z1) {
    const sl = new MB(), white = C('#d8d6cc'), worn = C('#b9b8ae'), rl = rng(S.seed2 + 9091);
    const { ox, oz, tx, tz } = SBL, nx = tz, nz = -tx;   // u along the road (NNE), v away from it toward the stand
    const at = (u, v) => [ox + tx * u + nx * v, oz + tz * u + nz * v];
    const clear = (x, z) => inBounds(x, z) && !inB(x, z) && !road(x, z) && !raisedMask(x, z) && hyp2(x - pitchCentre.x, z - pitchCentre.z) < 168 && !wallWithin(x, z, 0.4);
    const line = (a, b2, col, shade) => paintRoadStrip(a[0], a[1], b2[0], b2[1], 0.05, groundY, 0.03, corners => sl.face(col, corners, shade));
    let stalls = 0, cars = 0;
    // rows (v of the aisle side, v of the back, which way the noses point): one row facing the road strip, then pairs back to back with 6 m aisles
    const ROWS = [[12, 17], [23, 18], [23, 28], [34, 29], [34, 39], [45, 40], [45, 50]];
    for (const [va, vb] of ROWS) {
      for (let u = SBL.u0; u < SBL.u1; u += 2.5) {
        const rEmpty = rl(), rm = rl(), rcol = rl(), rshade = rl(), rw = rl();
        const c = [at(u, va), at(u + 2.5, va), at(u + 2.5, vb), at(u, vb)], m = at(u + 1.25, (va + vb) / 2);
        if (!c.every(q => clear(q[0], q[1])) || !clear(m[0], m[1])) continue;
        const col = rw < 0.25 ? worn : white, shade = 0.75 + rw * 0.25;
        line(c[0], c[3], col, shade); line(c[1], c[2], col, shade);   // the two sides of the stall
        if (rw < 0.6) line(c[3], c[2], col, shade);   // the back line, worn away in places
        stalls++;
        if (rEmpty < 0.3) continue;   // a match day it is full; most days three in four
        const model = pickBy(CARS, rm), sp = SPECS[model], sgn = Math.sign(vb - va), hx = nx * sgn, hz = nz * sgn;
        const d = (va + vb) / 2 - sgn * (5 - sp.L) * 0.3, [x, z] = at(u + 1.25, d);
        if (occHit(x, z, sp.L * 0.4) || occHit(x + hx * sp.L * 0.3, z + hz * sp.L * 0.3, 1) || occHit(x - hx * sp.L * 0.3, z - hz * sp.L * 0.3, 1)) continue;
        put(model, x, groundY(x, z), z, Math.atan2(hx, hz), 1, paintBy(model, rcol, rshade));
        occAdd(x, z, sp.L * 0.36); occAdd(x + hx * sp.L * 0.3, z + hz * sp.L * 0.3, 0.9); occAdd(x - hx * sp.L * 0.3, z - hz * sp.L * 0.3, 0.9);
        carCount++; cars++;
      }
    }
    if (stalls) res.decals.push(sl.geo());
    stats.stadium_stalls = stalls; stats.stadium_cars = cars;
  }

  // ---------- 9. vegetation: parks, green strips, piazza palms
  {
    let n = 0;
    for (const a of S.areas) {
      if (BUD.over()) yield;
      if (a.k !== 'green') continue;
      const pts = pairs(a.p); if (pts.length < 3) continue;
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      const bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
      const x0 = Math.max(bx0, S.x0), x1 = Math.min(bx1, S.x1), z0 = Math.max(bz0, S.z0), z1 = Math.min(bz1, S.z1);
      if (x1 <= x0 || z1 <= z0) continue;
      const area = Math.abs(signedArea(pts)) * Math.min(1, (x1 - x0) * (z1 - z0) / Math.max(1, (bx1 - bx0) * (bz1 - bz0)));   // the part inside this tile
      // Giardino Inglese and Villa Sperlinga: the Esri aerial shows an unbroken canopy there, the park rule (one tree in 220 m2) left them half bare
      const cxm = (bx0 + bx1) / 2, czm = (bz0 + bz1) / 2, canopy = Math.hypot(cxm + 1000, czm + 2150) < 450 && area > 2500;
      const dens = canopy ? 1 / 70 : area > 4000 ? 1 / 220 : 1 / 130;
      const want = Math.min(90, Math.floor(area * dens * DEN));
      if (n >= S.treeCap) continue;
      for (let i = 0, tries = 0; i < want && tries < want * 5; tries++) {
        const x = R(x0, x1), z = R(z0, z1);
        if (!inPoly(pts, x, z)) continue;
        const sp = treeSpec(x, z);
        if (placeTree(x, z, rand() < 0.08 ? 'shrub' : sp.m, 1, sp.t)) { i++; n++; }
      }
    }
    stats.trees_green = n;
    // n4: groves. The CTR orchards (citrus in the Conca d'Oro) and olive groves, baked as land cover, are planted: one tree per ~100 m2 up to a cap per tile, species from src/props/species.js
    let gv = 0;
    const gvCap = Math.round(300 * DEN);
    for (const a of S.areas) {
      if (a.k !== 'orchard' && a.k !== 'olive') continue;
      if (BUD.over()) yield;
      if (gv >= gvCap) break;
      const pts = pairs(a.p); if (pts.length < 3) continue;
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      const bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
      const x0 = Math.max(bx0, S.x0), x1 = Math.min(bx1, S.x1), z0 = Math.max(bz0, S.z0), z1 = Math.min(bz1, S.z1);
      if (x1 <= x0 || z1 <= z0) continue;
      const area = Math.abs(signedArea(pts)) * Math.min(1, (x1 - x0) * (z1 - z0) / Math.max(1, (bx1 - bx0) * (bz1 - bz0)));
      const want = Math.min(gvCap - gv, Math.floor(area / 100 * DEN));
      for (let i = 0, tries = 0; i < want && tries < want * 4; tries++) {
        const x = R(x0, x1), z = R(z0, z1);
        if (!inPoly(pts, x, z) || road(x, z) || raisedMask(x, z) || paving(x, z)) continue;
        const sp = treeSpec(x, z);
        if (placeTree(x, z, sp.m, a.k === 'orchard' ? 1.15 : 0.95, sp.t)) { i++; gv++; }
      }
    }
    stats.trees_groves = gv;
    // n4: oleanders on the medians of the avenues (Viale Regione Siciliana, the Libertà, Corso Calatafimi...): the narrow green and verge strips of the street layer beside those roads (the Comune draws Viale Regione Siciliana's median as a verge), one shrub in about 12 m2, now and then a plane tree
    {
      const MEDIAN_RE = /Regione Siciliana|Libert|Calatafimi|Corso dei Mille|Strasburgo|Notarbartolo|Viale Lazio|Viale Francia|Viale Campania|Leonardo da Vinci|Viale del Fante/;
      let mn = 0;
      for (const poly of S.green) {
        if (BUD.over()) yield;
        if (mn >= 220 * DEN) break;
        const pts = pairs(poly[0]); if (pts.length < 4) continue;
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        for (const q of pts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
        let per = 0; for (let q = 0; q < pts.length; q++) per += hyp2(pts[(q + 1) % pts.length][0] - pts[q][0], pts[(q + 1) % pts.length][1] - pts[q][1]);
        const ar = Math.abs(signedArea(pts));
        if (Math.max(x1 - x0, z1 - z0) < 14 || 2 * ar / Math.max(per, 1) > 9) continue;   // a median is a long strip (mean width under 9 m)
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, nr = nearRoad(cx, cz, 40);
        if (!nr || !MEDIAN_RE.test(nr.road.n || '')) continue;
        const want = Math.min(60, Math.floor(ar / 12));
        for (let i = 0, tries = 0; i < want && tries < want * 5; tries++) {
          const x = R(x0, x1), z = R(z0, z1);
          if (!inPoly(pts, x, z) || !S.inBounds(x, z)) continue;
          if (rand() < 0.08 ? placeTree(x, z, 'plane', 0.8, null) : placeTree(x, z, 'shrub', R(0.9, 1.4), null)) { i++; mn++; }
        }
      }
      stats.trees_median = mn;
    }
    // Outskirts: the walls along a lane hold back overgrown plots (photos su17 Via Palmerino, su19 Via Falsomiele, zi28 Via Roccazzo: reeds, carob, olive, cypress and oleander spill over
    // every tufa wall). Behind each mapped wall that runs within 14 m of a road, on the side away from it, a ragged band of bushes and small trees on the bare ground: nothing in the old
    // city, nothing where houses, asphalt or another wall are in the way. Positions come from the wall itself (hash3), so a wall grows the same band every time.
    {
      const yardAtHere = (x, z) => S.yards ? yardAt(S.yards, S.x0, S.z0, x, z) : null, paved = (x, z) => { const y = yardAtHere(x, z); return !!y && y.hard > 0.5; };   // (nothing grows out of a car park)
      let wn = 0; const cap = 520 * DEN, GREENS_W = ['#5f7f3a', '#6f8a45', '#4f6f38', '#7a8f52', '#8a9160'].map(h => C(h));
      for (let fi = 0; fi < S.fences.length && wn < cap; fi++) {
        const f = S.fences[fi]; if (f.k !== 'w' && f.k !== 'r') continue;
        const p = f.p; if (!p || p.length < 4) continue;
        if (BUD.over()) yield;
        for (let i = 0; i + 3 < p.length && wn < cap; i += 2) {
          const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, L = hyp2(dx, dz); if (L < 3) continue;
          const mx = ax + dx / 2, mz = az + dz / 2;
          if (oldCity(mx, mz) || builtUp(mx, mz) > 0.6) continue;
          const nr = nearRoad(mx, mz, 14); if (!nr) continue;
          let nx = -dz / L, nz = dx / L; if ((nr.px - mx) * nx + (nr.pz - mz) * nz > 0) { nx = -nx; nz = -nz; }   // away from the road
          for (let t = 0.8, q = 0; t < L - 0.5; q++) {
            const h1 = hash3(ax * 0.37 + q, az * 0.61, 1.3), h2 = hash3(ax * 0.53, az * 0.29 + q, 2.7), h3 = hash3(q * 1.7, ax + az, 4.1);
            t += 1.1 + h1 * 2.4;
            const o = 1.2 + h2 * 3.2, x = ax + dx * t / L + nx * o, z = az + dz * t / L + nz * o;
            if (!S.inBounds(x, z) || shore(x, z) || inB(x, z) || asphalt(x, z) || nearBridge(x, z) || paved(x, z) || asphaltNear(x, z, 1.5)[0] < 1.5) continue;
            const big = h3 < 0.14, kind = big ? (h3 < 0.04 ? 'aleppo' : 'tree') : h3 < 0.24 ? 'shrub' : h3 < 0.4 ? 'tree' : 'macchia';
            if (placeTree(x, z, kind, big ? 0.75 + h2 * 0.35 : kind === 'shrub' ? 0.95 + h1 * 0.5 : kind === 'macchia' ? 0.9 + h1 * 1.1 : 0.34 + h1 * 0.3, GREENS_W[(q + fi) % GREENS_W.length])) wn++;
          }
          // ...and at the wall's own foot on that side, what the photos show over every such wall: canes taller than it, bramble, a prickly pear, weeds (2D sprites, SPRITES), with gaps
          for (let t = 0.6, q = 0; t < L - 0.4; q++) {
            const g1 = hash3(ax * 0.71 + q, az * 0.23, 21.3), g2 = hash3(ax * 0.19, az * 0.83 + q, 22.7), g3 = hash3(q * 2.3, ax - az, 23.1);
            t += 0.9 + g1 * 1.8; if (g3 > 0.78 || t > L - 0.4) continue;
            const kind = sprPick(SPR_WALL, hash3(q * 0.9 + ax, az * 0.31, 24.4));
            const scale = .8 + .6*g2;
            const o = Math.max(.7 + g2*1.3, isPear(kind) ? .5*SPRITES[kind][2]*scale + .15 : 0), x = ax + dx * t / L + nx * o, z = az + dz * t / L + nz * o;
            if (!S.inBounds(x, z) || inB(x, z) || asphalt(x, z) || nearBridge(x, z) || paved(x, z)) continue;
            // The boundary is often across a driveway from the house.
            // Keep the shorter setback below for plants in open plots.
            if (gardens && S.idx.nearHome(x,z,11)) gardenPlant(spr,true,x,z,g1,g2,g3);
            else spr(kind, x, z, scale, g1, g2, g3);
          }
        }
      }
      stats.trees_wild = wn;
      // ...and the banks of the Oreto beside its bridges: cane, bramble and scrub where the game had bare ground (src/props/river-banks.js)
      stats.river_bank = yield* riverBanks({ S, hash3, inB, asphalt, nearBridge, nearWall, over: BUD.over, groundY,
        cane: (x, z, k, a, b, c) => spr(sprPick(SPR_CANE, a), x, z, k, a, b, c), shrub: (x, z, k, a) => spr(sprPick(['spr_bush', 'spr_lentisk', 'spr_bush', 'spr_pear', 'spr_pear_b', 'spr_fennel'], a), x, z, k, a, k * 0.7 % 1, 1 - a), tree: (x, z, k, a) => spr('spr_ailanthus', x, z, 1.1 + k * 1.4, a, 0.5, 1 - a) });   // (2D sprites only: the first pass used 3D scrub and cost 29,000 triangles a spot)
      stats.coast_bank = yield* coastBanks({ S, spr, hash3, inB, asphalt, over: BUD.over });   // the bank at the Addaura, the garden at Romagnolo
      // ...and the plots themselves: the bare ground of the outskirts (no street layer, no mapped land cover, no house within 3 m) is not bare in the photos but scrub, carob and olive
      // in clumps with clearings between (a value noise of 50 m decides where the clumps are, so they have shape, and a spot always gets the same answer).
      const kerbed = S.paintMasks?.kerbed || (yield* rasterMaskIter([S.raised, S.green, S.paving], S.aoi, 1));
      const anyArea = centralTile ? [] : (S.areas || []).map(q => { const pts = pairs(q.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const v of pts) { if (v[0] < x0) x0 = v[0]; if (v[0] > x1) x1 = v[0]; if (v[1] < z0) z0 = v[1]; if (v[1] > z1) z1 = v[1]; } return { pts, x0, z0, x1, z1 }; });
      const inArea = (x, z) => { for (const q of anyArea) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inPoly(q.pts, x, z)) return true; return false; };
      // (the four corners of the lattice cell asked last are kept, in eight slots by cell: a walk over a 3.4 m grid asks the same 50 m cell fifteen times running, and the hash's sine was a fifth of a tile's whole build)
      const vnC = new Float64Array(8 * 6).fill(NaN);
      const vn = (x, z) => {
        const fx = x / 50, fz = z / 50, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), o = ((ix * 7 + iz * 13) & 7) * 6;
        if (vnC[o] !== ix || vnC[o + 1] !== iz) { vnC[o] = ix; vnC[o + 1] = iz; vnC[o + 2] = hash3(ix * 1.31, iz * 2.17, 9.9); vnC[o + 3] = hash3((ix + 1) * 1.31, iz * 2.17, 9.9); vnC[o + 4] = hash3(ix * 1.31, (iz + 1) * 2.17, 9.9); vnC[o + 5] = hash3((ix + 1) * 1.31, (iz + 1) * 2.17, 9.9); }
        return (vnC[o + 2] * (1 - su) + vnC[o + 3] * su) * (1 - sv) + (vnC[o + 4] * (1 - su) + vnC[o + 5] * su) * sv;
      };
      const apron = (x, z) => (x - pitchCentre.x) ** 2 + (z - pitchCentre.z) ** 2 < 175 * 175 || airClear(x, z);
      let pn = 0; const pcap = 650 * DEN, STEP = 6.5;
      for (let gx = Math.ceil(S.x0 / STEP); !centralTile && gx * STEP < S.x1 && pn < pcap; gx++) {
        if (BUD.over()) yield;
        for (let gz = Math.ceil(S.z0 / STEP); gz * STEP < S.z1 && pn < pcap; gz++) {
          const h1 = hash3(gx * 0.71, gz * 1.13, 5.5), h2 = hash3(gx * 1.37, gz * 0.59, 6.6), h3 = hash3(gx * 0.33, gz * 0.47, 7.7);
          const x = (gx + h1 - 0.5) * STEP, z = (gz + h2 - 0.5) * STEP, n = vn(x, z);
          const yd = yardAtHere(x, z), grn = yd ? yd.green : 0;
          if (yd && yd.hard > 0.45) continue;
          if (grn > 0.4 ? h3 > 0.2 + 0.65 * grn : n < 0.47 || h3 > (n - 0.47) * 3.2 + 0.25) continue;   // a measured garden is planted all over; elsewhere clearings, and thinner at the edge of a clump
          if (!S.inBounds(x, z) || shore(x, z) || apron(x, z) || oldCity(x, z) || inB(x, z) || asphalt(x, z) || kerbed(x, z) || inArea(x, z) || nearBridge(x, z) || wallWithin(x, z, 3) || asphaltNear(x, z, 2.5)[0] < 2.5) continue;
          if (grn > 0.4) {   // the gardens of the villas and between the blocks: citrus, holm oak, oleander, a pine or a palm over them
            const u = hash3(gx, gz, 8.8), kind = u < 0.05 ? 'aleppo' : u < 0.1 ? 'pine' : u < 0.22 ? 'holm' : u < 0.42 ? 'orange' : u < 0.62 ? 'tree' : u < 0.84 ? 'shrub' : 'macchia';
            if (placeTree(x, z, kind, kind === 'shrub' || kind === 'macchia' ? 1 + h1 * 0.6 : 0.6 + h1 * 0.4, GREENS_W[(gx + gz) & 3])) pn++;
            continue;
          }
          const u = hash3(gx, gz, 8.8), kind = u < 0.02 ? 'aleppo' : u < 0.05 ? 'shrub' : u < 0.2 ? 'tree' : 'macchia', big = u > 0.12;
          if (placeTree(x, z, kind, kind === 'tree' ? (big ? 0.8 + h1 * 0.4 : 0.36 + h1 * 0.34) : kind === 'shrub' ? 1 + h1 * 0.5 : kind === 'macchia' ? 0.9 + h1 * 1.4 : 0.7 + h1 * 0.3, GREENS_W[(gx + gz) & 3])) pn++;
        }
      }
      stats.trees_plots = pn;
      // ...and all over them, the weeds (photos of the lots of the ZEN, Brancaccio and Bonagia: dry grass and mallow everywhere, stands of canes, bramble, a prickly pear, last year's
      // wild fennel): 2D sprites (SPRITES), thicker where the clumps are, on a 3.4 m grid of fixed hashes so a lot always grows the same weeds
      let sn = 0; const scap = 14000 * DEN, ST = 3.4;
      const scrubTile = SHORE_SCRUB.some(c => c[0] > S.x0 && c[0] < S.x1 && c[1] > S.z0 && c[1] < S.z1);
      for (let gx = Math.ceil(S.x0 / ST); (!centralTile || scrubTile) && gx * ST < S.x1 && sn < scap; gx++) {
        if (BUD.over()) yield;
        for (let gz = Math.ceil(S.z0 / ST); gz * ST < S.z1 && sn < scap; gz++) {
          const h1 = hash3(gx * 0.91, gz * 1.27, 15.5);
          if (h1 > 0.64) continue;   // (the test below can never pass above 0.34 + 0.5 * 0.6, and never fails at or under 0.34: the noise is only asked in between, a third of the cells)
          if (h1 > 0.34 && h1 > 0.34 + 0.5 * Math.max(0, vn(gx * ST, gz * ST) - 0.4)) continue;   // about two cells in five: the cap below is a guard, never the limit (a cap reached would leave the far side of the tile bare)
          const h2 = hash3(gx * 1.57, gz * 0.39, 16.6), h3 = hash3(gx * 0.43, gz * 0.77, 17.7), x = (gx + h2 - 0.5) * ST, z = (gz + h3 - 0.5) * ST;
          if (!S.inBounds(x, z) || apron(x, z) || (oldCity(x, z) && !shoreScrub(x, z)) || inB(x, z) || asphalt(x, z) || kerbed(x, z) || inArea(x, z) || nearBridge(x, z) || occHit(x, z, 0.4) || wallWithin(x, z, 1.7)) continue;   // (not within 1.7 m of a house: a lot plant is up to 3 m wide and half of it stood in the wall, and where the house's floor is below the lie of the land it hung in the air; the foot of the walls has its own small weeds below)
          const yd = yardAtHere(x, z), grn = yd ? yd.green : 0;
          if (yd && yd.hard > 0.45) continue;
          const u = hash3(gx, gz, 18.8), canes = grn < 0.4 && vn(gx * ST * 1.6 + 400, gz * ST * 1.6 - 170) > 0.74 && u < 0.6;   // canes come in stands (a 30 m noise), not one by one
          if (gardens && S.idx.nearHome(x,z,canes ? 13 : 6)) {
            if (gardenPlant(spr,false,x,z,h3,h1,h2)) sn++;
            continue;
          }
          const list = canes ? SPR_CANE : grn > 0.4 ? SPR_GARDEN : SPR_LOT, h4 = hash3(gx * 0.27, gz * 1.91, 19.9);
          spr(sprPick(list, hash3(gx * 1.11, gz * 0.67, 20.2)), x, z, 0.7 + 0.7 * h2 * h2 + 0.15 * h4, h3, h4, h2); sn++;
        }
      }
      stats.sprites_plots = sn;
      // rubble and rubbish on the lots, as in the photos: tipped in heaps along the edge by the road (where a lorry can back up), several together, and loose
      // litter thin over the dust further in. Built-up outskirts only; a 23 m noise says which edges are tips.
      { let rn = 0; const RT7 = 7;
        // Rubble2 includes a tied sack and all three include bottles.
        // A larger dump is a cluster of heaps, not a giant bin bag.
        // Bound the body of the heap by the available verge. The few
        // loose bottle decals may spill out a little farther.
        const tipScale = (name, gap, u) => {
          const radius = name === 'rubble2' ? 2.4 : name === 'rubble1' ? 2 : 1.6;
          return Math.min(.9 + .28 * u, (gap - .25) / radius);
        };
        for (let gx = Math.ceil(S.x0 / RT7); !centralTile && gx * RT7 < S.x1; gx++) {
          if (BUD.over()) yield;
          for (let gz = Math.ceil(S.z0 / RT7); gz * RT7 < S.z1; gz++) {
            const h1 = hash3(gx * 0.61, gz * 1.17, 81.5); if (h1 > 0.5) continue;
            const h2 = hash3(gx * 1.33, gz * 0.47, 82.6), h3 = hash3(gx * 0.39, gz * 0.71, 83.7), x = (gx + h2 - 0.5) * RT7, z = (gz + h3 - 0.5) * RT7;
            if (!S.inBounds(x, z) || shore(x, z) || apron(x, z) || oldCity(x, z) || inB(x, z) || asphalt(x, z) || kerbed(x, z) || inArea(x, z) || nearBridge(x, z) || occHit(x, z, 1.2)) continue;
            { const yd = yardAtHere(x, z); if (yd && yd.green > 0.5) continue; }   // nobody tips in a garden
            const tip = vn(x * 2.2 + 70, z * 2.2 - 30) > 0.6 && builtUp(x, z) > 0.15, d = tip ? asphaltNear(x, z, 9)[0] : 9;
            if (tip && d > 1.5 && d < 9) {
              const u = hash3(gx * 0.87, gz * 0.29, 84.8), name = u < 0.55 ? 'rubble' + Math.floor(h2 * 3) : u < 0.8 ? 'bag_pile' + Math.floor(h3 * 4) : u < 0.9 ? 'cardboard' : ['dump_mattress', 'dump_chair', 'dump_sofa', 'dump_wreck'][Math.floor(h2 * 4)];
              put(name, x, gy(x, z), z, h3 * TAU, name[0] === 'r' ? tipScale(name,d,h2) : 0.9 + 0.5 * h2); occAdd(x, z, 1.6); rn++;
              if (name[0] === 'r') for (let q = 0; q < 2; q++) {   // a tip is never one heap: two more beside it, smaller, so they run together into a band
                const a2 = (h3 + q * 0.37) * TAU, bx = x + Math.cos(a2) * (1.8 + q * 0.9), bz = z + Math.sin(a2) * (1.8 + q * 0.9);
                if (!inB(bx, bz) && !kerbed(bx, bz)) {
                  const extra = 'rubble' + ((q + Math.floor(h2 * 3)) % 3);
                  const gap = d >= 6.25 ? 3.5 : asphaltNear(bx,bz,3.5)[0];
                  const size = tipScale(extra,gap,h3);
                  if (size >= .55) { put(extra, bx, gy(bx, bz), bz, a2, size); rn++; }
                }
              }
              const lx = x + (h3 - 0.5) * 4, lz = z + (h2 - 0.5) * 4; if (!inB(lx, lz) && !asphalt(lx, lz)) { put('litter' + (u < 0.5 ? 0 : 1), lx, gy(lx, lz) + 0.01, lz, u * TAU, 1.1 + 0.5 * h3); rn++; }
            } else if (h1 < 0.06 && builtUp(x, z) > 0.15) { put('litter' + (h2 < 0.5 ? 0 : 1), x, gy(x, z) + 0.01, z, h3 * TAU, 1 + 0.6 * h2); rn++; }
          }
        }
        stats.lot_rubbish = rn;
      }
      // ...and in the streets of the town, the way the photos of Palermo pavements show them (Via Nazario Sauro, Via degli Emiri, Via Titone): never sprinkled over the
      // slabs. They grow in two LINES, the joint at the foot of the wall and the kerb edge of the pavement, as low clumps that touch and run for some metres, and only on
      // the stretches nobody tends: whole blocks are clean, then one is overgrown. The strip where people walk stays bare, but for a broken patch here and there.
      // negl(): how neglected a place is, 0..1 (a 50 m noise with a 17 m one over it); the weeds start above a threshold that is higher where the town is denser.
      let tn = 0;
      const negl = (x, z) => 0.7 * vn(x + 310, z - 120) + 0.3 * vn(x * 3 - 90, z * 3 + 40);
      // The main streets of the old centre (Via Roma, Via Maqueda and their like) are swept: shops and cafes from end to end, nothing grows at their walls or kerbs.
      const mainStreet = r => r.k === 'primary' || r.k === 'secondary' || r.k === 'tertiary';   // (Via Roma is a tertiary in OSM)
      const wild = (x, z) => { const old = oldCity(x, z), th = old ? 0.62 : builtUp(x, z) > 0.6 ? 0.52 : 0.43, w = Math.max(0, Math.min(1, (negl(x, z) - th) / 0.16)); return w > 0 && old && nearRoad(x, z, 14, mainStreet) ? 0 : w; };   // 0 = tended, 1 = overgrown
      const SPR_LOW = ['spr_grass', 'spr_grass_b', 'spr_grass_b', 'spr_oats', 'spr_grass', 'spr_weed', 'spr_daisies', 'spr_grass_b'];
      // a line of clumps from (ax, az) along (dx, dz) of length L, pushed o0..o1 to the side (nx, nz): runs of touching tufts, gaps between, thicker where it is wilder
      const line = (ax, az, dx, dz, L, nx, nz, o0, o1, sz, seed, ok, wide, palette) => {
        for (let t = 0.2 + hash3(ax * 0.37, az * 0.53, seed) * 0.8, k = 0; t < L - 0.15; k++) {
          const x0 = ax + dx * t / L, z0 = az + dz * t / L, w = wild(x0, z0);
          if (w <= 0) { t += 2.5; continue; }
          const run = vn(x0 * 9 + seed * 7, z0 * 9 - seed * 3);              // a 5.5 m noise: where on the line the clumps sit
          if (run < 0.62 - 0.3 * w) { t += 0.9; continue; }
          const h1 = hash3(ax * 0.41 + k, az * 0.67, seed + 0.3), h2 = hash3(ax * 0.23, az * 0.89 + k, seed + 1.7), h3 = hash3(k * 1.9, ax - az, seed + 2.1);
          const big = h3 > 0.955 && w > 0.5 && sz > 0.6 && !(gardens && S.idx.nearHome(x0,z0,6));                     // in the worst stretches a real one: ailanthus or fig sapling, fennel, a bush
          const kind = sprPick(palette || (big ? SPR_WALL : h3 < 0.2 ? SPR_CRACK : SPR_LOW), hash3(k * 0.7 + ax, az * 0.37, seed + 3.4)), kk = big ? 0.45 + 0.3 * h2 : sz * (0.6 + 0.5 * w * h1 + 0.35 * h2 * h2);
          // out from the line by a third of the plant's own width as well: the card turns to the camera, and seen along a wall a plant nearer than that was cut by the wall face
          const o = o0 + (o1 - o0) * h2 + (wide ? (isPear(kind) ? .5 : .33) * SPRITES[kind][2] * kk : 0), x = x0 + nx * o, z = z0 + nz * o;
          t += 0.3 + h1 * 0.55;                                              // close enough to touch: a clump, not a row of single plants
          if (!S.inBounds(x, z) || inB(x, z) || nearBridge(x, z) || occHit(x, z, 0.2) || (ok && !ok(x, z))) continue;
          spr(kind, x, z, kk, h1, h2, h3); tn++;
        }
      };
      for (let bi = 0; bi < own.length; bi++) {                              // the foot of the house walls (0.36 m out: shop fronts and plinths stand proud of the outline)
        if (BUD.over()) yield;
        const ring = own[bi].outer;
        for (let q = 0; q < ring.length; q++) {
          const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz); if (L < 0.8) continue;
          let nx = dz / L, nz = -dx / L; const mx = A[0] + dx / 2, mz = A[1] + dz / 2;
          if (inB(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; if (inB(mx + nx * 0.5, mz + nz * 0.5)) continue; }   // a party wall: houses on both sides
          line(A[0], A[1], dx, dz, L, nx, nz, 0.36, 0.5, 0.75, 31, null, true);
        }
      }
      for (let fi = 0; fi < S.fences.length; fi++) {                         // the foot of the walls, fences and railings, both sides
        const p = S.fences[fi].p; if (!p || p.length < 4) continue;
        if (BUD.over()) yield;
        for (let i = 0; i + 3 < p.length; i += 2) {
          const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, L = hyp2(dx, dz); if (L < 1) continue;
          const nx = -dz / L, nz = dx / L, notRoad = (x, z) => !asphalt(x, z);
          line(ax, az, dx, dz, L, nx, nz, 0.14, 0.3, 0.85, 41, notRoad, true); line(ax, az, dx, dz, L, -nx, -nz, 0.14, 0.3, 0.85, 45, notRoad, true);
        }
      }
      for (const flat of S.curbs) {                                         // the kerb edge of the pavement: the other line of the photos, just inside the kerb stone
        if (BUD.over()) yield;
        const p = pairs(flat);
        for (let i = 0; i < p.length - 1; i++) {
          const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 1) continue;
          let nx = dz / L, nz = -dx / L; const mx = a[0] + dx / 2, mz = a[1] + dz / 2;
          if (!kerbed(mx + nx * 0.6, mz + nz * 0.6)) { nx = -nx; nz = -nz; if (!kerbed(mx + nx * 0.6, mz + nz * 0.6)) continue; }   // which side the pavement is
          line(a[0], a[1], dx, dz, L, nx, nz, 0.3, 0.5, 0.7, 51, kerbed);
          // Only low tufts can grow in the gutter joint, never the wall
          // saplings. Max card height 1.6 m × .25 × 1.45 = .58 m.
          line(a[0], a[1], dx, dz, L, -nx, -nz, 0.05, 0.14, 0.25, 55, null, false, SPR_LOW);
        }
      }
      if (S.green.length) { const lawn = lawnMask || (yield* rasterMaskIter([S.green], S.aoi, 1)), LT = 2.6;   // the lawns, medians and planted strips: daisies and long grass
        const possible = lawn.candidates(LT);
        for (let gx = Math.ceil(S.x0 / LT); gx * LT < S.x1; gx++) {
          if (BUD.over()) yield;
          for (let gz = Math.ceil(S.z0 / LT); gz * LT < S.z1; gz++) {
            if (!possible(gx, gz)) continue;
            const h1 = hash3(gx * 0.83, gz * 1.19, 61.5); if (h1 > 0.6) continue;
            const h2 = hash3(gx * 1.43, gz * 0.37, 62.6), h3 = hash3(gx * 0.39, gz * 0.73, 63.7), x = (gx + h2 - 0.5) * LT, z = (gz + h3 - 0.5) * LT;
            if (!S.inBounds(x, z) || !lawn(x, z) || inB(x, z) || asphalt(x, z) || occHit(x, z, 0.3)) continue;
            spr(sprPick(SPR_LAWN, hash3(gx * 1.07, gz * 0.61, 64.2)), x, z, 0.55 + 0.6 * h2 * h2, h3, h1 * 3, h2); tn++;
          }
        }
      }
      { const PT = PAVEMENT_STEP, scan = pavementScan(S.z0, S.z1, hash3);
        for (let gx = Math.ceil(S.x0 / PT); gx * PT < S.x1; gx++) {
          if (BUD.over()) yield;
          const count = scan.column(gx), x0 = gx * PT;
          for (let i = 0; i < count; i++) {
            const gz = scan.rows[i], z0 = gz * PT;
            const w = wild(x0, z0); if (w < 0.45) continue;
            const h1 = hash3(gx * 0.77, gz * 1.23, 71.5); if (h1 > 0.75) continue;
            const h2 = hash3(gx * 1.49, gz * 0.41, 72.6), h3 = hash3(gx * 0.37, gz * 0.79, 73.7), x = (gx + h2 - 0.5) * PT, z = (gz + h3 - 0.5) * PT;
            if (!S.inBounds(x, z) || !kerbed(x, z) || inB(x, z) || asphalt(x, z) || nearBridge(x, z) || occHit(x, z, 0.3)) continue;
            spr(sprPick(SPR_LOW, hash3(gx * 1.03, gz * 0.63, 74.2)), x, z, 0.4 + 0.35 * h2, h3, h1, h2); tn++;
          }
        }
      }
      stats.sprites_town = tn;
    }
    // piazza palms: big paved squares with only a few trees get a loose ring
    let pn = 0;
    for (const a of S.areas) {
      if (BUD.over()) yield;
      if (a.k !== 'plaza') continue;
      const pts = pairs(a.p), area = Math.abs(signedArea(pts));
      if (area < 1500 || area > 30000) continue;
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      const x0 = Math.max(Math.min(...xs), S.x0), x1 = Math.min(Math.max(...xs), S.x1), z0 = Math.max(Math.min(...zs), S.z0), z1 = Math.min(Math.max(...zs), S.z1);
      if (x1 <= x0 || z1 <= z0) continue;
      const want = Math.floor(area / 500 * DEN * Math.min(1, (x1 - x0) * (z1 - z0) / Math.max(1, (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)))));
      for (let i = 0, tries = 0; i < want && tries < want * 12; tries++) {
        const x = R(x0, x1), z = R(z0, z1);
        if (!inPoly(pts, x, z) || wallWithin(x, z, 3.5)) continue;
        const sp = treeSpec(x, z, rand() < 0.5 ? { kd: 'tall' } : null);
        if (placeTree(x, z, sp.m, 1, sp.t)) { i++; pn++; }
      }
    }
    stats.trees_piazza = pn;
    // street trees: sparse oranges / ficus on wide pavements of the bigger streets
    let sn = 0;
    for (const flat of S.curbs) {
      if (BUD.over()) yield;
      const p = pairs(flat);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 12) continue;
        const nx = -dz / L, nz = dx / L;
        for (let s = R(6, 20); s < L; s += R(11, 15)) {
          if (rand() > 0.35) continue;
          const x = a[0] + dx * s / L - nx * 1.4, z = a[1] + dz * s / L - nz * 1.4;
          if (!inBounds(x, z) || !raisedMask(x, z) || !raisedMask(x - nx * 1.4, z - nz * 1.4)) continue;   // wide pavements only
          const nr = nearRoad(x, z, 16); if (!nr || !(nr.road.k === 'primary' || nr.road.k === 'secondary' || nr.road.k === 'tertiary')) continue;
          if (nearJunction(x, z, 6) || lampNear(x, z, 3)) continue;
          const sp = treeSpec(x, z, { r: 2.6 });
          if (placeTree(x, z, sp.m, 1, sp.t)) sn++;
        }
      }
    }
    stats.trees_street = sn;
  }

  // ---------- 10. iron railings from OSM fences
  {
    const mb = new MB(), iron = C('#26272b'), panels = [];
    let segs = 0;
    for (const a of P.areas) {
      if (a.k !== 'fence' || a.b === 'handrail') continue;
      const pts = pairs(a.p);
      for (let i = 0; i < pts.length - 1; i++) {
        const A = pts[i], B = pts[i + 1], L = hyp2(B[0] - A[0], B[1] - A[1]); if (L < 0.5 || L > 120) continue;
        const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, n = Math.max(1, Math.round(L / 2.5));
        for (let k = 0; k < n; k++) {
          const x0 = A[0] + ux * L * k / n, z0 = A[1] + uz * L * k / n, x1 = A[0] + ux * L * (k + 1) / n, z1 = A[1] + uz * L * (k + 1) / n;
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          if (!inBounds(mx, mz) || inB(mx, mz) || road(mx, mz)) continue;
          const g0 = gy(x0, z0), g1 = gy(x1, z1), h = 1.3, t = 0.03;
          mb.box(x0 - t, g0, z0 - t, x0 + t, g0 + h, z0 + t, iron, 0.8, 1, false);
          const pan = [[x0, g0 + 0.2, z0], [x1, g1 + 0.2, z1], [x1, g1 + h - 0.05, z1], [x0, g0 + h - 0.05, z0]];
          panels.push(pan, L / n);
          mb.face(iron, [[x0, g0 + h - 0.1, z0], [x1, g1 + h - 0.1, z1], [x1, g1 + h, z1], [x0, g0 + h, z0]], 1);
          segs++;
        }
      }
    }
    if (segs) {
      const pp = [], uv = [];
      for (let i = 0; i < panels.length; i += 2) {
        const q = panels[i], len = panels[i + 1], u = len / 0.13, v = 1.05 / 0.13;
        for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) for (const k of [a, b, c]) { pp.push(...q[k]); uv.push([0, u, u, 0][k], [0, 0, v, v][k]); }
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.computeVertexNormals();
      res.rails = { posts: mb.geo(), panels: pg };
    }
    stats.railing_spans = segs;
  }


  // ---------- 11. rubbish: bag piles, cardboard, dumped junk, kerb litter, market waste (own rng, so nothing above moves)
  {
    const rt = rng(S.seed2), RT = (a, b) => a + rt() * (b - a);
    const st = { piles: 0, cardboard: 0, dumps: 0, litter: 0, market: 0, cafeLitter: 0 };
    const pileName = () => rt() < 0.14 ? 'bag_pile3' : 'bag_pile' + Math.floor(rt() * 3);
    let megas = 0; const MEGA_CAP = S.megaCap;
    const tryMega = (x, z, nx, nz) => {   // x,z on the wall line, n points out into the street
      if (megas >= MEGA_CAP) return false;
      const tx = -nz, tz = nx, px = x + nx * 0.3, pz = z + nz * 0.3;
      for (const u of [-2.6, 0, 2.6, 3.6]) for (const v of [0.3, 1.6, 3.0]) { const qx = px + tx * u + nx * v, qz = pz + tz * u + nz * v; if (inB(qx, qz) || !lane(qx, qz)) return false; }
      if (march(px, pz, nx, nz, 9, (a2, b2) => !inB(a2, b2)) < 5.6) return false;       // the lapa must still pass
      if (occHit(px + nx * 1.5, pz + nz * 1.5, 2.6) || nearJunction(px, pz, 7)) return false;
      const burnt = rt() < (zoneOf(px, pz) === 'zen' ? 0.6 : 0.28), name = burnt ? 'mega_burnt' + Math.floor(rt() * 2) : 'mega' + Math.floor(rt() * 3);
      put(name, px, gy(px, pz), pz, Math.atan2(nx, nz), RT(0.95, 1.1)); occAdd(px + nx * 1.5, pz + nz * 1.5, 2.8); megas++; st.mega = (st.mega || 0) + 1;
      globalThis.__megaTap?.(px, pz, nx, nz, name);   // tools/film: where the big heaps are
      return true;
    };
    const free = (x, z) => !inB(x, z) && !occHit(x, z, 0.55);
    // a pile or dump must leave the carriageway passable: on a pavement, or at least 3 m of street across from it
    const passable = (x, z, nx, nz) => raisedMask(x, z) || paving(x, z) || march(x, z, nx, nz, 5, (a, b) => !inB(a, b)) >= 3.1;
    const lane = (x, z) => road(x, z) || raisedMask(x, z) || paving(x, z);
    const wallSpot = (A, nx, nz, s, L, dx, dz, off) => { const x = A[0] + dx * s / L + nx * off, z = A[1] + dz * s / L + nz * off; return [x, z]; };
    // piles beside the real and procedural cassonetti
    for (const [x, z, nx, nz, tx, tz, over] of binSites) {
      const sq = squalor(x, z);
      if (rt() > (over ? 0.95 : 0.3 + 0.5 * sq)) continue;
      const nn = 1 + (rt() < 0.3 * sq ? 1 : 0) + (over && rt() < 0.4 ? 1 : 0);
      for (let q = 0; q < nn; q++) {
        const px = x + tx * (q ? RT(-1.7, 1.7) : RT(-0.9, 0.9)) + nx * RT(-0.15, 0.35), pz = z + tz * (q ? RT(-1.7, 1.7) : RT(-0.9, 0.9)) + nz * RT(-0.15, 0.35);
        if (!free(px, pz) || !lane(px, pz) || !passable(px, pz, nx, nz)) continue;
        put(pileName(), px, gy(px, pz), pz, RT(0, TAU), RT(0.85, 1.15)); occAdd(px, pz, 0.5); st.piles++;
      }
    }
    for (const it of osm) {
      if (it.k === 'bin_big' && !inB(it.x, it.z) && rt() < 0.6) { const px = it.x + RT(-1.2, 1.2), pz = it.z + RT(-1.2, 1.2); if (free(px, pz) && lane(px, pz)) { put(pileName(), px, gy(px, pz), pz, RT(0, TAU)); occAdd(px, pz, 0.5); st.piles++; } }
    }
    // along building walls: loose piles, dumped junk, litter
    for (const o of own) {
      if (BUD.over()) yield;
      const ring = o.outer;
      for (let q = 0; q < ring.length; q++) {
        const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz);
        if (L < 5) continue;
        const cxm = (A[0] + B[0]) / 2, czm = (A[1] + B[1]) / 2; if (!inBounds(cxm, czm, 8)) continue;
        let nx = dz / L, nz = -dx / L; if (inB(cxm + nx * 0.5, czm + nz * 0.5)) { nx = -nx; nz = -nz; }
        const sq = squalor(cxm, czm);
        for (let s = RT(1, 14); s < L - 1; s += RT(28, 60)) {
          if (sq > 0.8 && rt() < (zoneOf(cxm, czm) === 'zen' ? 0.16 : 0.06)) { const [mx, mz] = wallSpot(A, nx, nz, s, L, dx, dz, 0.0); if (tryMega(mx, mz, nx, nz)) continue; }
          const u = rt();
          if (u > 0.55 * sq * sq + 0.02) continue;
          const [x, z] = wallSpot(A, nx, nz, s, L, dx, dz, 0.5);
          if (!free(x, z) || !lane(x, z) || nearJunction(x, z, 3.5) || !passable(x, z, nx, nz)) continue;
          const kind = rt();
          if (kind < 0.55) { put(pileName(), x, gy(x, z), z, RT(0, TAU), RT(1.0, 1.5)); st.piles++; occAdd(x, z, 0.6); }
          else if (kind < 0.62) {
            const m = wpick([['dump_mattress', 3], ['dump_fridge', 2], ['dump_chair', 3], ['dump_sofa', 2], ['dump_wreck', 2]]);
            const wall = m === 'dump_mattress' || m === 'dump_fridge';
            const px = wall ? x - nx * 0.25 : x + nx * 0.2, pz = wall ? z - nz * 0.25 : z + nz * 0.2;
            put(m, px, gy(px, pz), pz, Math.atan2(nx, nz) + (wall ? 0 : RT(-0.6, 0.6)), 1); occAdd(px, pz, 0.8); st.dumps++;
          } else if (kind < 0.78) { put('cardboard', x, gy(x, z), z, Math.atan2(nx, nz) + RT(-0.3, 0.3), RT(0.8, 1.1)); st.cardboard++; occAdd(x, z, 0.7); }
          else { put('litter' + (rt() < 0.5 ? 0 : 1), x, gy(x, z) + 0.01, z, RT(0, TAU), RT(0.9, 1.3)); st.litter++; }
        }
      }
    }
    // cardboard left outside real shops
    for (const it of osm) {
      if (it.k !== 'shop' || rt() > 0.05 + 0.1 * squalor(it.x, it.z)) continue;
      const w = nearWall(it.x, it.z, 8); if (!w) continue;
      const x = w.px + w.nx * 0.55 + (-w.nz) * RT(-1.5, 1.5), z = w.pz + w.nz * 0.55 + w.nx * RT(-1.5, 1.5);
      if (!free(x, z) || !lane(x, z) || !passable(x, z, w.nx, w.nz)) continue;
      put('cardboard', x, gy(x, z), z, Math.atan2(w.nx, w.nz) + RT(-0.3, 0.3), RT(0.8, 1.1)); occAdd(x, z, 0.7); st.cardboard++;
    }
    // kerb litter in the gutter, thicker in the poor quarters
    for (const flat of S.curbs) {
      if (BUD.over()) yield;
      const p = pairs(flat);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 4) continue;
        const nx = -dz / L, nz = dx / L;
        for (let s = RT(0, 10); s < L; s += RT(14, 34)) {
          const x = a[0] + dx * s / L, z = a[1] + dz * s / L; if (!inBounds(x, z, 8)) continue;
          if (rt() > 0.02 + 0.2 * squalor(x, z) ** 2) continue;
          const gx = x + nx * 0.3, gz = z + nz * 0.3;
          if (!road(gx, gz) || occHit(gx, gz, 0.3)) continue;
          put('litter' + (rt() < 0.5 ? 0 : 1), gx, groundY(gx, gz) + 0.012, gz, Math.atan2(dx, dz) + RT(-0.3, 0.3), RT(0.8, 1.2)); st.litter++;
        }
      }
    }
    // market streets: crates, cabbage leaves and cardboard against the walls
    for (const r of S.roads) {
      if (!MARKET_RE.test(r.n || '')) continue;
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 1) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = RT(1, 8); s < L; s += RT(7, 14)) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s; if (!inBounds(cx, cz, 8) || nearJunction(cx, cz, 5)) continue;
          for (const sg of [1, -1]) {
            if (rt() > 0.75) continue;
            const nx = -tz * sg, nz = tx * sg, e = march(cx, cz, nx, nz, 9, (x, z) => !inB(x, z)), e2 = march(cx, cz, -nx, -nz, 9, (x, z) => !inB(x, z));
            if (e < 1.4 || e + e2 < 4) continue;
            if (rt() < 0.3) { if (tryMega(cx + nx * e, cz + nz * e, -nx, -nz)) continue; }
            const d = e - 0.55, x = cx + nx * d, z = cz + nz * d;
            if (!free(x, z) || !lane(x, z)) continue;
            const rot = Math.atan2(-nx, -nz) + RT(-0.4, 0.4), k = rt();
            put(k < 0.45 ? 'mwaste' + Math.floor(rt() * 2) : k < 0.7 ? 'mcrates' : k < 0.85 ? 'cardboard' : pileName(), x, gy(x, z) + (k < 0.45 ? 0.012 : 0), z, rot, RT(0.85, 1.15)); occAdd(x, z, 0.7); st.market++;
            if (k < 0.45 && rt() < 0.6) { const x2 = x + tx * RT(-1.5, 1.5), z2 = z + tz * RT(-1.5, 1.5); if (free(x2, z2) && lane(x2, z2)) { put('mwaste' + Math.floor(rt() * 2), x2, gy(x2, z2) + 0.012, z2, RT(0, TAU), RT(0.8, 1.2)); st.market++; } }
          }
        }
      }
    }
    // butts and paper outside the bars
    for (const it of osm) {
      if (it.k !== 'cafe' || rt() > 0.6) continue;
      const w = nearWall(it.x, it.z, 9); if (!w) continue;
      const x = w.px + w.nx * RT(0.7, 1.6) + (-w.nz) * RT(-2, 2), z = w.pz + w.nz * RT(0.7, 1.6) + w.nx * RT(-2, 2);
      if (inB(x, z) || !lane(x, z)) continue;
      put('litter_cafe', x, gy(x, z) + 0.012, z, RT(0, TAU), RT(0.8, 1.2)); st.cafeLitter++;
    }
    stats.rubbish = st;
  }

  // ---------- 12. district flavour (own rng, so nothing above moves)
  {
    const rf = rng(S.seed3), RF = (a, b) => a + rf() * (b - a), pickF = arr => arr[Math.floor(rf() * arr.length)];
    const st = { umbrellas: 0, sunbeds: 0, kiosks: 0, plane: 0, palms: 0, lamps: 0, burnt: 0 };

    // a) beaches: rows of striped umbrellas with two sunbeds each (packed at the Mondello lido, sparse on wild strips), summer kiosks on the edge
    const edge = S.sand.length && beachEdge(S.coast,S.x0,S.z0,S.x1,S.z1);
    for (const ring of S.sand) {
      if (BUD.over()) yield;
      const pts = pairs(ring); if (pts.length < 3) continue;
      let sx0 = 1e9, sx1 = -1e9, sz0 = 1e9, sz1 = -1e9;
      for (const p of pts) { if (p[0] < sx0) sx0 = p[0]; if (p[0] > sx1) sx1 = p[0]; if (p[1] < sz0) sz0 = p[1]; if (p[1] > sz1) sz1 = p[1]; }
      const cx = (sx0 + sx1) / 2, cz = (sz0 + sz1) / 2, zn = zoneOf(cx, cz), packed = zn === 'lido' || zn === 'mondello';
      const pU = packed ? 0.5 : 0.07, alongX = (sx1 - sx0) > (sz1 - sz0);
      const ax0 = Math.max(sx0, S.x0), ax1 = Math.min(sx1, S.x1), az0 = Math.max(sz0, S.z0), az1 = Math.min(sz1, S.z1);
      if (ax1 <= ax0 || az1 <= az0) continue;
      const sA = alongX ? [ax0, ax1] : [az0, az1], sB = alongX ? [az0, az1] : [ax0, ax1];   // A runs along the shore, B across it
      for (let b = sB[0] + 3; b < sB[1]; b += 6.4) {
        if (rf() < 0.12) continue;   // an aisle
        for (let a = sA[0] + 2; a < sA[1] && st.umbrellas < 260 * DEN; a += 5.2) {
          if (rf() > pU) continue;
          const x = (alongX ? a : b) + RF(-0.4, 0.4), z = (alongX ? b : a) + RF(-0.4, 0.4);
          if (!inBounds(x, z) || !inPoly(pts, x, z) || inB(x, z) || asphalt(x, z) || occHit(x, z, 1.2)) continue;
          const near=edge && edge(x,z);
          const inset=near && inBounds(near.x,near.z) && inPoly(pts,near.x,near.z) &&
            !inB(near.x,near.z) && !asphalt(near.x,near.z) && !occHit(near.x,near.z,1.2) &&
            S.isLand(x,z) && S.isLand(near.x,near.z);
          const ux=inset?near.x:x, uz=inset?near.z:z;
          const lido=packed || zn==='valdesi';
          put('beach_umbrella', ux, groundY(ux,uz), uz, RF(0, TAU), RF(0.95, 1.12), C(pickF(lido ? LIDO_UMB : BEACH_UMB))); st.umbrellas++;
          // Pair the loungers across the pole, not end-to-end. At Mondello
          // use the local seaward normal from job-pedalo. Preserve seed order.
          const base=inset ? near.yaw : lido ? Math.atan2(.888,-.46) : alongX ? 0 : Math.PI/2;
          const sc=C(pickF(['#f1eee6', '#ffffff', '#e6d9b8', '#cfe3ee']));
          for (const side of [-1, 1]) {
            const sx=ux+side*.95*Math.cos(base), sz=uz-side*.95*Math.sin(base), rot=base+RF(-.15,.15);
            const sy=groundY(sx,sz);
            if(!inPoly(pts,sx,sz) || (sy<1 && S.isLand && !S.isLand(sx,sz)) || asphalt(sx,sz) || inB(sx,sz))continue;
            put('sunbed',sx,sy,sz,rot,1,sc); st.sunbeds++;
          }
          occAdd(x, z, 1.4);
          if(inset)occAdd(ux,uz,1.4);
        }
      }
      // kiosks and cabins along the shore edge
      let kk = 0;
      for (let i = 0; i < pts.length && kk < 5; i += Math.max(1, Math.floor(pts.length / 14))) {
        if (rf() > (packed ? 0.6 : 0.1)) continue;
        const A = pts[i], dx = cx - A[0], dz = cz - A[1], dl = hyp2(dx, dz) || 1;
        const x = A[0] + dx / dl * 3.2, z = A[1] + dz / dl * 3.2;
        if (!inBounds(x, z) || !inPoly(pts, x, z) || inB(x, z) || road(x, z) || occHit(x, z, 2.4)) continue;
        put('kiosk', x, groundY(x, z), z, Math.atan2(dx, dz), RF(0.95, 1.1), C(pickF(['#ffffff', '#f2ece0', '#e4eef0']))); occAdd(x, z, 2.4); st.kiosks++; kk++;
      }
    }

    // b) planes along Via della Liberta and the other grand avenues of the 1960s grid; palms along the seafronts
    const AVENUE = /^(Via|Viale) della Libertà$/, FRONT = /Regina Elena|Lungomare|Foro Italico|Piano di Gallo|Viale Marina|Lido/;
    // Streets whose real canopy closes over the carriageway, read off the Mapillary photos of the faithfulness survey (round 2: po02 and po31 planes and jacaranda, zi08 and zi09 plane rows, su13 pollarded planes, su18 broadleaves, pt10 plane and ficus, pt12 ficus; Viale Campania: Mapillary 2177363602571406, a broadleaf row closing over the parked cars); the same planting is carried along the whole named street, which the photos do not show: [name, tree, scale, spacing in m]
    // Mapillary 300342348349115 and 410100540587070. Shade the
    // outer kerbs on the divided approach to Valdesi.
    const savoia = /^Viale Margherita di Savoia$/;
    const CANOPY = [[savoia, 'holm', 1.34, 12, [-2510,-8180,-2180,-6700]], [/Ruggero Settimo|^Viale Lazio$|Imperatore Federico/, 'plane', 1.55, 11], [/^Viale Michelangelo$/, 'plane_bare_b', 1.05, 11], [/Ernesto Basile/, 'plane_bare', 1.15, 11], [/Filippo Paruta/, 'tree', 1.55, 10], [/Domenico Costantino/, 'ficus', 1.1, 14], [/Leonardo da Vinci/, 'plane_bare', 1.4, 12], [/^Viale Campania$/, 'plane', 1.3, 12], [/Regione Siciliana/, 'pine', 1.15, 22], [/^Via Villagrazia$/, 'pine', 1.1, 13, [-1830, 3060, -1560, 3260]], [/^Corso dei Mille$/, 'tree', 1.5, 12, [1590, 1440, 1830, 1580]]];   // (the two boxed rows: Mapillary 281343220306160, a conifer row on Via Villagrazia west of the Altofonte junction; 4264778606886323, the big broadleaves behind the low wall on the Corso dei Mille east of Brancaccio)   // (Viale Regione Siciliana: its outer edges here, the strip on the left of its one-way ways below)
    for (const r of S.roads) {
      const nm = r.n || '';
      const lib = AVENUE.test(nm), front = FRONT.test(nm) && DRIVE.has(r.k), can = !lib && !front ? CANOPY.find(c => c[0].test(nm)) : null;
      let grand = false;
      if (!lib && !front && !can && (r.k === 'primary' || r.k === 'secondary') && r.p.length >= 4) { const zn = zoneOf(r.p[0], r.p[1]); grand = zn === 'viaLib' || zn === 'sacco' || zn === 'resut'; }
      if (!lib && !front && !grand && !can) continue;
      if (BUD.over()) yield;
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = can ? 1 + 5 * hash3(a[0], a[1], i) : RF(1, 6); s < L; s += front ? 13 : lib ? 10.5 : can ? can[3] : 15) {   // (the canopy streets take no number from the flavour generator, so nothing after them moves)
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (can && can[4] && !(cx > can[4][0] && cx < can[4][2] && cz > can[4][1] && cz < can[4][3])) continue;   // (a row that exists only along one stretch)
          if (can && cz < RS_BARE_Z && /Regione Siciliana/.test(nm)) continue;   // (the north-west stretch of the Viale has a bare verge with guard rail and cut banks, Mapillary 478590503396916, 829547127667255, 200285628423714, 192005336103082, 648528864099006; the pines are east of z -4300)
          if (nearJunction(cx, cz, 7) && !front) continue;
          for (const sg of [1, -1]) {
            if (can && sg === -1 && r.o === 1 && (/Regione Siciliana/.test(nm) || can[0] === savoia)) continue;   // (the left of a one-way way of the Viale is its separator: planted below)
            if (!lib && !can && rf() > (front ? 0.7 : 0.5)) continue;
            const nx = -tz * sg, nz = tx * sg, e = march(cx, cz, nx, nz, 18, road); if (e < 1) continue;
            const d = e + (front ? 1.5 : 1.8), x = cx + nx * d, z = cz + nz * d;
            if (!inBounds(x, z) || (!can && !raisedMask(x, z) && !paving(x, z))) continue;
            // 130536942428046. On this block of Leonardo da Vinci the
            // tram wires stand clear of the shop side. Trees are opposite.
            if (nm === 'Viale Leonardo da Vinci' && cx > -4640 && cx < -4460) {
              if (nz < 0 && tx < 0 && placeTree(x,z,'plane',1.03)) st.plane++;
              continue;
            }
            // Mapillary 253761123168851. Compact crowns by the flats,
            // opposite an open kerb. Keep the existing survey points.
            if (nm === 'Via Imperatore Federico' && cx > -951 && cx < -839) {
              if (nz < 0 && placeTree(x, z, 'tree', 1.07)) st.plane++;
              continue;
            }
            // Libertà, li11 (Mapillary 3929084907126547). Measure both
            // planted strips from the central carriageway, independently
            // of the direction of the parallel ways. Lower, darker crowns
            // over the west hedge and a break in the east canopy.
            if (lib && z > -1482 && z < -1320) {
              const lateral = ((x + 740) * 78.6 - (z + 1473.8) * 40.2) / 88.29;
              if (Math.abs(lateral) < 14) {
                const west = lateral < 0;
                const scale = west ? 1.46 : z > -1458 && z < -1433 ? 0.82 : 1.26;
                if (placeTree(x, z, west ? 'holm' : 'plane', scale, C('#c0d4cd'))) st.plane++;
                continue;
              }
            }
            if (front ? placeTree(x, z, pickF(['palm_fan_a', 'palm_fan_b', 'palm_fan_a', 'palm_date_a'])) : can ? placeTree(x, z, can[1] === 'plane' && /Ruggero Settimo/.test(nm) && hash3(x * 0.37, z * 0.59, 9.1) < 0.22 ? 'jacaranda' : can[1], can[2], null) : placeTree(x, z, lib || grand ? 'plane' : 'tree', lib ? (cz < -1040 && cz > -1500 ? 1.13 : 1.45) : 0.9, null)) { if (front) st.palms++; else st.plane++; }
          }
        }
      }
    }

    // Viale Regione Siciliana's separators (tr9; photos su08, su09, zs12, zs20, zw47, lm24): a row of stone pines, a palm now and then, down the middle of the strip between the two carriageways and
    // between a carriageway and its side lane. (The rule of the canopy streets above put a pine every 22 m 1.8 m off the asphalt on both sides of every way of the Viale: two rows in a wide median and
    // trunks on the guard rail in a narrow one; it keeps the outer edges.) The Viale's ways are all one-way and traffic keeps right, so the strip is on the left of travel. Where it is:
    // from the asphalt edge on the left, across the ground to the next asphalt within SEP_MAX m, which must be another way of the Viale running alongside it (a cross street or a slip road is no separator).
    // Under SEP_MIN m there is no room; under SEP_RAIL m the guard rail stands in the middle (src/roads/expressway.js: one rail where the edges are under 6 m apart), so the trunk stands ROW_RAIL m beside it;
    // up to SEP_ONE m one row in the middle, wider strips (a lay-by, a garden) a row SEP_EDGE m in from each side. The two ways of a strip share its middle row: no tree within ROW_GAP m of another.
    {
      const VIALE = /Regione Siciliana/, VDRIVE = new Set(['primary', 'secondary', 'tertiary']), SEP_MIN = 2.4, SEP_RAIL = 6, SEP_ONE = 16, SEP_MAX = 34, SEP_EDGE = 3.2, ROW_STEP = 11, ROW_GAP = 8, ROW_RAIL = 0.7;
      const near2 = (list, x, z, rr) => { for (const q of list) if (hyp2(q[0] - x, q[1] - z) < rr) return true; return false; };
      let sn = 0;
      for (const r of S.roads) {
        if (!VDRIVE.has(r.k) || r.o !== 1 || r.tn || r.br || r.j === 'roundabout' || !VIALE.test(r.n || '') || r.p.length < 4) continue;
        if (BUD.over()) yield;
        const p = pairs(r.p);
        for (let i = 0; i < p.length - 1; i++) {
          const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
          const tx = dx / L, tz = dz / L, nx = tz, nz = -tx;   // (nx, nz): left of travel
          for (let s = ROW_STEP * hash3(a[0], a[1], 4.4); s < L; s += ROW_STEP) {
            const cx = a[0] + tx * s, cz = a[1] + tz * s;
            if (!inBounds(cx, cz) || nearJunction(cx, cz, 9) || cz < RS_BARE_Z) continue;
            const e = march(cx, cz, nx, nz, 18, road); if (e < 1) continue;
            let g = -1; for (let q = e + 0.6; q <= e + SEP_MAX; q += 0.3) if (road(cx + nx * q, cz + nz * q)) { g = q - e - 0.3; break; }
            if (g < SEP_MIN) continue;
            const o = nearRoad(cx + nx * (e + g + 1.5), cz + nz * (e + g + 1.5), 6);
            if (!o || o.road === r || !VIALE.test(o.road.n || '') || Math.abs(o.tx * tx + o.tz * tz) < 0.8) continue;
            const d = g < SEP_RAIL ? e + g / 2 + ROW_RAIL : g <= SEP_ONE ? e + g / 2 : e + SEP_EDGE, x = cx + nx * d, z = cz + nz * d;
            if (!inBounds(x, z) || near2(treePts, x, z, ROW_GAP) || nearJunction(x, z, 9)) continue;
            const u = hash3(x * 0.61, z * 0.37, 2.9), kind = u < 0.12 ? 'palm_fan_a' : u < 0.2 ? 'palm_date_a' : 'pine';
            if (placeTree(x, z, kind, kind === 'pine' ? 1.15 : 1.0, null)) sn++;
          }
        }
      }
      st.viale_sep = sn;
    }

    // Here the asphalt polygon spans both roads. Check the actual
    // opposing two-lane paths before fitting a breakable hedge between
    // them. Only the northbound road emits it. Leave openings at crossings.
    const divided = r => r.o === 1 && r.l === 2 && !r.tn && !r.br && savoia.test(r.n);
    for (const r of S.roads) {
      if (!divided(r) || r.p[1] <= r.p.at(-1)) continue;
      if (BUD.over()) yield;
      const other = q => q !== r && divided(q) && q.p[1] < q.p.at(-1);
      const p = r.p;
      for (let i=2;i<p.length;i+=2) {
        const dx=p[i]-p[i-2], dz=p[i+1]-p[i-1], len=hyp2(dx,dz);
        if (len<4) continue;
        const tx=dx/len, tz=dz/len;
        for (let a=1.5;a<len-1.4;a+=2.85) {
          const cx=p[i-2]+tx*a, cz=p[i-1]+tz*a;
          if (cz < -8160 || cz > -6710) continue;
          const q=nearRoad(cx,cz,9.5,other);
          if (!q || q.d<7.65 || tx*q.tx+tz*q.tz>-.998) continue;
          const x=(cx+q.px)/2, z=(cz+q.pz)/2;
          if (!inBounds(x,z,2) || nearJunction(x,z,10) || onCrossing?.(x,z) ||
              zebras.some(c=>hyp2(c[0]-x,c[1]-z)<10) || occHit(x,z,.7)) continue;
          const nearest=nearRoad(x,z,3.72);
          if (nearest) continue;
          put('hedge',x,gy(x,z),z,Math.atan2(-tz,tx),.95,C('#ffffff').multiplyScalar(.85+.17*hash3(x,z,53)));
          st.hedges=(st.hedges||0)+1;
        }
      }
    }

    // East kerb opposite the three shop bays. Use the same crown spacing
    // checks as the rest of the avenue, including the survey tree register.
    const procidaTree = rng(S.seed3 + 1943);
    for (const z of [86,95,104,113,122]) {
      const x = 275.5 + .39*(z-90.9) + 7.5;
      if (!inBounds(x,z) || road(x,z) || inB(x,z) || nearWall(x,z,1.1) ||
          occHit(x,z,.45) || treePts.some(q=>hyp2(q[0]-x,q[1]-z)<5)) continue;
      placeTree(x,z,'holm',.76,null,false,(a,b)=>a+procidaTree()*(b-a));
    }
    // Small pruned crowns on Via Roma. Measure the pavement edge rather
    // than the traffic lane so the trunks stay clear of buses and shops.
    const romaRandom = rng(S.seed3 + 1381), romaRange = (a, b) => a + romaRandom() * (b - a);
    for (const r of S.roads) {
      if (r.n !== 'Via Roma' || r.k !== 'tertiary') continue;
      const p = r.p;
      for (let i = 2; i < p.length; i += 2) {
        if (BUD.over()) yield;
        const dx = p[i] - p[i-2], dz = p[i+1] - p[i-1], len = hyp2(dx, dz);
        if (!len) continue;
        const tx = dx / len, tz = dz / len;
        for (let a = 4; a < len; a += 10) {
          const cx = p[i-2] + tx * a, cz = p[i-1] + tz * a;
          if (cz < -83 || cz > 175 || nearJunction(cx, cz, 4)) continue;
          for (const side of [-1, 1]) {
            const nx = -tz * side, nz = tx * side, e = march(cx,cz,nx,nz,9,road);
            if (e < 2 || e > 7) continue;
            const x = cx + nx * (e + .88), z = cz + nz * (e + .88);
            if (nearWall(x,z,1.35) || !inBounds(x,z) || treePts.some(q => hyp2(q[0]-x,q[1]-z)<5)) continue;
            if (x > 262 && x < 270 && z > 80 && z < 94) {
              // This corner has a lamp and a street bin in place of a tree.
              continue;
            } else placeTree(x,z,'holm',.7,null,false,romaRange);
          }
        }
      }
    }

    // the Libertà is lined with clipped hedges between the carriageway and the gardens
    for (const r of S.roads) {
      if (!AVENUE.test(r.n || '')) continue;
      if (BUD.over()) yield;
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = 1.5; s < L - 1.5; s += 3.1) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (nearJunction(cx, cz, 9)) continue;
          for (const sg of [1, -1]) {
            const nx = -tz * sg, nz = tx * sg, e = march(cx, cz, nx, nz, 18, road); if (e < 1) continue;
            const x = cx + nx * (e + 0.75), z = cz + nz * (e + 0.75);
            if (!inBounds(x, z) || !(raisedMask(x, z) || paving(x, z)) || inB(x, z) || occHit(x, z, 0.7) || wallWithin(x, z, 1.0)) continue;
            if (r.k === 'tertiary' && cz < -1040 && cz > -1500 && !nearAny(lampsReal,x,z,15) &&
                Math.abs(cz - Math.round(cz / 36) * 36) < 1.55) {
              put('candelabra', x, gy(x,z), z, 0, 1.55);
              lampsReal.push({x,z});
            }
            put('hedge', x, gy(x, z), z, Math.atan2(-tz, tx), 1, C('#ffffff').multiplyScalar(RF(0.9, 1.08))); st.hedges = (st.hedges || 0) + 1;
          }
        }
      }
    }

    // c) street lamps on the residential grid (the procedural poles above only follow the primary to tertiary roads)
    const rl = [];
    for (const r of S.roads) {
      if (r.k !== 'residential' && r.k !== 'unclassified' && r.k !== 'living_street') continue;
      if (BUD.over()) yield;
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 8) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = RF(4, 16); s < L; s += 34 + RF(0, 12)) {
          if (rf() > 0.62 * Math.min(1, DEN + 0.25)) continue;
          const cx = a[0] + tx * s, cz = a[1] + tz * s, sg = rf() < 0.5 ? 1 : -1, nx = -tz * sg, nz = tx * sg;
          if (!inBounds(cx, cz)) continue;
          const e = march(cx, cz, nx, nz, 9, road); if (e < 1) continue;
          const x = cx + nx * (e + 0.55), z = cz + nz * (e + 0.55);
          if (!inBounds(x, z) || !(raisedMask(x, z) || paving(x, z)) || inB(x, z) || wallWithin(x, z, 0.6) || nearJunction(x, z, 5)) continue;
          if (lampNear(x, z, 24) || rl.some(q => hyp2(q[0] - x, q[1] - z) < 24)) continue;
          rl.push([x, z]); put('lamp_pole', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI / 2); occAdd(x, z, 0.5); st.lamps++;
        }
      }
    }
    // d) the villa quarters of Mondello, Valdesi and Partanna (src/city/gardens.js turns their yards green): Aleppo and umbrella pines, palms, ficus,
    // citrus and oleander between the houses, as on the aerial photos where the roofs sit in a dark green canopy; pavements and the piazzas stay clear
    if (S.x1 > -3950 && S.x0 < -2150 && S.z1 > -10750 && S.z0 < -8650) {
      const GK = [['pine', 20], ['palm_fan_a', 8], ['palm_fan_b', 6], ['palm_date_a', 6], ['ficus', 8], ['orange', 16], ['tree', 14], ['shrub', 12]];
      const gpick = () => { let t = rf() * 104; for (const [v, w] of GK) { if ((t -= w) <= 0) return v; } return 'tree'; };
      const KEEP = [[-3060, -10150, 85], [-2995, -10120, 50], [-2500, -8960, 45]];
      let gn = 0;
      for (let x = Math.max(S.x0, -3950); x < Math.min(S.x1, -2150) && gn < 520 * DEN; x += 8) {
        if (BUD.over()) yield;
        for (let z = Math.max(S.z0, -10750); z < Math.min(S.z1, -8650); z += 8) {
          if (rf() > 0.3 * Math.min(1, DEN + 0.3)) continue;
          const px = x + RF(-3.6, 3.6), pz = z + RF(-3.6, 3.6);
          if (!inBounds(px, pz) || !raisedMask(px, pz) || road(px, pz) || inB(px, pz) || paving(px, pz) || groundY(px, pz) < 1.0) continue;
          if (KEEP.some(k => hyp2(px - k[0], pz - k[1]) < k[2])) continue;
          if (nearRoad(px, pz, 4.2)) continue;
          if (placeTree(px, pz, gpick(), 1.0)) gn++;
        }
      }
      const rs = rng(S.seed3 + 8765), gardenRand = (a, b) => a + rs() * (b - a);
      const canopyShade = C('#d1ddc9');
      yield* scaleaGardens(S, nearRoad, gardenRand, BUD, (x, z, kind, size) => {
        if (!inBounds(x, z) || paving(x, z) || nearRoad(x, z, 6) || nearWall(x, z, 2) ||
            nearFence(x, z, 1.1) || nearJunction(x, z, 9) || hushed(x, z) ||
            treePts.some(q => hyp2(q[0] - x, q[1] - z) < 3.6)) return false;
        if (!placeTree(x, z, kind, size, canopyShade, false, gardenRand)) return false;
        gn++;
        return true;
      });
      st.gardenTrees = gn;
    }
    stats.flavour = st;
  }

  // ---------- 12f. street life of the country towns (Villabate photos): a produce stall on the pavement in front of each greengrocer (own rng, so nothing above moves)
  {
    const rt = rng(S.seed3 + 4141), CRATE = ['#d9701f', '#e6d9b0', '#7aa23a', '#c0392b'];
    let n = 0;
    for (const it of osm) {
      if (it.k !== 'shop' || it.shop !== 'greengrocer') continue;
      const zn = ZONES[zoneOf(it.x, it.z)]; if (!zn || !zn.town) continue;
      const r1 = rt(), r2 = rt(); if (r1 < 0.25) continue;
      const w = nearWall(it.x, it.z, 7); if (!w) continue;
      const x = w.px + w.nx * 1.35, z = w.pz + w.nz * 1.35;
      if (inB(x, z) || (asphalt(x, z) && !raisedMask(x, z) && !paving(x, z)) || occHit(x, z, 1.1) || wallWithin(x, z, 0.6)) continue;
      put('stall_table', x, gy(x, z), z, Math.atan2(w.nx, w.nz), 1); occAdd(x, z, 1.1); n++;
      if (r2 < 0.6) put('umbrella', x, gy(x, z), z, r2 * 6, 0.8, C(CRATE[Math.floor(r2 * 4) % 4]));
    }
    stats.town_stalls = n;
  }

  // ---------- 13. street trees along the streets of the towns and the countryside around Palermo (the old avenues have theirs in 12 b; the centre and its belts keep what they have)
  // The planting follows the street class and how built-up the place is (builtUp): planes, ficus and carob along the roads of a town, a mix of pines, olive and carob in the open country, stone
  // pines both sides of the fast roads. Every draw comes from a hash of the spot, so a tile built again plants the same trees; at most 160 a tile (the phone), thinned evenly over its roads.
  // Never: within 8 m of a junction, on a crossing, in front of a door (a wall within 1.7 m), on a slope or beside the sea, on the asphalt, nearer than 6 m to another tree.
  {
    const STREET_TREE = { primary: [11, 0.75], secondary: [11, 0.75], tertiary: [11, 0.7], unclassified: [12, 0.5], residential: [12, 0.5], living_street: [14, 0.3], service: [18, 0.12] };   // [spacing in m, chance of a tree at a spot]
    const MIX_MAIN = [['plane', 36], ['ficus', 22], ['carob', 16], ['stone', 8], ['holm', 6], ['canary', 6], ['wash', 6]];
    const MIX_TOWN = [['ficus', 24], ['carob', 22], ['citrus', 22], ['plane', 14], ['olive', 8], ['wash', 5], ['canary', 5]];
    const MIX_EDGE = [['plane', 14], ['carob', 22], ['stone', 16], ['aleppo', 14], ['olive', 14], ['ficus', 10], ['holm', 10]];
    const MIX_OPEN = [['stone', 24], ['aleppo', 24], ['olive', 22], ['carob', 16], ['holm', 14]];
    const MIX_FAST = [['stone', 70], ['aleppo', 12], ['holm', 8], ['carob', 10]];
    // Roads with their own street-tree rule (a row on both pavements, every `step` m): Piazza Tommaso Natale, a long boulevard whose Mapillary photos (458725125424588, 506959483665100, 501492171028351, 667936104014720) show a continuous row of medium broadleaf trees about every 8 m on both pavements.
    const ROWS = [{ re: /^Piazza Tommaso Natale$/, step: 8, chance: 0.97, mix: [['holm', 36], ['carob', 30], ['plane', 22], ['citrus', 12]] }];
    const TREE_CAP = Math.round(200 * DEN), near2 = (list, x, z, r) => { for (const q of list) if (hyp2(q[0] - x, q[1] - z) < r) return true; return false; }, tspot = (x, z, k) => hash3(x * 0.37 + k, z * 0.53, k * 3.1);
    const spOf = (code, x, z) => { const [model, hex] = SP[code]; return { m: model === 'palm_date' ? 'palm_date_b' : model === 'palm_fan' ? (tspot(x, z, 1) < 0.5 ? 'palm_fan_a' : 'palm_fan_b') : model, t: tintOf(hex) }; };
    const eligible = [];
    let want = 0;   // the trees the whole tile would plant: to thin evenly when that is more than the cap
    for (const r of S.roads) {
      const cl = STREET_TREE[r.k]; if (!cl || r.br || r.tn || r.j === 'roundabout' || r.p.length < 4) continue;
      if (BUD.over()) yield;
      const p = pairs(r.p); let L = 0; for (let i = 0; i < p.length - 1; i++) L += hyp2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
      if (L < 16) continue;
      const mid = p[p.length >> 1];
      if (oldCity(mid[0], mid[1], r.n) && !(/Calatafimi/.test(r.n || '') && hyp2(mid[0], mid[1]) > 3000)) continue;   // (Corso Calatafimi's far end, past Altarello, is zone calat but has no avenue planting: its trees are planted here)
      const fast = (r.ms || 0) >= 60 || viale(r, mid[0], mid[1]), bu = fast ? 0 : builtUp(mid[0], mid[1]);
      if (!fast && bu < 0.05 && r.k === 'service') continue;
      const f = fast ? 0.7 : bu > 0.5 ? 1 : bu > 0.2 ? 0.7 : 0.35;
      eligible.push({ r, p, f, fast, bu, cl }); want += 2 * L / cl[0] * cl[1] * f;
    }
    eligible.sort((a, b) => /Calatafimi/.test(b.r.n || '') - /Calatafimi/.test(a.r.n || ''));   // (stable: Corso Calatafimi's planting first, so the cap of a busy tile does not take it)
    const scale = want > TREE_CAP ? TREE_CAP / want : 1;
    let tn = 0;
    for (const { r, p, f, fast, bu, cl } of eligible) {
      if (tn >= TREE_CAP) break;
      if (BUD.over()) yield;
      const bareMess = /Messina Marine/.test(r.n || '');
      const tight = /Calatafimi/.test(r.n || '');   // Corso Calatafimi's outer end (Mapillary 507838967058093, 1088719198322707): the houses stand at the kerb and the planes stand in the 1 m of pavement, crowns over the parking lane
      const row = ROWS.find(q => q.re.test(r.n || ''));
      const mix = row ? row.mix : fast ? MIX_FAST : bu > 0.5 ? (r.k === 'residential' || r.k === 'unclassified' || r.k === 'living_street' || r.k === 'service' ? MIX_TOWN : MIX_MAIN) : bu > 0.2 ? MIX_EDGE : MIX_OPEN;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = cl[0] * (0.3 + 0.7 * tspot(a[0], a[1], 7)); s < L; s += row ? row.step : tight ? 8 : cl[0]) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (!inBounds(cx, cz) || nearJunction(cx, cz, 8) || near2(zebras, cx, cz, 5)) continue;
          if ((fast && cz < RS_BARE_Z && /Regione Siciliana/.test(r.n || '')) || (bareMess && cx > 5900)) continue;   // (bare verges: the Viale nord-ovest, and the reed stretch of Via Messina Marine, Mapillary 757332014982753 to 160681389408519)
          for (const sg of [1, -1]) {
            if (tspot(cx, cz, sg + 11) > (row ? row.chance : tight ? 0.95 : cl[1] * f * scale)) continue;
            const nx = -tz * sg, nz = tx * sg, e = march(cx, cz, nx, nz, 12, road); if (e < 1 || e > 11) continue;
            const off = fast ? 3.5 : tight ? 0.9 : 1.7, x = cx + nx * (e + off), z = cz + nz * (e + off);
            if (!inBounds(x, z) || road(x, z) || inB(x, z) || wallWithin(x, z, tight ? 0.6 : 1.7) || (!hushed(x, z) && treeCleared(x, z)) || nearJunction(x, z, 8) || near2(zebras, x, z, 4) || near2(treePts, x, z, 6) || lampNear(x, z, 2.5) || nearFence(x, z, 1.3) || nearBridge(x, z)) continue;
            const y = groundY(x, z); if (y < 1.0 || Math.abs(y - groundY(cx, cz)) > 1.5 || fall(x, z) > 0.3) continue;
            const sp = spOf(pickBy(mix, tspot(x, z, 5)), x, z);
            if (placeTree(x, z, sp.m, 1.05 + 0.25 * tspot(x, z, 9), sp.t)) tn++;
          }
        }
      }
    }
    stats.trees_street2 = tn;
    // Via Messina Marine east of x 5900: the verges are walls of tall reed (Arundo), thickest on the sea side (Mapillary 757332014982753, 461218134939582, 480027223082106, 160681389408519: canes
    // 2 to 4 m over a steel or yellow guard rail, no trees). 2D cane sprites in stands with gaps, set back behind the rail on both sides. Not verified: the real density (read by eye).
    let rn = 0;
    for (const { r, p } of eligible) {
      if (!/Messina Marine/.test(r.n || '')) continue;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = 0.4; s < L; s += 1.0 + 1.8 * tspot(a[0] + tx * s, a[1] + tz * s, 31)) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (cx < 5900 || !inBounds(cx, cz) || nearJunction(cx, cz, 9)) continue;
          for (const sg of [1, -1]) {
            const nx = -tz * sg, nz = tx * sg, sea = nx - nz > 0;
            // A hash of floating coordinates scatters single holes. Group
            // stems along the shoreline, leaving longer gaps on the land side.
            const patch = Math.floor((cx + cz) / 15);
            const stand = hash3(patch, sea ? 1 : 0, 43);
            if (stand > (sea ? .86 : .59)) continue;
            const e = march(cx, cz, nx, nz, 12, road);
            if (e < 1 || e > 11) continue;
            const kind = sprPick(SPR_CANE, tspot(cx, cz, sg + 53));
            const scale = .68 + .28 * tspot(cx, cz, sg + 47) + .17 * stand;
            // Even when facing along the road the entire billboard must
            // clear the shoulder. No extra clipping in the render loop.
            const radius = SPRITES[kind][2] * scale * .5;
            const o = e + radius + 1.2 + 1.35 * tspot(cx, cz, sg + 51);
            const x = cx + nx * o, z = cz + nz * o;
            if (!inBounds(x, z) || road(x, z) || inB(x, z) || nearBridge(x, z) || wallWithin(x,z,radius)) continue;
            // The old cane card already has straw and seed heads.
            spr(kind, x, z, scale, tspot(x,z,1), tspot(x,z,2), tspot(x,z,4)); rn++;
          }
        }
      }
    }
    stats.reeds_messina = rn;
  }

  // ---------- 13 b. dry scrub on chosen verges. Lungomare Cristoforo Colombo at Addaura (Mapillary 297905041967318, 176371734390290, 516722976174867, 287900746321589; Esri aerial): the road runs under the cliff with
  // dry scrub, lentisk and cane clumps on both verges, not bare sand. Bushes ('macchia', some 'shrub') in clumps 1.5 to 8 m off the asphalt, every 3 m with a hash chance, off houses, walls, junctions and the shore.
  {
    const VERGE_SCRUB = [{ re: /Cristoforo Colombo/, box: [-1010, -8140, -640, -7980], step: 1.5, chance: 0.95, off: [0.8, 7] }];
    const GREENS_V = ['#8a8452', '#9a9158', '#7d7a45', '#a39a62', '#6f7a40'].map(h => C(h));
    let vn = 0;
    for (const r of S.roads) {
      const V = VERGE_SCRUB.find(q => q.re.test(r.n || '')); if (!V || r.br || r.tn || r.p.length < 4) continue;
      if (BUD.over()) yield;
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 2) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = 1; s < L; s += V.step) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (cx < V.box[0] || cx > V.box[2] || cz < V.box[1] || cz > V.box[3] || !inBounds(cx, cz) || nearJunction(cx, cz, 6)) continue;
          for (const sg of [1, -1]) {
            const h1 = hash3(cx * 0.43 + sg, cz * 0.67, 2.1), h2 = hash3(cx * 0.91, cz * 0.37 + sg, 3.3), h3 = hash3(cx * 0.29, cz * 0.77, sg + 4.4);
            if (h1 > V.chance) continue;
            const nx = -tz * sg, nz = tx * sg, e = (r.w || 8) / 2;
            const o = V.off[0] + h2 * (V.off[1] - V.off[0]), x = cx + nx * (e + o), z = cz + nz * (e + o);
            if (!inBounds(x, z) || road(x, z) || inB(x, z) || wallWithin(x, z, 1.2) || shore(x, z) || (!hushed(x, z) && treeCleared(x, z)) || lampNear(x, z, 1.2)) continue;
            const y = groundY(x, z); if (y < 1.0 || fall(x, z) > 0.5) continue;
            const kind = h3 < 0.18 ? 'shrub' : 'macchia';
            if (placeTree(x, z, kind, kind === 'shrub' ? 1.1 + h1 * 0.6 : 1.5 + h2 * 1.5, GREENS_V[(h3 * 5 | 0) % 5])) vn++;
          }
        }
      }
    }
    stats.trees_verge_scrub = vn;
  }

  // ---------- 14. furniture of the roads at the edge of town and in the country (own random stream: nothing above moves)
  // a) poles of the electricity and telephone lines, one row along a road (on one side of it, the same side all the way) with the wires between them, as in the photos of the villages and the
  // lanes of the west and south-east; one merged mesh of wires per tile (res.wires). b) lamps along the roads that have houses but no pavement (the procedural lamps above want a kerb).
  // Never in the old centre or its belts, on the fast roads (the expressways have their lamps and rails), within 5 m of a junction, on a crossing, in front of a door or on the asphalt.
  {
    const POLE_ROADS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service']);   // (half of the service lanes)
    const pspot = (x, z, k) => hash3(x * 0.41 + k, z * 0.29, k * 2.3);
    const near2 = (list, x, z, r) => { for (const q of list) if (hyp2(q[0] - x, q[1] - z) < r) return true; return false; };
    // the tram avenues carry their own overhead lines: no pole row of this beside them (a tram rail within 35 m)
    const trams = [];
    for (const ln of S.tram || []) for (let i = 0; i + 3 < ln.length; i += 2) {
      if (Math.max(ln[i], ln[i + 2]) > S.x0 - 40 && Math.min(ln[i], ln[i + 2]) < S.x1 + 40 && Math.max(ln[i + 1], ln[i + 3]) > S.z0 - 40 && Math.min(ln[i + 1], ln[i + 3]) < S.z1 + 40) trams.push([ln[i], ln[i + 1], ln[i + 2], ln[i + 3]]);
    }
    const nearTram = (x, z) => {
      for (const q of trams) {
        const dx = q[2] - q[0], dz = q[3] - q[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / l2));
        if (hyp2(x - q[0] - dx * t, z - q[1] - dz * t) < 35) return true;
      }
      return false;
    };
    const wm = wireRuns(), wire = wm.span;
    const lampHere = (x, z, r) => {   // a lamp pole of any of the rows so far (the real ones, the kerb rows of 4 and 12 c, these)
      if (lampsReal.some(q => hyp2(q.x - x, q.z - z) < r)) return true;
      const b = buckets.lamp_pole; if (b) for (const e of b.values()) for (let i = 0; i < e.m.length; i += 5) if (hyp2(e.m[i] - x, e.m[i + 2] - z) < r) return true;
      return false;
    };
    let np = 0, nl = 0, nw = 0;
    const POLE_CAP = Math.round(120 * DEN), LAMP_CAP = Math.round(60 * DEN);
    for (const r of S.roads) {
      if (!DRIVE.has(r.k) || r.br || r.tn || r.j === 'roundabout' || r.p.length < 4) continue;
      if (!POLE_ROADS.has(r.k)) continue;
      const p = pairs(r.p); let L = 0; for (let i = 0; i < p.length - 1; i++) L += hyp2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
      if (L < 30) continue;
      const mid = p[p.length >> 1];
      if (oldCity(mid[0], mid[1], r.n)) continue;
      if ((r.ms || 0) >= 60 || /Regione Siciliana/.test(r.n || '') || r.k === 'service' && pspot(p[0][0], p[0][1], 3) > 0.5) continue;
      const bu = builtUp(mid[0], mid[1]);
      if (bu > 0.9 && pspot(p[0][0], p[0][1], 5) > 0.35) continue;   // the dense streets carry their wires on the facades
      const side = pspot(p[0][0], p[0][1], 1) < 0.5 ? 1 : -1;
      if (BUD.over()) yield;
      let prev = null, carry = 12 + 24 * pspot(p[0][0], p[0][1], 2);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = hyp2(dx, dz); if (L2 < 1) continue;
        const tx = dx / L2, tz = dz / L2, nx = -tz * side, nz = tx * side;
        let s = carry;
        for (; s < L2; s += 38 + 8 * pspot(a[0] + s, a[1], 4)) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (!inBounds(cx, cz) || nearJunction(cx, cz, 5) || near2(zebras, cx, cz, 3)) { prev = null; continue; }
          const e = march(cx, cz, nx, nz, 12, road); if (e < 1 || e > 11) { prev = null; continue; }
          const px = cx + nx * (e + 1.0), pz = cz + nz * (e + 1.0);
          if (!inBounds(px, pz) || road(px, pz)) { prev = null; continue; }
          const shift = poleSetback(CW, px, pz, nx, nz);
          if (shift === null) { prev = null; continue; }
          const x = px + nx * shift, z = pz + nz * shift;
          if ((shift && (!inBounds(x, z) || road(x, z))) || inB(x, z) || wallWithin(x, z, 0.9) || occHit(x, z, 0.5) || treeCleared(x, z) || nearFence(x, z, 0.8) || nearBridge(x, z) || propBlocked(x, z, 1.6) || (trams.length && nearTram(x, z))) { prev = null; continue; }
          const y = groundY(x, z); if (y < 0.8 || Math.abs(y - groundY(cx, cz)) > 1.8 || fall(x, z) > 0.4) { prev = null; continue; }
          if (np >= POLE_CAP) break;
          const conc = pspot(px, pz, 6) < 0.45;   // concrete poles in the new quarters, wood elsewhere
          put('utility_pole', x, y, z, Math.atan2(nx, nz), 1, conc ? C('#ffffff') : C('#9a7a58'));
          occAdd(x, z, 0.5); np++;
          if (prev && hyp2(prev[0] - x, prev[2] - z) < 62 && Math.abs(prev[1] - y) < 5) {   // a span: three conductors from the cross arm of the one pole to that of the next
            for (const o of [-0.8, 0, 0.8]) wire(prev[0] + prev[3] * o, prev[1] + 8.95, prev[2] + prev[4] * o, x + nx * o, y + 8.95, z + nz * o, 0.014 * hyp2(prev[0] - x, prev[2] - z));
            nw++;
          }
          prev = [x, y, z, nx, nz];
        }
        carry = Math.max(0, s - L2);
      }
    }
    // 1002880193999847. A low wire beside Via Partanna Mondello.
    // Follow the north verge, shifting along it if a gate takes the spot.
    if (inBounds(-5032,-8648)) {
      const tx=-.807, tz=.591, nx=-tz, nz=tx;
      let last=null;
      for (const s of [6,35,65]) {
        for (const offset of [0,2,-2,4,-4]) {
          const cx=-5000+tx*(s+offset), cz=-8670.8+tz*(s+offset);
          const edge=march(cx,cz,nx,nz,11,road);
          if (edge<3 || edge>9 || nearJunction(cx,cz,5)) continue;
          const px=cx+nx*(edge+.9), pz=cz+nz*(edge+.9);
          const shift=poleSetback(CW,px,pz,nx,nz);
          if (shift===null) continue;
          const x=px+nx*shift, z=pz+nz*shift, y=groundY(x,z);
          if (!inBounds(x,z) || road(x,z) || inB(x,z) || nearFence(x,z,.6) ||
              occHit(x,z,.6) || wallWithin(x,z,.85) || fall(x,z)>.4 || lampHere(x,z,2)) continue;
          put('utility_pole',x,y,z,Math.atan2(nx,nz),1,C('#988469'));
          occAdd(x,z,.5); np++;
          if (last && Math.hypot(x-last[0],z-last[2])<42 && Math.abs(last[1]-y)<5) {
            wire(last[0],last[1]+8.95,last[2],x,y+8.95,z,.54); nw++;
          }
          last=[x,y,z]; break;
        }
      }
    }
    // 1137241550078849. Curved poles over the north row of cars.
    if (inBounds(234,2422)) {
      for (const x of [234,269,304]) {
        const cz=2423-(x-201.8)*.04336, edge=march(x,cz,0,-1,13,road);
        const z=cz-edge-.72;
        if (edge<3 || edge>12 || lampHere(x,z,20) || road(x,z) || inB(x,z) ||
            wallWithin(x,z,.85) || occHit(x,z,.5) || nearFence(x,z,.6) || nearJunction(x,z,6)) continue;
        put('lamp_pole',x,gy(x,z),z,-Math.PI/2); occAdd(x,z,.5); nl++;
      }
    }
    // b) lamps on the roads with houses but no pavement
    {
      for (const r of S.roads) {
        if (nl >= LAMP_CAP) break;
        if (!(r.k === 'primary' || r.k === 'secondary' || r.k === 'tertiary' || r.k === 'unclassified' || r.k === 'residential') || r.br || r.tn || r.j === 'roundabout' || r.p.length < 4) continue;
        if ((r.ms || 0) >= 60 || /Regione Siciliana/.test(r.n || '')) continue;
        const p = pairs(r.p), mid = p[p.length >> 1];
        if (oldCity(mid[0], mid[1], r.n)) continue;
        const bu = builtUp(mid[0], mid[1]); if (bu < 0.25) continue;
        if (BUD.over()) yield;
        const side = pspot(p[0][0], p[0][1], 9) < 0.5 ? 1 : -1;
        for (let i = 0; i < p.length - 1; i++) {
          const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = hyp2(dx, dz); if (L2 < 8) continue;
          const tx = dx / L2, tz = dz / L2, nx = -tz * side, nz = tx * side;
          for (let s = 6 + 14 * pspot(a[0], a[1], 10); s < L2 - 3; s += 40 + 12 * pspot(a[0] + s, a[1], 11)) {
            const cx = a[0] + tx * s, cz = a[1] + tz * s;
            if (!inBounds(cx, cz) || pspot(cx, cz, 12) > 0.5 + 0.5 * bu) continue;
            const e = march(cx, cz, nx, nz, 12, road); if (e < 1 || e > 11) continue;
            const x = cx + nx * (e + 0.7), z = cz + nz * (e + 0.7);
            if (!inBounds(x, z) || road(x, z) || raisedMask(x, z) || inB(x, z) || wallWithin(x, z, 0.8) || nearJunction(x, z, 6) || near2(zebras, x, z, 3) || lampHere(x, z, 30) || treeCleared(x, z) || nearFence(x, z, 0.8) || nearBridge(x, z)) continue;
            const y = groundY(x, z); if (y < 0.8 || Math.abs(y - groundY(cx, cz)) > 1.8 || fall(x, z) > 0.4) continue;
            put('lamp_pole', x, y, z, Math.atan2(nx, nz) + Math.PI / 2); occAdd(x, z, 0.5); nl++;
          }
        }
      }
    }
    // c) street lamps hung on a wire across the street from facade to facade, as in the blocks of flats of the 1960s and 70s quarters (zs22, Via Guadagna): on a built-up
    // street outside the walled town with houses of three floors or more on both sides, at most 26 m apart, one span every 26 to 38 m on about half of such streets.
    // The wire and the lamp go into the same wire mesh (no new draw call). At night they light like the other street lamps: their bulbs ride on the wire mesh (res.wireLamps:
    // x, ground y, z, height of the lens above the ground), which src/environment/daynight.js reads into its halos and pools of light.
    let nc = 0; const wireLamps = [];
    {
      const bAt = S.idx.bAt, CAT_CAP = Math.round(50 * DEN);
      const facade = (cx, cz, nx, nz) => {   // the first building wall from the centre line along (nx, nz), within 16 m: [distance, building]
        for (let d = 1.5; d <= 16; d += 0.5) { const o = bAt(cx + nx * d, cz + nz * d); if (o) return [d, o]; }
        return null;
      };
      for (const r of S.roads) {
        if (nc >= CAT_CAP) break;
        if (!(r.k === 'residential' || r.k === 'tertiary' || r.k === 'secondary' || r.k === 'unclassified' || r.k === 'living_street') || r.br || r.tn || r.j === 'roundabout' || r.p.length < 4) continue;
        if ((r.ms || 0) >= 60 || /Regione Siciliana/.test(r.n || '') || isFastRoad(r)) continue;
        const p = pairs(r.p), mid = p[p.length >> 1];
        const guadagna = r.n === 'Via Guadagna' && mid[1] > 1410 && mid[1] < 1525;
        if (!guadagna && (hyp2(mid[0], mid[1]) < 1100 || pspot(p[0][0], p[0][1], 21) > 0.5 || builtUp(mid[0], mid[1]) < 0.6)) continue;   // (not in the walled town: its lamps are on brackets on the walls)
        if (BUD.over()) yield;
        for (let i = 0; i < p.length - 1 && nc < CAT_CAP; i++) {
          const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = hyp2(dx, dz); if (L2 < 10) continue;
          const tx = dx / L2, tz = dz / L2, nx = -tz, nz = tx;
          for (let s = 8 + 12 * pspot(a[0], a[1], 22); s < L2 - 6; s += 26 + 12 * pspot(a[0] + s, a[1], 23)) {
            const cx = a[0] + tx * s, cz = a[1] + tz * s;
            if (!inBounds(cx, cz) || nearJunction(cx, cz, 10) || !road(cx, cz)) continue;
            const fl = facade(cx, cz, nx, nz), fr = facade(cx, cz, -nx, -nz);
            if (!fl || !fr || fl[0] + fr[0] > 26 || fl[1].h < 9 || fr[1].h < 9) continue;
            const lx = cx + nx * (fl[0] - 0.35), lz = cz + nz * (fl[0] - 0.35), rx = cx - nx * (fr[0] - 0.35), rz = cz - nz * (fr[0] - 0.35);
            const y = Math.max(groundY(lx, lz), groundY(rx, rz), groundY(cx, cz)) + Math.min(7.4, Math.min(fl[1].h, fr[1].h) - 1.5), span = fl[0] + fr[0], sag = 0.012 * span + 0.15;
            // Continue from the attachment offsets to the first samples inside
            // each facade. Symmetric extensions preserve the existing lamp anchor.
            wire(lx + nx*.35, y, lz + nz*.35, rx - nx*.35, y, rz - nz*.35, sag);
            const mx = (lx + rx) / 2, mz = (lz + rz) / 2, my = y - sag;
            wm.pendant(mx, my, mz);
            const gm = groundY(mx, mz); wireLamps.push(mx, gm, mz, my - 0.66 - gm);
            nc++; nw++;
          }
        }
      }
    }
    if (nw) { res.wires = wm.geometry(); if (wireLamps.length) res.wireLamps = new Float32Array(wireLamps); }
    stats.poles_rural = np; stats.wire_spans = nw; stats.lamps_rural = nl; stats.catenary = nc;
  }

  // A rubbish bag reserves pavement, but doesn't light a street. After the
  // furniture pass, fill dark stretches using only actual light sources.
  // No new ground obstacles or changes to the seeded street furniture.
  if (DEN > 0 && own.length) {
    const bins = new Map(), spacing = 19;
    const remember = (x,z) => {
      const key = Math.floor(x/spacing)*65536 + Math.floor(z/spacing);
      let cell = bins.get(key);
      if (!cell) bins.set(key,cell=[]);
      cell.push(x,z);
    };
    const lit = (x,z) => {
      const k = Math.floor(x/spacing)*65536 + Math.floor(z/spacing);
      for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) {
        const cell = bins.get(k+a*65536+b);
        if (!cell) continue;
        for (let i=0;i<cell.length;i+=2)
          if ((cell[i]-x)**2+(cell[i+1]-z)**2<spacing**2) return true;
      }
      return false;
    };
    for (const q of lampsReal) remember(q.x,q.z);
    for (const kind of ['lamp_wall','lamp_pole','candelabra']) {
      const rows = buckets[kind];
      if (rows) for (const {m} of rows.values())
        for (let i=0;i<m.length;i+=5) remember(m[i],m[i+2]);
    }
    const wire = res.wireLamps;
    if (wire) for (let i=0;i<wire.length;i+=4) remember(wire[i],wire[i+2]);

    // Broad avenues have no facade within reach. Follow the actual paved
    // edge across short map segments, carrying residual spacing over bends.
    // Reserve only existing, walkable kerbs. All candidates are settled
    // here at tile build time. The renderer reuses the double-arm batch.
    let poles=0;
    const maxPoles=Math.min(36,Math.round(DEN*32));
    for (const r of S.roads) {
      if (poles>=maxPoles) break;
      if (r.br || r.tn || r.j==='roundabout' || isFastRoad(r) ||
          !(r.k==='primary'||r.k==='secondary'||r.k==='tertiary')) continue;
      if (BUD.over()) yield;
      const p=r.p;
      let carry=hash3(p[0],p[1],73)*28;
      for (let i=2;i<p.length && poles<maxPoles;i+=2) {
        const dx=p[i]-p[i-2], dz=p[i+1]-p[i-1], L=hyp2(dx,dz);
        if (L<.01) continue;
        const tx=dx/L,tz=dz/L;
        for (;carry<L && poles<maxPoles;carry+=30) {
          // Where a tree or parking bay occupies the first point, try
          // the same kerb a few metres along. Keep the original spacing
          // for subsequent candidates and stay on this road segment.
          let found=false;
          for (let trial=0;trial<5 && !found;trial++) {
            const offsetAlong=carry+(trial%2?1:-1)*Math.ceil(trial/2)*3;
            if (offsetAlong<0 || offsetAlong>=L) continue;
            const cx=p[i-2]+tx*offsetAlong,cz=p[i-1]+tz*offsetAlong;
            if (!inBounds(cx,cz) || !road(cx,cz) || lit(cx,cz) || nearJunction(cx,cz,6)) continue;
            const first=r.o===-1?-1:1;
            for (let j=0;j<2 && !found;j++) {
              const side=j?-first:first;
              const nx=-tz*side,nz=tx*side;
              const edge=march(cx,cz,nx,nz,14,road);
              if (edge<1.5 || edge>13) continue;
              for (let offset=.6;offset<=1.9;offset+=.4) {
                const x=cx+nx*(edge+offset),z=cz+nz*(edge+offset);
                if (!inBounds(x,z) || lit(x,z) || road(x,z) || !raisedMask(x,z)) continue;
                if (inB(x,z) || occHit(x,z,.55) || wallWithin(x,z,.85) || onRails?.(x,z,1.7) ||
                    onCrossing?.(x,z) || nearFence(x,z,.7) || nearBridge(x,z) || fall(x,z)>.35 ||
                    propBlocked(x,z,1.6) || Math.abs(groundY(x,z)-groundY(cx,cz))>1.5) continue;
                if (!put('lamp_pole',x,gy(x,z),z,Math.atan2(nx,nz)+Math.PI/2)) continue;
                occAdd(x,z,.5);
                remember(x,z);
                poles++; found=true;
                break;
              }
            }
          }
        }
        carry-=L;
      }
    }
    stats.lamp_poles_fill=poles;

    const cap = Math.min(52, Math.round(48*DEN));
    let added=0;
    for (let i=0;i<own.length && added<cap;i++) {
      if (BUD.over()) yield;
      const b = S.bdata[i], ring = own[i].outer;
      if (b.yb || b.am==='place_of_worship' || b.k==='church' ||
          (b.r!=null && b.g!=null ? b.r-b.g : b.h||6)<5.5) continue;
      for (let q=0;q<ring.length && added<cap;q++) {
        const a=ring[q], end=ring[(q+1)%ring.length], dx=end[0]-a[0], dz=end[1]-a[1];
        const L=hyp2(dx,dz);
        if (L<6) continue;
        const count=Math.ceil(L/30);
        for (let j=0;j<count && added<cap;j++) {
          const t=(j+.5)/count, x=a[0]+dx*t, z=a[1]+dz*t;
          if (!inBounds(x,z) || lit(x,z)) continue;
          let nx=dz/L, nz=-dx/L;
          if (inB(x+nx*.45,z+nz*.45)) { nx=-nx; nz=-nz; }
          const ox=x+nx*1.9, oz=z+nz*1.9;
          if (inB(x+nx*.45,z+nz*.45) || inB(ox,oz)) continue;
          if (!asphalt(ox,oz) && !raisedMask(ox,oz) && !paving(ox,oz)) continue;
          const road=nearRoad(ox,oz,10);
          if (!road || road.road.br || road.road.tn || propBlocked(x,z,1.6,false)) continue;
          if (!put('lamp_wall',x,groundY(ox,oz)+(raisedMask(ox,oz)?CURB:0),z,Math.atan2(nx,nz))) continue;
          remember(x,z);
          added++;
        }
      }
    }
    stats.wall_lanterns_fill=added;
  }

  // ---------- industrial yards and marina berths (src/props/yard-props.js): last, so they keep clear of everything placed above
  res.yd = yield* yardSet({ S, bl, own, inB, nearWall, asphalt, nearRoad, occHit, occAdd, gy, inBounds, fall }, BUD.over);
  if (res.yd) { stats.yard_props = res.yd.nYard; stats.boats = res.yd.nBoats; }
  res.cem = yield* cemSet({ S, inB, asphalt, nearWall, occHit, fall }, BUD.over);   // the cemetery fill (src/props/cemetery-props.js), null away from the four big cemeteries
  if (res.cem) stats.cemetery_tris = res.cem.n;

  return res;
}

// ------------------------------------------------------------------ instances -> meshes
// (the small rubbish trimmed on 6 Dec 2026: a cell is culled by its nearest edge, so beyond these every piece is a speck of a pixel or two) How far (m) each model is drawn; the cell meshes are culled by distance in the scene's onBeforeRender
const FAR = { cassaro_high: 85, cassaro_menu: 140, bag_pile3: 180, mega0: 420, mega1: 420, mega2: 420, mega_burnt0: 420, mega_burnt1: 420, bag_pile0: 160, bag_pile1: 160, bag_pile2: 160, bin_over: 380, cardboard: 120, dump_mattress: 180, dump_fridge: 180, dump_chair: 180, dump_sofa: 180, dump_wreck: 180, litter0: 60, litter1: 60, litter_cafe: 60, mwaste0: 100, mwaste1: 100, mcrates: 200, cafe_table: 280, cafe_table_b: 280, cafe_chair: 280, cafe_chair_b: 280, planter0: 200, planter1: 200, planter2: 200, pot0: 160, pot1: 160, pot2: 200, pot3: 200, scooter: 300, bin_small: 250, bags: 250, bollard: 280, hydrant: 200, phone: 250, postbox: 200, cabinet: 200, bench: 300, lamp_wall: 320, awning: 300, stall_table: 320, umbrella: 340,
  signal: 350, signal_arm: 380, busstop: 300, bin_big: 380, panda: 130, punto: 130, smart: 130, van: 130, ape: 500, apetaxi: 500, lamp_pole: 650, utility_pole: 500, candelabra: 450, monument: 600, monument_s: 600, shelter: 350, fountain: 600,
  shrub: 350, macchia: 450, ficus: 1300, holm_b: 1100, jacaranda: 1000, tree: 1000, holm: 1100, orange: 800, pine: 1100, pine_b: 1100, plane: 1100, plane_b: 1100, plane_bare: 1100, plane_bare_b: 1100, aleppo: 1100, cypress: 1300, cypress_b: 1300, palm_fan_a: 1300, palm_fan_b: 1500, palm_fan_c: 1100, palm_date_a: 1100, palm_date_b: 1200,
  beach_umbrella: 420, sunbed: 220, kiosk: 450, hedge: 260 };
SPECS.bollard_rw = { kind: 'bend', c: [[0, 0, 0.13]], thr: 2.4, drag: .08, tilt: 1.5, H: 0.9 }; METAL.bollard_rw = 'metal-pole'; FAR.bollard_rw = 280; SHADOW_D.bollard_rw = 60;
for (let v = 0; v < 11; v++) {   // the Foro Italico paletti: the same as any bollard (thr, tilt, sound), a little shorter
  SPECS['paletto' + v] = { kind: 'bend', c: [[0, 0, 0.16]], thr: 2.4, drag: .08, tilt: 1.5, H: 0.9 }; METAL['paletto' + v] = 'metal-pole'; FAR['paletto' + v] = 280; SHADOW_D['paletto' + v] = 60;
}
// distance (m, from the camera to a cell's culling sphere) beyond which the trees and bushes of a cell are drawn in their far versions: in practice the cell you are in and the ones you touch keep the full ones
const WHITE_IC = new THREE.Color(1, 1, 1);
let ZEBRA_MAT = null, PANEL_MAT = null;
const zebraMat = () => ZEBRA_MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
const panelMat = () => {
  if (PANEL_MAT) return PANEL_MAT;
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8; const g = cv.getContext('2d');
  g.fillStyle = '#26272b'; g.fillRect(3, 0, 2, 8); g.fillRect(0, 3, 8, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.NearestFilter;
  return PANEL_MAT = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, roughness: 0.8 });
};

// One profile for every device (docs/PERF.md): prop density, draw distance factor and the per-frame build budget (ms).
const PDEN = 0.8, PFAR = 0.85, PBUD = 3;
const PBUD_HURRY = 12;   // the build budget while the start transition is up (world.hurry): nobody sees the frame, and the trees round the start must stand before it lifts
const NEAR_PROPS = 150;  // m: a full tile this close to the focus holds the start transition (and any cover out of the title) until its props are built (src/city/world.js visiblePending)


let lodT = 0;

function markVehicle(mesh) {
  if (mesh.count > 1) mesh.intersectsFrustum = intersectsPropCell;
  mesh.userData.viewVehicle = true;
  mesh.userData.viewMaterial = mesh.material;
}

function markTree(mesh) {
  if (mesh.count > 1) mesh.intersectsFrustum = intersectsPropCell;
  mesh.material = mesh.geometry.userData.solidTree ? MATS.solidTree : MATS.tree;
  mesh.userData.viewTree = true;
  mesh.userData.viewMaterial = mesh.material;
}

// Keep the inspection tools and streamed cells on the same geometry.
export function prepareProp(name) {
  const M = MODELS[name];
  if (!M.indexed) {
    M.indexed = true;
    for (const g of [M.geo, M.lo, M.lo2]) if (g && !g.index) {
      weldModel(g);
      compactFurniture(M, g);
    }
    if (M.streetLevels && !M.parked) for (const g of new Set(M.streetLevels)) {
      if (g !== M.geo) compactFurniture(M, weldModel(g));
    }
    if (M.parked) compactParked(M.geo);
  }
  if (M.parked && !M.streetLevels) {
    M.streetLevels = budgets.map((target,tier) => name==='scooter' && tier>=3
      ? compactParked(weldModel(parkedScooter(scooterLevel(tier).clone()))) : distanceMesh(M.geo,target));
    shareParkedCorners(M.streetLevels);
  }
  return M;
}

// Turns the generated buckets into InstancedMeshes (one per model and 250 m cell) under `parent`.
function* instantiate(res, parent, BUD) {
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const meshes = [], meshOf = {}, geos = []; let tris = 0, total = 0;
  for (const [name, cells] of Object.entries(res.buckets)) {
    // Share exactly matching corners once per model, across every instance
    // and cell. Do this before creating the first mesh, never after upload.
    const M = prepareProp(name);
    const per = (M.geo.index || M.geo.attributes.position).count / 3;
    for (const [ckey, e] of cells.entries()) {
      const n = e.m.length / 5;
      if (name === 'billboard') yield* MATS.poster.userData.need(BUD);   // (painted while the tile was planned; again only if that was long ago)
      if(name==='spr'){
        const mesh=scrubBatch(e);
        meshes.push(mesh);geos.push(mesh.geometry);parent.add(mesh);
        tris+=per*n;total+=n;
        if(BUD.over())yield;
        continue;
      }
      const im = new THREE.InstancedMesh(M.geo, M.finish || MATS[M.mat], n); im.name = 'prop_' + name; im.matrixAutoUpdate = false;   // [perf pass] a cell never moves (its instances do, through the instance matrices); a frozen matrix is not composed and multiplied every frame
      for (let i = 0; i < n; i++) {
        q4.setFromAxisAngle(up, e.m[i * 5 + 3]);
        if (TREE_LIKE.has(name)) { const k = e.m[i * 5 + 4], px = e.m[i * 5], pz = e.m[i * 5 + 2]; s3.set(k * (0.86 + 0.28 * hash3(px, pz, 1.7)), k * (0.82 + 0.36 * hash3(px, pz, 5.9)), k * (0.86 + 0.28 * hash3(px, pz, 3.3))); }   // no two trees of one species are one shape: wider or narrower, taller or squatter
        else s3.setScalar(e.m[i * 5 + 4]);
        m4.compose(p3.set(e.m[i * 5], e.m[i * 5 + 1], e.m[i * 5 + 2]), q4, s3); im.setMatrixAt(i, m4);
        // [perf pass] every pooled mesh gets an instance colour (white when untinted): the shared materials otherwise flip between
        // 'with / without instanceColor' from one mesh to the next and three re-derives the program parameters (a few MB of garbage per frame).
        im.setColorAt(i, M.tint ? (TREE_LIKE.has(name) ? col.setRGB(e.c[i * 3] * (0.93 + 0.14 * hash3(e.m[i * 5], e.m[i * 5 + 2], 8.8)), e.c[i * 3 + 1] * (0.95 + 0.1 * hash3(e.m[i * 5], e.m[i * 5 + 2], 2.2)), e.c[i * 3 + 2] * (0.9 + 0.2 * hash3(e.m[i * 5], e.m[i * 5 + 2], 6.1))) : col.setRGB(e.c[i * 3], e.c[i * 3 + 1], e.c[i * 3 + 2])) : WHITE_IC);   // (trees also differ a little in hue from one to the next)
      }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = name !== 'bags'; im.receiveShadow = true;
      im.userData.kind = name; /* [day/night] src/environment/daynight.js finds the lamps by kind */ im.userData.maxd = (FAR[name] ?? 450) * PFAR; if (SHADOW_D[name]) im.userData.shadowd = SHADOW_D[name];
      if (name === 'billboard') {
        MATS.poster.userData.use(im);
        // its two lamps light at night like the lamps on wires (src/environment/daynight.js reads userData.lampPts: x, ground y, z, height of the lens)
        const lp = [];
        for (let i = 0; i < n; i++) { const r = e.m[i * 5 + 3], c = Math.cos(r), s = Math.sin(r); for (const lx of BB_LAMPS) lp.push(e.m[i * 5] + lx * c + 0.94 * s, e.m[i * 5 + 1], e.m[i * 5 + 2] - lx * s + 0.94 * c, BB_LAMP_Y); }
        im.userData.lampPts = new Float32Array(lp);
      }
      // Wind uses the original world translation. Fading levels with their
      // own material stay separate until they have finished blending.
      if (M.mat === 'tree') markTree(im);
      else if (M.mat === 'veh') {
        markVehicle(im);
        if (M.parked) {
          // One physics slot per vehicle. The view builds draw lists per
          // level, so no distance-switched copies of entire street blocks.
          im.userData.streetNear = M.geo;
          im.userData.streetSpan = vehicleSpan(M.geo);
          if (PLOD !== 'none' && PLOD !== 'nocars' && vehicleLOD) im.userData.streetLevels = M.streetLevels;
        }
      }
      else {
        markFurniture(im, !M.streetLevels && per < 30, M.mat === 'sig');
        if (M.streetLevels && vehicleLOD && PLOD !== 'none') {
          im.userData.streetNear = M.geo;
          im.userData.streetSpan = vehicleSpan(M.geo);
          im.userData.streetLevels = M.streetLevels;
        }
      }
      meshes.push(im); meshOf[name + '|' + ckey] = im; parent.add(im); tris += per * n; total += n;
      if (M.lo && !M.parked && !(PLOD === 'none' && M.mat !== 'tree') && !(PLOD === 'nocars' && M.mat === 'veh')) {   // level of detail: the far version shares the instances (matrices, colours, culling sphere: a felled tree falls in both) and takes over beyond LOD_D
        const lo = new THREE.InstancedMesh(M.lo, im.material, n); lo.name = im.name + '_lo'; lo.matrixAutoUpdate = false;
        lo.instanceMatrix = im.instanceMatrix; lo.instanceColor = im.instanceColor; lo.boundingSphere = im.boundingSphere;
        lo.castShadow = im.castShadow; lo.receiveShadow = true; lo.userData.kind = name; lo.userData.maxd = im.userData.maxd; lo.userData.mind = M.d1 || LOD_D; if (M.d1) lo.userData.l1 = 'mind'; if (M.mat !== 'tree') lo.userData.dith = true; lo.userData.far0 = true; lo.userData.a = 1; lo.userData.sib = (im.userData.sib ||= [im]); lo.userData.sib.push(lo); if (im.userData.shadowd) lo.userData.shadowd = im.userData.shadowd;
        im.userData.maxd = Math.min(im.userData.maxd, M.d1 || LOD_D); if (M.d1) im.userData.l1 = 'maxd'; if (M.mat !== 'tree') im.userData.dith = true; im.userData.far0 = false; im.userData.a = 1;
        if (M.mat === 'tree') markTree(lo);
        else if (M.mat === 'veh') markVehicle(lo);
        else markFurniture(lo, true, M.mat === 'sig');
        meshes.push(lo); parent.add(lo);
        if (M.lo2) {   // the very far version: same instances again, from LOD_D2 out
          const lo2 = new THREE.InstancedMesh(M.lo2, im.material, n); lo2.name = im.name + '_lo2'; lo2.matrixAutoUpdate = false;
          lo2.instanceMatrix = im.instanceMatrix; lo2.instanceColor = im.instanceColor; lo2.boundingSphere = im.boundingSphere;
          lo2.castShadow = false; lo2.receiveShadow = true; lo2.userData.kind = name; lo2.userData.maxd = lo.userData.maxd; lo2.userData.mind = M.d2 || LOD_D2; lo2.userData.l2 = 'mind'; if (M.mat !== 'tree') lo2.userData.dith = true; lo2.userData.far0 = true; lo2.userData.a = 1; lo2.userData.sib = im.userData.sib; im.userData.sib.push(lo2); if (im.userData.shadowd) lo2.userData.shadowd = im.userData.shadowd;
          if (lo.userData.maxd > (M.d2 || LOD_D2)) { lo.userData.maxd = M.d2 || LOD_D2; lo.userData.l2 = 'maxd'; }
          if (M.mat === 'tree') markTree(lo2);
          else if (M.mat === 'veh') markVehicle(lo2);
          else markFurniture(lo2, true, M.mat === 'sig');
          meshes.push(lo2); parent.add(lo2);
        }
      }
    }
    if (BUD.over()) yield;
  }
  for (const g of res.decals) {
    const m = new THREE.Mesh(g, zebraMat()); m.name = 'road_zebras'; m.matrixAutoUpdate = false; m.receiveShadow = true; parent.add(m); geos.push(g); tris += g.attributes.position.count / 3;
  }
  if (res.wires) {   // the wires between the poles of the tile: one mesh, culled by distance like the cells
    const w = new THREE.Mesh(res.wires, MATS.dbl); w.name = 'prop_wires'; w.matrixAutoUpdate = false; w.castShadow = false; w.receiveShadow = false;
    res.wires.computeBoundingSphere(); w.boundingSphere = res.wires.boundingSphere; w.userData.kind = 'wires'; w.userData.maxd = 450 * PFAR;
    if (res.wireLamps) w.userData.lampPts = res.wireLamps;   // the lamps hung on wires: src/environment/daynight.js lights them
    parent.add(w); meshes.push(w); geos.push(res.wires); tris += res.wires.index.count / 3;
  }
  if (res.smk) {   // the supermarkets' fronts and signs (generate, 2b): one mesh, culled by distance like the cells; its shop doors are lamps for src/environment/daynight.js
    yield* signsAgain(BUD);
    const m = new THREE.Mesh(res.smk.geo, signMat()); signLoan.use(res.smk.geo); m.name = 'prop_supermarkets'; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true;
    res.smk.geo.computeBoundingSphere(); m.boundingSphere = res.smk.geo.boundingSphere; m.userData.kind = 'supermarkets'; m.userData.maxd = 700 * PFAR; m.userData.lampPts = res.smk.lamps; m.userData.fronts = res.smk.fronts;   // (fronts: x, y, z, nx, nz, chain of each store, for tools)
    parent.add(m); meshes.push(m); geos.push(res.smk.geo); tris += res.smk.geo.index.count / 3;
  }
  if (res.cem) { const c = cemMesh(res.cem, parent, MATS.std); meshes.push(c.mesh); geos.push(c.geo); tris += c.tris; }   // the tombs: one mesh, culled by distance
  if (res.fu) { const f = fuelMeshes(res.fu, parent, NIGHT.win); meshes.push(...f.meshes); geos.push(...f.geos); tris += f.tris; }
  if (res.yd) { const y = yardMeshes(res.yd, parent, MATS.std); meshes.push(...y.meshes); geos.push(...y.geos); tris += y.tris; }   // the yard (one mesh) and the boats (instanced), culled by distance like the cells
  if (res.rails) {
    const a = new THREE.Mesh(res.rails.posts, MATS.dbl); a.matrixAutoUpdate = false; a.castShadow = true; a.receiveShadow = true; parent.add(a);
    const b = new THREE.Mesh(res.rails.panels, panelMat()); b.matrixAutoUpdate = false; b.castShadow = true; b.receiveShadow = true; parent.add(b);
    geos.push(res.rails.posts, res.rails.panels); tris += (res.rails.posts.attributes.position.count + res.rails.panels.attributes.position.count) / 3;
  }
  return { meshes, meshOf, geos, tris, total };
}

// ------------------------------------------------------------------ the module
const MARKET_OR_POOR = /Ballar|Vucciria|Caracciolo|Chiappara|Maccheronai|Garraffello|Cassari|Argenteria|Capo\b|Carini|Beati Paoli|Albergheria|Casa Professa|Divisi|Lattarini|Biscottari|Bandiera|Alloro|Cala\b|Sant'Agostino|Schioppettieri|Ponticello|Sant'Anna|Collegio di Maria|Marina/;

// ctx: { scene, raisedMask, CURB }. Props now exist per tile only: call api.attachWorld(world) once the streamer exists; every tile that
// reaches full detail gets its props (parked cars, bins, rubbish, scooters, trees, lamps, benches, kiosks, stalls ...), built in slices of a few
// ms per frame and disposed when the tile drops. The collidePlayer API (cars yeeted, rubbish bursting, trees felled) works on all of them.
// The first street tile can finish just as the loading screen opens.
// Compile its common instanced variants against the real vertex layouts.
// Compilation alone doesn't upload textures. Upload one ready atlas per
// covered frame without waiting for the network or painting any posters.
export function warmStreetProps(prepareOne, renderer) {
  for (const name of ['billboard', 'ficus', 'palm_fan_a', 'bench', 'awning', 'spr', 'signal']) {
    const model = MODELS[name];
    if(name==='spr'){
      const sample=scrubBatch({m:[0,0,0,0,1],c:[1,1,1]});
      try { prepareOne(sample); } finally { sample.geometry.dispose(); }
      continue;
    }
    const mesh = new THREE.InstancedMesh(model.geo, model.finish || MATS[model.mat], 1);
    if (model.mat === 'tree') markTree(mesh);
    mesh.setColorAt(0, name === 'billboard' ? posterCol(0) : WHITE_IC);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    try { prepareOne(mesh); } finally { mesh.dispose(); }
  }
  const pending = [MATS.sprite.map, MATS.tree.map].filter(Boolean);
  return () => {
    if (!pending.length) return;
    const map = pending.at(-1);
    if (!map.image?.width || renderer.getContext().isContextLost()) return;
    pending.pop();
    renderer.initTexture(map);
  };
}

export function buildProps(ctx) {
  const { scene, raisedMask, CURB } = ctx;
  const T = 500;
  let W = null;
  const cull = [];
  let extra = [], nextExtra = [];
  const jobs = new Map();       // tile key -> job
  const pendingParking = new Set();
  const tileIdx = new Map();    // tile (i * 4096 + j) -> building index of a built tile
  const tkey = (i, j) => i * 4096 + j;
  const inBAny = (x, z) => { const t = tileIdx.get(tkey(Math.floor(x / T), Math.floor(z / T))); return t ? t.inB(x, z) : false; };
  const gy = (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0);
  const phys = makePhysics({ inB: inBAny, gy, scene });
  const lamps = createSignalLamps();   // the lit lens of every signal head in the scene
  const tstats = { tiles: 0, built: 0, instances: 0, tris: 0, ms: 0, msMax: 0, lamps: 0, stepMax: 0, cpu: 0, queued: () => [...jobs.values()].filter(j => j.phase < 3).length };

  // ---------- tile source
  const sandRings = d => { const a = (d.areas || []).filter(q => q.k === 'sand').map(q => q.p); return a.length ? a : ((d.streets && d.streets.sand) || []).map(p => p[0]); };
  function tileSource(job) {
    const t = job.t, d = t.data, x0 = t.i * T, z0 = t.j * T, x1 = x0 + T, z1 = z0 + T;
    const nb = [], nroads = [], nearbyBays = [], nearbySigns = [], tram = (d.tram && d.tram.r ? d.tram.r.map(q => q.p) : []);
    // the data of the tiles round it: the copy its full detail was built from (src/city/world.js neighbourGround), in the order the tiles are made in. Without one (a tile the world did not build that way), whatever
    // of them happens to hold its data now, as before
    const round = job.nb ? job.nb.filter((o, q) => o && q !== 4).map(data => ({ data })) : W ? [...W.tiles.values()].filter(o => o !== t && o.data && Math.abs(o.i - t.i) <= 1 && Math.abs(o.j - t.j) <= 1) : [];
    const waiting = [];
    collectStops(waiting, d.props?.items, x0, z0, T);
    for (const o of round) {
      collectStops(waiting, o.data.props?.items, x0, z0, T);
      if (o.data.signage?.bays) nearbyBays.push(...o.data.signage.bays);
      if (SIGNAGE_VERTICAL) for (const sign of o.data.signage?.signs || []) {
        if (sign.x > x0 - 8 && sign.x < x1 + 8 && sign.z > z0 - 8 && sign.z < z1 + 8) nearbySigns.push(sign);
      }
      for (const b of o.data.buildings) {   // neighbours' houses that reach over the border keep cars out of them
        const p = b.p; let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9;
        for (let i = 0; i < p.length; i += 2) { if (p[i] < a0) a0 = p[i]; if (p[i] > a1) a1 = p[i]; if (p[i + 1] < c0) c0 = p[i + 1]; if (p[i + 1] > c1) c1 = p[i + 1]; }
        if (a1 > x0 - 6 && a0 < x1 + 6 && c1 > z0 - 6 && c0 < z1 + 6) nb.push(b);
      }
      if (o.data.tram && o.data.tram.r) for (const q of o.data.tram.r) tram.push(q.p);   // tracks over the border keep cars off the tile's edge too
      for (const r of o.data.roads) if (r.n && MARKET_OR_POOR.test(r.n)) nroads.push(r);   // their street names still make this tile's edge scruffy
    }
    const k = t.i * 7919 + t.j * 104729, den = PDEN, blds = d.buildings.concat(nb);
    const st = d.streets || {};
    const props = d.props || { items: [], areas: [], counts: {} };
    const P = d.signage?.crossings?.length ? { ...props, items: props.items.concat(d.signage.crossings) } : props;
    return {
      ctx, tk: t.k, tram, P, waiting, paintMasks: t.paintMasks, seed: 1868 + k, seed2: 7011 + k, seed3: 4242 + k, cell: 250,
      signage: d.signage, nearbyBays, nearbySigns, parkingSurfaceAt: W?.parkingSurfaceAt,
      x0, z0, x1, z1, aoi: [x0, z0, x1, z1], inBounds: (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1,
      idx: makeIndex(blds, pairs, inPoly), bdata: blds, ownCount: d.buildings.length,   // (bdata[i] is the building of idx.bl[i]: its name and heights)
      sideZebras: t.sideZebras || [],   // the zebras at the mouths of side streets (src/roads/streets.js sideZebrasIter, made with the tile's paint)
      asphaltN: round.map(o => o.data.streets && o.data.streets.asphalt).filter(Boolean),   // the neighbours' asphalt: a road just over the tile border is not in the tile's own layer
      roads: d.roads, hotRoads: d.roads.concat(nroads), curbs: st.curbs || [], asphalt: st.asphalt || [], paving: st.paving || [], raised: (st.raised || []).concat(st.median || []), green: (st.green || []).concat(st.verge || []),
      sand: sandRings(d), coast: W?.manifest?.land, isLand: W?.manifest && W.isLand,
      fences: null, fenceIn: d.fences || [], fenceCtx: d, woods: t.woodTrees || null, areas: d.areas || [], yards: t.yards || null, den, carCap: Math.round(420 * den), treeCap: Math.round(420 * den), megaCap: 10,
    };
  }

  // ---------- job steps
  // On WebKit a rounded clock can sit on the deadline for a millisecond.
  // Yield then for distant jobs. Keep the full slice for nearby scenery.
  const BUD = { t: 0, distant: false, over: () => {
    const now = performance.now();
    return now > BUD.t || (BUD.distant && now === BUD.t);
  } };
  // A tile's props join the scene inside a render (pump, called by the scene's onBeforeRender) and are drawn by it, so a program they are the first to need would stop that frame until it is linked.
  // Ask for the programs first, the fading ones too, and let the tile wait outside the scene until they are there (src/render/programs-ready.js). The other tiles go on meanwhile.
  function* linkPrograms(meshes, bud) {
    if (!hooks.prepOne) return;
    for (const im of meshes) {
      const u = im.userData;
      hooks.prepOne(im);
      if (!NOFADE && !(u.sib && !u.dith)) prepareBuildingFade(im, hooks.prepOne);
      if (bud.over()) yield;
    }
  }
  const linking = job => job.linkEnd !== undefined && !!hooks.programsReady && performance.now() < job.linkEnd && !hooks.programsReady();
  function stepJob(job) {   // true when finished
    if (job.phase === 0) {
      job.S = tileSource(job); job.nb = null; job.gen = generate(job.S, BUD); job.phase = 1;
      if (BUD.over()) return false;
    }
    if (job.phase === 1) {
      const r = job.gen.next(); if (!r.done) return false;
      job.res = r.value; job.gen = instantiate(job.res, job.group, BUD); job.phase = 2;
      if (BUD.over()) return false;
    }
    if (job.phase === 2) {
      const r = job.gen.next(); if (!r.done) return false;
      job.inst = r.value; job.gen = linkPrograms(job.inst.meshes, BUD); job.phase = 2.5;
      if (BUD.over()) return false;
    }
    if (job.phase === 2.5) {
      if (job.gen && !job.gen.next().done) return false;
      job.gen = null; job.linkEnd ??= performance.now() + (W?.hurry ? 60000 : 8000);
      if (linking(job)) return false;
      const inst = job.inst, res = job.res;
      job.colls = res.colls; job.gen = null;
      tileIdx.set(tkey(job.t.i, job.t.j), { inB: job.S.idx.inB });
      phys.add(res.colls, inst.meshOf);
      for (const g of res.sigs) {
        if (!g.coll) continue;
        const im = inst.meshOf[g.coll.model + '|' + g.coll.key];
        if (!im) continue;
        lamps.add(im, g.coll.i, g.site, g.g, g.coll);
        (job.signalMeshes ??= new Set()).add(im);
      }
      lamps.update();
      job.cellStart = cull.length;
      for (const im of inst.meshes) {
        im.visible = false;
        const row = cellLevel(im), u = im.userData;
        // Each mesh has a visibility bit. Only one tree row needs to
        // calculate the camera distance and update all its siblings.
        if (u.sib && !u.dith && im !== u.sib[0]) continue;
        extra.push(cull.length);
        cull.push(row);
      }
      job.cellCount = cull.length - job.cellStart;
      scene.add(job.group);
      job.lamps = inst.meshes.some(im => im.userData.kind === 'lamp_pole' || im.userData.kind === 'lamp_wall' || im.userData.kind === 'candelabra' || im.userData.lampPts);
      tstats.built++; tstats.instances += inst.total; tstats.tris += inst.tris; tstats.lamps += job.lamps ? 1 : 0;
      job.ms = performance.now() - job.t0; tstats.ms += job.ms; tstats.cpu += job.cpu || 0; if (job.ms > tstats.msMax) tstats.msMax = job.ms;
      job.stats = res.stats; job.S = null; job.res = null; job.phase = 3;
      W?.treesReady?.(job.t);   // the blobs of the far level of the tile's trees (src/props/treefar.js) fade out now
      if (job.lamps) lampsChanged();
      return true;
    }
    return true;
  }
  const cp = new THREE.Vector3();
  let lastPump = -1, frameStart = Infinity;
  function beginFrame() { frameStart = performance.now(); }
  function pump(now) {
    if (now - lastPump < 2) return;
    lastPump = now;
    const budget = W?.hurry && W.hurry !== 2 ? PBUD_HURRY : PBUD;
    // Leave time for visibility, shadows and rendering after simulation and
    // city streaming. Even on a long frame, distant jobs get at least 1 ms.
    const distantEnd = Math.max(now + 1, frameStart + 6);
    const fullEnd = now + budget;
    for (;;) {
      let best = null, bd = 1e18;
      for (const j of jobs.values()) if (j.phase < 3 && !linking(j)) { const dx = j.cx - cp.x, dz = j.cz - cp.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } }
      if (!best) return;
      const dx = Math.max(0, Math.abs(best.cx - cp.x) - T / 2);
      const dz = Math.max(0, Math.abs(best.cz - cp.z) - T / 2);
      BUD.distant = !W?.hurry && dx * dx + dz * dz >= NEAR_PROPS * NEAR_PROPS;
      BUD.t = BUD.distant ? Math.min(fullEnd, distantEnd) : fullEnd;
      if (BUD.distant && BUD.over()) return;
      if (!best.t0) best.t0 = now;
      let fin = true; const s0 = performance.now();
      try { fin = stepJob(best); } catch (e) { best.phase = 3; best.gen = null; console.error('props: tile ' + best.k + ' failed', e); }   // one bad tile must not stop every frame after it: the tile goes without the rest of its props
      const s1 = performance.now();
      best.cpu = (best.cpu || 0) + (s1 - s0); if (s1 - s0 > tstats.stepMax) tstats.stepMax = s1 - s0;
      if (best.phase === 3) pendingParking.delete(tkey(best.t.i,best.t.j));
      if (!fin || BUD.over()) return;
    }
  }
  // daynight lights lamps from the instanced meshes it finds; tell it when tiles bring or take lamps
  let lampTimer = 0;
  function lampsChanged() { clearTimeout(lampTimer); lampTimer = setTimeout(() => { try { dispatchEvent(new Event('pd-lamps-changed')); } catch (e) { /* no events */ } }, 300); }

  function startTile(t) {
    if (jobs.has(t.k) || !t.data) return;
    const group = new THREE.Group(); group.name = 'props_' + t.i + '_' + t.j; group.matrixAutoUpdate = false;   // at the origin for good: frozen, so the children are not forced to recompute their world matrices every frame
    pendingParking.add(tkey(t.i,t.j));
    jobs.set(t.k, { t, k: t.k, nb: t.nb, phase: 0, group, cx: (t.i + 0.5) * T, cz: (t.j + 0.5) * T, t0: 0, lamps: false });
    tstats.tiles++;
  }
  function dropTile(t) {
    const job = jobs.get(t.k); if (!job) return;
    jobs.delete(t.k);
    pendingParking.delete(tkey(t.i,t.j));
    if (job.gen && job.gen.return) job.gen.return();
    if (job.phase === 3) {
      phys.remove(job.colls); tileIdx.delete(tkey(t.i, t.j));
      dropCells(job, jobs, cull, extra);
      if (job.signalMeshes) lamps.drop(job.signalMeshes);
    }
    scene.remove(job.group);
    job.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    if (job.inst) for (const g of job.inst.geos) g.dispose();
    if (job.lamps) lampsChanged();
  }
  function attachWorld(world) {
    W = world;
    world.parkingPendingAt = (x,z) => pendingParking.size > 0 && pendingParking.has(tkey(Math.floor(x/T),Math.floor(z/T)));
    world.propsPending = (x, z) => {
      let n = 0;
      for (const j of jobs.values()) if (j.phase < 3) { const x0 = j.t.i * T, z0 = j.t.j * T, dx = Math.max(x0 - x, 0, x - x0 - T), dz = Math.max(z0 - z, 0, z - z0 - T); if (dx * dx + dz * dz < NEAR_PROPS * NEAR_PROPS) n++; }
      return n;
    };
    world.onTile((kind, t) => { if (kind === 'full') startTile(t); else dropTile(t); });
  }

  // Distance culling per cell mesh, decided before each render (shadow pass included); also where the tile jobs get their slice of time.
  let lodFrame = 0;
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, sc, camera, ...rest) {
    if (camera.userData.cockpitMirror) { prev.call(this, r, sc, camera, ...rest); return; }
    camera.getWorldPosition(cp);
    if (!api.held) pump(performance.now());
    const tnow = performance.now(), dtl = Math.min(0.1, (tnow - lodT) / 1000); lodT = tnow;
    const noFade = NOFADE;
    // [perf pass] sqrt instead of Math.hypot: hypot boxed a heap number per cell mesh per frame
    // A mesh that is not in the middle of a fade is looked at one frame in four (its turn by its place in the list): its distance barely moves in a frame, and a fade that starts three
    // frames late is the same fade. One in the middle of a fade (the dither's ramp, a tree level's alpha, a level held for its sibling) is stepped every frame, so no ramp stutters.
    const turn = lodFrame++ & 3;
    // Merge this quarter with newly added and fading cells in original
    // order. Tree levels inspect each other's state, so order matters.
    let regular = turn, at = 0;
    nextExtra.length = 0;
    while (regular < cull.length || at < extra.length) {
      const i = at < extra.length && extra[at] < regular ? extra[at] : regular;
      if (i === regular) regular += 4;
      if (at < extra.length && i === extra[at]) at++;
      const row = cull[i], b = row.mesh.boundingSphere;
      const dx = b.center.x - cp.x, dy = b.center.y - cp.y, dz = b.center.z - cp.z;
      let d = Math.sqrt(dx * dx + dy * dy + dz * dz) - b.radius;
      // Scale only the outer streaming fade here. The view selects individual levels.
      if (vehicleLOD && row.mesh.userData.viewVehicle && camera.isPerspectiveCamera)
        d *= 1.73 / camera.projectionMatrix.elements[5];
      const data = row.mesh.userData;
      if (data.streetLevels) {
        // Shadow, mirror and fade passes retain a single source mesh.
        // Never undersample its most prominent vehicle.
        const mesh = row.mesh, tier = streetCellTier(mesh, camera);
        mesh.geometry = data.streetLevels[data.cellTier = tier];
      }
      if (d >= row.lo && d < row.hi) continue;
      if (updateLevel(row, d, dtl, noFade)) nextExtra.push(i);
    }
    const previous = extra; extra = nextExtra; nextExtra = previous;
    phys.flush(cp); lamps.update();
    prev.call(this, r, sc, camera, ...rest);
  };
  if (location.search.includes('debug')) window.__fadeFreeze = FREEZE;
  // held: this draw is behind a cover and its programs have been waited for (src/main.js), so no tile may ask for new ones in the middle of it; it had its turn just before
  const api = { held: false, beginFrame, pump: cam => { cam.getWorldPosition(cp); pump(performance.now()); }, collidePlayer: phys.collidePlayer, stepLoose: phys.stepLoose, sweep: phys.sweep, clearVehicles: phys.clearVehicles, fixedWithin: phys.fixedWithin, solidWithin: phys.solidWithin, collideFoot: phys.collideFoot, debugFootNear: phys.debugFootNear, occlude: phys.occlude, stats: phys.stats, tileStats: tstats, attachWorld, throwPiece: phys.throwPiece, lump: phys.lump };   // throwPiece, lump: loose pieces for src/streetlife/markets.js
  Object.assign(api,phys.slaps);
  api.grid = phys.grid;
  api.avoidCafe = phys.cafe.avoidCafe;
  api.registerStreetImpact = phys.cafe.registerStreetImpact;
  api.applyStreetImpact = phys.cafe.applyStreetImpact;
  api.registerSigns = phys.registerSigns;
  api.watchParking = phys.watchParking;
  if (location.search.includes('debug')) { window.__props = Object.assign(api, { jobs, phys }); window.__signals = { clock: signalClock, lamps, light: signalLight }; }
  return api;
}
