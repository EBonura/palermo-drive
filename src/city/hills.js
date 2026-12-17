// Hill detail for the far terrain (assets/world/hills.bin, tools/hills_far.py). The manifest's far grid is 100 m and turns Monte Pellegrino's and Monte Gallo's
// walls into ramps; the 25 m TINITALY heights of every 500 m tile with relief are in one small file, and this builds a finer far mesh from them: 2 km chunks (4 x 4
// tiles), 25 m cells within HI_R of the camera, 50 m beyond, one draw call a chunk. The coarse far cells of a tile are left out (world.js reads `fine`) while a fine mesh
// stands on them, and so are the tiles that stream in as real terrain (`hidden`). Heights only: the manifest and the tiles are not touched, and ground() stays the coarse grid.
import * as THREE from 'three';
import { compactUnit16 } from '../render/compact.js';
import { tileRuns } from '../render/tile-runs.js';

const T = 500, STEP = 25, N = 21, CT = 4;   // tile side, node spacing, nodes per tile side, tiles per chunk side
const HI_R = 4500, SKIRT = 60, HYST = 400;
const nk = (i, j) => (i + 200) * 1000 + (j + 200);

// Hilbert order on the 4×4 chunk. Neighbouring tiles visible in one
// direction more often merge into a single draw in engine-lean.
const tileOrder = [0, 4, 5, 1, 2, 3, 7, 6, 10, 11, 15, 14, 13, 9, 8, 12];

// Keep the 500 m streaming unit, but give the dense grid four smaller
// visibility boxes. Each 10-cell patch still fits two rows in vertex cache.
const patchOrder = [[0, 0], [1, 0], [1, 1], [0, 1]];

// node index (in a chunk's nn x nn grid) of node q of edge e of tile (tu, tv): 0 the -z side, 1 +x, 2 +z, 3 -x
const edgeNode = (tu, tv, e, q, c, nn) => (e === 0 ? tv * c : e === 2 ? (tv + 1) * c : tv * c + q) * nn + (e === 3 ? tu * c : e === 1 ? (tu + 1) * c : tu * c + q);

