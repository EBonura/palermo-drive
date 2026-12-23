import { createWalkerBorders } from './walker-borders.js';
import { playerSpace } from '../traffic/player-space.js';
import { stepAside, walkerWatched, waitAtCar } from './walker-space.js';
import { yieldGuest } from './guest-space.js';
import { sharedWalkDistance, yieldToTraffic } from './traffic-clearance.js';
import { WALKER_KNOCK, liftWalker, carryWalker, tumbleAngle } from '../core/impact.js';
import { streetNow } from '../online/street-clock.js';
import { walkSpeed, runSpeed, streetId, passengerId, roll, PITCH, streetScanner, launchTicks, sampleWalk, streetRoute, walkPath, parkingExit, refreshWalk, nightRegular, rejoinWalk, onMinorRoad, pavementWalk } from './street-walks.js';
import { walkerGrid } from './walker-grid.js';
import { fitRaceFan } from './race-verge.js';
// Pedestrians: 4-direction billboard sprites walking sidewalks, pedestrian streets and piazze. Owned by the pedestrian work.
// createPedestrians(env) with env = { scene, camera, car, groundY, raisedMask, CURB, walls2d, closestOnSeg, D, traffic, world }.
// Returns { update(dt, camera), draw(camera), collidePlayer(car), stats }.
//
// How it works
// - Art: assets/peds/ draws the characters with a small software rasteriser from a parametric model (assets/peds/model.js): every person is a spec (face, hair, outfit)
//   made by the generator (people.js) from a type of the cast (sprites.js: nonna, vendor, tourist, metalhead...). Cells are 24 x 54 design units, 3 directions x 6 poses.
//   Two 16-bit atlases (assets/peds/atlas.js): the whole cast at 1 texel per unit (far), built a few cells per frame, and a few slots at 3 texels per unit (near)
//   for the people close enough to the camera for the extra detail to show, built on demand and recycled.
// - Rendering: two InstancedBufferGeometry draws (sprites, blob shadows) fed by the same per-instance buffers.
//   The vertex shader billboards around the vertical axis only; the CPU picks the atlas cell from the angle between
//   the camera and the walking direction and from the walk phase.
// - Walkability: per full-detail world tile (world.onTile), a lazily drawn raster mask (0.5 m cells, 62.5 m blocks around the camera) made
//   from the tile's street polygons, the minor roads and footways, zebra strips and the building footprints. Freed when the tile drops. Cell classes: 0 blocked, 1 sidewalk/paving/piazza,
//   2 minor carriageway or grass (allowed, disliked), 3 zebra crossing.
// - Crowd: hand-stamped hot spots in the centro (markets, Maqueda, Cassaro, piazze) and, everywhere else, a profile per district (districts.js
//   zoneAt): beachgoers at Mondello and the lido, shoppers on Via Liberta, locals and kids at the ZEN and CEP, joggers and dog walkers in the
//   Favorita, a handful of pilgrims on Monte Pellegrino. People spawn and despawn in a disc around the camera, only on full-detail tiles.
// - Night: after dark (window event 'pd-time' {hour, isNight, dusk}, or env.game.time; daytime when neither exists) a second
//   density map and crowd mix take over: Piazza Sant'Anna and the Vucciria fill with young people standing and chatting in
//   groups (zone 5), Ballaro and the Capo get a smaller evening crowd, vendors go home and tourists thin out. api.night() tells
//   other modules (src/events/missions.js) whether it is night.
// - Clothing by place: WEAR below says how an area kind dresses (swimwear on the sand, summer clothes in the streets, jackets at the Teatro Massimo, rosanero shirts round the Barbera);
//   PROFILES name their kind, and a district, a PLACES circle or the sand next to the sea (beaches, found from the tiles' sand polygons) picks the profile.
// - Beaches: bathers wade, swim and chat in the shallows, sunbathers sit on towels on the sand (section "the beaches"). They share the crowd's sprite draw, and by day only.
import { crowdState } from '../stadium/stadium-crowd.js';
import { WIDTH as MASK_W, HEIGHT as MASK_H, runs as silhouetteRuns } from './walker-mask.js';
import { createCrowd3D } from './crowd3d.js';
import { lookIndex } from './crowd3d-looks.js';
import { createCrowdProps, PAPER_CUP, BEER, BAGS } from './crowd3d-props.js';
import { friendId, circle, friends, chatPause, repace, besidePath, lookIn, ownsUmbrella, staysIn, umbrellaOpen, gesture } from './street-company.js';
import { COMEBACK, FLEW, placeLine } from './shouts.js';
import { talkLine, talkKind } from './street-talk.js';   // what people say when you stop next to them (placeholder lines, the owner reviews them)
import * as THREE from 'three';
import { vittorieId, wings as vittorieWings } from '../landmarks/vittorie-plan.js';
import { peranni } from './peranni-layout.js';
import { foroWalk, foroBank } from '../roads/foro-walk.js';
import { CLOUD_SHADOWS, CLOUD_U, CLOUD_GLSL } from '../environment/clouds.js';   // the clouds' shadows on the crowd
import { sharedDye, makeWardrobe, CLOTH_GLSL } from './crowd-wardrobe.js';
import { zoneAt as districtAt } from '../city/districts.js';
import { fastAt } from '../roads/road-class.js';
import { pitchCentre } from '../stadium/stadium-ground.js';
import { inYard } from '../events/discarica-ground.js';
import { VARIANTS as ALL_VARIANTS, CELL_W as CELL_W0, CELL_H as CELL_H0, GROUND as GROUND0, POSES, CELLS_PER_ENTRY, POSE_SIT, POSE_SIT_SIP, POSE_RIDE, RIDE_TYPES, EXTRA_POSE } from '../../assets/peds/sprites.js';
import { LPC_CELL, LPC_GROUND, LPC_PX, LPC_HIP } from '../../assets/peds/lpc/cast.js';
import { BC, CPM, walkMask } from '../workers/walk-mask.js';
import { run as dispatch, usesWorkers } from '../workers/work-pool.js';
import { createLpcAtlas } from '../../assets/peds/lpc/atlas.js';
import { createPedAtlas } from '../../assets/peds/atlas.js';
import { LK } from '../../assets/peds/model.js';
import { sfx } from '../audio/sfx.js';
import { WX } from '../environment/weather.js';   // rain: people hurry and stop less (the street's day)
import { hooks } from '../core/core.js';
import { assetUrl } from '../core/asset-url.js';
import { streetOdds } from '../city/danger.js';   // the quarter's temper: who slaps back, who runs (the owner, 11 Dec 2026)
const boing = k => sfx('boing', Math.min(1, k));   // (update() has a local called sfx)
const hyp2 = (a, b) => Math.sqrt(a * a + b * b); // [perf pass] Math.hypot boxes a heap number per call; this runs thousands of times per frame

const TAU = Math.PI * 2;
const PX0 = 0.0438;                                       // metres per design unit (an adult is about 37 units = 1.6 m: big head, short body); far cells have one texel per unit, near cells three
const WALK = 0, IDLE = 1, WAIT = 2, DODGE = 3, FLY = 4, LIE = 5, GETUP = 6;
const QUALITY = { cap: 1000, R: 120 };   // the crowd, the same on every device: up to 1000 people within 120 m (see docs/PERF.md, crowd)

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = a - b; if (d >= TAU || d <= -TAU) d %= TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
// which side of a person the camera sees (0 front, 1 back, 2 and 3 the two profiles), from the walking direction against the line to the camera (s along it, c across).
// The side shown holds until the view is well past the diagonal: without it a walker near 45 degrees flicked between front and profile several times a second.
const SIDE_AT = [0, Math.PI, -Math.PI / 2, Math.PI / 2], SIDE_HOLD = Math.PI / 4 + 0.3;
function sideOf(s, c, was) {
  const side = Math.abs(s) >= Math.abs(c) ? (s > 0 ? 0 : 1) : (c > 0 ? 3 : 2);
  // Only a change of side needs the angular hysteresis test.
  if (was < 0 || was === side) return side;
  return Math.abs(angDiff(Math.atan2(c, s), SIDE_AT[was])) < SIDE_HOLD ? was : side;
}

