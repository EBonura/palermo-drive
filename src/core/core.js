// Shared data access, terrain lookup and geometry helpers. Owned by the core; modules import from here.
import { rasterBits, maskLookup } from './raster-bits.js';
import * as THREE from 'three';
import { sliceOver } from './slice.js';

export const D = window.PALERMO_DATA;
export const FLOOR = 3.4, BAY = 3.6, TEX_FLOORS = 8;
export const LAT0 = 38.11572, LON0 = 13.36126;
export const KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KZ = 110540;
export const proj = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];


// ---------- terrain lookup ----------
// "near" is the lidar DTM around the playable area, "far" the coarse hills around the Conca d'Oro.
// Until the lidar terrain is baked, the near area is flat and buildings use relative heights.
export const HAS_NEAR = !!D.near;
export const NEAR = HAS_NEAR
  ? { x0: D.near.x0, z0: D.near.z0, x1: D.near.x0 + (D.near.nx - 1) * D.near.s, z1: D.near.z0 + (D.near.nz - 1) * D.near.s }
  : { x0: D.bounds[0] - 300, z0: D.bounds[1] - 300, x1: D.bounds[2] + 300, z1: D.bounds[3] + 300 };

function sampler(g) {
  return (x, z) => {
    const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.s));
    const fz = Math.max(0, Math.min(g.nz - 1.001, (z - g.z0) / g.s));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, h = g.h, n = g.nx;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
}
export const nearH = HAS_NEAR ? sampler(D.near) : () => 0;
export const farH = D.far ? sampler(D.far) : () => 0;
export const inNear = (x, z) => x >= NEAR.x0 && x <= NEAR.x1 && z >= NEAR.z0 && z <= NEAR.z1;
// World streaming (src/city/world.js): hooks.ground(x, z) answers from the loaded tiles' near grids and the
// whole-city far grid, or returns undefined to fall through to the baked centro data below. hooks.bounds is the driveable box.
export const WORLD = true; // the whole city always streams in tiles (kept for modules that still read it)
export const hooks = { ground: null, bounds: D.bounds, level: null, fall: null, breakFence: null, tick: null, plunge: null, cutPieces: null, inCut: null, prep: null, prepOne: null, initTex: null };   // level(x, z, yRef): deck or tunnel floor under a car (src/roads/bridges.js); fall(car, ball): jump-spot tick; plunge(car, ball): the sphere model's last word on the ball (src/events/discarica.js: the lapa goes over the rim of the landfill pit); cutPieces, inCut: a triangle split along the walls of the tunnels' cuttings, a point inside one (src/roads/bridges.js)
export const groundY = (x, z) => {
  if (hooks.ground) { const y = hooks.ground(x, z); if (y !== undefined) return y; }
  return inNear(x, z) ? nearH(x, z) : farH(x, z);
};


// ---------- geometry helpers ----------
// A growing Float32Array: geometry is written a vertex at a time into one of these instead of a JS array of doubles that is copied every time it doubles and once more at the end (most of the garbage of the tile building).
export class Grow {
  constructor(cap = 256) { this.a = new Float32Array(cap); this.length = 0; }
  room(n) { if (this.length + n > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.length + n)); b.set(this.a.subarray(0, this.length)); this.a = b; } }
  push(x) { this.room(1); this.a[this.length++] = x; }
  push2(x, y) { this.room(2); const a = this.a, l = this.length; a[l] = x; a[l + 1] = y; this.length = l + 2; }
  push3(x, y, z) { this.room(3); const a = this.a, l = this.length; a[l] = x; a[l + 1] = y; a[l + 2] = z; this.length = l + 3; }
  done() { return this.a.slice(0, this.length); }
}
export class Buf {
  constructor() { this.p = new Grow(); this.n = new Grow(); this.c = new Grow(); this.uv = new Grow(); }
  v(x, y, z, nx, ny, nz, col, u = 0, w = 0, k = 1) {
    this.p.push3(x, y, z); this.n.push3(nx, ny, nz);
    this.c.push3(col.r * k, col.g * k, col.b * k); this.uv.push2(u, w);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.done(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.done(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.done(), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.done(), 2));
    return new THREE.Mesh(g, mat);
  }
}

