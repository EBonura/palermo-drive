// Small monuments. The Fontana della Doganella (Antonello Gagini's wall fountain by the old customs house, Via Cala corner; photos: Metro Italia, ZonzoFox):
// a marble basin up four stepped tiers against the wall, a carved back slab with a scrolled top and a plaque over it.
// The Fontana del Glauco in the Villa Trabia gardens (photos: Bing Images, "Palermo - Villa Trabia - Fontana del Glauco"): a round pond with a low stone rim,
// a mound of rough rocks with plants in the middle and the white marble Glaucus on it, a muscular sea god twisting over a dolphin.
// Marble busts on tall stone pedestals: the eight heroes of the Risorgimento along the paths of the Villa Garibaldi in Piazza Marina (Tüköry, Corrao,
// Mazzini, Pilo, Balcescu, La Massa, Albanese, Garibaldi; OSM nodes 11602394xxx) and Benedetto Cairoli in the Giardino Inglese.
// Photos (Bing Images, Alamy previews of the Villa Garibaldi): a white bust on a square shaft of pale grey stone with a moulded cap and an inscription
// panel, standing on three steps. Not portraits: one head and shoulders for all, the beard and the hair are not modelled. They face the middle of
// their garden (the photos show them turned to the paths, the exact bearing is not known).
import { TREE_CLEAR } from './tree-clear.js';
import * as THREE from 'three';
import { bx, box, sphere, cyl, panel, frame, groundY, initShared, defMat, begin, end, ringSegs, statue, mul, tr, rotY } from './lmc-kit.js';

const BUSTS = [
  ['Aloysio Tüköry', 690, -238], ['Giovanni Corrao', 642, -251], ['Giuseppe Mazzini', 641, -228], ['Rosolino Pilo', 654, -250],
  ['Nicola Balcescu', 666, -256], ['Giuseppe La Massa', 709, -236], ['Enrico Albanese', 695, -243], ['Giuseppe Garibaldi', 668, -248],
].map(([n, x, z]) => ({ n, x, z, to: [675, -205] }));
BUSTS.push({ n: 'Benedetto Cairoli', x: -852, z: -1783, to: [-880, -1770] });
for (const b of BUSTS) TREE_CLEAR.push([b.x, b.z, 1.6]);   // no generic tree or bollard on the pedestal

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  defMat('bsMarble', 0, 0, [1, 1], null, { roughness: 0.55 });
  // the Doganella's back slab: grey-veined marble, a scrolled top round a shell, a spout in the middle, cut out above the scrolls
  defMat('bsDogBack', 256, 160, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#dcd8cf'; g.beginPath(); g.moveTo(8, h); g.lineTo(8, 70); g.bezierCurveTo(40, 70, 70, 20, 128, 14); g.bezierCurveTo(186, 20, 216, 70, 248, 70); g.lineTo(248, h); g.closePath(); g.fill();
    g.strokeStyle = '#9d988c'; g.lineWidth = 4; g.beginPath(); g.moveTo(22, 84); g.bezierCurveTo(52, 80, 80, 36, 128, 30); g.bezierCurveTo(176, 36, 204, 80, 234, 84); g.stroke();
    for (const sx of [-1, 1]) { g.beginPath(); g.arc(128 + sx * 70, 74, 12, 0, 6.3); g.stroke(); }
    g.beginPath(); g.arc(128, 66, 16, Math.PI, 0); g.stroke(); for (let a = -2.6; a < -0.4; a += 0.45) { g.beginPath(); g.moveTo(128, 66); g.lineTo(128 + Math.cos(a) * 16, 66 + Math.sin(a) * 16); g.stroke(); }   // the shell
    g.fillStyle = '#6f6a60'; g.fillRect(120, 104, 16, 8); g.fillStyle = 'rgba(80,75,65,0.25)'; for (let i = 0; i < 40; i++) g.fillRect(10 + (i * 53) % 236, 70 + (i * 31) % 88, 18, 1.5);   // spout and veins
  }, { alphaTest: 0.5, side: THREE.DoubleSide });
  defMat('bsWater', 0, 0, [1, 1], null, { roughness: 0.15, metalness: 0.1, color: '#5f7f86' });
  // the inscription panel: a sunk slab with lines of carved letters (not readable)
  defMat('bsPlate', 64, 96, [1, 1], (g, w, h) => {
    g.fillStyle = '#cfcac0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a8a296'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#6d675c'; for (let y = 18; y < h - 14; y += 11) { const l = 16 + ((y * 7) % 20); g.fillRect((w - l * 1.6) / 2, y, l * 1.6, 3); }
  });
}

