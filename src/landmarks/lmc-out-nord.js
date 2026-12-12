// Outskirts lane "nord" (12 Dec 2026): a few recognisable buildings of the north of Palermo that the tiles drew as generic blocks, built with the landmark kit (src/landmarks/lmc-kit.js).
// Footprints are the OSM ones as baked in the tiles. Photos were looked at only for shapes, colours and proportions (Wikimedia Commons unless said), nothing is copied:
//   Chiesa di San Giovanni Battista, Tommaso Natale (OSM w87015595): "Chiesa S. Giovanni Battista a Tommaso Natale.jpg" (the front: pediment over a plain entablature, four pilasters,
//     a big semicircular window over the door, two small arched niches, the clock tower on the left). The front is the short edge towards Piazza Tommaso Natale. Not seen: the sides and
//     the apse (plain plaster here), the door leaves, the interior; the heights are read from the photo and the OSM height (11.8 m).
//   Stazione di Tommaso Natale (w285440179): "Stazione Tommaso Natale - 2021 01.jpg", "Palermo - stazione di Tommaso Natale - 02.jpg" (yellow plaster, pink string courses and pink arched
//     hoods over the doors and the green shuttered windows, a pink eaves band). The lettering on the band is not drawn. Not seen: the platform side and the roof.
//   Torre 1 and torre 2 of Sferracavallo (w699195096, w699195095, 13 storeys, 42 m): Mapillary 219466336349714 (cream plaster, window ribbons, a glazed stair strip on one face, a crown). Only that one
//     view exists: the other faces and the arched window of the left-hand tower's top are not drawn.
//   Monument to Santi Cosma e Damiano on the little harbour of Sferracavallo (OSM node monument at -7505.6, -9213.1): "San cosma e san Damiano a Sferracavallo 2012.jpg", "Sferracavallo (8).jpg",
//     "Sferracavallo (40284431924).jpg": a white notched stele with rust coloured steel beams and a lamp bracket, the two bronze saints standing before it, on a stone base inside an iron railing.
//     Not seen: the back of the stele and its inscriptions.
import * as THREE from 'three';
import { PI, bx, box, cyl, sphere, panel, extrude, prism, gable, begin, end, defMat, frame, groundY, initShared, pairsOf, obb, noiseDots, streaks, RNG, rail, pyramid } from './lmc-kit.js';

const FP_CHURCH = [[-6438.3, -8088.0], [-6423.6, -8101.9], [-6419.3, -8102.8], [-6416.8, -8100.2], [-6416.8, -8097.4], [-6418.4, -8094.0], [-6431.8, -8080.7]];
const FP_STATION = [[-6409.6, -8238.8], [-6398.8, -8227.6], [-6399.6, -8226.9], [-6405.2, -8221.9], [-6415.8, -8232.8]];
const FP_TORRE1 = [[-7114.6, -8736.4], [-7114.5, -8734.5], [-7116.7, -8734.3], [-7116.7, -8732.0], [-7118.8, -8731.8], [-7118.6, -8723.7], [-7116.6, -8723.6], [-7116.5, -8721.3], [-7114.4, -8721.3], [-7114.3, -8719.6], [-7106.0, -8719.8], [-7106.0, -8721.7], [-7104.5, -8722.0], [-7104.6, -8724.4], [-7102.5, -8724.4], [-7102.8, -8732.4], [-7104.3, -8732.3], [-7104.4, -8734.8], [-7106.3, -8734.8], [-7106.5, -8736.5]];
const FP_TORRE2 = [[-7091.6, -8716.7], [-7090.2, -8715.2], [-7091.9, -8713.6], [-7090.2, -8711.9], [-7091.6, -8710.6], [-7085.5, -8704.7], [-7084.1, -8706.1], [-7082.3, -8704.6], [-7080.8, -8706.0], [-7079.8, -8704.9], [-7073.6, -8711.2], [-7075.1, -8712.6], [-7073.8, -8714.1], [-7075.5, -8715.4], [-7073.9, -8717.0], [-7079.8, -8722.5], [-7080.9, -8721.4], [-7082.7, -8722.7], [-7083.9, -8721.3], [-7085.7, -8722.9]];
const MON = [-7505.6, -9213.1];

