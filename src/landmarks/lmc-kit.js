// Toolkit shared by the city landmark models (src/landmarks/landmarks-city*.js, src/landmarks/lmc-*.js). Owned by the city landmarks work.
// Same approach as src/landmarks/landmarks.js: geometry is collected into one bin per material, merged and returned as a Group.
// Models share painted textures by key. Rebuild an evicted map with the
// same painter in the usual streaming queue before revealing its tile.
import { fitRing, insetRings, simplifyRing } from '../buildings/roofs.js';
import { landmarkMapCache } from './map-cache.js';
import * as THREE from 'three';
import { noiseDots } from './texture-dots.js';
export { noiseDots, noiseSteps } from './texture-dots.js';
import { makePart, mergeParts } from './parts.js';
import { breakable, edge } from '../walls/breakables.js';
import { groundY, rng, freeCanvas, retireCanvas, weld, weldSteps } from '../core/core.js';
import { sliceOver } from '../core/slice.js';
import { finishChurch } from './church-finishes.js';
import { splitBin } from './lmc-lod.js';

export { groundY };
export const PI = Math.PI;

// ====================================================================================================
// material registry and part collector
// ====================================================================================================
const DEFS = {};   // key -> { w, h, texM, paint, opts }
const CACHE = {};  // key -> THREE.MeshStandardMaterial
let BINS = {}, TRIS = 0, BASEY = 0;

