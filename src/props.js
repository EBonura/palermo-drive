import { createMeshBuilder, hash3 } from './geometry/mesh-builder.js';
// Street props and vegetation for the whole city: real OSM street furniture (tile.data.props, baked by tools/tiles.py) plus procedural fill
// along the tile's roads, curbs, buildings and areas, per district (zoneAt). Built per tile when it reaches full detail, disposed when it drops.
// Owned by the props work. Everything is vertex-coloured low-poly in shared InstancedMeshes,
// bucketed into 250 m cells so frustum culling still works.
import * as THREE from 'three';
import { hyp2, makePhysics, PARKED_MOVED, PARKED_TAKEN } from './props/physics.js';
import { buildPropBatches, disposePropBatches } from './props/tile-batches.js';
import { createFurnitureCatalog, createFurnitureMaterial } from './props/street-furniture.js';
import { entries as assetEntries } from './engine/assets/compiled.js';
import { groundY, pairs, signedArea, rng, inPoly, proj, rasterMaskIter, freeCanvas } from './core.js';
import { paintAtlas, COLS as POSTER_COLS, ROWS as POSTER_ROWS, CELL_W, CELL_H, COUNT as POSTERS } from './adverts.js';   // the thirteen adverts on the billboards
import { NIGHT } from './daynight.js';   // (read only: its shared night uniform lights the billboards)
import { paintAtlas as paintSigns, COLS as SIGN_COLS, ROWS as SIGN_ROWS, CELL_W as SIGN_W, CELL_H as SIGN_H, BRANDS, brandOf } from './supermarkets.js';   // the supermarkets' parody signs
import { zoneAt, ZONES } from './districts.js';
import { SUCA_TAGS } from './suca-tags.js';   // (the SUCA wall tags are collectibles: a shopfront never covers one)
import { speciesFor, SP } from './species.js';
import { vegetationModels } from './props/vegetation-data.js';
import { registerParkedVehicles } from './props/parked-vehicles.js';
import { treeDetail } from './tree-detail.js';
import { treeCleared, TREE_CLEAR } from './tree-clear.js';
import { buildParkedModels, makeMaterial } from '../assets/traffic/models.js';   // the traffic cars' own models: parked cars are the same cars
import { BUS_STOPS } from '../assets/traffic/bus-routes.js';
import { placed as rampZones } from './ramp-spots.js';   // the road works around the ramps: no parked cars inside (src/ramps.js)
import { signalSites, legPoint, signalMaterial, createSignalLamps, STOP_BACK, clock as signalClock, light as signalLight } from './signals.js';   // the traffic signals: where they stand, which road each head faces, the lamp it shows
import { isFastRoad, isLane, builtAt, fastAt } from './road-class.js';   // the fast roads (the Viale's carriageways, and its lanes where nothing is built beside them): no parked cars, bins or crossings
import { crossingHasPaint, paintZebraCrossing, zebraLengthForRoad } from './signage/markings.js';
import { parkingBayFits, parkingBays, parkingLotBays } from './signage/parking.js';
import { reservedCorridors, carIntersectsReservedCorridors } from './signage/reserved-lanes.js';

export { parked } from './props/physics.js';

const signageParams = new URLSearchParams(location.search);
const SIGNAGE_BAYS = signageParams.get('signageBays') !== 'off';
const SIGNAGE_VERTICAL = signageParams.get('signageVertical') !== 'off';
const BRONZES = [[-568.7, -974.6], [-560.7, -960.7], [-552.2, -943.8]];
// monuments modelled in src/lmc-monuments.js (Vittorio Emanuele II, the Caduti, Garibaldi, the Immacolata, the two Capaci stelae) and OSM nodes that are not obelisks: the mural at the Cala,
// beside the north-east bound stele at Capaci a plaque and a mural, the two artworks in the south pond of the Giardino Inglese (its bronze children are in src/lmc-g.js), the two statues in the
// niches of the Palazzo Alliata's portal (src/lmc-batchF.js) and the Szymanowski plaque beside the front of the Teatro Massimo. No generic obelisk within
// 4 m of any of these nodes (it still takes its random number and its room, so nothing else in the tile moves)
const MODELLED = [[469.6, 583.9], [-1680.7, -3303.0], [-902.7, -1738.0], [142.5, -332.1], [-10157.7, -7434.5], [-10211.7, -7425.2], [767.3, -429.4], [-10151.7, -7434.1], [-10170.2, -7422.2], [-831.7, -1798.5], [-834.6, -1808.2], [-776.5, -1602.2], [-105.6, 84.6], [-6.1, -6604.0], [-107.0, 109.2], [-109.7, 104.1], [-305.4, -540.7]];
// mapped street lamps that a landmark model draws as what they are, so no grey pole stands there: the two cast iron candelabra before each front of the Quattro Canti (src/landmarks.js) and the four
// lantern posts round the Ruggero Settimo monument (src/lmc-piazza.js). The tile treats them as lamps in every other way (random numbers, room, the rows that keep their distance).
const DRAWN_LAMPS = [[24.1, -5.6], [18.3, -7.5], [7.7, -2.0], [5.2, 3.8], [17.0, 15.0], [10.7, 13.8], [28.7, 5.2], [27.6, 9.4], [-467.3, -1014.2], [-461.8, -1017.0], [-461.8, -1003.4], [-456.3, -1006.1]];
// The circles that landmark modules add to TREE_CLEAR (every one after the four written in src/tree-clear.js) take things away without moving the rest of the tile: a tree or a bollard in one is still
// decided as anywhere else, takes its random numbers and its room, and is only not put. Leaving early instead shifts the tile's random stream, and trees, scooters and cars come out elsewhere.
const OWN_CLEARS = 4;

const TAU = Math.PI * 2;
const C = h => new THREE.Color(h);
const WHITE = C('#ffffff');
const MB = createMeshBuilder(THREE);

// ------------------------------------------------------------------ models
const MODELS = {}; // name -> { geo, mat: 'std'|'dbl', tint }
const furniture = createFurnitureCatalog(assetEntries);
const parkedColliders = registerParkedVehicles(furniture.registry, buildParkedModels, (model, geo) => {
  MODELS[model] = { geo, mat: 'veh', tint: true };
});
furniture.register(MB, C, (key, geo, material) => {
  MODELS[key] = { geo, mat: material.surface ?? (material.detailShading ? 'tree' : material.dbl ? 'dbl' : 'std'), tint: material.tint, base: key.split(':')[0] };
});

const billboardModel = furniture.registry.get('billboard').geometry;