// Buf without the garbage, for the big street layers: a plain array grown by push leaves its old copies behind on every doubling, and a tile has hundreds of thousands of numbers
export class FBuf {
  constructor() { this.cap = 1024; this.n = 0; this.p = new Float32Array(3072); this.nr = new Float32Array(3072); this.c = new Float32Array(3072); this.uv = new Float32Array(2048); }
  v(x, y, z, nx, ny, nz, col, u = 0, w = 0, k = 1) {
    if (this.n === this.cap) { const c = this.cap *= 2, f = (a, m) => { const b = new Float32Array(c * m); b.set(a); return b; }; this.p = f(this.p, 3); this.nr = f(this.nr, 3); this.c = f(this.c, 3); this.uv = f(this.uv, 2); }
    const i = this.n++, a = i * 3, b = i * 2, P = this.p, N = this.nr, C = this.c;
    P[a] = x; P[a + 1] = y; P[a + 2] = z; N[a] = nx; N[a + 1] = ny; N[a + 2] = nz; C[a] = col.r * k; C[a + 1] = col.g * k; C[a + 2] = col.b * k; this.uv[b] = u; this.uv[b + 1] = w;
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nr.slice(0, n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    return new THREE.Mesh(g, mat);
  }
}

// Exactly equal vertices shared through an index: the same triangles in the same order with the same values, but the GPU shades each vertex once instead of three or six times, and the vertex buffers shrink.
// Only for float attributes (anything else is left alone); bit for bit, no tolerance. Fast enough for a tile's geometry: an open hash table over the raw words, no strings.
export function weld(g) {
  const job = weldSteps(g);
  while (!job.next().done) {}
  return g;
}

// Flat faces often get opposite signs of zero from the normal cross
// product. They shade identically. Canonicalise only model normals and
// leave the exact, general-purpose weld (including positions) untouched.
export function weldModel(g) {
  if (g.index) return g;
  const n = g.attributes.normal?.array;
  if (n) for (let i = 0; i < n.length; i++) if (n[i] === 0) n[i] = 0;
  const job = weldSteps(g, true);
  while (!job.next().done) {}
  return g;
}

// The triangle list a welded geometry came from, number for number (a normal's -0 is 0): the index has one entry per vertex of the list, in its order.
export function unweld(g) {
  if (!g.index) return g;
  const index = g.index.array, out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    if (a.isInstancedBufferAttribute) continue;   // (one per vehicle, not per vertex)
    const s = a.itemSize, src = a.array, dst = new src.constructor(index.length * s);
    for (let i = 0; i < index.length; i++) for (let j = 0, v = index[i] * s; j < s; j++) dst[i * s + j] = src[v + j];
    out.setAttribute(name, new THREE.BufferAttribute(dst, s, a.normalized));
  }
  return out;
}

// Big coastal meshes can span several frames. Publish the new buffers only
// after all attributes and indices have been remapped.
export function* weldSteps(g, model = false) {
  const names = Object.keys(g.attributes), n = g.attributes.position.count, A = names.map(k => g.attributes[k]), old = g.index ? g.index.array : null;
  if (n < 12 || A.some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.count !== n ||
    (!(a.array instanceof Float32Array) && !(model && a.array instanceof Uint8Array)))) return g;
  const W = A.map(a => a.array instanceof Uint8Array ? a.array : new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length)), S = A.map(a => a.itemSize), m = A.length;
  // At most half full, without a 256 KiB minimum for tiny meshes.
  let bits = 5; while ((1 << bits) < n * 2) bits++;
  const size = 1 << bits, mask = size - 1, table = new Int32Array(size).fill(-1), map = new Uint32Array(n), keep = new Uint32Array(n);
  const standard = m === 4 && S[0] === 3 && S[1] === 3 && S[2] === 2 && S[3] === 3;
  const parked = model && (m === 5 || (m === 6 && S[5] === 4)) && S[0] === 3 && S[1] === 3 && S[2] === 1 && S[3] === 3 && S[4] === 2;
  const weldBatch = standard ? weldLandmarkRange : parked ? weldVehicleRange : weldRange;
  let u = 0;
  for (let i = 0; i < n; i += 2048) {
    u = weldBatch(i, Math.min(i + 2048, n), u, W, S, table, mask, keep, map);
    if (i + 2048 < n && sliceOver()) yield;
  }
  // Without an input index, map already contains the final draw order.
  // Only narrow it if the welded mesh fits a 16-bit index.
  if (n > 2048 && sliceOver()) yield;
  const idx = old ? (u < 65536 ? new Uint16Array(old.length) : new Uint32Array(old.length))
                  : (u < 65536 ? new Uint16Array(map) : map);
  if (old) for (let start = 0; start < old.length; start += 8192) {
    const end = Math.min(start + 8192, old.length);
    for (let i = start; i < end; i++) idx[i] = map[old[i]];
    if (old.length > 8192 && sliceOver()) yield;
  }
  const attrs = [];
  for (let k = 0; k < m; k++) {
    const a = A[k], s = S[k], src = a.array, dst = new src.constructor(u * s);
    for (let start = 0; start < u; start += 4096) {
      const end = Math.min(start + 4096, u);
      copyVertices(src, dst, keep, s, start, end);
      if (end < u && sliceOver()) yield;
    }
    attrs.push(new THREE.BufferAttribute(dst, s, a.normalized));
    if (u > 8192 && sliceOver()) yield;
  }
  for (let k = 0; k < m; k++) g.setAttribute(names[k], attrs[k]);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// The common 2D and 3D attributes have a fixed stride. Keep this loop
