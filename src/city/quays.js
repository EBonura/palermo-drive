// The quays, moles and piers of the harbour (board item n10). The bake (tools/quays.py, docs/TILES.md) puts a "quays" record in the tiles round the port:
//   d  decks [h, top, blend, ring (flat x, z), wall flags per edge]: flat ground at height h inside the ring; `top` rings are drawn here (a 2 m band over the water and the piers),
//      the others are the apron strip on the land side, paved by the street layers; `blend` rings fade into the terrain over BLEND m
//   w  wall pieces [x0, z0, x1, z1, h]: the seaward edges of the decks, minus the slipways and the free end of a long pier
// What this module does with them:
//   carve(x, z, y)   the ground: flat inside a deck, blended into the town beyond a strip, dredged beside a wall (so the sea floor cannot show in front of the wall), applied inside hooks.ground
//   walls            stone quay wall from the deck down to the sea floor, a coping stone along the top, bollards every 20 m, and the wall pieces are collision (the lapa stops at the edge
//                    except at a slipway or the end of a pier, where there is no wall and the ground falls away: the sea module takes the lapa from there)
//   freight          the ro-ro lots of the commercial port: semi-trailers in rows (no collision); the cranes are src/city/port-yard.js
import * as THREE from 'three';
import { groundY, pairs } from '../core/core.js';
import { dockCarve } from './port-yard.js';   // the empty dry dock of the shipyard is a water basin (src/city/port-yard.js)

const BLEND = 8, DREDGE = 6, SEA_FLOOR = -2.4, CELL = 16;
const hh = Math.hypot;

// ---------- registry ----------
let walls = null;
const byTile = new Map();      // tile key -> { rings, wallSegs, data, group }
const grid = new Map();        // cell -> rings whose box (grown by the reach of the carve) meets it
const ck = (ix, iz) => ix * 100003 + iz;
const HIT = new Uint16Array(4096), hk = (ix, iz) => (ix & 63) | ((iz & 63) << 6);   // how many filled cells fall on each of 4096 slots: the ground is asked thousands of times a frame, nearly always far from any quay, and a zero here answers without the map
export function initQuays({ wallGrid }) { walls = wallGrid; }

function inRing(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export function registerQuays(d, key) {
  unregisterQuays(key);
  const q = d.quays; if (!q) return;
  const rings = [], segs = [];
  for (const [h, top, blend, flat, flags] of q.d) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < flat.length; i += 2) { x0 = Math.min(x0, flat[i]); x1 = Math.max(x1, flat[i]); z0 = Math.min(z0, flat[i + 1]); z1 = Math.max(z1, flat[i + 1]); }
    const r = { h, top, blend, p: flat, flags, x0, z0, x1, z1 }; rings.push(r);
    const m = BLEND + 1;
    for (let ix = Math.floor((x0 - m) / CELL); ix <= Math.floor((x1 + m) / CELL); ix++) for (let iz = Math.floor((z0 - m) / CELL); iz <= Math.floor((z1 + m) / CELL); iz++) {
      const k = ck(ix, iz); let a = grid.get(k); if (!a) { grid.set(k, a = []); a.h = hk(ix, iz); HIT[a.h]++; } a.push(r);
    }
  }
  if (walls) for (const w of q.w) { const s = [w[0], w[1], w[2], w[3]]; walls.addSeg('q' + key, s, w[0], w[1], w[2], w[3]); segs.push(s); }   // (its own tile key: the physics of the tile coming and going leaves them alone)
  byTile.set(key, { rings, segs, data: d, group: null });
}
export function unregisterQuays(key) {
  const t = byTile.get(key); if (!t) return;
  if (walls) { walls.removeTile('q' + key); walls.removeTile('q' + key + 'f'); }
  const gone = new Set(t.rings);
  for (const [k, a] of grid) { let w = 0; for (let i = 0; i < a.length; i++) if (!gone.has(a[i])) a[w++] = a[i]; if (w) a.length = w; else { grid.delete(k); HIT[a.h]--; } }
  byTile.delete(key);
}
export const tileQuays = key => byTile.has(key);