export function createPedestrians(env) {
  const { scene, camera, car, groundY, raisedMask, CURB, walls2d, D, world, props } = env;   // world: the tile streamer (src/city/world.js), always present
  const params = new URLSearchParams(location.search);
  // The people are drawn from layers of the Universal LPC Spritesheet Character Generator plus our own painted details, prebuilt into one atlas by tools/lpc/build.mjs
  // (assets/peds/lpc, credits in assets/peds/lpc/CREDITS.md). ?pedgen draws them with the generated renderer of assets/peds (raster.js, model.js, atlas.js) instead.
  const LPC = !params.has('pedgen');
  const PX = LPC ? LPC_PX : PX0, CELL_W = LPC ? LPC_CELL[0] : CELL_W0, CELL_H = LPC ? LPC_CELL[1] : CELL_H0, GROUND = LPC ? LPC_GROUND : GROUND0;
  const VARIANTS = ALL_VARIANTS;
  const variantsOf = id => { const r = []; for (let i = 0; i < VARIANTS.length; i++) if (VARIANTS[i].id === id) r.push(i); return r; };
  let quality = QUALITY;
  if (params.has('peds')) quality = { cap: Math.max(0, +params.get('peds') | 0), R: quality.R };
  const CAP = 1000;
  // One shared actor batch, also used by passengers, scripted events and
  // swimmers. Keep the billboard path during loading and for comparisons.
  const crowd = !world || params.get('crowd') === '2d' || quality.cap <= 0 ? null : createCrowd3D(scene, 3072);
  const accessories = crowd && createCrowdProps(scene);
  const is3D = () => !!crowd?.ready;
  const extras = new Set();
  const stats = { ms: 0, avgMs: 0, maxMs: 0, count: 0, target: 0, tileMs: 0, tiles: 0, workerBlocks: 0 };
  if (!world) return { update() {}, draw() {}, collidePlayer() {}, collideFoot: () => false, stats, strikeNearest: () => null, strikeAround: () => 0, recruit: () => [], nearestPerson: () => null, fling: () => false, puppet: () => null, spawnScripted: () => -1, spawnCrowd: () => [], removeCrowd() {}, crowdFamilies: () => [], walkTo() {}, face() {}, attachTo() {}, detach() {}, remove() {}, spawnRider: () => -1, spawnDancer: () => -1, dance() {}, setSolids() {}, walkAt: () => 0, info: () => null, setBounce() {}, near: () => 0, onKnock() {}, night: () => ({ night: false, k: 0, hour: null }) };

  // ======================================================================== walkability mask (per world tile)
  // One mask per full-detail world tile (500 m), made from that tile's own street polygons (paving, raised sidewalks, green, sand, water to
  // avoid), its building footprints, the minor roads and footways, and zebra strips laid from the tile's crossing nodes. The tile is
  // indexed when it reaches full detail (world.onTile 'full', one tile per frame) and freed when it drops. The 0.5 m cells are not
  // rasterised up front: 62.5 m blocks are drawn on demand around the camera (so no 1000 x 1000 read-back stalls a frame), and blocks that
  // fall far behind are freed. Cell classes: 0 blocked or no tile, 1 sidewalk/paving/piazza, 2 minor carriageway, grass or sand (allowed,
  // disliked), 3 zebra.
  const WTS = 500, BM = BC / CPM, DZ = 31.25;                 // world tile size, cells per block side, block size in metres, district cell
  const wkey = (i, j) => (i + 512) * 1024 + (j + 512);
  const wts = new Map(), pendingTiles = [];
  const borders = createWalkerBorders((i,j) => wts.get(wkey(i,j)), BM);
  let lwt = null;                                         // last tile looked up (agents cluster, so this hits almost always)
  const wtAt = (x, z) => {
    const w = lwt; if (w !== null && x >= w.x0 && x < w.x1 && z >= w.z0 && z < w.z1) return w;
    const n = wts.get(wkey(Math.floor(x / WTS), Math.floor(z / WTS)));
    if (n === undefined) return null; lwt = n; return n;
  };
  const bbox = flat => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < flat.length; i += 2) { const x = flat[i], z = flat[i + 1]; if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } return [a, b, c, d]; };
  const MINOR = new Set(['residential', 'living_street', 'service', 'unclassified']), WALKWAY = new Set(['pedestrian', 'footway', 'path', 'cycleway', 'pier']);
  const RG = 32, rgk = (i, j) => i * 100003 + j, IG = 24;
  const IDLE_KINDS = new Set(['cafe', 'bench', 'busstop', 'fountain', 'monument', 'shop']);   // shop: window shopping (the street's day)

  // ---- beaches: the sand polygons of the tiles in full detail (streets.sand, 150 m2 or more). One that has water within 9 m of its edge is a beach (coastal, probed one polygon a frame
  // against the coastline of the manifest, world.isLand). The crowd on and beside a beach dresses for it (the 'shore' profile, see distAt), the bathers and sunbathers use them ("the beaches").
  const beachAll = [], beachQ = [], NOBEACH = params.has('nobeach');
  const SEA_Y = -0.2;                                                    // the surface of the sea (SEA_Y of src/environment/sea.js)
  const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; } return c; };
  const ringDist = (r, x, z) => {
    let best = 1e9;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, l2 = dx * dx + dz * dz, u = l2 > 0 ? clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0, d = hyp2(x - ax - dx * u, z - az - dz * u);
      if (d < best) best = d;
    }
    return best;
  };
  const sandDist = (b, x, z, far) => (x < b.a - far || x > b.c + far || z < b.b - far || z > b.d + far) ? 1e9 : inRing(b.ring, x, z) ? 0 : ringDist(b.ring, x, z);   // metres from a beach's sand (0 on it)
  let nearRec = null;
  const nearBeach = (x, z, maxD) => {   // the distance to the nearest coastal beach within maxD (1e9 when none); nearRec is that beach
    let best = 1e9; nearRec = null;
    for (let k = 0; k < beachAll.length; k++) { const b = beachAll[k]; if (b.coastal !== true) continue; const d = sandDist(b, x, z, maxD); if (d < best && d <= maxD) { best = d; nearRec = b; } }
    return best;
  };
  const ringArea = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a) / 2; };
  const seaProbe = b => {   // coastal: water within 9 m of the edge, looking from eight points of the ring in four directions
    const r = b.ring, nPt = r.length / 2, M = world.manifest; b.coastal = false; if (!M) return;
    for (let k = 0; k < 8 && !b.coastal; k++) { const i = (((k * nPt / 8) | 0) % nPt) * 2; for (let a = 0; a < 4; a++) if (!world.isLand(r[i] + Math.cos(a * 1.571) * 9, r[i + 1] + Math.sin(a * 1.571) * 9)) { b.coastal = true; break; } }
    if (b.coastal) b.w.dz.fill(255);   // the districts of the tile's cells are looked up again, now that this one is a beach
  };

  // index a tile's data into a mask holder (nothing is rasterised yet)
  function register(t) {
    const d = t.data, st = d.streets || {}, x0 = t.i * WTS, z0 = t.j * WTS, nb = WTS * CPM / BC;
    const w = { t, x0, z0, x1: x0 + WTS, z1: z0 + WTS, i: t.i, j: t.j, ahead: new Array(nb * nb), blocks: new Array(nb * nb).fill(null), parking: new Array(nb * nb).fill(null), dirty: new Uint8Array(nb * nb), parkingVersion: new Uint32Array(nb * nb), bi: new Array(nb * nb).fill(null), bld: [], idle: new Map(), dz: new Uint8Array((WTS / DZ) * (WTS / DZ)).fill(255) };
    // passes: 0 class-2 fill, 1 class-1 fill, 2 class-3 fill, 3 erase
    const add = (it, bx, own) => {
      it.a = bx[0]; it.b = bx[1]; it.c = bx[2]; it.d = bx[3];
      const i0 = Math.max(0, Math.floor((bx[0] - x0) / BM)), i1 = Math.min(nb - 1, Math.floor((bx[2] - x0) / BM));
      const j0 = Math.max(0, Math.floor((bx[1] - z0) / BM)), j1 = Math.min(nb - 1, Math.floor((bx[3] - z0) / BM));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nb + i; (w.bi[k] || (w.bi[k] = [])).push(it); }
      if (own) w.bld.push(it);
    };
    const poly = (g, rings, own) => add({ g, rings, line: null, w: 0 }, bbox(rings[0]), own);
    const line = (g, p, wd, erase = false) => { const b = bbox(p), m = wd / 2 + 1; add({ g, rings: null, line: p, w: wd, erase }, [b[0] - m, b[1] - m, b[2] + m, b[3] + m], false); };
    for (const p of st.green || []) poly(0, p, false);
    for (const p of st.sand || []) poly(0, p, false);
    for (const p of st.paving || []) poly(1, p, false);
    for (const p of st.raised || []) poly(1, p, false);
    // Raised motorway medians and shoulders look like pavement in
    // the street mesh. Clear them after paving but before explicit
    // footways and crossings, leaving bridges and tunnels alone.
    for (const r of d.roads || []) {
      if (r.k === 'motorway' && !r.tn && !r.br) line(1, r.p, (r.w || 14) + 5, true);
    }
    for (const p of st.water || []) poly(3, p, false);
    for (const p of foroWalk(t.i, t.j, WTS)) poly(1, p, false);
    for (const p of foroBank(t.i, t.j, WTS)) poly(3, p, false);   // nobody strolls over the boulders of the Foro Italico
    if (t.i === -2 && t.j === 0) for (const booth of peranni) poly(3, [booth.ring], false);
    for (const b of d.buildings || []) if (!b.yb) {
      if (b.id === vittorieId) {
        // The street network marks the covered footways as tunnels.
        poly(1, [b.p], false);
        // The Via Napoli footway ends at the facade, short of the street mask.
        line(1, [-19.9,-226.4,-16.9,-216.2,-14.65,-208.5], 3);
        line(1, [-17.3,-231.6,-1.6,-231.6], 3);
        for (const wing of vittorieWings) poly(3, [wing], true);
      } else poly(3, b.holes && b.holes.length ? [b.p, ...b.holes] : [b.p], true);
    }
    const roadSegs = new Map();                           // 32 m grid of carriageway segments for the zebra builder
    for (const r of d.roads || []) {
      if (r.tn) continue;                                 // tunnels
      if (MINOR.has(r.k)) line(0, r.p, Math.min(r.w || 5, 5));
      else if (WALKWAY.has(r.k)) line(1, r.p, Math.max(r.w || 2, 2));
      if (r.k === 'pier' || WALKWAY.has(r.k) || r.k === 'track') continue;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const s = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.w || 6, r];
        for (let ix = Math.floor(Math.min(s[0], s[2]) / RG); ix <= Math.floor(Math.max(s[0], s[2]) / RG); ix++)
          for (let iz = Math.floor(Math.min(s[1], s[3]) / RG); iz <= Math.floor(Math.max(s[1], s[3]) / RG); iz++) { const k = rgk(ix, iz); let a = roadSegs.get(k); if (!a) roadSegs.set(k, a = []); a.push(s); }
      }
    }
    for (const it of (d.props && d.props.items) || []) {
      if (IDLE_KINDS.has(it.k)) { const k = rgk(Math.floor(it.x / IG), Math.floor(it.z / IG)); let a = w.idle.get(k); if (!a) w.idle.set(k, a = []); a.push(it); }
      if (it.k !== 'crossing' || it.cr === 'unmarked' || it.den === 'unmarked') continue;
      let best = null, bd = 6;
      for (let ix = Math.floor((it.x - 6) / RG); ix <= Math.floor((it.x + 6) / RG); ix++) for (let iz = Math.floor((it.z - 6) / RG); iz <= Math.floor((it.z + 6) / RG); iz++) {
        const a = roadSegs.get(rgk(ix, iz)); if (!a) continue;
        for (const s of a) {
          const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz; if (!l2) continue;
          const u = clamp(((it.x - s[0]) * dx + (it.z - s[1]) * dz) / l2, 0, 1), dd = hyp2(it.x - s[0] - dx * u, it.z - s[1] - dz * u);
          if (dd < bd) { bd = dd; best = [s[0] + dx * u, s[1] + dz * u, dx, dz, s[4], s[5]]; }
        }
      }
      if (!best || fastAt(best[5], best[0], best[1])) continue;   // (no zebra across a fast road, src/roads/road-class.js)
      const l = hyp2(best[2], best[3]), tx = best[2] / l, tz = best[3] / l, nx = -tz, nz = tx, hl = Math.max(best[4] / 2 + 2.5, 4), hw = 1.5, cx0 = best[0], cz0 = best[1];
      poly(2, [[cx0 + tx * hw + nx * hl, cz0 + tz * hw + nz * hl, cx0 - tx * hw + nx * hl, cz0 - tz * hw + nz * hl, cx0 - tx * hw - nx * hl, cz0 - tz * hw - nz * hl, cx0 + tx * hw - nx * hl, cz0 + tz * hw - nz * hl]], false);
    }
    w.sand = [];
    if (!NOBEACH) for (const p of st.sand || []) {
      const ring = p[0]; if (!ring || ring.length < 8) continue;
      const ar = ringArea(ring); if (ar < 150) continue;
      const bb = bbox(ring), b = { ring, a: bb[0], b: bb[1], c: bb[2], d: bb[3], area: ar, coastal: null, alive: true, w };
      w.sand.push(b); beachAll.push(b); beachQ.push(b);
    }
    revision++;
    wts.set(wkey(t.i, t.j), w); lwt = null;
    borders.add(w);
    return w;
  }
  function unregister(t) {
    const k = wkey(t.i, t.j), w = wts.get(k), pi = pendingTiles.indexOf(t);
    if (pi >= 0) pendingTiles.splice(pi, 1);
    if (!w) return;
    revision++;
    wts.delete(k); lwt = null;
    borders.remove(w);
    for (const b of w.sand) { b.alive = false; const q = beachAll.indexOf(b); if (q >= 0) beachAll.splice(q, 1); }
    // whoever stands on the tile leaves with it (the despawn loop removes them)
    for (let i = 0; i < N.n; i++) if (X[i] >= w.x0 && X[i] < w.x1 && Z[i] >= w.z0 && Z[i] < w.z1) AGE[i] = -999;
    for (const c of chairs) if (c.x >= w.x0 && c.x < w.x1 && c.z >= w.z0 && c.z < w.z1) c.dead = true;
  }

  // During steady motion predict the narrow strip that will enter the
  // crowd next. Never wait on a job or expose a block before ensureBlocks
  // would have built it. Replaced tiles cannot receive an old result.
  let revision = 0, inFlight = 0, pooled = false;
  function maskJob(w, bx, bz) {
    const nb = WTS * CPM / BC;
    const x0 = w.x0 + bx * BM, z0 = w.z0 + bz * BM, list = w.bi[bz * nb + bx] || [];
    const border = borders.at(w.i * nb + bx, w.j * nb + bz);
    return { x0, z0, list, border };
  }
  function buildBlock(w, bx, bz) {
    const t0 = performance.now(), k = bz * 8 + bx;
    const job = w.ahead[k];
    w.ahead[k] = null;
    const ready = job && job.version === revision && job.mask;
    const mask = ready || walkMask(maskJob(w, bx, bz));
    if (ready) stats.workerBlocks++;
    w.dirty[k] = 1;
    w.blocks[k] = mask;
    stats.tiles++;
    stats.tileMs += performance.now() - t0;
    // Probe with a real block containing paths. Compare all cells before
    // enabling the worker on a browser with different canvas rasterisation.
    if (!probed && mask.some(Boolean) && usesWorkers()) {
      probed = true;
      dispatch('walkMask', maskJob(w,bx,bz)).then(remote => {
        pooled = remote.length === mask.length && remote.every((v,i) => v === mask[i]);
      }, () => {});
    }
  }
  let probed = params.get('walkWorkers') === 'off';
  function lookAhead(x, z, dx, dz, r) {
    if (!pooled || inFlight >= 2 || !usesWorkers()) return;
    const speed = hyp2(dx,dz);
    if (speed < .1) return;
    const lead = Math.min(16, 22 / speed);
    const px = x + dx * lead, pz = z + dz * lead;
    const x0 = Math.floor((x-r)/BM), x1 = Math.floor((x+r)/BM);
    const z0 = Math.floor((z-r)/BM), z1 = Math.floor((z+r)/BM);
    const xe = Math.floor((px+r)/BM), ze = Math.floor((pz+r)/BM);
    const xs = Math.floor((px-r)/BM), zs = Math.floor((pz-r)/BM);
    if (xs >= x0 && xe <= x1 && zs >= z0 && ze <= z1) return;
    for (let j = zs; j <= ze; j++) for (let i = xs; i <= xe; i++) {
      if (i >= x0 && i <= x1 && j >= z0 && j <= z1) continue;
      const w = wts.get(wkey(Math.floor(i/8),Math.floor(j/8))), k = (j&7)*8 + (i&7);
      if (!w || w.blocks[k] || w.ahead[k]?.version === revision) continue;
      const job = w.ahead[k] = { version: revision, mask: null };
      inFlight++;
      dispatch('walkMask', maskJob(w,i&7,j&7)).then(mask => {
        inFlight--;
        job.mask = mask;
      }, () => { inFlight--; pooled = false; });
      return; // at most one post per frame, leaving the pool to the terrain
    }
  }
  // Only ambient walkers avoid parked cars. Keep the underlying street
  // mask for scripted scenes, the public walkAt query and crowd density.
  // Each dirty block is restamped once on demand, never per pedestrian.
  const nearbyCars = [];
  const findParked = props?.watchParking?.((x, z) => {
    // Half an 8 m prop cell plus 3 m for a rotated van and walk margin.
    const xe = Math.floor((x + 7) / BM), ze = Math.floor((z + 7) / BM);
    for (let i = Math.floor((x - 7) / BM); i <= xe; i++) for (let j = Math.floor((z - 7) / BM); j <= ze; j++) {
      const w = wts.get(wkey(Math.floor(i / 8), Math.floor(j / 8)));
      if (w) {
        const k=(j & 7)*8+(i & 7);
        w.dirty[k]=1;
        w.parkingVersion[k]++;
      }
    }
  });
  function stampCars(w, k) {
    const x0 = w.x0 + (k & 7) * BM, z0 = w.z0 + (k >> 3) * BM;
    const n = findParked(x0 + BM/2, z0 + BM/2, BM/2 + 3, nearbyCars, true);
    let m = w.parking[k];
    if (m) m.fill(0);
    for (let i = 0; i < n; i++) {
      const c = nearbyCars[i]; nearbyCars[i] = null;
      const x = c.x - x0, z = c.z - z0;
      if (x < -3 || x > BM + 3 || z < -3 || z > BM + 3) continue;
      // 1,956 bytes per occupied block. Empty blocks need no second mask.
      if (!m) m = w.parking[k] = new Uint32Array(Math.ceil(BC * BC / 32));
      // Test cell centres in car space. Half a cell diagonal covers
      // every point inside a car even when parked across a block seam.
      const sn = Math.sin(c.rot), cs = Math.cos(c.rot);
      const hw = c.sp.W * c.s * .5 + .36, hl = c.sp.L * c.s * .5 + .36;
      const xe = Math.min(BC, Math.ceil((x + 3) * CPM)), ze = Math.min(BC, Math.ceil((z + 3) * CPM));
      for (let iz = Math.max(0, Math.floor((z - 3) * CPM)); iz < ze; iz++) {
        const dz = (iz + .5) / CPM - z;
        for (let ix = Math.max(0, Math.floor((x - 3) * CPM)); ix < xe; ix++) {
          const dx = (ix + .5) / CPM - x;
          if (Math.abs(dx * cs - dz * sn) < hw && Math.abs(dx * sn + dz * cs) < hl) {
            const index = iz * BC + ix;
            m[index >>> 5] |= 1 << (index & 31);
          }
        }
      }
    }
    w.dirty[k] = 0;
  }
  // mask class at a world position; tiles that are not at full detail, and blocks not drawn yet, read as blocked
  const spot = new Float64Array(2);   // where maskIn looks: the busiest callers write it themselves, since two numbers passed for every walker would be two small objects each
  function maskAt(x, z, avoidParked) { spot[0] = x; spot[1] = z; return maskIn(avoidParked); }
  function maskIn(avoidParked) {
    const x = spot[0], z = spot[1];
    if (inYard(x, z)) return 0;   // the fenced yard of the landfill mission (src/events/discarica-ground.js)
    const w = wtAt(x, z); if (w === null) return 0;
    const gx = ((x - w.x0) * CPM) | 0, gz = ((z - w.z0) * CPM) | 0, bx = (gx / BC) | 0, bz = (gz / BC) | 0;
    const k = bz * 8 + bx, base = w.blocks[k];
    if (base === null) return 0;
    const index = (gz - bz * BC) * BC + gx - bx * BC;
    if (avoidParked && base[index] && findParked) {
      if (w.dirty[k]) stampCars(w, k);
      const m = w.parking[k];
      if (m && (m[index >>> 5] & (1 << (index & 31)))) return 0;
    }
    return base[index];
  }
  const cell = (x, z) => maskAt(x, z, false);
  const walkCell = (x, z) => maskAt(x, z, true);
  const pavedCell = (x,z) => { const c=walkCell(x,z); return c===2 ? 0 : c; };
  // draw the blocks within r of (x, z), nearest first, until the time budget is spent (at least one when any is missing)
  const mW = new Array(64).fill(null), mK = new Int32Array(64), mD = new Float32Array(64);
  function ensureBlocks(x, z, r, budgetMs) {
    if (!Number.isFinite(x + z)) return 0;   // (the loops below would never end)
    const t0 = performance.now(), xe = x + r, ze = z + r; let n = 0, built = 0;
    for (let pz = z - r; ; pz += BM) {
      const zz = pz > ze ? ze : pz;
      for (let px = x - r; ; px += BM) {
        const xx = px > xe ? xe : px, w = wtAt(xx, zz);
        if (w !== null && n < 64) {
          const bx = ((xx - w.x0) / BM) | 0, bz = ((zz - w.z0) / BM) | 0, k = bz * 8 + bx;
          if (w.blocks[k] === null) {
            let dup = false; for (let q = 0; q < n; q++) if (mW[q] === w && mK[q] === k) { dup = true; break; }
            if (!dup) { mW[n] = w; mK[n] = k; mD[n] = hyp2(w.x0 + (bx + 0.5) * BM - x, w.z0 + (bz + 0.5) * BM - z); n++; }
          }
        }
        if (px >= xe) break;
      }
      if (pz >= ze) break;
    }
    while (n > 0) {
      let bq = 0; for (let q = 1; q < n; q++) if (mD[q] < mD[bq]) bq = q;
      if (built && performance.now() - t0 > budgetMs) break;
      buildBlock(mW[bq], mK[bq] & 7, mK[bq] >> 3); built++;
      n--; mW[bq] = mW[n]; mK[bq] = mK[n]; mD[bq] = mD[n];
    }
    for (let q = 0; q < 64; q++) mW[q] = null;
    return n;
  }
  // free blocks that are far from the camera (a drive across the city must not keep every block it ever drew)
  function evictBlocks(x, z, r) {
    wts.forEach(w => {
      for (let k = 0; k < w.blocks.length; k++) {
        if (w.blocks[k] === null && !w.ahead[k]) continue;
        if (hyp2(w.x0 + ((k & 7) + 0.5) * BM - x, w.z0 + ((k >> 3) + 0.5) * BM - z) > r) w.ahead[k] = w.blocks[k] = w.parking[k] = null;
      }
    });
  }
  world.onTile((kind, t) => { if (kind === 'full') pendingTiles.push(t); else unregister(t); });
  const idleAt = (x, z) => { const w = wtAt(x, z); return w === null ? undefined : w.idle.get(rgk(Math.floor(x / IG), Math.floor(z / IG))); };
  // ======================================================================== density map (people per m2 of walkable ground)
  const [AX0, AZ0, AX1, AZ1] = D.streets.aoi;               // the baked centro: where the hand-stamped crowd hot spots live
  const DC = 8, DNX = Math.ceil((AX1 - AX0) / DC), DNZ = Math.ceil((AZ1 - AZ0) / DC);
  const BASE = 0.005, dens = new Float32Array(DNX * DNZ).fill(BASE), zone = new Uint8Array(DNX * DNZ), stD = new Uint8Array(DNX * DNZ);   // zones: 0 vicoli, 1 main street, 2 market, 3 tourist, 4 match-day
  const stamp = (x, z, r, v, zn, dn = dens, zo = zone, fl = stD) => {
    const i0 = Math.max(0, Math.floor((x - r - AX0) / DC)), i1 = Math.min(DNX - 1, Math.floor((x + r - AX0) / DC));
    const j0 = Math.max(0, Math.floor((z - r - AZ0) / DC)), j1 = Math.min(DNZ - 1, Math.floor((z + r - AZ0) / DC));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = hyp2(AX0 + (i + 0.5) * DC - x, AZ0 + (j + 0.5) * DC - z); if (d > r) continue;
      const f = 1 - d / r, vv = BASE + (v - BASE) * Math.min(1, f * 1.6), k = j * DNX + i;
      if (vv > dn[k]) { dn[k] = vv; zo[k] = zn; fl[k] = 1; }
    }
  };
  {
    const KX = Math.cos(38.11572 * Math.PI / 180) * 111320, KZ = 110540, pr = (la, lo) => [(lo - 13.36126) * KX, -(la - 38.11572) * KZ];
    const hot = (la, lo, r, v, zn) => { const [x, z] = pr(la, lo); stamp(x, z, r, v, zn); };
    hot(38.115684, 13.36146, 100, 0.05, 1);    // Quattro Canti
    hot(38.1151, 13.3622, 60, 0.05, 3);        // Piazza Pretoria
    hot(38.1199, 13.3573, 85, 0.05, 3);        // Teatro Massimo
    hot(38.1146, 13.3558, 70, 0.04, 3);       // Cattedrale
    hot(38.1092, 13.3655, 60, 0.03, 1);        // Stazione
    stamp(-20, 450, 150, 0.2, 2);              // Ballaro (the stall lines of src/streetlife/markets.js run from Casa Professa to Via Chiappara al Carmine)
    stamp(300, -255, 120, 0.2, 2);             // Vucciria / Garraffello / Caracciolo
    stamp(-440, -215, 150, 0.17, 2);           // Capo: Via Sant'Agostino, Beati Paoli, Porta Carini
    stamp(-450, -930, 120, 0.06, 4);           // Politeama / Via Liberta: match-day crowds in pink
    const MAIN = /Maqueda|Vittorio Emanuele|Via Roma/i, MARKET = /Ballar|Albergheria|Bandiera|Sant'Agostino|Beati Paoli|Maccheronai|Chiavettieri|Garraffello|Materassai|Tavola Tonda|Caracciolo|Lattarini|Chiappara|Casa Professa|Cassari|Argenteria|Coltellieri|Cappuccinelle|Porta Carini/i;
    const FANS = /Ruggero Settimo|Mariano Stabile|Principe di Belmonte|Magliocco|Michele Amari|Liberta|Libert/i;
    for (const r of D.roads || []) {
      let v = 0, zn = 0, rad = 14;
      if (r.n && FANS.test(r.n)) { v = r.k === 'pedestrian' ? 0.05 : 0.03; zn = 4; rad = 20; }
      else if (r.n && MAIN.test(r.n)) { v = r.k === 'pedestrian' ? 0.05 : 0.025; zn = 1; rad = 22; }
      else if (r.n && MARKET.test(r.n)) { v = 0.17; zn = 2; rad = 18; }
      else if (r.k === 'pedestrian') { v = 0.02; zn = 1; rad = 12; }
      if (!v) continue;
      const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = hyp2(dx, dz), n = Math.max(1, Math.ceil(l / 8));
        for (let s = 0; s <= n; s++) stamp(p[i] + dx * s / n, p[i + 1] + dz * s / n, rad, v, zn);
      }
    }
  }
  // after dark: quieter streets, an empty market, and the movida (zone 5) around Piazza Sant'Anna and the Vucciria
  const densN = new Float32Array(dens.length), zoneN = zone.slice(), stN = stD.slice();
  {
    const SCN = [0.55, 0.6, 0.3, 0.45, 0.4, 1], KX = Math.cos(38.11572 * Math.PI / 180) * 111320, KZ = 110540, pr = (la, lo) => [(lo - 13.36126) * KX, -(la - 38.11572) * KZ];
    for (let k = 0; k < dens.length; k++) densN[k] = Math.max(0.0025, dens[k] * SCN[zone[k]]);
    const hotN = (la, lo, r, v, zn) => { const [x, z] = pr(la, lo); stamp(x, z, r, v, zn, densN, zoneN, stN); };
    hotN(38.1149181, 13.3651434, 80, 0.07, 5);      // side streets around Piazza Sant'Anna (Kalsa)
    hotN(38.1149181, 13.3651434, 36, 0.24, 5);      // Piazza Sant'Anna: packed
    hotN(38.1179401, 13.3649292, 55, 0.14, 5);      // Piazza Garraffello (Vucciria)
    hotN(38.1176395, 13.363446, 40, 0.18, 5);       // Taverna Azzurra, Discesa Maccheronai
    hotN(38.1113556, 13.3615778, 95, 0.10, 2);      // Ballaro: busy with the evening crowd
    hotN(38.1186189, 13.3540701, 80, 0.06, 2);      // Capo
  }
  let nightCrowd = false;                                 // which map and mix are live (see setTime below)
  // ======================================================================== district crowds
  // Outside the hand-stamped centro hot spots (above), the crowd comes from the district under the camera: districts.js zoneAt gives the
  // neighbourhood, DPROF maps it to one of the profiles below, and a profile is a day/night density, how willing people are to walk on
  // grass or sand, and a multiplier table over the variant weights of the base zone column (0 vicoli, 1 main street, 2 market, 3 tourist).
  // Zone codes 0..5 are the stamped centro zones, 6 + n is profile n.
  const GROUPS = {
    market: ['vendor', 'vendor2', 'fruttivendolo', 'pescivendolo', 'macellaio'],
    tour: ['tourist', 'tourist2', 'suora', 'priest', 'vigile', 'cameriere'],
    beach: ['beach_m', 'beach_w', 'amico1_mondello', 'amico2_mondello'],
    fans: ['tifoso', 'tifoso2', 'tifosa', 'tifoso_kid', 'tifoso_nonno', 'amico1_rosanero', 'amico2_rosanero'],
    kids: ['kid', 'kid2', 'scuola', 'mamma'],
    young: ['teen', 'teen2', 'ragazzo', 'ragazzo2', 'skinny', 'tuta', 'motorino', 'motorina'],
    elders: ['nonna', 'nonna2', 'nonna3', 'nonno', 'nonno_gilet', 'coppola', 'coppola2'],
    biz: ['suit', 'suit2', 'signora', 'signora2', 'shopper', 'borsa'],
    law: ['carabiniere', 'vigile'],
    run: ['jogger', 'jogger2'],
    dogs: ['dogwalker', 'dogwalker2', 'dogwalker3'],
    swim: ['swim_m', 'swim_w', 'swim_w2'],           // trunks, bikinis and one-piece suits (adults)
    summer: ['summer_m', 'summer_w'],                // tank tops, short shorts, sandals, sun hats
  };
  // Clothing by place. An area kind says how its people dress: m multiplies the weight of a group of the cast (GROUPS), add gives a group a share of its own by day, as a fraction of what
  // everyone else adds up to (0.5 = a third of the people), spread over the group's types. A profile names its kind with wear: (default 'street'); the stamped hot spots take 'street'
  // too, and the Teatro Massimo's own kind is set on its cells by retag() below. After dark the shares stay out (swimwear and sun hats go home), the multipliers stay.
  const WEAR = {
    street: { add: { summer: 0.12 } },                                                                   // anywhere in summer: tank tops, short shorts, sandals, sun hats
    resort: { add: { swim: 0.25, summer: 0.3 } },                                                        // the seafront villages and Mondello's streets: half dressed for the sea
    lido:   { add: { swim: 3.5, summer: 0.1 } },                                                         // the lido: about three in four in swimwear (the rest are kids, the odd teen and a few in summer clothes)
    sand:   { m: [['summer', 0.1], ['biz', 0.05], ['beach', 0.05], ['tour', 0.4], ['young', 0.4], ['elders', 0.3]], add: { swim: 9, summer: 0.05 } },   // the sand of a beach: nearly every adult in trunks, a bikini or a one-piece (kids and the odd teen stay dressed); was 2.2 and two in three
    opera:  { m: [['tour', 0.55], ['biz', 3.5], ['young', 0.7], ['kids', 0.4], ['summer', 0], ['market', 0.2]] },   // the Teatro Massimo: jackets, ties and good dresses
    match:  { m: [['fans', 2.2], ['summer', 0.3], ['biz', 0.3]] },                                         // the Barbera: rosanero shirts and scarves
  };
  // Circles of ground that set the profile of the district they lie in (the clothing of the crowd around them): { x, z, r, profile }
  const PLACES = [{ x: pitchCentre.x, z: pitchCentre.z, r: 260, profile: 'stadium' }];   // the Renzo Barbera, home of Palermo FC
  //          row: base zone column; day / night: people per m2 of walkable ground; g: [density factor on grass or sand, chance of stepping back off it, path penalty]
  //          m: [[group or variant id, multiplier], ...]; add: absolute day weights; addN: absolute night weights
  const PROFILES = {
    main:   { row: 1, day: 0.012, night: 0.007, g: [0.35, 0.7, 0.7], m: [], add: { dogwalker: 0.4 }, addN: { dogwalker: 0.5 } },
    vicoli: { row: 0, day: 0.006, night: 0.0035, g: [0.35, 0.7, 0.7], m: [['market', 0.3]], add: { dogwalker: 0.3 }, addN: { dogwalker: 0.3 } },
    // Via della Liberta and the grid behind it: shoppers and office workers, no market, few tourists
    lib:    { row: 1, day: 0.007, night: 0.0045, g: [0.35, 0.7, 0.7], m: [['market', 0.08], ['tour', 0.35], ['shopper', 4], ['signora', 2], ['signora2', 2], ['borsa', 2], ['suit', 1.8], ['suit2', 1.8], ['fans', 0.5], ['young', 1.2]], add: { dogwalker: 0.5, jogger: 0.4 }, addN: { dogwalker: 0.6 } },
    // working-class quarters of Noce, Zisa, Oreto, Brancaccio, Uditore, Rigano, the outskirts: locals, elders, kids
    local:  { row: 0, day: 0.0055, night: 0.003, g: [0.4, 0.6, 0.6], m: [['tour', 0.12], ['law', 0.5], ['market', 0.35], ['biz', 0.55], ['kids', 1.4], ['elders', 1.4], ['fans', 0.8]], add: { dogwalker: 0.5 }, addN: { dogwalker: 0.4 } },
    // ZEN: kids and teenagers outside, mopeds, no tourists, nobody in a suit
    zen:    { row: 0, day: 0.008, night: 0.0045, g: [0.6, 0.35, 0.35], m: [['tour', 0.03], ['law', 0.3], ['biz', 0.2], ['market', 0.25], ['kids', 3], ['young', 2.6], ['elders', 0.9], ['mamma', 1.5], ['fans', 1.3]], add: {}, addN: {} },
    // CEP and Borgo Nuovo: the same, a little calmer
    cep:    { row: 0, day: 0.0065, night: 0.003, g: [0.5, 0.4, 0.4], m: [['tour', 0.05], ['law', 0.4], ['biz', 0.4], ['market', 0.3], ['kids', 2], ['young', 1.7], ['elders', 1.1], ['fans', 1]], add: { dogwalker: 0.3 }, addN: {} },
    // Mondello: bathers in swimwear and straw hats, families, ice cream
    beach:  { wear: 'resort', row: 3, day: 0.011, night: 0.004, g: [1, 0.05, 0.1], m: [['tour', 0.35], ['law', 0.3], ['biz', 0.3], ['beach', 9], ['kids', 2.5], ['elders', 0.5], ['fans', 0], ['market', 0.4], ['young', 1.2]], add: { jogger: 0.8, dogwalker: 0.6 }, addN: { dogwalker: 0.8 } },
    // the lido and the Mondello seafront in summer: packed
    lido:   { wear: 'lido', row: 3, day: 0.026, night: 0.006, g: [1, 0.03, 0.1], m: [['tour', 0.2], ['law', 0.3], ['biz', 0.2], ['beach', 5], ['kids', 3.5], ['elders', 0.4], ['fans', 0], ['market', 0.5], ['young', 1.5]], add: { jogger: 0.6 }, addN: {} },
    // Sferracavallo, Arenella, Acquasanta: fishing villages, seafront walkers
    coast:  { wear: 'resort', row: 0, day: 0.0065, night: 0.003, g: [0.8, 0.2, 0.3], m: [['tour', 0.4], ['law', 0.4], ['biz', 0.45], ['beach', 3], ['elders', 1.6], ['pescivendolo', 3], ['macellaio', 0], ['fruttivendolo', 0.2], ['fans', 0.8]], add: { dogwalker: 0.6, jogger: 0.5 }, addN: { dogwalker: 0.4 } },
    // La Favorita: joggers, dog walkers, families, pensioners
    park:   { row: 0, def: 0.22, day: 0.0028, night: 0.0012, g: [1, 0.04, 0.05], m: [['market', 0], ['tour', 0.25], ['law', 0.2], ['biz', 0.1], ['kids', 1.6], ['elders', 1.4], ['young', 1.1], ['fans', 0.3], ['tuta', 3], ['scuola', 0.2]], add: { jogger: 7, jogger2: 6, dogwalker: 7, dogwalker2: 6, dogwalker3: 4 }, addN: { dogwalker: 1.2, dogwalker2: 1, jogger: 0.4 } },
    // Monte Pellegrino and the countryside: a few pilgrims, hikers and a kiosk
    rural:  { row: 3, def: 0.6, day: 0.0013, night: 0.0003, g: [1, 0.03, 0.03], m: [['tour', 2], ['priest', 2], ['market', 0.3], ['biz', 0.1], ['beach', 0.2], ['kids', 0.4], ['fans', 0.1], ['young', 0.6], ['elders', 1.2]], add: { jogger: 0.6 }, addN: {} },
    // the port, the shipyards and Brin: workers on foot, few strollers
    port:   { row: 1, day: 0.004, night: 0.0015, g: [0.5, 0.5, 0.5], m: [['market', 0.2], ['tour', 0.4], ['kids', 0.3], ['biz', 0.6], ['tuta', 3], ['motorino', 2], ['fans', 0.4]], add: {}, addN: {} },
    // the sand of a beach, wherever the tiles have a sand polygon touching the sea (see "the beaches"): beachgoers in swimwear, families, kids
    shore:  { wear: 'sand', row: 3, day: 0.02, night: 0.003, g: [1, 0.02, 0.05], m: [['tour', 0.3], ['law', 0.2], ['market', 0.2], ['beach', 3], ['kids', 2], ['elders', 0.4], ['fans', 0], ['young', 1.2]], add: { jogger: 0.5, dogwalker: 0.4 }, addN: { dogwalker: 0.5 } },
    // the Teatro Massimo's square (the cells of its hot spot are retagged): opera goers and smart tourists
    opera:  { wear: 'opera', row: 3, day: 0.03, night: 0.02, g: [0.35, 0.7, 0.7], m: [], add: {}, addN: {} },
    // round the Renzo Barbera: fans in rosanero, by day and night
    stadium: { wear: 'match', row: 4, day: 0.008, night: 0.005, g: [0.5, 0.5, 0.5], m: [['market', 0.1], ['tour', 0.3]], add: {}, addN: {} },
  };
  const PNAMES = Object.keys(PROFILES), NZ = 6 + PNAMES.length;
  const DPROF = { corso: 'main', roma: 'main', centro: 'main', politeama: 'main', stazione: 'main', corsoMille: 'main', sperone: 'main', old: 'vicoli', alberg: 'vicoli', kalsa: 'vicoli', borgoV: 'vicoli',
    noce: 'local', zisa: 'local', oreto: 'local', brancaccio: 'local', uditore: 'local', rigano: 'local', periph: 'local', tn: 'local', valdesi: 'local', viaLib: 'lib', sacco: 'lib', resut: 'lib', fiera: 'lib',
    zen: 'zen', cep: 'cep', mondello: 'beach', lido: 'lido', sferra: 'coast', arenella: 'coast', acquasanta: 'coast', favorita: 'park', rural: 'rural', porto: 'port', brin: 'port' };
  const PIDX = {}; for (const n in DPROF) PIDX[n] = PNAMES.indexOf(DPROF[n]);
  const DEFP = PNAMES.indexOf('local'), SHOREP = PNAMES.indexOf('shore');
  const profDay = new Float32Array(PNAMES.length), profNight = new Float32Array(PNAMES.length);
  // [crowd pass] the owner asked for far more people on the street, by day above all, in the suburbs as much as the centre: every district profile and every hot spot is scaled up,
  // and a smooth curve over the hour (todK below) takes the crowd down at night and up to its peak in the early afternoon.
  const PK = +params.get('pedk') || 1;   // ?pedk=k scales the whole crowd (tests); ?pedk=0.4 is about the crowd before this pass
  const DAYMUL = { main: 2.2, vicoli: 3, lib: 4, local: 7, zen: 4.5, cep: 6, beach: 2.2, lido: 1.6, coast: 5, park: 3.5, rural: 4, port: 5, shore: 1.6, opera: 1, stadium: 4 };   // the suburbs gain most: they were nearly empty
  const HOTD = 1.75 * PK, HOTN = 1.7 * PK;                                                                                                   // the hand-stamped hot spots of the centro
  PNAMES.forEach((n, p) => { const m = (DAYMUL[n] || 3) * PK; profDay[p] = PROFILES[n].day * m; profNight[p] = PROFILES[n].night * m * 0.9; });
  const MAXD = 0.14;
  // variant weights by zone, in the order of VARIANTS (nonna, coppola, vendor, tourist, kid, teen, priest, carabiniere, signora, suit, nonno, borsa, ragazzo, fruttivendolo, then the colour variants)
  const VW = [0, 1, 2, 3, 4, 5].map(z => VARIANTS.map(v => v.w[z]));    // crowd mix per zone by day, set in assets/peds/sprites.js
  const VWN = [0, 1, 2, 3, 4, 5].map(z => VARIANTS.map(v => v.wn[z]));  // and after dark
  const GK = new Float32Array(NZ).fill(0.35), GE = new Float32Array(NZ).fill(0.7), GP = new Float32Array(NZ).fill(0.7);   // grass: density factor, chance of stepping back off it, path penalty per cell
  GK[2] = 1; GE[2] = 0.1;
  // dress a row of weights (VW / VWN) for an area kind of WEAR: the multipliers, then (by day) the shares of the groups
  const applyWear = (row, kind, night) => {
    const K = WEAR[kind]; if (!K || params.has('nobeach')) return;
    if (K.m) for (const [g, f] of K.m) for (const id of GROUPS[g] || [g]) for (let i = 0; i < VARIANTS.length; i++) if (VARIANTS[i].id === id) row[i] *= f;
    if (K.add && !night) {
      let base = 0; for (let i = 0; i < row.length; i++) base += row[i];
      for (const g in K.add) { const ids = GROUPS[g]; for (let i = 0; i < VARIANTS.length; i++) if (ids.includes(VARIANTS[i].id)) row[i] += K.add[g] * base / ids.length / VARIANTS[i].n; }
    }
  };
  for (let z = 0; z < 5; z++) applyWear(VW[z], 'street', false);
  PNAMES.forEach(n => {
    const P = PROFILES[n], mul = {};
    const dm = P.def ?? 1;   // def: multiplier on every variant (a park is mostly joggers and dogs, not the whole city); the table multiplies on top
    for (const [g, f] of P.m) for (const id of GROUPS[g] || [g]) mul[id] = (mul[id] ?? dm) * f;
    VW.push(VARIANTS.map(v => v.w[P.row] * (mul[v.id] ?? dm) + (P.add[v.id] || 0) / v.n)); applyWear(VW[VW.length - 1], P.wear || 'street', false);
    VWN.push(VARIANTS.map(v => v.wn[P.row] * (mul[v.id] ?? dm) + (P.addN[v.id] || 0) / v.n)); applyWear(VWN[VWN.length - 1], P.wear || 'street', true);
    const z = VW.length - 1; GK[z] = P.g[0]; GE[z] = P.g[1]; GP[z] = P.g[2];
  });
  const VWsum = VW.map(w => w.reduce((a, b) => a + b, 0)), VWNsum = VWN.map(w => w.reduce((a, b) => a + b, 0));
  // a stamped hot spot of the centro takes the clothing of a profile: its cells of zone 3 (tourist) get the profile's zone code, day and night
  const retag = (la, lo, r, profile) => {
    if (params.has('nobeach')) return;
    const KX = Math.cos(38.11572 * Math.PI / 180) * 111320, KZ = 110540, x = (lo - 13.36126) * KX, z = -(la - 38.11572) * KZ, code = 6 + PNAMES.indexOf(profile);
    for (let j = Math.max(0, Math.floor((z - r - AZ0) / DC)); j <= Math.min(DNZ - 1, Math.floor((z + r - AZ0) / DC)); j++) for (let i = Math.max(0, Math.floor((x - r - AX0) / DC)); i <= Math.min(DNX - 1, Math.floor((x + r - AX0) / DC)); i++) {
      if (hyp2(AX0 + (i + 0.5) * DC - x, AZ0 + (j + 0.5) * DC - z) > r) continue;
      const k = j * DNX + i; if (stD[k] && zone[k] === 3) zone[k] = code; if (stN[k] && zoneN[k] === 3) zoneN[k] = code;
    }
  };
  retag(38.1199, 13.3573, 85, 'opera');                  // Teatro Massimo
  const WCV = VARIANTS.findIndex(v => v.id === 'wheelchair'), HEALV = VARIANTS.findIndex(v => v.id === 'healed'), CHAIRV = VARIANTS.findIndex(v => v.id === 'chair_empty');
  const STRIDE = VARIANTS.map(v => v.run ? 3 : 1.5); STRIDE[HEALV] = 3.2;   // metres per walk cycle: runners take longer strides
  const chairs = [];                                      // empty wheelchairs left behind by the miracle (see heal())
  // a person of the crowd mix; entries the far atlas has not drawn yet are asked for first and replaced by one that is ready (a few frames at the start)
  const pickVariant = zn => {
    const w = nightCrowd ? VWN[zn] : VW[zn], sum = nightCrowd ? VWNsum[zn] : VWsum[zn];
    for (let tries = 0; tries < 12; tries++) {
      let r = Math.random() * sum, i = 0; for (; i < w.length; i++) if ((r -= w[i]) <= 0) break;
      if (i >= w.length) i = 0;
      if (atlas.farDone[i]) return i;
      atlas.prioritise(i);
    }
    for (let i = 0; i < w.length; i++) if (atlas.farDone[i] && w[i] > 0) return i;
    return -1;
  };
  const IDLE_RATE = new Float32Array(NZ).fill(0.03); IDLE_RATE.set([0.015, 0.03, 0.08, 0.05, 0.06, 0.12]);            // chance per second of stopping for a while
  for (const n of ['park', 'beach', 'lido']) IDLE_RATE[6 + PNAMES.indexOf(n)] = 0.05;
  // district of a spot, cached per 31 m cell of its tile (zoneAt scans every district seed)
  const distAt = (x, z) => {
    const w = wtAt(x, z); if (w === null) return DEFP;
    const k = (((z - w.z0) / DZ) | 0) * (WTS / DZ) + (((x - w.x0) / DZ) | 0);
    let p = w.dz[k]; if (p === 255) {
      const q = PIDX[districtAt(Math.floor(x / DZ) * DZ + DZ / 2, Math.floor(z / DZ) * DZ + DZ / 2, '', 999)]; p = q === undefined ? DEFP : q;
      // the clothing of the place beats the district's: a circle of PLACES (the Barbera), or the sand of a beach and the strip of ground next to it
      const qx = w.x0 + (((x - w.x0) / DZ) | 0) * DZ + DZ / 2, qz = w.z0 + (((z - w.z0) / DZ) | 0) * DZ + DZ / 2;
      if (!NOBEACH) { for (const pl of PLACES) if (hyp2(qx - pl.x, qz - pl.z) < pl.r) p = PNAMES.indexOf(pl.profile); if (nearBeach(qx, qz, 22) <= 22) p = SHOREP; }
      w.dz[k] = p;
    }
    return p;
  };
  // people per m2 and zone code at a spot: the centro hot spots where one is stamped, the district profile elsewhere
  const densAt = (x, z, dark = nightCrowd, density = todK) => {
    const i = Math.floor((x - AX0) / DC), j = Math.floor((z - AZ0) / DC);
    if (i >= 0 && j >= 0 && i < DNX && j < DNZ) { const k = j * DNX + i; if (dark ? stN[k] : stD[k]) return (dark ? densN[k] * HOTN : dens[k] * HOTD) * density; }
    const p = distAt(x, z); return (dark ? profNight[p] : profDay[p]) * density;
  };
  const zoneCode = (x, z, dark = nightCrowd) => {
    const i = Math.floor((x - AX0) / DC), j = Math.floor((z - AZ0) / DC);
    if (i >= 0 && j >= 0 && i < DNX && j < DNZ) { const k = j * DNX + i; if (dark ? stN[k] : stD[k]) return (dark ? zoneN : zone)[k]; }
    return 6 + distAt(x, z);
  };

  // ======================================================================== time of day
  // The day/night work publishes game.time {hour, isNight, dusk} and fires window 'pd-time' {hour, isNight, dusk}; both are read
  // defensively and the default is daytime. nightCrowd flips the crowd map and mix; nightK (0..1) eases the sprites' light.
  // the crowd over the day: about half of the peak at 3 in the morning, a quick rise from 6 to 9, the peak from 11 to 18, an evening decline (the maps themselves switch at dusk)
  let todK = 1;
  const todCurve = h => { const b = Math.max(0, Math.sin(Math.PI * (h - 6.3) / 15.4)); return 0.5 + 0.5 * Math.pow(b, 0.55); };
  let nightTarget = 0, nightK = 0, hourNow = null, purgeT = 0, purgeAt = 0, lastNight, lastIsNight;
  const setCrowdNight = b => { if (b === nightCrowd) return; nightCrowd = b; targetT = 0; purgeT = 45; };
  function setTime(t) {
    if (!t || typeof t !== 'object') return;
    if (Number.isFinite(t.hour)) { hourNow = t.hour; todK = todCurve(((t.hour % 24) + 24) % 24); }
    // game.time (src/environment/daynight.js): night 0..1 (1 = dark), isNight, dusk 0..1; older shapes with only isNight/dusk/hour still work
    const n = typeof t.night === 'number' ? clamp(t.night, 0, 1) : t.isNight === true ? 1 : typeof t.dusk === 'number' ? t.dusk * 0.5 : t.dusk ? 0.5 : 0;
    const night = typeof t.isNight === 'boolean' ? t.isNight : n >= 0.5;
    nightTarget = night ? Math.max(n, 0.9) : n; setCrowdNight(night || n >= 0.35);
  }
  let gameRef = env.game || null;
  addEventListener('pd-time', e => setTime(e.detail));
  const AMB_D = new THREE.Color(0.66, 0.68, 0.72), AMB_N = new THREE.Color(0.4, 0.43, 0.56), SUN_D = new THREE.Color(0.62, 0.5, 0.36), SUN_N = new THREE.Color(0, 0, 0);

  // ======================================================================== sprite rendering
  let rendererRef = null;                                  // the renderer reaches us through onBeforeRender (main.js does not hand it over); atlas uploads wait for it
  const NEAR_CELLS = params.has('pednear') ? Math.max(0, +params.get('pednear') | 0) * 16 : (matchMedia('(pointer: coarse)').matches ? 136 : 238);   // near atlas size in cells (about 16 per person); ?pednear=n people
  const atlas = LPC ? createLpcAtlas(VARIANTS, assetUrl('peds/lpc/'), usesWorkers() ? dispatch : null, !!crowd) : createPedAtlas(VARIANTS, { nearCells: Math.max(NEAR_CELLS, 18) });
  const hasNear = !LPC && NEAR_CELLS > 0;
  const farSz = atlas.farSz || new THREE.Vector2(atlas.farW, atlas.farH);
  stats.atlas = atlas.stats;
  const quadPos = new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), quadUv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);   // column, row, size, roll
  const aB = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);   // fade, sun, brightness
  const mkGeo = () => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quadPos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(quadUv, 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iPos', aPos); g.setAttribute('iA', aA); g.setAttribute('iB', aB);
    g.instanceCount = 0; return g;
  };
  const spriteMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { mapFar: { value: atlas.far }, mapNear: { value: atlas.near }, uFarSz: { value: farSz }, uNearSz: { value: new THREE.Vector2(atlas.nearW, atlas.nearH) }, uPx: { value: PX },
      uAmb: { value: new THREE.Color(0.66, 0.68, 0.72) }, uSun: { value: new THREE.Color(0.62, 0.5, 0.36) } }]),
    vertexShader: `
      attribute vec3 iPos; attribute vec4 iA; attribute vec4 iB;
      uniform vec2 uFarSz; uniform vec2 uNearSz; uniform float uPx;
      varying vec2 vUvF; varying vec2 vUvN; varying float vNear; varying float vFade; varying float vSun; varying float vBright; varying float vY; varying float vClip;
      #ifdef CLOUD_SH
      ${CLOUD_GLSL}
      #endif
      #include <fog_pars_vertex>
      void main() {
        // iB.w: hide the lower part of the sprite below this fraction of its height (seated passengers show no legs); (-1,0) dyes clothing. Below -1 it is a bather: -(10 + d), d metres
        // of the figure under the water (negative: lifted out of it), which sinks the sprite by d and hides it below the surface unless it is rolled over (see "the beaches")
        float sub = iB.w < -1.0 ? -iB.w - 10.0 : 0.0;
        vY = position.y; vClip = iB.w < -1.0 ? (iA.w == 0.0 && sub > 0.0 ? (${GROUND}.0 + sub / (uPx * iA.z)) / ${CELL_H}.0 : 0.0) : iB.w;
        vec2 t = cameraPosition.xz - iPos.xz; float l = length(t);
        t = l > 1e-4 ? t / l : vec2(0.0, 1.0);
        vec3 right = vec3(t.y, 0.0, -t.x);
        vec2 loc = vec2(position.x * ${CELL_W}.0 * uPx * iA.z, position.y * ${CELL_H}.0 * uPx * iA.z - ${GROUND}.0 * uPx * iA.z);
        float c = cos(iA.w), s = sin(iA.w);
        vec2 r = vec2(c * loc.x - s * loc.y, s * loc.x + c * loc.y);
        vec3 wp = iPos + right * r.x + vec3(0.0, 1.0, 0.0) * (r.y - sub);
        // iA.x: texel x of the cell + 4096 when mirrored + 8192 when it lives in the near atlas; iA.y: texel y of the cell
        float code = iA.x, near = step(8192.0, code); code -= near * 8192.0; float mir = step(4096.0, code); code -= mir * 4096.0;
        float ux = mix(uv.x, 1.0 - uv.x, mir);
        vUvF = (vec2(code, iA.y) + vec2(ux * ${CELL_W}.0, (1.0 - uv.y) * ${CELL_H}.0)) / uFarSz;
        vUvN = (vec2(code, iA.y) + vec2(ux * ${CELL_W * 3}.0, (1.0 - uv.y) * ${CELL_H * 3}.0)) / uNearSz;
        vNear = near;
        vFade = iB.x; vSun = iB.y; vBright = iB.z;
        #ifdef CLOUD_SH
        if (uCloudL.z > 0.0) vSun *= cloudSun(iPos);   // under a cloud's shadow (src/environment/clouds.js), like the street they stand on
        #endif
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D mapFar; uniform sampler2D mapNear; uniform vec3 uAmb; uniform vec3 uSun;
      varying vec2 vUvF; varying vec2 vUvN; varying float vNear; varying float vFade; varying float vSun; varying float vBright; varying float vY; varying float vClip;
      #include <fog_pars_fragment>
      void main() {
        if (vY < vClip) discard;
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (vFade < ign) discard;
        vec4 c = vNear > 0.5 ? texture2D(mapNear, vUvN) : texture2D(mapFar, vUvF);   // one lookup: a sprite is all one or all the other, and the LPC crowd has no near atlas at all
        if (c.a < 0.4) discard;
        ${LPC ? CLOTH_GLSL : ''}
        c.rgb = pow(c.rgb, vec3(2.2));   // the atlases hold sRGB in 5 bits per channel: back to linear
        gl_FragColor = vec4(c.rgb * (uAmb + uSun * vSun) * vBright, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  spriteMat.uniforms.mapFar.value = atlas.far; spriteMat.uniforms.mapNear.value = atlas.near; spriteMat.uniforms.uFarSz.value = farSz;   // UniformsUtils.merge clones textures: the atlases must be the very ones the uploads go into
  if (CLOUD_SHADOWS) { spriteMat.defines.CLOUD_SH = 1; Object.assign(spriteMat.uniforms, CLOUD_U); }
  const sprites = new THREE.Mesh(mkGeo(), spriteMat); sprites.frustumCulled = false; sprites.renderOrder = 2; sprites.name = 'crowd'; scene.add(sprites);   // the four crowd meshes are named for the measuring tools (src/diag/bench.js hides the crowd by it)
  sprites.onBeforeRender = r => { rendererRef = r; };
  // soft blob shadow lying on the ground, pushed away from the sun
  // SIL: the shadow of somebody standing in the sun is their own picture laid on the ground away from the sun (the sprite's cell, read for its outline only), as long as the sun is low; in a
  // wall's shade, lying down or in the water it is the blob (or the ripples) as before. The same quad and the same instance buffers either way: no new draw, no new texture, nothing prepared.
  // ?pedshadow=blob keeps the blob for everybody, for comparing.
  const SIL = params.get('pedshadow') !== 'blob';
  // Negative cell codes select the common rig. Special shapes (pairs, prams,
  // chairs etc.) and the fallback renderer continue to use their own artwork.
  const sharedWalkerShadows = crowd && SIL && params.get('pedshadow') !== 'sprite';
  let shadowAngle = 0;
  function walkerCell(v, heading, step, phase, scale) {
    const side = Math.round((heading-shadowAngle) * (4 / Math.PI)) & 7;
    lodX = -1-side;
    lodY = step ? step + (Math.round(phase * 8) & 7) : 0;
    lodNear = false;
    return v.id==='kid'||v.id==='kid2'||v.id==='scuola'||v.id==='tifoso_kid' ? scale*.75 : scale;
  }
  const shadowUniforms = { uMaskOnly: { value: false }, uSunDir: { value: new THREE.Vector2(0.92, -0.38) }, uT: { value: 0 }, uSunLen: { value: 1.5 }, mapFar: { value: null }, mapNear: { value: null }, uFarSz: { value: farSz }, uNearSz: { value: new THREE.Vector2(atlas.nearW, atlas.nearH) }, uPx: { value: PX } };
  const shadowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, shadowUniforms]),
    vertexShader: `
      attribute vec3 iPos; attribute vec4 iA; attribute vec4 iB; uniform vec2 uSunDir; uniform float uSunLen; uniform vec2 uFarSz; uniform vec2 uNearSz; uniform float uPx;
      varying vec2 vP; varying float vA; varying float vRip; varying float vPh; varying vec2 vUvF; varying vec2 vUvN; varying float vNear; varying float vSil;
      #ifdef CLOUD_SH
      ${CLOUD_GLSL}
      #endif
      #include <fog_pars_vertex>
      void main() {
        vec2 q = vec2(position.x * 2.0, position.y * 2.0 - 1.0);
        vec3 wp;
        vRip = 0.0; vPh = 0.0; vSil = 0.0; vNear = 0.0; vUvF = vUvN = vec2(0.0);
        float sunS = iB.y;
        #ifdef CLOUD_SH
        if (uCloudL.z > 0.0) sunS *= cloudSun(iPos);
        #endif
        #ifdef SIL
        #ifdef WALKER_MASK
        if (iA.x < 0.0 && iB.w >= -1.0 && iA.w == 0.0 && sunS > 0.3) {
          // Same single quad. Its right axis is fixed to the light, so orbiting
          // the camera never flips a shadow or changes which pose is sampled.
          vec2 across = vec2(-uSunDir.y, uSunDir.x);
          float lengthScale = max(0.32, uSunLen);
          vec2 off = across * (position.x * 2.0) + uSunDir * ((position.y * 3.2 - 1.0) * lengthScale);
          wp = vec3(iPos.x + off.x * iA.z, iPos.y + 0.03, iPos.z + off.y * iA.z);
          vUvF = (vec2(-1.0 - iA.x, iA.y) + uv) / vec2(8.0, 17.0);
          vSil = 2.0;
          vA = iB.x * 0.43 * smoothstep(0.3, 0.7, sunS) * (1.0 - 0.37 * position.y);
        } else
        #endif
        if (iB.w >= -1.0 && iA.w == 0.0 && sunS > 0.3) {
          // the sprite's own quad, its height laid along the ground away from the sun and its width across that (not along the camera's right: seen down the sun's way the picture would be a line)
          vec2 along = uSunDir, across = vec2(-uSunDir.y, uSunDir.x), tc = cameraPosition.xz - iPos.xz;
          // Mirror the artwork, never the quad. Reversing its winding
          // used to cull the entire shadow for half the camera angles.
          bool flip = dot(vec2(tc.y, -tc.x), across) < 0.0;
          float w = position.x * ${CELL_W}.0 * uPx * iA.z, h = (position.y * ${CELL_H}.0 - ${GROUND}.0) * uPx * iA.z;
          vec2 off = across * w + along * h * uSunLen;
          wp = vec3(iPos.x + off.x, iPos.y + 0.03, iPos.z + off.y);
          float code = iA.x, near = step(8192.0, code); code -= near * 8192.0; float mir = step(4096.0, code); code -= mir * 4096.0;
          float ux = mix(uv.x, 1.0 - uv.x, flip ? 1.0 - mir : mir);
          vUvF = (vec2(code, iA.y) + vec2(ux * ${CELL_W}.0, (1.0 - uv.y) * ${CELL_H}.0)) / uFarSz;
          vUvN = (vec2(code, iA.y) + vec2(ux * ${CELL_W * 3}.0, (1.0 - uv.y) * ${CELL_H * 3}.0)) / uNearSz;
          vNear = near; vSil = 1.0;
          vA = iB.x * 0.36 * smoothstep(0.3, 0.7, sunS) * (1.0 - 0.35 * position.y);   // a little lighter towards the head
          if (iB.w > 0.0 && position.y < iB.w) vA = 0.0;   // legs that are not drawn cast nothing
        } else
        #endif
        if (iB.w < -1.0) {
          // a bather (iB.w below -1, see the sprite shader): a ring of ripples on the water instead of a shadow, iB.z metres wide, at iPos.y, the level of the sea
          vec2 off = vec2(q.y, q.x) * iB.z * 0.9;   // (swapped, so the ring faces up like the shadow does)
          wp = vec3(iPos.x + off.x, iPos.y + 0.04, iPos.z + off.y);
          vA = iB.x; vRip = 1.0; vPh = fract(iPos.x * 0.37 + iPos.z * 0.61);
        } else {
          vec2 along = uSunDir, across = vec2(-uSunDir.y, uSunDir.x);
          vec2 off = (along * q.y * 0.85 + across * q.x * 0.5) * iA.z + along * 0.3;
          wp = vec3(iPos.x + off.x, iPos.y + 0.03, iPos.z + off.y);
          float sun = iB.y;
          #ifdef CLOUD_SH
          if (uCloudL.z > 0.0) sun *= cloudSun(iPos);   // a cloud takes the sun away: the shadow goes soft like the one under a wall
          #endif
          vA = iB.x * mix(0.14, 0.5, sun) * (iA.w == 0.0 ? 1.0 : 0.6);
          #ifdef SIL
          if (iA.w == 0.0) vA = iB.x * 0.14 * (1.0 - smoothstep(0.0, 0.3, sunS));   // standing: the blob is for the shade, and fades to nothing where the outline takes over
          #endif
        }
        vP = q;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform bool uMaskOnly; uniform float uT; uniform sampler2D mapFar; uniform sampler2D mapNear;
      #ifdef WALKER_MASK
      uniform sampler2D walkerMask;
      #endif
      varying vec2 vP; varying float vA; varying float vRip; varying float vPh; varying vec2 vUvF; varying vec2 vUvN; varying float vNear; varying float vSil;
      #include <fog_pars_fragment>
      void main() {
        #ifdef WALKER_MASK
        if (vSil > 1.5) {
          float coverage = texture2D(walkerMask, vUvF).r;
          if (coverage < 0.01) discard;
          gl_FragColor = vec4(0.05, 0.04, 0.06, vA * coverage);
          #include <fog_fragment>
          return;
        }
        #endif
        if (vSil > 0.5) {
          vec4 cell = vNear > 0.5 ? texture2D(mapNear, vUvN) : texture2D(mapFar, vUvF);
          float a = uMaskOnly ? cell.r : cell.a;
          if (a < 0.4 || vA <= 0.0) discard;
          gl_FragColor = vec4(0.05, 0.04, 0.06, vA);
          #include <fog_fragment>
          return;
        }
        float d = dot(vP, vP); if (d > 1.0) discard;
        if (vRip > 0.5) {
          float r = sqrt(d), k = fract(r * 1.7 - uT * 0.45 + vPh), ring = smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.12, 0.34, k));
          gl_FragColor = vec4(0.95, 0.99, 1.0, ring * (1.0 - r * r) * vA);
        } else gl_FragColor = vec4(0.05, 0.04, 0.06, vA * (1.0 - d));
        #include <fog_fragment>
      }`,
  });
  if (CLOUD_SHADOWS) { shadowMat.defines.CLOUD_SH = 1; Object.assign(shadowMat.uniforms, CLOUD_U); }
  if (SIL) shadowMat.defines.SIL = 1;
  if (sharedWalkerShadows) {
    const runs = atob(silhouetteRuns), pixels = new Uint8Array(MASK_W*MASK_H);
    for (let i=0, cursor=0; i<runs.length; i+=2) {
      cursor += runs.charCodeAt(i);
      const end = cursor + runs.charCodeAt(i+1);
      pixels.fill(255,cursor,end);
      cursor = end;
    }
    const mask = new THREE.DataTexture(pixels,MASK_W,MASK_H,THREE.RedFormat);
    mask.minFilter = mask.magFilter = THREE.LinearFilter;
    mask.needsUpdate = true;
    shadowMat.defines.WALKER_MASK = 1;
    shadowMat.uniforms.walkerMask = { value:mask };
  }
  shadowMat.uniforms.mapFar.value = atlas.far; shadowMat.uniforms.mapNear.value = atlas.near; shadowMat.uniforms.uFarSz.value = farSz;   // (merge cloned them, as for the sprites)
  const shadows = new THREE.Mesh(mkGeo(), shadowMat); shadows.frustumCulled = false; shadows.renderOrder = 1; shadows.name = 'crowd_shadows'; scene.add(shadows);

  // ======================================================================== simulation state
  const N = { n: 0 };
  const F = n => new Float32Array(n), U = n => new Uint8Array(n);
  const X = F(CAP), Z = F(CAP), Y = F(CAP), TH = F(CAP), THT = F(CAP), NUDGE = F(CAP), V = F(CAP), V0 = F(CAP), PH = F(CAP), AGE = F(CAP);
  const VX = F(CAP), VZ = F(CAP), VY = F(CAP), HOP = F(CAP), ROLL = F(CAP), RD = F(CAP), TMR = F(CAP), STEER = F(CAP), TRAV = F(CAP), NEXTT = F(CAP);
  const SHT = F(CAP), SHC = F(CAP), BRI = F(CAP), SIZE = F(CAP), REACT = F(CAP), WAITT = F(CAP), TFLY = F(CAP), SLAPPED = F(CAP);
  const ST = U(CAP), VAR = U(CAP), ZN = U(CAP), CLS = U(CAP), TICK = U(CAP), NEARF = U(CAP);
  const LEAVE = F(CAP).fill(-1);                        // >= 0: fading out (a day crowd member going home at dusk, or the reverse at dawn)
  const MIR = F(CAP);                                   // team-bus miracle countdown (seconds left standing up), 0 when seated
  const BUS = U(CAP);                                   // 1: waiting at a bus stop (moans about the bus when the lapa drives by)
  const ACC = F(CAP);                                   // seconds since this one was last stepped (see "what the camera can see" below)
  const RX = U(CAP), RXT = F(CAP), RXX = F(CAP), RXZ = F(CAP), RXW = U(CAP), RXH = F(CAP), BMP = F(CAP), EYC = F(CAP);
  // Movement and drawing use the same heading, often for several frames.
  // Key by the actual angle so swaps, spawns and paused camera turns need
  // no explicit invalidation. Preserve double precision for cell boundaries.
  const facing = F(CAP).fill(NaN), faceX = new Float64Array(CAP), faceZ = new Float64Array(CAP);
  function faceVector(i) {
    const angle = TH[i];
    if (Object.is(facing[i], angle)) return;
    facing[i] = angle;
    faceX[i] = Math.sin(angle);
    faceZ[i] = Math.cos(angle);
  }
  const UID = F(CAP), DIR = U(CAP); let uidN = 0;   // UID: who is in this slot (slots are swapped as people leave); DIR: the side drawn last, plus one (0: none yet)
  // where this person is, wherever their slot has moved to: for a speech bubble that follows them
  const follow = i => { const who = UID[i], at = { x: X[i], y: Y[i] + 1.9, z: Z[i] }; let k = i; return () => { if (k >= N.n || UID[k] !== who) for (k = 0; k < N.n && UID[k] !== who; k++); if (k < N.n) { at.x = X[k]; at.y = Y[k] + HOP[k] + 1.9; at.z = Z[k]; } return at; }; };
  const ACT = U(CAP), GKND = U(CAP), POSEF = U(CAP), GX = F(CAP), GZ = F(CAP), FX = F(CAP), FZ = F(CAP), GT = F(CAP);   // the street's day: going to a spot (1) or at it (2), which kind, a pose held there, where to stand, what to face, seconds to get there   // the street's mind (below): a reaction, its seconds left, what it is to, whether they were walking and where; bump and look cooldowns
  const DYE = U(CAP), outfit = makeWardrobe(VARIANTS, atlas.farDone, VAR, DYE, X, Z, LPC);
  const streetIds = new Uint32Array(CAP), streetPaths = new Array(CAP), streetSlots = new Map();
  // Negative from local launch to landing, positive during the retort. A
  // witnessed or restored hit must never blame the player watching it.
  const comeback = F(CAP), recoveringUntil = F(CAP);
  const looks = new Uint32Array(CAP);
  const who = i => streetIds[i] || looks[i] || UID[i];
  // Friends out together: how many, which of them this is and the identity they share (street-company.js).
  // MATE: offline, the UID of whom this one walks beside. CHAT: a chat struck up on the way, twice its id plus the seat.
  const PARTY = U(CAP), PLACE = U(CAP), CREW = new Uint32Array(CAP), MATE = F(CAP), CHAT = F(CAP);
  const copyArrs = [PARTY, PLACE, CREW, MATE, CHAT, looks, comeback, recoveringUntil, streetIds, UID, DYE, DIR, X, Z, Y, TH, THT, NUDGE, V, V0, PH, AGE, VX, VZ, VY, HOP, ROLL, RD, TMR, STEER, TRAV, NEXTT, SHT, SHC, BRI, SIZE, REACT, WAITT, TFLY, SLAPPED, ST, VAR, ZN, CLS, TICK, NEARF, MIR, LEAVE, BUS, ACC, RX, RXT, RXX, RXZ, RXW, RXH, BMP, EYC, ACT, GKND, POSEF, GX, GZ, FX, FZ, GT];
  // ======================================================================== level of detail
  // The near atlas has three texels per design unit; it only helps when a near texel covers about a screen pixel or more, so the people close enough for that
  // (this depends on the screen: a phone at 1.25 pixel ratio gets about 8 m, a desktop at 1.5 about 17 m) ask for a near slot of their cast entry, and use it once built.
  let lodX = 0, lodY = 0, lodSee = true, lodNear = false, lodK = 1, lodFrame = 0, lodClock = 0, lodFwdX = 0, lodFwdZ = 1, lodCx = 0, lodCz = 0;
  const NEAR_IN = 0.8, NEAR_OUT = 0.6;
  function lodBegin(cam) {
    const H = rendererRef ? rendererRef.domElement.height : innerHeight * devicePixelRatio;
    lodK = H * 0.5 * cam.projectionMatrix.elements[5] * (PX / 3); lodFrame++; lodFwdX = camFwdX; lodFwdZ = camFwdZ; lodCx = cam.position.x; lodCz = cam.position.z;
  }
  function lodPick(v, dir, pose, dist, size, prevNear) {
    const m = dir === 3 ? 4096 : 0, c6 = dir === 3 ? 2 : dir; let cid = c6 * POSES + pose;
    if (!atlas.farDone[v]) { atlas.prioritise(v); if (rendererRef) atlas.buildNow(rendererRef, v); }
    lodNear = false;
    if (hasNear && !is3D()) {
      const tp = lodK * size / dist;
      if (tp >= (prevNear ? NEAR_OUT : NEAR_IN)) {
        if (lodSee && tp >= NEAR_IN * 0.95 && atlas.farDone[v]) atlas.want(v, dist);
        if (atlas.nearReady(v)) {
          let a = atlas.nearIdx[v * CELLS_PER_ENTRY + cid]; if (a < 0) { cid = c6 * POSES; a = atlas.nearIdx[v * CELLS_PER_ENTRY + cid]; }
          if (a >= 0) { lodNear = true; lodX = (a % atlas.nearCol) * atlas.NCW + m + 8192; lodY = Math.floor(a / atlas.nearCol) * atlas.NCH; return; }
        }
      }
    }
    let a = atlas.farIdx[v][cid]; if (a < 0 && pose === POSE_SIT_SIP) { cid = c6 * POSES + POSE_SIT; a = atlas.farIdx[v][cid]; } if (a < 0) { cid = c6 * POSES; a = atlas.farIdx[v][cid]; }
    lodX = (a % atlas.farCol) * atlas.FCW + m; lodY = Math.floor(a / atlas.farCol) * atlas.FCH;
  }
  function lodEnd(dt) {
    lodClock += dt;
    if ((lodFrame & 3) === 0) atlas.settle();
    const nr = atlas.stats.farBuilt, boot = atlas.pending() > 0 && !started;
    atlas.pump(rendererRef, 2, boot ? 10 : nr < 400 ? 4 : 1.2);
  }

  // Supplied by the owner, born in Palermo: keep them exactly as written.
  const BUS_LINES = ["minchia avi rû uri c’aspiattu", "quannu passò l’uìttimu?"];
  let busT = 3, placeT = 6;
  const removeAt = i => {
    const l = --N.n;
    if (streetIds[i]) streetSlots.delete(streetIds[i]);
    if (i !== l) {
      for (const a of copyArrs) a[i] = a[l];
      streetPaths[i] = streetPaths[l];
      if (streetIds[i]) streetSlots.set(streetIds[i],i);
    }
    streetPaths[l] = null; streetIds[l] = 0;
  };

  // sun direction (horizontal, towards the sun) from the scene's directional light, for the "am I in a building's shade" test
  let sunH = [-0.92, 0.38], sunTan = Math.tan(26 * Math.PI / 180), sunLight = null, sunScanned = false;
  const readSun = () => {
    if (!sunScanned) { sunScanned = true; scene.traverse(o => { if (o.isDirectionalLight && !sunLight) sunLight = o; }); }
    if (!sunLight) return;
    const dx = sunLight.position.x - sunLight.target.position.x, dy = sunLight.position.y - sunLight.target.position.y, dz = sunLight.position.z - sunLight.target.position.z;
    const l = hyp2(dx, dz); if (l < 1e-3 || dy <= 0) return;
    shadowAngle = Math.atan2(-dx,-dz);
    sunH = [dx / l, dz / l]; sunTan = dy / l;
    shadowMat.uniforms.uSunDir.value.set(-sunH[0], -sunH[1]);   // (the material's own copy: UniformsUtils.merge cloned the vector, so setting shadowUniforms' moved nothing and the blobs always lay the same way)
    shadowMat.uniforms.uSunLen.value = Math.min(2.6, 1 / sunTan);   // how long a shadow is for the height that casts it; a low sun stops at 2.6 (a very long outline runs across the whole street)
  };
  // 0 when a wall stands between (x, z) and the sun, for as far as its shade reaches
  const inSun = (x, z) => walls2d.meets(x, z, sunH[0], sunH[1], Math.min(28, 14 / sunTan * 0.75 + 4)) ? 0 : 1;

  // free distance (metres) along a heading, 0.5 m steps; runPen counts carriageway cells crossed
  let runPen = 0;
  const run = (x, z, a, maxd, pk = 0, turn = 0, bonus = 0, best = -Infinity) => {
    const sx = Math.sin(a) * 0.5, sz = Math.cos(a) * 0.5; runPen = 0;
    for (let d = 0.5; d <= maxd; d += 0.5) {
      x += sx; z += sz;
      const c = walkCell(x, z);
      if (!c) return d - 0.5;
      if (c === 2) {
        runPen++;
        // Even with a clear path from here, this direction has already
        // lost. Use the final score's exact operation order for ties.
        if (maxd - runPen * pk - turn + bonus <= best) return 0;
      }
    }
    return maxd;
  };
  const bestHeading = (x, z, base, offs, maxd, pk) => {
    let best = base + Math.PI, bs = 0.4;
    for (const o of offs) {
      // One draw per direction, including rejected ones. Even a completely clear
      // ray cannot beat this bound (all street penalties are non-negative).
      const turn = Math.abs(o) * 0.25, bonus = Math.random() * 1.3;
      if (maxd - turn + bonus <= bs) continue;
      const a = base + o, r = run(x, z, a, maxd, pk, turn, bonus, bs), s = r - runPen * pk - turn + bonus;
      if (r >= 1.5 && s > bs) { bs = s; best = a; }
    }
    return best;
  };
  const TURN_OFFS = [0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.1, -2.1, 0.25, -0.25];

  // ======================================================================== spawn / despawn
  let started0 = false, jumpedNow = false, cx = 0, cz = 0, camFwdX = 0, camFwdZ = -1, lastCx = 1e9, lastCz = 1e9, targetN = 0, targetT = 0, started = false, frameNo = 0;
  const idleTmp = [];
  function spawn(initial) {
    if (N.n >= CAP) return false;
    const R = quality.R;
    const a = Math.random() * TAU, rmin = initial ? 8 : R * 0.45, r = Math.sqrt(rmin * rmin + Math.random() * (R * R - rmin * rmin));
    let x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (!initial) { const dx = x - cx, dz = z - cz, l = hyp2(dx, dz) || 1; if ((dx * camFwdX + dz * camFwdZ) / l > 0.5 && r < R * 0.85) return false; }
    let atIdle = false, face = 0, bus = false;
    if (Math.random() < 0.28) {               // cluster around a cafe, bench or bus stop
      const arr = idleAt(x, z);
      if (arr) {
        const it = arr[(Math.random() * arr.length) | 0], b = Math.random() * TAU, d = rand(1.2, 2.6);
        const nx = it.x + Math.cos(b) * d, nz = it.z + Math.sin(b) * d;
        if (hyp2(nx - cx, nz - cz) < R && walkCell(nx, nz) === 1) { x = nx; z = nz; atIdle = true; bus = it.k === 'busstop'; face = Math.atan2(it.x - nx, it.z - nz) + rand(-0.6, 0.6); }
      }
    }
    const cl = walkCell(x, z); if (!cl) return false;
    if (!atIdle) {
      // streets get more people per m2 than open piazze (crowds line up along streets)
      let open = 0; for (let k = 0; k < 8; k++) if (cell(x + Math.cos(k * 0.785) * 5, z + Math.sin(k * 0.785) * 5)) open++;
      const dn = densAt(x, z) * (cl === 2 ? GK[zoneCode(x, z)] : cl === 3 ? 0.5 : 1) * (2.1 - open * 0.17);
      if (Math.random() * MAXD > dn) return false;
    }
    if (hyp2(x - car.x, z - car.z) < 3.5) return false;
    // not on top of someone else
    for (let j = 0; j < N.n; j++) if (Math.abs(X[j] - x) < 0.5 && Math.abs(Z[j] - z) < 0.5) return false;
    const zn = zoneCode(x, z), chat = nightCrowd && zn === 5 && cl === 1 && !atIdle && Math.random() < 0.75;
    if (chat) { atIdle = true; face = Math.random() * TAU; }
    if (addAgent(x, z, cl, zn, atIdle, face, chat ? rand(25, 90) : rand(6, 40)) < 0) return false;
    if (bus) BUS[N.n - 1] = 1;
    const first = N.n - 1, ring = chat ? UID[first] : 0;
    if (!atIdle) bringFriends(first);
    if (chat) {   // a few friends around, standing in a ring and chatting
      const k = 1 + ((Math.random() * 3) | 0);
      for (let m = 0; m < k && N.n < CAP; m++) {
        const b = Math.random() * TAU, d = rand(0.8, 1.3), nx = x + Math.cos(b) * d, nz = z + Math.sin(b) * d;
        if (walkCell(nx, nz) !== 1 || hyp2(nx - car.x, nz - car.z) < 3.5) continue;
        let ok = true; for (let j = 0; j < N.n; j++) if (Math.abs(X[j] - nx) < 0.5 && Math.abs(Z[j] - nz) < 0.5) { ok = false; break; }
        if (ok && addAgent(nx, nz, 1, zn, true, Math.atan2(x - nx, z - nz) + rand(-0.4, 0.4), rand(25, 90)) >= 0) { CREW[N.n - 1] = ring; PLACE[N.n - 1] = N.n - 1 - first; }
      }
      const all = N.n - first; if (all > 1) { CREW[first] = ring; for (let m = first; m < N.n; m++) PARTY[m] = all; }
    }
    return true;
  }
  // Offline: friends set out together, then keep beside the one they are with (keepUp).
  function bringFriends(i) {
    const v = VARIANTS[VAR[i]].id, count = friends(UID[i], v, nightCrowd), pool = circle(v);
    if (!count) return;
    let n = 1;
    for (let k = 1; k <= count && N.n < CAP; k++) {
      const list = castOf(pool[(Math.random() * pool.length) | 0]), vi = list[(Math.random() * list.length) | 0]; if (vi === undefined) continue;
      const s = Math.sin(TH[i]), c = Math.cos(TH[i]), across = k === 2 ? 0.42 : 0.84, back = k === 2 ? 0.78 : 0, x = X[i] + c * across - s * back, z = Z[i] - s * across - c * back;
      if (!walkCell(x, z)) continue;
      const j = addAgent(x, z, CLS[i], ZN[i], false, 0, 0, vi); if (j < 0) break;
      TH[j] = THT[j] = TH[i]; V0[j] = V[j] = V0[i]; MATE[j] = UID[i]; CREW[j] = UID[i]; PLACE[j] = k; n++;
      for (let m = i; m < N.n; m++) PARTY[m] = n;
    }
    if (n > 1) CREW[i] = UID[i];
  }
  function keepUp(i, x, z) {
    let j = 0; while (j < N.n && UID[j] !== MATE[i]) j++;
    const gap = j < N.n ? hyp2(X[j] - x, Z[j] - z) : 99;
    if (gap > 12 || ST[j] >= DODGE || RX[j] === R_FLEE) { MATE[i] = PARTY[i] = 0; return false; }   // lost each other
    const s = Math.sin(TH[j]), c = Math.cos(TH[j]), k = PLACE[i], across = k === 2 ? 0.42 : 0.84, back = k === 2 ? 0.78 : 0;
    const stopped = ST[j] !== WALK, gx = X[j] + c * across - s * back - x, gz = Z[j] - s * across - c * back - z;
    if (stopped && gap < 1.25) { ST[i] = IDLE; TMR[i] = 0.5; THT[i] = Math.atan2(X[j] - x, Z[j] - z); return true; }
    ST[i] = WALK; NUDGE[i] = 0;
    const along = gx * s + gz * c, ahead = stopped ? 0 : 1.6;
    V0[i] = stopped ? 1.1 : Math.min(2.2, V0[j] * clamp(1 + along * 0.7, 0.45, 1.6));
    let t = Math.atan2(gx + s * ahead, gz + c * ahead);
    if (!walkCell(x + Math.sin(t) * 0.8, z + Math.cos(t) * 0.8)) t = bestHeading(x, z, t, TURN_OFFS, 3, GP[ZN[i]]);
    THT[i] = t;
    return true;
  }
  // The world grid is shared. Only its local slots, including temporary
  // reactions to people/cars, live in this camera's compacted walker pool.
  const scanWalks = streetScanner(), walkPose = { x: .5, z: .5, h: .5, v: .5, distance: .5, stride: .5 }, lidoZone = 6+PNAMES.indexOf('lido');
  const farSlots = new Int16Array(CAP), boardedUntil = new Map();
  let farCount = 0;
  let sharing = false, streetTime = 0, streetNight = false, streetDensity = 1;
  // Upper bound on spawn probability outside the stamped centre. Reject a
  // losing roll before querying pavement, parked cars, zones and active IDs.
  const maxFactor=Math.max(1,...GK)*1.95*PITCH*PITCH;
  const maxDay=Math.max(...profDay)*maxFactor, maxNight=Math.max(...profNight)*maxFactor;
  function walkAdmission(x,z,cl,zn,night){
    const factor = zn===6+SHOREP || zn===lidoZone ? 1.18 : zn<6 ? 1.35 : 1.95;
    // Friends come on top of whoever the lattice admits: a few places fewer keep the street as full as it was.
    return densAt(x,z,night,1) * (cl===2 ? GK[zn] : cl===3 ? .5 : 1) * factor*PITCH*PITCH*(night?.7:.8);
  }
  // The same bound inside the stamped centre, for the 25 m block a place is in. The scan goes
  // block by block, so one answer serves a hundred places.
  const hotFactor=Math.max(1,...GK.subarray(0,6))*1.35*PITCH*PITCH;
  let boundX=NaN, boundZ=NaN, boundNight=false, bound=0;
  function centreBound(gx,gz){
    const bx=Math.floor(gx/10), bz=Math.floor(gz/10);
    if(bx===boundX && bz===boundZ && boundNight===streetNight)return bound;
    boundX=bx; boundZ=bz; boundNight=streetNight;
    const map=streetNight ? densN : dens, stamped=streetNight ? stN : stD, x=bx*25, z=bz*25;
    const i0=Math.max(0,Math.floor((x-AX0)/DC)), i1=Math.min(DNX-1,Math.floor((x+25-AX0)/DC));
    const j0=Math.max(0,Math.floor((z-AZ0)/DC)), j1=Math.min(DNZ-1,Math.floor((z+25-AZ0)/DC));
    let most=0;
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const k=j*DNX+i;
      if(stamped[k] && map[k]>most)most=map[k];
    }
    return bound=Math.max(streetNight?maxNight:maxDay, most*(streetNight?HOTN:HOTD)*hotFactor);
  }
  let refreshBudget=0;
  function parkingVersion(x,z){
    const w=wtAt(x,z);
    const k=(Math.floor(z/BM)&7)*8+(Math.floor(x/BM)&7);
    return w?.blocks[k] ? w.parkingVersion[k] : -1;
  }
  function walkTarget(path) {
    sampleWalk(path,streetTime,walkPose);
    if(stoppedCount && Math.abs(walkPose.x-contactX)<32 && Math.abs(walkPose.z-contactZ)<32)
      waitAtCar(walkPose,path,stoppedCars,stoppedCount);
  }
  function sharedSpawn(gx, gz, passenger) {
    const full = N.n >= Math.min(quality.cap+(passenger?2:0),CAP);
    if (full && (!farCount || passenger)) return;
    const id = passenger ? passenger.id : streetId(gx, gz);
    const chance=roll(id,6);
    if(!passenger && chance>(streetNight?maxNight:maxDay)*streetDensity &&
       (gx*PITCH>=AX0+DNX*DC || (gx+1)*PITCH<=AX0 || gz*PITCH>=AZ0+DNZ*DC || (gz+1)*PITCH<=AZ0 || chance>centreBound(gx,gz)*streetDensity))return;
    if (id && !passenger && streetSlots.has(id)) {
      const lead=streetPaths[streetSlots.get(id)];
      if (lead?.party>1) meetFriends(id,lead,streetSlots.get(id));
      return;
    }
    if (!id || streetSlots.has(id) || (boardedUntil.size && boardedUntil.has(id))) return;
    const x = passenger ? gx : (gx + .1 + .8*roll(id,1))*PITCH, z = passenger ? gz : (gz + .1 + .8*roll(id,2))*PITCH;
    if ((cx-x)**2+(cz-z)**2 > (full ? 70**2 : quality.R**2)) return;
    const cl = cell(x,z);
    if (!cl) return;
    const zoneNow=zoneCode(x,z,streetNight);
    const current=walkAdmission(x,z,cl,zoneNow,streetNight);
    if(!passenger && chance>=current*streetDensity)return;
    const zoneOther=zoneCode(x,z,!streetNight);
    const other=walkAdmission(x,z,cl,zoneOther,!streetNight);
    const day=streetNight ? other : current, night=streetNight ? current : other;
    const dark=passenger ? streetNight : nightRegular(chance,day,night);
    const zn=dark===streetNight ? zoneNow : zoneOther;
    const weights = dark ? VWN[zn] : VW[zn];
    let choice = roll(id,7)*(dark ? VWNsum[zn] : VWsum[zn]), vi = 0;
    while (vi < weights.length && (choice -= weights[vi]) >= 0) vi++;
    if (vi === weights.length) return;
    // Avoid synchronous texture builds on a phone still loading the cast.
    if (!atlas.farDone[vi]) { atlas.prioritise(vi); return; }
    const rain=WX.precip||0;
    if(!passenger && staysIn(id,VARIANTS[vi].id,rain)) return;
    let bus = false;
    const places = passenger ? null : idleAt(x,z);
    let stop;
    if (places) for (const it of places) {
      const d=(it.x-x)**2+(it.z-z)**2;
      if (it.k==='busstop' && d<20) { bus=true; stop=it; break; }
      if (d<6) stop=it;
    }
    const pause = stop || (dark && zn===5) ? 30+roll(id,8)*40 : 1+roll(id,8)*7;
    // A newly streaming tile already has pavement, but its cars may still
    // change the winning heading. Let the next scan admit regulars on the
    // final mask instead of sending them back across the block. A passenger
    // is a one-shot disembarkation and cannot wait for another scan.
    if(!passenger && world?.parkingPendingAt?.(x,z))return;
    // Use the same parked-car mask for planning and stepping. Otherwise
    // two arrivals on opposite sides of a van can wait there indefinitely.
    if(!walkCell(x,z))return;
    const speed=walkSpeed(id,VARIANTS[vi].speed||1.1);
    let path;
    if(cl===2 && !passenger && !stop && zn!==6+SHOREP && zn!==lidoZone){
      const items=wtAt(x,z).bi[(Math.floor(z/BM)&7)*8+(Math.floor(x/BM)&7)];
      if(items && onMinorRoad(x,z,items))path=pavementWalk(id,x,z,pavedCell,BM,speed,pause);
    }
    if(!path){
      // Choose by the permanent origin, never the observer or live cars.
      const prefer=cl===1 && !passenger && !stop;
      path=walkPath(id,x,z,walkCell,BM,speed,pause,true,prefer);
      if(prefer)path.preferPavement=true;
    }
    if (path.travel < .9) return;
    path=streetRoute(path);
    if (passenger) {
      path.exitAt=passenger.start;
      if (streetTime>path.exitAt+path.travel) return;
    }
    // Whoever is out with friends stops longer, and everybody turns to the others.
    if (!passenger && !stop) {
      const company=friends(id,VARIANTS[vi].id,dark), mask=path.pavement?pavedCell:walkCell;
      const first=company && besidePath(path,1,mask,BM);
      if (first) {
        path.side=first.side; path.place=0;
        path.party=company>1 && besidePath(path,2,mask,BM) ? 3 : 2;
        repace(path,id,chatPause(id));
        path.look=lookIn(path);
      }
    }
    walkTarget(path);
    if (!walkCell(walkPose.x,walkPose.z)) return;
    if (full) removeAt(farSlots[--farCount]);
    const i = addAgent(walkPose.x,walkPose.z,path.pavement?1:cl,zn,true,walkPose.h,0,vi);
    streetIds[i] = id; streetPaths[i] = path; streetSlots.set(id,i);
    path.night = streetNight;
    path.dayAdmission=day;
    path.nightAdmission=night;
    path.parkingVersion=parkingVersion(x,z);
    if (!path.party) path.pause = pause;
    if (path.party) { PARTY[i]=path.party; PLACE[i]=0; CREW[i]=id; }
    path.strideOffset=roll(id,14);
    path.airRemainder=0;
    if (stop) {
      path.look = Math.atan2(stop.x-x,stop.z-z);
      path.seat = (stop.k==='bench'||stop.k==='fountain'||stop.k==='monument') && VARIANTS[vi].sit && roll(id,18)<.5;
    }
    DYE[i] = LPC ? sharedDye(VARIANTS[vi].id, id&3) : 0;
    BUS[i] = bus ? 1 : 0;
    BRI[i] = .92+roll(id,11)*.16; SIZE[i] = .96+roll(id,12)*.08;
    V0[i] = path.speed;
    if (path.party) meetFriends(id,path,i);
  }

  // The friends of someone just met, or one of them who comes back after being
  // knocked over or left behind. Same walk, same clock, a shoulder to the side.
  function meetFriends(id,lead,i) {
    for (let k=1;k<lead.party;k++) {
      const fid=friendId(id,k);
      if (streetSlots.has(fid) || boardedUntil.has(fid) || LEAVE[i]>=0 || N.n>=Math.min(quality.cap,CAP)) continue;
      // Never two of the same face and haircut side by side, as long as there is another to pick.
      const mine=VARIANTS[VAR[i]].id, pool=circle(mine);
      let vi;
      for (let n=0;n<5;n++) {
        const list=castOf(pool[Math.floor(roll(fid,70+n)*pool.length)]);
        vi=list[Math.floor(roll(fid,44)*list.length)];
        if (vi!==undefined && lookIndex(VARIANTS[vi].id,fid)!==lookIndex(mine,id)) break;
      }
      if (vi===undefined || staysIn(fid,VARIANTS[vi].id,WX.precip||0)) continue;
      if (!atlas.farDone[vi]) { atlas.prioritise(vi); continue; }
      const {x,z,dx,dz,h,travel,period,speed,phase,pause,preferPavement,pavement,side,party}=lead;
      const base={x,z,dx,dz,h,travel,period,speed,phase,pause,preferPavement,pavement,side,party};
      const beside=besidePath(base,k,pavement?pavedCell:walkCell,BM);
      if (!beside) continue;
      const path=streetRoute(beside);
      path.look=lookIn(path); path.base=base; path.lead=id;
      walkTarget(path);
      if (!walkCell(walkPose.x,walkPose.z)) continue;
      const j=addAgent(walkPose.x,walkPose.z,CLS[i],ZN[i],true,walkPose.h,0,vi);
      streetIds[j]=fid; streetPaths[j]=path; streetSlots.set(fid,j);
      path.night=lead.night; path.dayAdmission=lead.dayAdmission; path.nightAdmission=lead.nightAdmission;
      path.parkingVersion=parkingVersion(lead.x,lead.z);
      path.strideOffset=roll(fid,14); path.airRemainder=0;
      PARTY[j]=party; PLACE[j]=k; CREW[j]=id;
      DYE[j]=LPC ? sharedDye(VARIANTS[vi].id,fid&3) : 0;
      BRI[j]=.92+roll(fid,11)*.16; SIZE[j]=.96+roll(fid,12)*.08; V0[j]=speed;
    }
  }
  const castIds=new Map(), castOf=id=>{ let l=castIds.get(id); if(!l) castIds.set(id,l=variantsOf(id)); return l; };
  // Parked cars turned up and the walk goes another way: friends follow the one they are with.
  function replan(i,path) {
    const mask=path.pavement?pavedCell:walkCell;
    if (!path.base) {
      if (!refreshWalk(streetIds[i],path,mask,BM)) return false;
      if (path.party) path.look=lookIn(path);
      return true;
    }
    if (!refreshWalk(path.lead,path.base,mask,BM)) return false;
    const next=besidePath(path.base,path.place,mask,BM);
    if (!next) { if (LEAVE[i]<0 && !walkerWatched(X[i],Z[i],car,streetViewers,35)) LEAVE[i]=1; return false; }
    for (const key of ['x','z','dx','dz','h','travel','period','phase']) path[key]=next[key];
    path.look=lookIn(path); path.returnTo={x:path.x,z:path.z};
    return true;
  }

  function followWalk(i, path) {
    const dt = stepOf[0];
    if (path.exitAt!==undefined && streetTime>path.exitAt+path.travel && LEAVE[i]<0 && recoveringUntil[i]<=AGE[i]) LEAVE[i]=1;
    walkTarget(path);
    if (!path.escape && !path.returnTo &&
        (path.sideStep || ((car.onFoot || peerBodies.length) &&
         Math.abs(walkPose.x-car.x)<30 && Math.abs(walkPose.z-car.z)<30))) {
      const local = car.onFoot && Math.abs(car.footY-Y[i])<1.6 ? car : null;
      stepAside(walkPose,path,streetIds[i],local,peerBodies,dt,walkCell);
    }
    const dx = walkPose.x-X[i], dz = walkPose.z-Z[i], dd = dx*dx+dz*dz;
    if(path.escape){
      const a=path.escape, rx=a.x-X[i], rz=a.z-Z[i], distance=Math.hypot(rx,rz);
      const step=Math.min(distance,dt*2.8);
      if(distance>.01 && step>0 && !walkCell(X[i],Z[i])){
        const nx=X[i]+rx*step/distance,nz=Z[i]+rz*step/distance;
        if(cell(nx,nz)){
          X[i]=nx;Z[i]=nz;V[i]=step/dt;ST[i]=WALK;POSEF[i]=0;
          TH[i]+=clamp(angDiff(Math.atan2(rx,rz),TH[i]),-6*dt,6*dt);
          PH[i]+=step/STRIDE[VAR[i]];
          return;
        }
      }
      path.escape=null;
    }
    // The clock keeps going while a walker tumbles. Catch up on foot.
    // Around a corner retrace the impact to the route first.
    // Finish the connector before aiming down the timetable again. Even a
    // few centimetres of lateral error can put the next step inside a wall.
    if (path.returnTo && dd<.25) path.returnTo=null;
    if (path.returnTo) {
      const a=path.returnTo;
      const rx=a.x-X[i], rz=a.z-Z[i], d=Math.hypot(rx,rz);
      if (d>.005) {
        const step=Math.min(d,dt*runSpeed(who(i),3.4));
        const nx=X[i]+rx*step/d, nz=Z[i]+rz*step/d;
        if (walkCell(nx,nz)) {
          X[i]=nx;Z[i]=nz;V[i]=step/dt;ST[i]=WALK;POSEF[i]=0;
          TH[i]+=clamp(angDiff(Math.atan2(rx,rz),TH[i]),-6*dt,6*dt);
          PH[i]+=step/STRIDE[VAR[i]]; return;
        }
      }
      path.returnTo=null;
    }
    const pace = dd<.12 ? 0 : runSpeed(who(i),3.6);
    const k = dd<.12 ? 1 : Math.min(1,dt*pace/Math.sqrt(dd));
    const x = X[i]+dx*k, z = Z[i]+dz*k;
    spot[0]=x; spot[1]=z;
    if (!maskIn(true)) {
      V[i]=0; ST[i]=WAIT;
      path.blocked=(path.blocked||0)+dt;
      // The parking tile can arrive after the walk. Replan only on
      // obstruction, preserving the actor, clock origin and animation.
      if(path.blocked>.25 && streetTime>=(path.retryAt||0)){
        path.retryAt=streetTime+1.5;
        path.escape=parkingExit(X[i],Z[i],walkPose.x,walkPose.z,cell,walkCell);
        if(!replan(i,path) && !path.escape && dd>1 && walkCell(X[i],Z[i])){
          path.returnTo=rejoinWalk(path,X[i],Z[i],walkCell);
        }
      }
      if (path.blocked>.65 && LEAVE[i]<0 && recoveringUntil[i]<=AGE[i] && !walkerWatched(X[i],Z[i],car,streetViewers,35)) LEAVE[i]=1;
      return;
    }
    path.blocked=0;
    X[i]=x; Z[i]=z;
    const stopped = k===1 && walkPose.v===0;
    POSEF[i]=stopped && path.seat ? POSE_SIT : 0;
    const h = k<1 ? Math.atan2(dx,dz) : stopped && path.look!==undefined ? path.look+(path.seat?Math.PI:0) : walkPose.h;
    THT[i]=h; TH[i]+=clamp(angDiff(h,TH[i]),-6*dt,6*dt);
    V[i]=k<1 ? pace : walkPose.v; ST[i]=V[i]?WALK:IDLE;
    PH[i]=k<1 ? PH[i]+V[i]*dt/STRIDE[VAR[i]] : path.strideOffset+walkPose.stride/STRIDE[VAR[i]];
    if ((STEER[i]-=dt)<=0) {
      STEER[i]=.55;
      SHT[i]=inSun(x,z);
      // A previously clear route can be valid yet different from the
      // winner on a late join. Inspect its own block on the staggered
      // steering tick. Bound the replan work when a whole tile arrives.
      if(refreshBudget && path.exitAt===undefined && !path.returnTo && !path.escape){
        const version=path.base ? parkingVersion(path.base.x,path.base.z) : parkingVersion(path.x,path.z);
        if(version>=0 && version!==path.parkingVersion){
          refreshBudget--;
          path.parkingVersion=version;
          replan(i,path);
        }
      }
      // It pours and there is no umbrella: home, once nobody is looking.
      if (WX.precip>.05 && path.exitAt===undefined && LEAVE[i]<0 && recoveringUntil[i]<=AGE[i] &&
          staysIn(streetIds[i],VARIANTS[VAR[i]].id,WX.precip) && !walkerWatched(X[i],Z[i],car,streetViewers,14)) LEAVE[i]=1;
      if (path.night!==streetNight && path.exitAt===undefined && LEAVE[i]<0 && recoveringUntil[i]<=AGE[i]){
        const chance=streetNight ? path.nightAdmission : path.dayAdmission;
        if(roll(path.lead||streetIds[i],6)<chance*streetDensity)path.night=streetNight;
        else if(!walkerWatched(X[i],Z[i],car,streetViewers,20))LEAVE[i]=1;
      }
    }
  }

  function addAgent(x, z, cl, zn, atIdle, face, tmr, exact = -1) {
    const vi = exact >= 0 ? exact : pickVariant(zn); if (vi < 0) return -1;
    const i = N.n++, look = exact >= 0 ? exact : outfit(i, vi, x, z), v = VARIANTS[look]; UID[i] = ++uidN; looks[i]=0; DIR[i] = 0;
    BUS[i] = 0; if (exact >= 0) DYE[i] = 0; PARTY[i] = PLACE[i] = CREW[i] = MATE[i] = CHAT[i] = 0;
    X[i] = x; Z[i] = z; Y[i] = groundY(x, z) + (raisedMask(x, z) ? CURB : 0); VAR[i] = look; ZN[i] = zn; CLS[i] = cl; LEAVE[i] = -1; MIR[i] = 0;
    TH[i] = atIdle ? face : bestHeading(x, z, Math.random() * TAU, [0, 0.4, -0.4, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.1], 8, GP[zn]);
    THT[i] = TH[i]; NUDGE[i] = 0; V[i] = 0; V0[i] = baseSpeed(i); PH[i] = Math.random(); AGE[i] = !started || jumpedNow ? 5 : 0;
    VX[i] = VZ[i] = VY[i] = HOP[i] = ROLL[i] = 0; RD[i] = 1; recoveringUntil[i] = comeback[i] = SLAPPED[i] = 0; RX[i] = 0; RXT[i] = 0; BMP[i] = 0; ACT[i] = 0; POSEF[i] = 0; GT[i] = rand(2, 16); EYC[i] = rand(0, 4); TMR[i] = atIdle ? tmr : 0; STEER[i] = Math.random() * 0.1; TRAV[i] = 0; NEXTT[i] = rand(10, 35);
    SHC[i] = SHT[i] = inSun(x, z); BRI[i] = rand(0.92, 1.08); SIZE[i] = rand(0.96, 1.04); REACT[i] = -1; WAITT[i] = 0; TFLY[i] = 0;
    ST[i] = atIdle ? IDLE : WALK; TICK[i] = (Math.random() * 5) | 0; ACC[i] = Math.random() * 0.1;
    if (!atIdle) V[i] = V0[i];
    return i;
  }

  // expected crowd from the density map over the walkable area around the camera
  function estimateTarget() {
    const R = quality.R; let sum = 0; const S = 56;
    for (let k = 0; k < S; k++) {
      const a = Math.random() * TAU, r = R * Math.sqrt(Math.random()), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, c = cell(x, z);
      if (c) sum += densAt(x, z) * (c === 2 ? GK[zoneCode(x, z)] : c === 3 ? 0.5 : 1);
    }
    const alt = camera.position.y - groundY(cx, cz), altK = clamp(1 - (alt - 40) / 200, 0.4, 1);
    return Math.min(quality.cap, Math.round(sum / S * Math.PI * R * R * altK * 1.8 * (1 - 0.3 * (WX.precip || 0))));
  }

  // ======================================================================== the street's mind (Living streets, phases 0 and 1)
  // A reaction pauses what someone is doing, plays out and lets them go back to it: RX the kind, RXT the seconds left, (RXX, RXZ) what it is to.
  // Traits by cast type (bold, temper, nosy, 0..1) pick the answer, so the same slap sends a tourist running, a nonna to her knees, a ragazzo looking for you.
  // Events find people (stimulus asks only who is within its radius), so nobody checks every event. On foot you are a person among people: they keep
  // 0.55 m from you, look at you now and then, and a bump at a jog or a run makes them stumble and answer back.
  const R_FLEE = 1, R_GAWK = 2, R_FILM = 3, R_COWER = 4, R_LOOK = 5, R_EYE = 6, R_FOLLOW = 7;   // R_FOLLOW: a kid tagging along behind you (phase 3)   // R_LOOK: at something that happened; R_EYE: at you, following you with the eyes
  const TRAITS = { nonna: [0.5, 0.8, 0.9], nonno: [0.4, 0.6, 0.8], nonno_gilet: [0.4, 0.6, 0.8], tifoso_nonno: [0.5, 0.7, 0.6], kid: [0.3, 0.3, 0.9], tifoso_kid: [0.3, 0.3, 0.9], scuola: [0.3, 0.3, 0.8],
    ragazzo: [0.8, 0.8, 0.6], hooded: [0.9, 0.8, 0.5], tuta: [0.9, 0.9, 0.5], nightboy: [0.7, 0.7, 0.6], teen: [0.6, 0.6, 0.8], tifoso: [0.8, 0.8, 0.6], tifosa: [0.6, 0.7, 0.7], skinny: [0.6, 0.7, 0.6],
    coppola: [0.6, 0.6, 0.7], macellaio: [0.8, 0.8, 0.5], pescivendolo: [0.8, 0.8, 0.6], fruttivendolo: [0.7, 0.7, 0.6], vendor: [0.6, 0.6, 0.6], carrettiere: [0.7, 0.8, 0.5], metal: [0.7, 0.5, 0.5], amico: [0.7, 0.6, 0.6],
    tourist: [0.2, 0.2, 0.9], suora: [0.1, 0.1, 0.5], priest: [0.2, 0.2, 0.6], suit: [0.3, 0.5, 0.4], signora: [0.3, 0.6, 0.8], mamma: [0.4, 0.7, 0.7], shopper: [0.3, 0.4, 0.7], glam: [0.3, 0.5, 0.7], nightgirl: [0.4, 0.5, 0.8],
    couple: [0.4, 0.4, 0.7], jogger: [0.5, 0.5, 0.3], dogwalker: [0.4, 0.5, 0.6], cameriere: [0.5, 0.5, 0.7], wanderer: [0.4, 0.4, 0.5] };
  const traitOf = id => TRAITS[id] || TRAITS[id.replace(/\d+$/, '')] || TRAITS[id.split('_')[0]] || TRAITS[id.replace(/\d*_.*$/, '')] || [0.4, 0.4, 0.6];
  const NV = VARIANTS.length, BOLD = F(NV), TEMPER = F(NV), NOSY = F(NV), CALM = U(NV), PHONE = U(NV), NONNA = U(NV), KIDF = U(NV);
  for (let v = 0; v < NV; v++) {
    const s = VARIANTS[v], id = s.id || '', t = traitOf(id); BOLD[v] = t[0]; TEMPER[v] = t[1]; NOSY[v] = t[2];
    CALM[v] = s.chair || s.pair || /^(wheelchair|healed|chair_empty|dj|founder|motorin|carabiniere|vigile|swim|beach|shaka)/.test(id) ? 1 : 0;   // only ever look: riders, chairs, the law, the bathers, the guests
    PHONE[v] = s.phone || /^(teen|nightgirl|nightboy|ragazzo|tourist|glam|scuola)/.test(id) ? 1 : 0; NONNA[v] = /^(nonna|nonno)/.test(id) ? 1 : 0; KIDF[v] = /^(kid|tifoso_kid|scuola)/.test(id) ? 1 : 0;
  }
  const baseSpeed = i => walkSpeed(who(i),VARIANTS[VAR[i]].speed || 1.1);
  const yell = (i, text) => env.shout?.(X[i], Y[i] + 1.9, Z[i], text, follow(i));   // no text: a line of the place, or an insult (src/streetlife/shouts.js)
  function react(i, kind, x, z, t) {
    if (ST[i] >= DODGE || VAR[i] === WCV || VAR[i] === HEALV) return false;
    if (!RX[i]) { RXW[i] = ST[i] === WALK ? 1 : 0; RXH[i] = THT[i]; }
    RX[i] = kind; RXT[i] = t; RXX[i] = x; RXZ[i] = z; STEER[i] = 0; ACT[i] = 0; POSEF[i] = 0;
    if (kind === R_FLEE) { ST[i] = WALK; V0[i] = runSpeed(who(i),3.4); THT[i] = Math.atan2(X[i] - x, Z[i] - z); WAITT[i] = -6; }
    else { ST[i] = IDLE; TMR[i] = t + 1; THT[i] = Math.atan2(x - X[i], z - Z[i]); }
    return true;
  }
  function calmDown(i) {
    const k = RX[i]; RX[i] = 0; RXT[i] = 0;
    if (k === R_FLEE || k === R_FOLLOW) { V0[i] = baseSpeed(i); if (k === R_FLEE || ST[i] !== IDLE) return; ST[i] = WALK; THT[i] = TH[i] + rand(-1, 1); return; }
    if (ST[i] !== IDLE) return;
    if (RXW[i] || k === R_GAWK || k === R_FILM || k === R_COWER) { ST[i] = WALK; V0[i] = baseSpeed(i); THT[i] = RXW[i] ? RXH[i] : TH[i] + rand(-0.8, 0.8); STEER[i] = 0; }
    else TMR[i] = rand(0.5, 3);
  }
  // slapped or bumped, someone bold and hot-headed comes back for a slap of their own (src/sciarra/brawl.js plays them as a scripted fighter: one slap back, then off). Light on purpose, the real fights are a design of their own.
  let grudgeT = 0, eyeT = 0;
  // sure: the quarter's odds were rolled here already (afterSlap), so the Sciarra's runway takes it up without a roll of its own (src/sciarra/sfida.js)
  function grudge(i, cause) {
    if (grudgeT > 0 || CALM[VAR[i]] || !car.onFoot) return false;
    const e = new CustomEvent('pd-grudge', { detail: { v: VAR[i], x: X[i], z: Z[i], appearanceId:who(i), size:SIZE[i], streetId:streetIds[i], ok: false, sure: true, retaliation: cause === 'slap' } }); dispatchEvent(e);
    if (!e.detail.ok) return false;
    if (streetIds[i]) boardedUntil.set(streetIds[i],streetTime+20);
    grudgeT = 6; AGE[i] = -999; LEAVE[i] = -1; RX[i] = 0; return true;
  }
  // something happened at (x, z): who is within r and can see it answers by their traits. kind: 'slap' | 'crash'. skip: the one it happened to
  const stimT = { slap: 0, crash: 0, horn: 0 };
  function stimulus(kind, x, z, r = 15, skip = -1) {
    if (!(kind in stimT) || stimT[kind] > 0) return; stimT[kind] = 0.8;
    const r2 = r * r; let n = 0;
    for (let i = 0; i < N.n && n < 10; i++) {
      if (i === skip || ST[i] >= DODGE || RX[i] === R_FLEE) continue;
      const dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz; if (d2 > r2) continue;
      const v = VAR[i], d = Math.sqrt(d2), u = Math.random();
      if (CALM[v]) { if (u < 0.5) react(i, R_LOOK, x, z, rand(1.5, 3)); n++; continue; }
      // Close witnesses first get clear of the debris. Further away, the
      // usual curious bystanders can stop to watch or film as before.
      if (kind === 'crash' && d < 7 - 2 * BOLD[v]) {
        react(i, R_FLEE, x, z, 1.3 + 1.6 * (1 - BOLD[v]) + u);
        if (n === 0 && u < TEMPER[v]) yell(i, 'Talìa unni vai!');
        n++; continue;
      }
      if (kind === 'slap' && d < 9 && BOLD[v] * TEMPER[v] > 0.55 && u < 0.3 * streetOdds(x, z).back / 0.5 && grudge(i, 'slap')) { n++; continue; }   // a bystander steps in: more often the rougher the quarter
      if (BOLD[v] < 0.35 && u < 0.75) react(i, NONNA[v] && u < 0.35 ? R_COWER : R_FLEE, x, z, rand(3, 6));
      else if (NOSY[v] > 0.55 && u < 0.85) react(i, PHONE[v] && u < 0.45 ? R_FILM : R_GAWK, x, z, rand(4, 9));
      else react(i, R_LOOK, x, z, rand(1.5, 3));
      if (u < 0.15 && n < 3) yell(i);
      n++;
    }
  }
  // A tap should always read on screen. Pick the people actually in
  // the lane first, then the nearest witnesses, independent of slot order.
  function hearHorn({detail:d}) {
    if (d?.first===false) return;
    if (stimT.horn>0 || !Number.isFinite(d?.x) || !Number.isFinite(d.z)) return;
    const {x,z,th=car.th}=d, fx=Math.sin(th), fz=Math.cos(th);
    const floor=groundY(x,z)+(d.th==null ? car.deck||0 : 0);
    const near=[];
    function consider(i,guest,dx,dz,y,id) {
      const d2=dx*dx+dz*dz;
      if (d2>18**2 || Math.abs(y-floor)>2.5) return;
      const along=dx*fx+dz*fz, side=dx*fz-dz*fx;
      if (along<-.5 && d2>6**2) return;
      const clearLane=!guest && along>0 && along<11 && Math.abs(side)<1.9;
      near.push({i,guest,id,side,clearLane,score:d2+(clearLane?0:400)});
    }
    for(let i=0;i<N.n;i++) {
      if(ST[i]>=DODGE || RX[i]===R_FLEE || RX[i]===R_COWER || LEAVE[i]>=0 || VAR[i]===WCV || VAR[i]===HEALV) continue;
      consider(i,null,X[i]-x,Z[i]-z,Y[i],who(i));
    }
    for(const c of scripted.values()) if(slappable(c) && !c.fight && c.state==='stand')
      consider(-1,c,c.x-x,c.z-z,c.y,c.appearanceId??c.id);
    near.sort((a,b)=>a.score-b.score || a.id-b.id);
    if (!near.length) return;
    stimT.horn=2.2;
    for(let n=0;n<Math.min(6,near.length);n++) {
      const {i,guest,id,side,clearLane}=near[n];
      const reply=roll(id,94)<.5 ? 'Chi suoni?!' : 'Amunì, passu!';
      if(guest) {
        face(guest.id,x,z);
        guest.hornUntil=scriptClock+1.15;
        if(!n) env.shout?.(guest.x,guest.y+1.9,guest.z,reply);
        continue;
      }
      if(!react(i,R_LOOK,x,z,1.15+roll(id,95)*.45)) continue;
      if(!n) yell(i,reply);
      const sign=Math.abs(side)>.08 ? Math.sign(side) : roll(id,96)<.5 ? -1 : 1;
      const sx=fz*sign, sz=-fx*sign;
      if(clearLane && !CALM[VAR[i]] && canHop(X[i],Z[i],sx,sz)) {
        ST[i]=DODGE; TMR[i]=0; V[i]=0; REACT[i]=-2;
        VX[i]=sx*3.7; VZ[i]=sz*3.7;
        TH[i]=THT[i]=Math.atan2(sx,sz);
      } else if(!n || TEMPER[VAR[i]]>.55) comeback[i]=1.15;
    }
  }
  addEventListener('pd-horn',hearHorn);
  addEventListener('pd-remote-horn',hearHorn);
  // on foot you came at them at a jog or a run: a stumble, then they answer by temper (a look, an insult, or a slap back)
  function bump(i, nx, nz) {
    BMP[i] = 3; const v = VAR[i], u = Math.random();
    car.vx *= 0.55; car.vz *= 0.55; sfx('bonk', 0.5);
    if (CALM[v] || VAR[i] === WCV || VAR[i] === HEALV) return;
    if (BOLD[v] * TEMPER[v] > 0.6 && u < 0.35 * streetOdds(X[i], Z[i]).back / 0.5 && grudge(i, 'bump')) return;
    if (!RX[i]) { RXW[i] = ST[i] === WALK ? 1 : 0; RXH[i] = THT[i]; }
    ST[i] = DODGE; TMR[i] = 0.25; VX[i] = nx * 2.4; VZ[i] = nz * 2.4; TH[i] = THT[i] = Math.atan2(-nx, -nz); V[i] = 0; REACT[i] = -2;
    RX[i] = R_EYE; RXT[i] = rand(1.8, 3); RXX[i] = car.x; RXZ[i] = car.z;
    if (u < 0.35 + 0.5 * TEMPER[v]) yell(i);
  }
  // back on their feet after your slap: by the quarter's temper (src/city/danger.js streetOdds) they come back at you (the runway to a Sciarra), run off shouting, and the
  // faint-hearted near them with them, or give you a look and an insult. The elderly and the children never come back; in a quiet quarter almost everybody runs.
  function afterSlap(i) {
    SLAPPED[i] = 0; const v = VAR[i], u = Math.random();
    if (!car.onFoot || CALM[v]) return;
    const o = streetOdds(X[i], Z[i]), meek = NONNA[v] || KIDF[v];
    if (!meek && u < o.back && hyp2(car.x - X[i], car.z - Z[i]) < 16 && grudge(i, 'slap')) return;
    if (meek || u < o.back + o.run) {
      react(i, R_FLEE, car.x, car.z, rand(6, 9)); V0[i] = runSpeed(who(i),4.6);
      for (let j = 0, n = 0; j < N.n && n < 3; j++) {   // and a few of the faint-hearted round them go with them
        if (j === i || ST[j] >= DODGE || RX[j] === R_FLEE || CALM[VAR[j]] || BOLD[VAR[j]] > 0.5 || hyp2(X[j] - X[i], Z[j] - Z[i]) > 7 || Math.random() > o.run) continue;
        react(j, R_FLEE, car.x, car.z, rand(4, 7)); n++;
      }
      return;
    }
    react(i, R_EYE, car.x, car.z, rand(1.5, 2.5));
  }
  // every quarter second on foot: someone within 6 m who has you in front of them may look at you for a moment; a kid may tag along behind you (phase 3);
  // stand still next to someone and they turn to you, and in a market a vendor calls out their wares
  // a chat: stand next to someone and they greet you; keep standing there and they say a couple more things, then goodbye (street-talk.js). Walk off and it ends.
  // Walking past, a nonna, a nonno or a vendor may say hello.
  let standT = 0, talkT = 0, talkI = -1, talkWho = 0, talkStep = 0, greetT = 0;
  const TK = VARIANTS.map(sp => talkKind(sp.id || ''));
  function noticeWalker() {
    let followN = 0; for (let i = 0; i < N.n; i++) if (RX[i] === R_FOLLOW) followN++;
    if (greetT > 0) greetT -= 0.25;
    if (talkI >= 0) {
      const i = talkI;
      if (i >= N.n || UID[i] !== talkWho || ST[i] >= DODGE || RX[i] === R_FLEE || standT < 0.2 || hyp2(X[i] - car.x, Z[i] - car.z) > 3.2) talkI = -1;
      else if (talkT <= 0) {
        talkStep++; EYC[i] = 30; react(i, R_EYE, car.x, car.z, 4); yell(i, talkLine(TK[VAR[i]], talkStep, hourNow, WX.precip)); talkT = 3.8;
        if (talkStep >= 3) { talkI = -1; talkT = 8; greetT = 6; }
      } else if (RX[i] === R_EYE) { RXT[i] = Math.max(RXT[i], 1); RXX[i] = car.x; RXZ[i] = car.z; }
    }
    if (talkI < 0 && standT > 1.2 && talkT <= 0) {
      const fx = Math.sin(car.th), fz = Math.cos(car.th); let best = -1, bd = 2.2 * 2.2;
      for (let i = 0; i < N.n; i++) {
        if (ST[i] >= DODGE || CALM[VAR[i]] || RX[i] === R_FLEE) continue;
        const dx = X[i] - car.x, dz = Z[i] - car.z, d2 = dx * dx + dz * dz; if (d2 < bd && dx * fx + dz * fz > 0) { bd = d2; best = i; }
      }
      if (best >= 0) { talkT = 3.8; talkI = best; talkWho = UID[best]; talkStep = 0; greetT = 6; EYC[best] = 30; react(best, R_EYE, car.x, car.z, 4); const l = TK[VAR[best]] === 'vendor' && Math.random() < 0.5 ? placeLine(X[best], Z[best]) : null; yell(best, l || talkLine(TK[VAR[best]], 0, hourNow)); }
    }
    for (let i = 0; i < N.n; i++) {
      if (RX[i] || ST[i] >= DODGE || ST[i] === WAIT || EYC[i] > 0) continue;
      const dx = car.x - X[i], dz = car.z - Z[i], d2 = dx * dx + dz * dz; if (d2 > 36 || d2 < 0.4) continue;
      if (Math.sin(TH[i]) * dx + Math.cos(TH[i]) * dz < 0) continue;   // you are behind them
      if (Math.random() > (ST[i] === WALK ? 0.1 : 0.2) * (0.5 + NOSY[VAR[i]])) continue;
      EYC[i] = rand(10, 20);
      if (KIDF[VAR[i]] && followN < 3 && Math.random() < 0.35) { react(i, R_FOLLOW, car.x, car.z, rand(12, 25)); followN++; }
      else {
        react(i, R_EYE, car.x, car.z, rand(1.2, 2.6));
        const k = TK[VAR[i]]; if (greetT <= 0 && talkI < 0 && d2 < 16 && (k === 'nonna' || k === 'nonno' || k === 'vendor') && Math.random() < 0.4) { greetT = 7; yell(i, talkLine(k, 0, hourNow)); }
      }
    }
  }

  // ======================================================================== the street's day (Living streets, phase 2)
  // Now and then (at the moments a walker would pick a side street) someone goes somewhere on purpose: a coffee at a bar, a look in a shop window, the bus stop,
  // the steps of a monument or a fountain (the young sit on them), a bench, or a chat with someone standing nearby. The places are the tile's own points (idleAt),
  // weighed by the hour and the rain, so mornings fill the bars, afternoons the benches and the shops, and shops are shut at lunch and at night.
  const SPOTK = { cafe: 1, bench: 2, busstop: 3, fountain: 4, monument: 5, shop: 7 }, K_CHAT = 6;
  let rainK = 1; const spotTmp = [];
  const TOUR = U(NV), YOUNG = U(NV), FRIEND = F(NV);
  const POINTS = U(NV); VARIANTS.forEach((sp, v) => { POINTS[v] = EXTRA_POSE(sp) === 'point' ? 1 : 0; });   // vendors have a pointing cell (pose 5): used when they call out to you
  for (let v = 0; v < NV; v++) { const id = VARIANTS[v].id || ''; TOUR[v] = /^tourist/.test(id) ? 1 : 0; YOUNG[v] = /^(teen|ragazz|nightg|nightb|scuola|kid|metal|tuta|hooded|glam|amico)/.test(id) ? 1 : 0; FRIEND[v] = TOUR[v] ? 0.2 : Math.min(1, 0.4 + NOSY[v] * 0.6); }
  function spotWeight(k, v) {
    const h = hourNow === null ? 12 : ((hourNow % 24) + 24) % 24, wet = WX.precip || 0;
    switch (k) {
      case 1: return (h >= 7 && h < 11 ? 1 : h >= 17.5 && h < 21.5 ? 0.9 : h >= 6 && h < 24 ? 0.35 : 0.1) * (1 + wet);
      case 2: return (h >= 15 && h < 20 ? 1 : h >= 9 && h < 13 ? 0.6 : 0.25) * (1 - 0.85 * wet) * (TOUR[v] ? 0.6 : 1);
      case 3: return (h >= 6 && h < 22.5 ? 0.7 : 0.06) * (1 + 0.5 * wet);
      case 4: case 5: return (h >= 10 && h < 19 ? 0.6 : 0.25) * (TOUR[v] ? 2.2 : YOUNG[v] ? 1.2 : 0.6) * (1 - 0.8 * wet);
      case 7: return ((h >= 9 && h < 13.5) || (h >= 16.5 && h < 20) ? 0.8 : 0.03) * (1 + 0.5 * wet);
    }
    return 0;
  }
  // a walker at a decision point: go somewhere? true when a goal was set
  function plan(i, x, z) {
    if (Math.random() > 0.45) return false;
    const v = VAR[i]; if (CALM[v] || VAR[i] === WCV || VAR[i] === HEALV) return false;
    if (Math.random() < 0.3 * FRIEND[v]) {   // a chat with someone standing near
      let best = -1, bd = 36;
      for (let j = 0; j < N.n; j++) {
        if (j === i || PARTY[j] > 1 || ST[j] !== IDLE || RX[j] || ACT[j] === 1 || CALM[VAR[j]] || BUS[j]) continue;
        const dx = X[j] - x, dz = Z[j] - z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = j; }
      }
      if (best >= 0) {
        const d = Math.sqrt(bd) || 1, gx = X[best] + (x - X[best]) / d * 0.95, gz = Z[best] + (z - Z[best]) / d * 0.95;
        if (walkCell(gx, gz)) {
          ACT[i] = 1; GKND[i] = K_CHAT; GX[i] = gx; GZ[i] = gz; FX[i] = X[best]; FZ[i] = Z[best]; GT[i] = 12; POSEF[i] = 0;
          ACT[best] = 2; GKND[best] = K_CHAT; FX[best] = gx; FZ[best] = gz; TMR[best] = Math.max(TMR[best], rand(12, 30)); POSEF[best] = 0;
          CHAT[i] = UID[i] * 2; CHAT[best] = UID[i] * 2 + 1;
          return true;
        }
      }
    }
    const w = wtAt(x, z); if (!w) return false;
    spotTmp.length = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = w.idle.get(rgk(Math.floor(x / IG) + a, Math.floor(z / IG) + b)); if (l) for (const it of l) spotTmp.push(it); }   // the nine cells around (an item near a cell's edge counts)
    if (!spotTmp.length) return false;
    for (let tries = 0; tries < 4; tries++) {
      const it = spotTmp[(Math.random() * spotTmp.length) | 0], k = SPOTK[it.k] || 0; if (!k) continue;
      if (hyp2(it.x - x, it.z - z) > 22 || Math.random() > spotWeight(k, v)) continue;
      const r0 = k === 7 ? 1.0 : k === 2 ? 0.9 : k === 3 ? 0.8 : k === 1 ? 1.0 : 1.5, r1 = k === 7 ? 1.7 : k === 2 ? 1.5 : k === 3 ? 2.2 : k === 1 ? 2.4 : 3.2;
      for (let a = 0; a < 12; a++) {   // the point is often inside the building (a bar, a shop): look further out as the tries go on
        const b = Math.random() * TAU, d = rand(r0, r1) + a * 0.35, gx = it.x + Math.cos(b) * d, gz = it.z + Math.sin(b) * d, gc = walkCell(gx, gz);
        if (gc !== 1 && gc !== 2) continue;
        ACT[i] = 1; GKND[i] = k; GX[i] = gx; GZ[i] = gz; FX[i] = it.x; FZ[i] = it.z; GT[i] = 20; POSEF[i] = 0;
        return true;
      }
    }
    return false;
  }
  function arrive(i) {
    const k = GKND[i], v = VAR[i];
    if (k === K_BOARD) {
      if (sharing && streetIds[i]) boardedUntil.set(streetIds[i],streetTime+14);
      ACT[i] = 0; AGE[i] = -999; return;
    }   // on the bus: gone (the despawn pass takes them)
    ACT[i] = 2; ST[i] = IDLE; STEER[i] = 0;
    TMR[i] = k === 1 ? rand(8, 25) : k === 2 ? rand(12, 45) : k === 3 ? rand(15, 60) : k === 7 ? rand(4, 12) : k === K_CHAT ? rand(10, 28) : rand(6, 20);
    THT[i] = Math.atan2(FX[i] - X[i], FZ[i] - Z[i]);
    if (k === 3) BUS[i] = 1;
    POSEF[i] = (k === 4 || k === 5) && YOUNG[v] && Math.random() < 0.55 ? POSE_SIT : k === 2 && Math.random() < 0.5 ? POSE_SIT : 0;   // on the steps, or on the ground by a bench
    if (POSEF[i] === POSE_SIT) THT[i] += Math.PI;   // sitting with their back to it, looking out at the street
  }
  // walking to a goal: aim at it, around what is in the way; false when there is no goal (anymore)
  function goTo(i, x, z, dt10) {
    GT[i] -= dt10;
    const dx = GX[i] - x, dz = GZ[i] - z, d = hyp2(dx, dz);
    const board = GKND[i] === K_BOARD;
    if (d < (board ? 1.2 : 0.6) || (board && GT[i] <= 0 && d < 5)) { arrive(i); return true; }
    if (GT[i] <= 0) { ACT[i] = 0; return false; }
    let t = Math.atan2(dx, dz);
    if (board && d < 5) { THT[i] = t; NUDGE[i] = 0; return true; }   // the last steps off the kerb to the door, straight
    if (!walkCell(x + Math.sin(t) * 1.0, z + Math.cos(t) * 1.0)) t = bestHeading(x, z, t, TURN_OFFS, 4, GP[ZN[i]]);
    THT[i] = t;
    const px = Math.cos(t), pz = -Math.sin(t), l = walkCell(x + px * 0.95, z + pz * 0.95), r = walkCell(x - px * 0.95, z - pz * 0.95);
    NUDGE[i] = !l && r ? -0.4 : l && !r ? 0.4 : Math.abs(NUDGE[i]) > 0.05 ? NUDGE[i] * 0.85 : 0;
    return true;
  }

  // A bus pulls in at a stop (src/traffic/traffic.js 'pd-bus-stop'): whoever waits there within 14 m walks to the front door and gets on, and one or two get off and walk away.
  // The door is on the side of the bus that has the pavement.
  const K_BOARD = 8;
  addEventListener('pd-bus-stop', e => { const d = e.detail; if (d && Number.isFinite(d.x) && hyp2(d.x - car.x, d.z - car.z) < 160) busStop(d); });
  function busStop(d) {
    const shared = sharing && Number.isFinite(d.arrivalMs) && d.streetId!==undefined;
    if (sharing && !shared) return;
    const fx = Math.sin(d.h), fz = Math.cos(d.h);
    let sx = Math.cos(d.h), sz = -Math.sin(d.h);
    const ca = walkCell(d.x + fx * 2.5 + sx * 2.4, d.z + fz * 2.5 + sz * 2.4), cb = walkCell(d.x + fx * 2.5 - sx * 2.4, d.z + fz * 2.5 - sz * 2.4);
    if (cb === 1 && ca !== 1 || !ca && cb) { sx = -sx; sz = -sz; }
    const gx = d.x + fx * 2.5 + sx * 1.6, gz = d.z + fz * 2.5 + sz * 1.6;
    let n = 0;
    const queue=[];
    for (let i = 0; i < N.n; i++) {
      if (!BUS[i] || ST[i] >= DODGE || RX[i] || (X[i] - gx) ** 2 + (Z[i] - gz) ** 2 > 196) continue;
      queue.push(i);
    }
    if (shared) queue.sort((a,b)=>streetIds[a]-streetIds[b]);
    for (const i of queue) {
      if (n===6) break;
      ACT[i] = 1; GKND[i] = K_BOARD; GX[i] = gx; GZ[i] = gz; FX[i] = d.x; FZ[i] = d.z; GT[i] = Math.min(d.t, 9); ST[i] = WALK; V0[i] = Math.max(V0[i], 1.4); POSEF[i] = 0; BUS[i] = 0; n++;
    }
    const chance=shared ? roll(passengerId(d.streetId,d.x,d.z,0),32) : 0;
    const off = shared ? (chance<.3 ? 2 : chance<.75 ? 1 : 0) : Math.random() < 0.75 ? 1 + (Math.random() < 0.4 ? 1 : 0) : 0;
    for (let k = 0; k < off && N.n < CAP; k++) {
      const ox = gx + sx * (1 + k * 0.6) - fx * k * 0.7, oz = gz + sz * (1 + k * 0.6) - fz * k * 0.7, cl = walkCell(ox, oz);
      if (cl !== 1 && cl !== 2) continue;
      if (shared) {
        sharedSpawn(ox,oz,{id:passengerId(d.streetId,d.x,d.z,k),start:d.arrivalMs/1000+k*.55});
        continue;
      }
      const i = addAgent(ox, oz, cl, zoneCode(ox, oz), false, Math.atan2(sx, sz), 0);
      if (i >= 0) { THT[i] = TH[i] = Math.atan2(sx, sz) + rand(-0.6, 0.6); AGE[i] = 5; }
    }
  }
  // A crash of the lapa (a car sent flying, a smashed wall or fence, a hard knock on a wall) is seen by the street like a knocked-over person.
  // A collision may also raise a police event and scrape in the same
  // physics tick. Coalesce them and prefer the actual prop location.
  let scrape0 = 0, impactSeq = hooks.streetImpact?.seq, chaosPending = false;
  addEventListener('pd-chaos', e => {
    const k = e.detail?.kind;
    if (!car.onFoot && (k === 'yeet' || k === 'knock' || k === 'hitcop' || k === 'wall' || k === 'fence')) chaosPending = true;
  });
  function crashWatch() {
    const s = car.scrape || 0, impact = hooks.streetImpact;
    if (impact && impact.seq !== impactSeq) {
      impactSeq = impact.seq;
      if (!car.onFoot) stimulus('crash', impact.x, impact.z, Math.min(22, 9 + impact.speed * .65));
    } else if (!car.onFoot && (chaosPending || (s > 7 && scrape0 <= 7))) {
      stimulus('crash', car.x, car.z, chaosPending ? 22 : 18);
    }
    scrape0 = s; chaosPending = false;
  }

  // ======================================================================== behaviour
  let agents = [], carSpd = 0;
  function trafficNear(x, z, rad) {
    for (let k = 0; k < agents.length; k++) { const a = agents[k], r = (a.r || 1.2) + rad, dx = a.x - x, dz = a.z - z; if (dx * dx + dz * dz < r * r) return true; }
    if (carSpd > 2 && (car.x - x) ** 2 + (car.z - z) ** 2 < (rad + 3.5) ** 2) return true;
    return false;
  }
  function steer(i, dt10) {
    const x = X[i], z = Z[i];
    let cl = walkCell(x, z); CLS[i] = cl;
    if (!cl) { // squeezed into a wall: find the nearest free cell
      for (let d = 0.5; d <= 3; d += 0.5) for (let k = 0; k < 8; k++) { const a = k * TAU / 8, nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d; if (walkCell(nx, nz)) { X[i] = nx; Z[i] = nz; return; } }
      if ((x-car.x)**2+(z-car.z)**2>35**2) AGE[i]=-999;
      else { V[i]=0; STEER[i]=.5; } // wait for the mask or the obstacle to clear
      return;
    }
    if (++TICK[i] % 5 === 0) SHT[i] = inSun(x, z);
    const st = ST[i];
    if (RX[i]) {   // reacting (the street's mind, above): face it, or run from it
      if (RX[i] === R_FOLLOW) {   // tagging along: catch up, stop a couple of metres off, give up if you are long gone
        const dx = car.x - x, dz = car.z - z, d = hyp2(dx, dz);
        if (!car.onFoot || d > 25) { calmDown(i); return; }
        if (d < 2.2) { ST[i] = IDLE; TMR[i] = 9; THT[i] = Math.atan2(dx, dz); return; }
        let t = Math.atan2(dx, dz); if (!walkCell(x + Math.sin(t), z + Math.cos(t))) t = bestHeading(x, z, t, TURN_OFFS, 4, GP[ZN[i]]);
        ST[i] = WALK; THT[i] = t; V0[i] = d > 6 ? 3.2 : 1.6; NUDGE[i] = 0; return;
      }
      if (RX[i] === R_EYE && car.onFoot) { RXX[i] = car.x; RXZ[i] = car.z; }
      if (st === IDLE) { THT[i] = Math.atan2(RXX[i] - x, RXZ[i] - z); return; }
      if (RX[i] === R_FLEE && st === WALK && (TICK[i] & 7) === 0) THT[i] = Math.atan2(x - RXX[i], z - RXZ[i]);
    }
    if (MATE[i] && !RX[i] && !ACT[i] && (st === IDLE || st === WALK) && keepUp(i, x, z)) return;
    if (st === IDLE) {
      TMR[i] -= dt10;
      if (TMR[i] <= 0) { ST[i] = WALK; THT[i] = TH[i] + (Math.random() < 0.5 ? rand(-0.5, 0.5) : Math.PI + rand(-0.6, 0.6)); V0[i] = baseSpeed(i); if (ACT[i]) { ACT[i] = 0; POSEF[i] = 0; BUS[i] = 0; GT[i] = rand(8, 20); } }
      else if (ACT[i] === 2) { if (!POSEF[i]) THT[i] = Math.atan2(FX[i] - x, FZ[i] - z); }   // at a spot: facing it (a sitter keeps looking out)
      else if (Math.random() < 0.02) THT[i] = TH[i] + rand(-1.2, 1.2);
      return;
    }
    if (st === WAIT) {
      WAITT[i] += dt10;
      if (!trafficNear(x + Math.sin(TH[i]) * 3, z + Math.cos(TH[i]) * 3, 1.2) || WAITT[i] > 9) { ST[i] = WALK; WAITT[i] = -6; }
      return;
    }
    if (st !== WALK) return;
    // sometimes stop and look around
    if (ACT[i] === 1 && !RX[i] && goTo(i, x, z, dt10)) return;
    if (!ACT[i] && !RX[i] && (GT[i] -= dt10) <= 0) { GT[i] = rand(6, 16); if (plan(i, x, z)) return; }   // now and then: go somewhere on purpose (the street's day)
    if (!RX[i] && Math.random() < IDLE_RATE[ZN[i]] * dt10 * (1 - 0.7 * (WX.precip || 0)) && cl === 1 && VAR[i] !== HEALV) { ST[i] = IDLE; TMR[i] = ZN[i] === 5 ? rand(15, 60) : PARTY[i] > 1 ? rand(10, 30) : rand(3, 14); return; }
    // Only pavement walkers use the penalty at 3 m. Elsewhere we
    // only ask if there is at least 2.2 m of space, in half-metre steps.
    const t = THT[i], ah = run(x, z, t, cl === 1 ? 3.2 : 2.5), pen = runPen;
    const ahead = cl === 1 && walkCell(x + Math.sin(t) * 1.4, z + Math.cos(t) * 1.4);
    // about to step off the pavement onto a carriageway: wait for the traffic
    if (!RX[i] && cl === 1 && (ahead === 3 || ahead === 2) && WAITT[i] >= 0 && trafficNear(x + Math.sin(t) * 3.5, z + Math.cos(t) * 3.5, 1.5)) { ST[i] = WAIT; WAITT[i] = 0; return; }
    if (WAITT[i] < 0) WAITT[i] = Math.min(0, WAITT[i] + dt10);
    const edge = ah < 2.2 || (cl === 1 && ahead === 2 && Math.random() < GE[ZN[i]]);
    if (edge) { THT[i] = bestHeading(x, z, t, TURN_OFFS, 6, GP[ZN[i]]); TRAV[i] = 0; NEXTT[i] = rand(10, 35); NUDGE[i] = 0; return; }
    // random turn into a side street after a while
    if (!RX[i] && TRAV[i] > NEXTT[i]) {
      TRAV[i] = 0; NEXTT[i] = rand(10, 35);
      if (Math.random() < 0.65) { const s = Math.random() < 0.5 ? 1 : -1; if (run(x, z, t + s * 1.57, 6) >= 6) THT[i] = t + s * 1.57; else if (run(x, z, t - s * 1.57, 6) >= 6) THT[i] = t - s * 1.57; }
    }
    // on foot, someone walking straight at you steps a little aside (Living streets phase 0)
    if (car.onFoot && RX[i] !== R_FLEE) {
      const dx = car.x - x, dz = car.z - z, fa = dx * Math.sin(t) + dz * Math.cos(t), lat = dx * Math.cos(t) - dz * Math.sin(t);
      if (fa > 0 && fa < 3 && Math.abs(lat) < 0.8) THT[i] = t + (lat >= 0 ? -0.35 : 0.35);
    }
    // keep off the walls: nudge away from a blocked side, and let go slowly (snapping back made a walker along a wall swing to and fro)
    const px = Math.cos(t), pz = -Math.sin(t), l = walkCell(x + px * 0.95, z + pz * 0.95), r = walkCell(x - px * 0.95, z - pz * 0.95);
    NUDGE[i] = !l && r ? -0.4 : l && !r ? 0.4 : Math.abs(NUDGE[i]) > 0.05 ? NUDGE[i] * 0.85 : 0;
    if (cl === 1 && pen === 0 && Math.random() < 0.02) THT[i] += rand(-0.3, 0.3);
  }

  const pushOut = (i, dx, dz, amt) => { // move a pedestrian along (dx,dz) if the ground allows it
    const nx = X[i] + dx * amt, nz = Z[i] + dz * amt;
    spot[0] = nx; spot[1] = nz;
    if (maskIn(true)) { X[i] = nx; Z[i] = nz; return true; }
    return false;
  };

  // Build the close contact list once per frame. The fixed-rate walking
  // controller only checks people within one stride, never the entire cast.
  let bumpers=new Float64Array(8*64);
  const bodies=new Int16Array(CAP), guests=[], trafficBodies=[], peerBodies=[], streetViewers=[];
  const point={x:0,z:0}, roadside=[];
  let bodyN=0, contactX=0, contactZ=0;
  const stoppedCars=[];
  let stoppedCount=0;
  function contactLists() {
    stoppedCount=0;
    const types=env.traffic?.debug?.TYPES;
    if(sharing && !car.onFoot && carSpd<.2 && !(car.agl>2))
      playerSpace(stoppedCars[stoppedCount++] ||= {},car.x,car.z,car.th,car.type,car.foot,env.garageFootprints,types);
    bodyN=0;
    // Centre the same fixed cost contact area between nearby players.
    // Otherwise one viewer can be inside the cafe or bumper cutoff
    // while the other keeps walking through the same obstruction.
    contactX=car.x;contactZ=car.z;
    let viewers=1;
    guests.length=trafficBodies.length=peerBodies.length=streetViewers.length=0;
    roadside.length=0;
    for(const c of scripted.values()) {
      if(c.rider || c.att || c.seated)continue;
      const dist=(c.x-car.x)**2+(c.z-car.z)**2;
      // Local mission actors cannot delay the shared departure clock.
      if(dist<48**2 && (!sharing || c.crowd))roadside.push(c);
      if(car.onFoot && (c.crowd||c.dancer) && !c.fight && dist<9)guests.push(c);
    }
    if(sharing && env.streetPeers) for(const peer of env.streetPeers()) {
      if(!peer.shown || peer.away) continue;
      streetViewers.push(peer);
      if((peer.x-car.x)**2+(peer.z-car.z)**2<10**2){
        contactX+=peer.x;contactZ+=peer.z;viewers++;
      }
      if(!(peer.h>2) && (peer.x-car.x)**2+(peer.z-car.z)**2<35**2){
        if(peer.vehicle==='foot')peerBodies.push(peer);
        else if(peer.parked && types)
          playerSpace(stoppedCars[stoppedCount++] ||= {},peer.x,peer.z,peer.th,peer.vehicle,null,env.garageFootprints,types);
      }
    }
    contactX/=viewers;contactZ/=viewers;
    if(env.traffic?.vehicles)for(const v of env.traffic.vehicles) {
      if(!v.dead&&!v.fly&&!v.down && (v.x-contactX)**2+(v.z-contactZ)**2<48**2){
        v.walkFX=Math.sin(v.h);v.walkFZ=Math.cos(v.h);
        v.walkLead=Math.min(9,1.2+Math.max(0,v.v)*.85);
        const at=trafficBodies.push(v)*8-8;
        if(at+8>bumpers.length){const more=new Float64Array(bumpers.length*2);more.set(bumpers);bumpers=more;}
        bumpers[at]=v.x; bumpers[at+1]=v.z; bumpers[at+2]=v.ty.halfDiagonal+.4+v.walkLead; bumpers[at+3]=v.walkFX; bumpers[at+4]=v.walkFZ;
        bumpers[at+5]=v.ty.W*.5+.38; bumpers[at+6]=v.ty.L*.5; bumpers[at+7]=v.walkLead;
      }
    }
  }
  // Would yieldToTraffic do anything for person i? Its own first questions, asked of plain numbers taken once a
  // frame (the vehicles stay put while the crowd is stepped): most walkers stop here, and nothing is made for them.
  function bumperNear(i) {
    const x=X[i], z=Z[i];
    for(let q=0,n=trafficBodies.length*8;q<n;q+=8) {
      const dx=x-bumpers[q], dz=z-bumpers[q+1], r=bumpers[q+2];
      if(Math.abs(dx)>r || Math.abs(dz)>r)continue;
      const fx=bumpers[q+3], fz=bumpers[q+4], along=dx*fx+dz*fz, length=bumpers[q+6];
      if(!(Math.abs(dx*fz-dz*fx)>bumpers[q+5] || along < -length-.32 || along>length+bumpers[q+7]))return true;
    }
    return false;
  }
  function separateFoot(c,x,z,r) {
    const dx=c.x-x,dz=c.z-z,dd=dx*dx+dz*dz;
    if(dd>=r*r)return false;
    const d=Math.sqrt(dd),nx=d>1e-5?dx/d:Math.cos(c.th),nz=d>1e-5?dz/d:-Math.sin(c.th);
    const push=Math.min(.09,r-d);
    c.x+=nx*push; c.z+=nz*push;
    const inward=Math.min(0,c.vx*nx+c.vz*nz);
    c.vx-=nx*inward;c.vz-=nz*inward;
    return true;
  }
  function collideFoot(c,jump) {
    if(jump>1.2)return false;
    let hit=false;
    for(let q=0;q<bodyN;q++) {
      const i=bodies[q];
      if(i>=N.n || ST[i]>=FLY || Math.abs(c.footY-Y[i])>1.6)continue;
      hit=separateFoot(c,X[i],Z[i],.49)||hit;
    }
    for(const a of guests) if(Math.abs(c.footY-a.y)<1.6 && scripted.has(a.id))
      hit=separateFoot(c,a.x,a.z,a.sit ? .63 : .59)||hit;
    return hit;
  }
  function giveWay(i,x,z,dt) {
    const dx=X[i]-x,dz=Z[i]-z,dd=dx*dx+dz*dz;
    if(dd>=.75*.75)return;
    const d=Math.sqrt(dd);
    pushOut(i,d?dx/d:1,d?dz/d:0,Math.min(.75-d,dt*2.6));
  }
  // spatial hash for pedestrian-pedestrian spacing
  const neighbours = walkerGrid();
  const HS = 1024, hHead = new Int16Array(HS).fill(-1), hNext = new Int16Array(CAP);   // (-1 is an empty bucket: walkerAhead can be asked before the first update has built the lists)
  const hkey = (ix, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663)) & (HS - 1);   // (imul: the same bits as the product cut to 32, without the detour through a double)
  // keep person i a little away from whoever is in bucket k (within 0.7 m; REACH: that and a hair, for the cells that are left out in update)
  const REACH = 0.7001;
  const stepOf = new Float64Array(1);   // how long the step of the person in hand is, in seconds: handed over here, a number passed to every call would be a small object each time
  const apart = (i, k) => {
    const dti = stepOf[0];
    for (let j = hHead[k]; j >= 0; j = hNext[j]) {
      if (j === i) continue;
      const dx = X[i] - X[j], dz = Z[i] - Z[j], d2 = dx * dx + dz * dz;
      if (d2 < 0.49 && d2 > 1e-6) { const d = Math.sqrt(d2); pushOut(i, dx / d, dz / d, (0.7 - d) * 1.6 * dti); }
    }
  };

  // Use the existing threat scan. Only sample the walk mask at the
  // instant someone decides to hop. Never dive across an oncoming car.
  function canHop(x,z,dx,dz) {
    return walkCell(x+dx*.7,z+dz*.7) && walkCell(x+dx*1.6,z+dz*1.6) && walkCell(x+dx*2.6,z+dz*2.6);
  }
  let shoutDelay = 0;
  // Incoming impact events override all prediction. For a near miss, use
  // the same reaction distance on both screens, even at different FPS.
  let remoteCheck = 0;
  const witness = {};
  function sharedDodges(dt) {
    if ((remoteCheck -= dt)>0) return;
    remoteCheck=.075;
    const remotes=env.streetRemotes?.();
    if (!remotes) return;
    let considered=0;
    for (const r of remotes.values()) {
      const p=r.pose;
      if (!r.shown || r.far || !p || r.type==='foot' || p.h>2.5 || Math.abs(p.v)<3.5 ||
          (p.x-cx)**2+(p.z-cz)**2>82**2) continue;
      witness.x=p.x; witness.z=p.z;
      witness.vx=Math.sin(p.th)*p.v; witness.vz=Math.cos(p.th)*p.v;
      stepDodgeChecks(.075,witness,Math.abs(p.v));
      if (bathers.length) scatterCheck(.075,witness);
      if (++considered===4) break;
    }
  }
  function stepDodgeChecks(dt, actor=car, speed=carSpd) {
    if (actor===car && shoutDelay > 0) shoutDelay -= dt;
    if (actor.onFoot || speed < 3.5 || Math.abs(actor.deck || 0) > 2.5) return;
    const ux = actor.vx / speed, uz = actor.vz / speed;
    const reach = Math.min(22, 2 + speed * .95);
    const nearMiss = speed > 11 ? Math.min(4.4, 2.1 + speed * .075) : 2;
    for (let i = 0; i < N.n; i++) {
      if (ST[i] >= DODGE) continue;
      const rx = X[i] - actor.x, rz = Z[i] - actor.z;
      if (rx * rx + rz * rz > 22 * 22 || (actor.flying && Math.abs(actor.fy - Y[i]) > 2.5)) {
        if (actor===car && REACT[i] !== -1) REACT[i] = -1;
        continue;
      }
      const along = rx * ux + rz * uz, lat = rx * uz - rz * ux;
      // Standing one's ground is a decision for one encounter, not life.
      if (along < .5 || along > reach || Math.abs(lat) > nearMiss) {
        if (actor===car && REACT[i] !== -1) REACT[i] = -1;
        continue;
      }
      if (!streetIds[i] && (actor!==car || REACT[i]===-2)) continue;
      const v = VAR[i];
      if (Math.abs(lat) > 2) {
        // A close pass on the pavement: flinch, turn to watch or retreat.
        // Let an actual collision course take precedence on the next tick.
        if (!RX[i] && !CALM[v] && along < 1 + speed * .72) {
          if (BOLD[v] < .65) react(i, R_FLEE, X[i]-lat*uz, Z[i]+lat*ux, 1.1);
          else react(i, R_LOOK, actor.x, actor.z, .75);
          if (shoutDelay <= 0 && TEMPER[v] > .65) { yell(i, 'Un ti vitti!'); shoutDelay = 1.4; }
        }
        continue;
      }
      if (streetIds[i]) {
        const person=VARIANTS[v];
        if (roll(streetIds[i],21)<(person.phone ? .55 : person.chair ? 0 : .18)) continue;
        if (along>reach-speed*(.1+roll(streetIds[i],22)*(person.phone ? .4 : .25))) continue;
      } else {
      if (REACT[i] < 0) {
        const person = VARIANTS[v];
        REACT[i] = Math.random() < (person.phone ? .55 : person.chair ? 0 : .18) ? -2 : rand(.1, person.phone ? .5 : .35);
        continue;
      }
      REACT[i] -= dt; if (REACT[i] > 0) continue;
      }
      const sg = lat >= 0 ? 1 : -1;
      const px = uz * sg, pz = -ux * sg;
      let dx = px, dz = pz;
      if (!canHop(X[i], Z[i], dx, dz)) {
        // A diagonal along a shopfront rather than back into the lane.
        dx = .6*px + .8*ux; dz = .6*pz + .8*uz;
        if (!canHop(X[i], Z[i], dx, dz)) {
          if (Math.abs(lat) > .35 || !canHop(X[i], Z[i], -px, -pz)) { REACT[i] = -2; continue; }
          dx = -px; dz = -pz;
        }
      }
      if (VAR[i] === WCV) { heal(i, dx, dz); continue; }
      if (RX[i]) calmDown(i);
      ACT[i] = POSEF[i] = BUS[i] = 0;
      RXH[i] = THT[i]; RXW[i] = ST[i] === WALK ? 1 : 0;
      sfx('scatter', 0.8); ST[i] = DODGE; TMR[i] = 0; VX[i] = dx * 5.2; VZ[i] = dz * 5.2; TH[i] = THT[i] = Math.atan2(dx, dz); ROLL[i] = 0; V[i] = 0; REACT[i] = -2;
      if (shoutDelay <= 0) { yell(i, Math.random() < .3 ? FLEW : undefined); shoutDelay = 1.4; }
    }
  }

  // The wheelchair gag: the rider leaps up (a dodge hop), the chair stays behind and he sprints off, then jogs.
  function heal(i, dx, dz) {
    if (chairs.length >= 10) chairs.shift();
    chairs.push({ x: X[i], z: Z[i], y: Y[i], th: TH[i], vx: car.vx * 0.3 + dx * 0.8, vz: car.vz * 0.3 + dz * 0.8, t: 0, rd: dx * car.vz - dz * car.vx >= 0 ? 1 : -1, ph: 0, sh: SHC[i] });
    VAR[i] = HEALV; ST[i] = DODGE; TMR[i] = 0; REACT[i] = -2; V0[i] = 6.2; V[i] = 0; VX[i] = dx * 6.2; VZ[i] = dz * 6.2; TH[i] = THT[i] = Math.atan2(dx, dz); NUDGE[i] = 0; WAITT[i] = -6;
    env.shout?.(X[i], Y[i] + 1.9, Z[i], 'U PALIAIMMU \u00C8 MIRACULUSU!', follow(i));
  }
  function updateChairs(dt, cx0, cz0) {
    for (let k = chairs.length - 1; k >= 0; k--) {
      const c = chairs[k]; c.t += dt;
      const sp = hyp2(c.vx, c.vz);
      if (sp > 0.05) {
        const nx = c.x + c.vx * dt, nz = c.z + c.vz * dt;
        if (cell(nx, nz)) { c.x = nx; c.z = nz; c.ph += sp * dt / 1.5; } else c.vx = c.vz = 0;
        const kf = Math.exp(-1.3 * dt); c.vx *= kf; c.vz *= kf;
      }
      const d = hyp2(c.x - cx0, c.z - cz0);
      if (c.dead || (c.keep && c.t > 3.2) || d > quality.R + 14 || (!c.keep && ((c.t > 30 && d > 35) || c.t > 150))) { chairs.splice(k, 1); continue; }
      c.y += (groundY(c.x, c.z) + (raisedMask(c.x, c.z) ? CURB : 0) - c.y) * Math.min(1, 14 * dt);
    }
  }
  function writeChairs(n, cpx, cpz, fadeStart) {
    const pos = aPos.array, A = aA.array, B = aB.array; let k = 0;
    for (const c of chairs) {
      const i = n + k; if (i >= CAP) break; k++;
      const dxc = cpx - c.x, dzc = cpz - c.z, dist = hyp2(dxc, dzc) || 1, wx = Math.sin(c.th), wz = Math.cos(c.th), tx = dxc / dist, tz = dzc / dist;
      const s = wx * tx + wz * tz, cc = wx * tz - wz * tx, dir = Math.abs(s) >= Math.abs(cc) ? (s > 0 ? 0 : 1) : (cc > 0 ? 3 : 2);
      const u = clamp((c.t - 0.3) / 0.6, 0, 1), tip = c.keep ? 0 : u * u * (3 - 2 * u) * 1.15 * c.rd;     // tips over after the rider bolts
      pos[i * 3] = c.x; pos[i * 3 + 1] = c.y; pos[i * 3 + 2] = c.z;
      lodPick(CHAIRV, dir, hyp2(c.vx, c.vz) > 0.15 ? (Math.floor((c.ph % 1) * 4) & 3) + 1 : 0, dist, 1, false); A[i * 4] = lodX; A[i * 4 + 1] = lodY; A[i * 4 + 2] = 1; A[i * 4 + 3] = tip;
      B[i * 4] = clamp((fadeStart - dist) / 16, 0, 1);
      if (is3D()) {
        accessories.add(c.x, c.y, c.z, c.th, 1, 'chair_empty', c.ph, B[i * 4], tip);
      }
      B[i * 4 + 1] = c.sh; B[i * 4 + 2] = 1; B[i * 4 + 3] = 0;
    }
    return k;
  }

  // The team bus gag (src/traffic/gags.js): a wheelchair user within r of (x, z) stands up, shouts, hops for joy, then sits back down.
  // The empty chair waits beside him (c.keep stops it tipping over). Returns true when someone stood up.
  function miracle(x, z, r) {
    const r2 = r * r;
    for (let i = 0; i < N.n; i++) {
      if (VAR[i] !== WCV || MIR[i] > 0 || ST[i] > WAIT) continue;
      const dx = X[i] - x, dz = Z[i] - z; if (dx * dx + dz * dz > r2) continue;
      if (chairs.length >= 10) chairs.shift();
      const ch = { x: X[i], z: Z[i], y: Y[i], th: TH[i], vx: 0, vz: 0, t: 0, rd: 1, ph: 0, sh: SHC[i], keep: true };
      chairs.push(ch);
      VAR[i] = HEALV; ST[i] = IDLE; V[i] = 0; TMR[i] = 6; MIR[i] = 3.2;
      env.shout?.(X[i], Y[i] + 1.9, Z[i], 'U paliaimmu \u00E8 miraculusu!', follow(i));
      return true;
    }
    return false;
  }
  function seatAgain(i) {
    if (VAR[i] === HEALV) { VAR[i] = WCV; ST[i] = IDLE; TMR[i] = rand(2, 5); V[i] = 0; HOP[i] = 0; }
  }
  function flightTicks(state) {
    // Simulation dt is capped at 50 ms. Recover missed flight steps on
    // slower devices without also advancing by the pre-impact frame time.
    const now=performance.now(), elapsed=(now-state.airAt)*.001;
    state.airAt=now;
    return launchTicks(state,elapsed);
  }
  function airStep(i,dti) {
    TMR[i] += dti;
    const nx = X[i] + VX[i] * dti, nz = Z[i] + VZ[i] * dti;
    if (walkCell(nx, nz)) { X[i] = nx; Z[i] = nz; } else { VX[i] *= -0.2; VZ[i] *= -0.2; }
    VY[i] -= 12 * dti; HOP[i] += VY[i] * dti;
    const k = Math.exp(-0.8 * dti); VX[i] *= k; VZ[i] *= k;
    ROLL[i] = RD[i] * tumbleAngle(TFLY[i]) * Math.min(1, TMR[i] / Math.max(0.2, TFLY[i]));   // whole turns, ending on the side (LIE)
    if (HOP[i] <= 0) {
      HOP[i] = 0;
      if (SLAPPED[i] && VY[i] < -2) boing(-VY[i] / 8);
      if (VY[i] < -2) { VY[i] = -VY[i] * 0.3; VX[i] *= 0.5; VZ[i] *= 0.5; } // a bounce or two
      else { ST[i] = LIE; TMR[i] = streetIds[i] ? 1.4+roll(streetIds[i],17) : rand(1.4, 2.4); ROLL[i] = RD[i] * Math.PI / 2;
        if(sharing && streetIds[i] && streetPaths[i]?.localLaunch){
          streetPaths[i].localLaunch=false;
          api.onStreetLanding?.(streetIds[i],X[i],Z[i],TMR[i]);
        }
      }
    }
  }
  function shoreStep(b,dt) {
    b.tmr += dt; const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    if (flyOk(nx, nz)) { b.x = nx; b.z = nz; } else { b.vx *= -0.2; b.vz *= -0.2; }
    b.vy -= 12 * dt; b.hop += b.vy * dt; const kk = Math.exp(-0.8 * dt); b.vx *= kk; b.vz *= kk;
    b.roll = b.rd * tumbleAngle(b.tf) * Math.min(1, b.tmr / Math.max(0.2, b.tf));
    if (b.hop <= 0) {
      b.hop = 0; b.water = waterAt(b.x, b.z); if (!b.water) b.y = groundY(b.x, b.z) + (raisedMask(b.x, b.z) ? CURB : 0);
      if (b.water) splash(b.x, b.z, b.vy < -2 ? 1.6 : 1.2);
      if (b.vy < -2) { b.vy = -b.vy * 0.3; b.vx *= 0.5; b.vz *= 0.5; } else { b.st = 3; b.tmr = b.id ? 1.4+roll(b.id,17) : rand(1.4, 2.4); b.roll = b.rd * Math.PI / 2; }
    }
  }
  // A witnessed hit is visual. Never run the local knock callbacks (police,
  // mission rewards, fight triggers) or emit a second network event.
  function applyStreetEvent(id,kind,vx,vz,vy,x,z,age=0) {
    if (!sharing || kind!=='hit' || !Number.isFinite(vx+vz+vy+x+z+age) ||
        Math.abs(vx)>63.5 || Math.abs(vz)>63.5 || vy<0 || vy>12.5) return false;
    // Catch up only the airborne phase, using short steps even at high latency.
    const i=streetSlots.get(id);
    if (i===undefined && vy>=4) {
      const b=bathers.find(w=>w.id===id);
      if (!b || b.st>=2 || (b.x-x)**2+(b.z-z)**2>900) return false;
      replayBather(b,vx,vz,vy);
      b.comeback = 0;
      if (b.water) splash(b.x,b.z,1.6);
      for(let j=launchTicks(b,age);j>0 && b.st===2;j--) shoreStep(b,1/60);
      return true;
    }
    if (i===undefined || ST[i]>=FLY || (X[i]-x)**2+(Z[i]-z)**2>900) return false;
    if (VAR[i]===WCV && !vy) {
      const mag=Math.hypot(vx,vz)||1;
      heal(i,vx/mag,vz/mag);
      return true;
    }
    if (vy<4) return false;
    LEAVE[i]=-1;
    ST[i]=FLY; TMR[i]=0; comeback[i]=SLAPPED[i]=0; ACT[i]=0; POSEF[i]=0;
    VX[i]=vx; VZ[i]=vz; VY[i]=vy; TFLY[i]=vy/6;
    RD[i]=id&1 ? 1 : -1; ROLL[i]=0; HOP[i]=.05; V[i]=0;
    stimulus('crash',X[i],Z[i],18,i);
    ACC[i]=0;
    streetPaths[i].returnTo={x:X[i],z:Z[i]};
    streetPaths[i].airRemainder=0; streetPaths[i].airAt=performance.now();
    streetPaths[i].localLaunch=false;
    for(let j=launchTicks(streetPaths[i],age);j>0 && ST[i]===FLY;j--) airStep(i,1/60);
    return true;
  }

  // Recover a missed landing without triggering rewards or replaying a hit.
  function restoreStreetLanding(id,x,z,ttl,px,pz){
    const i=streetSlots.get(id);
    if(!sharing || i===undefined || ST[i]>=FLY || ACT[i] || MIR[i] || LEAVE[i]>=0 ||
       !(ttl>0 && ttl<=2.4) || (x-px)**2+(z-pz)**2>50**2 ||
       (X[i]-x)**2+(Z[i]-z)**2>15**2 || !cell(x,z))return false;
    streetPaths[i].returnTo={x:X[i],z:Z[i]};
    X[i]=x;Z[i]=z;ST[i]=LIE;TMR[i]=ttl;RD[i]=id&1?1:-1;
    ROLL[i]=RD[i]*Math.PI/2;
    HOP[i]=V[i]=VX[i]=VZ[i]=VY[i]=ACC[i]=POSEF[i]=comeback[i]=SLAPPED[i]=0;
    return true;
  }
  const knockCbs = [];
  function knock(i, nx, nz, punch = false) {
    for (const f of knockCbs) { try { f(X[i], Z[i], VAR[i], punch); } catch (e) { /* listener failed: keep playing */ } }
    if (VAR[i] === WCV) {
      heal(i,nx,nz);
      if (sharing && streetIds[i]) api.onStreetEvent?.(streetIds[i],'hit',VX[i],VZ[i],0,X[i],Z[i]);
      return;
    }
    if (!punch) sfx('bonk', 1);   // the slap has its own sounds (src/main.js)
    ST[i] = FLY; TMR[i] = 0; env.shout?.(X[i], Y[i] + 1.9, Z[i], Math.random() < 0.4 ? FLEW : undefined, follow(i));
    // launched like a yeeted car (src/traffic/traffic.js): high, far and spinning, scaled by the lapa's speed
    const sp = hyp2(car.vx, car.vz), carry = carryWalker(sp);
    const vy = punch ? rand(7.8, 8.8) : liftWalker(sp);
    const reach = punch ? rand(5.5, 7) : 3;   // a slap sends them off in a big silly arc
    if (punch) { const a = Math.atan2(nx, nz) + rand(0.55, 1.05); nx = Math.sin(a); nz = Math.cos(a); }   // the way the hand is going: off to the left of straight ahead, where the camera sees them turn
    VX[i] = punch ? nx * reach : car.vx * carry + nx * 2; VZ[i] = punch ? nz * reach : car.vz * carry + nz * 2; VY[i] = vy; TFLY[i] = 2 * vy / 12;
    RD[i] = punch ? (Math.random() < 0.5 ? 1 : -1) : (car.vx * nz - car.vz * nx) >= 0 ? 1 : -1; ROLL[i] = 0; HOP[i] = 0.05; V[i] = 0;
    SLAPPED[i] = punch ? 1 : 0;
    comeback[i] = -1;
    LEAVE[i] = -1;
    RX[i] = ACT[i] = POSEF[i] = 0;
    if (sharing && streetIds[i]) {
      streetPaths[i].returnTo={x:X[i],z:Z[i]};
      streetPaths[i].airRemainder=0; streetPaths[i].airAt=performance.now();
      ACT[i]=POSEF[i]=ACC[i]=0;
      streetPaths[i].localLaunch=true;
      // Use the wire impulse here too so rounding cannot change a bounce.
      VX[i] = clamp(Math.round(VX[i]*2),-127,127)/2;
      VZ[i] = clamp(Math.round(VZ[i]*2),-127,127)/2;
      VY[i] = Math.round(vy*4)/4; TFLY[i] = VY[i]/6;
      RD[i] = streetIds[i]&1 ? 1 : -1;
      api.onStreetEvent?.(streetIds[i],'hit',VX[i],VZ[i],VY[i],X[i],Z[i]);
    }
    stimulus(punch ? 'slap' : 'crash', X[i], Z[i], punch ? 15 : 18, i);   // the street sees it (the street's mind)
  }

  // ======================================================================== what the camera can see
  // A wedge a little wider than the camera's sideways field of view (with the camera's own tilt, so a high camera looking down is right too). Nobody outside it can be on the screen: they
  // are stepped less often and get no instance, and the people in it but far away, where a step of the crowd is well under a pixel, are stepped every other frame or so. The people close
  // to the lapa always run at the full rate wherever they stand (they can get hit, and the camera can swing round to them).
  let wx0 = 0, wy0 = 0, wz0 = 0, wrx = 1, wry = 0, wrz = 0, wfx = 0, wfy = 0, wfz = -1, wtan = 2;
  const viewWedge = cam => {
    const e = cam.matrixWorld.elements, pe = cam.projectionMatrix.elements[0];
    wx0 = e[12]; wy0 = e[13]; wz0 = e[14]; wrx = e[0]; wry = e[1]; wrz = e[2]; wfx = -e[8]; wfy = -e[9]; wfz = -e[10];
    wtan = (pe > 0 ? 1 / pe : 2) * 1.15 + 0.05;   // a touch wider than the screen: the wedge may be one frame old in update(), and the drunk camera wobbles
  };
  const inWedge = (x, y, z) => {
    const dx = x - wx0, dy = y + 1 - wy0, dz = z - wz0, s = dx * wrx + dy * wry + dz * wrz, al = (dx * wfx + dy * wfy + dz * wfz + 6) * wtan;   // 6 m behind the eye: a person's width and shadow next to the screen's edge
    return s <= al && -s <= al;
  };
  const inSight = (i, hop) => {   // inWedge for person i (hop: with the height of a jump)
    const dx = X[i] - wx0, dy = (hop ? Y[i] + HOP[i] : Y[i]) + 1 - wy0, dz = Z[i] - wz0, s = dx * wrx + dy * wry + dz * wrz, al = (dx * wfx + dy * wfy + dz * wfz + 6) * wtan;
    return s <= al && -s <= al;
  };
  const RATE_NEAR2 = 30 * 30, RATE_MID2 = 55 * 55, RATE_FAR2 = 85 * 85;

  // ======================================================================== per-frame update
  const camQ = new THREE.Vector3();
  function update(dt, cam) {
    const t0 = performance.now();
    dt = Math.min(dt, 0.05); frameNo++; nearStale = true;
    cam = cam || camera;
    { const gt = gameRef && gameRef.time; if (gt && (gt.night !== lastNight || gt.isNight !== lastIsNight)) { lastNight = gt.night; lastIsNight = gt.isNight; setTime(gt); } }   // only when it changes, so an event or a debug override is not undone every frame
    nightK += (nightTarget - nightK) * Math.min(1, 0.6 * dt);
    spriteMat.uniforms.uAmb.value.copy(AMB_D).lerp(AMB_N, nightK); spriteMat.uniforms.uSun.value.copy(SUN_D).lerp(SUN_N, nightK);
    lodBegin(cam);
    updateScripted(dt, cam);
    cx = cam.position.x; cz = cam.position.z;
    // someone waiting at a bus stop moans when the lapa comes by (the nearest within 20 m, now and then)
    if (gameRef?.state === 'play' && (busT -= dt) <= 0) {
      busT = 1.2; let best = -1, bd = 400;
      for (let i = 0; i < N.n; i++) if (BUS[i] && ST[i] === IDLE) { const d = (X[i] - cx) ** 2 + (Z[i] - cz) ** 2; if (d < bd) { bd = d; best = i; } }
      if (best >= 0 && Math.random() < 0.35) { busT = rand(9, 16); env.shout?.(X[best], Y[best] + 1.9, Z[best], BUS_LINES[(Math.random() * BUS_LINES.length) | 0], follow(best)); }
    }
    // in the ZEN, in the markets and on Mondello's sand by day someone near the lapa calls out now and then, the lines of the place (src/streetlife/shouts.js)
    if (gameRef?.state === 'play' && (placeT -= dt) <= 0) {
      placeT = 2; let best = -1, bd = 1225;
      for (let i = 0; i < N.n; i++) if (ST[i] === IDLE || ST[i] === WALK) { const d = (X[i] - cx) ** 2 + (Z[i] - cz) ** 2; if (d > 25 && d < bd) { bd = d; best = i; } }
      if (best >= 0) { const id = best, line = placeLine(X[id], Z[id], distAt(X[id], Z[id]) === SHOREP);
        if (line && Math.random() < 0.5) { placeT = rand(8, 18); env.shout?.(X[id], Y[id] + 1.9, Z[id], line, follow(id)); } }
    }
    cam.getWorldDirection(camQ); const fl = hyp2(camQ.x, camQ.z); if (fl > 0.05) { camFwdX = camQ.x / fl; camFwdZ = camQ.z / fl; }
    const R = quality.R;
    if (quality.cap <= 0) { sprites.geometry.instanceCount = shadows.geometry.instanceCount = 0; bathers.length = 0; lodEnd(dt); return; }
    if ((frameNo & 15) === 1) readSun();

    // tiles around the camera: all of them at once on the first frame or after a jump, otherwise on a time budget
    const jumped = hyp2(cx - lastCx, cz - lastCz) > 45;
    if (pendingTiles.length) {   // index tiles that reached full detail, one per frame (all of them while the first crowd is being placed)
      for (let n = !started || jumped ? 4 : 1; n > 0 && pendingTiles.length; n--) { const pt = pendingTiles.shift(); if (pt.data && !wts.has(wkey(pt.i, pt.j))) register(pt); }
    }
    if (!started || jumped) { ensureBlocks(cx, cz, 70, 60); }
    else if ((frameNo & 3) === 0) ensureBlocks(cx, cz, R + 25, 1.5);
    if ((frameNo & 127) === 0) evictBlocks(cx, cz, R + 190);
    if (started && !jumped) lookAhead(cx, cz, cx-lastCx, cz-lastCz, R+25);
    lastCx = cx; lastCz = cz; jumpedNow = jumped;

    // despawn the far ones, and retarget the crowd size twice a second
    const despawn2 = (R + 14) * (R + 14);
    for (let i = N.n - 1; i >= 0; i--) {
      const dx = X[i] - cx, dz = Z[i] - cz;
      if (dx * dx + dz * dz > despawn2 || AGE[i] < -100) removeAt(i);
    }
    // dusk or dawn: the crowd turns over. Whoever is not in the new mix leaves, and the others leave in proportion to how much the new mix
    // wants fewer of their kind (nonne at night, students by day), so the replacements spawn from the new weights. Unseen ones go at once,
    // visible ones dissolve after a while.
    const online = !!env.sharedStreets?.(), switched = sharing !== online;
    if (switched) {
      sharing = online; boardedUntil.clear(); bathers.length=0; shoreAt=0;
      for (let i=N.n-1; i>=0; i--) if (ST[i]<DODGE && recoveringUntil[i]<=AGE[i]) removeAt(i);
      targetT=0;
    }
    carSpd = hyp2(car.vx, car.vz);
    contactLists();
    if (sharing) {
      streetTime = streetNow()/1000;
      refreshBudget=2;
      if (boardedUntil.size) for (const [id,until] of boardedUntil) if (streetTime>=until) {
        // A long fight can outlive the normal absence window. Never let
        // the same scheduled walker reappear beside their scripted self.
        let held=false;
        for (const actor of scripted.values()) if (actor.appearanceId===id) { held=true; break; }
        if (held) boardedUntil.set(id,streetTime+2);
        else boardedUntil.delete(id);
      }
      const hour = env.sharedHour?.() ?? ((streetTime/3600)+1)%24;
      streetNight = hour < 6 || hour >= 19;
      streetDensity = todCurve(hour);
      // Keep capacity for walkers in arm's reach when entering a dense
      // square. The displaced slots are beyond the priority radius.
      farCount=0;
      if (N.n>=Math.min(quality.cap,CAP)-32) for(let i=0;i<N.n;i++)
        if (ST[i]<DODGE && (X[i]-cx)**2+(Z[i]-cz)**2>94**2) farSlots[farCount++]=i;
      scanWalks(cx,cz,dt,jumped||switched||!started,sharedSpawn,R);
      stats.target = N.n;
    } else {
    if (purgeT > 0) {
      purgeT -= dt;
      const nw = nightCrowd ? VWN : VW, nsum = nightCrowd ? VWNsum : VWsum, ow = nightCrowd ? VW : VWN, osum = nightCrowd ? VWsum : VWNsum;
      for (let k = 0, left = 6; k < 10 && left > 0 && N.n > 0; k++) {
        const i = purgeAt = (purgeAt + 1) % N.n, vi = VAR[i];
        if (ST[i] >= FLY || recoveringUntil[i]>AGE[i] || LEAVE[i] >= 0 || vi === HEALV || vi === CHAIRV || MIR[i] > 0) continue;
        const zn = ZN[i], oldShare = ow[zn][vi] / osum[zn], newShare = nw[zn][vi] / nsum[zn];
        if (oldShare > 0 && newShare >= oldShare) continue;
        if (oldShare > 0 && Math.random() < newShare / oldShare) continue;
        const dx = X[i] - cx, dz = Z[i] - cz, d = hyp2(dx, dz) || 1, seen = d < 70 && (dx * camFwdX + dz * camFwdZ) / d > 0.15;
        if (!seen || d > 55 || purgeT < 30) { LEAVE[i] = 1; left--; }
      }
    }
    targetT -= dt;
    if (targetT <= 0 || !started || jumped) { targetN = estimateTarget(); targetT = 0.5; stats.target = targetN; }
    // spawn (fill quickly when starting or after a jump, else a few per frame)
    const burst = !started || jumped || N.n < targetN * 0.35;
    const budget = !started || jumped ? 12 : burst ? 2.5 : 0.6, ts = performance.now(); let tries = 0, spawned = 0;
    while (N.n < targetN && tries < (burst ? 1500 : 24) && spawned < (burst ? 400 : 4)) {
      tries++; if (spawn(burst)) spawned++;
      if ((tries & 7) === 0 && performance.now() - ts > budget) break;
    }
    // slowly thin out when there are far too many (e.g. after the crowd density dropped)
    if (N.n > targetN * 1.25 + 6) { let far = -1, fd = 0; for (let i = 0; i < N.n; i++) { const d = hyp2(X[i] - cx, Z[i] - cz); if (ST[i] < FLY && d > fd) { fd = d; far = i; } } if (far >= 0 && fd > R * 0.7) AGE[far] = -999; }
    }
    started = true;

    agents = env.traffic && env.traffic.agents ? env.traffic.agents() || [] : [];
    stepDodgeChecks(dt);
    if (sharing) sharedDodges(dt);
    if (stimT.slap > 0) stimT.slap -= dt; if (stimT.crash > 0) stimT.crash -= dt; if (stimT.horn > 0) stimT.horn -= dt; if (grudgeT > 0) grudgeT -= dt;
    rainK = 1 + 0.3 * (WX.precip || 0); crashWatch();
    standT = car.onFoot && carSpd < 0.3 ? standT + dt : 0; if (talkT > 0) talkT -= dt;
    if (car.onFoot && gameRef?.state === 'play' && (eyeT -= dt) <= 0) { eyeT = 0.25; noticeWalker(); }

    // spatial hash
    neighbours.reset();
    hHead.fill(-1); let mvx = 0, mvz = 0;   // how far anyone has gone, on each axis, from where these lists have them
    for (let i = 0; i < N.n; i++) { const ix = Math.floor(X[i] / 1.5), iz = Math.floor(Z[i] / 1.5), k = hkey(ix, iz); neighbours.add(ix, iz); hNext[i] = hHead[k]; hHead[k] = i; }

    const sfx = Math.sin(car.th), sfz = Math.cos(car.th), seeAll = jumped || !started0;
    const body=car.foot, margin=(body?.hw??.75)+.95, reachSq=((body?.hl??2)+2)**2;
    const nose=body?.a[0]??1.2, tail=body?.a[body.a.length-1]??-1.2;
    viewWedge(cam); started0 = true;
    for (let i = 0; i < N.n; i++) {
      AGE[i] += dt;
      if (LEAVE[i] >= 0) { LEAVE[i] -= dt / 1.4; if (LEAVE[i] <= 0) AGE[i] = -999; }
      let st = ST[i], every = 0, visible = true;
      // how often this one is stepped: see "what the camera can see". What it walks in the frames left out it walks in the next one
      if (st < DODGE && !seeAll) {
        const qx = X[i] - cx, qz = Z[i] - cz, q2 = qx * qx + qz * qz;
        if (q2 > RATE_NEAR2) every = (visible=inSight(i, false)) ? (q2 < RATE_MID2 ? 0 : q2 < RATE_FAR2 ? 0.03 : 0.06) : (q2 < RATE_MID2 ? 0.05 : 0.12);
      }
      if ((ACC[i] += dt) < every) continue;
      const dti = Math.min(ACC[i], 0.25); ACC[i] = 0; stepOf[0] = dti;
      const hx = X[i], hz = Z[i];   // where the spatial hash has this one
      if (RX[i] && (RXT[i] -= dti) <= 0) { calmDown(i); st = ST[i]; }
      if (comeback[i] > 0) comeback[i] = Math.max(0, comeback[i] - dti);
      if (BMP[i] > 0) BMP[i] -= dti; if (EYC[i] > 0) EYC[i] -= dti;
      if (MIR[i] > 0) { MIR[i] -= dti; HOP[i] = MIR[i] > 0 ? 0.1 * Math.abs(Math.sin(MIR[i] * 9)) : 0; if (MIR[i] <= 0) seatAgain(i); }
      // Glances, panic and dodges are local to the encounter. Do not let
      // a long reaction (e.g. a nine-second stare) strand a moving walker.
      if (sharing && RX[i] && st<=WAIT && streetPaths[i] && !MIR[i]) {
        walkTarget(streetPaths[i]);
        if ((X[i]-walkPose.x)**2+(Z[i]-walkPose.z)**2>2.25) { calmDown(i); st=ST[i]; }
      }
      const path = sharing && streetPaths[i] && !RX[i] && !ACT[i] && !MIR[i] && st<=WAIT ? streetPaths[i] : null;
      // decision tick, staggered (at half the rate for those off the screen or far away)
      if (!path && (STEER[i] -= dti) <= 0 && st <= WAIT) { const slow = every >= 0.05; STEER[i] = slow ? 0.24 : 0.1 + Math.random() * 0.04; steer(i, slow ? 0.24 : 0.12); st = ST[i]; }

      const x = X[i], z = Z[i];
      if (st === WALK || st === IDLE || st === WAIT) {
        if (path) { followWalk(i,path); st=ST[i]; } else {
        // turn towards the intended heading (+ wall nudge), speed follows
        const goal = THT[i] + NUDGE[i], dh = angDiff(goal, TH[i]);
        TH[i] += clamp(dh, -5 * dti, 5 * dti);
        if (VAR[i] === HEALV && V0[i] > 2.7) V0[i] -= (V0[i] - 2.6) * Math.min(1, 0.35 * dti);
        const want = st === WALK ? V0[i] * rainK * Math.max(0.25, Math.cos(Math.min(1.4, Math.abs(dh)))) : 0;
        V[i] += clamp(want - V[i], -5 * dti, 3 * dti);
        if (st === IDLE && Math.abs(dh) > 0.01) TH[i] += clamp(dh, -2.5 * dti, 2.5 * dti);
        if (V[i] > 0.02) {
          faceVector(i);
          const d = V[i] * dti, nx = x + faceX[i] * d, nz = z + faceZ[i] * d;
          spot[0] = nx; spot[1] = nz;
          if (maskIn(true)) { X[i] = nx; Z[i] = nz; TRAV[i] += d; PH[i] += d / STRIDE[VAR[i]]; }
          else { V[i] = 0; STEER[i] = 0; THT[i] += (Math.random() < 0.5 ? 1 : -1) * 1.2; }
        }
        }
        // keep a little distance from the others and from the lapa
        // The nine cells around, in the order of the two loops this was; the three hashes of each axis are worked out once. A cell too far for anyone in it
        // to be within 0.7 m is not walked (four to five of the nine are left). The lists are as they were when this frame began, so "too far" allows for
        // how far anyone has gone since (mvx, mvz), and it is asked again before each cell, since a push moves this one. Two of the nine can share a
        // bucket (then its people were met twice; only two on a diagonal can, the hashes of neighbours on one axis always differ in their low ten bits):
        // when they do, all nine are walked as before. The same pushes in the same order as walking all nine.
        const ix = Math.floor(X[i] / 1.5), iz = Math.floor(Z[i] / 1.5), M = HS - 1;
        // A walker outside this 3x3 started at least one cell width away.
        // Revert to the original hash whenever anyone moved far enough to bridge the gap.
        if (mvx >= 1.5 - REACH || mvz >= 1.5 - REACH || Math.floor(hx / 1.5) !== ix || Math.floor(hz / 1.5) !== iz || !neighbours.isolated(ix, iz)) {
          const a0 = Math.imul(ix - 1, 73856093), a1 = Math.imul(ix, 73856093), a2 = Math.imul(ix + 1, 73856093), b0 = Math.imul(iz - 1, 19349663), b1 = Math.imul(iz, 19349663), b2 = Math.imul(iz + 1, 19349663);
          const p0 = (a0 ^ a1) & M, p1 = (a1 ^ a2) & M, p2 = (a0 ^ a2) & M, q0 = (b0 ^ b1) & M, q1 = (b1 ^ b2) & M, q2 = (b0 ^ b2) & M;
          if (p0 === q0 || p0 === q1 || p0 === q2 || p1 === q0 || p1 === q1 || p1 === q2 || p2 === q0 || p2 === q1 || p2 === q2) {
            apart(i, (a0 ^ b0) & M); apart(i, (a0 ^ b1) & M); apart(i, (a0 ^ b2) & M);
            apart(i, (a1 ^ b0) & M); apart(i, (a1 ^ b1) & M); apart(i, (a1 ^ b2) & M);
            apart(i, (a2 ^ b0) & M); apart(i, (a2 ^ b1) & M); apart(i, (a2 ^ b2) & M);
          } else {
            const xa = ix * 1.5 + REACH + mvx, xb = ix * 1.5 + 1.5 - REACH - mvx, za = iz * 1.5 + REACH + mvz, zb = iz * 1.5 + 1.5 - REACH - mvz;   // this side of xa the cells of ix - 1 are within reach, beyond xb those of ix + 1
            if (X[i] < xa && Z[i] < za) apart(i, (a0 ^ b0) & M); if (X[i] < xa) apart(i, (a0 ^ b1) & M); if (X[i] < xa && Z[i] > zb) apart(i, (a0 ^ b2) & M);
            if (Z[i] < za) apart(i, (a1 ^ b0) & M); apart(i, (a1 ^ b1) & M); if (Z[i] > zb) apart(i, (a1 ^ b2) & M);
            if (X[i] > xb && Z[i] < za) apart(i, (a2 ^ b0) & M); if (X[i] > xb) apart(i, (a2 ^ b1) & M); if (X[i] > xb && Z[i] > zb) apart(i, (a2 ^ b2) & M);
          }
        }
        const cdx = X[i] - car.x, cdz = Z[i] - car.z;
        if (cdx*cdx+cdz*cdz < 25**2) {
          for(const peer of peerBodies)giveWay(i,peer.x,peer.z,dti);
        }
        if (car.onFoot) {
          const cd2 = cdx * cdx + cdz * cdz;
          if(cd2<9 && Math.abs(Y[i]-car.footY)<1.6) {
            bodies[bodyN++]=i;
            if (cd2<.6*.6 && carSpd>6.5 && BMP[i]<=0 && st<=WAIT && cd2>1e-5)
              bump(i,cdx/Math.sqrt(cd2),cdz/Math.sqrt(cd2));
            else giveWay(i,car.x,car.z,dti);
          }
        } else if ((!path || carSpd>=.2) && cdx * cdx + cdz * cdz < reachSq) {
          // Use the active vehicle span for the soft approach as well as the impact.
          const al = clamp(cdx * sfx + cdz * sfz, tail, nose), qx = cdx - sfx * al, qz = cdz - sfz * al, qd = hyp2(qx, qz);
          if (qd < margin && qd > 1e-4) pushOut(i, qx / qd, qz / qd, (margin - qd) * (1.5 + carSpd * 0.25) * dti * (carSpd > 0.3 ? 1 : 0.3));
        }
        if (st === IDLE || st === WAIT) { V[i] = Math.max(0, V[i] - 4 * dti); }
      } else if (st === DODGE) {
        TMR[i] += dti;
        const u = TMR[i] / 0.5;
        const nx = x + VX[i] * dti, nz = z + VZ[i] * dti;
        if (walkCell(nx, nz)) { X[i] = nx; Z[i] = nz; } else { VX[i] = VZ[i] = 0; }
        HOP[i] = 4 * 0.42 * Math.min(1, u) * (1 - Math.min(1, u));
        if (u >= 1) {
          HOP[i] = 0;
          if (VAR[i] === HEALV) { ST[i] = WALK; V[i] = V0[i]; STEER[i] = 0; }
          else {
            ST[i] = IDLE; TMR[i] = rand(.5, 1.1); V[i] = 0;
            if (!RX[i]) { // a vehicle dodge, unlike the on-foot stumble
              RX[i] = R_LOOK; RXT[i] = TMR[i]; RXX[i] = car.x; RXZ[i] = car.z;
              THT[i] = Math.atan2(car.x-X[i], car.z-Z[i]);
            }
          }
        }
      } else if (st === FLY) {
        if(sharing && streetPaths[i]){
          for(let j=flightTicks(streetPaths[i]);j>0 && ST[i]===FLY;j--) airStep(i,1/60);
        } else airStep(i,dti);
      } else if (st === LIE) {
        TMR[i] -= dti; const k = Math.exp(-5 * dti); VX[i] *= k; VZ[i] *= k;
        const nx = x + VX[i] * dti, nz = z + VZ[i] * dti; if (walkCell(nx, nz)) { X[i] = nx; Z[i] = nz; }
        if (TMR[i] <= 0) { ST[i] = GETUP; TMR[i] = 0; }
      } else if (st === GETUP) {
        TMR[i] += dti; const u = Math.min(1, TMR[i] / 0.45);
        ROLL[i] = RD[i] * Math.PI / 2 * (1 - u * u); HOP[i] = 0.25 * Math.sin(u * Math.PI);
        if (u >= 1) {
          ST[i] = WALK; ROLL[i] = HOP[i] = V[i] = STEER[i] = 0; REACT[i] = -1;
          THT[i] = TH[i] = rand(0, TAU); V0[i] = baseSpeed(i);
          // The street can reconnect or change crowds during the retort.
          // Keep the same person through the reaction and walk back.
          recoveringUntil[i]=AGE[i]+8;
          LEAVE[i]=-1;
          if (comeback[i] < 0) {
            comeback[i] = 1.15;
            env.shout?.(X[i], Y[i] + 1.9, Z[i], COMEBACK(), follow(i), { comeback: true });
            // Shared walkers resume their authoritative route immediately.
            // The raised fist and glance are visual, no new relay event.
            if (!streetIds[i]) react(i, R_EYE, car.x, car.z, comeback[i]);
          }
          if (SLAPPED[i]) afterSlap(i);
        }
      }

      if (ST[i]<FLY && env.props?.avoidCafe && (X[i]-contactX)**2+(Z[i]-contactZ)**2<26**2) {
        point.x=X[i]; point.z=Z[i]; point.footY=Y[i];
        if (env.props.avoidCafe(point) && walkCell(point.x,point.z)) { X[i]=point.x; Z[i]=point.z; }
      }
      if (ST[i]<FLY && trafficBodies.length && (X[i]-contactX)**2+(Z[i]-contactZ)**2<32**2 && bumperNear(i)) {
        point.x=X[i];point.z=Z[i];
        yieldToTraffic(point,hx,hz,Y[i],who(i),dti,trafficBodies,env.traffic.vehicleY,walkCell);
        if (ST[i]<=WAIT && (point.x!==X[i] || point.z!==Z[i])) {
          const stride=Math.hypot(point.x-hx,point.z-hz);
          if(stride>.002 && V[i]<.12){
            V[i]=Math.min(2.8,stride/dti);
            PH[i]+=stride/STRIDE[VAR[i]];
            TH[i]+=clamp(angDiff(Math.atan2(point.x-hx,point.z-hz),TH[i]),-8*dti,8*dti);
          }
        }
        X[i]=point.x;Z[i]=point.z;
      }
      // ground height, eased so stepping onto a curb isn't a pop. Every other frame is plenty for the height (tile-aware groundY is the dearest call here), and someone standing still only looks now and then, for a tile that comes in under them
      if (V[i] > 0.02 || st >= DODGE ? every > 0 || ((i + frameNo) & 1) === 0 : ((i + frameNo) & 15) === 0) {
        // Keep walking and collisions active behind the camera, but only
        // query the ground for a distant walker when visible again.
        if(path && !visible) path.heightDirty=true;
        else {
          const gx = X[i], gz = Z[i], ty = groundY(gx, gz) + (raisedMask(gx, gz) ? CURB : 0);
          if(path?.heightDirty){Y[i]=ty;path.heightDirty=false;}
          else Y[i] += (ty - Y[i]) * Math.min(1, 28 * dti);
        }
      }
      // sun shading eases to its target
      SHC[i] += (SHT[i] - SHC[i]) * Math.min(1, 4 * dti);
      // the farthest anyone has gone from where the hash has them (only in their own turn: nobody moves anybody else here)
      const mx = Math.abs(X[i] - hx), mz = Math.abs(Z[i] - hz); if (mx > mvx) mvx = mx; if (mz > mvz) mvz = mz;
    }
    updateChairs(dt, cx, cz); updateBeach(dt, cx, cz);
    lodEnd(dt);
    stats.count = N.n;
    const ms = performance.now() - t0; stats.ms = ms; stats.avgMs += (ms - stats.avgMs) * 0.05; if (ms > stats.maxMs) stats.maxMs = ms;
  }

  // The instance buffers, written after the camera has moved for this frame (main.js), also while the game is paused (the camera can go on moving then: the menu's turntable). Only who is in the wedge gets an instance.
  // Everything about the person that is a number waits in `person` (the order is crowd.put's, src/streetlife/crowd3d.js):
  // passed as arguments, every number of every person on screen would be a small object on the heap, every frame.
  const person = new Float64Array(12);
  function actor(v, motion, id) {
    const x = person[0], y = person[1], z = person[2], th = person[3], size = person[4], phase = person[5], fade = person[6], tilt = person[7];
    if (v.pair) {
      const dx = Math.cos(th) * .33 * size, dz = Math.sin(th) * .33 * size, sun = person[8], light = person[9], elapsed = person[10], duration = person[11];
      crowd.add(x - dx, y, z + dz, th, size, 'nightboy', motion === 'brolly' ? 'walk' : motion === 'brollyidle' || motion === 'talk' ? 'idle' : motion, phase, fade, tilt, id, sun, light, elapsed, duration);
      return crowd.add(x + dx, y, z - dz, th, size, 'nightgirl', motion, phase + .17, fade, -tilt, id, sun, light, elapsed, duration);
    }
    if (v.chair || v.stroller || v.dog) {
      if (v.chair) motion = 'seated';
      // Only the walker goes flying, never the dog or the pram.
      if (!tilt) accessories.add(x, y, z, th, size, v.id, phase, fade);
    }
    return crowd.put(person, v.id, motion, id);
  }

  // What someone on their feet does with their hands, and what is in them. The poses are baked
  // (crowd3d-bake.js), the things are small instanced shapes (crowd3d-props.js): umbrellas show
  // as far as the rest of the crowd, the small ones only close by.
  const ELDER = U(NV), HELD = U(NV), BAG = U(NV);   // BAG: 1 always has a shopping bag, 2 some do
  VARIANTS.forEach((v, k) => {
    HELD[k] = v.chair || v.stroller || v.dog ? 2 : v.pair ? 1 : 0; ELDER[k] = /^(nonn|coppola)/.test(v.id) ? 1 : 0;
    BAG[k] = HELD[k] ? 0 : /^(borsa|shopper)/.test(v.id) ? 1 : /^(signora|nonna|vendor2)/.test(v.id) ? 2 : 0;
  });
  const company = { party: 0, seat: 0, base: 0, phone: false };   // filled in for gesture(), one for everybody
  const handfuls = Array.from({ length: 3 }, () => ({})), grip = new THREE.Vector3(); let inHand = 0, sipPhase = 0;
  const take = (kind, side, tint = 0, open = 1, lean = 0) => { const it = handfuls[inHand++]; it.kind = kind; it.side = side; it.tint = tint; it.open = open; it.lean = lean; };
  function handle(i, motion, pose, dist) {
    inHand = 0;
    const v = VAR[i], held = HELD[v]; if (held === 2) return motion;
    const me = who(i), id = VARIANTS[v].id, still = motion === 'idle', close = dist < 42;
    const open = WX.precip > .08 && ownsUmbrella(me, id) ? umbrellaOpen(me, WX.precip) : 0;
    const bag = BAG[v] === 1 || BAG[v] === 2 && roll(me, 60) < .3;
    if (bag && close) take('bag', 1, BAGS[Math.floor(roll(me, 61) * BAGS.length)]);
    if (open > 0) { take('umbrella', 0, Math.floor(roll(me, 62) ** 1.6 * 6), .15 + .85 * open, held ? 0 : -.08); return still ? 'brollyidle' : 'brolly'; }
    if (held) return motion;
    if (!RX[i] && ELDER[v] && roll(me, 63) < .38) { if (close) take('cane', 0); return motion; }
    const beer = VARIANTS[v].drink, coffee = !RX[i] && ACT[i] === 2 && GKND[i] === 1;
    if (beer || coffee) {
      const sipping = still && !RX[i] && pose === 5, every = coffee ? 5.1 : 7.3, lasts = coffee ? 2.2 : 1.7;
      sipPhase = sipping ? ((lodClock + i * 1.913) % every) / lasts : 0; if (sipPhase > .999) sipPhase = .999;
      if (close) take('cup', 0, coffee ? PAPER_CUP : BEER, 1, sipping ? -1.1 * Math.sin(Math.PI * sipPhase) : 0);
      return sipping ? 'sip' : motion;
    }
    if (!still) return motion;
    if (RX[i] === R_FILM) { if (close) take('cell', 0); return 'film'; }
    if (RX[i]) return RX[i] === R_EYE && (pose === 5 || talkI === i) ? 'talk' : motion;
    const chat = CHAT[i] && ACT[i] === 2 && GKND[i] === K_CHAT;
    if (chat) { company.party = 2; company.seat = CHAT[i] & 1; company.base = CHAT[i] >> 1; company.phone = false; }
    else { company.party = PARTY[i]; company.seat = PLACE[i]; company.base = CREW[i]; company.phone = !!PHONE[v]; }
    let act = gesture(me, sharing ? streetTime : lodClock, company);
    if (bag && act !== 'talk') act = 'idle';
    if (act === 'phone' && close) take('cell', 0);
    return act;
  }
  function draw(cam, wobble = false) {
    cam = cam || camera; cam.updateMatrixWorld(); viewWedge(cam);
    const solid = is3D();
    if (LPC && crowd && (solid || crowd.failed)) {
      atlas.crowdReady(solid);
    }
    // An atlas of outlines has the shadows and no people to show: nobody until the 3D crowd is there, behind the loading screen.
    const outlined = !!atlas.stats.mask;
    shadowMat.uniforms.uMaskOnly.value = outlined;
    if (outlined && !solid) sprites.visible = sSprites.visible = false;
    else if (!solid && !sprites.visible) { sprites.visible = true; sSprites.visible = !!sOnA; }
    if (solid) {
      // Keep the existing projected shadows & water ripples. The meshes
      // carrying the billboard colours no longer need a render pass.
      sprites.visible = sSprites.visible = false;
      crowd.begin(nightK, cam);
      accessories.begin(nightK);
      cpxCast = cam.position.x; cpzCast = cam.position.z;
      drawCast();
      crowdState.near?.(crowd,cam.position,inWedge,wobble ? null : cam);
      for (const extra of extras) extra();
    }
    if (quality.cap <= 0) {
      if (solid) { crowd.end(); accessories.end(); }
      return;
    }
    const R = quality.R;
    // write the instance buffers
    const pos = aPos.array, A = aA.array, B = aB.array, n = N.n;
    const cpx = cam.position.x, cpz = cam.position.z, fadeStart = R + 12;
    let w = 0;
    for (let i = 0; i < n; i++) {
      const x = X[i], z = Z[i], st = ST[i];
      if (!inSight(i, true)) continue;
      const dxc = cpx - x, dzc = cpz - z, dist = hyp2(dxc, dzc) || 1;
      if (dist > fadeStart) continue;   // (faded out)
      if (streetPaths[i]?.heightDirty) {
        Y[i]=groundY(x,z)+(raisedMask(x,z)?CURB:0);
        streetPaths[i].heightDirty=false;
      }
      pos[w * 3] = x; pos[w * 3 + 1] = Y[i] + HOP[i]; pos[w * 3 + 2] = z;
      let dir, pose;
      if (st >= FLY) { dir = 0; pose = st === FLY ? 1 : 0; }
      else {
        if (st === DODGE) pose = 1;
        else if (V[i] < 0.12) { pose = RX[i] === R_COWER ? POSE_SIT : RX[i] === R_FILM || (RX[i] === R_EYE && POINTS[VAR[i]] && EYC[i] > 26) ? 5 : 0; if (!RX[i] && POSEF[i]) pose = POSEF[i]; else if (!RX[i] && ACT[i] === 2 && GKND[i] === 1 && ((lodClock + i * 1.913) % 5.1) < 2.2) pose = 5; else if (!RX[i] && VARIANTS[VAR[i]].drink && ((lodClock + i * 1.913) % 7.3) < 1.7) pose = 5; }   // idle: now and then a sip
        else { const ph = Math.floor((PH[i] % 1) * 4) & 3; pose = VAR[i] === WCV ? ph : ph + 1; }
      }
      const variant = VARIANTS[VAR[i]];
      let scale = SIZE[i];
      if (solid && sharedWalkerShadows && st < FLY && !comeback[i] && pose <= 4 &&
          !variant.chair && !variant.stroller && !variant.dog && !variant.pair && VAR[i]!==WCV) {
        const step = st===DODGE || V[i]>2.25 ? 9 : V[i]>=.12 ? 1 : 0;
        scale = walkerCell(variant,TH[i],step,PH[i],scale);
      } else {
        if (st < FLY) {
          // angle between the camera and the walking direction picks front / back / left / right
          faceVector(i);
          const wx = faceX[i], wz = faceZ[i], tx = dxc / dist, tz = dzc / dist;
          const s = wx * tx + wz * tz, c = wx * tz - wz * tx;     // c > 0: walking to the right on screen
          dir = sideOf(s, c, DIR[i] - 1); DIR[i] = dir + 1;
        }
        lodSee = dxc * camFwdX + dzc * camFwdZ < 0;
        lodPick(VAR[i], dir, pose, dist, SIZE[i], NEARF[i]);
      }
      NEARF[i] = lodNear;
      A[w * 4] = lodX; A[w * 4 + 1] = lodY; A[w * 4 + 2] = SLAPPED[i] && st === FLY ? SIZE[i] * (1.35 + 0.35 * Math.max(0, 1 - TMR[i] * 3)) : scale; A[w * 4 + 3] = ROLL[i];
      const fade = clamp((fadeStart - dist) / 16, 0, 1) * clamp(AGE[i] / 0.8, 0, 1) * (LEAVE[i] >= 0 ? Math.max(0, LEAVE[i]) : 1);
      if (solid) {
        const retort = comeback[i] > 0;
        const motion = st === FLY ? (TMR[i] >= TFLY[i] ? 'down' : 'air') : st === LIE ? 'down' : st === GETUP ? 'rise'
          : retort ? 'curse' : RX[i] === R_COWER ? 'cower'
          : pose === POSE_SIT || pose === POSE_SIT_SIP ? (GKND[i] === SPOTK.bench ? 'seated' : 'floor')
          : st === DODGE || V[i] > 2.25 ? 'run' : V[i] >= .12 ? 'walk' : 'idle';
        const kit = st <= WAIT && (motion === 'walk' || motion === 'idle') && dist < 90 ? handle(i, motion, pose, dist) : motion;
        const phase = kit === 'sip' ? sipPhase : kit !== motion && kit !== 'brolly' ? lodClock * (kit === 'talk' ? .42 : .22) + (UID[i] % 31) / 31 : retort ? 1 - comeback[i] / 1.15 : st === GETUP ? TMR[i] / .45
          : V[i] >= .12 ? PH[i] : lodClock * .48 + (UID[i] % 31) / 31;
        const th = retort ? Math.atan2(car.x - x, car.z - z) : TH[i];
        person[0] = x; person[1] = Y[i] + HOP[i]; person[2] = z; person[3] = th; person[4] = SIZE[i]; person[5] = phase; person[6] = fade; person[7] = ROLL[i];
        person[8] = SHC[i]; person[9] = BRI[i]; person[10] = TMR[i]; person[11] = motion === 'air' ? TFLY[i] : 0;
        actor(variant, kit, who(i));
        if (!ROLL[i]) for (let k = 0; k < inHand; k++) { const it = handfuls[k]; accessories.carry(it.kind, crowd.hand(it.side, grip), TH[i], it.tint, fade, it.open, it.lean); }
        inHand = 0;
      }
      B[w * 4] = fade; B[w * 4 + 1] = SHC[i] * (1 - nightK); B[w * 4 + 2] = BRI[i]; B[w * 4 + 3] = -DYE[i] / 32;   // iB.w every frame: the slots shift as people come and go, and one a bather had last frame would sink this one to the neck (and clip it)
      w++;
    }
    const nc = writeChairs(w, cpx, cpz, fadeStart), nb = writeBeach(w + nc, cpx, cpz, fadeStart), all = w + nc + nb;
    // only the part in use goes to the GPU
    if (solid) { crowd.end(); accessories.end(); }
    uploadPeople(aPos, aA, aB, all);
    sprites.geometry.instanceCount = shadows.geometry.instanceCount = all;
  }

  // ======================================================================== the lapa meets a pedestrian (runs at 120 Hz)
  // Only who is within reach of the lapa is asked at each step: the list is taken once a frame (the crowd only moves in update) and again when the lapa
  // has gone NEAR_M metres from where it was taken, in the crowd's own order, so the same people are met in the same order as when everyone was asked.
  const COFF = [-1.0, 0, 1.0], CR = 0.72, PR = 0.3, NEAR_M = 4, nearList = new Int16Array(CAP);
  let nearN = 0, nearX = 0, nearZ = 0, nearStale = true;
  function collidePlayer(c) {
    collideBeach(c); collideDancers(c);
    const probes=c.foot?.a||COFF, radius=c.foot?.r||CR, reach=(c.foot?.hl||2)+1;
    const n = N.n; if (!n) return;
    if (nearStale || Math.abs(c.x - nearX) > NEAR_M || Math.abs(c.z - nearZ) > NEAR_M) {
      nearStale = false; nearX = c.x; nearZ = c.z; nearN = 0;
      for (let i = 0, r = reach + NEAR_M; i < n; i++) { const dx = X[i] - c.x, dz = Z[i] - c.z; if (dx <= r && dx >= -r && dz <= r && dz >= -r) nearList[nearN++] = i; }
    }
    const spd = hyp2(c.vx, c.vz), sfx2 = Math.sin(c.th), sfz2 = Math.cos(c.th);
    for (let q = 0; q < nearN; q++) {
      const i = nearList[q], dx0 = X[i] - c.x, dz0 = Z[i] - c.z;
      if (Math.abs(dx0)>reach || Math.abs(dz0)>reach || ST[i] >= FLY) continue;
      for (let k = 0; k < probes.length; k++) {
        const dx = X[i] - (c.x + sfx2 * probes[k]), dz = Z[i] - (c.z + sfz2 * probes[k]), d2 = dx * dx + dz * dz, rr = radius + PR;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d;
        if (spd > WALKER_KNOCK) {
          knock(i, nx, nz);
          const f = 0.025; c.vx -= c.vx * f; c.vz -= c.vz * f;     // a pedestrian is a speed bump, not a wall
        } else pushOut(i, nx, nz, rr - d);
        break;
      }
    }
  }

  // ======================================================================== scripted characters (missions)
  // A few extra sprites steered by another module (src/events/missions.js), drawn with the same atlas and shader as the crowd.
  //   spawnScripted(variant, x, z) -> id     variant: index into VARIANTS or its id ('tourist', 'vendor'...); -1 when full
  //   walkTo(id, x, z, speed, onArrive)      straight-line walk (no pathfinding: keep it short), speed in m/s
  //   face(id, x, z)                         turn towards a point
  //   attachTo(id, fn, { seated, blend })    fn(out) fills out.x/out.y/out.z/out.th each frame (out.y = hip height when seated);
  //                                          a seated sprite shows no legs. blend: seconds to hop from where it stands to the seat
  //   detach(id)                             back to standing on the ground where it is
  //   setBounce(id, on)                      jump up and down on the spot (hailing a taxi)
  //   setSize(id, k)                         scale the sprite (1 = as the crowd)
  //   info(id) -> { x, y, z, state }         state: 'stand' | 'walk' | 'seat'
  //   remove(id); near(x, z, r) -> crowd members within r; onKnock(fn(x, z, variant, punch)) when the lapa sends a crowd member flying
  function uploadPrefix(attr, count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
  function uploadPeople(pos, a, b, count) {
    if (!count) return;
    uploadPrefix(pos, count); uploadPrefix(a, count); uploadPrefix(b, count);
  }

  // Scripted crowds move on every frame, but their poses and lighting
  // often stay put for a beat. Track those two attributes as exact words.
  // Passengers append a separate tail after the standing people and seats.
  function changedRows(attr) {
    const words = new Uint32Array(attr.array.buffer), queued = new Uint32Array(words.length);
    return (first, end) => {
      let lo = first * 4, hi = end * 4;
      while (lo < hi && words[lo] === queued[lo]) lo++;
      if (lo === hi) return;
      while (words[hi - 1] === queued[hi - 1]) hi--;
      lo &= ~3; hi = (hi + 3) & ~3;
      queued.set(words.subarray(lo, hi), lo);
      // A skipped draw leaves the range outstanding until Three consumes it.
      const pending = attr.updateRanges[0];
      if (pending) {
        hi = Math.max(hi, pending.start + pending.count);
        pending.start = Math.min(lo, pending.start);
        pending.count = hi - pending.start;
      } else attr.addUpdateRange(lo, hi - lo);
      attr.needsUpdate = true;
    };
  }
  const SC = 96, RC = 96, DNC = 360, OC = 64, FAN = 46;   // (and 64 at the end for the people in the traffic's cars, see occupant)   // 96 places for the missions and the groups, 96 more for the people riding the monopattini and the vespas of the traffic (spawnRider), who are in nobody's way, and 360 for the folk dancers and their onlookers and the crowd of the dancehall of Piazza Magione (spawnDancer)
  const sPos = new THREE.InstancedBufferAttribute(new Float32Array((SC + RC + DNC + OC + FAN) * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const sA = new THREE.InstancedBufferAttribute(new Float32Array((SC + RC + DNC + OC + FAN) * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const sB = new THREE.InstancedBufferAttribute(new Float32Array((SC + RC + DNC + OC + FAN) * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const posesChanged = changedRows(sA), lightingChanged = changedRows(sB);
  function uploadScripted(first, end) {
    uploadPrefix(sPos, end);
    posesChanged(first, end);
    lightingChanged(first, end);
  }
  const mkGeoS = () => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quadPos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(quadUv, 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iPos', sPos); g.setAttribute('iA', sA); g.setAttribute('iB', sB);
    g.instanceCount = 0; return g;
  };
  const sSprites = new THREE.Mesh(mkGeoS(), spriteMat); sSprites.frustumCulled = false; sSprites.renderOrder = 2; sSprites.name = 'crowd_scripted'; scene.add(sSprites);
  const sShadows = new THREE.Mesh(mkGeoS(), shadowMat); sShadows.frustumCulled = false; sShadows.renderOrder = 1; sShadows.name = 'crowd_scripted_shadows'; scene.add(sShadows);
  let sOnA = true, sOnB = true;   // hidden while they hold nobody (a draw of no instance still costs its program and state), switched only when that changes, so whoever else hides them is not undone
  const sShow = (a, b) => { if (a !== sOnA) sSprites.visible = sOnA = a; if (b !== sOnB) sShadows.visible = sOnB = b; };
  const scripted = new Map(); let nextScriptId = 1, scriptClock = 0;
  const vIndex = v => {   // a type id picks one of its people at random (a named one, like 'amico1_giacca', has just one)
    if (typeof v === 'number') return v;
    const l = variantsOf(v); const i = l.length ? l[(Math.random() * l.length) | 0] : 0;
    atlas.buildNow(rendererRef, i); return i;
  };
  const groundAt = (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0);
  let nRiders = 0, nDancers = 0;
  function spawnScripted(variant, x, z, rider, dancer) {
    if (dancer ? nDancers >= DNC : rider ? nRiders >= RC : scripted.size - nRiders - nDancers >= SC) return -1;
    const id = nextScriptId++, v = vIndex(variant==='mr_prince' ? 'suit' : variant);
    if (rider) nRiders++; if (dancer) nDancers++;
    scripted.set(id, { groupIds: [id], customLook:variant==='mr_prince' ? {id:variant} : null, rider: !!rider, dancer: !!dancer, pose: -1, lift: 0, roll: 0, id, v, x, z, y: groundAt(x, z), th: Math.random() * TAU, size: 1, state: 'stand', tx: x, tz: z, speed: 1.2, ph: Math.random(), cb: null,
      att: null, seated: false, blend: 0, bt: 0, from: null, hip: 0, bounce: false });
    return id;
  }
  function spawnWriter(variant,x,z,cx,cz) {
    const id=spawnScripted(variant,x,z);
    if (id>=0) {
      const person=scripted.get(id);
      person.sit=true; person.writer=variant;
      face(id,cx,cz);
    }
    return id;
  }
  const scriptedGet = id => scripted.get(id);
  function walkTo(id, x, z, speed, cb) { const c = scripted.get(id); if (!c) return; c.state = 'walk'; c.tx = x; c.tz = z; c.speed = speed || (VARIANTS[c.v].speed || 1.1); c.cb = cb || null; }
  function face(id, x, z) { const c = scripted.get(id); if (c) c.th = Math.atan2(x - c.x, z - c.z); }
  function attachTo(id, fn, o) {
    const c = scripted.get(id); if (!c) return;
    o = o || {}; c.att = fn; c.seated = !!o.seated; c.blend = o.blend || 0; c.bt = 0; c.from = c.blend ? { x: c.x, y: c.y, z: c.z } : null; c.state = 'seat';
  }
  function detach(id) { const c = scripted.get(id); if (!c) return; c.att = null; c.seated = false; c.state = 'stand'; c.y = c.hipY !== undefined ? c.hipY - ((LPC ? LPC_HIP : (VARIANTS[c.v].leg || 19) * LK - 1) * PX) : c.y; }
  function setBounce(id, on) { const c = scripted.get(id); if (c) c.bounce = !!on; }
  function setSize(id, k) { const c = scripted.get(id); if (c) c.size = k; }   // 1 is an adult of the crowd; the carriages' passengers are drawn a little smaller to fit the seats
  function remove(id) { const c = scripted.get(id); if (c && c.rider) nRiders--; if (c && c.dancer) nDancers--; scripted.delete(id); }
  // A person standing on a monopattino of the traffic (src/traffic/traffic.js): one of the young and the everyday, drawn standing with both hands on the handlebar (the ride cell) by the scripted draw, placed each frame by fn
  // (see attachTo). Not in the crowd's arrays, so nobody counts, shouts at or knocks over this person; remove(id) when the scooter goes.
  const RIDERS = RIDE_TYPES;
  function spawnRider(x, z, fn, variant, stableId) {   // variant: who rides (the police scooters: 'vigile', 'carabiniere'), else one of RIDERS
    const fixed = Number.isInteger(stableId);
    let who = variant ?? RIDERS[((fixed ? roll(stableId,14) : Math.random()) * RIDERS.length) | 0];
    if (fixed && typeof who !== 'number') {
      const list = variantsOf(who);
      who = list[Math.floor(roll(stableId,15)*list.length)] ?? 0;
    }
    const id = spawnScripted(who, x, z, true); if (id < 0) return id;
    const c = scripted.get(id); c.size = 0.97 + (fixed ? roll(stableId,16) : Math.random()) * 0.06; c.att = fn; c.state = 'ride'; return id;
  }
  // The people in traffic's cars share the crowd renderer. No independent simulation
  // steps them. Each frame the traffic calls occupant() once per nearby passenger and writes one more
  // instance after the scripted ones into the same buffers: the same mesh, material, atlas and draw call (no shadow: they sit inside). The legs are hidden like any
  // seated passenger's (iB.w) in the fallback; the 3D batch uses the hip anchor directly.
  //   occupantsBegin(cam); occupant(who, x, hipY, z, th, fade, law) ...; occupantsEnd()      who: any whole number, the same every frame for the same person; law: an officer
  const OCC_SIZE = 0.62, OCC_BRIGHT = 0.62, OCC_SUN = 0.35;   // three fifths of the crowd's size, whose heads are big, to fit under a car's roof (the carriages' passengers are 0.84), and in the shade of the roof behind tinted glass
  let sK = 0, occN = 0, occCast = null, occX = 0, occY = 0, occZ = 0;
  const occupants = Array.from({ length: OC }, () => ({}));
  function occupantsBegin(cam) {
    occN = 0; occX = cam.position.x; occY = cam.position.y; occZ = cam.position.z;
    if (!occCast) { occCast = []; for (let i = 0; i < VARIANTS.length; i++) { const v = VARIANTS[i]; if (v.w[1] > 0 && !v.pair && !v.dog && !v.chair && !v.stroller && !v.run && !v.bare && !(v.h < 1.5) && !(v.hat && (v.hat.type === 'straw' || v.hat.type === 'helmet')) && i !== WCV && i !== HEALV && i !== CHAIRV) occCast.push(i); } if (!occCast.length) occCast.push(0); }   // ordinary people of the streets by day, one to a sprite
  }
  // law: an officer (the patrol cars, src/vehicles/cabin.js CREW.law): the carabiniere, the one uniform of the cast, and nobody else while he is not in the atlas yet
  const LAWV = VARIANTS.findIndex(v => v.id === 'carabiniere');
  function occupant(who, x, hipY, z, th, fade, law) {
    if (occN >= OC) return;
    let vi = law && LAWV >= 0 ? LAWV : occCast[who % occCast.length];
    if (!is3D() && !atlas.farDone[vi]) { atlas.prioritise(vi); if (vi === LAWV) return; vi = occCast[(who >>> 4) % occCast.length]; if (!atlas.farDone[vi]) return; }   // not drawn into the atlas yet (the first seconds): somebody else, or the seat is empty for now
    const dx = occX - x, dz = occZ - z, up = occY - hipY;
    if (up > 0 && up * up > 6 * (dx * dx + dz * dz)) return;   // seen from almost straight above (steeper than 68 degrees) nobody shows under the roof, and a sprite on edge is a line of stray texels through it
    const i = sK + occN++, dist = hyp2(dx, dz) || 1, wx = Math.sin(th), wz = Math.cos(th), s = (wx * dx + wz * dz) / dist, cc = (wx * dz - wz * dx) / dist;
    const leg = LPC ? LPC_HIP + 1 : (VARIANTS[vi].leg || 19) * LK, sp = sPos.array, sa = sA.array, sb = sB.array;
    if (is3D()) {
      const o = occupants[occN - 1];
      o.v = vi; o.th = th; o.y = hipY; o.id = who;
      sp[i * 3] = x; sp[i * 3 + 1] = hipY; sp[i * 3 + 2] = z;
      sb[i * 4] = fade;
      return;
    }
    lodSee = false; lodPick(vi, Math.abs(s) >= Math.abs(cc) ? (s > 0 ? 0 : 1) : (cc > 0 ? 3 : 2), 0, dist, OCC_SIZE, false);
    sp[i * 3] = x; sp[i * 3 + 1] = hipY - (leg - 1) * PX * OCC_SIZE; sp[i * 3 + 2] = z;
    sa[i * 4] = lodX; sa[i * 4 + 1] = lodY; sa[i * 4 + 2] = OCC_SIZE; sa[i * 4 + 3] = 0;
    sb[i * 4] = fade; sb[i * 4 + 1] = OCC_SUN * (1 - nightK); sb[i * 4 + 2] = OCC_BRIGHT; sb[i * 4 + 3] = (GROUND + leg - 1.3) / CELL_H;
  }
  function occupantsEnd() {
    const n = sK + occN, g = sSprites.geometry;
    if (occN && !is3D()) uploadScripted(sK, n);
    if (g.instanceCount !== n) g.instanceCount = n;
    sShow(n > 0, sOnB);
  }
  // The people of the dance of Piazza Bellini (src/streetlife/dancers.js): a person of the cast placed by the dance every frame, the dancers with a cell of their own (DANCE_CAST of the atlas), the onlookers standing.
  //   spawnDancer(variant number, x?, z?) -> id (-1 when the places are taken)    dance(id, x, z, th, pose, lift): where, which way, which cell (-1 stands or walks as a person of the crowd does), metres off the ground
  //   setSolids([x, z, r, x, z, r...], key) more round obstacles of the same kind (the parked police car, the dancehall's stage and speakers), [] to take them away
  //   walkAt(x, z) -> the walkability mask's class there (0 blocked or not drawn yet, 1 paving, 2 carriageway or grass, 3 zebra)
  // Nobody of them can be knocked over: the lapa meets them like a bollard (collideDancers), stopped and pushed back, no flight, no noise.
  function spawnDancer(v, x = 0, z = 0, appearanceId) {
    const id = spawnScripted(v, x, z, false, true);
    if (id >= 0 && appearanceId != null) scripted.get(id).appearanceId = appearanceId;
    return id;
  }
  function dance(id, x, z, th, pose, lift, beat, groovePhase) {
    const c = scripted.get(id); if (!c) return;
    c.groovePhase = groovePhase;
    c.beat = beat; c.x = x; c.z = z; c.th = th; c.pose = pose; c.lift = lift; }
  let solids = []; const solidsBy = {};
  const setSolids = (list, key = 'dance') => { solidsBy[key] = list; solids = [].concat(...Object.values(solidsBy)); };   // key: whose they are (the dance of Piazza Bellini, the dancehall of Piazza Magione), so one does not take away the other's
  // the lapa against the dancers, the onlookers and the other solids (runs at 120 Hz with the crowd's): its body probes against a circle of 0.3 m, the same push as a solid prop's (src/props/props.js solid)
  function bumpSolid(c, x, z, r, sfx2, sfz2) {
    const dx0 = x - c.x, dz0 = z - c.z;
    const reach=(c.foot?.hl??3)+r;
    if (Math.abs(dx0)>reach || Math.abs(dz0)>reach) return;
    const probes=c.foot?.a||COFF, radius=c.foot?.r||CR;
    for (let k = 0; k < probes.length; k++) {
      const dx = c.x + sfx2 * probes[k] - x, dz = c.z + sfz2 * probes[k] - z, d2 = dx * dx + dz * dz, rr = radius + r;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d, pen = rr - d;
      c.x += nx * pen; c.z += nz * pen;
      const vn = c.vx * nx + c.vz * nz;
      if (vn < 0) { c.vx -= 1.25 * vn * nx; c.vz -= 1.25 * vn * nz; c.vf = c.vx * sfx2 + c.vz * sfz2; }
      return;
    }
  }
  function collideDancers(c) {
    if (!nDancers && !solids.length) return;
    const sfx2 = Math.sin(c.th), sfz2 = Math.cos(c.th);
    if (nDancers) for (const d of scripted.values()) if (d.dancer) bumpSolid(c, d.x, d.z, PR, sfx2, sfz2);
    for (let q = 0; q < solids.length; q += 3) bumpSolid(c, solids[q], solids[q + 1], solids[q + 2], sfx2, sfz2);
  }
  // A named group at a spot (a crowd in front of a pub, a gang at a bench): spawnCrowd({ x, z, radius, count, mix, props }) -> array of ids
  //   pose: 'sit' puts them on the ground (knees up, hands on the knees or a drink in one hand, sipping now and then); only people who can sit are picked (those with a drink, the young everyday types)
  //   mix: { family or type id: weight, ... } over the families below or any type id ('nonna', 'metal_long'...); default everyday people. props: 'beer' picks people who hold a bottle
  //   or a pint (the night and metal looks do) and has them sip now and then. People stand in small knots facing one another and do not move; removeCrowd(ids) takes them away again.
  //   Needs the near scripted slots (96 in all, shared with the missions), so keep groups to a dozen or so. Members already placed are not moved if the call runs short of room.
  const FAMILIES = {
    metal: ['metal_long', 'metal_vest', 'metal_leather', 'metal_bald', 'metal_f', 'metal_f2'], night: ['nightboy', 'nightboy2', 'nightgirl', 'nightgirl2', 'nightgirl3', 'dj'],
    young: GROUPS.young, elders: GROUPS.elders, fans: GROUPS.fans, tourists: GROUPS.tour, swim: GROUPS.swim, summer: GROUPS.summer, locals: ['coppola', 'coppola2', 'nonno', 'ragazzo', 'ragazzo2', 'borsa', 'signora', 'suit'], beach: GROUPS.beach, market: GROUPS.market,
  };
  function spawnCrowd(o) {
    const key=streetId(Math.round(o.x*8),Math.round(o.z*8));
    let draw=0;
    const random=()=>roll(key,++draw);
    const out = [], R = Math.max(1, o.radius || 4), want = Math.max(1, o.count | 0 || 6), beer = o.props === 'beer', sit = o.pose === 'sit';
    const mix = o.mix && Object.keys(o.mix).length ? o.mix : { locals: 1 }, pool = [], wts = [];
    for (const k of Object.keys(mix)) for (const id of FAMILIES[k] || [k]) for (const vi of variantsOf(id)) { if (beer && !VARIANTS[vi].drink && Object.keys(mix).some(q => FAMILIES[q] && FAMILIES[q].some(i => variantsOf(i).some(j => VARIANTS[j].drink)))) continue; pool.push(vi); wts.push(mix[k] / (FAMILIES[k] ? FAMILIES[k].length : 1)); }
    if (sit) { const sp2 = pool.filter(vi => VARIANTS[vi].sit); if (sp2.length) { for (let k = pool.length - 1; k >= 0; k--) if (!VARIANTS[pool[k]].sit) { pool.splice(k, 1); wts.splice(k, 1); } } }
    if (!pool.length) return out;
    const sum = wts.reduce((a, b) => a + b, 0), spots = [];
    const knots = Math.max(1, Math.round(want / 4));
    for (let k = 0; k < knots; k++) { const a = random() * TAU, d = R * Math.sqrt(random()); spots.push([o.x + Math.cos(a) * d, o.z + Math.sin(a) * d]); }
    for (let n = 0; n < want; n++) {
      let r = random() * sum, j = 0; for (; j < wts.length - 1; j++) if ((r -= wts[j]) <= 0) break;
      const vi = pool[j];
      let px = 0, pz = 0, ok = false;
      const kn = spots[n % knots];
      for (let t = 0; t < 14 && !ok; t++) {
        const a = random() * TAU, d = 0.9 + random() * 0.7 + t * 0.12; px = kn[0] + Math.cos(a) * d; pz = kn[1] + Math.sin(a) * d;
        if (hyp2(px - o.x, pz - o.z) > R + 1.5 || o.exclude?.(px,pz)) continue;
        if (wtAt(px, pz) !== null && !cell(px, pz) && !o.anywhere) continue;
        ok = true; for (const id2 of out) { const c2 = scripted.get(id2); if (c2 && (c2.x - px) ** 2 + (c2.z - pz) ** 2 < 0.55) { ok = false; break; } }
      }
      if (!ok) continue;
      const id = spawnScripted(vi, px, pz); if (id < 0) break;
      const c = scripted.get(id); c.appearanceId=Math.floor(roll(key,5000+n)*4294967296); c.th = Math.atan2(kn[0] - px, kn[1] - pz) + (random() - 0.5) * 0.9; c.size = 0.97 + random() * 0.06; c.drinking = beer && !!VARIANTS[vi].drink; c.crowd = true; c.restHeading=c.th; c.groupIds=out; c.sit = sit && !!VARIANTS[vi].sit;
      out.push(id);
    }
    return out;
  }
  // Called only for a guest actively moving aside. Keep the route back
  // to each original place free even while two friends are stepping.
  const guestPoint={x:0,z:0,footY:0};
  function guestClear(x,z,g) {
    if(!walkCell(x,z) || crossesWall(g.x,g.z,x,z))return false;
    for(const id of g.groupIds){
      const other=scripted.get(id);
      if(!other || other===g)continue;
      if((x-other.tx)**2+(z-other.tz)**2<.58**2 ||
         (x-other.x)**2+(z-other.z)**2<.58**2)return false;
    }
    guestPoint.x=x;guestPoint.z=z;guestPoint.footY=g.y;
    return !props?.collideFoot?.(guestPoint,.23,true);
  }
  function removeCrowd(ids) { for (const id of ids || []) remove(id); }
  function info(id) { const c = scripted.get(id); return c ? { x: c.x, y: c.y, z: c.z, state: c.state } : null; }
  function near(x, z, r) {
    let n = 0; const r2 = r * r;
    for (let i = 0; i < N.n; i++) { if (ST[i] >= FLY) continue; const dx = X[i] - x, dz = Z[i] - z; if (dx * dx + dz * dz < r2) n++; }
    return n;
  }
  // Whoever is in the strip ahead of a rider on the pavement (src/traffic/traffic.js), or on a pedestrian street: the distance along (fx, fz) to the nearest person (1e9 when the strip is clear).
  // Looks in the spatial hash of this frame only, a few buckets, so it costs nothing to the people themselves.
  function walkerAhead(x, z, fx, fz, len, half, vehicle, stamp) {
    const shared = sharing && stamp !== undefined;
    const hw = half + 0.3, ex = x + fx * len, ez = z + fz * len;
    const i0 = Math.floor((Math.min(x, ex) - hw) / 1.5), i1 = Math.floor((Math.max(x, ex) + hw) / 1.5), j0 = Math.floor((Math.min(z, ez) - hw) / 1.5), j1 = Math.floor((Math.max(z, ez) + hw) / 1.5);
    let best = 1e9, level;
    // Do not brake for a walker on a different deck. Sample road height
    // only after a candidate passes the strip check.
    for (const c of roadside) {
      const dx=c.x-x, dz=c.z-z, al=dx*fx+dz*fz;
      if(al>0 && al<best && al<len && Math.abs(dx*fz-dz*fx)<hw &&
        (!vehicle || Math.abs(c.y-(level ??= env.traffic.vehicleY(vehicle)))<2))best=al;
    }
    for (let ix = i0; ix <= i1; ix++) for (let iz = j0; iz <= j1; iz++) {
      for (let j = hHead[hkey(ix, iz)]; j >= 0; j = hNext[j]) {
        if (j >= N.n || ST[j] >= FLY) continue;
        const dx = X[j] - x, dz = Z[j] - z, al = dx * fx + dz * fz;
        if (!(al > 0 && al < len && Math.abs(dx * fz - dz * fx) < hw)) continue;
        const distance = shared && ST[j]<=WAIT && !RX[j] && !ACT[j] && !MIR[j]
          ? sharedWalkDistance(streetPaths[j],stamp,X[j],Z[j],fx,fz,al) : al;
        if (distance < best && (!vehicle || Math.abs(Y[j]-(level ??= env.traffic.vehicleY(vehicle)))<2))
          best = distance;
      }
    }
    return best;
  }
  function strikeNearest(x, z, fx, fz, r = 1.65) {
    let best = -1, bd = r * r;
    for (let i = 0; i < N.n; i++) {
      if (ST[i] >= FLY) continue;
      const dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz;
      if (d2 >= bd || dx * fx + dz * fz < 0.15) continue;
      bd = d2; best = i;
    }
    // the people standing in a crowd (a pub's door, src/streetlife/pubs.js) are scripted, and the slap used to go through them. One of them slapped fights back by the street's own way
    // ('pd-grudge', with the mates of the crowd round them counted, src/sciarra/sfida.js opens the Sciarra ring); when nobody takes it up, they fly like anyone else of the street.
    let sc = null, sd = bd;
    for (const c of scripted.values()) {
      if (!slappable(c)) continue;
      const dx = c.x - x, dz = c.z - z, d2 = dx * dx + dz * dz;
      if (d2 >= sd || dx * fx + dz * fz < 0.15) continue;
      sd = d2; sc = c;
    }
    if (sc) {
      const dx = sc.x - x, dz = sc.z - z, d = Math.hypot(dx, dz) || 1, at = { x: sc.x, y: sc.y + 1.25, z: sc.z };
      let mates = 0; for (const c of scripted.values()) if (c !== sc && slappable(c) && !CALM[c.v] && !NONNA[c.v] && !KIDF[c.v] && hyp2(c.x - sc.x, c.z - sc.z) < 7) mates++;
      remove(sc.id);
      const e = new CustomEvent('pd-grudge', { detail: { v: sc.v, x: sc.x, z: sc.z, appearanceId:sc.appearanceId??sc.id, size:sc.size, ok: false, mates: Math.min(2, mates), crowd: true, retaliation: true } });
      if (!CALM[sc.v] && car.onFoot) dispatchEvent(e);
      if (!e.detail.ok) fling(sc.v, sc.x, sc.z, dx / d, dz / d, sc);
      return at;
    }
    if (best < 0) return null;
    const dx = X[best] - x, dz = Z[best] - z, d = Math.hypot(dx, dz) || 1, at = { x: X[best], y: Y[best] + 1.25, z: Z[best] };
    knock(best, dx / d, dz / d, true);
    return at;
  }
  const slappable = c => c.crowd && !c.sit && !c.att && !c.rider && !c.dancer && c.state !== 'seat';
  // the storm of slaps (src/tempiesta.js): up to `max` of whoever is within r fly straight away from (x, z). Returns how many did
  function strikeAround(x, z, r, max) {
    let n = 0;
    for (let i = 0; i < N.n && n < max; i++) {
      if (ST[i] >= FLY) continue;
      const dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      const d = Math.sqrt(d2) || 1; knock(i, dx / d, dz / d, true); n++;
    }
    return n;
  }
  // A Boccia (src/boccia.js): up to `max` of the crowd standing or walking within r of (x, z), nearest first, taken out of the crowd to be played as scripted people.
  // Returns [{ v, x, z, th, d }] (v their look, for spawnScripted). skip(x, z): leave that one where it is (the victim). The crowd fills itself up again as usual.
  const recruitTmp = [];
  function recruit(x, z, r, max, skip, tough = false) {   // tough: nobody calm, elderly or a child (the ones who stop the player, src/sciarra/sfida.js)
    recruitTmp.length = 0;
    for (let i = 0; i < N.n; i++) {
      if (ST[i] >= FLY || VAR[i] === WCV || VAR[i] === HEALV || VAR[i] === CHAIRV || (tough && (CALM[VAR[i]] || NONNA[VAR[i]] || KIDF[VAR[i]]))) continue;
      const d = hyp2(X[i] - x, Z[i] - z); if (d >= r || (skip && skip(X[i], Z[i]))) continue;
      recruitTmp.push(i, d);
    }
    for (const c of scripted.values()) {   // the people standing in a crowd (a pub's door) join in too: as -1 - id
      if (!slappable(c) || CALM[c.v] || NONNA[c.v] || KIDF[c.v]) continue;
      const d = hyp2(c.x - x, c.z - z); if (d >= r || (skip && skip(c.x, c.z))) continue;
      recruitTmp.push(-1 - c.id, d);
    }
    const idx = []; for (let k = 0; k < recruitTmp.length; k += 2) idx.push(k);
    idx.sort((a, b) => recruitTmp[a + 1] - recruitTmp[b + 1]);
    const out = [], take = [];
    for (const k of idx.slice(0, max)) {
      const i = recruitTmp[k];
      if (i < 0) { const c = scripted.get(-1 - i); out.push({ v: c.v, x: c.x, z: c.z, appearanceId:c.appearanceId??c.id, size:c.size, th: c.th, d: recruitTmp[k + 1] }); remove(c.id); continue; }
      if(streetIds[i]) boardedUntil.set(streetIds[i],streetTime+20);
      out.push({ v: VAR[i], x: X[i], z: Z[i], appearanceId:who(i), size:SIZE[i], th: TH[i], d: recruitTmp[k + 1] }); take.push(i);
    }
    take.sort((a, b) => b - a); for (const i of take) removeAt(i);   // from the end, so the swaps of removeAt move nobody still to take
    return out;
  }
  // the nearest of the crowd within r of (x, z), in front of (fx, fz) when there is one there, else all round: { x, z, d, ahead } or null (A Boccia's victim)
  function nearestPerson(x, z, fx, fz, r, skip) {   // skip(x, z): leave that one alone
    let ai = -1, ad = r, ni = -1, nd = r;
    for (let i = 0; i < N.n; i++) {
      if (ST[i] >= FLY || VAR[i] === WCV || VAR[i] === HEALV || VAR[i] === CHAIRV || (skip && skip(X[i], Z[i]))) continue;
      const dx = X[i] - x, dz = Z[i] - z, d = hyp2(dx, dz);
      if (d < nd) { nd = d; ni = i; }
      if (d < ad && dx * fx + dz * fz > 0) { ad = d; ai = i; }
    }
    const i = ai >= 0 ? ai : ni; return i < 0 ? null : { x: X[i], z: Z[i], d: ai >= 0 ? ad : nd, ahead: ai >= 0 };
  }
  // someone of look v put back into the crowd at (x, z) and slapped away along (nx, nz), as strikeNearest does (the end of A Boccia). False when the crowd is full.
  function fling(v, x, z, nx, nz, from) {
    if (N.n >= CAP) return false;
    const i = addAgent(x, z, cell(x, z) || 1, zoneCode(x, z), true, 0, 1); if (i < 0) return false;
    if(from){looks[i]=from.appearanceId??from.id;SIZE[i]=from.size;}
    VAR[i] = v; DYE[i] = 0; AGE[i] = 5; knock(i, nx, nz, true); return true;
  }
  const attOut = { x: 0, y: 0, z: 0, th: 0 }, scriptOrder = [], scriptSeats = [];
  // does the move from (x0, z0) to (x1, z1), padded by 0.3 m, cross a building wall (walls2d; bridge and tunnel walls, s.lv, are left out)
  const cw = new Float64Array(4);
  const cwHit = s => {
    if (s.lv !== undefined) return false;
    const x0 = cw[0], z0 = cw[1], x1 = cw[2], z1 = cw[3], dx = x1 - x0, dz = z1 - z0, ex = s[2] - s[0], ez = s[3] - s[1], den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) return false;
    const ax = s[0] - x0, az = s[1] - z0, t = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den;
    return t >= 0 && t <= 1.15 && u >= 0 && u <= 1;
  };
  function crossesWall(x0, z0, x1, z1) {
    const d = hyp2(x1 - x0, z1 - z0); if (d < 1e-4) return false;
    const k = (d + 0.3) / d; cw[0] = x0; cw[1] = z0; cw[2] = x0 + (x1 - x0) * k; cw[3] = z0 + (z1 - z0) * k;
    return walls2d.some(Math.min(cw[0], cw[2]), Math.min(cw[1], cw[3]), Math.max(cw[0], cw[2]), Math.max(cw[1], cw[3]), cwHit);
  }
  // Race spectators share standing sprites and their shadows, but stay out
  // of recruitment, collisions and the mission character slot budget.
  let roadsideFans = null;
  function raceFans(people) {
    if (people) {
      if (people.length > FAN) throw Error('Race spectator capacity exceeded');
      const variants = ['tifoso','nightgirl','tifoso2','tuta','tifosa','teen','hooded','nightboy','ragazzo']
        .flatMap(variantsOf);
      for (let i=0;i<people.length;i++) {
        const p=people[i];
        p.v=variants[i % variants.length] ?? 0;
        p.pose=0; p.roll=0; p.lift=0;
        p.px=p.x; p.pz=p.z;
      }
    }
    roadsideFans=people;
  }
  // Read the same snapshots for the main camera and the rear-view mirrors.
  let cpxCast = 0, cpzCast = 0;
  function drawCast() {
    const pos = sPos.array, a = sA.array, b = sB.array;
    const n = sSprites.geometry.instanceCount;
    for (let i = 0; i < n; i++) {
      const seat = i >= sK, c = seat ? occupants[i - sK] : scriptOrder[i];
      const x = pos[i*3], y = pos[i*3+1], z = pos[i*3+2], j = i*4;
      if (!inWedge(x,y,z)) continue;
      if (seat) {
        // The traffic anchor is .52 m below eye level on the flat artwork.
        // At 90% scale the 3D eyes sit about .65 m above the hips.
        crowd.add(x,c.y-.13,z,c.th,.9,VARIANTS[c.v].id,'rider',0,b[j],0,c.id,OCC_SUN,OCC_BRIGHT);
        continue;
      }
      const tilt = a[j+3], seated = c.att && c.seated;
      const walk = c.state === 'walk' || c.stepping, running = walk ? c.speed > 2.25 : c.pose >= 1 && c.pose <= 4;
      let phase, motion = c.fight?.pose || (seated || (c.rider && !c.standingRide) ? 'rider' : c.rider ? 'hold' : c.recovery != null ? 'rise' : c.cursing || c.hornUntil>scriptClock ? 'curse'
        : Math.abs(tilt) > 1.4 && c.lift < .05 ? 'down' : Math.abs(tilt) > .35 ? 'air'
        : c.sit ? (c.crowd ? 'floor' : 'seated') : c.dancer && c.pose >= 0 ? 'dance' : running ? 'run' : walk ? 'walk'
        : c.writer ? 'curse' : 'idle');
      const own = c.appearanceId ?? c.id ?? i, glass = c.crowd && c.drinking && VARIANTS[c.v].drink && Math.abs(tilt) < .1;
      if (c.crowd && motion === 'idle') {
        const u = ((lodClock + c.id * 2.31) % 6.1) / 1.7;
        if (glass && u < 1) { motion = 'sip'; phase = u; }
        else {
          // The knots of friends outside a pub talk in turns, four or so to each.
          const knots = Math.max(1, Math.round(c.groupIds.length / 4)), n = c.groupIds.indexOf(c.id);
          company.party = Math.max(2, Math.floor(c.groupIds.length / knots)); company.seat = Math.floor(n / knots); company.base = c.groupIds[n % knots]; company.phone = false;
          motion = gesture(own, scriptClock, company);
          if (glass && motion === 'cross') motion = 'idle';
        }
      }
      const cover = c.crowd && WX.precip > .08 && /^(idle|talk|cross|sip)$/.test(motion) && ownsUmbrella(own, VARIANTS[c.v].id) ? umbrellaOpen(own, WX.precip) : 0;
      if (cover) motion = 'brollyidle';
      phase ??= c.fight?.phase ?? c.recovery ?? c.groovePhase ?? c.beat ?? (walk ? c.ph : scriptClock * (running ? 2 : c.dancer ? 1.4 : .55) + (c.id || i) * .271);
      const anchor = seated ? c.hipY + c.lift : motion === 'rider' ? y + .5 * c.size : y;
      if (c.beat != null || (motion==='idle' && (VARIANTS[c.v].id==='wanderer'||VARIANTS[c.v].id==='wanderer_tweed')))
        accessories.hold(x,anchor,z,c.th,c.size,VARIANTS[c.v].id,motion,phase);
      person[0]=x; person[1]=anchor; person[2]=z; person[3]=c.th; person[4]=c.fight ? Math.min(c.size,1.06) : c.size; person[5]=phase; person[6]=1; person[7]=tilt;
      person[8]=.8; person[9]=1; person[10]=c.fight?.airTime ?? 0; person[11]=c.fight?.duration ?? 0;
      actor(c.customLook || VARIANTS[c.v],motion,own);
      if (cover) accessories.carry('umbrella', crowd.hand(0, grip), c.th, Math.floor(roll(own, 62) ** 1.6 * 6), 1, .15 + .85 * cover, -.08);
      if (glass && (motion === 'sip' || motion === 'idle' || motion === 'talk') && (cpxCast - x) ** 2 + (cpzCast - z) ** 2 < 42 * 42)
        accessories.carry('cup', crowd.hand(0, grip), c.th, BEER, 1, 1, motion === 'sip' ? -1.1 * Math.sin(Math.PI * phase) : 0);
    }
  }

  function updateScripted(dt, cam) {
    dt = clamp(dt, 0, 0.05); scriptClock += dt;
    const cpx = cam.position.x, cpz = cam.position.z;
    const order = scriptOrder; order.length = 0;
    if (!scripted.size && !roadsideFans) { sK = 0; sSprites.geometry.instanceCount = sShadows.geometry.instanceCount = 0; sShow(false, false); return; }
    const sp = sPos.array, sa = sA.array, sb = sB.array;
    let k = 0;
    for (const c of scripted.values()) {
      if(c.crowd){
        const x=c.x,z=c.z;
        if(c.yielding || car.onFoot || peerBodies.length)
          yieldGuest(c,car.onFoot?car:null,peerBodies,dt,guestClear);
        if(dt>0 && trafficBodies.length && !c.sit && !c.att && !c.fight && c.state==='stand' &&
           (x-car.x)**2+(z-car.z)**2<32**2){
          point.x=c.x; point.z=c.z;
          yieldToTraffic(point,x,z,c.y,c.appearanceId,dt,trafficBodies,env.traffic.vehicleY,guestClear,c);
          if(point.x!==c.x || point.z!==c.z){
            c.ph+=Math.hypot(point.x-c.x,point.z-c.z)/1.25;
            c.x=point.x; c.z=point.z; c.stepping=c.yielding=true;
          }
        }
      }
      if (c.state === 'walk') {
        const dx = c.tx - c.x, dz = c.tz - c.z, d = hyp2(dx, dz), step = c.speed * dt;
        if (d <= step + 0.02) { c.x = c.tx; c.z = c.tz; c.state = 'stand'; const cb = c.cb; c.cb = null; if (cb) { try { cb(c.id); } catch (e) { /* ignore */ } } }
        else { c.x += dx / d * step; c.z += dz / d * step; c.ph += step / 1.5; c.th += clamp(angDiff(Math.atan2(dx, dz), c.th), -7 * dt, 7 * dt); }
      }
      if (c.att) {
        c.att(attOut);
        if (c.rider) c.standingRide = attOut.standingRide;
        let ax = attOut.x, az = attOut.z, ay = attOut.y;
        if (c.from && c.blend > 0) { // hop from where it stood into the seat
          c.bt += dt; const u = Math.min(1, c.bt / c.blend), e = u * u * (3 - 2 * u);
          ax = c.from.x + (ax - c.from.x) * e; az = c.from.z + (az - c.from.z) * e; ay = c.from.y + (ay - c.from.y) * e + Math.sin(u * Math.PI) * 0.35;
          if (u >= 1) c.from = null;
        }
        c.x = ax; c.z = az; c.hipY = ay; c.th = attOut.th;
      } else {
        const ty = groundAt(c.x, c.z); c.y += (ty - c.y) * Math.min(1, 14 * dt);
      }
      order.push(c);
    }
    if (roadsideFans) for (let j=0;j<roadsideFans.length;j++) {
      const p=roadsideFans[j];
      const dx=p.x-cpx, dz=p.z-cpz;
      const d2=dx*dx+dz*dz;
      if (d2<85*85 && (!p.checkAt || scriptClock>=p.checkAt)) {
        fitRaceFan(roadsideFans,j,walkCell,groundAt);
        p.checkAt=scriptClock+.45+j*.006;
      }
      if (d2<230*230) order.push(p);
    }
    // thrown, knocked or swept by a script (src/sciarra/brawl.js, src/jobs/job-civic.js, src/sciarra/sfida.js...): in the air, or moved more than 0.25 m in a frame, nobody goes through a wall
    // (the owner, 6 Dec 2026: people "very easily disappear into buildings"); walking to a goal is the script's own business
    // Partition after callbacks have run. Only the standing prefix casts ground shadows.
    for (let i = 0; i < order.length; i++) {
      const c = order[i];
      if (c.state === 'seat' && c.seated) scriptSeats.push(c);
      else if (scriptSeats.length) order[i - scriptSeats.length] = c;
      if (c.att || c.px === undefined) { c.px = c.x; c.pz = c.z; continue; }
      const mx = c.x - c.px, mz = c.z - c.pz;
      if ((c.lift > 0.05 || mx * mx + mz * mz > 0.0625) && c.state !== 'walk' && crossesWall(c.px, c.pz, c.x, c.z)) { c.x = c.px; c.z = c.pz; }
      c.px = c.x; c.pz = c.z;
    }
    for (let i = 0; i < scriptSeats.length; i++) order[order.length - scriptSeats.length + i] = scriptSeats[i];
    scriptSeats.length = 0;
    let standing = 0;
    for (const c of order) {
      const v = VARIANTS[c.v], i = k++, seatedNow = c.att && c.seated, leg = LPC ? LPC_HIP + 1 : (v.leg || 19) * LK;
      if (!seatedNow) standing++;
      const dxc = cpx - c.x, dzc = cpz - c.z, dist = hyp2(dxc, dzc) || 1;
      let y = (seatedNow ? c.hipY - (leg - 1) * PX * c.size : (c.att ? c.hipY : c.y)) + c.lift;
      if (c.bounce && !c.att) y += Math.abs(Math.sin(scriptClock * 6 + c.id)) * 0.16;
      sp[i * 3] = c.x; sp[i * 3 + 1] = y; sp[i * 3 + 2] = c.z;
      if (sharedWalkerShadows && is3D() && !c.att && !c.sit && !c.rider && !c.dancer && !c.writer && !c.fight &&
          !c.cursing && c.beat == null && c.recovery == null && !c.roll && !v.chair && !v.stroller && !v.dog && !v.pair && c.pose<=4) {
        const walk = c.state==='walk' || c.stepping;
        const step = walk ? (c.speed>2.25 ? 9 : 1) : c.pose>=1 ? 9 : 0;
        const scale = walkerCell(v,c.th,step,walk ? c.ph : scriptClock*2+(c.id||i)*.271,c.size);
        sa[i*4]=lodX; sa[i*4+1]=lodY; sa[i*4+2]=scale; sa[i*4+3]=0;
        sb[i*4]=1; sb[i*4+1]=.8*(1-nightK); sb[i*4+2]=1; sb[i*4+3]=0;
        continue;
      }
      // Most dancers keep their heading while their position and pose change.
      if (c.faceAngle !== c.th) {
        c.faceAngle = c.th; c.faceX = Math.sin(c.th); c.faceZ = Math.cos(c.th);
      }
      const wx = c.faceX, wz = c.faceZ, tx = dxc / dist, tz = dzc / dist;
      const s = wx * tx + wz * tz, cc = wx * tz - wz * tx;
      const dir = c.dir = sideOf(s, cc, c.dir ?? -1);
      let pose = 0;
      if (c.state === 'walk') { const ph = Math.floor((c.ph % 1) * 4) & 3; pose = ph + 1; }
      if (c.rider) pose = POSE_RIDE;   // both hands on the handlebar (the standing cell where the atlas has no ride cell)
      if (c.pose >= 0) pose = c.pose;   // a dancer's own cell (src/streetlife/dancers.js)
      if (c.sit && VARIANTS[c.v].sit) pose = c.drinking && VARIANTS[c.v].drink && ((lodClock + c.id * 2.31) % 6.1) < 1.7 ? POSE_SIT_SIP : POSE_SIT;
      else if (c.drinking && pose === 0 && VARIANTS[c.v].drink && ((lodClock + c.id * 2.31) % 6.1) < 1.7) pose = 5;
      lodSee = dxc * camFwdX + dzc * camFwdZ < 0;
      const writing = c.writer && atlas.writers?.[c.writer];
      if (writing) {
        // Two beats of pencil and wrist movement, on the same sprite as the
        // page. The back is still and the right profile mirrors the left.
        const beat = dist < 22 && (scriptClock * 1.45 + c.ph) % 1 < .46 ? 1 : 0;
        const a = writing[dir === 1 ? 2 : dir === 0 ? beat : 3 + beat];
        lodX = (a % atlas.farCol) * atlas.FCW + (dir === 3 ? 4096 : 0);
        lodY = Math.floor(a / atlas.farCol) * atlas.FCH;
        lodNear = false;
      } else lodPick(c.v, dir, pose, dist, c.size, c.nr);
      c.nr = lodNear; sa[i * 4] = lodX; sa[i * 4 + 1] = lodY; sa[i * 4 + 2] = c.size; sa[i * 4 + 3] = c.roll;
      sb[i * 4] = 1; sb[i * 4 + 1] = 0.8 * (1 - nightK); sb[i * 4 + 2] = 1; sb[i * 4 + 3] = seatedNow ? (GROUND + leg - 1.3) / CELL_H : 0;
    }
    if (k) uploadScripted(0, is3D() ? standing : k);
    sK = k; sSprites.geometry.instanceCount = k; sShadows.geometry.instanceCount = standing; sShow(k > 0, standing > 0);
  }


  // ======================================================================== the beaches
  // Bathers in the shallows next to a beach, and sunbathers on the sand. They are not in the crowd's arrays (the mask there keeps people out of water): this is a small list of their own,
  // written after the crowd and the chairs into the same instance buffers, so the sprites, the shadows and the draw calls are the crowd's. A bather stands, wades, swims or chats with a
  // friend, up to the waist or the neck in the water: the shader sinks the sprite by `depth` and hides it below the surface (iB.w, see the sprite shader), and puts a ring of ripples
  // where the shadow would be. A sunbather sits on a towel (drawn into the sit pose of the swimmers) facing the sea. By day only: the target follows the sun (beachK), at night nobody
  // is there. Water means the coastline of the manifest (world.isLand) where the walkability mask has no ground (no pier, quay or road), and no further than 26 m from a beach's sand.
  // The lapa (the player's, on land or on the water) scares them: they hop away, or get knocked flying like the crowd (splash, a bounce or two, floating on their side, back up).
  const BEACH_BULKY = new Set(['sunbed']), BEACH_POLE = new Set(['beach_umbrella', 'umbrella']);
  const BWATER = 26, BMAXW = 28, BMAXS = 16, BTOT = 64, bathers = [], splashes = [];
  let beachK = 0, beachT = 0, beachProbe = 0, swimVars = null, beachFresh = true;
  const BEACH_OFF = NOBEACH || params.get('bathers') === '0';
  const waterAt = (x, z) => world.manifest !== null && !world.isLand(x, z) && cell(x, z) === 0;
  const swimPool = () => {
    if (swimVars) return swimVars;
    const m = [], f = [], f2 = []; for (const id of GROUPS.swim) for (const vi of variantsOf(id)) (id === 'swim_m' ? m : id === 'swim_w' ? f : f2).push(vi);
    return (swimVars = { m, f, f2 });
  };
  const pickSwimmer = () => {
    const P = swimPool(), r = Math.random(), a = r < 0.45 ? P.m : r < 0.75 ? P.f : P.f2;
    if (!a.length) return -1;
    const vi = a[(Math.random() * a.length) | 0]; return atlas.farDone[vi] ? vi : -1;
  };
  const splash = (x, z, r) => { if (splashes.length < 12) splashes.push({ x, z, t: 0, r }); if (r >= 1) sfx('splash', r * 0.5); };   // (the small rings of someone wading make no sound)
  // 0 stand, 1 wade, 2 swim, 3 sunbather; st: 0 as it is, 1 hopping aside, 2 flying, 3 lying, 4 getting up
  function addBather(x, z, kind, v, th, depth) {
    bathers.push({ x, z, kind, v, th, tt: th, depth, st: 0, age: 0, leave: -1, hop: 0, vx: 0, vz: 0, vy: 0, roll: 0, rd: 1, tmr: 0, tf: 0, react: -1, ph: Math.random(), size: rand(0.97, 1.03), chk: Math.random() * 0.4, spl: rand(5, 18), jump: -1, bob: Math.random() * 6, y: 0, water: kind < 3, nr: false, chat: false, stall: 0, depthT: 0 });
  }
  const free = (x, z, r) => { for (const b of bathers) if ((b.x - x) ** 2 + (b.z - z) ** 2 < r * r) return false; return hyp2(x - car.x, z - car.z) > 3.5; };
  function spawnBather(cpx, cpz, needSun, needWater) {
    let near = null, nn = 0;
    for (const b of beachAll) { if (b.coastal !== true) continue; const dx = Math.max(b.a - cpx, 0, cpx - b.c), dz = Math.max(b.b - cpz, 0, cpz - b.d); if (hyp2(dx, dz) < quality.R + 20 && Math.random() * ++nn < 1) near = b; }
    if (!near) return false;
    const vi = pickSwimmer(); if (vi < 0) return false;
    const R = quality.R, ring = near.ring, i = ((Math.random() * ring.length / 2) | 0) * 2, wantSun = needSun && (!needWater || Math.random() < 0.4);
    const a = Math.random() * TAU, d = wantSun ? rand(0, 22) : rand(3, 24);
    const x = ring[i] + Math.cos(a) * d, z = ring[i + 1] + Math.sin(a) * d, dc = hyp2(x - cpx, z - cpz);
    if (dc > R * 0.95 || dc < 5) return false;
    if (wantSun) {   // on the sand: inside the polygon, where the crowd's mask says it is walkable and flat (class 2)
      if (!inRing(near.ring, x, z) || cell(x, z) !== 2 || !free(x, z, 1.7)) return false;
      if (props?.nearModel && (props.nearModel(x, z, 1.7, BEACH_BULKY) || props.nearModel(x, z, 0.9, BEACH_POLE))) return false;   // not through a sunbed or an umbrella pole
      let th = Math.random() * TAU, best = 0;   // towards the sea: the direction with water furthest ahead
      for (let k = 0; k < 8; k++) { const t = k * TAU / 8 + 0.3; let r = 0; for (let q = 6; q <= 24; q += 6) if (!world.isLand(x + Math.sin(t) * q, z + Math.cos(t) * q)) { r = 30 - q; break; } if (r > best) { best = r; th = t; } }
      addBather(x, z, 3, vi, th, 0); const b = bathers[bathers.length - 1]; b.y = groundY(x, z) + (raisedMask(x, z) ? CURB : 0); return true;
    }
    const sd = sandDist(near, x, z, BWATER + 2);
    if (sd > BWATER || !waterAt(x, z) || !free(x, z, 1.2)) return false;
    const r = Math.random(), mode = r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.75 ? 2 : 4;
    const depth = mode === 2 ? rand(1.0, 1.1) : clamp(0.4 + sd * 0.03 + rand(0, 0.35), 0.4, 0.95);
    if (mode === 2 && sd < 6) return false;
    if (mode === 4) {   // two or three friends in a ring, up to the waist, chatting
      const k = 2 + ((Math.random() * 2) | 0), a0 = Math.random() * TAU; let placed = 0;
      for (let m = 0; m < k; m++) {
        const t = a0 + m * TAU / k, nx = x + Math.cos(t) * 0.95, nz = z + Math.sin(t) * 0.95, v2 = m ? pickSwimmer() : vi;
        if (v2 < 0 || !free(nx, nz, 0.7) || !waterAt(nx, nz)) continue;
        addBather(nx, nz, 0, v2, Math.atan2(x - nx, z - nz) + rand(-0.4, 0.4), depth + rand(-0.1, 0.1)); bathers[bathers.length - 1].chat = true; placed++;
      }
      return placed > 0;
    }
    addBather(x, z, mode, vi, Math.random() * TAU, depth); return true;
  }
  // the lapa (or whatever drives through the sea) comes at a bather: after a moment's notice most of them hop aside; the rest stand their ground
  function scatterCheck(dt,actor=car) {
    const c2 = actor.vx * actor.vx + actor.vz * actor.vz; if (c2 < 12) return;
    const cs = Math.sqrt(c2), ux = actor.vx / cs, uz = actor.vz / cs;
    for (const b of bathers) {
      if (b.st !== 0) continue;
      const rx = b.x - actor.x, rz = b.z - actor.z;
      if (rx * rx + rz * rz > 22 * 22) { if (b.react > 0) b.react = -1; continue; }
      const along = rx * ux + rz * uz; if (along < 0.5 || along > cs * 1.7 + 4) { if (b.react > 0) b.react = -1; continue; }
      const lat = rx * uz - rz * ux; if (Math.abs(lat) > 2.2) { if (b.react > 0) b.react = -1; continue; }
      if (b.id) {
        if (roll(b.id,21)<.15 || along>Math.min(22, cs*1.7+4)-cs*(.1+roll(b.id,22)*.3)) continue;
      } else {
      if (b.react === -2) continue;
      if (b.react < 0) { b.react = Math.random() < 0.15 ? -2 : rand(0.1, 0.4); continue; }
      b.react -= dt; if (b.react > 0) continue;
      }
      const sg = lat >= 0 ? 1 : -1, px = uz * sg, pz = -ux * sg, ok = (dx, dz) => (b.water ? waterAt(b.x + dx * 1.3, b.z + dz * 1.3) && waterAt(b.x + dx * 2.5, b.z + dz * 2.5) : cell(b.x + dx * 1.3, b.z + dz * 1.3) > 0 && cell(b.x + dx * 2.5, b.z + dz * 2.5) > 0);
      let dx = px, dz = pz; if (!ok(dx, dz)) { dx = -px; dz = -pz; if (!ok(dx, dz)) { b.react = -2; continue; } }
      b.st = 1; b.tmr = 0; b.vx = dx * 5.2; b.vz = dz * 5.2; b.th = b.tt = Math.atan2(dx, dz); b.react = -2;
      if (b.water) splash(b.x, b.z, 1);
      env.shout?.(b.x, b.y + 1.9, b.z, Math.random() < 0.3 ? FLEW : undefined, () => ({ x: b.x, y: (b.water ? SEA_Y : b.y) + 1.9, z: b.z }));
    }
  }
  function knockBather(b, nx, nz) {
    for (const f of knockCbs) { try { f(b.x, b.z, b.v, false); } catch (e) { /* listener failed: keep playing */ } }
    sfx('bonk', 1); b.leave = -1; b.comeback = -1; b.st = 2; b.tmr = 0; b.chat = false; if (b.water) splash(b.x, b.z, 1.6);
    env.shout?.(b.x, (b.water ? SEA_Y : b.y) + 1.9, b.z, Math.random() < 0.4 ? FLEW : undefined, () => ({ x: b.x, y: (b.water ? SEA_Y : b.y) + 1.9, z: b.z }));
    const sp = hyp2(car.vx, car.vz), carry = carryWalker(sp), vy = liftWalker(sp);   // like the crowd: high, far and spinning, by the lapa's speed
    b.vx = car.vx * carry + nx * 2; b.vz = car.vz * carry + nz * 2; b.vy = vy; b.tf = 2 * vy / 12; b.rd = (car.vx * nz - car.vz * nx) >= 0 ? 1 : -1; b.roll = 0; b.hop = 0.05;
    if (b.id) {
      replayBather(b,clamp(Math.round(b.vx*2),-127,127)/2,clamp(Math.round(b.vz*2),-127,127)/2,Math.round(vy*4)/4);
      api.onStreetEvent?.(b.id,'hit',b.vx,b.vz,b.vy,b.x,b.z);
    }
  }
  const flyOk = (x, z) => waterAt(x, z) || cell(x, z) > 0;
  // The beach uses a coarser lattice than the streets. Its x word is
  // shifted half a world away, disjoint throughout the playable region.
  const shoreCells = [];
  for (let i=-12;i<=12;i++) for(let j=-12;j<=12;j++) shoreCells.push([i,j]);
  shoreCells.sort(([a,b],[c,d])=>a*a+b*b-c*c-d*d);
  let shoreAt = 0, shoreX = 0, shoreZ = 0;
  function sharedBeach(cpx,cpz) {
    if (jumpedNow) shoreAt = 0;
    const target = Math.min(BMAXW+BMAXS, BTOT-4);
    for (let n=0;n<32;n++) {
      if (!shoreAt) {
        shoreX=Math.floor(cpx/10); shoreZ=Math.floor(cpz/10);
        if (nearBeach(cpx,cpz,quality.R+BWATER+10)>quality.R+BWATER+10) return;
      }
      const off=shoreCells[shoreAt++];
      if (shoreAt===shoreCells.length) shoreAt=0;
      const a=shoreX+off[0], b=shoreZ+off[1], id=(streetId(a,b)^0x80000000)>>>0;
      const x=10*(a+.1+.8*roll(id,1)),z=10*(b+.1+.8*roll(id,2)),d2=(x-cpx)**2+(z-cpz)**2;
      if (d2>quality.R**2 || roll(id,9)>=beachK || bathers.length>=target && d2>65**2) continue;
      const sd=nearBeach(x,z,BWATER);
      if (sd>BWATER || bathers.some(w=>w.id===id)) continue;
      const water=waterAt(x,z);
      if (!water && (sd>0 || cell(x,z)!==2 || props?.nearModel &&
          (props.nearModel(x,z,1.7,BEACH_BULKY)||props.nearModel(x,z,.9,BEACH_POLE)))) continue;
      const pool=swimPool(), group=roll(id,3), variants=group<.45?pool.m:group<.75?pool.f:pool.f2;
      const v=variants[Math.floor(roll(id,4)*variants.length)];
      if (v===undefined) continue;
      if (!atlas.farDone[v]) { atlas.prioritise(v); continue; }
      if (bathers.length>=target) {
        const far=bathers.findIndex(w=>w.st===0 && (w.x-cpx)**2+(w.z-cpz)**2>90**2);
        if (far<0) continue;
        bathers.splice(far,1);
      }
      let h=roll(id,5)*TAU;
      const mode=roll(id,6), kind=!water?3:mode<.4?0:mode<.75||sd<7?1:2;
      if (!water) for(let j=0;j<8;j++){
        const a=h+j*Math.PI/4;
        if (!world.isLand(x+Math.sin(a)*24,z+Math.cos(a)*24)) { h=a;break; }
      }
      addBather(x,z,kind,v,h,kind===3?0:kind===2?1.05:clamp(.45+sd*.03,.4,.95));
      const w=bathers[bathers.length-1];
      w.id=id; w.homeX=x; w.homeZ=z; w.size=.97+.06*roll(id,7); w.y=groundY(x,z)+(raisedMask(x,z)?CURB:0);
      if (kind===1 || kind===2) {
        const path=walkPath(id,x,z,waterAt,62.5,kind===1 ? .55 : .45,2,false);
        const end=path.travel*path.speed;
        if (nearBeach(x+path.dx*end,z+path.dz*end,BWATER)<=BWATER) w.path=path;
      }
      if (w.path) {
        sampleWalk(w.path,streetTime,walkPose);
        w.x=walkPose.x; w.z=walkPose.z; w.th=walkPose.h;
      }
    }
  }
  function replayBather(b,vx,vz,vy) {
    b.airRemainder=0; b.airAt=performance.now();
    b.st=2; b.tmr=0; b.chat=false;
    b.vx=vx; b.vz=vz; b.vy=vy; b.tf=vy/6; b.rd=b.id&1?1:-1; b.roll=0; b.hop=.05;
  }
  function updateBeach(dt, cpx, cpz) {
    if (BEACH_OFF || !beachAll.length || quality.cap <= 0) { bathers.length = 0; splashes.length = 0; return; }
    if (beachProbe-- <= 0) { beachProbe = 1; const b = beachQ.shift(); if (b && b.alive) seaProbe(b); }
    shadowMat.uniforms.uT.value = lodClock;
    // how many by the sun: nobody before 8 or after 21, the peak from 11 to 17, nobody at night. Without a clock (no day/night work) it is always day
    const h = sharing ? (env.sharedHour?.() ?? (streetTime/3600+1)%24) : hourNow, k = (sharing ? streetNight : nightCrowd) ? 0 : (h === null ? 1 : clamp((h - 8.2) / 2.8, 0, 1) * clamp((20.8 - h) / 3.4, 0, 1)) * (sharing ? 1 : 1 - nightK) * Math.max(0, 1 - 1.4 * (WX.precip || 0));   // nor in the rain
    beachK += (k - beachK) * Math.min(1, 0.7 * dt);
    const R = quality.R, wantW = Math.round(BMAXW * beachK), wantS = Math.round(BMAXS * beachK);
    if (sharing) {
      if (beachK>.01) sharedBeach(cpx,cpz);
      for (const b of bathers) if (b.leave<0 && roll(b.id,9)>=beachK) b.leave=1;
    } else {
    let nW = 0, nS = 0; for (const b of bathers) if (b.leave < 0) { if (b.kind === 3) nS++; else nW++; }
    if ((beachT -= dt) <= 0 && (nW < wantW || nS < wantS)) {
      beachT = 0.12; const burst = beachFresh || jumpedNow, t0 = performance.now();
      for (let tries = 0; tries < (burst ? 160 : 10) && bathers.length < BTOT - 4 && (nW < wantW || nS < wantS); tries++) {
        const before = bathers.length;
        if (spawnBather(cpx, cpz, nS < wantS, nW < wantW)) { nW = 0; nS = 0; for (const b of bathers) if (b.leave < 0) { if (b.kind === 3) nS++; else nW++; } for (let q = before; q < bathers.length; q++) bathers[q].age = burst ? 5 : 0; }
        if ((tries & 3) === 3 && performance.now() - t0 > 1.2) break;
      }
      if (bathers.length) beachFresh = false;
    }
    if (nW > wantW + (wantW ? 1 : 0) || nS > wantS + (wantS ? 1 : 0)) {   // the sun goes in (or the count drops): the furthest one leaves, one at a time
      let far = null, fd = 0; for (const b of bathers) if (b.leave < 0 && (nW > wantW + (wantW ? 1 : 0) ? b.kind < 3 : b.kind === 3)) { const d = hyp2(b.x - cpx, b.z - cpz); if (d > fd) { fd = d; far = b; } }
      if (far && Math.random() < dt * 2) far.leave = 1;
    }
    }
    scatterCheck(dt);
    for (let i = bathers.length - 1; i >= 0; i--) {
      const b = bathers[i]; b.age += dt; b.bob += dt;
      if (b.st >= 2 || b.comeback > 0) b.leave = -1;
      if (b.comeback > 0) {
        b.comeback -= dt;
        if (b.comeback <= 0) { b.comeback = 0; if (!b.water) b.leave = 1; }
      }
      if (b.leave >= 0 && (b.leave -= dt / 1.2) <= 0) { bathers.splice(i, 1); continue; }
      if (hyp2(b.x - cpx, b.z - cpz) > R + 14) { bathers.splice(i, 1); continue; }
      if (b.st === 0 && b.comeback > 0) continue;
      if (b.st === 0) {
        if (b.id && !b.path && (b.x!==b.homeX || b.z!==b.homeZ)) {
          const dx=b.homeX-b.x, dz=b.homeZ-b.z, dist=Math.hypot(dx,dz), k=Math.min(1,dt*1.5/dist);
          const nx=b.x+dx*k, nz=b.z+dz*k;
          if (dist>5 || !(b.water ? waterAt(nx,nz) : walkCell(nx,nz))) {
            if (b.leave<0) b.leave=1;
          } else { b.x=nx; b.z=nz; }
        }
        if (b.id && b.path) {
          sampleWalk(b.path,streetTime,walkPose);
          const dx=walkPose.x-b.x, dz=walkPose.z-b.z, dd=dx*dx+dz*dz;
          const blend=dd<.2 ? 1 : Math.min(1,dt*1.3/Math.sqrt(dd));
          if (dd>36 && b.leave<0) b.leave=1;
          const nx=b.x+blend*dx, nz=b.z+blend*dz;
          if (waterAt(nx,nz)) { b.x=nx; b.z=nz; }
          b.th+=clamp(angDiff(walkPose.h,b.th),-dt*4,dt*4);
          b.ph=walkPose.distance/1.5;
          if (b.kind===2 && b.ph%1<.5 && Math.random()<dt*.9) splash(b.x,b.z,.55);
        } else if (b.kind === 3) { if (Math.random() < dt * 0.02) b.tt = b.th + rand(-0.4, 0.4); b.th += angDiff(b.tt, b.th) * Math.min(1, 2 * dt); }
        else {
          // every quarter second or so: is the water still there one step ahead (and the beach near)? if not, turn round
          if (!b.id && (b.chk -= dt) <= 0) {
            b.chk = 0.25 + Math.random() * 0.1;
            const sp = b.kind === 1 ? 0.55 : b.kind === 2 ? 0.45 : 0, ax = b.x + Math.sin(b.th) * (sp * 0.4 + 1), az = b.z + Math.cos(b.th) * (sp * 0.4 + 1);
            const sd = nearRecDist(ax, az);
            if (sp > 0 && !(sd <= BWATER && waterAt(ax, az))) { b.tt = b.th + Math.PI + rand(-0.8, 0.8); b.th = b.tt; b.stall = 0.4; }
            else if (!b.chat && Math.random() < 0.06) b.tt = b.th + rand(-1.2, 1.2);
            if (b.kind === 0 && !b.chat && Math.random() < 0.05) { b.kind = Math.random() < 0.5 ? 1 : 0; }
            b.depthT = b.kind === 2 ? clamp(sd > 6 ? 1.05 : 0.8, 0.8, 1.1) : clamp(0.4 + sd * 0.03, 0.4, 0.95);
          }
          if (b.depthT) b.depth += (b.depthT - b.depth) * Math.min(1, 0.8 * dt);
          const mv = b.id ? 0 : b.kind === 1 ? 0.55 : b.kind === 2 ? 0.45 : 0;
          b.th += angDiff(b.tt, b.th) * Math.min(1, 2.5 * dt);
          if (mv > 0 && !(b.stall > 0)) { b.x += Math.sin(b.th) * mv * dt; b.z += Math.cos(b.th) * mv * dt; b.ph += mv * dt / 1.3; } else if (b.stall > 0) b.stall -= dt;
          // now and then a splash: two or three jumps with the arms up, and rings round the feet
          if (b.kind <= 1 && !b.chat && b.jump < 0 && (b.spl -= dt) <= 0) { b.spl = rand(7, 22); b.jump = 0; }
          if (b.jump >= 0) { b.jump += dt; const u = b.jump / 0.42; b.hop = 0.26 * Math.abs(Math.sin(u * Math.PI)); if (Math.floor(u) !== Math.floor(u - dt / 0.42)) splash(b.x, b.z, 0.8); if (u >= 3) { b.jump = -1; b.hop = 0; } }
          if (b.kind === 2 && (b.ph % 1) < 0.5 && Math.random() < dt * 0.9) splash(b.x + Math.sin(b.th) * 0.5, b.z + Math.cos(b.th) * 0.5, 0.5);
        }
      } else if (b.st === 1) {          // hopping aside, with a splash
        b.tmr += dt; const u = b.tmr / 0.5; b.x += b.vx * dt; b.z += b.vz * dt; b.hop = 4 * 0.42 * Math.min(1, u) * (1 - Math.min(1, u));
        if (u >= 1) { b.hop = 0; b.st = 0; b.vx = b.vz = 0; b.react = -1; b.chk = 0; if (b.water) splash(b.x, b.z, 1.2); }
      } else if (b.st === 2) {          // knocked flying
        if(b.id){
          for(let j=flightTicks(b);j>0 && b.st===2;j--) shoreStep(b,1/60);
        } else shoreStep(b,dt);
      } else if (b.st === 3) {          // floating (or lying) on its side
        b.tmr -= dt; const kk = Math.exp(-5 * dt); b.vx *= kk; b.vz *= kk; const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt; if (flyOk(nx, nz)) { b.x = nx; b.z = nz; }
        if (b.tmr <= 0) { b.st = 4; b.tmr = 0; }
      } else {                          // getting up: back to wading if it is in the water, otherwise it walks off the sand (fades)
        b.tmr += dt; const u = Math.min(1, b.tmr / 0.45); b.roll = b.rd * Math.PI / 2 * (1 - u * u); b.hop = 0.25 * Math.sin(u * Math.PI);
        if (u >= 1) { b.st = 0; b.roll = 0; b.hop = 0; b.react = -1; b.kind = b.water ? 1 : 0; b.tt = b.th = Math.random() * TAU; b.depth = b.water ? 0.5 : 0; b.chk = 0;
          if (b.comeback < 0) {
            b.comeback = 1.15;
            b.th = b.tt = Math.atan2(car.x - b.x, car.z - b.z);
            env.shout?.(b.x, (b.water ? SEA_Y - b.depth : b.y) + 1.9, b.z, COMEBACK(), null, { comeback: true });
          } else if (!b.water) b.leave = 1;
        }
      }
      if (b.kind === 3 && b.st === 0) b.hop = 0;
    }
    for (let i = splashes.length - 1; i >= 0; i--) if ((splashes[i].t += dt) > 1.3) splashes.splice(i, 1);
  }
  const nearRecDist = (x, z) => nearBeach(x, z, BWATER + 2);
  // the instances after the crowd's and the chairs': bathers, then the splash rings (a ring without a sprite: the sprite is made too small to see)
  function writeBeach(n, cpx, cpz, fadeStart) {
    const pos = aPos.array, A = aA.array, B = aB.array; let k = 0;
    for (const b of bathers) {
      const i = n + k; if (i >= CAP - 14) break; k++;
      const dxc = cpx - b.x, dzc = cpz - b.z, dist = hyp2(dxc, dzc) || 1, wet = b.water;
      let dir, pose;
      if (b.st >= 2) { dir = 0; pose = b.st === 2 ? 1 : 0; }
      else {
        const wx = Math.sin(b.th), wz = Math.cos(b.th), tx = dxc / dist, tz = dzc / dist, s = wx * tx + wz * tz, c = wx * tz - wz * tx;
        dir = Math.abs(s) >= Math.abs(c) ? (s > 0 ? 0 : 1) : (c > 0 ? 3 : 2);
        pose = b.kind === 3 ? POSE_SIT : b.st === 1 || b.jump >= 0 ? 1 : b.kind >= 1 ? (Math.floor((b.ph % 1) * 4) & 3) + 1 : 0;
      }
      const bob = wet && b.st < 2 ? Math.sin(b.bob * (b.kind === 2 ? 2.6 : 1.5)) * (b.kind === 2 ? 0.07 : 0.03) : 0, lift = b.hop, de = b.st < 2 ? b.depth + bob - lift : 0.001 - lift;   // de: metres of the figure under the water
      pos[i * 3] = b.x; pos[i * 3 + 1] = wet ? SEA_Y : b.y + lift; pos[i * 3 + 2] = b.z;
      lodSee = dxc * camFwdX + dzc * camFwdZ < 0;
      lodPick(b.v, dir, pose, dist, b.size, b.nr); b.nr = lodNear;
      A[i * 4] = lodX; A[i * 4 + 1] = lodY; A[i * 4 + 2] = b.size; A[i * 4 + 3] = b.roll;
      const fade = clamp((fadeStart - dist) / 16, 0, 1) * clamp(b.age / 1, 0, 1) * (b.leave >= 0 ? Math.max(0, b.leave) : 1);
      if (is3D()) {
        const swimming = wet && b.kind === 2 && b.st === 0;
        const motion = b.st === 2 ? (b.tmr >= b.tf ? 'down' : 'air') : b.st === 3 ? 'down' : b.st === 4 ? 'rise'
          : b.comeback > 0 ? 'curse' : swimming ? 'swim' : b.kind === 3 ? 'floor' : b.kind ? 'walk' : 'idle';
        const y = wet ? SEA_Y + (swimming ? lift - bob : -de) : b.y + lift;
        crowd.add(b.x, y, b.z, b.th, b.size, VARIANTS[b.v].id, motion, swimming ? b.bob : b.ph,
          fade, b.roll, b.id || b.v, wet ? .8 : .6, 1, b.tmr, motion === 'air' ? b.tf : 0);
      }
      B[i * 4] = fade; B[i * 4 + 1] = (wet ? 0.8 : 0.6) * (1 - nightK); B[i * 4 + 2] = 1; B[i * 4 + 3] = wet ? -(10 + de) : 0;
    }
    for (const s of splashes) {
      const i = n + k; if (i >= CAP) break; k++;
      const u = s.t / 1.3, dist = hyp2(cpx - s.x, cpz - s.z);
      pos[i * 3] = s.x; pos[i * 3 + 1] = SEA_Y; pos[i * 3 + 2] = s.z;
      A[i * 4] = 0; A[i * 4 + 1] = 0; A[i * 4 + 2] = 0.0001; A[i * 4 + 3] = 0;
      B[i * 4] = clamp((fadeStart - dist) / 16, 0, 1) * (1 - u) * 0.9; B[i * 4 + 1] = 0; B[i * 4 + 2] = (0.5 + 2.2 * u) * s.r; B[i * 4 + 3] = -10;
    }
    return k;
  }
  // the lapa against the bathers and sunbathers (runs at 120 Hz with the crowd's): the same body probes, the same speed threshold
  function collideBeach(c) {
    if (!bathers.length) return;
    const spd = hyp2(c.vx, c.vz), sfx2 = Math.sin(c.th), sfz2 = Math.cos(c.th);
    for (const b of bathers) {
      const dx0 = b.x - c.x, dz0 = b.z - c.z;
      const reach=(c.foot?.hl??3)+PR;
      if (Math.abs(dx0)>reach || Math.abs(dz0)>reach || b.st >= 2) continue;
      const probes=c.foot?.a||COFF, radius=c.foot?.r||CR;
      for (let k = 0; k < probes.length; k++) {
        const dx = b.x - (c.x + sfx2 * probes[k]), dz = b.z - (c.z + sfz2 * probes[k]), d2 = dx * dx + dz * dz, rr = radius + PR;
        if (d2 >= rr * rr) continue;
        if (spd > WALKER_KNOCK) { const d = Math.sqrt(d2) || 0.01; knockBather(b, dx / d, dz / d); c.vx -= c.vx * 0.025; c.vz -= c.vz * 0.025; }
        break;
      }
    }
  }


  if (params.has('debug')) window.__peds = { accessories, PARTY, PLACE, CREW, MATE, CHAT, scripted, who, V0, SIZE, crowd, UID, comeback, streetIds, streetPaths, RX, ACT, LEAVE, streetTime:()=>streetTime, sharedDodges, stepDodgeChecks, setTime, stats, N, X, Z, ST, VAR, TH, TMR, ROLL, RD, HOP, V, cell, walkCell, wts, quality: () => quality, knock, zoneCode, densAt, distAt, PNAMES, VW, VWN, VARIANTS };
  // someone on foot between rMin and rMax of (x, z), for a line from the street: { x, y, z } above the head, or null. Starts at a random person so it is not always the same one.
  function personNear(x, z, rMin, rMax) {
    if (!N.n) return null;
    const a2 = rMin * rMin, b2 = rMax * rMax, s = (Math.random() * N.n) | 0;
    for (let k = 0; k < N.n; k++) { const i = (s + k) % N.n, d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d >= a2 && d <= b2) return { x: X[i], y: Y[i] + 1.95, z: Z[i] }; }
    return null;
  }
  // A crowd of the cast's own sprites for a job module (the Festino, src/jobs/job-festino.js): its own instanced mesh on the crowd's material and atlas, so one draw call and the same
  // light as everybody else, placed by the caller every frame. Nothing here collides or thinks: they are a picture.
  //   const c = pedestrians.spriteCrowd(n, ids) -> { n, cast (the cast numbers of those ids), put(i, x, y, z, v, th, pose, size), show(count), dispose() }
  //   put: v a cast number, th the way they face, pose 0 standing or 1..4 walking; the cell is chosen from the side the camera sees, as for everyone. show(count) draws the first count.
  function spriteCrowd(n, ids) {
    const p = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quadPos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(quadUv, 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iPos', p); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, spriteMat); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = 'crowd_extra'; mesh.visible = false; scene.add(mesh);
    const cast = []; for (const id of ids) for (const vi of variantsOf(id)) cast.push(vi);
    const P = p.array, A = a.array, B = b.array;
    const headings = F(n), variants = new Uint16Array(n), walking = U(n);
    function drawExtra() {
      mesh.visible = false;
      if (!g.instanceCount) return;
      for (let i = 0; i < g.instanceCount; i++) {
        const j = i * 3;
        if (inWedge(P[j], P[j+1], P[j+2])) crowd.add(P[j], P[j+1], P[j+2], headings[i], A[i*4+2],
          VARIANTS[variants[i]].id, walking[i] ? 'walk' : 'idle', lodClock * .8 + i * .23, 1, 0, i, .6);
      }
    }
    extras.add(drawExtra);
    return { n, cast,
      put(i, x, y, z, v, th, pose, size) {
        const dxc = camera.position.x - x, dzc = camera.position.z - z, dist = hyp2(dxc, dzc) || 1, wx = Math.sin(th), wz = Math.cos(th), tx = dxc / dist, tz = dzc / dist, s = wx * tx + wz * tz, c = wx * tz - wz * tx;
        lodSee = false; lodPick(v, Math.abs(s) >= Math.abs(c) ? (s > 0 ? 0 : 1) : (c > 0 ? 3 : 2), pose, dist, size, false);
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; A[i * 4] = lodX; A[i * 4 + 1] = lodY; A[i * 4 + 2] = size; A[i * 4 + 3] = 0;
        headings[i] = th; variants[i] = v; walking[i] = pose > 0;
        B[i * 4] = 1; B[i * 4 + 1] = 0.6 * (1 - nightK); B[i * 4 + 2] = 1; B[i * 4 + 3] = 0;
      },
      show(count) { g.instanceCount = count; mesh.visible = count > 0 && !is3D() && !atlas.stats.mask; if (mesh.visible) uploadPeople(p, a, b, count); },
      dispose() { extras.delete(drawExtra); scene.remove(mesh); g.dispose(); } };
  }
  const api = { collideFoot, driverVariant: (who,law) => law && LAWV >= 0 ? LAWV : occCast?.[who % occCast.length], is3D, restoreStreetLanding, applyStreetEvent, raceFans, personNear, spawnCrowd, removeCrowd, crowdFamilies: () => Object.keys(FAMILIES), bindGame: g => { gameRef = g; }, night: () => ({ night: nightCrowd, k: nightK, hour: hourNow }), update, draw, collidePlayer, stats, spawnScripted, spawnWriter, spawnRider, occupantsBegin, occupant, occupantsEnd, spawnDancer, dance, setSolids, walkAt: cell, variantsOf, spriteCrowd, walkTo, face, attachTo, detach, remove, info, setBounce, setSize, near, walkerAhead, strikeNearest, strikeAround, stimulus, mind: () => { const rx = [0, 0, 0, 0, 0, 0, 0, 0], act = [0, 0, 0], at = {}; let bus = 0, board = 0, stop = null; for (let i = 0; i < N.n; i++) { rx[RX[i]]++; act[ACT[i]]++; if (ACT[i] === 2) at[GKND[i]] = (at[GKND[i]] || 0) + 1; if (BUS[i]) { bus++; stop = stop || { x: X[i], z: Z[i] }; } if (ACT[i] === 1 && GKND[i] === K_BOARD) board++; } return { n: N.n, rx, act, at, bus, board, stop, sit: POSEF.reduce((a, p, i) => a + (i < N.n && p ? 1 : 0), 0) }; }, recruit, nearestPerson, fling, puppet: id => scripted.get(id), pavementAt: (x, z) => cell(x, z) === 1, sunAt: (x, z) => ({ hx: sunH[0], hz: sunH[1], len: Math.min(2.6, 1 / sunTan), sun: inSun(x, z) }), miracle, onKnock: f => { knockCbs.push(f); } };
  if (params.has('debug')) { window.__peds.beach = { bathers, splashes, beachAll, waterAt, nearBeach, sandDist, knockBather, k: () => beachK }; window.__peds.api = api; window.__peds.dbg = { sSprites, sPos, sA, sB, atlas, spriteMat, sprites, shadowMat, shadows, sShadows }; }
  env.traffic?.bindPedestrians?.(api);   // police, lookouts, the team bus and the double-parking quarrels (src/police/police.js, src/traffic/gags.js) use this API
  return api;
}