// A shared weathering coat for the painted stone fronts and walls of the monuments: soot and damp that streak down from the ledges, big soft stains, grime thickening towards the foot, and a fine grain,
// so a flat painted colour reads as old stone. Seeded from the key, so a texture is the same every time it is painted. coatOf() says which textures take it and how strongly:
// the older models by their key prefix and ending (Front, Wall, Body, Nave, Tower, Block or Wing) at full strength; batches P to S (keys bp.., br.., bs..) every texture but those in BARE, at half strength, because
// their painters already lay streaks and grime of their own and many of those churches are modern pale plaster.
const WEATHER = /^(sd|sf|sa|sv|si|gs|tb|sc|ma|ca|st|pd|mg|po|ni|an|ga|tn|mt|vv|or|lu|gr|cw|cm|ag|bf|rm|pr|ba|bb|bc|bd|be|bg|bh)[A-Za-z]*(Front|Wall|Body|Nave|Tower|Block|Wing|F|W)$/;
const LATE = /^b[pqrs][A-Z][A-Za-z]*$/;
const BARE = new Set(['bpSFFront', 'bpSFSide', 'brSrDrum']);   // no coat: the Oratorio is painted fully weathered already, and the drum is a glazed lantern
const TILE = new Set(['bpSNStone', 'bpSSBrick', 'brSlWall']);   // repeating squares: no darkening at the foot or top, it would come back as stripes up the wall
const coatOf = (key, w) => LATE.test(key) ? (BARE.has(key) ? 0 : 0.5) : WEATHER.test(key) && w >= 96 ? 1 : 0;
function weather(g, w, h, key, k = 1) {
  let sd = 0; for (let i = 0; i < key.length; i++) sd = (sd * 31 + key.charCodeAt(i)) >>> 0; const r = rng(sd + 77);
  g.save(); g.globalAlpha = k;
  for (let i = 0; i < 7; i++) { const x = r() * w, y = r() * h, rad = (0.15 + r() * 0.25) * Math.max(w, h), k = r(), c = k < 0.55 ? '40,30,20' : k < 0.8 ? '255,248,230' : '110,100,80', a = 0.08 + r() * 0.1; const gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); }
  const n = Math.round(w / 6);
  for (let i = 0; i < n; i++) { const x = r() * w, y0 = r() * h * 0.7, len = h * (0.12 + r() * 0.4), wd = 1 + r() * (w / 70), a = 0.07 + r() * 0.15; const gr = g.createLinearGradient(0, y0, 0, y0 + len); gr.addColorStop(0, `rgba(36,28,20,${a})`); gr.addColorStop(0.8, `rgba(36,28,20,${a * 0.6})`); gr.addColorStop(1, 'rgba(36,28,20,0)'); g.fillStyle = gr; g.fillRect(x, y0, wd, len); }
  if (!TILE.has(key)) {
    const gb = g.createLinearGradient(0, h, 0, h * 0.78); gb.addColorStop(0, 'rgba(40,30,20,0.28)'); gb.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gb; g.fillRect(0, h * 0.78, w, h * 0.22);
    const gt = g.createLinearGradient(0, 0, 0, h * 0.12); gt.addColorStop(0, 'rgba(40,30,20,0.16)'); gt.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gt; g.fillRect(0, 0, w, h * 0.12);
  }
  for (let i = 0; i < w * h / 70; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,250,235,0.07)' : 'rgba(50,40,28,0.09)'; g.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); }
  g.restore();
}
// Keys are shared by every landmark file and the first definition wins, so a second one that differs would silently draw with the first one's texture: it is reported.
// (Painters are compared by their source: two that differ only in a captured value are not told apart.)
const CLASH = new Set();
export function defMat(key, w, h, texM, paint, opts = {}) {
  const d = DEFS[key];
  if (!d) DEFS[key] = { w, h, texM, paint, opts };
  else if (!CLASH.has(key) && (d.w !== w || d.h !== h || String(d.texM) !== String(texM) || String(d.paint) !== String(paint) || JSON.stringify(d.opts) !== JSON.stringify(opts))) { CLASH.add(key); console.warn(`defMat: material key "${key}" is defined twice with different settings, the first definition is used`); }
}
// A model built for the streamed city (src/city/world.js) leaves its painting and welding for later: built in one go a monument was a 20 to 65 ms step on the throttled
// phone test, painting two fifths of it. buildLater() queues them, and the caller runs finishNext() until it answers false, giving the screen back in between,
// before the model goes into the scene. Distant opaque maps can wait even longer, up to their first draw.
let LATER = false, distant = null;
// Keep opaque artwork outside the player's neighbourhood unallocated until
// approached or drawn. Cutouts still need their maps for the shadow pass.
const dormant = new Map(), firstViews = new WeakMap();
// A streamed tile can expose a whole street in one frame. Give each wall in
// the incoming view its own slice before attaching the tile to the scene.
export function prepareLandmarkView(texture) {
  firstViews.get(texture)?.();
}
// Expensive painters yield so they can span several streaming slices.
// Never force one of those to run in a single frame on a camera turn.
const generatorPrototype = Object.getPrototypeOf(function* () {});
const JOBS = [], UNPAINTED = new Map();   // key -> its paint job
export function buildLater(fn, farSite = null) {
  LATER = true;
  distant = farSite;
  try { return fn(); } finally { LATER = false; distant = null; }
}
// Recheck on the same cadence as tile demand. Use the regular sliced paint
// queue for approaches and finish synchronously for an unexpected first view.
export function* approachLandmarks(x, z, range) {
  for (const [key, { site, job }] of dormant) {
    if (Math.hypot(x - site.x, z - site.z) <= range + site.radius) {
      dormant.delete(key);
      yield job;
    }
  }
}
// A finish that reads vertex attributes must run after the queued welds.
// Standalone builds have already completed those welds synchronously.
export function afterWeld(fn) {
  if (!LATER) return fn();
  JOBS.push((function* () { fn(); })());
}
export function finishNext() {
  const job = JOBS[0];
  if (!job) return false;
  if (job.next().done) JOBS.shift();
  return JOBS.length > 0;
}
const maps = landmarkMapCache(8 * 1024 * 1024, key => {
  const material = CACHE[key];
  delete CACHE[key];
  if (dormant.delete(key)) {
    UNPAINTED.delete(key);
    material.map.dispose();
  } else retireCanvas(material.map);
  material.dispose();
}, key => dormant.has(key));
function getMat(key, geometry) {
  const d = DEFS[key];
  if (d.paint) maps.retain(key, geometry, d.w, d.h);
  if (CACHE[key]) {
    if (!LATER) UNPAINTED.get(key)?.();
    else if (!distant && dormant.has(key)) {
      JOBS.push(dormant.get(key).job);
      dormant.delete(key);
    }
    return CACHE[key];
  }
  let map = null;
  if (d.paint) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const coat = coatOf(key, d.w);
    const t = map = new THREE.CanvasTexture(cv);
    // Each painter owns its canvas. Keep the same iterator if a synchronous
    // caller needs a partially painted texture, and start fresh on restore.
    function* paint(g, w, h) {
      const steps = d.paint(g, w, h);
      if (steps?.next) yield* steps;
      if (coat) weather(g, w, h, key, coat);
      finishChurch(g, w, h, key);
    }
    function repaint(g, w, h) {
      const steps = paint(g, w, h);
      while (!steps.next().done) {}
    }
    function* firstPaint() {
      dormant.delete(key);
      cv.width = d.w; cv.height = d.h;
      yield* paint(cv.getContext('2d'), d.w, d.h);
      freeCanvas(t, repaint);
      t.needsUpdate = true;
      UNPAINTED.delete(key);
      firstViews.delete(t);
      maps.painted(key);
    }
    if (LATER) {
      const job = firstPaint();
      UNPAINTED.set(key, () => { while (!job.next().done) {} });
      if (distant && !d.opts.alphaTest && !d.opts.transparent && Object.getPrototypeOf(d.paint) !== generatorPrototype) {
        dormant.set(key, { site: distant, job });
        firstViews.set(t, UNPAINTED.get(key));
      } else JOBS.push(job);
    } else {
      const job = firstPaint();
      while (!job.next().done) {}
    }
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  }
  const { noShadow, ...mo } = d.opts;
  const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, metalness: 0, ...mo });
  if (!mat.transparent && !mat.alphaTest && mat.roughness >= .8) mat.userData.cassaro = 'monument';
  return CACHE[key] = mat;
}
// A synchronous collection scope keeps a fixture together even when the
// renderer splits its parts by material and LOD. BINS travels with pauseModel.
const fixtures = Symbol('fixtures');
let collecting;
export function furniture(kind, x, y, z, dx, dz, height, draw) {
  const f = breakable(kind, y, kind === 'lamp' ? 6 : 1.6);
  f.x = x; f.z = z; f.height = height;
  edge(f, x-dx, z-dz, x+dx, z+dz, height);
  const previous = collecting;
  collecting = f;
  try { draw(); } finally { collecting = previous; }
  (BINS[fixtures] ||= []).push(f);
}
export function begin(baseY = 0) { BINS = {}; TRIS = 0; BASEY = baseY; PALMS = []; }
// Save the collector in the suspended generator. A different tile may
// build another model, or this one may be cancelled, before we resume.
export function* pauseModel() {
  if (!sliceOver()) return;
  const bins = BINS, tris = TRIS, base = BASEY, palms = PALMS, trees = TREES;
  BINS = {}; TRIS = BASEY = 0; PALMS = []; TREES = [];
  yield;
  BINS = bins; TRIS = tris; BASEY = base; PALMS = palms; TREES = trees;
}
export function setBase(y) { BASEY = y; }
export function end(name) {
  return endSteps(name, false).next().value;
}
export function* endSteps(name, sliced = true) {
  const g = new THREE.Group(); g.name = name; g.userData.lm = true;
  const dets = [];
  for (const k in BINS) {
    if (sliced) yield* pauseModel();
    if (!BINS[k].length) continue;
    for (const p of BINS[k]) if (p.near) { const m = mesh(name, k, [p], '~' + dets.length); m.userData.lmDist = p.near; if (p.build) m.userData.lazy = p; dets.push(m); }   // (a part with a light version of itself in the base: riprap.js)
    const { base, det } = splitBin(k, BINS[k].filter(p => !p.near), DEFS[k].opts.alphaTest, name);   // (the small parts apart, shown near: src/landmarks/lmc-lod.js)
    if (base.length) g.add(mesh(name, k, base));
    if (det) for (const [c, geos] of det) dets.push(mesh(name, k, geos, '~' + c));
  }
  for (const m of dets) { m.userData.lmDet = true; m.visible = false; g.add(m); }   // (after the base ones: src/player/camera-clear.js looks at the first child)
  if (BINS[fixtures]) g.breakables = BINS[fixtures];
  g.userData.tris = Math.round(TRIS);
  if (PALMS.length) { g.userData.palms = PALMS; PALMS = []; }
  if (TREES.length) { g.userData.trees = TREES; TREES = []; }
  BINS = {};
  return g;
}
// A shore's texture coordinates and tints are only for the graphics chip: the copy in memory goes once they are uploaded (the walk and the camera read its positions, normals and index).
// After a lost context the tile is built again (userData.slim, src/city/world.js contextRestored). ?keepgeo keeps them.
const slim = typeof location === 'undefined' || !location.search.includes('keepgeo');
function mesh(name, k, geos, cell = '') {
  // Very large prepacked parts (the limestone shore) already carry an
  // index, normalized attributes and a sliced build. Do not expand those
  // buffers to floats just to weld their unique, flat-shaded corners.
  const ready = geos.length === 1 && geos[0].packedGeometry;
  const merged = ready || mergeParts(geos);
  const dynamic = geos[0].breakable || (BINS[fixtures] && geos.some(p => p.breakable));
  if (dynamic) {
    let start = 0;
    for (const part of geos) {
      if (part.breakable) part.breakable.ranges.push({geometry:merged, start, count:part.count, indexed:true});
      start += part.count;
    }
  }
  const m = new THREE.Mesh(merged, getMat(k, merged));
  if (UNPAINTED.has(k)) {
    m.onBeforeRender = function () {
      UNPAINTED.get(k)?.();
      this.onBeforeRender = THREE.Object3D.prototype.onBeforeRender;   // (not deleted: a mesh that loses a field is slow to read from then on)
    };
  }
  m.castShadow = !DEFS[k].opts.noShadow; m.receiveShadow = true; m.name = name + ':' + k + cell;
  if (ready && slim && !geos[0].build) for (const a of [ready.attributes.uv, ready.attributes.color]) a.onUpload(function () { this.array = null; m.userData.slim = true; });
  m.userData.lmMerged = !ready;   // (a geometry of its own whose uv and colours nothing reads or changes: src/city/world.js slimLandmarks. What breaks, the beach cabins, moves its positions and normals only: src/walls/beach-debris.js)
  if (!ready) { if (LATER) JOBS.push(weldSteps(merged)); else weld(merged); }
  // Visibility sorting changes triangle order. Keep the original ranges for impacts.
  if (dynamic) afterWeld(() => { merged.partIndex = merged.index.array.slice(); });
  return m;
}

