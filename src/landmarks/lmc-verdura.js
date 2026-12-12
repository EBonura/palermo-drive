// The Teatro di Verdura in the garden of Villa Castelnuovo, Viale del Fante: the open-air summer theatre of the Teatro Massimo.
// Measured on the regional orthophoto of 2013 (15 cm, SITR ortofoto_2013_15cm_comuni), on the regional map of the same flight (CTR 2013, which the world tiles carry as the outline
// of the stand and the walls of the stage and of the street) and checked on the Esri aerial: the stage front is at S0, the theatre's axis runs from the stage to the south-east (AX),
// the stand is 38 m wide (32 m of seats and a flight of concrete stairs up its south-west side) and 39 m deep and starts 11 m from the stage, the stage is 23 m wide and 23 m deep.
// What stands there comes from photographs (Teatro Massimo, Comune di Palermo turismo, balarm.it, Giornale di Sicilia, Wikimedia Commons "Teatro di Verdura"):
// a boarded stage with a dark back wall between two terracotta pylons that end in a great scroll (a horn on the stage's side, a volute on the outer one), a clipped hedge before the stage,
// a raked stand of blue seats on dark decking with wooden stairs and white rails, a higher tier of benches behind a cross walk with the control cabin on top,
// four white lattice lighting towers with two platforms each, and tall cypresses all round. The entrance pavilion on the street side (it was a plain box with a
// pediment across its whole front): a low ochre building with an attic, a small pediment over a recessed porch where two telamons carry the lintel, a shuttered
// window each side; the gate on the street between two eight-sided stone piers with urns; the oval pond of the forecourt.
// OpenStreetMap has the lot (w1185732584) but not the theatre, and its footprint of the pavilion (w243098992) is turned a quarter: the orthophoto is followed.
// Not modelled, no photo good enough: the summer roof over the stage (it is put up for some seasons only), the back of the pavilion, the tiled wall by the pond.
import * as THREE from 'three';
import { PI, bx, box, begin, end, defMat, part, cyl, lathe, sphere, panel, mul, tr, frame, groundY, initShared, noiseDots, streaks, palm, RNG } from './lmc-kit.js';
import { TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';
import { FP2 } from './landmarks-city-data2.js';

const S0 = [-2421.2, -4980.5], AX = [0.602, 0.799];                     // the middle of the stage front, and the way the audience sits behind it (unit, x z)
const W = (x, z) => [S0[0] + AX[1] * x + AX[0] * z, S0[1] - AX[0] * x + AX[1] * z];   // theatre metres (x to the right of someone on stage facing the seats... to the north-east, z away from the stage) -> world
const gAt = (x, z) => { const p = W(x, z); return groundY(p[0], p[1]); };
const PAV = [-2356.0, -4958.6], PN = [AX[1], -AX[0]];                   // the middle of the pavilion's front and the way it faces (to the gate on Viale del Fante)
const POND = [-2346.7, -4939.0];
const GATE = [-2343.35, -4965.95], GN = [0.842, -0.539];                // the gap the regional map leaves in the wall along Viale del Fante (between -2341.9, -4963.5 and -2344.8, -4968.4), and the way out to the street
const r1 = (v) => Math.round(v * 10) / 10;

// the trees and the scrub of the plot keep off the theatre, the forecourt and the pond
TREE_CLEAR.push([...W(0, -12), 21], [...W(0, 8), 26], [...W(-3, 30), 25], [...W(-3, 46), 28], [PAV[0] - PN[0] * 3, PAV[1] - PN[1] * 3, 11], [PAV[0] + PN[0] * 6, PAV[1] + PN[1] * 6, 9], [POND[0], POND[1], 13]);
WEED_CLEAR.push([...W(0, -11), 17], [...W(0, 5), 21], [...W(-3, 31), 28], [PAV[0] + PN[0] * 5, PAV[1] + PN[1] * 5, 9], [POND[0], POND[1], 8]);

// the rake of the stand, metres from the stage front and above the ground: three banks of seats, two cross walks, the tier of benches
const BANKS = [
  { z0: 11.4, z1: 22.0, y0: 0.30, y1: 1.50, aisles: [-5.3, 5.3] },
  { z0: 23.6, z1: 33.0, y0: 1.75, y1: 4.00, aisles: [-10.8, 0, 10.8] },
  { z0: 34.6, z1: 42.0, y0: 4.25, y1: 6.50, aisles: [-10.8, 0, 10.8] },
];
const TIER = { z0: 43.4, z1: 50.0, y0: 6.9, y1: 9.0 }, HW = 16.2, AW = 0.65, SW = 5.5, Z0 = BANKS[0].z0;   // half the width of the seats, half an aisle, the width of the side stairs, where the stand starts
const TOWERS = [[-18.5, 5], [18.5, 5], [-25.6, 10.5], [22, 10.5]];

function mats() {
  initShared();
  const alpha = { alphaTest: 0.5, side: THREE.DoubleSide, noShadow: true };
  defMat('tvBoards', 128, 128, [4, 4], (g, w, h) => {   // the stage: red-brown boards
    g.fillStyle = '#75615b'; g.fillRect(0, 0, w, h); const r = RNG(4101);
    for (let y = 0; y < h; y += 8) { g.fillStyle = `rgba(${r() < 0.5 ? '40,24,18' : '150,110,90'},${0.08 + r() * 0.12})`; g.fillRect(0, y, w, 8); g.fillStyle = 'rgba(30,18,14,0.5)'; g.fillRect(0, y, w, 1); g.fillRect((r() * w) | 0, y, 1, 8); }
  });
  defMat('tvPylon', 256, 512, [1, 1], (g, w, h) => {   // one face of a pylon, 5.6 m x 13 m: rusticated foot, a framed panel, the scroll
    const X = (m) => (m + 2.8) / 5.6 * w, Y = (m) => h - m / 13 * h, sx = w / 5.6, sy = h / 13;
    g.fillStyle = '#9c7462'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 1500, 3, 4111, ['rgba(70,36,22,0.16)', 'rgba(210,150,120,0.14)', 'rgba(120,70,50,0.12)']);
    g.fillStyle = 'rgba(50,24,14,0.5)'; for (const y of [0.75, 1.5, 2.25, 3.0]) g.fillRect(0, Y(y), w, 3);
    g.fillStyle = 'rgba(228,170,140,0.35)'; for (const y of [0.75, 1.5, 2.25, 3.0]) g.fillRect(0, Y(y) + 3, w, 2);
    g.fillStyle = 'rgba(50,24,14,0.35)'; g.fillRect(X(-1.8), Y(9.3), 3.6 * sx, 3);   // the ledge under the scroll
    g.lineWidth = 4; g.strokeStyle = 'rgba(60,30,18,0.6)'; g.strokeRect(X(-1.2), Y(8.7), 2.4 * sx, 4.6 * sy);   // the panel's moulding
    g.lineWidth = 2; g.strokeStyle = 'rgba(232,176,146,0.5)'; g.strokeRect(X(-1.2) + 4, Y(8.7) + 4, 2.4 * sx - 8, 4.6 * sy - 8);
    g.fillStyle = 'rgba(70,36,22,0.18)'; g.fillRect(X(-0.95), Y(8.45), 1.9 * sx, 4.1 * sy);
    const spiral = (cx, cy, r0, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let a = 0; a <= 4.6 * PI; a += 0.15) { const rr = r0 * (1 - a / (5.2 * PI)), px = X(cx + Math.cos(a) * rr), py = Y(cy + Math.sin(a) * rr); a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); };
    spiral(-1.2, 10.5, 0.8, 'rgba(56,28,16,0.7)', 5); spiral(-1.2, 10.5, 0.7, 'rgba(236,180,150,0.4)', 2);
    g.strokeStyle = 'rgba(56,28,16,0.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(-0.5), Y(10.75)); g.quadraticCurveTo(X(0.8), Y(10.7), X(1.45), Y(12.1)); g.stroke();   // the sweep up to the scroll
    streaks(g, w, h, 26, 4112, 0.16, 120);
  });
  defMat('tvCyp', 64, 128, [3, 6], (g, w, h) => {   // cypress foliage
    g.fillStyle = '#3c5a3c'; g.fillRect(0, 0, w, h); const r = RNG(4121);
    for (let i = 0; i < 520; i++) { g.fillStyle = ['rgba(22,40,26,0.5)', 'rgba(92,128,74,0.45)', 'rgba(48,78,50,0.5)'][i % 3]; const x = r() * w, y = r() * h; g.fillRect(x, y, 1.5 + r() * 2, 4 + r() * 9); }
  });
  defMat('tvHedge', 64, 64, [2, 2], (g, w, h) => { g.fillStyle = '#4f7a3c'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 3, 4131, ['rgba(26,56,24,0.45)', 'rgba(130,170,84,0.4)', 'rgba(60,100,48,0.4)']); });
  defMat('tvSeats', 128, 64, [1, 1], (g, w, h) => {   // four seats, 2 m x 0.9 m: the backs above, the folded seats and legs below
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { const x = i * 32; g.fillStyle = '#15244f'; g.fillRect(x + 3, 2, 26, 30); g.fillStyle = '#213466'; g.fillRect(x + 5, 4, 22, 6); g.fillStyle = '#101c40'; g.fillRect(x + 4, 34, 24, 12); g.fillStyle = '#23262c'; g.fillRect(x + 4, 46, 3, 18); g.fillRect(x + 25, 46, 3, 18); }
  }, alpha);
  defMat('tvRail', 64, 64, [1, 1], (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, 1, w, 5); g.fillRect(0, 30, w, 4); g.fillRect(0, h - 5, w, 4); for (let x = 2; x < w; x += 16) g.fillRect(x, 0, 3, h); }, alpha);
  defMat('tvTruss', 64, 128, [1, 1], (g, w, h) => {   // one face of a lattice tower, 1.8 m x 3.6 m
    g.clearRect(0, 0, w, h); g.fillStyle = '#e9ebe8'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);
    g.strokeStyle = '#dfe2df'; g.lineWidth = 4; for (let k = 0; k < 2; k++) { const y = k * 64; g.fillRect(0, y, w, 4); g.beginPath(); g.moveTo(3, y + 2); g.lineTo(w - 3, y + 64); g.moveTo(w - 3, y + 2); g.lineTo(3, y + 64); g.stroke(); }
  }, alpha);
  defMat('tvPavF', 256, 256, [1, 1], (g, w, h) => {   // one flank of the pavilion's front, 5.65 m x 6 m, the porch to the left: plinth, corner pilaster, a window with red-brown shutters under a hood
    const X = (m) => m / 5.65 * w, Y = (m) => h - m / 6 * h, sx = w / 5.65, sy = h / 6;
    g.fillStyle = '#e4cf9a'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 900, 3, 4141, ['rgba(150,110,60,0.10)', 'rgba(255,246,214,0.14)']);
    g.fillStyle = '#d2bd8c'; g.fillRect(0, Y(0.9), w, 0.9 * sy); g.fillStyle = 'rgba(90,70,40,0.35)'; g.fillRect(0, Y(0.9), w, 2);
    g.fillStyle = '#ecdcae'; g.fillRect(X(4.95), 0, 0.7 * sx, h); g.fillStyle = 'rgba(90,70,40,0.3)'; g.fillRect(X(4.95), 0, 2, h);
    g.fillStyle = '#f0e2b8'; g.fillRect(X(1.75), Y(4.05), 1.7 * sx, 2.6 * sy); g.fillRect(X(1.55), Y(4.3), 2.1 * sx, 0.25 * sy); g.fillRect(X(1.6), Y(1.5), 2.0 * sx, 0.14 * sy);
    g.fillStyle = 'rgba(90,70,40,0.4)'; g.fillRect(X(1.55), Y(4.05), 2.1 * sx, 2);
    g.fillStyle = '#7c4236'; g.fillRect(X(2.02), Y(3.75), 1.16 * sx, 2.1 * sy); g.fillStyle = 'rgba(36,14,10,0.5)'; for (let y = 1.75; y < 3.75; y += 0.14) g.fillRect(X(2.02), Y(y), 1.16 * sx, 1); g.fillRect(X(2.6) - 1, Y(3.75), 2, 2.1 * sy);
    streaks(g, w, h, 16, 4142, 0.10, 70);
  });
}

