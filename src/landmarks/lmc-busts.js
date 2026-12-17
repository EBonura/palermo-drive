// Small monuments. The Fontana della Doganella (Antonello Gagini's wall fountain by the old customs house, Via Cala corner; photos: Metro Italia, ZonzoFox):
// a marble basin up four stepped tiers against the wall, a carved back slab with a scrolled top and a plaque over it.
// The Fontana del Glauco in the Villa Trabia gardens (photos: Bing Images, "Palermo - Villa Trabia - Fontana del Glauco"): a round pond with a low stone rim,
// a mound of rough rocks with plants in the middle and the white marble Glaucus on it, a muscular sea god twisting over a dolphin.
// Marble busts on tall stone pedestals: the eight heroes of the Risorgimento along the paths of the Villa Garibaldi in Piazza Marina (Tüköry, Corrao,
// Mazzini, Pilo, Balcescu, La Massa, Albanese, Garibaldi; OSM nodes 11602394xxx) and Benedetto Cairoli in the Giardino Inglese.
// Photos (Bing Images, Alamy previews of the Villa Garibaldi): a white bust on a square shaft of pale grey stone with a moulded cap and an inscription
// panel, standing on three steps. Not portraits: one head and shoulders for all, hair and beard shapes vary. They face the middle of
// their garden (the photos show them turned to the paths, the exact bearing is not known).
import { TREE_CLEAR } from '../props/tree-clear.js';
import * as THREE from 'three';
import { bx, box, sphere, cyl, panel, extrude, frame, groundY, initShared, defMat, begin, end, ringSegs, statue, mul, tr, rotY, lathe } from './lmc-kit.js';

const BUSTS = [
  ['Aloysio Tüköry', 690, -238], ['Giovanni Corrao', 642, -251], ['Giuseppe Mazzini', 641, -228], ['Rosolino Pilo', 654, -250],
  ['Nicola Balcescu', 666, -256], ['Giuseppe La Massa', 709, -236], ['Enrico Albanese', 695, -243], ['Giuseppe Garibaldi', 668, -248],
].map(([n, x, z]) => ({ n, x, z, to: [675, -205] }));
BUSTS.push({ n: 'Benedetto Cairoli', x: -852, z: -1783, to: [-880, -1770] });
BUSTS.push({ n: 'Giuseppe Pitrè', x: -675, z: -784, to: [-675, -760] });   // Piazza Sant'Oliva garden (OSM n4111865011; photo: "Giardino Pitrè, Piazza Sant'Oliva": a white bust on a tall pale shaft among hedges). Facing not verified
BUSTS.push({ n: 'Pietro Novelli', x: -6073, z: 3667, to: [-6100, 3640], col: true, lift: 1.4 });   // Monreale, by the Duomo (OSM n11549840827; photo: Getty "Pietro Novelli" bust, the painter bearded and long-haired on a tall pale column, the Duomo's towers behind)
BUSTS.push({ n: "Benedetto D'Acquisto", x: -6062, z: 3693, to: [-6021, 3713], shaven: true });   // Monreale (OSM n11549840819; photo: westend61 "bust of archbishop Benedetto D'Acquisto": white bust on a pale pedestal among hedges); which way both face is a guess
for (const b of BUSTS) TREE_CLEAR.push([b.x, b.z, 1.6]);   // no generic tree or bollard on the pedestal

// The existing 64 by 96 sheet holds the plaque and two neutral carving
// samples. Keep a gutter between regions through the first mip levels.
const PLAQUE = { uv: 'keep', uvo: [2 / 64, 31 / 96], uvk: [60 / 64, 63 / 96] };
const STONE = { uv: 'keep', uvo: [2 / 64, 2 / 96], uvk: [28 / 64, 22 / 96] };
const CARVED = { uv: 'keep', uvo: [34 / 64, 2 / 96], uvk: [28 / 64, 22 / 96] };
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
  // the Semaforo's portal: a white field with orange eight-point stars in an orange frame, a big star over the door
  defMat('bsSemPortal', 128, 160, [1, 1], (g, w, h) => {
    g.fillStyle = '#c9773f'; g.fillRect(0, 0, w, h); g.fillStyle = '#ece6da'; g.fillRect(12, 26, w - 24, h - 38);
    g.fillStyle = '#e8e2d4'; g.fillRect(12, 4, w - 24, 18); g.fillStyle = '#8a8478'; for (let y = 8; y < 20; y += 4) g.fillRect(20, y, w - 40, 1.5);   // the inscription
    const star = (cx, cy, r) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fill(); };
    g.fillStyle = '#c9773f'; star(64, 44, 11); for (let i = 0; i < 6; i++) { star(24, 44 + i * 19, 6); star(104, 44 + i * 19, 6); } for (const x of [40, 88]) star(x, 44, 6);
    g.fillStyle = '#c9773f'; g.beginPath(); g.moveTo(38, h - 12); g.lineTo(38, 82); g.arc(64, 82, 26, Math.PI, 0); g.lineTo(90, h - 12); g.fill();
    g.fillStyle = '#9a958a'; g.beginPath(); g.moveTo(45, h - 12); g.lineTo(45, 84); g.arc(64, 84, 19, Math.PI, 0); g.lineTo(83, h - 12); g.fill();   // the door
    g.fillStyle = '#6e6a62'; for (let x = 48; x < 82; x += 5) g.fillRect(x, 84, 1.5, h - 96);
  });
  // an arched window with faded shutters in a pale frame
  defMat('bsSemWin', 64, 96, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#d8cdb4'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 32); g.arc(32, 32, 32, Math.PI, 0); g.lineTo(w, h); g.fill();
    g.fillStyle = '#b9a77a'; g.beginPath(); g.moveTo(7, h - 4); g.lineTo(7, 34); g.arc(32, 34, 25, Math.PI, 0); g.lineTo(57, h - 4); g.fill();
    g.fillStyle = '#8c7a52'; for (let y = 14; y < h - 6; y += 5) g.fillRect(8, y, 48, 1.5);
  }, { alphaTest: 0.5 });
  defMat('bsWater', 0, 0, [1, 1], null, { roughness: 0.15, metalness: 0.1, color: '#5f7f86' });
  // the inscription panel: a sunk slab with lines of carved letters (not readable)
  defMat('bsPlate', 64, 96, [1, 1], (g, w, h) => {
    const fill = (x, y, a, b, col) => { g.fillStyle = col; g.fillRect(x, y, a, b); };
    fill(0, 0, w, h, '#e8e5dc');
    fill(3, 3, 58, 61, '#887e6e');
    fill(5, 5, 55, 58, '#b8afa0');
    fill(7, 7, 51, 54, '#e8dfd2');
    fill(7, 7, 50, 53, '#cfcac0');
    for (const x of [10, 52]) for (const y of [10, 56]) {
      fill(x, y, 2, 3, '#846c4a'); fill(x, y, 2, 1, '#f2d18d');
    }
    // Staggered cuts rather than invented names or dates.
    for (let j = 0; j < 6; j++) {
      const y = 16 + j * 7, n = [7, 9, 5, 8, 6, 4][j];
      for (let i = 0; i < n; i++) {
        const x = 32 - n * 2 + 4 * i;
        fill(x, y + 1, 3, 3, '#f4edde'); fill(x, y, 2 + i % 2, 3, '#706a5e');
      }
    }
    fill(0, 68, w, 28, '#f9f8f4');
    for (let i = 0; i < 72; i++) fill(i * 17 % 63, 69 + i * 23 % 26, 1 + i % 3, 1, '#675b481d');
    fill(0, 69, 32, 4, '#6e564d37'); fill(0, 73, 32, 1, '#fffefa');
    fill(0, 92, 32, 2, '#6d5e4c2e');
    for (let i = 0; i < 6; i++) fill(3 + 5 * i, 73, 1, 3 + i * 7 % 15, '#735b481a');
  });
}

