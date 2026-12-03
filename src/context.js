// Far city: the whole map beyond the low detail ring, as flat-coloured boxes. Owned by the context work.
// tools/farcity.mjs bakes assets/world/far.bin from the world tiles: per 500 m tile the footprints are rasterised on a coarse grid, cells of
// similar height merged into rectangles, each rectangle one box (one colour, only the walls a neighbour does not hide). Here the boxes
// are extruded on the far terrain, 4 x 4 tiles (2 km) per mesh so the frustum culls them and one draw call covers a chunk. A tile's
// boxes are shown until the tile has real buildings (low or full detail, src/world.js), then its index range drops out of the chunk's draw range.
// Nothing here fetches tiles: the whole layer is one small file, so the horizon costs a few triangles per tile, not a tile download.
import * as THREE from 'three';

// The far layers own one asset request and the meshes built from its contents.
function farSource(url, label, decode, onFailure) {
  let loaded = false, failed = false, loading, disposed = false;
  const controller = new AbortController();
  const load = () => disposed ? Promise.resolve() : loading ??= fetch(url, { signal: controller.signal }).then(response => {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.arrayBuffer();
  }).then(data => { if (!disposed) { decode(data); loaded = true; } }).catch(error => {
    if (disposed) return;
    failed = true;
    onFailure?.();
    console.warn(label, error);
  });
  return { load, dispose() { if (!disposed) { disposed = true; loaded = false; controller.abort(); } }, get disposed() { return disposed; }, get loaded() { return loaded; }, get failed() { return failed; }, get loading() { return loading; } };
}

function disposeFarMesh(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
}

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