// a four-cornered face given corner by corner (counter-clockwise seen from the side that shows), in the frame M
function quad(key, M, a, b, c, d, o = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  part(key, g, { M, uv: 'keep', ...o });
}
// a strip of floor on the rake, from x0 to x1, facing up
// a part with flat faces (a many-sided pier, not a round one)
const faceted = (key, g0, o) => { const g = g0.toNonIndexed(); g.computeVertexNormals(); part(key, g, o); };
const ramp = (key, M, x0, x1, z0, y0, z1, y1, o) => quad(key, M, [x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0], o);

function pylon(M, x, side) {   // side 1: the horn stands on the +x side
  const s = new THREE.Shape();
  s.moveTo(-2.3, 0); s.lineTo(2.3, 0); s.lineTo(2.3, 3.0); s.lineTo(1.8, 3.0); s.lineTo(1.8, 11.6); s.lineTo(1.5, 12.5);   // the horn at the top, on the stage's side
  s.quadraticCurveTo(0.9, 11.0, -0.45, 11.05); s.absarc(-1.2, 10.5, 0.95, 0.63, 1.5 * PI, false);                                // the sweep down to the volute on the outer side
  s.lineTo(-1.8, 9.4); s.lineTo(-1.8, 3.0); s.lineTo(-2.3, 3.0); s.lineTo(-2.3, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false, curveSegments: 7 });
  part('tvPylon', g, { M, p: [x, 0, -2.4], s: [side, 1, 1], uv: 'keep', uvk: [1 / 5.6, 1 / 13], uvo: [0.5, 0] });
}