function buildBust(B) {
  mats();
  const y = groundY(B.x, B.z), dx = B.to[0] - B.x, dz = B.to[1] - B.z, l = Math.hypot(dx, dz) || 1, M = frame(B.x, y, B.z, dx / l, dz / l);
  begin(y);
  const st = '#bdb8ac', L = B.lift || 0;   // lift: a taller shaft (Novelli's column)
  // Same steps, column and collision outline. The stone, carving and
  // plaque now merge together. Reference for the taller Monreale column:
  // https://anniehoa.com/Sicily/monreale-Cefalu/monreale-church.htm
  const slab = (r, a, b, c) => bx('bsPlate', M, -r, r, a, b, -r, r, { ...STONE, c });
  slab(.95, -.3, .12, '#a9a498');
  slab(.75, .12, .3, st);
  slab(.6, .3, .48, st);
  slab(.48, .48, .7, '#c9c4b8');
  if (B.col) cyl('bsPlate', .27, .3, 1.35 + L, 10, { ...STONE, M, p: [0, .7, 0], c: st, open: true });
  else slab(.36, .7, 2.05 + L, st);
  panel('bsPlate', .46, .7, { ...PLAQUE, M, p: [0, 1.05, B.col ? .315 : .375] });
  slab(.45, 2.05 + L, 2.2 + L, '#cdc8bc');
  slab(.4, 2.2 + L, 2.3 + L, '#d6d1c6');
  const W = '#ece8df', shade = '#d8d3c6';
  const carving = (y, z, c = W) => ({ ...CARVED, M, p: [0, y + L, z], c });
  cyl('bsPlate', .16, .2, .14, 6, { ...carving(2.3, 0), open: true });
  sphere('bsPlate', .302, { ...carving(2.61, 0, shade), ky: .64, kz: .55, seg: 6 });
  cyl('bsPlate', .075, .09, .18, 5, { ...carving(2.74, .01), open: true });
  sphere('bsPlate', .121, { ...carving(3, .02), ky: 1.21, kz: 1.05, seg: 6 });
  sphere('bsPlate', .134, { ...carving(3.05, B.col ? -.042 : -.02, '#bcb8ad'), ky: .84, seg: 5 });
  if (!B.shaven) cyl('bsPlate', .086, .044, .103, 4, carving(2.834, .085, '#c7c3b7'));
  box('bsPlate', .036, .062, .049, { ...carving(2.965, .148), rx: -.35 });
  return end(B.n);
}

const DOGANELLA = [579.9, -310.5, 0.243, -0.97];   // the foot of the wall of w49772133, facing out
TREE_CLEAR.push([DOGANELLA[0] + DOGANELLA[2] * 1.2, DOGANELLA[1] + DOGANELLA[3] * 1.2, 2.2]);
function buildDoganella() {
  mats();
  const [x, z, nx, nz] = DOGANELLA, y = groundY(x + nx, z + nz), M = frame(x, y, z, nx, nz), m = '#d6d2c8';
  begin(y);
  [[1.6, 2.0], [1.35, 1.65], [1.1, 1.3], [0.85, 0.95]].forEach(([hw, d], i) => bx('flat', M, -hw, hw, i * 0.2, i * 0.2 + 0.2, 0.05, d, { c: i % 2 ? '#c8c3b8' : m }));   // the four tiers
  bx('bsMarble', M, -0.7, 0.7, 0.8, 1.3, 0.08, 0.85, { c: '#e2ded5' }); bx('bsMarble', M, -.79, .79, 1.3, 1.41, .05, 1.01, { c: '#ece8df' });   // the basin and its lip
  bx('bsWater', M, -0.62, 0.62, 1.41, 1.426, .14, .85, { c: '#ffffff', noao: true });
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
  for (const [rx, rz, r, k] of [[0, 0, 1.3, 0.55], [1.12,-.37,.66,.83], [-.84,-.24,.81,.87], [0.7, 0.4, 0.8, 0.6], [-0.6, 0.5, 0.75, 0.55], [0.3, -0.7, 0.8, 0.5], [-0.5, -0.5, 0.7, 0.6]]) sphere('flat', r, { M, p: [rx, 0.2, rz], ky: k, c: '#8f877a', seg: 7 });   // the rock mound
  for (const [rx, rz] of [[1.2, -0.2], [-1.1, 0.1], [0.2, 1.1], [-0.2, -1.1]]) sphere('flat', 0.35, { M, p: [rx, 0.55, rz], ky: .53, c: '#627533', seg: 6 });   // the plants on it
  sphere('bsMarble', 0.45, { M, p: [0.25, 1.05, 0.05], ky: 0.38, kz: 1.4, c: W, seg: 8 });   // the dolphin under him
  cyl('bsMarble', 0.12, 0.02, 0.5, 6, { M, p: [0.25, 1.0, -0.7], rx: -1.1, c: W });   // its tail curling up
  statue('bsMarble', mul(M, tr(-0.05, 1.05, 0.05)), 1.9, { c: W });   // Glaucus
  return end('Fontana del Glauco');
}
BUST_LANDMARKS.push({ name: 'Fontana del Glauco (Villa Trabia)', x: GLAUCO[0], z: GLAUCO[1], radius: 5, build: buildGlauco, walls: ringSegs([...Array(16)].map((_, i) => [GLAUCO[0] + Math.cos(i * Math.PI / 8) * 3.8, GLAUCO[1] + Math.sin(i * Math.PI / 8) * 3.8])) });

