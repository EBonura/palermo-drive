// Vertices shared through an index. No page needed here: the car worker (src/vehicles/car-worker.js) imports this too. The rest of the game takes it from core.js.
import * as THREE from 'three';
import { sliceOver } from './slice.js';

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
