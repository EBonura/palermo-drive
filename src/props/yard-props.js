// Yard props and marina boats (12 Dec 2026, outskirts props lane). Called from generate() and instantiate() in src/props/props.js, one hook each; nothing here runs per frame.
//
// A. Industrial yards. The sheds of the north-west estate (Via Ugo La Malfa, Via Nicoletti, Castelforte, Viale Regione Siciliana nord-ovest: STYLE_FIX 'ind' in src/city/height-fix-ind.js and
//    height-fix-ovest.js, or OSM industrial / warehouse / factory) and of the Brancaccio estate (src/city/ind-zones.js indAt) stood in bare yards. The Esri World Imagery aerial (looked at, not
//    stored; outskirts/est/props/aer-*.jpg) shows, between plot wall and shed, the same few things: articulated trailers parked without a cab along a wall, rigid box lorries, 20 ft and 40 ft shipping
//    containers (blue, red, green, orange, grey, a few stacked two high), pallets with wrapped goods, drum and crate stacks, skips. Street photos (Mapillary) only see the wall and the gate, not inside.
//    Built here: eight models of 12 to 100 triangles, laid on open ground next to the sheds (parallel to the nearest shed wall), a few per shed, chosen by a hash of the building, so a yard is the same on every
//    visit. The whole tile's yard is ONE merged vertex-coloured mesh (one draw call), drawn within YARD_FAR of the camera by the cull loop of props.js.
//    Not placed: inside a building, on asphalt or within 7 m of a road edge (the plot wall and its gate stand there), within 1.3 m of a mapped wall, over water, on a slope, on another prop.
//    Not verified: which plots are really lorry parks; the prop colours (read off the aerial at 0.3 m/px, so only the common ones).
// B. Marinas. The Arenella harbour and the Acquasanta marina (Villa Igiea) lay nearly empty (src/landmarks/lmc-out-centro-nord.js drew a fifth of the berths as merged landmark hulls, 1,500 to 2,000 triangles
//    a harbour). The aerial shows every finger pontoon full: white motor boats of 6 to 11 m and sailing boats with a mast, stern to the pontoon, bows out. Here: a motor boat (about 45 triangles) and a
//    sailing boat with a mast (about 45), both INSTANCED (two draw calls a tile for any number of boats), a berth every 3.7 m on both sides of each mapped pontoon, about one in eight left empty, only where the
//    ground is under 0.4 m of water. The pontoon lines are the OSM 'pier' lines read for the old landmark (PIERS below, copied from it; the landmark entries are removed).
//    Not verified: the real boats and their number; the long yachts of the aerial's main mole are not drawn.
import * as THREE from 'three';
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
const DARK = K('#26282b'), TYRE = K('#18181a'), CHASSIS = K('#4a4d50'), GLASS = K('#1f2830'), WOOD = K('#a9865a'), WOOD_D = K('#4e3c26'), METAL = K('#8a8d90');
const sh = (c, k) => c.map(v => v * k);
// faded shipping colours (oxide red, dark blue, grey-green, tan, white, orange, grey): fewer saturated ones
const CONT = ['#a2493a', '#4a6f9c', '#6c8272', '#c2b08a', '#dcdbd3', '#c8773a', '#80868a', '#a2493a', '#4a6f9c', '#dcdbd3'].map(K);
const TRAILER = ['#dedcd4', '#a9adb0', '#3a5a82', '#dedcd4', '#8f9a93', '#dedcd4'].map(K);
const LORRY = ['#e2e0d8', '#c9ccd0', '#c9b890', '#3a5a82', '#e2e0d8'].map(K);
const SKIPS = ['#d9a21f', '#9a4a22', '#d9a21f', '#37603f'].map(K);
const DRUMS = ['#2b4562', '#8e3b2e', '#4a6a50', '#a9a699', '#b86a2c'].map(K);
const CRATE = ['#2f5f8f', '#a63a2c', '#d9a21f', '#3f7048'].map(K);
const FILM = ['#cfd6dc', '#b99b6a', '#9fb4c6'].map(K);
// quads facing +x / -x (QX) and +z / -z (QZ); d is the way they face
const QX = (m, col, x, y0, y1, z0, z1, d, k = 1) => d > 0 ? m.quad(col, [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1], k) : m.quad(col, [x, y0, z1], [x, y1, z1], [x, y1, z0], [x, y0, z0], k);
const QZ = (m, col, z, x0, x1, y0, y1, d, k = 1) => d > 0 ? m.quad(col, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], k) : m.quad(col, [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], k);