// Padre Pio in Piazza Magione (OSM n12248207482; photo: Flickriver "Palermo, Piazza Magione, Padre Pio"): a painted statue of the friar, brown habit and grey beard, on a block of
// rough stone under a little timber shelter (four square posts, a gabled roof of old tiles), a tall climber-covered hedge behind it and round bushes either side, on the grass of the piazza.
// The statue is one generic friar, not a portrait; which way it faces is not verified (here: away from the hedge, to the open piazza).
const PIO = [{ x: 682, z: 121, f: [0, 1], n: 'Piazza Magione' }];
// Padre Pio in the villetta of Viale Duca d'Aosta (OSM n12248175616, tagged a bust): the old statue burned and a new one was put up (photos: "Villetta di viale d'Aosta, collocata la nuova
// statua di padre Pio", "Incendio distrugge la statua di Padre Pio nella villetta"): a brown friar with both arms held open, on a tall plinth of stone, among trees. Facing not verified.
PIO.push({ x: -1577, z: -2553, f: [0, 1], n: "Viale d'Aosta", plinth: true });
for (const p of PIO) TREE_CLEAR.push([p.x, p.z, 3.2]);
function friar(M, open) {
  const HAB = '#6a4a33', SKIN = '#d4a986';
  cyl('flat', 0.2, 0.3, 1.12, 10, { M, p: [0, 0, 0], c: HAB });   // the habit
  cyl('flat', 0.19, 0.2, 0.05, 10, { M, p: [0, 0.62, 0], c: '#e6dccb' });   // the white cord
  sphere('flat', 0.23, { M, p: [0, 1.18, 0], ky: 0.55, c: HAB, seg: 8 });   // shoulders and the short cape
  cyl('flat', 0.13, 0.17, 0.16, 8, { M, p: [0, 1.22, -0.05], c: '#5d402c' });   // the hood down at the back
  sphere('flat', 0.11, { M, p: [0, 1.42, 0.01], ky: 1.12, c: SKIN, seg: 8 });   // the head
  sphere('flat', 0.085, { M, p: [0, 1.35, 0.06], ky: 1.1, c: '#a29b92', seg: 7 });   // the beard
  if (open) {   // both arms held open, out and forward
    for (const s of [-1, 1]) { cyl('flat', 0.05, 0.065, 0.46, 6, { M: mul(M, tr(s * 0.2, 1.2, 0.02)), p: [0, 0, 0], rx: 0.5, rz: -s * 1.2, c: HAB }); sphere('flat', 0.045, { M, p: [s * 0.6, 1.36, 0.22], c: SKIN, seg: 6 }); }
    return;
  }
  cyl('flat', 0.05, 0.06, 0.4, 6, { M: mul(M, tr(0.2, 1.05, 0.08)), p: [0, 0, 0], rx: -0.9, rz: -0.3, c: HAB });   // the right arm raised in blessing
  sphere('flat', 0.045, { M, p: [0.27, 1.32, 0.33], c: SKIN, seg: 6 });
  cyl('flat', 0.05, 0.06, 0.38, 6, { M: mul(M, tr(-0.2, 1.05, 0.04)), p: [0, 0, 0], rx: -0.5, rz: 2.7, c: HAB });   // the left arm at the side
}
function buildPio(P) {
  mats();
  const y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]), WOOD = '#6e5640', TILE = '#8d4f36';
  begin(y);
  if (P.plinth) {
    bx('flat', M, -0.6, 0.6, -0.3, 0.25, -0.6, 0.6, { c: '#b5ae9f' }); bx('flat', M, -0.42, 0.42, 0.25, 1.45, -0.42, 0.42, { c: '#c9c2b3' }); bx('flat', M, -0.5, 0.5, 1.45, 1.58, -0.5, 0.5, { c: '#d3ccbd' });
    panel('bsPlate', 0.4, 0.5, { ...PLAQUE, M, p: [0, 0.65, 0.425] });
    friar(mul(M, tr(0, 1.58, 0)), true);
    return end('Padre Pio');
  }
  bx('flat', M, -0.75, 0.75, -0.2, 0.32, -0.6, 0.6, { c: '#b8ab8f' }); bx('flat', M, -0.5, 0.5, 0.32, 0.62, -0.38, 0.38, { c: '#c4b89c' });   // the rough stone base
  friar(mul(M, tr(0, 0.62, 0)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx('flat', M, sx * 0.72 - 0.06, sx * 0.72 + 0.06, 0, 2.45, sz * 0.58 - 0.06, sz * 0.58 + 0.06, { c: WOOD });   // the posts
  for (const sz of [-1, 1]) bx('flat', M, -0.85, 0.85, 2.38, 2.5, sz * 0.58 - 0.05, sz * 0.58 + 0.05, { c: WOOD });   // the beams
  for (const sx of [-1, 1]) bx('flat', mul(M, mul(tr(sx * 0.5, 2.72, 0), rotY(0))), -0.06, 0.06, -0.06, 0.06, -0.85, 0.85, { c: WOOD });
  for (const sx of [-1, 1]) { const R = mul(M, tr(sx * 0.48, 2.73, 0)); box('flat', 1.12, 0.07, 1.6, { M: R, p: [0, 0, 0], rz: sx * -0.6, c: TILE }); }   // the two roof slopes
  box('flat', 0.12, 0.1, 1.66, { M, p: [0, 3.02, 0], c: '#7a4430' });   // the ridge
  for (const [x, z, r, k] of [[0, -1.3, 1.5, 1.2], [-1.2, -1.0, 1.1, 1.3], [1.2, -1.0, 1.1, 1.3]]) sphere('flat', r, { M, p: [x, r * k * 0.8, z], ky: k, c: '#3e5a2e', seg: 8 });   // the hedge behind
  for (const sx of [-1, 1]) sphere('flat', 0.6, { M, p: [sx * 1.35, 0.42, 0.15], ky: 0.75, c: '#4b6a34', seg: 7 });   // the bushes either side
  return end('Padre Pio');
}
for (const P of PIO) BUST_LANDMARKS.push({ name: 'Padre Pio (' + P.n + ')', x: P.x, z: P.z, radius: 3, build: () => buildPio(P), walls: ringSegs([[P.x - 0.85, P.z - 0.7], [P.x + 0.85, P.z - 0.7], [P.x + 0.85, P.z + 0.7], [P.x - 0.85, P.z + 0.7]]) });

// Giovanni Meli (OSM n5395192234; photo: Flickr "Monumento a Giovanni Meli"): the poet standing in bronze, dark and green-grey, in a long cloak, on a tall pedestal of pale stone
// (a moulded foot, the die, a projecting cap) in the hedged garden island (the hedges are already in the city). Facing not verified.
const MELI = { x: -1263, z: -806, f: [0, 1] };
TREE_CLEAR.push([MELI.x, MELI.z, 2.2]);
function buildMeli() {
  mats();
  const P = MELI, y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]), ST = '#cfc9bb', BR = '#4c5550';
  begin(y);
  bx('flat', M, -.73,.73,-.3,.35,-.73,.73,{c:'#a79e8d'}); bx('flat', M, -0.66, 0.66, 0.35, 0.55, -0.66, 0.66, { c: ST });   // the foot
  bx('flat', M, -0.55, 0.55, 0.55, 2.0, -0.55, 0.55, { c: '#d8d2c4' });   // the die
  bx('flat', M, -0.7, 0.7, 2.0, 2.18, -0.7, 0.7, { c: ST }); bx('flat', M, -0.45, 0.45, 2.18, 2.3, -0.4, 0.4, { c: '#9a9c94' });   // the cap and the bronze plinth
  statue('bsMarble', mul(M, tr(0, 2.3, 0)), 2.0, { c: BR });   // the poet
  cyl('flat', 0.2, 0.42, 1.3, 8, { M, p: [0, 2.3, -0.06], c: '#434c47', open: true });   // the long cloak hanging behind
  return end('Giovanni Meli');
}
BUST_LANDMARKS.push({ name: 'Monumento a Giovanni Meli', x: MELI.x, z: MELI.z, radius: 3, build: buildMeli, walls: ringSegs([[MELI.x - 0.85, MELI.z - 0.85], [MELI.x + 0.85, MELI.z - 0.85], [MELI.x + 0.85, MELI.z + 0.85], [MELI.x - 0.85, MELI.z + 0.85]]) });

// The memorial of the Strage della Circonvallazione (16 June 1982; OSM n11551801094) on Viale Regione Siciliana: a white marble stele with a rounded top on a stepped base faced
// with blue and white tiles, a plaque on the front, against the low wall of the verge under a tall oleander hedge (photos: PalermoToday, "Strage della Circonvallazione", 2015-2023).
// Its size is read from the photos (people beside it); which way it faces is taken from the road beside it.
const CIRC = { x: -5729, z: -6621, f: [0.894, -0.447] };   // facing the service road
TREE_CLEAR.push([CIRC.x, CIRC.z, 2]);
function buildCirc() {
  mats();
  defMat('bsTile', 64, 32, [0.5, 0.25], (g, w, h) => { for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { g.fillStyle = ((x + y) / 16) % 2 ? '#f2f4f6' : '#2f64b8'; g.fillRect(x, y, 16, 16); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + 6, y + 6, 4, 4); } });
  const P = CIRC, y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]), W = '#eeebe4';
  begin(y);
  bx('flat', M, -0.85, 0.85, -0.3, 0.12, -0.45, 0.45, { c: '#cfcbc2' });   // the foot
  bx('bsTile', M, -0.7, 0.7, 0.12, 0.6, -0.32, 0.32, {});   // the tiled block
  bx('flat', M, -0.74, 0.74, 0.6, 0.66, -0.36, 0.36, { c: W });
  box('bsPlate', 0.9, 0.38, 0.02, { ...PLAQUE, M, p: [0, 0.17, 0.33] });   // the plaque on the front
  bx('bsMarble', M, -0.3, 0.3, 0.66, 1.45, -0.08, 0.08, { c: W });   // the stele
  cyl('bsMarble', 0.3, 0.3, 0.16, 12, { M, p: [0, 1.45, -0.08], rx: Math.PI / 2, c: W });   // its rounded top (the lower half sits in the stele)
  for (const s of [-1, 1]) { cyl('flat', 0.16, 0.12, 0.5, 8, { M, p: [s * 1.05, -0.2, 0.1], c: '#a85a3a' });   /* bare ground draws 0.2 m below groundY */ sphere('flat', 0.22, { M, p: [s * 1.05, 0.4, 0.1], ky: 0.8, c: '#4f7a38', seg: 6 }); }   // potted plants
  return end('Strage della Circonvallazione');
}
BUST_LANDMARKS.push({ name: 'Strage della Circonvallazione', x: CIRC.x, z: CIRC.z, radius: 2.5, build: buildCirc, walls: ringSegs([[CIRC.x - 0.85, CIRC.z - 0.45], [CIRC.x + 0.85, CIRC.z - 0.45], [CIRC.x + 0.85, CIRC.z + 0.45], [CIRC.x - 0.85, CIRC.z + 0.45]]) });

