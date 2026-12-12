// Special places of the south-east outskirts (Brancaccio, Roccella), built with the landmark kit (src/landmarks/lmc-kit.js).
// 1. The fuel depot at Roccella, between Via Messina Marine and the Forum Palermo car parks: about thirty round storage tanks in bunded groups (the tiles have the sheds but none of the tanks).
//    Positions and diameters are read off the Esri World Imagery aerial of the site (looked at, nothing copied); the cream shells, the palm row and the wall in front are from Mapillary photos
//    923870241793612 and 487249809022072 (38.0885 N 13.4052 E, looking north). Heights are an estimate from those photos (tanks about a third as tall as they are wide): not measured.
//    No names, logos or numbers on the tanks, and the pipework, gantries and the substation next to it are not drawn.
// 2. The mushroom water tower of Brancaccio (Mapillary 775369833176633, 38.09355 N 13.38319 E, looking south-south-west): a brick shaft with a flared cap, in a walled compound with an iron
//    railing, in place of the generic block of w80711238. The height (about 16 m) is read from the houses beside it in that one photo; the pump house or whatever else the compound holds isn't drawn.
import * as THREE from 'three';
import { bx, cyl, part, defMat, begin, end, groundY, initShared, noiseDots, RNG } from './lmc-kit.js';
import { TREE_CLEAR } from '../props/tree-clear.js';

// ---- the Roccella depot: [x, y, diameter] in the pixels of the 3x enlargement the positions were read from (crop origin 420,40 of a 1400 x 1000 export of lon 13.398-13.412, lat 38.084-38.094)
const SX = 0.014 * 87580 / 1400, SZ = 0.01 * 110540 / 1000, X0 = 3218, Z0 = 2401;
const TANKS = [
  [810, 845, 120], [688, 905, 110], [630, 985, 120], [845, 900, 110], [785, 965, 120], [720, 1030, 115],
  [510, 1115, 110], [270, 1100, 80], [200, 1200, 105], [405, 1235, 110], [360, 995, 90],
  [785, 240, 110], [805, 190, 50], [745, 170, 70],
  [470, 845, 60], [420, 900, 70], [545, 885, 35], [495, 930, 40], [530, 765, 50], [582, 800, 50],
  [880, 720, 55], [935, 745, 55], [805, 745, 50], [845, 770, 50], [890, 800, 55], [935, 825, 55],
  [545, 710, 30], [575, 730, 30], [620, 750, 35], [840, 695, 35],
].map(([dx, dy, dd]) => ({ x: X0 + (420 + dx / 3) * SX, z: Z0 + (40 + dy / 3) * SZ, d: dd / 3 * SX }));
const PADS = [6, 7, 8, 9, 10];   // the isolated big tanks that stand on a square of bare brown earth in the aerial
const DEPOT_C = TANKS.reduce((a, t) => [a[0] + t.x / TANKS.length, a[1] + t.z / TANKS.length], [0, 0]);
for (const t of TANKS) if (t.d > 12) TREE_CLEAR.push([t.x, t.z, t.d * 0.8]);

const LIDS = {}, LID = (seg) => LIDS[seg] || (LIDS[seg] = new THREE.CircleGeometry(1, seg).rotateX(-Math.PI / 2));
const tankWalls = () => TANKS.flatMap((t) => { const n = t.d > 16 ? 10 : 6, r = t.d / 2 * 0.98, o = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI; o.push([t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, t.x + Math.cos(b) * r, t.z + Math.sin(b) * r]); } return o; });

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // the shell of a tank: cream steel in horizontal courses 2.4 m tall, a seam now and then
  defMat('oeTank', 128, 128, [9, 2.4], (g, w, h) => {
    g.fillStyle = '#f1ede2'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 260, 2.2, 9801, ['rgba(120,105,80,0.10)', 'rgba(255,255,250,0.12)']);
    g.fillStyle = 'rgba(70,62,48,0.35)'; g.fillRect(0, h - 3, w, 3); g.fillRect(w - 2, 0, 2, h); g.fillRect(w * 0.5, 0, 1.5, h);
    const r = RNG(9802); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(80,60,40,0.10)'; g.fillRect(r() * w, 0, 2 + r() * 4, h); }   // rust streaks
  });
  defMat('oeEarth', 64, 64, [6, 6], (g, w, h) => { g.fillStyle = '#b08a64'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 200, 2.4, 9803, ['rgba(80,55,35,0.2)', 'rgba(220,190,150,0.2)']); });
  defMat('oeBrick', 128, 128, [4, 3], (g, w, h) => {
    g.fillStyle = '#b58a62'; g.fillRect(0, 0, w, h); const r = RNG(9804);
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) { g.fillStyle = `rgba(${60 + r() * 40},${35 + r() * 25},20,0.22)`; g.fillRect(x, y, 15, 7); }
    g.fillStyle = 'rgba(70,45,30,0.3)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y + 7, w, 1);
  });
  defMat('oeCap', 128, 128, [4, 3], (g, w, h) => { g.fillStyle = '#cdb089'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2.4, 9805, ['rgba(110,80,50,0.12)', 'rgba(255,245,225,0.14)']); });
}