// Each builder returns triangles into `m` around the origin (local +z along the long side, y up). `u` in 0..1 picks the colour.
const MODEL = {
  cont20: { hl: 3.03, hw: 1.22, add(m, u) { cont(m, 6.06, CONT[Math.floor(u * CONT.length)]); } },
  cont40: { hl: 6.1, hw: 1.22, add(m, u) { cont(m, 12.19, CONT[Math.floor(u * CONT.length)]); } },
  trailer: { hl: 6.9, hw: 1.3, add(m, u) {
    const col = TRAILER[Math.floor(u * TRAILER.length)], lo = sh(col, 0.55), curtain = u * 7 % 1 < 0.5;
    m.box(-1.27, 1.12, -6.8, 1.27, 1.34, 6.8, CHASSIS, 0.7, 0.95);                 // bed
    m.box(-1.27, 1.34, -6.8, 1.27, 1.95, 6.8, lo, 0.8, 0.95);                       // the darker lower skirt
    m.box(-1.28, 1.95, -6.8, 1.28, 3.95, 6.8, col, 0.9, 1);                          // box or curtain
    m.box(-1.29, 3.95, -6.8, 1.29, 4.02, 6.8, sh(col, 0.75), 0.9, 1);               // roof edge
    if (curtain) for (const s of [-1, 1]) for (let z = -6.2; z < 6.4; z += 1.3) QX(m, sh(col, 0.84), s * 1.2825, 2.0, 3.9, z, z + 0.65, s, 1);   // the curtain's folds, alternate darker bands
    for (const s of [-1, 1]) for (const z of [-5.2, -3.9, -2.6]) m.box(s * 1.27 - 0.22, 0.05, z - 0.52, s * 1.27 + 0.22, 1.05, z + 0.52, TYRE, 0.8, 1);   // the three axles, a wheel a side
    for (const s of [-1, 1]) m.box(s * 1.27 - 0.26, 1.05, -5.9, s * 1.27 + 0.26, 1.14, -1.9, CHASSIS, 0.8, 1);   // mudguard over the bogie
    m.box(-1.2, 0.55, -6.95, 1.2, 0.8, -6.8, METAL, 0.8, 1);                         // the under-run bar
    QZ(m, K('#c42b2b'), -6.812, -1.2, -0.85, 1.0, 1.28, -1, 1); QZ(m, K('#c42b2b'), -6.812, 0.85, 1.2, 1.0, 1.28, -1, 1);   // red rear lights
    QZ(m, sh(col, 0.5), -6.806, -0.02, 0.02, 1.4, 3.9, -1, 1);                        // the rear doors' join
    m.box(-0.66, 0.15, 4.7, -0.54, 1.12, 4.82, METAL, 0.8, 1); m.box(0.54, 0.15, 4.7, 0.66, 1.12, 4.82, METAL, 0.8, 1);   // landing legs
    m.box(-0.55, 0.15, 4.7, 0.55, 0.22, 4.82, METAL, 0.8, 1);                        // their foot bar
    m.frust(1.0, [-0.5, 6.0, 0.5, 6.9], 1.12, [-0.5, 6.0, 0.5, 6.9], DARK, 0.7, 0.9);   // king pin plate
  } },
  lorry: { hl: 4.2, hw: 1.3, add(m, u) {
    const col = LORRY[Math.floor(u * LORRY.length)], cab = u * 5 % 1 < 0.5 ? K('#e2e0d8') : K('#3a5a82');
    m.box(-1.0, 0.62, -4.3, 1.0, 1.0, 3.9, CHASSIS, 0.7, 0.95);                     // chassis
    m.box(-1.28, 1.0, -4.3, 1.28, 3.55, 2.2, col, 0.9, 1);                           // the body
    m.box(-1.29, 1.0, -4.3, 1.29, 1.3, 2.2, sh(col, 0.6), 0.8, 0.95);               // dark lower edge of it
    m.box(-1.2, 0.9, 2.35, 1.2, 1.6, 4.05, cab, 0.8, 1);                             // cab, the engine part
    m.frust(1.6, [-1.2, 2.35, 1.2, 4.05], 2.95, [-1.2, 2.35, 1.2, 3.55], cab, 0.95, 1);   // the cab leans back
    QZ(m, DARK, 4.056, -0.8, 0.8, 1.0, 1.45, 1, 1);                                  // grille
    QZ(m, K('#f0ecd4'), 4.057, -1.1, -0.85, 1.15, 1.3, 1, 1); QZ(m, K('#f0ecd4'), 4.057, 0.85, 1.1, 1.15, 1.3, 1, 1);   // headlamps
    m.quad(GLASS, [-1.05, 1.75, 3.9], [1.05, 1.75, 3.9], [1.05, 2.8, 3.585], [-1.05, 2.8, 3.585], 1);   // windscreen
    for (const s of [-1, 1]) QX(m, GLASS, s * 1.207, 1.7, 2.75, 2.55, 3.65, s, 1);   // side windows
    m.box(-1.25, 0.4, 4.05, 1.25, 0.85, 4.25, METAL, 0.8, 1);                        // bumper
    for (const s of [-1, 1]) { m.box(s * 1.2 - 0.2, 0.05, -3.5, s * 1.2 + 0.2, 1.0, -2.3, TYRE, 0.8, 1); m.box(s * 1.2 - 0.17, 0.05, 2.75, s * 1.2 + 0.17, 1.0, 3.6, TYRE, 0.8, 1); }
    QZ(m, K('#c42b2b'), -4.306, -1.1, -0.8, 1.1, 1.3, -1, 1); QZ(m, K('#c42b2b'), -4.306, 0.8, 1.1, 1.1, 1.3, -1, 1);
  } },
  pallets: { hl: 1.6, hw: 1.5, add(m, u) {
    const x = -0.75, z = -0.5;   // a stack of empty pallets: dark gaps, light deck boards on the long faces
    m.box(x - 0.6, 0, z - 0.4, x + 0.6, 1.0, z + 0.4, WOOD_D, 0.8, 1);
    for (let i = 0; i < 6; i++) { const y0 = i * 0.165 + 0.09, y1 = y0 + 0.07; QZ(m, WOOD, z + 0.401, x - 0.6, x + 0.6, y0, y1, 1, 1); QZ(m, WOOD, z - 0.401, x - 0.6, x + 0.6, y0, y1, -1, 1); QX(m, WOOD, x + 0.601, y0, y1, z - 0.4, z + 0.4, 1, 0.9); QX(m, WOOD, x - 0.601, y0, y1, z - 0.4, z + 0.4, -1, 0.9); }
    const g = 0.75, h = 0.55;   // wrapped goods on a pallet, with a strap
    const film = FILM[Math.floor(u * FILM.length)];
    m.box(g - 0.6, 0, h - 0.4, g + 0.6, 0.14, h + 0.4, WOOD, 0.8, 1);
    m.box(g - 0.58, 0.14, h - 0.38, g + 0.58, 1.55, h + 0.38, film, 0.85, 1);
    QZ(m, sh(film, 0.6), h + 0.382, g - 0.58, g + 0.58, 0.7, 0.78, 1, 1); QX(m, sh(film, 0.6), g + 0.582, 0.7, 0.78, h - 0.38, h + 0.38, 1, 1);
  } },
  drums: { hl: 1.1, hw: 1.1, add(m, u) {
    const c = DRUMS[Math.floor(u * DRUMS.length)];
    m.box(-0.62, 0, -0.62, 0.62, 0.12, 0.62, WOOD, 0.8, 1);     // on a pallet
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { m.prism(x, z, 0.12, 1.0, 0.285, 6, c); m.prism(x, z, 0.5, 0.58, 0.295, 6, sh(c, 0.7), 0.3, false); }   // with a rolling hoop
  } },
  crates: { hl: 1.1, hw: 0.9, add(m, u) {
    const c = CRATE[Math.floor(u * CRATE.length)];
    for (const [x, y, z] of [[-0.45, 0, 0], [0.45, 0, 0], [-0.45, 0.4, 0], [0.45, 0.4, 0], [0, 0.8, 0]]) {
      m.box(x - 0.42, y, z - 0.3, x + 0.42, y + 0.39, z + 0.3, c, 0.8, 1);
      QZ(m, sh(c, 0.45), z + 0.302, x - 0.18, x + 0.18, y + 0.24, y + 0.3, 1, 1);   // the hand slot
    }
  } },
  skip: { hl: 1.9, hw: 1.05, add(m, u) {
    const c = SKIPS[Math.floor(u * SKIPS.length)];
    m.frust(0.04, [-0.85, -1.2, 0.85, 1.2], 1.2, [-1.02, -1.9, 1.02, 1.9], c, 0.75, 1);   // sloped ends and sides
    m.quad(K('#4b463f'), [-0.9, 1.0, -1.7], [-0.9, 1.0, 1.7], [0.9, 1.0, 1.7], [0.9, 1.0, -1.7], 1);   // what is in it
    for (const s of [-1, 1]) QX(m, sh(c, 0.55), s * 1.0, 0.95, 1.12, -1.75, -1.0, s, 1);   // hazard band at one end
  } },
};
function cont(m, L, col) {
  const h = L / 2, dk = sh(col, 0.7), n = Math.round(L / 1.1), w = (L - 0.5) / n;
  m.box(-1.22, 0.1, -h, 1.22, 2.64, h, col, 0.8, 1);
  m.box(-1.235, 0.05, -h, 1.235, 0.24, h, DARK, 0.7, 0.9);                       // the bottom rail
  for (const s of [-1, 1]) for (let i = 0; i < n; i += 2) QX(m, sh(col, 0.72), s * 1.2235, 0.3, 2.5, -h + 0.25 + i * w, -h + 0.25 + (i + 1) * w, s, 1);   // corrugation: alternate darker bands
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * 1.22 - 0.07, 0.05, sz * h - 0.07, sx * 1.22 + 0.07, 2.66, sz * h + 0.07, dk, 0.9, 1);   // corner posts
  QZ(m, sh(col, 0.55), h + 0.006, -1.1, -0.03, 0.3, 2.5, 1, 1); QZ(m, sh(col, 0.62), h + 0.006, 0.03, 1.1, 0.3, 2.5, 1, 1);   // the doors, darker
  for (const x of [-0.5, 0.5]) m.box(x - 0.035, 0.3, h + 0.006, x + 0.035, 2.5, h + 0.05, METAL, 0.8, 1);   // door bars
  QZ(m, sh(col, 0.8), -h - 0.006, -1.1, 1.1, 0.3, 2.5, -1, 1);                    // the blind end
}
const WEIGHTS = [['cont20', 22], ['cont40', 12], ['trailer', 18], ['lorry', 14], ['pallets', 12], ['drums', 7], ['crates', 5], ['skip', 7]];
const WSUM = WEIGHTS.reduce((s, w) => s + w[1], 0);
const pickModel = u => { let r = u * WSUM; for (const [n, w] of WEIGHTS) { if ((r -= w) < 0) return n; } return 'cont20'; };

