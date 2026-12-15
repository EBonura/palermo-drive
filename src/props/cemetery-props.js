// Cemetery fill (12 Dec 2026, outskirts lane ovest, cemeteries and river). The big cemeteries of Palermo were bare green ground with a few scattered trees. On the Esri World Imagery aerial
// (looked at, not stored) Sant'Orsola with Santo Spirito, the Cappuccini cemetery, Santa Maria dei Rotoli and Santa Maria di Gesu are dense fields of pale low tombs and small family chapels in
// straight rows, split by paths, with rows of cypresses between the blocks. No street photo looks inside (Mapillary has the walls, the road trees and the Cappuccini and Rotoli fronts only), so
// only the field layout follows the aerial. The generic stone façades draw on local architectural references (cemetery-stone.js).
// Where: src/props/cemetery-data.js holds a 5 m grid per cemetery (T tombs, C cypress crowns), made from the aerial's brightness, saturation and contrast inside the OSM cemetery polygons.
// Tombs: on a lattice rotated to the rows' direction (measured on the aerial), a unit is 5.8 m along the row and 2.3 m across, every 4.5 m, every seventh row left out as a wider path; a unit
// is built where its centre falls on a T cell (not on a building, asphalt, a mapped wall or water). Neighbouring units are welded into one low box with the stone pattern repeating by unit.
// Every row uses ten triangles, regardless of length. About one unit in a few is a small chapel with a pitched roof (the aerial shows them in the Cappuccini and Santa Maria di Gesu
// blocks, among the tombs at the other two). Cypresses: not drawn here but planted through the tile's tree list (t.woodTrees, species 8, the slim cypress) by cemCypresses(), so they have the three
// levels, the culling and the trunk of every other tree. All of a tile's tombs are one textured indexed mesh (one draw call) culled by distance (CEM_FAR) by the cull loop of props.js.
// Not verified: the real tomb and chapel sizes (read by eye against the cars and walls of the aerial), their colours (pale stone, a few ochre, pink, white), the heights, the exact cypress count.
import { cemeteryUV, cemeteryMaterial, CEM_U } from './cemetery-stone.js';
import * as THREE from 'three';
import { groundY } from '../core/core.js';
import { CEM_SITES } from './cemetery-data.js';

const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
export const CEM_FAR = 120;   // m: the tombs are drawn within this (cull loop of props.js)
const NOCEM = typeof location !== 'undefined' && location.search.includes('nocem');   // ?nocem: no cemetery fill (for before / now pictures)
const PU = 5.8, PV = 4.5, UW = 2.3;   // a tomb unit: along the row, the row pitch, the width across

// the grids, decoded once: rows of characters
const SITES = Object.entries(CEM_SITES).map(([name, s]) => {
  const rows = s.rows.map(r => { let o = ''; r.replace(/(\d*)(.)/g, (_, n, c) => { o += c.repeat(n ? +n : 1); return ''; }); return o; });
  const w = Math.max(...rows.map(r => r.length)), a = s.ang * Math.PI / 180;
  return { name, x0: s.x0, z0: s.z0, cell: s.cell, rows, w, h: rows.length, x1: s.x0 + w * s.cell, z1: s.z0 + rows.length * s.cell, ux: Math.cos(a), uz: Math.sin(a),
    chapel: { cappuccini: 0.3, gesu: 0.14, sorsola: 0.07, rotoli: 0.04 }[name] ?? 0.06,
    dens: { rotoli: 0.4 }[name] ?? 1 };   // (Rotoli climbs the hill and its rows are cut into short runs: a part of the units is left out to hold the triangle count)
});
const cellAt = (s, x, z) => { const i = Math.floor((x - s.x0) / s.cell), j = Math.floor((z - s.z0) / s.cell); if (j < 0 || j >= s.h || i < 0) return '.'; return s.rows[j][i] || '.'; };
export const cemTile = (x0, z0, x1, z1) => !NOCEM && SITES.some(s => s.x0 < x1 && s.x1 > x0 && s.z0 < z1 && s.z1 > z0);

