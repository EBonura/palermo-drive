// Cemetery fill (12 Dec 2026, outskirts lane ovest, cemeteries and river). The big cemeteries of Palermo were bare green ground with a few scattered trees. On the Esri World Imagery aerial
// (looked at, not stored) Sant'Orsola with Santo Spirito, the Cappuccini cemetery, Santa Maria dei Rotoli and Santa Maria di Gesu are dense fields of pale low tombs and small family chapels in
// straight rows, split by paths, with rows of cypresses between the blocks. No street photo looks inside (Mapillary has the walls, the road trees and the Cappuccini and Rotoli fronts only), so
// what is built is what the aerial shows and nothing more: no gate, no facade, no inscription.
// Where: src/props/cemetery-data.js holds a 5 m grid per cemetery (T tombs, C cypress crowns), made from the aerial's brightness, saturation and contrast inside the OSM cemetery polygons.
// Tombs: on a lattice rotated to the rows' direction (measured on the aerial), a unit is 5.8 m along the row and 2.3 m across, every 4.5 m, every seventh row left out as a wider path; a unit
// is built where its centre falls on a T cell (not on a building, asphalt, a mapped wall or water). Neighbouring units in a row are welded into one low box whose top alternates two pale shades
// (the single tombs), so a row of five tombs is 10 + 8 triangles. About one unit in a few is a small chapel with a pitched roof (the aerial shows them in the Cappuccini and Santa Maria di Gesu
// blocks, among the tombs at the other two). Cypresses: not drawn here but planted through the tile's tree list (t.woodTrees, species 8, the slim cypress) by cemCypresses(), so they have the three
// levels, the culling and the trunk of every other tree. All of a tile's tombs are ONE vertex-coloured mesh (one draw call) culled by distance (CEM_FAR) by the cull loop of props.js.
// Not verified: the real tomb and chapel sizes (read by eye against the cars and walls of the aerial), their colours (pale stone, a few ochre, pink, white), the heights, the exact cypress count.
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
class MB {
  constructor() { this.p = []; this.c = []; this.n = 0; this.ctr = [0, 0, 0]; }
  // outward winding: a triangle is turned if its normal points at the centre of the solid being built (this.ctr)
  tri(col, k, a, b, c) {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const o = this.ctr; if (nx * ((a[0] + b[0] + c[0]) / 3 - o[0]) + ny * ((a[1] + b[1] + c[1]) / 3 - o[1]) + nz * ((a[2] + b[2] + c[2]) / 3 - o[2]) < 0) { const t = b; b = c; c = t; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) this.c.push(col[0] * k, col[1] * k, col[2] * k); this.n++;
  }
  quad(col, k, a, b, c, d) { this.tri(col, k, a, b, c); this.tri(col, k, a, c, d); }
}
// a run of n units from p0 along (ux, uz): one box, the top cut in n pieces of two shades. yb: the foot, yt: the top; w: half width
function run(mb, x, z, ux, uz, n, w, yb, yt, cols) {
  const vx = -uz, vz = ux, L = n * PU, P = (a, b, y) => [x + ux * a + vx * b, y, z + uz * a + vz * b];
  const sd = cols[0]; mb.ctr = P(L / 2, 0, (yb + yt) / 2);
  for (let i = 0; i < n; i += 2) { const e = Math.min(i + 2, n); mb.quad(cols[(i >> 1) % cols.length], 1, P(i * PU, -w, yt), P(i * PU, w, yt), P(e * PU, w, yt), P(e * PU, -w, yt)); }   // (one top piece for two units: 2 triangles for 11 m of tombs)
  mb.quad(sd, 0.72, P(0, -w, yb), P(L, -w, yb), P(L, -w, yt), P(0, -w, yt));   // the long sides (counter-clockwise seen from outside)
  mb.quad(sd, 0.8, P(0, w, yb), P(0, w, yt), P(L, w, yt), P(L, w, yb));
  mb.quad(sd, 0.66, P(0, -w, yb), P(0, -w, yt), P(0, w, yt), P(0, w, yb));   // the two ends
  mb.quad(sd, 0.66, P(L, -w, yb), P(L, w, yb), P(L, w, yt), P(L, -w, yt));
}
// a small family chapel at (x, z): walls a x b, height h, gable roof along the row
function chapel(mb, x, z, ux, uz, gy, seed) {
  const vx = -uz, vz = ux, a = 1.4 + hash(seed, 1) * 0.3, b = 1.3 + hash(seed, 2) * 0.3, h = 2.2 + hash(seed, 3) * 0.8, ry = h + 0.7 + hash(seed, 4) * 0.3;
  const wc = CHAPEL[Math.floor(hash(seed, 5) * CHAPEL.length)], rc = ROOF[Math.floor(hash(seed, 6) * ROOF.length)];
  const P = (i, j, y) => [x + ux * i + vx * j, y, z + uz * i + vz * j], y0 = gy - 0.15, y1 = gy + h; mb.ctr = P(0, 0, gy + h * 0.6);
  mb.quad(wc, 0.8, P(-a, -b, y0), P(a, -b, y0), P(a, -b, y1), P(-a, -b, y1));
  mb.quad(wc, 0.86, P(-a, b, y0), P(-a, b, y1), P(a, b, y1), P(a, b, y0));
  mb.quad(wc, 0.7, P(-a, -b, y0), P(-a, -b, y1), P(-a, b, y1), P(-a, b, y0));
  mb.quad(wc, 0.7, P(a, -b, y0), P(a, b, y0), P(a, b, y1), P(a, -b, y1));
  const g = gy + ry, e = 0.35;   // eaves overhang e, ridge along the row
  mb.quad(rc, 0.9, P(-a - e, -b - e, y1), P(a + e, -b - e, y1), P(a + e, 0, g), P(-a - e, 0, g));
  mb.quad(rc, 1, P(-a - e, b + e, y1), P(-a - e, 0, g), P(a + e, 0, g), P(a + e, b + e, y1));
  mb.tri(wc, 0.7, P(-a, -b, y1), P(-a, 0, g), P(-a, b, y1)); mb.tri(wc, 0.7, P(a, -b, y1), P(a, b, y1), P(a, 0, g));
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
        const c = [], r = hash(cur.x, cur.z, 7.7);
        for (let i = 0; i < cur.n; i++) c.push(r < 0.07 ? MARBLE : STONE[Math.floor(hash(cur.x + i, cur.z - i, 8.1) * STONE.length)]);
        run(mb, cur.x, cur.z, ux, uz, cur.n, UW / 2, cur.ymin - 0.25, cur.ymax + 0.75 + hash(cur.x, cur.z, 9.1) * 0.4, c); cur = null;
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
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(mb.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(mb.c, 3)); g.computeVertexNormals();
  return { geo: g, n: mb.n };
}

export function cemMesh(set, parent, mat) {
  const g = set.geo; g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.name = 'prop_cemetery'; m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = g.boundingSphere;
  m.userData.kind = 'cemetery'; m.userData.maxd = CEM_FAR; m.userData.shadowd = 45; parent.add(m);
  return { mesh: m, geo: g, tris: set.n };
}