// ------------------------------------------------------------------ boats (a metre of hull is about 0.3 of beam; the model is 8 m long, bow +z, waterline y 0)
const WHITE = K('#f4f2ec'), CREAM = K('#e4e1d6'), BLUE_D = K('#2c3a44');
export function motorBoatGeo() {
  const m = new MB(), h = 4, w = 1.3, ctr = [0, 0.1, 0];
  const deck = [[-w, -h], [w, -h], [w * 0.92, h * 0.1], [w * 0.45, h * 0.72], [0, h], [-w * 0.45, h * 0.72], [-w * 0.92, h * 0.1]];
  for (let i = 0; i < deck.length; i++) { const j = (i + 1) % deck.length; m.face(WHITE, [[deck[i][0], -0.45, deck[i][1]], [deck[j][0], -0.45, deck[j][1]], [deck[j][0], 0.55, deck[j][1]], [deck[i][0], 0.55, deck[i][1]]], ctr, 0.9); }
  m.face(CREAM, deck.map(p => [p[0], 0.55, p[1]]), ctr, 1);
  m.frust(0.55, [-0.85, -1.9, 0.85, 0.9], 1.3, [-0.7, -1.7, 0.7, 0.6], WHITE, 0.9, 1);   // cabin
  m.box(-0.8, 0.8, 0.88, 0.8, 1.05, 0.92, BLUE_D, 1, 1);                                  // windscreen band
  return m.geo();
}
export function sailBoatGeo() {
  const m = new MB(), h = 4.2, w = 1.05, ctr = [0, 0.1, 0];
  const deck = [[-w * 0.85, -h], [w * 0.85, -h], [w, -h * 0.1], [w * 0.55, h * 0.55], [0, h], [-w * 0.55, h * 0.55], [-w, -h * 0.1]];
  for (let i = 0; i < deck.length; i++) { const j = (i + 1) % deck.length; m.face(WHITE, [[deck[i][0], -0.5, deck[i][1]], [deck[j][0], -0.5, deck[j][1]], [deck[j][0], 0.5, deck[j][1]], [deck[i][0], 0.5, deck[i][1]]], ctr, 0.9); }
  m.face(CREAM, deck.map(p => [p[0], 0.5, p[1]]), ctr, 1);
  m.frust(0.5, [-0.6, -1.9, 0.6, 0.8], 0.95, [-0.5, -1.7, 0.5, 0.5], WHITE, 0.9, 1);        // low coachroof
  m.prism(0, 0.9, 0.5, 11.5, 0.05, 4, K('#b9bcc0'));                                         // the mast (square, 4 sides)
  m.box(-0.11, 0.95, -2.5, 0.11, 1.2, 0.9, K('#e9e6dc'), 0.85, 1);                         // the mainsail, furled on its boom
  return m.geo();
}