function tower(M) {
  for (let y = 0; y < 10.8; y += 3.6) for (const [px, pz, ry] of [[0, 0.9, 0], [0, -0.9, 0], [0.9, 0, PI / 2], [-0.9, 0, PI / 2]]) panel('tvTruss', 1.8, 3.6, { M, p: [px, y, pz], ry });
  for (const y of [10.8, 13.3]) {
    box('flat', 3.6, 0.14, 3.0, { M, p: [0, y, 0], c: '#c9ccc8', noao: true });
    for (const [px, pz, ry, l] of [[0, 1.5, 0, 3.6], [0, -1.5, 0, 3.6], [1.8, 0, PI / 2, 3.0], [-1.8, 0, PI / 2, 3.0]]) panel('tvRail', l, 1.05, { M, p: [px, y + 0.14, pz], ry, uvk: [l, 1] });
  }
  for (const px of [-1.74, 1.74]) for (const pz of [-1.44, 1.44]) box('flat', 0.12, 2.5, 0.12, { M, p: [px, 10.8, pz], c: '#dcdfdb', noao: true });
  for (const px of [-1.1, 0, 1.1]) box('flat', 0.55, 0.45, 0.3, { M, p: [px, 14.5, -1.45], c: '#3a3d42', noao: true });   // the lamps, turned to the stage
}

