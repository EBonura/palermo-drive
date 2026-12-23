import { detach as detachBreakable } from '../walls/breakables.js';
import { rayMeets } from '../core/ray-grid.js';
import { landmarkHeights } from '../walls/landmark-heights.js';
import { setCrest, setRailCrest, setLandmarkCrest } from '../walls/clearance.js';
import { lowRoofs } from '../buildings/low-roofs.js';
import { wallShade } from './street-shade.js';
// World streaming (?world=1): the whole of Palermo and Mondello, baked by tools/tiles.py into world/manifest.json and
// world/tiles/i_j.json (500 m tiles, same field names as PALERMO_DATA). Format and plan: docs/TILES.md.
//
// Rings around the camera, per tile ("lod"). One profile for every device (docs/PERF.md): only the render scale follows the screen.
//   2  full detail  (< rFull)  terrain at 10 m, all street layers + curbs, src/buildings/buildings.js facades, wall collision, road names,
//                              raised-ground mask for the car
//   1  low detail   (< rLow)   terrain at 20 m, asphalt/paving/sand/water, simple extruded buildings with one plain facade texture
//   0  far city                the far terrain (this file, from the manifest's coarse grid) plus the baked boxes of src/city/context.js
//                              (assets/world/far.bin, no tile download) out to the fog; tiles with terrain punch a hole in the far
//                              terrain, tiles with buildings hide their boxes. Every tile in range is always covered by one of the three.
// Everything heavy is a generator stepped by a per-frame time budget (update()), nearest tile first, so streaming never
// hitches; fetches are limited to a few at a time, nearest first; parsed tiles that leave the radius sit in a small LRU;
// a budget of resident triangles decides who gets what (updateWanted): the tile under the car first, then low detail everywhere in
// its ring, then full detail nearest first. Geometry is disposed when parts go; materials are shared.
// Build order and readiness follow the camera (markView): tiles the camera can see (its frustum plus a margin for turning, and everything
// close) are built before the rest of the ring, and visiblePending() counts what those tiles and the far city chunks in view still need,
// so the loading screen and the start transition lift as soon as the view is complete instead of waiting for the whole ring.
import { decodeTint, dropTwins, mergeMarinaBlock } from './tile-prep.js';
import { hillPaths, appendHillPaths } from '../roads/hill-paths.js';
import { paintTrack } from '../roads/track-dust.js';
import { roughShore } from './rough-shore.js';
import { addCarParks } from './roof-fix-aerial.js';
import { cemTile, cemCypresses } from '../props/cemetery-props.js';   // the cypress rows of the big cemeteries (planted through the tile's tree list below)
import * as THREE from 'three';
import { applyBounds, tileBounds } from '../render/tile-bounds.js';
import { compactIds, compactUnit16 } from '../render/compact.js';
import { D, hooks, groundY, inNear, pairs, signedArea, inPoly, landMayReach, canvasTex, flushCanvas, compactCut, rememberTileMask } from '../core/core.js';
import { DETAIL_ON, DL, detailTexture } from '../render/detail-tex.js';
import { foroMask, foroPath, onForoPath } from '../roads/foro-path.js';
import { foroWalk } from '../roads/foro-walk.js';
import { streetsIter, roadMarksIter, sideZebrasIter, TEX as GROUND_TEX, histW, HIST_R0, HIST_R1 } from '../roads/streets.js';
import { surfaceSupport } from '../workers/probe.js';
import { surfaceBits, paintLookups } from './surface-task.js';
import * as workPool from '../workers/work-pool.js';
import { take } from './early.js';
import { UNSEEN, prepareBuildingFade, beginFade, endFade, fadeStep, settleFade } from '../render/lodfade.js';
import { PALETTE, fitGroundMesh } from './terrain-task.js';
import { decodeYards, yardAt, yardWeight, gardenShare } from './yard-ground.js';
import { slice, sliceOver } from '../core/slice.js';
import { GENTLE } from '../core/gentle.js';
import { extrudeWalls } from '../buildings/low-walls.js';
import { industrialHall } from '../buildings/industrial-lod.js';
import { DOCK_ID, dockFaces } from './dock-lod.js';
import { planTile, buildBuildingsIter, detailCells, warmBuildings, rasterRoof, smoothOutline, bakedRoof } from '../buildings/buildings.js';
import { ROOF_PAIRS } from './reconstructed-heights.js';
import { applyDistrictHeights, zoneAt } from './districts.js';
import { roofTiledAt, COPPI_HEX } from './roof-want.js';   // the roof decision of the full-detail buildings, so the low ring shows the same roof
import { ROOFS as ROOF_ON } from '../buildings/roofs.js';   // [rooftops] far tiles: the old town's roofs are coppi too
import { carriageway } from '../props/tree-road.js';   // the one trunk-off-the-road rule of every tree
import { WOOD_STEP, woodRate, woodX, woodZ, woodDensity, woodScale, woodKind } from '../props/tree-wood.js';
import { buildFarTrees } from '../props/treefar.js';   // the far level of the trees, made with a tile's low detail
import { createFarCity } from './context.js';
import { groundBlocks, indexGround } from './coarse-ground.js';
import { ROCK_GLSL, FACET_GLSL, ROCK_NOISE } from './hills-rock.js';
import { createHills } from './hills.js';   // finer far mesh for the hill tiles (assets/world/hills.bin)
import { GARDEN_REGION as GR, gardenTile } from './gardens.js';
import { fastIndex } from '../roads/expressway.js';   // where the fast roads are: the pavements along them are shoulders
import { initFences, buildFences, dropFences } from '../walls/fences.js';   // walls and fences
import { setWallBake } from '../walls/wall-place.js';   // the walls' places baked per tile, loaded with the manifest
import { initTrams, buildTram, drawTrams } from '../roads/trams.js';   // tram tracks, poles, platforms and the trams
import { correctA19 } from '../roads/a19.js';
import { initStructs, registerStructs, unregisterStructs, carve, levelY, carTick, setStructRoot, prepareTileStructures, onTileFull, onTileDrop, tileCarved, cutTouches, cutPieces, inCut, inOpenCut, propBlocked } from '../roads/bridges.js'; // bridges, viaducts, tunnels
import { pitchGround, pitchDepth, pitchCentre } from '../stadium/stadium-ground.js';
const STADIUM_APRON = 175;   // metres from the centre of the pitch: the bowl and the asphalt apron round it (src/props/props.js keeps the lot scrub and weeds off the same circle)
import { dumpGround, dumpSurf } from '../events/discarica-ground.js';   // the pit and the pad of the landfill mission (src/events/discarica.js)
import { raveGround, raveSurf, raveWood, raveWoodTile } from '../events/rave-ground.js';   // the dance floor of the rave in the woods of Monte Pellegrino and its track (src/events/rave.js)
import { treeCleared, treeClearedBase } from '../props/tree-clear.js';
import { onSferracavalloMole } from './sferracavallo-mole.js';
import { initQuays, registerQuays, unregisterQuays, carve as carveQuay, tileQuays, buildQuayMeshes, disposeQuayMeshes } from './quays.js';   // the harbour's quays (board item n10)
import { inLane } from '../roads/bridges.js';   // the lane of a deck at street level: fences stand clear of it
import { buildCanopies } from '../buildings/canopies.js';
import { approachLandmarks, buildLater, finishNext, prepareLandmarkView } from '../landmarks/lmc-kit.js';   // the landmark models' painting and welding, done a piece at a time
import { createLmLod } from '../landmarks/lmc-lod.js';   // the small parts of the landmark models, drawn only near (the same distance as the buildings' detail)
import { CENTRO_LANDMARKS } from '../landmarks/landmarks.js';   // the centro landmark models: built here, when the tiles under them have loaded
import { trimLists } from '../core/flat-grid.js';

const T = 500;
const nk = (i, j) => (i + 200) * 1000 + (j + 200);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ringBoxes = new WeakMap();   // flat ring > [minX, minZ, maxX, maxZ], made on first use (a point outside the box is outside the ring: the same answer, without the walk round it)
function inFlatBox(f, x, z) {
  let b = ringBoxes.get(f);
  if (!b) { b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < f.length; i += 2) { if (f[i] < b[0]) b[0] = f[i]; if (f[i] > b[2]) b[2] = f[i]; if (f[i + 1] < b[1]) b[1] = f[i + 1]; if (f[i + 1] > b[3]) b[3] = f[i + 1]; } ringBoxes.set(f, b); }
  return x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && inFlat(f, x, z);
}
function inFlat(f, x, z) { let c = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) { const zi = f[i + 1], zj = f[j + 1]; if ((zi > z) !== (zj > z) && x < (f[j] - f[i]) * (z - zi) / (zj - zi) + f[i]) c = !c; } return c; }   // point in a flat [x, z, ...] ring, no allocation (roofAt)

// ---------- configuration (URL overrides for tuning: rfull, rlow, tricap) ----------
const Q = new URLSearchParams(location.search);
const CFG = {
  rFull: +Q.get('rfull') || 450,
  rLow: +Q.get('rlow') || 1400,
  rDet: +Q.get('rdet') || 150,            // the buildings of a full tile have their detail (balconies, canopies, cables, roof clutter: part bldDet) within this of the camera; beyond it only the base (the mid level); ?nomid: all of it at full, as before
  detHyst: 40,
  guard: 150,                             // tiles this close to the camera always get full detail (walls and the raised-ground mask only exist there)
  hyst: 120,
  triCap: +Q.get("tricap") || 1.2e6,
  fullShare: +Q.get('fullshare') || 0.4,    // the share of triCap kept for full detail ahead of the car before the low detail ring is granted (updateWanted)
  conc: 3, concBase: 3, concFast: 5,
  budgetMs: +Q.get('wbudget') || 2,
  sliceMs: +Q.get('wslice') || 1.5,       // one build step (src/core/slice.js)
  loadMs: +Q.get('wload') || 40,         // ...and while the first loading screen is up (world.hurry === 2): nothing moves behind it, so a frame can be long
  hurryMs: +Q.get('whurry') || 12,        // per-frame build budget while a loading screen or the start transition covers the game (world.hurry)
  viewMargin: 80,                         // metres the camera frustum is widened by when deciding what is in view (the car may turn)
  viewNear: 220,                          // tiles this close to the focus count as in view whichever way the camera points
  keepData: Q.has('parkbake') || Q.has('parkcheck') ? 400 : 6,   // (the parking bake keeps every tile it has read: a bay by a border is fitted with the next tile's streets there, src/signage/parking.js)
  farFog: 1.25,                           // far boxes are built out to farFog / fog density metres (the fog hides what is beyond)
  base: (() => { const w = Q.get('worldurl'); try { const u = new URL(w, location.href); return w && (u.origin === location.origin || /^(localhost|127\.0\.0\.1)$/.test(u.hostname)) ? w : 'world/'; } catch (e) { return 'world/'; } })(),   // a link must not make the game load a stranger's world (docs/SECURITY.md 6): this site or localhost only
};

// ---------- grids ----------
function gridSampler(g, h = Float32Array.from(g.h)) {
  const { x0, z0, s, nx, nz } = g;
  return (x, z) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / s)), fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / s));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * nx + i;
    return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + nx] * (1 - tx) + h[k + nx + 1] * tx) * tz;
  };
}

// ---------- segment grid with per-tile removal (walls and street names) ----------
class SegGrid {
  constructor(cell) { this.cell = cell; this.m = new Map(); this.byTile = new Map(); }
  addSeg(tile, seg, x0, z0, x1, z1) {
    const c = this.cell; seg.t = tile;
    let keys = this.byTile.get(tile); if (!keys) this.byTile.set(tile, keys = new Set());
    for (let ix = Math.floor(Math.min(x0, x1) / c); ix <= Math.floor(Math.max(x0, x1) / c); ix++)
      for (let iz = Math.floor(Math.min(z0, z1) / c); iz <= Math.floor(Math.max(z0, z1) / c); iz++) {
        const k = ix * 100003 + iz; let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(seg); keys.add(k);
      }
  }
  trim(tile) { const keys = this.byTile.get(tile); if (keys) trimLists(this.m, keys); }   // the tile's segments are all in
  removeTile(tile) {
    const keys = this.byTile.get(tile); if (!keys) return;
    for (const k of keys) {
      const a = this.m.get(k); if (!a) continue;
      let w = 0; for (let r = 0; r < a.length; r++) if (a[r].t !== tile) a[w++] = a[r];
      if (w) a.length = w; else this.m.delete(k);
    }
    this.byTile.delete(tile);
  }
  query(x0, z0, x1, z1, fn) {
    const c = this.cell;
    for (let ix = Math.floor(x0 / c); ix <= Math.floor(x1 / c); ix++)
      for (let iz = Math.floor(z0 / c); iz <= Math.floor(z1 / c); iz++) { const a = this.m.get(ix * 100003 + iz); if (a) for (const s of a) fn(s); }
  }
  meets(x, z, hx, hz, len) { return rayMeets(this.m, this.cell, x, z, hx, hz, len); }   // is there a segment in the way of this line? (src/core/ray-grid.js)
  some(x0, z0, x1, z1, fn) {   // query that stops at the first segment fn says yes to
    const c = this.cell;
    for (let ix = Math.floor(x0 / c); ix <= Math.floor(x1 / c); ix++)
      for (let iz = Math.floor(z0 / c); iz <= Math.floor(z1 / c); iz++) { const a = this.m.get(ix * 100003 + iz); if (a) for (let i = 0; i < a.length; i++) if (fn(a[i])) return true; }
    return false;
  }
}

// ---------- terrain colours (same palette as the old far mesh in main.js) ----------
const C = {
  sand: new THREE.Color('#cdbb92'), plain: new THREE.Color('#9d9770'), grove: new THREE.Color('#8f8c5e'), scrub: new THREE.Color('#8d8458'),   // dry open ground: khaki, straw and olive, duller and darker than the sand it was (board item n5, outskirts round); only the irrigated greens below stay green
  rock: new THREE.Color('#c4b69e'), rockLo: new THREE.Color('#a69880'), shoulder: new THREE.Color('#8b8676'), cut: new THREE.Color('#8a7458'), urban: new THREE.Color('#9c968a'), garden: new THREE.Color('#76854c'), forest: new THREE.Color('#44603a'), green: new THREE.Color('#7a7a4a'),
  beach: new THREE.Color('#e4dbc2'), shore: new THREE.Color('#9d978a'), dry: new THREE.Color('#b5a26a'),
  farm: new THREE.Color('#b19b5d'), orchard: new THREE.Color('#78854c'), olive: new THREE.Color('#939a66'), cemetery: new THREE.Color('#aaa68c'), rail: new THREE.Color('#8c877c'),
  dirt: new THREE.Color('#a8967a'), pitch: new THREE.Color('#6d9b4f'), pave: new THREE.Color('#d9d2c2'), yard: new THREE.Color('#c4c0b4'),
};
// OSM land cover (tools/tiles.py areas[].k) that tints the terrain: colour, strength and priority (first match wins, lower = stronger claim)
const COVER = {
  sand: [C.beach, 0.92, 0], pitch: [C.pitch, 0.9, 1], rock: [C.rock, 0.9, 2], forest: [C.forest, 0.85, 3], orchard: [C.orchard, 0.8, 4], olive: [C.olive, 0.8, 4],
  green: [C.green, 0.85, 5], scrub: [C.scrub, 0.85, 6], cemetery: [C.cemetery, 0.7, 7], farm: [C.farm, 0.8, 8], dirt: [C.dirt, 0.85, 9],
  rail: [C.rail, 0.8, 10], grass: [C.dry, 0.8, 11],
};
const _c = new THREE.Color(), _r = new THREE.Color(), HAZE = new THREE.Color('#7297b4');
const PAL = Float64Array.from(PALETTE.flatMap(k => [C[k].r, C[k].g, C[k].b]));   // the terrain palette as numbers, for the pool's terrain task (src/city/terrain-task.js)
const u32eq = (a, b) => { if (a.length !== b.length) return false; const A = new Uint32Array(a.buffer, a.byteOffset, a.length), B = new Uint32Array(b.buffer, b.byteOffset, b.length); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return false; return true; };
const TERRCHECK = /[?&]terrcheck(&|$)/.test(location.search);
const memoised = f => { const M = new Map(); return (x, z) => { const k = x + ',' + z; let y = M.get(k); if (y === undefined) { y = f(x, z); M.set(k, y); } return y; }; };   // ?terrcheck: every tile's vertices are made both ways and compared (window.__terrCheck)
// h: ground height (m), slope: |gradient|, noise 0..1 (low frequency), n2 0..1 (a second, finer pattern), road 0..1 (how close to a carriageway the ground is, roadField below: the bench a road is cut into
// is a cut or a fill of earth and scrub, not limestone, wherever it is steep)
function terrainColor(out, h, slope, noise, n2 = 0.5, road = 0) {
  if (h < 1.6) { out.copy(C.shore).lerp(C.sand, 0.25 * noise); return out; } // rocky or built-up shore; beaches are OSM sand polygons
  const hill = smooth(55, 130, h), steep = smooth(0.14, 0.4, slope);
  // lowland: dry grass, straw and ochre patches; hills: khaki scrub with dry tan clearings (nothing here is lawn green: that is the OSM and Comune green set)
  out.copy(C.plain).lerp(C.grove, noise * 0.5).lerp(C.dry, n2 * 0.4);
  _r.copy(C.scrub).lerp(C.dry, n2 * 0.4).lerp(C.grove, noise * 0.2);
  out.lerp(_r, Math.max(hill, steep * 0.8));
  // limestone: grey-ochre, paler on the high ledges, with faint strata bands
  const rock = smooth(0.38, 0.85, slope) * (1 - 0.9 * road);
  if (rock > 0) {
    _r.copy(C.rockLo).lerp(C.rock, Math.min(1, 0.35 + noise * 0.5 + smooth(120, 420, h) * 0.3)).multiplyScalar(0.94 + 0.06 * Math.sin(h * 0.9));
    out.lerp(_r, rock);
  }
  return road > 0 ? cutBank(out, road, steep, noise) : out;
}
function cutBank(out, road, steep, noise) { _r.copy(C.cut).lerp(C.scrub, 0.2 + noise * 0.5); return out.lerp(_r, road * steep * 0.85); }   // the bank of a cut or a fill beside a carriageway: earth and scrub
// The ground away from the old city, graded: the orthophotos' summer colours (dirt, farmland, dry grass, bare scrub, boosted by the tile's own tint) read as pale ochre sand beside every outskirts road,
// where Mapillary shows scrub, dry grass and a hard shoulder, darker and greener (k 0 in the old city, half in the built-up tiles, 1 well out in the open; beaches, pitches, paved plazas, the villa quarters of Mondello and the shore are left alone)
function outskirtsGrade(c, k) { if (k > 0) { const l = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; c.multiplyScalar(1 - 0.4 * k); c.r += (l * 0.86 - c.r) * 0.4 * k; c.g += (l * 1.04 - c.g) * 0.4 * k; c.b += (l * 0.76 - c.b) * 0.4 * k; } return c; }

