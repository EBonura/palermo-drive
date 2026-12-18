// Far city: the whole map beyond the low detail ring, as flat-coloured boxes. Owned by the context work.
// tools/farcity.mjs bakes assets/world/far.bin from the world tiles: per 500 m tile the footprints are rasterised on a coarse grid, cells of
// similar height merged into rectangles, each rectangle one box (one colour, only the walls a neighbour does not hide). Here the boxes
// are extruded on the far terrain, 4 x 4 tiles (2 km) per mesh so the frustum culls them and one draw call covers a chunk. A tile's
// boxes are shown until the tile has real buildings (low or full detail, src/city/world.js), then its index range drops out of the chunk's draw range.
// Nothing here fetches tiles: the whole layer is one small file, so the horizon costs a few triangles per tile, not a tile download.
import * as THREE from 'three';
import { dockFaces, isDockBox } from './dock-lod.js';
import { tileRuns } from '../render/tile-runs.js';
import '../render/lodfade.js';   // (the shared dither test, fadeBayer, in the alphatest chunks)

const HQ = [3, 5, 7.5, 10.5, 14, 18, 23, 30, 40, 55, 75]; // height classes, same table as tools/farcity.mjs
const SKIRT = 6;            // boxes reach this far below the lowest ground under them (the far grid is 100 m, real ground differs)
const CH = 4;               // tiles per chunk side
const WALL = 0.75;          // plain plaster vs the low detail facade texture (windows darken it on average)
const ROOF = new THREE.Color().setRGB(0.69, 0.66, 0.61, THREE.SRGBColorSpace);

// ground under far boxes: same triangulation as the far terrain mesh (world.js buildFar) and its 0.6 m drop
function farSurface(F) {
  const n = F.nx, h = F.h;
  return (x, z) => {
    const fx = Math.max(0, Math.min(F.nx - 1.001, (x - F.x0) / F.s)), fz = Math.max(0, Math.min(F.nz - 1.001, (z - F.z0) / F.s));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
    const h00 = h[j * n + i], h10 = h[j * n + i + 1], h01 = h[(j + 1) * n + i], h11 = h[(j + 1) * n + i + 1];
    return (tx + tz <= 1 ? h00 + (h10 - h00) * tx + (h01 - h00) * tz : h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz)) - 0.6;
  };
}

// The old context city (OSM buildings of the playable box, src/city/context-select.js) is gone: the far city covers the whole map. main.js still
// calls this; it returns an empty group.
export function buildContext() { const g = new THREE.Group(); g.name = 'context'; return g; }