function cypress(x, z, h, r, rnd) {
  const p = W(x, z), M = frame(p[0], groundY(p[0], p[1]), p[1], 0, 1), c = `hsl(${105 + rnd() * 20},${10 + rnd() * 10}%,${78 + rnd() * 20}%)`, ry = rnd() * 6;
  cyl('flat', 0.26, 0.34, 2.0, 5, { M, c: '#5b4a3a', open: true });
  lathe('tvCyp', [[0.4 * r, 1.3], [0.9 * r, 0.14 * h], [r, 0.38 * h], [0.95 * r, 0.62 * h], [0.74 * r, 0.82 * h], [0.4 * r, 0.95 * h], [0.03, h]], 6, { M, ry, rz: (rnd() - 0.5) * 0.04, c, noao: true });
}

// ====================================================================================================
// the theatre
// ====================================================================================================
function buildTeatro() {
  mats();
  const gy = Math.max(gAt(0, 0), gAt(-11, -18), gAt(11, -18), gAt(-11, 0), gAt(11, 0)) + 0.04, MG = frame(S0[0], gy, S0[1], AX[0], AX[1]);
  begin(gy);
  // the stage, its back wall, the steps down to the pit
  bx('tvBoards', MG, -11.6, 11.6, -1.2, 1.45, -22.6, 0);
  bx('flat', MG, -11.6, 11.6, -1.2, 1.3, 0, 0.12, { c: '#2a2c30', noao: true });
  bx('flat', MG, -11.6, 11.6, 1.45, 5.2, -22.6, -22.3, { c: '#25272c', noao: true });
  for (let i = 0; i < 3; i++) bx('flat', MG, -1.5, 1.5, -1.2, 1.45 - (i + 1) * 0.36, 0.12 + i * 0.4, 0.52 + i * 0.4, { c: '#b29a78' });
  pylon(MG, -13.9, 1); pylon(MG, 13.9, -1);
  // the clipped hedge in its brick trough before the stage, the low green fence of the pit, the paved ground between stage and seats
  for (const sg of [-1, 1]) {
    bx('flat', MG, sg * 2.0, sg * 10.6, -0.6, 0.5, 1.5, 3.1, { c: '#a8634a' });
    bx('tvHedge', MG, sg * 2.1, sg * 10.5, 0.5, 1.45, 1.6, 3.0);
    panel('tvRail', 9.6, 1.1, { M: MG, p: [sg * 6.4, 0, 6.2], uvk: [9.6, 1], c: '#2f5240' });
    panel('tvRail', 4.6, 1.1, { M: MG, p: [sg * 11.2, 0, 3.9], ry: PI / 2, uvk: [4.6, 1], c: '#2f5240' });
  }
  bx('flat', MG, -17, 17, -0.8, 0.03, 0.12, Z0 + 0.2, { c: '#75867a' });
  // the stand: one dark body under the rake, then the stairs, the rows of seats, the rails, the benches
  const gs = Math.min(gAt(-HW - SW, Z0), gAt(HW, Z0), gAt(-HW - SW, TIER.z1), gAt(HW, TIER.z1), gAt(0, 30)), MS = frame(S0[0], gs, S0[1], AX[0], AX[1]), top = gy - gs;   // (the ground falls a little to the back: the body goes down to its lowest corner)
  const prof = new THREE.Shape(); prof.moveTo(Z0, -0.6); prof.lineTo(Z0, top + 0.3);
  for (const b of BANKS) { prof.lineTo(b.z0, top + b.y0); prof.lineTo(b.z1, top + b.y1); }
  prof.lineTo(TIER.z0, top + 6.5); prof.lineTo(TIER.z0, top + TIER.y0); prof.lineTo(TIER.z1, top + TIER.y1); prof.lineTo(TIER.z1, -0.6); prof.lineTo(Z0, -0.6);
  part('flat', new THREE.ExtrudeGeometry(prof, { depth: 2 * HW, bevelEnabled: false }), { M: MS, p: [HW, 0, 0], ry: -PI / 2, c: '#34373e' });
  part('flat', new THREE.ExtrudeGeometry(prof, { depth: SW, bevelEnabled: false }), { M: MS, p: [-HW, 0, 0], ry: -PI / 2, c: '#aba9a2' });   // the concrete stairs up the south-west side
  const MT = mul(MS, tr(0, top, 0));   // heights above the stage's ground from here on
  for (const b of BANKS) {
    const edges = [-HW, ...b.aisles.flatMap(a => [a - AW, a + AW]), HW];
    for (const a of b.aisles) ramp('flat', MT, a - AW, a + AW, b.z0, b.y0 + 0.03, b.z1, b.y1 + 0.03, { c: '#c9c2b2', noao: true });   // the pale stairs of the aisles
    for (let z = b.z0 + 0.75; z < b.z1 - 0.1; z += 0.9) {
      const y = b.y0 + (b.y1 - b.y0) * (z - b.z0) / (b.z1 - b.z0);
      for (let i = 0; i < edges.length; i += 2) { const x0 = edges[i] + 0.15, x1 = edges[i + 1] - 0.15, l = x1 - x0, n = Math.round(l / 0.5) / 4; panel('tvSeats', l, 0.9, { M: MT, p: [(x0 + x1) / 2, y, z], uvk: [n, 1] }); panel('tvSeats', l, 0.45, { M: MT, p: [(x0 + x1) / 2, y + 0.43, z], rx: -PI / 2, uvk: [n, 0.5], uvo: [0, 0.5] }); }
    }
    for (let i = 0; i < edges.length; i += 2) panel('tvRail', edges[i + 1] - edges[i], 1.0, { M: MT, p: [(edges[i] + edges[i + 1]) / 2, b.y0, b.z0 - 0.25], uvk: [edges[i + 1] - edges[i], 1] });   // a rail across the foot of each bank, open at the stairs
    for (const sg of [-1, 1]) quad('tvRail', MT, [sg * HW, b.y0, b.z0], [sg * HW, b.y1, b.z1], [sg * HW, b.y1 + 1.0, b.z1], [sg * HW, b.y0 + 1.0, b.z0], { uvk: [b.z1 - b.z0, 1] });
  }
  for (let i = 0, st = (TIER.z1 - TIER.z0) / 7; i < 7; i++) bx('flat', MT, -HW, HW, TIER.y0 + i * 0.3 - 0.3, TIER.y0 + (i + 1) * 0.3, TIER.z0 + i * st, TIER.z0 + (i + 1) * st, { c: i % 2 ? '#9c9fa0' : '#a9acad', noao: true });   // the benches of the tier
  for (const sg of [-1, 1]) quad('tvRail', MT, [sg * HW, TIER.y0, TIER.z0], [sg * HW, TIER.y1, TIER.z1], [sg * HW, TIER.y1 + 1.0, TIER.z1], [sg * HW, TIER.y0 + 1.0, TIER.z0], { uvk: [7, 1] });
  quad('tvRail', MT, [-HW - SW, 0.3, Z0], [-HW - SW, TIER.y1, TIER.z1], [-HW - SW, TIER.y1 + 1.0, TIER.z1], [-HW - SW, 1.3, Z0], { uvk: [40, 1] });   // the outer rail of the side stairs
  panel('tvRail', 2 * HW + SW, 1.1, { M: MT, p: [-SW / 2, TIER.y1, TIER.z1], uvk: [2 * HW + SW, 1] });
  bx('flat', MT, -3, 3, TIER.y1, TIER.y1 + 2.3, TIER.z1 - 2.4, TIER.z1 - 0.1, { c: '#8f968c', noao: true });   // the control cabin
  bx('glass', MT, -2.7, 2.7, TIER.y1 + 1.0, TIER.y1 + 1.9, TIER.z1 - 2.5, TIER.z1 - 2.4, { c: '#39454c', noao: true });
  // the four lighting towers
  for (const [x, z] of TOWERS) { const p = W(x, z); tower(frame(p[0], groundY(p[0], p[1]), p[1], AX[0], AX[1])); }
  // the cypresses: a wall of them behind the stage and down both sides
  const rnd = RNG(4177);
  for (let x = -21; x <= 21; x += 6) cypress(x + (rnd() - 0.5) * 1.6, -27 + (rnd() - 0.5) * 2.5, 15 + rnd() * 5, 2.6 + rnd() * 0.8, rnd);
  for (const sg of [-1, 1]) {
    for (let z = -20; z <= -1; z += 6.2) cypress(sg * (18.5 + rnd() * 2.5), z + (rnd() - 0.5) * 2, 15 + rnd() * 5, 2.6 + rnd() * 0.8, rnd);
    for (let z = 17; z <= 50; z += 6.5) cypress(sg > 0 ? 21 + rnd() * 2.5 : -27 - rnd() * 2.5, z + (rnd() - 0.5) * 2, 14 + rnd() * 5, 2.5 + rnd() * 0.8, rnd);
  }
  return end('Teatro di Verdura');
}
const rect = (x0, x1, z0, z1) => { const p = [W(x0, z0), W(x1, z0), W(x1, z1), W(x0, z1)].map(q => [r1(q[0]), r1(q[1])]); return p.map((a, i) => [a[0], a[1], p[(i + 1) % 4][0], p[(i + 1) % 4][1]]); };
// the regional map's lines inside the theatre, which the model draws as what they are: the outline of the stand (a kerb) and the wall of the stage's right side and front
const mapped = (o) => o.p && ((o.k === 'r' && Math.hypot(o.p[0] + 2431.6, o.p[1] + 4958.3) < 0.5) || (o.k === 'w' && Math.hypot(o.p[0] + 2420.0, o.p[1] + 5000.0) < 0.5 && o.p.length === 6));
export const VERDURA_TEATRO = { name: 'Teatro di Verdura', x: r1(W(0, 16)[0]), z: r1(W(0, 16)[1]), radius: 60, skipIds: [], build: buildTeatro, clearFences: (f) => f.filter(o => !mapped(o)),
  walls: [...rect(-11.6, 11.6, -22.6, 0.2), ...rect(-16.1, -11.7, -2.4, -0.2), ...rect(11.7, 16.1, -2.4, -0.2), ...rect(-HW - SW, HW, Z0, TIER.z1), ...TOWERS.flatMap(([x, z]) => rect(x - 0.9, x + 0.9, z - 0.9, z + 0.9))] };