const gOf = (P) => { let lo = 1e9, s = 0; for (const p of P) { const y = groundY(p[0], p[1]); lo = Math.min(lo, y); s += y; } return { lo, avg: s / P.length }; };

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  const grain = (g, w, h, n, seed, a = 0.07) => { const r = RNG(seed); for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(70,50,25,${a})` : `rgba(255,250,235,${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
  // ---- the church of Tommaso Natale ----
  defMat('onSand', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#d6b878'; g.fillRect(0, 0, w, h); grain(g, w, h, 500, 9801); });
  // the front of the nave, 6.8 m x 8.8 m on a 256 x 330 canvas (37.6 px a metre)
  defMat('onChFront', 256, 330, [6.8, 8.8], (g, w, h) => {
    const k = w / 6.8, Y = (m) => h - m * k, X = (m) => m * k;
    g.fillStyle = '#d6b878'; g.fillRect(0, 0, w, h); grain(g, w, h, 900, 9802);
    const cream = '#ecdcae', shade = 'rgba(80,55,25,0.28)';
    g.fillStyle = '#b79a62'; g.fillRect(0, Y(0.7), w, 0.7 * k);                                 // plinth
    for (const x of [0.15, 1.55, 4.65, 6.05]) { g.fillStyle = cream; g.fillRect(X(x), Y(7.6), 0.6 * k, 6.9 * k); g.fillStyle = shade; g.fillRect(X(x + 0.6), Y(7.6), 2, 6.9 * k); }   // four pilasters
    g.fillStyle = cream; g.fillRect(0, Y(8.8), w, 1.2 * k); g.fillStyle = shade; g.fillRect(0, Y(7.6), w, 2); g.fillRect(0, Y(8.3), w, 2);   // entablature
    const arch = (cx, y0, wd, hh, fill) => { g.beginPath(); g.moveTo(X(cx - wd / 2), Y(y0)); g.lineTo(X(cx - wd / 2), Y(y0 + hh - wd / 2)); g.arc(X(cx), Y(y0 + hh - wd / 2), wd / 2 * k, PI, 0); g.lineTo(X(cx + wd / 2), Y(y0)); g.closePath(); g.fillStyle = fill; g.fill(); };
    arch(3.4, 0.7, 2.0, 3.6, cream); arch(3.4, 0.7, 1.5, 3.2, '#3d3a2c');                          // the door, its surround and the dark leaves
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(X(3.4) - 1, Y(3.4), 2, 2.7 * k);
    for (const x of [0.9, 5.9]) { arch(x, 1.3, 0.95, 2.1, cream); arch(x, 1.4, 0.6, 1.8, '#c9c3b4'); g.fillStyle = '#efece2'; g.fillRect(X(x) - 3, Y(2.5), 6, 1.1 * k); }   // the two niches with a white statue
    g.fillStyle = cream; g.beginPath(); g.arc(X(3.4), Y(5.1), 1.7 * k, PI, 0); g.lineTo(X(5.1), Y(5.1)); g.lineTo(X(1.7), Y(5.1)); g.fill(); g.fillRect(X(1.7), Y(5.1), 3.4 * k, 0.25 * k);
    g.fillStyle = '#2f3438'; g.beginPath(); g.arc(X(3.4), Y(5.2), 1.42 * k, PI, 0); g.fill(); g.fillRect(X(1.98), Y(5.25), 2.84 * k, 0.12 * k);   // the semicircular window
    g.strokeStyle = 'rgba(220,225,230,0.55)'; g.lineWidth = 2; for (let a = 1; a < 6; a++) { g.beginPath(); g.moveTo(X(3.4), Y(5.2)); g.lineTo(X(3.4 + Math.cos(PI * a / 6) * 1.42), Y(5.2 + Math.sin(PI * a / 6) * 1.42)); g.stroke(); }
    streaks(g, w, h, 18, 9803, 0.1, 80);
  });
  defMat('onChClock', 128, 64, [1, 1], (g, w, h) => {
    g.fillStyle = '#d6b878'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2efe4'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); g.strokeStyle = '#3a3530'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(32, 32); g.lineTo(32, 14); g.moveTo(32, 32); g.lineTo(44, 38); g.stroke();
    g.fillStyle = '#ecdcae'; g.fillRect(70, 12, 40, 52); g.fillStyle = '#2d2a24'; g.beginPath(); g.moveTo(76, 64); g.lineTo(76, 30); g.arc(90, 30, 14, PI, 0); g.lineTo(104, 64); g.fill();   // the belfry opening
  });
  defMat('onCream', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = '#ecdcae'; g.fillRect(0, 0, w, h); grain(g, w, h, 150, 9804, 0.05); });
  // ---- the station ----
  const pink = '#cf8f95', yel = '#e6cb86';
  const hood = (g, cx, y0, wd, ht, W, H) => { g.fillStyle = pink; g.beginPath(); g.moveTo(cx - wd / 2 - 7, y0); g.lineTo(cx - wd / 2 - 7, y0 - ht + wd / 2); g.arc(cx, y0 - ht + wd / 2, wd / 2 + 7, PI, 0); g.lineTo(cx + wd / 2 + 7, y0); g.closePath(); g.fill(); };
  // ground floor: a tall arched white metal door every 3.6 m under a pink hood
  defMat('onStG', 128, 128, [3.6, 4.4], (g, w, h) => {
    g.fillStyle = yel; g.fillRect(0, 0, w, h); grain(g, w, h, 300, 9805);
    hood(g, 64, h, 34, 82, w, h); g.fillStyle = '#e9e8e2'; g.beginPath(); g.moveTo(47, h); g.lineTo(47, h - 66); g.arc(64, h - 66, 17, PI, 0); g.lineTo(81, h); g.fill();
    g.fillStyle = 'rgba(80,70,60,0.35)'; g.fillRect(63, h - 83, 2, 83); g.fillStyle = pink; g.fillRect(0, 0, w, 7);
  });
  // first floor: a window with green shutters under a pink arched hood
  defMat('onStU', 128, 128, [3.6, 4.4], (g, w, h) => {
    g.fillStyle = yel; g.fillRect(0, 0, w, h); grain(g, w, h, 300, 9806);
    hood(g, 64, 96, 28, 64, w, h); g.fillStyle = '#2f6a44'; g.beginPath(); g.moveTo(50, 96); g.lineTo(50, 50); g.arc(64, 50, 14, PI, 0); g.lineTo(78, 96); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 54; y < 96; y += 5) g.fillRect(50, y, 28, 1); g.fillRect(63, 36, 2, 60);
    g.fillStyle = pink; g.fillRect(0, h - 7, w, 7); g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, w, 2);
  });
  defMat('onPink', 32, 32, [2, 2], (g, w, h) => { g.fillStyle = pink; g.fillRect(0, 0, w, h); grain(g, w, h, 40, 9807, 0.06); });
  // ---- the towers of Sferracavallo: cream plaster, a window ribbon and a balcony slab on every storey (one tile is a bay of 4 m, a storey of 3.2 m) ----
  defMat('onTower', 128, 128, [4, 3.2], (g, w, h) => {
    g.fillStyle = '#ddd2a3'; g.fillRect(0, 0, w, h); grain(g, w, h, 500, 9808, 0.06);
    g.fillStyle = '#c9bd8d'; g.fillRect(0, h - 10, w, 10); g.fillStyle = 'rgba(60,50,30,0.3)'; g.fillRect(0, h - 10, w, 2);   // the balcony slab edge
    for (const x of [18, 78]) { g.fillStyle = '#4b5258'; g.fillRect(x, 22, 32, 62); g.fillStyle = 'rgba(190,210,225,0.22)'; g.fillRect(x + 3, 25, 12, 56); g.fillStyle = 'rgba(20,20,20,0.5)'; g.fillRect(x + 15, 22, 2, 62); g.fillStyle = '#3a3a3a'; g.fillRect(x - 2, 84, 36, 3); }
  });
  defMat('onTowerTop', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = '#efe9d4'; g.fillRect(0, 0, w, h); grain(g, w, h, 100, 9809, 0.05); });
  // ---- the monument of Santi Cosma e Damiano ----
  defMat('onStele', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 9810, ['rgba(110,100,85,0.12)', 'rgba(255,255,250,0.15)']); streaks(g, w, h, 8, 9811, 0.08, 50); });
  defMat('onRust', 64, 64, [2, 2], (g, w, h) => { g.fillStyle = '#7e4a34'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 200, 2, 9812, ['rgba(40,20,10,0.25)', 'rgba(170,100,60,0.2)']); });
  defMat('onBronze', 32, 32, [1, 1], (g, w, h) => { g.fillStyle = '#7b4a2e'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 60, 1.5, 9813, ['rgba(30,15,5,0.3)', 'rgba(190,120,70,0.25)']); });
}