// ---------- the ground ----------
export const carve = (x, z, y) => dockCarve(x, z, carveQuays(x, z, y));
function carveQuays(x, z, y) {
  const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL); if (HIT[hk(ix, iz)] === 0) return y;
  const a = grid.get(ck(ix, iz)); if (!a) return y;
  let inside = -1e9, best = 1e9, bw = false, bh = 0, bb = 0;
  for (const r of a) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && inRing(r.p, x, z)) { if (r.h > inside) inside = r.h; continue; }
    if (x < r.x0 - BLEND || x > r.x1 + BLEND || z < r.z0 - BLEND || z > r.z1 + BLEND) continue;
    const p = r.p, n = p.length;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, ax = p[i], az = p[i + 1], dx = p[j] - ax, dz = p[j + 1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = hh(x - ax - dx * t, z - az - dz * t);
      if (d < best) { best = d; bw = r.flags.charCodeAt(i >> 1) === 49; bh = r.h; bb = r.blend; }
    }
  }
  if (inside > -1e8) return inside;
  if (best >= BLEND) return y;
  if (bw) return best < DREDGE ? Math.min(y, SEA_FLOOR) : y;
  if (bb) { const t = best / BLEND; return bh * (1 - t * t * (3 - 2 * t)) + y * (t * t * (3 - 2 * t)); }
  return y;
}
const landSide = (x, z) => { const a = grid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false; for (const r of a) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && inRing(r.p, x, z)) return true; return false; };

// ---------- the meshes ----------
let matDeck = null, matWall = null, matProp = null;
function mats() {
  if (matDeck) return;
  const tex = (w, h, paint, rep) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; paint(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  matDeck = new THREE.MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: tex(128, 128, (g, w, h) => {
    g.fillStyle = '#9d9a92'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(60,58,52,0.10)' : 'rgba(235,230,215,0.10)'; g.fillRect(Math.random() * w, Math.random() * h, 2.5, 2.5); }
    g.strokeStyle = 'rgba(50,48,44,0.45)'; g.lineWidth = 1.5; g.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);                 // the slab joints
  }) });
  matWall = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, map: tex(128, 256, (g, w, h) => {
    g.fillStyle = '#8c8a82'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,38,34,0.55)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = ((y / 32) & 1) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
    for (let i = 0; i < 500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(50,48,42,0.12)' : 'rgba(230,225,210,0.10)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    const gr = g.createLinearGradient(0, h * 0.62, 0, h); gr.addColorStop(0, 'rgba(40,70,40,0)'); gr.addColorStop(1, 'rgba(36,66,38,0.7)'); g.fillStyle = gr; g.fillRect(0, h * 0.62, w, h * 0.38);   // weed and wet stone below the waterline
  }) });
  matProp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 });
}
const C = h => new THREE.Color(h);
const SHADE = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);