const UB = new THREE.BoxGeometry(1, 1, 1); UB.translate(0, 0.5, 0);   // base-centred unit box
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());
const _c = new THREE.Color();

// o: p [x,y,z], ry/rx/rz (YXZ), s [sx,sy,sz], M parent matrix, c tint, uv 'world' | 'keep' (uvk, uvo), noao
export function part(key, g0, o = {}) {
  if (!DEFS[key]) throw new Error('no material ' + key);
  if (key === 'tile' && typeof o.c === 'string' && parseInt(o.c.slice(3, 5), 16) < 0.72 * parseInt(o.c.slice(1, 3), 16)) o = { ...o, c: '#e4cabc' };   // the tiles are terracotta already: a terracotta tint on top of them came out scarlet
  const part = makePart(g0, o, DEFS[key].texM, BASEY, true);
  if (o.breakable || collecting) part.breakable = o.breakable || collecting;
  collectPart(key, part);
}

export function collectPart(key, g) {
  (BINS[key] ||= []).push(g);
  TRIS += g.count / 3;
}

// ---------- primitives ----------
export const box = (key, sx, sy, sz, o = {}) => part(key, UB, { ...o, s: [sx, sy, sz] });
// axis-aligned box in the frame M, from (x0,y0,z0) to (x1,y1,z1), each range written either way round
export const bx = (key, M, x0, x1, y0, y1, z0, z1, o = {}) => box(key, x1 - x0, y1 - y0, z1 - z0, { M, p: [(x0 + x1) / 2, y0, (z0 + z1) / 2], ...o });
// Columns, railings and rooftop units repeat the same source geometry.
// makePart reads it without mutation. Bound the cache for varying heights.
const rounds = new Map();
function roundGeometry(rt, rb, h, seg, open, start, arc) {
  const id = rt + ':' + rb + ':' + h + ':' + seg + ':' + open + ':' + start + ':' + arc;
  let g = rounds.get(id);
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, start, arc);
    g.translate(0, h / 2, 0);
    if (rounds.size >= 64) rounds.delete(rounds.keys().next().value);
    rounds.set(id, g);
  }
  return g;
}
export function cyl(key, rt, rb, h, seg, o = {}) {
  const g = roundGeometry(rt, rb, h, seg, !!o.open, o.t0 || 0, o.tl || 2 * PI);
  const tm = DEFS[key].texM;
  part(key, g, { uv: 'keep', uvk: [(o.tl || 2 * PI) * Math.max(rt, rb) / tm[0], h / tm[1]], ...o });
}
export function lathe(key, prof, seg, o = {}) {
  part(key, new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg, o.t0 || 0, o.tl || 2 * PI), o);
}
export function sphere(key, r, o = {}) {
  const g = geo('sph' + (o.seg || 8), () => new THREE.SphereGeometry(1, o.seg || 8, Math.max(4, (o.seg || 8) >> 1)));
  part(key, g, { ...o, s: [r, r * (o.ky || 1), r * (o.kz || 1)] });
}
export function cone(key, r, h, seg, o = {}) {
  const g = roundGeometry(0, r, h, seg, false, 0, 2 * PI);
  part(key, g, o);
}
// flat panel on its base-centre, facing +z, w x h metres; texture region via uvk/uvo (default the whole canvas)
export function panel(key, w, h, o = {}) {
  const g = geo('plane', () => { const p = new THREE.PlaneGeometry(1, 1); p.translate(0, 0.5, 0); return p; });
  part(key, g, { ...o, s: [w, h, 1], uv: 'keep', noao: o.noao !== false });
}
export function extrude(key, shape, depth, o = {}) {
  part(key, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: o.cs || 8 }), o);
}
// vertical wall bay: a rectangle W x H with an optional arched opening (width ow, springing at oy0, top at oh) cut out, extruded to depth d (along +z, starting at z=0)
export function archBay(key, W, H, ow, oh, d, o = {}) {
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.lineTo(-W / 2, 0);
  if (ow > 0) {
    const r = ow / 2, y0 = o.oy0 || 0, h = Math.max(oh, r + y0 + 0.1), p = new THREE.Path();
    p.moveTo(-r, y0); p.lineTo(-r, h - r);
    if (o.pointed) { p.quadraticCurveTo(-r, h - r + r * 0.75, 0, h + r * 0.45); p.quadraticCurveTo(r, h - r + r * 0.75, r, h - r); } else p.absarc(0, h - r, r, PI, 0, true);
    p.lineTo(r, y0); p.lineTo(-r, y0);
    s.holes.push(p);
  }
  extrude(key, s, d, o);
}
export const archShape = (w, h, shape = new THREE.Shape()) => {
  const r = w / 2; shape.moveTo(-r, 0); shape.lineTo(r, 0); shape.lineTo(r, h - r); shape.absarc(0, h - r, r, 0, PI, false); shape.lineTo(-r, 0); return shape;
};
export function rectShape(w, h) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0); return s; }
// polygon (array of [x,z]) extruded upward from y0 to y1 (walls and flat top); winding independent
export function prism(key, pts, y0, y1, o = {}) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
  for (const h of o.holes || []) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], -p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-PI / 2); g.translate(0, y0, 0); // shape y = -z; extrusion +z becomes up
  part(key, g, { ...o, holes: undefined });
}
// A roof of coppi over any footprint, courtyards too (the ring roof of the old town's blocks, src/buildings/roofs.js): every wall has a slope that rises to a ridge line half the wing's depth in,
// what is left between the ridge lines is closed at their height. y: the eave; o.pitch, o.max (the deepest slope), o.c tint, o.cap: material of the middle ('tile'), o.capC its tint. False when the outline cannot be inset.
export function tiledRoof(pts, y, o = {}) {
  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const rings = [pts, ...(o.holes || [])].map((p, i) => { const q = simplifyRing(p.map(v => [v[0], v[1]]), o.tol || 0.5); return (area(q) > 0) === (i === 0) ? q : q.reverse(); });
  const fit = fitRing(rings, o.max || 9), k = o.pitch || 0.36; if (!fit) { console.warn('[landmark] tiled roof does not fit'); return false; }
  const eave = o.eave ?? 0.4, out = insetRings(rings, -eave) || rings, ye = out === rings ? y : y - eave * k, H = (v) => y + v[2] * k;
  const pos = [], uv = [], put = (p, u, v) => { pos.push(p[0], p[1], p[2]); uv.push(u / 2.4, v / 2.4); };
  rings.forEach((P, r) => P.forEach((a, i) => {
    const n = P.length, j = (i + 1) % n, b = P[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    const q = [[out[r][i], ye], [out[r][j], ye], [fit.inner[r][j], H(fit.inner[r][j])], [fit.inner[r][i], H(fit.inner[r][i])]].map(([p, h]) => [p[0], h, p[1], (p[0] - a[0]) * ux + (p[1] - a[1]) * uz, Math.abs((p[1] - a[1]) * ux - (p[0] - a[0]) * uz) * Math.hypot(1, k)]);
    for (const t of [0, 2, 1, 0, 3, 2]) put(q[t], q[t][3], q[t][4]);
  }));
  const emit = (key, c) => { if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); part(key, g, { c, uv: 'keep', noao: true }); pos.length = uv.length = 0; };
  emit('tile', o.c || '#e4cabc');
  const v2 = (r) => r.map(p => new THREE.Vector2(p[0], p[1])), all = fit.inner.flat();
  for (const f of THREE.ShapeUtils.triangulateShape(v2(fit.inner[0]), fit.inner.slice(1).map(v2))) {
    let [a, b, c] = f.map(i => all[i]); if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) [a, b] = [b, a];
    for (const p of [a, b, c]) put([p[0], H(p), p[1]], p[0], p[1]);
  }
  emit(o.cap || 'tile', o.capC || o.c || '#e4cabc');
  return true;
}
// Plain shuttered windows for the walls of a palace that no photograph shows but the aerial has windows on: one small panel each, spaced along every edge of a footprint that is long enough.
// rows: [[y of the sill, height, width, 'arch'|undefined], ...] over y0; o.skip(i, a, b) leaves an edge plain, o.bay the spacing, o.c a tint
export function sideWindows(pts, y0, rows, o = {}) {
  defMat('sideWin', 128, 128, [1, 1], (g, w, h) => { for (const k of [0, 1]) { const x = k * 64; g.fillStyle = '#e6dac2'; g.fillRect(x, 0, 64, h); g.fillStyle = '#2b3230'; g.fillRect(x + 8, 9, 48, 113); g.fillStyle = k ? '#4a5a4c' : '#5c4636'; g.fillRect(x + 9, 10, 23, 111); g.fillRect(x + 33, 10, 22, 111);
    g.fillStyle = 'rgba(0,0,0,0.28)'; for (let y = 14; y < 118; y += 5) { g.fillRect(x + 12, y, 17, 2); g.fillRect(x + 36, y, 16, 2); } g.fillStyle = 'rgba(60,46,30,0.45)'; g.fillRect(x, 122, 64, 6); } });
  let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; });
  const sg = area > 0 ? -1 : 1, bay = o.bay || 3.6;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), n = Math.floor((l - 0.8) / bay); if (n < 1 || o.skip?.(i, a, b)) return;
    const M = frame((a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, -dz / l * sg, dx / l * sg);
    for (let k = 0; k < n; k++) for (const [y, hh, ww] of rows) panel('sideWin', ww, hh, { M: mul(M, tr((k + 0.5) * l / n - l / 2, y, 0.05)), uvk: [0.5, 1], uvo: [o.green ? 0.5 : 0, 0], c: o.c, noao: true });
  });
}
// pyramid roof on a w x d base (base-centred at p)
export function pyramid(key, w, d, h, o = {}) {
  const g = geo('pyr', () => { const c = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); c.rotateY(PI / 4); c.translate(0, 0.5, 0); return c; });
  part(key, g, { ...o, s: [w, h, d] });
}
// gable roof: two slabs (roofKey) plus the end triangles (wallKey), ridge along local z, base centred at the origin of M at height y
export function gable(roofKey, wallKey, M, w, d, y, rise, o = {}) {
  const ov = o.ov === undefined ? 0.5 : o.ov, run = w / 2 + ov, len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = o.th || 0.25;
  for (const sg of [-1, 1]) box(roofKey, len, th, d + ov * 2, { M, p: [sg * run / 2 + 0, y + rise / 2, -d / 2 * 0], rz: -sg * ang, c: o.c, noao: true, uv: 'world' });
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, rise); sh.lineTo(-w / 2, 0);
  for (const zz of [-d / 2, d / 2 - 0.3]) extrude(wallKey, sh, 0.3, { M, p: [0, y, zz], c: o.wc });
}


