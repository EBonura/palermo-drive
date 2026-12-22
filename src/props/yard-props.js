// Yard props and marina boats (12 Dec 2026, outskirts props lane). Called from generate() and instantiate() in src/props/props.js, one hook each; nothing here runs per frame.
//
// A. Industrial yards. The sheds of the north-west estate (Via Ugo La Malfa, Via Nicoletti, Castelforte, Viale Regione Siciliana nord-ovest: STYLE_FIX 'ind' in src/city/height-fix-ind.js and
//    height-fix-ovest.js, or OSM industrial / warehouse / factory) and of the Brancaccio estate (src/city/ind-zones.js indAt) stood in bare yards. The Esri World Imagery aerial (looked at, not
//    stored; outskirts/est/props/aer-*.jpg) shows, between plot wall and shed, the same few things: articulated trailers parked without a cab along a wall, rigid box lorries, 20 ft and 40 ft shipping
//    containers (blue, red, green, orange, grey, a few stacked two high), pallets with wrapped goods, drum and crate stacks, skips. Street photos (Mapillary) only see the wall and the gate, not inside.
//    Built here: eight indexed models sharing a small atlas, laid on open ground next to the sheds (parallel to the nearest shed wall), a few per shed, chosen by a hash of the building, so a yard is the same on every
//    visit. The whole tile's yard is ONE merged vertex-coloured mesh (one draw call), drawn within YARD_FAR of the camera by the cull loop of props.js.
//    Not placed: inside a building, on asphalt or within 7 m of a road edge (the plot wall and its gate stand there), within 1.3 m of a mapped wall, over water, on a slope, on another prop.
//    Not verified: which plots are really lorry parks; the prop colours (read off the aerial at 0.3 m/px, so only the common ones).
// B. Marinas. The Arenella harbour and the Acquasanta marina (Villa Igiea) lay nearly empty (src/landmarks/lmc-out-centro-nord.js drew a fifth of the berths as merged landmark hulls, 1,500 to 2,000 triangles
//    a harbour). The aerial shows every finger pontoon full: white motor boats of 6 to 11 m and sailing boats with a mast, stern to the pontoon, bows out. Here: a motor boat (29 triangles) and a
//    sailing boat with a mast (42), both INSTANCED (two draw calls a tile for any number of boats), a berth every 3.7 m on both sides of each mapped pontoon, about one in eight left empty, only where the
//    ground is under 0.4 m of water. The pontoon lines are the OSM 'pier' lines read for the old landmark (PIERS below, copied from it; the landmark entries are removed).
//    Not verified: the real boats and their number; the longest yachts reuse the motor boat template.
import * as THREE from 'three';
import { Freight, freightMaterial, wheels, drum, NEUTRAL } from './freight-geometry.js';
import { boatGeo, marinaMaterial } from './marina.js';
import { groundY } from '../core/core.js';
import { indAt } from '../city/ind-zones.js';
import { STYLE_FIX } from '../city/height-fix-ovest.js';

const hh = Math.hypot, TAU = Math.PI * 2;
const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
export const YARD_FAR = 260, BOAT_FAR = 380;   // m: drawn within these (cull loop of props.js)