// ------------------------------------------------------------------ the pontoons
const pairsOf = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
// The finger pontoons of the Arenella harbour (A) and the Acquasanta marina (Q): OSM 'pier' lines, as flat x, z lists (from src/landmarks/lmc-out-centro-nord.js, which drew the first boats).
export const PIERS = [
  [1257, -3967, 1253, -3958], [1313, -3932, 1299, -3932], [1315, -3973, 1300, -3974], [1318, -4012, 1303, -4013], [1222, -3992, 1248, -4000], [1201, -3908, 1230, -3891], [1308, -3843, 1272, -3846], [1310, -3874, 1274, -3877], [1312, -3907, 1276, -3910], [1182, -3877, 1212, -3855], [1305, -3804, 1268, -3806], [1262, -3753, 1301, -3750], [1220, -3946, 1256, -3931], [1177, -3758, 1224, -3754], [1229, -3979, 1257, -3967, 1267, -3990], [1176, -3805, 1232, -3798], [1164, -3815, 1176, -3812, 1176, -3805, 1171, -3758],
  [972, -3238, 989, -3225], [911, -3047, 939, -3036], [900, -3017, 928, -3007], [923, -3083, 952, -3073], [934, -3266, 960, -3247], [855, -3125, 904, -3102], [664, -3128, 701, -3119, 724, -3116, 727, -3116], [827, -3098, 891, -3069], [776, -3000, 854, -2969], [927, -3275, 1000, -3223], [680, -3038, 776, -3000], [892, -2905, 872, -2913, 900, -2994],
  [687, -3151, 707, -3145, 728, -3144, 747, -3146, 762, -3151, 784, -3167, 822, -3198, 880, -3250], [801, -3045, 838, -3131, 855, -3125, 873, -3165, 895, -3154], [699, -3085, 801, -3045, 872, -3016],   // the long walkways of the Acquasanta marina
];