// Quad grid: P is rows (i) of points (j) [x,y,z]; each cell (i,j)-(i+1,j+1) becomes two flat-shaded triangles.
// o.wrap closes the j direction, o.flip reverses the winding, o.skip(i, j, a, b, c, d) drops a cell, uvf(i, j, p) -> [u, v].
export function gridMesh(key, P, uvf, o = {}) {
  const R = P.length, C = P[0].length, nc = o.wrap ? C : C - 1, pos = [], nor = [], uv = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const tri = (p, q, r, up, uq, ur) => {
    A.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); B.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]); N.crossVectors(A, B).normalize();
    for (const [pp, uu] of [[p, up], [q, uq], [r, ur]]) { pos.push(pp[0], pp[1], pp[2]); nor.push(N.x, N.y, N.z); uv.push(uu[0], uu[1]); }
  };
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < nc; j++) {
    const j1 = (j + 1) % C, a = P[i][j], b = P[i][j1], c = P[i + 1][j1], d = P[i + 1][j];
    if (o.skip && o.skip(i, j, a, b, c, d)) continue;
    const ua = uvf(i, j, a), ub = uvf(i, j + 1, b), uc = uvf(i + 1, j + 1, c), ud = uvf(i + 1, j, d);
    if (o.flip) { tri(a, c, b, ua, uc, ub); tri(a, d, c, ua, ud, uc); } else { tri(a, b, c, ua, ub, uc); tri(a, c, d, ua, uc, ud); }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  part(key, g, { uv: 'keep', ...o, skip: undefined });
}