// Nike (OSM n11291210187), by the Palazzo di Giustizia: two great wings of green bronze standing on the paving, the left one tall and broad, the right one narrower and set
// behind it, their faces worked like feathers (photo: palermoepalermitani.it "Nike, le grandi ali nella piazza ..."). About 3 m high by the people in the photo; facing not verified.
const NIKE = { x: -802, z: -259, f: [0, 1] };
TREE_CLEAR.push([NIKE.x, NIKE.z, 2.5]);
function buildNike() {
  mats();
  defMat('bsFeather', 128, 256, [1, 1], (g, w, h) => {
    g.fillStyle = '#4f8f7c'; g.fillRect(0, 0, w, h);
    for (let y = -20; y < h + 20; y += 14) for (let x = (y / 14) % 2 ? -10 : 0; x < w + 20; x += 20) { g.fillStyle = (x + y) % 3 ? '#3b7363' : '#6aa892'; g.beginPath(); g.ellipse(x, y, 10, 16, 0.4, 0, Math.PI); g.fill(); }
    g.fillStyle = 'rgba(30,50,44,0.25)'; for (let i = 0; i < 30; i++) g.fillRect((i * 37) % w, 0, 2, h);
  });
  const P = NIKE, y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]);
  begin(y);
  const wing = (x0, w, h, lean, dz, ry) => {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w * 0.35, 0); s.bezierCurveTo(w * 0.7, h * 0.3, w * 1.05, h * 0.6, w * 0.9, h); s.bezierCurveTo(w * 0.55, h * 0.97, w * 0.1, h * 0.85, -w * 0.05, h * 0.55); s.lineTo(0, 0);
    extrude('bsFeather', s, 0.12, { M: mul(M, mul(tr(x0, 0, dz), rotY(ry))), rz: lean, uv: 'keep', uvk: [1 / w, 1 / h], noao: true });
  };
  wing(-0.9, 1.4, 3.1, 0.05, 0, 0.15);   // the big wing
  wing(0.15, 0.8, 2.6, -0.08, -0.3, -0.25);   // the smaller one behind
  bx('flat', M, -1.0, 1.0, -0.05, 0.03, -0.6, 0.4, { c: '#9a958a' });   // its slab
  return end('Nike');
}
BUST_LANDMARKS.push({ name: 'Nike', x: NIKE.x, z: NIKE.z, radius: 3, build: buildNike, walls: ringSegs([[NIKE.x - 1, NIKE.z - 0.6], [NIKE.x + 1, NIKE.z - 0.6], [NIKE.x + 1, NIKE.z + 0.4], [NIKE.x - 1, NIKE.z + 0.4]]) });

// The lighthouse of Capo Gallo (OSM n683310366): the round white tower rising from the seaward end of the keeper's house (the map's r3785554 has the tower's footprint as a hole,
// w285429668 is its stump), a railed gallery, the lantern's glass and a grey dome; the house itself is white through assets/facades/specs.js. Photos: Bing Images "Faro di Capo Gallo"
// (palermoviva.it, PalermoToday): weathered white render, the lantern about 3 m above the roof. Heights are read from the photos, not surveyed.
const FARO = { x: -3907.0, z: -11914.3, r: 1.15, g: 35.4 };   // g: the house's ground in the tile (the terrain under it is lower)
function buildFaro() {
  mats();
  const y = Math.max(groundY(FARO.x, FARO.z), FARO.g), M = frame(FARO.x, y, FARO.z, 0, -1), W = '#eeece6', H = 8.8;
  begin(y);
  cyl('flat', FARO.r, FARO.r + 0.08, H, 14, { M, p: [0, -0.5, 0], c: W });   // the tower
  cyl('flat', FARO.r + 0.35, FARO.r + 0.35, 0.18, 14, { M, p: [0, H - 0.5, 0], c: '#d8d5cc' });   // the gallery floor
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; cyl('flat', 0.025, 0.025, 0.9, 4, { M, p: [Math.cos(a) * (FARO.r + 0.3), H - 0.32, Math.sin(a) * (FARO.r + 0.3)], c: '#3a3d40' }); }
  cyl('flat', FARO.r + 0.32, FARO.r + 0.32, 0.05, 14, { M, p: [0, H + 0.55, 0], c: '#3a3d40', open: true });   // the rail
  cyl('flat', 0.72, 0.72, 0.35, 12, { M, p: [0, H - 0.32, 0], c: W });   // the lantern's base
  cyl('flat', 0.68, 0.68, 1.15, 12, { M, p: [0, H + 0.03, 0], c: '#6f8794' });   // the glass
  sphere('flat', 0.74, { M, p: [0, H + 1.18, 0], ky: 0.6, c: '#5b6166', seg: 10 });   // the dome
  cyl('flat', 0.04, 0.06, 0.5, 5, { M, p: [0, H + 1.55, 0], c: '#3a3d40' });   // the vent and rod
  for (const yy of [2.2, 5.0]) bx('flat', mul(M, rotY(0.4)), -0.28, 0.28, -0.5 + yy, 0.3 + yy, FARO.r - 0.02, FARO.r + 0.04, { c: '#3b3f44' });   // two small windows
  return end('Faro di Capo Gallo');
}
BUST_LANDMARKS.push({ name: 'Faro di Capo Gallo', x: FARO.x, z: FARO.z, radius: 4, skipIds: ['w285429668'], build: buildFaro, walls: ringSegs([...Array(10)].map((_, i) => [FARO.x + Math.cos(i * Math.PI / 5) * (FARO.r + 0.1), FARO.z + Math.sin(i * Math.PI / 5) * (FARO.r + 0.1)])) });

// The Fontana del Pescatore (OSM w240817280): a broad grey stone basin of eight sides, dry and weedy, a mass of dark rock in the middle with white marble figures on it (the
// fisherman on top, a figure lower down), among pines (photo: lasiciliainrete.it "Fontana del Pescatore"). Size read from the photo: about 9 m across, the rim 0.9 m high.
const PESC = [-4951, 2656], R_PESC = (4.4 + .43) / Math.cos(Math.PI / 8); // outer corners of the octagonal coping
TREE_CLEAR.push([PESC[0], PESC[1], 6]);
function buildPescatore() {
  mats();
  const [x, z] = PESC, gs = [...Array(8)].map((_, i) => groundY(x + Math.cos(i * Math.PI / 4) * 4.8, z + Math.sin(i * Math.PI / 4) * 4.8)), y = (Math.min(...gs) + Math.max(...gs)) / 2, M = frame(x, y, z, 0, 1), W = '#e6e2d8', R = 4.4;   // on a sloping island: level at the middle height, the foot carried down
  begin(y);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, side = 2 * R * Math.tan(Math.PI / 8); bx('flat', mul(M, mul(tr(Math.cos(a) * R, 0, Math.sin(a) * R), rotY(-a - Math.PI / 2))), -side / 2 - 0.05, side / 2 + 0.05, -2.5, 0.9, -0.3, 0.3, { c: i % 2 ? '#9d9c95' : '#a8a79f' }); }   // the rim
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, side = 2 * (R + 0.45) * Math.tan(Math.PI / 8); bx('flat', mul(M, mul(tr(Math.cos(a) * (R + 0.45), 0, Math.sin(a) * (R + 0.45)), rotY(-a - Math.PI / 2))), -side / 2, side / 2, -2.6, 0.2, -0.4, 0.4, { c: '#8f8e88' }); }   // the step round it
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4, d=(R+.43)*Math.tan(Math.PI/8);
    const rim=mul(M,mul(tr(Math.cos(a)*R,0,Math.sin(a)*R),rotY(-a-Math.PI/2)));
    bx('flat',rim,-d,d,.9,1.04,-.43,.43,{c:'#ccc3ae'});
  }
  cyl('flat', R - 0.2, R - 0.2, 0.32, 8, { M, p: [0, -0.1, 0], c: '#6f6b60' });   // the dry floor
  for (const [rx, rz, r, k] of [[0, 0, 1.6, 0.7], [0.9, 0.5, 1.0, 0.8], [-0.8, 0.4, 1.0, 0.7], [0.3, -0.9, 1.1, 0.6], [-0.5, -0.6, 0.9, 0.8]]) sphere('flat', r, { M, p: [rx, 0.3, rz], ky: k, c: '#4f4c47', seg: 7 });   // the rock mass
  for (const [rx, ry, rz, r, k] of [[0.1, 1.2, 0, 1.0, 0.9], [-0.3, 1.9, 0.1, 0.6, 1.0], [-1.2, 0.9, 0.5, 0.7, 0.8]]) sphere('flat', r, { M, p: [rx, ry, rz], ky: k, c: '#55524c', seg: 7 });   // the rocks piled up
  statue('bsMarble', mul(M, tr(-0.2, 2.3, 0.1)), 1.7, { c: W });   // the fisherman on top
  statue('bsMarble', mul(M, mul(tr(-1.5, 1.35, 0.6), rotY(0.8))), 1.2, { c: W });   // the figure lower down
  for (const [rx, rz] of [[2.2, -1.4], [-2.4, 1.2], [1.6, 2.2], [-1.8, -2.0]]) sphere('flat', 0.35, { M, p: [rx, 0.25, rz], ky: 0.8, c: '#6a7a44', seg: 6 });   // weeds in the basin
  return end('Fontana del Pescatore');
}
BUST_LANDMARKS.push({ name: 'Fontana del Pescatore', x: PESC[0], z: PESC[1], radius: 6, build: buildPescatore, walls: ringSegs([...Array(8)].map((_, i) => [PESC[0] + Math.cos((i + .5) * Math.PI / 4) * (R_PESC), PESC[1] + Math.sin((i + .5) * Math.PI / 4) * R_PESC])) });