function buildBust(B) {
  mats();
  const y = groundY(B.x, B.z), dx = B.to[0] - B.x, dz = B.to[1] - B.z, l = Math.hypot(dx, dz) || 1, M = frame(B.x, y, B.z, dx / l, dz / l);
  begin(y);
  const st = '#bdb8ac';
  bx('flat', M, -0.95, 0.95, -0.3, 0.12, -0.95, 0.95, { c: '#a9a498' }); bx('flat', M, -0.75, 0.75, 0.12, 0.3, -0.75, 0.75, { c: st }); bx('flat', M, -0.6, 0.6, 0.3, 0.48, -0.6, 0.6, { c: st });   // three steps
  bx('flat', M, -0.48, 0.48, 0.48, 0.7, -0.48, 0.48, { c: '#c9c4b8' });   // the plinth
  bx('flat', M, -0.36, 0.36, 0.7, 2.05, -0.36, 0.36, { c: st });   // the shaft
  box('bsPlate', 0.46, 0.7, 0.02, { M, p: [0, 1.05, 0.365], uv: 'keep' });
  bx('flat', M, -0.45, 0.45, 2.05, 2.2, -0.45, 0.45, { c: '#cdc8bc' }); bx('flat', M, -0.4, 0.4, 2.2, 2.3, -0.4, 0.4, { c: '#d6d1c6' });   // the moulded cap
  // the bust: a round socle, the chest and shoulders, the neck and the head, all white marble
  const W = '#ece8df';
  cyl('bsMarble', 0.16, 0.2, 0.14, 10, { M, p: [0, 2.3, 0], c: W });
  sphere('bsMarble', 0.3, { M, p: [0, 2.62, 0], ky: 0.62, kz: 0.55, c: W, seg: 10 });   // chest and shoulders
  cyl('bsMarble', 0.075, 0.09, 0.16, 8, { M, p: [0, 2.74, 0.01], c: W });
  sphere('bsMarble', 0.125, { M, p: [0, 3.0, 0.02], ky: 1.2, kz: 1.08, c: W, seg: 10 });   // the head
  sphere('bsMarble', 0.06, { M, p: [0, 2.92, 0.11], ky: 1.1, kz: 0.8, c: '#e2ddd3', seg: 6 });   // the beard of most of them
  return end(B.n);
}

const DOGANELLA = [579.9, -310.5, 0.243, -0.97];   // the foot of the wall of w49772133, facing out
TREE_CLEAR.push([DOGANELLA[0] + DOGANELLA[2] * 1.2, DOGANELLA[1] + DOGANELLA[3] * 1.2, 2.2]);
function buildDoganella() {
  mats();
  const [x, z, nx, nz] = DOGANELLA, y = groundY(x + nx, z + nz), M = frame(x, y, z, nx, nz), m = '#d6d2c8';
  begin(y);
  [[1.6, 2.0], [1.35, 1.65], [1.1, 1.3], [0.85, 0.95]].forEach(([hw, d], i) => bx('flat', M, -hw, hw, i * 0.2, i * 0.2 + 0.2, 0.05, d, { c: i % 2 ? '#c8c3b8' : m }));   // the four tiers
  bx('bsMarble', M, -0.7, 0.7, 0.8, 1.3, 0.08, 0.85, { c: '#e2ded5' }); bx('bsMarble', M, -0.75, 0.75, 1.3, 1.38, 0.05, 0.9, { c: '#ece8df' });   // the basin and its lip
  bx('bsWater', M, -0.62, 0.62, 1.31, 1.33, 0.14, 0.8, { c: '#ffffff', noao: true });
  panel('bsDogBack', 2.5, 1.6, { M, p: [0, 1.3, 0.06] });
  bx('flat', M, -0.6, 0.6, 3.1, 3.7, 0.02, 0.07, { c: '#efece4', noao: true });   // the plaque over it
  return end('Fontana della Doganella');
}