// Rocky outcrop: a jittered frustum hanging below y=0 of the frame M (top ellipse rx x rz, widening by `spread` at depth `depth`).
// Used for cliff footings under buildings on hillsides; flat-shaded, textured with the (rock-like) material `key`.
export function crag(key, M, rx, rz, depth, o = {}) {
  const seg = o.seg || 14, rows = o.rows || 4, spread = o.spread || 1.5, seed = o.seed || 1, jit = o.jit === undefined ? 0.14 : o.jit;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, !o.cap), pos = g.attributes.position;   // o.cap closes the ends (a free-standing rock, seen from above too)
  for (let i = 0; i < pos.count; i++) {
    const y = 0.5 - pos.getY(i), a = Math.atan2(pos.getZ(i), pos.getX(i)), f = 1 + (spread - 1) * y;   // y: 0 at the top ring, 1 at the bottom
    const hubC = Math.hypot(pos.getX(i), pos.getZ(i)) < 1e-4;   // the centre of an end cap stays on the axis
    const n = hubC ? 1 : 1 + jit * (Math.sin(a * 3 + y * 5.1 + seed) * 0.6 + Math.sin(a * 7 + y * 2.3 + seed * 2.1) * 0.4) * Math.min(1, y * 3) + (o.rough || 0) * (Math.sin(a * 11 + y * 17 + seed * 3.7) * 0.5 + Math.sin(a * 5 - y * 9 + seed) * 0.5);
    pos.setXYZ(i, hubC ? 0 : Math.cos(a) * rx * f * n, (pos.getY(i) - 0.5) * depth, hubC ? 0 : Math.sin(a) * rz * f * n);
  }
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  const tm = DEFS[key].texM;
  part(key, ng, { M, uv: 'keep', uvk: [PI * (rx + rz) * (1 + spread) / 2 / tm[0], depth / tm[1]], c: o.c, noao: o.noao });
}

// ---------- frames ----------
export const mul = (a, b) => new THREE.Matrix4().multiplyMatrices(a, b);
export const tr = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
export const rotY = (a) => new THREE.Matrix4().makeRotationY(a);
// origin (x,y,z); local +z points along (nx,nz), local +x is to the right when looking at the front from outside (towards -z)
export function frame(x, y, z, nx, nz) { const m = new THREE.Matrix4().makeRotationY(Math.atan2(nx, nz)); m.setPosition(x, y, z); return m; }

// ====================================================================================================
// footprints
// ====================================================================================================
export const pairsOf = (flat) => { const o = []; for (let i = 0; i < flat.length; i += 2) o.push([flat[i], flat[i + 1]]); return o; };
export const centroid = (pts) => { let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length]; };
// minimum-area bounding rectangle: { cx, cz, ux, uz (long axis unit vector), w (along u), d (along v), vx, vz }
export function obb(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(ang), s = Math.sin(ang);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of pts) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) best = { A, c, s, u0, u1, v0, v1 };
  }
  let { c, s, u0, u1, v0, v1 } = best, w = u1 - u0, d = v1 - v0, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  let ux = c, uz = s;
  if (d > w) { [w, d] = [d, w]; ux = -s; uz = c; }  // make u the long axis
  return { cx: cu * c - cv * s, cz: cu * s + cv * c, ux, uz, vx: -uz, vz: ux, w, d };
}
// a frame for a footprint: front normal chosen from the box axes closest to (hx, hz); returns { M, nx, nz, w (across the front), d (depth), cx, cz }
export function facing(ob, hx, hz) {
  let best = null;
  for (const [nx, nz, w, d] of [[ob.ux, ob.uz, ob.d, ob.w], [-ob.ux, -ob.uz, ob.d, ob.w], [ob.vx, ob.vz, ob.w, ob.d], [-ob.vx, -ob.vz, ob.w, ob.d]]) {
    const dot = nx * hx + nz * hz; if (!best || dot > best.dot) best = { nx, nz, w, d, dot };
  }
  return best;
}
export const gAt = (x, z) => groundY(x, z);
export function groundRange(pts) { let lo = 1e9, hi = -1e9, sum = 0; for (const p of pts) { const y = groundY(p[0], p[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); sum += y; } return { lo, hi, avg: sum / pts.length }; }
// footprint corners of a w x d box in the frame at (cx,cz) facing (nx,nz)
export function boxPts(cx, cz, nx, nz, w, d, dz = 0) {
  const rx = nz, rz = -nx, o = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.push([cx + rx * a * w / 2 + nx * (b * d / 2 + dz), cz + rz * a * w / 2 + nz * (b * d / 2 + dz)]);
  return o;
}
// wall collision segments [x0,z0,x1,z1] for a polygon ring (closed)
export const ringSegs = (pts, skip) => { const o = []; for (let i = 0; i < pts.length; i++) { if (skip && skip(i)) continue; const a = pts[i], b = pts[(i + 1) % pts.length]; o.push([a[0], a[1], b[0], b[1]]); } return o; };

// ====================================================================================================
// painters
// ====================================================================================================
export const RNG = (seed) => rng(seed);
export function streaks(g, w, h, n, seed, alpha, len, col = '30,22,14') {
  const r_ = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r_() * w, y = r_() * h, l = len * (0.4 + r_()), ww = 1 + r_() * 4;
    const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(${col},${alpha})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x, y, ww, l);
  }
}
const shade = (hex, k) => { _c.set(hex); return '#' + new THREE.Color(Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k)).getHexString(); };
// ashlar blocks; the canvas covers tw x th metres
export function paintAshlar(g, w, h, tw, th, course, block, base, joint, seed, jointW = 2, vary = 0.07) {
  const r_ = rng(seed), pm = w / tw, rows = Math.max(1, Math.round(th / course));
  g.fillStyle = joint; g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    const y0 = j * course * (h / th), hh = course * (h / th);
    let x = -r_() * block * pm;
    while (x < w) {
      const bw = block * pm * (0.7 + r_() * 0.6), k = 1 + (r_() - 0.5) * 2 * vary;
      g.fillStyle = shade(base, k); g.fillRect(x + jointW / 2, y0 + jointW / 2, bw - jointW, hh - jointW);
      x += bw;
    }
  }
  noiseDots(g, w, h, w * h / 140, 1.6, seed + 7, ['rgba(60,45,30,0.10)', 'rgba(255,240,210,0.07)']);
}