// Obelisco di Gibilrossa (Basile, 1882): Garibaldi's camp before Palermo. Stepped stone base, a block with the plaque, a tall
// four-sided shaft to a rod; the paths and curved wall round it are already in the tiles. High on the hill, facing the city.
const GIB = [6090, 6476], GIBF = [-0.685, -0.729];
TREE_CLEAR.push([GIB[0], GIB[1], 12]);
function buildGibilrossa() {
  mats();
  const [x, z] = GIB, gs = [...Array(12)].map((_, i) => groundY(x + Math.cos(i * Math.PI / 6) * 6, z + Math.sin(i * Math.PI / 6) * 6)).concat([groundY(x, z)]);
  const y = (Math.min(...gs) + Math.max(...gs)) / 2, drop = y - Math.min(...gs) + 0.5, M = frame(x, y, z, GIBF[0], GIBF[1]);
  begin(y);
  const S = ['#b8ab8c', '#ad9f80'];
  for (let k = 0; k < 6; k++) { const h = 5.6 - k * 0.45; bx('flat', M, -h, h, k ? 0.3 + k * 0.5 : -drop, 0.8 + k * 0.5, -h, h, { c: S[k % 2] }); }   // the stepped base, the lowest step carried down the slope
  bx('flat', M, -3.1, 3.1, 3.3, 5.7, -3.1, 3.1, { c: '#b3a585' });   // the block
  bx('flat', M, -3.51,3.51,5.55,5.8,-3.51,3.51,{c:'#e3d8bc'});   // its cornice
  panel('bsPlate', 1.6, 1.9, { ...PLAQUE, M, p: [0, 3.55, 3.12] });   // the plaque toward the city
  cyl('flat', 0.14, 2.45 * Math.SQRT2, 13.8, 4, { M: mul(M, rotY(Math.PI / 4)), p: [0, 5.8, 0], c: '#b6a888' });   // the shaft
  bx('flat', M, -0.55, 0.55, 8.6, 9.9, 1.55, 1.95, { c: '#9a8e74' });   // the emblem panel
  cyl('flat', 0.03, 0.03, 1.2, 4, { M, p: [0, 19.4, 0], c: '#4a4a46' });   // the rod on top
  return end('Obelisco di Gibilrossa');
}
BUST_LANDMARKS.push({ name: 'Obelisco di Gibilrossa', x: GIB[0], z: GIB[1], radius: 8, build: buildGibilrossa, walls: ringSegs([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [GIB[0] + 5.6 * (u * -GIBF[1] + v * GIBF[0]), GIB[1] + 5.6 * (u * GIBF[0] + v * GIBF[1])])) });

// il Semaforo on the top of Monte Gallo: the old signal station, later a hermit's home. A weathered one-storey block with a cornice,
// the white portal with orange stars, two arched windows each side, an octagonal tower on the roof. Replaces the tile block.
const SEM = { x: -4411.5, z: -11277.5, f: [0.21, 0.978] };
const SEM_ANNEX = [[1.9, 6.9, -10.9, -7.2, 5.8], [-7.3, -2.6, -17.9, -14.3, 5.5], [-7.7, -1.6, -10.4, -7.2, 3.7]];   // local boxes of the tile outbuildings (their tile ground floats too)
TREE_CLEAR.push([SEM.x, SEM.z, 12]);
function buildSemaforo() {
  mats();
  const HW = 7, HD = 6, H = 5.0, gs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([u, v]) => groundY(SEM.x + HW * u * SEM.f[1] + HD * v * SEM.f[0], SEM.z - HW * u * SEM.f[0] + HD * v * SEM.f[1]));
  const y = (Math.min(...gs) + Math.max(...gs)) / 2 + 0.2, drop = y - Math.min(...gs) + 0.6, M = frame(SEM.x, y, SEM.z, SEM.f[0], SEM.f[1]), W = '#d6c6a2';   // on the terrain: the tile's own ground (523) floats over the summit
  begin(y);
  bx('flat', M, -HW, HW, -drop, H, -HD, HD, { c: W });   // the block, its foot carried into the rock
  bx('flat', M, -HW - 0.2, HW + 0.2, H - 0.35, H - 0.1, -HD - 0.2, HD + 0.2, { c: '#e2d6bc' });   // the cornice
  bx('flat', M, -HW + 0.1, HW - 0.1, H - 0.1, H + 0.45, -HD + 0.1, HD - 0.1, { c: '#cdbd98' });   // the parapet
  bx('flat', M, -1.9, 1.9, -0.3, H + 0.15, HD - 0.2, HD + 0.25, { c: '#c9773f' });   // the portal frame
  panel('bsSemPortal', 3.6, H + 0.2, { M, p: [0, -0.15, HD + 0.27] });
  for (const sx of [-4.9, -2.9, 2.9, 4.9]) panel('bsSemWin', 1.1, 1.9, { M, p: [sx, 0.9, HD + 0.02] });
  for (const sz of [-3, 0, 3]) for (const sd of [-1, 1]) panel('bsSemWin', 1.0, 1.7, { M: mul(M, rotY(sd * Math.PI / 2)), p: [sz * -sd, 1.0, HW + 0.02] });   // the sides
  const T = mul(M, rotY(Math.PI / 8));
  cyl('flat', 2.0, 2.1, 4.4, 8, { M: T, p: [0, H, -1.2 / 1], c: '#dccdab' });   // the octagonal tower
  cyl('flat', 2.35, 2.35, 0.3, 8, { M: T, p: [0, H + 4.3, -1.2], c: '#e2d6bc' });   // its cornice
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; panel('bsSemWin', 0.75, 1.4, { M: mul(M, mul(tr(Math.sin(a) * 1.87, 0, Math.cos(a) * 1.87 - 1.2), rotY(a))), p: [0, H + 1.9, 0] }); }
  for (const [u0, u1, v0, v1, h] of SEM_ANNEX) {   // the outbuildings behind, each levelled on its own patch of the summit
    const g = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => groundY(SEM.x + u * SEM.f[1] + v * SEM.f[0], SEM.z - u * SEM.f[0] + v * SEM.f[1])), b = (Math.min(...g) + Math.max(...g)) / 2 - y, lo = Math.min(...g) - y - 0.5;
    bx('flat', M, u0, u1, lo, b + h * 0.7, v0, v1, { c: '#cbbd9c' }); bx('flat', M, u0 - 0.1, u1 + 0.1, b + h * 0.7, b + h * 0.7 + 0.25, v0 - 0.1, v1 + 0.1, { c: '#ddd1b6' });
  }
  return end('il Semaforo');
}
BUST_LANDMARKS.push({ name: 'il Semaforo', x: SEM.x, z: SEM.z, radius: 12, skipIds: ['r3785516.0', 'w285434412', 'w285438320', 'w285443911'], build: buildSemaforo, walls: ringSegs([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [SEM.x + 7 * u * SEM.f[1] + 6 * v * SEM.f[0], SEM.z - 7 * u * SEM.f[0] + 6 * v * SEM.f[1]])) });

// Monreale: the Immacolata in Piazza Guglielmo before the Duomo (OSM n3074967308). Photos: alamy "statue in front of the historic Cathedral
// of Santa Maria Nuova", dreamstime "statue of the Immaculate in front of Monreale Cathedral": a white marble Virgin, hands to her breast, a
// metal crown and a ring of stars, on a tall moulded baroque pedestal with a putto at each corner of its upper die. Facing the square (a guess).
const IMM_M = { x: -6110, z: 3745, f: [-0.94, 0.34] };
TREE_CLEAR.push([IMM_M.x, IMM_M.z, 3]);
function buildImmMonreale() {
  mats();
  const P = IMM_M, y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]), W = '#e3ddd0', S = '#d2cab9';
  begin(y);
  bx('flat', M, -1.3, 1.3, -0.4, 0.2, -1.3, 1.3, { c: '#bdb5a4' });   // the step
  bx('flat', M, -1.05, 1.05, 0.2, 0.55, -1.05, 1.05, { c: S });   // the base moulding
  bx('flat', M, -0.9, 0.9, 0.55, 2.0, -0.9, 0.9, { c: W });   // the die
  panel('bsPlate', 0.8, 0.9, { ...PLAQUE, M, p: [0, 0.85, 0.91] });   // the inscription toward the square
  bx('flat', M, -1.05, 1.05, 2.0, 2.25, -1.05, 1.05, { c: S });   // the cornice
  bx('flat', M, -0.7, 0.7, 2.25, 2.95, -0.7, 0.7, { c: W });   // the upper die
  bx('flat', M, -0.8, 0.8, 2.95, 3.12, -0.8, 0.8, { c: S });
  for (const [px, pz] of [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]) statue('bsMarble', mul(M, mul(tr(px, 2.25, pz), rotY(Math.atan2(px, pz)))), 0.62, { c: W });   // the putti
  const H = 2.0, Y0 = 3.12;
  statue('bsMarble', mul(M, tr(0, Y0, 0)), H, { c: '#eee9df' });   // the Virgin
  cyl('flat', 0.1, 0.085, 0.09, 8, { M, p: [0, Y0 + 0.91 * H, 0], c: '#b89a48' });   // the crown
  for (let k = 0; k < 12; k++) { const t = k / 12 * Math.PI * 2; sphere('flat', 0.035, { M, p: [Math.cos(t) * 0.3, Y0 + 0.86 * H + Math.sin(t) * 0.3, -0.06], c: '#c9a43a', seg: 5 }); }   // the ring of stars
  return end('Immacolata, Monreale');
}
BUST_LANDMARKS.push({ name: 'Immacolata (Monreale)', x: IMM_M.x, z: IMM_M.z, radius: 3, build: buildImmMonreale, walls: ringSegs([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [IMM_M.x + 1.3 * (u * IMM_M.f[1] + v * IMM_M.f[0]), IMM_M.z + 1.3 * (-u * IMM_M.f[0] + v * IMM_M.f[1])])) });