export function createHills({ root, url, mat, farM, colour, free, coverageChanged }) {
  const tiles = new Map();   // nk -> Float32Array(N * N) metres
  const chunks = new Map();  // a * 1000 + b -> { mesh, level, active: Set of tile keys, a, b, tris }
  const fine = new Set();    // keys of the tiles a fine mesh stands on now
  const pending = new Set();
  let loaded = false, failed = false, loading = null, trisNow = 0, pendingVis = 1;

  function load() {
    if (loading) return loading;
    return loading = fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(ab => {
      const dv = new DataView(ab);
      if (dv.getUint32(0, false) !== 0x50484c31) throw new Error('hills.bin: bad magic');
      const n = dv.getUint16(4, true), body = 6 + 4 * n, d = new Int16Array(ab.slice(body, body + n * N * N * 2));
      for (let t = 0; t < n; t++) {
        const i = dv.getInt16(6 + 4 * t, true), j = dv.getInt16(8 + 4 * t, true), a = new Float32Array(N * N), o = t * N * N, q = new Int32Array(N * N);
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const e = d[o + r * N + c], k = r * N + c;
          q[k] = r === 0 ? (c === 0 ? e : q[k - 1] + e) : c === 0 ? q[k - N] + e : q[k - 1] + q[k - N] - q[k - N - 1] + e;
          a[k] = q[k] * 0.5;
        }
        tiles.set(nk(i, j), a);
      }
      loaded = true;
    }).catch(e => { failed = true; pendingVis = 0; console.warn('[hills]', e); });
  }

  // height at a 25 m node (gi, gj are global node indices), the coarse grid where no tile of the file has it
  function H(gi, gj) {
    const i = Math.floor(gi / 20), j = Math.floor(gj / 20);
    let a = tiles.get(nk(i, j)), r = gj - j * 20, c = gi - i * 20;
    // At a shared corner keep column zero if the western tile is absent.
    // The tile to the north owns this point at (0,20), not (20,20).
    if (a === undefined && c === 0) { a = tiles.get(nk(i - 1, j)); if (a) c = 20; }
    if (a === undefined && r === 0) {
      a = tiles.get(nk(i, j - 1)); r = 20;
      if (a === undefined && c === 0) { a = tiles.get(nk(i - 1, j - 1)); c = 20; }
    }
    return a !== undefined ? a[r * N + c] : farM(gi * STEP, gj * STEP);
  }

  function* build(ch, level) {
    const { a, b } = ch, c = 20 / level, nn = CT * c + 1, step = STEP * level, gi0 = a * CT * 20, gj0 = b * CT * 20;
    // Only store vertices belonging to relief tiles. Mark their nodes first,
    // and cache a one-node halo so adjacent normals reuse the same heights.
    const act = new Set(), id = new Uint16Array(nn * nn), stride = nn + 2, heights = new Float64Array(stride * stride);
    let x0 = CT, x1 = 0, z0 = CT, z1 = 0, edges = 0;
    for (let u = 0; u < CT; u++) for (let v = 0; v < CT; v++) {
      const key = nk(a * CT + u, b * CT + v);
      if (!tiles.has(key)) continue;
      act.add(key);
      // Each previously visited neighbour removes two internal edges.
      edges += 4;
      if (act.has(nk(a * CT + u - 1, b * CT + v))) edges -= 2;
      if (act.has(nk(a * CT + u, b * CT + v - 1))) edges -= 2;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u + 1);
      z0 = Math.min(z0, v); z1 = Math.max(z1, v + 1);
      for (let j = v * c; j <= (v + 1) * c; j++) id.fill(1, j * nn + u * c, j * nn + (u + 1) * c + 1);
      for (let j = v * c - 1; j <= (v + 1) * c + 1; j++) for (let i = u * c - 1; i <= (u + 1) * c + 1; i++) {
        heights[(j + 1) * stride + i + 1] = H(gi0 + i * level, gj0 + j * level);
      }
      if (!(act.size & 1)) yield;
    }
    // Every tile edge can be exposed by streaming. Store a single lowered
    // copy directly after its top, shared by all adjoining edges and corners.
    let nv = 0;
    for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++) if (id[j * nn + i]) nv += i % c && j % c ? 1 : 2;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    let y0 = Infinity, y1 = -Infinity, cursor = 0;
    for (let j = 0; j < nn; j++) {
      for (let i = 0; i < nn; i++) {
        if (!id[j * nn + i]) continue;
        const h = (j + 1) * stride + i + 1, y = heights[h], k = cursor * 3;
        id[j * nn + i] = cursor++;
        const dx = (heights[h + 1] - heights[h - 1]) / (2 * step), dz = (heights[h + stride] - heights[h - stride]) / (2 * step), l = Math.hypot(dx, 1, dz);
        pos[k] = (gi0 + i * level) * STEP; pos[k + 1] = y - 0.6; pos[k + 2] = (gj0 + j * level) * STEP;
        nor[k] = -dx / l; nor[k + 1] = 1 / l; nor[k + 2] = -dz / l;
        colour(col, k, pos[k], y, pos[k + 2], dx, dz);
        if (!(i % c && j % c)) {
          cursor++;
          pos[k + 3] = pos[k]; pos[k + 4] = pos[k + 1] - SKIRT; pos[k + 5] = pos[k + 2];
          nor[k + 3] = nor[k]; nor[k + 4] = nor[k + 1]; nor[k + 5] = nor[k + 2];
          col[k + 3] = col[k]; col[k + 4] = col[k + 1]; col[k + 5] = col[k + 2];
          y0 = Math.min(y0, pos[k + 4]);
        }
        y0 = Math.min(y0, pos[k + 1]); y1 = Math.max(y1, pos[k + 1]);
      }
      if ((j & 7) === 7) yield;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const normal = compactUnit16(nor,true), color = compactUnit16(col,false);
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3, normal !== nor));
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3, color !== col));
    // The all-visible state is the high-water mark. Removing one tile
    // costs c² cells and adds at most 4c skirt cells, with c >= 10.
    ch.idx = new Uint16Array((act.size * c * c + edges * c) * 6);
    geo.setIndex(new THREE.BufferAttribute(ch.idx, 1));
    // Cover both horizontal axes, including corners of sparse edge chunks.
    geo.boundingBox = new THREE.Box3(new THREE.Vector3((a * CT + x0) * T, y0, (b * CT + z0) * T),
      new THREE.Vector3((a * CT + x1) * T, y1, (b * CT + z1) * T));
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'hills_' + a + '_' + b; mesh.receiveShadow = true; mesh.frustumCulled = true;
    if (ch.mesh) { root.remove(ch.mesh); ch.mesh.geometry.dispose(); }
    free?.(mesh);
    // Bound each run by its own relief, including the edge skirts.
    // Heights come from the exact Float32 positions sent to the GPU.
    const parts = c / 10;
    ch.bounds = new Float32Array(CT * CT * parts * parts * 2);
    for (let u = 0; u < CT; u++) for (let v = 0; v < CT; v++) {
      if (!act.has(nk(a * CT + u, b * CT + v))) continue;
      for (let part = 0; part < parts * parts; part++) {
        const x = u * c + patchOrder[part][0] * 10, z = v * c + patchOrder[part][1] * 10;
        let lo = Infinity, hi = -Infinity;
        for (let j = z; j <= z + 10; j++) for (let i = x; i <= x + 10; i++) {
          const k = id[j * nn + i] * 3, y = pos[k + 1];
          lo = Math.min(lo, i % c && j % c ? y : pos[k + 4]); hi = Math.max(hi, y);
        }
        const q = ((u * CT + v) * parts * parts + part) * 2;
        ch.bounds[q] = lo; ch.bounds[q + 1] = hi;
      }
    }
    ch.mesh = mesh; ch.nn = nn; ch.c = c; ch.id = id; ch.level = level; ch.act = act; pending.add(ch);
    root.add(mesh);
  }

  // which tiles of a built chunk show: those with data that the streamer has not replaced by real terrain
  function index(ch, hidden) {
    const { a, b, c, nn, id, idx } = ch; let n = 0;
    const parts = c / 10, side = T / parts;
    const runs = tileRuns(ch.mesh, CT * CT * parts * parts);
    const on = (u, v) => u >= 0 && v >= 0 && u < CT && v < CT && ch.act.has(nk(a * CT + u, b * CT + v)) && !hidden.has(nk(a * CT + u, b * CT + v));
    for (const tile of tileOrder) {
      const u = Math.floor(tile / CT), v = tile % CT;
      if (!on(u, v)) continue;
      const north = !on(u,v-1), east = !on(u+1,v), south = !on(u,v+1), west = !on(u-1,v);
      for (let part = 0; part < parts * parts; part++) {
        const start = n, px = patchOrder[part][0], pz = patchOrder[part][1];
        const x = u * c + px * 10, z = v * c + pz * 10;
        for (let j = z; j < z + 10; j++) for (let i = x; i < x + 10; i++) {
          const k = j * nn + i;
          idx[n++] = id[k]; idx[n++] = id[k + nn]; idx[n++] = id[k + 1];
          idx[n++] = id[k + 1]; idx[n++] = id[k + nn]; idx[n++] = id[k + nn + 1];
        }
        // Skirts remain only at exposed tile edges, never between patches.
        for (let e = 0; e < 4; e++) {
          if (!(e === 0 ? north && !pz : e === 1 ? east && px === parts - 1 :
                e === 2 ? south && pz === parts - 1 : west && !px)) continue;
          const offset = (e % 2 ? pz : px) * 10;
          for (let q = offset; q < offset + 10; q++) {
            const p = id[edgeNode(u, v, e, q, c, nn)], p2 = id[edgeNode(u, v, e, q + 1, c, nn)];
            idx[n++] = p; idx[n++] = p2; idx[n++] = p + 1; idx[n++] = p2; idx[n++] = p2 + 1; idx[n++] = p + 1;
          }
        }
        const q = (tile * parts * parts + part) * 2;
        runs.add(start, n - start, (a * CT + u) * T + px * side, (b * CT + v) * T + pz * side,
          side, ch.bounds[q + 1], ch.bounds[q]);
      }
    }
    runs.finish();
    ch.mesh.geometry.setDrawRange(0, n); ch.mesh.geometry.index.needsUpdate = true; ch.mesh.visible = n > 0; ch.tris = n / 3;
  }

  // generator for the world's far task: builds, rebuilds (another level) and drops chunks around (fx, fz) within R; visible chunks first
  function* sync(fx, fz, R, hidden, seen) {
    if (!loading) load();
    if (!loaded) { yield loading; if (!loaded) return; }
    const want = [];
    const ca = Math.floor(fx / (CT * T)), cb = Math.floor(fz / (CT * T)), r = Math.ceil((R + CT * T) / (CT * T));
    for (let a = ca - r; a <= ca + r; a++) for (let b = cb - r; b <= cb + r; b++) {
      let any = false; for (let u = 0; u < CT && !any; u++) for (let v = 0; v < CT; v++) if (tiles.has(nk(a * CT + u, b * CT + v))) { any = true; break; }
      if (!any) continue;
      const cx = (a + 0.5) * CT * T, cz = (b + 0.5) * CT * T, d = Math.max(0, Math.hypot(cx - fx, cz - fz) - CT * T * 0.7), ch = chunks.get(a * 1000 + b);
      const lim = R + (ch ? HYST : 0);
      if (d > lim) continue;
      const lv = d < HI_R + (ch && ch.level === 1 ? HYST : -HYST) ? 1 : 2;
      want.push({ a, b, d, lv, vis: seen(a * CT * T, b * CT * T, (a + 1) * CT * T, (b + 1) * CT * T, 800) });
    }
    want.sort((p, q) => (q.vis - p.vis) || (p.d - q.d));
    pendingVis = want.filter(w => w.vis && (chunks.get(w.a * 1000 + w.b) || { level: 0 }).level !== w.lv).length;
    const keep = new Set();
    for (const w of want) {
      const key = w.a * 1000 + w.b; keep.add(key);
      let ch = chunks.get(key);
      if (!ch) { ch = { a: w.a, b: w.b, mesh: null, level: 0, act: new Set(), tris: 0 }; chunks.set(key, ch); }
      if (ch.level !== w.lv) { yield* build(ch, w.lv); if (w.vis) pendingVis--; }
    }
    for (const [key, ch] of chunks) if (!keep.has(key)) {
      pending.delete(ch);
      for (const k of ch.act) fine.delete(k);
      coverageChanged(ch.a * CT, ch.b * CT);
      trisNow -= ch.tris;
      if (ch.mesh) { root.remove(ch.mesh); ch.mesh.geometry.dispose(); }
      chunks.delete(key);
    }
    refresh(hidden);
  }

  // Skirts only share edges within a 4 x 4 chunk. A changed tile cannot
  // affect another chunk, even at a chunk boundary (see on() in index).
  function tileChanged(i, j) {
    const ch = chunks.get(Math.floor(i / CT) * 1000 + Math.floor(j / CT));
    if (ch?.mesh && ch.act.has(nk(i, j))) pending.add(ch);
  }
  function refresh(hidden) {
    if (!pending.size) return;
    for (const ch of pending) {
      trisNow -= ch.tris;
      index(ch, hidden);
      trisNow += ch.tris;
      let changed = false;
      for (const k of ch.act) {
        if (hidden.has(k)) { if (fine.delete(k)) changed = true; }
        else if (!fine.has(k)) { fine.add(k); changed = true; }
      }
      // A resolution swap keeps the same footprint on the coarse terrain.
      if (changed) coverageChanged(ch.a * CT, ch.b * CT);
    }
    pending.clear();
  }
  function contextRestored() { for (const ch of chunks.values()) { if (ch.mesh) { root.remove(ch.mesh); ch.mesh.geometry.dispose(); } } chunks.clear(); pending.clear(); fine.clear(); trisNow = 0; pendingVis = 1; }   // the meshes gave up their arrays: the next sync builds them again
  return { load, sync, refresh, tileChanged, contextRestored, fine, get loaded() { return loaded; }, get failed() { return failed; }, missing: () => (loaded || failed ? Math.max(0, pendingVis) : loading ? 1 : 0), tris: () => trisNow, stats: () => ({ chunks: chunks.size, tiles: tiles.size, tris: trisNow, fine: fine.size }) };
}