// outside the generator and leave arbitrary custom attributes supported.
function copyVertices(src, dst, keep, size, start, end) {
  if (size === 3) {
    for (let i = start, p = start * 3; i < end; i++, p += 3) {
      const q = keep[i] * 3;
      dst[p] = src[q]; dst[p+1] = src[q+1]; dst[p+2] = src[q+2];
    }
  } else if (size === 2) {
    for (let i = start, p = start * 2; i < end; i++, p += 2) {
      const q = keep[i] * 2;
      dst[p] = src[q]; dst[p+1] = src[q+1];
    }
  } else {
    for (let i = start; i < end; i++) {
      const q = keep[i] * size, p = i * size;
      for (let j = 0; j < size; j++) dst[p+j] = src[q+j];
    }
  }
}

// The terrain grid already shares its corners. Only the appended pieces
// of a cutting repeat vertices. Compare all float bits, including normals,
// tint and interpolated surface masks, then compact that suffix in place.
export function* compactCut(A, sizes, first, indices) {
  const count = A[0].length / sizes[0] - first;
  if (count < 2) return first + count;
  const words = A.map((a, k) => new Uint32Array(a.buffer, a.byteOffset + 4 * first * sizes[k], count * sizes[k]));
  let capacity = 4;
  while (capacity < count * 2) capacity *= 2;
  const table = new Int32Array(capacity).fill(-1), keep = new Uint32Array(count), map = new Uint32Array(count);
  let unique = 0;
  for (let i = 0; i < count; i += 1024) {
    unique = weldRange(i, Math.min(i + 1024, count), unique, words, sizes, table, capacity - 1, keep, map);
    if (sliceOver()) yield;
  }
  if (unique === count) return first + count;
  for (let i = 0; i < indices.length; i++) indices[i] = first + map[indices[i] - first];
  // First occurrences are in ascending order. Each write is at or before
  // its source, so later vertices remain intact.
  for (let k = 0; k < words.length; k++) {
    const a = words[k], d = sizes[k];
    for (let i = 0; i < unique; i++) {
      const dst = i * d, src = keep[i] * d;
      for (let j = 0; j < d; j++) a[dst+j] = a[src+j];
    }
    A[k] = A[k].subarray(0, (first + unique) * d);
    if (sliceOver()) yield;
  }
  return first + unique;
}

// mergeParts emits position, normal, UV and colour. Hash a subset of
// those words, then compare all eleven bit for bit on every hit. The
// first occurrence still wins, including at UV seams and hard edges.
function weldLandmarkRange(start, end, u, W, sizes, table, mask, keep, map) {
  const pos = W[0], nor = W[1], uv = W[2], col = W[3];
  for (let i = start; i < end; i++) {
    const p = i * 3, v = i * 2;
    let h = Math.imul(pos[p], 73856093) ^ Math.imul(pos[p+1], 19349663) ^ Math.imul(pos[p+2], 83492791);
    h ^= nor[p] ^ nor[p+1] ^ nor[p+2] ^ uv[v] ^ uv[v+1];
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    let t = (h ^ (h >>> 15)) & mask;
    for (;;) {
      const j = table[t];
      if (j < 0) { table[t] = u; keep[u] = i; map[i] = u++; break; }
      const q = keep[j] * 3, w = keep[j] * 2;
      if (pos[p] === pos[q] && pos[p+1] === pos[q+1] && pos[p+2] === pos[q+2] &&
          nor[p] === nor[q] && nor[p+1] === nor[q+1] && nor[p+2] === nor[q+2] &&
          uv[v] === uv[w] && uv[v+1] === uv[w+1] &&
          col[p] === col[q] && col[p+1] === col[q+1] && col[p+2] === col[q+2]) {
        map[i] = j; break;
      }
      t = (t + 1) & mask;
    }
  }
  return u;
}