// Facade painter. The canvas covers Wm x Hm metres (x from the left edge, y up from the base).
// c: base, ashlar {base,joint,course,block,seed}, trim, glass, shut, bands [{y,h,c}], plinth {h,c}, pil {xs,w,c},
//    rows [{y0,y1,xs|n,m(margin),w,kind:'rect'|'arch'|'point'|'oculus'|'door',ped,sill,shut,glass}], grime, seed
export function paintFacade(g, W, H, Wm, Hm, c) {
  const sx = W / Wm, sy = H / Hm, X = (s) => s * sx, Y = (y) => H - y * sy, r_ = rng(c.seed || 7);
  g.fillStyle = c.base || '#d8c9a8'; g.fillRect(0, 0, W, H);
  if (c.ashlar) { const a = c.ashlar; paintAshlar(g, W, H, Wm, Hm, a.course || 0.45, a.block || 1, a.base, a.joint, a.seed || 3, a.jw || 2, a.vary || 0.06); }
  else noiseDots(g, W, H, W * H / 90, 2, (c.seed || 7) + 1, ['rgba(110,85,55,0.07)', 'rgba(255,255,255,0.07)']);
  if (c.plinth) { g.fillStyle = c.plinth.c; g.fillRect(0, Y(c.plinth.h), W, c.plinth.h * sy); }
  for (const b of c.bands || []) { g.fillStyle = b.c; g.fillRect(0, Y(b.y + b.h), W, b.h * sy); g.fillStyle = 'rgba(30,20,10,0.25)'; g.fillRect(0, Y(b.y), W, 1.5); }
  if (c.pil) for (const x of c.pil.xs) { g.fillStyle = c.pil.c; g.fillRect(X(x - c.pil.w / 2), 0, c.pil.w * sx, H); g.fillStyle = 'rgba(30,20,10,0.18)'; g.fillRect(X(x + c.pil.w / 2), 0, 1.5, H); }
  const win = (cx, y0, y1, w, kind, row) => {
    const fr = row.fr === undefined ? 0.16 : row.fr, glass = row.glass || c.glass || '#2b3342', trim = row.trim || c.trim || '#e8dcc0';
    const left = cx - w / 2, hh = y1 - y0;
    const path = (ex) => {
      const l = left - ex, rr = left + w + ex, t = y1 + ex, b = y0 - ex;
      g.beginPath(); g.moveTo(X(l), Y(b));
      if (kind === 'arch' || kind === 'point') {
        const rad = (w / 2 + ex);
        g.lineTo(X(l), Y(t - rad));
        if (kind === 'arch') g.arc(X(cx), Y(t - rad), rad * sx, PI, 0); else { g.quadraticCurveTo(X(l), Y(t - rad * 0.3), X(cx), Y(t + rad * 0.25)); g.quadraticCurveTo(X(rr), Y(t - rad * 0.3), X(rr), Y(t - rad)); }
        g.lineTo(X(rr), Y(b));
      } else if (kind === 'oculus') { g.arc(X(cx), Y((y0 + y1) / 2), (w / 2 + ex) * sx, 0, 2 * PI); }
      else { g.lineTo(X(l), Y(t)); g.lineTo(X(rr), Y(t)); g.lineTo(X(rr), Y(b)); }
      g.closePath();
    };
    if (row.ped && kind === 'rect') { g.fillStyle = trim; g.beginPath(); g.moveTo(X(left - fr - 0.15), Y(y1 + fr)); g.lineTo(X(cx), Y(y1 + fr + 0.55)); g.lineTo(X(left + w + fr + 0.15), Y(y1 + fr)); g.fill(); }
    if (fr > 0) { path(fr); g.fillStyle = trim; g.fill(); }
    path(0); g.fillStyle = glass; g.fill();
    g.save(); path(0); g.clip();
    const gr = g.createLinearGradient(0, Y(y1), 0, Y(y0)); gr.addColorStop(0, 'rgba(160,185,210,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = gr; g.fillRect(X(left), Y(y1 + 1), w * sx, (hh + 1) * sy);
    if (row.shut === 'open' || (row.shut && c.shut)) { g.fillStyle = c.shut || '#4c5c51'; g.fillRect(X(left), Y(y1), w * sx * 0.5, hh * sy); g.fillRect(X(cx), Y(y1), w * sx * 0.5, hh * sy); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let yy = y0; yy < y1; yy += 0.12) g.fillRect(X(left), Y(yy), w * sx, 1); }
    else if (kind !== 'oculus') { g.fillStyle = 'rgba(15,12,10,0.7)'; g.fillRect(X(cx) - 1, Y(y1), 2, hh * sy); g.fillRect(X(left), Y(y0 + hh * 0.62), w * sx, 2); }
    g.restore();
    if (row.sill !== false && kind !== 'oculus') { g.fillStyle = trim; g.fillRect(X(left - 0.12), Y(y0), (w + 0.24) * sx, 0.14 * sy); }
    if (row.balc) { g.fillStyle = '#2a2a30'; g.fillRect(X(left - 0.3), Y(y0 + 0.95), (w + 0.6) * sx, 2); for (let k = 0; k <= 8; k++) g.fillRect(X(left - 0.3 + k * (w + 0.6) / 8), Y(y0 + 0.95), 1.5, 0.95 * sy); g.fillRect(X(left - 0.4), Y(y0), (w + 0.8) * sx, 0.12 * sy); }
  };
  for (const row of c.rows || []) {
    let xs = row.xs;
    if (!xs) { xs = []; const m = row.m === undefined ? 0.8 : row.m, n = row.n; for (let i = 0; i < n; i++) xs.push(n === 1 ? Wm / 2 : m + (Wm - 2 * m) * i / (n - 1)); }
    for (const x of xs) {
      if (row.kind === 'door') {
        const w = row.w, h = row.y1 - row.y0; g.fillStyle = c.trim || '#e8dcc0'; g.fillRect(X(x - w / 2 - 0.2), Y(row.y1 + 0.2), (w + 0.4) * sx, (h + 0.2) * sy);
        g.fillStyle = row.glass || '#1e1a18'; g.beginPath(); g.moveTo(X(x - w / 2), Y(row.y0)); g.lineTo(X(x - w / 2), Y(row.y1 - w / 2)); g.arc(X(x), Y(row.y1 - w / 2), w / 2 * sx, PI, 0); g.lineTo(X(x + w / 2), Y(row.y0)); g.fill();
      } else win(x, row.y0, row.y1, row.w, row.kind || 'rect', row);
    }
  }
  if (c.grime !== 0) {
    streaks(g, W, H, 30, (c.seed || 7) + 2, 0.10, 90);
    const gb = g.createLinearGradient(0, H, 0, H - 3 * sy); gb.addColorStop(0, 'rgba(25,20,14,0.32)'); gb.addColorStop(1, 'rgba(25,20,14,0)'); g.fillStyle = gb; g.fillRect(0, H - 3 * sy, W, 3 * sy);
  }
}

// ====================================================================================================
// shared materials (defined once)
// ====================================================================================================
// Wrap the outer patches of limewash or natural colour over the tile edges.
// Fade to the same hue at zero alpha, avoiding dark rings on pale stone.
function mottling(g, w, h, seed, dark, light) {
  const r = rng(seed);
  for (let i = 0; i < 13; i++) {
    const radius = (.09 + r() * .22) * w;
    const cx = r() * w, cy = r() * h, colour = i & 1 ? dark : light;
    for (let x = cx + radius > w ? cx - w : cx; x < w + radius; x += w) {
      for (let y = cy + radius > h ? cy - h : cy; y < h + radius; y += h) {
        const wash = g.createRadialGradient(x, y, 0, x, y, radius);
        wash.addColorStop(0, colour);
        wash.addColorStop(1, colour.slice(0, 7) + '00');
        g.fillStyle = wash;
        g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }
  }
}

export function roofCoppi(g, w, h) {   // weathered sandy orange coppi, in rows every 40 cm
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = '#d39a6c'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 21.34) { const t = r(), c = g.createLinearGradient(x, 0, x + 16, 0); c.addColorStop(0, '#94603f'); c.addColorStop(.4, t < .3 ? '#e3b387' : t < .7 ? '#dba274' : '#cd9266'); c.addColorStop(.7, '#d59d70'); c.addColorStop(1, '#94603f'); g.fillStyle = c; g.fillRect(x, y, 16, 22); g.fillStyle = 'rgba(92,52,30,0.5)'; g.fillRect(x + 1, y + 19, 14, 2); }
}

