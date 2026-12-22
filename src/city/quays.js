import { inCala, southCurve } from './cala-ground.js';
import { erasmoQuays } from './erasmo-ground.js';
import { setCrest } from '../walls/clearance.js';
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
import { Freight, NEUTRAL, freightMaterial } from '../props/freight-geometry.js';
import { freightUV } from '../props/freight-atlas.js';
import { freeCanvas } from '../render/texture-engine.js';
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
  const q = d.quays || erasmoQuays(key); if (!q) return;
  southCurve(q, key);
  const rings = [], segs = [];
  for (const [h, top, blend, flat, flags] of q.d) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < flat.length; i += 2) { x0 = Math.min(x0, flat[i]); x1 = Math.max(x1, flat[i]); z0 = Math.min(z0, flat[i + 1]); z1 = Math.max(z1, flat[i + 1]); }
    let area = 0; for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) area += flat[j] * flat[i + 1] - flat[i] * flat[j + 1];
    const r = { h, top, blend, p: flat, flags, x0, z0, x1, z1, turn: Math.sign(area) }; rings.push(r);   // turn: which side of an edge is out
    const m = BLEND + 1;
    for (let ix = Math.floor((x0 - m) / CELL); ix <= Math.floor((x1 + m) / CELL); ix++) for (let iz = Math.floor((z0 - m) / CELL); iz <= Math.floor((z1 + m) / CELL); iz++) {
      const k = ck(ix, iz); let a = grid.get(k); if (!a) { grid.set(k, a = []); a.h = hk(ix, iz); HIT[a.h]++; } a.push(r);
    }
  }
  if (walls) for (const w of q.w) { const s = [w[0], w[1], w[2], w[3]]; setCrest(s, w[4]+.26, w[4]+.26); walls.addSeg('q' + key, s, w[0], w[1], w[2], w[3]); segs.push(s); }   // (its own tile key: the physics of the tile coming and going leaves them alone)
  byTile.set(key, { rings, segs, quays: q, group: null });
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
  let inside = -1e9, best = 1e9, bw = false, bh = 0, bb = 0, wet = false;
  for (const r of a) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && inRing(r.p, x, z)) { if (r.h > inside) inside = r.h; continue; }
    if (x < r.x0 - BLEND || x > r.x1 + BLEND || z < r.z0 - BLEND || z > r.z1 + BLEND) continue;
    const p = r.p, n = p.length;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, ax = p[i], az = p[i + 1], dx = p[j] - ax, dz = p[j + 1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = hh(x - ax - dx * t, z - az - dz * t);
      // in front of a wall it is deep water, also beside the root of a pontoon, where a joint without a wall is nearer (it left a wedge of sand against the quay of La Cala)
      if (d < DREDGE && t > 0 && t < 1 && r.flags.charCodeAt(i >> 1) === 49 && ((x - ax) * dz - (z - az) * dx) * r.turn > 0) wet = true;
      if (d < best) { best = d; bw = r.flags.charCodeAt(i >> 1) !== 48; bh = r.h; bb = r.blend; }
    }
  }
  if (inside > -1e8) return inside;
  if (best >= BLEND) return y;
  if (wet) return Math.min(y, SEA_FLOOR);
  if (bw) return best < DREDGE ? Math.min(y, SEA_FLOOR) : y;
  if (bb) { const t = best / BLEND; return bh * (1 - t * t * (3 - 2 * t)) + y * (t * t * (3 - 2 * t)); }
  return y;
}
const landSide = (x, z) => { const a = grid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false; for (const r of a) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && inRing(r.p, x, z)) return true; return false; };