// ---------------------------------------------------------------------------------------------
// Chiesa di San Giovanni Battista
// ---------------------------------------------------------------------------------------------
function buildChurch() {
  mats();
  const P = FP_CHURCH, g = gOf(P), y0 = g.lo - 0.4, yE = g.avg + 8.8, ob = obb(P);
  begin(g.lo);
  prism('onSand', P, y0, yE);
  // the front wall: edge P6 -> P0 (9.8 m), outward normal towards the piazza
  const a = P[6], b = P[0], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez), nx = -0.747, nz = 0.665;
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, F = frame(mx, g.avg, mz, nx, nz), half = L / 2;
  const xN0 = -1.9, xN1 = half;                                                              // the nave's front, right of the tower
  panel('onChFront', xN1 - xN0, 8.8, { M: F, p: [(xN0 + xN1) / 2, 0, 0.03], uvk: [1, 1] });
  // the pediment and the roof of the nave, the ridge along the church
  const cx = ob.cx, cz = ob.cz, Mr = frame(cx, yE, cz, nx, nz), wN = 7.2;
  gable('tile', 'onSand', Mr, wN + 1.2, ob.w - 0.4, 0, 2.6, { ov: 0.35, wc: '#ffffff' });
  // cornice along the raking edges of the front pediment and the eaves
  for (const sg of [-1, 1]) { const run = (wN + 1.2) / 2 + 0.35, rise = 2.6, len = Math.hypot(run, rise), ang = Math.atan2(rise, run); box('onCream', len, 0.3, 0.5, { M: Mr, p: [sg * run / 2, 1.3, ob.w / 2 - 0.1], rz: -sg * ang, noao: true }); }
  bx('onCream', F, -half - 0.1, half + 0.1, 8.55, 8.95, -0.1, 0.5, { noao: true });
  // the tower, left of the front: a plain shaft with a clock under a belfry, a small pyramid roof and a cross
  const tw0 = -half, tw1 = xN0 - 0.05, tcx = (tw0 + tw1) / 2, tH = 15.8;
  bx('onSand', F, tw0, tw1, 8.7, tH, -3.1, 0.02);
  bx('onCream', F, tw0 - 0.1, tw1 + 0.1, tH - 0.4, tH + 0.2, -3.2, 0.12, { noao: true });
  panel('onChClock', 1.8, 1.8, { M: F, p: [tcx, 10.6, 0.06], uvk: [0.5, 1], uvo: [0, 0] });
  panel('onChClock', 1.5, 2.4, { M: F, p: [tcx, 12.5, 0.06], uvk: [0.31, 0.8], uvo: [0.55, 0.1] });
  pyramid('tile', tw1 - tw0 + 0.2, 3.3, 1.6, { M: F, p: [tcx, tH + 0.2, -1.55] });
  bx('onCream', F, tcx - 0.05, tcx + 0.05, tH + 1.7, tH + 2.9, -1.6, -1.5, { noao: true }); bx('onCream', F, tcx - 0.4, tcx + 0.4, tH + 2.3, tH + 2.4, -1.6, -1.5, { noao: true });
  // the cross on the pediment
  bx('onCream', Mr, -0.06, 0.06, 2.6 + 0.0, 3.9, ob.w / 2 - 0.2, ob.w / 2 - 0.1, { noao: true }); bx('onCream', Mr, -0.4, 0.4, 3.3, 3.4, ob.w / 2 - 0.2, ob.w / 2 - 0.1, { noao: true });
  const o = end('Chiesa di San Giovanni Battista (Tommaso Natale)');
  o.userData.solids = [[P.flat(), null, yE + 2.6]];
  return o;
}