// ------------------------------------------------------------------ a tiny vertex-colour builder (the one of props.js is private)
export class MB {
  constructor() { this.p = []; this.c = []; }
  vert(v, col, k) { this.p.push(v[0], v[1], v[2]); this.c.push(col[0] * k, col[1] * k, col[2] * k); }
  tri(col, a, b, c, k = 1) { this.vert(a, col, k); this.vert(b, col, k); this.vert(c, col, k); }
  quad(col, a, b, c, d, k = 1) { this.tri(col, a, b, c, k); this.tri(col, a, c, d, k); }
  // outward winding: a convex solid given its centre
  face(col, vs, ctr, k = 1) {
    const [a, b, c] = vs, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const mx = (a[0] + b[0] + c[0]) / 3 - ctr[0], my = (a[1] + b[1] + c[1]) / 3 - ctr[1], mz = (a[2] + b[2] + c[2]) / 3 - ctr[2];
    if (nx * mx + ny * my + nz * mz < 0) vs = vs.slice().reverse();
    for (let i = 1; i < vs.length - 1; i++) this.tri(col, vs[0], vs[i], vs[i + 1], k);
  }
  // rect bottom [x0,z0,x1,z1] at y0 to rect top at y1; k0 shades the foot, bot: draw the underside
  frust(y0, r0, y1, r1, col, k0 = 0.78, k1 = 1, bot = false) {
    const ctr = [(r0[0] + r0[2] + r1[0] + r1[2]) / 4, (y0 + y1) / 2, (r0[1] + r0[3] + r1[1] + r1[3]) / 4];
    const b = [[r0[0], y0, r0[1]], [r0[2], y0, r0[1]], [r0[2], y0, r0[3]], [r0[0], y0, r0[3]]], t = [[r1[0], y1, r1[1]], [r1[2], y1, r1[1]], [r1[2], y1, r1[3]], [r1[0], y1, r1[3]]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(col, [b[i], b[j], t[j], t[i]], ctr, (k0 + k1) / 2); }
    this.face(col, t, ctr, k1); if (bot) this.face(col, b, ctr, k0);
  }
  box(x0, y0, z0, x1, y1, z1, col, k0 = 0.8, k1 = 1) { this.frust(y0, [x0, z0, x1, z1], y1, [x0, z0, x1, z1], col, k0, k1); }
  // upright prism of seg sides (a drum, a mast)
  prism(cx, cz, y0, y1, r, seg, col, rot = 0.3, cap = true) {
    const ctr = [cx, (y0 + y1) / 2, cz], ring = y => { const a = []; for (let i = 0; i < seg; i++) a.push([cx + Math.cos(rot + TAU * i / seg) * r, y, cz + Math.sin(rot + TAU * i / seg) * r]); return a; };
    const b = ring(y0), t = ring(y1);
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face(col, [b[i], b[j], t[j], t[i]], ctr, 0.9); }
    if (cap) this.face(col, t, ctr, 1);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); return g;
  }
}
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const lin = c => c.map(v => Math.pow(v, 2.2));   // (the props' own colours go through THREE.Color, which reads hex as sRGB and stores linear)
const K = h => lin(rgb(h));
const DARK = K('#26282b'), CHASSIS = K('#4a4d50'), WOOD = K('#a9865a'), METAL = K('#8a8d90');
// faded shipping colours (oxide red, dark blue, grey-green, tan, white, orange, grey): fewer saturated ones
const CONT = ['#a2493a', '#4a6f9c', '#6c8272', '#c2b08a', '#dcdbd3', '#c8773a', '#80868a', '#a2493a', '#4a6f9c', '#dcdbd3'].map(K);
const TRAILER = ['#dedcd4', '#a9adb0', '#3a5a82', '#dedcd4', '#8f9a93', '#dedcd4'].map(K);
const LORRY = ['#e2e0d8', '#c9ccd0', '#c9b890', '#3a5a82', '#e2e0d8'].map(K);
const SKIPS = ['#d9a21f', '#9a4a22', '#d9a21f', '#37603f'].map(K);
const DRUMS = ['#2b4562', '#8e3b2e', '#4a6a50', '#a9a699', '#b86a2c'].map(K);
const CRATE = ['#2f5f8f', '#a63a2c', '#d9a21f', '#3f7048'].map(K);
const FILM = ['#cfd6dc', '#b99b6a', '#9fb4c6'].map(K);
// Dimensions used for placement stay unchanged. Roofless lower containers
// stay flush against the one above rather than drawing a hidden top panel.
const MODEL = {
  cont20: { hl: 3.03, hw: 1.22, add(m, u, covered) { cont(m, 6.06, CONT[Math.floor(u * CONT.length)], covered); } },
  cont40: { hl: 6.1, hw: 1.22, add(m, u, covered) { cont(m, 12.19, CONT[Math.floor(u * CONT.length)], covered); } },
  trailer: { hl: 6.9, hw: 1.3, add(m, u) {
    const col = TRAILER[Math.floor(u * TRAILER.length)];
    m.shell(-1.27, 1.12, -6.8, 1.27, 4.02, 6.8, col, u * 7 % 1 < .5 ? 'curtain' : 'box', 'end', 'rear', 'plain', NEUTRAL);
    m.shell(-1.2, 1, -6.8, 1.2, 1.12, 6.8, CHASSIS, 'plain', 'plain', 'plain', null);
    m.shell(-1.15, .56, -6.9, 1.15, .75, -6.77, METAL);
    for (const s of [-1, 1]) {
      m.shell(s * .63 - .065, .05, 4.7, s * .63 + .065, 1, 4.84, METAL, 'plain', 'plain', 'plain', null);
      m.shell(s * .73 - .06, .75, -6.88, s * .73 + .06, 1.12, -6.74, CHASSIS, 'plain', 'plain', 'plain', null);
    }
    for (const z of [-5.2, -3.9, -2.6]) wheels(m, z, .48);
  } },
  lorry: { hl: 4.2, hw: 1.3, add(m, u) {
    const col = LORRY[Math.floor(u * LORRY.length)], cab = u * 5 % 1 < .5 ? LORRY[0] : LORRY[3];
    m.shell(-1.1, .65, -4.2, 1.1, 1, 3.88, CHASSIS, 'plain', 'plain', 'plain', null);
    m.shell(-1.28, 1, -4.3, 1.28, 3.55, 2.2, col, 'box', 'plain', 'rear', 'plain', NEUTRAL);
    m.shell(-1.17, .99, 2.32, 1.17, 1.73, 4.06, cab, 'plain', null, 'plain', null);
    m.face('grille', NEUTRAL, [[-1.17,.52,4.06],[1.17,.52,4.06],[1.17,1.73,4.06],[-1.17,1.73,4.06]]);
    // The windscreen is the actual inclined front of the cab.
    m.face('glass', NEUTRAL, [[-1.17,1.73,4.06],[1.17,1.73,4.06],[1.11,2.79,3.83],[-1.11,2.79,3.83]]);
    for (const s of [-1, 1]) {
      const side = [[s*1.17,1.73,4.06],[s*1.17,1.73,2.32],[s*1.11,2.79,2.32],[s*1.11,2.79,3.83]];
      m.face('side', NEUTRAL, s === 1 ? side : [side[1],side[0],side[3],side[2]]);
      const fairing = [[s*1.07,2.98,3.82],[s*1.07,2.98,2.36],[s,3.39,2.36]];
      m.face('plain', cab, s === 1 ? fairing : fairing.reverse());
      m.shell(s*1.22-.07, 1.99, 3.67, s*1.22+.07, 2.4, 3.83, DARK);
    }
    m.face('plain', cab, [[1.17,1.73,2.32],[-1.17,1.73,2.32],[-1.11,2.79,2.32],[1.11,2.79,2.32]]);
    m.shell(-1.13, 2.79, 2.32, 1.13, 2.98, 3.91, cab);
    m.face('plain', cab, [[-1.07,2.98,3.82],[1.07,2.98,3.82],[1,3.39,2.36],[-1,3.39,2.36]]);
    m.shell(-1.2,.43,4.03,1.2,.59,4.2,METAL);
    wheels(m, -2.93, .48); wheels(m, 3.1, .46);
  } },
  pallets: { hl: 1.6, hw: 1.5, add(m, u) {
    m.shell(-1.35, 0, -.9, -.15, 1, -.1, NEUTRAL, 'pallet', 'pallet', 'pallet', 'pallet');
    m.shell(.15, 0, .15, 1.35, .14, .95, WOOD);
    m.shell(.17, .14, .17, 1.33, 1.55, .93, FILM[Math.floor(u * FILM.length)], 'film', 'film', 'film', 'film');
  } },
  drums: { hl: 1.1, hw: 1.1, add(m, u) {
    const col = DRUMS[Math.floor(u * DRUMS.length)];
    m.shell(-.62, 0, -.62, .62, .12, .62, WOOD);
    for (const x of [-.3, .3]) for (const z of [-.3, .3]) drum(m, x, z, col);
  } },
  crates: { hl: 1.1, hw: .9, add(m, u) {
    const col = CRATE[Math.floor(u * CRATE.length)];
    for (const [x, y] of [[-.45, 0], [.45, 0], [-.45, .4], [.45, .4], [0, .8]]) {
      m.shell(x - .42, y, -.3, x + .42, y + .4, .3, col, 'crate', 'crate', 'crate', y ? 'plain' : null);
    }
  } },
  skip: { hl: 1.9, hw: 1.05, add(m, u) {
    const col = SKIPS[Math.floor(u * SKIPS.length)];
    const corners = [[1,1], [1,-1], [-1,-1], [-1,1]];
    const row = (w, y, l) => corners.map(([x,z]) => [x*w,y,z*l]);
    const low = row(.85,.04,1.2), high = row(1.02,1.2,1.9), inner = row(.91,1.18,1.78);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      m.face('skip', col, [low[i], low[j], high[j], high[i]]);
      m.face('plain', col, [high[i], high[j], inner[j], inner[i]]);
    }
    const floor = row(.8, .85, 1.45);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      m.face('plain', CHASSIS, [inner[i], inner[j], floor[j], floor[i]]);
    }
    m.face('plain', DARK, floor);
  } },
};
function cont(m, length, col, covered) {
  const h = length / 2;
  m.shell(-1.22, 0, -h, 1.22, 2.64, h, col, length > 7 ? 'long' : 'short', 'door', 'end', covered ? null : 'roof');
  for (const x of [-.57, .57]) {
    m.face('plain', METAL, [[x-.028,.3,h+.018],[x+.028,.3,h+.018],[x+.028,2.41,h+.018],[x-.028,2.41,h+.018]]);
  }
}
const WEIGHTS = [['cont20', 22], ['cont40', 12], ['trailer', 18], ['lorry', 14], ['pallets', 12], ['drums', 7], ['crates', 5], ['skip', 7]];
const WSUM = WEIGHTS.reduce((s, w) => s + w[1], 0);
const pickModel = u => { let r = u * WSUM; for (const [n, w] of WEIGHTS) { if ((r -= w) < 0) return n; } return 'cont20'; };