// ====================================================================================================
// the entrance: pavilion, gate, pond
// ====================================================================================================
const PW = 15.4, PD = 7.0;   // the pavilion's front and depth
const pw = (x, z) => [PAV[0] + PN[1] * x + PN[0] * z, PAV[1] - PN[0] * x + PN[1] * z];
function buildEntrance() {
  mats();
  const gy = Math.max(groundY(...pw(-PW / 2, 0)), groundY(...pw(PW / 2, 0)), groundY(...pw(0, -PD))) + 0.05, M = frame(PAV[0], gy, PAV[1], PN[0], PN[1]);
  begin(gy);
  const WALL = '#e4cf9a', TRIM = '#efe0b4', STONE = '#d9cdb2', px = 2.05;
  for (const sg of [-1, 1]) {
    bx('flat', M, sg * px, sg * PW / 2, -1, 6.0, -PD, 0, { c: WALL });
    panel('tvPavF', PW / 2 - px, 6.0, { M, p: [sg * (PW / 2 + px) / 2, 0, 0.02], uvk: [sg, 1], uvo: [sg < 0 ? 1 : 0, 0] });
    bx('flat', M, sg * px, sg * (px + 0.55), 0, 5.2, 0, 0.28, { c: TRIM });                                   // the pilasters of the porch
    bx('flat', M, sg * (px - 0.05), sg * (px + 0.65), 5.0, 5.2, 0, 0.36, { c: TRIM });
    // a telamon: pedestal, tapering herm, the draped body with the forearms crossed on the chest, bearded head, the cushion and block it carries
    const tx = sg * 1.05, tz = -0.45, SK = '#d6c4a8', SH = '#c6b596';
    bx('flat', M, tx - 0.36, tx + 0.36, 0, 0.3, tz - 0.33, tz + 0.33, { c: SH });
    bx('flat', M, tx - 0.3, tx + 0.3, 0.3, 1.0, tz - 0.27, tz + 0.27, { c: STONE });
    cyl('flat', 0.33, 0.22, 1.75, 4, { M, p: [tx, 1.0, tz], ry: PI / 4, c: STONE });                                   // the herm, wider upwards
    cyl('flat', 0.3, 0.34, 0.5, 8, { M, p: [tx, 2.75, tz], s: [1.15, 1, 0.8], c: SK });                                // the hips under the drapery
    cyl('flat', 0.4, 0.3, 0.8, 8, { M, p: [tx, 3.25, tz], s: [1.15, 1, 0.8], c: SK });                                 // the chest, out to the shoulders
    sphere('flat', 0.17, { M, p: [tx - 0.43, 3.93, tz], c: SK, seg: 6 }); sphere('flat', 0.17, { M, p: [tx + 0.43, 3.93, tz], c: SK, seg: 6 });
    for (const a of [-1, 1]) {
      box('flat', 0.15, 0.62, 0.17, { M, p: [tx + a * 0.47, 3.32, tz + 0.03], rz: a * 0.1, c: SK });                   // upper arm, hanging
      box('flat', 0.56, 0.14, 0.15, { M, p: [tx + a * 0.2, 3.36 + a * 0.07, tz + 0.3], rz: a * 0.42, c: SH });         // forearm across the chest
    }
    box('flat', 0.5, 0.5, 0.06, { M, p: [tx, 2.7, tz + 0.27], c: SH, noao: true });                                    // the fall of the drapery
    cyl('flat', 0.11, 0.13, 0.16, 6, { M, p: [tx, 4.03, tz], c: SK });
    sphere('flat', 0.22, { M, p: [tx, 4.36, tz + 0.02], c: SK, seg: 8, ky: 1.15 });
    sphere('flat', 0.17, { M, p: [tx, 4.2, tz + 0.12], c: SH, seg: 6, ky: 1.2, kz: 0.8 });                             // the beard
    sphere('flat', 0.25, { M, p: [tx, 4.42, tz - 0.04], c: SH, seg: 6, ky: 0.9 });                                     // the hair
    cyl('flat', 0.3, 0.2, 0.22, 8, { M, p: [tx, 4.58, tz], c: STONE });                                                // the cushion on the head
    bx('flat', M, tx - 0.34, tx + 0.34, 4.8, 5.2, tz - 0.3, tz + 0.3, { c: STONE });
  }
  bx('flat', M, -px, px, -1, 6.0, -PD, -1.6, { c: WALL });                                                    // the wall at the back of the porch
  bx('flat', M, -px, px, 5.2, 6.0, -1.6, 0, { c: TRIM });                                                     // the lintel
  bx('flat', M, -px, px, 0, 0.12, -1.6, 0.6, { c: '#b9b2a2' });
  panel('flat', 1.5, 3.3, { M, p: [0, 0.12, -1.57], c: '#2b2a26' });                                          // the door
  panel('flat', 2.6, 0.34, { M, p: [0, 5.38, 0.03], c: '#f3ead2' });                                          // the inscribed tablet
  bx('flat', M, -PW / 2 - 0.25, PW / 2 + 0.25, 6.0, 6.25, -PD - 0.25, 0.3, { c: TRIM });                      // cornice
  bx('flat', M, -PW / 2, PW / 2, 6.25, 7.4, -PD, 0, { c: '#dcc894' });                                        // attic
  bx('flat', M, -PW / 2 - 0.08, PW / 2 + 0.08, 7.4, 7.52, -PD - 0.08, 0.08, { c: TRIM });
  const ped = new THREE.Shape(); ped.moveTo(-3.0, 0); ped.lineTo(3.0, 0); ped.lineTo(0, 1.25); ped.lineTo(-3.0, 0);
  part('flat', new THREE.ExtrudeGeometry(ped, { depth: 0.55, bevelEnabled: false }), { M, p: [0, 6.02, 0.0], c: TRIM });
  bx('flat', M, -3.1, 3.1, 5.86, 6.04, 0, 0.6, { c: TRIM });
  // the gate on the street: two eight-sided piers of weathered stone, each with a moulding, a low cap and an urn, iron leaves standing open, a lantern on a post behind each pier
  const MG = frame(GATE[0], groundY(GATE[0], GATE[1]) + 0.02, GATE[1], GN[0], GN[1]);
  for (const sg of [-1, 1]) {
    const x = sg * 3.0;
    faceted('stone', new THREE.CylinderGeometry(1.2, 1.26, 2.6, 8).translate(0, 0.9, 0), { M: MG, p: [x, 0, 0], ry: PI / 8, c: '#fff6e2' });   // eight-sided, of weathered tufa
    faceted('stone', new THREE.CylinderGeometry(1.36, 1.26, 0.2, 8).translate(0, 2.3, 0), { M: MG, p: [x, 0, 0], ry: PI / 8, c: '#ffffff' });  // the moulding
    faceted('stone', new THREE.CylinderGeometry(0.34, 1.3, 0.7, 8).translate(0, 2.75, 0), { M: MG, p: [x, 0, 0], ry: PI / 8, c: '#f4eedf' });  // the low eight-sided cap
    lathe('stone', [[0.28, 0], [0.28, 0.14], [0.15, 0.2], [0.12, 0.4], [0.3, 0.56], [0.36, 0.95], [0.3, 1.3], [0.18, 1.42], [0.22, 1.5], [0.06, 1.62], [0.01, 1.74]], 8, { M: MG, p: [x, 3.1, 0], c: '#ffffff' });   // the urn
    panel('rail', 2.0, 2.2, { M: MG, p: [sg * 1.85, 0, -1.0], ry: sg * 1.25, uvk: [2, 1] });
    box('flat', 0.08, 2.6, 0.08, { M: MG, p: [sg * 2.2, 0, -2.2], c: '#26302a', noao: true });
    box('glass', 0.42, 0.55, 0.42, { M: MG, p: [sg * 2.2, 2.6, -2.2], c: '#3c5a48', noao: true });
    box('flat', 0.5, 0.1, 0.5, { M: MG, p: [sg * 2.2, 3.15, -2.2], c: '#2a4436', noao: true });
  }
  // the pond of the forecourt: a low stone rim, dark water, a ring of clipped green
  const MP = frame(POND[0], groundY(POND[0], POND[1]) + 0.02, POND[1], AX[0], AX[1]);
  cyl('tufa', 5.3, 5.3, 0.55, 20, { M: MP, s: [1, 1, 1.3], open: true, c: '#cdbf9e' });
  cyl('tufa', 4.9, 5.3, 0.02, 20, { M: MP, p: [0, 0.55, 0], s: [1, 1, 1.3], open: true, c: '#d8ccae' });
  cyl('glass', 4.9, 4.9, 0.04, 20, { M: MP, p: [0, 0.34, 0], s: [1, 1, 1.3], c: '#3d5648', noao: true });
  cyl('tvHedge', 6.0, 6.1, 0.4, 20, { M: MP, s: [1, 1, 1.27], open: true });
  const p1 = [-2349.5, -4967.4], p2 = [POND[0] + 3.5, POND[1] - 1.5];   // the palm inside the gate (orthophoto) and the one by the pond (photo)
  palm(p1[0], groundY(p1[0], p1[1]), p1[1], 8, { r: 1 }); palm(p2[0], groundY(p2[0], p2[1]), p2[1], 10, { r: 2 });
  return end('Teatro di Verdura (entrance)');
}
const prect = (x0, x1, z0, z1) => { const p = [pw(x0, z0), pw(x1, z0), pw(x1, z1), pw(x0, z1)].map(q => [r1(q[0]), r1(q[1])]); return p.map((a, i) => [a[0], a[1], p[(i + 1) % 4][0], p[(i + 1) % 4][1]]); };
export const VERDURA = { name: 'Teatro di Verdura (entrance pavilion)', x: -2356, z: -4958, radius: 40, skipIds: [FP2.verdura.id], dropWalls: [FP2.verdura.id], build: buildEntrance,
  walls: [...prect(-PW / 2, PW / 2, -PD, 0)] };   // (the piers of the gate stand on the ends of the street wall, which is solid already)