// ---------------------------------------------------------------------------------------------
// Stazione di Tommaso Natale
// ---------------------------------------------------------------------------------------------
function buildStation() {
  mats();
  const P = FP_STATION, g = gOf(P), y0 = g.lo - 0.4, yM = g.avg + 4.4, yE = g.avg + 8.8, ob = obb(P);
  begin(g.lo);
  prism('onStG', P, y0, yM, { uvo: [0, -g.avg / 4.4] });   // (the tile starts at the foot of each floor)
  prism('onStU', P, yM, yE, { uvo: [0, -yM / 4.4] });
  // pink eaves band and a shallow roof along the long axis
  const M = frame(ob.cx, yE, ob.cz, ob.ux, ob.uz);
  bx('onPink', M, -ob.d / 2 - 0.5, ob.d / 2 + 0.5, -0.1, 0.5, -ob.w / 2 - 0.45, ob.w / 2 + 0.45, { noao: true });
  gable('tile', 'onStU', M, ob.d - 0.2, ob.w - 0.3, 0.4, 1.3, { ov: 0.3 });
  const o = end('Stazione di Tommaso Natale');
  o.userData.solids = [[P.flat(), null, yE + 1.7]];
  return o;
}

// ---------------------------------------------------------------------------------------------
// The two towers of Sferracavallo
// ---------------------------------------------------------------------------------------------
function buildTowers() {
  mats();
  const g1 = gOf(FP_TORRE1), g2 = gOf(FP_TORRE2);
  begin(Math.min(g1.lo, g2.lo));
  const sol = [];
  for (const [P, g] of [[FP_TORRE1, g1], [FP_TORRE2, g2]]) {
    const yT = g.avg + 41.6;   // 13 storeys of 3.2 m
    prism('onTower', P, g.lo - 0.4, yT, { uvo: [0, -g.avg / 3.2] });
    prism('onTowerTop', P, yT, yT + 0.9);   // the crown: a plain band
    const ob = obb(P), M = frame(ob.cx, yT + 0.9, ob.cz, ob.ux, ob.uz);
    prism('flat', P, yT + 0.9, yT + 1.0, { c: '#9a958c' });
    bx('onTowerTop', M, -2.6, 2.6, 0, 2.6, -1.8, 1.8, { c: '#e6dfc9' });   // the lift and stair house
    cyl('flat', 0.9, 0.9, 1.6, 8, { M, p: [ob.w * 0.25, 0, ob.d * 0.2], c: '#b9bbb8' });
    sol.push([P.flat(), null, yT + 1.0]);
  }
  const o = end('Torri di Sferracavallo');
  o.userData.solids = sol;
  return o;
}