// Villa Giulia: the Fontana del Genio (OSM w551739404). Photo: lasiciliainrete "Fontana del Genio di Palermo": a round marble basin on two
// round steps, in it a heap of grey rocks with the white Genio seated on top, a small white beast beside him and a white inscription stone
// leaning on the rocks. Facing the entrance on Via Lincoln (a guess).
const GVG = { x: 1162, z: 302, f: [0, -1] };
TREE_CLEAR.push([GVG.x, GVG.z, 8]);
function buildGenioVG() {
  mats();
  const P = GVG, gs = [...Array(8)].map((_, i) => groundY(P.x + Math.cos(i * Math.PI / 4) * 4.4, P.z + Math.sin(i * Math.PI / 4) * 4.4)), y = (Math.min(...gs) + Math.max(...gs)) / 2, drop = y - Math.min(...gs) + 0.4;
  const M = frame(P.x, y, P.z, P.f[0], P.f[1]), W = '#e9e5dc', R = '#6e6b63';
  begin(y);
  cyl('flat', 4.4, 4.4, 0.25 + drop, 24, { M, p: [0, -drop, 0], c: '#a9a69d' });   // the outer step
  cyl('flat', 4.0, 4.0, 0.25, 24, { M, p: [0, 0.25, 0], c: '#b3b0a7' });   // the inner step
  lathe('flat',[[3.5,.5],[3.38,1.03],[3.57,1.1],[3.57,1.24],[3.12,1.24],[3.08,.9]],24,{M,c:'#bdbab1'});   // the basin
  cyl('bsWater', 3.15, 3.15, 0.04, 24, { M, p: [0, 1.0, 0] });   // the water
  for (const [rx, ry, rz, r, k] of [[0, 1.0, 0, 1.4, 0.75], [0.7, 1.2, 0.5, 0.8, 0.8], [-0.7, 1.2, 0.4, 0.8, 0.7], [0.2, 1.1, -0.8, 0.9, 0.7], [0, 1.9, 0, 0.85, 0.9], [-0.1, 2.5, -0.1, 0.55, 0.8]]) sphere('flat', r, { M, p: [rx, ry, rz], ky: k, c: R, seg: 7 });   // the rocks
  statue('bsMarble', mul(M, tr(0, 2.7, -0.1)), 1.7, { c: W });   // the Genio
  sphere('bsMarble', 0.32, { M, p: [0.8, 2.35, 0.35], ky: 0.8, kz: 1.4, c: W, seg: 7 });   // the beast beside him
  box('bsPlate', 0.95, 0.5, 0.08, { ...PLAQUE, M: mul(M, rotY(0.35)), p: [-0.75, 1.55, 1.05], rx: -0.35 });   // the inscription stone
  return end('Fontana del Genio (Villa Giulia)');
}
BUST_LANDMARKS.push({ name: 'Fontana del Genio (Villa Giulia)', x: GVG.x, z: GVG.z, radius: 5, build: buildGenioVG, walls: ringSegs([...Array(12)].map((_, i) => [GVG.x + Math.cos(i * Math.PI / 6) * 4.4, GVG.z + Math.sin(i * Math.PI / 6) * 4.4])) });

// The lighthouse of the Diga Foranea, the outer breakwater of the port (OSM n1340857549). Photo: flickr 6327189649 "Diga Foranea Lighthouse,
// Palermo": a white round tower tapering up from a grey base, a railed gallery, a small white lantern with a dark dome.
const DIGA = { x: 1216, z: -1193 };
TREE_CLEAR.push([DIGA.x, DIGA.z, 3]);
function buildDiga() {
  mats();
  const y = groundY(DIGA.x, DIGA.z), M = frame(DIGA.x, y, DIGA.z, 0, 1), W = '#f0eee8', H = 8.0;
  begin(y);
  cyl('flat', 1.25, 1.35, 1.4, 12, { M, p: [0, -0.4, 0], c: '#9a9890' });   // the grey base
  cyl('flat', 0.75, 1.05, H, 14, { M, p: [0, 1.0, 0], c: W });   // the tower
  bx('flat', M, -0.22, 0.22, 2.0, 2.6, 1.0, 1.06, { c: '#3b3f44' }); bx('flat', M, -0.2, 0.2, 5.0, 5.5, 0.84, 0.9, { c: '#3b3f44' });   // two small windows
  cyl('flat', 1.1, 1.1, 0.16, 14, { M, p: [0, H + 1.0, 0], c: '#dcd9d0' });   // the gallery floor
  for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7; cyl('flat', 0.022, 0.022, 0.85, 4, { M, p: [Math.cos(a) * 1.02, H + 1.16, Math.sin(a) * 1.02], c: '#d8d6d0' }); }
  cyl('flat', 1.04, 1.04, 0.05, 14, { M, p: [0, H + 1.98, 0], c: '#d8d6d0', open: true });   // the rail
  cyl('flat', 0.42, 0.42, 1.0, 10, { M, p: [0, H + 1.16, 0], c: W });   // the lantern room
  cyl('bsWater', 0.4, 0.4, 0.55, 10, { M, p: [0, H + 1.5, 0] });   // its glass
  sphere('flat', 0.44, { M, p: [0, H + 2.16, 0], ky: 0.6, c: '#3a3d40', seg: 8 });   // the dome
  return end('Faro della Diga Foranea');
}
BUST_LANDMARKS.push({ name: 'Faro della Diga Foranea', x: DIGA.x, z: DIGA.z, radius: 3, build: buildDiga, walls: ringSegs([...Array(10)].map((_, i) => [DIGA.x + Math.cos(i * Math.PI / 5) * 1.35, DIGA.z + Math.sin(i * Math.PI / 5) * 1.35])) });