class Bf {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  tri(a, b, c, n, col, uv) { for (const [v, i] of [[a, 0], [b, 1], [c, 2]]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col.r, col.g, col.b); this.u.push(uv ? uv[i][0] : 0, uv ? uv[i][1] : 0); } }
  quad(a, b, c, d, n, col, uv) { this.tri(a, b, c, n, col, uv && [uv[0], uv[1], uv[2]]); this.tri(a, c, d, n, col, uv && [uv[0], uv[2], uv[3]]); }
  // an axis-aligned box rotated about y by `ry` (the local x runs along the quay): centre (x, z), base y0, size sx, sy, sz
  box(x, y0, z, sx, sy, sz, ry, col) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, y0 + ly, z - lx * s + lz * c], hx = sx / 2, hz = sz / 2;
    const v = [P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), P(-hx, sy, -hz), P(hx, sy, -hz), P(hx, sy, hz), P(-hx, sy, hz)];
    const f = (a, b, cc, d, n, k) => this.quad(v[a], v[b], v[cc], v[d], n, SHADE(col, k));
    f(4, 7, 6, 5, [0, 1, 0], 1.0);
    f(3, 7, 4, 0, [-c, 0, s], 0.8); f(1, 5, 6, 2, [c, 0, -s], 0.85); f(0, 4, 5, 1, [-s, 0, -c], 0.75); f(2, 6, 7, 3, [s, 0, c], 0.9);
  }
  cyl(x, y0, z, r, h, seg, col) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), k = SHADE(col, 0.8 + 0.2 * Math.cos((a0 + a1) / 2));
      this.quad([x + c0 * r, y0, z + s0 * r], [x + c1 * r, y0, z + s1 * r], [x + c1 * r, y0 + h, z + s1 * r], [x + c0 * r, y0 + h, z + s0 * r], [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)], k);
      this.tri([x, y0 + h, z], [x + c0 * r, y0 + h, z + s0 * r], [x + c1 * r, y0 + h, z + s1 * r], [0, 1, 0], col);
    }
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    return new THREE.Mesh(g, mat);
  }
}
function rng(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function buildQuayMeshes(key, tile) {
  const t = byTile.get(key); if (!t) return null;
  if (t.group) return t.group;
  mats();
  const g = new THREE.Group(); g.name = 'quays ' + key;
  if (walls && t.freightWalls) walls.removeTile('q' + key + 'f');
  const deck = new Bf(), wall = new Bf(), prop = new Bf();
  const white = C('#ffffff');
  // the decks over the water: flat tops
  for (const r of t.rings) {
    if (!r.top) continue;
    const pts = pairs(r.p).map(p => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(pts, []);
    for (const f of tri) {
      let a = pts[f[0]], b = pts[f[1]], c = pts[f[2]];
      if ((b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 0) [b, c] = [c, b];
      const y = r.h + 0.02;
      deck.tri([a.x, y, a.y], [b.x, y, b.y], [c.x, y, c.y], [0, 1, 0], white, [[a.x / 4, a.y / 4], [b.x / 4, b.y / 4], [c.x / 4, c.y / 4]]);
    }
  }
  // the walls: stone face from the deck to the sea floor, coping along the top, bollards
  const stone = C('#c9c4b6'), iron = C('#2d2f33'), carry = { v: 3 };
  for (const w of t.data.quays.w) {
    const [x0, z0, x1, z1, h] = w, L = hh(x1 - x0, z1 - z0); if (L < 0.4) continue;
    const ux = (x1 - x0) / L, uz = (z1 - z0) / L; let nx = uz, nz = -ux;   // a normal: make it point out to sea (the side that is not deck or land)
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (landSide(mx + nx * 0.5, mz + nz * 0.5) || (!landSide(mx - nx * 0.5, mz - nz * 0.5) && groundY(mx + nx * 3, mz + nz * 3) > groundY(mx - nx * 3, mz - nz * 3))) { nx = -nx; nz = -nz; }
    const yt = h + 0.02, yb = SEA_FLOOR - 0.2, nn = [nx, 0, nz];
    wall.quad([x0, yb, z0], [x1, yb, z1], [x1, yt, z1], [x0, yt, z0], nn, white, [[0, 0], [L / 4, 0], [L / 4, (yt - yb) / 4], [0, (yt - yb) / 4]]);
    // coping: a 0.45 m wide light stone course on the land side of the edge
    const ry = Math.atan2(-uz, ux);
    prop.box(mx - nx * 0.22, yt - 0.02, mz - nz * 0.22, L + 0.02, 0.26, 0.45, ry, stone);
    // bollards
    carry.v -= L;
    while (carry.v < 0 && L > 3) { const s = L + carry.v, px = x0 + ux * s - nx * 1.0, pz = z0 + uz * s - nz * 1.0; prop.cyl(px, yt, pz, 0.24, 0.5, 8, iron); prop.cyl(px, yt + 0.5, pz, 0.32, 0.12, 8, iron); carry.v += 20; }
    if (carry.v < 0) carry.v = 0;
  }
  if (deck.p.length) { const m = deck.mesh(matDeck); m.receiveShadow = true; g.add(m); }
  if (wall.p.length) { const m = wall.mesh(matWall); m.receiveShadow = true; g.add(m); }
  freight(key, t, prop);
  if (prop.p.length) { const m = prop.mesh(matProp); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  t.group = g;
  return g;
}
export function disposeQuayMeshes(key) {
  const t = byTile.get(key); if (!t || !t.group) return;
  t.group.removeFromParent(); t.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  t.group = null;
  if (walls) walls.removeTile('q' + key + 'f'); t.freightWalls = false;
}

// ---------- the commercial port: gantry cranes and container stacks ----------
// The commercial port as the Esri aerial and the Mapillary drives along Via Crispi show it (outskirts lane ovest, 12 Dec): no container terminal and no gantry cranes. The quays carry
// ro-ro traffic: lots of semi-trailers (12 m, white, cream, pale blue, a few dark blue and red) parked in rows beside the ferry berths. The yellow harbour cranes are drawn by
// src/city/port-yard.js (they have to show from far); this only adds the trailer lots, merged into the quay props of the tile. Drivable through (no collision): the lots are fenced in the map.
// lot: [centre x, centre z, size along the rows, size across, yaw of the rows (rad), fill share]; the rows are read off the aerial (z19) by eye.
const TRAILER_COL = ['#e8e6df', '#e8e6df', '#e8e6df', '#d9cfb4', '#d9cfb4', '#d9cfb4', '#bfc9d4', '#2f4f86'];
const LOTS = [
  [107, -1907, 86, 88, 0.14, 0.62],     // north lot beside the quay edge (aerial 64..154, -1950..-1864)
  [107, -1817, 86, 92, 0.14, 0.62],     // the second lot under the harbour cranes
  [86, -1685, 70, 120, 0.95, 0.5],      // west lot, rows at an angle (aerial 49..124, -1747..-1620)
  [437, -1450, 118, 45, 0, 0.55],       // the tip of the long pier east of the ferry berths (375..500, -1478..-1425)
];
function freight(key, t, prop) {
  const ti = Math.floor(key / 1000) - 200, tj = key % 1000 - 200, rn = rng(key);
  for (const [cx, cz, A, Bw, yaw, fill] of LOTS) {
    if (Math.floor(cx / 500) !== ti || Math.floor(cz / 500) !== tj) continue;
    const f = [Math.sin(yaw), Math.cos(yaw)], s = [f[1], -f[0]];   // f along the trailers' length, s across
    const gx = Math.floor(A / 13.2), gz = Math.floor(Bw / 3.4);
    for (let i = 0; i < gx; i++) for (let j = 0; j < gz; j++) {
      if (rn() > fill || (j % 4 === 3)) continue;   // an aisle every fourth row
      const u = (i - (gx - 1) / 2) * 13.2 + (rn() - 0.5) * 1.2, v = (j - (gz - 1) / 2) * 3.4, px = cx + f[0] * u + s[0] * v, pz = cz + f[1] * u + s[1] * v;
      const y0 = groundY(px, pz), c = C(TRAILER_COL[Math.floor(rn() * TRAILER_COL.length)]);
      prop.box(px, y0 + 0.9, pz, 12.2, 3.1, 2.55, Math.atan2(-f[1], f[0]), SHADE(c, 0.9 + 0.2 * rn()));
      prop.box(px, y0 + 0.15, pz, 12.0, 0.75, 2.3, Math.atan2(-f[1], f[0]), SHADE(C('#2d2f33'), 1));   // the chassis and wheels under the box
    }
  }
}