// The vehicle builder emits position, colour, tint, normal, surface and
// optional wheel pivot. Use a few words for the hash, compare every word
// before sharing a corner, including shades and wheel pivots.
function weldVehicleRange(start, end, u, W, sizes, table, mask, keep, map) {
  const pos=W[0], col=W[1], tint=W[2], norm=W[3], surf=W[4], pivot=W[5];
  for (let i=start; i<end; i++) {
    const p=i*3;
    const h=Math.imul(pos[p],0x9e3779b1)^Math.imul(pos[p+1],0x85ebca6b)^Math.imul(pos[p+2],0xc2b2ae35)^Math.imul(norm[p],0x27d4eb2d);
    let t=(h^(h>>>16))&mask;
    for (;;) {
      const j=table[t];
      if (j<0) { table[t]=u; keep[u]=i; map[i]=u++; break; }
      const k=keep[j], q=k*3;
      if (pos[p]===pos[q] && pos[p+1]===pos[q+1] && pos[p+2]===pos[q+2] &&
          norm[p]===norm[q] && norm[p+1]===norm[q+1] && norm[p+2]===norm[q+2] &&
          tint[i]===tint[k] && surf[i*2]===surf[k*2] && surf[i*2+1]===surf[k*2+1] &&
          col[p]===col[q] && col[p+1]===col[q+1] && col[p+2]===col[q+2] &&
          (!pivot || (pivot[i*4]===pivot[k*4] && pivot[i*4+1]===pivot[k*4+1] &&
           pivot[i*4+2]===pivot[k*4+2] && pivot[i*4+3]===pivot[k*4+3]))) {
        map[i]=j; break;
      }
      t=(t+1)&mask;
    }
  }
  return u;
}

// Keep the hot hash loop in a normal function so yielding does not require
// saving the per-vertex loop state.
function weldRange(start, end, u, W, S, table, mask, keep, map) {
  const m = W.length;
  for (let i = start; i < end; i++) {
    let h = 0x811c9dc5 | 0;
    for (let a = 0; a < m; a++) { const w = W[a], s = S[a], o = i * s; for (let c = 0; c < s; c++) { h ^= w[o + c]; h = Math.imul(h, 16777619); h ^= h >>> 13; } }
    let t = h & mask, j;
    for (;;) {
      j = table[t];
      if (j < 0) { table[t] = u; keep[u] = i; map[i] = u; u++; break; }
      const q = keep[j]; let same = true;
      for (let a = 0; a < m && same; a++) { const w = W[a], s = S[a], o = i * s, p = q * s; for (let c = 0; c < s; c++) if (w[o + c] !== w[p + c]) { same = false; break; } }
      if (same) { map[i] = j; break; }
      t = (t + 1) & mask;
    }
  }
  return u;
}

export const pairs = flat => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
export const signedArea = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

// Emit a horizontal triangle facing up regardless of input winding.
export function triUp(buf, a, b, c, y, col) {
  if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) [b, c] = [c, b];
  for (const p of [a, b, c]) buf.v(p[0], y, p[1], 0, 1, 0, col);
}

export function fillPoly(buf, flat, holes, y, col) {
  const contour = pairs(flat).map(p => new THREE.Vector2(p[0], p[1]));
  const hs = (holes || []).map(h => pairs(h).map(p => new THREE.Vector2(p[0], p[1])));
  const tris = THREE.ShapeUtils.triangulateShape(contour, hs);
  const all = contour.concat(...hs).map(v => [v.x, v.y]);
  for (const t of tris) triUp(buf, all[t[0]], all[t[1]], all[t[2]], y, col);
}