// Villa Bonanno: the big fountain by the Cathedral (OSM w1185594972, a water circle 9.7 m across the radius). Photos: Comune di Palermo and
// balarm "Lavori di riqualificazione alla fontana di Villa Bonanno": a wide shallow pool painted pale blue inside, a low pale rim, a heap of
// stones in the middle, small round planters standing in the water.
const VBF = { x: -529.9, z: 368.2, r: 9.4 };
TREE_CLEAR.push([VBF.x, VBF.z, 10.5]);
function buildVBonanno() {
  mats();
  const P = VBF, gs = [...Array(8)].map((_, i) => groundY(P.x + Math.cos(i * Math.PI / 4) * P.r, P.z + Math.sin(i * Math.PI / 4) * P.r)), y = (Math.min(...gs) + Math.max(...gs)) / 2, drop = y - Math.min(...gs) + 0.3;
  const M = frame(P.x, y, P.z, 0, 1);
  begin(y);
  // Use one three-lobed outline for the stone, blue floor and water.
  // The surface overlaps the inside of the rim by 4 cm to seal the joint.
  const perimeter = offset => Array.from({length:28}, (_,i) => {
    const a = i * Math.PI / 14, r = P.r + offset + Math.sin(a*3)*.5;
    return new THREE.Vector2(Math.cos(a)*r, -Math.sin(a)*r);
  });
  const rim = new THREE.Shape(perimeter(.22));
  rim.holes.push(new THREE.Path(perimeter(-.22).reverse()));
  const pool = new THREE.Shape(perimeter(-.18));
  extrude('flat', rim, drop+.42, { M, p:[0,-drop,0], rx:-Math.PI/2, c:'#d6d2c8' });
  extrude('flat', pool, .12, { M, p:[0,-.02,0], rx:-Math.PI/2, c:'#5799b6' });
  extrude('bsWater', pool, .03, { M, p:[0,.24,0], rx:-Math.PI/2 });
  for (const [rx, ry, rz, r, k] of [[0, 0.3, 0, 1.8, 0.45], [0.4, 0.7, 0.2, 1.1, 0.5], [-0.3, 1.0, -0.1, 0.6, 0.7]]) sphere('flat', r, { M, p: [rx, ry, rz], ky: k, c: '#a39e92', seg: 7 });   // the heap of stones
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; cyl('flat', 0.6, 0.6, 0.55, 10, { M, p: [Math.cos(a) * 5.2, 0.05, Math.sin(a) * 5.2], c: '#d9d5cb' }); sphere('flat', 0.5, { M, p: [Math.cos(a) * 5.2, 0.75, Math.sin(a) * 5.2], ky: 0.7, c: '#5f7f3e', seg: 6 }); }   // the planters
  cyl('bsWater',.035,.11,2.22,6,{M,p:[0,1.35,0],c:'#d8fbff',noao:true});
  return end('Fontana di Villa Bonanno');
}
BUST_LANDMARKS.push({ name: 'Fontana di Villa Bonanno', x: VBF.x, z: VBF.z, radius: 10, build: buildVBonanno, walls: ringSegs([...Array(16)].map((_, i) => [VBF.x + Math.cos(i * Math.PI / 8) * (VBF.r + 0.2), VBF.z + Math.sin(i * Math.PI / 8) * (VBF.r + 0.2)])) });

// Via Magliocco: the modern fountain in the middle of the pedestrian street (OSM w552466295 "Magliocco"). Photos (Bing, livesicilia
// "Fontana di via Magliocco"): a low rectangular basin clad in beige stone tiles with a pale cap, a taller square basin at one end that
// spills into it, blue tiles inside, and a square jet post in the upper basin.
const MAG = { x: -384.9, z: -661.6, f: [0.484, 0.875] };   // long axis of the OSM outline (4.3 x 4.2 m)
TREE_CLEAR.push([MAG.x, MAG.z, 4]);
function buildMagliocco() {
  mats();
  defMat('bsMagWall', 64, 64, [1.5, 1.5], (g, w, h) => {
    g.fillStyle = '#795435'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const o = r % 2 ? 11 : 0; g.fillStyle = ['#c9a87c', '#c29f72', '#cfb087'][(r + c) % 3]; g.fillRect(((c * 22 + o) % 66) + 1, r * 16 + 1, 20, 14); }
  });
  const P = MAG, y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]);
  begin(y);
  const W = 2.1, L = 2.17, t = 0.25, h = 0.6;
  for (const [x0, x1, z0, z1] of [[-W, W, -L, -L + t], [-W, W, L - t, L], [-W, -W + t, -L, L], [W - t, W, -L, L]]) {
    bx('bsMagWall', M, x0, x1, -0.2, h, z0, z1, {}); bx('flat', M, x0 - .075, x1 + .075, h, h + .09, z0 - .075, z1 + .075, { c: '#ece6d8' });   // the low basin's walls and cap
  }
  bx('flat', M, -W + t, W - t, -0.2, 0.08, -L + t, L - t, { c: '#3f8fc7' });   // the blue floor
  bx('bsWater', M, -W + t, W - t, 0.44, 0.46, -L + t, L - t, { c: '#ffffff', noao: true });
  const u0 = 0.15, U = 1.15, H = 1.1;   // the taller square basin at the far end
  for (const [x0, x1, z0, z1] of [[-U, U, u0, u0 + t], [-U, U, L - t, L], [-U, -U + t, u0, L], [U - t, U, u0, L]]) {
    bx('bsMagWall', M, x0, x1, h, H, z0, z1, {}); bx('flat', M, x0 - 0.03, x1 + 0.03, H, H + 0.06, z0 - 0.03, z1 + 0.03, { c: '#ece6d8' });
  }
  bx('bsMagWall', M, -U + t, U - t, 0.46, h, u0 + t, L - t, {});   // its base inside the low basin
  bx('flat', M, -U + t, U - t, h, 0.62, u0 + t, L - t, { c: '#3f8fc7' });
  bx('bsWater', M, -U + t, U - t, 1.0, 1.02, u0 + t, L - t, { c: '#ffffff', noao: true });
  bx('bsWater', M, -0.6, 0.6, 0.46, 1.06, u0 - 0.04, u0 - 0.02, { c: '#ffffff', noao: true });   // the spill into the low basin
  bx('flat', M, -0.13, 0.13, 0.62, 1.6, 1.05, 1.31, { c: '#d9d2c2' });   // the jet post
  return end('Fontana di via Magliocco');
}
BUST_LANDMARKS.push({ name: 'Fontana di via Magliocco', x: MAG.x, z: MAG.z, radius: 4, build: buildMagliocco, walls: ringSegs([[-387.8, -662.5], [-385.7, -658.7], [-382.0, -660.6], [-384.0, -664.5]]) });

// Villa Malfitano: the fountain on the lawn in front of the villa (OSM w552851736 "Fontana Malfitano"). Photos (Bing, villa garden):
// a round basin with a thick pale stone rim, green water, a rocky mound planted with ferns and agaves, and on it a three-tier fountain
// of weathered grey stone (wide bowl, smaller bowl, small cup, a finial on top), about 3.5 m tall.
const MALF = { x: -1688.9, z: -860.35, r: 3.65 };
TREE_CLEAR.push([MALF.x, MALF.z, 5]);
function buildMalfitano() {
  mats();
  const P = MALF, gs = [...Array(8)].map((_, i) => groundY(P.x + Math.cos(i * Math.PI / 4) * P.r, P.z + Math.sin(i * Math.PI / 4) * P.r)), y = (Math.min(...gs) + Math.max(...gs)) / 2, drop = y - Math.min(...gs) + 0.3;
  const M = frame(P.x, y, P.z, 0, 1), S = '#77746a', S2 = '#88847a';
  begin(y);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, rr = P.r - 0.22, side = 2 * (rr + 0.22) * Math.tan(Math.PI / 24); bx('flat', mul(M, mul(tr(Math.cos(a) * rr, 0, Math.sin(a) * rr), rotY(-a - Math.PI / 2))), -side / 2 - 0.03, side / 2 + 0.03, -drop,.4,-.24,.24,{c:'#b6aa92' }); }   // the thick pale rim
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, rr = P.r - 0.22, side = 2 * (rr + 0.3) * Math.tan(Math.PI / 24); bx('flat', mul(M, mul(tr(Math.cos(a) * rr, 0, Math.sin(a) * rr), rotY(-a - Math.PI / 2))), -side / 2 - 0.04, side / 2 + 0.04,  .4,.47,-.3,.3,{c:'#d4cebc' }); }   // its rounded cap
  cyl('flat', P.r - 0.4, P.r - 0.4, 0.1, 24, { M, p: [0, -0.1, 0], c: '#33402c' });   // the dark floor
  cyl('bsWater', P.r - 0.45, P.r - 0.45, 0.03, 24, { M, p: [0, 0.34, 0], c: '#809771' });   // the green water
  for (const [rx, ry, rz, r, k] of [[0, 0.3, 0, 1.25, 0.5], [0.5, 0.5, -0.3, 0.6, 0.7], [-0.45, 0.45, 0.35, 0.55, 0.7], [0.2, 0.75, 0.4, 0.45, 0.8]]) sphere('flat', r, { M, p: [rx, ry, rz], ky: k, c: '#6f6a5e', seg: 7 });   // the rocky mound
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, d = 0.7 + (i % 3) * 0.2; sphere('flat', 0.3 + (i % 2) * 0.1, { M, p: [Math.cos(a) * d, 0.75 + (i % 3) * 0.1, Math.sin(a) * d], ky: 0.8, c: i % 2 ? '#4f7038' : '#6b8a4a', seg: 6 }); }   // ferns and agaves on it
  cyl('flat', 0.22, 0.3, 0.75, 10, { M, p: [0, 0.8, 0], c: S });   // the pedestal
  cyl('flat', 0.85, 0.25, 0.3, 14, { M, p: [0, 1.55, 0], c: S2 }); cyl('flat', 0.88, 0.88, 0.06, 14, { M, p: [0, 1.85, 0], c: S });   // the wide bowl
  cyl('flat', 0.14, 0.2, 0.55, 10, { M, p: [0, 1.85, 0], c: S });
  cyl('flat', 0.55, 0.16, 0.24, 12, { M, p: [0, 2.4, 0], c: S2 }); cyl('flat', 0.57, 0.57, 0.05, 12, { M, p: [0, 2.64, 0], c: S });   // the smaller bowl
  cyl('flat', 0.1, 0.14, 0.4, 8, { M, p: [0, 2.64, 0], c: S });
  cyl('flat', 0.3, 0.1, 0.16, 10, { M, p: [0, 3.04, 0], c: S2 });   // the small cup
  cyl('flat', 0.07, 0.1, 0.3, 8, { M, p: [0, 3.2, 0], c: S }); sphere('flat', 0.12, { M, p: [0, 3.58, 0], ky: 1.2, c: S2, seg: 6 });   // the finial
  for (const [r, h] of [[0.8, 1.86], [0.5, 2.65]]) cyl('bsWater', r, r, 0.02, 14, { M, p: [0, h - 0.04, 0], c: '#c9d6c9' });
  return end('Fontana di Villa Malfitano');
}
BUST_LANDMARKS.push({ name: 'Fontana di Villa Malfitano', x: MALF.x, z: MALF.z, radius: 4, build: buildMalfitano, clearFences: (f) => f.filter(o => !(o.p && Math.hypot(o.p[0] + 1685.2, o.p[1] + 860.3) < 0.5)),   // the OSM 2.5 m wall drawn on the basin outline
  walls: ringSegs([...Array(12)].map((_, i) => [MALF.x + Math.cos(i * Math.PI / 6) * MALF.r, MALF.z + Math.sin(i * Math.PI / 6) * MALF.r])) });