// ------------------------------------------------------------------ boats (a metre of hull is about 0.3 of beam; the model is 8 m long, bow +z, waterline y 0)
export function motorBoatGeo() { return boatGeo(false); }
export function sailBoatGeo() { return boatGeo(true); }

// ------------------------------------------------------------------ the pontoons
const pairsOf = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
// The finger pontoons of the Arenella harbour (A) and the Acquasanta marina (Q): OSM 'pier' lines, as flat x, z lists (from src/landmarks/lmc-out-centro-nord.js, which drew the first boats).
export const PIERS = [
  [1257, -3967, 1253, -3958], [1313, -3932, 1299, -3932], [1315, -3973, 1300, -3974], [1318, -4012, 1303, -4013], [1222, -3992, 1248, -4000], [1201, -3908, 1230, -3891], [1308, -3843, 1272, -3846], [1310, -3874, 1274, -3877], [1312, -3907, 1276, -3910], [1182, -3877, 1212, -3855], [1305, -3804, 1268, -3806], [1262, -3753, 1301, -3750], [1220, -3946, 1256, -3931], [1177, -3758, 1224, -3754], [1229, -3979, 1257, -3967, 1267, -3990], [1176, -3805, 1232, -3798], [1164, -3815, 1176, -3812, 1176, -3805, 1171, -3758],
  [972, -3238, 989, -3225], [911, -3047, 939, -3036], [900, -3017, 928, -3007], [923, -3083, 952, -3073], [934, -3266, 960, -3247], [855, -3125, 904, -3102], [664, -3128, 701, -3119, 724, -3116, 727, -3116], [827, -3098, 891, -3069], [776, -3000, 854, -2969], [927, -3275, 1000, -3223], [680, -3038, 776, -3000], [892, -2905, 872, -2913, 900, -2994],
  [687, -3151, 707, -3145, 728, -3144, 747, -3146, 762, -3151, 784, -3167, 822, -3198, 880, -3250], [801, -3045, 838, -3131, 855, -3125, 873, -3165, 895, -3154], [699, -3085, 801, -3045, 872, -3016],   // the long walkways of the Acquasanta marina
];