// ---------- the meshes ----------
let matDeck = null, matWall = null;
function mats() {
  if (matDeck) return;
  const tex = (w, h, paint) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; paint(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return freeCanvas(t, paint); };
  matDeck = new THREE.MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: tex(128, 128, (g, w, h) => {
    const rand = rng(863);
    // Four poured slabs per repeat. Broken aggregate along recessed
    // joints and a thin salt lip on each edge. Same 128 px deck map.
    g.fillStyle = '#746f66'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      g.fillStyle = ['#aaa69b', '#a19d93', '#a5a195', '#a4a095'][x / 64 + y / 32];
      g.fillRect(x + 1, y + 1, 63, 63);
      g.fillStyle = '#f9ecd446';
      g.fillRect(x + 1, y + 1, 62, 1); g.fillRect(x + 1, y + 2, 1, 61);
      for (let i = 0; i < 15; i++) {
        g.fillStyle = i % 2 ? '#47382e16' : '#fff4d817';
        const a = 1 + 55 * rand();
        g.fillRect(x + a, y + 1, 1 + rand() * 7, 1 + rand() * 3);
        g.fillRect(x + 1, y + a, 1 + rand() * 3, 1 + rand() * 7);
      }
    }
    for (let i = 0; i < 700; i++) {
      g.fillStyle = rand() < .5 ? '#3730241c' : '#fff4dc1c';
      g.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 2);
    }
  }) });
  matWall = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, map: tex(128, 256, (g, w, h) => {
    const rand = rng(1863);
    g.fillStyle = '#8c8a82'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,38,34,0.55)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = ((y / 32) & 1) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
    // Salt bleaching along the upper edge of each course and dark weeps
    // below the vertical joints. Keep a seamless pattern across the repeat.
    for (let y = 0; y < h; y += 32) {
      for (let x = ((y / 32) & 1) * 32 - 64; x < w; x += 64) {
        g.fillStyle = rand() < .5 ? '#decf9d22' : '#3b302720';
        g.fillRect(x + 1, y + 1, 62, 30);
        g.fillStyle = '#ffefc654'; g.fillRect(x + 2, y + 1, 60, 1);
        for (let i = 0; i < 6; i++) {
          g.fillStyle = '#342f2219';
          g.fillRect((x + w + rand() * 8 - 4) % w, y + 30, 1 + rand() * 2, 2 + rand() * 17);
        }
      }
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(50,48,42,0.12)' : 'rgba(230,225,210,0.10)'; g.fillRect(rand() * w, rand() * h, 3, 3); }
    const gr = g.createLinearGradient(0, h * 0.62, 0, h); gr.addColorStop(0, 'rgba(40,70,40,0)'); gr.addColorStop(1, 'rgba(36,66,38,0.7)'); g.fillStyle = gr; g.fillRect(0, h * 0.62, w, h * 0.38);   // weed and wet stone below the waterline
  }) });
}
const C = h => new THREE.Color(h);
// Outward wound sides and a flat cap. The old cylinders faced inward and
// had an internal cap at the neck. Both pieces share the freight paint.
function mooring(m, x, y, z) {
  m.at(x, y, z);
  const ring = (r, h) => Array.from({ length: 7 }, (_, i) => {
    const a = -i * 2 * Math.PI / 7;
    return [Math.cos(a) * r, h, Math.sin(a) * r];
  });
  const base = ring(.26, 0), neck = ring(.205, .48), lip = ring(.32, .48), cap = ring(.30, .62);
  const iron = [.24, .26, .3];
  for (let i = 0; i < cap.length; i++) {
    const j = (i + 1) % cap.length;
    m.face('mooring', iron, [base[i], base[j], neck[j], neck[i]]);
    m.face('mooring', NEUTRAL, [lip[i], lip[j], cap[j], cap[i]]);
  }
  m.face('plain', [.13, .11, .08], cap, cap.flatMap(() => freightUV.plain.slice(0, 2)));
}