// root: where the chunk meshes go; F: the manifest's far grid; nk(i, j): the streamer's tile key; mat: a vertex-colour material
export function createFarCity({ root, F, T, nk, url, mat, free }) {
  const ground = farSurface(F);
  const dir = new Map();      // tile key -> { k, i, j, off, n, tris }
  const byChunk = new Map();  // chunk key -> [tile entries]
  const chunks = new Map();   // chunk key -> built chunk
  const hidden = new Set();
  let cols = null, pal = null, loaded = false, failed = false, loading = null, buildMs = 0, built = 0;
  const ck = (ci, cj) => (ci + 100) * 1000 + (cj + 100);

  function load() {
    if (loading) return loading;
    return loading = fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(ab => {
      const u8 = new Uint8Array(ab), dv = new DataView(ab);
      if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'PFC2') throw new Error('bad far city file');
      const cell = u8[4], nc = u8[5], nt = dv.getUint16(6, true), nb = dv.getUint32(8, true);
      let o = 12;
      pal = []; for (let c = 0; c < nc; c++, o += 3) { const w = new THREE.Color().setRGB(u8[o] / 255, u8[o + 1] / 255, u8[o + 2] / 255, THREE.SRGBColorSpace); pal.push({ wall: w.clone().multiplyScalar(WALL), roof: ROOF.clone().lerp(w, 0.2) }); }
      let off = 0;
      for (let t = 0; t < nt; t++, o += 6) {
        const i = dv.getInt16(o, true), j = dv.getInt16(o + 2, true), n = dv.getUint16(o + 4, true);
        const e = { k: nk(i, j), i, j, off, n, tris: 0, c: ck(Math.floor(i / CH), Math.floor(j / CH)) };
        off += n; dir.set(e.k, e);
        let a = byChunk.get(e.c); if (!a) byChunk.set(e.c, a = []); a.push(e);
      }
      cols = {}; for (const name of ['x', 'z', 'w', 'd', 'q', 'c', 'm']) { cols[name] = u8.subarray(o, o + nb); o += nb; }
      cols.cell = cell;
      for (const e of dir.values()) { let tr = 0; for (let b = e.off; b < e.off + e.n; b++) { const m = cols.m[b]; tr += 2 + 2 * ((m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1)); } e.tris = tr; }
      // Replace only the two adjacent records for the dock. A future
      // different bake retains all its original geometry by default.
      const port = dir.get(nk(2, -3));
      if (port) for (let b = port.off; b + 1 < port.off + port.n; b++) {
        if (isDockBox(cols, b)) {
          port.dock = b;
          port.tris += dockFaces().length * 2 - 20;
          break;
        }
      }
      loaded = true;
    }).catch(e => { failed = true; console.warn('[far city]', e); });
  }

  // the far boxes' own copy of the material: a tile's boxes dither out (complement of the low buildings dithering in, src/render/lodfade.js) by the progress in the vertex attribute aFd
  let FM = null;
  function fadeMat() {
    if (FM) return FM;
    FM = mat.clone(); const prev = mat.onBeforeCompile;
    FM.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFd; varying float vFd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFd = aFd;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFd;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (vFd > 0.0 && vFd >= fadeBayer(gl_FragCoord.xy)) discard;');
    };
    return FM;
  }
  // one 2 km chunk: all its tiles' boxes in one geometry, index ranges per tile
  function* buildChunk(key) {
    const t0 = performance.now(), tiles = byChunk.get(key), { x: bx, z: bz, w: bw, d: bd, q: bq, c: bc, m: bm, cell } = cols;
    let ni = 0;
    for (const e of tiles) ni += e.tris * 3;
    const nv = ni / 6 * 4;
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Float32Array(nv * 3), faces = new Uint8Array(nv / 4), ranges = [];
    let v = 0, nbx = 0;
    const quad = (ax, ay, az, bx2, by, bz2, y1, y0, nx, ny, nz, c) => { // wall: bottom edge a->b, normal given; or roof when y0 === null
      const o = v * 3;
      pos[o] = ax; pos[o + 1] = y0; pos[o + 2] = az; pos[o + 3] = bx2; pos[o + 4] = y0; pos[o + 5] = bz2;
      pos[o + 6] = bx2; pos[o + 7] = y1; pos[o + 8] = bz2; pos[o + 9] = ax; pos[o + 10] = y1; pos[o + 11] = az;
      for (let k = 0; k < 4; k++) { nor[(v + k) * 4] = nx * 127; nor[(v + k) * 4 + 1] = ny * 127; nor[(v + k) * 4 + 2] = nz * 127; col[o + k * 3] = c.r; col[o + k * 3 + 1] = c.g; col[o + k * 3 + 2] = c.b; }
      faces[v / 4] = nz < 0 ? 1 : nx > 0 ? 2 : nz > 0 ? 4 : 8; v += 4;
    };
    for (const e of tiles) {
      const v0 = v, x0 = e.i * T, z0 = e.j * T;
      let minY = Infinity, maxY = -Infinity, lowestRoof = Infinity;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let b = e.off; b < e.off + e.n; b++) {
        if (b === e.dock) {
          for (const { points, normal, colour } of dockFaces()) {
            // Angled faces must survive axis-aligned chunk culling.
            faces[v / 4] = normal[1] ? 16 : 15;
            for (const p of points) {
              pos.set(p, v * 3); col.set(colour, v * 3);
              for (let i = 0; i < 3; i++) nor[v * 4 + i] = Math.round(normal[i] * 127);
              minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
              minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
              minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
              if (normal[1]) lowestRoof = Math.min(lowestRoof, p[1]);
              v++;
            }
          }
          b++; continue;
        }
        const xa = x0 + bx[b] * cell, za = z0 + bz[b] * cell, xb = Math.min(x0 + T, xa + bw[b] * cell), zb = Math.min(z0 + T, za + bd[b] * cell), m = bm[b], p = pal[bc[b]];
        const g = Math.min(ground(xa, za), ground(xb, za), ground(xa, zb), ground(xb, zb), ground((xa + xb) / 2, (za + zb) / 2));
        const top = g + HQ[bq[b]], bot = g - SKIRT;
        minX = Math.min(minX, xa); maxX = Math.max(maxX, xb);
        minZ = Math.min(minZ, za); maxZ = Math.max(maxZ, zb);
        lowestRoof = Math.min(lowestRoof, top);
        minY = Math.min(minY, bot); maxY = Math.max(maxY, top);
        // roof: (xa,za) (xa,zb) (xb,zb) (xb,za) wound so the normal is +y (the quad helper takes a bottom edge, so write it by hand)
        { const o = v * 3;
          pos[o] = xa; pos[o + 1] = top; pos[o + 2] = za; pos[o + 3] = xa; pos[o + 4] = top; pos[o + 5] = zb; pos[o + 6] = xb; pos[o + 7] = top; pos[o + 8] = zb; pos[o + 9] = xb; pos[o + 10] = top; pos[o + 11] = za;
          for (let k = 0; k < 4; k++) { nor[(v + k) * 4 + 1] = 127; col[o + k * 3] = p.roof.r; col[o + k * 3 + 1] = p.roof.g; col[o + k * 3 + 2] = p.roof.b; }
          faces[v / 4] = 16; v += 4; }
        if (m & 1) quad(xb, 0, za, xa, 0, za, top, bot, 0, 0, -1, p.wall);
        if (m & 2) quad(xb, 0, zb, xb, 0, za, top, bot, 1, 0, 0, p.wall);
        if (m & 4) quad(xa, 0, zb, xb, 0, zb, top, bot, 0, 0, 1, p.wall);
        if (m & 8) quad(xa, 0, za, xa, 0, zb, top, bot, -1, 0, 0, p.wall);
        if ((++nbx & 255) === 0) yield;
      }
      ranges.push({ k: e.k, minX, maxX, minZ, maxZ, minY, maxY, lowestRoof, v0, v1: v, mask: 0 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const fdA = new THREE.BufferAttribute(new Float32Array(nv), 1); fdA.userData = { keep: true }; geo.setAttribute('aFd', fdA);   // per vertex: how far a tile's boxes have faded out (0 not at all, see fadeTile)
    const live = new (nv < 65536 ? Uint16Array : Uint32Array)(ni); geo.setIndex(new THREE.BufferAttribute(live, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, fadeMat()); mesh.name = 'farcity_' + key; mesh.matrixAutoUpdate = false; free?.(mesh);
    const ch = { key, mesh, geo, faces, live, ranges, tris: 0, ni, nv };
    chunks.set(key, ch); root.add(mesh); built++; buildMs += performance.now() - t0;
    applyHidden(ch);
  }

  // Walls are axis aligned, roofs horizontal, and the material is front
  // sided. Test each tile separately while keeping one draw per chunk.
  // Omit an orientation only when every eye in this
  // neighbourhood is behind it. A turn alone never changes the indices.
  let eye = false, x = 0, y = 0, z = 0;
  function faceMask(r) {
    if (!eye) return 31;
    return (z < r.maxZ + 66 ? 1 : 0) | (x > r.minX - 66 ? 2 : 0) |
      (z > r.minZ - 66 ? 4 : 0) | (x < r.maxX + 66 ? 8 : 0) |
      (y > r.lowestRoof - 8 ? 16 : 0);
  }
  function prepare(camera, enabled) {
    const view = !!(enabled && camera.isPerspectiveCamera && !camera.isArrayCamera && FM?.side === THREE.FrontSide);
    const e = camera.matrixWorld.elements;
    if (view === eye && (!view || (Math.abs(x - e[12]) <= 64 && Math.abs(z - e[14]) <= 64 && Math.abs(y - e[13]) <= 6))) return;
    eye = view; x = e[12]; y = e[13]; z = e[14];
    for (const ch of chunks.values()) {
      for (const r of ch.ranges) {
        if (r.mask !== faceMask(r) && !hidden.has(r.k)) { applyHidden(ch); break; }
      }
    }
  }
  function applyHidden(ch) {
    let n = 0;
    const { faces, live } = ch;
    const runs = tileRuns(ch.mesh, ch.ranges.length);
    for (const r of ch.ranges) if (!hidden.has(r.k)) {
      const start = n, mask = r.mask = faceMask(r);
      for (let v = r.v0; v < r.v1; v += 4) {
        if (!(mask & faces[v / 4])) continue;
        live[n++] = v; live[n++] = v + 1; live[n++] = v + 2;
        live[n++] = v; live[n++] = v + 2; live[n++] = v + 3;
      }
      runs.add(start, n - start, r.minX, r.minZ, r.maxX - r.minX, r.maxY, r.minY, r.maxZ - r.minZ);
    }
    runs.finish();
    ch.geo.setDrawRange(0, n);
    ch.geo.index.clearUpdateRanges();
    if (n) { ch.geo.index.addUpdateRange(0, n); ch.geo.index.needsUpdate = true; }
    ch.mesh.visible = n > 0; ch.tris = n / 3;
  }
  // keys: the Set of tile keys that have real buildings now (low or full detail)
  function hide(keys) {
    const dirty = new Set();
    for (const k of keys) if (!hidden.has(k)) { hidden.add(k); const e = dir.get(k); if (e) dirty.add(e.c); }
    for (const k of hidden) if (!keys.has(k)) { hidden.delete(k); const e = dir.get(k); if (e) dirty.add(e.c); }
    for (const c of dirty) { const ch = chunks.get(c); if (ch) applyHidden(ch); }
  }
  const dist = (key, fx, fz) => { const ci = Math.floor(key / 1000) - 100, cj = key % 1000 - 100, x0 = ci * CH * T, z0 = cj * CH * T, s = CH * T; return Math.hypot(Math.max(x0 - fx, 0, fx - x0 - s), Math.max(z0 - fz, 0, fz - z0 - s)); };
  const bounds = (key, fn) => { const x0 = (Math.floor(key / 1000) - 100) * CH * T, z0 = (key % 1000 - 100) * CH * T; return fn(x0, z0, x0 + CH * T, z0 + CH * T); };
  // Both the per-frame reveal check and the sliced build task ask for
  // unbuilt chunks. A disc remains inside the previous search if its
  // radius plus movement (bounded by the sum of axis distances) fits.
  // Keep a small margin for motion and fog changes. Still check the exact
  // radius and current frustum on each call, in original directory order.
  const candidates = [];
  let searchX = 0, searchZ = 0, searchR = -1, builtCount = 0;
  function nearby(fx, fz, R) {
    if (R + Math.abs(fx - searchX) + Math.abs(fz - searchZ) > searchR - 0.001) {
      searchX = fx; searchZ = fz; searchR = R + 250;
      candidates.length = 0;
      for (const key of byChunk.keys()) if (!chunks.has(key) && dist(key, fx, fz) <= searchR) candidates.push(key);
    } else if (chunks.size !== builtCount) {
      // Evictions invalidate the search. New builds only shrink the list.
      let n = 0;
      for (const key of candidates) if (!chunks.has(key)) candidates[n++] = key;
      candidates.length = n;
    }
    builtCount = chunks.size;
    return candidates;
  }
  // Keep the chunks within R of (fx, fz) built, drop the ones beyond R + 1.5 km. A generator: the caller runs it in slices.
  // seen(x0, z0, x1, z1): optional, true for a chunk the camera can see; those are built first (nearest first), then the others.
  function* sync(fx, fz, R, seen) {
    if (!loaded) return;
    for (const [key, ch] of chunks) if (dist(key, fx, fz) > R + 1500) { ch.mesh.removeFromParent(); ch.geo.dispose(); chunks.delete(key); searchR = -1; }
    for (;;) {
      let best = -1, bs = Infinity;
      for (const key of nearby(fx, fz, R)) {
        const d = dist(key, fx, fz); if (d > R) continue;
        const s = d + (seen && !bounds(key, seen) ? 1e6 : 0);
        if (s < bs) { bs = s; best = key; }
      }
      if (best < 0) return;
      yield* buildChunk(best); yield;
    }
  }
  // chunks within R of (fx, fz) that are not built yet and that seen(x0, z0, x1, z1) says are in view
  function missing(fx, fz, R, seen) {
    if (!loaded) return 0;
    let n = 0;
    for (const key of nearby(fx, fz, R)) if (dist(key, fx, fz) <= R && bounds(key, seen)) n++;
    return n;
  }
  return {
    load, sync, hide, missing, prepare,
    // p in 0..1: the tile's boxes are drawn through a dither that leaves the fraction (1 - p) of the pixels (0: whole). The tile must not be in the set given to hide() while it fades.
    fadeTile(k, p) {
      const e = dir.get(k), ch = e && chunks.get(e.c); if (!ch) return false;
      const r = ch.ranges.find(q => q.k === k); if (!r) return false;
      const at = ch.geo.attributes.aFd;
      if (r.v0 === r.v1 || at.array[r.v0] === Math.fround(p)) return true;
      at.array.fill(p, r.v0, r.v1);
      // A hidden chunk can wait many frames for its next upload. Keep
      // one pending range per tile, including the reset at the end of a fade.
      // Three merges neighbouring ranges and clears them on upload.
      if (!at.updateRanges.some(range => range.start === r.v0)) at.addUpdateRange(r.v0, r.v1 - r.v0);
      at.needsUpdate = true;
      return true;
    },
    get loaded() { return loaded; }, get failed() { return failed; },
    // triangles the tile's boxes cost while they are shown (0 where the tile has no buildings or the file is not in)
    tris(k) { const e = dir.get(k); return e ? e.tris : 0; },
    // all far triangles within R of the point that are not in `skip` (a Set of tile keys): the part of the budget the far ring holds
    trisAround(fx, fz, R, skip) {
      let n = 0;
      for (const e of dir.values()) { if (skip.has(e.k)) continue; const x = (e.i + 0.5) * T - fx, z = (e.j + 0.5) * T - fz; if (x * x + z * z < R * R) n += e.tris; }
      return n;
    },
    contextRestored() { for (const ch of chunks.values()) { ch.mesh.removeFromParent(); ch.geo.dispose(); } chunks.clear(); searchR = -1; },   // the meshes gave up their arrays: the next sync builds them again
    stats() { let tris = 0, boxes = 0; for (const ch of chunks.values()) tris += ch.tris; for (const e of dir.values()) boxes += e.n; return { loaded, chunks: chunks.size, built, buildMs: +buildMs.toFixed(0), tris, boxes, tiles: dir.size }; },
  };
}