export const BUST_LANDMARKS = BUSTS.map(B => ({ name: 'Busto di ' + B.n, x: B.x, z: B.z, radius: 2, build: () => buildBust(B), walls: ringSegs([[B.x - 0.9, B.z - 0.9], [B.x + 0.9, B.z - 0.9], [B.x + 0.9, B.z + 0.9], [B.x - 0.9, B.z + 0.9]]) }));   // the steps stop cars and walkers
BUST_LANDMARKS.push({ name: 'Fontana della Doganella', x: DOGANELLA[0], z: DOGANELLA[1], radius: 3, build: buildDoganella });

const GLAUCO = [-1189, -1548];
TREE_CLEAR.push([GLAUCO[0], GLAUCO[1], 5]);
function buildGlauco() {
  mats();
  const [x, z] = GLAUCO, y = groundY(x, z), M = frame(x, y, z, 0, 1), W = '#ece8df';
  begin(y);
  for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, r = 3.6; bx('flat', mul(M, mul(tr(Math.cos(a) * r, 0, Math.sin(a) * r), rotY(-a - Math.PI / 2))), -0.6, 0.6, -0.1, 0.45, -0.22, 0.22, { c: i % 2 ? '#bdb6a6' : '#c7c0b0' }); }   // the rim
  cyl('bsWater', 3.45, 3.45, 0.3, 20, { M, p: [0, 0.0, 0], c: '#ffffff', noao: true });   // the water
  for (const [rx, rz, r, k] of [[0, 0, 1.3, 0.55], [0.7, 0.4, 0.8, 0.6], [-0.6, 0.5, 0.75, 0.55], [0.3, -0.7, 0.8, 0.5], [-0.5, -0.5, 0.7, 0.6]]) sphere('flat', r, { M, p: [rx, 0.2, rz], ky: k, c: '#8f877a', seg: 7 });   // the rock mound
  for (const [rx, rz] of [[1.2, -0.2], [-1.1, 0.1], [0.2, 1.1], [-0.2, -1.1]]) sphere('flat', 0.35, { M, p: [rx, 0.55, rz], ky: 0.8, c: '#4f6d3a', seg: 6 });   // the plants on it
  sphere('bsMarble', 0.45, { M, p: [0.25, 1.05, 0.05], ky: 0.38, kz: 1.4, c: W, seg: 8 });   // the dolphin under him
  cyl('bsMarble', 0.12, 0.02, 0.5, 6, { M, p: [0.25, 1.0, -0.7], rx: -1.1, c: W });   // its tail curling up
  statue('bsMarble', mul(M, tr(-0.05, 1.05, 0.05)), 1.9, { c: W });   // Glaucus
  return end('Fontana del Glauco');
}
BUST_LANDMARKS.push({ name: 'Fontana del Glauco (Villa Trabia)', x: GLAUCO[0], z: GLAUCO[1], radius: 5, build: buildGlauco, walls: ringSegs([...Array(16)].map((_, i) => [GLAUCO[0] + Math.cos(i * Math.PI / 8) * 3.8, GLAUCO[1] + Math.sin(i * Math.PI / 8) * 3.8])) });