function buildDepot() {
  mats();
  const gy = (x, z) => groundY(x, z);
  begin(Math.min(...TANKS.map(t => gy(t.x, t.z))));
  TANKS.forEach((t, i) => {
    const y = Math.min(gy(t.x, t.z), gy(t.x + t.d / 2, t.z), gy(t.x - t.d / 2, t.z), gy(t.x, t.z + t.d / 2), gy(t.x, t.z - t.d / 2)) - 0.3, r = t.d / 2, h = Math.max(6, Math.min(14, 0.36 * t.d)), seg = r > 8 ? 14 : 8;
    if (PADS.includes(i)) bx('oeEarth', null, t.x - r * 1.35, t.x + r * 1.35, y + 0.3, y + 0.55, t.z - r * 1.35, t.z + r * 1.35);
    cyl('oeTank', r, r, h, seg, { p: [t.x, y, t.z], c: i % 5 === 3 ? '#d9d1ba' : '#ffffff', open: true });
    part('flat', LID(seg), { p: [t.x, y + h + 0.02, t.z], s: [r - 0.2, 1, r - 0.2], c: i % 4 === 1 ? '#b9b49f' : '#d6d0bf', noao: true });
    if (r > 8) cyl('flat', r + 0.15, r + 0.15, 0.45, seg, { p: [t.x, y + h - 0.45, t.z], c: '#bfb9a8', open: true });   // the stiffening ring at the top of the shell
  });
  return end('Deposito carburanti, Roccella');
}

// ---- the water tower of Brancaccio
const WT_P = [[1901.5, 2484], [1917.3, 2486.3], [1915.3, 2495.7], [1910.4, 2498.5], [1902.8, 2493.8]];
const WT = [1908.6, 2489.4];
const wtWalls = WT_P.map((p, i) => { const q = WT_P[(i + 1) % WT_P.length]; return [p[0], p[1], q[0], q[1]]; });
function buildTower() {
  mats();
  const y = Math.max(...WT_P.map(p => groundY(p[0], p[1])), groundY(WT[0], WT[1]));
  begin(y);
  // the compound: a stone wall 2 m high all round with an iron railing above it, as in the photo
  for (let i = 0; i < WT_P.length; i++) {
    const a = WT_P[i], b = WT_P[(i + 1) % WT_P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, n = Math.max(1, Math.round(L / 3.2));
    const lo = Math.min(groundY(a[0], a[1]), groundY(b[0], b[1])) - 0.6, ang = Math.atan2(-uz, ux);
    bx('stone', new THREE.Matrix4().makeRotationY(ang).setPosition((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2), -L / 2, L / 2, lo, y + 2.0, -0.2, 0.2, { c: '#c79a72' });
    for (let k = 0; k <= n; k++) { const px = a[0] + ux * L * k / n, pz = a[1] + uz * L * k / n; cyl('dark', 0.05, 0.05, 1.6, 5, { p: [px, y + 2.0, pz] }); }
    cyl('dark', 0.03, 0.03, L, 4, { p: [b[0], y + 3.5, b[1]], rz: Math.PI / 2, ry: ang });
    cyl('dark', 0.03, 0.03, L, 4, { p: [b[0], y + 2.4, b[1]], rz: Math.PI / 2, ry: ang });
  }
  // the tower: an eight-sided brick shaft, a flared cap, a flat lid
  cyl('oeBrick', 2.35, 2.5, 12.4, 8, { p: [WT[0], y - 0.4, WT[1]] });
  cyl('oeCap', 2.9, 2.7, 0.5, 8, { p: [WT[0], y + 11.8, WT[1]] });
  cyl('oeCap', 4.6, 2.9, 2.4, 12, { p: [WT[0], y + 12.3, WT[1]] });
  cyl('oeCap', 4.7, 4.7, 0.55, 12, { p: [WT[0], y + 14.7, WT[1]] });
  cyl('flat', 4.4, 4.4, 0.12, 12, { p: [WT[0], y + 15.25, WT[1]], c: '#a79f92', noao: true });
  return end('Torre piezometrica, Brancaccio');
}

export const OUT_EST = [
  { name: 'Deposito carburanti, Roccella', x: Math.round(DEPOT_C[0]), z: Math.round(DEPOT_C[1]), radius: 190, skipIds: [], walls: tankWalls(), build: buildDepot },
  { name: 'Torre piezometrica, Brancaccio', x: 1909, z: 2490, radius: 20, skipIds: ['w80711238'], walls: wtWalls, build: buildTower },
];