// ------------------------------------------------------------------ materials / instancing
// The billboards' material: one atlas of the thirteen adverts (src/adverts.js, 512 x 3328: one column, 9.1 MB with its mipmaps, 0.7 MB a poster), painted once and freed after upload like the other painted
// textures. The instance colour's red channel is the advert (posterCol); uv says the part (poster 0..1, frame -1, lamp lens -2). At night (NIGHT.win, daynight.js) the lamps
// glow and the poster takes a soft light, stronger at the top under them. No extra draw: one InstancedMesh per props cell, as before.
const posterCol = k => new THREE.Color((k + 0.5) / 16, 0, 0);
function posterMaterial() {
  const cv = document.createElement('canvas'); cv.width = POSTER_COLS * CELL_W; cv.height = POSTER_ROWS * CELL_H;
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const paint = () => { paintAtlas(cv.getContext('2d'), cv.width, cv.height); map.needsUpdate = true; freeCanvas(map, (g, w, h) => paintAtlas(g, w, h)); };
  // Painted and uploaded when the first billboard is placed (userData.need, called where a tile's props put one), not at the start: the billboards stand along the fast
  // roads only, and until one is near the atlas would hold 11 MB of the GPU's memory for nothing. A tile is built over many frames, so the atlas
  // is there before its billboards are drawn.
  let asked = false;
  const need = () => {
    if (asked) return; asked = true;
    // the headlines are Impact; a device without it uses Barlow Condensed, which the page loads (src/ui.css): wait for it there, a little
    const pc = document.createElement('canvas'); pc.width = pc.height = 1;
    const probe = pc.getContext('2d'); probe.font = '40px monospace'; const a = probe.measureText('MWMWiiii').width; probe.font = '40px Impact, monospace';
    if (probe.measureText('MWMWiiii').width !== a || !document.fonts?.load) paint();
    else Promise.race([document.fonts.load('700 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 4000))]).then(paint, paint);
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.75, metalness: 0.0 });
  m.userData.need = need;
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
  return m;
}
// The supermarkets' material (generate, 2b): the atlas of the sixteen parody signs (src/supermarkets.js, 1024 x 1024, 5.6 MB with its mipmaps), made with the first tile that
// has a store and freed after upload like the posters. uv inside 0..1 reads the atlas; uv.x -1 is a part in its vertex colour that glows warm by uv.y at night (the shop
// windows), uv.x -2 one that glows in its own colour by uv.y (the bands, the sign boxes). The sign faces glow as a backlit sign does.
let SIGN_MAT = null;
function signMat() {
  if (SIGN_MAT) return SIGN_MAT;
  const cv = document.createElement('canvas'); cv.width = SIGN_COLS * SIGN_W; cv.height = SIGN_ROWS * SIGN_H;
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  paintSigns(cv.getContext('2d'), cv.width, cv.height); map.needsUpdate = true; freeCanvas(map, (g, w, h) => paintSigns(g, w, h));   // (the fonts are the page's own by the time a tile builds)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.6, metalness: 0.0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uWin = NIGHT.win;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWin;')
      .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D( map, max( vMapUv, 0.0 ) );
if ( vMapUv.x >= 0.0 ) diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float nk = smoothstep( 0.0, 0.08, uWin );
  if ( vMapUv.x >= 0.0 ) totalEmissiveRadiance += diffuseColor.rgb * 0.55 * nk;
  else if ( vMapUv.x > -1.5 ) totalEmissiveRadiance += vec3( 1.0, 0.82, 0.58 ) * vMapUv.y * nk;
  else totalEmissiveRadiance += diffuseColor.rgb * vMapUv.y * nk; }`);
  };
  m.customProgramCacheKey = () => 'supermarket-sign';
  return SIGN_MAT = m;
}
const MATS = {
  std: createFurnitureMaterial(THREE, false),
  dbl: createFurnitureMaterial(THREE, true),
  tree: treeDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide })),   // the trees: the same, with the leaf and bark detail texture (src/tree-detail.js)
  veh: makeMaterial(),   // the traffic material: instance colour tints only the paintwork
  sig: signalMaterial(),   // traffic signal heads: the red channel of the instance colour says which lens is lit
  poster: posterMaterial(),   // the billboards: the red channel of the instance colour says which advert
};

// ------------------------------------------------------------------ collision specs
// c: circles [ox, oz, r] in model space (z forward). kind: park (a parked car), veh (launchable), scooter, bin, tree, bend, solid.
// thr: closing speed in m/s above which the thing breaks, flies or falls. he/hc: body half extents and centre height for flights.
const SPECS = {
  ...furniture.colliders,
  ...parkedColliders,
};
const SCALE_R = new Set(Object.keys(vegetationModels));

// ------------------------------------------------------------------ district tables (zones come from src/districts.js zoneAt)
// squalor 0..1 by zone where the centro's street-name rules do not apply
const ZONE_SQ = { zen: 0.95, cep: 0.72, viaLib: 0.18, lido: 0.2, mondello: 0.25, sferra: 0.38, valdesi: 0.3, favorita: 0.3, rural: 0.3, brancaccio: 0.66, noce: 0.6, zisa: 0.6, borgoV: 0.7, villabate: 0.5, monrealeOld: 0.55, monreale: 0.4, isola: 0.45, bellolampo: 0.35, belmonte: 0.5, capaci: 0.45, borgata: 0.4, oreto: 0.65, porto: 0.7, brin: 0.6, corsoMille: 0.55 };
// "effective distance from the old centre" (m) outside 1.1 km: drives how thickly cars, scooters and lanterns are set
const ZONE_DIST = { viaLib: 850, sacco: 900, resut: 1000, fiera: 1000, politeama: 800, stazione: 900, noce: 1000, zisa: 1000, borgoV: 900, villabate: 1000, monrealeOld: 900, monreale: 1000, isola: 1100, bellolampo: 1700, belmonte: 1000, capaci: 1100, borgata: 1300, oreto: 1000, brancaccio: 1100, corsoMille: 1000, zen: 1000, cep: 1200, mondello: 1000, lido: 900, sferra: 1100,
  valdesi: 1300, uditore: 1300, rigano: 1300, periph: 1400, rural: 3200, favorita: 2600, porto: 1800, brin: 1800, acquasanta: 1200, arenella: 1300, tn: 1300 };
const ZONE_CARS = { rural: 0.3, favorita: 0.4, porto: 0.5, brin: 0.4, lido: 1.25, mondello: 1.25, viaLib: 1.3, sacco: 1.2, zen: 0.9, sferra: 1.1, villabate: 1.15, monrealeOld: 1.3, monreale: 1.2, isola: 1.0, bellolampo: 0.5, belmonte: 1.25, capaci: 1.1, borgata: 0.9 };
const CAFE_OUT = { viaLib: 0.85, lido: 0.9, mondello: 0.9, politeama: 0.8, valdesi: 0.7, sferra: 0.7, villabate: 0.6, monrealeOld: 0.5, monreale: 0.4, isola: 0.6, bellolampo: 0.2, belmonte: 0.4, capaci: 0.5, borgata: 0.3 };   // share of cafes with tables outside
const BEACH_UMB = ['#e8e4d8', '#2f6fb0', '#d9482a', '#e6c040', '#2a8a8a', '#f2f2ee', '#d9588a', '#1f4f8a'];

// ------------------------------------------------------------------ building index (exact point test + nearest wall)
function makeIndex(buildings) {
  const BC = 32, bgrid = new Map(), bl = [];
  const bkey = (ix, iz) => (ix + 512) * 1024 + (iz + 512);
  for (const b of buildings) {
    const outer = pairs(b.p), holes = (b.holes || []).map(pairs);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of outer) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const o = { outer, holes, x0, z0, x1, z1, h: b.h || 0 }; bl.push(o);
    for (let ix = Math.floor(x0 / BC); ix <= Math.floor(x1 / BC); ix++) for (let iz = Math.floor(z0 / BC); iz <= Math.floor(z1 / BC); iz++) {
      const k = bkey(ix, iz); let a = bgrid.get(k); if (!a) bgrid.set(k, a = []); a.push(o);
    }
  }
  const cellB = (x, z) => bgrid.get(bkey(Math.floor(x / BC), Math.floor(z / BC)));
  function bAt(x, z) {   // the building at (x, z), or null
    const a = cellB(x, z); if (!a) return null;
    for (const o of a) {
      if (x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
      if (inPoly(o.outer, x, z)) { let hole = false; for (const h of o.holes) if (inPoly(h, x, z)) { hole = true; break; } if (!hole) return o; }
    }
    return null;
  }
  const inB = (x, z) => bAt(x, z) !== null;
  // nearest wall edge within maxd: {d, px, pz, nx, nz} with n pointing away from the building
  function nearWall(x, z, maxd) {
    let best = null;
    const i0 = Math.floor((x - maxd) / BC), i1 = Math.floor((x + maxd) / BC), j0 = Math.floor((z - maxd) / BC), j1 = Math.floor((z + maxd) / BC);
    const seen = new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = bgrid.get(bkey(i, j)); if (!a) continue;
      for (const o of a) {
        if (seen.has(o)) continue; seen.add(o);
        if (x < o.x0 - maxd || x > o.x1 + maxd || z < o.z0 - maxd || z > o.z1 + maxd) continue;
        const ring = o.outer;
        for (let q = 0; q < ring.length; q++) {
          const A = ring[q], B = ring[(q + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz;
          if (l2 < 0.01) continue;
          const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / l2)), px = A[0] + dx * t, pz = A[1] + dz * t;
          const d = hyp2(x - px, z - pz);
          if (d < maxd && (!best || d < best.d)) {
            const l = Math.sqrt(l2); let nx = dz / l, nz = -dx / l;
            if (inB(px + nx * 0.4, pz + nz * 0.4)) { nx = -nx; nz = -nz; }
            best = { d, px, pz, nx, nz };
          }
        }
      }
    }
    return best;
  }
  return { bl, inB, bAt, nearWall };
}

// Parked cars use 100 m cells to keep distance culling fine in a 500 m tile.
const CELL_OF = { panda: 100, punto: 100, smart: 100, van: 100 };
// beyond this distance (m, to the cell's nearest instance) a mesh stops drawing into the shadow map (the shadow pass doubles what it draws). Parked cars at 60 m; [perf pass] so do the
// things narrower than about a metre (their shadow is one to three texels of the 1024 map there, 0.31 m each, and the cell is still drawn), and the ones up to two metres at 80 m.

// ------------------------------------------------------------------ one source of props = one 500 m tile
// generate() is a generator: it yields now and then so the caller can spread the work over frames (BUD.over()).
// S describes the tile: ctx, data layers (roads, curbs, asphalt, paving, sand, areas, P = OSM furniture), idx (building index), densities.
function* generate(S, BUD) {
  const { raisedMask, CURB } = S.ctx;
  const P = S.P;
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
  function put(model, x, y, z, rot = 0, s = 1, col = null) {
    const m = MODELS[model]; if (!m) return;
    const sp = SPECS[model], park = sp && sp.kind === 'park', slot = park ? S.tk + ':' + Math.round(x) + ',' + Math.round(z) : null;
    if (park && PARKED_TAKEN.has(slot)) return;
    if (park) {   // a parked car the lapa knocked somewhere stays there for the session, also when its tile is built again
      const mv = PARKED_MOVED.get(slot), my = mv ? gy(mv.x, mv.z) : NaN;
      if (mv && my === my) { x = mv.x; z = mv.z; y = my; rot = mv.h; }
    }
    const b = (buckets[model] ||= new Map()), cell = CELL_OF[m.base ?? model] || S.cell, key = Math.floor(x / cell) * 4096 + Math.floor(z / cell);
    let e = b.get(key); if (!e) b.set(key, e = { m: [], c: [] });
    e.m.push(x, y, z, rot, s);
    if (m.tint) e.c.push(col ? col.r : 1, col ? col.g : 1, col ? col.b : 1);
    stats[model] = (stats[model] || 0) + 1;
    if (sp) colls.push({ model, key, i: e.m.length / 5 - 1, x, y, z, rot, s, sp, st: 0, im: null, circ: sp.c, x0: x, z0: z, y0: y, rot0: rot, slot });
  }

  const bl = S.idx.bl, own = bl.slice(0, S.ownCount), inB = S.idx.inB, nearWall = S.idx.nearWall;
  const wallClear = (x, z, r) => !inB(x, z) && !nearWall(x, z, r);

  // ---------- street masks
  // [perf pass] bit-packed tiled raster (core.js rasterMask) instead of a 66 MB RGBA read-back per call
  const asphalt = yield* rasterMaskIter([S.asphalt], S.aoi, 2);
  const paving = yield* rasterMaskIter([S.paving], S.aoi, 1);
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
  for (let bi = 0; bi < bl.length; bi++) {
    const o = bl[bi], k = Math.floor((o.x0 + o.x1) / 2 / BU) * 4096 + Math.floor((o.z0 + o.z1) / 2 / BU); bCov.set(k, (bCov.get(k) || 0) + Math.abs(signedArea(o.outer)));
    if ((bi & 255) === 255 && BUD.over()) yield;
  }
  const builtUp = (x, z) => {
    const ci = Math.floor(x / BU), cj = Math.floor(z / BU); let a = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) a += bCov.get(i * 4096 + j) || 0;
    // where the square runs over the tile edge the neighbour's houses are not known (a 6 m margin only): divide by the part that is
    const fx = (Math.min((ci + 2) * BU, S.x1 + 6) - Math.max((ci - 1) * BU, S.x0 - 6)) / (3 * BU), fz = (Math.min((cj + 2) * BU, S.z1 + 6) - Math.max((cj - 1) * BU, S.z0 - 6)) / (3 * BU);
    return Math.max(0, Math.min(1, (a / (9 * BU * BU * Math.max(0.35, fx * fz)) - BU0) / (BU1 - BU0)));
  };
  // the old centre and the belts of the 1960s grid keep the planting, the cars and the lamps they have (the rules for the outskirts below leave them alone)
  const viale = (r, x, z) => /Regione Siciliana/.test(r.n || '') && !(isLane(r) && builtAt(x, z));   // a stretch of the Viale that is a fast road (its lanes are city streets where houses line them: src/road-class.js)
  const OLD_ZONES = new Set(['corso', 'roma', 'old', 'alberg', 'kalsa', 'centro', 'politeama', 'viaLib', 'sacco', 'avenue', 'calat', 'fiera', 'resut', 'stazione', 'porto']);
  const oldCity = (x, z, n = '') => {
    const d = hyp2(x, z); if (d < 2000) return true;
    const zn = zoneOf(x, z); return OLD_ZONES.has(zn) && !(zn === 'avenue' && d > 4500 && /Regione Siciliana/.test(n));   // (the far ends of the Viale Regione Siciliana are the outskirts)
  };
  // the tile's mapped fences and walls (their pieces are built and collided in src/fences.js; the line is the same whatever the style): a tree or a pole does not stand in one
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
  // the traffic's own cars and colours (src/traffic.js TYPES: panda, punto, smart, van)
  const CARS = [['panda', 36], ['punto', 30], ['smart', 14], ['van', 8]];
  const HATCH_COLS = [['#f2f2f0', 30], ['#c3c6cb', 22], ['#6e7378', 16], ['#1f2124', 12], ['#b3241e', 9], ['#8fb3cc', 6], ['#3d5a45', 3]];
  const VAN_COLS = [['#f2f2f0', 70], ['#c3c6cb', 12], ['#8fb3cc', 8], ['#d8d2b8', 10]];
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
  // n4: the species of a tree from where it stands (src/species.js): explicit OSM / register species first, then the crown kind, then the mix of the place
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
    return { m, t: tintOf(hex), code };
  };
  // the nearest asphalt to a spot within `max` m, as [distance, unit x, unit z] pointing to it: 12 directions in steps of half a metre (distance `max` and no direction when none is that near)
  const asphaltNear = (x, z, max) => {
    if (asphalt(x, z)) return [0, 0, 0];
    for (let d = 0.5; d <= max; d += 0.5) for (let k = 0; k < 12; k++) { const a = k * 0.5236, ca = Math.cos(a), sa = Math.sin(a); if (asphalt(x + ca * d, z + sa * d)) return [d - 0.25, ca, sa]; }
    return [max, 0, 0];
  };
  const treePts = [];   // where the trees stand (the street trees of 13 keep their distance)
  const hushed = (x, z) => { for (let i = OWN_CLEARS; i < TREE_CLEAR.length; i++) { const c = TREE_CLEAR[i]; if (hyp2(x - c[0], z - c[1]) < c[2]) return true; } return false; };
  const placeTree = (x, z, kind, canopy = 0.95, tc = null) => {
    const hush = hushed(x, z);
    if (!inBounds(x, z) || road(x, z) || inB(x, z) || (!hush && treeCleared(x, z))) return false;
    const r = { ficus: 3.2, tree: 2.2, jacaranda: 2.2, holm: 2.8, orange: 1.4, pine: 2, plane: 2.4, plane_bare: 2.4, aleppo: 2, shrub: 0.8, hedge: 0.9 }[kind] ?? 0.5;
    const alternate = vegetationModels[kind]?.alternate;
    if (alternate && hash3(x * 0.73, z * 0.41, 3.7) < 0.5) kind = alternate;   // (by position, not from the random stream of the tile)
    if (occHit(x, z, Math.min(r, 1.6) * 0.6)) return false;
    const wd = nearWall(x, z, 1.1); if (wd && kind !== 'shrub') return false;
    let s = R(0.85, 1.2) * canopy;
    // Kerb clearance by size (the trees used to be checked only at the trunk point, so a big one at the kerb put its trunk or buttress roots on the carriageway): the trunk and its roots must clear the
    // asphalt by their own radius. A tree that is too close is moved straight away from the road to where it fits (the crown may still lean over the road, as street trees do); if it cannot be moved
    // (a wall or another prop is in the way) a big one is left out and a small one stays. Nothing is shrunk: a stunted tree looks wrong.
    const kk = kind.replace(/_b$/, ''), clearance = vegetationModels[kk]?.clearance, mr = clearance?.[0];
    if (mr) {
      const need = (clearance?.[1] ?? 0.5) * s + 0.3, [d, ax, az] = asphaltNear(x, z, need);
      if (d < need) {
        const m = need - d + 0.3, nx = x - ax * m, nz = z - az * m;
        if (!(ax || az) || !inBounds(nx, nz) || inB(nx, nz) || asphaltNear(nx, nz, need)[0] < need * 0.95 || (kind !== 'shrub' && nearWall(nx, nz, 1.1)) || occHit(nx, nz, Math.min(r, 1.6) * 0.6)) { if (mr * s > 3) return false; }
        else { x = nx; z = nz; }
      }
    }
    const tint = C('#ffffff').multiplyScalar(R(0.85, 1.12)); if (tc) tint.multiply(tc);
    const rot = R(0, TAU);
    if (!hush) put(kind, x, gy(x, z), z, rot, s, tint);
    occAdd(x, z, Math.min(r, 1.6) * 0.6); treePts.push([x, z]);
    return true;
  };
  // Traffic signals: one head on its pole (or mast arm) per road that arrives at a mapped signal, at the right kerb by the stop line (src/streets.js), facing the
  // traffic that comes. src/signals.js says which roads and which phase; the heads are registered with the lamp board when the tile's meshes exist.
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
      put(model, x, gy(x, z), z, Math.atan2(tx, tz)); occAdd(x, z, 0.5);
      res.sigs.push({ coll: colls[colls.length - 1], site, g: leg.g }); stats.signals = (stats.signals || 0) + 1;
    }
  }
  const furniturePlacement = { snapOff, inB, inBounds, nearWall, nearRoad, raisedMask, road, wallClear,
    gy, put, occAdd, occHit, randomYaw: () => R(0, TAU) };
  for (const it of osm) {
    if (BUD.over()) yield;
    if (furniture.place(it, furniturePlacement)) continue;
    const k = it.k;
    if (k === 'tree') {
      if (it.kd === 'fruit') {   // a CTR orchard symbol stands for a few trees of the grove (the Conca d'Oro citrus, the olive and almond orchards of the hills): a short irregular row of four
        for (const [dx, dz] of [[0, 0], [6.5, 2], [-4.5, 6], [2.5, -6.5]]) { const x = it.x + dx, z = it.z + dz, sq = treeSpec(x, z, it); placeTree(x, z, sq.m, 0.85, sq.t); }
        continue;
      }
      const sp = treeSpec(it.x, it.z, it), kd = sp.m, isPalm = kd.startsWith('palm');
      const cs = it.r ? (isPalm && it.h ? Math.max(0.6, Math.min(1.6, it.h / (SPECS[kd] ? SPECS[kd].H : 9))) : Math.max(0.55, Math.min(2.4, it.r / (SPECS[kd] ? SPECS[kd].crown : 2.7)))) : 0.95;
      placeTree(it.x, it.z, kd, cs, sp.t); continue;
    }
    if (k === 'lamp') {
      const w = nearWall(it.x, it.z, 3), drawn = DRAWN_LAMPS.some(q => hyp2(it.x - q[0], it.z - q[1]) < 0.5);
      if (w && (it.mount === 'wall' || w.d < 1.5)) { const y = groundY(w.px, w.pz) + (raisedMask(w.px + w.nx, w.pz + w.nz) ? CURB : 0); if (!drawn) put('lamp_wall', w.px, y, w.pz, Math.atan2(w.nx, w.nz)); lampsReal.push(it); }
      else { const sp = snapOff(it.x, it.z); if (sp && !occHit(sp[0], sp[1], 0.3)) { const rot = R(0, TAU); if (!drawn) put('lamp_pole', sp[0], gy(sp[0], sp[1]), sp[1], rot); occAdd(sp[0], sp[1], 0.4); lampsReal.push(it); } }
      continue;
    }
    if (k === 'signal') continue;   // placed per approach before this loop
    if (k === 'busstop') {
      const sp = snapOff(it.x, it.z); if (!sp || occHit(sp[0], sp[1], 1)) continue;
      const nr = nearRoad(sp[0], sp[1], 14), y = gy(sp[0], sp[1]);
      put('busstop', sp[0], y, sp[1], nr ? Math.atan2(nr.tx, nr.tz) : 0);
      occAdd(sp[0], sp[1], 1);
      if (nr && rand() < 0.25 && wallClear(sp[0], sp[1], 1.6)) { const rr = Math.atan2(-nr.tz, nr.tx) ; put('shelter', sp[0] + nr.tz * 0.0, y, sp[1], Math.atan2(nr.px - sp[0], nr.pz - sp[1])); occAdd(sp[0], sp[1], 2); }
      continue;
    }
    if (k === 'monument') {
      if (it.tour === 'artwork' && it.support === 'ground' && !it.mem) continue;   // mosaics and the like
      if (inB(it.x, it.z) || road(it.x, it.z)) continue;
      if (BRONZES.some(q => Math.hypot(it.x - q[0], it.z - q[1]) < 4)) continue;   // Nautica, I Senzatetto and Lavoro in Piazza Castelnuovo are modelled (src/lmc-piazza.js)
      const dp = it.art === 'statue' ? Math.hypot(it.x - 71.5, it.z - 25.8) : 99;   // Fontana Pretoria (src/landmarks.js): the statues of its precinct are figures; the one in the middle of the basin is in the model, behind a fence
      if (dp < 10) continue;
      const rot = R(0, TAU);
      if (!MODELLED.some(q => hyp2(it.x - q[0], it.z - q[1]) < 4)) put(dp < 24 ? 'monument_s' : 'monument', it.x, gy(it.x, it.z), it.z, rot, it.mem === 'bust' ? 0.7 : 1);
      occAdd(it.x, it.z, 1); continue;
    }
    if (k === 'fountain') {
      if (hyp2(it.x, it.z) < 70 || hyp2(it.x - proj(38.1151, 13.3622)[0], it.z - proj(38.1151, 13.3622)[1]) < 50) continue; // landmarks handles Quattro Canti and Pretoria
      if (inB(it.x, it.z)) continue;
      put('fountain', it.x, gy(it.x, it.z), it.z, 0); occAdd(it.x, it.z, 2); continue;
    }
    if (k === 'bikepark') { // motorcycle / bicycle parking: a few scooters
      const nn = 3 + Math.floor(rand() * 3), a0 = R(0, Math.PI);
      for (let i = 0; i < nn; i++) { const x = it.x + Math.cos(a0 + Math.PI / 2) * (i - nn / 2) * 0.8, z = it.z + Math.sin(a0 + Math.PI / 2) * (i - nn / 2) * 0.8; if (!inB(x, z)) put('scooter', x, gy(x, z), z, a0 + R(-0.25, 0.25), 1, C(pick(SCOOT))); }
      continue;
    }
  }

  // tree rows
  for (const a of P.areas) {
    if (a.k !== 'tree_row') continue;
    const p = pairs(a.p);
    for (let i = 0; i < p.length - 1; i++) {
      const A = p[i], B = p[i + 1], L = hyp2(B[0] - A[0], B[1] - A[1]);
      for (let s = 2; s < L; s += 7) { const x = A[0] + (B[0] - A[0]) * s / L, z = A[1] + (B[1] - A[1]) * s / L, sp = treeSpec(x, z, { r: 3 }); placeTree(x, z, sp.m, 1, sp.t); }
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
      if (!(it.shop === 'supermarket' && brandOf(it.n) >= 0)) put('awning', w.px + w.nx * 0.05, ey, w.pz + w.nz * 0.05, Math.atan2(w.nx, w.nz), 1, col);   // a chain's store has its own front (2b); its draws and its spacing stay, so the rest of the tile is as it was
      placed.push([w.px, w.pz]);
    }
  }

  // ---------- 2b. supermarkets: every store of a chain (src/supermarkets.js: OSM shop=supermarket, or a building named after the chain) wears the chain's parody on its real
  // building, on the wall that faces its street. On a palazzo's ground floor: a glazed shopfront (lit inside at night), a band of the chain's colour over it and the sign
  // on the band, under the first floor's balconies. On a low hall: the band along the top of the wall and the sign on it, standing a little over the parapet. A car park beside it gets a totem at the
  // entrance. All of it is one merged mesh per tile on the sign atlas (res.smk), plus the totems' posts as props. Nothing here draws from the tile's random stream.
  {
    const SP = [], SC = [], SU = [], shops = [], fronts = [], totems = [], SK = 0.002;   // positions, colours, uvs (the atlas, or x -1: warm glow y, x -2: own-colour glow y)
    const cellUv = k => { const c = k % SIGN_COLS, r = Math.floor(k / SIGN_COLS); return [(c + SK) / SIGN_COLS, (c + 1 - SK) / SIGN_COLS, 1 - (r + 1 - SK * 4) / SIGN_ROWS, 1 - (r + SK * 4) / SIGN_ROWS]; };
    const sc3 = new THREE.Color();
    // a frame on a wall: origin (ox, oz), n out of the wall, r = the viewer's right (looking at the wall), y absolute
    const frame = (ox, oz, nx, nz) => { const rx = nz, rz = -nx; return (u, y, w) => [ox + rx * u + nx * w, y, oz + rz * u + nz * w]; };
    const quad = (a, b, c, d, col, ua = null) => {   // a b c d counter-clockwise seen from the front; ua: [u0, u1, v0, v1] over a..d, else [part, glow]
      for (const [p, i] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) {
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
      // the shopfront: glass from the pavement up (the sky in it, paler at the top), mullions every 2.4 m, lit warm inside at night
      const gTop = y0 + 2.5, gLo = new THREE.Color('#2e3c44'), gHi = new THREE.Color('#617784');
      if (!best.tagged) {
        quad(F(-gw, yL + 0.1, 0.07), F(gw, yR + 0.1, 0.07), F(gw, gTop, 0.07), F(-gw, gTop, 0.07), gLo, [-1, 0.05]);
        for (let i = SC.length - 18, j = SU.length - 12; i < SC.length; i += 3, j += 2) if (SP[i + 1] > gTop - 0.01) { SC[i] = gHi.r; SC[i + 1] = gHi.g; SC[i + 2] = gHi.b; SU[j + 1] = 0.22; }   // (at night the ceiling lights: brighter at the top)
        for (let u = -gw; u <= gw + 0.01; u += Math.max(1.6, (2 * gw) / Math.max(1, Math.round(2 * gw / 2.4)))) box(F, u - 0.06, u + 0.06, Math.min(yL, yR) + 0.1, gTop, 0.05, 0.11, sc3.set('#5d6468'));
      }
      let sw = Math.min(2 * hs - 0.4, low ? 10 : 4.2), sh = sw / 4, sy;   // (on a palazzo the sign stays under the balconies of the first floor, about 3.8 m up)
      if (low) {   // the band along the top of the hall, the sign on it standing over the parapet by up to 40 % of its height
        const bTop = Math.max(yTop, gTop + 0.9), bBot = bTop - 0.85;
        box(F, -hs, hs, bBot, bTop, 0.02, 0.12, band, [-2, 0.35]);
        sy = Math.max(gTop + 0.25, bTop - sh * 0.6);
        if (sy > gTop + 0.25) box(F, -0.45, 0.45, bBot, sy, 0.1, 0.14, trim);   // a short stand where the sign rises over the band
      } else {   // the band over the shop windows, the sign on it
        box(F, -gw - 0.3, gw + 0.3, gTop, gTop + 0.85, 0.02, 0.12, band, [-2, 0.35]);
        sy = gTop + 0.425 - sh / 2;
      }
      box(F, -sw / 2, sw / 2, sy, sy + sh, 0.1, 0.24, trim, [-2, 0.25], cellUv(s.k));
      shops.push(...F(0, y0, 1.2), -1.7); fronts.push(cx, y0, cz, nx, nz, s.k);   // the light the windows spill on the pavement: a lamp for src/daynight.js (userData.lampPts: x, ground y, z, height) whose pool is wanted, its halo sunk under the ground (a halo over the door washed out the sign)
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
          if (!inBounds(x, z) || inB(x, z) || nearWall(x, z, 2) || occHit(x, z, 1.5) || road(x, z) || road(x + 1.8, z) || road(x - 1.8, z) || road(x, z + 1.8) || road(x, z - 1.8)) continue;   // (off the asphalt by a car's width: the cars parked along the kerb stay where they were)
          const nr = nearRoad(x, z, 25); if (nr && (!tb || nr.d < tb.d)) tb = { x, z, d: nr.d, px: nr.px, pz: nr.pz };
        }
      }
      if (!tb) continue;
      const fl = hyp2(tb.px - tb.x, tb.pz - tb.z) || 1, fx = (tb.px - tb.x) / fl, fz = (tb.pz - tb.z) / fl, ty = gy(tb.x, tb.z);
      put('smk_totem', tb.x, ty, tb.z, Math.atan2(fx, fz)); occAdd(tb.x, tb.z, 1.2); totems.push(lot);
      for (const sd of [1, -1]) { const T = frame(tb.x, tb.z, fx * sd, fz * sd); quad(T(-1.6, ty + 4.5, 0.145), T(1.6, ty + 4.5, 0.145), T(1.6, ty + 5.3, 0.145), T(-1.6, ty + 5.3, 0.145), WHITE, cellUv(s.k)); }
    }
    if (SP.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(SC, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2));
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
      const length = zebraLengthForRoad(mappedRoad);
      const fragments = [];
      const emit = (corners, bar) => {
        const [shade, color] = wear[bar] || [1, col];
        zb.face(color, corners, shade);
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
    // the mouth of a side street on a main road: a zebra across the side street just past the flare of its mouth (src/streets.js sideZebrasIter decides where, with the paint, which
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
          if (lampNear(x, z, 20) || lampPts.some(q => hyp2(q[0] - x, q[1] - z) < 22) || nearWall(x, z, 0.5)) continue;
          if (nearJunction(x, z, 4) || hyp2(x, z) < 45 || hyp2(x - QC5[0], z - QC5[1]) < 50) continue;
          lampPts.push([x, z]);
          put('lamp_pole', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI / 2); occAdd(x, z, 0.5);
        }
        acc = Math.max(0, acc);
      }
    }
    stats.lamp_poles_proc = lampPts.length;
  }
  {
    // the fast roads (src/expressway.js) stand under tall double-arm poles beside the rail, every 40 m on the right of the carriageway (photos nw29, nw30, zs12); where a mapped lamp is near, that one is the pole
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
          if (e > 11 || !inBounds(x, z) || road(x, z) || inB(x, z) || nearWall(x, z, 0.6) || lampNear(x, z, 24)) continue;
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
          if (!inBounds(x, z) || march(x, z, -nx, -nz, BB_OFF - 1.5, (qx, qz) => !road(qx, qz)) < BB_OFF - 1.8 || road(x + nx * 2, z + nz * 2) || road(x + tx * 3.5, z + tz * 3.5) || road(x - tx * 3.5, z - tz * 3.5) || inB(x, z) || nearWall(x, z, 4) || occHit(x, z, 3.2) || nearJunction(x, z, 25)) continue;
          if (Math.abs(gy(x, z) - gy(cx, cz)) > 1.5 || bbs.some(q => hyp2(q[0] - x, q[1] - z) < 40)) continue;
          const fx = -tx * 0.85 - nx * 0.53, fz = -tz * 0.85 - nz * 0.53;   // facing the oncoming traffic, turned 32 degrees to the road
          // the advert: a fixed hash of the position (the same for everyone), stepped on past the ones the billboards of this tile within 800 m already show
          const near = bbs.filter(q => hyp2(q[0] - x, q[1] - z) < 800).map(q => q[2]);
          let k = Math.floor(hash3(x, z, 1.7) * POSTERS) % POSTERS;
          for (let j = 0; j < POSTERS && near.includes(k); j++) k = (k + 5) % POSTERS;   // (5 and 13 are coprime: the steps visit every advert)
          MATS.poster.userData.need(); put('billboard', x, gy(x, z), z, Math.atan2(fx, fz), 1, posterCol(k)); occAdd(x, z, 3.2); bbs.push([x, z, k]); n++;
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
          if (!inBounds(x, z) || inB(x, z) || road(x, z) || nearWall(x, z, 0.8) || lampNear(x, z, 16)) continue;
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
          if (road(sx, sz) || occHit(sx, sz, 0.3) || nearWall(sx, sz, 0.4)) continue;
          if (!hush) put('bollard', sx, groundY(sx, sz) + (raisedMask(sx, sz) ? CURB : 0.01), sz);
          occAdd(sx, sz, 0.3); n++;
        }
      }
    }
    stats.bollards_proc = n;
  }

  // ---------- 6. cars, cassonetti, market stalls along the carriageways
  let carCount = 0;
  const parkingSurfaceAt = S.parkingSurfaceAt || ((x, z) => (road(x, z) || paving(x, z)) && !raisedMask(x, z) && !inB(x, z));
  const mappedBays = parkingBays(SIGNAGE_BAYS ? S.signage?.bays : undefined)
    .filter(bay => bay.provenance !== 'inferred' || parkingBayFits(bay, parkingSurfaceAt));
  const nearbyBays = parkingBays(SIGNAGE_BAYS ? S.nearbyBays : undefined);
  const inferredBays = parkingLotBays(SIGNAGE_BAYS ? S.signage?.lots : undefined, mappedBays.concat(nearbyBays), inPoly, parkingSurfaceAt);
  const allBays = mappedBays.concat(inferredBays);
  const reservedBayFootprints = allBays.concat(nearbyBays);
  const mappedSignPosts = SIGNAGE_VERTICAL ? (S.signage?.signs || []).concat(S.nearbySigns || [])
    .filter(sign => sign.mount !== 'wall' && Number.isFinite(sign.x) && Number.isFinite(sign.z)) : [];
  const laneCorridors = reservedCorridors(S.signage?.busCorridors, 'bus')
    .concat(reservedCorridors(S.signage?.cycleCorridors, 'cycle'));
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
    if (laneCorridors.length && carIntersectsReservedCorridors(laneCorridors, x, z, hx, hz, L, W)) return false;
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
      if (!supportedSurface || nearWall(px, pz, 0.12)) return false;
    }
    if (occHit(x, z, L * 0.4) || occHit(x + hx * L * 0.3, z + hz * L * 0.3, 1) || occHit(x - hx * L * 0.3, z - hz * L * 0.3, 1)) return false;
    put(model, x, groundY(x, z), z, Math.atan2(hx, hz), 1, paint || burntCar(x, z) || carPaint(model));
    occAdd(x, z, L * 0.36); occAdd(x + hx * L * 0.3, z + hz * L * 0.3, 0.9); occAdd(x - hx * L * 0.3, z - hz * L * 0.3, 0.9);
    carCount++; return true;
  };
  const MARKET = /Ballar|Vucciria|Caracciolo|Chiappara|Maccheronai|Garraffello|Cassari|Argenteria/;
  {
    const CAR_CLASSES = { residential: 0.62, tertiary: 0.5, secondary: 0.38, unclassified: 0.6, service: 0.3, living_street: 0.28, primary: 0.3 };
    let bins = 0, stalls = 0;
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
              for (let q = 0; q < nb; q++) {
                const x = cx + nx * d + tx * q * 1.35, z = cz + nz * d + tz * q * 1.35;
                if (road(x, z) || !raisedMask(x, z) || !wallClear(x, z, 0.7) || occHit(x, z, 0.8)) continue;   // only where there is pavement room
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
    let bayCars = 0;
    for (const bay of allBays) {
      if (BUD.over()) yield;
      if (bay.reserved || !inBounds(bay.x, bay.z) || blocked(bay.x, bay.z, bay.hx, bay.hz, bay.length)) continue;
      const random = rng(S.seed3 + Math.round(bay.x * 17 + bay.z * 41));
      if (random() < 0.28) continue;
      const model = bay.length >= 4.3 && random() < 0.6 ? 'punto' : bay.length >= 3.9 ? 'panda' : 'smart';
      let direction = 1;
      const street = bay.parallel ? nearRoad(bay.x, bay.z, 9) : null;
      if (street) {
        const side = Math.sign(-(bay.x - street.px) * street.tz + (bay.z - street.pz) * street.tx) || 1;
        const flow = street.road.o || side;
        if ((bay.hx * street.tx + bay.hz * street.tz) * flow < 0) direction = -1;
      }
      if (placeCar(bay.x, bay.z, bay.hx * direction, bay.hz * direction, model, paintBy(model, random(), random()), 0, bay)) bayCars++;
    }
    stats.cars_signage_bays = bayCars;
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
    for (let ri = 0; ri < S.roads.length && carCount < PK_CAP; ri++) {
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
      for (const sg of [1, -1]) {
        const tag = pk[sg > 0 ? 1 : 0], mode = tag === '-' ? 'p' : tag;
        if (mode === 'n') continue;
        const rs = rng(S.seed3 + ri * 7919 + (sg > 0 ? 1 : 2));
        let run = rs() < occ, s = 0.5 + rs() * 3.5;
        while (s < len - 2 && carCount < PK_CAP) {
          const rm = rs(), rrun = rs(), rflip = rs(), rgap = rs(), rcol = rs(), rshade = rs(), rburn = rs();
          const model = pickBy(CARS, rm), sp = SPECS[model], L = sp.L, W = sp.W;
          const pitch = mode === 'q' ? W + 0.8 : mode === 'd' ? (W + 0.7) * 1.41 : L + 0.4;
          const step = pitch + (mode === 'p' ? rgap * 0.5 : 0);
          const sc = s + pitch / 2; if (sc > len) break;
          run = run ? rrun < pStay : rrun < pStart;
          if (!run) { s += mode === 'p' ? L * 0.85 : pitch; continue; }
          const c = at(sc), A = at(sc - L * 0.45), B = at(sc + L * 0.45), cl = hyp2(B[0] - A[0], B[1] - A[1]) || 1;
          const tx = (B[0] - A[0]) / cl, tz = (B[1] - A[1]) / cl, nx = -tz * sg, nz = tx * sg;   // sg 1: right of travel
          s += step;
          if (!inBounds(c[0], c[1]) || (!r.pk && fastAt(r, c[0], c[1]))) continue;   // (a fast road has no parked cars, unless OSM maps a parking lane on it)
          const e = march(c[0], c[1], nx, nz, 9, road), e2 = march(c[0], c[1], -nx, -nz, 9, road);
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
    stats.parked = n; stats.cars_proc = carCount;
  }

  // ---------- 7. scooters along walls and kerbs, Ape taxis in the tourist piazze
  {
    let n = 0;
    const park = (x, z, ax, az, count) => {
      for (let q = 0; q < count; q++) {
        const u = (q - (count - 1) / 2) * 0.85 + R(-0.1, 0.1), px = x + ax * u, pz = z + az * u;
        if (inB(px, pz) || occHit(px, pz, 0.5) || nearWall(px, pz, 0.35)) continue;
        if (!(road(px, pz) || raisedMask(px, pz) || paving(px, pz))) continue;
        put('scooter', px, gy(px, pz), pz, Math.atan2(-az, ax) + Math.PI / 2 + R(-0.35, 0.35) + (rand() < 0.5 ? Math.PI : 0), 1, C(pick(SCOOT)));
        occAdd(px, pz, 0.5); n++;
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
    let a = 0;
    for (const [sx, sz] of spots) if (inBounds(sx, sz)) for (let t = 0; t < 400 && a < 14; t++) {
      const x = sx + R(-40, 40), z = sz + R(-40, 40);
      if (inB(x, z) || !(paving(x, z) || raisedMask(x, z)) || occHit(x, z, 2.4) || nearWall(x, z, 2) || hyp2(x - sx, z - sz) < 14) continue;
      put(rand() < 0.65 ? 'apetaxi' : 'ape', x, gy(x, z), z, R(0, TAU)); occAdd(x, z, 2); a++;
    }
    stats.apetaxi = a;
  }

  // ---------- 7b. cafe tables at real cafe/bar/restaurant positions, and people on foot
  {
    let sets = 0, planters = 0, benches = 0;
    const UMB = ['#ece4ca', '#e8dfc0', '#2f6b49', '#2f5f93', '#b73a2c', '#d9d4c2'];
    const walkable = (x, z) => !inB(x, z) && (raisedMask(x, z) || paving(x, z));
    for (const it of osm) {
      if (it.k !== 'cafe') continue;
      if (rand() > (it.out === 'yes' ? 1 : (CAFE_OUT[zoneOf(it.x, it.z)] ?? 0.9))) continue;
      const w = nearWall(it.x, it.z, 9); if (!w) continue;
      // A terrace as in the Piazza San Domenico photo: two rows of tables along the frontage (the second row only where the pavement allows it), an umbrella over most of them,
      // a planter closing each end and a bench against the wall beside it. Sets are skipped one by one where the ground is not walkable, so a narrow pavement gets a single row.
      const tx = -w.nz, tz = w.nx, n = 4 + Math.floor(rand() * 5), GAP = 1.9, rr = rand(), rows = rr < 0.35 ? [1.5, 3.2, 4.9, 6.6] : rr < 0.7 ? [1.5, 3.2, 4.9] : rr < 0.92 ? [1.5, 3.2] : [1.5];   // as deep as the pavement allows: on a piazza the tables run well out from the frontage
      let placed = 0, xmin = 1e9, xmax = -1e9;
      rows.forEach((v, ri) => {
        for (let i = 0; i < n; i++) {
          const u = (i - (n - 1) / 2) * GAP + (ri % 2) * GAP / 2 + R(-0.15, 0.15), x = w.px + w.nx * v + tx * u, z = w.pz + w.nz * v + tz * u;
          if (!walkable(x, z) || occHit(x, z, 0.7) || nearWall(x, z, 1.0)) continue;
          const rot = Math.atan2(w.nx, w.nz) + R(-0.35, 0.35);
          put(rand() < 0.5 ? 'cafe_set' : 'cafe_set_b', x, gy(x, z), z, rot, 1); occAdd(x, z, 0.8); sets++; placed++;
          if (rand() < 0.6) put('umbrella', x, gy(x, z), z, R(0, TAU), 0.85, C(pick(UMB)));
          if (u < xmin) xmin = u; if (u > xmax) xmax = u;
        }
      });
      // benches against the wall between the terrace and the door, every other table of the first row
      for (let i = 0; i < n; i += 2) {
        const u = (i - (n - 1) / 2) * GAP + GAP / 2, x = w.px + w.nx * 0.6 + tx * u, z = w.pz + w.nz * 0.6 + tz * u;
        if (rand() < 0.5 && walkable(x, z) && !occHit(x, z, 0.15) && !nearWall(x, z, 0.3)) { put('bench', x, gy(x, z), z, Math.atan2(w.nx, w.nz) + R(-0.1, 0.1)); occAdd(x, z, 0.3); benches++; }
      }
      if (!placed) continue;
      for (const sgn of [-1, 1]) {
        const e = sgn < 0 ? xmin : xmax, ty = Math.atan2(-tz, tx) + R(-0.05, 0.05);
        if (rand() < 0.8) {   // the planter at the end of the terrace
          const x = w.px + w.nx * 1.5 + tx * (e + sgn * 1.35), z = w.pz + w.nz * 1.5 + tz * (e + sgn * 1.35);
          if (walkable(x, z) && !occHit(x, z, 0.5) && !nearWall(x, z, 0.5)) { put('planter' + Math.floor(rand() * 3), x, gy(x, z), z, ty, 1); occAdd(x, z, 0.7); planters++; }
        }
        if (rand() < 0.8) {  // a bench against the wall beside the terrace, facing the street
          const x = w.px + w.nx * 0.6 + tx * (e + sgn * 2.3), z = w.pz + w.nz * 0.6 + tz * (e + sgn * 2.3);
          if (walkable(x, z) && !occHit(x, z, 0.15) && !nearWall(x, z, 0.3)) { put('bench', x, gy(x, z), z, Math.atan2(w.nx, w.nz) + R(-0.1, 0.1)); occAdd(x, z, 0.3); benches++; }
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
    // Via Maqueda between Piazza Verdi and the Quattro Canti: long dark troughs of box and flowers down both kerbs, one every few metres (Commons "Via maqueda.JPG", Teatro Massimo view)
    {
      const [vx, vz] = proj(38.1199, 13.3573), ax = vx, az = vz, bx = 0, bz = 0, abx = bx - ax, abz = bz - az, ab2 = abx * abx + abz * abz;
      const inRun = (x, z) => { const t = ((x - ax) * abx + (z - az) * abz) / ab2; if (t < 0.02 || t > 0.98) return false; const qx = ax + abx * t - x, qz = az + abz * t - z; return qx * qx + qz * qz < 45 * 45; };
      S.roads.forEach(r => {
        if (!r.n || !/maqueda/i.test(r.n)) return;
        const p = pairs(r.p);
        for (let i = 0; i < p.length - 1; i++) {
          const A = p[i], B = p[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], L = hyp2(dx, dz); if (L < 3) continue;
          const tx = dx / L, tz = dz / L;
          for (let s = 2 + 3 * hash3(A[0], A[1], 4.4); s < L - 1; s += 5) {
            const cx = A[0] + tx * s, cz = A[1] + tz * s; if (!inBounds(cx, cz) || !inRun(cx, cz) || nearJunction(cx, cz, 7)) continue;
            for (const side of [-1, 1]) {
              const off = r.w / 2 + 0.35, x = cx - tz * side * off, z = cz + tx * side * off;
              if (!walk(x, z) || occHit(x, z, 0.8) || nearWall(x, z, 0.2)) continue;
              put('planter' + Math.floor(hash3(x, z, 1.9) * 3), x, gy(x, z), z, Math.atan2(-tz, tx), 1); occAdd(x, z, 0.8); pots++;
            }
          }
        }
      });
    }
    stats.pots = pots;
  }

  // ---------- 8. OSM parking lots: fill with parked cars
  {
    let n = 0;
    P.areas.forEach((a, ai) => {
      if (a.k !== 'parking' || a.ptype === 'multi-storey' || a.ptype === 'underground') return;
      const pts = pairs(a.p); if (pts.length < 4) return;
      const area = Math.abs(signedArea(pts)); if (area < 40 || area > 8000) return;
      const rl = rng(S.seed2 + 77 + ai * 131);   // as in 6b: the same cars on the same spots every time the tile is built
      // principal axis from the longest edge
      let best = 0, ang = 0;
      for (let i = 0; i < pts.length - 1; i++) { const l = hyp2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (l > best) { best = l; ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); } }
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const u = pts.map(p => p[0] * ca + p[1] * sa), v = pts.map(p => -p[0] * sa + p[1] * ca);
      const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v);
      const wide = (v1 - v0) > 9;   // two rows of nose-in cars, else parallel
      for (let uu = u0 + 1.3; uu < u1; uu += wide ? 2.5 : 5.3) for (let vv = v0 + 2.3; vv < v1; vv += wide ? 5.2 : 2.6) {
        const rEmpty = rl(), rm = rl(), rcol = rl(), rshade = rl(), rf1 = rl(), rf2 = rl();
        const x = uu * ca - vv * sa, z = uu * sa + vv * ca;
        if (!inPoly(pts, x, z) || rEmpty < 0.28) continue;
        const hx = wide ? -sa : ca, hz = wide ? ca : sa, model = pickBy(CARS, rm);
        placeCar(x, z, hx * (rf1 < 0.5 ? 1 : -1), hz * (rf2 < 0.5 ? 1 : -1), model, paintBy(model, rcol, rshade)) && n++;
      }
    });
    stats.cars_lots = n;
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
      const dens = area > 4000 ? 1 / 220 : 1 / 130;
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
    // n4: groves. The CTR orchards (citrus in the Conca d'Oro) and olive groves, baked as land cover, are planted: one tree per ~100 m2 up to a cap per tile, species from src/species.js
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
        if (!inPoly(pts, x, z) || nearWall(x, z, 3.5)) continue;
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
          const y = groundY(x, z);
          put('beach_umbrella', x, y, z, RF(0, TAU), RF(0.95, 1.12), C(pickF(BEACH_UMB))); st.umbrellas++;
          const base = alongX ? 0 : Math.PI / 2, sc = C(pickF(['#f1eee6', '#f1eee6', '#e6d9b8', '#cfe3ee']));
          for (const side of [-1, 1]) {
            const sx = x + (alongX ? 0 : side * 0.95), sz = z + (alongX ? side * 0.95 : 0);
            put('sunbed', sx, groundY(sx, sz), sz, base + RF(-0.25, 0.25), 1, sc); st.sunbeds++;
          }
          occAdd(x, z, 1.4);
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
    // Streets whose real canopy closes over the carriageway, read off the Mapillary photos of the faithfulness survey (round 2: po02 and po31 planes and jacaranda, zi08 and zi09 plane rows, su13 pollarded planes, su18 broadleaves, pt10 plane and ficus, pt12 ficus); the same planting is carried along the whole named street, which the photos do not show: [name, tree, scale, spacing in m]
    const CANOPY = [[/Ruggero Settimo|^Viale Lazio$|Imperatore Federico/, 'plane', 1.55, 11], [/^Viale Michelangelo$/, 'plane_bare', 1.55, 11], [/Ernesto Basile/, 'plane_bare', 1.15, 11], [/Filippo Paruta/, 'tree', 1.55, 10], [/Domenico Costantino/, 'ficus', 1.1, 14], [/Regione Siciliana/, 'pine', 1.15, 22]];   // (Viale Regione Siciliana: its outer edges here, the strip on the left of its one-way ways below)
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
          if (nearJunction(cx, cz, 7) && !front) continue;
          for (const sg of [1, -1]) {
            if (can && sg === -1 && r.o === 1 && /Regione Siciliana/.test(nm)) continue;   // (the left of a one-way way of the Viale is its separator: planted below)
            if (!lib && !can && rf() > (front ? 0.7 : 0.5)) continue;
            const nx = -tz * sg, nz = tx * sg, e = march(cx, cz, nx, nz, 18, road); if (e < 1) continue;
            const d = e + (front ? 1.5 : 1.8), x = cx + nx * d, z = cz + nz * d;
            if (!inBounds(x, z) || (!can && !raisedMask(x, z) && !paving(x, z))) continue;
            if (front ? placeTree(x, z, pickF(['palm_fan_a', 'palm_fan_b', 'palm_fan_a', 'palm_date_a'])) : can ? placeTree(x, z, can[1] === 'plane' && /Ruggero Settimo/.test(nm) && hash3(x * 0.37, z * 0.59, 9.1) < 0.22 ? 'jacaranda' : can[1], can[2], null) : placeTree(x, z, lib || grand ? 'plane' : 'tree', lib ? 1.45 : 0.9, null)) { if (front) st.palms++; else st.plane++; }
          }
        }
      }
    }

    // Viale Regione Siciliana's separators (tr9; photos su08, su09, zs12, zs20, zw47, lm24): a row of stone pines, a palm now and then, down the middle of the strip between the two carriageways and
    // between a carriageway and its side lane. (The rule of the canopy streets above put a pine every 22 m 1.8 m off the asphalt on both sides of every way of the Viale: two rows in a wide median and
    // trunks on the guard rail in a narrow one; it keeps the outer edges.) The Viale's ways are all one-way and traffic keeps right, so the strip is on the left of travel. Where it is:
    // from the asphalt edge on the left, across the ground to the next asphalt within SEP_MAX m, which must be another way of the Viale running alongside it (a cross street or a slip road is no separator).
    // Under SEP_MIN m there is no room; under SEP_RAIL m the guard rail stands in the middle (src/expressway.js: one rail where the edges are under 6 m apart), so the trunk stands ROW_RAIL m beside it;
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
            if (!inBounds(cx, cz) || nearJunction(cx, cz, 9)) continue;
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
            if (!inBounds(x, z) || !(raisedMask(x, z) || paving(x, z)) || inB(x, z) || occHit(x, z, 0.7) || nearWall(x, z, 1.0)) continue;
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
          if (!inBounds(x, z) || !(raisedMask(x, z) || paving(x, z)) || inB(x, z) || nearWall(x, z, 0.6) || nearJunction(x, z, 5)) continue;
          if (lampNear(x, z, 24) || rl.some(q => hyp2(q[0] - x, q[1] - z) < 24)) continue;
          rl.push([x, z]); put('lamp_pole', x, gy(x, z), z, Math.atan2(nx, nz) + Math.PI / 2); occAdd(x, z, 0.5); st.lamps++;
        }
      }
    }
    // d) the villa quarters of Mondello, Valdesi and Partanna (src/gardens.js turns their yards green): Aleppo and umbrella pines, palms, ficus,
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
      if (inB(x, z) || (asphalt(x, z) && !raisedMask(x, z) && !paving(x, z)) || occHit(x, z, 1.1) || nearWall(x, z, 0.6)) continue;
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
      if (oldCity(mid[0], mid[1], r.n)) continue;
      const fast = (r.ms || 0) >= 60 || viale(r, mid[0], mid[1]), bu = fast ? 0 : builtUp(mid[0], mid[1]);
      if (!fast && bu < 0.05 && r.k === 'service') continue;
      const f = fast ? 0.7 : bu > 0.5 ? 1 : bu > 0.2 ? 0.7 : 0.35;
      eligible.push({ r, p, f, fast, bu, cl }); want += 2 * L / cl[0] * cl[1] * f;
    }
    const scale = want > TREE_CAP ? TREE_CAP / want : 1;
    let tn = 0;
    for (const { r, p, f, fast, bu, cl } of eligible) {
      if (tn >= TREE_CAP) break;
      if (BUD.over()) yield;
      const mix = fast ? MIX_FAST : bu > 0.5 ? (r.k === 'residential' || r.k === 'unclassified' || r.k === 'living_street' || r.k === 'service' ? MIX_TOWN : MIX_MAIN) : bu > 0.2 ? MIX_EDGE : MIX_OPEN;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz); if (L < 3) continue;
        const tx = dx / L, tz = dz / L;
        for (let s = cl[0] * (0.3 + 0.7 * tspot(a[0], a[1], 7)); s < L; s += cl[0]) {
          const cx = a[0] + tx * s, cz = a[1] + tz * s;
          if (!inBounds(cx, cz) || nearJunction(cx, cz, 8) || near2(zebras, cx, cz, 5)) continue;
          for (const sg of [1, -1]) {
            if (tspot(cx, cz, sg + 11) > cl[1] * f * scale) continue;
            const nx = -tz * sg, nz = tx * sg, e = march(cx, cz, nx, nz, 12, road); if (e < 1 || e > 11) continue;
            const x = cx + nx * (e + (fast ? 3.5 : 1.7)), z = cz + nz * (e + (fast ? 3.5 : 1.7));
            if (!inBounds(x, z) || road(x, z) || inB(x, z) || nearWall(x, z, 1.7) || (!hushed(x, z) && treeCleared(x, z)) || nearJunction(x, z, 8) || near2(zebras, x, z, 4) || near2(treePts, x, z, 6) || lampNear(x, z, 2.5) || nearFence(x, z, 1.3) || nearBridge(x, z)) continue;
            const y = groundY(x, z); if (y < 1.0 || Math.abs(y - groundY(cx, cz)) > 1.5 || fall(x, z) > 0.3) continue;
            const sp = spOf(pickBy(mix, tspot(x, z, 5)), x, z);
            if (placeTree(x, z, sp.m, 1.05 + 0.25 * tspot(x, z, 9), sp.t)) tn++;
          }
        }
      }
    }
    stats.trees_street2 = tn;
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
    const wm = new MB(), wcol = C('#1c1c1f');
    // a wire from (a) to (b) hanging by `sag` in the middle: a flat ribbon and an upright one crossed, 0.05 m wide
    const wire = (ax, ay, az, bx, by, bz, sag) => {
      const N = 5; let px = ax, py = ay, pz = az;
      for (let i = 1; i <= N; i++) {
        const u = i / N, x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = ay + (by - ay) * u - 4 * sag * u * (1 - u);
        const dx = x - px, dz = z - pz, l = hyp2(dx, dz) || 1, hx = -dz / l * 0.025, hz = dx / l * 0.025;
        wm.face(wcol, [[px - hx, py, pz - hz], [x - hx, y, z - hz], [x + hx, y, z + hz], [px + hx, py, pz + hz]]);
        wm.face(wcol, [[px, py - 0.025, pz], [x, y - 0.025, z], [x, y + 0.025, z], [px, py + 0.025, pz]]);
        px = x; py = y; pz = z;
      }
    };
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
          const x = cx + nx * (e + 1.0), z = cz + nz * (e + 1.0);
          if (!inBounds(x, z) || road(x, z) || inB(x, z) || nearWall(x, z, 0.9) || occHit(x, z, 0.5) || treeCleared(x, z) || nearFence(x, z, 0.8) || nearBridge(x, z) || (trams.length && nearTram(x, z))) { prev = null; continue; }
          const y = groundY(x, z); if (y < 0.8 || Math.abs(y - groundY(cx, cz)) > 1.8 || fall(x, z) > 0.4) { prev = null; continue; }
          if (np >= POLE_CAP) break;
          const conc = pspot(x, z, 6) < 0.45;   // concrete poles in the new quarters, wood elsewhere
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
            if (!inBounds(x, z) || road(x, z) || raisedMask(x, z) || inB(x, z) || nearWall(x, z, 0.8) || nearJunction(x, z, 6) || near2(zebras, x, z, 3) || lampHere(x, z, 30) || treeCleared(x, z) || nearFence(x, z, 0.8) || nearBridge(x, z)) continue;
            const y = groundY(x, z); if (y < 0.8 || Math.abs(y - groundY(cx, cz)) > 1.8 || fall(x, z) > 0.4) continue;
            put('lamp_pole', x, y, z, Math.atan2(nx, nz) + Math.PI / 2); occAdd(x, z, 0.5); nl++;
          }
        }
      }
    }
    // c) street lamps hung on a wire across the street from facade to facade, as in the blocks of flats of the 1960s and 70s quarters (zs22, Via Guadagna): on a built-up
    // street outside the walled town with houses of three floors or more on both sides, at most 26 m apart, one span every 26 to 38 m on about half of such streets.
    // The wire and the lamp go into the same wire mesh (no new draw call). At night they light like the other street lamps: their bulbs ride on the wire mesh (res.wireLamps:
    // x, ground y, z, height of the lens above the ground), which src/daynight.js reads into its halos and pools of light.
    let nc = 0; const wireLamps = [];
    {
      const bAt = S.idx.bAt, CAT_CAP = Math.round(50 * DEN), lampCol = C('#3a3b3d'), lensCol = C('#e9e6d8');
      const facade = (cx, cz, nx, nz) => {   // the first building wall from the centre line along (nx, nz), within 16 m: [distance, building]
        for (let d = 1.5; d <= 16; d += 0.5) { const o = bAt(cx + nx * d, cz + nz * d); if (o) return [d, o]; }
        return null;
      };
      for (const r of S.roads) {
        if (nc >= CAT_CAP) break;
        if (!(r.k === 'residential' || r.k === 'tertiary' || r.k === 'secondary' || r.k === 'unclassified' || r.k === 'living_street') || r.br || r.tn || r.j === 'roundabout' || r.p.length < 4) continue;
        if ((r.ms || 0) >= 60 || /Regione Siciliana/.test(r.n || '') || isFastRoad(r)) continue;
        const p = pairs(r.p), mid = p[p.length >> 1];
        if (hyp2(mid[0], mid[1]) < 1100 || pspot(p[0][0], p[0][1], 21) > 0.5 || builtUp(mid[0], mid[1]) < 0.6) continue;   // (not in the walled town: its lamps are on brackets on the walls)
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
            wire(lx, y, lz, rx, y, rz, sag);
            // the lamp: a short stem from the lowest point of the wire and a flat shade with a pale lens under it
            const mx = (lx + rx) / 2, mz = (lz + rz) / 2, my = y - sag, hs = 0.28;
            wm.box(mx - 0.03, my - 0.45, mz - 0.03, mx + 0.03, my, mz + 0.03, lampCol);
            wm.frust(my - 0.62, [mx - hs, mz - hs, mx + hs, mz + hs], my - 0.45, [mx - 0.1, mz - 0.1, mx + 0.1, mz + 0.1], lampCol, 0.7, 1, false);
            wm.face(lensCol, [[mx - hs + 0.03, my - 0.625, mz - hs + 0.03], [mx + hs - 0.03, my - 0.625, mz - hs + 0.03], [mx + hs - 0.03, my - 0.625, mz + hs - 0.03], [mx - hs + 0.03, my - 0.625, mz + hs - 0.03]]);
            const gm = groundY(mx, mz); wireLamps.push(mx, gm, mz, my - 0.66 - gm);
            nc++; nw++;
          }
        }
      }
    }
    if (nw) { res.wires = wm.geo(); if (wireLamps.length) res.wireLamps = new Float32Array(wireLamps); }
    stats.poles_rural = np; stats.wire_spans = nw; stats.lamps_rural = nl; stats.catenary = nc;
  }

  return res;
}

// ------------------------------------------------------------------ instances -> meshes
// How far (m) each model is drawn; the cell meshes are culled by distance in the scene's onBeforeRender
// One profile for every device (docs/PERF.md): prop density, draw distance factor and the per-frame build budget (ms).
const PDEN = 0.8, PBUD = 3;

// ------------------------------------------------------------------ the module
const MARKET_OR_POOR = /Ballar|Vucciria|Caracciolo|Chiappara|Maccheronai|Garraffello|Cassari|Argenteria|Capo\b|Carini|Beati Paoli|Albergheria|Casa Professa|Divisi|Lattarini|Biscottari|Bandiera|Alloro|Cala\b|Sant'Agostino|Schioppettieri|Ponticello|Sant'Anna|Collegio di Maria|Marina/;

// ctx: { scene, raisedMask, CURB }. Props now exist per tile only: call api.attachWorld(world) once the streamer exists; every tile that
// reaches full detail gets its props (parked cars, bins, rubbish, scooters, trees, lamps, benches, kiosks, stalls ...), built in slices of a few
// ms per frame and disposed when the tile drops. The collidePlayer API (cars yeeted, rubbish bursting, trees felled) works on all of them.
export function buildProps(ctx) {
  const { scene, raisedMask, CURB } = ctx;
  const T = 500;
  let W = null, cull = [];
  const jobs = new Map();       // tile key -> job
  const tileIdx = new Map();    // tile (i * 4096 + j) -> building index of a built tile
  const tkey = (i, j) => i * 4096 + j;
  const inBAny = (x, z) => { const t = tileIdx.get(tkey(Math.floor(x / T), Math.floor(z / T))); return t ? t.inB(x, z) : false; };
  const gy = (x, z) => groundY(x, z) + (raisedMask(x, z) ? CURB : 0);
  const phys = makePhysics({ inB: inBAny, gy, scene }, { THREE, models: MODELS, specs: SPECS, scaledModels: SCALE_R });
  const lamps = createSignalLamps();   // the lit lens of every signal head in the scene
  const tstats = { tiles: 0, built: 0, instances: 0, tris: 0, ms: 0, msMax: 0, lamps: 0, stepMax: 0, cpu: 0, queued: () => [...jobs.values()].filter(j => j.phase < 3).length };

  // ---------- tile source
  const sandRings = d => { const a = (d.areas || []).filter(q => q.k === 'sand').map(q => q.p); return a.length ? a : ((d.streets && d.streets.sand) || []).map(p => p[0]); };
  function tileSource(job) {
    const t = job.t, d = t.data, x0 = t.i * T, z0 = t.j * T, x1 = x0 + T, z1 = z0 + T;
    const nb = [], nroads = [], nearbyBays = [], nearbySigns = [], tram = (d.tram && d.tram.r ? d.tram.r.map(q => q.p) : []);
    // the data of the tiles round it: the copy its full detail was built from (src/world.js neighbourGround), in the order the tiles are made in. Without one (a tile the world did not build that way), whatever
    // of them happens to hold its data now, as before
    const round = job.nb ? job.nb.filter((o, q) => o && q !== 4).map(data => ({ data })) : W ? [...W.tiles.values()].filter(o => o !== t && o.data && Math.abs(o.i - t.i) <= 1 && Math.abs(o.j - t.j) <= 1) : [];
    for (const o of round) {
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
      ctx, tk: t.k, tram, P, seed: 1868 + k, seed2: 7011 + k, seed3: 4242 + k, cell: 250,
      signage: d.signage, nearbyBays, nearbySigns, parkingSurfaceAt: W?.parkingSurfaceAt,
      x0, z0, x1, z1, aoi: [x0, z0, x1, z1], inBounds: (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1,
      idx: makeIndex(blds), bdata: blds, ownCount: d.buildings.length,   // (bdata[i] is the building of idx.bl[i]: its name and heights)
      sideZebras: t.sideZebras || [],   // the zebras at the mouths of side streets (src/streets.js sideZebrasIter, made with the tile's paint)
      roads: d.roads, hotRoads: d.roads.concat(nroads), curbs: st.curbs || [], asphalt: st.asphalt || [], paving: st.paving || [], green: (st.green || []).concat(st.verge || []),
      sand: sandRings(d),
      fences: d.fences || [], areas: d.areas || [], den, carCap: Math.round(420 * den), treeCap: Math.round(420 * den), megaCap: 10,
    };
  }

  const batchResources = { models: MODELS, materials: MATS, signMaterial: signMat, billboardModel };

  // ---------- job steps
  const BUD = { t: 0, over: () => performance.now() > BUD.t };
  function stepJob(job) {   // true when finished
    if (job.phase === 0) {
      job.S = tileSource(job); job.nb = null; job.gen = generate(job.S, BUD); job.phase = 1;
      if (BUD.over()) return false;
    }
    if (job.phase === 1) {
      const r = job.gen.next(); if (!r.done) return false;
      job.res = r.value; job.gen = buildPropBatches(job.res, job.group, BUD, batchResources); job.phase = 2;
      if (BUD.over()) return false;
    }
    if (job.phase === 2) {
      const r = job.gen.next(); if (!r.done) return false;
      const inst = r.value, res = job.res;
      job.inst = inst; job.colls = res.colls; job.gen = null;
      tileIdx.set(tkey(job.t.i, job.t.j), { inB: job.S.idx.inB });
      phys.add(res.colls, inst.meshOf);
      for (const g of res.sigs) { const im = inst.meshOf[g.coll.model + '|' + g.coll.key]; if (im) lamps.add(im, g.coll.i, g.site, g.g, g.coll); }
      lamps.update();
      for (const im of inst.meshes) { im.visible = false; cull.push(im); }
      scene.add(job.group);
      job.lamps = inst.meshes.some(im => im.userData.kind === 'lamp_pole' || im.userData.kind === 'lamp_wall' || im.userData.kind === 'candelabra' || im.userData.lampPts);
      tstats.built++; tstats.instances += inst.total; tstats.tris += inst.tris; tstats.lamps += job.lamps ? 1 : 0;
      job.ms = performance.now() - job.t0; tstats.ms += job.ms; tstats.cpu += job.cpu || 0; if (job.ms > tstats.msMax) tstats.msMax = job.ms;
      job.stats = res.stats; job.S = null; job.res = null; job.phase = 3;
      if (job.lamps) lampsChanged();
      return true;
    }
    return true;
  }
  const cp = new THREE.Vector3();
  let lastPump = -1;
  function pump(now) {
    if (now - lastPump < 2) return;
    lastPump = now;
    BUD.t = now + PBUD;
    for (;;) {
      let best = null, bd = 1e18;
      for (const j of jobs.values()) if (j.phase < 3) { const dx = j.cx - cp.x, dz = j.cz - cp.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } }
      if (!best) return;
      if (!best.t0) best.t0 = now;
      const s0 = performance.now(), fin = stepJob(best), s1 = performance.now();
      best.cpu = (best.cpu || 0) + (s1 - s0); if (s1 - s0 > tstats.stepMax) tstats.stepMax = s1 - s0;
      if (!fin || BUD.over()) return;
    }
  }
  // daynight lights lamps from the instanced meshes it finds; tell it when tiles bring or take lamps
  let lampTimer = 0;
  function lampsChanged() { clearTimeout(lampTimer); lampTimer = setTimeout(() => { try { dispatchEvent(new Event('pd-lamps-changed')); } catch (e) { /* no events */ } }, 300); }

  function startTile(t) {
    if (jobs.has(t.k) || !t.data) return;
    const group = new THREE.Group(); group.name = 'props_' + t.i + '_' + t.j; group.matrixAutoUpdate = false;   // at the origin for good: frozen, so the children are not forced to recompute their world matrices every frame
    jobs.set(t.k, { t, k: t.k, nb: t.nb, phase: 0, group, cx: (t.i + 0.5) * T, cz: (t.j + 0.5) * T, t0: 0, lamps: false });
    tstats.tiles++;
  }
  function dropTile(t) {
    const job = jobs.get(t.k); if (!job) return;
    jobs.delete(t.k);
    if (job.gen && job.gen.return) job.gen.return();
    if (job.phase === 3) {
      phys.remove(job.colls); tileIdx.delete(tkey(t.i, t.j));
      const gone = new Set(job.inst.meshes); cull = cull.filter(im => !gone.has(im));
      lamps.drop(gone);
    }
    scene.remove(job.group);
    disposePropBatches(job.group, job.inst, job.res);
    if (job.lamps) lampsChanged();
  }
  function attachWorld(world) {
    W = world;
    world.onTile((kind, t) => { if (kind === 'full') startTile(t); else dropTile(t); });
  }

  // Distance culling per cell mesh, decided before each render (shadow pass included); also where the tile jobs get their slice of time.
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, sc, camera, ...rest) {
    if (camera.userData.cockpitMirror) { prev.call(this, r, sc, camera, ...rest); return; }
    camera.getWorldPosition(cp);
    pump(performance.now());
    // [perf pass] sqrt instead of Math.hypot: hypot boxed a heap number per cell mesh per frame
    for (let i = 0; i < cull.length; i++) { const im = cull[i], b = im.boundingSphere, dx = b.center.x - cp.x, dy = b.center.y - cp.y, dz = b.center.z - cp.z; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - b.radius; im.visible = d < im.userData.maxd; if (im.userData.shadowd) im.castShadow = d < im.userData.shadowd; }
    phys.flush(cp); lamps.update();
    prev.call(this, r, sc, camera, ...rest);
  };
  const api = { pump: cam => { cam.getWorldPosition(cp); pump(performance.now()); }, collidePlayer: phys.collidePlayer, collideFoot: phys.collideFoot, debugFootNear: phys.debugFootNear, occlude: phys.occlude, stats: phys.stats, tileStats: tstats, attachWorld, throwPiece: phys.throwPiece, lump: phys.lump };   // throwPiece, lump: loose pieces for src/markets.js
  api.grid = phys.grid;
  if (location.search.includes('debug')) { window.__props = Object.assign(api, { jobs, phys }); window.__signals = { clock: signalClock, lamps, light: signalLight }; }
  return api;
}