// Terrain detail texture, triplanar on steep faces: the world-space (x, z) UVs smear along the fall line on cliffs (Monte Pellegrino), so
// once the slope passes ~45 degrees the detail is also projected on the x/y and z/y planes and blended in by the normal.
function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: GROUND_TEX.terrain, vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const k = (1 / GROUND_TEX.terrain.metres).toFixed(6);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.paveMap = { value: GROUND_TEX.balate }; if (DETAIL_ON) sh.uniforms.uDetail = { value: detailTexture() }; sh.uniforms.yardMap = { value: GROUND_TEX.yard }; sh.uniforms.rkNoise = { value: ROCK_NOISE };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos; varying vec3 vTpNrm; attribute float aPave; varying float vPave; attribute float aYard; varying float vYard; attribute float aRoad; varying float vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTpPos = position; vTpNrm = normal; vPave = aPave; vYard = aYard; vRoad = aRoad;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat hzFog = 1.0, hzRk = 1.0, dtL = 0.8; varying vec3 vTpPos; varying vec3 vTpNrm; varying float vPave, vYard, vRoad; uniform sampler2D paveMap, yardMap, rkNoise;' + (DETAIL_ON ? ' uniform highp sampler2DArray uDetail;' : '') + TILING_GLSL).replace('#include <fog_fragment>', FOG_HZ)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        { // the detail texture repeats every 48 m, which reads as a regular grid on a hillside: a second sample, rotated and at roughly 8 m for close detail, multiplies it (the two periods never meet),
          // and two octaves of value noise (260 m and 90 m) vary the brightness of the ground like patches of drier and denser scrub
          vec2 uvB = vec2( 0.8387 * vMapUv.x - 0.5446 * vMapUv.y, 0.5446 * vMapUv.x + 0.8387 * vMapUv.y ) * 5.83 + vec2( 0.37, 0.61 );
          sampledDiffuseColor.rgb *= mix( vec3( 1.0 ), texture2D( map, uvB ).rgb * 1.2, 0.75 );
          sampledDiffuseColor.rgb *= ( 0.9 + 0.28 * tvn( vTpPos.xz / 260.0 ) ) * ( 0.95 + 0.12 * tvn( vTpPos.xz / 90.0 + 7.3 ) );
        }
        { float ny = abs( normalize( vTpNrm ).y ), side = 1.0 - smoothstep( 0.55, 0.85, ny );
          if ( side > 0.002 ) {
            vec3 an = abs( normalize( vTpNrm ) );
            vec4 tx = texture2D( map, vec2( vTpPos.z, vTpPos.y ) * ${k} ), tz = texture2D( map, vec2( vTpPos.x, vTpPos.y ) * ${k} );
            sampledDiffuseColor = mix( sampledDiffuseColor, mix( tz, tx, an.x / ( an.x + an.z + 1e-4 ) ), side );
          }
          // built-up ground the tile data has no paving polygon for (squares, courtyards, yards between blocks): worn limestone slabs, the same texture as the street paving layer
          if ( vPave > 0.01 ) sampledDiffuseColor = mix( sampledDiffuseColor, vec4( texture2D( paveMap, vTpPos.xz * ${(1 / GROUND_TEX.balate.metres).toFixed(6)} ).rgb * 1.25, 1.0 ), vPave * ( 1.0 - side ) );
          // the same kind of ground outside the historic centre (histW, src/roads/streets.js): forecourts, lots and yards between the blocks are rough asphalt, dirt and weeds, not slabs; two samples at unrelated scales so the 12 m repeat does not show
          if ( vYard > 0.01 ) {
            vec2 yP = vTpPos.xz; vec3 y1 = texture2D( yardMap, yP * ${(1 / GROUND_TEX.yard.metres).toFixed(6)} ).rgb, y2 = texture2D( yardMap, vec2( 0.8387 * yP.x - 0.5446 * yP.y, 0.5446 * yP.x + 0.8387 * yP.y ) * 0.0331 + vec2( 0.4, 0.2 ) ).rgb;
            vec3 yC = y1 * mix( vec3( 1.0 ), y2 * 1.25, 0.6 ) * 2.3;
            ${DETAIL_ON ? `{ // the open lots are not asphalt: dry earth, straw and weeds (the earth picture of src/render/detail-tex.js, a colour and not a multiplier), read at two scales so its 6.4 m
              // repeat does not show, greener in some places and barer in others; the cracked asphalt of the yard texture is left in patches, as where something once stood
              vec3 e1 = texture( uDetail, vec3( yP / 6.4, ${DL.earth}.0 ) ).rgb, e2 = texture( uDetail, vec3( vec2( 0.8387 * yP.x - 0.5446 * yP.y, 0.5446 * yP.x + 0.8387 * yP.y ) / 27.0 + vec2( 0.3, 0.7 ), ${DL.earth}.0 ) ).rgb;
              float eG = tvn( yP / 38.0 + 3.1 ), eA = tvn( yP / 55.0 + 11.7 ) * 0.7 + tvn( yP / 17.0 + 2.9 ) * 0.3;
              vec3 eC = pow( e1, vec3( 2.2 ) ) * ( 0.7 + 0.6 * dot( e2, vec3( 0.3333 ) ) ) * vec3( 1.48, 1.38, 1.27 );   // brown soil under dry grass, as on the aerial photo, not beach sand
              // dry scrub over the dust in large ragged patches: dull olive and straw, darker, mottled by the picture itself (no blades drawn: from a car it is a colour)
              float eS = smoothstep( 0.38, 0.56, eG * 0.75 + tvn( yP / 6.0 + 9.2 ) * 0.25 + ( dot( e1, vec3( 0.3333 ) ) - 0.5 ) * 0.5 );
              eC = mix( eC, eC * mix( vec3( 0.62, 0.64, 0.42 ), vec3( 0.50, 0.60, 0.36 ), tvn( yP / 21.0 + 4.4 ) ), eS * 0.85 );
              yC = mix( eC, yC, smoothstep( 0.60, 0.68, eA ) );
            }` : ''}
            // the forecourt of a row of buildings (vYard over 1, src/city/terrain-task.js) is worn tarmac in every street photo of the outskirts (Brancaccio, Borgo Nuovo, Sperone), never bare earth
            // (its own grey, whatever the soil round it: only the lightness of the yard picture is kept; the edge is drawn in half the width of a terrain cell and frayed by the picture, not faded over 5 m)
            float yL = dot( y1, vec3( 0.3333 ) ) * mix( 1.0, dot( y2, vec3( 0.3333 ) ) * 1.25, 0.6 );
            yC = mix( yC, vec3( 1.06, 1.09, 1.14 ) * yL * 1.28, smoothstep( 0.3, 0.62, vYard - 1.0 + ( yL - 0.3 ) * 0.5 ) );
            sampledDiffuseColor = mix( sampledDiffuseColor, vec4( yC, 1.0 ), min( vYard, 1.0 ) * ( 1.0 - side ) );
          }
          { // round the stadium the ground is its apron: grey asphalt and parking all round the bowl, as in every aerial photo, not the dark soil of the orthophoto tint
            float ap = 1.0 - smoothstep( ${(STADIUM_APRON - 14).toFixed(1)}, ${STADIUM_APRON.toFixed(1)}, distance( vTpPos.xz, vec2( ${pitchCentre.x.toFixed(1)}, ${pitchCentre.z.toFixed(1)} ) ) );
            if ( ap > 0.01 ) { vec2 aP = vTpPos.xz;   // plain worn tarmac: a grey with slow blotches and a fine grain (the yard picture tiled visibly over so wide a field)
              vec3 aC = vec3( 0.56, 0.57, 0.59 ) * ( 0.8 + 0.4 * tvn( aP / 23.0 + 5.3 ) ) * ( 0.9 + 0.2 * tvn( aP / 2.1 + 1.7 ) ) * ( 0.94 + 0.12 * tvn( aP * 2.3 ) );
              sampledDiffuseColor = mix( sampledDiffuseColor, vec4( aC, 1.0 ), ap * ( 1.0 - side ) ); }
          }
        }
        dtL = dot( sampledDiffuseColor.rgb, vec3( 0.3333 ) );
        diffuseColor *= sampledDiffuseColor;
      #endif`)
      .replace('#include <normal_fragment_begin>', NORMAL_NOFLIP() + FACET_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>' + ROCK_GLSL.replaceAll('HPOS', 'vTpPos').replaceAll('HDT', 'dtL').replaceAll('HNXZ', 'vTpNrm.xz').replaceAll('HNY', 'abs( normalize( vTpNrm ).y )').replaceAll('HROAD', 'vRoad') + HAZE_GLSL.replaceAll('HZPOS', 'vTpPos'))   // after the vertex colours, so the haze is not tinted by them
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${TERRAIN_FILL.toFixed(2)} * ( 1.0 - smoothstep( 0.25, 0.85, abs( normalize( vTpNrm ).y ) ) );`);   // t6: the same sky fill as the far terrain, so a shaded cliff is not a black wedge
  };
  m.customProgramCacheKey = () => 'terrain-triplanar-fill-haze-nf-tile-pave-yard-hz-rk2-road' + (DETAIL_ON ? '-earth' : '') + '-apron4-fc';
  return m;
}

// ---------- low-detail facade: one plain tile, two bays by two floors ----------
let lowMats = null;
// The 100 m far terrain: smooth normals from the grid, so the steep faces of Monte Pellegrino that look away from the sun are lit by the sky alone and read as black wedges between the
// bright full-detail blocks (board item t6). A fill proportional to steepness (FAR_FILL times the surface colour on a vertical face of the far mesh, TERRAIN_FILL on the textured tile terrain, nothing on level ground) keeps the shade readable.
const FAR_FILL = 0.5, TERRAIN_FILL = 0.4;
// The tile skirts (a 30 m drop along every tile border, against cracks) are double-sided like the rest of the terrain, and three.js flips the normal of a back face, so a skirt seen
// from its back lit as a face pointing down and drew a dark line along the tile border. The terrain and far shaders light every face with its own vertex normal.
const TILING_GLSL = `
float tvh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float tvn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( tvh( i ), tvh( i + vec2( 1.0, 0.0 ) ), f.x ), mix( tvh( i + vec2( 0.0, 1.0 ) ), tvh( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;
const NORMAL_NOFLIP = () => THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
// Distant mountains read hazed blue #7297b4 (style guide section 6, board item n9): more with height and, now, with the real distance from the camera, in the shader of every
// terrain material (full detail, low detail ring and the far mesh), so a hill that is half in one and half in another has no seam and nothing is tinted up close.
// The vertex colours carry no haze any more. `pos` is a world position (the terrain meshes sit at the origin), the scene fog does the rest.
const HAZE_GLSL = `
float hzD = distance( cameraPosition, HZPOS ), hzY = HZPOS.y;
float hz = min( 0.78, ( 0.1 + 0.3 * smoothstep( 30.0, 260.0, hzY ) ) * smoothstep( 300.0, 2500.0, hzD ) + 0.34 * smoothstep( 2000.0, 8500.0, hzD ) * smoothstep( 10.0, 120.0, hzY ) ) * smoothstep( 1.0, 4.0, hzY ) * hzRk;
float hzK = smoothstep( 150.0, 400.0, hzY ) * smoothstep( 2500.0, 4500.0, hzD ) * ( 1.0 - smoothstep( 6000.0, 9500.0, hzD ) );   // tall ground far away (Monte Pellegrino from the seafront): the sun overexposed its pale limestone and the fog whitened it into the sky, so it drops to a darker silhouette with less fog on it
hzFog = 1.0 - 0.6 * hzK;
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${HAZE.r.toFixed(5)}, ${HAZE.g.toFixed(5)}, ${HAZE.b.toFixed(5)} ), hz ) * ( 1.0 - 0.66 * hzK );`;
const FOG_HZ = THREE.ShaderChunk.fog_fragment.replace('vFogDepth * vFogDepth', 'vFogDepth * vFogDepth * hzFog * hzFog');   // the stock fog with its depth scaled by hzFog (set in HAZE_GLSL, 1 everywhere else)
function farMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rkNoise = { value: ROCK_NOISE };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFarNy; varying vec2 vFarH; varying vec3 vFarPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarNy = normal.y; vFarH = normal.xz; vFarPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat hzFog = 1.0, hzRk = 1.0; varying float vFarNy; varying vec2 vFarH; varying vec3 vFarPos; uniform sampler2D rkNoise;').replace('#include <fog_fragment>', FOG_HZ)
      .replace('#include <normal_fragment_begin>', NORMAL_NOFLIP() + FACET_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>' + ROCK_GLSL.replaceAll('HPOS', 'vFarPos').replaceAll('HDT', '0.8').replaceAll('HNXZ', 'vFarH').replaceAll('HNY', 'vFarNy').replaceAll('HROAD', '0.0') + HAZE_GLSL.replaceAll('HZPOS', 'vFarPos'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${FAR_FILL.toFixed(2)} * ( 1.0 - smoothstep( 0.25, 0.85, vFarNy ) );`);
  };
  m.customProgramCacheKey = () => 'far-fill-haze-nf-hz-rk2-road';
  return m;
}
function getLowMats() {
  if (lowMats) return lowMats;
  const tex = canvasTex(128, (g, S) => {
    g.fillStyle = '#efeadc'; g.fillRect(0, 0, S, S);
    for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) {
      const x = b * S / 2 + S * 0.11, y = f * S / 2 + S * 0.1, w = S * 0.28, h = S * 0.3;
      g.fillStyle = '#d9d3c4'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
      g.fillStyle = '#4b5560'; g.fillRect(x, y, w, h);
    }
    g.fillStyle = '#cfc9ba'; g.fillRect(0, S / 2 - 3, S, 3); g.fillRect(0, S - 3, S, 3);
  }, 7);
  tex.anisotropy = 2;
  lowMats = {
    wall: new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    terrain: terrainMaterial(),
    far: farMaterial(), // the coarse far grid has no uvs
  };
  return lowMats;
}
const CLADDING = new THREE.Color('#dbdee0');
const PLASTER = ['#dccfb2', '#d2c2a2', '#c9b79c', '#d0b49c', '#c4a288', '#e0d5bd', '#c4ac88', '#d6c6a4', '#cfc3ab', '#d9c9a8'].map(c => new THREE.Color(c));
const _lr = new THREE.Color();
const ROOFS = ['#b4aa9c', '#a69d90', '#bdb4a4', '#9d958a'].map(c => new THREE.Color(c)), TERRACOTTA = new THREE.Color('#a8654c'), COPPI_FAR = COPPI_HEX.map(c => new THREE.Color(c)), CORE_FAR = new Set(['corso', 'roma', 'old', 'kalsa', 'alberg']);   // (not 'centro': with no street name it is the fallback of half the city)

export function createWorld({ scene, camera, renderer, ctx, walls2d, streets, roadVerts, DRIVABLE }) {
  const root = new THREE.Group(); root.name = 'world'; scene.add(root);
  const tiles = new Map(), cache = new Map(); // tiles: nk -> Tile; cache: parsed JSON of tiles that are not resident (LRU by insertion)
  const wallGrid = new SegGrid(16), nameGrid = new SegGrid(30);
  walls2d.ext = wallGrid; streets.ext = nameGrid;
  initStructs({ wallGrid, ground: (x, z) => tileGround(x, z), exact: (x, z) => { const t = tiles.get(nk(Math.floor(x / T), Math.floor(z / T))); return t && !t.dead && t.nearS ? tileGround(x, z) : undefined; }, hasTile: (x, z) => !M || !!M.tiles[Math.floor(x / T) + '_' + Math.floor(z / T)] }); initQuays({ wallGrid }); setStructRoot(root); initFences({ wall: wallGrid, scene: root });
  let M = null, farM = () => 0, world = null, landPoly = null, farCity = null, farTask = null, wantedOnce = false, visPending = 1, farMissing = 0;
  // Before Three uploads attributes and before the lean pass picks tile
  // runs. Mirrors and the main view can have different eye positions.
  const beforeView = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, sc, cam, ...rest) {
    beforeView.call(this, renderer, sc, cam, ...rest);
    farCity?.prepare(cam, !world?.wholeFarCity);
  };
  let tasks = [], pending = [], inflight = 0;
  // City landmarks (src/landmarks/landmarks-city.js, written by the landmarks work): CITY_LANDMARKS = [{ name, x, z, radius, skipIds, build(ctx) -> Object3D }].
  // Instantiated with the full-detail tile that contains (x, z), their skipIds left out of that tile's generic buildings, disposed with the tile.
  // per-tile hooks for the modules that live on full-detail tiles (traffic, pedestrians, props, road wear, minimap):
  // fn('full', t) once a tile is at full detail (t.i, t.j, t.k, t.data), fn('drop', t) just before it leaves full detail
  const tileFns = new Set(), fullSet = new Set();
  // a tile hook may return a generator (src/signage/engine.js): the streamer steps it as a task of its own, a slice a frame, behind the tile's own work
  const runHook = (f, kind, t) => { try { const r = f(kind, t); if (r && typeof r.next === 'function') tasks.push({ t: { pd: t.pd || 0 }, gen: r, wait: null, name: 'hook:' + kind + ':' + t.id }); } catch (e) { console.error('[world] tile hook', e); } };
  const emit = (kind, t) => { if (kind === 'full') { if (fullSet.has(t)) return; fullSet.add(t); } else if (!fullSet.delete(t)) return; for (const f of tileFns) runHook(f, kind, t); };
  let CITY = [], roofSites = [];
  import('../landmarks/landmarks-city.js').then(m => { CITY = m.CITY_LANDMARKS || []; roofSites = CITY.filter(l => l.landingSurfaces); PAVEZ = CITY.flatMap(l => (l.pave || []).map(pts => { const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]); return { pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; })); }).catch(e => console.warn('city landmarks', e));
  let PAVEZ = [];   // ground polygons the landmarks ask to have paved (their `pave` lists)
  const cityIn = t => CITY.filter(l => Math.floor(l.x / T) === t.i && Math.floor(l.z / T) === t.j);
  let focus = { x: 0, z: 0 }, vel = { x: 0, z: 0 }, lastWanted = { x: 1e9, z: 1e9 }, wantedTimer = 0, forced = null;
  const stat = { frames: 0, work: 0, workMax: 0, workSum: 0, hitches: 0, fetched: 0, bytes: 0, built: 0, errors: 0, parseMax: 0 };

  // ---------- manifest and far terrain ----------
  const FAR_TILES = 16;
  const far = { chunks: new Map(), hidden: new Set(), dirty: new Set() };
  let hills = null;
  const url = p => new URL(CFG.base + p, document.baseURI).href;

  // the walls' places baked per tile (src/walls/wall-place.js, tools/bake/walls.mjs) come in with the manifest, so no tile places its walls before they are here
  Promise.all([take(url('manifest.json')).then(r => r.json()),
    take(new URL('assets/world/walls.json', document.baseURI).href).then(r => r.ok ? r.json() : null).catch(() => null)]).then(([m, wb]) => {
    M = m; setWallBake(wb, () => M);
    farM = gridSampler(M.far);
    hooks.bounds = [M.bbox[0], M.bbox[1], M.bbox[2], M.bbox[3]];
    hooks.ground = (x, z) => { const y = tileGround(x, z); return y === undefined ? y : dumpGround(x, z, raveGround(x, z, pitchGround(x, z, carveQuay(x, z, carve(x, z, y))))); }; // + the river trenches and tunnel cuttings (src/roads/bridges.js), then the platform of the stadium's playing area (src/stadium/stadium-ground.js) and the dance floor of the rave (src/events/rave-ground.js), then the pad and the pit of the landfill (src/events/discarica-ground.js)
    hooks.level = levelY; hooks.fall = carTick; hooks.cutPieces = cutPieces; hooks.inCut = inCut; hooks.inLane = inLane;   // (the street layers and the fences split along / are cut short at the walls of a tunnel's cutting, src/roads/streets.js, src/walls/fences.js)
    initTrams({ raised: (x, z) => raised(x, z), scene: root });   // after hooks.fall: the trams wrap it
    { const pts = pairs(M.land); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      landPoly = { pts, x0, z0, x1, z1, islands: (M.islands || []).map(pairs) }; }
    buildFar();
    hills = createHills({ root, url: new URL('assets/world/hills.bin', document.baseURI).href, mat: getLowMats().far, farM, colour: hillColour, coverageChanged: markFar, free: m => freeAfterUpload(m, true) }); hills.load();
    farCity = createFarCity({ root, F: M.far, T, nk, url: new URL('assets/world/far.bin', document.baseURI).href, mat: getLowMats().roof, free: m => freeAfterUpload(m, true) });
    farCity.load().then(() => { wantedTimer = 99; }); // the budget needs the far triangle counts
    // warm the facade atlas in slices while the first tiles download
    const warm = warmBuildings(renderer); tasks.push({ t: { pd: -1 }, gen: warm, wait: null, name: 'atlas' });
    wantedTimer = 99;
    world.manifest = M;
  }).catch(e => console.error('[world] manifest failed', e));

  // ground: loaded tile near grid, else the manifest far grid; the centro keeps its baked grid until its tile is in
  let lastG = null;
  function tileGround(x, z, pin) {   // pin: a tile that answers for its own closed box whether or not its neighbour has streamed in (see groundFor)
    const i = Math.floor(x / T), j = Math.floor(z / T);
    let t = lastG;
    if (pin !== undefined && !pin.dead && x >= pin.i * T && x <= (pin.i + 1) * T && z >= pin.j * T && z <= (pin.j + 1) * T) t = pin;
    else if (t === null || t.i !== i || t.j !== j || t.dead) { t = tiles.get(nk(i, j)); if (t === undefined || t.dead) { t = null; } else lastG = t; }
    if (t !== null) {
      if (!t.nearS && !(t.data || t.lod)) return inNear(x, z) ? undefined : farM(x, z);
      const g = t.nearS ? t.nearS(x, z) : farM(x, z), sh = t.shape;
      if (sh === null) return g;
      // road-following terrain shaping (see computeShape): pull the ground towards the smoothed road bench inside the corridor
      const fx = (x - sh.x0) / sh.s, fz = (z - sh.z0) / sh.s;
      if (fx < 0 || fz < 0 || fx >= sh.nx - 1 || fz >= sh.nz - 1) return g;
      const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * sh.nx + i, n = sh.nx, W = sh.W, H = sh.WH;
      const w = (W[k] * (1 - tx) + W[k + 1] * tx) * (1 - tz) + (W[k + n] * (1 - tx) + W[k + n + 1] * tx) * tz;
      if (w <= 0) return g;
      const wh = (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) + (H[k + n] * (1 - tx) + H[k + n + 1] * tx) * tz;
      return g * (1 - w) + wh;
    }
    return inNear(x, z) ? undefined : farM(x, z);
  }
  // The ground as hooks.ground gives it, but a tile's own box answers from its own near grid: the bake makes neighbours agree on shared borders, so
  // the road a tile drapes along its edge is the same whether or not the neighbour has loaded (else it drapes on the coarse far grid, metres off).
  const groundFor = t => (x, z) => { const y = tileGround(x, z, t); return y === undefined ? groundY(x, z) : dumpGround(x, z, raveGround(x, z, pitchGround(x, z, carveQuay(x, z, carve(x, z, y))))); };

  // vertex colour of a fine hill node (src/city/hills.js): the same ground colours as the far grid, by height and slope
  function hillColour(col, k, x, y, z, dx, dz) {
    const noise = (Math.sin(x * 0.013 + z * 0.009) + Math.sin(x * 0.0037 - z * 0.013)) * 0.25 + 0.5, n2 = (Math.sin(x * 0.061 + z * 0.043) + Math.sin(x * 0.027 - z * 0.071 + 1.7)) * 0.25 + 0.5;
    terrainColor(_c, y, Math.hypot(dx, dz), noise, n2);
    col[k] = _c.r; col[k + 1] = _c.g; col[k + 2] = _c.b;
  }
  function buildFar() {
    const pack = !Q.has('terrainfloat');
    const F = M.far, h = Float32Array.from(F.h), s = F.s;
    const CELLS = FAR_TILES * T / s; // tile edges land on cell edges because the grid origin and step are multiples of 100 m
    const H = (i, j) => h[Math.min(F.nz - 1, Math.max(0, j)) * F.nx + Math.min(F.nx - 1, Math.max(0, i))];
    const cs = Math.floor(F.x0 / (CELLS * s)), ce = Math.floor((F.x0 + (F.nx - 1) * s) / (CELLS * s));
    const rs = Math.floor(F.z0 / (CELLS * s)), re = Math.floor((F.z0 + (F.nz - 1) * s) / (CELLS * s));
    const mat = getLowMats().far;
    for (let a = cs; a <= ce; a++) for (let b = rs; b <= re; b++) {
      const ci0 = Math.max(0, Math.round((a * CELLS * s - F.x0) / s)), ci1 = Math.min(F.nx - 1, Math.round(((a + 1) * CELLS * s - F.x0) / s));
      const cj0 = Math.max(0, Math.round((b * CELLS * s - F.z0) / s)), cj1 = Math.min(F.nz - 1, Math.round(((b + 1) * CELLS * s - F.z0) / s));
      const vx = ci1 - ci0 + 1, vz = cj1 - cj0 + 1; if (vx < 2 || vz < 2) continue;
      const pos = new Float32Array(vx * vz * 3), nor = new Float32Array(vx * vz * 3), col = new Float32Array(vx * vz * 3);
      for (let j = 0; j < vz; j++) for (let i = 0; i < vx; i++) {
        const gi = ci0 + i, gj = cj0 + j, k = (j * vx + i) * 3, y = H(gi, gj);
        pos[k] = F.x0 + gi * s; pos[k + 1] = y - 0.6; pos[k + 2] = F.z0 + gj * s;
        const dx = (H(gi + 1, gj) - H(gi - 1, gj)) / (2 * s), dz = (H(gi, gj + 1) - H(gi, gj - 1)) / (2 * s), l = Math.hypot(dx, 1, dz);
        nor[k] = -dx / l; nor[k + 1] = 1 / l; nor[k + 2] = -dz / l;
        const noise = (Math.sin(gi * 1.7 + gj * 0.9) + Math.sin(gi * 0.37 - gj * 1.3)) * 0.25 + 0.5;
        terrainColor(_c, y, Math.hypot(dx, dz), noise);
        col[k] = _c.r; col[k + 1] = _c.g; col[k + 2] = _c.b;
      }
      const idx = new Uint16Array((vx - 1) * (vz - 1) * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      // Preserve the smooth normals used for faceting and rock shading.
      // Quantising them produced isolated lighting jumps over Foro Italico.
      const color = pack ? compactUnit16(col, false) : col;
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(color, 3, color !== col));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(F.x0 + (ci0 + ci1) / 2 * s, 100, F.z0 + (cj0 + cj1) / 2 * s), Math.hypot(vx, vz) * s * 0.75 + 800);
      const mesh = new THREE.Mesh(geo, mat); mesh.name = 'far_' + a + '_' + b; mesh.receiveShadow = true;
      freeAfterUpload(mesh, true);
      root.add(mesh);
      const chunk = { mesh, idx, ci0, cj0, vx, blocks: groundBlocks(pos, vx, vz) };
      far.chunks.set(a * 1000 + b, chunk);
      far.dirty.add(chunk);
    }
    farUpdate();
  }
  // Each coarse chunk covers 8 x 8 tiles and contains four complete
  // hill chunks. Coalesce tile and hill changes before uploading the index.
  function markFar(i, j) {
    const c = far.chunks.get(Math.floor(i / FAR_TILES) * 1000 + Math.floor(j / FAR_TILES));
    if (c) far.dirty.add(c);
  }
  function farUpdate() {
    if (!M || !far.dirty.size) return;
    for (const c of far.dirty) indexGround(c, M.far, far.hidden, hills?.fine, nk);
    far.dirty.clear();
  }
  function farHole(t, on) {
    const k = nk(t.i, t.j);
    if (on === far.hidden.has(k)) return;
    on ? far.hidden.add(k) : far.hidden.delete(k);
    hills?.tileChanged(t.i, t.j);
    markFar(t.i, t.j);
  }

  // ---------- tiles ----------
  function getTile(i, j) {
    const k = nk(i, j); let t = tiles.get(k);
    if (!t) {
      t = { i, j, k, id: i + '_' + j, cx: (i + 0.5) * T, cz: (j + 0.5) * T, meta: M.tiles[i + '_' + j], want: 0, lod: 0, d: 1e9, data: null, nearS: null, parts: {}, tris: {}, task: null,
        nb: null, masked: false, fetchP: null, fetchRes: null, failed: false, hasFull: false, vis: false, pd: 1e9, top: -1, raised: null, hard: undefined, shape: null, shaped: false, tint: null, dead: false, urban: 0 };
      tiles.set(k, t);
    }
    return t;
  }
  // Before a part is built its triangles are guessed from the manifest's building count (calibrated on the centro tiles); once built, the real number is used.
  const estimate = (t, lod) => {
    const b = t.meta ? t.meta.b : 0;
    const have = (n, f) => t.tris[n] !== undefined ? t.tris[n] : f;   // (bldDet is counted when it is there, never guessed: the detail is only built close to the car)
    if (lod === 0) return farCity ? farCity.tris(t.k) : 0; // the baked boxes the tile shows while it has no buildings of its own
    const low = have('terrain', 1800) + have('streets', 2500 + b * 8) + have('bldLow', b * 45) + have('treeFar', 1500);
    return lod === 1 ? low : have('terrain', 5400) + have('streets', 2500 + b * 8) + have('streetsHi', 8000 + b * 40) + have('trees', 0) + have('bldFull', b * 230) + have('bldDet', 0);
  };
  const triCount = t => { let n = 0; for (const k in t.tris) n += t.tris[k]; return n; };

  function disposeObj(o) {
    if (o.breakables) {
      wallGrid.removeTile(o.uuid);
      for (const f of o.breakables) detachBreakable(f);
    }
    o.removeFromParent();
    o.traverse(c => { c.visible = false; if (c.geometry) c.geometry.dispose(); });   // (not visible: the static shadow job of src/render/engine-lean.js holds a list of meshes for a few frames, and drawing a disposed one uploads it again)
  }
  // The JavaScript copy of the geometry. Tile terrain, streets and buildings never change once built, and collisions, masks and the minimap read the tile data, not the meshes (the fences edit theirs, the camera reads the landmarks and bridges,
  // the instanced parts move: those keep their arrays). So a mesh's arrays go once it is on the GPU and the lean renderer has its boxes. Three.js would upload them again after a lost GL context: the tile is rebuilt then (contextRestored below).
  const FREE_PARTS = new Set(['streets', 'streetsHi', 'paint', 'tracks']);
  const onGPU = [];   // meshes whose arrays are all uploaded
  function freeAfterUpload(o, keepIndex) {   // keepIndex: the far meshes rewrite their index as tiles come and go
    if (Q.has('keepgeo')) return;   // ?keepgeo: tests that read the built geometry (tools/perf/tilehash.mjs)
    o.traverse(m => {
      if (!m.isMesh || m.isInstancedMesh) return;
      const g = m.geometry, all = Object.values(g.attributes); if (g.index && !keepIndex) all.push(g.index);
      m.userData.keepIndex = keepIndex;
      let left = all.length;
      const up = () => { if (--left === 0) onGPU.push(m); };
      for (const a of all) { if (a.isInterleavedBufferAttribute) return; a.onUpload(up); }
    });
  }
  // The walk on foot and the camera read a landmark's positions, normals and index; its texture coordinates and tints are only for the graphics chip, so their copy goes once they are uploaded.
  function slimLandmarks(o) {
    if (Q.has('keepgeo')) return;
    o.traverse(m => {
      if (!m.isMesh || !m.userData.lmMerged) return;
      for (const k of ['uv', 'color']) m.geometry.attributes[k]?.onUpload(function () { this.array = null; m.userData.slim = true; });   // (slim: the tile is built again after a lost context, contextRestored below)
    });
  }
  function freeStep() {
    for (let i = onGPU.length - 1; i >= 0; i--) {
      const m = onGPU[i], u = m.userData;
      const lean = hooks.occ && !m.matrixAutoUpdate && u.leanSub === undefined;   // src/render/engine-lean.js works out its boxes from the arrays of the frozen meshes (one it never takes as a leaf keeps them: after 20 s or so we stop asking)
      if (lean && (u.leanWait = (u.leanWait || 0) + 1) < 1200) continue;
      onGPU[i] = onGPU[onGPU.length - 1]; onGPU.pop();
      const g = m.geometry;
      if (lean) continue;
      if (!g.boundingBox || !g.boundingSphere) tileBounds(g);
      for (const k in g.attributes) if (!g.attributes[k].userData?.keep) g.attributes[k].array = null;   // (keep: the far boxes' fade values, written again when a tile fades)
      if (g.index && !u.keepIndex && !u.leanSorting) g.index.array = null;   // (leanSorting: its sorted index is still to be uploaded, src/render/engine-lean.js frees it then)
      // Only completely released world meshes qualify. Fade attributes
      // and other mutable buffers still need Three's per-frame updates.
      if (Object.values(g.attributes).every(a => a.array === null)) m._pdReleased = g;
      u.freed = true;
    }
  }
  // setPart from inside a tile job: the bounding spheres of the new meshes are worked out first, a slice at a time. Left to three they were computed
  // in the first frame that draws the tile, all at once (Box3.setFromBufferAttribute was a fifth of the worst frames while driving).
  function* place(t, name, obj, tris) {
    let sliced = false;
    if (obj) {
      // Detached parts can have thousands of children. Walk once in Three's
      // preorder, keeping even the collection of nodes inside the slice.
      const nodes = [], stack = [obj];
      while (stack.length) {
        const o = stack.pop(), g = o.geometry;
        nodes.push(o);
        for (let i = o.children.length - 1; i >= 0; i--) stack.push(o.children[i]);
        const bounds = o.isMesh && g && !g.boundingSphere && g.attributes.position?.array;
        if (bounds) tileBounds(g);
        o.updateMatrix();
        o.matrixAutoUpdate = false;
        if ((bounds || (nodes.length & 15) === 0) && sliceOver()) yield;
      }
      // Register before the detached upload so the release counter
      // includes the attributes already resident at scene attachment.
      if (name === 'bldLow') freeAfterUpload(obj);
      if (name === 'bldFull' && !world.hurry) {
        for (const node of nodes) {
          const map = node.material?.map;
          if (!map?.isCanvasTexture) continue;
          const sphere = node.geometry?.boundingSphere;
          if (node.visible && sphere && _fr.intersectsSphere(sphere)) prepareLandmarkView(map);
          flushCanvas(map);
          if (sliceOver()) yield;
        }
      }
      if (hooks.prep && hooks.prepOne) {
        const building = (name === 'bldLow' || name === 'bldFull') && !Q.has('nofade');
        for (const node of nodes) {
          hooks.prepOne(node);
          if (building || ((name === 'fences' || name === 'bldDet') && !Q.has('nofade'))) prepareBuildingFade(node, hooks.prepOne);
          if (sliceOver()) yield;
        }
        sliced = true;
        // Drawing a part whose programs are still being linked stops the frame until they are. Let it wait outside the scene instead: what it replaces stays up meanwhile.
        // Not under a loading screen, where main.js holds the drawing itself, and not for ever.
        for (const t0 = performance.now(); !world.hurry && hooks.programsReady && !hooks.programsReady() && performance.now() - t0 < 8000;) yield new Promise(r => setTimeout(r, 16));
      }
      if ((name === 'bldLow' || name === 'bldFull') && !tele && !world.hurry && hooks.occ?.stageBuilding)
        yield* hooks.occ.stageBuilding(t, obj, nodes, name === 'bldLow');
    }
    if (obj && name === 'terrain') {
      freeAfterUpload(obj);   // count uploads before staging any attributes
      if (t.parts.terrain && !tele && !world.hurry && hooks.occ?.stageTerrain && !Q.has('coldTerrain'))
        yield* hooks.occ.stageTerrain(t, obj);
    }
    if (obj && name === 'fences' && !tele && !world.hurry && hooks.occ?.stageFence)
      yield* hooks.occ.stageFence(t, obj);
    if (name === 'bldDet' && t.parts.bldDet) joinDetail(t, obj);   // (more cells of the detail that is there)
    else setPart(t, name, obj, tris, sliced);
  }
  function setPart(t, name, obj, tris, done) {
    const old = t.parts[name];
    if (old) disposeObj(old);
    if (obj && FREE_PARTS.has(name)) freeAfterUpload(obj);
    if (obj) {
      if (obj.breakables) {
        for (const f of obj.breakables) for (const s of f.edges)
          wallGrid.addSeg(obj.uuid, s, s[0],s[1],s[2],s[3]);
      }
      t.parts[name] = obj; t.tris[name] = tris !== undefined ? tris : (obj.userData.tris || 0);
      // nothing under the world root moves after it is placed (checked at the centro, the port, Mondello, the stadium: no matrix changed in 10 s of driving), so the matrices are
      // computed once here and the per-frame updateMatrixWorld walk skips them (it was 279 of 534 updates a frame at Quattro Canti)
      if (done) { /* place() did both, a slice at a time */ } else { obj.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; }); hooks.prep?.(obj); }   // the programs its materials need are linked now, not at the first draw (src/render/warm.js)
      root.add(obj);
    }
    else { delete t.parts[name]; delete t.tris[name]; }
    if (name.startsWith('lm:')) lmLod.replacePart(t, old, obj);
    if (name === 'terrain') farHole(t, !!obj);
    contextDirty = true;
  }

  // ---------- paving of built-up ground (board item 4) ----------
  // Where the tile data has no paving polygon, the terrain between blocks (a square, a courtyard, the yard of a housing estate) was drawn as the pale blotchy ground of the open country.
  // A 5 m field over the tile and 50 m beyond it (the neighbours' buildings count, so a tile border shows no seam) gives the distance to the nearest wall and how crowded the walls are
  // within 45 m; terrainMesh paves the ground that is both close to walls and in a built-up quarter, unless a land cover polygon (park, wood, sand, field) says otherwise.
  const PV_C = 5, PV_M = 50, PV_N = Math.round((T + 2 * PV_M) / PV_C) + 1;
  function* paveFieldIter(t, ds) {   // ds: the data of the tile and its eight neighbours (neighbourData), when the caller has fixed them
    const x0 = t.i * T - PV_M, z0 = t.j * T - PV_M, n = PV_N, seed = new Uint8Array(n * n), seedR = new Uint8Array(n * n), x1 = x0 + (n - 1) * PV_C, z1 = z0 + (n - 1) * PV_C;   // seedR: the edges of the raised and paving polygons
    let any = 0;
    const mark = (ax, az, bx, bz, seed) => {
      const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(len / (PV_C * 0.5)));
      for (let q = 0; q <= k; q++) {
        const x = ax + (bx - ax) * q / k, z = az + (bz - az) * q / k, i = Math.round((x - x0) / PV_C), j = Math.round((z - z0) / PV_C);
        if (i >= 0 && j >= 0 && i < n && j < n) { seed[j * n + i] = 1; any++; }
      }
    };
    const ring = (p, sd = seed) => {
      const m = p.length >> 1; if (m < 3) return;
      let lx = 1e9, hx = -1e9, lz = 1e9, hz = -1e9;
      for (let q = 0; q < m; q++) { const x = p[2 * q], z = p[2 * q + 1]; if (x < lx) lx = x; if (x > hx) hx = x; if (z < lz) lz = z; if (z > hz) hz = z; }
      if (hx < x0 || lx > x1 || hz < z0 || lz > z1) return;
      for (let q = 0; q < m; q++) { const r = (q + 1) % m; mark(p[2 * q], p[2 * q + 1], p[2 * r], p[2 * r + 1], sd); }
    };
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const o = di === 0 && dj === 0 ? t : tiles.get(nk(t.i + di, t.j + dj)), d = ds ? ds[(di + 1) * 3 + dj + 1] : (o && o.data) || cache.get(nk(t.i + di, t.j + dj));
      if (d && d.buildings) for (const b of d.buildings) { if (b.yb) continue; ring(b.p); if (b.holes) for (const h of b.holes) ring(h); if (sliceOver()) yield; }
      if (d && d.streets) for (const l of ['raised', 'paving']) for (const poly of d.streets[l] || []) { ring(poly[0], seedR); if (sliceOver()) yield; }
    }
    if (!any) return null;
    // distance to the nearest wall cell, and to the nearest edge of a pavement or square polygon (chamfer, metres)
    const D2 = PV_C * Math.SQRT2;
    const chamfer = function* (sd) {
      const dist = new Float32Array(n * n).fill(1e4);
      for (let q = 0; q < n * n; q++) if (sd[q]) dist[q] = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const q = j * n + i; let v = dist[q];
        if (i > 0) v = Math.min(v, dist[q - 1] + PV_C); if (j > 0) { v = Math.min(v, dist[q - n] + PV_C); if (i > 0) v = Math.min(v, dist[q - n - 1] + D2); if (i < n - 1) v = Math.min(v, dist[q - n + 1] + D2); }
        dist[q] = v;
        if (i === 0 && sliceOver()) yield;
      }
      for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
        const q = j * n + i; let v = dist[q];
        if (i < n - 1) v = Math.min(v, dist[q + 1] + PV_C); if (j < n - 1) { v = Math.min(v, dist[q + n] + PV_C); if (i < n - 1) v = Math.min(v, dist[q + n + 1] + D2); if (i > 0) v = Math.min(v, dist[q + n - 1] + D2); }
        dist[q] = v;
        if (i === 0 && sliceOver()) yield;
      }
      return dist;
    };
    const dist = yield* chamfer(seed), dr = yield* chamfer(seedR);
    // crowding: share of the cells within 45 m that hold a wall (summed-area table)
    const S = new Int32Array((n + 1) * (n + 1)), dens = new Float32Array(n * n), R = 9;
    for (let j = 0; j < n; j++) { let row = 0; for (let i = 0; i < n; i++) { row += seed[j * n + i]; S[(j + 1) * (n + 1) + i + 1] = S[j * (n + 1) + i + 1] + row; } }
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - R), b = Math.min(n, i + R + 1), c = Math.max(0, j - R), e = Math.min(n, j + R + 1);
      dens[j * n + i] = (S[e * (n + 1) + b] - S[c * (n + 1) + b] - S[e * (n + 1) + a] + S[c * (n + 1) + a]) / ((b - a) * (e - c));
    } if (sliceOver()) yield; }
    return { x0, z0, n, dist, dens, dr };
  }
  const paveAt = (f, a, x, z) => {   // bilinear sample of one of the field arrays
    const fx = Math.min(f.n - 1.001, Math.max(0, (x - f.x0) / PV_C)), fz = Math.min(f.n - 1.001, Math.max(0, (z - f.z0) / PV_C)), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, q = j * f.n + i;
    return (a[q] * (1 - tx) + a[q + 1] * tx) * (1 - tz) + (a[q + f.n] * (1 - tx) + a[q + f.n + 1] * tx) * tz;
  };

  // ---------- the ground beside a carriageway ----------
  // A 5 m field over the tile and 30 m beyond it: the distance (m) to the nearest drivable road centre line (bridges and tunnels do not count; the neighbours' roads do, so a tile border shows no seam).
  // terrainMesh paints the bank of a road bench as earth and scrub instead of limestone, and the first metres of flat ground beside the asphalt as a worn shoulder (photos of the outskirts: scrub,
  // dry grass and a hard shoulder up to the kerb, where the terrain was pale ochre limestone all the way).
  const RF_M = 30, RF_N = Math.round((T + 2 * RF_M) / PV_C) + 1;
  function* roadFieldIter(t, ds) {
    const x0 = t.i * T - RF_M, z0 = t.j * T - RF_M, n = RF_N, x1 = x0 + (n - 1) * PV_C, z1 = z0 + (n - 1) * PV_C, dist = new Float32Array(n * n).fill(1e4);
    let any = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const o = di === 0 && dj === 0 ? t : tiles.get(nk(t.i + di, t.j + dj)), d = ds ? ds[(di + 1) * 3 + dj + 1] : (o && o.data) || cache.get(nk(t.i + di, t.j + dj));
      if (!d || !d.roads) continue;
      for (const r of d.roads) {
        if (r.tn || r.br || !DRIVABLE.has(r.k) || r.k === 'service' || !r.p) continue;
        const p = r.p;
        for (let q = 0; q + 3 < p.length; q += 2) {
          const ax = p[q], az = p[q + 1], bx = p[q + 2], bz = p[q + 3];
          if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) continue;
          const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (PV_C * 0.5)));
          for (let u = 0; u <= k; u++) { const i = Math.round((ax + (bx - ax) * u / k - x0) / PV_C), j = Math.round((az + (bz - az) * u / k - z0) / PV_C); if (i >= 0 && j >= 0 && i < n && j < n) { dist[j * n + i] = 0; any++; } }
        }
        if (sliceOver()) yield;
      }
    }
    if (!any) return null;
    const D2 = PV_C * Math.SQRT2;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {   // chamfer, as paveField
      const q = j * n + i; let v = dist[q];
      if (i > 0) v = Math.min(v, dist[q - 1] + PV_C); if (j > 0) { v = Math.min(v, dist[q - n] + PV_C); if (i > 0) v = Math.min(v, dist[q - n - 1] + D2); if (i < n - 1) v = Math.min(v, dist[q - n + 1] + D2); }
      dist[q] = v;
      if (i === 0 && sliceOver()) yield;
    }
    for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
      const q = j * n + i; let v = dist[q];
      if (i < n - 1) v = Math.min(v, dist[q + 1] + PV_C); if (j < n - 1) { v = Math.min(v, dist[q + n] + PV_C); if (i < n - 1) v = Math.min(v, dist[q + n + 1] + D2); if (i > 0) v = Math.min(v, dist[q + n - 1] + D2); }
      dist[q] = v;
      if (i === 0 && sliceOver()) yield;
    }
    return { x0, z0, n, dist };
  }
  const roadAt = (f, x, z) => {   // metres to the nearest road centre line (bilinear)
    if (!f) return 1e4;
    const fx = Math.min(f.n - 1.001, Math.max(0, (x - f.x0) / PV_C)), fz = Math.min(f.n - 1.001, Math.max(0, (z - f.z0) / PV_C)), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, q = j * f.n + i, a = f.dist;
    return (a[q] * (1 - tx) + a[q + 1] * tx) * (1 - tz) + (a[q + f.n] * (1 - tx) + a[q + f.n + 1] * tx) * tz;
  };

  // how crowded with walls the ground is within 45 m (0 to 1), asked for by the street layers that may turn a wide pavement into a yard (src/roads/streets.js); the field is the one terrainMesh has just made for this stage
  const densOf = t => { const f = t.pvf; return (x, z) => f ? paveAt(f, f.dens, x, z) : 0; };

  // ---------- terrain mesh of a tile ----------
  function* terrainMesh(t, stride) {
    // cells follow the near grid (5 m where the bake carved a road bench into it, else 10 m), twice as coarse at low detail
    const tc = tileCarved(t.k), cell = tileQuays(t.k) ? Math.min(t.nearStep || 5, tc === 2 ? 2.5 : 5) : tc === 2 ? 2.5 : t.nearStep || (t.shape || tc ? 5 : 25), step = cell * stride, n = Math.round(T / step) + 1;   // (a river trench or tunnel cutting needs fine cells)
    const x0 = t.i * T, z0 = t.j * T;
    // Reject remote paving polygons once per tile, before serialising
    // their vertices to the worker or walking the fallback height grid.
    const touches = a => a.x1 >= x0 && a.x0 <= x0 + T && a.z1 >= z0 && a.z0 <= z0 + T;
    // a tunnel's open cutting (src/roads/bridges.js) is walled: at full detail the terrain is cut away along its walls and stands as it is up to them (its ground
    // without the cutting), the floor being the tunnel's own mesh; on a coarser grid the step is left to the cells
    const clip = stride === 1 && cutTouches(x0, z0, x0 + T, z0 + T);
    const g0 = clip ? (x, z) => { const y = tileGround(x, z); return y === undefined ? groundY(x, z) : dumpGround(x, z, raveGround(x, z, pitchGround(x, z, carveQuay(x, z, carve(x, z, y, true))))); } : groundY;
    const g = TERRCHECK ? memoised(g0) : g0;   // ?terrcheck: one answer for one place
    let pvf = null, rdf = null;   // the paving and road fields: made by the pool's task with the vertices, else here (below)
    const nb = n * n, total = nb + 4 * n;   // the grid, then the skirt (below): one set of arrays, sized for both
    const localPaving = PAVEZ.filter(touches);
    const tint = t.tint, urban = t.urban, UVS = 1 / GROUND_TEX.terrain.metres;
    const gtT = tintFn(t, 't');   // the orthophoto's ground colours, relative
    // Low detail cells cannot follow a road bench: on a steep hillside a coarse cell would cover the road for hundreds of metres (the
    // owner saw hidden roads under Monte Pellegrino). On benched tiles each low detail vertex drops to the lowest ground within 5 m,
    // so the terrain never rises above a road beside it; the notch this leaves is far below what is visible at that distance.
    const lowEnv = t.benched && stride > 1;
    // The ground is asked for the vertex and a step to each side of it: those are the grid's own points, so the grid (and one ring round it) is sampled once, a fifth of the calls. Exact only when the
    // steps add up without rounding (x0 and z0 are multiples of 500, so any step that is a multiple of 0.5 does): otherwise each point asks as before.
    const NL = n + 2; let lat = step * 2 === Math.round(step * 2) ? new Float64Array(NL * NL) : null;
    const fillLat = function* () { for (let j = 0; j < NL; j++) { for (let i = 0; i < NL; i++) lat[j * NL + i] = g(x0 + (i - 1) * step, z0 + (j - 1) * step); if (sliceOver()) yield; } };
    if (lat) yield* fillLat();
    // The vertices' number work (slope, normals, colours, weights) goes to the pool when there is one (src/city/terrain-task.js): the lattice of ground heights, the fields and the land cover are sent, the arrays come back.
    let pooled = lat !== null && workPool.usesWorkers(), pooledRes = null;
    const held = t.nb ? t.nb.map((d, q) => q === 4 ? t.data : d) : null, nbData = held || (pooled || TERRCHECK ? neighbourData(t) : null);   // the full detail's own (neighbourGround), else fixed now, for the task and (?terrcheck) for the fields made here
    if (pooled) {
      let lowY = null;
      if (lowEnv) { lowY = new Float64Array(nb); for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const x = x0 + i * step, z = z0 + j * step; let y = lat[(j + 1) * NL + i + 1]; for (let q = 0; q < 8; q++) { const a = q * 0.7853982, m = g(x + Math.cos(a) * 5, z + Math.sin(a) * 5); if (m < y) y = m; } lowY[j * n + i] = y; } if (sliceOver()) yield; } }
      const fld = yield* fieldsPayload(t, nbData);
      let res = null;
      const latSent = TERRCHECK ? lat.slice() : lat;
      yield workPool.run('terrain', { n, clip, densityOnly: !TERRCHECK, pack: !TERRCHECK && !Q.has('terrainfloat'), parts: !TERRCHECK && hooks.occ?.terrainParts, step, x0, z0, urban, uvs: UVS, lat: latSent, lowY, fld, tint: t.tint ? tintFlat(t) : null, pavez: localPaving.map(pavezFlat), gt: (t.gt && t.gt.t) || null, yg: t.yards || null, gtSt: GT_STEP.t, gr: GR, hist: [HIST_R0, HIST_R1], pal: PAL }, TERRCHECK ? [] : [lat.buffer]).then(r => { res = r; }, () => {});   // (a task that failed leaves res empty: the terrain is then made here, below) waited on as a promise: the scheduler goes on to the other tiles meanwhile (see paintAtlasInPool, src/buildings/buildings.js)
      if (!res && !lat.length) { lat = new Float64Array(NL * NL); yield* fillLat(); }   // the task failed with the lattice already handed over to it (its buffer went with the message and is empty here): made again for the loop below, which read heights that were not numbers
      pooledRes = res; pooled = !!res;
      if (res) { pvf = t.pvf = res.pvf; rdf = res.rdf; }
    }
    // Transfer ownership straight to the geometry. Only the fallback and
    // the independent bit-for-bit check allocate another set of arrays.
    const grid = TERRCHECK ? null : pooledRes;
    const { pos, nor, col, uv, pav, yar, rda } = grid || {
      pos: new Float32Array(total * 3), nor: new Float32Array(total * 3), col: new Float32Array(total * 3),
      uv: new Float32Array(total * 2), pav: new Float32Array(total), yar: new Float32Array(total), rda: new Float32Array(total)
    };
    if (grid?.idx) return terrainObject(t, [pos, nor, col, uv, pav, yar, rda], grid.idx, clip, n, grid);
    if (!pooled || TERRCHECK) {
      const ds = held || (TERRCHECK && pooledRes ? nbData : undefined), pv = yield* paveFieldIter(t, ds), rd = yield* roadFieldIter(t, ds);
      if (TERRCHECK && pooledRes) {   // ?terrcheck: the pool's fields against these
        const eq = (A, B, ks) => A === null ? B === null : B !== null && ks.every(k => u32eq(A[k], B[k]) && A.x0 === B.x0 && A.z0 === B.z0 && A.n === B.n);
        const chk = window.__terrCheck || (window.__terrCheck = { tiles: 0, vertices: 0, bad: [] });
        if (!eq(pv, pooledRes.pvf, ['dist', 'dens', 'dr']) || !eq(rd, pooledRes.rdf, ['dist'])) chk.bad.push(t.id + ' stride ' + stride + ': the paving or road field differs');
        (chk.fields || (chk.fields = { tiles: 0 })).tiles++;
      }
      pvf = t.pvf = pv; rdf = rd;
    }
    for (let j = 0; j < (pooled && !TERRCHECK ? 0 : n); j++) {
      for (let i = 0; i < n; i++) {
        const x = x0 + i * step, z = z0 + j * step, k = (j * n + i) * 3, lk = (j + 1) * NL + i + 1;
        let y = lat ? lat[lk] : g(x, z);
        if (lowEnv) for (let q = 0; q < 8; q++) { const a = q * 0.7853982, m = g(x + Math.cos(a) * 5, z + Math.sin(a) * 5); if (m < y) y = m; }
        const e = step;
        const dx = ((lat ? lat[lk + 1] : g(x + e, z)) - (lat ? lat[lk - 1] : g(x - e, z))) / (2 * e), dz = ((lat ? lat[lk + NL] : g(x, z + e)) - (lat ? lat[lk - NL] : g(x, z - e))) / (2 * e), l = Math.hypot(dx, 1, dz);
        pos[k] = x; pos[k + 1] = y - 0.2; pos[k + 2] = z; nor[k] = -dx / l; nor[k + 1] = 1 / l; nor[k + 2] = -dz / l;
        const noise = (Math.sin(x * 0.013 + z * 0.009) + Math.sin(x * 0.0037 - z * 0.013)) * 0.25 + 0.5;
        const n2 = (Math.sin(x * 0.061 + z * 0.043) + Math.sin(x * 0.027 - z * 0.071 + 1.7)) * 0.25 + 0.5, slope = Math.hypot(dx, dz);
        const road = rdf ? 1 - smooth(8, 26, roadAt(rdf, x, z)) : 0;
        rda[j * n + i] = road;
        terrainColor(_c, y, slope, noise, n2, road);
        if (urban > 0) _c.lerp(x > GR.x0 && x < GR.x1 && z > GR.z0 && z < GR.z1 ? C.garden : C.urban, urban); // the villa quarters of Mondello read green from afar (src/city/gardens.js)
        let covered = false, coverK = '';
        if (tint) for (const a of tint) {
          if (x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1 || !inPoly(a.pts, x, z)) continue;
          covered = true;
          _c.lerp(a.col, a.s); // woods, scrub and lawns give way to bare limestone where the ground is steep (but not on a road bench: that is earth, see cutBank)
          if (a.cover !== 'sand' && slope > 0.45) { _r.copy(C.rockLo).lerp(C.rock, noise); _c.lerp(_r, smooth(0.45, 0.9, slope) * 0.8 * (1 - 0.9 * road)); if (road > 0) cutBank(_c, road, smooth(0.14, 0.4, slope), noise); }
          coverK = a.cover;
          break;
        }
        let zoned = false, garden = 0;
        for (const pz of localPaving) if (x > pz.x0 - step && x < pz.x1 + step && z > pz.z0 - step && z < pz.z1 + step && inPoly(pz.pts, x, z)) { zoned = true; break; }
        if (zoned) { pav[j * n + i] = 1; _c.lerp(C.pave, 0.9); }
        else if (pvf && !covered && y > 1.6 && !(x > GR.x0 && x < GR.x1 && z > GR.z0 && z < GR.z1)) {   // built-up ground with no paving polygon and no land cover over it
          const dw = paveAt(pvf, pvf.dist, x, z), dp = paveAt(pvf, pvf.dr, x, z);
          const w = (1 - smooth(28, 70, dw)) * smooth(0.06, 0.16, paveAt(pvf, pvf.dens, x, z)) * (1 - smooth(0.16, 0.34, slope)), h = histW(x, z);
          const flat = 1 - smooth(0.16, 0.34, slope), yd = t.yards ? yardAt(t.yards, x0, z0, x, z) : null;
          if (yd) { garden = gardenShare(yd) * flat; _c.lerp(C.garden, garden * 0.9); }
          // the first 3 m of ground beside the edge of a pavement or square polygon with a wall near (the apron of a row of shops or garages) is part of that pavement wherever it is; open ground further out is not
          // (old city: slabs in the courts; see src/city/terrain-task.js)
          const sl = Math.max(yd ? h * (1 - smooth(12, 22, dw)) : h, (1 - smooth(2.5, 4.5, dp)) * (1 - smooth(5, 8, dw)));
          const ws = w * sl * (1 - garden);
          if (ws > 0.004) { pav[j * n + i] = ws; _c.lerp(C.pave, ws * 0.9); }   // old town, or a strip: stone slabs
          // (the big vacant lots of the built-up outskirts, the ZEN's and Brancaccio's, lie 100 m and more from any wall, past the reach of the rule above: in a built-up tile
        // open ground within 110 to 200 m of a wall is such a lot too, pale dust in every photo, and not the dark soil of the country)
        const wy = Math.max(w * (1 - sl), (1 - h) * smooth(0.08, 0.25, urban) * (1 - smooth(110, 200, dw)) * (1 - smooth(0.16, 0.34, slope)) * (1 - sl));
        const yw = yd ? yardWeight(wy, yd, flat * (1 - sl)) : wy * (1 + (1 - h) * (1 - smooth(9, 16, dw)));
        if (yw > 0.004) { yar[j * n + i] = yw; _c.lerp(C.yard, Math.min(1, yw * 1.15)); }   // (over 1: the forecourt of a row of buildings, hard ground and not earth: the shader reads the excess)   // elsewhere: a yard (see histW)
        }
        if (gtT) { const m = gtT(x, z); _c.r *= m.r; _c.g *= m.g; _c.b *= m.b; }
        if (y > 1.6 && coverK !== 'sand' && coverK !== 'pitch' && pav[j * n + i] < 0.3) {
          if (rdf) _c.lerp(C.shoulder, (1 - smooth(4.5, 10, roadAt(rdf, x, z))) * (1 - smooth(0.1, 0.35, slope)) * 0.55);   // worn hard shoulder beside the asphalt, on flat ground only
          outskirtsGrade(_c, (1 - histW(x, z)) * (x > GR.x0 && x < GR.x1 && z > GR.z0 && z < GR.z1 ? 0 : 1 - 0.5 * Math.min(1, urban / 0.8)) * (1 - Math.min(1, yar[j * n + i])) * (1 - garden));   // half as much in the built-up tiles (their yards and open lots were the same pale tan), none in the villa quarters of Mondello
        }
        col[k] = _c.r; col[k + 1] = _c.g; col[k + 2] = _c.b;
        const q = (j * n + i) * 2; uv[q] = x * UVS; uv[q + 1] = z * UVS;
        if (sliceOver()) yield;
      }
    }
    if (!grid) fitGroundMesh(pos,n,step,x0,z0);
    if (TERRCHECK && pooledRes) {   // the pool's arrays against the loop's
      const chk = window.__terrCheck || (window.__terrCheck = { tiles: 0, vertices: 0, bad: [], poolBad: [] }), bad = [];
      for (const [name, a, b, len] of [['pos', pos, pooledRes.pos, nb * 3], ['nor', nor, pooledRes.nor, nb * 3], ['col', col, pooledRes.col, nb * 3], ['uv', uv, pooledRes.uv, nb * 2], ['pav', pav, pooledRes.pav, nb], ['yar', yar, pooledRes.yar, nb], ['rda', rda, pooledRes.rda, nb]]) {
        const A = new Uint32Array(a.buffer, 0, len), B = new Uint32Array(b.buffer, 0, len); let c = 0;
        for (let q = 0; q < len; q++) if (A[q] !== B[q]) c++;
        if (c) bad.push(name + ' ' + c + ' of ' + len);
      }
      (chk.pool || (chk.pool = { tiles: 0, bad: [] })).tiles++; if (bad.length) chk.pool.bad.push(t.id + ' stride ' + stride + ': ' + bad.join(', '));
    }
    if (TERRCHECK && lat) {   // ?terrcheck: the lattice against each vertex asking for its own ground and its neighbours' (window.__terrCheck, tools/perf/terraincheck.mjs)
      const chk = window.__terrCheck || (window.__terrCheck = { tiles: 0, vertices: 0, bad: [] }); let c = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = x0 + i * step, z = z0 + j * step, lk = (j + 1) * NL + i + 1, e = step;
        if (lat[lk] !== g(x, z) || lat[lk + 1] !== g(x + e, z) || lat[lk - 1] !== g(x - e, z) || lat[lk + NL] !== g(x, z + e) || lat[lk - NL] !== g(x, z - e)) c++;
      }
      chk.tiles++; chk.vertices += nb; if (c) chk.bad.push(t.id + ' stride ' + stride + ': ' + c + ' of ' + nb + ' vertices have a lattice height that is not what the direct call gives');
    }
    // skirt: drop the border so cracks against neighbours (lidar vs coarse far grid, a low detail cell next to a full detail one) stay hidden.
    // On a cliff the two meshes of a tile border differ by more than the old 8 m, and the sky showed through as a bright blue sliver.
    const SKIRT = 30;
    const sk = new Int32Array(4 * n), at = (i, j) => (j * n + i);
    for (let i = 0, q = 0; i < n; i++) { sk[q++] = at(i, 0); sk[q++] = at(i, n - 1); sk[q++] = at(0, i); sk[q++] = at(n - 1, i); }
    for (let q = 0; q < sk.length; q++) { const v = sk[q], a = v * 3, b = (nb + q) * 3; pos[b] = pos[a]; pos[b + 1] = pos[a + 1] - SKIRT; pos[b + 2] = pos[a + 2]; nor[b] = nor[a]; nor[b + 1] = nor[a + 1]; nor[b + 2] = nor[a + 2]; col[b] = col[a]; col[b + 1] = col[a + 1]; col[b + 2] = col[a + 2]; uv[(nb + q) * 2] = uv[v * 2]; uv[(nb + q) * 2 + 1] = uv[v * 2 + 1]; pav[nb + q] = pav[v]; yar[nb + q] = yar[v]; rda[nb + q] = rda[v]; }
    const nIdx = (n - 1) * (n - 1) * 6 + (n - 1) * 24, idx = total < 65536 ? new Uint16Array(nIdx) : new Uint32Array(nIdx); let ii = 0;
    // Cut vertices are consumed in order after clipping. Keep their
    // interpolation data in 512-vertex blocks instead of thousands of
    // short arrays. Preserve double precision until writing the mesh.
    const xv = [], xi = [];
    let vertexCount = 0;
    const piece = (A, B, Cc, P, under) => {
      let mx = 0, mz = 0; if (under) { for (let q = 0; q < P.length; q += 2) { mx += P[q]; mz += P[q + 1]; } mx /= P.length / 2; mz /= P.length / 2; }
      const ax = pos[A * 3], az = pos[A * 3 + 2], bx = pos[B * 3], bz = pos[B * 3 + 2], cx = pos[Cc * 3], cz = pos[Cc * 3 + 2], det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const first = total + vertexCount;
      for (let q = 0; q < P.length; q += 2) {
        const x = P[q], z = P[q + 1], wa = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, wb = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, wc = 1 - wa - wb;
        if ((vertexCount & 511) === 0) xv.push(new Float64Array(512 * 10));
        const block = xv[vertexCount >> 9], o = (vertexCount & 511) * 10;
        block[o] = A; block[o+1] = B; block[o+2] = Cc;
        block[o+3] = wa; block[o+4] = wb; block[o+5] = wc;
        block[o+6] = under ? x : NaN;
        if (under) { block[o+7] = z; block[o+8] = mx; block[o+9] = mz; }
        vertexCount++;
      }
      for (let i = first + 1; i + 1 < total + vertexCount; i++) xi.push(first, i, i + 1);
    };
    const tri = (A, B, Cc) => {
      const pc = clip ? cutPieces(pos[A * 3], pos[A * 3 + 2], pos[B * 3], pos[B * 3 + 2], pos[Cc * 3], pos[Cc * 3 + 2]) : null;
      if (!pc) { idx[ii++] = A; idx[ii++] = B; idx[ii++] = Cc; return; }
      for (const P of pc.out) piece(A, B, Cc, P);
      for (const P of pc.in) piece(A, B, Cc, P, true);   // the ground inside a cutting, laid just under its floor: wherever a floor or a wall falls short there is earth, not a hole to the sky
    };
    for (let j = 0; j < n - 1; j++) {
      const cutRow = clip && cutTouches(x0 - 1, z0 + j * step - 1, x0 + T + 1, z0 + (j + 1) * step + 1);
      for (let i = 0; i < n - 1; i++) {
        const k = j * n + i;
        if (cutRow && cutTouches(x0 + i * step, z0 + j * step, x0 + (i + 1) * step, z0 + (j + 1) * step)) { tri(k, k + n, k + 1); tri(k + 1, k + n, k + n + 1); continue; }
        idx[ii++] = k; idx[ii++] = k + n; idx[ii++] = k + 1; idx[ii++] = k + 1; idx[ii++] = k + n; idx[ii++] = k + n + 1;
      }
      if (sliceOver()) yield;
    }
    // skirt quads, one strip per side (double-sided material, so winding does not matter)
    for (let i = 0; i < n - 1; i++) {
      const s0 = nb + i * 4, s1 = nb + (i + 1) * 4;
      for (let side = 0; side < 4; side++) {
        const a = sk[i * 4 + side], b = sk[(i + 1) * 4 + side], sa = s0 + side, sb = s1 + side;
        if (clip && (inCut(pos[a * 3], pos[a * 3 + 2]) || inCut(pos[b * 3], pos[b * 3 + 2]) || inCut((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2))) continue;   // (it would hang across a cutting)
        idx[ii++] = a; idx[ii++] = b; idx[ii++] = sa; idx[ii++] = b; idx[ii++] = sb; idx[ii++] = sa;
      }
    }
    let A = [pos, nor, col, uv, pav, yar, rda], I = idx;
    if (vertexCount || ii < nIdx) {   // the cut: append the pieces' vertices (every attribute interpolated) and indices
      const nv = total + vertexCount, sz = [3, 3, 3, 2, 1, 1, 1];
      // A single tunnel can add over 11,000 vertices. Interpolate the
      // seven attributes together and allow the streamer to pause mid-cut.
      const base = A;
      A = base.map((a, q) => { const b = new Float32Array(nv * sz[q]); b.set(a); return b; });
      for (let v = 0; v < vertexCount; v++) {
        if ((v & 63) === 0 && sliceOver()) yield;
        const p = xv[v >> 9], offset = (v & 511) * 10;
        const a0 = p[offset], a1 = p[offset+1], a2 = p[offset+2], w0 = p[offset+3], w1 = p[offset+4], w2 = p[offset+5];
        for (let q = 0; q < base.length; q++) {
          const a = base[q], b = A[q], d = sz[q], o = (total + v) * d;
          for (let c = 0; c < d; c++) b[o + c] = a[a0 * d + c] * w0 + a[a1 * d + c] * w1 + a[a2 * d + c] * w2;
        }
        if (!Number.isNaN(p[offset+6])) {
          // At the wall itself the carve is still the street above. Take
          // the lowest of four steps towards the middle of the piece.
          const x = p[offset+6], z = p[offset+7], dx = p[offset+8] - x, dz = p[offset+9] - z, L = Math.hypot(dx, dz) || 1;
          const o = (total + v) * 3 + 1, top = A[0][o];
          let y = top;
          for (let k = 0; k < 4; k++) {
            const u = Math.min(k === 0 ? 0.08 : k === 1 ? 0.6 : k === 2 ? 1.5 : L, L) / L;
            y = Math.min(y, carve(x + dx * u, z + dz * u, top));
          }
          A[0][o] = y - 0.15;
        }
      }
      if (sliceOver()) yield;
      const vertices = yield* compactCut(A, sz, total, xi);
      I = vertices < 65536 ? new Uint16Array(ii + xi.length) : new Uint32Array(ii + xi.length); I.set(idx.subarray(0, ii)); I.set(xi, ii); ii += xi.length;
    }
    if (TERRCHECK && pooledRes && !clip) {
      const ref = pooledRes;
      const attrs = [ref.pos, ref.nor, ref.col, ref.uv, ref.pav, ref.yar, ref.rda];
      const chk = window.__terrCheck.pool;
      chk.grids = (chk.grids || 0) + 1;
      const test = new THREE.BufferGeometry();
      test.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      test.computeBoundingBox(); test.computeBoundingSphere();
      const check = new THREE.BufferGeometry();
      applyBounds(check, ref.bounds);
      if (!test.boundingBox.equals(check.boundingBox) || !test.boundingSphere.equals(check.boundingSphere)) {
        chk.bad.push(t.id + ' stride ' + stride + ': worker bounds differ from Three');
      }
      if (!ref.idx || I.length !== ref.idx.length || I.some((x, i) => x !== ref.idx[i]) ||
          A.some((x, i) => x.length !== attrs[i].length || !u32eq(x, attrs[i]))) {
        chk.bad.push(t.id + ' stride ' + stride + ': completed grid or skirt differs');
      }
    }
    return terrainObject(t, A, I, clip, n);
  }

  function terrainObject(t, A, I, clip, n, grid) {
    // Covered tunnels are absent from the open-cut grid. At a tile seam
    // the terrain skirt otherwise hangs through the ceiling (Emily Balch
    // at z=3000, Regione at x=-3000 and La Malfa at z=-5500). Both worker
    // and local meshes interleave the same four skirts after the n*n grid.
    // Collapse only their depth here so cached indices, part offsets and
    // conservative bounds still work at either LOD.
    if (t.data.structs?.some(r => r.k === 't' && !r.f)) {
      const pos = A[0], nb = n * n;
      for (let i = 0; i < n; i++) for (let side = 0; side < 4; side++) {
        const a = side === 0 ? i : side === 1 ? nb - n + i : side === 2 ? i * n : i * n + n - 1;
        // Probe below the surface to ignore the overpass. Include one
        // extra vertex either side as the lane ends short of its walls.
        if (!Number.isFinite(levelY(pos[3*a], pos[3*a+2], pos[3*a+1] - 3))) continue;
        for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) {
          const b = a + (j - i) * (side < 2 ? 1 : n);
          pos[3 * (nb + 4*j + side) + 1] = pos[3*b+1];
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(A[0], 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(A[1], 3));
    geo.setAttribute('color', new THREE.BufferAttribute(A[2], 3, A[2].BYTES_PER_ELEMENT === 2));
    geo.setAttribute('uv', new THREE.BufferAttribute(A[3], 2));
    geo.setAttribute('aPave', new THREE.BufferAttribute(grid ? A[4] : compactIds(A[4]), 1));
    geo.setAttribute('aYard', new THREE.BufferAttribute(grid ? A[5] : compactIds(A[5]), 1));
    geo.setAttribute('aRoad', new THREE.BufferAttribute(grid ? A[6] : compactIds(A[6]), 1));
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    if (grid?.bounds) applyBounds(geo, grid.bounds);
    const m = new THREE.Mesh(geo, getLowMats().terrain); m.receiveShadow = true; m.name = 'terrain_' + t.id;
    m.userData.tris = I.length / 3; m.userData.cut = clip;
    if (grid?.boxes) {
      const { start, count, boxes } = grid;
      m.userData.leanSub = boxes;
      m.userData.leanRuns = { start, count, frame: -1, n: 0, firsts: new Int32Array(start.length), counts: new Int32Array(start.length) };
    }
    return m;
  }

  // ---------- low-detail buildings: plain extrusions ----------
  function* lowBuildings(t, pooled = true) {
    const d = t.data, skip = ctx.skip;
    // typed from the start and grown by doubling (plain arrays by push were a fifth of all the garbage of a load)
    let rings = new Float64Array(4096), used = 0, corners = 0;
    const roofs = lowRoofs();
    const solids = [];
    for (const b of d.buildings) {
      if (skip.has(b.id)) continue;
      if (sliceOver()) yield;
      if (b.id === DOCK_ID) {
        // The untextured roofs and the dock share one vertex-colour batch.
        roofs.dock(dockFaces());
        continue;
      }
      solids.length = 0;
      let sh = d.near ? 0 : -b.g; // survey heights (e): eave above the lowest ground under the building, see buildings.js
      if (b.e) { let lo = Infinity; for (let i = 0; i < b.p.length; i += 2) lo = Math.min(lo, groundY(b.p[i], b.p[i + 1])); sh = lo - b.g; }
      if (b.r === undefined) solids.push([smoothOutline(b), null]);
      else if (rasterRoof(b) !== null) solids.push([smoothOutline(b), rasterRoof(b) + sh]);   // a raster-split building stands as one block, as at full detail (src/buildings/buildings.js rasterRoof)
      else if (!b.split) solids.push([smoothOutline(b), b.r + sh]);
      else for (const [poly, rr] of b.parts || []) solids.push([poly, rr + sh]);
      for (const [flat, roofAbs] of solids) {
        const pts = pairs(flat); if (pts.length < 3) continue;
        let area = signedArea(pts); if (Math.abs(area) < 12) continue;
        if (area < 0) pts.reverse();
        const gs = pts.map(p => groundY(p[0], p[1]));
        let gmax = -1e9, gmin = 1e9; for (const y of gs) { gmax = Math.max(gmax, y); gmin = Math.min(gmin, y); }
        const roof = Math.max(roofAbs === null ? gmax + b.h : roofAbs, gmax + 2.5);
        const hall = industrialHall(b, Math.abs(area), roof - gmin, pts[0][0], pts[0][1]);
        const col = hall ? CLADDING : PLASTER[b.c % PLASTER.length], v = 0.92 + ((b.c >> 4) % 9) * 0.02;
        const cr = col.r * v, cg = col.g * v, cb = col.b * v;
        const need = used + 6 + pts.length * 3;
        if (need > rings.length) {
          const more = new Float64Array(Math.max(need, rings.length * 2));
          more.set(rings); rings = more;
        }
        corners += pts.length;
        rings[used++] = pts.length; rings[used++] = roof;
        rings[used++] = cr; rings[used++] = cg; rings[used++] = cb; rings[used++] = hall;
        for (let i = 0; i < pts.length; i++) {
          rings[used++] = pts[i][0]; rings[used++] = pts[i][1]; rings[used++] = gs[i];
        }
        try {
          const baked = bakedRoof(b, flat);
          const tris = baked ? null : THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
          let fx = 0, fz = 0; for (const p of pts) { fx += p[0]; fz += p[1]; } fx /= pts.length; fz /= pts.length;
          const coppi = ROOF_ON && (b.c % 100) < 78 && fx > -1500 && fx < 1500 && fz > -1500 && fz < 1500 && CORE_FAR.has(zoneAt(fx, fz));   // [rooftops] seen from afar the centro storico is terracotta, as at full detail (src/buildings/roofs.js)
          const tiled = !coppi && ROOF_ON && roofTiledAt(b, Math.abs(area), b.r !== undefined ? b.r - b.g : b.h, fx, fz) > 0;   // [roof shapes] a small house outside the centre that will be tiled at full detail is terracotta here too
          const rcol = coppi || tiled ? COPPI_FAR[b.c % COPPI_FAR.length] : b.rc ? _lr.set('#' + b.rc) : (roof - gmin < 9 && (b.c & 3) === 0) ? TERRACOTTA : ROOFS[b.c % ROOFS.length];   // b.rc: the orthophoto roof colour
          const rr = rcol.r * v, rg = rcol.g * v, rbl = rcol.b * v;
          roofs.add(pts, roof, rr, rg, rbl, baked, tris);
        } catch (e) { /* skip broken ring */ }
      }
    }
    const g = new THREE.Group();
    const mk = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; g.add(m); };
    // Small rings cost less than a worker round trip. Retain a compact
    // input locally for the sliced fallback if a worker fails mid-job.
    const payload = {data: rings.subarray(0, used), corners};
    let walls;
    if (pooled && corners >= 256 && workPool.usesWorkers() && !Q.has('localwalls')) {
      yield workPool.run('lowWalls', payload).then(result => { walls = result; }, () => {});
    } else yield;
    if (!walls) walls = yield* extrudeWalls(payload, sliceOver);
    const nwi = walls.index.length;
    if (nwi) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(walls.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(walls.normal, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(walls.color, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(walls.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(walls.index, 1));
      mk(geo, getLowMats().wall, 'low_walls');
    }
    yield;
    const roofMesh = roofs.finish();
    if (roofMesh.index.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(roofMesh.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(roofMesh.normal, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(roofMesh.color, 3));
      geo.setIndex(new THREE.BufferAttribute(roofMesh.index, 1));
      mk(geo, getLowMats().roof, 'low_roofs');
    }
    g.userData.tris = (nwi + roofMesh.index.length) / 3;
    return g;
  }

  // ---------- physics: wall segments, street names, road vertices (full-detail tiles only) ----------
  // Roofs, for the flying lapa (src/player/vehicle-air.js): per full-detail tile, the footprints with the height of their roof, in a 24 m grid (roofAt below).
  // The height is the one lowBuildings extrudes to; a wall segment carries it as seg.top, so a flying car clears a wall only above its roof.
  const RC = 24, rk = (ix, iz) => ix * 100003 + iz;
  function roofTops(b, d) {   // [[flat ring, top]] of one building: its roof elevation per solid
    let sh = d.near ? 0 : -b.g;
    if (b.e) { let lo = Infinity; for (let i = 0; i < b.p.length; i += 2) lo = Math.min(lo, groundY(b.p[i], b.p[i + 1])); sh = lo - b.g; }
    const solids = b.r === undefined ? [[b.p, null]] : !b.split ? [[b.p, b.r + sh]] : (b.parts || []).map(([poly, rr]) => [poly, rr + sh]), out = [];
    for (const [flat, roofAbs] of solids) {
      let gmax = -1e9; for (let i = 0; i < flat.length; i += 2) gmax = Math.max(gmax, groundY(flat[i], flat[i + 1]));
      out.push([flat, Math.max(roofAbs === null ? gmax + b.h : roofAbs, gmax + 2.5)]);
    }
    return out;
  }
  function* registerPhysics(t) {
    const d = t.data;
    const roofs = t.roofs = new Map(), tops = new Map();   // roofs: cell -> records; tops: building id -> highest roof
    function indexRoof(flat, h, holes) {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < flat.length; i += 2) { x0 = Math.min(x0, flat[i]); x1 = Math.max(x1, flat[i]); z0 = Math.min(z0, flat[i + 1]); z1 = Math.max(z1, flat[i + 1]); }
      const rec = { x0, z0, x1, z1, flat, holes, h };
      for (let ix = Math.floor(x0 / RC); ix <= Math.floor(x1 / RC); ix++) for (let iz = Math.floor(z0 / RC); iz <= Math.floor(z1 / RC); iz++) { const k = rk(ix, iz); let a = roofs.get(k); if (!a) roofs.set(k, a = []); a.push(rec); }
    }
    // A landmark can cross tile boundaries. Register its landing surfaces
    // in every intersecting physics tile, even when the model lives next door.
    for (const site of roofSites) {
      if (site.x + site.radius < t.i*T || site.x - site.radius > (t.i+1)*T ||
          site.z + site.radius < t.j*T || site.z - site.radius > (t.j+1)*T) continue;
      for (const surface of site.landingSurfaces()) indexRoof(...surface);
    }
    const addRing = (flat, top) => {
      const p = pairs(flat);
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], seg = [a[0], a[1], b[0], b[1]]; seg.top = top; wallGrid.addSeg(t.k, seg, a[0], a[1], b[0], b[1]); }
    };
    // city landmarks may swap a footprint's walls for their own (the stadium's gate, the Politeama railing)
    const lms = cityIn(t).concat(CENTRO_LANDMARKS.filter(l => Math.floor(l.x / T) === t.i && Math.floor(l.z / T) === t.j)), drop = new Set(lms.flatMap(l => l.dropWalls || []));   // (the centro landmarks only bring walls: their models are built by lmJob)
    for (const b of d.buildings) {
      const rt = b.yb ? [] : roofTops(b, d);
      let top = -1e9; for (const [flat, h] of rt) {
        top = Math.max(top, h);
        indexRoof(flat, h - .9, b.holes); // land below the parapet
      }
      tops.set(b.id, top);
      if (drop.has(b.id) || b.yb) { if (sliceOver()) yield; continue; }
      addRing(b.p, top); if (b.holes) b.holes.forEach(h => addRing(h, top)); if (sliceOver()) yield;
    }
    for (const l of lms) {
      let top = -1e9;
      for (const id of l.dropWalls || []) top = Math.max(top, tops.get(id) ?? -1e9);
      const profiles = landmarkHeights[l.name];
      let wi = 0;
      let pond, water, anchor, base;
      for (const w of l.walls || []) {
        const profile = profiles?.[wi++];
        w.lm = 1; w.footSite = l.name;
        const foot=w.railFoot;
        if (foot && foot[0]===foot[2] && foot[1]===foot[3] && !w.endRise) {
          if (foot!==anchor) { anchor=foot; base=groundY(foot[0],foot[1]); }
          setCrest(w,base+w.railHeight,base+w.railHeight);
        } else if (w.railHeight !== undefined) setRailCrest(w, groundY);
        else if (w.pond) {
          if (pond !== w.pond) {
            pond = w.pond;
            water = Math.max(...pond.map(([x,z]) => groundY(x,z))) + .3;
          }
          setCrest(w,water+.6,water+.6);
        } else if (w.aboveGround !== undefined) {
          setCrest(w,groundY(w[0],w[1])+w.aboveGround,groundY(w[2],w[3])+w.aboveGround);
        } else if (profile?.runs) {
          // Discontinuous geometry, e.g. a fountain rim dipping below grade.
          const a = groundY(w[0],w[1]), rise = groundY(w[2],w[3])-a;
          const dx = w[2]-w[0], dz = w[3]-w[1];
          for (const [lo,hi,heights] of profile.runs) {
            const part = [w[0]+dx*lo,w[1]+dz*lo,w[0]+dx*hi,w[1]+dz*hi];
            part.lm = 1; part.footSite = l.name;
            setLandmarkCrest(part,heights,a+rise*lo,a+rise*hi);
            wallGrid.addSeg(t.k,part,part[0],part[1],part[2],part[3]);
          }
          continue;
        } else if (profile != null) setLandmarkCrest(w,profile,groundY(w[0],w[1]),groundY(w[2],w[3]));
        else if (top > -1e9) w.top = top;
        else w.top = groundY(w[0],w[1]) + 25;
        wallGrid.addSeg(t.k, w, w[0], w[1], w[2], w[3]);
      }
    }
    for (const r of d.roads) {
      const p = pairs(r.p);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1];
        if (r.n) nameGrid.addSeg(t.k, [a[0], a[1], b[0], b[1], r.n, r.w], a[0], a[1], b[0], b[1]);
        if (DRIVABLE.has(r.k) || r.k === 'track') { const v = [a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])]; v.t = t.k; roadVerts.push(v); }
      }
      if (sliceOver()) yield;
    }
    wallGrid.trim(t.k); nameGrid.trim(t.k);
    t.phys = true;
  }
  function unregisterPhysics(t) {
    if (!t.phys) return;
    t.roofs = null;
    wallGrid.removeTile(t.k); nameGrid.removeTile(t.k);
    let w = 0; for (let r = 0; r < roadVerts.length; r++) if (roadVerts[r].t !== t.k) roadVerts[w++] = roadVerts[r];
    roadVerts.length = w;
    t.phys = false;
  }

  // ---------- surface masks: raised ground (sidewalks, grass: the car bumps up onto them) and hard ground (asphalt, paving, raised) ----------
  // 0.5 m cells, bit-packed, drawn band by band into one canvas: raised+green in the red channel, asphalt+paving+raised in green.
  // Anything not hard (park ground, dirt, hillside) is off-road for drivePlayer().
  const RK = 2, RW = T * RK;
  function* buildRaised(t) {
    const { asphalt, paving, raised, green, median, verge, sand } = t.data.streets;
    const job = { st: { asphalt, paving, raised, green, median, verge, sand, foro: [...(foroMask(t.i,t.j,T) || []), ...foroWalk(t.i,t.j,T)] }, x0: t.i * T, z0: t.j * T, RK, RW };
    let result;
    if (workPool.usesWorkers() && !Q.has('localmasks')) {
      yield surfaceSupport().then(support => {
        if (support) return workPool.run('surfaces', { ...job, paint: support.paint });
      }).then(value => { result = value; }, () => {});
    }
    if (!result) result = yield* surfaceBits(job);
    t.raised = result.raised; t.hard = result.hard; t.sandb = result.sandb;
    t.paintMasks = result.paint ? paintLookups(job, result.paint) : null;
    if (asphalt && t.paintMasks) rememberTileMask(asphalt, job.x0, job.z0, T, t.paintMasks.asphalt);
    buildGravel(t);
  }
  let lastR = null;
  function maskAt(x, z, which) {
    const i = Math.floor(x / T), j = Math.floor(z / T);
    let t = lastR;
    if (t === null || t.i !== i || t.j !== j || t.dead) { t = tiles.get(nk(i, j)); if (t === undefined) return undefined; lastR = t; }
    const bits = t[which]; if (bits === null || bits === undefined) return bits === null ? false : undefined;
    const b = (((z - j * T) * RK) | 0) * RW + (((x - i * T) * RK) | 0);
    return (bits[b >> 3] >> (b & 7) & 1) === 1;
  }
  const raised = (x, z) => maskAt(x, z, 'raised') === true || pitchDepth(x, z) > 0 || raveSurf(x, z) >= 0;   // the stadium's playing area counts as raised ground: the lapa stands on the track and the pitch like on a pavement (src/stadium/stadium-ground.js); so do the dance floor of the rave and its track, drawn over the forest floor (src/events/rave-ground.js)

  // ---------- e6: what the lapa drives on ----------
  // Tracks and the paths of the parks and the hills are gravel and dirt even where the street layers paint them as paving; the beach is sand; the lawns are grass;
  // anything else that is not surfaced (scrub, hillside, fields) is rough ground. Each has its own grip, drag and bumpiness (SURF below); asphalt, paving, pavements and
  // verges are hard ground as before. car.surf says which (0 hard, 1 gravel, 2 grass, 3 sand, 4 rough) for the sound and the effects.
  const GRAVEL_K = new Set(['track', 'path', 'footway', 'cycleway', 'bridleway']);
  function buildGravel(t) {
    t.gsegs = null;
    const roads = t.data && t.data.roads; if (!roads) return;
    const cand = roads.filter(r => GRAVEL_K.has(r.k) && !r.tn && !r.br); if (!cand.length) return;
    const C = 12, cell = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C), road = new Map(), bld = new Map();
    for (const r of roads) {   // samples of the streets (a footway beside one is its pavement) and the building centres (a footway among houses is a town alley)
      if (r.tn || r.br || !(DRIVABLE.has(r.k))) continue;
      const p = r.p;
      for (let q = 0; q + 3 < p.length; q += 2) {
        const dx = p[q + 2] - p[q], dz = p[q + 3] - p[q + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 6));
        for (let k = 0; k <= n; k++) { const x = p[q] + dx * k / n, z = p[q + 1] + dz * k / n, ck = cell(x, z); let a = road.get(ck); if (!a) road.set(ck, a = []); a.push(x, z); }
      }
    }
    for (const b of t.data.buildings || []) { const p = b.p, x = p[0], z = p[1], ck = cell(x, z); let a = bld.get(ck); if (!a) bld.set(ck, a = []); a.push(x, z); }
    const within = (m, x, z, d) => {
      const ci = Math.floor(x / C), cj = Math.floor(z / C);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const l = m.get((ci + a) * 100003 + (cj + b)); if (l) for (let q = 0; q < l.length; q += 2) if (Math.hypot(l[q] - x, l[q + 1] - z) < d) return true; }
      return false;
    };
    const segs = [];
    for (const r of cand) {
      const p = r.p, w = (r.k === 'track' ? 3.5 : 2.4) / 2 + 0.9;
      for (let q = 0; q + 3 < p.length; q += 2) {
        const mx = (p[q] + p[q + 2]) / 2, mz = (p[q + 1] + p[q + 3]) / 2;
        if (r.k !== 'track' && (within(road, mx, mz, 9) || within(bld, mx, mz, 28))) continue;
        segs.push([p[q], p[q + 1], p[q + 2], p[q + 3], w, Math.min(p[q], p[q + 2]) - w, Math.min(p[q + 1], p[q + 3]) - w, Math.max(p[q], p[q + 2]) + w, Math.max(p[q + 1], p[q + 3]) + w]);
      }
    }
    t.gsegs = segs.length ? segs : null;
  }
  function onGravel(t, x, z) {
    const g = t.gsegs; if (!g) return false;
    for (let i = 0; i < g.length; i++) {
      const s = g[i]; if (x < s[5] || x > s[7] || z < s[6] || z > s[8]) continue;
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz, u = l2 > 0 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)) : 0;
      if (Math.hypot(x - s[0] - dx * u, z - s[1] - dz * u) < s[4]) return true;
    }
    return false;
  }
  // [grip lost (0..1, as a pothole does), drag (1/s), bump size, bump spacing (m)]
  const SURF = [null, [0.22, 0.06, 0.35, 2.2], [0.38, 0.14, 0.8, 1.6], [0.7, 0.55, 0.3, 2.6], [0.5, 0.2, 1.2, 1.4]];
  let bumpPhase = 0;
  function surfaceAt(x, z, deck) {
    const rv = raveSurf(x, z); if (rv >= 0) return rv;   // the dance floor of the rave and its track (src/events/rave-ground.js)
    const dv = dumpSurf(x, z); if (dv >= 0) return dv;   // the pad, the track and the pit of the landfill (src/events/discarica-ground.js)
    const hard = maskAt(x, z, 'hard');
    const i = Math.floor(x / T), j = Math.floor(z / T), t = tiles.get(nk(i, j));
    if (t && t.gsegs && onGravel(t, x, z) && !onForoPath(x, z)) return 1;
    if (hard !== false || deck) return 0;
    // seams in the street polygons (a few tenths of a metre, along hairpins and tile borders) are not off-road: hard ground within a metre counts
    if (maskAt(x + 0.9, z, 'hard') === true || maskAt(x - 0.9, z, 'hard') === true || maskAt(x, z + 0.9, 'hard') === true || maskAt(x, z - 0.9, 'hard') === true) return 0;
    if (maskAt(x, z, 'sandb') === true) return 3;
    if (maskAt(x, z, 'raised') === true) return 2;
    return 4;
  }
  // Called every physics step: grip, a bumpy ride and drag by what is under the car.
  function drivePlayer(car, dt) {
    const sf = surfaceAt(car.x, car.z, car.deck); car.surf = sf;
    if (!sf) return;
    const v = Math.hypot(car.vx, car.vz);
    if (v < 1.5) return;
    const S = SURF[sf];
    car.gripLoss = Math.max(car.gripLoss || 0, S[0]);
    bumpPhase += v * dt;
    if (bumpPhase > S[3]) { bumpPhase = 0; car.hopV = Math.min(2.2, (car.hopV || 0) + (0.45 + 1.0 * Math.random() * Math.min(1, v / 12)) * S[2]); }
    const k = Math.exp(-S[1] * dt); car.vx *= k; car.vz *= k;
  }

  // ---------- road-following terrain shaping ----------
  // The ground under hill roads comes from a 100 m far grid (Monte Pellegrino has no usable lidar), which cannot follow a switchback. For
  // every drivable road on hilly or lidar-less tiles we sample a blurred copy of the ground along the centreline, and carve a level bench
  // at that height: full weight across the carriageway, easing back to the raw ground over SHAPE_EASE metres. The result is a pair of
  // grids (weight, weight*height) that tileGround() mixes in, so streets, curbs, props, buildings, the car and the terrain mesh all agree.
  // The target height depends only on position, so it is continuous across tile borders.
  const SHAPE_ROADS = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service', 'track']);
  const SHAPE_EASE = 11, SHAPE_S = 2;
  function* computeShape(t) {
    if (t.shaped) return;
    t.shaped = true;
    const roads = t.data.roads.filter(r => SHAPE_ROADS.has(r.k) && !r.tn && !r.br);
    if (!roads.length) return;
    // unshaped ground at any position, from whichever tile owns it (a tile's own grid clamps at its edge, which would put a step in the bench at tile borders)
    const base = (x, z) => { const o = tiles.get(nk(Math.floor(x / T), Math.floor(z / T))); return o && o.nearS ? o.nearS(x, z) : farM(x, z); };
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const y = base(t.i * T + i * T / 8, t.j * T + j * T / 8); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (t.nearS || hi - lo < 12) return; // near grids carry the bench baked by tools/tiles.py; only tiles without one are shaped here
    const blur = (x, z) => {
      let sum = base(x, z), n = 1;
      for (const r of [20, 45]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; sum += base(x + Math.cos(a) * r, z + Math.sin(a) * r); n++; }
      return sum / n;
    };
    let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
    const R = r => Math.max(r.w, 3) / 2 + 1.5 + SHAPE_EASE;
    for (const r of roads) for (let i = 0; i < r.p.length; i += 2) { const e = R(r); bx0 = Math.min(bx0, r.p[i] - e); bx1 = Math.max(bx1, r.p[i] + e); bz0 = Math.min(bz0, r.p[i + 1] - e); bz1 = Math.max(bz1, r.p[i + 1] + e); }
    bx0 = Math.max(bx0, t.i * T - 2); bz0 = Math.max(bz0, t.j * T - 2); bx1 = Math.min(bx1, (t.i + 1) * T + 2); bz1 = Math.min(bz1, (t.j + 1) * T + 2);
    const s = SHAPE_S, x0 = Math.floor(bx0 / s) * s, z0 = Math.floor(bz0 / s) * s, nx = Math.ceil((bx1 - x0) / s) + 2, nz = Math.ceil((bz1 - z0) / s) + 2;
    if (nx < 3 || nz < 3) return;
    const W = new Float32Array(nx * nz), WH = new Float32Array(nx * nz), best = new Float32Array(nx * nz).fill(1e9);
    for (const r of roads) {
      const half = Math.max(r.w, 3) / 2, flat = half + 1.5, reach = R(r), p = pairs(r.p);
      // resample every ~3 m, with the blurred height at each sample
      const pts = [];
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 3));
        for (let k = i === 0 ? 0 : 1; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; pts.push([x, z, blur(x, z)]); if (sliceOver()) yield; }
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
        const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - x0) / s)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + reach - x0) / s));
        const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - z0) / s)), j1 = Math.min(nz - 1, Math.ceil((Math.max(a[1], b[1]) + reach - z0) / s));
        for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
          const px = x0 + ii * s, pz = z0 + j * s, tt = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
          const d = Math.hypot(px - a[0] - dx * tt, pz - a[1] - dz * tt);
          if (d >= reach) continue;
          const c = j * nx + ii; if (d >= best[c]) continue;
          const e = d <= flat ? 1 : 1 - smooth(flat, reach, d);
          best[c] = d; W[c] = e; WH[c] = e * (a[2] + (b[2] - a[2]) * tt);
        }
        if (sliceOver()) yield;
      }
    }
    t.shape = { x0, z0, s, nx, nz, W, WH };
  }

  // ---------- dirt tracks (highway=track, when the bake has them): a narrow strip of packed earth along the centreline ----------
  // (lifted just above the park grass layer, streets.js green = CURB + 0.01 with polygon offset -5, or tracks in parks would be buried). Textured with arc-aligned wheel paths (a flat #a48c66 band, as wide as a road,
  // was the tan stripe beside 12 of the 45 south-east viewpoints), narrower than the mapped width, and left out where the street layers already cover the ground (the hard mask: asphalt, paving, pavements).
  const TRACK_COL = new THREE.Color().setRGB(1.2, 0.95, 0.68);   // a tint over the track dust: packed earth, a little warmer than the verges
  let trackMat = null;
  const MOUTH_COL = new THREE.Color().setRGB(0.93, 0.92, 0.9);   // the asphalt texture as it is, a shade darker than the town's (patched, dusty)
  // The last MOUTH m of a track before it meets a road with asphalt are paved too, as in the photos of the country lanes (zs39, Villabate: the photo is on asphalt 10 m up
  // a track that OSM tags gravel, where it turns onto the lane): the track is resampled every 3 m and the stretch that near the asphalt is drawn with the asphalt texture,
  // in a second mesh of the same group (one more draw call in a tile with tracks).
  const MOUTH = 11, MOUTH_STEP = 3;
  let mouthMat = null;
  const trackStrip = () => ({ P: [], Cc: [], UV: [], I: [] });
  function* buildTracks(t, foot) {
    const roads = t.data.roads.filter(r => r.k === 'track'); if (!roads.length && !foot) return null;
    const trailVertices = foot ? foot.P.length / 3 : 0;
    const out = [foot || trackStrip(), trackStrip()], MS = [6, GROUND_TEX.asphalt.metres];   // 0 earth, 1 the paved mouths
    const hard = (x, z, tx, tz) => maskAt(x, z, 'hard') === true || maskAt(x + tz * 2.5, z - tx * 2.5, 'hard') === true || maskAt(x - tz * 2.5, z + tx * 2.5, 'hard') === true;
    for (const r of roads) {
      const q = pairs(r.p), hw = Math.max(r.w || 3.5, 2.2) * 0.34;
      const p = [q[0]];   // resampled every MOUTH_STEP m, keeping the corners
      for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / MOUTH_STEP)); for (let k = 1; k <= n; k++) p.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
      const tan = [], hd = [], arc = [0];
      for (let i = 0; i < p.length; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; tan.push([tx, tz]);
        hd.push(hard(p[i][0], p[i][1], tx, tz));
        if (i) arc.push(arc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      }
      const near = arc.map(() => 1e9);   // metres along the track to the nearest point on the asphalt
      for (let i = 0, last = -1e9; i < p.length; i++) { if (hd[i]) last = arc[i]; near[i] = arc[i] - last; }
      for (let i = p.length - 1, last = 1e9; i >= 0; i--) { if (hd[i]) last = arc[i]; near[i] = Math.min(near[i], last - arc[i]); }
      for (const kind of [0, 1]) {
        const o = out[kind], M = MS[kind];
        let prev = -1;   // index of the last pair of vertices of the current run (a run ends where a street layer covers the track, or where the other surface takes over)
        for (let i = 0; i < p.length; i++) {
          // the earth runs up to the first vertex of the mouth, and the mouth from its last vertex on the earth side up to the asphalt
          const isMouth = !hd[i] && near[i] <= MOUTH, inRun = hd[i] ? false : kind === 1 ? isMouth || (i > 0 && !hd[i - 1] && near[i - 1] <= MOUTH) || (i + 1 < p.length && !hd[i + 1] && near[i + 1] <= MOUTH) : !isMouth || (i > 0 && !hd[i - 1] && near[i - 1] > MOUTH) || (i + 1 < p.length && !hd[i + 1] && near[i + 1] > MOUTH);
          if (!inRun) { prev = -1; continue; }
          const [tx, tz] = tan[i];
          const lx = p[i][0] + tz * hw, lz = p[i][1] - tx * hw, rx = p[i][0] - tz * hw, rz = p[i][1] + tx * hw, v = o.P.length / 3;
          o.P.push(lx, groundY(lx, lz) + 0.17, lz, rx, groundY(rx, rz) + 0.17, rz);
          if (kind) o.UV.push(lx / M, lz / M, rx / M, rz / M);
          else o.UV.push(0, arc[i] / M, 1, arc[i] / M);
          const k = 0.88 + 0.12 * Math.sin(i * 1.7 + p[i][0] * 0.05), c = kind ? MOUTH_COL : TRACK_COL;
          o.Cc.push(c.r * k, c.g * k, c.b * k, c.r * k, c.g * k, c.b * k);
          if (prev >= 0) o.I.push(prev, prev + 1, v, prev + 1, v + 1, v);   // strip quads: vertices come in left/right pairs along each run (wound counter-clockwise seen from above)
          prev = v;
        }
      }
      if (sliceOver()) yield;
    }
    if (!out[0].I.length && !out[1].I.length) return null;
    yield;
    const g = new THREE.Group(); let tris = 0;
    if (out[0].I.length && !trackMat) trackMat = new THREE.MeshStandardMaterial({ map: canvasTex(128, paintTrack, MS[0]), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    mouthMat = mouthMat || new THREE.MeshStandardMaterial({ map: GROUND_TEX.asphalt, vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    for (const kind of [0, 1]) {
      const o = out[kind]; if (!o.I.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.P), 3));
      // All the track normals are (0,1,0). Four aligned bytes keep that
      // direction exactly, without a temporary JS number array.
      const normals = new Uint8Array(o.P.length / 3 * 4);
      for (let i = 1; i < normals.length; i += 4) normals[i] = 255;
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.Cc), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(o.UV), 2));
      geo.setIndex(new THREE.BufferAttribute(o.P.length / 3 < 65536 ? new Uint16Array(o.I) : new Uint32Array(o.I), 1));
      const m = new THREE.Mesh(geo, kind ? mouthMat : trackMat); m.receiveShadow = true; m.name = kind ? 'track_mouths' : 'tracks';
      if (!kind && trailVertices) m.userData.trailVertices = trailVertices;
      g.add(m); tris += o.I.length / 3;
    }
    g.userData.tris = tris;
    return g;
  }

  // ---------- trees: cheap instanced pines in forest areas, a few in parks (full-detail tiles only) ----------
  const hash2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  function* buildTrees(t) {
    const d = t.data, areas = (d.areas || []).filter(a => a.k === 'forest' || a.k === 'green').map(a => {
      const pts = pairs(a.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      return { pts, x0, z0, x1, z1, p: woodRate(a.k, x1-x0, z1-z0, t.i, t.j) };
    });
    const cemOn = cemTile(t.i * T, t.j * T, (t.i + 1) * T, (t.j + 1) * T);   // one of the big cemeteries reaches into this tile
    if (!areas.length && !cemOn) return null;
    // building footprints (bbox grid), so no tree grows through a house
    const BC = 30, bg = new Map();
    for (const b of d.buildings) {
      const pts = pairs(b.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      const e = { pts, x0, z0, x1, z1 };
      for (let cx = Math.floor(x0 / BC); cx <= Math.floor(x1 / BC); cx++) for (let cz = Math.floor(z0 / BC); cz <= Math.floor(z1 / BC); cz++) { const k = cx * 100003 + cz; let l = bg.get(k); if (!l) bg.set(k, l = []); l.push(e); }
      if (sliceOver()) yield;
    }
    const inBld = (x, z) => { const l = bg.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)); if (!l) return false; for (const e of l) if (x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && inPoly(e.pts, x, z)) return true; return false; };
    // no trunk of a wood or of a cemetery row stands on the drawn carriageway, the neighbours' asphalt counted (src/props/tree-road.js)
    const cw = tileCarriageway(t), onRd = (x, z) => cw.count > 0 && cw.near(x, z, 2);
    // Pack the nine consumed values directly. The old temporary matrices
    // were composed, cloned, decomposed and discarded for every tree.
    const stands = [[],[],[]], rows = [[],[],[],[]], MAX = 1400;
    let count = 0;
    function record(bucket, kind, x, z, scale, row) {
      const yaw = hash2(x, z + 9.1) * 6.28;
      // Preserve the previous quaternion decomposition's wrap point.
      const angle = yaw > 4 * Math.PI / 3 ? yaw - 2 * Math.PI : yaw;
      const v = (row ? .82 : .78) + hash2(x - 5.5, z + 2.2) * (row ? .3 : .4);
      bucket[kind].push(kind, x, groundY(x,z) - .1, z, angle, scale,
        v * (1 + hash2(z,x) * (row ? .1 : .12)),
        v * (.96 + hash2(z,z) * (row ? .08 : .1)), v * (row ? .92 : .9));
      count++;
    }
    // The wood closes over its roads (Viale Diana: a tunnel of oaks): a tree every 7 to 9 m on both sides of a road that runs through a wood, big enough for the crowns to meet over the carriageway. The trunks stay 2.2 m clear of the asphalt.
    const wooded = (x, z) => { for (const a of areas) if (a.p > 0 && x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && inPoly(a.pts, x, z)) return true; return false; };
    for (const r of d.roads || []) {
      if (r.k !== 'tertiary' && r.k !== 'secondary' && r.k !== 'primary' && r.k !== 'unclassified' && r.k !== 'residential' && r.k !== 'service') continue;
      const rp = pairs(r.p), half = (r.w || 6) / 2;
      for (let i = 0; i < rp.length - 1; i++) {
        const a = rp[i], b = rp[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1) continue;
        const nx = -dz / L, nz = dx / L;
        for (let qd = hash2(a[0], a[1]) * 7; qd < L; qd += 6.8 + hash2(a[0] + qd, a[1]) * 2.6) {
          for (const sd of [-1, 1]) {
            const off = half + 2.2 + hash2(qd * 1.7 + sd, a[1] * 0.3) * 2.6, x = a[0] + dx * qd / L + nx * sd * off, z = a[1] + dz * qd / L + nz * sd * off;
            if (x < t.i * T || x >= (t.i + 1) * T || z < t.j * T || z >= (t.j + 1) * T || !wooded(x, z)) continue;
            if (maskAt(x, z, 'hard') === true || onRd(x, z) || inBld(x, z) || treeCleared(x, z) || propBlocked(x, z, 1.6, true) || count >= MAX) continue;
            const kind = woodKind(x, z, zoneAt(x,z,'',1e9), true);
            const scale = (kind >= 2 ? 1.5 : 1.15) + hash2(x + 1.9, z + 4.2) * .45;
            record(rows, kind, x, z, scale, true);
          }
        }
      }
      if (sliceOver()) yield;
    }
    for (const dense of raveWoodTile(t.i * T, t.j * T, T) ? [false, true] : [false]) for (let gz = t.j * T; gz < (t.j + 1) * T; gz += dense ? 7 : WOOD_STEP) {   // (dense: a second, finer planting round the clearing of the rave, src/events/rave-ground.js raveWood)
      for (let gx = t.i * T; gx < (t.i + 1) * T; gx += dense ? 7 : WOOD_STEP) {
        const x = woodX(gx, gz, dense ? 7 : WOOD_STEP), z = woodZ(gx, gz, dense ? 7 : WOOD_STEP);
        if (dense && hash2(x * 2.1 - 1.3, z * 1.7 + 0.4) > raveWood(x, z)) continue;
        let pr = 0;
        for (const a of areas) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && a.p > pr && inPoly(a.pts, x, z)) pr = a.p;
        if (pr === 0 || woodDensity(x,z) > pr) continue;
        if (maskAt(x, z, 'hard') === true || onRd(x, z) || inBld(x, z) || treeCleared(x, z) || propBlocked(x, z, 1.6, true)) continue;   // (the dance floor of the rave and its track keep clear, src/events/rave-ground.js)
        if (count >= MAX) break;
        record(stands, woodKind(x, z, zoneAt(x,z,'',1e9)), x, z, woodScale(x,z), false);
        if (sliceOver()) yield;
      }
    }
    if (!count && !cemOn) return null;
    // The woods are drawn by the props job of the tile (src/props/props.js), with the species shapes and the three levels every other tree has: this only decides where they stand.
    // t.woodTrees: nine numbers a tree: species (0 Aleppo pine, 1 stone pine, 2 holm oak, 3 holm oak b, 4 to 7 the palms, 8 and 9 the cypress slim and broad, 10 the ficus), x, y, z, yaw, scale, tint r, g, b
    const out = [];
    for (const bucket of [...stands, ...rows]) out.push(...bucket);
    if (cemOn) out.push(...cemCypresses(t.i * T, t.j * T, (t.i + 1) * T, (t.j + 1) * T, (x, z) => maskAt(x, z, 'hard') === true || onRd(x, z) || inBld(x, z) || treeClearedBase(x, z) || propBlocked(x, z, 1.6, true)));   // the cypress rows of the cemeteries (src/props/cemetery-props.js)
    t.woodTrees = Float32Array.from(out);
    return null;
  }

  // ---------- fetching ----------
  function fetchTile(t) {
    if (t.fetchP) return t.fetchP;
    t.fetchP = new Promise(res => { t.fetchRes = res; });
    pending.push(t);
    return t.fetchP;
  }
  function pump() {
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i].want === 0) { const t = pending[i]; pending.splice(i, 1); t.fetchP = null; t.fetchRes(); }
    while (inflight < CFG.conc && pending.length) {
      let bi = 0; for (let i = 1; i < pending.length; i++) if (pending[i].pd < pending[bi].pd) bi = i;
      const t = pending.splice(bi, 1)[0]; inflight++;
      // (the production build serves the .bin twin through a fetch shim, tools/build/runtime/loader.js: always go through r.json())
      take(url('tiles/' + t.id + '.json')).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); stat.bytes += +r.headers.get('content-length') || 0; return r.json(); }).then(d => {
        // Verified paved parking joins the existing street geometry and surface masks.
        if (d.signage?.asphalt?.length && d.streets) {
          d.streets.asphalt = (d.streets.asphalt || []).concat(d.signage.asphalt);
        }
        addCarParks(d, t.id);   // tarmac car parks round the Liceo Cannizzaro (src/city/roof-fix-aerial.js)
        // Apply reviewed joins before collision, low and full geometry.
        // Skip stale pairs if an older world tile was cached on the phone.
        const joins = ROOF_PAIRS[t.id];
        if (joins) for (const [id, wingId, roof, top, base, wingBase, n, m] of joins) {
          const target = d.buildings.find(b => b.id === id);
          const wing = d.buildings.find(b => b.id === wingId);
          if (target?.r !== roof || wing?.r !== top || target.g !== base || wing.g !== wingBase ||
              target.p.length !== n || wing.p.length !== m || target.split || wing.split || target.parts || wing.parts) continue;
          target.r = top;
          target.h = top - base;
        }
        t.data = d; stat.fetched++;
        if (t.i === 0 && t.j === -1 && d.buildings) mergeMarinaBlock(d.buildings);
        dropTwins(d);   // before anything is built from it
        roughShore(d);   // the Costa Sud's beach and park polygons become dry ground (src/city/rough-shore.js)
        applyDistrictHeights(d); // low and full detail agree on storeys, no height pop on LOD swap
        prepareTile(t);
      }).catch(e => { t.failed = true; stat.errors++; console.warn('[world] tile', t.id, e); })
        .finally(() => { inflight--; t.fetchP = null; t.fetchRes(); pump(); });
    }
  }
  // ---------- ground colours relative to the city's own (tile.gt): two 27 x 27 grids of 20 m cells (the outer ring is the neighbours', so colours meet at a tile border), two hex digits a cell: lightness, warmth ----------
  const GT_STEP = { t: 0.04, a: 0.015 }, _gt = new THREE.Color();
  // The asphalt takes the hard-surface tint of the orthophotos, but lightened by at most ASPH_LIGHT: a cell whose "asphalt" pixels are dust, a bare verge or a sunlit
  // concrete apron reads the top of the scale (digit f, 6 % of all cells, x1.37), and a whole carriageway came out pale beige with its white lines lost on it (nw13, the A29
  // and Via Nazionale at Isola; the photo's asphalt is mid grey). Darker cells and the warmth are kept as they are.
  const ASPH_LIGHT = 1.05;
  // Apply once as street geometry is built, using the existing colour
  // attribute. Keep open streets neutral and sheltered paving slightly cool.
  function streetTint(t, layer) {
    if (layer !== 'asphalt' && layer !== 'raised' && layer !== 'paving') return null;
    const fn = tintFn(t,'a'), field = t.pvf, asphalt = layer === 'asphalt';
    if (field && !field.shade) field.shade = wallShade(field);
    if (!fn && !field) return null;
    return (x,z) => {
      const c = fn ? fn(x,z) : _gt.setRGB(1,1,1);
      if (asphalt && c.g > ASPH_LIGHT) c.multiplyScalar(ASPH_LIGHT/c.g);
      if (field) {
        const k = paveAt(field,field.shade,x,z) * (asphalt ? .003 : 1/255);
        c.r *= 1-k; c.g *= 1-k*.89; c.b *= 1-k*.68;
      }
      return c;
    };
  }
  // the land cover and the landmarks' paving as flat numbers for the pool (src/city/terrain-task.js); a tile's cover is flattened once
  const flatPoly = pts => { const f = new Float64Array(pts.length * 2); for (let i = 0; i < pts.length; i++) { f[i * 2] = pts[i][0]; f[i * 2 + 1] = pts[i][1]; } return f; };
  const tintFlat = t => t.tintFlat || (t.tintFlat = t.tint.map(a => ({ x0: a.x0, z0: a.z0, x1: a.x1, z1: a.z1, s: a.s, cover: a.cover, col: { r: a.col.r, g: a.col.g, b: a.col.b }, poly: flatPoly(a.pts) })));
  const pavezFlat = p => p.flat || (p.flat = { x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, poly: flatPoly(p.pts) });
  // The rings of a tile's buildings, its pavement and square polygons and its drivable roads, as flat arrays for the pool's field maker (src/city/terrain-task.js): made once for a tile's data and kept
  // (made again if the list of buildings has been replaced since, see dropTwins). The tile and its eight neighbours go in a task.
  const flatRings = list => {
    let m = 0; for (const p of list) m += p.length;
    const xy = new Float64Array(m), off = new Int32Array(list.length + 1), bb = new Float64Array(list.length * 4); let k = 0;   // bb: low x, high x, low z, high z of each
    list.forEach((p, q) => {
      let lx = 1e9, hx = -1e9, lz = 1e9, hz = -1e9;
      for (let i = 0; i < p.length; i += 2) { const x = p[i], z = p[i + 1]; if (x < lx) lx = x; if (x > hx) hx = x; if (z < lz) lz = z; if (z > hz) hz = z; xy[k++] = x; xy[k++] = z; }
      off[q + 1] = k; bb[q * 4] = lx; bb[q * 4 + 1] = hx; bb[q * 4 + 2] = lz; bb[q * 4 + 3] = hz;
    });
    return { xy, off, bb };
  };
  // the rings (or road lines) whose box touches a box: all the field maker looks at (it drops the others at once), so a task carries the strip of each neighbour that matters, not the neighbour
  const ringsIn = (o, x0, x1, z0, z1) => {
    const keep = []; let m = 0;
    for (let r = 0; r + 1 < o.off.length; r++) { const q = r * 4; if (o.bb[q + 1] < x0 || o.bb[q] > x1 || o.bb[q + 3] < z0 || o.bb[q + 2] > z1) continue; keep.push(r); m += o.off[r + 1] - o.off[r]; }
    const xy = new Float64Array(m), off = new Int32Array(keep.length + 1); let k = 0;
    keep.forEach((r, q) => { xy.set(o.xy.subarray(o.off[r], o.off[r + 1]), k); k += o.off[r + 1] - o.off[r]; off[q + 1] = k; });
    return { xy, off };
  };
  const flatData = new WeakMap();
  function* flatOf(d) {   // a step between rings: a tile's lists are a few milliseconds of work, nine of them at once were a frame of a quarter of a second on a slow phone
    let f = flatData.get(d); if (f && f.bref === d.buildings) return f;
    const b = [], st = [], rd = [];
    if (d.buildings) { let q = 0; for (const bd of d.buildings) { if (bd.yb) continue; b.push(bd.p); if (bd.holes) for (const h of bd.holes) b.push(h); if ((++q & 127) === 0 && sliceOver()) yield; } }
    if (d.streets) for (const l of ['raised', 'paving']) for (const poly of d.streets[l] || []) st.push(poly[0]);
    if (d.roads) for (const r of d.roads) { if (r.tn || r.br || !DRIVABLE.has(r.k) || r.k === 'service' || !r.p) continue; rd.push(r.p); }
    f = { bref: d.buildings, b: flatRings(b), s: flatRings(st), r: flatRings(rd) }; flatData.set(d, f); return f;
  }
  const neighbourData = t => { const ds = []; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const o = di === 0 && dj === 0 ? t : tiles.get(nk(t.i + di, t.j + dj)); ds.push((o && o.data) || cache.get(nk(t.i + di, t.j + dj)) || null); } return ds; };
  function* fieldsPayload(t, ds) {
    const rings = [], roads = [], bx0 = t.i * T - PV_M, bz0 = t.j * T - PV_M, bx1 = bx0 + (PV_N - 1) * PV_C, bz1 = bz0 + (PV_N - 1) * PV_C;   // the box of the paving field (the road field's is inside it)
    for (const d of ds) {
      const f = d ? yield* flatOf(d) : null;
      rings.push(f ? { b: ringsIn(f.b, bx0, bx1, bz0, bz1), s: ringsIn(f.s, bx0, bx1, bz0, bz1) } : null); roads.push(f && d.roads ? ringsIn(f.r, bx0, bx1, bz0, bz1) : null);
    }
    return { T, i: t.i, j: t.j, rings, roads };
  }
  function tintFn(t, grp) { // -> (x, z) -> Color multiplier (shared object), or null
    const g = t.gt && t.gt[grp]; if (!g) return null;
    const x0 = t.i * T, z0 = t.j * T, st = GT_STEP[grp];
    return (x, z) => {
      const fx = Math.max(0, Math.min(25.999, (x - x0) / 20 + 0.5)), fz = Math.max(0, Math.min(25.999, (z - z0) / 20 + 0.5)), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = (j * 27 + i) * 2;
      const l = (g[k] * (1 - tx) + g[k + 2] * tx) * (1 - tz) + (g[k + 54] * (1 - tx) + g[k + 56] * tx) * tz, w = (g[k + 1] * (1 - tx) + g[k + 3] * tx) * (1 - tz) + (g[k + 55] * (1 - tx) + g[k + 57] * tx) * tz;
      const f = Math.exp((l - 8) * 0.045), dw = (w - 8) * st;
      return _gt.setRGB(Math.min(1.45, f * Math.exp(dw / 2)), f, Math.min(1.45, f * Math.exp(-dw / 2)));
    };
  }
  const nearGrid = (t, d) => { if (d.near) { t.nearS = gridSampler(d.near); t.nearStep = d.near.s; t.benched = !!d.near.bench; } };
  function prepareTile(t) {
    const d = t.data;
    nearGrid(t, d);
    // Francia is an open station canopy. Retire the generic extrusion
    // before building low detail, rooftop landings and footprint walls.
    if (t.i === -7 && t.j === -9 && d.buildings) d.buildings = d.buildings.filter(b => b.id !== 'w701664485');
    correctA19(d);
    registerStructs(d, t.k); registerQuays(d, t.k);
    // roofs without walls (building=roof) are not buildings: src/buildings/canopies.js draws them, and nothing treats them as solid
    if (d.buildings && !d.canopies) { d.canopies = d.buildings.filter(b => b.t === 'roof'); if (d.canopies.length) d.buildings = d.buildings.filter(b => b.t !== 'roof'); }
    // A small building that stands in an open cutting (its outline crosses the walls: the bakery across the mouth of the Via Spadolini underpass) is not built:
    // its walls went down to the trench floor and closed the road. Big ones stay (a corner over the wall's top is the lesser evil).
    if (d.buildings && d.structs && d.structs.length) d.buildings = d.buildings.filter(b => {
      const q = b.p, m = q.length / 2; let hit = 0, ar = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < m; i++) { const j = (i + 1) % m; ar += q[2 * i] * q[2 * j + 1] - q[2 * j] * q[2 * i + 1]; x0 = Math.min(x0, q[2 * i]); x1 = Math.max(x1, q[2 * i]); z0 = Math.min(z0, q[2 * i + 1]); z1 = Math.max(z1, q[2 * i + 1]); }
      if (Math.abs(ar) / 2 > 600 || !cutTouches(x0, z0, x1, z1)) return true;
      for (let i = 0; i < m && hit < 2; i++) { const j = (i + 1) % m, l = Math.hypot(q[2 * j] - q[2 * i], q[2 * j + 1] - q[2 * i + 1]), n = Math.max(1, Math.ceil(l / 2)); for (let k = 0; k < n && hit < 2; k++) if (inOpenCut(q[2 * i] + (q[2 * j] - q[2 * i]) * k / n, q[2 * i + 1] + (q[2 * j + 1] - q[2 * i + 1]) * k / n)) hit++; }
      return hit < 2;
    });
    t.yards = decodeYards(d.yg);   // the measured ground of the yards and lots (src/city/yard-ground.js)
    t.gt = d.gt ? { t: decodeTint(d.gt.t), a: decodeTint(d.gt.a) } : null;   // relative ground colours from the orthophotos (tools/colours.py)
    t.urban = Math.min(1, (d.buildings.length) / 160) * 0.8;
    t.tint = (d.areas || []).filter(a => COVER[a.k]).sort((a, b) => COVER[a.k][2] - COVER[b.k][2]).map(a => {
      const pts = pairs(a.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      return { pts, x0, z0, x1, z1, col: COVER[a.k][0], s: COVER[a.k][1], cover: a.k };
    });
  }
  function* ensureData(t) {
    if (t.data) return true;
    const c = cache.get(t.k);
    if (c) { cache.delete(t.k); t.data = c; if (t.tint === null) prepareTile(t); return true; } // a tile released earlier comes back without its near grid and tint
    if (t.failed) return false;
    yield fetchTile(t);
    return !!t.data;
  }
  // What a tile's full detail takes from the eight tiles round it: their ground along the border and under whatever stands across it (a near grid once the tile's data is in, the city's coarse grid until
  // then), and their buildings, pavements and roads for the paving and road fields of its terrain (their parsed data, which is parked in a list of CFG.keepData and dropped from it). Which of those were
  // there hung on the order things had arrived in: two loads of one place came out with the border row of the terrain up to 5 m apart and with other paving along the border. So full detail waits for
  // the data of the tiles round it and builds from that (t.nb, in neighbourData's order, held until the build is over). A tile outside the ring, or one whose file failed, counts as before: no data,
  // the coarse grid.
  // And the raised ground (pavements, medians) of the tiles round it that are getting their full detail as well: a tram rail, a kerb's lamp or a bin by the border stands 15 cm higher on a pavement of the
  // next tile, which it only knew of if that tile's mask had been drawn first. Each tile draws its own mask, then waits here for the others': none of them waits before its own, so they cannot hold
  // each other up, and the wait is looked at again whenever a mask is done, a tile goes or the budget is shared out anew.
  let maskP = null, maskGo = null;
  const maskKick = () => { if (maskGo) { const go = maskGo; maskP = maskGo = null; go(); } };
  function* neighbourMasks(t) {
    for (;;) {
      let open = false;
      for (let di = -1; di <= 1 && !open; di++) for (let dj = -1; dj <= 1; dj++) { const n = (di || dj) && tiles.get(nk(t.i + di, t.j + dj)); if (n && !n.dead && !n.failed && n.want === 2 && n.lod < 2 && !n.masked) { open = true; break; } }
      if (!open || t.want < 2) return;
      if (!maskP) maskP = new Promise(res => { maskGo = res; });
      yield maskP;
    }
  }
  function* neighbourGround(t) {
    const ds = neighbourData(t), ns = [];   // what is here now is kept from here on: the list of parked data turns over while the rest is waited for
    for (let di = -1, q = 0; di <= 1; di++) for (let dj = -1; dj <= 1; dj++, q++) { const n = (di || dj) && tiles.get(nk(t.i + di, t.j + dj)); if (n && !ds[q] && !n.dead && !n.failed && n.want !== 0) { ns.push([n, q]); fetchTile(n); } }   // all asked for at once
    if (ns.length) pump();
    for (const [n, q] of ns) { if (!n.dead && n.want !== 0) yield* ensureData(n); ds[q] = n.data || cache.get(n.k) || null; }   // (one that had its low detail already is parked again by ensureTask)
    for (let q = 0; q < 9; q++) if (!ds[q]) { const n = tiles.get(nk(t.i + ((q / 3) | 0) - 1, t.j + q % 3 - 1)); ds[q] = (n && n.data) || null; }   // one that came in on its own meanwhile
    for (let q = 0; q < 9; q++) { const n = q !== 4 && ds[q] && tiles.get(nk(t.i + ((q / 3) | 0) - 1, t.j + q % 3 - 1)); if (n && !n.nearS && !n.dead && n.want !== 0) nearGrid(n, ds[q]); }   // a tile left and come back to has its data parked and no near grid yet: what stands across the border was built on the coarse ground
    ds[4] = null; t.nb = ds;   // (its own is t.data, see terrainMesh)
  }
  function stash(t) { // park the parsed tile in the LRU instead of holding it
    if (!t.data) return;
    cache.delete(t.k); cache.set(t.k, t.data); t.data = null;
    while (cache.size > CFG.keepData) cache.delete(cache.keys().next().value);
  }

  // ---------- LOD stages ----------
  function* buildLow(t) {
    if (t.want === 0) return;
    t.stage = 'shape'; yield* computeShape(t);
    t.stage = 'terrain'; yield* place(t, 'terrain', yield* terrainMesh(t, 2));
    yield;
    const g = new THREE.Group(); t.stage = 'streetsLow';
    yield* streetsIter(t.data.streets, g, { gardens: gardenTile(t.i, t.j, T), renderer, layers: ['asphalt', 'paving', 'sand', 'water'], curbs: false, offset: true, drape: 18, fine: t.benched, ground: groundFor(t), chunk: 0, density: densOf(t), fast: fastIndex(t.data.roads), tint: l => streetTint(t,l) });
    t.pvf = null;
    if (t.want === 0) { disposeObj(g); return; }
    yield* place(t, 'streets', g);
    t.stage = 'bldLow'; const low = yield* lowBuildings(t);
    if (t.want === 0) { disposeObj(low); return; }
    const farShown = farCity && !Q.has('nofade') && !farHidden.has(t.k) && farCity.fadeTile(t.k, 0.001);
    yield* place(t, 'bldLow', low);
    if (farShown && t.parts.bldLow === low) { const a = { value: 0.001 }; startFade(t, { a, far: true, hf: beginFade(low, 1, a), hl: null }); }
    t.stage = 'treeFar'; { const tf = Q.has('notreefar') ? null : yield* buildFarTrees(t, zoneAt, (i, j) => world.tileData(i, j)); if (t.want === 0) { if (tf) disposeObj(tf); return; } if (tf) { tf.userData.fade.value = t.treesReal ? 0 : 1; yield* place(t, 'treeFar', tf); } }   // (the tile's trees as blobs until its own stand: src/props/treefar.js)
    t.lod = 1; stat.built++;
  }
  function* buildFull(t) {
    t.hasFull = true;
    t.stage = 'physics'; yield* registerPhysics(t);
    if (t.want < 2) return;
    t.stage = 'masks'; yield* buildRaised(t); t.masked = true; maskKick();
    if (t.want < 2) return;
    t.stage = 'masksRound'; yield* neighbourMasks(t);
    if (t.want < 2) return;
    // Cover the dredged ground before revealing it, including during
    // sliced uploads. A downgrade keeps the deck until coarse land returns.
    t.stage = 'quays';
    if (!t.parts.quays && tileQuays(t.k)) {
      const qg = buildQuayMeshes(t.k);
      if (qg) yield* place(t, 'quays', qg);
    }
    if (t.want < 2) return;
    t.stage = 'terrainFull'; const terrain = yield* terrainMesh(t, 1);
    // Sample before GPU upload releases the position buffer.
    const trails = hillPaths(t.data);
    let foot;
    if (trails?.length && !terrain.userData.cut) {
      foot = trackStrip();
      yield* appendHillPaths(trails, terrain.geometry.attributes.position.array, t.i*T, t.j*T, foot, sliceOver);
    }
    t.stage = 'structures'; yield* prepareTileStructures(t.k);
    t.stage = 'terrainPlace'; yield* place(t, 'terrain', terrain);
    t.stage = 'structureReveal';
    onTileFull(t.k);   // (the tunnels' walls and portals at once: this terrain is cut away under them)
    yield;
    const lmSkip = cityIn(t).flatMap(l => l.skipIds || []);
    t.detCells = null;
    t.buildingJob = planTile(t.data, lmSkip.length ? new Set([...ctx.skip, ...lmSkip]) : ctx.skip);
    const g = new THREE.Group(); t.stage = 'streetsHi';
    yield* streetsIter(t.data.streets, g, { gardens: gardenTile(t.i, t.j, T), renderer, layers: ['raised', 'median', 'verge', 'green'], curbs: true, offset: true, drape: 9, fine: t.benched, ground: groundFor(t), chunk: 0, density: densOf(t), fast: fastIndex(t.data.roads), tint: l => l === 'green' ? tintFn(t, 't') : streetTint(t,l) });
    yield* foroPath(g, t.i, t.j, T, groundFor(t));
    t.pvf = null;
    if (t.want < 2) { disposeObj(g); return; }
    yield* place(t, 'streetsHi', g);
    t.stage = 'paint'; {
      const aoi = D.streets && D.streets.aoi, inC = aoi ? (x, z) => x > aoi[0] && x < aoi[2] && z > aoi[1] && z < aoi[3] : null; // the centro's paint is src/roads/roadwear.js
      const items = (t.data.props || {}).items || [];
      const crossings = items.filter(i => i.k === 'crossing').concat(t.data.signage?.crossings || []);
      // the zebras at the mouths of side streets: decided before the paint, which leaves them clear; src/props/props.js draws them (its tile seed, seed3 + 4241)
      t.sideZebras = yield* sideZebrasIter(t.data.roads, { streets: t.data.streets, buildings: t.data.buildings, crossings, raised, seed: 4242 + t.i * 7919 + t.j * 104729 + 4241 });
      const mk = yield* roadMarksIter(t.data.roads, crossings, inC, { streets: t.data.streets, signals: items.filter(i => i.k === 'signal'), zebras: t.sideZebras, laneMarks: (t.data.signage && t.data.signage.laneMarks) || [], controls: (t.data.signage && t.data.signage.controls) || [] });
      if (t.want < 2) { if (mk) disposeObj(mk); return; }
      if (mk) yield* place(t, 'paint', mk);
    }
    t.stage = 'fences'; { const fg = yield* buildFences(cityIn(t).reduce((f, l) => l.clearFences ? l.clearFences(f) : f, t.data.fences), t.k, t.data); if (t.want < 2) { if (fg) disposeObj(fg); dropFences(t.k); return; } if (fg) yield* place(t, 'fences', fg); }   // (a landmark may leave out the fences across its way in: the stadium's gate)
    t.stage = 'tram'; { const tg = buildTram(t.data.tram, t.k); if (tg) yield* place(t, 'tram', tg); }
    t.stage = 'tracks'; { const tr = yield* buildTracks(t, foot); foot = null; if (tr) yield* place(t, 'tracks', tr); }
    if (t.want < 2) return;
    t.woodTrees = null; t.stage = 'trees'; { const tg = yield* buildTrees(t); if (tg) yield* place(t, 'trees', tg); }
    if (t.want < 2) return;
    t.stage = 'bldFull'; const bg = new THREE.Group(), lms = cityIn(t);
    const occ = hooks.occ?.begin(t);   // the lean renderer: the building solids of this tile become its occluder grid (src/render/engine-lean.js)
    const tctx = lms.length || occ ? { ...ctx, skip: new Set([...ctx.skip, ...lms.flatMap(l => l.skipIds || [])]), onSolid: occ?.add } : ctx;
    t.stage = 'bldFull:iter'; yield* buildBuildingsIter(tctx, t.data, bg, { detail: NOMID ? 'all' : 'off', plan: t.buildingJob });   // (the detail of the buildings is a pass of its own, buildDetail, when the camera is near)
    t.stage = 'bldFull:canopy';
    if (typeof location !== 'undefined' && location.search.includes('canopies')) try { const cg = buildCanopies(t.data.canopies, t.data.roads); if (cg) bg.add(cg); } catch (e) { console.error('[world] canopies', e); }
    t.stage = 'bldFull:free'; freeAfterUpload(bg);   // (the landmark models added next keep their arrays: src/player/camera-clear.js reads them)
    // While the landmarks are still being built, let the renderer upload
    // one ordinary facade at a time. These meshes already use world coords.
    if (lms.length && hooks.occ?.stageFacade && !Q.has('coldFacades')) {
      for (const m of bg.children) {
        if (!m.isMesh || m.isInstancedMesh || !m.geometry.attributes.aLayer) continue;
        tileBounds(m.geometry);
        hooks.occ.stageFacade(t, m);
        if (sliceOver()) yield;
      }
    }
    t.stage = 'bldFull:lm'; for (const l of lms) { // landmark models standing in for those generic buildings
      // a model reads the ground under its whole footprint: wait (8 s at most) for the tiles round it that are on their way, so it stands on the streamed ground and not on the far grid
      for (let t0 = performance.now(); t.want >= 2 && performance.now() - t0 < 8000 && lmNeighboursPending(l);) yield new Promise(r => setTimeout(r, 200));
      try {
        const farSite = Math.hypot(l.x - focus.x, l.z - focus.z) > CFG.viewNear + l.radius ? l : null;
        let o, ms = 0;
        if (l.buildSteps) {
          const job = l.buildSteps(ctx);
          for (;;) {
            const start = performance.now(), step = buildLater(() => job.next(), farSite);
            ms += performance.now() - start;
            if (step.done) { o = step.value; break; }
            yield;
            if (t.want < 2) { disposeObj(bg); return; }
          }
        } else {
          const start = performance.now();
          o = buildLater(() => l.build(ctx), farSite);
          ms = performance.now() - start;
        }
        (stat.lm = stat.lm || []).push([l.name, +ms.toFixed(1)]);
        if (o) o.userData.footSite = l.name;
        if (occ && o?.occluders) for (const [flat, roof] of o.occluders) occ.add(flat, null, roof);
        if (o?.breakables) (bg.breakables ||= []).push(...o.breakables);
        if (o) { bg.add(o); if (o.userData.palms) { const pl = o.userData.palms, n = pl.length / 5; let cx = 0, cz = 0; for (let i = 0; i < pl.length; i += 5) { cx += pl[i] / n; cz += pl[i + 2] / n; } let rr = 0; for (let i = 0; i < pl.length; i += 5) rr = Math.max(rr, Math.hypot(pl[i] - cx, pl[i + 2] - cz)); (stat.palms ||= []).push([l.name, n, Math.round(cx), Math.round(cz), Math.ceil(rr), Array.from(pl).filter((v, k) => k % 5 === 0 || k % 5 === 2)]); } if (o.userData.palms) t.woodTrees = t.woodTrees ? Float32Array.from([...t.woodTrees, ...offRoad(t, palmRows(o.userData.palms))]) : Float32Array.from(offRoad(t, palmRows(o.userData.palms))); if (o.userData.trees) t.woodTrees = Float32Array.from([...(t.woodTrees || []), ...offRoad(t, Array.from(o.userData.trees))]); if (occ) for (const s of o.userData.solids || []) occ.add(...s); yield; } } catch (e) { console.error('[world] landmark', l.name, e); }   // userData.solids: [flat, holes, roofY] the model stands solid up to, so it hides what is behind it as the generic building did (src/render/engine-lean.js)
    }
    t.stage = 'bldFull:finish'; while (finishNext()) if (sliceOver()) yield;   // welds and nearby textures, one at a time (src/landmarks/lmc-kit.js)
    if (t.want < 2) { disposeObj(bg); return; }
    slimLandmarks(bg);
    t.stage = 'bldFull:place'; yield* place(t, 'bldFull', bg);
    // the low buildings stay under the full ones while these dither in over FADE_S seconds (the two are exact complements, src/render/lodfade.js), and go when it is done: no pop at the swap
    if (t.parts.bldLow && !Q.has('nofade')) { const a = { value: 0.001 }; startFade(t, { a, low: t.parts.bldLow, hf: beginFade(bg, 1, a), hl: beginFade(t.parts.bldLow, 2, a) }); }
    else setPart(t, 'bldLow', null);
    t.lod = 2;
    onTileFull(t.k); emit('full', t);
    if (occ) hooks.occ.end(t, occ);
  }
  // ---------- the detail of the buildings (mid level) ----------
  // A full tile has the buildings' base (walls with windows, roof) from 450 m. Their detail (src/buildings/buildings.js: balconies with rails and clutter, canopies, cables, roof clutter) is a mesh set of its
  // own, part bldDet, built as a second pass over the same buildings (the shape and the random stream are the same, so nothing moves) once the tile is within CFG.rDet of the camera (key: by heading and speed
  // like the full level), and dropped again beyond it. Each of its chunk meshes dithers in and out on its own as the camera comes within detD of it (stepDetail, the same 0.4 s as the fences and railings),
  // so a tile 150 m away does not draw the balconies of its far corner. ?nomid builds all in the one pass as before.
  const NOMID = Q.has('nomid');
  let detD = CFG.rDet;
  // Only the cells (125 m) within detD and a bit of the car are built: the detail of a whole tile was some 40 to 60 MB of balconies in memory for four tiles, most of them never within reach. The bit (DET_AHEAD) is
  // what a cell needs to be ready before the camera is within detD of it; a cell goes DET_KEEP past detD.
  const DET_AHEAD = +Q.get('detahead') || 170, DET_KEEP = DET_AHEAD + 60;
  const cellDist = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
  function cellsDue(t) {   // the cells to build now, null when there are none
    const have = t.parts.bldDet?.userData.cells, r = detD + DET_AHEAD, ax = focus.x + vel.x * 1.5, az = focus.z + vel.z * 1.5; let out = null;
    for (const [k, b] of t.detCells) if (!have?.has(k) && (cellDist(b, focus.x, focus.z) < r || cellDist(b, ax, az) < r)) (out ||= new Set()).add(k);
    return out;
  }
  const detDue = t => !NOMID && t.lod === 2 && t.want === 2 && t.wantDet && !t.detFail && !t.dead && (!t.parts.bldDet || (!t.fade && !!t.detCells && cellsDue(t) !== null));
  function* buildDetail(t) {
    t.stage = 'bldDet';
    const lms = cityIn(t), dctx = lms.length ? { ...ctx, skip: new Set([...ctx.skip, ...lms.flatMap(l => l.skipIds || [])]) } : ctx;   // (the same buildings left out as the base pass left out)
    if (!t.detCells) t.detCells = yield* detailCells(dctx, t.data, t.buildingJob);
    const g = new THREE.Group(), cells = g.userData.cells = cellsDue(t) || new Set(); g.userData.tris = 0;
    if (cells.size) yield* buildBuildingsIter(dctx, t.data, g, { detail: 'only', plan: t.buildingJob, cells });
    if (t.want < 2 || !t.wantDet || t.dead || t.lod < 2) { disposeObj(g); return; }
    freeAfterUpload(g);
    g.traverse(m => { if (m.isMesh) m.visible = false; });   // (stepDetail dithers each chunk in once the camera is within detD of it)
    yield* place(t, 'bldDet', g);
    if (!t.parts.bldDet) t.detFail = true; else countDetail(t);
  }
  // The triangle budget of updateWanted counts the detail of the whole tile, as it was when all of it was built: which tiles are full and which low must not hang on how many cells are up.
  function countDetail(t) {
    const o = t.parts.bldDet; let up = 0, all = 0;
    for (const [k, b] of t.detCells || []) { all += b[4]; if (o.userData.cells.has(k)) up += b[4]; }
    t.tris.bldDet = up ? (o.userData.tris || 0) * all / up : 0;
  }
  function joinDetail(t, g) {
    const o = t.parts.bldDet;
    for (const m of [...g.children]) o.add(m);
    for (const k of g.userData.cells) o.userData.cells.add(k);
    o.userData.tris += g.userData.tris || 0; t.detMs = null; contextDirty = true;
    countDetail(t);
  }
  function dropCells(t, o, x, z) {   // the cells left behind
    for (const k of o.userData.cells) {
      const b = t.detCells?.get(k), r = detD + DET_KEEP; if (!b || cellDist(b, x, z) < r || cellDist(b, focus.x, focus.z) < r) continue;
      const ms = o.children.filter(m => m.userData.cell === k); if (ms.some(m => m.visible)) continue;
      for (const m of ms) { o.userData.tris -= (m.geometry.index ? m.geometry.index.count : 0) / 3; disposeObj(m); }
      o.userData.cells.delete(k); if (ms.length) { t.detMs = null; contextDirty = true; }
      countDetail(t);
      return;   // (one a turn)
    }
  }
  // The three steppers below look at a tile every frame only while one of its meshes is in the middle of a fade; a tile at rest is looked at one frame in four (its turn by its place
  // in the list): the camera barely moves in a frame, and a fade that starts three frames late is the same fade.
  let stepTick = 0;
  function stepDetail(dt, x, z) {
    let n = stepTick;
    for (const t of tiles.values()) {
      const o = t.parts.bldDet; if (!o || t.fade) continue;   // (a tile whose buildings are dithering in or out: its detail waits for the end of it, or goes with them)
      if (!t.detLive && t.detMs && (n++ & 3)) continue;
      const on = t.wantDet && t.lod === 2;
      if (!t.detLive && on && o.userData.cells && (stepTick & 31) === 0) dropCells(t, o, x, z);
      if (!t.detMs) { t.detMs = []; o.traverse(m => { if (m.isMesh) t.detMs.push(m); }); }
      let live = false;
      for (const m of t.detMs) {
        const b = m.geometry.boundingBox; if (!b) continue;   // (the box, not the sphere: a 250 m chunk's sphere reaches 177 m past its middle)
        const dx = Math.max(b.min.x - x, 0, x - b.max.x), dz = Math.max(b.min.z - z, 0, z - b.max.z);
        const radius = detD + (m.userData.fs ? 15 : 0), want = on && radius > 0 && dx * dx + dz * dz < radius * radius;
        if (NOFADE) m.visible = want;
        else { m.visible = fadeStep(m, want, dt, FADE_S) !== 0; if (m.userData.fs) live = true; }
      }
      t.detLive = live;
      if (!on && !live) { t.detMs = null; setPart(t, 'bldDet', null); }
    }
  }
  function settleDetail(d) {   // its chunks are put back on their own material and made solid (or gone), to go in the fade of the full buildings they hang under
    d.traverse(m => { if (m.isMesh) settleFade(m); });
  }

  // the one trunk-off-the-road rule for a tile (src/props/tree-road.js), the neighbours' asphalt counted; rows of nine numbers (species, x, y, z, ...) of t.woodTrees lose the trees that stand within 2 m of the drawn carriageway
  function tileCarriageway(t) {
    const nbA = []; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (di || dj) { const o = tiles.get(nk(t.i + di, t.j + dj))?.data || cache.get(nk(t.i + di, t.j + dj)); if (o?.streets?.asphalt) nbA.push(o.streets.asphalt); }
    return carriageway(t.data.streets?.asphalt, nbA, [t.i * T, t.j * T, (t.i + 1) * T, (t.j + 1) * T]);
  }
  function offRoad(t, rows) {
    const cw = tileCarriageway(t); if (!cw.count) return rows;
    const out = []; for (let i = 0; i + 8 < rows.length; i += 9) if (!cw.near(rows[i + 1], rows[i + 3], 2)) for (let k = 0; k < 9; k++) out.push(rows[i + k]);
    return out;
  }
  // the palms a landmark model asks for (x, y, z, trunk height, yaw) as tree rows of t.woodTrees: species 4 to 7 are the fan palm c, a, b and the date palm b, by trunk height and where it stands
  function palmRows(p) {
    const out = [];
    for (let i = 0; i < p.length; i += 5) {
      const h = p[i + 3], u = Math.abs(Math.sin(p[i] * 12.9898 + p[i + 2] * 78.233) * 43758.5453) % 1, date = u < 0.35 && h >= 6 && h <= 9.5;   // (a date palm is thick and short: only for a short palm, or a tall one would be a fat bare trunk)
      const sp = date ? 7 : h < 8 ? 4 : h < 11 ? 5 : 6, nat = date ? 7.5 : h < 8 ? 6.5 : h < 11 ? 9 : 13;
      out.push(sp, p[i], p[i + 1], p[i + 2], p[i + 4], h / nat, 1, 1, 1);
    }
    return out;
  }
  // Crossfades of a tile's buildings (src/render/lodfade.js), each one an entry { t, a (the ramp, shared by both sides), hf, hl (the handles), ... }:
  //   up    the full buildings dither in over the low ones, which are dropped at the end (low `low`, to drop)
  //   down  the low ones dither in under the full ones, which dither out and are disposed (`kill`, detached from the tile's parts)
  //   far   the low ones dither in while the far boxes of the tile dither out (`far`: farCity.fadeTile), then the boxes are hidden as before
  const NOFADE = Q.has('nofade');
  const fades = [], FADE_S = 0.4, lmLod = createLmLod({ fadeStep, settleFade, fadeS: FADE_S, nofade: Q.has('nofade') });
  function endTileFade(f, done) {
    endFade(f.hf); endFade(f.hl); if (f.t.fade === f) f.t.fade = null;
    const i = fades.indexOf(f); if (i >= 0) fades.splice(i, 1);
    if (f.kill) { root.remove(f.kill); disposeObj(f.kill); }
    if (done && f.low && f.t.parts.bldLow === f.low) setPart(f.t, 'bldLow', null);
    if (f.far && farCity) { refreshContext(); farCity.fadeTile(f.t.k, 0); }
  }
  function startFade(t, f) {
    if (t.fade) endTileFade(t.fade, false);
    f.t = t; f.a = f.a || { value: 0.001 }; f.unseen = UNSEEN.on; t.fade = f; fades.push(f); stat.fadeN = (stat.fadeN || 0) + 1;
    if (f.far) farCity.fadeTile(t.k, f.a.value);
  }
  // the fences and walls of a tile are only drawn within fenceD of the camera (a lower perf rung sets it nearer: world.setFenceDist), dithering out over the same 0.4 s
  let fenceD = 700;
  function stepFences(dt, x, z) {
    let n = stepTick;
    for (const t of tiles.values()) {
      const o = t.parts.fences; if (t.fenceOf !== o) { t.fenceOf = o; t.fenceMs = null; t.fenceLive = false; }   // (as railOf below)
      if (!o) continue;
      if (!t.fenceLive && t.fenceMs && (n++ & 3)) continue;
      if (!t.fenceMs) { t.fenceMs = []; o.traverse(m => { if (m.isMesh) t.fenceMs.push(m); }); }
      const on = rectDist(x, z, t) < fenceD + (t.fenceOn ? 40 : 0);
      t.fenceOn = on;
      let live = false;
      for (const m of t.fenceMs) { m.visible = NOFADE ? on : fadeStep(m, on, dt, FADE_S) !== 0; if (m.userData.fs > 1) live = true; }
      t.fenceLive = live;
    }
  }
  // the mid level of the full buildings: their alpha-tested meshes (the balcony railings and the like, a fifth of a tile's triangles) are only drawn within railD of the camera and dither out beyond it
  let railD = 170;
  function stepRails(dt, x, z) {
    let n = stepTick;
    for (const t of tiles.values()) {
      // the list belongs to one build of the buildings: without this a tile left and come back to kept the old meshes (some 60 MB of arrays after a drive of 4 km and back) and did not hide the new railings far away
      const o = t.parts.bldFull; if (t.railOf !== o) { t.railOf = o; t.railMs = null; t.railLive = false; }
      if (!o || t.fade) continue;
      if (!t.railLive && t.railMs && (n++ & 3)) continue;
      let live = false;
      if (!t.railMs) { t.railMs = []; o.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.material && m.material.alphaTest > 0 && !m.userData.noFade) t.railMs.push(m); }); }   // (not instanced ones: their geometry's sphere is one quad at the origin, not where they stand; it hid the Barbera's crowd)
      for (const m of t.railMs) {
        const b = m.geometry.boundingSphere; if (!b) continue;
        const dx = b.center.x - x, dz = b.center.z - z, d = Math.sqrt(dx * dx + dz * dz) - b.radius;
        m.visible = NOFADE ? d < railD : fadeStep(m, d < railD + (m.userData.fs ? 15 : 0), dt, FADE_S) !== 0;
        if (m.userData.fs > 1) live = true;
      }
      t.railLive = live;
    }
  }
  function stepFades(dt) {
    if (!fades.length) return;
    const k = Math.min(dt, 0.1) / FADE_S;
    for (const f of fades.slice()) { f.a.value += k; if (f.unseen || f.a.value >= 1) endTileFade(f, true); else if (f.far) farCity.fadeTile(f.t.k, f.a.value); }
  }
  function detachFull(t) {   // the full buildings of a tile going down to low stay on screen for the fade
    const o = t.parts.bldFull, d = t.parts.bldDet;
    if (!o || Q.has('nofade')) { setPart(t, 'bldFull', null); setPart(t, 'bldDet', null); t.detMs = null; return null; }
    delete t.parts.bldFull; delete t.tris.bldFull; lmLod.settle(o);
    if (d) { delete t.parts.bldDet; delete t.tris.bldDet; t.detMs = null; settleDetail(d); o.add(d); }   // (the detail dithers out with the base)
    return o;
  }
  function settleFull(t, o) {
    const low = t.parts.bldLow;
    if (!low || t.want === 0) { root.remove(o); disposeObj(o); return; }
    const a = { value: 0.001 }; startFade(t, { a, kill: o, hf: beginFade(low, 1, a), hl: beginFade(o, 2, a) });
  }
  function* downgrade(t) {
    t.buildingJob = null;
    t.stage = 'downgrade';
    if (t.fade) endTileFade(t.fade, false);
    hooks.occ?.drop(t);
    onTileDrop(t.k); emit('drop', t);
    // The downgrade can yield for several frames before startFade owns
    // this group. Keep it reachable by context recovery across those yields.
    t.outgoingFull = detachFull(t);
    setPart(t, 'fences', null); setPart(t, 'tram', null); dropFences(t.k); setPart(t, 'streetsHi', null); setPart(t, 'paint', null); setPart(t, 'tracks', null); t.woodTrees = null;
    unregisterPhysics(t); t.paintMasks = null; t.raised = null; t.hard = undefined; t.sandb = undefined; t.gsegs = null; t.hasFull = false; t.masked = false; t.treesReal = false;   // (the props of the tile go with the drop event: its blobs come back)
    if (t.lod === 2 || t.parts.quays || !t.parts.bldLow || t.parts.terrain?.userData.cut) {
      if (yield* ensureData(t)) {
        if (!t.parts.bldLow) { t.stage = 'downgrade:buildings'; yield* place(t, 'bldLow', yield* lowBuildings(t)); }
        t.stage = 'downgrade:terrain';
        yield* place(t, 'terrain', yield* terrainMesh(t, 2));
        t.pvf = null;
      }
    }
    setPart(t, 'quays', null); disposeQuayMeshes(t.k);
    t.stage = 'downgrade:finish';
    if (t.outgoingFull) {
      settleFull(t, t.outgoingFull);
      t.outgoingFull = null;
    }
    t.lod = 1;
    stash(t);
  }
  function release(t) {
    t.stage = 'release';
    if (t.fade) endTileFade(t.fade, false);
    if (t.outgoingFull) { disposeObj(t.outgoingFull); t.outgoingFull = null; }
    for (const l of CENTRO_LANDMARKS) if (t.parts['lm:' + l.name]) lmPending.add(l);   // built again when the tile comes back
    onTileDrop(t.k); unregisterStructs(t.k); unregisterQuays(t.k); dropFences(t.k); emit('drop', t);
    for (const n of Object.keys(t.parts)) setPart(t, n, null);
    unregisterPhysics(t); t.paintMasks = null; t.raised = null; t.hard = undefined; t.sandb = undefined; t.gsegs = null;
    stash(t);
    t.treesReal = false; t.dead = true; t.nearS = null; t.nearStep = 0; t.benched = false; t.lod = 0; t.hasFull = false; t.nb = null; t.masked = false; maskKick();
    tiles.delete(t.k);
    if (lastG === t) lastG = null; if (lastR === t) lastR = null;
    farHole(t, false);
    contextDirty = true;
  }
  function* process(t) {
    for (;;) {
      const want = t.want;
      if (want !== 2) t.nb = null;
      if (want === 0 || t.lost) { release(t); return; }
      if (t.lod === want && !(want === 1 && t.hasFull)) {
        if (!detDue(t)) { if (want === 1) stash(t); return; }
        if (!(yield* ensureData(t))) return;
        if (t.want === 2 && t.wantDet) yield* buildDetail(t);
        continue;
      }
      if (!(yield* ensureData(t))) { if (t.want === 0) continue; return; }
      if (t.want !== want) continue;
      if (want === 2 && !t.nb) { yield* neighbourGround(t); if (t.want !== want) { t.nb = null; continue; } }   // before the low detail too: its street layers stay under the full detail
      if (t.lod === 0) { yield* buildLow(t); if (t.want !== 2) t.nb = null; continue; }
      if (want === 2 && t.lod < 2) { yield* buildFull(t); t.nb = null; continue; }
      if (want === 1 && (t.lod === 2 || t.hasFull)) { yield* downgrade(t); continue; }
      return;
    }
  }

  // ---------- which tile wants which lod ----------
  function rectDist(x, z, t) {
    const x0 = t.i * T, z0 = t.j * T, dx = Math.max(x0 - x, 0, x - (x0 + T)), dz = Math.max(z0 - z, 0, z - (z0 + T));
    return Math.sqrt(dx * dx + dz * dz);
  }
  // Budget allocation. Every tile in range is always covered: the baked far boxes cost a few hundred triangles and never go away, so
  // a tile that gets nothing better is not a hole. Order of grants: (1) tiles within `guard` of the camera get full detail whatever it
  // costs, because wall collision and the raised-ground mask only exist there; (2) every tile of the low detail ring gets low detail,
  // nearest first, while the budget lasts; (3) full detail goes to the nearest tiles of the full ring, nearest first, until the next one
  // does not fit. Tiles that already have a level get 8 % of slack, so the estimate shifting as real triangle counts come in does not
  // make them flap. The far boxes outside the list count against the budget too (the ring that is not in the list, within the fog).
  const LOW_BEHIND = 650;   // m: low detail within this of the car is not given up for the sake of what is ahead
  function updateWanted(fx, fz) {
    const R = Math.ceil((CFG.rLow + CFG.hyst) / T) + 1, ci = Math.floor(fx / T), cj = Math.floor(fz / T);
    const list = [];
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
      if (!M.tiles[i + '_' + j]) continue;
      const t = getTile(i, j); t.d = rectDist(fx, fz, t); list.push(t);
    }
    list.sort((a, b) => a.d - b.d);
    const inList = new Set(list), inKeys = new Set();
    wantedOnce = true;
    for (const t of tiles.values()) if (!inList.has(t)) { t.want = 0; t.d = rectDist(fx, fz, t); }
    // overview (the title flyover): only the tile under the camera gets full detail, so the budget goes to the low detail ring
    const rFull = world.overview ? 1 : CFG.rFull, guard = world.overview ? 1 : CFG.guard;
    // Heading and speed: full detail is asked for by distance as the car will meet it, not by plain distance. A tile behind the car counts up to three times as far at speed,
    // a tile ahead up to a quarter nearer, so the budget goes to the road in front and the tiles behind give theirs up (the guard ring keeps the ones close round the car).
    const sp = Math.hypot(vel.x, vel.z), sf = world.overview ? 0 : smooth(6, 22, sp), hx = sp > 0.5 ? vel.x / sp : 0, hz = sp > 0.5 ? vel.z / sp : 0;
    CFG.conc = sf > 0.5 ? CFG.concFast : CFG.concBase;   // more tiles in flight at once while the road is coming fast
    let est = 0;
    for (const t of list) {
      inKeys.add(t.k); t.want = 0;
      let key = t.d, lkey = t.d;
      if (sf > 0) {
        const cx = (t.i + 0.5) * T - fx, cz = (t.j + 0.5) * T - fz, a = (cx * hx + cz * hz) / (Math.hypot(cx, cz) + 1);
        const dl = rectDist(fx + hx * sp * 1.5 * sf, fz + hz * sp * 1.5 * sf, t);   // distance from where the car will be in a second and a half at this speed: the road ahead comes first in every queue (the fetches, the builds)
        key = dl * (1 + (a < 0 ? -2 * sf * a : -0.25 * sf * a)); lkey = t.d < LOW_BEHIND ? t.d : t.d * (1 + (a < 0 ? -1.5 * sf * a : 0));   // (a minimal low ring stays round the car, so a U-turn is not into far boxes)
      }   // (lkey: the low ring behind the car shrinks as well, its triangles go ahead)
      t.key = key; t.lkey = lkey;
      // Protect an in-flight upgrade from the same small speed and budget
      // fluctuations as a finished one. Otherwise it can restart every turn.
      t.dw = key < rFull + (t.lod === 2 || t.hasFull ? CFG.hyst : 0) ? 2 : t.d < CFG.rLow + (t.lod >= 1 ? CFG.hyst : 0) ? 1 : 0;
      est += estimate(t, 0);
    }
    if (farCity) est += farCity.trisAround(fx, fz, farRadius(), inKeys);
    if (hills) est += hills.tris();
    for (const t of list) if (t.d < guard) { t.want = 2; est += estimate(t, 2) - estimate(t, 0); }
    // The full ring has a budget of its own: the low detail of the far ring is granted only up to triCap less what the full tiles in front of the car are going to ask (at most fullShare of triCap),
    // so the low tiles, 30 or more of them, no longer eat all of it and leave full detail the two to seven tiles that were left.
    const byKey = list.filter(t => t.dw >= 2 && t.want < 2).sort((a, b) => a.key - b.key);
    let reserve = 0; for (const t of byKey) { const dl = estimate(t, 2) - estimate(t, 1); if (reserve + dl > CFG.triCap * CFG.fullShare) break; reserve += dl; }
    const byLow = sf > 0 ? list.slice().sort((a, b) => a.lkey - b.lkey) : list;
    for (const t of byLow) {
      if (t.dw < 1 || t.want >= 1) continue;
      const dl = estimate(t, 1) - estimate(t, 0);
      if (est + dl <= (CFG.triCap - reserve) * (t.lod >= 1 ? 1.08 : 1)) { t.want = 1; est += dl; }
    }
    for (const t of byKey) {
      if (t.dw < 2 || t.want >= 2) continue;
      const dl = estimate(t, 2) - estimate(t, t.want);
      if (est + dl > CFG.triCap * (t.lod === 2 || t.hasFull ? 1.08 : 1)) break;
      t.want = 2; est += dl;
    }
    // The tiles round one that gets full detail get low detail whatever the budget says: its border is built from their ground and their data (neighbourGround). Settled, the budget gives them that
    // anyway, being the nearest; while the first screen loads it could refuse one for a moment, and what the border came out as hung on that moment.
    for (const t of list) if (t.want === 2) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const n = (di || dj) && tiles.get(nk(t.i + di, t.j + dj)); if (n && n.want === 0 && inList.has(n)) { n.want = 1; est += estimate(n, 1) - estimate(n, 0); } }
    for (const t of list) { t.wantDet = t.want === 2 && t.key < detD + (t.parts.bldDet ? CFG.detHyst : 0); if (!t.wantDet) t.detFail = false; }
    for (const t of tiles.values()) if (!inList.has(t)) t.wantDet = false;
    markView();
    for (const t of tiles.values()) ensureTask(t);
    maskKick();
    ensureFarTask(fx, fz); ensureLmTask();
    pump();
    world.estTris = est;
  }
  const farRadius = () => Math.min(14000, CFG.farFog / Math.max(1e-6, scene.fog ? scene.fog.density : 0.00014));
  // one task at a time keeps the far chunks around the camera built (src/city/context.js sync); it sits behind the tile work in the queue
  function ensureFarTask(fx, fz) {
    if (!farCity || (farTask && !farTask.done)) return;
    farTask = { t: { pd: farMissing > 0 ? 4e3 : 5e4 }, gen: (function* () { yield farCity.load(); yield* farCity.sync(fx, fz, farRadius(), seenBox); contextDirty = true; if (hills) yield* hills.sync(fx, fz, farRadius() + 1500, far.hidden, seenBox); })(), wait: null, name: 'far' };
    tasks.push(farTask);
  }
  // ---------- centro landmarks (src/landmarks/landmarks.js): a model is built once the tile it stands on is loaded and the tiles its footprint reaches into are too (or are not coming), so
  // the heights it reads are the streamed ground; the group is kept with the anchor tile ('lm:' part) through its detail changes and built again after a release ----------
  const lmPending = new Set(CENTRO_LANDMARKS), lmSince = new Map();
  let lmTask = null;
  const lmAnchor = l => tiles.get(nk(Math.floor(l.x / T), Math.floor(l.z / T)));
  function lmReady(l, now) {
    const a = lmAnchor(l); if (!a || a.dead || a.lod < 1) return 0;   // 0: its tile is not there yet
    if (!lmSince.has(l)) lmSince.set(l, now);
    if (now - lmSince.get(l) > 8000) return 2;
    for (let i = Math.floor((l.x - l.radius) / T); i <= Math.floor((l.x + l.radius) / T); i++) for (let j = Math.floor((l.z - l.radius) / T); j <= Math.floor((l.z + l.radius) / T); j++) {
      if (!M.tiles[i + '_' + j]) continue;
      const n = tiles.get(nk(i, j));
      if (n && n.lod < 1 && n.want > 0 && !n.failed) return 1;   // a neighbour is on its way
    }
    return 2;
  }
  function* lmJob() {
    for (;;) {
      let waiting = false;
      for (const l of [...lmPending]) {
        const r = lmReady(l, performance.now());
        if (r === 1) { waiting = true; continue; }
        if (r === 0) continue;
        const a = lmAnchor(l);
        let g = null; try { g = yield* l.buildSteps(ctx); } catch (e) { console.error('[world] landmark', l.name, e); }
        if (g) g.userData.footSite = l.name;
        // The anchor may have streamed out while the model was being built.
        if (a.dead || lmAnchor(l) !== a || a.lod < 1) {
          if (g) disposeObj(g);
          lmSince.delete(l);
          continue;
        }
        lmPending.delete(l); lmSince.delete(l);
        if (g && a && !a.dead && a.lod >= 1) { slimLandmarks(g); setPart(a, 'lm:' + l.name, g, g.userData.tris || 0); } else if (g) disposeObj(g);
        yield;
      }
      if (!waiting) break;
      yield new Promise(r => setTimeout(r, 250));
    }
    lmTask.done = true; lmTask = null;
  }
  function ensureLmTask() {
    if (lmTask || !lmPending.size) return;
    let any = false; for (const l of lmPending) { const a = lmAnchor(l); if (a && !a.dead && a.lod >= 1) { any = true; break; } }
    if (!any) return;
    lmTask = { t: { pd: 4e4 }, gen: lmJob(), wait: null, name: 'landmarks' };
    tasks.push(lmTask);
  }
  function lmNeighboursPending(l) {
    for (let i = Math.floor((l.x - l.radius) / T); i <= Math.floor((l.x + l.radius) / T); i++) for (let j = Math.floor((l.z - l.radius) / T); j <= Math.floor((l.z + l.radius) / T); j++) {
      if (!M.tiles[i + '_' + j]) continue;
      const n = tiles.get(nk(i, j));
      if (n && n.lod < 1 && n.want > 0 && !n.failed) return true;
    }
    return false;
  }
  function ensureTask(t) {
    if (t.task || t.dead) return;
    if (t.lost) { const task = { t, gen: process(t), wait: null, name: t.id }; t.task = task; tasks.push(task); return; }
    if (t.want === t.lod && !(t.want === 1 && t.hasFull) && t.want !== 0 && !detDue(t)) { if (t.want === 1 && t.data) stash(t); return; }
    if (t.want === 0 && t.lod === 0 && !Object.keys(t.parts).length && !t.data && !t.nearS) { t.dead = true; tiles.delete(t.k); return; }
    if (t.failed && t.want > 0 && !t.data && !cache.has(t.k)) return;
    const task = { t, gen: process(t), wait: null, name: t.id };
    t.task = task; tasks.push(task);
  }

  // ---------- what the camera sees: build order and the reveal counter ----------
  // markView (every frame, it is a few hundred box tests): flags the tiles the camera can see, and orders the work visible tiles first,
  // nearest first, then the rest of the ring nearest first (pd, the priority of tasks and fetches). A tile is in view when it is within
  // viewNear of the focus (so the tile under the car always is) or its box meets the camera frustum widened by viewMargin.
  // visiblePending counts, at the end of the frame, the in-view tiles that are below the detail they want plus the far city chunks in view
  // that are not built (and 1 until the manifest, the first allocation and the far city file are in): 0 means everything on screen is built.
  const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _bb = new THREE.Box3(), _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3();
  function seenBox(x0, z0, x1, z1, top = 200) { _v0.set(x0, -10, z0); _v1.set(x1, top, z1); return _fr.intersectsBox(_bb.set(_v0, _v1)); }
  function markView() {
    camera.updateMatrixWorld();
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of _fr.planes) p.constant += CFG.viewMargin;
    for (const t of tiles.values()) {
      if (t.top < 0) t.top = Math.max(farM(t.cx, t.cz), farM(t.cx - 250, t.cz - 250), farM(t.cx + 250, t.cz - 250), farM(t.cx - 250, t.cz + 250), farM(t.cx + 250, t.cz + 250)) + 80;
      t.d = rectDist(focus.x, focus.z, t);
      // After a long teleport the outgoing buildings can survive a few
      // frames until disposal. Never paint them from kilometres away. Use
      // the real camera here since fast travel can preload a destination.
      const full = t.parts.bldFull;
      if (full) {
        const visible = t.want !== 0 || rectDist(camera.position.x, camera.position.z, t) <= CFG.rLow + CFG.hyst;
        if (full.visible !== visible) { full.visible = visible; contextDirty = true; }
      }
      t.vis = t.d < CFG.viewNear || seenBox(t.i * T, t.j * T, (t.i + 1) * T, (t.j + 1) * T, t.top);
      const pk = t.key !== undefined && !t.dead ? t.key : t.d;   // (updateWanted's key: distance ahead of the car by heading and speed)
      t.pd = t.vis ? pk : pk + 1e4;
    }
    if (farTask && !farTask.done) farTask.t.pd = farMissing > 0 ? 4e3 : 5e4; // the far chunks in view go before the tiles out of view
  }
  // the blobs of src/props/treefar.js: drawn out to about a kilometre (the draw distance factor scales it), dithered away over a second once the tile's own trees stand (treesReady, called by src/props/props.js) and back when it drops
  function farTreesStep(dt) {
    const dd = 0.00014 / Math.max(1e-6, scene.fog ? scene.fog.density : 0.00014), D = 1100 * dd;
    for (const t of tiles.values()) {
      const g = t.parts.treeFar; if (!g) continue;
      const f = g.userData.fade, goal = t.treesReal ? 0 : 1;
      if (f.value !== goal) f.value = goal > f.value ? Math.min(goal, f.value + dt) : Math.max(goal, f.value - dt);
      g.visible = f.value > 0.001 && t.d < D + (g.visible ? 100 : 0);
    }
  }
  function countPending() {
    let n = 0;
    if (!M || !wantedOnce || (farCity && !farCity.loaded && !farCity.failed)) n++;
    for (const t of tiles.values()) {
      if (!t.vis || t.dead || t.want === 0) continue;
      if (t.failed && !t.data && !cache.has(t.k)) continue;
      if (t.lod < t.want || (t.want === 1 && t.hasFull)) n++;
    }
    farMissing = (farCity ? farCity.missing(focus.x, focus.z, farRadius(), seenBox) : 0) + (hills ? hills.missing() : 0);
    return n + farMissing + (world.propsPending && world.hurry !== 2 ? world.propsPending(focus.x, focus.z) : 0);   // and, but for the first loading screen (the title's flyover: waiting there held it 3 s longer on a desktop, 7 s with the CPU slowed 4x), the props (trees, parked cars, lamps) of the full tiles round the focus: src/props/props.js sets it
  }

  // ---------- scheduler ----------
  // Behind the first loading screen of an iPhone (src/core/gentle.js) a tile out of view waits for the lift, which does not wait for it: nothing is drawn while the shaders are being linked, so nothing goes
  // up to the graphics chip either, and every tile built meanwhile stays in memory. One next to a tile in view goes as far as that one needs it: its low detail and its masks (neighbourMasks, lmNeighboursPending).
  function held(t) {
    if (t.vis || t.lost || t.want === 0) return false;
    if (t.want === 2 ? t.masked : t.lod > 0) return true;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (tiles.get(nk(t.i + di, t.j + dj))?.vis) return false;
    return true;
  }
  function runTasks(budget, probe) {
    const t0 = performance.now();
    tasks.sort((a, b) => a.t.pd - b.t.pd);
    for (const k of tasks) {
      if (k.wait || k.done || (GENTLE && world.hurry === 2 && k.t.id && held(k.t))) continue;
      for (;;) {
        let r;
        // A second generator shares the remaining frame budget with the first.
        const s0 = performance.now(), remaining = budget - (s0 - t0);
        if (remaining <= 0) break;
        slice.t0 = s0; slice.ms = world.hurry ? budget : Math.min(CFG.sliceMs, remaining);
        try { r = k.gen.next(); } catch (e) { console.error('[world] task', k.name, e); r = { done: true }; if (k.t.id) { k.t.failed = true; k.t.want = 0; } }
        const dtm = performance.now() - s0;
        probe?.tile(k.t.stage, dtm);
        { stat.bms = (stat.bms || 0) + dtm; if (k.t.id) k.t.bms = (k.t.bms || 0) + dtm; if (k.t.stage === 'bldDet') stat.bmsDet = (stat.bmsDet || 0) + dtm; if (k.t.stage === 'bldLow') k.t.bmsLow = (k.t.bmsLow || 0) + dtm; }   // (bench: the main-thread ms of building, in all and per tile)
        { if (dtm > 6 && (k.t.id || k.name)) { (stat.slow = stat.slow || []).push([+dtm.toFixed(1), k.t.id || k.name, k.t.stage || '']); if (stat.slow.length > 40) stat.slow.shift(); const top = stat.slowTop || (stat.slowTop = []); if (dtm > 30 && (top.length < 12 || dtm > top[top.length - 1][0])) { top.push([+dtm.toFixed(1), k.t.id || k.name, k.t.stage || '']); top.sort((a, b) => b[0] - a[0]); if (top.length > 12) top.pop(); } } }
        if (r.done) { k.done = true; if (k.t.id) k.t.task = null; break; }
        if (r.value && typeof r.value.then === 'function') { k.wait = r.value; r.value.then(() => { k.wait = null; }, () => { k.wait = null; }); break; }
      }
      if (performance.now() - t0 >= budget) break;
    }
    if (tasks.some(k => k.done)) tasks = tasks.filter(k => !k.done);
  }

  // ---------- far city (src/city/context.js): its boxes of a tile are hidden once the tile has real buildings ----------
  let contextDirty = false;
  const farHidden = new Set();
  function refreshContext() {
    contextDirty = false;
    if (!farCity) return;
    farHidden.clear();
    for (const t of tiles.values()) if ((t.parts.bldLow || t.parts.bldFull?.visible) && !(t.fade && t.fade.far) && !world.__ffSet?.has(t.k)) farHidden.add(t.k);
    farCity.hide(farHidden);
  }

  // ---------- public ----------
  let binding = null, tele = null, overviewOn = false;
  function streetSurfaceContains(x, z, layer) {
    const key = nk(Math.floor(x / T), Math.floor(z / T));
    const data = tiles.get(key)?.data || cache.get(key);
    for (const polygon of data?.streets?.[layer] || []) {
      if (!polygon.length || !inFlatBox(polygon[0], x, z)) continue;
      let insideHole = false;
      for (let i = 1; i < polygon.length; i++) {
        if (inFlatBox(polygon[i], x, z)) { insideHole = true; break; }
      }
      if (!insideHole) return true;
    }
    return false;
  }

  world = {
    manifest: null,
    estTris: 0,
    // set by main.js while the title is up (see updateWanted); a change asks for a new allocation at once, so leaving the title does not wait for the next 0.5 s tick
    get overview() { return overviewOn; }, set overview(v) { if (v !== overviewOn) { overviewOn = v; wantedTimer = 99; } },
    propsPending: null,   // (x, z) => how many full tiles near the point still wait for their props (src/props/props.js attachWorld): counted in visiblePending, so no cover lifts before the trees round the start stand
    hurry: 2,    // (from the start, 2: until main.js lifts the loading screen; true or 1 under the start transition) set while a loading screen or the start transition covers the game: the build budget goes up to cfg.hurryMs a frame
    get farCity() { return farCity; },
    raised,
    drivePlayer, surfaceAt,
    asphaltAt: (x, z) => streetSurfaceContains(x, z, 'asphalt'),
    cyclePaintSurfaceAt: (x, z) => raised(x, z) || streetSurfaceContains(x, z, 'asphalt') ||
      streetSurfaceContains(x, z, 'paving'),
    parkingSurfaceAt(x, z) {
      return !raised(x, z) && !Number.isFinite(levelY(x, z, 1e9)) && !Number.isFinite(world.roofAt(x, z)) &&
        (streetSurfaceContains(x, z, 'asphalt') || streetSurfaceContains(x, z, 'paving'));
    },
    // For the flying lapa (src/player/vehicle-air.js). roofAt: height of the roof you can land on at (x, z) (the highest one, courtyards excluded), or NaN when there is none or the tile is not at full detail.
    // detailAt: 2 when the tile under (x, z) is at full detail with its walls registered (landing is safe there), else lower.
    roofAt(x, z) {
      const t = tiles.get(nk(Math.floor(x / T), Math.floor(z / T)));
      if (t === undefined || t.roofs === null || t.roofs === undefined) return NaN;
      const a = t.roofs.get(rk(Math.floor(x / RC), Math.floor(z / RC)));
      let best = NaN;
      if (a !== undefined) for (let i = 0; i < a.length; i++) {
        const r = a[i];
        if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1 || !(best !== best || r.h > best) || !inFlat(r.flat, x, z)) continue;
        if (r.holes) { let hole = false; for (const h of r.holes) if (inFlat(h, x, z)) { hole = true; break; } if (hole) continue; }
        best = r.h;
      }
      return best;
    },
    detailAt(x, z) { const t = tiles.get(nk(Math.floor(x / T), Math.floor(z / T))); return t !== undefined && t.lod === 2 && t.phys ? 2 : t !== undefined ? t.lod : 0; },
    // False only if the entire patch misses the mainland and all islands.
    landNearby(x, z, radius) {
      if (!landPoly || landMayReach(landPoly.pts,x,z,radius)) return true;
      for (const island of landPoly.islands) if (landMayReach(island,x,z,radius)) return true;
      return false;
    },
    // Dry land per the manifest coastline (the baked D.land only covers the centro). False until the manifest is in.
    isLand(x, z) {
      if (onSferracavalloMole(x, z)) return true;
      if (!landPoly) return false;
      if (x < landPoly.x0 || x > landPoly.x1 || z < landPoly.z0 || z > landPoly.z1) return false;
      return inPoly(landPoly.pts, x, z) || landPoly.islands.some(p => inPoly(p, x, z));
    },
    bind(b) { binding = b; applyAt(); },
    // Move the player somewhere far: stream the destination in first, then place the car (placeAt snaps to the nearest road vertex).
    freeAfterUpload,   // for src/roads/roadwear.js
    onTile(fn) { tileFns.add(fn); for (const t of fullSet) runHook(fn, 'full', t); return () => tileFns.delete(fn); },
    fullTiles() { return [...fullSet]; },
    // Parsed data of tile (i, j) if it is resident or in the parsed-tile LRU (full or low detail), else null. Read-only (minimap).
    // How many in-view tiles and far chunks still need building (markView above); 0 = everything the camera can see is built.
    // Computed at the end of update(), so call it after a frame or two when the camera has just moved.
    visiblePending() { return visPending; },
    treesReady(t) { t.treesReal = true; },   // the props job of a full tile has planted its trees: the blobs of its far level fade out (src/props/props.js)
    tileData(i, j) { const k = nk(i, j), t = tiles.get(k); return (t && t.data) || cache.get(k) || null; },
    teleport(x, z, done) { tele = { x, z, done }; wantedTimer = 99; },
    // A lost GL context took the buffers, and the meshes that gave up their arrays cannot upload again: they leave the frame now (before the next render), and their tiles are released and streamed in again, nearest first.
    contextRestored() {
      // Outgoing full buildings can still be in the scene after being
      // removed from t.parts. End those crossfades before the next draw.
      for (const f of fades.slice()) if (f.kill) endTileFade(f, false);
      for (const t of tiles.values()) {
        let lost = false;
        if (t.outgoingFull) {
          disposeObj(t.outgoingFull);
          t.outgoingFull = null;
          lost = true;
        }
        for (const part of Object.values(t.parts)) {
          let stale = false;
          part.traverse(m => { if (m.userData.freed || m.userData.slim) { m.visible = false; stale = true; } });
          if (!stale) continue;
          // Visibility is rewritten by detail and rail fades before the
          // release task runs. Detach the entire part until normal disposal
          // so Three cannot try to re-upload a released index or attribute.
          part.removeFromParent();
          lost = true;
        }
        if (lost || t.task) { t.lost = true; ensureTask(t); }
      }
      onGPU.length = 0; wantedTimer = 99;
      for (const c of far.chunks.values()) { root.remove(c.mesh); c.mesh.geometry.dispose(); }
      if (farTask) farTask.done = true;   // its generator can still hold an unfinished, now detached chunk
      hills?.contextRestored(); farCity?.contextRestored();
      far.chunks.clear(); far.dirty.clear(); if (M) buildFar();
    },
    // for the bench stills (tools/bench/fadedemo.mjs): every tile that has full buildings gets them dithered over a fresh set of low ones at a frozen ramp value a (0 to 1); null puts all back
    fadeDemo(a) {
      for (const D of world.__fd || []) { endFade(D.hf); endFade(D.hl); root.remove(D.low); disposeObj(D.low); }
      world.__fd = [];
      if (a === null) return 0;
      const A = { value: a };
      for (const t of tiles.values()) {
        if (!t.parts.bldFull || !t.data) continue;
        let low = null; for (const g = lowBuildings(t, false); ;) { const r = g.next(); if (r.done) { low = r.value; break; } }
        if (!low) continue;
        low.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; }); root.add(low);
        world.__fd.push({ low, hf: beginFade(t.parts.bldFull, 1, A), hl: beginFade(low, 2, A), A });
      }
      world.__fdA = A; return world.__fd.length;
    },
    setFenceDist(d, r) { fenceD = d; if (r) railD = r; },
    setDetailDist(d) { if (d && !Q.has('rdet')) detD = d; CFG.rDet = detD; },   // a lower perf rung asks for the detail of the buildings nearer (src/main.js applyLevel)
    // bench (the low ring study): per tile with low buildings, its rect distance, their triangles, bytes and build ms, and what the far boxes of the tile cost
    lowRing(x, z) {
      return [...tiles.values()].filter(t => t.parts.bldLow || t.fade).map(t => {
        const x0 = t.i * T, z0 = t.j * T, d = Math.hypot(Math.max(x0 - x, 0, x - x0 - T), Math.max(z0 - z, 0, z - z0 - T)); let by = 0;
        const o = t.parts.bldLow; if (o) o.traverse(m => { const g = m.geometry; if (!g) return; for (const k in g.attributes) { const a = g.attributes[k]; by += a.count * a.itemSize * (a.array ? a.array.BYTES_PER_ELEMENT : 4); } if (g.index) by += g.index.count * (g.index.array ? g.index.array.BYTES_PER_ELEMENT : 4); });
        return { k: t.k, d: Math.round(d), lod: t.lod, low: t.tris.bldLow || 0, bytes: by, ms: +(t.bmsLow || 0).toFixed(1), far: farCity ? farCity.tris(t.k) : 0, b: t.meta ? t.meta.b : 0 };
      });
    },
    detailPending() { let n = 0; for (const t of tiles.values()) if (detDue(t) || (t.task && t.wantDet && (!t.parts.bldDet || t.stage === 'bldDet') && t.lod === 2)) n++; return n; },
    fadeDemoSet(a) { if (world.__fdA) world.__fdA.value = a; },
    // the same for the far boxes: every tile that has only low buildings gets them dithered in over its far boxes at a frozen ramp value; null puts all back
    fadeFarDemo(a) {
      for (const D of world.__ff || []) { endFade(D.hf); farCity.fadeTile(D.k, 0); }
      world.__ff = null; world.__ffSet = null;
      if (a !== null && farCity) {
        const A = { value: a }; world.__ff = []; world.__ffSet = new Set();
        for (const t of tiles.values()) if (t.parts.bldLow && !t.parts.bldFull && !t.fade) { world.__ff.push({ k: t.k, hf: beginFade(t.parts.bldLow, 1, A) }); world.__ffSet.add(t.k); farCity.fadeTile(t.k, a); }
        world.__ffA = A;
      }
      refreshContext(); return world.__ff ? world.__ff.length : 0;
    },
    fadeFarDemoSet(a) { if (world.__ff) { world.__ffA.value = a; for (const D of world.__ff) farCity.fadeTile(D.k, a); } },
    // bench assert (tools/bench/stuck.mjs): the crossfades alive and the tiles within R of (x, z) that show no building level at all (no full, no low, and the far boxes hidden)
    audit(x, z, R) {
      const bare = [], partial = [];
      for (const t of tiles.values()) {
        const x0 = t.i * T, z0 = t.j * T, d = Math.hypot(Math.max(x0 - x, 0, x - x0 - T), Math.max(z0 - z, 0, z - z0 - T)); if (d > R) continue;
        if (!t.parts.bldFull && !t.parts.bldLow && (!farCity || farHidden.has(t.k))) bare.push([t.k, t.lod, t.want, d | 0, !!t.fade]);
      }
      for (const f of fades) partial.push([f.t.k, f.far ? 'far' : f.kill ? 'down' : f.low ? 'up' : '?', +f.a.value.toFixed(3)]);
      return { bare, fades: partial, tiles: tiles.size };
    },
    update(dt, cam, probe) {
      stepFades(dt);
      stepTick++;
      if (!NOMID && cam) stepDetail(Math.min(dt, 0.1), (tele || cam.position).x, (tele || cam.position).z);
      if (cam) lmLod.step(tiles, Math.min(dt, 0.1), (tele || cam.position).x, (tele || cam.position).z);
      if (railD < 5000 && cam) stepRails(Math.min(dt, 0.1), (tele || cam.position).x, (tele || cam.position).z);
      if (fenceD < 5000 && cam) stepFences(Math.min(dt, 0.1), (tele || cam.position).x, (tele || cam.position).z);
      drawTrams();   // first, on the ground as the physics steps of this frame saw it
      if (!M) { if (tasks.length) runTasks(world.hurry ? (world.hurry === 2 ? CFG.loadMs : CFG.hurryMs) : CFG.budgetMs, probe); return; }
      const t0 = performance.now();
      const f = tele || cam.position;
      if (dt > 0 && dt < 0.25 && !tele) { const k = Math.min(1, dt * 2), jx = f.x - focus.x, jz = f.z - focus.z; if (Math.hypot(jx, jz) < 150) { vel.x += (jx / dt - vel.x) * k; vel.z += (jz / dt - vel.z) * k; } else vel.x = vel.z = 0; }   // the car's velocity, smoothed over half a second: which way and how fast the road is coming (updateWanted)
      focus.x = f.x; focus.z = f.z;
      wantedTimer += dt;
      if (wantedTimer > 0.5 || Math.hypot(focus.x - lastWanted.x, focus.z - lastWanted.z) > 30) {
        wantedTimer = 0; lastWanted.x = focus.x; lastWanted.z = focus.z;
        for (const gen of approachLandmarks(focus.x, focus.z, CFG.viewNear)) {
          tasks.push({ t: { pd: 0 }, gen, wait: null, name: 'landmark-map' });
        }
        updateWanted(focus.x, focus.z);   // includes markView before prioritising tile jobs
      } else markView();
      farTreesStep(dt);
      pump();
      runTasks(world.hurry ? (world.hurry === 2 ? CFG.loadMs : CFG.hurryMs) : CFG.budgetMs, probe);
      freeStep();
      for (const t of tiles.values()) if (!t.task && !t.dead) ensureTask(t);
      if (tele) {
        const t = tiles.get(nk(Math.floor(tele.x / T), Math.floor(tele.z / T)));
        if (t && t.lod === 2) { const d = tele.done; tele = null; d && d(); }
      }
      hills?.refresh(far.hidden);
      farUpdate();
      if (contextDirty) refreshContext();
      visPending = countPending();
      const w = performance.now() - t0;
      stat.frames++; stat.work = w; stat.workSum += w; if (w > stat.workMax) stat.workMax = w; if (w > 8) stat.hitches++;
      if (overlay) overlayUpdate(dt);
    },
    stats() {
      const by = [0, 0, 0]; let tris = 0, bld = 0;
      for (const t of tiles.values()) { by[t.lod]++; tris += triCount(t); }
      return { tiles: tiles.size, lod0: by[0], lod1: by[1], lod2: by[2], tris, estTris: world.estTris, queued: tasks.length, pending: pending.length, inflight, cache: cache.size,
        walls: wallGrid.m.size, roadVerts: roadVerts.length, ...stat, avgWork: stat.workSum / Math.max(1, stat.frames), kbFetched: Math.round(stat.bytes / 1024),
        heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
        drawCalls: renderer.info.render.calls, rendTris: renderer.info.render.triangles, far: farCity ? farCity.stats() : null };
    },
    peek(o) { o[0] = stat.built; o[1] = tasks.length; o[2] = pending.length; o[3] = inflight; o[4] = visPending; },   // ?rec reads the streaming state every frame without allocating (src/diag/rec.js)
    resetStats() { stat.frames = 0; stat.workSum = 0; stat.workMax = 0; stat.hitches = 0; },
    tiles, cfg: CFG,
  };

  window.__pdHurry = () => world.hurry;   // the tile decoding in the production build (tools/build/runtime/loader.js)
  // ?at=x,z puts the car somewhere once the world around it has streamed in
  function applyAt() {
    const at = Q.get('at'); if (!at || !binding) return;
    const [x, z, th] = at.split(',').map(Number);   // a third number: exactly there, facing that way (radians), not on the nearest road
    if (M) world.teleport(x, z, () => binding.placeAt(x, z, th)); else setTimeout(applyAt, 200);
  }

  // ?wstats overlay
  let overlay = null, ot = 0;
  if (Q.has('wstats')) { overlay = document.createElement('pre'); overlay.style.cssText = 'position:fixed;left:6px;bottom:6px;margin:0;z-index:50;color:#fff;background:rgba(0,0,0,.55);font:11px monospace;padding:4px 6px;pointer-events:none'; document.body.appendChild(overlay); }
  function overlayUpdate(dt) {
    if ((ot += dt) < 0.5) return; ot = 0;
    const s = world.stats();
    overlay.textContent = `tiles ${s.lod2}/${s.lod1}/${s.lod0}  tris ${(s.tris / 1e3) | 0}k  queue ${s.queued}  net ${s.inflight}+${s.pending}  vis ${visPending}\nwork ${s.work.toFixed(1)}ms max ${s.workMax.toFixed(1)}  heap ${s.heapMB ?? '?'}MB`;
  }
  return world;
}
