// Special places of the south-east outskirts (Brancaccio, Roccella), built with the landmark kit (src/landmarks/lmc-kit.js).
// 1. The fuel depot at Roccella, between Via Messina Marine and the Forum Palermo car parks: about thirty round storage tanks in bunded groups (the tiles have the sheds but none of the tanks).
//    Positions and diameters are read off the Esri World Imagery aerial of the site (looked at, nothing copied); the cream shells, the palm row and the wall in front are from Mapillary photos
//    923870241793612 and 487249809022072 (38.0885 N 13.4052 E, looking north). Heights are an estimate from those photos (tanks about a third as tall as they are wide): not measured.
//    No names, logos or numbers on the tanks, and the pipework, gantries and the substation next to it are not drawn.
// 2. The mushroom water tower of Brancaccio (Mapillary 775369833176633, 38.09355 N 13.38319 E, looking south-south-west): a pale concrete shaft with a wide shallow cap, in a walled compound with an iron
//    railing and ivy over the wall, in place of the generic block of w80711238. The height (about 16 m) is read from the houses beside it in that one photo; the pump house or whatever else the compound holds isn't drawn.
// 4. Palermo Roccella station (OSM w346035149, round 5): a long open platform shelter, not the windowed block the map's footprint gave: a white rendered plinth, dark green steel posts, panels of grey corrugated
//    metal between them and a deep flat roof with a dark green fascia. Mapillary 473876967226997, 3882209048522933 and 624947935055129 (38.0876 N 13.4073 E, looking east-south-east along the
//    road past its west end, 2018). The posts' height and the panel band are read against the lamp posts in those photos, not measured; the platform inside, the track side and the footbridge are not drawn.
//    Looked at and not built: Brancaccio station (the photos show only the street and its wall), the churches of San Sergio, Santissimo Crocifisso (Acqua dei Corsari, Sant'Agostino area), San Agatone and
//    Sacro Cuore (Villabate): no Mapillary photo within 110 m looks at any of them.
// 5. (round 6, coast) Sant'Erasmo harbour boats and pontoons, Bandita beached boats: see the notes above buildErasmo. Shapes read off the Esri aerial, quay detail from Mapillary night photos.
//    Looked at and not built: the Oreto mouth and bridge, the ex bathing establishments of Romagnolo (no photo faces the water; the road photos only show road, walls and flats), the landfill headland east of Bandita (the game's lawn green there is the OSM green polygon, not a model).
// 3. A row of palms beside the depot's road, the walls of two plots the map draws as tall buildings (Oreto, Trinacria Gas) and the sewage treatment plant of Acqua dei Corsari: see the notes above each.
//    Looked at and not built: Stand Florio (already in src/landmarks/round2/lmc-r2-x1.js), the Ospedale Buccheri La Ferla (in the hospital data of src/landmarks/schools-data.js), the church of San Gaetano
//    in Brancaccio and the old bathing establishments (no name for them in the map data and no photo found).
import { marinaPaint, moored, walkway } from './mondello-boats.js';
import * as THREE from 'three';
import { bx, cyl, part, prism, defMat, begin, end, groundY, initShared, noiseDots, RNG, palm } from './lmc-kit.js';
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
  // the tower (Mapillary 775369833176633): weathered pale beige concrete, a rib down every corner of the shaft, stains under the cap
  defMat('oePale', 128, 128, [10, 2], (g, w, h) => {
    g.fillStyle = '#d6c7a6'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 360, 2.2, 9804, ['rgba(120,100,70,0.13)', 'rgba(255,248,230,0.16)']);
    g.fillStyle = 'rgba(90,70,45,0.30)'; g.fillRect(0, 0, 3, h); g.fillStyle = 'rgba(255,250,235,0.20)'; g.fillRect(3, 0, 3, h);
    const r = RNG(9806); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(70,55,35,0.12)'; g.fillRect(r() * w, 0, 3 + r() * 6, h * (0.4 + r() * 0.6)); }
  });
  defMat('oeCap', 128, 128, [3, 1], (g, w, h) => { g.fillStyle = '#d2c4a4'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2.4, 9805, ['rgba(110,80,50,0.14)', 'rgba(255,245,225,0.14)']); });
  // the compound wall: rendered plaster, olive grey where it is damp, peeled to brick in patches
  defMat('oePlaster', 128, 64, [6, 1], (g, w, h) => {
    g.fillStyle = '#b3b196'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 280, 2.6, 9807, ['rgba(70,80,50,0.16)', 'rgba(240,235,215,0.16)']);
    const r = RNG(9808); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(176,128,96,0.55)'; g.fillRect(r() * w, r() * h * 0.6, 8 + r() * 14, 6 + r() * 10); }
  });
  defMat('oeIvy', 64, 64, [8, 1], (g, w, h) => { g.fillStyle = '#4c6a36'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 240, 3, 9809, ['rgba(20,50,20,0.35)', 'rgba(130,160,80,0.30)']); });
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
  // the compound: a rendered wall 2.2 m high all round with a ridge of ivy along the top and an iron railing above, as in the photo
  for (let i = 0; i < WT_P.length; i++) {
    const a = WT_P[i], b = WT_P[(i + 1) % WT_P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, n = Math.max(1, Math.round(L / 3.2));
    const lo = Math.min(groundY(a[0], a[1]), groundY(b[0], b[1])) - 0.6, ang = Math.atan2(-uz, ux), M = new THREE.Matrix4().makeRotationY(ang).setPosition((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    bx('oePlaster', M, -L / 2, L / 2, lo, y + 2.2, -0.2, 0.2);
    bx('oeIvy', M, -L / 2, L / 2, y + 2.2, y + 2.75, -0.3, 0.3);
    for (let k = 0; k <= n; k++) { const px = a[0] + ux * L * k / n, pz = a[1] + uz * L * k / n; cyl('dark', 0.05, 0.05, 1.5, 5, { p: [px, y + 2.7, pz] }); }
    cyl('dark', 0.03, 0.03, L, 4, { p: [b[0], y + 4.1, b[1]], rz: Math.PI / 2, ry: ang });
    cyl('dark', 0.03, 0.03, L, 4, { p: [b[0], y + 3.2, b[1]], rz: Math.PI / 2, ry: ang });
  }
  // the tower: a ribbed shaft a little wider at the foot, a thin flared underside, a wide shallow cap with a rim and a low lid (about 16 m in all, the cap 8.4 m across against a shaft 4.6 m across)
  cyl('oePale', 2.25, 2.45, 12.6, 10, { p: [WT[0], y - 0.4, WT[1]] });
  cyl('oeCap', 3.6, 2.3, 0.8, 10, { p: [WT[0], y + 12.2, WT[1]] });
  cyl('oeCap', 4.2, 3.6, 0.55, 12, { p: [WT[0], y + 13.0, WT[1]] });
  cyl('oeCap', 4.3, 4.3, 0.4, 12, { p: [WT[0], y + 13.55, WT[1]] });
  cyl('oeCap', 3.9, 4.2, 0.35, 12, { p: [WT[0], y + 13.95, WT[1]] });
  cyl('flat', 3.0, 3.0, 0.1, 12, { p: [WT[0], y + 14.3, WT[1]], c: '#a79f92', noao: true });
  // the little house at the foot of the shaft, flat-roofed
  bx('oePlaster', null, WT[0] + 1.6, WT[0] + 6.2, y - 0.4, y + 3.0, WT[1] - 2.0, WT[1] + 1.6, { c: '#e3d7bd' });
  return end('Torre piezometrica, Brancaccio');
}

// ---- the palm row beside the depot (Mapillary 923870241793612 and 487249809022072: a row of tall palms between the road and the depot's wall, seen from the roundabout looking north)
// The row stands along the west kerb of the road that leaves the roundabout at (3865, 2958) for the north-east; the aerial shows their shadows there. Heights 9 to 14 m, spaced 8 to 11 m with a gap or two.
const PALM_ROAD = [[3865, 2958], [3958, 2803]];
function buildPalms() {
  begin(groundY(3900, 2880));
  const [a, b] = PALM_ROAD, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz, nz = -ux, r = RNG(9811);
  for (let t = 14, i = 0; t < L - 4; i++) {
    t += 8 + r() * 3.5; if (i === 4 || i === 9) t += 12;   // gaps
    const off = 7 + r() * 1.6, x = a[0] + ux * t + nx * off, z = a[1] + uz * t + nz * off;
    palm(x, groundY(x, z), z, 9 + r() * 5, { r: i % 3 });
  }
  return end('Palme, Roccella');
}

// ---- walled yards: two plots the map draws as tall buildings (w1560815549 "Oreto", 21 m, and w1463733334 "Trinacria Gas", 18 m) that the street photos show as bare yards inside a high wall
// Oreto (Mapillary 3894947937253805, 527322622308806, 372469874825846): a stone wall overgrown with ivy along the road, about 3 m, the plot inside is bare earth (Esri aerial).
// Trinacria Gas (Mapillary 2682523525381441, 4199922660071329): a tan rendered wall about 3 m beside the road, scrap vehicles and palms behind it; the aerial shows an open gravel yard with no building but one small shed.
const OR_P = [[1554.2, 3197.1], [1471.7, 3254.4], [1550.6, 3365.2], [1587.0, 3338.1], [1576.5, 3325.8], [1608.5, 3303.6], [1575.6, 3242.6]];
const TR_P = [[4424.7, 3328.2], [4444.0, 3329.8], [4466.4, 3331.7], [4437.8, 3386.3], [4402.1, 3367.0]];
const ringWalls = (P) => P.map((p, i) => { const q = P[(i + 1) % P.length]; return [p[0], p[1], q[0], q[1]]; });
function wallRing(P, key, top, c, th = 0.25) {
  const y0 = Math.max(...P.map(p => groundY(p[0], p[1])));
  begin(y0);
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ang = Math.atan2(-dz / L, dx / L);
    const ga = groundY(a[0], a[1]), gb = groundY(b[0], b[1]), lo = Math.min(ga, gb) - 0.5, hi = Math.max(ga, gb) + top;
    bx(key, new THREE.Matrix4().makeRotationY(ang).setPosition((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2), -L / 2, L / 2, lo, hi, -th, th, c ? { c } : {});
  }
}
function buildOreto() { mats(); wallRing(OR_P, 'oeIvy', 3.3, null, 0.45); return end('Muro, Oreto'); }
function buildTrinacria() { mats(); wallRing(TR_P, 'oePlaster', 2.9, '#e0bd8e'); return end('Muro, Brancaccio autostrada'); }

// ---- the sewage treatment plant of Acqua dei Corsari (OSM w35152507). Read off the Esri World Imagery aerial (looked at, nothing copied; a crop of lon 13.4375-13.4425, lat 38.0915-38.0945 enlarged):
// the grid of dark settling and aeration basins east of the two round digesters (those are the map's own round buildings), three covered round clarifiers under them, and a block of three long
// channels (grey bed, black basin, bright green algae pool) to the west, two pale percolating filters in the north-west corner. Positions are eyeballed on the enlargement (about 4 m), heights are
// not measured: rims 0.8 m of concrete, water 0.1 m under the rim. The street photos (Mapillary 294326612195950, 482464866295028, 499748357831119) show only the grey panel fence along the road,
// so the basins are not seen from the ground, nothing else of the inside is drawn, and no collision.
const SW_K = 260 / 600, SW_X = 6640, SW_Z = 2450;   // metres per pixel of the enlargement and its corner
const SW = [   // [cx, cy, w, h, tilt in degrees, water]  in pixels of the enlargement
  [338, 255, 36, 150, 6, 'd'], [372, 232, 28, 100, 6, 'g'], [408, 255, 54, 140, 6, 'd'], [458, 262, 52, 150, 6, 'd'], [510, 243, 50, 110, 6, 'd'], [455, 172, 240, 28, 13, 'd'],
  [300, 375, 26, 80, 6, 'd'], [330, 377, 26, 80, 6, 'd'], [358, 380, 26, 80, 6, 'd'], [386, 383, 26, 80, 6, 'd'], [414, 386, 26, 80, 6, 'd'], [442, 390, 26, 80, 6, 'd'], [470, 405, 24, 72, 6, 'd'], [495, 410, 24, 66, 6, 'd'],
  [292, 445, 54, 54, 6, 'c'], [350, 458, 56, 56, 6, 'c'], [410, 468, 56, 56, 6, 'c'],
  [150, 268, 175, 38, 10, 's'], [145, 315, 175, 36, 10, 'd'], [140, 352, 170, 28, 10, 's'], [130, 387, 170, 40, 10, 'g'],
];
function buildSewage() {
  mats();
  const px = (cx, cy) => [SW_X + cx * SW_K, SW_Z + cy * SW_K], WATER = { d: '#1f2b27', g: '#4f8a38', c: '#59635e', s: '#a79f8d' };
  begin(groundY(6770, 2570));
  for (const [cx, cy, w, h, tilt, k] of SW) {
    const [x, z] = px(cx, cy), W = w * SW_K, H = h * SW_K, M = new THREE.Matrix4().makeRotationY(-tilt * Math.PI / 180).setPosition(x, 0, z), y = groundY(x, z) - 0.15;
    bx('flat', M, -W / 2 - 0.9, W / 2 + 0.9, y, y + 0.8, -H / 2 - 0.9, H / 2 + 0.9, { c: '#c4c0b4', noao: true });
    bx('flat', M, -W / 2, W / 2, y + 0.7, y + 0.82, -H / 2, H / 2, { c: WATER[k], noao: true });
  }
  for (const [cx, cy] of [[47, 75], [105, 88]]) {   // the two percolating filters
    const [x, z] = px(cx, cy), y = groundY(x, z) - 0.15;
    cyl('flat', 12.6, 12.6, 0.9, 12, { p: [x, y, z], c: '#b9b4a6', open: true, noao: true });
    cyl('flat', 11.4, 11.4, 0.05, 12, { p: [x, y + 0.88, z], c: '#e4e0d4', noao: true });
  }
  return end('Depuratore, Acqua dei Corsari');
}

// ---- Roccella station
const RS_P = [[4047.2, 3117.9], [4045.1, 3123.6], [4040.1, 3137.1], [4038.7, 3140.8], [4057.5, 3147.7], [4068.9, 3151.8], [4067.0, 3157.2], [4070.2, 3158.4], [4085.8, 3164.1], [4089.2, 3154.9], [4095.2, 3138.9], [4096.3, 3136.1], [4091.7, 3134.4], [4056.8, 3121.4]];
function buildRoccellaStation() {
  mats();
  defMat('oeCorrug', 64, 64, [2.4, 2], (g, w, h) => {
    g.fillStyle = '#a9b0ab'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(40,50,45,0.22)'; g.fillRect(x, 0, 1, h); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(x + 2, 0, 1, h); }
    noiseDots(g, w, h, 80, 1.6, 9821, ['rgba(60,60,50,0.12)']);
  });
  const y = Math.max(...RS_P.map(p => groundY(p[0], p[1])));
  begin(y);
  const c = RS_P.reduce((a, p) => [a[0] + p[0] / RS_P.length, a[1] + p[1] / RS_P.length], [0, 0]);
  prism('flat', RS_P, y - 0.5, y + 0.55, { c: '#9c9a92', noao: true });   // the platform
  for (let i = 0; i < RS_P.length; i++) {
    const a = RS_P[i], b = RS_P[(i + 1) % RS_P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L < 1.5) continue;
    const ux = dx / L, uz = dz / L, ang = Math.atan2(-uz, ux), M = new THREE.Matrix4().makeRotationY(ang).setPosition((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    const lo = Math.min(groundY(a[0], a[1]), groundY(b[0], b[1])) - 0.6;
    bx('flat', M, -L / 2, L / 2, lo, y + 1.05, -0.17, 0.17, { c: '#e9e6dc', noao: true });   // the white plinth
    bx('oeCorrug', M, -L / 2 + 0.15, L / 2 - 0.15, y + 1.05, y + 3.1, -0.06, 0.06);   // the panels between the posts
    const n = Math.max(1, Math.round(L / 3.4));
    for (let k = 0; k <= n; k++) cyl('flat', 0.13, 0.13, 4.45, 6, { p: [a[0] + ux * L * k / n, y + 0.5, a[1] + uz * L * k / n], c: '#1f5a3f', noao: true });
  }
  const R = RS_P.map(p => [c[0] + (p[0] - c[0]) * 1.045, c[1] + (p[1] - c[1]) * 1.045]);
  prism('flat', R, y + 4.55, y + 5.05, { c: '#27503c', noao: true });   // the deep flat roof, its fascia and underside the same dark green
  return end('Stazione di Roccella');
}

// ---- the small harbours of the Costa Sud (round 6, read off the Esri aerial: nothing here is seen from the road, the street photos along Via Messina Marine never face the water)
// Sant'Erasmo (Mapillary night photos 4324472447591940, 381029886745052, 260973975845833 on the quay: pale paved deck, a low white parapet lit from inside, small open boats on pontoons and stern-to the quay):
// two pontoons and the moored boats in the basin (the quay, its wall and parapet and the mole were already right in the streamed ground: a first try at a mole with rubble looked cruder than that and was dropped).
// Open blue, white and pale green boats, raised outboards and the
// hauled-out groups along the Bandita hard. Positions approximate.
// https://palermo.italiani.it/il-nuovo-look-del-porticciolo-di-santerasmo/
// https://www.robertolabarbera.it/images/articoli/porticciolo-bandita-palermo-2024.webp
const SKIFFS = [[2,'#faf6eb'],[0,'#e8ecff'],[2,'#b6ecea'],[1,'#f6eddf'],[2,'#fffcf1']];
function skiff(rn, x, y, z, yaw, len, motor) {
  const [coat,tint] = SKIFFS[Math.floor(rn()*SKIFFS.length)];
  moored(x,y,z,yaw,len,len*.34,coat,false,tint,motor);
}
function buildErasmo() {
  marinaPaint(); begin(0);
  const rn = RNG(6101);
  // The aerial dots were too imprecise at the two floating docks. Snap
  // those boats to berth axes and leave room for the outboard at the stern.
  for (const [x,z,u,v] of [[1556,211,1582,197],[1575,242,1603,228]]) {
    const L = Math.hypot(u-x,v-z), tx = (u-x)/L, tz = (v-z)/L;
    for (let i=0; i<6; i++) {
      const d = (i+.5)*L/6;
      walkway(x+tx*d,-.1,z+tz*d,Math.atan2(tx,tz),1.6,.45,L/6,false,i===0,i===5);
    }
    for (const [along,side,motor] of [[9,-1,true],[14,1,false],[19,-1,false],[23,1,true]]) {
      const len = 4+rn()*2, inset = (1.36+len/2)*side;
      const bx = x+tx*along-tz*inset, bz = z+tz*along+tx*inset;
      if (groundY(bx,bz) > .15) continue;
      skiff(rn,bx,-.12,bz,Math.atan2(-tz*side,tx*side),len,motor);
    }
  }
  // Bow to the stone quay near the cafe, then a few at anchor.
  for (let i=0; i<9; i++) {
    const x = 1500+i*5.6, z = 280.5+i%2*.6;
    if (groundY(x,z) <= .15) skiff(rn,x,-.12,z,Math.PI,4+rn()*2,i!==4);
  }
  for (const [x,z,yaw] of [[1501,289.5,.5],[1513,302,2.4],[1508,327,1.1],[1533,326,3.9],[1537,315,.2],[1548,327,5],[1548,314,2.9]]) {
    if (groundY(x,z) <= .15) skiff(rn,x,-.12,z,yaw,4+rn()*2,false);
  }
  return end("Porticciolo di Sant'Erasmo");
}
function buildBandita() {
  marinaPaint(); begin(0);
  const rn = RNG(6102);
  // Loose ranks down the hard. Separate each row by more than the full
  // hull length and reject steep or wet patches at either end of a hull.
  let n = 0;
  for (let row=0; row<5 && n<26; row++) for (let i=0; i<10 && n<26; i++) {
    const x = 4859+4.2*i+rn()*.7+[3,0,-4,3,0][row], z = 1911+row*8.5+rn()*2.3;
    const yaw = Math.PI-.18+(row%2)*.34+.36*(rn()-.5), len = 3.7+rn()*2.1;
    const a = groundY(x,z-len*.43), b = groundY(x,z+len*.43), g = groundY(x,z);
    const lo = Math.min(a,b,g), hi = Math.max(a,b,g);
    if (lo < .35 || hi > 3.5 || hi-lo > .32 || rn() < .2) continue;
    skiff(rn,x,lo+.15,z,yaw,len,false);
    n++;
  }
  return end('Porticciolo della Bandita');
}

export const OUT_EST = [
  { name: 'Stazione di Roccella', x: 4067, z: 3141, radius: 45, skipIds: ['w346035149'], walls: ringWalls(RS_P), build: buildRoccellaStation },
  { name: 'Deposito carburanti, Roccella', x: Math.round(DEPOT_C[0]), z: Math.round(DEPOT_C[1]), radius: 190, skipIds: [], walls: tankWalls(), build: buildDepot },
  { name: 'Palme, Roccella', x: 3910, z: 2880, radius: 90, skipIds: [], build: buildPalms },
  { name: 'Muro, Oreto', x: 1540, z: 3281, radius: 130, skipIds: ['w1560815549'], walls: ringWalls(OR_P), build: buildOreto },
  { name: 'Muro, Brancaccio autostrada', x: 4434, z: 3357, radius: 50, skipIds: ['w1463733334'], walls: ringWalls(TR_P), build: buildTrinacria },
  { name: 'Porticciolo di Sant\'Erasmo', x: 1560, z: 245, radius: 120, skipIds: [], build: buildErasmo },
  { name: 'Porticciolo della Bandita', x: 4900, z: 1925, radius: 80, skipIds: [], build: buildBandita },
  { name: 'Torre piezometrica, Brancaccio', x: 1909, z: 2490, radius: 20, skipIds: ['w80711238'], walls: wtWalls, build: buildTower },
];