// root: where the chunk meshes go; F: the manifest's far grid; nk(i, j): the streamer's tile key; mat: a vertex-colour material
export function createFarCity({ root, F, T, nk, url, mat, free }) {
  const ground = farSurface(F);
  const dir = new Map();      // tile key -> { k, i, j, off, n, tris }
  const byChunk = new Map();  // chunk key -> [tile entries]
  const chunks = new Map();   // chunk key -> built chunk
  const hidden = new Set();
  let cols = null, pal = null, buildMs = 0, built = 0, boxCount = 0;
  const ck = (ci, cj) => (ci + 100) * 1000 + (cj + 100);

  const source = farSource(url, '[far city]', ab => {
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
    boxCount = 0;
    for (const e of dir.values()) boxCount += e.n;
    cols = {}; for (const name of ['x', 'z', 'w', 'd', 'q', 'c', 'm']) { cols[name] = u8.subarray(o, o + nb); o += nb; }
    cols.cell = cell;
    for (const e of dir.values()) { let tr = 0; for (let b = e.off; b < e.off + e.n; b++) { const m = cols.m[b]; tr += 2 + 2 * ((m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1)); } e.tris = tr; }
  });

  // one 2 km chunk: all its tiles' boxes in one geometry, index ranges per tile
  function* buildChunk(key) {
    const t0 = performance.now(), tiles = byChunk.get(key), { x: bx, z: bz, w: bw, d: bd, q: bq, c: bc, m: bm, cell } = cols;
    let triangles = 0;
    for (const e of tiles) triangles += e.tris;
    const nv = triangles * 2, ni = triangles * 3;
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Float32Array(nv * 3), idx = new (nv <= 65536 ? Uint16Array : Uint32Array)(ni), ranges = [];
    let v = 0, ii = 0, nbx = 0;
    const quad = (ax, az, bx, bz, cx, cz, dx, dz, y0, y1, nx, ny, nz, c) => {
      const o = v * 3;
      pos[o] = ax; pos[o + 1] = y0; pos[o + 2] = az; pos[o + 3] = bx; pos[o + 4] = y0; pos[o + 5] = bz;
      pos[o + 6] = cx; pos[o + 7] = y1; pos[o + 8] = cz; pos[o + 9] = dx; pos[o + 10] = y1; pos[o + 11] = dz;
      for (let k = 0; k < 4; k++) { nor[(v + k) * 4] = nx * 127; nor[(v + k) * 4 + 1] = ny * 127; nor[(v + k) * 4 + 2] = nz * 127; col[o + k * 3] = c.r; col[o + k * 3 + 1] = c.g; col[o + k * 3 + 2] = c.b; }
      idx[ii++] = v; idx[ii++] = v + 1; idx[ii++] = v + 2; idx[ii++] = v; idx[ii++] = v + 2; idx[ii++] = v + 3; v += 4;
    };
    for (const e of tiles) {
      const start = ii, x0 = e.i * T, z0 = e.j * T;
      for (let b = e.off; b < e.off + e.n; b++) {
        const xa = x0 + bx[b] * cell, za = z0 + bz[b] * cell, xb = Math.min(x0 + T, xa + bw[b] * cell), zb = Math.min(z0 + T, za + bd[b] * cell), m = bm[b], p = pal[bc[b]];
        const g = Math.min(ground(xa, za), ground(xb, za), ground(xa, zb), ground(xb, zb), ground((xa + xb) / 2, (za + zb) / 2));
        const top = g + HQ[bq[b]], bot = g - SKIRT;
        quad(xa, za, xa, zb, xb, zb, xb, za, top, top, 0, 1, 0, p.roof);
        if (m & 1) quad(xb, za, xa, za, xa, za, xb, za, bot, top, 0, 0, -1, p.wall);
        if (m & 2) quad(xb, zb, xb, za, xb, za, xb, zb, bot, top, 1, 0, 0, p.wall);
        if (m & 4) quad(xa, zb, xb, zb, xb, zb, xa, zb, bot, top, 0, 0, 1, p.wall);
        if (m & 8) quad(xa, za, xa, zb, xa, zb, xa, za, bot, top, -1, 0, 0, p.wall);
        if ((++nbx & 255) === 0) yield;
      }
      ranges.push({ k: e.k, start, count: ii - start });
    }
    if (source.disposed) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const live = idx.slice(); geo.setIndex(new THREE.BufferAttribute(live, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'farcity_' + key; mesh.matrixAutoUpdate = false; free?.(mesh);
    const ch = { key, mesh, geo, master: idx, live, ranges, tris: 0, ni };
    chunks.set(key, ch); root.add(mesh); built++; buildMs += performance.now() - t0;
    applyHidden(ch);
  }

  function applyHidden(ch) {
    let n = 0;
    for (const r of ch.ranges) if (!hidden.has(r.k)) { ch.live.set(ch.master.subarray(r.start, r.start + r.count), n); n += r.count; }
    ch.geo.setDrawRange(0, n); ch.geo.index.needsUpdate = true; ch.mesh.visible = n > 0; ch.tris = n / 3;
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
  // Keep the chunks within R of (fx, fz) built, drop the ones beyond R + 1.5 km. A generator: the caller runs it in slices.
  // seen(x0, z0, x1, z1): optional, true for a chunk the camera can see; those are built first (nearest first), then the others.
  function* sync(fx, fz, R, seen) {
    if (!source.loaded) return;
    for (const [key, ch] of chunks) if (dist(key, fx, fz) > R + 1500) { disposeFarMesh(ch.mesh); chunks.delete(key); }
    for (;;) {
      if (source.disposed) return;
      let best = -1, bs = Infinity;
      for (const key of byChunk.keys()) {
        if (chunks.has(key)) continue;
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
    if (!source.loaded) return 0;
    let n = 0;
    for (const key of byChunk.keys()) if (!chunks.has(key) && dist(key, fx, fz) <= R && bounds(key, seen)) n++;
    return n;
  }
  return {
    load: source.load, sync, hide, missing,
    dispose() { source.dispose(); for (const ch of chunks.values()) disposeFarMesh(ch.mesh); chunks.clear(); dir.clear(); byChunk.clear(); hidden.clear(); cols = pal = null; },
    get loaded() { return source.loaded; }, get failed() { return source.failed; },
    // triangles the tile's boxes cost while they are shown (0 where the tile has no buildings or the file is not in)
    tris(k) { const e = dir.get(k); return e ? e.tris : 0; },
    // all far triangles within R of the point that are not in `skip` (a Set of tile keys): the part of the budget the far ring holds
    trisAround(fx, fz, R, skip) {
      let n = 0;
      const radiusSquared = R * R;
      for (const e of dir.values()) { if (skip.has(e.k)) continue; const x = (e.i + 0.5) * T - fx, z = (e.j + 0.5) * T - fz; if (x * x + z * z < radiusSquared) n += e.tris; }
      return n;
    },
    contextRestored() { for (const ch of chunks.values()) { disposeFarMesh(ch.mesh); } chunks.clear(); },   // the meshes gave up their arrays: the next sync builds them again
    stats() { let tris = 0; for (const ch of chunks.values()) tris += ch.tris; return { loaded: source.loaded, chunks: chunks.size, built, buildMs: +buildMs.toFixed(0), tris, boxes: boxCount, tiles: dir.size }; },
  };
}

// Hill detail for the far terrain (assets/world/hills.bin, tools/hills_far.py). The manifest's far grid is 100 m and turns Monte Pellegrino's and Monte Gallo's
// walls into ramps; the 25 m TINITALY heights of every 500 m tile with relief are in one small file, and this builds a finer far mesh from them: 2 km chunks (4 x 4
// tiles), 25 m cells within HI_R of the camera, 50 m beyond, one draw call a chunk. The coarse far cells of a tile are left out (world.js reads `fine`) while a fine mesh
// stands on them, and so are the tiles that stream in as real terrain (`hidden`). Heights only: the manifest and the tiles are not touched, and ground() stays the coarse grid.
const HILL_TILE = 500, STEP = 25, N = 21;   // tile side, node spacing, nodes per tile side
const HI_R = 4500, HILL_SKIRT = 60, HYST = 400;
const nk = (i, j) => (i + 200) * 1000 + (j + 200);

// node index (in a chunk's nn x nn grid) of node q of edge e of tile (tu, tv): 0 the -z side, 1 +x, 2 +z, 3 -x
const edgeNode = (tu, tv, e, q, c, nn) => (e === 0 ? tv * c : e === 2 ? (tv + 1) * c : tv * c + q) * nn + (e === 3 ? tu * c : e === 1 ? (tu + 1) * c : tu * c + q);

export function createHills({ root, url, mat, farM, colour, free }) {
  const tiles = new Map();   // nk -> Float32Array(N * N) metres
  const chunks = new Map();  // a * 1000 + b -> { mesh, level, active: Set of tile keys, ver, a, b, tris }
  const fine = new Set();    // keys of the tiles a fine mesh stands on now
  let fineVer = 0, trisNow = 0, pendingVis = 1;

  const source = farSource(url, '[hills]', ab => {
    const dv = new DataView(ab);
    if (dv.getUint32(0, false) !== 0x50484c31) throw new Error('hills.bin: bad magic');
    const n = dv.getUint16(4, true), body = 6 + 4 * n;
    const d = new Int16Array(ab, body, n * N * N), q = new Int32Array(N * N);
    for (let t = 0; t < n; t++) {
      const i = dv.getInt16(6 + 4 * t, true), j = dv.getInt16(8 + 4 * t, true), a = new Float32Array(N * N), o = t * N * N;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const e = d[o + r * N + c], k = r * N + c;
        q[k] = r === 0 ? (c === 0 ? e : q[k - 1] + e) : c === 0 ? q[k - N] + e : q[k - 1] + q[k - N] - q[k - N - 1] + e;
        a[k] = q[k] * 0.5;
      }
      tiles.set(nk(i, j), a);
    }
  }, () => { pendingVis = 0; });

  // height at a 25 m node (gi, gj are global node indices), the coarse grid where no tile of the file has it
  function H(gi, gj) {
    const i = Math.floor(gi / 20), j = Math.floor(gj / 20);
    let a = tiles.get(nk(i, j)), r = gj - j * 20, c = gi - i * 20;
    if (a === undefined && c === 0) { a = tiles.get(nk(i - 1, j)); c = 20; }
    if (a === undefined && r === 0) { a = tiles.get(nk(i, j - 1)); r = 20; if (a === undefined && c === 20) a = tiles.get(nk(i - 1, j - 1)); }
    return a !== undefined ? a[r * N + c] : farM(gi * STEP, gj * STEP);
  }

  function* build(ch, level) {
    const { a, b } = ch, c = 20 / level, nn = CH * c + 1, step = STEP * level, gi0 = a * CH * 20, gj0 = b * CH * 20;
    const act = new Set(); for (let u = 0; u < CH; u++) for (let v = 0; v < CH; v++) { const k = nk(a * CH + u, b * CH + v); if (tiles.has(k)) act.add(k); }
    ch.level = level; ch.act = act;
    const nb = nn * nn, ns = CH * CH * 4 * (c + 1), nv = nb + ns;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    // Sample one extra node around the grid for central differences. Three
    // rows cover all vertices in the current row and fit either mesh detail.
    const fillRow = (row, gj) => {
      for (let i = 0; i < row.length; i++) row[i] = H(gi0 + (i - 1) * level, gj);
    };
    let north = new Float64Array(nn + 2), centre = new Float64Array(nn + 2), south = new Float64Array(nn + 2);
    fillRow(north, gj0 - level);
    fillRow(centre, gj0);
    let y0 = 1e9, y1 = -1e9;
    for (let j = 0; j < nn; j++) {
      const gj = gj0 + j * level;
      fillRow(south, gj + level);
      for (let i = 0; i < nn; i++) {
        const gi = gi0 + i * level, k = (j * nn + i) * 3, y = centre[i + 1];
        const dx = (centre[i + 2] - centre[i]) / (2 * step), dz = (south[i + 1] - north[i + 1]) / (2 * step), l = Math.hypot(dx, 1, dz);
        pos[k] = gi * STEP; pos[k + 1] = y - 0.6; pos[k + 2] = gj * STEP;
        nor[k] = -dx / l; nor[k + 1] = 1 / l; nor[k + 2] = -dz / l;
        colour(col, k, pos[k], y, pos[k + 2], dx, dz);
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      const reuse = north;
      north = centre; centre = south; south = reuse;
      if ((j & 7) === 7) yield;
    }
    // skirt vertices of every edge of every tile of the chunk (the index decides which are used)
    let s = nb;
    for (let tu = 0; tu < CH; tu++) for (let tv = 0; tv < CH; tv++) for (let e = 0; e < 4; e++) for (let q = 0; q <= c; q++, s++) {
      const k = edgeNode(tu, tv, e, q, c, nn) * 3, w = s * 3;
      pos[w] = pos[k]; pos[w + 1] = pos[k + 1] - HILL_SKIRT; pos[w + 2] = pos[k + 2]; nor[w] = nor[k]; nor[w + 1] = nor[k + 1]; nor[w + 2] = nor[k + 2]; col[w] = col[k]; col[w + 1] = col[k + 1]; col[w + 2] = col[k + 2];
    }
    if (source.disposed) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ch.idx = new Uint16Array(nb * 6 + CH * CH * 4 * c * 6);
    geo.setIndex(new THREE.BufferAttribute(ch.idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((gi0 + CH * 10) * STEP, (y0 + y1) / 2, (gj0 + CH * 10) * STEP), Math.hypot(CH * HILL_TILE / 2, (y1 - y0) / 2) + 80);
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'hills_' + a + '_' + b; mesh.receiveShadow = true; mesh.frustumCulled = true;
    disposeFarMesh(ch.mesh);
    free?.(mesh);
    dirty = true;
    ch.mesh = mesh; ch.nn = nn; ch.c = c; ch.nb = nb; ch.ver = -1;
    root.add(mesh);
  }

  // which tiles of a built chunk show: those with data that the streamer has not replaced by real terrain
  function index(ch, hidden) {
    const { a, b, c, nn, nb, idx } = ch; let n = 0;
    const on = (u, v) => u >= 0 && v >= 0 && u < CH && v < CH && ch.act.has(nk(a * CH + u, b * CH + v)) && !hidden.has(nk(a * CH + u, b * CH + v));
    for (let u = 0; u < CH; u++) for (let v = 0; v < CH; v++) {
      if (!on(u, v)) continue;
      for (let j = v * c; j < (v + 1) * c; j++) for (let i = u * c; i < (u + 1) * c; i++) {
        const k = j * nn + i; idx[n++] = k; idx[n++] = k + nn; idx[n++] = k + 1; idx[n++] = k + 1; idx[n++] = k + nn; idx[n++] = k + nn + 1;
      }
      const sk0 = nb + (u * CH + v) * 4 * (c + 1);
      for (let e = 0; e < 4; e++) {
        if (on(u + (e === 1 ? 1 : e === 3 ? -1 : 0), v + (e === 2 ? 1 : e === 0 ? -1 : 0))) continue;
        const s0 = sk0 + e * (c + 1);
        for (let q = 0; q < c; q++) {
          const p = edgeNode(u, v, e, q, c, nn), p2 = edgeNode(u, v, e, q + 1, c, nn);
          idx[n++] = p; idx[n++] = p2; idx[n++] = s0 + q; idx[n++] = p2; idx[n++] = s0 + q + 1; idx[n++] = s0 + q;
        }
      }
    }
    ch.mesh.geometry.setDrawRange(0, n); ch.mesh.geometry.index.needsUpdate = true; ch.mesh.visible = n > 0; ch.tris = n / 3; ch.ver = 0;
  }

  // generator for the world's far task: builds, rebuilds (another level) and drops chunks around (fx, fz) within R; visible chunks first
  function* sync(fx, fz, R, hidden, hiddenVer, seen) {
    if (!source.loaded) { yield source.load(); if (!source.loaded) return; }
    const want = [];
    const ca = Math.floor(fx / (CH * HILL_TILE)), cb = Math.floor(fz / (CH * HILL_TILE)), r = Math.ceil((R + CH * HILL_TILE) / (CH * HILL_TILE));
    for (let a = ca - r; a <= ca + r; a++) for (let b = cb - r; b <= cb + r; b++) {
      let any = false; for (let u = 0; u < CH && !any; u++) for (let v = 0; v < CH; v++) if (tiles.has(nk(a * CH + u, b * CH + v))) { any = true; break; }
      if (!any) continue;
      const cx = (a + 0.5) * CH * HILL_TILE, cz = (b + 0.5) * CH * HILL_TILE, d = Math.max(0, Math.hypot(cx - fx, cz - fz) - CH * HILL_TILE * 0.7), ch = chunks.get(a * 1000 + b);
      const lim = R + (ch ? HYST : 0);
      if (d > lim) continue;
      const lv = d < HI_R + (ch && ch.level === 1 ? HYST : -HYST) ? 1 : 2;
      want.push({ a, b, d, lv, vis: seen(a * CH * HILL_TILE, b * CH * HILL_TILE, (a + 1) * CH * HILL_TILE, (b + 1) * CH * HILL_TILE, 800) });
    }
    want.sort((p, q) => (q.vis - p.vis) || (p.d - q.d));
    pendingVis = want.filter(w => w.vis && (chunks.get(w.a * 1000 + w.b) || { level: 0 }).level !== w.lv).length;
    const keep = new Set();
    for (const w of want) {
      if (source.disposed) return;
      const key = w.a * 1000 + w.b; keep.add(key);
      let ch = chunks.get(key);
      if (!ch) { ch = { a: w.a, b: w.b, mesh: null, level: 0, act: null, ver: -1, tris: 0 }; chunks.set(key, ch); }
      if (ch.level !== w.lv) { yield* build(ch, w.lv); if (w.vis) pendingVis--; }
    }
    for (const [key, ch] of chunks) if (!keep.has(key)) { disposeFarMesh(ch.mesh); chunks.delete(key); dirty = true; }
    refresh(hidden, hiddenVer);
  }

  // cheap, every frame: index again the chunks whose tiles changed (terrain streamed in or out), and tell the coarse far mesh which tiles a fine mesh covers
  let lastVer = -1, dirty = false;
  function refresh(hidden, hiddenVer) {
    if (source.disposed) return;
    const visibilityChanged = hiddenVer !== lastVer;
    if (!visibilityChanged && !dirty) return;
    lastVer = hiddenVer;
    let t = 0;
    for (const ch of chunks.values()) {
      if (!ch.mesh) continue;
      if (visibilityChanged || ch.ver !== 0) { index(ch, hidden); dirty = true; }
      t += ch.tris;
    }
    trisNow = t;
    if (dirty) {
      dirty = false; fine.clear();
      for (const ch of chunks.values()) if (ch.mesh && ch.mesh.visible) for (const k of ch.act) if (!hidden.has(k)) fine.add(k);
      fineVer++;
    }
  }
  function contextRestored() {
    for (const ch of chunks.values()) disposeFarMesh(ch.mesh);
    chunks.clear(); fine.clear(); fineVer++; pendingVis = 1; lastVer = undefined;
  }
  return { load: source.load, sync, refresh, contextRestored, dispose() { source.dispose(); for (const ch of chunks.values()) disposeFarMesh(ch.mesh); chunks.clear(); tiles.clear(); fine.clear(); }, fine, get ver() { return fineVer; }, get loaded() { return source.loaded; }, get failed() { return source.failed; }, missing: () => (source.disposed ? 0 : source.loaded || source.failed ? Math.max(0, pendingVis) : source.loading ? 1 : 0), tris: () => trisNow, stats: () => ({ chunks: chunks.size, tiles: tiles.size, tris: trisNow, fine: fine.size }) };
}