// Via Lincoln: the marble obelisk of 1784 at the sea end of the street, on Foro Umberto I (OSM n4684812296 "Obelisco"; it marks the
// demolition of the Bastione di Vega and the opening of the strada d'Alcalà, with the arms of the King, of Viceroy Caracciolo and of the
// Pretore Grifeo, prince of Partanna; balarm "Gli obelischi di Palermo"). Photos (Bing "obelisco via Lincoln", "L'obelisco di Girolamo
// Grifeo"): pale stone, broad steps, a plinth with carved arms in cartouches, a cornice, a smaller carved attic and a slender needle
// shaft ("a punta a vugghia") with a little ball on the tip, about 11 m in all.
const SER = { x: 1290, z: 61, f: [0, 1] };
TREE_CLEAR.push([SER.x, SER.z, 3.5]);
function buildSErasmo() {   // (the via Lincoln obelisk; the names stay from when it was taken for Sant'Erasmo's)
  mats();
  const P = SER, gs = [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]].map(([a, b]) => groundY(P.x + a, P.z + b)), y = Math.max(...gs), drop = y - Math.min(...gs) + 0.3;
  const M = frame(P.x, y, P.z, P.f[0], P.f[1]), C = '#d3cab4', C2 = '#c3b9a2', D = '#3a3a36';
  begin(y);
  [[1.8, 0.22], [1.55, 0.22], [1.3, 0.22]].forEach(([w, h], i) => bx('flat', M, -w, w, i ? 0.22 * i : -drop, 0.22 * (i + 1), -w, w, { c: i % 2 ? C2 : C }));   // the steps
  bx('flat', M, -1.1, 1.1, 0.66, 3.0, -1.1, 1.1, { c: C });   // the plinth
  bx('flat', M, -1.25, 1.25, 0.66, 0.86, -1.25, 1.25, { c: C2 });
  for (let k = 0; k < 4; k++) {
    const R = mul(M, rotY(k * Math.PI / 2));
      bx('flat',R,-.82,.82,.97,2.83,1.08,1.115,{c:'#897f6a'});
  bx('flat', R, -0.75, 0.75, 1.05, 2.75, 1.1, 1.13, { c: '#e2dccb' });   // the framed panel
    if (k === 0) { for (let r = 0; r < 5; r++) bx('flat', R, -0.6, 0.6, 1.3 + r * 0.26, 1.36 + r * 0.26, 1.13, 1.15, { c: '#8d8571' }); }   // the inscription
    else { bx('flat', R, -0.34, 0.34, 1.6, 2.35, 1.13, 1.17, { c: '#a89f88' }); bx('flat', R, -0.22, 0.22, 1.45, 1.6, 1.13, 1.17, { c: '#a89f88' }); }   // the arms
  }
  bx('flat', M, -1.32, 1.32, 3.0, 3.28, -1.32, 1.32, { c: C2 });   // the cornice
  bx('flat', M, -0.85, 0.85, 3.28, 4.35, -0.85, 0.85, { c: C });   // the attic
  for (let k = 0; k < 4; k++) bx('flat', mul(M, rotY(k * Math.PI / 2)), -0.5, 0.5, 3.45, 4.15, 0.85, 0.88, { c: '#b9af97' });   // its carved panels
  bx('flat', M, -0.95, 0.95, 4.35, 4.55, -0.95, 0.95, { c: C2 });
  cyl('flat', 0.17 * Math.SQRT2, 0.55 * Math.SQRT2, 5.6, 4, { M: mul(M, rotY(Math.PI / 4)), p: [0, 4.55, 0], c: '#cbc1a8' });   // the needle shaft
  cyl('flat', 0.01, 0.17 * Math.SQRT2, 0.8, 4, { M: mul(M, rotY(Math.PI / 4)), p: [0, 10.15, 0], c: C2 });   // its sharp tip
  sphere('flat', 0.1, { M, p: [0, 10.95, 0], c: C2, seg: 6 });   // the little ball
  return end('Obelisco di via Lincoln');
}
BUST_LANDMARKS.push({ name: 'Obelisco di via Lincoln', x: SER.x, z: SER.z, radius: 3, build: buildSErasmo, walls: ringSegs([[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]].map(([a, b]) => [SER.x + a, SER.z + b])) });

// Foro Italico paletti: props now, see src/props/foro-paletti.js and the paletto models in src/props/props.js

// Via Isidoro Carini: the memorial of the massacre of 3 September 1982 (Carlo Alberto dalla Chiesa, Emanuela Setti Carraro, Domenico Russo;
// OSM "ricordo della strage di via Carini"). Photo: tripadvisor "Lapide a Memoria della Strage di Via Carini": on the beige wall of the
// palazzo, beside a green shutter, a dark green bronze relief of figures bent over the fallen, and under it a stone panel in the three colours.
const CARINI = { x: -476.51, z: -1439.24, f: [0.894, -0.449] };   // on the wall of w278478525, facing the street
function buildCarini() {
  mats();
  defMat('bsRelief', 160, 120, [1, 1], (g, w, h) => {
    g.fillStyle = '#3c4a3e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b352d'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#5d7060'; for (const [x, y, rx, ry] of [[44, 50, 16, 26], [78, 40, 14, 22], [112, 48, 15, 24], [74, 92, 40, 12], [58, 30, 8, 9], [92, 22, 8, 9], [118, 28, 7, 8]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.3); g.fill(); }   // the bent figures and the fallen
    g.fillStyle = '#76887a'; for (const [x, y] of [[46, 40], [80, 32], [112, 38]]) g.fillRect(x - 6, y, 12, 3);
  });
  defMat('bsTricolore', 96, 24, [1, 1], (g, w, h) => { g.fillStyle = '#cfc8b8'; g.fillRect(0, 0, w, h); for (const [i, c] of [[0, '#3f8f4a'], [1, '#f1efe8'], [2, '#c23a33']]) { g.fillStyle = c; g.fillRect(4 + i * 29.3, 3, 29.3, h - 6); } });
  const P = CARINI, y = groundY(P.x, P.z), M = frame(P.x, y, P.z, P.f[0], P.f[1]);
  begin(y);
  bx('flat', M, -0.86, 0.86, 2.55, 3.85, 0, 0.05, { c: '#2b352d' });   // the bronze plate's edge
  panel('bsRelief', 1.66, 1.24, { M, p: [0, 2.58, 0.055] });
  panel('bsTricolore', 1.5, 0.38, { M, p: [0, 1.75, 0.035] });
  bx('flat', M, -0.78, 0.78, 1.72, 2.16, 0, 0.03, { c: '#bdb5a3' });
  return end('Strage di via Carini');
}
BUST_LANDMARKS.push({ name: 'Strage di via Carini', x: CARINI.x, z: CARINI.z, radius: 1.5, build: buildCarini });