// C. La Cala, the old harbour: a forest of masts (Mapillary 967464554027753, 461911248210864, 680594626576884). The pontoons are the map's; which side is taken, the size of the boats and the share of
//    sailing boats are read off the Esri aerial (zoom 18): [points, share of sailing boats, shortest, longest, metres to a berth, side (0 both; 1 or -1 one: a quay)]. Not verified: each single boat.
const CALA = [
  [[495, -428.5, 526, -446], 0.1, 6, 8, 2.9, 0], [[524, -379, 555, -422], 0.75, 9, 12, 3.6, 0], [[610, -371, 592, -420], 0.6, 9, 12, 3.6, 0], [[662, -416, 599, -470], 0.7, 10, 14, 3.9, 0],
  [[689, -450, 629, -500], 0.75, 10, 14, 3.9, 0], [[717, -497, 662, -538], 0.7, 9, 14, 3.8, 0], [[752, -517, 719, -567], 0.75, 9, 13, 3.6, 0], [[528, -526, 559, -489], 0.5, 8, 11, 3.2, 0],
  [[558, -554, 589, -517], 0.3, 8, 12, 3.6, 0], [[603, -615, 630, -588], 0.6, 10, 15, 4.4, 0], [[610, -569, 634, -546], 0.7, 11, 14, 4.2, 0], [[668, -665, 714, -612], 0.35, 13, 19, 5.2, 0],
  [[704, -696, 750, -645], 0.6, 10, 14, 4, 0], [[725, -714, 775, -662], 0.6, 8, 12, 3.8, 0], [[761, -758, 811, -711], 0.55, 10, 16, 4.6, 0], [[797, -724, 773, -698], 0.3, 10, 14, 5, 0],
  [[786, -786, 836, -737], 0.55, 11, 18, 4.8, 0], [[832, -602, 786, -609], 0.2, 9, 12, 9, 0], [[774, -586, 830, -579], 0.2, 9, 12, 9, 0],
  [[543, -367.8, 554.8, -364.8], 0.8, 10, 12, 3.4, -1], [[567, -363.4, 571.5, -362.9, 587.3, -364.1], 0.8, 10, 13, 3.6, -1], [[626, -378.5, 646, -394.5, 658, -411], 0.85, 10, 13, 3.5, -1],
  [[490.5, -458, 492, -467, 495.5, -481, 499, -489], 0, 5.5, 8, 2.8, 1], [[498, -418, 494.5, -427], 0, 5.5, 7, 2.8, -1], [[505, -501, 520, -517], 0, 6, 8, 2.9, 1],
];

