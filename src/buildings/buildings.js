import { civicRoofs, roofStripes } from './civic-roofs.js';
import { CIVIC_FRONTS } from './civic-fronts.js';
import { PARISH_FRONTS } from './parish-fronts.js';
import { unpackOutline, roofIndices } from './outline.js';
import { apartmentFront, galleryBay } from './apartment-front.js';
import { facadeBlocks } from './facade-blocks.js';
import { romaCorner } from './roma-procida.js';
import { shopsOnWall } from './shop-matches.js';
// Buildings: facade styles, ground floors, balconies, cornices, rooftops. Owned by the facades/buildings work.
//
// One 2D-array texture holds every facade/roof tile (painted procedurally below). Walls are emitted as
// a few tiled strips per wall (ground-floor runs, piano nobile, repeated upper floors), so the tile
// repeats with RepeatWrapping. Geometry is merged per 400 m chunk into one opaque mesh plus one
// alpha-tested mesh (balcony railings).
import { sliceOver } from '../core/slice.js';
import * as THREE from 'three';
import { CASSARO } from '../render/cassaro.js';
import { speronePanel } from './sperone.js';
import { coreCount, coreBay } from './estate-cores.js';
import { compactIds } from '../render/compact.js';
import { D, HAS_NEAR, groundY, proj, pairs, signedArea, rng, inPoly } from '../core/core.js';
import SPECS from '../../assets/facades/specs.js';
import './viale-specs.js';
import { STYLE_FIX, ovestLook } from '../city/height-fix-ovest.js';
import { NIGHT } from '../environment/daynight.js'; // [day/night] shared uniform: share of lit windows (0 by day)
import { ZONES, zoneAt, floorsAt, applyDistrictHeights } from '../city/districts.js';
import { PUB_ROUTES } from '../streetlife/pub-routes.js';
import { PLINTH_RAILS, T, LAYERS, LID, GROUP_SPAN, GMAP, UPGRP, paintLayer, releaseLayerCanvases } from './atlas-layers.js';   // the painters of the wall atlas (they run in the work pool's workers too)
import { PHOTO_COL } from './photo-colours.js';
import { SCHOOL_IDS } from './schools-ids.js';   // the buildings of the school plots: school ground floors (src/landmarks/lmc-schools.js)
import { ADDITIONS } from '../landmarks/school-additions.js';
const schoolIds = new Set([...SCHOOL_IDS, ...ADDITIONS.map(o => o.wb).filter(Boolean)]);
import { atlasPlan } from './atlas-plan.js';
import { MIPS, newMips, mipLayer, flipInto, applyAtlasChunk } from './atlas-task.js';
import { workersDrawLikePage } from '../workers/probe.js';
import { makeClutter, HABIT, CLUTTER } from './clutter.js';
import { KIT_UV } from './clutter-kit.js';
import { fitVillaFloors, villaBays, isVillaZone } from './villa-bays.js';
import { IND_ROOF, indRoof } from './ind-roofs.js';   // saw-tooth and vaulted roofs of a few halls (northern industrial zone)
import { ROOF_RC, ROOF_FLAT, ROOF_RIB } from '../city/roof-fix-aerial.js';   // roofs read off the aerial
import { roofWant, OLDZ } from '../city/roof-want.js';   // the roof decision, shared with the low ring and the far city
import { indPitch, indAt } from '../city/ind-zones.js';   // which sheds get a pitched metal roof (red on the aerial, or mapped as gabled)
import { ROOFS, fitRing, ringSlopes, hipSlopes, coppiTint, simplifyRing, makeTerrace, chimneys } from './roofs.js';   // old-town coppi roofs round blocks and courtyards, terrace life (src/buildings/roofs.js)   // AC units, dishes, pots and washing on the balconies and walls
import * as workPool from '../workers/work-pool.js';
const PUB_DOORS = Object.values(PUB_ROUTES).map(r => r.door);   // the pubs' hand-built fronts (src/streetlife/pub-fronts.js) doors: see pubSign below