// Deck and masonry do not consume vertex colours. Index the triangulated
// rings and the wall corners directly so a large pier uploads each point once.
class Surface {
  constructor() { this.p = []; this.n = []; this.u = []; this.index = []; }
  point(x, y, z, normal, u, v) {
    this.p.push(x, y, z); this.n.push(...normal); this.u.push(u, v);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.index);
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
  const deck = new Surface(), wall = new Surface(), prop = new Freight();
  const up = [0, 1, 0];
  // the decks over the water: flat tops
  for (const r of t.rings) {
    // Continue the existing two-metre rim across the dry core of the
    // Arenella mole before fitGroundMesh lowers the grid beneath it.
    const core = !r.top && (r.x0 >= 860 && r.x1 <= 1060 &&
      r.z0 >= -3340 && r.z1 <= -3165 || inCala(r.x0, r.z0, r.x1, r.z1));   // (and across the apron of La Cala: src/city/cala-ground.js)
    if (!r.top && !core) continue;
    const pts = pairs(r.p).map(p => new THREE.Vector2(p[0], p[1])), tri = THREE.ShapeUtils.triangulateShape(pts, []);
    if (!tri.length) continue;
    const offset = deck.p.length / 3;
    // The outer mole also carries an asphalt strip at the driving grade.
    const deckY = r.h + (r.top === 2 || core ? -.035 : .02);
    for (const p of pts) deck.point(p.x, deckY, p.y, up, p.x / 4, p.y / 4);
    for (const [i, j, k] of tri) {
      const a = pts[i], b = pts[j], c = pts[k];
      const flip = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 0;
      deck.index.push(offset + i, offset + (flip ? k : j), offset + (flip ? j : k));
    }
  }
  // Retaining walls on the Diga Foranea already carry collision and
  // coping. Close only the exposed face below the deck, down to sea level.
  for (const r of t.rings) {
    if (r.top !== 2) continue;
    for (let i = 0; i < r.flags.length; i++) {
      if (r.flags[i] !== '2') continue;
      const j = (i + 1) % r.flags.length;
      const x = r.p[i*2], z = r.p[i*2+1], u = r.p[j*2], v = r.p[j*2+1];
      const len = hh(u-x, v-z), base = wall.p.length / 3;
      const nn = [(v-z)/len, 0, (x-u)/len];
      wall.point(x, -2, z, nn, 0, 0); wall.point(u, -2, v, nn, len/4, 0);
      wall.point(u, r.h+.02, v, nn, len/4, .905); wall.point(x, r.h+.02, z, nn, 0, .905);
      wall.index.push(base, base+2, base+1, base, base+3, base+2);
    }
  }
  // the walls: stone face from the deck to the sea floor, coping along the top, bollards
  const stone = C('#c9c4b6').toArray(), carry = { v: 3 };
  for (const w of t.quays.w) {
    const [x0, z0, x1, z1, h] = w, L = hh(x1 - x0, z1 - z0); if (L < 0.4) continue;
    const ux = (x1 - x0) / L, uz = (z1 - z0) / L; let nx = uz, nz = -ux;   // a normal: make it point out to sea (the side that is not deck or land)
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (landSide(mx + nx * 0.5, mz + nz * 0.5) || (!landSide(mx - nx * 0.5, mz - nz * 0.5) && groundY(mx + nx * 3, mz + nz * 3) > groundY(mx - nx * 3, mz - nz * 3))) { nx = -nx; nz = -nz; }
    const yt = h + 0.02, yb = SEA_FLOOR - 0.2, nn = [nx, 0, nz];
    const base = wall.p.length / 3;
    wall.point(x0, yb, z0, nn, 0, 0); wall.point(x1, yb, z1, nn, L / 4, 0);
    wall.point(x1, yt, z1, nn, L / 4, Math.min(1, (yt - yb) / 4)); wall.point(x0, yt, z0, nn, 0, Math.min(1, (yt - yb) / 4));
    // Match outward normals: the double-sided shader flips back-facing normals.
    if (nx * uz - nz * ux > 0) wall.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    else wall.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    // coping: a 0.45 m wide light stone course on the land side of the edge
    prop.at(mx - nx * .22, yt - .02, mz - nz * .22, -uz, ux);
    prop.shell(-L / 2 - .01, 0, -.225, L / 2 + .01, .26, .225, stone);
    // bollards
    carry.v -= L;
    while (carry.v < 0 && L > 3) { const s = L + carry.v, px = x0 + ux * s - nx * 1.0, pz = z0 + uz * s - nz * 1.0; mooring(prop, px, yt, pz); carry.v += 20; }
    if (carry.v < 0) carry.v = 0;
  }
  if (deck.p.length) { const m = deck.mesh(matDeck); m.receiveShadow = true; g.add(m); }
  if (wall.p.length) { const m = wall.mesh(matWall); m.receiveShadow = true; g.add(m); }
  freight(key, t, prop);
  if (prop.p.length) { const m = new THREE.Mesh(prop.geo(), freightMaterial()); m.castShadow = true; m.receiveShadow = true; g.add(m); }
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
      // Same seeded footprint, now with a visible gap between landing gear
      // and rear axles. No per-tyre cylinders in these densely packed rows.
      prop.at(px, y0, pz, f[0], f[1]);
      const tint = c.multiplyScalar(.9 + .2 * rn()).toArray().map(v => Math.min(v, 1));
      prop.shell(-1.275, .9, -6.1, 1.275, 4, 6.1, tint, j % 3 ? 'curtain' : 'box', 'end', 'rear', 'roof', NEUTRAL);
      prop.shell(-1.15, 0, -5.62, 1.15, .9, -2.44, NEUTRAL, 'bogie', null, 'plain', null, [.022, .022, .026]);
      prop.face('plain', [.022, .022, .026], [[-1.15, 0, -2.44], [1.15, 0, -2.44], [1.15, .9, -2.44], [-1.15, .9, -2.44]]);
      const stand = [[-.76, 0, 3.9], [.76, 0, 3.9], [.8, .9, 3.9], [-.8, .9, 3.9]];
      prop.face('plain', [.05, .052, .054], stand);
      prop.face('plain', [.05, .052, .054], stand.reverse());
    }
  }
}