function foldedMetal(g, w, h) {
  g.fillStyle = '#a9aca4'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) {
    const joint = g.createLinearGradient(x, 0, x + 32, 0);
    joint.addColorStop(0, '#d4d8cf');
    joint.addColorStop(.05, '#949b94');
    joint.addColorStop(.09, '#747971');
    joint.addColorStop(.22, '#a6aaa3');
    joint.addColorStop(.84, '#b5b9af');
    joint.addColorStop(1, '#989d95');
    g.fillStyle = joint; g.fillRect(x, 0, 32, h);
    for (let y = x % 64; y < h; y += 64) {
      g.fillStyle = '#f8fff373'; g.fillRect(x + 3, y, 29, 1);
      g.fillStyle = '#3e494750'; g.fillRect(x + 3, y + 1, 29, 2);
    }
  }
  streaks(g, w, h, 12, 342, .11, 58, '38,63,55');
  noiseDots(g, w, h, 168, 2.5, 341, ['#3c463c24', '#fffff524']);
}

function paleMarble(g, w, h) {
  g.fillStyle = '#e4e0d4'; g.fillRect(0, 0, w, h);
  mottling(g, w, h, 332, '#786c6327', '#fffef77a');
  // Short mineral veins, with a pale calcite edge, continue through each repeat.
  const r = rng(331);
  for (const [y, drift] of [[17, -6], [39, 10], [97, 18]]) {
    g.beginPath(); g.moveTo(0, y);
    for (let x = 8; x < w; x += 8) g.lineTo(x, y + Math.sin(x * PI / 64) * drift + (r() - .5) * 11);
    g.lineTo(w, y);
    g.strokeStyle = '#fffdf557'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#60554d39'; g.lineWidth = 1; g.stroke();
  }
  noiseDots(g, w, h, 128, 2, 333, ['#69635921', '#fffffa27']);
}

// Short, fractured beds and vertical joints in the exposed limestone around
// Monte Pellegrino. Broken edges keep the crags distinct from coursed masonry.
function limestone(g, w, h) {
  g.fillStyle = '#bcb3a0'; g.fillRect(0, 0, w, h);
  mottling(g, w, h, 380, '#5e594759', '#f9f2d95f');
  const r = rng(381);
  for (let i = 0; i < 36; i++) {
    const x = r() * 192, y = 10 + r() * 209, length = 12 + r() * 51;
    const rise = (r() - .65) * 16;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + length * .3, y + rise * .6);
    g.lineTo(x + length * .48, y + rise - 3);
    g.lineTo(x + length, y + rise);
    g.lineTo(x + length * .73, y + rise + 5);
    g.lineTo(x + length * .25, y + 6 + r() * 9);
    g.fillStyle = i % 3 ? '#52413250' : '#ffefc965'; g.fill();
    g.strokeStyle = '#44372834'; g.lineWidth = 1; g.stroke();
    if (!(i % 3)) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 11);
      g.lineTo(x + 1, y + 19); g.lineTo(x + 7, y + 26);
      g.strokeStyle = '#43352b77'; g.lineWidth = 2; g.stroke();
    }
  }
  for (const [y, rise] of [[19, 5], [61, 12], [84, 9], [153, -10], [188, 7], [224, 12]]) {
    g.beginPath(); g.moveTo(0, y);
    for (let x = 16; x < w; x += 16) {
      const slope = Math.sin(x * 2 * PI / w) * rise;
      g.lineTo(x, y + slope + 12 * (r() - .5));
    }
    g.lineTo(w, y);
    g.strokeStyle = '#fff1cc63'; g.lineWidth = 6; g.stroke();
    g.strokeStyle = '#42362669'; g.lineWidth = 2; g.stroke();
  }
  noiseDots(g, w, h, 765, 4, 382, ['#3c342c50', '#d7cdb951', '#78706040']);
}