// ------------------------------------------------------------------ what generate() calls
// env: { S, bl, own, inB, nearWall, asphalt, nearRoad, occHit, occAdd, gy, inBounds, fall }.  Returns null, or { yard: BufferGeometry | null, boats: [{ geo, m: Float32Array(16 per boat), c: Float32Array(3 per boat), n }] }.
// ?yardrow=x,z: one of each model in a row at that spot of its tile (for the model sheet; drawn with the yard mesh)
const ROWM = typeof location !== 'undefined' ? location.search.match(/yardrow=(-?\d+),(-?\d+)/) : null;
const NOYARD = typeof location !== 'undefined' && location.search.includes('noyard');   // ?noyard: neither yards nor boats (for before / now pictures)
export function* yardSet(env, over) {
  if (NOYARD) return null;
  const { S } = env, out = { yard: null, boats: [], nYard: 0, nBoats: 0 };
  const yd = new Freight();
  // --- A. yards
  // Most tiles have no eligible industrial plot. Defer indexing until
  // the first candidate, then query only nearby segments at its nine probes.
  let fenceCells;
  function nearFence(x, z) {
    const reach = 1.3, cell = 24;
    if (!fenceCells) {
      fenceCells = new Map();
      for (const f of S.fences || []) {
        if (!f.p || (f.k !== 'w' && f.k !== 'f' && f.k !== 'r')) continue;
        const p = f.p;
        for (let i = 0; i + 3 < p.length; i += 2) {
          const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], dx = bx - ax, dz = bz - az;
          const segment = { ax, az, dx, dz, length2: dx * dx + dz * dz || 1 };
          const endX = Math.floor((Math.max(ax, bx) + reach) / cell), endZ = Math.floor((Math.max(az, bz) + reach) / cell);
          for (let a = Math.floor((Math.min(ax, bx) - reach) / cell); a <= endX; a++) {
            for (let b = Math.floor((Math.min(az, bz) - reach) / cell); b <= endZ; b++) {
              const key = a * 65536 + b;
              let pieces = fenceCells.get(key);
              if (!pieces) fenceCells.set(key, pieces = []);
              pieces.push(segment);
            }
          }
        }
      }
    }
    const pieces = fenceCells.get(Math.floor(x / cell) * 65536 + Math.floor(z / cell));
    if (pieces) for (const { ax, az, dx, dz, length2 } of pieces) {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length2));
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < reach * reach) return true;
    }
    return false;
  }
  const area = p => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a) / 2; };
  let cap = 170;
  for (let bi = 0; bi < env.own.length && cap > 0; bi++) {
    const b = S.bdata[bi]; if (!b || !b.p || b.p.length < 8) continue;
    if (STYLE_FIX[b.id] !== 'ind' && !/^(industrial|warehouse|factory)$/.test(b.t || '')) {
      let cx = 0, cz = 0; for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; } cx /= b.p.length / 2; cz /= b.p.length / 2;
      if (!indAt(cx, cz)) continue;
    }
    const A = area(b.p); if (A < 700) continue;
    const seed = (b.c || 0) * 7.31 + bi * 0.17, n = Math.min(9, Math.floor(hash(seed, 1.1) * (4.6 + A / 1000)));   // 0 to 4 a shed, more of them at the big ones
    if (!n) continue;
    const ring = env.bl[bi].outer, o = env.bl[bi];
    for (let q = 0; q < n * 6 && cap > 0; q++) {   // a few tries for each prop
      if (over()) yield;
      const u1 = hash(seed, 2.3, q), u2 = hash(seed, 3.7, q), u3 = hash(seed, 5.1, q), u4 = hash(seed, 8.9, q);
      const e = Math.floor(u1 * ring.length), P0 = ring[e], P1 = ring[(e + 1) % ring.length], el = hh(P1[0] - P0[0], P1[1] - P0[1]); if (el < 8) continue;
      const tx = (P1[0] - P0[0]) / el, tz = (P1[1] - P0[1]) / el, along = 0.12 + u2 * 0.76;
      const px = P0[0] + (P1[0] - P0[0]) * along, pz = P0[1] + (P1[1] - P0[1]) * along;
      let nx = tz, nz = -tx; if (env.inB(px + nx * 0.6, pz + nz * 0.6)) { nx = -nx; nz = -nz; }
      const name = pickModel(u3), M = MODEL[name];
      const off = M.hw + 2.4 + u4 * 7, x = px + nx * off, z = pz + nz * off;
      if (!env.inBounds(x, z) || env.occHit(x, z, Math.max(M.hl, M.hw) * 0.8)) continue;
      const ry = Math.atan2(tx, tz) + (hash(seed, 6.6, q) < 0.5 ? Math.PI : 0), s = Math.sin(ry), c = Math.cos(ry);
      let ok = true;
      for (const [lx, lz] of [[0, 0], [M.hw, M.hl], [-M.hw, M.hl], [M.hw, -M.hl], [-M.hw, -M.hl], [0, M.hl], [0, -M.hl], [M.hw, 0], [-M.hw, 0]]) {
        const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
        if (!env.inBounds(wx, wz) || env.inB(wx, wz) || env.nearWall(wx, wz, 1.4) || env.asphalt(wx, wz) || nearFence(wx, wz) || groundY(wx, wz) < 0.4) { ok = false; break; }
        const nr = env.nearRoad(wx, wz, 16); if (nr && nr.d - (nr.road.w || 6) / 2 < 7) { ok = false; break; }
      }
      if (!ok) continue;
      const fl = env.fall(x, z); if (fl > 0.12) continue;
      let gmax = -1e9; for (const [lx, lz] of [[M.hw, M.hl], [-M.hw, M.hl], [M.hw, -M.hl], [-M.hw, -M.hl]]) gmax = Math.max(gmax, env.gy(x + lx * c + lz * s, z - lx * s + lz * c));
      const stack = (name === 'cont20' || name === 'cont40') && hash(seed, 4.4, q) < 0.22;
      yd.at(x, gmax - .06, z, s, c);
      M.add(yd, hash(seed, 9.9, q), stack);
      if (stack) {
        yd.at(x, gmax + 2.64 - .06, z, s, c);
        M.add(yd, hash(seed, 7.7, q));
      }
      env.occAdd(x, z, Math.max(M.hl, M.hw) * 0.9); out.nYard++; cap--;
      if ((name === 'cont20' || name === 'cont40') && hash(seed, 12.5, q) < 0.3 && cap > 0) {   // a second one beside it, the way they are lined up
        const x2 = x + nx * (M.hw * 2 + 0.35), z2 = z + nz * (M.hw * 2 + 0.35); let ok2 = env.inBounds(x2, z2) && !env.occHit(x2, z2, 1.2) && groundY(x2, z2) > 0.4;
        for (const [lx, lz] of [[0, 0], [M.hw, M.hl], [-M.hw, M.hl], [M.hw, -M.hl], [-M.hw, -M.hl]]) { if (!ok2) break; const wx = x2 + lx * c + lz * s, wz = z2 - lx * s + lz * c; if (env.inB(wx, wz) || env.nearWall(wx, wz, 1.4) || env.asphalt(wx, wz) || nearFence(wx, wz)) ok2 = false; else { const nr = env.nearRoad(wx, wz, 16); if (nr && nr.d - (nr.road.w || 6) / 2 < 7) ok2 = false; } }
        if (ok2) {
          yd.at(x2, groundY(x2, z2) - .06, z2, s, c);
          M.add(yd, hash(seed, 13.1, q));
          env.occAdd(x2, z2, Math.max(M.hl, M.hw) * 0.9); out.nYard++; cap--;
        }
      }
    }
  }
  if (ROWM) {
    const rx = +ROWM[1], rz = +ROWM[2];
    if (rx >= S.x0 && rx < S.x1 && rz >= S.z0 && rz < S.z1) {
      let i = 0;
      for (const name of ['cont20', 'cont40', 'trailer', 'lorry', 'pallets', 'drums', 'crates', 'skip']) {
        yd.at(rx, groundY(rx, rz + i * 24), rz + i * 24);
        MODEL[name].add(yd, .1 + i * .07); i++;
      }
    }
  }
  if (yd.p.length) { out.yard = yd.geo(); }
  // --- B. marina boats, only on the tiles the pontoons are on
  const T = 500, x0 = S.x0, z0 = S.z0, x1 = S.x1, z1 = S.z1;
  const BERTHS = [...PIERS, ...CALA.map(c => c[0])];
  let any = false; for (const l of BERTHS) for (let i = 0; i < l.length; i += 2) if (l[i] > x0 - 30 && l[i] < x1 + 30 && l[i + 1] > z0 - 30 && l[i + 1] < z1 + 30) any = true;
  if (any) {
    const mats = [[], []], cols = [[], []], mm = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p3 = new THREE.Vector3();
    for (let li = 0; li < BERTHS.length; li++) {
      const pl = pairsOf(BERTHS[li]), cala = CALA[li - PIERS.length];
      for (let i = 0; i < pl.length - 1; i++) {
        const [ax, az] = pl[i], [bx, bz] = pl[i + 1], len = hh(bx - ax, bz - az); if (len < (CALA[li - PIERS.length] ? 3.5 : 6)) continue; const tx = (bx - ax) / len, tz = (bz - az) / len;
        for (const side of [1, -1]) {
          if (cala && cala[5] === -side) continue;
          const nx = -tz * side, nz = tx * side;
          let step = 3.7;
          for (let t = 2.0, k = 0; t < len - 1.5; t += step, k++) {
            step = cala ? cala[4] : 3.7;
            const r1 = hash(li * 13.7 + i, k * 1.9 + side, 4.1), r2 = hash(li * 3.1 + i, k * 2.3, side * 7.7 + 1), r3 = hash(li + 0.5, k * 0.7 + i, side + 9.3);
            if (r1 < 0.12) continue;   // an empty berth now and then
            const yacht = !cala && li >= PIERS.length - 3 && r1 < 0.2 && r2 > 0.3, sail = !yacht && r2 < (cala ? cala[1] : 0.3) ? 1 : 0;
            const gap = cala ? 3.4 : 2.7, L = cala ? cala[2] + r3 * (cala[3] - cala[2]) : yacht ? 17 + r3 * 8 : (sail ? 8 : 6.4) + r3 * (sail ? 3.4 : 4.2), s = L / 8, x = ax + tx * t + nx * (gap + L / 2), z = az + tz * t + nz * (gap + L / 2);
            if (yacht) step = L * 0.33 + 1.2;   // a yacht (the motor boat model, 17 to 25 m) on the long walkways of the Acquasanta marina takes several berths
            if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
            if (groundY(x, z) > -0.4 || groundY(x + nx * L / 2, z + nz * L / 2) > -0.3 || groundY(x - nx * L / 2, z - nz * L / 2) > -0.25) continue;
            q4.setFromAxisAngle(up, Math.atan2(nx, nz)); mm.compose(p3.set(x, 0, z), q4, sc.set(s, s, s));   // (nose out, stern to the pontoon)
            mats[sail].push(...mm.elements);
            const v = yacht ? 0 : hash(li, i + k * 0.31, side + 2.2), c = v < 0.88 ? [1, 1, 1] : v < 0.93 ? [0.6, 0.72, 0.92] : v < 0.96 ? [0.9, 0.5, 0.45] : [0.86, 0.84, 0.78];
            cols[sail].push(c[0], c[1], c[2]); out.nBoats++;
          }
        }
      }
      if (over()) yield;
    }
    for (let k = 0; k < 2; k++) if (mats[k].length) out.boats.push({ geo: k ? sailBoatGeo() : motorBoatGeo(), m: Float32Array.from(mats[k]), c: Float32Array.from(cols[k]), n: mats[k].length / 16 });
  }
  return out.yard || out.boats.length ? out : null;
}

// the meshes of a tile's set (called from instantiate in props.js): the yard is one merged Mesh, each boat model one InstancedMesh
export function yardMeshes(set, parent, mat) {
  const meshes = [], geos = []; let tris = 0;
  if (set.yard) {
    const g = set.yard; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, freightMaterial()); m.name = 'prop_yard'; m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = g.boundingSphere;
    m.userData.kind = 'yard'; m.userData.maxd = YARD_FAR; m.userData.shadowd = 50; parent.add(m); meshes.push(m); geos.push(g); tris += g.index.count / 3;
  }
  for (const b of set.boats) {
    const im = new THREE.InstancedMesh(b.geo, marinaMaterial(), b.n); im.name = 'prop_boats'; im.matrixAutoUpdate = false;
    im.instanceMatrix.array.set(b.m); im.instanceMatrix.needsUpdate = true; im.instanceColor = new THREE.InstancedBufferAttribute(b.c, 3); im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; im.userData.kind = 'boats'; im.userData.maxd = BOAT_FAR;
    parent.add(im); meshes.push(im); geos.push(b.geo); tris += b.geo.index.count / 3 * b.n;
  }
  return { meshes, geos, tris };
}