// no generic tree (the palms, the oranges) stands on a grave field or a cypress strip: src/props/tree-clear.js asks this
export function cemCleared(x, z) {
  for (const s of SITES) { if (x < s.x0 || x >= s.x1 || z < s.z0 || z >= s.z1) continue; const c = cellAt(s, x, z); if (c === 'T' || c === 'C') return true; }
  return false;
}

// the cypresses: a row for t.woodTrees (species 8, x, y, z, yaw, scale, tint r, g, b) on every second or third C cell, jittered, 0.55 to 0.95 of the 17 m model (a cemetery cypress is 9 to 16 m)
export function cemCypresses(x0, z0, x1, z1, skip) {
  const out = [];
  for (const s of SITES) {
    if (!(s.x0 < x1 && s.x1 > x0 && s.z0 < z1 && s.z1 > z0)) continue;
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      if (s.rows[j][i] !== 'C') continue;
      const cx = s.x0 + i * s.cell, cz = s.z0 + j * s.cell;
      if (cx < x0 - s.cell || cx >= x1 || cz < z0 - s.cell || cz >= z1) continue;
      const u = hash(cx * 0.37, cz * 0.53, 1.3); if (u > 0.13) continue;   // about half the cells: about one C cell in eight, so one cypress to 200 m2 of strip: a fraction of the real rows, which would cost the phone too many triangles; each is drawn at 0.55 to 0.95 of the model
      const x = cx + hash(cx, cz, 2.2) * s.cell, z = cz + hash(cz, cx, 3.1) * s.cell;
      if (x < x0 || x >= x1 || z < z0 || z >= z1 || skip(x, z)) continue;
      const k = 0.55 + hash(cx, cz, 4.4) * 0.4, v = 0.8 + hash(cx, cz, 5.5) * 0.3;
      out.push(8, x, groundY(x, z) - 0.1, z, hash(cx, cz, 6.6) * 6.28, k, v * 0.95, v, v * 0.92);
    }
  }
  return out;
}

// ------------------------------------------------------------------ the tombs
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => Math.pow(v, 2.2)); };
const STONE = ['#d9d3c2', '#cfc8b4', '#e2ded2', '#c9c1ab', '#d6cdb8', '#bdb6a3'].map(rgb), MARBLE = rgb('#ece9e0');
const CHAPEL = ['#e4ded0', '#d6c39a', '#d9b9a3', '#c4bfb2', '#e9e5da', '#cdb58c'].map(rgb), ROOF = ['#9c4b35', '#8a4632', '#6e6a64', '#a95a3c'].map(rgb);
// Flat-shaded faces share four vertices per quad. Normals are calculated
// once per face. Write straight to packed buffers while the tile streams.
class MB {
  constructor() {
    this.size = 0; this.n = 0;
    this.p = new Float32Array(960); this.normal = new Int8Array(960);
    this.c = new Uint8Array(960); this.uv = new Uint16Array(640);
    this.index = new Uint16Array(480);
  }
  grow() {
    for (const key of ['p', 'normal', 'c', 'uv', 'index']) {
      const old = this[key];
      const Type = key === 'index' && this.p.length / 3 > 65535 ? Uint32Array : old.constructor;
      this[key] = new Type(old.length * 2);
      this[key].set(old);
    }
  }
  // Bottom-left, bottom-right, then top-right and top-left, or just an apex.
  // Wind outwards about the solid centre, independently of the UV direction.
  face(key, col, k, a, b, c, d, repeat = 1, offset = 0) {
    const first = this.size, count = d ? 4 : 3;
    if ((first + count) * 3 > this.p.length) this.grow();
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const x = c[0] - a[0], y = c[1] - a[1], z = c[2] - a[2];
    const nx = dy * z - dz * y, ny = dz * x - dx * z, nz = dx * y - dy * x;
    const o = this.ctr, flip = nx * (a[0] - o[0]) + ny * (a[1] - o[1]) + nz * (a[2] - o[2]) < 0;
    const scale = (flip ? -127 : 127) / Math.hypot(nx, ny, nz);
    const uv = cemeteryUV[key], u = uv[0] + CEM_U * offset, end = u + (uv[2] - uv[0]) * repeat;
    for (let i = 0; i < count; i++) {
      const pos = i === 0 ? a : i === 1 ? b : i === 2 ? c : d;
      const v = this.size++, j = 3 * v;
      this.p[j] = pos[0]; this.p[j + 1] = pos[1]; this.p[j + 2] = pos[2];
      this.normal[j] = Math.round(nx * scale); this.normal[j + 1] = Math.round(ny * scale); this.normal[j + 2] = Math.round(nz * scale);
      for (let t = 0; t < 3; t++) this.c[j + t] = Math.round(col[t] * k * 255);
      this.uv[v * 2] = i === 2 && !d ? (u + end) / 2 : i === 1 || i === 2 ? end : u;
      this.uv[v * 2 + 1] = i < 2 ? uv[1] : uv[3];
    }
    for (let i = 2; i < count; i++) {
      const j = 3 * this.n++;
      this.index[j] = first; this.index[j + 1] = first + (flip ? i : i - 1);
      this.index[j + 2] = first + (flip ? i - 1 : i);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = 3 * this.size;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normal.slice(0, n), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, this.size * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(this.index.slice(0, this.n * 3), 1));
    return g;
  }
}