let SHARED = false;
export function initShared() {
  if (SHARED) return; SHARED = true;
  defMat('tufa', 256, 256, [3.3, 3.3], (g, w, h) => paintAshlar(g, w, h, 3.3, 3.3, 0.55, 1.2, '#e6d7ae', '#b9a780', 311, 1.2, 0.05));
  defMat('stone', 256, 256, [3.2, 3.2], (g, w, h) => paintAshlar(g, w, h, 3.2, 3.2, 0.45, 1.0, '#a29a8c', '#6d665a', 312, 1.5, 0.09));
  defMat('plaster', 128, 128, [4, 4], (g, w, h) => {
    g.fillStyle = '#e6dac8'; g.fillRect(0, 0, w, h);
    mottling(g, w, h, 320, '#8c694735', '#fff7dcb0');
    noiseDots(g, w, h, 235, 2.5, 321, ['#785a3c1e', '#ffffff30']);
    streaks(g, w, h, 14, 322, .09, 60);
  });
  defMat('marble', 128, 128, [3, 3], paleMarble);
  defMat('tile', 128, 128, [2.4, 2.4], roofCoppi);
  defMat('lead', 128, 128, [3, 3], foldedMetal);
  defMat('red', 128, 128, [2.5, 2.5], (g, w, h) => {
    g.fillStyle = '#b4655d'; g.fillRect(0, 0, w, h);
    mottling(g, w, h, 360, '#5c301f37', '#f0a6813e');
    streaks(g, w, h, 17, 362, .095, 45, '79,38,28');
    noiseDots(g, w, h, 310, 2.6, 361, ['#783c3c3b', '#dc96823a', '#5a3c322b']);
  });
  defMat('earth', 128, 128, [4, 4], (g, w, h) => {
    g.fillStyle = '#a79a7e'; g.fillRect(0, 0, w, h);
    mottling(g, w, h, 370, '#583f2246', '#ffe4ae54');
    const r = rng(372);
    for (let i = 0; i < 42; i++) {
      const x = r() * w, y = r() * h, size = 1 + r() * 4;
      g.fillStyle = '#49331d7a'; g.fillRect(x, y + 1, size, 2);
      g.fillStyle = '#fff2c983'; g.fillRect(x, y, size * .8, 1.5);
    }
    noiseDots(g, w, h, 305, 2.8, 371, ['#503c2844', '#dcc8a04f']);
  });
  defMat('rock', 256, 256, [6, 6], limestone);
  defMat('flat', 0, 0, [1, 1], null);
  defMat('dark', 0, 0, [1, 1], null, { roughness: 1 });
  defMat('bronze', 0, 0, [1, 1], null, { roughness: 0.6, metalness: 0 });
  defMat('glass', 0, 0, [1, 1], null, { roughness: 0.25, metalness: 0 });
  defMat('rail', 64, 64, [1, 1], (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#2a2a30'; g.fillRect(0, 2, w, 5); g.fillRect(0, h - 6, w, 5); for (let x = 4; x < w; x += 16) g.fillRect(x, 0, 3, h); }, { alphaTest: 0.5, side: THREE.DoubleSide, noShadow: true });
  defMat('balus', 64, 64, [1, 1], (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#e4e0d3'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 8, w, 8); for (let x = 0; x < w; x += 16) { g.fillRect(x + 4, 9, 8, h - 17); g.fillRect(x + 2, 22, 12, 8); g.fillRect(x + 2, 38, 12, 6); } }, { alphaTest: 0.5, side: THREE.DoubleSide });
  defMat('cren', 64, 32, [1.6, 0.8], (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, 8, w, h - 8); g.clearRect(32, 8, 32, 16); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 8, w, 2); }, { alphaTest: 0.5, side: THREE.DoubleSide });
  defMat('palm', 64, 64, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#4f7a3a'; g.strokeStyle = '#3d6a2c'; g.lineWidth = 1.5;
    for (let a = -1.2; a <= 1.2; a += 0.3) { g.beginPath(); g.moveTo(32, 62); g.quadraticCurveTo(32 + a * 20, 20, 32 + a * 30, 14 + Math.abs(a) * 14); g.stroke(); }
  }, { alphaTest: 0.4, side: THREE.DoubleSide, noShadow: true });
}


// A plain building shell: footprint prism (wall texture wallKey) with a flat roof cap and a cornice round every edge;
// o.lo adds a stone foundation down to that level, o.cornice false skips the cornice, o.roof sets the cap colour, o.cc the cornice colour.
export function shell(wallKey, pts, holes, y0, H, o = {}) {
  if (o.lo !== undefined && o.lo < y0) prism('stone', pts, o.lo, y0, { holes, c: '#a89c88' });
  prism(wallKey, pts, y0, y0 + H, { holes });
  prism('flat', pts, y0 + H, y0 + H + 0.15, { holes, c: o.roof || '#8f8a82' });
  if (o.cornice === false) return;
  for (let i = 0; i < pts.length; i++) {
    const A = pts[i], B = pts[(i + 1) % pts.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); if (l < 1.2) continue;
    bx('flat', frame((A[0] + B[0]) / 2, y0 + H - 0.45, (A[1] + B[1]) / 2, -dz / l, dx / l), -l / 2, l / 2, 0, 0.8, -0.5, 0.5, { c: o.cc || '#e2d2b4' });
  }
}

// ---------- ornaments ----------
// crenellation panel along local x (centred), standing on y=0 of M, len x 0.8 m tall
export function crenel(M, len, o = {}) { panel('cren', len, 0.8, { M, uvk: [len / 1.6, 1], ...o }); }
export function balus(M, len, h, o = {}) { panel('balus', len, h, { M, uvk: [len / h, 1], ...o }); }
export function rail(M, len, h, o = {}) { panel('rail', len, h, { M, uvk: [len / 0.5 * 0.5, 1], ...o }); }
// small robed statue standing on y=0 in frame M; total height h
export function statue(key, M, h, o = {}) {
  const c = o.c || '#d6d2c4', k = h, na = !!o.noao;
  lathe(key, [[0, 0], [0.23 * k, 0], [0.24 * k, 0.12 * k], [0.19 * k, 0.45 * k], [0.15 * k, 0.62 * k], [0.19 * k, 0.7 * k], [0.08 * k, 0.74 * k], [0.04 * k, 0.77 * k]], 8, { M, c, noao: na });
  box(key, 0.42 * k, 0.1 * k, 0.17 * k, { M, p: [0, 0.62 * k, 0], c, noao: na });
  sphere(key, 0.075 * k, { M, p: [0, 0.84 * k, 0.005 * k], c, seg: 6, noao: na });
  box(key, 0.07 * k, 0.3 * k, 0.08 * k, { M, p: [0.22 * k, 0.4 * k, 0.04 * k], rz: 0.12, c, noao: na });
  box(key, 0.07 * k, 0.3 * k, 0.08 * k, { M, p: [-0.22 * k, 0.4 * k, 0.04 * k], rz: -0.12, c, noao: na });
}
// bronze horse in profile facing +z, 1 unit ~ body length 2.2 m at s=1
export function horse(M, s = 1, o = {}) {
  const k = 'bronze', c = o.c || '#4d5a45', n = true;
  box(k, 0.55 * s, 0.6 * s, 1.3 * s, { M, p: [0, 0.8 * s, 0], c, noao: n });
  box(k, 0.35 * s, 0.9 * s, 0.4 * s, { M, p: [0, 1.15 * s, 0.7 * s], rx: -0.5, c, noao: n });
  box(k, 0.22 * s, 0.3 * s, 0.6 * s, { M, p: [0, 1.95 * s, 0.9 * s], rx: -1.0, c, noao: n });
  for (const [x, z, rr] of [[-0.18, 0.5, 0], [0.18, 0.5, 0], [-0.18, -0.5, 0], [0.18, -0.5, 0]]) box(k, 0.13 * s, 0.85 * s, 0.14 * s, { M, p: [x * s, 0, z * s], rx: o.rear ? -0.3 : 0.08 + rr, c, noao: n });
  if (o.rear) { /* rearing: front legs raised handled by caller rotation */ }
  box(k, 0.1 * s, 0.1 * s, 0.7 * s, { M, p: [0, 0.95 * s, -0.8 * s], rx: 0.9, c, noao: n });
}
// palm: slim trunk plus crossed frond cards
// A palm in a landmark is not baked into the model any more: it is noted here and leaves with the model's group (userData.palms, nine numbers each: x, y, z, trunk height, yaw), and the tile
// plants it with the species shapes and the three levels of every other tree (src/city/world.js, src/props/props.js).
let PALMS = [];
export function palm(x, y, z, h = 9, o = {}) { PALMS.push(x, y, z, h, o.r || 0); }
// A cypress in a landmark goes the same way: a row of the tile's trees (userData.trees, nine numbers as t.woodTrees: species, x, y, z, yaw, scale, tint r, g, b), so it has the three levels,
// the culling, the shadow and the trunk to bump into of every other tree. h: its height in metres, r: the crown's radius (the slim shape under 2.95 m at 17 m of height, the broad one over), c: a THREE.Color tint
let TREES = [];
export function cypress(x, y, z, h = 17, r = 2.6, yaw = 0, c = null) { const k = h / 17; TREES.push(r / k < 2.95 ? 8 : 9, x, y, z, yaw, k, c ? c.r : 1, c ? c.g : 1, c ? c.b : 1); }
// Any tree of the tile's own species in a landmark (species 0 Aleppo pine, 1 stone pine, 2 holm oak, 3 holm oak b, 10 ficus; scale 1 is the tile's tree): same row format as cypress above
export function wood(sp, x, y, z, yaw = 0, k = 1, c = null) { TREES.push(sp, x, y, z, yaw, k, c ? c.r : 1, c ? c.g : 1, c ? c.b : 1); }
export function ensureTrunk() { defMat('trunk', 32, 32, [1.2, 1.2], (g, w, h) => { g.fillStyle = '#7a6448'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,30,20,.5)'; for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 1.5); }); }