// ---------------------------------------------------------------------------------------------
// The monument of Santi Cosma e Damiano
// ---------------------------------------------------------------------------------------------
function buildMonument() {
  mats();
  const gy = groundY(MON[0], MON[1]);
  begin(gy);
  const nx = 0.3, nz = 0.954, F = frame(MON[0], gy, MON[1], nx, nz);
  bx('stone', F, -2.3, 2.3, -0.5, 0.7, -1.6, 1.6, { c: '#b8b0a2' });   // the base
  // the stele: two stepped towers either side of a notch with the star-cross, in white
  const S = (x0, x1, y1) => bx('onStele', F, x0, x1, 0.7, y1, -0.5, 0.5);
  S(-1.6, 1.3, 3.6); S(-1.6, -0.9, 5.6); S(-0.9, -0.3, 5.0); S(-0.1, 1.3, 5.2); S(0.5, 1.3, 6.2); S(0.9, 1.3, 6.5);
  bx('onRust', F, -2.1, -1.0, 3.9, 4.2, -0.2, 0.9); bx('onRust', F, -2.1, -1.0, 2.9, 3.2, -0.2, 0.9);   // the rust beams that stand out on the left, with the lamp
  bx('onRust', F, 0.8, 1.9, 4.0, 4.3, -0.2, 0.9); bx('onRust', F, 1.7, 2.0, 2.4, 5.3, 0.0, 0.5);
  bx('flat', F, -1.35, -1.15, 2.2, 2.7, 0.5, 0.75, { c: '#2a2a2a' });
  // the cross in the notch
  bx('onRust', F, -0.04, 0.04, 3.9, 5.1, 0.5, 0.55); bx('onRust', F, -0.6, 0.6, 4.5, 4.58, 0.5, 0.55);
  // the two bronze saints: robed figures about 2.2 m high
  for (const x of [-0.55, 0.45]) { cyl('onBronze', 0.3, 0.45, 1.5, 8, { M: F, p: [x, 0.7, 0.95], c: '#6a4a38' }); cyl('onBronze', 0.3, 0.3, 0.25, 8, { M: F, p: [x, 2.1, 0.95], c: '#6a4a38' }); sphere('onBronze', 0.26, { M: F, p: [x, 2.55, 0.95], seg: 8, c: '#6a4a38' }); }
  // the iron railing in front: posts every 1.6 m with a top rail
  for (let x = -2.2; x <= 2.21; x += 1.1) cyl('flat', 0.03, 0.03, 1.15, 5, { M: F, p: [x, 0.0, 1.9], c: '#2c2c2c', noao: true });
  bx('flat', F, -2.25, 2.25, 1.05, 1.12, 1.87, 1.93, { c: '#2c2c2c', noao: true });
  const o = end('Monumento ai Santi Cosma e Damiano (Sferracavallo)');
  return o;
}

export const OUT_NORD = [
  { name: 'Chiesa di San Giovanni Battista (Tommaso Natale)', x: -6428, z: -8091, radius: 40, skipIds: ['w87015595'], build: buildChurch },
  { name: 'Stazione di Tommaso Natale', x: -6407, z: -8230, radius: 30, skipIds: ['w285440179'], build: buildStation },
  { name: 'Torri di Sferracavallo', x: -7098, z: -8722, radius: 50, skipIds: ['w699195095', 'w699195096'], build: buildTowers },
  { name: 'Monumento ai Santi Cosma e Damiano (Sferracavallo)', x: MON[0], z: MON[1], radius: 20, skipIds: [], build: buildMonument },
];