function run(mb, x, z, ux, uz, n, w, yb, yt) {
  const L = n * PU, P = (a, b, y) => [x + ux * a - uz * b, y, z + uz * a + ux * b];
  const r = hash(x, z, 7.7), col = r < .07 ? MARBLE : STONE[Math.floor(hash(x, z, 8.1) * STONE.length)];
  const offset = Math.floor(r * 4) / 4;
  mb.ctr = P(L / 2, 0, (yb + yt) / 2);
  for (const side of [-w, w]) {
    mb.face('base', col, side < 0 ? .8 : .87, P(0, side, yb), P(L, side, yb), P(L, side, yt), P(0, side, yt), n, offset);
  }
  for (const t of [0, L]) {
    mb.face('base', col, .76, P(t, -w, yb), P(t, w, yb), P(t, w, yt), P(t, -w, yt), .5);
  }
  mb.face('lid', col, 1, P(0, -w, yt), P(L, -w, yt), P(L, w, yt), P(0, w, yt), n, offset);
}

function chapel(mb, x, z, ux, uz, gy, seed) {
  const a = 1.4 + hash(seed, 1) * .3, b = 1.3 + hash(seed, 2) * .3;
  const y1 = gy + 2.2 + hash(seed, 3) * .8, ridge = y1 + .55 + hash(seed, 4) * .55;
  const wc = CHAPEL[Math.floor(hash(seed, 5) * CHAPEL.length)], rc = ROOF[Math.floor(hash(seed, 6) * ROOF.length)];
  const P = (i, j, y) => [x + ux * i - uz * j, y, z + uz * i + ux * j];
  // The hillside falls away from the sampled centre, particularly at Rotoli.
  // Extend the footing to the lowest corner without moving the roof.
  let y0 = gy - .15;
  for (const i of [-a, a]) for (const j of [-b, b]) {
    y0 = Math.min(y0, groundY(x + ux * i - uz * j, z + uz * i + ux * j) - .05);
  }
  mb.ctr = P(0, 0, gy + (y1 - gy) * .6);
  const entrance = hash(seed, 7) < .5 ? -a : a, e = .35;
  for (const t of [-a, a]) {
    mb.face(t === entrance ? 'portal' : 'side', wc, .87, P(t, -b, y0), P(t, b, y0), P(t, b, y1), P(t, -b, y1));
    mb.face(t === entrance && hash(seed, 8) < .7 ? 'gable' : 'rear', wc, .84, P(t, -b, y1), P(t, b, y1), P(t, 0, ridge));
  }
  for (const v of [-1, 1]) {
    const t = v * b, edge = v * (b + e);
    mb.face('side', wc, v < 0 ? .88 : .94, P(-a, t, y0), P(a, t, y0), P(a, t, y1), P(-a, t, y1));
    mb.face('tiles', rc, v < 0 ? .94 : 1, P(-a - e, edge, y1), P(a + e, edge, y1), P(a + e, 0, ridge), P(-a - e, 0, ridge));
  }
}