// ---------- procedural texture helpers ----------
// A painted texture that never changes needs its canvas only until it is on the GPU: the canvas then shrinks to a pixel (a canvas's pixels are memory the JS heap does not even show), and a lost GL context
// (phones can do this in the background) paints it again before the next frame. paint(g, w, h) must be able to run again on the same canvas.
// The upload does not wait for the first draw (a texture of something behind the camera would hold its canvas until then): one texture a frame goes up from a queue, so a landmark's dozen textures do not all land in one frame.
const repaint = new Map(), queue = [];
let glr = null, toUpload = [], pumping = false;
document.getElementById('view')?.addEventListener('webglcontextrestored', () => {
  // Repainting re-enqueues every texture. Discard any unfinished uploads
  // from the previous context so a second loss cannot stack whole queues.
  queue.length = toUpload.length = 0;
  for (const f of repaint.values()) f(); // upload after Three restores its renderer
});
export function setCanvasRenderer(r) { glr = r; for (const t of toUpload) r.initTexture(t); toUpload = []; }   // main.js, once there is a renderer: what the modules painted before it goes up now
const pump = () => {
  const t = queue.shift();
  if (t) { if (!glr) toUpload.push(t); else if (!glr.getContext().isContextLost()) glr.initTexture(t); }
  if (queue.length) requestAnimationFrame(pump); else pumping = false;
};
const uploadSoon = t => { queue.push(t); if (!pumping) { pumping = true; requestAnimationFrame(pump); } };
// A landmark can become visible before the background queue reaches its
// maps. Charge those uploads to the streamer's time budget before reveal.
export function flushCanvas(t) {
  if (!queue.length || !t?.isCanvasTexture || !glr) return;
  const i = queue.indexOf(t);
  if (i < 0 || glr.getContext().isContextLost()) return;
  queue.splice(i, 1);
  glr.initTexture(t);
}
export function freeCanvas(t, paint) {
  const c = t.image, w = c.width, h = c.height;
  const again = () => { c.width = w; c.height = h; paint(c.getContext('2d'), w, h); t.needsUpdate = true; uploadSoon(t); };
  t.onUpdate = () => { c.width = c.height = 1; };
  uploadSoon(t);
  t.addEventListener('dispose', again);   // (disposed and used later: three uploads it again from the canvas)
  repaint.set(t, again);
  return t;
}
// Put the real picture where a placeholder stood. If the placeholder was
// drawn already, its GPU texture has a fixed size (texStorage2D) and refuses
// a bigger picture: it has to go first, or the placeholder stays for good.
export function swapPicture(t, image) {
  t.dispose();
  t.image = image;
  t.needsUpdate = true;
}
// Permanently retiring a painted texture must also remove its restore
// callback. A normal dispose asks for a fresh upload on the next frame.
export function retireCanvas(t) {
  const again = repaint.get(t);
  if (!again) return;
  repaint.delete(t);
  t.removeEventListener('dispose', again);
  for (const pending of [queue, toUpload]) {
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i] === t) pending.splice(i, 1);
  }
  t.onUpdate = null;
  t.dispose();
  t.image.width = t.image.height = 1;
}
export function canvasTex(size, draw, metres) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = freeCanvas(new THREE.CanvasTexture(cv), draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.metres = metres;
  return t;
}
export const rnd = (a, b) => a + Math.random() * (b - a);
export function speckle(g, S, n, cols, r0, r1) {
  for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const r = rnd(r0, r1); g.fillRect(rnd(0, S), rnd(0, S), r, r); }
}

