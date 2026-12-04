// World streaming (?world=1): the whole of Palermo and Mondello, baked by tools/tiles.py into world/manifest.json and
// world/tiles/i_j.json (500 m tiles, same field names as PALERMO_DATA). Format and plan: docs/TILES.md.
//
// Rings around the camera, per tile ("lod"). One profile for every device (docs/PERF.md): only the render scale follows the screen.
//   2  full detail  (< rFull)  terrain at 10 m, all street layers + curbs, src/buildings.js facades, wall collision, road names,
//                              raised-ground mask for the car
//   1  low detail   (< rLow)   terrain at 20 m, asphalt/paving/sand/water, simple extruded buildings with one plain facade texture
//   0  far city                the far terrain (this file, from the manifest's coarse grid) plus the baked boxes of src/context.js
//                              (assets/world/far.bin, no tile download) out to the fog; tiles with terrain punch a hole in the far
//                              terrain, tiles with buildings hide their boxes. Every tile in range is always covered by one of the three.
// Everything heavy is a generator stepped by a per-frame time budget (update()), nearest tile first, so streaming never
// hitches; fetches are limited to a few at a time, nearest first; parsed tiles that leave the radius sit in a small LRU;
// a budget of resident triangles decides who gets what (updateWanted): the tile under the car first, then low detail everywhere in
// its ring, then full detail nearest first. Geometry is disposed when parts go; materials are shared.
// Build order and readiness follow the camera (markView): tiles the camera can see (its frustum plus a margin for turning, and everything
// close) are built before the rest of the ring, and visiblePending() counts what those tiles and the far city chunks in view still need,
// so the loading screen and the start transition lift as soon as the view is complete instead of waiting for the whole ring.
import * as THREE from 'three';
import { D, hooks, groundY, inNear, boundedRing, pairs, resamplePolyline, signedArea, inPoly, canvasTex, weld, SegmentBuckets } from './core.js';
import { distanceToSegment } from './math.js';
import { signedAreaFlat2D, SpatialQueryAdapter } from './physics/collision-foundation.js';
import { streetsIter, roadMarksIter, sideZebrasIter, TEX as GROUND_TEX, HIST_R0, HIST_R1 } from './streets.js';
import * as workPool from './work-pool.js';
import { sharedResources } from './resource-manager.js';
import { PALETTE, PV_C, PV_M, inFlat, orthophotoTint, paveField, roadField, sampleField, smooth, terrainPalette, terrainVertices } from './terrain-task.js';
import { slice, sliceOver, frameBudget } from './slice.js';
import { buildBuildingsIter, warmBuildings, disposeBuildingAtlas } from './buildings.js';
import { buildParametricCar } from './vehicles/parametric-vehicles.js';
import { applyDistrictHeights, zoneAt } from './districts.js';
import { treeGeo as makeTreeGeo } from './props/vegetation-data.js';
import { treeDetail } from './tree-detail.js';
import { createFarCity, createHills } from './context.js';
import { GARDEN_REGION as GR } from './gardens.js';
import { fastIndex } from './expressway.js';   // where the fast roads are: the pavements along them are shoulders
import { initFences, buildFences, dropFences, disposeFences } from './fences.js';   // walls and fences
import { disposeWallTextures } from './wall-tex.js';
import { initTrams, buildTram, drawTrams, disposeTrams } from './trams.js';   // tram tracks, poles, platforms and the trams
import { initStructs, registerStructs, unregisterStructs, disposeStructs, carve, levelY, carTick, setStructRoot, onTileFull, onTileDrop, tileCarved, cutTouches, cutPieces, inCut } from './bridges.js'; // bridges, viaducts, tunnels
import { pitchGround, pitchDepth } from './stadium-ground.js';
import { dumpGround, dumpSurf } from './discarica-ground.js';   // the pit and the pad of the landfill mission (src/discarica.js)
import { raveGround, raveSurf, raveWood, raveWoodTile } from './rave-ground.js';   // the dance floor of the rave in the woods of Monte Pellegrino and its track (src/rave.js)
import { treeCleared } from './tree-clear.js';
import { initQuays, registerQuays, unregisterQuays, carve as carveQuay, tileQuays, buildQuayMeshes, clearQuayMeshRegistration } from './quays.js';   // the harbour's quays (board item n10)
import { CENTRO_LANDMARKS } from './landmarks.js';   // the centro landmark models: built here, when the tiles under them have loaded
import { clearLandmarkRebuilds } from './landmarks/rebuild-cache.js';

const T = 500;
const nk = (i, j) => (i + 200) * 1000 + (j + 200);

// ---------- configuration (URL overrides for tuning: rfull, rlow, tricap) ----------
const Q = new URLSearchParams(location.search);
const CFG = {
  rFull: +Q.get('rfull') || 450,
  rLow: +Q.get('rlow') || 1400,
  guard: 150,                             // tiles this close to the camera always get full detail (walls and the raised-ground mask only exist there)
  hyst: 120,
  triCap: +Q.get("tricap") || 1.2e6,
  conc: 3,
  budgetMs: +Q.get('wbudget') || 2,
  sliceMs: +Q.get('wslice') || 1.5,       // one build step (src/slice.js)
  loadMs: +Q.get('wload') || 40,         // ...and while the first loading screen is up (world.hurry === 2): nothing moves behind it, so a frame can be long
  hurryMs: +Q.get('whurry') || 32,        // per-frame build budget while a loading screen or the start transition covers the game (world.hurry)
  viewMargin: 80,                         // metres the camera frustum is widened by when deciding what is in view (the car may turn)
  viewNear: 220,                          // tiles this close to the focus count as in view whichever way the camera points
  keepData: 6,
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
class SegGrid extends SegmentBuckets {
  constructor(cell) { super(cell); this.byTile = new Map(); }
  addSeg(tile, seg, x0, z0, x1, z1) {
    seg.t = tile;
    let keys = this.byTile.get(tile); if (!keys) this.byTile.set(tile, keys = new Set());
    this.insertSegment(seg, x0, z0, x1, z1, keys);
  }
  removeTile(tile) {
    const keys = this.byTile.get(tile); if (!keys) return;
    for (const k of keys) {
      const a = this.m.get(k); if (!a) continue;
      let w = 0; for (let r = 0; r < a.length; r++) if (a[r].t !== tile) a[w++] = a[r];
      if (w) a.length = w; else this.m.delete(k);
    }
    this.byTile.delete(tile);
  }
}

// ---------- terrain colours (same palette as the old far mesh in main.js) ----------
const C = {
  sand: new THREE.Color('#cdbb92'), plain: new THREE.Color('#9d9770'), grove: new THREE.Color('#8f8c5e'), scrub: new THREE.Color('#8d8458'),   // dry open ground: khaki, straw and olive, duller and darker than the sand it was (board item n5, outskirts round); only the irrigated greens below stay green
  rock: new THREE.Color('#c4b69e'), rockLo: new THREE.Color('#a69880'), shoulder: new THREE.Color('#8b8676'), cut: new THREE.Color('#8a7458'), urban: new THREE.Color('#9c968a'), garden: new THREE.Color('#76854c'), forest: new THREE.Color('#44603a'), green: new THREE.Color('#7a7a4a'),
  beach: new THREE.Color('#e4dbc2'), shore: new THREE.Color('#9d978a'), dry: new THREE.Color('#b5a26a'),
  farm: new THREE.Color('#b19b5d'), orchard: new THREE.Color('#78854c'), olive: new THREE.Color('#939a66'), cemetery: new THREE.Color('#98987a'), rail: new THREE.Color('#8c877c'),
  dirt: new THREE.Color('#a8967a'), pitch: new THREE.Color('#6d9b4f'), pave: new THREE.Color('#d9d2c2'), yard: new THREE.Color('#c4c0b4'),
};
// OSM land cover (tools/tiles.py areas[].k) that tints the terrain: colour, strength and priority (first match wins, lower = stronger claim)
const COVER = {
  sand: [C.beach, 0.92, 0], pitch: [C.pitch, 0.9, 1], rock: [C.rock, 0.9, 2], forest: [C.forest, 0.85, 3], orchard: [C.orchard, 0.8, 4], olive: [C.olive, 0.8, 4],
  green: [C.green, 0.85, 5], scrub: [C.scrub, 0.85, 6], cemetery: [C.cemetery, 0.7, 7], farm: [C.farm, 0.8, 8], dirt: [C.dirt, 0.85, 9],
  rail: [C.rail, 0.8, 10], grass: [C.dry, 0.8, 11],
};
const _c = new THREE.Color(), HAZE = new THREE.Color('#7297b4');
const PAL = Float64Array.from(PALETTE.flatMap(k => [C[k].r, C[k].g, C[k].b]));   // the terrain palette as numbers, for the pool's terrain task (src/terrain-task.js)
const u32eq = (a, b) => { if (a.length !== b.length) return false; const A = new Uint32Array(a.buffer, a.byteOffset, a.length), B = new Uint32Array(b.buffer, b.byteOffset, b.length); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return false; return true; };
const TERRCHECK = /[?&]terrcheck(&|$)/.test(location.search);
const memoised = f => { const M = new Map(); return (x, z) => { const k = x + ',' + z; let y = M.get(k); if (y === undefined) { y = f(x, z); M.set(k, y); } return y; }; };   // ?terrcheck: every tile's vertices are made both ways and compared (window.__terrCheck)
const { terrainColor } = terrainPalette(C);

// Terrain detail texture, triplanar on steep faces: the world-space (x, z) UVs smear along the fall line on cliffs (Monte Pellegrino), so
// once the slope passes ~45 degrees the detail is also projected on the x/y and z/y planes and blended in by the normal.
function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: GROUND_TEX.terrain, vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const k = (1 / GROUND_TEX.terrain.metres).toFixed(6);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.paveMap = { value: GROUND_TEX.balate }; sh.uniforms.yardMap = { value: GROUND_TEX.yard }; sh.uniforms.rkNoise = { value: ROCK_NOISE };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTpPos; varying vec3 vTpNrm; attribute float aPave; varying float vPave; attribute float aYard; varying float vYard; attribute float aRoad; varying float vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTpPos = position; vTpNrm = normal; vPave = aPave; vYard = aYard; vRoad = aRoad;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat hzFog = 1.0, hzRk = 1.0, dtL = 0.8; varying vec3 vTpPos; varying vec3 vTpNrm; varying float vPave, vYard, vRoad; uniform sampler2D paveMap, yardMap, rkNoise;' + TILING_GLSL).replace('#include <fog_fragment>', FOG_HZ)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        { // the detail texture repeats every 48 m, which reads as a regular grid on a hillside: a second sample, rotated and 3.2 times larger, multiplies it (the two periods never meet),
          // and two octaves of value noise (260 m and 90 m) vary the brightness of the ground like patches of drier and denser scrub
          vec2 uvB = vec2( 0.8387 * vMapUv.x - 0.5446 * vMapUv.y, 0.5446 * vMapUv.x + 0.8387 * vMapUv.y ) * 0.311 + vec2( 0.37, 0.61 );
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
          // the same kind of ground outside the historic centre (histW, src/streets.js): forecourts, lots and yards between the blocks are rough asphalt, dirt and weeds, not slabs; two samples at unrelated scales so the 12 m repeat does not show
          if ( vYard > 0.01 ) {
            vec2 yP = vTpPos.xz; vec3 y1 = texture2D( yardMap, yP * ${(1 / GROUND_TEX.yard.metres).toFixed(6)} ).rgb, y2 = texture2D( yardMap, vec2( 0.8387 * yP.x - 0.5446 * yP.y, 0.5446 * yP.x + 0.8387 * yP.y ) * 0.0331 + vec2( 0.4, 0.2 ) ).rgb;
            sampledDiffuseColor = mix( sampledDiffuseColor, vec4( y1 * mix( vec3( 1.0 ), y2 * 1.25, 0.6 ) * 2.3, 1.0 ), vYard * ( 1.0 - side ) );
          }
        }
        dtL = dot( sampledDiffuseColor.rgb, vec3( 0.3333 ) );
        diffuseColor *= sampledDiffuseColor;
      #endif`)
      .replace('#include <normal_fragment_begin>', NORMAL_NOFLIP() + FACET_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>' + ROCK_GLSL.replaceAll('HPOS', 'vTpPos').replaceAll('HDT', 'dtL').replaceAll('HNY', 'abs( normalize( vTpNrm ).y )').replaceAll('HROAD', 'vRoad') + HAZE_GLSL.replaceAll('HZPOS', 'vTpPos'))   // after the vertex colours, so the haze is not tinted by them
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${TERRAIN_FILL.toFixed(2)} * ( 1.0 - smoothstep( 0.25, 0.85, abs( normalize( vTpNrm ).y ) ) );`);   // t6: the same sky fill as the far terrain, so a shaded cliff is not a black wedge
  };
  m.customProgramCacheKey = () => 'terrain-triplanar-fill-haze-nf-tile-pave-yard-hz-rk-road';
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
// Mountains as limestone (board item 4 of the Mondello round): on slopes steeper than about 25 degrees, above 40 m, the ground colour gives way to grey rock with horizontal strata
// (bands in height, bent by two noises) and dark green-brown scrub on the gentler part of the slope; level ground and anything below 40 m keep their own colour. On the steep part the
// normal is mixed with the face normal (derivatives), so the 25 m facets of the far mesh light as crags instead of a smooth ramp. rkC (0..1) is how much rock a fragment is.
const ROCK_GLSL = `
float rkY = HPOS.y, rkS = 1.0 - clamp( HNY, 0.0, 1.0 ), rkC = 0.0, rkB = 0.5, rkN = 0.5;
if ( rkY > 40.0 && rkS > 0.01 ) {
  float rkH = smoothstep( 40.0, 110.0, rkY ), rkW = smoothstep( 0.01, 0.06, rkS ) * rkH;   // 8 to 20 degrees: city streets stay as they are
  vec3 rkT = vec3( texture2D( rkNoise, HPOS.xz / ( 41.0 * 64.0 ) ).r, texture2D( rkNoise, HPOS.xz / ( 11.0 * 64.0 ) + 0.37 ).g, texture2D( rkNoise, HPOS.xz / ( 67.0 * 64.0 ) + 0.71 ).b );
  float n1 = rkT.r, n2 = rkT.g;
  float rkR = smoothstep( 0.2, 0.42, rkS + 0.1 * ( n1 - 0.5 ) );
  float rkRd = HROAD;   // 0 to 1: how close a carriageway is (roadField): the bank of a road bench is earth and scrub, not rock
  rkC = rkR * rkH * ( 1.0 - 0.7 * rkRd ); rkN = n2;
  float band = fract( rkY / 26.0 + n1 * 2.3 + n2 * 0.5 ); rkB = band;   // ledges: each layer darkens towards its foot and is lit on its top edge
  // warm limestone, golden to pink-ochre in the photos of the north-west cliffs and the A29 (grey and cream before): dark brown in the hollows, buff on the faces, vertical water streaks, faint ledges
  vec3 rock = mix( vec3( 0.20, 0.145, 0.105 ), vec3( 0.50, 0.375, 0.265 ), clamp( 0.45 + 0.4 * n2 + 0.15 * ( n1 - 0.5 ), 0.0, 1.0 ) ) * ( 1.0 + 0.5 * rkR * rkR * rkR * ( band - 0.5 ) * 0.22 );
  rock *= 0.8 + 0.36 * smoothstep( 0.25, 0.75, texture2D( rkNoise, vec2( ( HPOS.x + HPOS.z ) / ( 6.0 * 64.0 ), HPOS.y / ( 70.0 * 64.0 ) + 0.13 ) ).g );
  vec3 scrub = mix( vec3( 0.11, 0.13, 0.07 ), vec3( 0.26, 0.25, 0.14 ), clamp( n1 * 0.8 + n2 * 0.4, 0.0, 1.0 ) );
  rock = mix( rock, rock * vec3( 1.1, 0.92, 0.7 ), smoothstep( 0.45, 0.7, rkT.b ) * 0.6 );   // ochre patches
  rock = mix( rock, rock * vec3( 1.06, 0.86, 0.84 ), smoothstep( 0.4, 0.7, rkT.r ) * 0.45 );   // pink ones
  vec3 scree = vec3( 0.50, 0.45, 0.37 ) * ( 0.85 + 0.3 * n2 );
  scrub = mix( scrub, scree, smoothstep( 0.55, 0.8, n2 + 0.4 * ( rkS - 0.15 ) ) * smoothstep( 0.1, 0.2, rkS ) * ( 1.0 - rkRd ) );
  if ( rkRd > 0.01 ) {   // the cut: brown earth with a fringe of grass and broom, over the same slope
    vec3 cutE = mix( vec3( 0.12, 0.085, 0.052 ), vec3( 0.26, 0.19, 0.12 ), clamp( 0.45 + 0.7 * ( n2 - 0.5 ) + 0.4 * ( rkT.b - 0.5 ), 0.0, 1.0 ) );
    cutE = mix( cutE, scrub * 1.5, smoothstep( 0.5, 0.75, n1 ) * 0.7 );
    rock = mix( rock, cutE, rkRd * 0.92 ); scrub = mix( scrub, cutE, rkRd * 0.6 );
  }
  diffuseColor.rgb = mix( diffuseColor.rgb, mix( scrub, rock, rkR ) * ( 0.25 + 0.75 * clamp( HDT / 0.8, 0.0, 1.4 ) ), rkW );   // HDT: the detail texture's brightness (the tile terrain), so rock keeps its flecks and streaks up close
  hzRk = 1.0 - 0.8 * rkW;
}`;
const FACET_GLSL = `\nnormal = normalize( mix( normal, normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), 0.6 * rkC ) );\nnormal = normalize( normal + rkC * rkC * vec3( 0.6 * ( rkN - 0.5 ), 0.3 * ( rkB - 0.5 ), 0.0 ) );`;
// a 64 x 64 random texture (one channel per scale, bilinear and mipmapped, so the detail fades out with distance instead of shimmering) for ROCK_GLSL: three noise lookups cost less than the hashes they replace
const ROCK_NOISE = (() => { const d = new Uint8Array(64 * 64 * 4); let q = 12345; for (let i = 0; i < d.length; i++) { q = (q * 1664525 + 1013904223) >>> 0; d[i] = q >>> 24; } const t = new THREE.DataTexture(d, 64, 64, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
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
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFarNy; varying vec3 vFarPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarNy = normal.y; vFarPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat hzFog = 1.0, hzRk = 1.0; varying float vFarNy; varying vec3 vFarPos; uniform sampler2D rkNoise;').replace('#include <fog_fragment>', FOG_HZ)
      .replace('#include <normal_fragment_begin>', NORMAL_NOFLIP() + FACET_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>' + ROCK_GLSL.replaceAll('HPOS', 'vFarPos').replaceAll('HDT', '0.8').replaceAll('HNY', 'vFarNy').replaceAll('HROAD', '0.0') + HAZE_GLSL.replaceAll('HZPOS', 'vFarPos'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${FAR_FILL.toFixed(2)} * ( 1.0 - smoothstep( 0.25, 0.85, vFarNy ) );`);
  };
  m.customProgramCacheKey = () => 'far-fill-haze-nf-hz-rk-road';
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
const PLASTER = ['#dccfb2', '#d2c2a2', '#c9b79c', '#d0b49c', '#c4a288', '#e0d5bd', '#c4ac88', '#d6c6a4', '#cfc3ab', '#d9c9a8'].map(c => new THREE.Color(c));
const _lr = new THREE.Color();
const ROOFS = ['#b4aa9c', '#a69d90', '#bdb4a4', '#9d958a'].map(c => new THREE.Color(c)), TERRACOTTA = new THREE.Color('#a8654c');