export function* cemSet(env, over) {
  const S = env.S;
  if (NOCEM || !cemTile(S.x0, S.z0, S.x1, S.z1)) return null;
  const mb = new MB();
  for (const s of SITES) {
    if (!(s.x0 < S.x1 && s.x1 > S.x0 && s.z0 < S.z1 && s.z1 > S.z0)) continue;
    // lattice indices that reach the tile: world -> (u, v) from the site's corner
    const ux = s.ux, uz = s.uz, vx = -uz, vz = ux, ox = s.x0, oz = s.z0;
    const lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const [cx, cz] of [[Math.max(S.x0, s.x0), Math.max(S.z0, s.z0)], [Math.min(S.x1, s.x1), Math.max(S.z0, s.z0)], [Math.max(S.x0, s.x0), Math.min(S.z1, s.z1)], [Math.min(S.x1, s.x1), Math.min(S.z1, s.z1)]]) {
      const du = (cx - ox) * ux + (cz - oz) * uz, dv = (cx - ox) * vx + (cz - oz) * vz;
      lo[0] = Math.min(lo[0], du); hi[0] = Math.max(hi[0], du); lo[1] = Math.min(lo[1], dv); hi[1] = Math.max(hi[1], dv);
    }
    for (let j = Math.floor(lo[1] / PV) - 1; j <= Math.ceil(hi[1] / PV) + 1; j++) {
      if (((j % 7) + 7) % 7 === 6) continue;   // a wider path
      if (over()) yield;
      let cur = null;   // the run being built: { x, z (its start), n, ymax, ymin }
      const flush = () => {
        if (!cur) return;
        run(mb, cur.x, cur.z, ux, uz, cur.n, UW / 2, cur.ymin - 0.25, cur.ymax + 0.75 + hash(cur.x, cur.z, 9.1) * 0.4); cur = null;
      };
      for (let i = Math.floor(lo[0] / PU) - 1; i <= Math.ceil(hi[0] / PU) + 1; i++) {
        const cu = (i + 0.5) * PU, cv = j * PV, x = ox + ux * cu + vx * cv, z = oz + uz * cu + vz * cv;
        if (x < S.x0 || x >= S.x1 || z < S.z0 || z >= S.z1 || cellAt(s, x, z) !== 'T') { flush(); continue; }
        const e = PU / 2 - 0.2;
        let ok = !env.inB(x, z) && !env.asphalt(x, z) && !env.nearWall(x, z, 1.0) && !env.inB(x + ux * e, z + uz * e) && !env.inB(x - ux * e, z - uz * e) && !env.asphalt(x + ux * e, z + uz * e) && !env.asphalt(x - ux * e, z - uz * e);
        if (ok && env.occHit(x, z, 1.2)) ok = false;
        const gy = ok ? groundY(x, z) : 0; if (ok && (gy < 0.3 || env.fall(x, z) > 0.4)) ok = false;
        if (!ok) { flush(); continue; }
        const seed = x * 1.7 + z * 0.9;
        if (hash(seed, 12.2) > s.dens) { flush(); continue; }
        if (hash(seed, 11.1) < s.chapel) { flush(); chapel(mb, x, z, ux, uz, gy, seed); continue; }
        const ga = groundY(x - ux * e, z - uz * e), gb = groundY(x + ux * e, z + uz * e), g0 = Math.min(gy, ga, gb), g1 = Math.max(gy, ga, gb);
        if (cur && (cur.n >= 8 || Math.max(cur.ymax, g1) - Math.min(cur.ymin, g0) > 0.7)) flush();
        if (!cur) cur = { x: x - ux * PU / 2, z: z - uz * PU / 2, n: 0, ymax: -1e9, ymin: 1e9 };
        cur.n++; cur.ymax = Math.max(cur.ymax, g1); cur.ymin = Math.min(cur.ymin, g0);
      }
      flush();
    }
  }
  if (!mb.n) return null;
  return { geo: mb.geometry(), n: mb.n };
}

export function cemMesh(set, parent, mat) {
  const g = set.geo; g.computeBoundingSphere();
  const m = new THREE.Mesh(g, cemeteryMaterial(mat)); m.name = 'prop_cemetery'; m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = g.boundingSphere;
  m.userData.kind = 'cemetery'; m.userData.maxd = CEM_FAR; m.userData.shadowd = 45; parent.add(m);
  return { mesh: m, geo: g, tris: set.n };
}