// ------------------------------------------------------------------ what generate() calls
// env: { S, bl, own, inB, nearWall, asphalt, nearRoad, occHit, occAdd, gy, inBounds, fall }.  Returns null, or { yard: BufferGeometry | null, boats: [{ geo, m: Float32Array(16 per boat), c: Float32Array(3 per boat), n }] }.
// ?yardrow=x,z: one of each model in a row at that spot of its tile (for the model sheet; drawn with the yard mesh)
const ROWM = typeof location !== 'undefined' ? location.search.match(/yardrow=(-?\d+),(-?\d+)/) : null;
const NOYARD = typeof location !== 'undefined' && location.search.includes('noyard');   // ?noyard: neither yards nor boats (for before / now pictures)
export function* yardSet(env, over) {
  if (NOYARD) return null;
  const { S } = env, out = { yard: null, boats: [], nYard: 0, nBoats: 0 };
  const yd = new MB();
  // --- A. yards
  const fseg = []; for (const f of S.fences || []) { if (f.k !== 'w' && f.k !== 'f' && f.k !== 'r') continue; const p = f.p; if (!p) continue; for (let i = 0; i + 3 < p.length; i += 2) fseg.push(p[i], p[i + 1], p[i + 2], p[i + 3]); }
  const nearFence = (x, z, d) => { for (let i = 0; i < fseg.length; i += 4) { const ax = fseg[i], az = fseg[i + 1], dx = fseg[i + 2] - ax, dz = fseg[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (hh(x - ax - dx * t, z - az - dz * t) < d) return true; } return false; };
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
        if (!env.inBounds(wx, wz) || env.inB(wx, wz) || env.nearWall(wx, wz, 1.4) || env.asphalt(wx, wz) || nearFence(wx, wz, 1.3) || groundY(wx, wz) < 0.4) { ok = false; break; }
        const nr = env.nearRoad(wx, wz, 16); if (nr && nr.d - (nr.road.w || 6) / 2 < 7) { ok = false; break; }
      }
      if (!ok) continue;
      const y0 = groundY(x, z), fl = env.fall(x, z); if (fl > 0.12) continue;
      let gmax = -1e9; for (const [lx, lz] of [[M.hw, M.hl], [-M.hw, M.hl], [M.hw, -M.hl], [-M.hw, -M.hl]]) gmax = Math.max(gmax, env.gy(x + lx * c + lz * s, z - lx * s + lz * c));
      const sub = new MB(); M.add(sub, hash(seed, 9.9, q));
      const stack = (name === 'cont20' || name === 'cont40') && hash(seed, 4.4, q) < 0.22;
      if (stack) { const s2 = new MB(); cont(s2, name === 'cont20' ? 6.06 : 12.19, CONT[Math.floor(hash(seed, 7.7, q) * CONT.length)]); for (let i = 1; i < s2.p.length; i += 3) s2.p[i] += 2.64; sub.p.push(...s2.p); sub.c.push(...s2.c); }
      for (let i = 0; i < sub.p.length; i += 3) { const lx = sub.p[i], lz = sub.p[i + 2]; yd.p.push(x + lx * c + lz * s, gmax + sub.p[i + 1] - 0.06, z - lx * s + lz * c); }
      yd.c.push(...sub.c); env.occAdd(x, z, Math.max(M.hl, M.hw) * 0.9); out.nYard++; cap--;
      if ((name === 'cont20' || name === 'cont40') && hash(seed, 12.5, q) < 0.3 && cap > 0) {   // a second one beside it, the way they are lined up
        const x2 = x + nx * (M.hw * 2 + 0.35), z2 = z + nz * (M.hw * 2 + 0.35); let ok2 = env.inBounds(x2, z2) && !env.occHit(x2, z2, 1.2) && groundY(x2, z2) > 0.4;
        for (const [lx, lz] of [[0, 0], [M.hw, M.hl], [-M.hw, M.hl], [M.hw, -M.hl], [-M.hw, -M.hl]]) { if (!ok2) break; const wx = x2 + lx * c + lz * s, wz = z2 - lx * s + lz * c; if (env.inB(wx, wz) || env.nearWall(wx, wz, 1.4) || env.asphalt(wx, wz) || nearFence(wx, wz, 1.3)) ok2 = false; else { const nr = env.nearRoad(wx, wz, 16); if (nr && nr.d - (nr.road.w || 6) / 2 < 7) ok2 = false; } }
        if (ok2) { const s3 = new MB(); cont(s3, name === 'cont20' ? 6.06 : 12.19, CONT[Math.floor(hash(seed, 13.1, q) * CONT.length)]); const gy2 = groundY(x2, z2); for (let i = 0; i < s3.p.length; i += 3) { const lx = s3.p[i], lz = s3.p[i + 2]; yd.p.push(x2 + lx * c + lz * s, gy2 + s3.p[i + 1] - 0.06, z2 - lx * s + lz * c); } yd.c.push(...s3.c); env.occAdd(x2, z2, Math.max(M.hl, M.hw) * 0.9); out.nYard++; cap--; }
      }
      void y0;
    }
  }
  if (ROWM) {
    const rx = +ROWM[1], rz = +ROWM[2];
    if (rx >= S.x0 && rx < S.x1 && rz >= S.z0 && rz < S.z1) {
      let i = 0;
      for (const name of ['cont20', 'cont40', 'trailer', 'lorry', 'pallets', 'drums', 'crates', 'skip']) { const sub = new MB(); MODEL[name].add(sub, 0.1 + i * 0.07); for (let q = 0; q < sub.p.length; q += 3) yd.p.push(rx + sub.p[q], groundY(rx, rz + i * 24) + sub.p[q + 1], rz + i * 24 + sub.p[q + 2]); yd.c.push(...sub.c); i++; }
    }
  }
  if (yd.p.length) { out.yard = yd.geo(); }
  // --- B. marina boats, only on the tiles the pontoons are on
  const T = 500, x0 = S.x0, z0 = S.z0, x1 = S.x1, z1 = S.z1;
  let any = false; for (const l of PIERS) for (let i = 0; i < l.length; i += 2) if (l[i] > x0 - 30 && l[i] < x1 + 30 && l[i + 1] > z0 - 30 && l[i + 1] < z1 + 30) any = true;
  if (any) {
    const mats = [[], []], cols = [[], []], mm = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p3 = new THREE.Vector3();
    for (let li = 0; li < PIERS.length; li++) {
      const pl = pairsOf(PIERS[li]);
      for (let i = 0; i < pl.length - 1; i++) {
        const [ax, az] = pl[i], [bx, bz] = pl[i + 1], len = hh(bx - ax, bz - az); if (len < 6) continue; const tx = (bx - ax) / len, tz = (bz - az) / len;
        for (const side of [1, -1]) {
          const nx = -tz * side, nz = tx * side;
          let step = 3.7;
          for (let t = 2.0, k = 0; t < len - 1.5; t += step, k++) {
            step = 3.7;
            const r1 = hash(li * 13.7 + i, k * 1.9 + side, 4.1), r2 = hash(li * 3.1 + i, k * 2.3, side * 7.7 + 1), r3 = hash(li + 0.5, k * 0.7 + i, side + 9.3);
            if (r1 < 0.12) continue;   // an empty berth now and then
            const yacht = li >= PIERS.length - 3 && r1 < 0.2 && r2 > 0.3, sail = !yacht && r2 < 0.3 ? 1 : 0, L = yacht ? 17 + r3 * 8 : (sail ? 8 : 6.4) + r3 * (sail ? 3.4 : 4.2), s = L / 8, x = ax + tx * t + nx * (2.7 + L / 2), z = az + tz * t + nz * (2.7 + L / 2);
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
    const m = new THREE.Mesh(g, mat); m.name = 'prop_yard'; m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = g.boundingSphere;
    m.userData.kind = 'yard'; m.userData.maxd = YARD_FAR; m.userData.shadowd = 50; parent.add(m); meshes.push(m); geos.push(g); tris += g.attributes.position.count / 3;
  }
  for (const b of set.boats) {
    const im = new THREE.InstancedMesh(b.geo, mat, b.n); im.name = 'prop_boats'; im.matrixAutoUpdate = false;
    im.instanceMatrix.array.set(b.m); im.instanceMatrix.needsUpdate = true; im.instanceColor = new THREE.InstancedBufferAttribute(b.c, 3); im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; im.userData.kind = 'boats'; im.userData.maxd = BOAT_FAR;
    parent.add(im); meshes.push(im); geos.push(b.geo); tris += b.geo.attributes.position.count / 3 * b.n;
  }
  return { meshes, geos, tris };
}