export function createWorld({ scene, camera, renderer, ctx, walls2d, streets, roadVerts, DRIVABLE, isViewHidden }) {
  const previousHooks = { bounds: hooks.bounds, ground: hooks.ground, level: hooks.level, fall: hooks.fall, cutPieces: hooks.cutPieces, inCut: hooks.inCut };
  const root = new THREE.Group(); root.name = 'world'; scene.add(root);
  const tiles = new Map(), cache = new Map(); // tiles: nk -> Tile; cache: parsed JSON of tiles that are not resident (LRU by insertion)
  const wallGrid = new SegGrid(16), nameGrid = new SegGrid(30);
  walls2d.ext = wallGrid; streets.ext = nameGrid;
  initStructs({ wallGrid, ground: (x, z) => tileGround(x, z), hasTile: (x, z) => !M || !!M.tiles[Math.floor(x / T) + '_' + Math.floor(z / T)] }); initQuays({ wallGrid }); setStructRoot(root); initFences({ wall: wallGrid, scene: root });
  let M = null, farM = () => 0, world = null, landPoly = null, farCity = null, farTask = null, wantedOnce = false, visPending = 1, farMissing = 0, worldBounds = null, worldGround = null;
  let tasks = [], pending = [], inflight = 0;
  // City landmarks (src/landmarks-city.js, written by the landmarks work): CITY_LANDMARKS = [{ name, x, z, radius, skipIds, build(ctx) -> Object3D }].
  // Instantiated with the full-detail tile that contains (x, z), their skipIds left out of that tile's generic buildings, disposed with the tile.
  // per-tile hooks for the modules that live on full-detail tiles (traffic, pedestrians, props, road wear, minimap):
  // fn('full', t) once a tile is at full detail (t.i, t.j, t.k, t.data), fn('drop', t) just before it leaves full detail
  const tileFns = new Set(), fullSet = new Set(), driveFns = new Set(), earlyDriveTiles = new Map();
  function notifyTile(fns, kind, t, roadLayout) {
    for (const f of fns) {
      try { f(kind, t, roadLayout); } catch (e) { console.error('[world] tile hook', e); }
    }
  }
  function dropEarlyDrive(t) {
    const record = earlyDriveTiles.get(t);
    earlyDriveTiles.delete(t);
    if (record?.started) notifyTile(driveFns, 'drop', t);
  }
  function emit(kind, t, roadLayout) {
    if (kind === 'full') {
      if (fullSet.has(t)) return;
      fullSet.add(t); earlyDriveTiles.delete(t);
    } else if (!fullSet.delete(t)) {
      dropEarlyDrive(t);
      return;
    }
    notifyTile(tileFns, kind, t, roadLayout);
  }
  let CITY = [];
  import('./landmarks-city.js').then(m => { CITY = m.CITY_LANDMARKS || []; PAVEZ = CITY.flatMap(l => (l.pave || []).map(pts => { const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]); return { pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; })); }).catch(e => console.warn('city landmarks', e));
  let PAVEZ = [];   // ground polygons the landmarks ask to have paved (their `pave` lists)
  const cityIn = t => CITY.filter(l => Math.floor(l.x / T) === t.i && Math.floor(l.z / T) === t.j);
  let focus = { x: 0, z: 0 }, lastWanted = { x: 1e9, z: 1e9 }, wantedTimer = 0, forced = null;
  const stat = { frames: 0, work: 0, workMax: 0, workSum: 0, hitches: 0, fetched: 0, bytes: 0, built: 0, errors: 0, parseMax: 0 };

  // ---------- manifest and far terrain ----------
  const far = { chunks: new Map(), hidden: new Set(), holeVer: 0 };
  let hills = null, hillsVer = -1;
  let unloading = false, streamingStopped = false, released = false, deferredManifest = null, prefetchKey = null, queuedPrefetch = null;
  const manifestSubscription = new AbortController();
  const url = p => new URL(CFG.base + p, document.baseURI).href;
  // The opaque 2D picker uses the manifest, while a covered spawn, early drive, or context rebuild still needs the city.
  const scenerySuspended = () => unloading || (isViewHidden?.() && world.hurry !== true && !tele && !earlyDrive);

  function abortTileFetch(t) {
    if (!t?.fetchCtrl) return;
    const ctrl = t.fetchCtrl;
    t.fetchCtrl = null;
    ctrl.abort();
  }
  function cancelPrefetch() {
    queuedPrefetch = null;
    if (prefetchKey === null) return;
    const key = prefetchKey;
    prefetchKey = null;
    const t = tiles.get(key);
    if (!t || t.want > 0) return;
    const idx = pending.indexOf(t);
    if (idx >= 0) {
      pending.splice(idx, 1);
      t.fetchP = null;
      const res = t.fetchRes; t.fetchRes = null; res?.();
    }
    abortTileFetch(t);
  }
  function abortAllFetches() {
    unloading = true;
    queuedPrefetch = null;
    prefetchKey = null;
    while (pending.length) {
      const t = pending.pop();
      t.fetchP = null;
      const res = t.fetchRes; t.fetchRes = null; res?.();
    }
    for (const t of tiles.values()) abortTileFetch(t);
  }
  function resumeFromPageCache(event) {
    if (streamingStopped || !event.persisted || !unloading) return;
    unloading = false;
    wantedTimer = 99;
    if (deferredManifest) {
      const manifest = deferredManifest;
      deferredManifest = null;
      applyManifest(manifest);
    }
  }
  if (typeof addEventListener === 'function') {
    addEventListener('pagehide', abortAllFetches);
    addEventListener('pageshow', resumeFromPageCache);
  }

  const manifestPromise = sharedResources.acquire('world:manifest:' + CFG.base, signal =>
    fetch(url('manifest.json'), { signal }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
  { cache: true, signal: manifestSubscription.signal });
  function applyManifest(m) {
    if (streamingStopped) return;
    if (unloading) { deferredManifest = m; return; }
    M = m;
    farM = gridSampler(M.far);
    hooks.bounds = worldBounds = [M.bbox[0], M.bbox[1], M.bbox[2], M.bbox[3]];
    hooks.ground = worldGround = (x, z) => { const y = tileGround(x, z); return y === undefined ? y : dumpGround(x, z, raveGround(x, z, pitchGround(x, z, carveQuay(x, z, carve(x, z, y))))); }; // + the river trenches and tunnel cuttings (src/bridges.js), then the platform of the stadium's playing area (src/stadium-ground.js) and the dance floor of the rave, then the pad and pit of the landfill
    hooks.level = levelY; hooks.fall = carTick; hooks.cutPieces = cutPieces; hooks.inCut = inCut;   // (the street layers and the fences split along / are cut short at the walls of a tunnel's cutting, src/streets.js, src/fences.js)
    landPoly = boundedRing(M.land);
    landPoly.islands = (M.islands || []).map(pairs);
    world.manifest = M;
    if (queuedPrefetch) {
      const target = queuedPrefetch;
      queuedPrefetch = null;
      prefetchDestinationTile(target.x, target.z);
    }
  }
  manifestPromise.then(applyManifest).catch(e => { if (!unloading) console.error('[world] manifest failed', e); });

  function startScenery() {
    initTrams({ raised: (x, z) => raised(x, z), scene: root });   // after hooks.fall: the trams wrap it
    buildFar();
    hills = createHills({ root, url: new URL('assets/world/hills.bin', document.baseURI).href, mat: getLowMats().far, farM, colour: hillColour, free: m => freeAfterUpload(m, true) }); hills.load();
    farCity = createFarCity({ root, F: M.far, T, nk, url: new URL('assets/world/far.bin', document.baseURI).href, mat: getLowMats().roof, free: m => freeAfterUpload(m, true) });
    farCity.load().then(() => { wantedTimer = 99; }); // the budget needs the far triangle counts
    // warm the facade atlas in slices while the first tiles download; during earlyDrive wait until the cover lifts so guard terrain and colliders finish first
    const warm = (function* () {
      while (earlyDrive) {
        if (!earlyDriveGateP) earlyDriveGateP = new Promise(res => { earlyDriveGateGo = res; });
        yield earlyDriveGateP;
      }
      yield* warmBuildings();
    })();
    tasks.push({ t: { pd: earlyDrive ? 5e3 : -1 }, gen: warm, wait: null, name: 'atlas' });
    wantedTimer = 99;
  }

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

  // vertex colour of a fine hill node (src/context.js): the same ground colours as the far grid, by height and slope
  function hillColour(col, k, x, y, z, dx, dz) {
    const noise = (Math.sin(x * 0.013 + z * 0.009) + Math.sin(x * 0.0037 - z * 0.013)) * 0.25 + 0.5, n2 = (Math.sin(x * 0.061 + z * 0.043) + Math.sin(x * 0.027 - z * 0.071 + 1.7)) * 0.25 + 0.5;
    terrainColor(_c, y, Math.hypot(dx, dz), noise, n2);
    col[k] = _c.r; col[k + 1] = _c.g; col[k + 2] = _c.b;
  }
  function buildFar() {
    const F = M.far, h = Float32Array.from(F.h), s = F.s;
    const CELLS = 40; // 8 tiles; tile edges land on cell edges because the grid origin and step are multiples of 100 m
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
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(F.x0 + (ci0 + ci1) / 2 * s, 100, F.z0 + (cj0 + cj1) / 2 * s), Math.hypot(vx, vz) * s * 0.75 + 800);
      const mesh = new THREE.Mesh(geo, mat); mesh.name = 'far_' + a + '_' + b; mesh.receiveShadow = true;
      freeAfterUpload(mesh, true);
      root.add(mesh);
      far.chunks.set(a * 1000 + b, { mesh, idx, ci0, cj0, vx, vz, dirty: true });
    }
    farUpdate();
  }
  function clearFar() {
    for (const { mesh } of far.chunks.values()) {
      mesh.userData.worldReleased = true;
      root.remove(mesh);
      mesh.geometry.dispose();
    }
    far.chunks.clear();
  }
  function farUpdate(maxChunks = Infinity) {
    if (!M) return;
    const F = M.far, s = F.s;
    let built = 0;
    for (const c of far.chunks.values()) {
      if (!c.dirty) continue;
      if (built >= maxChunks) break;
      if (built > 0 && frameBudget.over(3.5)) break;
      c.dirty = false;
      let n = 0; const idx = c.idx;
      for (let j = 0; j < c.vz - 1; j++) for (let i = 0; i < c.vx - 1; i++) {
        const x = F.x0 + (c.ci0 + i) * s, z = F.z0 + (c.cj0 + j) * s;
        const tk = nk(Math.floor(x / T), Math.floor(z / T));
        if (far.hidden.has(tk) || (hills && hills.fine.has(tk))) continue;
        const k = j * c.vx + i;
        idx[n++] = k; idx[n++] = k + c.vx; idx[n++] = k + 1; idx[n++] = k + 1; idx[n++] = k + c.vx; idx[n++] = k + c.vx + 1;
      }
      c.mesh.geometry.setDrawRange(0, n);
      c.mesh.geometry.index.needsUpdate = true;
      c.mesh.visible = n > 0;
      built++;
    }
  }
  function farHole(t, on) {
    const k = nk(t.i, t.j);
    if (on === far.hidden.has(k)) return;
    on ? far.hidden.add(k) : far.hidden.delete(k); far.holeVer++;
    const c = far.chunks.get(Math.floor(t.i / 8) * 1000 + Math.floor(t.j / 8)); if (c) c.dirty = true;
  }

  // ---------- tiles ----------
  function getTile(i, j) {
    const k = nk(i, j); let t = tiles.get(k);
    if (!t) {
      t = { i, j, k, id: i + '_' + j, cx: (i + 0.5) * T, cz: (j + 0.5) * T, meta: M.tiles[i + '_' + j], want: 0, lod: 0, d: 1e9, data: null, nearS: null, parts: {}, tris: {}, task: null,
        nb: null, masked: false, driveReady: false, propCollidersReady: false, fetchP: null, fetchRes: null, failed: false, hasFull: false, vis: false, pd: 1e9, top: -1, raised: null, hard: undefined, shape: null, shaped: false, tint: null, dead: false, urban: 0 };
      tiles.set(k, t);
    }
    return t;
  }
  // Before a part is built its triangles are guessed from the manifest's building count (calibrated on the centro tiles); once built, the real number is used.
  const estimate = (t, lod) => {
    const b = t.meta ? t.meta.b : 0;
    const have = (n, f) => t.tris[n] !== undefined ? t.tris[n] : f;
    if (lod === 0) return farCity ? farCity.tris(t.k) : 0; // the baked boxes the tile shows while it has no buildings of its own
    const low = have('terrain', 1800) + have('streets', 2500 + b * 8) + have('bldLow', b * 45);
    return lod === 1 ? low : have('terrain', 5400) + have('streets', 2500 + b * 8) + have('streetsHi', 8000 + b * 40) + have('trees', 0) + have('bldFull', b * 230);
  };
  const triCount = t => { let n = 0; for (const k in t.tris) n += t.tris[k]; return n; };

  function disposeObj(o) {
    o.removeFromParent();
    o.traverse(c => {
      c.visible = false;
      c.userData.worldReleased = true;
      if (c.geometry && !c.userData.sharedGeometry) c.geometry.dispose();
      const rel = c.userData?.releaseMaterial;
      if (rel) { c.userData.releaseMaterial = null; rel(); }
      const releaseAtlas = c.userData?.releaseBuildingAtlas;
      if (releaseAtlas) { c.userData.releaseBuildingAtlas = null; releaseAtlas(); }
    });   // (not visible: the static shadow job of src/engine-lean.js holds a list of meshes for a few frames, and drawing a disposed one uploads it again)
  }
  // The JavaScript copy of the geometry. Tile terrain, streets and buildings never change once built, and collisions, masks and the minimap read the tile data, not the meshes (the fences edit theirs, the camera reads the landmarks and bridges,
  // the instanced parts move: those keep their arrays). So a mesh's arrays go once it is on the GPU and the lean renderer has its boxes. Three.js would upload them again after a lost GL context: the tile is rebuilt then (contextRestored below).
  const FREE_PARTS = new Set(['terrain', 'streets', 'streetsHi', 'paint', 'tracks', 'bldLow']);
  const onGPU = [];   // meshes whose arrays are all uploaded
  function freeAfterUpload(o, keepIndex) {   // keepIndex: the far meshes rewrite their index as tiles come and go
    if (Q.has('keepgeo')) return;   // ?keepgeo: tests that read the built geometry (tools/perf/tilehash.mjs)
    o.traverse(m => {
      if (!m.isMesh || m.isInstancedMesh) return;
      const g = m.geometry, all = Object.values(g.attributes); if (g.index && !keepIndex) all.push(g.index);
      m.userData.keepIndex = keepIndex;
      let left = all.length;
      const up = () => { if (--left === 0 && !m.userData.worldReleased) onGPU.push(m); };
      for (const a of all) { if (a.isInterleavedBufferAttribute) return; a.onUpload(up); }
    });
  }
  function freeStep() {
    for (let i = onGPU.length - 1; i >= 0; i--) {
      const m = onGPU[i], u = m.userData;
      if (u.worldReleased) { onGPU[i] = onGPU[onGPU.length - 1]; onGPU.pop(); continue; }
      const lean = hooks.occ && !m.matrixAutoUpdate && u.leanSub === undefined;   // src/engine-lean.js works out its boxes from the arrays of the frozen meshes (one it never takes as a leaf keeps them: after 20 s or so we stop asking)
      if (lean && (u.leanWait = (u.leanWait || 0) + 1) < 1200) continue;
      onGPU[i] = onGPU[onGPU.length - 1]; onGPU.pop();
      const g = m.geometry;
      if (lean) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingSphere) g.computeBoundingSphere();
      for (const k in g.attributes) g.attributes[k].array = null;
      if (g.index && !u.keepIndex && !u.leanSorting) g.index.array = null;   // (leanSorting: its sorted index is still to be uploaded, src/engine-lean.js frees it then)
      u.freed = true;
    }
  }
  // setPart from inside a tile job: the bounding spheres of the new meshes are worked out first, a slice at a time. Left to three they were computed
  // in the first frame that draws the tile, all at once (Box3.setFromBufferAttribute was a fifth of the worst frames while driving).
  function* place(t, name, obj, tris) {
    t.pendingPart = obj;
    if (obj) { const ms = []; obj.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.boundingSphere && o.geometry.attributes.position?.array) ms.push(o.geometry); });
      for (const g of ms) { g.computeBoundingSphere(); if (sliceOver()) yield; } }
    setPart(t, name, obj, tris);
    t.pendingPart = null;
  }
  function setPart(t, name, obj, tris) {
    const old = t.parts[name];
    if (old) disposeObj(old);
    if (obj && FREE_PARTS.has(name)) freeAfterUpload(obj);
    if (obj) {
      t.parts[name] = obj; t.tris[name] = tris !== undefined ? tris : (obj.userData.tris || 0);
      // nothing under the world root moves after it is placed (checked at the centro, the port, Mondello, the stadium: no matrix changed in 10 s of driving), so the matrices are
      // computed once here and the per-frame updateMatrixWorld walk skips them (it was 279 of 534 updates a frame at Quattro Canti)
      obj.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
      hooks.prep?.(obj);   // the programs its materials need are linked now, not at the first draw (src/warm.js)
      root.add(obj);
    }
    else { delete t.parts[name]; delete t.tris[name]; }
    if (name === 'terrain') farHole(t, !!obj);
    contextDirty = true;
  }

  // Read each neighbour when its turn starts. Low detail can see arrivals
  // during a time slice, while full detail uses the snapshot taken before building.
  function tileData(t, q) {
    if (q === 4) return t.data || cache.get(t.k) || null;
    const k = nk(t.i + Math.floor(q / 3) - 1, t.j + q % 3 - 1);
    return tiles.get(k)?.data || cache.get(k) || null;
  }

  const PAVEMENT_LAYERS = ['raised', 'paving'];
  const hasSurfaceRoad = r => !r.tn && !r.br && DRIVABLE.has(r.k) && r.k !== 'service' && r.p;
  const PV_N = Math.round((T + 2 * PV_M) / PV_C) + 1;

  function* paintPaving(t, neighbours, paint) {
    for (let q = 0; q < 9; q++) {
      const data = neighbours ? neighbours[q] : tileData(t, q);
      if (data?.buildings) for (const building of data.buildings) {
        if (building.yb) continue;
        paint(building.p, 0, building.p.length);
        if (building.holes) for (const hole of building.holes) paint(hole, 0, hole.length);
        if (sliceOver()) yield;
      }
      if (data?.streets) for (const layer of PAVEMENT_LAYERS) for (const [outer] of data.streets[layer] || []) {
        paint(outer, 0, outer.length, true);
        if (sliceOver()) yield;
      }
    }
  }

  function* paintRoads(t, neighbours, paint) {
    for (let q = 0; q < 9; q++) {
      const data = neighbours ? neighbours[q] : tileData(t, q);
      if (!data?.roads) continue;
      for (const road of data.roads) {
        if (!hasSurfaceRoad(road)) continue;
        paint(road.p, 0, road.p.length);
        if (sliceOver()) yield;
      }
    }
  }

  // how crowded with walls the ground is within 45 m (0 to 1), asked for by the street layers that may turn a wide pavement into a yard (src/streets.js); the field is the one terrainMesh has just made for this stage
  const densOf = t => { const f = t.pvf; return (x, z) => f ? sampleField(f, f.dens, x, z) : 0; };

  // ---------- terrain mesh of a tile ----------
  function* terrainMesh(t, stride) {
    // cells follow the near grid (5 m where the bake carved a road bench into it, else 10 m), twice as coarse at low detail
    const tc = tileCarved(t.k), cell = tileQuays(t.k) ? Math.min(t.nearStep || 5, tc === 2 ? 2.5 : 5) : tc === 2 ? 2.5 : t.nearStep || (t.shape || tc ? 5 : 25), step = cell * stride, n = Math.round(T / step) + 1;   // (a river trench or tunnel cutting needs fine cells)
    const x0 = t.i * T, z0 = t.j * T;
    // a tunnel's open cutting (src/bridges.js) is walled: at full detail the terrain is cut away along its walls and stands as it is up to them (its ground
    // without the cutting), the floor being the tunnel's own mesh; on a coarser grid the step is left to the cells
    const clip = stride === 1 && cutTouches(x0, z0, x0 + T, z0 + T);
    const g0 = clip ? (x, z) => { const y = tileGround(x, z); return y === undefined ? groundY(x, z) : dumpGround(x, z, raveGround(x, z, pitchGround(x, z, carveQuay(x, z, carve(x, z, y, true))))); } : groundY;
    const g = TERRCHECK ? memoised(g0) : g0;   // ?terrcheck: one answer for one place
    const nb = n * n, total = nb + 4 * n;   // the grid, then the skirt (below)
    const urban = t.urban;
    const vertexInput = () => ({
      n, capacity: total, step, x0, z0, urban, uvs: 1 / GROUND_TEX.terrain.metres,
      tint: t.tint ? tintFlat(t) : null, pavez: pavezFlat(), gt: t.gt?.t || null,
      gtSt: GT_STEP.t, gr: GR, hist: [HIST_R0, HIST_R1], pal: PAL,
    });
    // Low detail cells cannot follow a road bench: on a steep hillside a coarse cell would cover the road for hundreds of metres (the
    // owner saw hidden roads under Monte Pellegrino). On benched tiles each low detail vertex drops to the lowest ground within 5 m,
    // so the terrain never rises above a road beside it; the notch this leaves is far below what is visible at that distance.
    const lowerGround = t.benched && stride > 1 ? (x, z, y) => {
      for (let q = 0; q < 8; q++) {
        const angle = q * 0.7853982, height = g(x + Math.cos(angle) * 5, z + Math.sin(angle) * 5);
        if (height < y) y = height;
      }
      return y;
    } : null;
    // The ground is asked for the vertex and a step to each side of it: those are the grid's own points, so the grid (and one ring round it) is sampled once, a fifth of the calls. Exact only when the
    // steps add up without rounding (x0 and z0 are multiples of 500, so any step that is a multiple of 0.5 does): otherwise each point asks as before.
    const NL = n + 2; let lat = step * 2 === Math.round(step * 2) ? new Float64Array(NL * NL) : null;
    const fillLat = function* () { for (let j = 0; j < NL; j++) { for (let i = 0; i < NL; i++) lat[j * NL + i] = g(x0 + (i - 1) * step, z0 + (j - 1) * step); if (sliceOver()) yield; } };
    if (lat) yield* fillLat();
    // The vertices' number work (slope, normals, colours, weights) goes to the pool when there is one (src/terrain-task.js): the lattice of ground heights, the fields and the land cover are sent, the arrays come back.
    let pooled = lat !== null && workPool.usesWorkers(), pooledRes = null;
    const held = t.nb ? t.nb.map((d, q) => q === 4 ? t.data : d) : null, nbData = held || (pooled || TERRCHECK ? neighbourData(t) : null);   // the full detail's own (neighbourGround), else fixed now, for the task and (?terrcheck) for the fields made here
    if (pooled) {
      let lowY = null;
      if (lowerGround) {
        lowY = new Float64Array(nb);
        for (let j = 0; j < n; j++) {
          for (let i = 0; i < n; i++) lowY[j * n + i] = lowerGround(x0 + i * step, z0 + j * step, lat[(j + 1) * NL + i + 1]);
          if (sliceOver()) yield;
        }
      }
      const fld = yield* fieldsPayload(t, nbData);
      let res = null;
      const latSent = TERRCHECK ? lat.slice() : lat;
      const transfer = [];
      if (!TERRCHECK) {
        transfer.push(lat.buffer);
        if (lowY) transfer.push(lowY.buffer);
        // The clipped rings belong to this task. Tile caches and colour tables remain on the main thread.
        for (const f of fld.rings) if (f) transfer.push(f.b.xy.buffer, f.s.xy.buffer);
        for (const f of fld.roads) if (f) transfer.push(f.xy.buffer);
      }
      const priority = t.d < CFG.guard ? 0 : t.vis ? 5 : 10;
      yield workPool.run('terrain', { ...vertexInput(), capacity: TERRCHECK ? nb : total, lat: latSent, lowY, fld }, transfer, null, priority).then(r => { res = r; }, () => {});
      if (!res && !lat.length) { lat = new Float64Array(NL * NL); yield* fillLat(); }   // the task failed with the lattice already handed over to it (its buffer went with the message and is empty here): made again for the loop below, which read heights that were not numbers
      pooledRes = res; pooled = !!res;
      if (res) t.pvf = res.pvf;
    }
    // The worker attributes already have room for the skirt and are owned by this tile.
    let attributes = pooledRes;
    if (!pooled || TERRCHECK) {
      const ds = held || (TERRCHECK && pooledRes ? nbData : undefined);
      const pvf = yield* paveField(T, t.i, t.j, paint => paintPaving(t, ds, paint), sliceOver);
      const rdf = yield* roadField(T, t.i, t.j, paint => paintRoads(t, ds, paint), sliceOver);
      if (TERRCHECK && pooledRes) {   // ?terrcheck: the pool's fields against these
        const eq = (A, B, ks) => A === null ? B === null : B !== null && ks.every(k => u32eq(A[k], B[k]) && A.x0 === B.x0 && A.z0 === B.z0 && A.n === B.n);
        const chk = window.__terrCheck || (window.__terrCheck = { tiles: 0, vertices: 0, bad: [] });
        if (!eq(pvf, pooledRes.pvf, ['dist', 'dens', 'dr']) || !eq(rdf, pooledRes.rdf, ['dist'])) chk.bad.push(t.id + ' stride ' + stride + ': the paving or road field differs');
        (chk.fields || (chk.fields = { tiles: 0 })).tiles++;
      }
      t.pvf = pvf;
      attributes = yield* terrainVertices({ ...vertexInput(), lat, pvf, rdf }, sliceOver, g, lowerGround, pavezFlat);
    }
    const { pos, nor, col, uv, pav, yar, rda } = attributes;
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
    const xv = [], xi = [];   // cut cells: their pieces outside the cutting, as new vertices (interpolated in the triangle, so the surface is unchanged) after the skirt's
    const piece = (A, B, Cc, P) => {
      const ax = pos[A * 3], az = pos[A * 3 + 2], bx = pos[B * 3], bz = pos[B * 3 + 2], cx = pos[Cc * 3], cz = pos[Cc * 3 + 2], det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const ids = [];
      for (let q = 0; q < P.length; q += 2) {
        const x = P[q], z = P[q + 1], wa = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, wb = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, wc = 1 - wa - wb;
        ids.push(total + xv.length); xv.push([A, B, Cc, wa, wb, wc]);
      }
      for (let q = 1; q + 1 < ids.length; q++) xi.push(ids[0], ids[q], ids[q + 1]);
    };
    const tri = (A, B, Cc) => {
      const pc = clip ? cutPieces(pos[A * 3], pos[A * 3 + 2], pos[B * 3], pos[B * 3 + 2], pos[Cc * 3], pos[Cc * 3 + 2]) : null;
      if (!pc) { idx[ii++] = A; idx[ii++] = B; idx[ii++] = Cc; return; }
      for (const P of pc.out) piece(A, B, Cc, P);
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
    if (xv.length || ii < nIdx) {   // the cut: append the pieces' vertices (every attribute interpolated) and indices
      const nv = total + xv.length, sz = [3, 3, 3, 2, 1, 1, 1];
      A = A.map((a, q) => { const b = new Float32Array(nv * sz[q]); b.set(a); const d = sz[q];
        for (let v = 0; v < xv.length; v++) { const [a0, a1, a2, w0, w1, w2] = xv[v], o = (total + v) * d; for (let c = 0; c < d; c++) b[o + c] = a[a0 * d + c] * w0 + a[a1 * d + c] * w1 + a[a2 * d + c] * w2; }
        return b; });
      I = nv < 65536 ? new Uint16Array(ii + xi.length) : new Uint32Array(ii + xi.length); I.set(idx.subarray(0, ii)); I.set(xi, ii); ii += xi.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(A[0], 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(A[1], 3));
    geo.setAttribute('color', new THREE.BufferAttribute(A[2], 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(A[3], 2));
    geo.setAttribute('aPave', new THREE.BufferAttribute(A[4], 1));
    geo.setAttribute('aYard', new THREE.BufferAttribute(A[5], 1));
    geo.setAttribute('aRoad', new THREE.BufferAttribute(A[6], 1));
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(geo, getLowMats().terrain); m.receiveShadow = true; m.name = 'terrain_' + t.id;
    m.userData.tris = ii / 3; m.userData.cut = clip;
    return m;
  }

  // Overlapping footprints in the map data put two walls in the same plane facing the same way, and the pair flickers. A wall that lies wholly
  // inside another one of the same plane (along it and in height) can never be seen: its two triangles are folded away. Partial overlaps stay.
  function hideCoveredWalls(wp, wi, nv, wu) {
    const planes = new Map();
    for (let v = 0; v < nv; v += 4) {
      const o = v * 3, ax = wp[o], az = wp[o + 2], bx = wp[o + 3], bz = wp[o + 5], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      const nx = dz / len, nz = -dx / len, u0 = -nz * ax + nx * az, u1 = -nz * bx + nx * bz;
      const k = Math.round(Math.atan2(nz, nx) * 200) * 1e7 + Math.round((nx * ax + nz * az) * 20);   // ~0.3 degrees, 5 cm (a number: no string per wall)
      const w = [Math.min(u0, u1), Math.max(u0, u1), Math.min(wp[o + 1], wp[o + 4]), wp[o + 7], v];
      const L = planes.get(k); if (L) L.push(w); else planes.set(k, [w]);
    }
    const e = 0.05, eb = 0.7;   // eb: the foot of a wall is 0.6 m under the ground, a lower foot is never seen
    for (const L of planes.values()) {
      if (L.length < 2) continue;
      for (let i = 0; i < L.length; i++) { const a = L[i]; if (a[4] < 0) continue;
        for (let j = 0; j < L.length; j++) { const b = L[j]; if (i === j || b[4] < 0) continue;
          if (a[0] >= b[0] - e && a[1] <= b[1] + e && a[2] >= b[2] - eb && a[3] <= b[3] + e && (j > i || a[0] > b[0] + e || a[1] < b[1] - e || a[2] > b[2] + e || a[3] < b[3] - e)) {   // a inside b (of two equal ones, the later goes)
            const t = (a[4] / 4) * 6; for (let q = 0; q < 6; q++) wi[t + q] = a[4];   // every wall writes 4 corners and 6 indices, in step
            a[4] = -1; break;
          }
          // b covers one end of a, over a's whole height: a is cut back to where b ends
          if (a[2] >= b[2] - eb && a[3] <= b[3] + e && b[0] < a[1] - e && b[1] > a[0] + e && (b[0] <= a[0] + e) !== (b[1] >= a[1] - e)) {
            const cut = b[0] <= a[0] + e ? b[1] : b[0];
            trimWall(wp, wu, a[4], cut, b[0] <= a[0] + e);
            if (b[0] <= a[0] + e) a[0] = cut; else a[1] = cut;
          } } }
    }
  }
  // Moves one end of wall v (4 corners: a low, b low, b top, a top) to the point `cut` along its line; `low`: the end with the smaller coordinate.
  function trimWall(wp, wu, v, cut, low) {
    const o = v * 3, ax = wp[o], az = wp[o + 2], bx = wp[o + 3], bz = wp[o + 5], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len, ua = -nz * ax + nx * az, ub = -nz * bx + nx * bz, t = (cut - ua) / (ub - ua);
    const moveA = (ua < ub) === low;   // the end to move is a when a is on the cut side
    const px = ax + dx * t, pz = az + dz * t, py = wp[o + 1] + (wp[o + 4] - wp[o + 1]) * t, uu = wu[v * 2] + (wu[v * 2 + 2] - wu[v * 2]) * t, vv = wu[v * 2 + 1] + (wu[v * 2 + 3] - wu[v * 2 + 1]) * t;
    const [lo, hi] = moveA ? [0, 3] : [1, 2];   // the low and top corners of that end
    wp[o + lo * 3] = px; wp[o + lo * 3 + 1] = py; wp[o + lo * 3 + 2] = pz; wp[o + hi * 3] = px; wp[o + hi * 3 + 2] = pz;
    wu[v * 2 + lo * 2] = uu; wu[v * 2 + lo * 2 + 1] = vv; wu[v * 2 + hi * 2] = uu;
  }

  // The visual and collision passes must select the same authored roof solids.
  // Reuse the caller's array to avoid allocating a new list for each building.
  function buildingSolids(b, d, solids) {
    solids.length = 0;
    let sh = d.near ? 0 : -b.g;
    if (b.e) { let lo = Infinity; for (let i = 0; i < b.p.length; i += 2) lo = Math.min(lo, groundY(b.p[i], b.p[i + 1])); sh = lo - b.g; }
    if (b.r === undefined) solids.push([b.p, null]);
    else if (!b.split) solids.push([b.p, b.r + sh]);
    else for (const [poly, rr] of b.parts || []) solids.push([poly, rr + sh]);
  }

  // ---------- low-detail buildings: plain extrusions ----------
  function* lowBuildings(t) {
    const d = t.data, skip = ctx.skip;
    // typed from the start and grown by doubling (plain arrays by push were a fifth of all the garbage of a load)
    const roomF = (a, n) => { if (n <= a.length) return a; const b = new Float32Array(Math.max(n, a.length * 2)); b.set(a); return b; };
    let wp = new Float32Array(12288), wn = new Float32Array(12288), wc = new Float32Array(12288), wu = new Float32Array(8192), wi = new Uint32Array(6144), rp = new Float32Array(6144), rc = new Float32Array(6144);
    let wv = 0, rv = 0, nwi = 0;
    const solids = [];
    for (const b of d.buildings) {
      if (skip.has(b.id)) continue;
      if (sliceOver()) yield;
      buildingSolids(b, d, solids);
      for (const [flat, roofAbs] of solids) {
        const pts = pairs(flat); if (pts.length < 3) continue;
        let area = signedArea(pts); if (Math.abs(area) < 12) continue;
        if (area < 0) pts.reverse();
        const gs = pts.map(p => groundY(p[0], p[1]));
        let gmax = -1e9, gmin = 1e9; for (const y of gs) { gmax = Math.max(gmax, y); gmin = Math.min(gmin, y); }
        const roof = Math.max(roofAbs === null ? gmax + b.h : roofAbs, gmax + 2.5);
        const col = PLASTER[b.c % PLASTER.length], v = 0.92 + ((b.c >> 4) % 9) * 0.02;
        const cr = col.r * v, cg = col.g * v, cb = col.b * v;
        let acc = 0;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], bb = pts[(i + 1) % pts.length], dx = bb[0] - a[0], dz = bb[1] - a[1], len = Math.hypot(dx, dz);
          if (len < 0.3) continue;
          const nx = dz / len, nz = -dx / len, ya = gs[i] - 0.6, yb = gs[(i + 1) % pts.length] - 0.6, base = Math.min(ya, yb);
          const u0 = acc / 7.2, u1 = (acc + len) / 7.2, v0a = (ya - base) / 6.6, v0b = (yb - base) / 6.6, vt = (roof - base) / 6.6;
          const o3 = wv * 3, o2 = wv * 2, n3 = o3 + 12;
          wp = roomF(wp, n3); wn = roomF(wn, n3); wc = roomF(wc, n3); wu = roomF(wu, o2 + 8);
          if (nwi + 6 > wi.length) { const w2 = new Uint32Array(wi.length * 2); w2.set(wi); wi = w2; }
          wp[o3] = a[0]; wp[o3 + 1] = ya; wp[o3 + 2] = a[1]; wp[o3 + 3] = bb[0]; wp[o3 + 4] = yb; wp[o3 + 5] = bb[1]; wp[o3 + 6] = bb[0]; wp[o3 + 7] = roof; wp[o3 + 8] = bb[1]; wp[o3 + 9] = a[0]; wp[o3 + 10] = roof; wp[o3 + 11] = a[1];
          for (let q = 0; q < 4; q++) { const o = o3 + q * 3; wn[o] = nx; wn[o + 1] = 0; wn[o + 2] = nz; wc[o] = cr; wc[o + 1] = cg; wc[o + 2] = cb; }
          wu[o2] = u0; wu[o2 + 1] = v0a; wu[o2 + 2] = u1; wu[o2 + 3] = v0b; wu[o2 + 4] = u1; wu[o2 + 5] = vt; wu[o2 + 6] = u0; wu[o2 + 7] = vt;
          wi[nwi++] = wv; wi[nwi++] = wv + 2; wi[nwi++] = wv + 1; wi[nwi++] = wv; wi[nwi++] = wv + 3; wi[nwi++] = wv + 2; wv += 4;
          acc += len;
        }
        try {
          const contour = pts.map(p => new THREE.Vector2(p[0], p[1])), tris = THREE.ShapeUtils.triangulateShape(contour, []);
          const rcol = b.rc ? _lr.set('#' + b.rc) : (roof - gmin < 9 && (b.c & 3) === 0) ? TERRACOTTA : ROOFS[b.c % ROOFS.length];   // b.rc: the orthophoto roof colour
          const rr = rcol.r * v, rg = rcol.g * v, rbl = rcol.b * v;
          rp = roomF(rp, (rv + tris.length * 3) * 3); rc = roomF(rc, (rv + tris.length * 3) * 3);
          for (const tr of tris) {
            const a = pts[tr[0]]; let bq = pts[tr[1]], c = pts[tr[2]];
            if ((bq[1] - a[1]) * (c[0] - a[0]) - (bq[0] - a[0]) * (c[1] - a[1]) < 0) { const q = bq; bq = c; c = q; }
            for (let q = 0; q < 3; q++) { const p = q === 0 ? a : q === 1 ? bq : c, o = rv++ * 3; rp[o] = p[0]; rp[o + 1] = roof; rp[o + 2] = p[1]; rc[o] = rr; rc[o + 1] = rg; rc[o + 2] = rbl; }
          }
        } catch (e) { /* skip broken ring */ }
      }
    }
    const g = new THREE.Group();
    const mk = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; g.add(m); };
    yield;   // a slice of its own
    hideCoveredWalls(wp, wi, wv, wu);
    if (nwi) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(wp.slice(0, wv * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(wn.slice(0, wv * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(wc.slice(0, wv * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(wu.slice(0, wv * 2), 2));
      geo.setIndex(new THREE.BufferAttribute(wv < 65536 ? new Uint16Array(wi.subarray(0, nwi)) : wi.slice(0, nwi), 1));
      mk(geo, getLowMats().wall, 'low_walls');
    }
    yield;
    if (rv) {
      const geo = new THREE.BufferGeometry(), color = new THREE.BufferAttribute(rc.slice(0, rv * 3), 3);
      geo.setAttribute('position', new THREE.BufferAttribute(rp.slice(0, rv * 3), 3));
      geo.setAttribute('color', color);
      // Roof normals are constant. They neither affect vertex identity nor need a pre-weld buffer.
      weld(geo);
      const vertices = geo.attributes.position.count, normals = new Float32Array(vertices * 3);
      for (let i = 0; i < vertices; i++) normals[i * 3 + 1] = 1;
      const roofColor = geo.attributes.color;
      geo.deleteAttribute('color');
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setAttribute('color', roofColor);
      if (!geo.index) geo.setIndex(Array.from({ length: rv }, (_, i) => i));
      mk(geo, getLowMats().roof, 'low_roofs');
    }
    g.userData.tris = (nwi + rv) / 3;
    return g;
  }

  // ---------- physics: wall segments, street names, road vertices (full-detail tiles only) ----------
  // Roofs, for the flying lapa (src/vehicle-air.js): per full-detail tile, the footprints with the height of their roof, in a 24 m grid (roofAt below).
  // The height is the one lowBuildings extrudes to; a wall segment carries it as seg.top, so a flying car clears a wall only above its roof.
  const RC = 24, rk = (ix, iz) => ix * 100003 + iz;
  function roofTops(b, d) {   // [[flat ring, top]] of one building: its roof elevation per solid
    const solids = [], out = [];
    buildingSolids(b, d, solids);
    for (const [flat, roofAbs] of solids) {
      let gmax = -1e9; for (let i = 0; i < flat.length; i += 2) gmax = Math.max(gmax, groundY(flat[i], flat[i + 1]));
      out.push([flat, Math.max(roofAbs === null ? gmax + b.h : roofAbs, gmax + 2.5)]);
    }
    return out;
  }
  function* registerPhysics(t) {
    const d = t.data;
    const roofs = t.roofs = new Map(), tops = new Map();   // roofs: cell -> records; tops: building id -> highest roof
    const addRing = (flat, top, isHole = false, buildingId = null) => {
      if (!flat || flat.length < 6) return;
      const sa = signedAreaFlat2D(flat);
      if (Math.abs(sa) < 1e-4) return;
      const sign = (sa >= 0 ? 1 : -1) * (isHole ? -1 : 1);
      const p = pairs(flat);
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        if (len < 0.01) continue;
        const seg = [a[0], a[1], b[0], b[1]];
        seg.top = top;
        seg.nx = (dz / len) * sign;
        seg.nz = (-dx / len) * sign;
        seg.bld = buildingId;
        wallGrid.addSeg(t.k, seg, a[0], a[1], b[0], b[1]);
      }
    };
    // city landmarks may swap a footprint's walls for their own (the stadium's gate, the Politeama railing)
    const lms = cityIn(t).concat(CENTRO_LANDMARKS.filter(l => Math.floor(l.x / T) === t.i && Math.floor(l.z / T) === t.j)), drop = new Set(lms.flatMap(l => l.dropWalls || []));   // (the centro landmarks only bring walls: their models are built by lmJob)
    for (const b of d.buildings) {
      const solidWall = !drop.has(b.id) && !b.yb;
      const rt = b.yb ? [] : roofTops(b, d);
      let top = -1e9; for (const [flat, h] of rt) {
        top = Math.max(top, h);
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < flat.length; i += 2) { x0 = Math.min(x0, flat[i]); x1 = Math.max(x1, flat[i]); z0 = Math.min(z0, flat[i + 1]); z1 = Math.max(z1, flat[i + 1]); }
        const rec = { x0, z0, x1, z1, flat, holes: b.holes, h: h - 0.9, top: h, solid: solidWall, id: b.id };   // 0.9: the parapet; a flat roof is walked on under it
        for (let ix = Math.floor(x0 / RC); ix <= Math.floor(x1 / RC); ix++) for (let iz = Math.floor(z0 / RC); iz <= Math.floor(z1 / RC); iz++) { const k = rk(ix, iz); let a = roofs.get(k); if (!a) roofs.set(k, a = []); a.push(rec); }
      }
      tops.set(b.id, top);
      if (!solidWall) { if (sliceOver()) yield; continue; }
      addRing(b.p, top, false, b.id);
      if (b.holes) b.holes.forEach(h => addRing(h, top, true, b.id));
      if (sliceOver()) yield;
    }
    for (const l of lms) { let top = -1e9; for (const id of l.dropWalls || []) top = Math.max(top, tops.get(id) ?? -1e9); for (const w of l.walls || []) { w.top = top > -1e9 ? top : groundY(w[0], w[1]) + 25; wallGrid.addSeg(t.k, w, w[0], w[1], w[2], w[3]); } }
    for (const r of d.roads) {
      const p = r.p, spawnable = DRIVABLE.has(r.k) || r.k === 'track';
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1];
        if (r.n) nameGrid.addSeg(t.k, [ax, az, bx, bz, r.n, r.w], ax, az, bx, bz);
        if (spawnable) { const v = [ax, az, Math.atan2(bx - ax, bz - az)]; v.t = t.k; roadVerts.push(v); }
      }
      if (sliceOver()) yield;
    }
    t.phys = true;
  }
  function unregisterPhysics(t) {
    t.driveReady = false;
    const hasPendingSegs = wallGrid.byTile.has(t.k) || nameGrid.byTile.has(t.k);
    if (!t.phys && t.roofs == null && !hasPendingSegs) return;
    t.roofs = null;
    wallGrid.removeTile(t.k); nameGrid.removeTile(t.k);
    let w = 0; for (let r = 0; r < roadVerts.length; r++) if (roadVerts[r].t !== t.k) roadVerts[w++] = roadVerts[r];
    roadVerts.length = w;
    t.phys = false;
  }

  // ---------- surface masks: raised ground (sidewalks, grass: the car bumps up onto them) and hard ground (asphalt, paving, raised) ----------
  // 0.5 m cells, bit-packed, drawn band by band into one canvas: raised+green in the red channel, asphalt+paving+raised in green.
  // Anything not hard (park ground, dirt, hillside) is off-road for drivePlayer().
  const RK = 2, RW = T * RK, BAND = 50;
  const maskLayers = [
    ['asphalt', '#0f0'], ['paving', '#0f0'], ['raised', '#ff0'], ['median', '#ff0'],
    ['green', '#f00'], ['verge', '#0f0'], ['sand', '#00f'],
  ];
  let rcv = null, rg = null;
  function* buildRaised(t) {
    const st = t.data.streets;
    const x0 = t.i * T, z0 = t.j * T, bands = Array.from({ length: RW / BAND }, () => []);
    let any = false;
    for (const [layer, col] of maskLayers) for (const poly of st[layer] || []) {
      any = true;
      const outer = poly[0];
      let lo = 1e9, hi = -1e9;
      for (let i = 1; i < outer.length; i += 2) {
        lo = Math.min(lo, outer[i]); hi = Math.max(hi, outer[i]);
      }
      const first = Math.max(0, Math.ceil((lo - z0) * RK / BAND) - 1);
      const last = Math.min(bands.length - 1, Math.floor((hi - z0) * RK / BAND));
      const entry = { poly, col };
      for (let band = first; band <= last; band++) bands[band].push(entry);
    }
    if (!any) { t.raised = t.hard = t.sandb = null; buildGravel(t); return; }
    if (!rcv) { rcv = document.createElement('canvas'); rcv.width = RW; rcv.height = BAND; rg = rcv.getContext('2d', { willReadFrequently: true }); }
    const bitsR = new Uint8Array(RW * RW / 8), bitsH = new Uint8Array(RW * RW / 8);
    let bitsS = null;   // e6: beach sand, the third channel (null while the tile has none)
    if ((st.sand || []).length) bitsS = new Uint8Array(RW * RW / 8);
    for (let band = 0; band < bands.length; band++) {
      const y0 = band * BAND;
      rg.setTransform(1, 0, 0, 1, 0, 0); rg.globalCompositeOperation = 'source-over'; rg.fillStyle = '#000'; rg.fillRect(0, 0, RW, BAND);
      rg.globalCompositeOperation = 'lighter';
      for (const { poly, col } of bands[band]) {
        rg.fillStyle = col; rg.beginPath();
        for (const ring of poly) for (let i = 0; i < ring.length; i += 2) rg[i ? 'lineTo' : 'moveTo']((ring[i] - x0) * RK, (ring[i + 1] - z0) * RK - y0);
        rg.fill('evenodd');
      }
      const img = rg.getImageData(0, 0, RW, BAND).data, px = new Uint32Array(img.buffer, img.byteOffset, RW * BAND), base = band * BAND * RW;
      for (let q = 0, n = RW * BAND; q < n; q++) {
        if (px[q] === 0xff000000) continue; // opaque black: neither mask (little-endian RGBA)
        const b = base + q, o = q * 4;
        if (img[o] > 127) bitsR[b >> 3] |= 1 << (b & 7);
        if (img[o + 1] > 127) bitsH[b >> 3] |= 1 << (b & 7);
        if (bitsS && img[o + 2] > 127) bitsS[b >> 3] |= 1 << (b & 7);
      }
      yield;
    }
    t.raised = bitsR; t.hard = bitsH; t.sandb = bitsS;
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
  const raised = (x, z) => maskAt(x, z, 'raised') === true || pitchDepth(x, z) > 0 || raveSurf(x, z) >= 0;   // the stadium's playing area counts as raised ground: the lapa stands on the track and the pitch like on a pavement (src/stadium-ground.js); so do the dance floor of the rave and its track, drawn over the forest floor (src/rave-ground.js)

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
      if (distanceToSegment(x, z, s[0], s[1], s[2], s[3]) < s[4]) return true;
    }
    return false;
  }
  // [grip lost (0..1, as a pothole does), drag (1/s), bump size, bump spacing (m)]
  const SURF = [null, [0.22, 0.06, 0.35, 2.2], [0.38, 0.14, 0.8, 1.6], [0.7, 0.55, 0.3, 2.6], [0.5, 0.2, 1.2, 1.4]];
  let bumpPhase = 0;
  function surfaceAt(x, z, deck) {
    const rv = raveSurf(x, z); if (rv >= 0) return rv;   // the dance floor of the rave and its track (src/rave-ground.js)
    const dv = dumpSurf(x, z); if (dv >= 0) return dv;   // the pad, the track and the pit of the landfill (src/discarica-ground.js)
    const hard = maskAt(x, z, 'hard');
    const i = Math.floor(x / T), j = Math.floor(z / T), t = tiles.get(nk(i, j));
    if (t && t.gsegs && onGravel(t, x, z)) return 1;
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
  const blurOffsets = [20, 45].flatMap(radius => Array.from({ length: 8 }, (_, k) => {
    const angle = k * Math.PI / 4;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }));
  function* computeShape(t) {
    if (t.shaped) return;
    t.shaped = true;
    if (t.nearS) return;   // near grids already carry the bench baked by tools/tiles.py
    const roads = t.data.roads.filter(r => SHAPE_ROADS.has(r.k) && !r.tn && !r.br);
    if (!roads.length) return;
    // unshaped ground at any position, from whichever tile owns it (a tile's own grid clamps at its edge, which would put a step in the bench at tile borders)
    const base = (x, z) => { const o = tiles.get(nk(Math.floor(x / T), Math.floor(z / T))); return o && o.nearS ? o.nearS(x, z) : farM(x, z); };
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const y = base(t.i * T + i * T / 8, t.j * T + j * T / 8); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (hi - lo < 12) return;
    const blur = (x, z) => {
      let sum = base(x, z);
      for (const [dx, dz] of blurOffsets) sum += base(x + dx, z + dz);
      return sum / (blurOffsets.length + 1);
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
  // (lifted just above the park grass layer, streets.js green = CURB + 0.01 with polygon offset -5, or tracks in parks would be buried). Textured with the verge's dust and grit (a flat #a48c66 band, as wide as a road,
  // was the tan stripe beside 12 of the 45 south-east viewpoints), narrower than the mapped width, and left out where the street layers already cover the ground (the hard mask: asphalt, paving, pavements).
  const TRACK_COL = new THREE.Color().setRGB(1.2, 0.95, 0.68);   // a tint over the verge texture (dusty grey-brown): packed earth, a little warmer than the verges
  let trackMat = null;
  const MOUTH_COL = new THREE.Color().setRGB(0.93, 0.92, 0.9);   // the asphalt texture as it is, a shade darker than the town's (patched, dusty)
  // The last MOUTH m of a track before it meets a road with asphalt are paved too, as in the photos of the country lanes (zs39, Villabate: the photo is on asphalt 10 m up
  // a track that OSM tags gravel, where it turns onto the lane): the track is resampled every 3 m and the stretch that near the asphalt is drawn with the asphalt texture,
  // in a second mesh of the same group (one more draw call in a tile with tracks).
  const MOUTH = 11, MOUTH_STEP = 3;
  let mouthMat = null;
  function* buildTracks(t) {
    const roads = t.data.roads.filter(r => r.k === 'track'); if (!roads.length) return null;
    const out = [[], []].map(() => ({ P: [], N: [], Cc: [], UV: [], I: [] })), MS = [GROUND_TEX.verge.metres, GROUND_TEX.asphalt.metres];   // 0 earth, 1 the paved mouths
    const hard = (x, z, tx, tz) => maskAt(x, z, 'hard') === true || maskAt(x + tz * 2.5, z - tx * 2.5, 'hard') === true || maskAt(x - tz * 2.5, z + tx * 2.5, 'hard') === true;
    for (const r of roads) {
      const p = resamplePolyline(r.p, MOUTH_STEP), hw = Math.max(r.w || 3.5, 2.2) * 0.34;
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
          o.P.push(lx, groundY(lx, lz) + 0.17, lz, rx, groundY(rx, rz) + 0.17, rz); o.N.push(0, 1, 0, 0, 1, 0);
          o.UV.push(lx / M, lz / M, rx / M, rz / M);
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
    trackMat = trackMat || new THREE.MeshStandardMaterial({ map: GROUND_TEX.verge, vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    mouthMat = mouthMat || new THREE.MeshStandardMaterial({ map: GROUND_TEX.asphalt, vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    for (const kind of [0, 1]) {
      const o = out[kind]; if (!o.I.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.P), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(o.N), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.Cc), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(o.UV), 2));
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(o.I), 1));
      const m = new THREE.Mesh(geo, kind ? mouthMat : trackMat); m.receiveShadow = true; m.name = kind ? 'track_mouths' : 'tracks';
      g.add(m); tris += o.I.length / 3;
    }
    g.userData.tris = tris;
    return g;
  }

  // ---------- trees: cheap instanced pines in forest areas, a few in parks (full-detail tiles only) ----------
  // n4: Aleppo and stone pines in the Favorita and at Mondello, one instanced mesh per species.
  const STONE_SHARE = { favorita: 0.22, mondello: 0.4, valdesi: 0.4, lido: 0.4, sferra: 0.25 }, HOLM_SHARE = { favorita: 0.45 };   // the Favorita is mostly holm oak and the other dark broadleaves, with stone and Aleppo pines among them (src/species.js MIX.favorita)
  const treeMat = treeDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));   // The leaf sprays are open sheets.
  const hash2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  function* buildTrees(t) {
    const d = t.data, areas = (d.areas || []).filter(a => a.k === 'forest' || a.k === 'green').map(a => {
      const bounds = boundedRing(a.p);
      // The woods have their own trees. The town parks use the props species selection.
      bounds.p = a.k === 'forest' ? 0.72 : Math.min(bounds.x1 - bounds.x0, bounds.z1 - bounds.z0) > 400 ? 0.36 : 0;
      return bounds;
    });
    if (!areas.length) return null;
    // building footprints (bbox grid), so no tree grows through a house
    const BC = 30, bg = new Map();
    for (const b of d.buildings) {
      const e = boundedRing(b.p), { x0, z0, x1, z1 } = e;
      for (let cx = Math.floor(x0 / BC); cx <= Math.floor(x1 / BC); cx++) for (let cz = Math.floor(z0 / BC); cz <= Math.floor(z1 / BC); cz++) { const k = cx * 100003 + cz; let l = bg.get(k); if (!l) bg.set(k, l = []); l.push(e); }
      if (sliceOver()) yield;
    }
    const inBld = (x, z) => { const l = bg.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)); if (!l) return false; for (const e of l) if (x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && inPoly(e.pts, x, z)) return true; return false; };
    const SP = 14, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const mats = [], cols = [], smats = [], scols = [], hmats = [], hcols = [], rows = { holm: [[], []], holm_b: [[], []], stone: [[], []], aleppo: [[], []] }, MAX = 1400, nTrees = () => mats.length + smats.length + hmats.length + rows.holm[0].length + rows.holm_b[0].length + rows.stone[0].length + rows.aleppo[0].length;
    // The wood closes over its roads (Viale Diana: a tunnel of oaks): a tree every 7 to 9 m on both sides of a road that runs through a wood, big enough for the crowns to meet over the carriageway. The trunks stay 2.2 m clear of the asphalt.
    const wooded = (x, z) => { for (const a of areas) if (a.p > 0 && x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && inPoly(a.pts, x, z)) return true; return false; };
    for (const r of d.roads || []) {
      if (r.k !== 'tertiary' && r.k !== 'secondary' && r.k !== 'primary' && r.k !== 'unclassified' && r.k !== 'residential' && r.k !== 'service') continue;
      const p = r.p, half = (r.w || 6) / 2;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az;
        const L = Math.hypot(dx, dz); if (L < 1) continue;
        const nx = -dz / L, nz = dx / L;
        for (let qd = hash2(ax, az) * 7; qd < L; qd += 6.8 + hash2(ax + qd, az) * 2.6) {
          for (const sd of [-1, 1]) {
            const off = half + 2.2 + hash2(qd * 1.7 + sd, az * 0.3) * 2.6, x = ax + dx * qd / L + nx * sd * off, z = az + dz * qd / L + nz * sd * off;
            if (x < t.i * T || x >= (t.i + 1) * T || z < t.j * T || z >= (t.j + 1) * T || !wooded(x, z)) continue;
            if (maskAt(x, z, 'hard') === true || inBld(x, z) || treeCleared(x, z) || nTrees() >= MAX) continue;
            const u = hash2(x * 0.7 + 3.3, z * 1.3 - 8.1), kind = HOLM_SHARE[zoneAt(x, z, '', 1e9)] && u < 0.62 ? (hash2(x * 1.9 + 5.1, z * 0.6 - 2.7) < 0.5 ? 'holm' : 'holm_b') : u < (STONE_SHARE[zoneAt(x, z, '', 1e9)] ?? 0.08) + 0.3 ? 'stone' : 'aleppo', s = (kind.startsWith('holm') ? 1.5 : 1.15) + hash2(x + 1.9, z + 4.2) * 0.45;
            q.setFromAxisAngle(up, hash2(x, z + 9.1) * 6.28); sc.set(s, s * (0.92 + hash2(z, x) * 0.2), s); pos.set(x, groundY(x, z) - 0.1, z); m4.compose(pos, q, sc);
            const v = 0.82 + hash2(x - 5.5, z + 2.2) * 0.3; col.setRGB(v * (1 + hash2(z, x) * 0.1), v * (0.96 + hash2(z, z) * 0.08), v * 0.92);
            rows[kind][0].push(m4.clone()); rows[kind][1].push(col.clone());
          }
        }
      }
      if (sliceOver()) yield;
    }
    for (const dense of raveWoodTile(t.i * T, t.j * T, T) ? [false, true] : [false]) for (let gz = t.j * T; gz < (t.j + 1) * T; gz += dense ? 7 : SP) {   // (dense: a second, finer planting round the clearing of the rave, src/rave-ground.js raveWood)
      for (let gx = t.i * T; gx < (t.i + 1) * T; gx += dense ? 7 : SP) {
        const x = gx + hash2(gx, gz) * (dense ? 7 : SP), z = gz + hash2(gz + 7.1, gx - 3.3) * (dense ? 7 : SP);
        if (dense && hash2(x * 2.1 - 1.3, z * 1.7 + 0.4) > raveWood(x, z)) continue;
        let pr = 0;
        for (const a of areas) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && a.p > pr && inPoly(a.pts, x, z)) pr = a.p;
        if (pr === 0 || hash2(x * 1.3, z * 0.7) > pr) continue;
        if (maskAt(x, z, 'hard') === true || inBld(x, z) || treeCleared(x, z)) continue;   // (the dance floor of the rave and its track keep clear, src/rave-ground.js)
        if (nTrees() >= MAX) break;
        const zn = zoneAt(x, z, '', 1e9), s = 0.75 + hash2(x + 1.9, z + 4.2) * 0.8, u = hash2(x * 0.7 + 3.3, z * 1.3 - 8.1), stone = u < (STONE_SHARE[zn] ?? 0.08), holm = !stone && hash2(x * 0.9 - 4.4, z * 1.1 + 6.6) < (HOLM_SHARE[zn] ?? 0);
        q.setFromAxisAngle(up, hash2(x, z + 9.1) * 6.28); sc.set(s, s * (0.9 + hash2(z, x) * 0.3), s); pos.set(x, groundY(x, z) - 0.1, z);
        m4.compose(pos, q, sc); (stone ? smats : holm ? hmats : mats).push(m4.clone());
        const v = 0.78 + hash2(x - 5.5, z + 2.2) * 0.4; (stone ? scols : holm ? hcols : cols).push(col.setRGB(v * (1 + hash2(z, x) * 0.12), v * (0.96 + hash2(z, z) * 0.1), v * 0.9).clone());
        if (sliceOver()) yield;
      }
    }
    if (!nTrees()) return null;
    const g = new THREE.Group(); g.userData.tris = 0;
    for (const [name, ms, cs, road] of [['aleppo_lo', mats, cols], ['stone_lo', smats, scols], ['holm_lo', hmats, hcols], ['aleppo', ...rows.aleppo, 1], ['stone', ...rows.stone, 1], ['holm', ...rows.holm, 1], ['holm_b', ...rows.holm_b, 1]]) {   // the woods in the cheaper shapes, the trees along the roads in the full ones
      if (!ms.length) continue;
      const geo = makeTreeGeo(name), mesh = new THREE.InstancedMesh(geo, treeMat, ms.length); if (road) mesh.castShadow = mesh.receiveShadow = true;   // the trees along the roads shade them (the woods behind do not cast: that is a lot of triangles for a shadow nobody sees)
      mesh.userData.sharedGeometry = true;
      for (let i = 0; i < ms.length; i++) { mesh.setMatrixAt(i, ms[i]); mesh.setColorAt(i, cs[i]); if (sliceOver()) yield; }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.name = (road ? 'roadtrees_' : 'trees_') + name;
      if (mesh.computeBoundingSphere) mesh.computeBoundingSphere(); else mesh.frustumCulled = false;
      g.add(mesh); g.userData.tris += ms.length * geo.attributes.position.count / 3;
      yield;
    }
    return g;
  }

  // ---------- fetching ----------
  function fetchTile(t) {
    if (t.fetchP) return t.fetchP;
    t.fetchP = new Promise(res => { t.fetchRes = res; });
    pending.push(t);
    return t.fetchP;
  }
  function pump(destination) {
    if (unloading) return;
    if (!destination) {
      if (scenerySuspended()) return;
      for (let i = pending.length - 1; i >= 0; i--) {
        if (pending[i].want === 0 && pending[i].k !== prefetchKey) {
          const t = pending[i]; pending.splice(i, 1); t.fetchP = null;
          const res = t.fetchRes; t.fetchRes = null; res?.();
        }
      }
    }
    const maxConc = world.hurry ? Math.max(CFG.conc, 6) : CFG.conc;
    while (inflight < maxConc && pending.length) {
      let bi = 0;
      if (destination) {
        bi = pending.indexOf(destination);
        if (bi < 0) return;
      } else {
        for (let i = 1; i < pending.length; i++) if (pending[i].pd < pending[bi].pd) bi = i;
      }
      const t = pending.splice(bi, 1)[0]; inflight++;
      const ctrl = new AbortController();
      t.fetchCtrl = ctrl;
      // Claim any tile already prefetched by the startup shell before issuing a network fetch.
      const preKey = 'world:tile:' + t.id;
      const preloaded = sharedResources.take(preKey) ?? sharedResources.peekInflight(preKey);
      const tilePromise = preloaded
        ? Promise.resolve(preloaded).then(d => { sharedResources.delete(preKey); return d; })
        : fetch(url('tiles/' + t.id + '.json'), { signal: ctrl.signal }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); stat.bytes += +r.headers.get('content-length') || 0; return r.json(); });
      // (the production build serves the .bin twin through a fetch shim, tools/build/runtime/loader.js: always go through r.json())
      tilePromise.then(d => {
        if (unloading || ctrl.signal.aborted || t.dead) return;
        // Verified paved parking joins the existing street geometry and surface masks.
        if (d.signage?.asphalt?.length && d.streets) {
          d.streets.asphalt = (d.streets.asphalt || []).concat(d.signage.asphalt);
        }
        t.data = d; stat.fetched++;
        dropTwins(d);   // before anything is built from it
        applyDistrictHeights(d); // low and full detail agree on storeys, no height pop on LOD swap
        if (!t.want) stash(t);
        else prepareTile(t);
      }).catch(e => {
        if (unloading || ctrl.signal.aborted || e?.name === 'AbortError') return;
        if (!destination || t.want) t.failed = true;
        stat.errors++; console.warn('[world] tile', t.id, e);
      }).finally(() => {
        if (t.fetchCtrl === ctrl) t.fetchCtrl = null;
        if (prefetchKey === t.k) prefetchKey = null;
        inflight--; t.fetchP = null;
        const res = t.fetchRes; t.fetchRes = null; res?.();
        if (!unloading && !scenerySuspended()) pump();
      });
      if (destination) return;
    }
  }
  function prefetchDestinationTile(x, z) {
    if (unloading || farCity || !scenerySuspended()) return;
    if (!M) { queuedPrefetch = { x, z }; return; }
    queuedPrefetch = null;
    const i = Math.floor(x / T), j = Math.floor(z / T);
    if (!M.tiles[i + '_' + j]) return;
    const k = nk(i, j), existing = tiles.get(k);
    if (prefetchKey !== null && prefetchKey !== k) cancelPrefetch();
    if (cache.has(k) || existing?.data || existing?.fetchP || existing?.lod || existing?.failed) {
      if (existing?.fetchP) prefetchKey = k;
      return;
    }
    if (inflight >= CFG.conc) return;
    const tile = getTile(i, j);
    prefetchKey = k;
    // Let the selected tile use a normal fetch slot while the covered teleport is pending.
    fetchTile(tile);
    pump(tile);
  }
  // ---------- ground colours relative to the city's own (tile.gt): two 25 x 25 grids of 20 m cells, two hex digits a cell: lightness, warmth ----------
  const GT_STEP = { t: 0.04, a: 0.015 }, _gt = new THREE.Color();
  const decodeTint = str => { if (!str) return null; const a = new Uint8Array(1250); for (let i = 0; i < 1250; i++) a[i] = parseInt(str[i], 16); return a; };
  // The asphalt takes the hard-surface tint of the orthophotos, but lightened by at most ASPH_LIGHT: a cell whose "asphalt" pixels are dust, a bare verge or a sunlit
  // concrete apron reads the top of the scale (digit f, 6 % of all cells, x1.37), and a whole carriageway came out pale beige with its white lines lost on it (nw13, the A29
  // and Via Nazionale at Isola; the photo's asphalt is mid grey). Darker cells and the warmth are kept as they are.
  const ASPH_LIGHT = 1.05;
  function asphaltTint(fn) {
    if (!fn) return null;
    return (x, z) => { const c = fn(x, z); if (c.g > ASPH_LIGHT) c.multiplyScalar(ASPH_LIGHT / c.g); return c; };
  }
  // the land cover and the landmarks' paving as flat numbers for the pool (src/terrain-task.js); a tile's cover is flattened once
  const flatPoly = pts => { const f = new Float64Array(pts.length * 2); for (let i = 0; i < pts.length; i++) { f[i * 2] = pts[i][0]; f[i * 2 + 1] = pts[i][1]; } return f; };
  const tintFlat = t => t.tintFlat || (t.tintFlat = t.tint.map(a => ({ x0: a.x0, z0: a.z0, x1: a.x1, z1: a.z1, s: a.s, cover: a.cover, col: { r: a.col.r, g: a.col.g, b: a.col.b }, poly: flatPoly(a.pts) })));
  let pavezFlatOf = null, pavezFlatList = null;
  const pavezFlat = () => pavezFlatOf === PAVEZ ? pavezFlatList : (pavezFlatOf = PAVEZ, pavezFlatList = PAVEZ.map(p => ({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, poly: flatPoly(p.pts) })));
  // The tile already owns the coordinates. Cache just the path references
  // and bounds, then copy only the paths intersecting the worker's field.
  const indexRings = paths => {
    const bounds = new Float64Array(paths.length * 4);
    paths.forEach((p, q) => {
      let lx = 1e9, hx = -1e9, lz = 1e9, hz = -1e9;
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i], z = p[i + 1];
        if (x < lx) lx = x; if (x > hx) hx = x;
        if (z < lz) lz = z; if (z > hz) hz = z;
      }
      bounds[q * 4] = lx; bounds[q * 4 + 1] = hx;
      bounds[q * 4 + 2] = lz; bounds[q * 4 + 3] = hz;
    });
    return { paths, bounds };
  };
  const ringsIn = ({ paths, bounds }, x0, x1, z0, z1) => {
    const selected = [];
    let length = 0;
    for (let r = 0; r < paths.length; r++) {
      const q = r * 4;
      if (bounds[q + 1] < x0 || bounds[q] > x1 || bounds[q + 3] < z0 || bounds[q + 2] > z1) continue;
      selected.push(paths[r]);
      length += paths[r].length;
    }
    const coordinateBytes = length * Float64Array.BYTES_PER_ELEMENT;
    const buffer = new ArrayBuffer(coordinateBytes + (selected.length + 1) * Int32Array.BYTES_PER_ELEMENT);
    const xy = new Float64Array(buffer, 0, length), off = new Int32Array(buffer, coordinateBytes);
    let cursor = 0;
    for (let i = 0; i < selected.length; i++) {
      const path = selected[i];
      xy.set(path, cursor);
      cursor += path.length;
      off[i + 1] = cursor;
    }
    return { xy, off };
  };
  const ringIndices = new WeakMap();
  function* ringIndex(d) {   // a step between rings: a tile's lists are a few milliseconds of work, nine of them at once were a frame of a quarter of a second on a slow phone
    let f = ringIndices.get(d); if (f && f.bref === d.buildings) return f;
    const b = [], st = [], rd = [];
    if (d.buildings) { let q = 0; for (const bd of d.buildings) { if (bd.yb) continue; b.push(bd.p); if (bd.holes) for (const h of bd.holes) b.push(h); if ((++q & 127) === 0 && sliceOver()) yield; } }
    if (d.streets) for (const l of PAVEMENT_LAYERS) for (const poly of d.streets[l] || []) st.push(poly[0]);
    if (d.roads) for (const r of d.roads) if (hasSurfaceRoad(r)) rd.push(r.p);
    f = { bref: d.buildings, b: indexRings(b), s: indexRings(st), r: indexRings(rd) }; ringIndices.set(d, f); return f;
  }
  const neighbourData = t => Array.from({ length: 9 }, (_, q) => tileData(t, q));
  function* fieldsPayload(t, ds) {
    const rings = [], roads = [], bx0 = t.i * T - PV_M, bz0 = t.j * T - PV_M, bx1 = bx0 + (PV_N - 1) * PV_C, bz1 = bz0 + (PV_N - 1) * PV_C;   // the box of the paving field (the road field's is inside it)
    for (const d of ds) {
      const f = d ? yield* ringIndex(d) : null;
      rings.push(f ? { b: ringsIn(f.b, bx0, bx1, bz0, bz1), s: ringsIn(f.s, bx0, bx1, bz0, bz1) } : null); roads.push(f && d.roads ? ringsIn(f.r, bx0, bx1, bz0, bz1) : null);
    }
    return { T, i: t.i, j: t.j, rings, roads };
  }
  function tintFn(t, grp) {
    const grid = t.gt?.[grp];
    return grid ? orthophotoTint(grid, t.i * T, t.j * T, GT_STEP[grp], _gt) : null;
  }
  // Some footprints come twice in the map data (two OSM ways for one building: the same corners and height, often starting from another corner):
  // drawn twice, every wall of the pair fights for the same pixels and flickers. The richer copy (more fields: type, levels) stays.
  function dropTwins(d) {
    const B = d.buildings; if (!B || B.length < 2) return;
    const corners = b => { const c = []; for (let i = 0; i < b.p.length; i += 2) c.push(Math.round(b.p[i] * 10) * 1e6 + Math.round(b.p[i + 1] * 10)); return c.sort((x, y) => x - y); };
    const key = b => { let h = b.p.length; for (let i = 0; i < b.p.length; i += 2) h = (h + Math.imul(Math.round(b.p[i] * 10) ^ Math.imul(Math.round(b.p[i + 1] * 10), 0x85ebca6b), 0x9e3779b1)) >>> 0; return h + ':' + Math.round(b.h || 0); };   // the same whatever corner the ring starts from
    const seen = new Map(); let drop = null;
    for (let i = 0; i < B.length; i++) {
      const k = key(B[i]), j = seen.get(k);
      if (j === undefined) { seen.set(k, i); continue; }
      const ca = corners(B[j]), cb = corners(B[i]); if (ca.some((v, q) => v !== cb[q])) continue;   // a hash collision, not a twin
      const keepB = Object.keys(B[i]).length > Object.keys(B[j]).length;
      (drop = drop || new Set()).add(keepB ? j : i); if (keepB) seen.set(k, i);
    }
    if (drop) d.buildings = B.filter((_, i) => !drop.has(i));
    // A split building whose parts repeat one outline (levels stacked in the map data with no base height: every copy is drawn from the ground,
    // so the copies' facades fight along the whole front, Via Altarello): one part per outline, the tallest.
    for (const b of d.buildings) {
      if (!b.split || !b.parts || b.parts.length < 2) continue;
      const best = new Map();
      for (const q of b.parts) { const k = corners({ p: q[0] }).join(','), o = best.get(k); if (!o || q[1] > o[1]) best.set(k, q); }
      if (best.size < b.parts.length) b.parts = b.parts.filter(q => best.get(corners({ p: q[0] }).join(',')) === q);
    }
  }
  function prepareTile(t) {
    const d = t.data;
    if (d.near) { t.nearS = gridSampler(d.near); t.nearStep = d.near.s; t.benched = !!d.near.bench; }
    registerStructs(d, t.k); registerQuays(d, t.k);
    t.gt = d.gt ? { t: decodeTint(d.gt.t), a: decodeTint(d.gt.a) } : null;   // relative ground colours from the orthophotos (tools/colours.py)
    t.urban = Math.min(1, (d.buildings.length) / 160) * 0.8;
    t.tint = (d.areas || []).filter(a => COVER[a.k]).sort((a, b) => COVER[a.k][2] - COVER[b.k][2]).map(a => {
      const bounds = boundedRing(a.p), cover = COVER[a.k];
      bounds.col = cover[0]; bounds.s = cover[1]; bounds.cover = a.k;
      return bounds;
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
    yield* streetsIter(t.data.streets, g, { layers: ['asphalt', 'paving', 'sand', 'water'], curbs: false, offset: true, drape: 18, fine: t.benched, ground: groundFor(t), chunk: 0, density: densOf(t), fast: fastIndex(t.data.roads), tint: l => l === 'asphalt' ? asphaltTint(tintFn(t, 'a')) : l === 'paving' ? tintFn(t, 'a') : null });
    t.pvf = null;
    if (t.want === 0) { disposeObj(g); return; }
    yield* place(t, 'streets', g);
    t.stage = 'bldLow'; const low = yield* lowBuildings(t);
    if (t.want === 0) { disposeObj(low); return; }
    yield* place(t, 'bldLow', low);
    t.lod = 1; stat.built++;
  }
  function* buildFull(t) {
    t.hasFull = true;
    if (!t.shaped) { t.stage = 'shape'; yield* computeShape(t); }
    t.stage = 'physics'; yield* registerPhysics(t);
    if (t.want < 2) return;
    t.stage = 'masks'; yield* buildRaised(t); t.masked = true; maskKick();
    if (t.want < 2) return;
    t.stage = 'masksRound'; yield* neighbourMasks(t);
    if (t.want < 2) return;
    t.stage = 'terrainFull'; yield* place(t, 'terrain', yield* terrainMesh(t, 1));
    onTileFull(t.k);   // (the tunnels' walls and portals at once: this terrain is cut away under them)
    yield;
    if (!t.parts.streets) {
      const gl = new THREE.Group(); t.stage = 'streetsLow';
      yield* streetsIter(t.data.streets, gl, { layers: ['asphalt', 'paving', 'sand', 'water'], curbs: false, offset: true, drape: 18, fine: t.benched, ground: groundFor(t), chunk: 0, density: densOf(t), fast: fastIndex(t.data.roads), tint: l => l === 'asphalt' ? asphaltTint(tintFn(t, 'a')) : l === 'paving' ? tintFn(t, 'a') : null });
      if (t.want < 2) { disposeObj(gl); t.pvf = null; return; }
      yield* place(t, 'streets', gl);
    }
    const g = new THREE.Group(); t.stage = 'streetsHi';
    yield* streetsIter(t.data.streets, g, { layers: ['raised', 'median', 'verge', 'green'], curbs: true, offset: true, drape: 9, fine: t.benched, ground: groundFor(t), chunk: 0, density: densOf(t), fast: fastIndex(t.data.roads), tint: l => l === 'green' ? tintFn(t, 't') : l === 'raised' ? tintFn(t, 'a') : null });
    t.pvf = null;
    if (t.want < 2) { disposeObj(g); return; }
    yield* place(t, 'streetsHi', g);
    let roadLayout;
    t.stage = 'paint'; {
      const aoi = D.streets && D.streets.aoi, inC = aoi ? (x, z) => x > aoi[0] && x < aoi[2] && z > aoi[1] && z < aoi[3] : null; // the centro's paint is src/roadwear.js
      const items = (t.data.props || {}).items || [];
      const crossings = items.filter(i => i.k === 'crossing').concat(t.data.signage?.crossings || []);
      // the zebras at the mouths of side streets: decided before the paint, which leaves them clear; src/props.js draws them (its tile seed, seed3 + 4241)
      const roads = t.data.roads;
      t.sideZebras = yield* sideZebrasIter(roads, { streets: t.data.streets, buildings: t.data.buildings, crossings, raised, seed: 4242 + t.i * 7919 + t.j * 104729 + 4241 },
        junctions => { roadLayout = { roads, junctions }; });
      const mk = yield* roadMarksIter(t.data.roads, crossings, inC, { streets: t.data.streets, signals: items.filter(i => i.k === 'signal'), zebras: t.sideZebras });
      if (t.want < 2) { if (mk) disposeObj(mk); return; }
      if (mk) yield* place(t, 'paint', mk);
    }
    t.stage = 'quays'; { const qg = buildQuayMeshes(t.k); if (qg) yield* place(t, 'quays', qg); }
    t.stage = 'fences'; { const fg = yield* buildFences(cityIn(t).reduce((f, l) => l.clearFences ? l.clearFences(f) : f, t.data.fences), t.k, t.data); if (t.want < 2) { if (fg) disposeObj(fg); dropFences(t.k); return; } if (fg) yield* place(t, 'fences', fg); }   // (a landmark may leave out the fences across its way in: the stadium's gate)
    if (!t.parts.bldLow) {
      t.stage = 'bldLow'; const low = yield* lowBuildings(t);
      if (t.want < 2) { disposeObj(low); return; }
      yield* place(t, 'bldLow', low);
      if (t.lod === 0) { t.lod = 1; stat.built++; }
    }
    t.driveReady = t.want === 2;
    // The usual full-detail listeners keep their established ordering. During a
    // covered first drive the prop job can start from the completed static data.
    if (earlyDrive && t.driveReady && driveFns.size) {
      const record = { roadLayout, started: false };
      earlyDriveTiles.set(t, record);
      updateEarlyDriveTile(t, record);
    }
    // During an early-drive spawn, yield full-detail buildings/trees/landmarks until the
    // cover lifts so every guard tile reaches driveReady and prop colliders finish first.
    while (earlyDrive && t.want === 2) {
      if (!earlyDriveGateP) earlyDriveGateP = new Promise(res => { earlyDriveGateGo = res; });
      yield earlyDriveGateP;
    }
    if (t.want < 2) return;
    t.stage = 'tram'; { const tg = buildTram(t.data.tram, t.k); if (tg) yield* place(t, 'tram', tg); }
    t.stage = 'tracks'; { const tr = yield* buildTracks(t); if (tr) yield* place(t, 'tracks', tr); }
    if (t.want < 2) return;
    t.stage = 'trees'; { const tg = yield* buildTrees(t); if (tg) yield* place(t, 'trees', tg); }
    if (t.want < 2) return;
    t.stage = 'bldFull'; const bg = t.buildingGroup = new THREE.Group(), lms = cityIn(t);
    const occ = hooks.occ?.begin(t);   // the lean renderer: the building solids of this tile become its occluder grid (src/engine-lean.js)
    const tctx = lms.length || occ ? { ...ctx, skip: new Set([...ctx.skip, ...lms.flatMap(l => l.skipIds || [])]), onSolid: occ?.add } : ctx;
    yield* buildBuildingsIter(tctx, t.data, bg);
    freeAfterUpload(bg);   // (the landmark models added next keep their arrays: src/camera-clear.js reads them)
    for (const l of lms) { // landmark models standing in for those generic buildings
      // a model reads the ground under its whole footprint: wait (8 s at most) for the tiles round it that are on their way, so it stands on the streamed ground and not on the far grid
      for (let t0 = performance.now(); t.want >= 2 && performance.now() - t0 < 8000 && lmNeighboursPending(l);) yield new Promise(r => setTimeout(r, 200));
      try { const o = l.build(ctx); if (o) { bg.add(o); if (occ) for (const s of o.userData.solids || []) occ.add(...s); yield; } } catch (e) { console.error('[world] landmark', l.name, e); }   // userData.solids: [flat, holes, roofY] the model stands solid up to, so it hides what is behind it as the generic building did (src/engine-lean.js)
    }
    if (t.want < 2) { disposeObj(bg); t.buildingGroup = null; return; }
    yield* place(t, 'bldFull', bg);
    t.buildingGroup = null;
    setPart(t, 'bldLow', null);
    t.lod = 2;
    onTileFull(t.k); emit('full', t, roadLayout);
    if (occ) hooks.occ.end(t, occ);
  }
  function* downgrade(t) {
    hooks.occ?.drop(t);
    onTileDrop(t.k); emit('drop', t);
    setPart(t, 'bldFull', null); setPart(t, 'quays', null); clearQuayMeshRegistration(t.k); setPart(t, 'fences', null); setPart(t, 'tram', null); dropFences(t.k); setPart(t, 'streetsHi', null); setPart(t, 'paint', null); setPart(t, 'tracks', null); setPart(t, 'trees', null);
    unregisterPhysics(t); t.raised = null; t.hard = undefined; t.sandb = undefined; t.gsegs = null; t.hasFull = false; t.masked = false;
    if (t.lod === 2 || !t.parts.bldLow || t.parts.terrain?.userData.cut) {
      if (yield* ensureData(t)) {
        if (!t.parts.bldLow) yield* place(t, 'bldLow', yield* lowBuildings(t));
        yield* place(t, 'terrain', yield* terrainMesh(t, 2));
        t.pvf = null;
      }
    }
    t.lod = 1;
    stash(t);
  }
  function release(t) {
    hooks.occ?.drop(t);
    for (const l of CENTRO_LANDMARKS) if (t.parts['lm:' + l.name]) lmPending.add(l);   // built again when the tile comes back
    onTileDrop(t.k); unregisterStructs(t.k); unregisterQuays(t.k); dropFences(t.k); emit('drop', t);
    for (const n of Object.keys(t.parts)) setPart(t, n, null);
    const transient = new Set([t.pendingPart, t.buildingGroup]);
    t.pendingPart = t.buildingGroup = null;
    for (const obj of transient) if (obj) disposeObj(obj);
    unregisterPhysics(t); t.raised = null; t.hard = undefined; t.sandb = undefined; t.gsegs = null;
    stash(t);
    t.dead = true; t.nearS = null; t.nearStep = 0; t.benched = false; t.lod = 0; t.hasFull = false; t.nb = null; t.masked = false; maskKick();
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
      if (t.lod === want && !(want === 1 && t.hasFull)) { if (want === 1) stash(t); return; }
      if (!(yield* ensureData(t))) { if (t.want === 0) continue; return; }
      if (t.want !== want) continue;
      if (want === 2 && !t.nb) { yield* neighbourGround(t); if (t.want !== want) { t.nb = null; continue; } }   // before the low detail too: its street layers stay under the full detail
      if (t.lod === 0 && want === 1) { yield* buildLow(t); if (t.want !== 2) t.nb = null; continue; }
      if (want === 2 && t.lod < 2) {
        yield* buildFull(t);
        if (t.lod !== 2) { t.driveReady = false; dropEarlyDrive(t); }
        t.nb = null; continue;
      }
      if (want === 1 && (t.lod === 2 || t.hasFull)) { yield* downgrade(t); continue; }
      return;
    }
  }

  // ---------- which tile wants which lod ----------
  function rectDist(x, z, i, j) {
    const x0 = i * T, z0 = j * T, dx = Math.max(x0 - x, 0, x - (x0 + T)), dz = Math.max(z0 - z, 0, z - (z0 + T));
    return Math.hypot(dx, dz);
  }
  const canDrive = tile => !!tile?.driveReady && tile.want === 2 && !tile.dead && !tile.failed && !tile.lost;
  const driveTileReady = tile => canDrive(tile) && tile.propCollidersReady;
  function updateEarlyDriveTile(t, record) {
    const inGuard = canDrive(t) && rectDist(earlyDrive.x, earlyDrive.z, t.i, t.j) < CFG.guard;
    if (inGuard && !record.started) {
      record.started = true;
      notifyTile(driveFns, 'drive', t, record.roadLayout);
    } else if (!inGuard && record.started && !t.propCollidersReady) {
      record.started = false;
      notifyTile(driveFns, 'drop', t);
    }
  }
  let earlyDriveGateP = null, earlyDriveGateGo = null;
  const earlyDriveKick = () => { if (earlyDriveGateGo) { const go = earlyDriveGateGo; earlyDriveGateP = earlyDriveGateGo = null; go(); } };
  function closeEarlyDrive(cancel) {
    earlyDrive = null; wantedTimer = 99;
    earlyDriveKick();
    for (const [t, record] of earlyDriveTiles) if (cancel || !record.started) dropEarlyDrive(t);
  }
  function driveReadyAt(x, z, radius = CFG.guard) {
    if (!M || !driveTileReady(tiles.get(nk(Math.floor(x / T), Math.floor(z / T))))) return false;
    for (let i = Math.floor((x - radius) / T); i <= Math.floor((x + radius) / T); i++) {
      for (let j = Math.floor((z - radius) / T); j <= Math.floor((z + radius) / T); j++) {
        if (!M.tiles[i + '_' + j]) continue;
        if (rectDist(x, z, i, j) < radius && !driveTileReady(tiles.get(nk(i, j)))) return false;
      }
    }
    return true;
  }
  // Budget allocation. Every tile in range is always covered: the baked far boxes cost a few hundred triangles and never go away, so
  // a tile that gets nothing better is not a hole. Order of grants: (1) tiles within `guard` of the camera get full detail whatever it
  // costs, because wall collision and the raised-ground mask only exist there; (2) every tile of the low detail ring gets low detail,
  // nearest first, while the budget lasts; (3) full detail goes to the nearest tiles of the full ring, nearest first, until the next one
  // does not fit. Tiles that already have a level get 8 % of slack, so the estimate shifting as real triangle counts come in does not
  // make them flap. The far boxes outside the list count against the budget too (the ring that is not in the list, within the fog).
  function updateWanted(fx, fz) {
    const R = Math.ceil((CFG.rLow + CFG.hyst) / T) + 1, ci = Math.floor(fx / T), cj = Math.floor(fz / T);
    const list = [], inKeys = new Set();
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
      if (!M.tiles[i + '_' + j]) continue;
      const t = getTile(i, j); t.d = rectDist(fx, fz, i, j); list.push(t); inKeys.add(t.k);
    }
    list.sort((a, b) => a.d - b.d);
    wantedOnce = true;
    for (const t of tiles.values()) if (!inKeys.has(t.k)) { t.want = 0; t.d = rectDist(fx, fz, t.i, t.j); }
    // overview (the title flyover): only the tile under the camera gets full detail, so the budget goes to the low detail ring.
    // During an early-drive covered spawn, focus full-detail work on the guard radius first so collisions and roads finish ASAP.
    const rFull = earlyDrive ? CFG.guard : (world.overview ? 1 : CFG.rFull), guard = world.overview ? 1 : CFG.guard;
    const rLow = earlyDrive ? CFG.guard + T : CFG.rLow;
    let est = 0;
    for (const t of list) {
      t.want = 0;
      t.dw = t.d < rFull + (t.lod === 2 ? CFG.hyst : 0) ? 2 : t.d < rLow + (t.lod >= 1 ? CFG.hyst : 0) ? 1 : 0;
      est += estimate(t, 0);
    }
    if (farCity) est += farCity.trisAround(fx, fz, farRadius(), inKeys);
    if (hills) est += hills.tris();
    for (const t of list) if (t.d < guard) { t.want = 2; est += estimate(t, 2) - estimate(t, 0); }
    for (const t of list) {
      if (t.dw < 1 || t.want >= 1) continue;
      const dl = estimate(t, 1) - estimate(t, 0);
      if (est + dl <= CFG.triCap * (t.lod >= 1 ? 1.08 : 1)) { t.want = 1; est += dl; }
    }
    for (const t of list) {
      if (t.dw < 2 || t.want >= 2) continue;
      const dl = estimate(t, 2) - estimate(t, t.want);
      if (est + dl > CFG.triCap * (t.lod === 2 ? 1.08 : 1)) break;
      t.want = 2; est += dl;
    }
    // The tiles round one that gets full detail get low detail whatever the budget says: its border is built from their ground and their data (neighbourGround). Settled, the budget gives them that
    // anyway, being the nearest; while the first screen loads it could refuse one for a moment, and what the border came out as hung on that moment.
    for (const t of list) if (t.want === 2) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const n = (di || dj) && tiles.get(nk(t.i + di, t.j + dj)); if (n && n.want === 0 && inKeys.has(n.k)) { n.want = 1; est += estimate(n, 1) - estimate(n, 0); } }
    for (const t of tiles.values()) {
      if (t.want === 0 && t.k !== prefetchKey) abortTileFetch(t);
      ensureTask(t);
    }
    maskKick();
    ensureFarTask(fx, fz); ensureLmTask();
    world.estTris = est;
  }
  const farRadius = () => Math.min(14000, CFG.farFog / Math.max(1e-6, scene.fog ? scene.fog.density : 0.00014));
  // one task at a time keeps the far chunks around the camera built (src/context.js sync); it sits behind the tile work in the queue
  function ensureFarTask(fx, fz) {
    if (!farCity || (farTask && !farTask.done)) return;
    farTask = { t: { pd: 5e4 }, gen: (function* () { yield farCity.load(); yield* farCity.sync(fx, fz, farRadius(), seenBox); contextDirty = true; if (hills) yield* hills.sync(fx, fz, farRadius() + 1500, far.hidden, far.holeVer, seenBox); })(), wait: null, name: 'far' };
    tasks.push(farTask);
  }
  // ---------- centro landmarks (src/landmarks.js): a model is built once the tile it stands on is loaded and the tiles its footprint reaches into are too (or are not coming), so
  // the heights it reads are the streamed ground; the group is kept with the anchor tile ('lm:' part) through its detail changes and built again after a release ----------
  const lmPending = new Set(CENTRO_LANDMARKS), lmSince = new Map();
  let lmTask = null;
  const lmAnchor = l => tiles.get(nk(Math.floor(l.x / T), Math.floor(l.z / T)));
  function lmReady(l, now) {
    const a = lmAnchor(l); if (!a || a.dead || a.lod < 1) return 0;   // 0: its tile is not there yet
    if (!lmSince.has(l)) lmSince.set(l, now);
    if (now - lmSince.get(l) > 8000) return 2;
    return lmNeighboursPending(l) ? 1 : 2;
  }
  function* lmJob() {
    for (;;) {
      let waiting = false;
      for (const l of [...lmPending]) {
        const r = lmReady(l, performance.now());
        if (r === 1) { waiting = true; continue; }
        if (r === 0) continue;
        const a = lmAnchor(l);
        let g = null; try { g = l.build(ctx); } catch (e) { console.error('[world] landmark', l.name, e); }
        lmPending.delete(l); lmSince.delete(l);
        if (g && a && !a.dead && a.lod >= 1) setPart(a, 'lm:' + l.name, g, g.userData.tris || 0); else if (g) disposeObj(g);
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
    if (t.want === t.lod && !(t.want === 1 && t.hasFull) && t.want !== 0) { if (t.want === 1 && t.data) stash(t); return; }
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
  function markView(distancesReady) {
    camera.updateMatrixWorld();
    _fr.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of _fr.planes) p.constant += CFG.viewMargin;
    for (const t of tiles.values()) {
      if (t.top < 0) t.top = Math.max(farM(t.cx, t.cz), farM(t.cx - 250, t.cz - 250), farM(t.cx + 250, t.cz - 250), farM(t.cx - 250, t.cz + 250), farM(t.cx + 250, t.cz + 250)) + 80;
      if (!distancesReady) t.d = rectDist(focus.x, focus.z, t.i, t.j);
      t.vis = t.d < CFG.viewNear || seenBox(t.i * T, t.j * T, (t.i + 1) * T, (t.j + 1) * T, t.top);
      t.pd = (earlyDrive && t.want === 2 && !t.driveReady ? -1e4 : 0) + (t.vis ? t.d : t.d + 1e4);
    }
    if (farTask && !farTask.done) farTask.t.pd = farMissing > 0 ? 4e3 : 5e4; // the far chunks in view go before the tiles out of view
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
    return n + farMissing;
  }

  // ---------- scheduler ----------
  function runTasks(budget) {
    const t0 = performance.now();
    tasks.sort((a, b) => a.t.pd - b.t.pd);
    for (const k of tasks) {
      if (k.wait || k.done) continue;
      while (performance.now() - t0 < budget) {
        let r;
        const s0 = performance.now(); slice.t0 = s0; slice.ms = world.hurry ? budget : CFG.sliceMs;
        try { r = k.gen.next(); } catch (e) { console.error('[world] task', k.name, e); r = { done: true }; if (k.t.id) { k.t.failed = true; k.t.want = 0; } }
        { const dtm = performance.now() - s0; if (dtm > 6 && k.t.id) { (stat.slow = stat.slow || []).push([+dtm.toFixed(1), k.t.id, k.t.stage]); if (stat.slow.length > 40) stat.slow.shift(); } }
        if (r.done) { k.done = true; if (k.t.id) k.t.task = null; break; }
        if (r.value && typeof r.value.then === 'function') { k.wait = r.value; r.value.then(() => { k.wait = null; }, () => { k.wait = null; }); break; }
      }
      if (performance.now() - t0 >= budget) break;
    }
    if (tasks.some(k => k.done)) tasks = tasks.filter(k => !k.done);
  }

  // ---------- far city (src/context.js): its boxes of a tile are hidden once the tile has real buildings ----------
  let contextDirty = false;
  const farHidden = new Set();
  function refreshContext() {
    contextDirty = false;
    if (!farCity) return;
    farHidden.clear();
    for (const t of tiles.values()) if (t.parts.bldLow || t.parts.bldFull) farHidden.add(t.k);
    farCity.hide(farHidden);
  }

  // ---------- public ----------
  let binding = null, tele = null, earlyDrive = null, overviewOn = false;
  function streetSurfaceContains(x, z, layer) {
    const key = nk(Math.floor(x / T), Math.floor(z / T));
    const data = tiles.get(key)?.data || cache.get(key);
    for (const polygon of data?.streets?.[layer] || []) {
      if (!polygon.length || !inFlat(polygon[0], x, z)) continue;
      let insideHole = false;
      for (let i = 1; i < polygon.length; i++) {
        if (inFlat(polygon[i], x, z)) { insideHole = true; break; }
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
    hurry: 2,    // (from the start, 2: until main.js lifts the loading screen; true or 1 under the start transition) set while a loading screen or the start transition covers the game: the build budget goes up to cfg.hurryMs a frame
    get farCity() { return farCity; },
    get sceneryStarted() { return farCity !== null; },
    raised,
    drivePlayer, surfaceAt,
    asphaltAt: (x, z) => streetSurfaceContains(x, z, 'asphalt'),
    cyclePaintSurfaceAt: (x, z) => raised(x, z) || streetSurfaceContains(x, z, 'asphalt') ||
      streetSurfaceContains(x, z, 'paving'),
    parkingSurfaceAt(x, z) {
      return !raised(x, z) && !Number.isFinite(levelY(x, z, 1e9)) && !Number.isFinite(world.roofAt(x, z)) &&
        (streetSurfaceContains(x, z, 'asphalt') || streetSurfaceContains(x, z, 'paving'));
    },
    // For the flying lapa (src/vehicle-air.js). roofAt: height of the roof you can land on at (x, z) (the highest one, courtyards excluded), or NaN when there is none or the tile is not at full detail.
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
    // True when (x, z, yRef) lies strictly inside a registered solid building footprint below roof deck elevation (excludes courtyards & portals).
    insideSolidBuilding(x, z, yRef = -1e9) {
      const ti0 = Math.floor(x / T), tj0 = Math.floor(z / T);
      const lx = x - ti0 * T, lz = z - tj0 * T;
      const dti = lx < 28 ? -1 : lx > T - 28 ? 1 : 0;
      const dtj = lz < 28 ? -1 : lz > T - 28 ? 1 : 0;
      const cellKey = rk(Math.floor(x / RC), Math.floor(z / RC));
      for (let ox = 0; ox <= Math.abs(dti); ox++) {
        for (let oz = 0; oz <= Math.abs(dtj); oz++) {
          const t = tiles.get(nk(ti0 + ox * dti, tj0 + oz * dtj));
          if (t === undefined || !t.phys || !t.roofs) continue;
          const a = t.roofs.get(cellKey);
          if (a === undefined) continue;
          for (let i = 0; i < a.length; i++) {
            const r = a[i];
            if (!r.solid || x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
            if (yRef >= r.h - 0.35) continue;
            if (!inFlat(r.flat, x, z)) continue;
            if (r.holes) { let hole = false; for (const h of r.holes) if (inFlat(h, x, z)) { hole = true; break; } if (hole) continue; }
            return true;
          }
        }
      }
      return false;
    },
    wallGrid,
    createSpatialQuery: (propGrid = null) => new SpatialQueryAdapter({
      segmentBuckets: wallGrid,
      cellGrid: propGrid,
      cellSize: 8,
      cellKeyFn: (ix, iz) => (ix + 4096) * 8192 + (iz + 4096),
      terrainSampler: groundY,
    }),
    // Dry land per the manifest coastline (the baked D.land only covers the centro). False until the manifest is in.
    isLand(x, z) {
      if (!landPoly) return false;
      if (x < landPoly.x0 || x > landPoly.x1 || z < landPoly.z0 || z > landPoly.z1) return false;
      return inPoly(landPoly.pts, x, z) || landPoly.islands.some(p => inPoly(p, x, z));
    },
    bind(b) { binding = b; applyAt(); },
    // Move the player somewhere far: stream the destination in first, then place the car (placeAt snaps to the nearest road vertex).
    freeAfterUpload,   // for src/roadwear.js
    onTile(fn) { tileFns.add(fn); for (const t of fullSet) fn('full', t); return () => tileFns.delete(fn); },
    onDriveTile(fn) { driveFns.add(fn); return () => driveFns.delete(fn); },
    // Stop only the streaming owner. Tile and global owners are released by
    // their respective lifecycle steps after consumers have detached.
    stopStreaming() {
      if (streamingStopped) return;
      streamingStopped = true;
      clearLandmarkRebuilds(ctx);
      tele = null;
      if (earlyDrive) closeEarlyDrive(true);
      cancelPrefetch();
      abortAllFetches();
      manifestSubscription.abort();
      deferredManifest = null;
      if (typeof removeEventListener === 'function') {
        removeEventListener('pagehide', abortAllFetches);
        removeEventListener('pageshow', resumeFromPageCache);
      }
      for (const task of tasks) {
        task.done = true;
        try { task.gen.return?.(); } catch (error) { console.warn('[world] task cleanup', error); }
      }
      tasks = [];
      farTask = null;
      hills?.dispose(); farCity?.dispose();
    },
    // Drop tile consumers before shared resources are released. This is a
    // separate step from stopping requests because subscribers need drop events.
    releaseTiles() {
      if (!streamingStopped) throw new Error('Stop streaming before releasing tiles');
      if (released) return false;
      for (const tile of [...tiles.values()]) release(tile);
      disposeStructs();
      if (!disposeBuildingAtlas()) throw new Error('Building atlas still has live consumers');
      disposeTrams(root);
      if (!disposeFences(root)) throw new Error('Fence resources are not owned by this world');
      if (!disposeWallTextures()) throw new Error('Wall materials still have live consumers');
      clearFar();
      cache.clear();
      onGPU.length = 0;
      fullSet.clear(); earlyDriveTiles.clear();
      tileFns.clear(); driveFns.clear();
      if (walls2d.ext === wallGrid) walls2d.ext = null;
      if (streets.ext === nameGrid) streets.ext = null;
      clearTimeout(atTimer);
      overlay?.remove();
      if (window.__pdHurry === hurryState) delete window.__pdHurry;
      if (hooks.bounds === worldBounds) hooks.bounds = previousHooks.bounds;
      if (hooks.ground === worldGround) hooks.ground = previousHooks.ground;
      if (hooks.level === levelY) hooks.level = previousHooks.level;
      if (hooks.fall === carTick) hooks.fall = previousHooks.fall;
      if (hooks.cutPieces === cutPieces) hooks.cutPieces = previousHooks.cutPieces;
      if (hooks.inCut === inCut) hooks.inCut = previousHooks.inCut;
      root.removeFromParent();
      released = true;
      return true;
    },
    fullTiles() { return [...fullSet]; },
    // Parsed data of tile (i, j) if it is resident or in the parsed-tile LRU (full or low detail), else null. Read-only (minimap).
    // How many in-view tiles and far chunks still need building (markView above); 0 = everything the camera can see is built.
    // Computed at the end of update(), so call it after a frame or two when the camera has just moved.
    visiblePending() { return visPending; },
    driveReadyAt,
    tileData(i, j) { const k = nk(i, j), t = tiles.get(k); return (t && t.data) || cache.get(k) || null; },
    prefetchDestinationTile,
    cancelPrefetch,
    focusDriveAt(x, z) {
      if (!earlyDrive || tele === earlyDrive) return;
      earlyDrive.x = x; earlyDrive.z = z;
      wantedTimer = 99;
      for (const [t, record] of earlyDriveTiles) updateEarlyDriveTile(t, record);
    },
    teleport(x, z, done, { driveOnly = false } = {}) {
      if (streamingStopped) return () => {};
      const request = { x, z, done, driveOnly };
      tele = request; wantedTimer = 99;
      if (earlyDrive) closeEarlyDrive(true);
      earlyDrive = driveOnly ? request : null;
      return () => {
        if (earlyDrive === request) closeEarlyDrive(true);
        if (tele !== request) return;
        tele = null; wantedTimer = 99;
      };
    },
    // A lost GL context took the buffers, and the meshes that gave up their arrays cannot upload again: they leave the frame now (before the next render), and their tiles are released and streamed in again, nearest first.
    contextRestored() {
      if (streamingStopped) return;
      for (const t of tiles.values()) {
        let lost = false;
        for (const n in t.parts) t.parts[n].traverse(m => { if (m.userData.freed) { m.visible = false; lost = true; } });
        if (lost || t.task) { t.lost = true; ensureTask(t); }
      }
      onGPU.length = 0; wantedTimer = 99;
      clearFar(); if (farCity) buildFar();
      hills?.contextRestored(); farCity?.contextRestored();
    },
    update(dt, cam) {
      if (streamingStopped) return;
      if (earlyDrive && !tele && !world.hurry) closeEarlyDrive(false);
      if (scenerySuspended()) return;
      drawTrams();   // first, on the ground as the physics steps of this frame saw it
      const baseBudget = world.hurry ? (world.hurry === 2 ? CFG.loadMs : CFG.hurryMs) : CFG.budgetMs;
      if (!M) { if (tasks.length) runTasks(world.hurry ? baseBudget : frameBudget.claim(baseBudget, 0.4, 4.5)); return; }
      if (!farCity) startScenery();
      const t0 = performance.now();
      const f = tele || earlyDrive || cam.position;
      focus.x = f.x; focus.z = f.z;
      wantedTimer += dt;
      const refreshWanted = wantedTimer > 0.5 || Math.hypot(focus.x - lastWanted.x, focus.z - lastWanted.z) > 30;
      if (refreshWanted) {
        wantedTimer = 0; lastWanted.x = focus.x; lastWanted.z = focus.z;
        updateWanted(focus.x, focus.z);
      }
      markView(refreshWanted);
      pump();
      runTasks(world.hurry ? baseBudget : frameBudget.claim(baseBudget, 0.4, 4.5));
      freeStep();
      for (const t of tiles.values()) if (!t.task && !t.dead) ensureTask(t);
      if (tele) {
        const t = tiles.get(nk(Math.floor(tele.x / T), Math.floor(tele.z / T)));
        if (tele.driveOnly ? canDrive(t) : t?.lod === 2 && t.phys) { const d = tele.done; tele = null; d && d(); }
      }
      if (hills) { hills.refresh(far.hidden, far.holeVer); if (hills.ver !== hillsVer) { hillsVer = hills.ver; for (const c of far.chunks.values()) c.dirty = true; } }
      farUpdate(world.hurry ? Infinity : 1);
      if (contextDirty && (world.hurry || !frameBudget.over(3.5))) refreshContext();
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
    peek(o) { o[0] = stat.built; o[1] = tasks.length; o[2] = pending.length; o[3] = inflight; o[4] = visPending; },   // ?rec reads the streaming state every frame without allocating (src/rec.js)
    resetStats() { stat.frames = 0; stat.workSum = 0; stat.workMax = 0; stat.hitches = 0; },
    spawn(familyId, { position = [0, null, 0], rotationY = 0, color, plateText, parent = root, ...rest } = {}) {
      const car = buildParametricCar(familyId, { bodyColor: color, plateText, ...rest });
      const [x = 0, yArg = null, z = 0] = position;
      const y = yArg === null || yArg === undefined ? groundY(x, z) : yArg;
      car.root.position.set(x, y, z);
      car.root.rotation.y = rotationY;
      if (parent) parent.add(car.root);
      return {
        ...car,
        destroy() {
          car.root.removeFromParent();
          car.dispose();
        },
      };
    },
    tiles, cfg: CFG,
  };

  const hurryState = () => world.hurry;
  window.__pdHurry = hurryState;   // the tile decoding in the production build (tools/build/runtime/loader.js)
  // ?at=x,z puts the car somewhere once the world around it has streamed in
  let atTimer = null;
  function applyAt() {
    if (streamingStopped) return;
    const at = Q.get('at'); if (!at || !binding) return;
    const [x, z, th] = at.split(',').map(Number);   // a third number: exactly there, facing that way (radians), not on the nearest road
    if (M) world.teleport(x, z, () => binding.placeAt(x, z, th)); else atTimer = setTimeout(applyAt, 200);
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
