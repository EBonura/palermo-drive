// Via D'Amelio: where Paolo Borsellino and five officers of his escort were killed on 19 July 1992. The olive tree planted on the spot of the blast (OSM n2972101130, "Strage di
// via D'Amelio"), its trunk and branches hung with ribbons, scarves and messages, in a round white planter on a kerbed island ringed with black bollards, a dark stone and a plaque
// at its foot. Photos (Bing Images, Alamy news previews of Via D'Amelio, 2018): looked at only. A quiet landmark, like the Albero Falcone (src/landmarks/albero-falcone.js QUIET_SPOTS).
// Not verified: the island's exact size, how high the ribbons reach, the facing of the plaque (here to the street, local +z).
import * as THREE from 'three';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { PI, bx, cyl, begin, end, defMat, panel, frame, groundY, initShared, RNG, ringSegs } from './lmc-kit.js';
import { gardenMats, stem, blob } from './lmc-g.js';

export const AMELIO_XZ = [-572, -3019];
const ISL = 1.7, POT = 0.78, POT_H = 0.55;
TREE_CLEAR.push([AMELIO_XZ[0], AMELIO_XZ[1], 6]);

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared(); gardenMats();
  // the ribbons and messages: strips and small sheets in many colours on a clear card, hung in the branches
  defMat('amRib', 128, 128, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); const r = RNG(1907), C = ['#d6303e', '#f2c230', '#2f7ad0', '#f2f2ea', '#3fa04a', '#e86aa0', '#f08a2c', '#7a3fb0', '#18a0a0'];
    for (let i = 0; i < 26; i++) { g.fillStyle = C[(r() * C.length) | 0]; const x = r() * (w - 10), y = r() * 30, l = 40 + r() * 80; g.fillRect(x, y, 3 + r() * 6, l); }   // hanging strips
    for (let i = 0; i < 9; i++) { g.fillStyle = r() < 0.6 ? '#f6f3ea' : C[(r() * C.length) | 0]; g.fillRect(r() * (w - 18), 20 + r() * (h - 50), 12 + r() * 8, 16 + r() * 10); }   // notes
  }, { alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
  defMat('amLeaf', 128, 128, [4, 4], (g, w, h) => {   // olive leaves: dull grey-green with silver undersides
    g.fillStyle = '#7d8a6a'; g.fillRect(0, 0, w, h); const r = RNG(1908), C = ['#5f6d4f', '#9aa688', '#b9c2aa', '#4f5c42', '#8a9878'];
    for (let i = 0; i < 900; i++) { g.fillStyle = C[(r() * C.length) | 0]; g.beginPath(); g.ellipse(r() * w, r() * h, 1.2 + r() * 2.4, 0.6 + r(), r() * 3, 0, 7); g.fill(); }
  });
  defMat('amPlate', 64, 48, [1, 1], (g, w, h) => {
    g.fillStyle = '#e8e4da'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a8478'; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#4a463e'; for (let y = 10; y < h - 8; y += 6) { const l = 24 + ((y * 13) % 18); g.fillRect((w - l) / 2, y, l, 2); }
  });
}

function buildAmelio() {
  mats();
  const [cx, cz] = AMELIO_XZ, gy = groundY(cx, cz), M = frame(cx, gy, cz, 0, 1);
  begin(gy);
  const r = RNG(1992), rr = (a, b) => a + (b - a) * r();
  cyl('flat', ISL, ISL, 0.42, 20, { M, p: [0, -0.3, 0], c: '#8e8c86' });   // the kerbed island
  cyl('flat', ISL - 0.12, ISL - 0.12, 0.43, 20, { M, p: [0, -0.3, 0], c: '#a7a399' });
  cyl('flat', POT, POT + 0.04, POT_H, 16, { M, p: [0, 0.12, 0], c: '#ece9e2' });   // the round white planter
  cyl('g_soil', POT - 0.06, POT - 0.06, 0.02, 16, { M, p: [0, 0.12 + POT_H - 0.04, 0] });
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; cyl('flat', 0.06, 0.07, 0.8, 6, { M, p: [Math.cos(a) * (ISL + 0.35), 0, Math.sin(a) * (ISL + 0.35)], c: '#1d1d1f' }); }   // the black bollards
  bx('flat', M, -0.32, 0.12, 0.12, 1.25, -0.42, -0.2, { c: '#3a3836' });   // the dark stone beside the trunk
  panel('amPlate', 0.5, 0.36, { M, p: [0.25, 0.3, POT + 0.05], rx: -0.15 });   // the plaque leaning on the planter, to the street
  // the olive: a short twisted grey trunk splitting low into four limbs, a loose grey-green crown about 6 m across
  const W = (x, y, z) => [cx + x, gy + y, cz + z], top = 0.12 + POT_H;
  stem('g_bark', [W(0, top - 0.1, 0), W(0.08, top + 0.6, 0.05), W(0.02, top + 1.2, -0.04)], [0.22, 0.2, 0.18], 7, { c: '#9e968a' });
  const tips = [];
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + rr(-0.3, 0.3), d = rr(1.6, 2.3), h = top + rr(2.6, 3.3);
    stem('g_bark', [W(0.02, top + 1.1, -0.04), W(Math.cos(a) * 0.6, top + 1.8, Math.sin(a) * 0.6), W(Math.cos(a) * d, h, Math.sin(a) * d)], [0.13, 0.09, 0.04], 5, { c: '#a69e90' });
    tips.push([a, d, h]);
  }
  // olive leaves read silver-grey from below: many small loose clumps, pale tint over the leaf texture
  for (const [a, d, h] of tips) for (let k = 0; k < 3; k++) { const b = a + rr(-0.5, 0.5), e = d * rr(0.6, 1.05); blob('amLeaf', cx + Math.cos(b) * e, gy + h + rr(-0.2, 0.6), cz + Math.sin(b) * e, rr(0.7, 1.0), { ky: 0.65, seed: 70 + k * 7 + ((a * 10) | 0), jit: 0.6, c: '#ffffff' }); }
  for (let k = 0; k < 3; k++) blob('amLeaf', cx + rr(-0.6, 0.6), gy + top + rr(3.2, 3.8), cz + rr(-0.6, 0.6), rr(0.8, 1.1), { ky: 0.6, seed: 90 + k, jit: 0.55, c: '#ffffff' });
  // the ribbons and notes hanging from the lower branches all round
  for (let i = 0; i < 16; i++) { const a = i * PI / 8 + rr(-0.15, 0.15), d = rr(0.5, 1.6), y = top + rr(0.9, 2.0); panel('amRib', rr(0.5, 0.8), rr(0.6, 0.9), { M, p: [Math.cos(a) * d, y, Math.sin(a) * d], ry: PI / 2 - a + rr(-0.6, 0.6), noao: true }); }
  return end("Strage di via D'Amelio");
}
const rim = [...Array(12)].map((_, i) => [AMELIO_XZ[0] + Math.cos(i * PI / 6) * (ISL + 0.1), AMELIO_XZ[1] + Math.sin(i * PI / 6) * (ISL + 0.1)]);
export const AMELIO = { name: "Ulivo di via D'Amelio", x: AMELIO_XZ[0], z: AMELIO_XZ[1], radius: 6, skipIds: [], build: buildAmelio, walls: ringSegs(rim) };