export { rng } from './rng.js';
// [perf pass] indexed reads instead of array destructuring: this runs millions of times at startup (props placement masks).
// A ring of more than 64 points (the coastline: thousands) is cut into bands of z, each with the edges that cross it, once per ring: a point test then looks at the few edges of its band and toggles for the same
// edges by the same rule as the walk round the whole ring (the answer is the same, the walk was 10 to 50 ms a frame in total for the wind-borne litter at a 4x CPU slowdown).
const ringBands = new WeakMap();
function bandsOf(pts) {
  const n = pts.length; let zmin = 1e18, zmax = -1e18;
  for (let i = 0; i < n; i++) { const z = pts[i][1]; if (z < zmin) zmin = z; if (z > zmax) zmax = z; }
  const B = Math.min(1024, Math.max(8, n >> 3)), h = (zmax - zmin) / B || 1, lists = Array.from({ length: B }, () => []);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = pts[i][1], b = pts[j][1], lo = Math.min(B - 1, Math.max(0, Math.floor((Math.min(a, b) - zmin) / h))), hi = Math.min(B - 1, Math.floor((Math.max(a, b) - zmin) / h));
    for (let k = lo; k <= hi; k++) lists[k].push(i);
  }
  const ix = { zmin, zmax, h, B, lists }; ringBands.set(pts, ix); return ix;
}
// Conservative overlap for a whole patch of placement queries. If its
// centre is outside, the ring must have an edge in the patch to reach it.
// A segment's bounding box can only err on the side of doing more work.
export function landMayReach(pts, x, z, r) {
  if (inPoly(pts,x,z)) return true;
  const ix=ringBands.get(pts) || bandsOf(pts);
  const first=Math.max(0,Math.floor((z-r-ix.zmin)/ix.h)-1);
  const last=Math.min(ix.B-1,Math.floor((z+r-ix.zmin)/ix.h)+1);
  for(let k=first;k<=last;k++){
    const list=ix.lists[k];
    for(let j=0;j<list.length;j++){
      const i=list[j], a=pts[i], b=pts[i?i-1:pts.length-1];
      if(Math.min(a[0],b[0])<=x+r && Math.max(a[0],b[0])>=x-r &&
         Math.min(a[1],b[1])<=z+r && Math.max(a[1],b[1])>=z-r)return true;
    }
  }
  return false;
}
export function inPoly(pts, x, z) {
  if (pts.length > 64) {
    const ix = ringBands.get(pts) || bandsOf(pts);
    if (z < ix.zmin || z >= ix.zmax) return false;
    const L = ix.lists[Math.min(ix.B - 1, Math.floor((z - ix.zmin) / ix.h))]; let c = false;
    for (let k = 0; k < L.length; k++) { const i = L[k], p = pts[i], q = pts[i ? i - 1 : pts.length - 1], xi = p[0], zi = p[1], xj = q[0], zj = q[1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
    return c;
  }
  let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const p = pts[i], q = pts[j], xi = p[0], zi = p[1], xj = q[0], zj = q[1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }

// [perf pass] Rasterise polygon layers into a bit-packed mask, one 1024 px tile at a time.
// The old way drew the whole map on one canvas (4100 x 4060 px at k = 2) and kept its RGBA read-back alive:
// ~66 MB of heap, close to the 16 M px canvas limit of iOS Safari. This keeps 1 bit per cell (about 2 MB) and a 4 MB scratch canvas.
// layers: array of polygon lists (each polygon = [outerRing, hole, ...], flat [x, z, ...]); aoi: [x0, z0, x1, z1]; k: cells per metre.
// Returns (x, z) => boolean, same answers as the old canvas version (even-odd fill per polygon, alpha > 127).
// One canvas for all of it (a new 1024 canvas per call was 4 MB each until the collector came by), and the last few answers kept: a tile asks for the same asphalt up to four times (guard rails, direction signs, road paint, props).
// rasterMaskIter yields between bands of rows; rasterMask is the same thing in one go, and answers at once when the iterator has just done the job.
const rmLast = [];
// Side crossings, paint and fences use the same 2x asphalt as props.
// Layer identity alone is insufficient when a caller crops its area.
const tileMasks = new WeakMap();
export function rememberTileMask(layer, x, z, size, fn) {
  tileMasks.set(layer, { x, z, size, fn });
}
export function* rasterMaskIter(layers, aoi, k) {
  if (layers.length === 1 && k === 2) {
    const m = tileMasks.get(layers[0]);
    if (m && aoi[0] === m.x && aoi[1] === m.z && aoi[2] === m.x + m.size && aoi[3] === m.z + m.size) return m.fn;
  }
  for (const m of rmLast) if (m.k === k && m.aoi[0] === aoi[0] && m.aoi[1] === aoi[1] && m.aoi[2] === aoi[2] && m.aoi[3] === aoi[3] && m.layers.length === layers.length && m.layers.every((l, i) => l === layers[i])) return m.fn;
  const fn = maskLookup(yield* rasterBits(layers, aoi, k), aoi, k);
  rmLast.unshift({ layers, aoi: aoi.slice(), k, fn }); if (rmLast.length > 4) rmLast.pop();
  return fn;
}
export function rasterMask(layers, aoi, k) {
  const it = rasterMaskIter(layers, aoi, k);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

// true while the key goes into a text field (a name, the cloud code): the game's own keys leave those alone
export const typing = e => { const t = e.target; return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')); };