const CL = makeClutter({ KIT: LID.kit, BLANK: LID.blank, col: c => new THREE.Color(c) });
const tint = (c0, base) => new THREE.Color(Math.min(1.8, Math.max(0.35, c0.r / base.r)), Math.min(1.8, Math.max(0.35, c0.g / base.g)), Math.min(1.8, Math.max(0.35, c0.b / base.b)));
const TER = makeTerrace({ THREE, LID, CL, inPoly, KIT_LEAF: KIT_UV.leaf });   // [rooftops] terrace life: casotti, tank clusters, aerials, dishes, solar heaters, washing (src/buildings/roofs.js)
const RC = new THREE.Color(), ROOF_BASE_FLAT = new THREE.Color('#d3ccbf'), ROOF_BASE_TILE = new THREE.Color('#7d7f80'); const ROOF_BASE_METAL = new THREE.Color('#a9aeb0');   // roof tints: the photo colour over the base colour of the roof texture
const SHEET_TINT = new THREE.Color(ROOF_BASE_FLAT.r / ROOF_BASE_METAL.r, ROOF_BASE_FLAT.g / ROOF_BASE_METAL.g, ROOF_BASE_FLAT.b / ROOF_BASE_METAL.b);
const GRPV = Array.from({ length: 64 }, () => new THREE.Vector2(0, 1));
// Negative counts select ordered ground-floor strips. Keep GROUP_SPAN
// positive for CPU clients and for tests of the actual atlas bounds.
const orderedShops = new Set([LID.g_sub, LID.g_shops, LID.pwg, LID.og_shop]);
GROUP_SPAN.forEach(([first, count], i) => GRPV[i].set(first, orderedShops.has(i+200) ? -count : count));
// Build the 2D-array texture once (a generator that yields per layer, so the world streamer can warm it up in slices).
// Its pixels (61 MB of JavaScript memory, 20 more for the mipmaps) are dropped once they are on the GPU; a lost GL context takes them with it (phones can do this in the background), so they are drawn again on restore. The layers are seeded: the same pixels come back.
//
// The mipmaps are made in src/buildings/atlas-task.js, layer by layer as each is painted, and handed to the GPU ready made: it is never asked to make them (gl.generateMipmap). On a Galaxy A13 5G (Mali-G57,
// Android 11, 32-bit Chrome) that one request, for this texture of 239 layers, crashed Chrome's GPU process inside the Mali driver a few seconds later on every load, and again on every
// rebuild after it: two freezes of ten seconds and a city that never came back whole. Found on real phones with one thing switched at a time (tools/devicefarm, docs/PERF.md "The recorder",
// 24 Nov 2026): not the size of the atlas, not the memory, not the geometry, not the shader, not the anisotropy. The mipmaps are made in src/buildings/atlas-task.js (the same code in a worker and here).
// the whole atlas on the main thread, one layer a slice: the way when there is no worker (the pool is off or cannot start), the way it is drawn again after a lost GL context, and the contact sheet's (?atlas=1)
function* paintAtlas(data, mips, only) {   // only: the numbers of the layers to paint (the others are in data already), or all of them
  const cv = document.createElement('canvas'); cv.width = cv.height = T;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const sheet = /[?&]atlas=1/.test(location.search) ? document.createElement('canvas') : null; // debug contact sheet
  if (sheet) { sheet.width = 8 * 160; sheet.height = Math.ceil(LAYERS.length / 8) * 160; sheet.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#7a8a9a'; document.body.appendChild(sheet); }
  for (let j = 0, n = only ? only.length : LAYERS.length; j < n; j++) {
    const i = only ? only[j] : j;
    paintLayer(g, i);
    if (sheet) sheet.getContext('2d').drawImage(cv, (i % 8) * 160, ((i / 8) | 0) * 160, 160, 160);
    flipInto(data, g.getImageData(0, 0, T, T).data, i);
    if (mips) mipLayer(data, mips, i);
    yield;
  }
  cv.width = cv.height = 0; releaseLayerCanvases();   // the painters' canvases: made again if a lost GL context paints the atlas again
}
// Pool and page write disjoint layers. Keep the per-layer scheduler
// yields and wait for outstanding work before any whole-atlas retry.
function* paintAtlasInPool(data, mips) {
  let failed = null;
  const mine = [], plan = atlasPlan(LAYERS);
  const jobs = plan.jobs.map(({from,to}) =>
    workPool.run('atlas', { from, to, mips: !!mips }).then(r => {
      applyAtlasChunk(data, mips, r);
      mine.push(...r.left);
    }).catch(e => { failed = e; })
  );
  if (plan.page.length) yield* paintAtlas(data, mips, plan.page);
  yield Promise.all(jobs);
  if (failed) return false;
  if (mine.length) yield* paintAtlas(data, mips, mine.sort((a, c) => a - c));   // the layers a worker's canvas would not draw like the page's: text and clipping
  releaseLayerCanvases();   // the old-town renders the slices kept (one set for every slice: drawn from a fresh one they differ in WebKit)
  return true;
}
function* buildAtlasIter() {
  const data = new Uint8Array(T * T * 4 * LAYERS.length); let mips = newMips(LAYERS.length);
  let pooled = workPool.usesWorkers() && !/[?&]atlas=1/.test(location.search);
  if (pooled) yield workersDrawLikePage().then(v => { pooled = v; }, () => { pooled = false; });   // do the workers' canvases draw what the page's draws? (src/workers/probe.js)
  if (!(pooled && (yield* paintAtlasInPool(data, mips)))) yield* paintAtlas(data, mips);   // a slice that failed in a worker: all of it again here
  const tex = new THREE.DataArrayTexture(data, T, T, LAYERS.length);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false; tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  tex.mipmaps = Array.from({ length: MIPS + 1 }, () => ({}));   // three makes room for that many levels and uploads only the first of a DataArrayTexture (r187): the rest go up in onUpdate
  tex.needsUpdate = true;
  tex.onUpdate = () => {
    if (mips) {   // three has just uploaded the first level and this texture is still the bound one
      const gl = document.getElementById('view')?.getContext('webgl2');
      if (gl) mips.forEach((m, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, i + 1, 0, 0, 0, m.w, m.w, LAYERS.length, gl.RGBA, gl.UNSIGNED_BYTE, m.data));
    }
    tex.image.data = null; mips = null;
  };
  document.getElementById('view')?.addEventListener('webglcontextrestored', () => { const d = new Uint8Array(T * T * 4 * LAYERS.length), m = newMips(LAYERS.length); for (const _ of paintAtlas(d, m)); tex.image.data = d; mips = m; tex.needsUpdate = true; });
  return tex;
}

function atlasMaterial(tex, cutout) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, side: cutout ? THREE.DoubleSide : THREE.FrontSide, alphaTest: cutout ? 0.45 : 0 });
  if (!cutout) m.userData.cassaro = 'facade';
  m.onBeforeCompile = sh => {
    sh.uniforms.uTex = { value: tex };
    sh.uniforms.uWin = NIGHT.win; sh.uniforms.uGrp = { value: GRPV };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLayer;\nvarying float vLayer;\nvarying vec2 vTileUv;\nvarying vec3 vWp;\nvarying float vNy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = aLayer; vTileUv = uv; vNy = normal.y; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uTex;\nuniform float uWin;\nuniform vec2 uGrp[64];\nvarying float vLayer;\nvarying vec2 vTileUv;\nvarying vec3 vWp;\nvarying float vNy;\nfloat bH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace('#include <color_fragment>', `
        float lay = floor(vLayer + 0.5);
        if (lay >= 200.0) {
          vec2 gp = uGrp[int(lay - 200.0)];
          if (gp.y == -4.0) {
            // Keep the two pairs in their own half of every four-bay block.
            // Reverse each pair independently, so a trade can never repeat
            // after just one neighbour, even across block boundaries.
            int bay = int(floor(vTileUv.x));
            int flip = (bay >> (2 + ((bay >> 1) & 1))) & 1;
            lay = gp.x + float((bay & 3) ^ flip);
          } else if (gp.y == -8.0) {
            // Preserve the established suburban sequence.
            int bay = int(floor(vTileUv.x));
            int block = bay >> 3;
            int stride = 3 + ((block >> 1) & 2);
            lay = gp.x + float((bay * stride + block * 2) & 7);
          } else if (gp.y == 1.0) {
            lay = gp.x;
          } else {
            lay = gp.x + floor(bH(floor(vTileUv) * 1.37 + 7.3) * gp.y);
          }
        }
        vec4 tc = texture(uTex, vec3(vTileUv, lay));
        float lum = dot(tc.rgb, vec3(0.3333));
        float vl = dot(vColor.rgb, vec3(0.3333)); // vColor is a vec4 since r180 (.rgb works on the old vec3 too)
        diffuseColor.rgb *= tc.rgb * mix(vec3(vl * 1.15), vColor.rgb, smoothstep(0.15, 0.32, lum));
        ${cutout ? 'diffuseColor.a *= tc.a;' : ''}
        ${cutout ? '' : `{ // Use explicit gradients so roof edges and wall edges keep the same mip level.
          vec2 weather = vec2(vWp.x + vWp.z, vWp.y);
          vec2 wx = dFdx(weather), wy = dFdy(weather);
          if (abs(vNy) < 1.0) {
            const vec2 wash = vec2(0.025, 0.02), streak = vec2(0.15, 0.01);
            float pn = textureGrad(uTex, vec3(weather * wash, ${LID.wxnoise}.0), wx * wash, wy * wash).r;
            float dn = textureGrad(uTex, vec3(weather * streak, ${LID.wxnoise}.0), wx * streak, wy * streak).g;
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.94 + 0.2 * pn, 0.97 + 0.08 * pn, 1.08 - 0.22 * pn) * (1.0 - 0.18 * smoothstep(0.55, 0.85, dn)), 1.0 - abs(vNy));
          }
        }`}
        // [day/night] lit windows: the dark bluish glass texels glow warm, a random share of them (uWin, 0 by day) one bay at a time
        vec3 winGlow = vec3(0.0);
        ${cutout ? '' : `if (lay >= ${LID.blade_bar_0}.0 && lay <= ${LID.vetrina_3_0}.0) winGlow = tc.rgb * (.12 + .72*uWin);
        else if (uWin > 0.002 && lum < 0.16 && tc.b > tc.g * 1.09 && tc.b > tc.r * 1.5) {
          vec3 cid = vec3(floor(vTileUv), lay + 37.0 * floor(vWp.x / 31.0) + 91.0 * floor(vWp.z / 29.0));
          float wh = fract(sin(dot(cid, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float tv = step(0.93, fract(wh * 7.31));
          winGlow = mix(vec3(1.0, 0.5, 0.16), vec3(0.42, 0.58, 1.0), tv) * smoothstep(wh, wh + 0.05, uWin) * (0.9 + 2.4 * lum);
        }`}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += winGlow;');
  };
  m.customProgramCacheKey = () => 'bldg4' + (cutout ? 'c' : 'o');
  return m;
}

// Atlas and materials are built once and shared by every call (the centro and each streamed world tile).
let SHARED = null, sharing = null;   // sharing: a promise while one generator builds it
function* sharedIter() {
  while (!SHARED) {
    if (sharing) { yield sharing; continue; }   // another generator (the world warm-up) is already building it: wait on that, as above
    let done; sharing = new Promise(res => { done = res; });
    try { const atlas = yield* buildAtlasIter(); SHARED = { atlas, matMain: atlasMaterial(atlas, false), matRail: atlasMaterial(atlas, true) }; }
    finally { sharing = null; done(); }
  }
  return SHARED;
}
export function* warmBuildings() { yield* sharedIter(); } // world.js: build the facade atlas ahead of the first tile

// =====================================================================================
// Geometry buffers
// =====================================================================================
// Building generators can interleave across frames. Each active chunk
// owns its scratch space until the finished mesh has copied every array.
// Append whole faces to fixed-size pages. Growing a downtown block used
// to recopy the entire mesh, including all earlier balconies and roofs.
// Keep at most 30 spare pages (3.17 MiB) between chunks.
const freeGeometry = [];
const PAGE_VERTICES = 2048;
function takeGeometry() {
  const cap = PAGE_VERTICES;
  // Triangles write three indices per three vertices, quads six per four.
  return freeGeometry.pop() || {
    first: 0, count: 0, ni: 0,
    P: new Float32Array(cap * 3), N: new Float32Array(cap * 3), C: new Float32Array(cap * 3),
    U: new Float32Array(cap * 2), L: new Float32Array(cap), I: new Uint32Array(cap * 3 / 2),
  };
}
// These corners live only for a synchronous q() call. Keep the source
// precision for the winding test, then round once in the vertex buffer.
const corners = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0, 0]);
function corner(i, x, y, z, u, v, k) {
  const p = corners[i];
  p[0] = x; p[1] = y; p[2] = z; p[3] = u; p[4] = v; p[5] = k;
  return p;
}
class GB {
  constructor() {
    this.n = 0; this.cap = 0; this.buf = null; this.pages = [];
    this.closedIndices = 0;
  }
  get ni() { return this.closedIndices + (this.buf ? this.buf.ni : 0); }
  grow() {
    if (this.buf) this.closedIndices += this.buf.ni;
    const page = takeGeometry();
    page.first = this.n; page.count = 0; page.ni = 0;
    this.pages.push(page);
    this.buf = page; this.cap = this.n + PAGE_VERTICES;
  }
  v(p, nx, ny, nz, col, layerIdx) {
    const { P, N, C, U, L } = this.buf;
    const i = this.buf.count++, k = p[5];
    P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
    N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = nz;
    C[i * 3] = col.r * k; C[i * 3 + 1] = col.g * k; C[i * 3 + 2] = col.b * k;
    U[i * 2] = p[3]; U[i * 2 + 1] = p[4]; L[i] = layerIdx;
    return this.n++; // indices address the assembled mesh
  }
  // A wall strip can follow sloping ground and shade its corners independently.
  strip(x0, z0, x1, z1, yb0, yb1, yt0, yt1, u0, u1, v0, v1, k0, k1, k2, k3, nx, nz, layer, col) {
    this.q(corner(0, x0, yb0, z0, u0, v0, k0), corner(1, x1, yb1, z1, u1, v0, k1),
      corner(2, x1, yt1, z1, u1, v1, k2), corner(3, x0, yt0, z0, u0, v1, k3), nx, 0, nz, layer, col);
  }
  panel(x0, z0, x1, z1, yb, yt, u, v, kb, kt, nx, nz, layer, col) {
    this.strip(x0, z0, x1, z1, yb, yb, yt, yt, 0, u, 0, v, kb, kb, kt, kt, nx, nz, layer, col);
  }
  slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, y, k, ny, layer, col) {
    this.q(corner(0, px0, y, pz0, 0, 0, k), corner(1, px1, y, pz1, 1, 0, k),
      corner(2, qx1, y, qz1, 1, .3, k), corner(3, qx0, y, qz0, 0, .3, k), 0, ny, 0, layer, col);
  }
  // quad bl, br, tr, tl with outward normal n
  q(p0, p1, p2, p3, nx, ny, nz, layerIdx, col) {
    if (this.n + 4 > this.cap) this.grow();
    const ux = p2[0] - p0[0], uy = p2[1] - p0[1], uz = p2[2] - p0[2], vx = p1[0] - p0[0], vy = p1[1] - p0[1], vz = p1[2] - p0[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx), d = this.v(p3, nx, ny, nz, col, layerIdx);
    const I = this.buf.I; let j = this.buf.ni;
    if (gx * nx + gy * ny + gz * nz >= 0) { I[j++] = a; I[j++] = c; I[j++] = b; I[j++] = a; I[j++] = d; I[j++] = c; }
    else { I[j++] = a; I[j++] = b; I[j++] = c; I[j++] = a; I[j++] = c; I[j++] = d; }
    this.buf.ni = j;
  }
  t(p0, p1, p2, nx, ny, nz, layerIdx, col, shade) {   // optional lighting normal independent of winding
    if (this.n + 3 > this.cap) this.grow();
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    const front = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz >= 0;
    if (shade) { nx = shade[0]; ny = shade[1]; nz = shade[2]; }
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx), I = this.buf.I;
    if (front) { I[this.buf.ni++] = a; I[this.buf.ni++] = b; I[this.buf.ni++] = c; } else { I[this.buf.ni++] = a; I[this.buf.ni++] = c; I[this.buf.ni++] = b; }
  }
  // triangle facing upwards
  tDown(p0, p1, p2, layerIdx, col) {   // like tUp, facing down (the underside of an archway volume)
    if (this.n + 3 > this.cap) this.grow();
    let nx = (p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1]);
    let ny = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    let nz = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny > 0) { [p1, p2] = [p2, p1]; nx = -nx; ny = -ny; nz = -nz; }
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx);
    this.buf.I[this.buf.ni++] = a; this.buf.I[this.buf.ni++] = b; this.buf.I[this.buf.ni++] = c;
  }
  tUp(p0, p1, p2, layerIdx, col) {
    if (this.n + 3 > this.cap) this.grow();
    let nx = (p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1]);
    let ny = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    let nz = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < 0) { [p1, p2] = [p2, p1]; nx = -nx; ny = -ny; nz = -nz; }
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx);
    this.buf.I[this.buf.ni++] = a; this.buf.I[this.buf.ni++] = b; this.buf.I[this.buf.ni++] = c;
  }
  *mesh(mat) {
    const g = new THREE.BufferGeometry(), n = this.n;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
    const U = new Float32Array(n * 2), L = new Float32Array(n);
    const I = n <= 65536 ? new Uint16Array(this.ni) : new Uint32Array(this.ni);
    this.closedIndices = this.ni; this.buf = null;
    let j = 0;
    for (const page of this.pages) {
      const { first, count, ni } = page;
      P.set(count * 3 === page.P.length ? page.P : page.P.subarray(0, count * 3), first * 3);
      N.set(count * 3 === page.N.length ? page.N : page.N.subarray(0, count * 3), first * 3);
      C.set(count * 3 === page.C.length ? page.C : page.C.subarray(0, count * 3), first * 3);
      U.set(count * 2 === page.U.length ? page.U : page.U.subarray(0, count * 2), first * 2);
      L.set(count === page.L.length ? page.L : page.L.subarray(0, count), first);
      I.set(ni === page.I.length ? page.I : page.I.subarray(0, ni), j);
      j += ni;
      if (freeGeometry.length < 30) freeGeometry.push(page);
      // No mesh enters the scene until all its pages are assembled.
      if (j < I.length && sliceOver()) yield;
    }
    this.pages.length = 0;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('aLayer', new THREE.BufferAttribute(compactIds(L), 1));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    return new THREE.Mesh(g, mat);
  }
}

// A buffer that takes everything and keeps nothing: the half of a building that a pass does not want (the level notes at buildBuildingsIter).
class NullGB {
  constructor() { this.n = 0; this.ni = 0; }
  v() { return 0; } q() {} strip() {} panel() {} slab() {} t() {} tUp() {} tDown() {}
}

// =====================================================================================
// Styles
// =====================================================================================
const C = c => new THREE.Color(c);
const SHUTTERS = ['#446253','#344b48','#75543e','#526972','#5b6345'].map(c=>C(c));
const SHADES = ['#982f29','#215950','#dba748','#3d5363','#ac502e'].map(c=>C(c));
const HEM = C('#f6dead'), POT = C('#b75a38'), LEAF = C('#49632c'), FLOWER = C('#da335c');
const MAQUEDA_WHOLE = new Set(['w279881871', 'w279887030', 'w279883238']);
// The limewash in ce05, ve22 and ro20 reads cooler than the local
// stone. Compensate for the warm render pixels in the shared atlas.
// Keep the terracotta and raw concrete ranges separate on suburban blocks.
const LIME = ['#e6edf4','#ced7dd','#dfdad2','#abb8b8','#f2eeeb','#e7c8ba'].map(C);
// Pale cement, salmon render, mint and travertine seen on Via Guadagna,
// Via Galletti and the Corso in Villabate. Compensate for the warm plaster
// already baked into the atlas. Authored colours still take priority.
const CONDO = ['#c1d8da','#f0f2ec','#e7b7ad','#9ebbb9','#f5dfcc','#c7c4ce','#d4dfd8'].map(C);
const WORKS = ['#ccd4dc','#a6b6c6','#ebebe5','#9bb1b2','#ded4c8'].map(C);
const RENDER = ['#e6e8e5','#aab4bb','#d8c9bc','#c28c74','#eee3cf','#a6aaa5'].map(C);
const CENTRO_PLASTER = ['#ded6c9', '#cec7bc', '#f1e0bd', '#d1b69c', '#ebe7df'].map(C);
const CANOPY_GLASS = C('#8aa1ac');   // the glass of an entrance canopy (ocanopy)
const PAL = {
  bar: ['#c2a878', '#b9a185', '#c9b087', '#bfa27a', '#cdb892', '#b49a72', '#d0b88c', '#c9a58a', '#d4b894'].map(C),
  n19: ['#d9cab7', '#c9a293', '#d8c48a', '#c4b09a', '#dcc9a6', '#cfa88d', '#e0d2b8', '#c7a373', '#af9c8d', '#d8b0a0', '#e3d28f', '#e9e2d2', '#d99a78', '#bba898'].map(C),
  res: ['#c7a373', '#d8c48a', '#cf9a6b', '#e2d8c4', '#b8aea0', '#c98f78', '#d6b58a', '#bfae8e', '#dcc7a0', '#9fb0a6', '#d99a78', '#e3d28f', '#cdb8a0', '#c4a6a0', '#e8e0cc', '#a9b6a2'].map(C),
  pw: ['#e0dcd2', '#e4dccc', '#dcd8cc', '#e0d4b4', '#dccb8c', '#e2d6a0', '#d0a08c', '#d8b09c', '#c98a6a', '#d6cfc0', '#cfcabe', '#e6e0d4', '#d9c9a8', '#c8c2b4'].map(C),   // 1950s to 80s render: white, cream, pale yellow, salmon, a little terracotta, grey
  church: ['#c9b78c', '#bfae84', '#d2c6a6', '#b8a577', '#c8bda6', '#b09062', '#d6cdb4', '#a6875b'].map(C),
};
const STYLES = {
  bar: { pal: 'bar', bay: 4.2, g0: 4.9, fh: 4.4, parapet: 0.9, corn: 0.6, nobile: true, up: ['bar_up_g', 'bar_up_b'], nob: ['bar_nob_tri', 'bar_nob_seg'], rail: 'rail_b', balcUpper: 0.2, pitch: 0.12,
    ground: [['g_arch', 3], ['g_shop_s', 3], ['g_shop_o', 2], ['g_door', 2]] },
  n19: { pal: 'n19', bay: 3.8, g0: 4.4, fh: 3.9, parapet: 0.9, corn: 0.42, nobile: true, up: ['n19_up_g', 'n19_up_b', 'n19_up_t'], nob: ['n19_nob'], rail: 'rail_a', balcUpper: 0.4, pitch: 0.22,
    ground: [['g_shop_s', 4], ['g_shop_o', 3], ['g_arch', 1.4], ['g_door', 2]] },
  res: { pal: 'res', bay: 3.3, g0: 3.5, fh: 3.3, parapet: 0.8, corn: 0.2, nobile: false, up: ['res_a', 'res_b', 'res_c', 'res_d', 'res_e'], rail: 'rail_a', balcUpper: 0, pitch: 0.5,
    ground: [['g_door2', 2], ['g_shop_s', 1.8], ['g_garage', 1], ['g_win', 2.2], ['g_door', 1], ['g_shop_o', 1], ['blank_g', .8]] },
  // 1950s to 60s block: a flat in every bay, deep balconies in stacked columns (rhythm per wall), tapparelle in every state, glass shops or an open arcade on pilotis below
  pw: { pal: 'pw', bay: 3.5, g0: 4.2, fh: 3.1, parapet: 0.8, corn: 0.0, nobile: false, up: ['pww'], rail: 'rail_s', balc: 'pw', pitch: 0.0,
    pwf: { pat: [.06, .36, .22, .22, .14], depth: [1.15, 1.6], pilot: .45, brick: .06 },
    ground: [['pwg', 3], ['g_lobby', 1.6], ['g_pilot', .8], ['pw_shop', 1], ['g_garage', .8]] },
  church: { pal: 'church', rail: 'rail_a', bay: 5.0, g0: 5.2, fh: 6.4, parapet: 0.0, corn: 0.3, nobile: false, up: ['ch_mid'], church: true, pitch: 0.6,
    ground: [['ch_base', 6], ['ch_door', 1]] },
  low: { pal: 'res', bay: 4.0, g0: 99, fh: 3.3, parapet: 0.6, corn: 0.0, nobile: false, up: ['res_a'], rail: 'rail_a', balcUpper: 0, pitch: 0.4,
    ground: [['g_shop_s', 3], ['g_garage', 2], ['g_door2', 1.5], ['blank_g', 1]] },
  // ---- district styles (see docs/districts.md) ----
  // Liberty villino / palazzina: floral hoods, majolica frieze, whiplash ironwork, hipped tile roofs
  lib: { pal: 'res', bay: 4.0, g0: 4.3, fh: 3.8, parapet: 0.8, corn: 0.5, nobile: true, up: ['lib_up_a', 'lib_up_b'], nob: ['lib_nob'], rail: 'rail_l', balcUpper: 0.5, pitch: 0.45,
    ground: [['g_lib', 3], ['g_door', 1.5], ['g_win', 1.5], ['g_shop_s', 1]] },
  // 1960s-70s apartment block (sacco di Palermo): continuous balconies on every floor, tapparelle, drop awnings, shops or a lobby below
  blk: { pal: 'pw', bay: 3.4, g0: 4.2, fh: 3.1, parapet: 0.9, corn: 0.0, nobile: false, up: ['pww'], rail: 'rail_s', balc: 'pw', pitch: 0.0,
    pwf: { pat: [.06, .34, .22, .22, .16], depth: [1.0, 1.45], pilot: .22, brick: .05 },
    ground: [['pwg', 3], ['pw_shop', 2], ['g_lobby', 1.6], ['g_pilot', 1], ['g_garage', 1]] },
  // 1980s+ palazzina: one balcony per bay, glazed or solid parapets
  pal: { pal: 'pw', bay: 3.5, g0: 3.6, fh: 3.1, parapet: 0.9, corn: 0.15, nobile: false, up: ['pww'], rail: 'rail_c', balc: 'pw', pitch: 0.18,
    pwf: { pat: [.15, .55, .2, 0, .1], depth: [.85, 1.2], pilot: .04, brick: .03 },
    ground: [['g_garage', 1.6], ['g_door2', 1.6], ['g_lobby', 1.4], ['pwg', 1.4], ['g_win', 1]] },
  // public housing insulae (ZEN, CEP): prefab concrete, ribbon windows, exterior stairwell bays, pilotis and shuttered ground floors
  ins: { noShops: true, pal: 'pw', bay: 4.4, g0: 3.6, fh: 3.0, parapet: 0.6, corn: 0.0, nobile: false, up: ['zen_up'], alt: 'zen_stair', altP: 0.18, rail: 'rail_c', balc: 'none', pitch: 0.0,
    ground: [['g_pilot', 3], ['g_garage', 3], ['zen_g', 1.2], ['blank_g', .5]] },
  // fishermen's and summer houses: whitewash, painted wooden doors, pastel shutters
  fish: { noShops: true, pal: 'res', bay: 3.6, g0: 3.4, fh: 3.0, parapet: 0.55, corn: 0.0, nobile: false, up: ['fis_a', 'fis_win'], rail: 'rail_a', balc: 'none', pitch: 0.5,
    ground: [['fis_door', 3], ['fis_win', 3], ['g_garage', 1], ['blank_g', 1]] },
  // sheds and warehouses (port, Brin, Corso dei Mille yards): corrugated or prefab walls, roller doors, metal roofs
  ind: { pal: 'pw', bay: 6.0, g0: 99, fh: 4.5, parapet: 0.3, corn: 0.0, nobile: false, up: ['ind_a'], rail: 'rail_a', balc: 'none', pitch: 0.0, ind: true,
    ground: [['ind_a', 4], ['ind_b', 2], ['ind_roll', 1.5]] },
  // retail box of the western outskirts (supermarket, showroom): a glazed front with an entrance and a fascia below a plain wall; the front layer comes from src/city/height-fix-ovest.js
  ret: { pal: 'pw', bay: 7.0, g0: 4.0, fh: 4.0, parapet: 0.5, corn: 0.0, nobile: false, up: ['ind_pan'], rail: 'rail_a', balc: 'none', pitch: 0.0, ind: true, ret: true,
    ground: [['ret_door', 1]] },
  silo: { pal: 'pw', bay: 4.0, g0: 99, fh: 4.0, parapet: 0.0, corn: 0.0, nobile: false, up: ['silo'], rail: 'rail_a', balc: 'none', pitch: 0.0, silo: true,
    ground: [['silo', 1]] },
  // bombed shell or rubble lot (Kalsa, Albergheria)
  ruin: { pal: 'res', bay: 3.6, g0: 99, fh: 3.0, parapet: 0.0, corn: 0.0, nobile: false, up: ['ruin_wall'], rail: 'rail_a', balc: 'none', pitch: 0.0, ruin: true,
    ground: [['ruin_wall', 1]] },
};
// The old town: which zones, the palette of its plaster (real albedo before the 1.3 of the build; terracotta, salmon, ochre, cream, grey), and its ground floors by kind of street.
const CORE_Z = new Set(['corso', 'roma', 'old', 'centro', 'kalsa', 'alberg']), TILE_KEYS = new Set(['bar', 'n19', 'res', 'low', 'lib', 'fish']);
const COASTAL_Z = new Set(['sferra', 'arenella', 'acquasanta', 'tn', 'mondello', 'valdesi', 'marine', 'isola', 'capaci']);
const VILLA_Z = { mondello: 0.6, valdesi: 0.55, sferra: 0.45, arenella: 0.45, acquasanta: 0.45, favorita: 0.55, uditore: 0.35, rigano: 0.35, periph: 0.3, vsr: 0.3, medaglie: 0.3, cepsga: 0.3, rural: 0.4, monreale: 0.5, isola: 0.4, capaci: 0.4, bellolampo: 0.35, marine: 0.3 };   // [rooftops] share of small houses with a tiled roof, by zone   // [rooftops] the historic core, and the styles that are tiled there
const facadeTints = new Map();
function facadeTint(hex) {
  let tint = facadeTints.get(hex);
  if (!tint) facadeTints.set(hex, tint = C(hex));
  return tint;
}
const TPAL = new Map();   // the plaster palette of a town zone as colours, for the houses of a long street wall (oldHouses)
const OLD_PAL = ['#ae6a52', '#b87258', '#a46048', '#cb9a86', '#c48c7a', '#c9a064', '#d0aa70', '#bf9158', '#d6bf84', '#dcc896', '#d2b672', '#dcd1ba', '#d6cbb4', '#bcb09c', '#aea492', '#d0a99c', '#a2745a', '#b5b8a4', '#e4dfd2', '#c29c70', '#8f8474', '#9a8c7c'].map(C);
const BAND_RAILS = [['rail_s', 3], ['rail_g', .7], ['rail_m', 1]];   // the condo belt (Z.bands): solid parapets, glass, white aluminium; never the old iron lattices
const RED_RAILS = [['rail_r', 5], ['rail_s', 1.5]];   // the housing estates of Sperone and Brancaccio (Z.redRail): red-brown painted iron over a low kerb, now and then a solid parapet
const PW_RAILS = [['rail_s', 2.2], ['rail_m', 2], ['rail_x', 2], ['rail_c', 1.6], ['rail_a', 1.6], ['rail_g', .8]];   // balcony rails of the post-war blocks
const OLD_GROUND = {
  market: [['og_shop', 3], ['g_mk_a', 2.4], ['g_mk_b', 1.6], ['g_mk_c', 1.3], ['g_bottega', 1.2], ['og_door', 1], ['g_portone', .4], ['g_bar', .4], ['og_low', .5]],
  main: [['og_shop', 2.6], ['og_door', 1.8], ['g_bar', 1.3], ['g_tabacchi', .7], ['g_farm', .5], ['g_pane', .5], ['g_portone', .8], ['pw_shop', 1], ['g_shop_o', .8], ['og_low', .8], ['g_shop_s', 1.4]],
  side: [['og_door', 3], ['og_shop', 2], ['og_low', 1.5], ['g_portone', 1], ['g_bar', .35], ['g_bottega', .6], ['g_shop_s', .8]],
  minor: [['og_door', 3.4], ['og_low', 2], ['og_shop', 1.2], ['g_portone', .6], ['g_bottega', .3]],
};
// Ground floors of the country towns (Villabate photos): the roller shutter is the commonest front, then a plain door, a shop with its shutter up or down, a bar, a bakery or a
// chemist now and then, a fruit and vegetable front on the main street. Same four kinds of street as OLD_GROUND.
const TOWN_GROUND = {
  market: [['g_mk_a', 3], ['g_mk_b', 2], ['g_mk_c', 1.6], ['g_bottega', 1.4], ['g_garage', 1.5], ['g_door2', 1]],
  main: [['g_garage', 1.4], ['g_shop_s', 1.35], ['g_shop_o', 2.1], ['pw_shop', 1.55], ['g_sub', 1.3], ['g_door2', 1.5], ['g_bar', 1.1], ['g_tabacchi', .5], ['g_farm', .5], ['g_pane', .5], ['g_bottega', .8], ['g_portone', .4], ['g_mk_a', .4]],
  side: [['g_garage', 3.2], ['g_door2', 2.4], ['og_door', 1], ['g_shop_s', 1.2], ['g_bottega', .5], ['g_bar', .25], ['g_pane', .2], ['og_low', .8]],
  minor: [['g_garage', 3.6], ['g_door2', 2.8], ['og_door', 1.2], ['og_low', 1.2], ['g_shop_s', .4]],
};
const SHOP_SIGNS = {g_bar:'blade_bar',g_pane:'blade_pane',g_tabacchi:'blade_tabacchi',g_farm:'blade_farm'};
const SHOP_REVEALS = new Set(['pwg_0','pwg_1','pwg_2','pwg_3','g_shop_s','g_shop_o','pw_shop','og_shop','g_bar','g_tabacchi','g_farm','g_pane','g_bottega']);
const REPEATABLE = new Set(['pwg', 'og_door', 'og_shop', 'og_low', 'g_shop_s', 'g_shop_o', 'g_win', 'pw_shop', 'g_garage', 'ch_low', 'ch_base', 'blank_g', 'ind_a', 'silo', 'ruin_wall', 'zen_g', 'bch_a', 'g_mk_a', 'g_mk_b', 'g_mk_c', 'g_sub']);

// =====================================================================================
// Spatial lookups
// =====================================================================================
function* buildLookupsIter(data = D, skip = null) {
  const BC = 30, bgrid = new Map(), binfo = [];
  for (let i = 0; i < data.buildings.length; i++) {
    const b = data.buildings[i], pts = pairs(b.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    binfo.push({ pts, x0, z0, x1, z1, b });
    for (let cx = Math.floor(x0 / BC); cx <= Math.floor(x1 / BC); cx++) for (let cz = Math.floor(z0 / BC); cz <= Math.floor(z1 / BC); cz++) {
      const k = cx * 100003 + cz; let l = bgrid.get(k); if (!l) bgrid.set(k, l = []); l.push(i);
    }
    if (sliceOver()) yield;
  }
  const whoAt = (x, z, self) => {   // the building whose footprint holds (x, z), self left out (the neighbour of a party wall: how high it stands)
    const l = bgrid.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)); if (!l) return null;
    for (const i of l) { const q = binfo[i]; if (q.b === self) continue; if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inPoly(q.pts, x, z)) return q; }
    return null;
  };
  const inBuilding = (x, z, self) => {   // `self`: a split building (parts on a footprint) leaves out its own outline, which the walls of its inset parts lie inside of ([texround2] they all read as party walls)
    const l = bgrid.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)); if (!l) return false;
    for (const i of l) { const q = binfo[i]; if (q.b === self) continue; if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inPoly(q.pts, x, z)) return true; }
    return false;
  };
  const RC = 24, rgrid = new Map();
  for (const r of data.roads) {
    if (r.k === 'pier' || r.k === 'cycleway' || r.k === 'path') continue;
    const p = r.p, hw = r.w / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = { x1: p[i], z1: p[i + 1], x2: p[i + 2], z2: p[i + 3], hw, r };
      const x0 = Math.min(s.x1, s.x2) - hw - 6, x1 = Math.max(s.x1, s.x2) + hw + 6, z0 = Math.min(s.z1, s.z2) - hw - 6, z1 = Math.max(s.z1, s.z2) + hw + 6;
      for (let cx = Math.floor(x0 / RC); cx <= Math.floor(x1 / RC); cx++) for (let cz = Math.floor(z0 / RC); cz <= Math.floor(z1 / RC); cz++) {
        const k = cx * 100003 + cz; let l = rgrid.get(k); if (!l) rgrid.set(k, l = []); l.push(s);
      }
    }
    if (sliceOver()) yield;
  }
  // distance from the carriageway edge to the nearest street, and that street
  const roadNear = (x, z) => {
    const l = rgrid.get(Math.floor(x / RC) * 100003 + Math.floor(z / RC)); let best = 1e9, br = null;
    if (!l) return { d: best, r: br };
    for (const s of l) {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz;
      let t = L2 > 0 ? ((x - s.x1) * dx + (z - s.z1) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - s.x1 - dx * t, z - s.z1 - dz * t) - s.hw;
      if (d < best) { best = d; br = s.r; }
    }
    return { d: best, r: br };
  };
  // Buildings whose footprint lies inside another building of about the same height (duplicate OSM outlines): drawing both
  // gives coplanar walls and roofs that z-fight, so the smaller one is dropped.
  const dupIds = new Set();
  data.buildings.forEach((A, i) => {
    const q = binfo[i], ring = q.pts; let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
    const seen = new Set(), areaA = Math.abs(signedArea(ring)), hA = A.r !== undefined ? A.r : A.h;
    for (let gx = Math.floor(q.x0 / BC); gx <= Math.floor(q.x1 / BC); gx++) for (let gz = Math.floor(q.z0 / BC); gz <= Math.floor(q.z1 / BC); gz++) for (const j of bgrid.get(gx * 100003 + gz) || []) {
      if (j === i || seen.has(j)) continue; seen.add(j);
      const Bq = data.buildings[j], rb = binfo[j], nhA = A.holes ? A.holes.length : 0, nhB = Bq.holes ? Bq.holes.length : 0;
      // B's roof is its main roof, or the roof of one of its height parts. An apartment block mapped whole on top of the old Comune outlines of its wings (via Uditore at via Leonardo da Vinci) has main roof 84.5 m,
      // while a wing stands at 93.6 m under a part at 93.5 m: that is not a duplicate of the main roof, so both were drawn and every wall of the wing z-fought with the part's. A roof within 2 m of either makes A a copy.
      const hB = Bq.r !== undefined ? Bq.r : Bq.h; let sameRoof = Math.abs(hA - hB) <= 2;
      if (!sameRoof && Bq.parts) for (const [pp, ph] of Bq.parts) {   // a wing that spans two parts (the unit's own roof matches only one of them) counts when any of its corners stands in a part at its roof
        if (Math.abs(hA - ph) > 2) continue;
        const pr = []; for (let k = 0; k + 1 < pp.length; k += 2) pr.push([pp[k], pp[k + 1]]);
        if (inPoly(pr, cx, cz) || ring.some(p => inPoly(pr, cx + (p[0] - cx) * 0.9, cz + (p[1] - cz) * 0.9))) { sameRoof = true; break; }
      }
      if (!sameRoof) continue;
      const areaB = Math.abs(signedArea(rb.pts));
      if (nhA || nhB) {   // a building mapped twice, once as a way and once as a multipolygon with its courtyard (Palazzo Sambuca on Piazza Magione, Palermo Centrale: 32 in the city): the two copies z-fought, balconies doubled. Same outline: the one with the courtyard stays
        if (Math.abs(areaA - areaB) > 0.05 * Math.max(areaA, areaB)) continue;
        if (!(skip && skip.has(Bq.id)) && (nhA > nhB || (nhA === nhB && i < j))) continue;   // the copy of a building a landmark model stands in for goes too (r4781649 under the Palazzo Sambuca model)
      } else if (!(skip && skip.has(Bq.id)) && (areaA > areaB || (areaA === areaB && i < j))) continue;
      if (!inPoly(rb.pts, cx, cz)) continue;
      let inside = 0; for (const p of ring) if (inPoly(rb.pts, cx + (p[0] - cx) * 0.9, cz + (p[1] - cz) * 0.9)) inside++;
      if (inside >= ring.length * 0.85) { dupIds.add(A.id); break; }
    }
  });
  return { whoAt, inBuilding, roadNear, dupIds };
}

// [side walls] A split building whose parts are lidar raster cells (most of their edges are 1 to 2 m steps) was drawn as a heap of stepped towers, every step a blind party wall too short for a
// window: the tan windowless blocks with a jagged top (Piazza Verdi, Piazza Politeama). Such a building stands as its own outline (the clean footprint) at the area-weighted median height of
// its parts, and gets the facades of any other building; the odd tall cell (a crane, a tree, a roof tank in the lidar) no longer rises out of it as a blind shaft. Parts that look drawn (long
// straight edges: a tower, a dome drum, a set-back attic) are kept. Off with ?sidewalls=off.
const RASTER = new WeakMap();
export function rasterRoof(b) {   // the roof (lidar frame, as b.r) a raster-split building stands at, or null when it keeps its parts
  if (!b.split || !b.parts || !b.parts.length || !SIDEW) return null;
  if (MAQUEDA_WHOLE.has(b.id)) return b.r;
  if (RASTER.has(b)) return RASTER.get(b);
  let n = 0, short = 0; const hs = [];
  for (const [poly, rr] of b.parts) {
    const k = poly.length >> 1; let a = 0;
    for (let i = 0; i < k; i++) { const j = (i + 1) % k, x0 = poly[2 * i], z0 = poly[2 * i + 1], x1 = poly[2 * j], z1 = poly[2 * j + 1]; n++; if (Math.hypot(x1 - x0, z1 - z0) < 2.6) short++; a += x0 * z1 - x1 * z0; }
    hs.push([rr, Math.abs(a) / 2]);
  }
  let v = null;
  if (n >= 12 && short / n > 0.6) {
    hs.sort((p, q) => p[0] - q[0]); const tot = hs.reduce((t, h) => t + h[1], 0); let acc = 0;
    for (const h of hs) { acc += h[1]; if (acc >= tot / 2) { v = h[0]; break; } }
  }
  RASTER.set(b, v); return v;
}
// [side walls] Outlines traced off a raster (1 to 2 m stair steps along a diagonal front): every step was a wall too short for a window (< 2.6 m: blind), so the whole front read as tan blocks.
// Such an outline is drawn smoothed (Douglas-Peucker, 1.1 m), which turns the staircase back into the straight front it stands for. Only the drawing: collisions keep the mapped line.
const SMOOTH = new WeakMap();
export function bakedRoof(b, flat) {
  return SIDEW && b.outlineBake && flat === smoothOutline(b) && roofIndices(b);
}
export function smoothOutline(b) {
  if (!SIDEW) return b.p;
  if (SMOOTH.has(b)) return SMOOTH.get(b);
  const out = unpackOutline(b);
  SMOOTH.set(b, out); return out;
}
const SIDEW = !(typeof location !== 'undefined' && /[?&]sidewalls=off\b/.test(location.search));   // [side walls] ?sidewalls=off: party walls blind from top to bottom, as before
const BDBG = typeof location !== 'undefined' && /[?&]bdbg\b/.test(location.search); // ?bdbg: window.__bldDbg gets [id, x, z, zone, style, H, area, height source] per building (district checks)
const hh = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const pick = (list, r) => { let t = 0; for (const e of list) t += e[1]; t *= r(); for (const e of list) { t -= e[1]; if (t <= 0) return e[0]; } return list[0][0]; };
const MAIN_ST = /Maqueda|Vittorio Emanuele|^Via Roma|Cavour|Libert|Ruggero Settimo|Mazzini|Butera|Alloro|Garibaldi|Cassaro/;
const GRAND = /Palazzo|Villa|Teatro|Museo|Tribunale|Universit|Convento|Monastero|Collegio|Banco|Ospedale|Conservatorio|Liceo/;

// Neighbourhood palettes, zone seeds and storey tables live in src/city/districts.js (documented in docs/districts.md).
function zoneOf(cx, cz, near) { return zoneAt(cx, cz, near && near.r && near.r.n || '', near ? near.d : 1e9); }
// A building style is only offered where it exists in real life: Liberty villini are low, sacco blocks are tall, ZEN insulae are big.
const ELIG = {
  bar: f => f <= 6, n19: f => f <= 6, res: f => f <= 5, pw: f => f >= 4, blk: f => f >= 5, pal: f => f >= 3 && f <= 7,
  ins: (f, a, Z) => f >= 3 && a > (Z.insArea || 300), lib: (f, a) => f <= 4 && a < 900, fish: f => f <= 2, ind: (f, a, Z) => Z.shed ? a > 180 : a > 500,
};
const STYLE_KEYS = ['bar', 'n19', 'res', 'pw', 'lib', 'blk', 'pal', 'ins', 'fish', 'ind'];
// Era. A 19th c. palazzo stops at about five storeys of 4 to 4.5 m; the 1950s to 70s blocks that replaced the bombed ones and filled the gaps are taller. PWH: the height (m) from which a
// building in these old-prior zones is a post-war block (a ramp of 5 m starts 2 m below it); below it the zone gets no pw or blk, above it mostly pw. PWB: how the post-war styles share it.
const PWH = { corso: 29, old: 27, kalsa: 26, alberg: 26, roma: 24, centro: 22, politeama: 22, stazione: 23, calat: 24, borgoV: 22, oreto: 21, porto: 22 };
const PWB = { pw: .5, blk: .3, pal: .12 };
const OLDSTY = new Set(['bar', 'n19', 'res', 'lib', 'fish']);
function chooseStyle(b, H, area, zone, r, o = {}) {
  if (b.k === 'church' || b.t === 'church' || b.t === 'chapel' || b.t === 'cathedral' || b.am === 'place_of_worship') return 'church';
  const Z = ZONES[zone] || ZONES.centro, name = b.n || '';
  const special = b.hi || GRAND.test(name) || ['university', 'government', 'civic', 'museum', 'hotel', 'monastery', 'castle', 'public'].includes(b.t) || b.am === 'courthouse' || b.am === 'college';
  if (area > 2500 && !special && (zone === 'mondello' || zone === 'valdesi' || zone === 'lido')) return H < 5.2 ? 'low' : 'res'; // one OSM outline for a whole block of houses and yards: plain houses, not a 130 m fishermen's row
  if (Z.elig && !special) {
    if (o.round && H > 5 && (Z.w.ind || Z.shed)) return 'silo';
    if (Z.ruin && o.u < Z.ruin && !b.n && b.r === undefined && area > 40 && area < 700 && H < 19) return 'ruin';
    if (Z.shed && area > 600 && o.u2 < 0.85) return 'ind';
  }
  if (H < 5.2) {
    if (Z.elig && !special) { const wf = Z.w.fish || 0; if (Z.shed && area > 250 && r() < 0.8) return 'ind'; if (r() < (wf ? Math.min(0.9, wf * 2.2 + 0.15) : 0.08)) return 'fish'; }
    return 'low';
  }
  if (special) return r() < 0.6 ? 'bar' : 'n19';
  const ZW = Z.w;
  if (Z.elig) {
    const f = o.fl || Math.max(1, Math.round((H - 1.7) / (Z.fh || 3.2)));
    const ks = [], ws = []; let tot = 0;
    const pe = PWH[zone] === undefined ? 0 : Math.min(1, Math.max(0, (H - PWH[zone] + 2) / 5)), mid = Z.mid ? Math.min(1, Math.max(0, (f - 2) / 2)) : 0;   // era ramp of old-prior zones; apartments from 3 to 4 storeys up in the modern belts
    for (const k of STYLE_KEYS) {
      let w0 = ZW[k] || 0;
      if (PWH[zone] !== undefined) { if (OLDSTY.has(k)) w0 *= 1 - 0.9 * pe; else if (PWB[k] !== undefined) w0 = (k === 'pal' ? w0 : w0 * pe) + PWB[k] * pe; }
      else if (mid) { if (OLDSTY.has(k)) w0 *= 1 - 0.7 * mid; else if (k === 'pal' || k === 'blk' || k === 'pw') w0 *= 1 + mid; }
      if (w0 <= 0 || (ELIG[k] && !ELIG[k](f, area, Z))) continue; const w1 = k === 'ind' && Z.shed && area > 600 ? w0 * 4 : w0; ks.push(k); ws.push(w1); tot += w1;
    }
    if (!tot) return f >= 5 ? 'blk' : 'res';
    let t = r() * tot; for (let i = 0; i < ks.length; i++) { t -= ws[i]; if (t <= 0) return ks[i]; }
    return ks[ks.length - 1];
  }
  let w = H >= 17 && zone !== 'corso' ? { ...ZW, pw: ZW.pw + .1, res: Math.max(0.05, ZW.res - .1) } : ZW;
  const u = r();
  if (OLDZ.has(zone)) w = { ...w, pw: w.pw * 0.5 };   // the old town is mostly 19th c. palazzi; the 1950s blocks are the exception
  const pe = PWH[zone] === undefined ? 0 : Math.min(1, Math.max(0, (H - PWH[zone] + 2) / 5));
  if (pe && area > 100 && o.u2 < pe) return u < .6 ? 'pw' : u < .88 ? 'blk' : 'pal';   // old-prior zone, tall enough: a post-war block
  let t = u * (w.bar + w.n19 + w.res + w.pw);
  for (const k of ['bar', 'n19', 'res', 'pw']) { t -= w[k]; if (t <= 0) { if (k !== 'pw' || !PWH[zone]) return k; const v = o.u2 * (w.bar + w.n19 + w.res); return v < w.bar ? 'bar' : v < w.bar + w.n19 ? 'n19' : 'res'; } }   // where a block would be drawn but the height says old: one of the old kinds
  return 'res';
}
const NAMED = { white: '#e6e3da', tan: '#c9ad82', beige: '#d6c9a8', yellow: '#dcc88a', red: '#b8705a', brown: '#9a7a5a', grey: '#b5b0a5', gray: '#b5b0a5', pink: '#d4a89a', orange: '#d49a6a' };
function osmColour(v) { if (!v) return null; const c = NAMED[String(v).toLowerCase()] || v; try { return new THREE.Color(c); } catch (e) { return null; } }

// =====================================================================================
// Build
// =====================================================================================
// buildBuildings(ctx, data = D) builds every building of `data` (the baked centro by default, or one world tile, which has the
// same field names) and returns a Group (added to ctx.scene for the centro call). buildBuildingsIter is the same as a
// generator that yields every few buildings so the world streamer (src/city/world.js) can spread a tile over several frames.
export function buildBuildings(ctx, data = D) {
  const group = new THREE.Group(), it = buildBuildingsIter(ctx, data, group);
  while (!it.next().done);
  return group;
}
// The buildings of a set of tiles, as meshes per 250 m chunk. Each building is emitted as a BASE (walls with their windows, the cornice and parapet, the roof and its chimneys) and its DETAIL (balconies with
// their rails and clutter, entrance canopies, cables, roof clutter and terraces), into separate buffers. opts.detail says which a pass keeps (both run the whole of every building, so the shape and the building's
// random stream are the same in all three):
//   undefined  'all': base and detail in the same meshes (the old way; also ?nomid, which bench runs use for the 'before')
//   'off'      the base only: the mid level of src/city/world.js (150 to 450 m), a third of the triangles of a full tile
//   'only'     the detail only: a second pass that is added to a mid tile when the camera comes within detail range (world.js, part bldDet)
export function* buildBuildingsIter(ctx, data = D, group = new THREE.Group(), opts = null) {
  const MODE = opts && opts.detail || 'all', DET = MODE !== 'off', BASE = MODE !== 'only', NULL = new NullGB();
  const tile = data !== D, scene = tile ? null : ctx.scene;
  if (scene) scene.add(group);
  const t0 = performance.now();
  const { matMain, matRail } = yield* sharedIter();
  if (tile) applyDistrictHeights(data); // district-typical storeys where the baked height is only the generic estimate (idempotent; world.js may call it on tile load)
  const { whoAt, inBuilding, roadNear, dupIds } = yield* buildLookupsIter(data, ctx.skip);
  const white = new THREE.Color(1, 1, 1);

  const DCH = (typeof location !== 'undefined' && +new URLSearchParams(location.search).get('dch')) || 125;
  let chunks = new Map(); const CH = 250; // [perf pass] was 400 for the centro: smaller chunks cull better (view and shadow pass): -16% triangles at Quattro Canti for +5% draw calls
  const chunkOf = (x, z) => { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let c = chunks.get(k); if (!c) chunks.set(k, c = { m: BASE ? new GB() : NULL, r: BASE ? new GB() : NULL }); return c; };
  // the detail goes by smaller cells than the base (125 m: world.js draws a detail chunk only within about 100 to 150 m of the camera, and a 250 m chunk would bring the balconies of its whole 62,500 m2 along)
  let dchunks = new Map(); const CHD = DCH;
  const dchunkOf = (x, z, ch) => { if (MODE === 'all') return ch; const k = Math.floor(x / CHD) + ',' + Math.floor(z / CHD); let c = dchunks.get(k); if (!c) dchunks.set(k, c = { m: DET ? new GB() : NULL, r: DET ? new GB() : NULL }); return c; };

  const stats = { styles: {}, balconies: 0, tanks: 0, tiled: 0, flat: 0 };

  // ---------- rooftop furniture ----------
  function boxAt(gb, cx, cz, w, d, ang, y0, y1, col, k, top = true) {
    const c = Math.cos(ang), s = Math.sin(ang), hw = w / 2, hd = d / 2, L = LID.blank;
    const cn = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [cx + a * c - b * s, cz + a * s + b * c]);
    for (let i = 0; i < 4; i++) {
      const a = cn[i], b = cn[(i + 1) % 4], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l;
      // ring is counter-clockwise in x/z so this normal points outward
      gb.q([a[0], y0, a[1], 0, 0, k * .85], [b[0], y0, b[1], l / 2, 0, k * .85], [b[0], y1, b[1], l / 2, (y1 - y0) / 2, k], [a[0], y1, a[1], 0, (y1 - y0) / 2, k], nx, 0, nz, L, col);
    }
    if (top) gb.q([cn[0][0], y1, cn[0][1], 0, 0, k], [cn[1][0], y1, cn[1][1], 1, 0, k], [cn[2][0], y1, cn[2][1], 1, 1, k], [cn[3][0], y1, cn[3][1], 0, 1, k], 0, 1, 0, L, col);
  }
  const tankCols = [C('#e8e8e0'), C('#e2e2da'), C('#58687a'), C('#2c2e30'), C('#7a8f7c'), C('#d9d4c4')];
  function roofProps(gb, outer, holes, y, area, r) {
    if (area < 40) return;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const p of outer) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    const rings = [outer, ...holes];
    const clear = (x, z) => {
      let m = 1e9;
      for (const ring of rings) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
        let t = L2 > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
      }
      return m;
    };
    const spot = (cl) => {
      for (let i = 0; i < 14; i++) {
        const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
        if (!inPoly(outer, x, z)) continue;
        if (holes.some(h => inPoly(h, x, z))) continue;
        if (clear(x, z) >= cl) return [x, z];
      }
      return null;
    };
    const k = 0.9 + r() * 0.1;
    if (area > 70 && r() < 0.55) { // stair / lift box
      const s = spot(2.4); if (s) boxAt(gb, s[0], s[1], 2 + r() * 1.4, 2.2 + r() * 1.6, r() * 3.14, y, y + 2.3 + r() * 0.4, C('#d9d0bc').multiplyScalar(1.1), k);
    }
    const nt = r() < 0.65 ? 1 + (r() < 0.5) + (r() < 0.2) : 0;
    for (let i = 0; i < nt; i++) {
      const rad = 0.65 + r() * 0.35, s = spot(rad + 1.0); if (!s) continue;
      const col = tankCols[(r() * tankCols.length) | 0];
      boxAt(gb, s[0], s[1], rad * 1.5, rad * 1.5, 0, y, y + 0.35, C('#8a8a86'), 0.9, false); // stand (the tank hides its top)
      TER.cylUp(gb, s[0], s[1], rad, y + 0.35, y + 0.35 + 1.1 + r() * 0.6, col);
      stats.tanks++;
    }
    if (r() < 0.35) { // antenna mast
      const s = spot(1.0); if (s) { boxAt(gb, s[0], s[1], .08, .08, 0, y, y + 3.2 + r() * 1.5, C('#444'), 1, false); boxAt(gb, s[0], s[1], 1.1, .05, r() * 3, y + 3.0, y + 3.06, C('#444'), 1, false); }   // [tri budget] no tops on the thin parts
    }
  }

  // ---------- one solid (footprint extruded to a roof elevation) ----------
  function emitSolid(B, flat, holes, roofY, stack) {
    const S = B.S, r = B.r, ch = B.ch, dc = B.dc, gbuf = ch.m, dbuf = dc.m;   // gbuf: the walls, roof and windows; dbuf: the detail (balconies, canopies, cables, roof clutter), see the level notes at buildBuildingsIter
    const outerPts = pairs(flat);
    let lo = Infinity, hi = -Infinity;
    for (const p of outerPts) { const y = groundY(p[0], p[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (stack !== undefined) { lo = stack; hi = stack - 1.3; }
    roofY = Math.max(roofY, hi + 2.5);
    if (stack === undefined && ctx.onSolid) ctx.onSolid(flat, holes, roofY);   // the lean renderer: this solid stands on the ground, walls up to roofY: it hides what is behind it (src/render/engine-lean.js)
    let area = signedArea(outerPts); if (area < 0) outerPts.reverse(); area = Math.abs(area);

    // convex small footprints may get a hipped tile roof
    const wallRoom = roofY - Math.max(lo, hi) - (B.rcRoof > 0 ? 2.4 : 3.4);   // how much rise a roof may take out of the height (the roof is the lidar ridge, so the slopes come off the walls) and still leave 3.4 m of wall
    let pitched = false, rise = 0, ax = 1, az = 0, ridge = null;
    const nHole = (holes || []).length;
    const indHall = B.indPitch && !nHole && area >= 150 && area < 6000 && outerPts.length <= 8;   // a shed with a pitched metal roof (src/city/ind-zones.js indPitch)
    if ((S.pitch > 0 && !nHole && area < 520 && outerPts.length <= 14) || indHall) {
      let convex = true;
      for (let i = 0; i < outerPts.length; i++) {
        const p = outerPts[i], q = outerPts[(i + 1) % outerPts.length], s = outerPts[(i + 2) % outerPts.length];
        if ((q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]) < -0.02) { convex = false; break; }
      }
      const H0 = roofY - lo, prob = H0 < 9 ? 0.7 : H0 < 15 ? 0.38 : 0.2;
      if (convex) { const u = r(); pitched = B.rcForce ? B.rcRoof > 0 : indHall ? true : B.rcRoof ? B.rcRoof > 0 : u < Math.min(0.95, prob * (S.church ? 1.2 : 1) * (B.pitchMul ?? 1)); }   // B.rcRoof: outside the old centre the orthophoto roof colour decides (+1 tiled, -1 flat), see roofWant
    }
    if (pitched) {
      let bl = 0;
      for (let i = 0; i < outerPts.length; i++) { const p = outerPts[i], q = outerPts[(i + 1) % outerPts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > bl) { bl = l; ax = (q[0] - p[0]) / l; az = (q[1] - p[1]) / l; } }
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const p of outerPts) { const u = p[0] * ax + p[1] * az, v = -p[0] * az + p[1] * ax; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const hw = (v1 - v0) / 2; rise = Math.min(hw * 0.42, 3.2, B.eave ? 9 : wallRoom);   // the slopes stand inside the height: keep a full storey of wall under the eaves
      if (rise < (B.rcRoof > 0 ? 0.6 : 0.9)) pitched = false;
      else { const mid = (u0 + u1) / 2, half = Math.max(0, (u1 - u0) / 2 - hw); ridge = { ua: mid - half, ub: mid + half, vm: (v0 + v1) / 2 }; }
    }
    // [rooftops] the old town is tiled: a hipped ring of coppi round any footprint (and its courtyards), the middle a terrace at ridge height (src/buildings/roofs.js)
    let hipRing = null;
    if (!pitched && B.tileP && (B.eave || wallRoom > 0.6) && area >= 18 && area < 15000 && outerPts.length <= 90 && hh(outerPts[0][0] * 0.37 + 5.1, outerPts[0][1] * 0.61 + 2.3) < B.tileP) {
      const rr = [simplifyRing(outerPts)]; for (const h of holes || []) { const q = pairs(h); if (signedArea(q) > 0) q.reverse(); rr.push(simplifyRing(q)); }
      const pitch = 0.36 + 0.1 * hh(outerPts[0][1], outerPts[0][0]), dCap = B.eave ? 99 : wallRoom / pitch;   // a low wide block sets its slopes back less (a ring of coppi round a terrace), rather than sink its walls
      let f = fitRing(rr, Math.min(dCap, 6 + 2.5 * hh(outerPts[0][0], outerPts[0][1])));
      if (!f && !(holes || []).length) { rr[0] = outerPts; f = fitRing(rr, Math.min(dCap, 6)); }   // the straightened outline folded: try the walls as they are
      let dm = 0; if (f) for (const R of f.inner) for (const p of R) dm = Math.max(dm, p[2]);
      if (f && dm <= dCap + 0.05) { hipRing = { rings: rr, inner: f.inner, pitch }; rise = dm * pitch; pitched = true; }
    }
    if (pitched) stats.tiled++; else stats.flat++;
    // On slopes the uphill door used to get as little as 70 cm and
    // the next floor just 1 m. Keep the roof envelope (also used by the
    // coarse model and physics), borrowing from the parapet only when
    // the measured wall itself would be too short for an entrance.
    const hillside = hi - lo > .5 && !B.spec && !B.ov && !B.arch && !B.school && !S.church && !S.ind && !S.silo && !S.ruin;
    const parH = pitched ? 0 : hillside ? Math.min(S.parapet, roofY - hi - 2.4) : S.parapet;
    const yTop = roofY - (pitched ? (B.eave ? 0 : rise) : parH); // baked roof = ridge (lidar); survey heights (e) are eaves, the ridge stands on top
    const sp = B.spec || NOSPEC;
    const F = stack !== undefined ? { g0: 0.3, nUp: Math.max(1, Math.round((yTop - lo - 0.3) / S.fh)) } : calcFloors(S, yTop - lo, B.lv, sp);
    const villa = B.villa && stack === undefined && !nHole && area >= 42 && area <= 410 && yTop - lo < 12;
    let grade = hi;
    if (hillside && F.nUp && hi - lo > 1 && yTop > hi + 5.1) {
      // A long front can straddle a crest. Sample the centre on the
      // steep sites only, without lifting the measured roof.
      for (let i = 0, j = outerPts.length - 1; i < outerPts.length; j = i++) {
        const a = outerPts[i], b = outerPts[j];
        if ((a[0]-b[0])**2 + (a[1]-b[1])**2 > 16*16)
          grade = Math.max(grade, groundY((a[0]+b[0])*.5, (a[1]+b[1])*.5));
      }
    }
    // Divide the surveyed height between the entrance and upper floors.
    // Keep the original storey and bay counts so balcony and window arrays
    // still agree, including when the detail pass arrives much later.
    if (B.block && stack === undefined && !villa && !hillside && F.nUp > 0) {
      const ratio = S.nobile ? 1.28 : S.pwf ? 1.21 : 1.10;
      const target = (yTop - lo) * ratio / (F.nUp + ratio);
      if (target >= 3 && target <= 5.4)
        F.g0 += Math.max(-.5, Math.min(.5, target - F.g0));
    }
    if (villa || hillside) fitVillaFloors(F, yTop - lo, grade - lo);
    let defaultGround = lo + F.g0;
    if (defaultGround < hi + 1.6 && F.nUp > 0) defaultGround = Math.min(hi + 1.6, yTop - 1);
    const nUp = F.nUp, defaultPitch = nUp ? (yTop - defaultGround) / nUp : 0;
    const hasNob = (S.nobile || sp.nobH) && nUp > 0;
    const fh1 = hasNob ? Math.min(sp.nobH || defaultPitch, yTop - defaultGround) : defaultPitch, fhU = nUp > 1 && hasNob ? (yTop - defaultGround - fh1) / (nUp - 1) : defaultPitch;
    const defaultFloor = f => defaultGround + (f === 1 ? 0 : (hasNob ? fh1 + (f - 2) * fhU : (f - 1) * defaultPitch));
    // footprint edge lookup for per-wall specs (matches collinear edges of the building's own outline)
    const bpEdge = (ax, az, bx, bz) => {
      const P = B.bp; if (!P) return null;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length], dx = q[0] - p[0], dz = q[1] - p[1], l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
        const l = Math.sqrt(l2), t = (x, z) => ((x - p[0]) * dx + (z - p[1]) * dz) / l2, off = (x, z) => Math.abs((x - p[0]) * dz - (z - p[1]) * dx) / l;
        const tol = B.spec && B.spec.wtol || 0.45;   // wtol: the walls of a split building's parts stand inside its outline, a villa's front a few metres behind the portico
        if (off(ax, az) > tol || off(bx, bz) > tol) continue;
        const ta = t(ax, az), tb = t(bx, bz); if (ta < -0.03 || ta > 1.03 || tb < -0.03 || tb > 1.03) continue;
        return { i, ta, tb };
      }
      return null;
    };

    const rings = [{ pts: outerPts, hole: false }];
    for (const h of holes || []) { const pts = pairs(h); if (signedArea(pts) > 0) pts.reverse(); rings.push({ pts, hole: true }); }

    function edge(E) {
      const { ax, az, bx, bz, dx, dz, ux, uz, nx, nz, len, kind } = E;
      let col = B.col, stoneC = B.stone, slabC = B.slab, hs = null, nb = 0, bts = null; const L = LID;
      const bt = i => bts ? bts[i] : i / nb;   // where bay i starts along the wall, as a share of its length   // col, stoneC, slabC: the house being emitted (an old-town front is several houses, below)
      const kc = t => (t === 0 && E.reflexA) || (t === 1 && E.reflexB) ? 0.86 : 1;
      let uo = B.uo + (Math.abs(Math.floor(ax * 3 + az * 7)) % 37);   // every wall starts at another bay of the layer groups
      let grec = 0;   // pilotis: how far the ground-floor wall stands back from the facade line (set around the ground runs)
      const strip = (t0, t1, yb0, yb1, yt0, yt1, v0, v1, lay, k0, k1, u0, u1) => {
        if (!BASE) return;   // only the base pass writes wall strips
        const so = (stack !== undefined ? 0.03 : 0) - grec; // stacked volumes sit 3 cm proud of the base mass parapet below them
        const x0 = ax + dx * t0 + nx * so, z0 = az + dz * t0 + nz * so, x1 = ax + dx * t1 + nx * so, z1 = az + dz * t1 + nz * so;
        const c0 = kc(t0), c1 = kc(t1), j0 = 0.95 + 0.1 * hh(x0, z0), j1 = 0.95 + 0.1 * hh(x1, z1);
        if (B.footLight < 1 && stack === undefined) {
          // Occlusion falls off across the existing storey seams. Use
          // the same factor at shared heights to avoid a horizontal step.
          const loss = 1 - B.footLight;
          k0 *= 1 - loss * Math.max(0, 1 - (yb0-foot0)*.115);
          k1 *= 1 - loss * Math.max(0, 1 - (yt0-foot0)*.115);
        }
        gbuf.strip(x0, z0, x1, z1, yb0, yb1, yt0, yt1, u0 + uo, u1 + uo, v0, v1, k0 * c0 * j0, k0 * c1 * j1, k1 * c1 * j1, k1 * c0 * j0, nx, nz, lay, col);
      };
      if (E.fence && kind === 'street' && len > 8 && DET) {   // the estate plot's railing (see the set-back loop): one alpha quad per 6 m, plinth + hedge + iron bars in one layer
        const m = 1.2, n = Math.ceil((len - 2 * m) / 6), f = E.fence;
        for (let i = 0; i < n; i++) {
          const t0 = m + (len - 2 * m) * i / n, t1 = m + (len - 2 * m) * (i + 1) / n;
          const x0 = ax + ux * t0 + nx * f, z0 = az + uz * t0 + nz * f, x1 = ax + ux * t1 + nx * f, z1 = az + uz * t1 + nz * f, g0 = groundY(x0, z0) - 0.05, g1 = groundY(x1, z1) - 0.05, u1 = (t1 - t0) / 3.2, uu = t0 / 3.2;
          dc.r.strip(x0, z0, x1, z1, g0, g1, g0 + 1.6, g1 + 1.6, uu, uu + u1, 0, 1, 1, 1, 1, 1, nx, nz, LID.fence_h, white);
        }
      }
      const foot0 = E.ga - 0.3, foot1 = E.gb - 0.3;
      let W = sp, bm = null;
      if (B.spec && B.spec.walls) {
        bm = bpEdge(ax, az, bx, bz);
        if (bm) { const w = B.spec.walls[bm.i]; if (w) W = { ...sp, ...w }; }
      }
      if (W.mural) {
        // Solid backing even before the mural streams in.
        strip(0, 1, foot0, foot1, yTop, yTop, 0, 1, L.blank, .8, 1, 0, 1);
        return;
      }
      // A sloping block may have its high corner more than ten metres
      // above the street entrance. For a surveyed facade fit the floors
      // to this edge alone, preserving the common roof and street grade.
      const localFloors = W.streetFloors && stack === undefined && (kind === 'street' || kind === 'back');
      const yg = localFloors ? Math.max(foot0, foot1) + 3.4 : defaultGround;
      const nUp = localFloors ? W.streetFloors - 1 : F.nUp;
      const fh = localFloors ? (yTop - yg) / nUp : defaultPitch;
      const floorBase = localFloors ? f => yg + (f - 1) * fh : defaultFloor;
      if ((kind === 'party' && !S.silo || len < 2.6 && !S.silo) && S.church && yTop - Math.min(foot0, foot1) > 12) {   // a church wall nobody fronts: pilastered nave wall with the cornice and the clerestory window at the top (it is what shows over the roofs round it)
        const yc = yTop - 6.4, lo = Math.min(foot0, foot1);
        strip(0, 1, foot0, foot1, yc, yc, 0, (yc - lo) / 6.4, L.ch_mid, 0.72, 0.97, 0, len / 5);
        strip(0, 1, yc, yc, yTop, yTop, 0, 1, L.ch_top, 0.97, 0.93, 0, len / 5);
      } else if ((kind === 'party' || E.gable) && !S.silo || len < 2.6 && !S.silo) {   // (E.gable: the short end wall of a long estate slab is blank render, Mapillary)
        // [side walls] A party wall is drawn whole, from the foot to the roof, and shows wherever it stands above what is against it: over a lower neighbour, or over a lower lidar part of the
        // same building (a split building is a heap of parts, and every step between two of them was a party wall). It was blind from top to bottom, and on stone buildings bare ashlar: big tan
        // blocks with no window (Manny, 6 Dec 2026: "ugly placeholder buildings", Piazza Politeama, Teatro Massimo). Palermo side walls are rendered, and where they stand free they have windows:
        // so the blind part is render (the building's colour, never the blocks), and the storeys above the roof in front get windows: every bay on a step of the building itself, three in four
        // of the bays on a wall over a neighbour. ?sidewalls=off draws them the old way.
        const lo0 = Math.min(foot0, foot1), blind = SIDEW ? (S.church ? L.ch_mid : B.old ? L.old_wall : L.blank_v) : B.stoneWall ? (B.old ? L.ost_wall : S.church ? L.ch_mid : L.ch_low) : B.old ? L.old_wall : L.blank_v;
        const winL = L[B.upSide], nbS = SIDEW && kind === 'party' && E.nTop !== null && winL !== undefined && len >= 2.6 && nUp > 0 && !S.church && fh > 2.2 ? Math.max(1, Math.round(len / ((S.bay || 3.6) * (B.bayK || 1)))) : 0;
        let kS = -1;
        if (nbS) for (let k = 0; k < nUp; k++) if (yg + (k + 0.6) * fh >= E.nTop) { kS = k; break; }   // the first storey whose top 40% shows over the roof in front (its sill may hide behind that parapet)
        const panel = E.gable ? speronePanel(E, yTop - lo0) : -1;
        if (panel >= 0) {
          col = white;
          // Inset the shared edges two texels. The strip adds an integer bay offset.
          strip(0, 1, foot0, foot1, yTop, yTop, 2/256, 254/256, L.sperone, 0.72, 0.97, panel/2 + 2/256, panel/2 + 126/256);
        } else if (kS >= 0) {
          const yS = yg + kS * fh, nf = nUp - kS, bw = len / nbS;
          strip(0, 1, foot0, foot1, yS, yS, 0, (yS - lo0) / 4, blind, 0.72, 0.9, 0, len / 4);
          const on = []; for (let i = 0; i < nbS; i++) on.push(E.ownPart || hh(ax * 0.37 + i * 1.71 + 0.3, az * 0.53 + i * 0.91 + 0.7) < 0.75);
          if (!on.some(Boolean)) on[nbS >> 1] = true;
          for (let i = 0, j; i < nbS; i = j) {
            for (j = i; j < nbS && on[j] === on[i]; j++);
            if (on[i]) strip(i / nbS, j / nbS, yS, yS, yTop, yTop, 0, nf, winL, 0.9, 0.93, uo + i, uo + j);
            else strip(i / nbS, j / nbS, yS, yS, yTop, yTop, 0, (yTop - yS) / 4, blind, 0.9, 0.97, i * bw / 4, j * bw / 4);
          }
        } else strip(0, 1, foot0, foot1, yTop, yTop, 0, (yTop - lo0) / 4, blind, 0.72, 0.97, 0, len / 4);
      } else {
        nb = W.bays ? Math.max(1, W.bays | 0) : Math.max(1, Math.round(len / ((W.bay || S.bay) * (B.bayK || 1))));
        const parish = S.church && PARISH_FRONTS[B.raw.id];
        const portal = parish && Math.abs((ax+bx)*.5-parish[0]) < .16 && Math.abs((az+bz)*.5-parish[1]) < .16;
        if (portal && !(nb & 1)) nb += len / (nb+1) >= 3 ? 1 : -1;
        const bw = len / nb;
        // Old-town street fronts are cut into houses. One OSM outline is often a whole block front (Via Cavour: 73 m, one colour, one storey height, one window pitch), which read as one slab.
        // A house is 10 to 24 m of wall with its own plaster colour, bay width, storey count (when the storey height stays in range), cornice and balcony habit; the strips below are laid per house.
        hs = !parish && B.old && kind === 'street' ? oldHouses(E, B, S, len, nUp, yTop - yg, nb) : null;
        if (hs) { nb = hs.nb; bts = hs.bts; }
        // Restrict to the two photographed stretches, facing the street axis.
        const mz = (az + bz) * .5, offset = 15.7 + .51 * mz - (ax + bx) * .5;
        const maqueda = !B.spec && kind === 'street' && ((mz > 205 && mz < 345) || (mz < -255 && mz > -405))
          && Math.abs(ux - .51 * uz) < .16 && offset * nx > 2 && Math.abs(offset) < 11;
        const mx = (ax + bx) * .5;
        const cassaro = !B.spec && kind === 'street' && mx > 50 && mx < 195 &&
          Math.abs(mz + .513 * mx - 13.7) < 10 && Math.abs(uz + .513 * ux) < .16;
        if ((maqueda || cassaro) && hs) for (const h of hs.h) {
          const tone = Math.floor(hh(ax + h.i0, az) * LIME.length);
          if (!B.raw.col && !PHOTO_COL[B.raw.id]) h.col = h.col.clone().lerp(LIME[tone], .88);
          if (cassaro || h.bal === 'none') h.bal = 'nob';
        }
        const upT = W.up || B.up, nobT = W.nob || B.nob || 'n19_nob', gmode = W.ground;
        const cores = S.alt && !W.up && !W.bl && nUp > 0 && upT === 'zen_up' &&
          hh(ax * 0.77 + 3, az * 1.31) < S.altP ? coreCount(nb) : 0;
        // ground floor runs
        const runs = [];
        // A long workshop wall can share one continuous UV strip. Keep the
        // material picker independent so batching never changes its RNG stream.
        const addRun = (lay, brk, h) => {
          const q = runs[runs.length - 1];
          // A house boundary also changes the tint, even for identical tiles.
          if (q && q.lay === lay && !brk && (REPEATABLE.has(lay) || (S.ind && lay.startsWith('ind_')))) q.n++;
          else runs.push({ lay, n: 1, h });
        };
        if (S.church) {
          const door = parish ? portal : nb > 2 && kind === 'street' && r() < .9;
          for (let i=0; i<nb; i++) addRun(door && i===(nb>>1) ? 'ch_door' : 'ch_base');
        }
        else if (W.bl && W.bl.ground) for (let i = 0; i < nb; i++) addRun(W.bl.ground[(nb - 1 - i) % W.bl.ground.length]);   // a hand-drawn facade (src/buildings/hero-facades.js): the layer of every bay, in order
        else if (S.ruin && stack === undefined) {
          // The low Zisa shell faces a courtyard, outside the street classifier.
          for (let i = 0; i < nb; i++) addRun('ruin_wall');
        } else if (kind === 'street') {
          let prev = null, core = 0, next = coreBay(nb, cores, core);
          const roma = !B.spec && mz > -90 && mz < 173 && Math.abs(mx - 240 - .39*mz) < 13 &&
            Math.abs(ux - .39*uz) < .18;
          const trades = !gmode && !W.portal && !B.ov && !B.school && !B.spec && !W.bl && !S.church &&
            !S.ind && !B.classroom && stack === undefined && len >= 3 ? shopsOnWall(data, B.raw, ax, az, bx, bz) : null;
          const GL = GROUND_MODES[gmode] || B.gl || groundMix(S, B);
          for (let i = 0; i < nb; i++) {
            const hi = hs ? hs.of[i] : 0, brk = hs && hs.h[hi].i0 === i;
            let lay = prev && !brk && REPEATABLE.has(prev) && r() < 0.6 ? prev : pick(GL, r);
            if (lay === prev && !REPEATABLE.has(lay)) lay = pick(GL, r);
            if (W.portal && W.portal.bay === i && (W.portal.wall === undefined || (bm && W.portal.wall === bm.i))) lay = 'g_arch';
            if (B.ov && B.ov.ret) lay = i === (nb - 1 >> 1) ? B.ov.ret : 'ret_glass';   // a retail box: the entrance and its sign in the middle of the street wall, glazing either side
            // Keep the original random sequence, even when a lobby replaces a shop.
            prev = lay;
            if (i === next) {
              if (!gmode && !W.portal && !B.ov && stack === undefined) lay = 'g_lobby';
              next = coreBay(nb, cores, ++core);
            }
            // Do not feed the override back into the seeded choice of the next bay.
            if (!gmode && !W.portal && !B.ov && !B.school && !B.spec && stack === undefined) {
              if (roma && (lay === 'g_garage' || lay === 'g_shop_s' || lay === 'blank_g' || lay === 'g_win'))
                lay = ['pwg_1','g_shop_o','pwg_0','pwg_3'][Math.floor(hh(ax+i,az+91)*4)];
              if (cassaro && lay === 'g_shop_s') lay = 'og_shop';
              if (maqueda && mz > -295 && mz < -280 && nx > 0 && lay.startsWith('g_mk_')) lay = 'g_bar';
              if (maqueda && mz > 240 && mz < 250 && nx < 0 && lay === 'og_shop') lay = 'og_low';
            }
            if (trades && lay !== 'g_lobby' && !lay.startsWith('g_mk_') && !pubSign((bt(i)+bt(i+1))*.5,yg,bw*.48)) {
              const trade = trades.find(s => s.t >= bt(i) && s.t < bt(i+1));
              if (trade) lay = trade.lay;
            }
            addRun(lay, brk, hi);
          }
        } else if (B.ov && !B.school) for (let i = 0; i < nb; i++) addRun(B.ov.back);
        else if (S.ind && !B.spec && !W.bl && len > 8 && stack === undefined) {
          // Workshops front their service yards even when the road is set back.
          const loading = Math.floor(hh(ax+12,az)*nb);
          for (let i=0; i<nb; i++) {
            r(); // keep the same draws as the ordinary back wall
            addRun(i===loading && len>14 ? 'ind_roll' : 'ind_a');
          }
        }
        else for (let i = 0; i < nb; i++) { const q = r(); addRun(stack !== undefined ? 'blank_g' : q < 0.12 ? 'g_door2' : q < 0.25 ? 'g_win' : 'blank_g'); }
        const porch = villa && bw >= 2.65 && yg - Math.max(foot0, foot1) > 2.65 &&
          villaBays(runs, nb, kind === 'street', S === STYLES.lib, uo);
        // post-war street walls: the rhythm of balcony columns, and now and then pilotis (the ground floor stands back under the block, concrete columns in front)
        const PF = S.pwf && !B.classroom && kind === 'street' && !W.up && !W.ground && nUp > 0 && bw >= 2.9 ? S.pwf : null;
        let pcol = null, rec = 0;
        if (PF) {
          const pu = hh(ax * 0.31 + 5.7, az * 0.53 + 1.1), ps = PF.pat.reduce((a, b) => a + b, 0); let pat = 0, acc = PF.pat[0];
          while (pat < 4 && pu * ps >= acc) acc += PF.pat[++pat];
          if (B.bands && hh(ax * 0.57 + 3.3, az * 0.77 + 8.1) < B.bands) pat = 0;   // the condo belt: most street walls are one balcony band per floor
          const per = [1, 2, 3, 3, 1][pat], ph = Math.floor(hh(ax * 0.91 + 2.3, az * 1.7 + 0.9) * per);
          const front = nb >= 3 && stack === undefined && !W.balc && !W.bl && B.front;
          pcol = Array.from({ length: nb }, (_, i) => (i === 0 && E.reflexA) || (i === nb - 1 && E.reflexB) ? 0 : front ? galleryBay(front,i,nb) : pat === 0 ? 1 : pat === 1 ? ((i + ph) % 2 === 0 ? 1 : 0) : pat === 2 ? ((i + ph) % 3 !== 0 ? 1 : 0) : pat === 3 ? ((i + ph) % 3 === 0 ? 1 : 0) : hh(ax * 2.1 + i * 3.7, az * 1.3 + i) < 0.5 ? 1 : 0);
          if (!pcol.some(Boolean)) pcol[nb >> 1] = 1;
          if (len >= 9 && !E.reflexA && !E.reflexB && hh(ax * 0.47 + 9.1, az * 0.83 + 4.3) < PF.pilot) rec = 2.6 + 1.2 * hh(ax * 1.3 + 0.7, az * 0.6 + 3.1);
        }
        let i0 = 0;
        grec = rec;
        for (const run of runs) {
          const t0 = bt(i0), t1 = bt(i0 + run.n);
          if (hs && run.h !== undefined) col = hs.h[run.h].col;
          // Keep the original door and window runs, so the generator consumes
          // the same random stream and mapped entrances stay in place.
          const mapped = B.classroom && (run.lay === 'g_win' ? B.classroom.ground :
            run.lay === 'g_door2' ? 'un_arch_g' : null);
          // One atlas strip can span a whole block. Keep individual wine
          // shops and tailors, but let neighbouring bays host other trades.
          // Preserve authored fronts, recesses and the detail pass RNG.
          const row = !W.bl && run.n > 1 && (run.lay === 'pw_shop' || run.lay === 'g_shop_o');
          // The ordered PWG atlas group selects its trade by integer U.
          // Restrict the phase change to this bay, including its recessed sides.
          const phase = uo, fixedShop = run.lay.startsWith('pwg_');
          if (fixedShop) uo = Number(run.lay.slice(4)) - i0;
          const layer = row || fixedShop ? L.pwg : L[mapped || GMAP[run.lay] || run.lay];
          const bottom = t => foot0 + (foot1 - foot0) * t;
          if (BASE && hillside && !rec && kind === 'street' && yg - Math.min(bottom(t0), bottom(t1)) > 6.15) {
            // A downhill front may expose another storey or several.
            // Step back up one bay at a time instead of stretching a shop
            // over the whole retaining wall. These windows use the same
            // material and bay phase as the adjoining upper storeys.
            const step = Math.abs(bottom(t1) - bottom(t0)) > 2 ? 1 : run.n;
            for (let j = i0; j < i0 + run.n; j += step) {
              const a = bt(j), b = bt(j+step), left = bottom(a), right = bottom(b);
              const depth = yg - Math.max(left, right);
              const rows = Math.floor((depth - 3) / 2.65);
              const lintel = rows > 0 ? yg - rows * Math.min(3.3, (depth - 3) / rows) : yg;
              strip(a, b, left, right, lintel, lintel, 0, 1, layer, .64, .9, j, j+step);
              if (rows > 0) strip(a, b, lintel, lintel, yg, yg, 0, rows, L[B.upSide] ?? L.blank, .9, .97, j, j+step);
            }
          } else if (BASE && run === porch && Math.abs(foot1 - foot0) < .5 && len >= 8.5) {
            // A vestibule within the surveyed footprint. The raised threshold
            // meets the terrain, and the stone returns carry the floor above.
            const depth = .65 + .45 * hh(ax, az);
            const x = ax + dx*t0, z = az + dz*t0, X = ax + dx*t1, Z = az + dz*t1;
            const rx = -nx*depth, rz = -nz*depth, low = Math.max(bottom(t0), bottom(t1)) + .43; // the wall feet extend .30 m underground
            grec = depth;
            strip(t0,t1,low,low,yg,yg,0,1,layer,.68,.47,i0,i0+1);
            grec = 0;
            gbuf.strip(x,z,x+rx,z+rz,bottom(t0),bottom(t0),yg,yg,0,.3,0,1,.82,.52,.37,.76,ux,uz,L.blank,stoneC);
            gbuf.strip(X,Z,X+rx,Z+rz,bottom(t1),bottom(t1),yg,yg,0,.3,0,1,.82,.52,.37,.76,-ux,-uz,L.blank,stoneC);
            gbuf.q([x,yg,z,0,0,.66],[X,yg,Z,1,0,.66],[X+rx,yg,Z+rz,1,.3,.4],[x+rx,yg,z+rz,0,.3,.4],0,-1,0,L.blank,stoneC);
            gbuf.strip(x,z,X,Z,bottom(t0),bottom(t1),low,low,0,1,0,.13,.6,.6,.85,.85,nx,nz,L.blank,stoneC);
            gbuf.q([x,low,z,0,0,1],[X,low,Z,1,0,1],[X+rx,low,Z+rz,1,.3,.63],[x+rx,low,z+rz,0,.3,.63],0,1,0,L.terrace,stoneC);
          } else if (BASE && CASSARO && !rec && kind === 'street' && !W.bl && stack === undefined &&
              SHOP_REVEALS.has(run.lay) && bw > 2.5 && yg > Math.max(foot0,foot1)+2.4 &&
              !(i0 === 0 && E.reflexA) && !(i0+run.n === nb && E.reflexB)) {
            // Keep end piers at the original footprint. One inset per continuous shop,
            // preserving the atlas phase even where adjacent houses use unequal bays.
            const margin = Math.min(.095,.32*run.n/((t1-t0)*len));
            const gap = margin*(t1-t0)/run.n, a = t0+gap, b = t1-gap;
            const x = ax+dx*a, z = az+dz*a, X = ax+dx*b, Z = az+dz*b;
            const d = .38, rx = -nx*d, rz = -nz*d;
            strip(t0,a,bottom(t0),bottom(a),yg,yg,0,1,layer,.64,.9,i0,i0+margin);
            grec = d;
            strip(a,b,bottom(a),bottom(b),yg,yg,0,1,layer,.54,.72,i0+margin,i0+run.n-margin);
            grec = 0;
            strip(b,t1,bottom(b),bottom(t1),yg,yg,0,1,layer,.64,.9,i0+run.n-margin,i0+run.n);
            gbuf.strip(x,z,x+rx,z+rz,bottom(a),bottom(a),yg,yg,0,1,0,1,.72,.44,.54,.87,ux,uz,L.blank,col);
            gbuf.strip(X,Z,X+rx,Z+rz,bottom(b),bottom(b),yg,yg,0,1,0,1,.72,.44,.54,.87,-ux,-uz,L.blank,col);
            gbuf.q([x,yg,z,0,0,.61],[X,yg,Z,1,0,.61],[X+rx,yg,Z+rz,1,1,.38],[x+rx,yg,z+rz,0,1,.38],0,-1,0,L.blank,col);
            // Keep a door beside the display, just inside the shop reveal.
            if ((run.lay === 'og_shop' || run.lay === 'g_shop_o') && bw > 3) {
              const w = Math.min((b-a)*len*.61,2.6);
              const sx = x+rx*.96, sz = z+rz*.96;
              const display = L['vetrina_'+Math.floor(hh(x,z)*4)];
              gbuf.panel(sx,sz,sx+ux*w,sz+uz*w,Math.max(bottom(a),bottom(b))+.22,yg-.65,1,1,.84,1,nx,nz,display,white);
            }
            gbuf.q([x,bottom(a),z,0,0,.8],[X,bottom(b),Z,1,0,.8],[X+rx,bottom(b),Z+rz,1,1,.45],[x+rx,bottom(a),z+rz,0,1,.45],0,1,0,L.blank,col);
          } else {
            strip(t0,t1,bottom(t0),bottom(t1),Math.max(yg,foot0+1),Math.max(yg,foot1+1),0,1,layer,.64,.9,i0,i0+run.n);
          }
          uo = phase;
          i0 += run.n;
        }
        col = B.col; grec = 0;
        if (rec) {   // the arcade: the underside of the block, the two returns and a row of columns
          const cc = B.conc, rx = -nx * rec, rz = -nz * rec;
          if (BASE) gbuf.q([ax, yg, az, 0, 0, .45], [bx, yg, bz, len / 3, 0, .45], [bx + rx, yg, bz + rz, len / 3, rec / 3, .45], [ax + rx, yg, az + rz, 0, rec / 3, .45], 0, -1, 0, L.blank, cc);
          if (BASE) gbuf.strip(ax, az, ax + rx, az + rz, foot0, foot0, yg, yg, 0, 1, 0, 1, .8, .6, .6, .8, ux, uz, L.blank, cc);
          if (BASE) gbuf.strip(bx, bz, bx + rx, bz + rz, foot1, foot1, yg, yg, 0, 1, 0, 1, .8, .6, .6, .8, -ux, -uz, L.blank, cc);
          const nc = Math.max(2, Math.round(len / 6.2) + 1);
          for (let k = 0; k < nc; k++) {   // a column: front and two sides, 0.7 m wide and 0.6 m deep, from the pavement to the underside of the block
            const s0 = Math.min(len - 0.75, 0.05 + (len - 0.8) * k / (nc - 1)), s1 = s0 + 0.7, yb = foot0 + (foot1 - foot0) * (s0 + 0.35) / len, dpc = 0.6;
            const p0x = ax + ux * s0, p0z = az + uz * s0, p1x = ax + ux * s1, p1z = az + uz * s1;
            if (BASE) gbuf.panel(p0x, p0z, p1x, p1z, yb, yg, .6, 1, .78, .9, nx, nz, L.blank, cc);
            if (BASE) gbuf.panel(p0x, p0z, p0x - nx * dpc, p0z - nz * dpc, yb, yg, .5, 1, .7, .8, -ux, -uz, L.blank, cc);
            if (BASE) gbuf.panel(p1x, p1z, p1x - nx * dpc, p1z - nz * dpc, yb, yg, .5, 1, .7, .8, ux, uz, L.blank, cc);
          }
        }
        // upper floors
        if (nUp > 0) {
          if (hs) {   // an old-town front: every house lays its own storeys
            for (const h of hs.h) {
              col = h.col;
              const fhH = (yTop - yg) / h.nUp; let start = 1, y0 = yg;
              if (hasNob) { strip(bt(h.i0), bt(h.i1), yg, yg, yg + fhH, yg + fhH, 0, 1, L[nobT], 0.94, 0.98, h.i0, h.i1); start = 2; y0 = yg + fhH; }
              const nf = h.nUp - start + 1;
              if ((upT === 'old_up' || upT === 'ost_up') && nf >= 2) { const yt = y0 + (yTop - y0) * (nf - 1) / nf; strip(bt(h.i0), bt(h.i1), y0, y0, yt, yt, 0, nf - 1, L[upT], 0.97, 0.945, h.i0, h.i1); strip(bt(h.i0), bt(h.i1), yt, yt, yTop, yTop, 0, 1, upT === 'ost_up' ? L.ost_top : L.old_top, 0.945, 0.93, h.i0, h.i1); }   // the top floor has its own, smaller windows
              else if (nf >= 1) strip(bt(h.i0), bt(h.i1), y0, y0, yTop, yTop, 0, nf, L[upT], 0.97, 0.93, h.i0, h.i1);
            }
            col = B.col;
          } else if (S.church) {
            // the nave wall: plain pilastered storeys, the clerestory with its cornice on top; over the portal the first storey is the rose window (the portal is the ground run of ch_door)
            let dB = -1; for (let i = 0, a = 0; i < runs.length; a += runs[i++].n) if (runs[i].lay === 'ch_door') { dB = a; break; }
            const wall = (b0, b1, rose) => {
              const t0 = b0 / nb, t1 = b1 / nb, yc = yg + fh * (nUp - 1);
              if (rose && nUp >= 2) { strip(t0, t1, yg, yg, yg + fh, yg + fh, 0, 1, L.ch_rose, 0.95, 0.97, b0, b1); if (nUp >= 3) strip(t0, t1, yg + fh, yg + fh, yc, yc, 0, nUp - 2, L.ch_mid, 0.95, 0.97, b0, b1); }
              else if (nUp >= 2) strip(t0, t1, yg, yg, yc, yc, 0, nUp - 1, L.ch_mid, 0.95, 0.97, b0, b1);
              strip(t0, t1, yc, yc, yTop, yTop, 0, 1, L.ch_top, 0.97, 0.93, b0, b1);
            };
            if (dB < 0) wall(0, nb, false); else { if (dB > 0) wall(0, dB, false); wall(dB, dB + 1, true); if (dB + 1 < nb) wall(dB + 1, nb, false); }
          } else {
            let start = 1, y0 = yg;
            if (hasNob && W.bl && W.bl.nob) { for (let i = 0; i < nb; i++) strip(i / nb, (i + 1) / nb, yg, yg, yg + fh1, yg + fh1, 0, 1, L[W.bl.nob[(nb - 1 - i) % W.bl.nob.length]], 0.94, 0.98, 0, 1); start = 2; y0 = yg + fh1; }
            else if (hasNob && kind === 'street') { strip(0, 1, yg, yg, yg + fh1, yg + fh1, 0, 1, L[nobT], 0.94, 0.98, 0, nb); start = 2; y0 = yg + fh1; }
            const nf = nUp - start + 1;
            if (B.old && (upT === 'old_up' || upT === 'ost_up') && nf >= 2) { const yt = y0 + (yTop - y0) * (nf - 1) / nf; strip(0, 1, y0, y0, yt, yt, 0, nf - 1, L[upT], 0.97, 0.945, 0, nb); strip(0, 1, yt, yt, yTop, yTop, 0, 1, upT === 'ost_up' ? L.ost_top : L.old_top, 0.945, 0.93, 0, nb); }   // the top floor has its own, smaller windows
            else if (nf >= 1 && W.bl && W.bl.up) {   // a hand-drawn facade: a layer per bay, the top floor on its own when it has layers of its own
              const top = W.bl.top && nf >= 2, yt = top ? y0 + (yTop - y0) * (nf - 1) / nf : yTop, nfu = top ? nf - 1 : nf;
              for (let i = 0; i < nb; i++) {
                strip(i / nb, (i + 1) / nb, y0, y0, yt, yt, 0, nfu, L[W.bl.up[(nb - 1 - i) % W.bl.up.length]], 0.97, top ? 0.945 : 0.93, 0, 1);
                if (top) strip(i / nb, (i + 1) / nb, yt, yt, yTop, yTop, 0, 1, L[W.bl.top[(nb - 1 - i) % W.bl.top.length]], 0.945, 0.93, 0, 1);
              }
            }
            else if (nf >= 1 && cores) {
              // One strip per stair core and one per uninterrupted run of flats.
              let first = 0;
              for (let i = 0; i < cores; i++) {
                const j = coreBay(nb, cores, i);
                if (j > first) strip(first / nb, j / nb, y0, y0, yTop, yTop, 0, nf, L[upT], .97, .93, first, j);
                strip(j / nb, (j + 1) / nb, y0, y0, yTop, yTop, 0, nf, L[S.alt], .97, .93, j, j + 1);
                first = j + 1;
              }
              if (first < nb) strip(first / nb, 1, y0, y0, yTop, yTop, 0, nf, L[upT], .97, .93, first, nb);
            }
            else if (nf >= 1 && pcol) {   // one strip per run of bays with the same kind of window: balcony doors or plain windows
              for (let i = 0, j; i < nb; i = j) {
                for (j = i; j < nb && pcol[j] === pcol[i]; j++);
                // Deep galleries shade the render behind them. Leave the
                // stair stack in daylight. Same vertices and night mask.
                const light = B.front && pcol[i] ? .83 - .09 * B.pdp : 1;
                strip(i / nb, j / nb, y0, y0, yTop, yTop, 0, nf, L[pcol[i] ? (B.brick ? 'pwbd' : 'pwd') : (B.brick ? 'pwbw' : 'pww')], .97*light, .93*light, i, j);
              }
            }
            else if (nf >= 1) strip(0, 1, y0, y0, yTop, yTop, 0, nf, L[upT], 0.97, 0.93, 0, nb);
          }
        }
        // Relief shares the street detail buffer and its existing culling.
        if (DET && portal && stack === undefined && yTop > yg+.6) {
          const angle = Math.atan2(uz,ux), mid = len*.5;
          const trim = (t,w,d,lo,hi,c=stoneC,k=1) =>
            boxAt(dbuf,ax+ux*t+nx*d*.43,az+uz*t+nz*d*.43,w,d,angle,lo,hi,c,k);
          const sill = Math.max(foot0,foot1), jamb = Math.min(2.1,bw*.39);
          const crown = Math.min(yg-.28,sill+4.25);
          if (crown > sill+.9) {
            for (const sign of [-1,1]) {
              const at = mid + sign*jamb;
              trim(at,.26,.24,sill,crown);
              trim(at,.39,.32,sill,sill+.45,slabC,.83);
              trim(at,.38,.29,crown-.27,crown);
            }
            trim(mid,jamb*2+.55,.34,crown,crown+.21);
            trim(mid,jamb*2+.74,.41,crown+.21,crown+.29,slabC);
          }
          if (len>7) for (const at of [.36,len-.36]) {
            trim(at,.54,.18,sill,yTop-.36,stoneC,.92);
            trim(at,.71,.27,yTop-.36,yTop-.17);
          }
          trim(mid,len,.32,yTop-.17,yTop+.12);
          trim(mid,len+.16,.42,yTop+.12,yTop+.22,slabC);
          trim(mid,.46,.36,yTop+.22,yTop+.55);
          trim(mid,.12,.14,yTop+.55,yTop+1.91,slabC,.52);
          trim(mid,1,.14,yTop+1.36,yTop+1.49,slabC,.52);
        }
        // Projecting stone courses and jambs on the narrow pedestrian streets.
        // Keep these in the detail mesh. No extra objects or changes to the shared RNG.
        if (CASSARO && DET && hs && !rec && !W.bl && bw > 2.25 && nUp > 0) {
          const angle = Math.atan2(uz, ux);
          const trim = (s, w, depth, low, high, k) => {
            const offset = depth * .45;
            boxAt(dbuf, ax+ux*s+nx*offset, az+uz*s+nz*offset, w, depth, angle, low, high, stoneC, k);
          };
          trim(len/2, len, .19, yg-.21, yg-.07, .84);
          trim(len/2, len, .26, yg-.07, yg+.015, 1.03);
          for (let i=1; i<nb; i++) {
            const t = bt(i), y = foot0 + t*(foot1-foot0);
            if (yg-y < 2.1) continue;
            trim(len*t, .21, .11, y, yg-.21, .83);
            trim(len*t, .34, .19, y, y+.63, .64);
            trim(len*t, .30, .16, yg-.39, yg-.21, .96);
          }
        }
        // Via Utveggio: folded metal hoods over loading bays. One run per
        // frontage, with a fascia and dark underside in the existing detail mesh.
        if (DET && S.ind && !B.spec && !W.bl && !W.canopy && !B.ov && stack === undefined &&
            bw>3 && len>9 && yTop-Math.max(foot0,foot1)>5) {
          let start = 0;
          for (const run of runs) {
            const lo = start;
            start += run.n;
            if (run.lay !== 'ind_roll' && run.lay !== 'ind_b') continue;
            const a = bt(lo)+.28/len, b = bt(start)-.28/len;
            const x=ax+dx*a, z=az+dz*a, X=ax+dx*b, Z=az+dz*b;
            const h=yTop-(yTop-Math.max(foot0,foot1))*.23;
            const rx=nx*1.12, rz=nz*1.12;
            dbuf.slab(x,z,X,Z,X+rx,Z+rz,x+rx,z+rz,h,.46,-1,L.blank,stoneC);
            dbuf.slab(x,z,X,Z,X+rx,Z+rz,x+rx,z+rz,h+.16,.98,1,L.blank,stoneC);
            dbuf.panel(x+rx,z+rz,X+rx,Z+rz,h,h+.16,1,1,.75,1,nx,nz,L.blank,B.iron);
            break;
          }
        }
        // Near-cell additions only. Hash the house independently so turning
        // detail on never changes the ground-floor layout or the next house.
        if (DET && CASSARO && kind === 'street' && !rec && (!W.bl || W.cloth) && !S.church &&
            !W.canopy && stack === undefined && nUp > 0 && bw >= 2.45) {
          const seed = hh(ax * .78, az * .63);
          // Overhanging coping, with a deeply shaded return below the lip.
          if (len > 5 && (hs || S.pwf) && !E.reflexA && !E.reflexB) {
            const d = hs ? .42 : .56;
            const x = ax+nx*d, z = az+nz*d, X = ax+dx+nx*d, Z = az+dz+nz*d;
            dbuf.panel(x,z,X,Z,yTop-.3,yTop,1,.2,.7,1,nx,nz,L.blank,stoneC);
            dbuf.slab(ax,az,ax+dx,az+dz,X,Z,x,z,yTop-.3,.46,-1,L.blank,stoneC);
            dbuf.slab(ax,az,ax+dx,az+dz,X,Z,x,z,yTop,1,1,L.blank,stoneC);
          }
          // Hinged timber leaves on selected first and second floor bays.
          // The diagonal planes read edge-on down the long streets.
          if (hs) for (const h of hs.h) {
            const fh = (yTop-yg)/h.nUp;
            if (fh < 2.6 || h.bw < 2.75) continue;
            const paint = SHUTTERS[Math.floor(hh(ax+h.i0,az+4)*SHUTTERS.length)];
            for (let i=h.i0; i<h.i1; i++) {
              const u = hh(ax+3.17*i,az+17);
              if (u > .74) continue;
              const t = (bt(i)+bt(i+1))*.5;
              if (pubSign(t,yg,h.bw*.42)) continue;
              const y = yg + (u < .18 && h.nUp > 1 ? fh : 0);
              const low = y+.29*fh, high = y+.82*fh;
              for (const sign of [-1,1]) {
                const offset = sign*h.bw*.217;
                const x = ax+dx*t+ux*offset+nx*.045, z = az+dz*t+uz*offset+nz*.045;
                const v = .28+.25*hh(x,z), d = .62-v*.44;
                const X = x+ux*sign*v+nx*d, Z = z+uz*sign*v+nz*d;
                const inv = 1/Math.hypot(v,d), sx = (nx*v-ux*sign*d)*inv, sz = (nz*v-uz*sign*d)*inv;
                dbuf.panel(x,z,X,Z,low,high,1,1,.65,1,sx,sz,L.blank,paint);
                dbuf.panel(x,z,X,Z,low,high,1,1,.55,.8,-sx,-sz,L.blank,paint);
              }
            }
          }
          // Fabric shades with a contrasting lower hem and a dark underside.
          let bay = 0;
          for (const run of runs) {
            const start = bay; bay += run.n;
            // Authored bays read from the pavement, in reverse mesh order.
            const fabric = W.cloth?.[nb-1-start];
            if (W.cloth ? !fabric : !SHOP_REVEALS.has(run.lay) || hh(ax+start*.97,az+2) > .82) continue;
            const a = bt(start)+.21/len, b = bt(bay)-.21/len;
            const y = yg-.17;
            if (y-Math.max(foot0,foot1)<2.98 || pubSign((a+b)/2,y,(b-a)*len*.5)) continue;
            const x = ax+dx*a, z = az+dz*a, X = ax+dx*b, Z = az+dz*b;
            const d = 1.15+seed*.4, rx = nx*d, rz = nz*d;
            const cloth = fabric ? C(fabric) : maqueda && mz > 225 && mz < 241 && nx > 0 ? CENTRO_PLASTER[0] : SHADES[(Math.floor(seed*SHADES.length)+start)%SHADES.length];
            const sign = SHOP_SIGNS[run.lay];
            if (sign) {
              const px = x-ux*.12, pz = z-uz*.12;
              const ex = px+nx*.8, ez = pz+nz*.8;
              dbuf.panel(px,pz,ex,ez,y-.69,y+.11,1,1,.92,1,ux,uz,L[sign],white);
              dbuf.panel(ex,ez,px,pz,y-.69,y+.11,1,1,.92,1,-ux,-uz,L[sign],white);
            }
            const point = (t,v) => [x+(X-x)*t+rx*v,y-.48*v,z+(Z-z)*t+rz*v,t,v,.64+.36*v];
            const panels = fabric || B.town ? 1 : 6;
            for (let j=0; j<panels; j++) {
              const C = j%2 ? HEM : cloth;
              const A=point(j/panels,0), Bq=point((j+1)/panels,0), D=point(j/panels,1), F=point((j+1)/panels,1);
              dbuf.q(A,Bq,F,D,nx*.36,.93,nz*.36,L.canvas_stripe,C);
              dbuf.q(A,Bq,F,D,-nx*.36,-.93,-nz*.36,L.canvas_stripe,C);
              dbuf.panel(D[0],D[2],F[0],F[2],y-.71,y-.48,1,1,.78,1,nx,nz,L.canvas_stripe,C);
            }
            dbuf.panel(x+rx,z+rz,X+rx,Z+rz,y-.77,y-.71,1,1,.87,1,nx,nz,L.blank,HEM);
          }
        }
        // balconies on street fronts (per-spec pattern, otherwise palazzi styles get the default pattern)
        const bmode = B.old ? 'old' : B.school && !W.balc ? 'none' : W.balc || S.balc || (S.rail && S.nobile ? 'default' : 'none'), rail = W.rail || B.railAlt || S.rail || 'rail_a';
        // A piazza can be too far from the road centreline to count as a street.
        // Honour the explicitly modelled frontage there, without adding automatic balconies.
        const authoredFront = kind === 'back' && W.bl && W.bal;
        if (DET && (kind === 'street' || authoredFront) && (bmode !== 'none' || W.bal || W.canopy) && (hs || bw >= (W.balc ? 2.5 : 2.9)) && nUp > 0) {
          if (authoredFront || bmode === 'none') { /* the balconies and the canopy of a hand-drawn front (W.bal, W.canopy), below */ }
          else if (bmode === 'old') {   // old town: every house has its own balcony habit (oldHouses): iron balconies on every floor in a run per window or two, one on the piano nobile only, a few, or none
            if (hs) for (const h of hs.h) {
              const lo = h.i0 + (h.i0 === 0 && E.reflexA ? 1 : 0), hi = h.i1 - (h.i1 === nb && E.reflexB ? 1 : 0), fhH = (yTop - yg) / h.nUp, bwH = h.bw;
              if (h.bal === 'none' || hi <= lo || bwH < 2.5) continue;
              stoneC = h.stone; slabC = h.slab;
              for (let f = 1; f <= h.nUp; f++) {
                const u = hh(ax * 1.7 + f * 3.1 + h.k * 11.3, az * 0.9 + f * 5.3), nobF = f === 1 && hasNob, yF = yg + (f - 1) * fhH;
                if (h.bal === 'nob' ? f !== 1 : u > (h.bal === 'full' ? 0.93 : nobF ? 0.9 : 0.62)) continue;
                const rl = h.rail, dp = h.dp + 0.28 * (f === 1) + 0.12 * hh(ax + f * 0.37, az * 1.1);
                if (h.bal === 'nob' || (h.bal === 'full' && f === 1) || (nobF ? u < 0.45 : u < 0.19)) { const w2 = (hi - lo) * bwH / 2 - 0.3, t = (bt(lo) + bt(hi)) / 2; obalc(t, yF, w2, Math.max(1, Math.round(w2 / (nobF ? 1.1 : 1.6))), rl, dp); continue; }
                for (let i = lo, k = 0; i < hi; k++) {
                  const h2 = hh(ax * 3.1 + i * 1.3 + f * 7.7, az * 2.3 + k), n = 1 + (h2 < 0.35) + (h2 < 0.12), run = Math.min(n, hi - i);
                  if (h2 < (h.bal === 'full' ? 0.85 : 0.6)) { const w2 = run * bwH / 2 - 0.3; obalc((bt(i) + bt(i + run)) / 2, yF, w2, Math.max(1, Math.round(w2 / (nobF ? 1.1 : 1.8))), rl, dp); i += run + (h.bal === 'full' ? 0 : 1); } else i++;
                }
              }
              stoneC = B.stone; slabC = B.slab;
            }
          } else if (bmode === 'pw') {   // post-war: a deep balcony in front of every balcony door, in columns, a rail per column (now and then another one)
            if (pcol && (B.bands || B.front)) for (let i = 0, j; i < nb; i = j) {   // the condo belt: each run of balcony bays is one slab and one parapet per floor, not a balcony per bay
              for (j = i; j < nb && pcol[j] === pcol[i]; j++);
              if (!pcol[i]) continue;
              const w2 = (j - i) * bw / 2 - 0.15, t = (i + j) / 2 / nb, rl1 = hh(ax * 0.7 + i * 1.9, az * 1.1 + i) < 0.8 ? B.pr[0] : B.pr[1];
              for (let f = 1; f <= nUp; f++) {
                if (f === nUp && nUp >= 5 && hh(ax * 0.17 + i * 2.3, az * 0.41 + 7.7) < 0.35) continue;   // the top floor is often set back
                // Glazed end bays are enclosed up to the slab above, never across a roof setback.
                const finish = w2 >= 2.9 && f < nUp-1 ? hh(ax*1.73+i*3.7+f,az*.81+f*4.9) : 1;
                pwBalc(t, floorBase(f), w2, B.pdp, rl1, f === 1, true, true,
                  finish < .36 ? floorBase(f+1) + .08 : 0, finish >= .17);
              }
            }
            else if (pcol) for (let i = 0; i < nb; i++) {
              if (!pcol[i]) continue;
              const w2 = Math.min(bw * 0.5 - 0.15, PF.maxW ? PF.maxW / 2 : 1.75), t = (i + 0.5) / nb, rl1 = hh(ax * 0.7 + i * 1.9, az * 1.1 + i) < 0.72 ? B.pr[0] : B.pr[1];
              for (let f = 1; f <= nUp; f++) {
                if (f === nUp && nUp >= 5 && hh(ax * 0.17 + i * 2.3, az * 0.41 + 7.7) < 0.6) continue;   // [tri budget] the top floor is often a set-back attico or a plain terrace, and nobody counts its balconies from the street
                pwBalc(t, floorBase(f), w2, B.pdp, f > 1 && hh(ax * 0.3 + i * 5.1, az * 0.8 + f * 3.3) < 0.1 ? B.pr[2] : rl1, f === 1, !(i > 0 && pcol[i - 1]), !(i < nb - 1 && pcol[i + 1]));
              }
            }
            if (DET && CLUTTER && pcol) for (let i = 0; i < nb; i++) {   // a split unit hung under a plain window, now and then (src/buildings/clutter.js)
              if (pcol[i]) continue;
              for (let f = 1; f <= nUp; f++) {
                const t = (i + 0.5) / nb, cx = ax + dx * t, cz = az + dz * t, s = hh(cx * 0.77 + f * 1.9, cz * 1.3 - f * 0.7), o = (s < 0.06 ? -0.28 : 0.28) * bw;
                if (s < 0.12) CL.acUnit(dbuf, cx + ux * o, floorBase(f) + 0.3, cz + uz * o, { ux, uz, nx, nz }, true, true);
              }
            }
          } else if (bmode === 'cont') {
            for (let f = 1; f <= (W.contFloors || S.contFloors || 1) && f <= nUp; f++) balcony(0.5, floorBase(f), Math.max(0.8, len / 2 - 0.5), (W.balc ? true : f === 1), Math.max(2, Math.round((len - 1) / 2.6)), rail); // [tri budget] slab brackets every 2.6 m, and only on the floor a pedestrian can see
          } else {
            const upper = bmode === 'default' ? hh(ax * 1.3, az * 0.7) < S.balcUpper : bmode === 'every' || bmode === 'alt';
            for (let f = 1; f <= nUp; f++) {
              if (f > 1 && !upper) break;
              if (bmode === 'nobile' && f > 1) break;
              for (let i = 0; i < nb; i++) {
                if ((i === 0 && E.reflexA) || (i === nb - 1 && E.reflexB)) continue;
                if (f > 1 && (bmode === 'default' || bmode === 'alt') && i % 2) continue;
                if (bmode === 'alt' && f === 1 && i % 2) continue;
                balcony((i + 0.5) / nb, floorBase(f), Math.min(1.55, bw * 0.36), f === 1, 0, rail);
              }
            }
          }
          // A hand-drawn front (assets/facades/specs.js) asks for its depth as geometry. Bays are counted left to right as the viewer reads the wall, like the layers of `bl`.
          //   bal: [{ f: [first floor, last floor], k: [first bay, last bay + 1], run: one slab along the whole range, w: half width of one, rise: offset above floor (m), rail, dp }]   canopy: { k, dy (m above the first floor line, negative = below), dp }
          for (const q of nUp > 0 && W.bal || []) {
            const k0 = q.k ? q.k[0] : 0, k1 = q.k ? q.k[1] : nb, rl = q.rail || rail, dp = q.dp || 0.62;
            for (let f = q.f[0]; f <= Math.min(q.f[1], nUp); f++) {
              const base = floorBase(f) + (q.rise ?? 0);
              if (q.run) {
                const w2 = (k1 - k0) * bw / 2 - 0.25, t = (2 * nb - k0 - k1) / (2 * nb);
                if (localFloors && S.pwf) pwBalc(t, base, w2, dp, rl, f === 1, true, true);
                else obalc(t, base, w2, Math.max(1, Math.round(w2 / 1.1)), rl, dp);
              }
              else for (let k = k0; k < k1; k++) obalc((nb - k - 0.5) / nb, base, q.w ?? Math.min(1.55, bw * 0.4), 1, rl, dp);
            }
          }
          if (W.canopy) ocanopy((nb - W.canopy.k[1]) / nb, (nb - W.canopy.k[0]) / nb, yg + (W.canopy.dy ?? -1.2), W.canopy.dp || 2.2);
        }
        // a pub's hand-built front carries its sign 3 to 6 m up: no balcony of this wall may hang in front of it (Krust and Punkfunk had a railing across theirs)
        function pubSign(t, yFloor, w2) { if (yFloor - yg >= 7) return false; const cx = ax + dx * t, cz = az + dz * t; for (const d of PUB_DOORS) { const al = (d[0] - cx) * ux + (d[1] - cz) * uz, off = Math.abs((d[0] - cx) * nx + (d[1] - cz) * nz); if (Math.abs(al) < w2 + 4.5 && off < 6) return true; } return false; }
        function ocanopy(t0, t1, yB, dp) {   // a glazed entrance canopy: the glass sloping down from the wall to an iron fascia, an iron soffit and two end faces; 10 triangles
          const px0 = ax + dx * t0, pz0 = az + dz * t0, px1 = ax + dx * t1, pz1 = az + dz * t1, qx0 = px0 + nx * dp, qz0 = pz0 + nz * dp, qx1 = px1 + nx * dp, qz1 = pz1 + nz * dp;
          const yw = yB + 0.55, fa = 0.3, sl = Math.hypot(dp, yw - yB), sx = nx * (yw - yB) / sl, sy = dp / sl, sz = nz * (yw - yB) / sl, LB = LID.blank, ir = B.iron;
          dbuf.q([px0, yw, pz0, 0, 0, 1], [px1, yw, pz1, 1, 0, 1], [qx1, yB, qz1, 1, .3, 1], [qx0, yB, qz0, 0, .3, 1], sx, sy, sz, LB, CANOPY_GLASS);
          dbuf.panel(qx0, qz0, qx1, qz1, yB - fa, yB, 1, .1, .8, .9, nx, nz, LB, ir);
          dbuf.q([px0, yw - fa, pz0, 0, 0, .45], [px1, yw - fa, pz1, 1, 0, .45], [qx1, yB - fa, qz1, 1, .3, .45], [qx0, yB - fa, qz0, 0, .3, .45], 0, -1, 0, LB, ir);
          dbuf.t([px0, yw, pz0, 0, 0, .7], [qx0, yB, qz0, .3, 0, .8], [px0, yw - fa, pz0, 0, .1, .6], -ux, 0, -uz, LB, ir); dbuf.t([qx0, yB - fa, qz0, 0, 0, .7], [qx0, yB, qz0, .3, .1, .8], [px0, yw - fa, pz0, 0, .1, .6], -ux, 0, -uz, LB, ir);
          dbuf.t([px1, yw, pz1, 0, 0, .7], [qx1, yB, qz1, .3, 0, .8], [px1, yw - fa, pz1, 0, .1, .6], ux, 0, uz, LB, ir); dbuf.t([qx1, yB - fa, qz1, 0, 0, .7], [qx1, yB, qz1, .3, .1, .8], [px1, yw - fa, pz1, 0, .1, .6], ux, 0, uz, LB, ir);
        }
        function obalc(t, yFloor, w2, nBr, rl0, dp) {   // one old-town balcony: a slab (front, soffit, floor, two ends), stone brackets under it, the iron rail on top
          if (pubSign(t, yFloor, w2)) return;
          if (w2 < 0.6) return;
          const cx = ax + dx * t, cz = az + dz * t, th = 0.2, yb = yFloor + 0.05, yt = yb + th, px0 = cx - ux * w2, pz0 = cz - uz * w2, px1 = cx + ux * w2, pz1 = cz + uz * w2;
          const qx0 = px0 + nx * dp, qz0 = pz0 + nz * dp, qx1 = px1 + nx * dp, qz1 = pz1 + nz * dp, sl = slabC, LB = L.blank;
          dbuf.panel(qx0, qz0, qx1, qz1, yb, yt, 1, .1, .85, .95, nx, nz, LB, sl);
          dbuf.slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, yb, .5, -1, LB, sl);
          dbuf.slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, yt, 1, 1, LB, sl);   // the floor: without it a balcony seen from above was a rail over nothing (Albergheria, the owner, 8 Dec 2026)
          dbuf.panel(px0, pz0, qx0, qz0, yb, yt, .3, .1, .8, .9, -ux, -uz, LB, sl);
          dbuf.panel(px1, pz1, qx1, qz1, yb, yt, .3, .1, .8, .9, ux, uz, LB, sl);
          for (let k = 0; k <= nBr; k++) {   // a bracket is a triangle of stone against the wall, seen from both sides
            const o = -w2 + 0.3 + (2 * w2 - 0.6) * k / nBr, bx0 = cx + ux * o, bz0 = cz + uz * o;
            const A = [bx0, yb, bz0, 0, 0, .5], Bq = [bx0 + nx * dp * .9, yb, bz0 + nz * dp * .9, .3, 0, .6], Cq = [bx0, yb - .55, bz0, 0, .3, .45];
            dbuf.t(A, Bq, Cq, ux, 0, uz, LB, sl); dbuf.t(A, Bq, Cq, -ux, 0, -uz, LB, sl);
          }
          const rl = L[rl0], rb = yt, rt = yt + 1.0, ins = 0.05, rx0 = qx0 - nx * ins, rz0 = qz0 - nz * ins, rx1 = qx1 - nx * ins, rz1 = qz1 - nz * ins, wu = w2 * 2 / 1.6, du = dp / 1.6;
          dc.r.panel(rx0, rz0, rx1, rz1, rb, rt, wu, 1, 1, 1, nx, nz, rl, white);
          dc.r.panel(px0 + ux * ins, pz0 + uz * ins, rx0 + ux * ins, rz0 + uz * ins, rb, rt, du, 1, 1, 1, -ux, -uz, rl, white);
          dc.r.panel(px1 - ux * ins, pz1 - uz * ins, rx1 - ux * ins, rz1 - uz * ins, rb, rt, du, 1, 1, 1, ux, uz, rl, white);
          // A trough hangs from the outer rail. Two overlapping foliage
          // planes and the lit terracotta lip stay in the facade batch.
          if (!W.bare && CASSARO && yFloor < yg + 7 && w2 > .9 && hh(cx+rt,cz) < .38) {
            const x = cx+nx*(dp+.08), z = cz+nz*(dp+.08);
            const w = Math.min(1.6,w2*1.35);
            const band = (start,end,low,high,off,c) => {
              const a = x+off*nx, b = z+off*nz;
              dbuf.panel(a+ux*start,b+uz*start,a+ux*end,b+uz*end,low,high,1,1,.57,1,nx,nz,L.blank,c);
            };
            boxAt(dbuf,x,z,w,.29,Math.atan2(uz,ux),rt-.31,rt-.04,POT,.87);
            band(-w*.52,w*.52,rt-.12,rt-.04,.16,POT);
            for (let k=-1;k<=1;k++) {
              const c = w*.32*k, h = .17+.2*hh(x+k,z);
              band(c-w*.19,c+w*.19,rt-.06,rt+h,.04+.04*k,LEAF);
              band(c-.11,c+.09,rt+h-.10,rt+h+.03,.14,FLOWER);
            }
          }
          if (!W.bare) clut(HABIT.old, cx, cz, yt, rt, w2, dp, true, true, yFloor);
          stats.balconies++;
        }
        function pwBalc(t, yFloor, w2, dp, rl0, top, sl0, sr0, ceiling = 0, shade = false) {   // a deep post-war balcony: slab front, soffit and the floor (it was the first floor's only, but a camera above sees them all: the owner, 8 Dec 2026); rail on the front and on the sides that are not against a neighbouring balcony, 6 to 16 triangles
          if (pubSign(t, yFloor, w2)) return;
          if (w2 < 0.8) return;
          const cx = ax + dx * t, cz = az + dz * t, th = 0.17, yb = yFloor + 0.08, yt = yb + th, px0 = cx - ux * w2, pz0 = cz - uz * w2, px1 = cx + ux * w2, pz1 = cz + uz * w2;
          const qx0 = px0 + nx * dp, qz0 = pz0 + nz * dp, qx1 = px1 + nx * dp, qz1 = pz1 + nz * dp, sl = B.slab, LB = L.blank;
          // A continuous kerb wraps down over the soffit, closing the
          // formerly open ends with the existing rail quads. Open ironwork
          // keeps a separate stone fascia and street-level end faces.
          const wraps = PLINTH_RAILS.has(rl0);
          if (!wraps) {
            dbuf.panel(qx0, qz0, qx1, qz1, yb, yt, 1, .1, .85, .95, nx, nz, LB, sl);
            if (top && sl0) dbuf.panel(px0, pz0, qx0, qz0, yb, yt, .3, .1, .8, .9, -ux, -uz, LB, sl);
            if (top && sr0) dbuf.panel(px1, pz1, qx1, qz1, yb, yt, .3, .1, .8, .9, ux, uz, LB, sl);
          }
          dbuf.slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, yb, .5, -1, LB, sl);
          dbuf.slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, yt, 1, 1, LB, sl);
          const rl = L[rl0], rc = rl0 === 'rail_s' ? sl : white, rb = wraps ? yb : yt, rt = yt + 1.0, ins = wraps ? 0 : 0.05, rx0 = qx0 - nx * ins, rz0 = qz0 - nz * ins, rx1 = qx1 - nx * ins, rz1 = qz1 - nz * ins, wu = w2 * 2 / 1.6, du = dp / 1.6;
          dc.r.panel(rx0, rz0, rx1, rz1, rb, rt, wu, 1, 1, 1, nx, nz, rl, rc);
          if (sl0) dc.r.panel(px0 + ux * ins, pz0 + uz * ins, rx0 + ux * ins, rz0 + uz * ins, rb, rt, du, 1, 1, 1, -ux, -uz, rl, rc);
          if (sr0) dc.r.panel(px1 - ux * ins, pz1 - uz * ins, rx1 - ux * ins, rz1 - uz * ins, rb, rt, du, 1, 1, 1, ux, uz, rl, rc);
          if (shade && ceiling > rt + .9) {
            // A partially lowered roller blind, fixed under the slab above.
            const span = Math.min(3.4,w2), side = hh(cx,cz+yt)<.5 ? -1 : 1;
            const u = side*(w2-.2-span/2), x = cx+nx*(dp-.08)+ux*u, z = cz+nz*(dp-.08)+uz*u;
            dbuf.panel(x-ux*span/2,z-uz*span/2,x+ux*span/2,z+uz*span/2,
              rt+.14+.74*hh(cx+yt,cz),ceiling,1,1,.9,1,nx,nz,L.canvas_stripe,CONDO[Math.floor(hh(cx,cz)*CONDO.length)]);
          } else if (ceiling > rt + .9) {
            // Reuse the aluminium loggia atlas. Two opaque faces, set back
            // behind the rail, close just one end of the balcony.
            const side = hh(cx+yb,cz-.5*yb)<.5 ? -1 : 1;
            const end = side*(w2-.09), inside = end-side*Math.min(3.25,w2*.93);
            const l = Math.min(end,inside), r = Math.max(end,inside);
            const x = cx+nx*(dp-.12), z = cz+nz*(dp-.12);
            dbuf.panel(x+ux*l,z+uz*l,x+ux*r,z+uz*r,yt,ceiling,1,1,.88,1.08,nx,nz,L.pwd_3,white);
            dbuf.panel(cx+ux*end,cz+uz*end,x+ux*end,z+uz*end,yt,ceiling,1,1,.74,.9,side*ux,side*uz,L.pwd_3,white);
          } else clut(HABIT.pw, cx, cz, yt, rt, w2, dp, sl0, sr0, yFloor);
          stats.balconies++;
        }
        function balcony(t, yFloor, w2, brackets, nBr, rl0) {
          if (pubSign(t, yFloor, w2)) return;
          const cx = ax + dx * t, cz = az + dz * t, dp = 0.78, th = 0.16, yb = yFloor + 0.09, yt = yb + th;
          const px0 = cx - ux * w2, pz0 = cz - uz * w2, px1 = cx + ux * w2, pz1 = cz + uz * w2;
          const qx0 = px0 + nx * dp, qz0 = pz0 + nz * dp, qx1 = px1 + nx * dp, qz1 = pz1 + nz * dp, sl = B.slab, LB = L.blank;
          dbuf.slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, yt, 1, 1, LB, sl);
          dbuf.slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, yb, .5, -1, LB, sl);
          dbuf.panel(qx0, qz0, qx1, qz1, yb, yt, 1, .1, .85, .95, nx, nz, LB, sl);
          if (w2 < 2.5) { // end caps of a long continuous slab are almost always hidden by the neighbouring wall or too small to read
            dbuf.panel(px0, pz0, qx0, qz0, yb, yt, .3, .1, .8, .9, -ux, -uz, LB, sl);
            dbuf.panel(px1, pz1, qx1, qz1, yb, yt, .3, .1, .8, .9, ux, uz, LB, sl);
          }
          if (brackets) {
            const offs = nBr ? Array.from({ length: nBr + 1 }, (_, k) => -w2 + 0.3 + (2 * w2 - 0.6) * k / nBr) : [-w2 + 0.25, w2 - 0.25];
            for (const o of offs) {
              const bx0 = cx + ux * o, bz0 = cz + uz * o, bx1 = bx0 + nx * dp, bz1 = bz0 + nz * dp;
              for (const sgn of [1, -1]) dbuf.t([bx0, yb - 0.42, bz0, 0, 0, .4], [bx1, yb, bz1, .1, .1, .5], [bx0, yb, bz0, 0, .1, .5], ux * sgn, 0, uz * sgn, L.blank, B.iron);   // [tri budget] one triangle, not a quad with a degenerate half
            }
          }
          const rl = L[rl0], rb = yt, rt = yt + 1.0, ins = 0.05, rx0 = qx0 - nx * ins, rz0 = qz0 - nz * ins, rx1 = qx1 - nx * ins, rz1 = qz1 - nz * ins, wu = w2 * 2 / 1.6, du = dp / 1.6;
          dc.r.panel(rx0, rz0, rx1, rz1, rb, rt, wu, 1, 1, 1, nx, nz, rl, white);
          dc.r.panel(px0 + ux * ins, pz0 + uz * ins, rx0 + ux * ins, rz0 + uz * ins, rb, rt, du, 1, 1, 1, -ux, -uz, rl, white);
          dc.r.panel(px1 - ux * ins, pz1 - uz * ins, rx1 - ux * ins, rz1 - uz * ins, rb, rt, du, 1, 1, 1, ux, uz, rl, white);
          clut(HABIT.pal, cx, cz, yt, rt, w2, dp, true, true, yFloor);
          stats.balconies++;
        }
        // the clutter of one balcony (src/buildings/clutter.js), decided by its own hash: an AC unit on the slab or on the wall beside it, pots in a corner, washing over the rail,
        // a dish on the wall next to it. freeL / freeR: no balcony right beside it on that side. A long continuous balcony is taken in flats of about 2.6 m.
        function clut(hb, cx, cz, yt, rt, w2, dp, freeL, freeR, yFloor) {
          if (!CLUTTER) return;
          if (w2 > 2.2) { const n = Math.round(w2 / 1.3), sw = w2 / n; for (let k = 0; k < n; k++) { const o = -w2 + sw * (2 * k + 1); clut(hb, cx + ux * o, cz + uz * o, yt, rt, sw, dp, false, false, yFloor); } return; }
          const F = { ux, uz, nx, nz }, s = hh(cx * 1.31 + yFloor * 0.71, cz * 0.87 - yFloor * 1.13), s2 = hh(cz * 2.1 + yFloor, cx * 0.6 + 3.3), s3 = hh(cx * 0.37 - yFloor * 2.2, cz * 1.9 + 1.1), s4 = hh(cx + cz * 0.5 + yFloor * 3.7, cz - 7.1);
          const side = s2 < 0.5 ? -1 : 1, free = sd => sd < 0 ? freeL : freeR, onWall = (x, z, m) => { const t = (x - ax) * ux + (z - az) * uz; return t > m && t < len - m; };   // never past the end of this wall (onto a party wall or into the air)
          if (s < hb.ac && w2 > 0.75) { const o = side * (w2 - 0.5); CL.acUnit(dbuf, cx + ux * o, yt, cz + uz * o, F, s2 < 0.3 || s2 > 0.8, false); }
          else if (s < hb.ac + hb.acWall) { const sd = free(side) ? side : -side; if (free(sd)) { const o = sd * (w2 + 0.55); if (onWall(cx + ux * o, cz + uz * o, 0.45)) CL.acUnit(dbuf, cx + ux * o, yt + 0.8, cz + uz * o, F, true, true); } }
          if (B.school) return;   // a school's balconies: an AC unit at most
          if (s3 < hb.pots && dp > 0.5 && w2 > 0.6) {
            const n = 1 + (s3 < hb.pots * 0.6) + (s3 < hb.pots * 0.25), o = -side * (w2 - 0.22);
            CL.pots(dbuf, dc.r, cx + ux * o + nx * (dp - 0.4), yt, cz + uz * o + nz * (dp - 0.4), { ux: ux * side, uz: uz * side, nx, nz }, Math.min(n, Math.floor(w2 * 1.6)));
          }
          if (s4 < hb.wash) { const e = w2 - 0.12, ox = nx * (dp + 0.06), oz = nz * (dp + 0.06); CL.washing(dc.r, cx - ux * e + ox, cz - uz * e + oz, cx + ux * e + ox, cz + uz * e + oz, rt + 0.04, F, 0.8 + 0.25 * s2); }
          else if (s4 > 1 - hb.dish) { const sd = free(-side) ? -side : side; if (free(sd)) { const o = sd * (w2 + 0.4); if (onWall(cx + ux * o, cz + uz * o, 0.5)) CL.dish(dbuf, cx + ux * o, rt + 0.3, cz + uz * o, F); } }
        }
      }
      // cables (src/buildings/clutter.js): a bundle along the street front under the first floor, and now and then one slung across the street to the building opposite.
      // A pair of fronts is crossed once: only from the wall whose normal points to +x (or +z), out to the first building along the normal, 5 to 56 m away.
      if (DET && CLUTTER && kind === 'street' && len >= 5 && nUp > 0 && !S.church) {
        const F = { ux, uz, nx, nz }, yR = yg - 0.25 + 0.1 * hh(ax, az);
        if (hh(ax * 0.31, az * 0.27) < 0.55) {
          CL.wallRun(dc.r, ax, az, F, 0.4, len - 0.4, yR);
          const yU = Math.min(yTop - 0.5, yR + 3 + 6 * hh(az, ax * 1.3));   // a cable or two up the front from the bundle to an upper floor
          if (yU > yR + 2) { const t = 0.6 + (len - 1.2) * hh(ax * 2.3, az * 1.7); CL.wallDrop(dc.r, ax + ux * t, az + uz * t, F, yR - 0.05, yU); if (hh(ax, az * 4.1) < 0.4) CL.wallDrop(dc.r, ax + ux * (t + 0.12), az + uz * (t + 0.12), F, yR - 0.05, yU - 2.4); }
        }
        if (nx + 0.3 * nz > 0) for (let t = 6 + 8 * hh(az, ax); t < len - 2; t += 14 + 10 * hh(ax + t, az - t)) {
          const px = ax + ux * t, pz = az + uz * t;
          if (hh(px * 0.7, pz * 0.9) > 0.5) continue;
          let far = 0;
          for (let d = 5; d <= 56; d += d < 32 ? 1 : 2) { if (inBuilding(px + nx * d, pz + nz * d, B.self)) { far = d; break; } }
          if (!far || (far > 32 && hh(px * 1.9, pz * 0.3) > 0.6)) continue;   // the wide avenues (Notarbartolo, Lazio) are crossed less often
          const y0 = Math.min(yTop - 1, yg + 2.5 + 3.5 * hh(px, pz)), y1 = y0 - 0.6 + 1.2 * hh(pz, px), skew = (hh(px + 3, pz) - 0.5) * 4;
          if (y0 < yg + 1.5) continue;
          CL.cable(dc.r, px + nx * 0.05, y0, pz + nz * 0.05, px + nx * (far - 0.05) + ux * skew, y1, pz + nz * (far - 0.05) + uz * skew, 0.25 + far * 0.03, Math.max(4, Math.round(far / 3)), 0.045 + far * 0.0008);   // the long spans are the heavy cables (and stay visible)
          if (hh(px, pz + 9) < 0.4) CL.cable(dc.r, px + nx * 0.05 + ux * 0.4, y0 - 0.3, pz + nz * 0.05 + uz * 0.4, px + nx * (far - 0.05) + ux * (skew + 1.5), y1 + 0.4, pz + nz * (far - 0.05) + uz * (skew + 1.5), 0.4 + far * 0.03, Math.max(4, Math.round(far / 3)));
        }
      }
      // projecting cornice at the roof line (an old-town front: one piece per house, each as deep as its own house)
      if (kind !== 'party' && len >= 2.5 && (B.corn ?? S.corn) > 0) {
        for (const h of hs ? hs.h : [null]) {
          const d = h ? B.corn * h.cornK : B.corn ?? S.corn, ext = len > 4 * d ? d : 0, sA = E.reflexA && (!h || h.i0 === 0) ? 0 : h && h.i0 > 0 ? 0 : ext, sB = E.reflexB && (!h || h.i1 === nb) ? 0 : h && h.i1 < nb ? 0 : ext;
          const l0 = h ? bt(h.i0) * len : 0, l1 = h ? bt(h.i1) * len : len;
          const x0 = ax + ux * l0 - ux * sA, z0 = az + uz * l0 - uz * sA, x1 = ax + ux * l1 + ux * sB, z1 = az + uz * l1 + uz * sB, yb = yTop - 0.42, yt = yTop + 0.02, ox0 = x0 + nx * d, oz0 = z0 + nz * d, ox1 = x1 + nx * d, oz1 = z1 + nz * d, ll = (l1 - l0) / 1.2, st = h ? h.stone : B.stone;
          if (BASE) gbuf.panel(ox0, oz0, ox1, oz1, yb, yt, ll, 1, .95, 1, nx, nz, L.cornice, st);   // (the cornice's front stays in the base; its underside, its top and the underside of the second moulding are under a pixel from 150 m, so they ride with the detail pass)
          if (DET) dbuf.slab(x0, z0, x1, z1, ox1, oz1, ox0, oz0, yb, .55, -1, L.blank, st);
          if (DET) dbuf.slab(x0, z0, x1, z1, ox1, oz1, ox0, oz0, yt, 1, 1, L.blank, st);
          if (ROOFS && d >= 0.25 && (B.old || S.nobile)) {   // [rooftops] a crowning cornice is stepped: a second, shallower moulding (the architrave band) under the main one
            const d2 = d * 0.45, yb2 = yb - 0.34, px0 = x0 + nx * d2, pz0 = z0 + nz * d2, px1 = x1 + nx * d2, pz1 = z1 + nz * d2;
            if (BASE) gbuf.panel(px0, pz0, px1, pz1, yb2, yb, ll, .7, .9, .97, nx, nz, L.cornice, st);
            if (DET) dbuf.slab(x0, z0, x1, z1, px1, pz1, px0, pz0, yb2, .5, -1, L.blank, st);
          }
        }
      }
      // parapet around the terrace
      if (!pitched && parH > 0 && kind !== 'party' && len >= 1.5) {
        const t = 0.25, ext = len > 1 ? t : 0, sA = E.reflexA ? 0 : ext, sB = E.reflexB ? 0 : ext;
        if (hs) { for (const h of hs.h) { col = h.col; strip(bt(h.i0), bt(h.i1), yTop, yTop, yTop + parH, yTop + parH, 0, parH / 4, L.blank, 0.9, 1, bt(h.i0) * len / 4, bt(h.i1) * len / 4); } col = B.col; }
        // Crop out the transparent handrail at the top of the parapet tile.
        else if (B.seaside) strip(0, 1, yTop, yTop, yTop + parH, yTop + parH, .04, .88, L.rail_s, .9, 1, 0, len / 2);
        else strip(0, 1, yTop, yTop, yTop + parH, yTop + parH, 0, parH / 4, L.blank, 0.9, 1, 0, len / 4);
        const x0 = ax - ux * sA, z0 = az - uz * sA, x1 = bx + ux * sB, z1 = bz + uz * sB, ix0 = x0 - nx * t, iz0 = z0 - nz * t, ix1 = x1 - nx * t, iz1 = z1 - nz * t;
        if (BASE) gbuf.panel(ix0, iz0, ix1, iz1, yTop, yTop + parH, len / 4, parH / 4, .85, 1, -nx, -nz, L.blank, col);
        if (BASE) gbuf.q([x0, yTop + parH, z0, 0, 0, 1], [x1, yTop + parH, z1, 1, 0, 1], [ix1, yTop + parH, iz1, 1, .2, 1], [ix0, yTop + parH, iz0, 0, .2, 1], 0, 1, 0, L.blank, B.stone);
        if (DET && B.roofRail && kind !== 'court') {   // [rooftops] a railing on the parapet: the post-war terraces are used (washing, chairs), so the low parapet carries a rail
          const rl0 = B.roofRail, rl = L[rl0], rc = rl0 === 'rail_s' ? B.slab : white, rb = yTop + parH, rt = rb + 0.75, xm0 = x0 - nx * t / 2, zm0 = z0 - nz * t / 2, xm1 = x1 - nx * t / 2, zm1 = z1 - nz * t / 2, wu = len / 1.6;
          dc.r.panel(xm0, zm0, xm1, zm1, rb, rt, wu, 1, 1, 1, nx, nz, rl, rc);   // include the top rail on a shorter terrace panel
        }
      }
    }

    // a wall is a party wall when another building stands against it; for a split building that includes its other parts, but not its own footprint line (the parts stand inside it)
    const touches = (x, z) => inBuilding(x, z, B.self) || (B.parts2 && B.parts2.some(q => q.flat !== flat && inPoly(q.pts, x, z)));
    // [side walls] the roof of what stands against a party wall: another part of this building (a split building's lidar parts) or the neighbour. Above it the wall shows, and gets windows (edge, below)
    const topOf = (x, z) => {
      if (B.parts2) for (const q of B.parts2) if (q.flat !== flat && inPoly(q.pts, x, z)) return { top: q.rr, part: true };
      const o = whoAt(x, z, B.self); if (!o) return null;
      const ob = o.b, sh = ob.r !== undefined && !data.near ? -ob.g : 0;
      const orr = rasterRoof(ob); if (orr !== null) return { top: orr + sh, part: false };
      if (ob.split && ob.parts) for (const q of ob.parts) if (inPoly(pairs(q[0]), x, z)) return { top: q[1] + sh, part: false };
      return { top: ob.r !== undefined ? ob.r + sh : groundY(x, z) + (ob.h || 0), part: false };
    };
    for (const ring of rings) {
      const pts = ring.pts, N = pts.length;
      let maxLen = 0; if (B.estate && !ring.hole) for (let i = 0; i < N; i++) maxLen = Math.max(maxLen, Math.hypot(pts[(i + 1) % N][0] - pts[i][0], pts[(i + 1) % N][1] - pts[i][1]));
      for (let i = 0; i < N; i++) {
        const a = pts[i], b = pts[(i + 1) % N], pa = pts[(i + N - 1) % N], pb = pts[(i + 2) % N];
        const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const ux = dx / len, uz = dz / len, nx = uz, nz = -ux;
        const crossA = (a[0] - pa[0]) * dz - (a[1] - pa[1]) * dx, crossB = dx * (pb[1] - b[1]) - dz * (pb[0] - b[0]);
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        let kind, nt = null, fenceOff = 0;
        if (ring.hole) kind = 'court';
        else if (stack !== undefined) kind = 'back';
        else if (touches(mx + nx * 0.6, mz + nz * 0.6) || touches(mx + nx * 1.3, mz + nz * 1.3)) { kind = 'party'; nt = topOf(mx + nx * 0.6, mz + nz * 0.6) || topOf(mx + nx * 1.3, mz + nz * 1.3); }
        else {
          kind = roadNear(mx + nx * 2.2, mz + nz * 2.2).d < 3.2 ? 'street' : 'back';
          if (kind === 'back' && B.S.church && len >= 6 && !touches(mx + nx * 3, mz + nz * 3) && !touches(mx + nx * 9, mz + nz * 9)) kind = 'street';   // a church wall that looks onto open ground (a piazza, a churchyard) is its front: portal, rose window
          // Set-back fronts: on the wide avenues and in the housing estates the facade stands behind a garden strip, a service lane or a parking row, and is still
          // the front (shops, balconies). Look further out along the normal for a street, stopping at the first building in the way.
          if (kind === 'back' && B.reach && len > 6) for (let t = 5; t <= B.reach; t += B.ov ? 2 : 4) {
            const qx = mx + nx * t, qz = mz + nz * t;
            if (touches(qx, qz)) break;
            if (roadNear(qx, qz).d < (B.ov ? 3 : 1.2)) {
              kind = 'street';
              if (B.estate && !B.ov && t >= 9 && S.pwf && len >= 14) {   // an estate block standing well back from the road: the plot has a low wall, an iron railing and a hedge 2.5 m from the carriageway edge (Mapillary, Via Hazon and the Sperone side streets)
                let gap = t; for (let u = t - 3; u < t; u++) if (roadNear(mx + nx * u, mz + nz * u).d < 1.2) { gap = u; break; }
                const fo = gap - 2.5;   // the line must run along the road, not cross it: 1.5 to 5 m from the carriageway edge at both ends and the middle
                if (fo >= 3.5 && [0.05, 0.5, 0.95].every(q => { const d = roadNear(a[0] + dx * q + nx * fo, a[1] + dz * q + nz * fo).d; return d >= 1.5 && d <= 5; })) fenceOff = fo;
              }
              break;
            }
          }
        }
        edge({ index: i, gable: B.estate >= 1 && kind === 'back' && maxLen >= 30 && len >= 8 && len <= 20 && len < 0.45 * maxLen && !!S.pwf, ax: a[0], az: a[1], bx: b[0], bz: b[1], dx, dz, ux, uz, nx, nz, len, reflexA: crossA < -0.05, reflexB: crossB < -0.05, kind, fence: fenceOff, nTop: nt ? nt.top : null, ownPart: !!(nt && nt.part), ga: stack !== undefined ? stack + 0.3 : groundY(a[0], a[1]), gb: stack !== undefined ? stack + 0.3 : groundY(b[0], b[1]) });
      }
    }

    // ----- e6: the underside of an archway volume (a bridge over a ground-floor passage, `yb` in the tile data) -----
    if (BASE && B.arch && stack !== undefined) {
      try {
        const contour = outerPts.map(p => new THREE.Vector2(p[0], p[1])), tris = THREE.ShapeUtils.triangulateShape(contour, []);
        for (const t of tris) gbuf.tDown([outerPts[t[0]][0], stack, outerPts[t[0]][1], 0, 0, 0.8], [outerPts[t[1]][0], stack, outerPts[t[1]][1], 1, 0, 0.8], [outerPts[t[2]][0], stack, outerPts[t[2]][1], 0, 1, 0.8], LID.terrace, B.slab);
      } catch (e) { /* skip */ }
    }

    // ----- roof -----
    if (!pitched) {
      const hp = rings.slice(1).map(h => h.pts);
      if (BASE) try {
        const baked = !hp.length && bakedRoof(B.source, flat);
        if (baked) {
          const V = i => {
            const [x, z] = outerPts[baked.charCodeAt(i) - 65];
            return [x, yTop, z, x / 3.5, z / 3.5, B.roofK];
          };
          for (let i = 0; i < baked.length; i += 3) gbuf.tUp(V(i), V(i+1), V(i+2), B.terrLay, B.roofCol);
        } else {
          const contour = outerPts.map(p => new THREE.Vector2(p[0], p[1])), hs = hp.map(h => h.map(p => new THREE.Vector2(p[0], p[1])));
          const tris = THREE.ShapeUtils.triangulateShape(contour, hs), all = contour.concat(...hs);
          const k = B.roofK, V = i => [all[i].x, yTop, all[i].y, all[i].x / 3.5, all[i].y / 3.5, k];
          for (const t of tris) gbuf.tUp(V(t[0]), V(t[1]), V(t[2]), B.terrLay, B.roofCol);
        }
      } catch (e) { /* skip broken ring */ }
      const ribbed = B.ir && stack === undefined && !nHole;
      if (BASE && B.civicRoof?.stripes && !ribbed && area > 35)
        roofStripes(B, outerPts, hp, yTop, gbuf, LID.blank, inPoly);
      if (BASE && ribbed) {
        const sheet = B.terrLay === LID.roof_metal ? B.roofCol : B.roofCol.clone().multiply(SHEET_TINT);
        indRoof(gbuf, THREE, outerPts, yTop, B.ir, LID.roof_metal, sheet, LID.ind_a);
      }
      // San Martino cemetery chapel. Trees conceal the roof in the aerial
      // survey. Keep the mapped shell, omit invented residential utilities.
      if (!S.ruin && !S.silo && B.source.id !== 'w747164873') {
        if (ROOFS && !S.ind && !B.school) {
          if (DET && !ribbed) TER.terrace(dbuf, dc.r, outerPts, hp, yTop, area, outerPts[0][0] * 131.7 + outerPts[0][1] * 71.3 + yTop * 7, { col: B.col, seaside: B.seaside, pw: !!S.pwf || S.pal === 'pw' });
        } else {
          // Roof furniture needs a flat terrace. Consume the same building
          // random stream for following parts, even when no props are drawn.
          roofProps(ribbed ? NULL : dbuf, outerPts, hp, yTop, area, r);
        }
      }
    } else if (hipRing) {
      const lay = B.pitchLay ?? LID.tiles;
      if (BASE) try {   // the flat roof at the eave, under the slopes: covers the few decimetres where the straightened outline parts from the walls
        const hp = rings.slice(1).map(h => h.pts), contour = outerPts.map(p => new THREE.Vector2(p[0], p[1])), hs = hp.map(h => h.map(p => new THREE.Vector2(p[0], p[1])));
        const tris = THREE.ShapeUtils.triangulateShape(contour, hs), all = contour.concat(...hs), V = i => [all[i].x, yTop - 0.02, all[i].y, all[i].x / 3, all[i].y / 3, 0.8];
        for (const t of tris) gbuf.tUp(V(t[0]), V(t[1]), V(t[2]), lay, B.roofColP || B.roofCol);
      } catch (e) { /* skip */ }
      if (BASE) ringSlopes(gbuf, hipRing.rings, hipRing.inner, yTop, hipRing.pitch, lay, B.roofColP || B.roofCol, B.roofK, 0.38, { L: LID.blank, col: B.stone || B.col });   // [rooftops] the coppi run 38 cm past the walls
      if (BASE) { let sd = (Math.abs(Math.floor(outerPts[0][0] * 37.1 + outerPts[0][1] * 91.7)) % 2147483646) + 1; const R2 = () => (sd = (sd * 16807) % 2147483647) / 2147483647; chimneys(gbuf, hipRing.rings, hipRing.inner, yTop, hipRing.pitch, B.col, Math.min(4, Math.round(R2() * 1.6 + area / 260)), R2, LID.blank); }   // comignoli on the slopes
      try {   // the middle: a terrace at ridge height on a deep block, a ridge on a narrow wing
        const io = hipRing.inner[0], ih = hipRing.inner.slice(1), pc = hipRing.pitch;
        const contour = io.map(p => new THREE.Vector2(p[0], p[1])), hs = ih.map(h => h.map(p => new THREE.Vector2(p[0], p[1])));
        const tris = THREE.ShapeUtils.triangulateShape(contour, hs), allP = io.concat(...ih), k = B.roofK, V = i => [allP[i][0], yTop + allP[i][2] * pc, allP[i][1], allP[i][0] / 3.5, allP[i][1] / 3.5, k];
        for (const t of tris) gbuf.tUp(V(t[0]), V(t[1]), V(t[2]), B.rcRoof > 0 && B.roofColP ? lay : B.terrLay, B.rcRoof > 0 && B.roofColP ? B.roofColP : B.roofCol);   // a roof the aerial or the orthophoto reads as terracotta is tile all over: a terrace of cream texture tinted red was the pastel pink slab
        const ia = Math.abs(signedArea(io)) - ih.reduce((s, h) => s + Math.abs(signedArea(h)), 0);
        let flat = true; for (const p of allP) if (Math.abs(p[2] - allP[0][2]) > 0.05) { flat = false; break; }
        if (DET && ia > 60 && flat) TER.terrace(dbuf, dc.r, io, ih, yTop + allP[0][2] * pc, ia, io[0][0] * 131.7 + io[0][1] * 71.3, { col: B.col });
      } catch (e) { /* skip broken ring */ }
    } else if (BASE) {
      const lay = B.pitchLay ?? (B.greyRoof ? LID.tiles_grey : LID.tiles);
      // For a survey height the ridge sits above the measured eave.
      hipSlopes(gbuf, outerPts, ridge, ax, az, yTop, rise, lay, B.roofColP || B.roofCol, B.roofK);
    }
    return yTop;
  }

  // ---------- all buildings ----------
  const grey = l => new THREE.Color(l, l, l);
  let meshesOut = [];
  const ruinAt = []; // debug: where the first few ruins are (district-view prints them)
  function* run() {
    chunks = new Map(); dchunks = new Map(); let nb = 0;
    const tStart = performance.now();
    stats.styles = {}; stats.balconies = 0; stats.tanks = 0; stats.tiled = 0; stats.flat = 0; stats.specs = 0; stats.osmCol = 0;
    for (const b of data.buildings) {
      if (ctx.skip.has(b.id) || dupIds.has(b.id)) continue;
      if (sliceOver()) yield;
      if (b.id === 'w279882146' && b.p.length === 24) {
        if (BASE) romaCorner(chunkOf(266.5,96.8), b, LID, C, groundY(266.5,92.7), boxAt);
        continue;
      }
      const r = rng(b.c * 7919 + 13);
      const solids = [];
      const pts0 = pairs(b.p);
      // survey heights (e): the foot elevation is the Comune's, the game's ground off the lidar rasters can be several metres off (SRTM reads roofs), so stand the eave on the lowest ground under the building
      let shift = b.r !== undefined && !data.near ? -b.g : 0;
      const rast = rasterRoof(b);   // [side walls] null, or the one height a raster-split building stands at
      if (b.e) { let lo = Infinity; for (const p of pts0) lo = Math.min(lo, groundY(p[0], p[1])); shift = lo - b.g; }
      let cx = 0, cz = 0, bestD = 1e9, near = null;
      for (const p of pts0) { cx += p[0]; cz += p[1]; const q = roadNear(p[0], p[1]); if (q.d < bestD) { bestD = q.d; near = q; } }
      cx /= pts0.length; cz /= pts0.length;
      const area = Math.abs(signedArea(pts0));
      let H0 = b.r !== undefined ? b.r - b.g : b.h;
      const spec = SPECS[b.id] || CIVIC_FRONTS[b.id] || null;
      const zone = zoneOf(cx, cz, near), Z = ZONES[zone] || ZONES.centro;
      // storeys: where the baked height is only the generic estimate, the district decides (same answer as applyDistrictHeights unless a street rule moved the zone)
      let nFl = 0;
      if (b.dh && b.r === undefined && !b.lv) { nFl = b.dz === zone ? b.dh : floorsAt(Z, cx, cz, area); if (nFl) { const fh = Z.fh || 3.2; H0 = fh + 0.8 + (nFl - 1) * fh + 0.9; } }
      let round = false;
      if (Z.elig && pts0.length >= 10 && area > 25) { let per = 0; for (let i = 0; i < pts0.length; i++) { const a = pts0[i], q = pts0[(i + 1) % pts0.length]; per += Math.hypot(q[0] - a[0], q[1] - a[1]); } round = 4 * Math.PI * area / (per * per) > 0.82; }
      const key = spec && spec.style || STYLE_FIX[b.id] || chooseStyle(b, H0, area, zone, r, { fl: nFl, round, u: hh(cx * 1.7 + .3, cz * 2.3 + .7), u2: hh(cx * 0.9 + 5.1, cz * 1.9 + 1.3) });
      let tiledSplit = false;
      if (b.r === undefined || key === 'ruin') {
        const street = Math.max(...pts0.map(p => groundY(p[0], p[1])));
        if (key === 'ruin') solids.push([b.p, b.holes, street + 1.7 + 3.2 * hh(cz * 0.7, cx * 1.1)]); // a shell or a rubble lot, never a full building
        else solids.push([(spec ? b.p : smoothOutline(b)), b.holes, street + (nFl ? H0 : b.h)]);
      } else {
        // [rooftops] a split palazzo of the historic core: the lidar cut its pitched roof into steps (eave, slopes, ridge), so it is drawn as one block with its tiled roof (src/buildings/roofs.js),
        // the ridge at the 70th percentile of its parts by area
        const tileSplit = ROOFS && rast === null && b.split && b.parts && b.parts.length > 1 && CORE_Z.has(zone) && TILE_KEYS.has(key) && !/church|cathedral|chapel|religious|mosque|synagogue/.test(b.t || '') && area < 15000;
        if (tileSplit) {
          const hs = b.parts.map(([poly, rr]) => { const q = pairs(poly); return [rr, Math.abs(signedArea(q))]; }).sort((p, q) => p[0] - q[0]);
          const tot = hs.reduce((t, h) => t + h[1], 0); let acc = 0, v = hs[hs.length - 1][0];
          for (const h of hs) { acc += h[1]; if (acc >= tot * 0.7) { v = h[0]; break; } }
          solids.push([smoothOutline(b), b.holes, v + shift]); tiledSplit = true;
        }
        else if (rast !== null) solids.push([(spec ? b.p : smoothOutline(b)), b.holes, rast + shift]);   // [side walls] a raster-split building: one block (rasterRoof)
        else if (!b.split) solids.push([(spec ? b.p : smoothOutline(b)), b.holes, b.r + shift]);
        // upper parts of an unsplit building stand on the base mass (their walls start at its roof, never coplanar with its own walls)
        if (rast === null && !tileSplit) for (const [poly, rr] of b.parts || []) solids.push(b.split ? [poly, null, rr + shift] : [poly, null, rr + shift, true]);
      }
      const OV = (STYLE_FIX[b.id] || (key === 'ind' && (zone === 'brin' || indAt(cx, cz)))) && key !== 'low' ? ovestLook(b.id, key, hh(cx * 1.3 + 4.1, cz * 0.7 + 8.9)) : null;   // west outskirts: a retail front, or the wall and tone of a plain shed
      let S = STYLES[key];
      if (spec) { stats.specs++; S = { ...S }; if (spec.bay) S.bay = spec.bay; if (spec.fh) S.fh = spec.fh; if (spec.corn !== undefined) S.corn = spec.corn; if (spec.rail) S.rail = spec.rail; }
      const old = !spec && (OLDZ.has(zone) || Z.town) && (key === 'bar' || key === 'n19' || key === 'res' || key === 'low');   // old town: its own windows, ground floors, balconies and plaster
      if (old) S = { ...S, g0: S.g0 * (0.88 + 0.26 * hh(cx * 0.43, cz * 0.77)), fh: S.fh * (0.92 + 0.16 * hh(cx * 0.91, cz * 0.13)) };   // storey heights differ from house to house
      stats.styles[key] = (stats.styles[key] || 0) + 1;
      if (BDBG) (window.__bldDbg = window.__bldDbg || []).push([b.id, Math.round(cx), Math.round(cz), zone, key, Math.round(H0 * 10) / 10, Math.round(area), b.r !== undefined ? 'L' : b.lv ? 'osm' : nFl ? 'dist' : 'gen']);
      if (key === 'ruin' && ruinAt.length < 8) ruinAt.push([Math.round(cx), Math.round(cz)]);
      // colour: spec table, then OSM building:colour, then the zone palette (stone or plaster)
      const isStone = key === 'church' || (spec && spec.stone !== undefined ? spec.stone : (key === 'bar' || key === 'res' || key === 'n19') && r() < Z.pStone * (key === 'bar' ? 1.3 : key === 'res' ? 1 : 0.5));
      const osm = osmColour(b.col || PHOTO_COL[b.id]);   // (a colour read off a street photo counts as a mapped one)
      let base;
      const brick = !!(S.pwf && !spec && !osm && hh(cx * 0.77 + 1.9, cz * 1.37 + 0.3) < S.pwf.brick);   // post-war block in exposed brick: the tile has the colour, the vertex colour stays near white
      if (spec && spec.col) base = new THREE.Color(spec.col);
      else if (osm) { base = osm; stats.osmCol++; }
      else if (OV) base = C(OV.col);
      else if (brick) base = new THREE.Color('#b8ada0');
      else if (old && !isStone && !Z.town) base = OLD_PAL[((b.c * 2654435761) >>> 0) % OLD_PAL.length].clone();
      else if (S.pwf && (!Z.elig || OLDZ.has(zone))) base = PAL.pw[b.c % PAL.pw.length].clone();   // post-war blocks in the old zones (and in the unclassified rest) take the 1950s to 80s render colours
      else if (key === 'church') base = PAL.church[b.c % PAL.church.length].clone();
      else { const list = isStone ? Z.stone : Z.plaster; base = new THREE.Color(list[b.c % list.length]); }
      // Unmeasured house fronts borrow the district's render palette.
      // A small sample cannot specify individual addresses. Mix rather
      // than replace, and leave stone, brick, landmarks and schools alone.
      const neighbourhood = facadeBlocks[Math.floor(cx / 256) * 256 + Math.floor(cz / 256)];
      const block = !spec && !OV && !osm && !brick && !isStone && !b.yb &&
        !b.am && !schoolIds.has(b.id) && !S.church && !S.ind && !S.ruin && !S.silo &&
        (!b.t || /^(house|residential|detached|villa|apartments|yes|terrace)$/.test(b.t)) &&
        area >= 36 && area <= 3500 && H0 >= 4 && H0 < 65 &&
        neighbourhood;
      if (block && Z.plaster?.length) {
        const colours = Z.plaster;
        const local = block[2] || colours[(b.c + block[0]) % colours.length];
        base.lerp(facadeTint(local), block[2] ? .46 : old ? .55 : .32);
      }
      const grime = spec && spec.grime !== undefined ? spec.grime : Z.grime, gr = grime * r();
      const col = base.multiplyScalar(1.3 * (0.94 + 0.1 * r()) * (1 - 0.2 * gr));
      col.lerp(grey((col.r + col.g + col.b) / 3), 0.12 + 0.28 * gr + (old && !osm && !isStone ? 0.12 : 0));
      if (block && !block[2]) {
        const range = old ? LIME : RENDER;
        const pigment = range[Math.floor(hh(cx*.31+23,cz*.48)*range.length)];
        col.lerp(pigment, old ? .50 : S.pwf ? .64 : .44);
      }
      if (!spec && !osm && !OV && !brick && !b.yb && !schoolIds.has(b.id) && !isStone && !S.church && !S.ruin && !S.silo) {
        const range = S.ind ? WORKS : Z.town || S.pwf ? CONDO : null;
        if (range && !block?.[2]) {
          const tone = range[Math.floor(hh(cx*.54+11,cz*.82)*range.length)];
          col.lerp(tone,S.ind ? .82 : Z.town ? .52 : .69);
          col.multiplyScalar(S.ind ? 1.46 : 1.38);
        }
      }
      const stone = new THREE.Color(1, 1, 1).lerp(col, 0.3).multiplyScalar(1.15);
      const B = {
        source: b,
        // Vertex shade at pavement level. Only narrow, enclosed blocks
        // get a substantial falloff. The roof and the lights are unchanged.
        raw: b, block,
        footLight: neighbourhood && !S.church && !S.silo && !S.ind && !b.yb ?
          1 - Math.min(.45, neighbourhood[1] * .009) * Math.min(1, neighbourhood[0] / 13) : 1,
        S, r, ch: chunkOf(cx, cz), dc: dchunkOf(cx, cz, chunkOf(cx, cz)), col, stone, slab: stone.clone().multiplyScalar(0.92), iron: C('#24242a'), lv: Number(b.lv) || spec && spec.floors || nFl || 0,
        railAlt: S.railAlt && r() < 0.5 ? S.railAlt : null, up: S.up[(r() * S.up.length) | 0], nob: S.nob ? S.nob[(r() * S.nob.length) | 0] : null, greyRoof: S.church && r() < 0.35, roofK: 1,
        spec, self: b.split && rast === null ? b : undefined, parts2: b.split && rast === null && b.parts ? b.parts.map(q => ({ flat: q[0], pts: pairs(q[0]), rr: q[1] + shift })) : null, bp: spec && spec.walls ? pts0 : null, stoneWall: isStone, arch: !!b.yb,
        ov: OV, reach: OV ? 90 : Z.elig && !Z.shed ? (Z.front ?? 15) : OLDZ.has(zone) ? 13 : 0,   // the old-town zones that are not `elig` (a piazza in front of a facade, a pavement the road data does not reach) look 13 m for a street, as the others do
        sub: !!Z.sub, estate: Z.estate || 0, sn: near && near.r && near.r.n || '', sc: near && near.r && near.r.k || '',   // the street it stands on (ground-floor mix)
        gl: Z.gl && (key === 'low' || key === 'fish' || key === 'res') ? Z.gl : null, pitchMul: Z.roof ?? 1, eave: !!b.e, gr, houseCol: !spec && !osm && !isStone, townPal: Z.town ? (TPAL.get(zone) || TPAL.set(zone, Z.plaster.map(c => new THREE.Color(c))).get(zone)) : null,
      };
      if (!spec && !OV && !old && !b.split && area < 600 && H0 < 16 &&
          (key === 'fish' || key === 'lib' || key === 'res' || key === 'low') && COASTAL_Z.has(zone)) {
        B.seaside = true;
        // Vary the width of the projecting courses without adding another strip.
        if (S.corn) B.corn = S.corn * (.77 + .43 * hh(cx * .9, cz * 1.3));
      }
      if (OV && OV.gl) B.gl = OV.gl;
      if (IND_ROOF[b.id]) B.ir = IND_ROOF[b.id]; else if (ROOF_RIB[b.id]) B.ir = ROOF_RIB[b.id];
      if (schoolIds.has(b.id) || b.t === 'school' || b.t === 'kindergarten' || b.am === 'school' || b.am === 'kindergarten') { B.gl = SCHOOL_GROUND; B.school = true; }   // a school: windows, doors and blank wall below, never shops; and no washing, pots or dishes (src/buildings/clutter.js)
      if (isVillaZone(zone, cx, cz) && !spec && !OV && !old && !b.split && !B.school && !b.parts && !b.yb &&
          (key === 'fish' || key === 'lib' || key === 'res' || key === 'low') &&
          (!b.t || /^(house|residential|detached|villa|apartments|yes)$/.test(b.t))) B.villa = true;
      B.uo = Math.floor(hh(cx * 3.1, cz * 1.7) * 60);
      if (S.pwf) {   // post-war: balcony depth, the rails of this block (two, and a third for the odd balcony), concrete of the arcade columns
        B.brick = brick; if (brick) B.up = 'pwbw';
        B.pdp = S.pwf.depth[0] + (S.pwf.depth[1] - S.pwf.depth[0]) * hh(cx * 0.53 + 4.1, cz * 0.29 + 8.3);
        B.bands = Z.bands || 0;
        B.pr = [0, 1, 2].map(k => pick(B.bands ? (Z.redRail ? RED_RAILS : BAND_RAILS) : PW_RAILS, () => hh(cx * (0.9 + k * 0.37) + k, cz * (1.1 + k * 0.23) + 2.9 * k)));
        B.conc = new THREE.Color(0.78, 0.77, 0.74).lerp(col, 0.15);
      }
      if (block && S.pwf) {
        // Deeper balconies on the broad apartment blocks, compact ones
        // on low terraces. Stay within the style's existing depth limits.
        const [min,max] = S.pwf.depth;
        const scale = Math.max(0, Math.min(1, (H0 + block[0] - 14) / 28));
        B.pdp = .45 * B.pdp + .55 * (min + (max - min) * scale);
        if (!B.estate && !old && !b.hi) {
          B.front = apartmentFront(H0, area, block[0], hh(cx*.82,cz*.71), B.sn);
          if (B.front) {
            // Use a shared slab per run. A continuous parapet costs less
            // than individual balcony boxes and keeps the bay spacing intact.
            const pale = B.front === 1, iron = B.front === 3;
            B.pr[0] = iron ? 'rail_x' : pale ? 'rail_s' : 'rail_m';
            B.pr[1] = iron ? 'rail_x' : pale ? 'rail_g' : 'rail_s';
            B.slab.lerp(facadeTint(iron ? '#bbaa99' : '#f2eee3'), pale ? .86 : .48);
            B.pdp = min + (max-min) * (pale ? .94 : iron ? .42 : .73);
            if (!block[2]) B.col.lerp(facadeTint(pale ? '#e9ebee' : iron ? '#dfb4a0' : '#d8d2c9'), .15);
          }
        }
      }
      if (old) { B.old = true; B.town = !!Z.town; B.bayK = 0.82 + 0.5 * hh(cx * 0.37, cz * 0.61); B.corn = Math.max(S.corn, 0.28) * (0.8 + 0.7 * hh(cx * 0.9, cz * 1.3)); B.balcP = key === 'res' ? 0.5 : key === 'low' ? 0 : 0.62; B.habH = Z.habH || null; }   // habH: a zone's own balcony habit of plain houses (the hill borgate and Belmonte Mezzagno: a balcony on most upper floors)
      B.upSide = spec ? B.up : old ? 'old_up' : B.up; if (!spec && B.upSide) B.upSide = UPGRP[B.upSide] || B.upSide;   // [side walls] plain windows, never the ashlar ones
      if (isStone && !S.church && S.up.length && key !== 'low') { const sh = r() < 0.6 ? 'g' : 'b'; B.up = old ? 'ost_up' : 'st_up_' + sh; if (old) B.nob = 'ost_nob'; }
      else if (old) { B.up = 'old_up'; B.nob = 'old_nob'; }
      // Modern institutional plots (schools, nurseries and hospitals).
      // Exclude historic, stone and bespoke buildings. These bays
      // previously inherited residential laundry and balcony doors.
      if (B.school && !B.old && !spec && !OV && !isStone && !b.hi &&
          (S.pwf || key === 'res' || key === 'low')) {
        B.classroom = CLASSROOMS[Math.floor(hh(cx * .28, cz * .39) * CLASSROOMS.length)];
        B.up = B.upSide = B.classroom.upper;
      }
      if (!spec) { B.up = UPGRP[B.up] || B.up; if (B.nob) B.nob = UPGRP[B.nob] || B.nob; }
      if (spec && spec.win && spec.win !== 'rect' && WIN_TILES[spec.win]) { const [u, n] = WIN_TILES[spec.win](isStone, r() < 0.6 ? 'g' : 'b'); B.up = u; B.nob = n; }
      { const q = r(); B.terrLay = q < 0.16 ? LID.terrace_b : q < 0.27 ? LID.terrace_c : LID.terrace; }
      if (S.ind) { B.terrLay = LID.roof_metal; B.pitchLay = LID.roof_metal; B.indPitch = indPitch(b); } else if (S.ruin) B.terrLay = LID.rubble; else if (Z.beach && !ROOF_RC[b.id]) { B.terrLay = LID.deck; B.pitchLay = LID.deck; }
      const flatTint = 0.88 + 0.2 * r();
      B.roofCol = new THREE.Color(flatTint, flatTint * 0.97, flatTint * 0.92);
      if (b.rc && !S.ruin && !(Z.beach && !ROOF_RC[b.id]) && key !== 'church') { // the roof colour of the 2012-13 orthophoto (derived colour only): grey and dusty tan, not terracotta
        RC.set('#' + b.rc);
        if (S.ind) B.roofCol = B.roofColP = tint(RC, ROOF_BASE_METAL).multiplyScalar(0.97 + 0.06 * r());   // a shed or hall keeps its metal roof sheet and takes the orthophoto colour of the roof (red, white, dark)
        else {
          B.terrLay = LID.terrace; B.pitchLay = LID.tiles_grey;
          B.roofCol = tint(RC, ROOF_BASE_FLAT).multiplyScalar(0.97 + 0.06 * r()); B.roofColP = tint(RC, ROOF_BASE_TILE).multiplyScalar(0.97 + 0.06 * r());
        }
      }
      // [rooftops] who gets the coppi ring roof: the palazzi and houses of the historic core (most of them), of the 19th c. town round it (about half), and the hill borgate
      if (ROOFS && !S.church && !S.ind && !S.ruin && !(Z.beach && !ROOF_RC[b.id]) && !/church|cathedral|chapel|religious|mosque|synagogue/.test(b.t || '') && TILE_KEYS.has(key)) B.tileP = tiledSplit ? 1.01 : CORE_Z.has(zone) ? 0.86 : OLDZ.has(zone) ? 0.45 : Z.town ? 0.6 : key === 'lib' ? 0.7 : key === 'fish' ? 0.3 : (key === 'low' || key === 'res') && area < 600 ? (VILLA_Z[zone] || 0) : 0;   // outside the town: Liberty villini, and the villas of the seaside and the hills (the rest of the periferie keeps its flat terraces)
      if (ROOFS && !spec && (!B.old || B.town) && !S.church && (!S.ind || ROOF_RC[b.id]) && !S.ruin && !(Z.beach && !ROOF_RC[b.id]) && !OLDZ.has(zone) && (Math.hypot(cx, cz) > 2000 || ROOF_RC[b.id])) { const w = ROOF_FLAT.has(b.id) ? -1 : roofWant(b, area, H0); if (w) { B.rcRoof = w; B.tileP = w > 0 ? 1.01 : 0; if (S.ind) B.rcForce = true; } }   // [roof shapes] outside the old centre the roof follows the orthophoto colour and the baked roof:shape, not chance
      if (ROOFS && B.seaside && !B.school && hh(cx * .31, cz * .7) < .24)
        B.roofRail = key === 'lib' ? 'rail_l' : key === 'fish' ? 'rail_m' : 'rail_x';
      if (ROOFS && !B.old && (S.pwf || key === 'pal' || key === 'blk' || key === 'pw') && hh(cx * 0.61 + 3.7, cz * 0.43 + 9.1) < 0.45) B.roofRail = B.pr ? B.pr[0] : S.rail;   // [rooftops] a rail on top of the parapet
      if (ROOFS && (B.old || B.tileP) && !S.ind && !S.ruin && !(Z.beach && !ROOF_RC[b.id])) { B.pitchLay = LID.tiles; B.roofColP = coppiTint(THREE, hh(cx * 0.83 + 1.9, cz * 0.47 + 7.7), hh(cx * 0.29, cz * 1.13)); }   // [rooftops] old-town roofs are coppi: terracotta, whatever grey the 2012-13 orthophoto gives them
      if (spec && ROOFS && civicRoofs[b.id]) {
        const roof = B.civicRoof = civicRoofs[b.id];
        B.tileP = roof.tiled ? 1.01 : 0;
        B.rcRoof = roof.tiled ? 1 : -1;
        if (roof.tiled) {
          B.pitchLay = B.terrLay = LID.tiles;
          B.roofCol = B.roofColP = coppiTint(THREE, .72, .48);
        } else {
          B.roofCol = tint(new THREE.Color(roof.tint), ROOF_BASE_FLAT);
          B.roofRail = null;
        }
      }
      let stackY;
      const ni0 = BDBG ? B.ch.m.ni + B.ch.r.ni : 0;
      for (const [flat, holes, roofY, stacked] of solids) {
        if (b.yb) { let g = -1e9; for (const p of pts0) g = Math.max(g, groundY(p[0], p[1])); emitSolid(B, flat, holes, roofY, g + b.yb); }   // e6: a bridge over a passage: starts yb metres above the ground, nothing below it
        else if (stacked) { if (stackY === undefined || roofY <= stackY + 0.4) continue; emitSolid(B, flat, holes, roofY, stackY); } else { const y = emitSolid(B, flat, holes, roofY); if (stackY === undefined && !b.split) stackY = y; }
      }
      if (BDBG) { const T = (window.__bldTris = window.__bldTris || {}); const o = T[key] || (T[key] = [0, 0]); o[0]++; o[1] += (B.ch.m.ni + B.ch.r.ni - ni0) / 3; }
    }
    let tris = 0, nm = 0;
    for (const m of meshesOut) { group.remove(m); m.geometry.dispose(); }
    meshesOut = [];
    for (const c of MODE === 'all' ? chunks.values() : [...chunks.values(), ...dchunks.values()]) {   // (a detail chunk's meshes are marked, world.js fades them one by one)
      for (const [gb, mat, shadow] of [[c.m, matMain, true], [c.r, matRail, false]]) {
        if (!gb.n) continue;
        const m = yield* gb.mesh(mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); meshesOut.push(m);
        tris += gb.ni / 3; nm++;
      }
      yield;
    }
    group.userData.tris = tris; group.userData.styles = stats.styles; group.userData.ruins = ruinAt;
    if (!tile) { window.__bld = { tris, meshes: nm, stats, ms: performance.now() - tStart }; console.log('[buildings]', JSON.stringify(window.__bld)); }
  }
  yield* run();
  return group;
}

// An old-town street wall as a row of houses. Returns the houses (bays i0 to i1, their own look), the bays in all and where each starts along the wall (bts, as a share of the length).
// All of it comes from hashes of the wall's position, so a rebuilt tile gets the same houses, and the first house keeps what the building itself drew (colour, storeys), which is the whole wall when it is short.
const HGREY = new THREE.Color();
const HAB_P = [['full', .38], ['nob', .3], ['mix', .22], ['none', .1]], HAB_H = [['full', .18], ['nob', .2], ['mix', .34], ['none', .28]];   // balcony habit of a house, palazzi and plain houses
function oldHouses(E, B, S, len, nUp, Hu, nb0) {
  const { ax, az } = E, hu = (k, a, b) => hh(ax * a + k * 7.13 + 0.7, az * b + k * 3.31 + 1.9);
  const n = len < 15 ? 1 : Math.max(1, Math.round(len / (13 + 9 * hu(0, 0.61, 1.17)))), w = Array.from({ length: n }, (_, k) => 0.6 + 0.8 * hu(k, 1.31, 0.77)), ws = w.reduce((a, b) => a + b, 0);
  const h = [], bts = [0], of = []; let l0 = 0;
  for (let k = 0; k < n; k++) {
    const lk = len * w[k] / ws, bayK = (B.bayK || 1) * (k ? 0.88 + 0.26 * hu(k, 2.1, 1.9) : 1), nbk = n === 1 ? nb0 : Math.max(1, Math.round(lk / (S.bay * bayK))), i0 = bts.length - 1;
    let nU = nUp;
    if (k && nUp >= 2) { const q = hu(k, 0.53, 2.7), d = q < 0.25 ? 1 : q < 0.5 ? -1 : 0, fh = Hu / (nUp + d); if (d && fh > S.fh * 0.78 && fh < S.fh * 1.22) nU = nUp + d; }   // another storey count where the storey height stays in range
    let col = B.col, stone = B.stone, slab = B.slab;
    if (k) {
      if (B.houseCol) { const PL = B.townPal || OLD_PAL; col = PL[Math.floor(hu(k, 2.3, 0.9) * PL.length) % PL.length].clone().multiplyScalar(1.3 * (0.94 + 0.1 * hu(k, 1.1, 2.1)) * (1 - 0.2 * B.gr)); const l = (col.r + col.g + col.b) / 3; col.lerp(HGREY.setRGB(l, l, l), 0.24 + 0.28 * B.gr); }   // as the building's own colour was made (the plaster palette, a little greyed)
      else col = B.col.clone().multiplyScalar(0.9 + 0.2 * hu(k, 1.7, 1.3));
      stone = new THREE.Color(1, 1, 1).lerp(col, 0.3).multiplyScalar(1.15); slab = stone.clone().multiplyScalar(0.92);
    }
    let q = hu(k, 3.7, 0.41); const hab = (S.nobile ? HAB_P : B.habH || HAB_H).find(([, p]) => (q -= p) < 0);
    h.push({ k, i0, i1: i0 + nbk, nUp: nU, bw: lk / nbk, col, stone, slab, bal: hab ? hab[0] : 'mix', rail: hu(k, 0.7, 1.9) < 0.6 ? 'rail_b' : 'rail_a', dp: 0.62 + 0.3 * hu(k, 1.1, 0.5), cornK: 0.8 + 0.9 * hu(k, 0.9, 1.3) });
    for (let i = 0; i < nbk; i++) { of.push(k); bts.push((l0 + lk * (i + 1) / nbk) / len); }
    l0 += lk;
  }
  bts[bts.length - 1] = 1;
  return { h, nb: bts.length - 1, bts, of };
}
function calcFloors(S, Hw, lv, sp) {
  const g0 = sp && sp.g0 || S.g0;
  if (Hw < g0 * 1.2) return { g0: Hw, nUp: 0 };
  if (sp && sp.floors) return { g0, nUp: Math.max(1, sp.floors - 1) };
  let nUp = Math.max(1, Math.round((Hw - g0) / S.fh));
  if (lv > 1 && lv <= 16) { const f = (Hw - g0) / (lv - 1); if (f > S.fh * 0.7 && f < S.fh * 1.3) nUp = lv - 1; }
  return { g0, nUp };
}
const NOSPEC = {};
// Ground-floor variety (board item 2). The style's own table stays as the base (arches on the baroque fronts, pilotis on the housing), and what the street adds to it
// depends on the street the facade stands on: the market lanes get their open fronts (shutter up), the main commercial streets glazed shops, bars, a tabaccheria, a
// chemist, a bakery, the side streets portoni and the odd bottega, the minor lanes hardly anything. One list per style and kind of street, built once.
const MARKET_FRONT = /Ballar|Chiappara|Casa Professa|Maccheronai|Argenteria|Cassari|Materassai|Coltellieri|Chiavettieri|Garraffello|Caracciolo|Sant'Agostino|Beati Paoli|Cappuccinelle|Porta Carini/;
const SHOP_EXTRA = {
  market: { k: 0.2, sh: 0.3, add: [['g_mk_a', 3], ['g_mk_b', 2], ['g_mk_c', 1.6], ['g_bottega', 1.4], ['g_shop_o', 0.8], ['g_pane', 0.5], ['g_portone', 0.7], ['g_bar', 0.6]] },
  main: { k: 0.8, sh: 0.55, add: [['pw_shop', 1.6], ['g_bar', 1.5], ['g_tabacchi', 0.8], ['g_farm', 0.6], ['g_pane', 0.55], ['g_portone', 1.1], ['g_shop_o', 0.6]] },
  side: { k: 1, sh: 0.8, add: [['g_portone', 1.7], ['g_bar', 0.45], ['g_bottega', 0.7], ['g_pane', 0.35], ['g_tabacchi', 0.35], ['g_farm', 0.15]] },
  minor: { k: 1, add: [['g_portone', 0.7], ['g_bottega', 0.3]] },
};
const MIX_CACHE = new WeakMap();   // (weak: the old town's houses each have a style of their own, and a Map kept them all for good, a few MB more with every tile)
function groundMix(S, B) {
  if (S.church || S.ind || S.silo || S.ruin || S.noShops) return S.ground;
  const nm = B.sn || '', cl = B.sc || '';
  const est = B.estate && S.pwf && cl !== 'primary' && cl !== 'secondary' && !MAIN_ST.test(nm);   // the public housing estates (Z.estate): the blocks show shutters, stair doors and fenced gardens even on a through road, no row of shops
  const ctx = est ? 'side' : MARKET_FRONT.test(nm) ? 'market' : MAIN_ST.test(nm) || cl === 'primary' || cl === 'secondary' || cl === 'tertiary' || cl === 'pedestrian' ? 'main' : cl === 'residential' || cl === 'living_street' || cl === 'unclassified' ? 'side' : 'minor';
  let m = MIX_CACHE.get(S); if (!m) MIX_CACHE.set(S, m = {});
  if (B.town) return m[ctx + 't'] || (m[ctx + 't'] = TOWN_GROUND[ctx]);
  if (B.old) return m[ctx + 'o'] || (m[ctx + 'o'] = [...S.ground.filter(([l]) => l === 'g_arch').map(([l, w]) => [l, w * .4]), ...OLD_GROUND[ctx]]);
  if (B.sub || est) return m[ctx + 's'] || (m[ctx + 's'] = ctx === 'main' || ctx === 'market' ? [...S.ground.map(([l, w]) => [l, w * 0.7]), ...SHOP_EXTRA.main.add.filter(([l]) => l !== 'g_portone'), ['g_sub', 5]]
    : [...S.ground.filter(([l]) => l !== 'g_pilot' || ctx === 'side').map(([l, w]) => [l, w * (ctx === 'side' ? 0.5 : 0.35)]), ['g_sub', ctx === 'side' ? 6 : 7], ['g_bar', ctx === 'side' ? 0.3 : 0.1], ['g_pane', ctx === 'side' ? 0.2 : 0]]);   // the outskirts (zones with `sub`): shutters, stair doors and ground-floor flats under the blocks, the shops on the main streets only
  if (m[ctx]) return m[ctx];
  const E = SHOP_EXTRA[ctx];
  return m[ctx] = [...S.ground.map(([l, w]) => [l, w * E.k * (l === 'g_shop_s' || l === 'g_garage' ? (E.sh ?? 1) : 1)]), ...E.add];   // the shutters-down shops thin out: it is daytime
}
const CLASSROOMS = [
  { upper: 'un_rib', ground: 'un_rib_g' },
  { upper: 'un_agr', ground: 'un_agr_g' },
  { upper: 'un_frame', ground: 'un_frame_g' },
  { upper: 'un_grid', ground: 'un_grid_g' },
];
const SCHOOL_GROUND = [['g_win', 3], ['g_door2', 0.8], ['blank_g', 1.2]];
const GROUND_MODES = {
  plaster: [['blank_g', 1]],
  shops: [['g_shop_s', 3], ['g_shop_o', 2]], arcade: [['g_arch', 1]], blind: [['blank_g', 3], ['g_win', 1]], rustic: [['g_rust_win', 1]],
};
const WIN_TILES = { // window type -> [upper tile(s), nobile tile]
  arch: (stone, sh) => [stone ? 'st_arch_up' : sh === 'b' ? 'arch_up_b' : 'arch_up_g', 'bar_nob_seg'],
  ped: () => ['ped_up', 'n19_nob'],
};
