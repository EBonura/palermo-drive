// The west of the city, outskirts pass of 12 Dec 2026 (lane "ovest"): buildings the tiles draw as tall residential blocks because their height is only the generic estimate,
// where street photos show something else. Each replaces the generic building on its own OSM footprint (read from the tiles) and is built in code with the landmark kit
// (src/landmarks/lmc-kit.js); the heights are also in src/city/height-fix-ovest.js so the low-detail ring agrees.
//   1. The long school block on the Viale at Noce (w243920718, 7,978 m2, generic 18 m): two storeys, about 8.6 m, ribbon windows in groups under a pale parapet band, buff plaster.
//      Photos (Mapillary, 2024): 1766975913832322, 1829550224217199, 373708542290520, 457218180113643, 736434008701023 (the building seen across the Viale behind a row of trees).
//      Not verified: the colour of the long sides away from the road, the exact count of window bays, the courtyard side.
//   2. The AMAT depot on Via Roccazzo (w197367306, 4,704 m2, generic 21.4 m): a long hall of about 11.5 m, dark slate-grey plinth wall, beige-grey cladding above with a ribbon of windows
//      in dark red frames, and at the west end the faceted red and black glazed prow that stands out over the corner of the road, with a red cap.
//      Photos: 570010243968341, 494981428613172 (Mapillary). Not verified: the south and east faces, the roof, the height to the metre (read from the ribbon's proportions).
//   3. PalaMangano (w279171720, 49 m x 49 m, survey eave 14.5 m, drawn as a flat box): a sports hall under a dark green double-pitched roof with the ridge east-west, pale stepped bays against the west wall.
//      Source: Esri World Imagery aerial only (roof shape, its green, the white bays); Mapillary passes along the Viale show no part of the hall. Not verified: wall colour and windows, the pitch (read from the light on the two slopes).
//   4. San Gabriele Arcangelo (w279323827; the OSM outline is shifted off the real roof): a cream nave under a pale low-pitched roof, a lower front block, a red dome on a drum to the north and one to the west.
//      Source: Esri aerial only, outlines read off the picture (about 0.12 m a pixel). Not verified: any facade, the height of the domes.
//   5. Chiesa di Santa Maria della Pace, "Pace e Bene" (w747164879): ochre plaster, west front with pilasters, an entablature, a low pediment, two tall round-arched windows and a round-arched door, a red tiled roof, a taller plain block behind.
//      Photos (Mapillary): 773921096641806, 214437560158612 (from the west across the square). Not verified: the east end, the side walls; the iron lettering and cross are not drawn.
import * as THREE from 'three';
import { PI, bx, box, prism, defMat, groundY, initShared, begin, end, RNG, noiseDots, streaks, panel, gable, frame, obb, sphere, cyl, groundRange } from './lmc-kit.js';

const FP_NOCE = [[-2512.5,8.9],[-2445.0,-1.7],[-2422.4,-33.6],[-2463.7,-65.1],[-2453.0,-80.1],[-2431.2,-83.3],[-2434.2,-103.6],[-2522.8,-89.4],[-2521.8,-83.1],[-2527.3,-82.3],[-2525.3,-70.2]];
// the AMAT depot split in its long body and the prow at the west end (the outline of w197367306 as baked)
const AMAT_BODY = [[-5516.8,-1079.8],[-5416.8,-1083.1],[-5416.2,-1067.1],[-5415.9,-1058.1],[-5415.7,-1051.1],[-5415.6,-1047.7],[-5415.5,-1044.0],[-5415.4,-1041.0],[-5415.3,-1037.7],[-5516.4,-1034.7],[-5516.2,-1050.1]];
const AMAT_PROW = [[-5516.4,-1034.7],[-5526.4,-1034.4],[-5526.5,-1049.9],[-5516.2,-1050.1]];

const NOCE_H = 8.6, AMAT_H = 11.5;
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // Noce school: 14 m x 8.6 m per tile, buff plaster, two rows of ribbon windows in groups, a pale band at the top
  defMat('ovNoce', 256, 160, [14, NOCE_H], (g, w, h) => {
    const X = m => m / 14 * w, Y = m => h - m / NOCE_H * h;
    g.fillStyle = '#cdb98c'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 2, 7411, ['rgba(120,90,50,0.10)', 'rgba(255,248,225,0.10)']);
    g.fillStyle = '#e6dcc2'; g.fillRect(0, Y(NOCE_H), w, Y(NOCE_H - 0.9) - Y(NOCE_H));   // the pale band under the roof edge
    g.fillStyle = '#b9a578'; g.fillRect(0, Y(4.55), w, Y(4.35) - Y(4.55));               // the string course between the floors
    for (const [y0, y1] of [[1.0, 2.9], [5.0, 6.9]]) for (let x = 0.3; x < 14; x += 3.5) {
      g.fillStyle = '#efe7d0'; g.fillRect(X(x - 0.1), Y(y1 + 0.1), X(3.0 + 0.2), Y(y0 - 0.1) - Y(y1 + 0.1));
      g.fillStyle = '#3a4650'; g.fillRect(X(x), Y(y1), X(3.0), Y(y0) - Y(y1));
      g.fillStyle = 'rgba(190,215,235,0.25)'; g.fillRect(X(x), Y(y1), X(3.0), (Y(y0) - Y(y1)) * 0.4);
      g.fillStyle = '#efe7d0'; for (let k = 1; k < 3; k++) g.fillRect(X(x + k * 1.0) - 1, Y(y1), 2, Y(y0) - Y(y1));
    }
    const r = RNG(7412); for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(60,45,25,0.08)'; g.fillRect(r() * w, r() * h * 0.7, 2 + r() * 3, h * (0.1 + r() * 0.25)); }
  });
  // AMAT hall: 24 m x 11.5 m per tile; slate plinth 4.3 m, beige-grey panels with a joint every 1.2 m, a ribbon of windows in dark red frames
  defMat('ovAmat', 512, 256, [24, AMAT_H], (g, w, h) => {
    const X = m => m / 24 * w, Y = m => h - m / AMAT_H * h;
    g.fillStyle = '#b9b09b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5f666d'; g.fillRect(0, Y(4.3), w, h - Y(4.3));
    g.fillStyle = 'rgba(40,44,48,0.28)'; for (let x = 0; x < 24; x += 3) g.fillRect(X(x), Y(4.3), 1.5, h - Y(4.3));   // the plinth's joints
    g.fillStyle = 'rgba(70,60,45,0.14)'; for (let x = 0; x < 24; x += 1.2) g.fillRect(X(x), 0, 1, Y(4.3));             // the cladding's joints
    g.fillStyle = '#8d8672'; g.fillRect(0, Y(4.55), w, Y(4.3) - Y(4.55));
    g.fillStyle = '#6e2a2a'; g.fillRect(0, Y(9.0), w, Y(6.7) - Y(9.0));      // the dark red frame of the ribbon
    g.fillStyle = '#2d3a44'; g.fillRect(0, Y(8.8), w, Y(6.9) - Y(8.8));      // the glass
    g.fillStyle = 'rgba(170,195,215,0.22)'; g.fillRect(0, Y(8.8), w, (Y(6.9) - Y(8.8)) * 0.4);
    g.fillStyle = '#6e2a2a'; for (let x = 0; x < 24; x += 1.6) g.fillRect(X(x), Y(8.8), 3, Y(6.9) - Y(8.8));   // mullions
    g.fillStyle = '#8d8672'; g.fillRect(0, Y(AMAT_H), w, Y(AMAT_H - 0.5) - Y(AMAT_H));
    noiseDots(g, w, h, 900, 2, 7421, ['rgba(60,50,35,0.07)', 'rgba(255,250,235,0.06)']);
  });
  // the prow: dark glass in a red grid, facets suggested by a diagonal glint
  defMat('ovProw', 128, 128, [5, 5], (g, w, h) => {
    g.fillStyle = '#2a1d22'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(190,80,70,0.55)'); gr.addColorStop(0.5, 'rgba(30,20,25,0)'); gr.addColorStop(1, 'rgba(150,60,55,0.4)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8c2d2b'; for (let k = 0; k <= 4; k++) { g.fillRect(k * w / 4 - 1.5, 0, 3, h); g.fillRect(0, k * h / 4 - 1.5, w, 3); }
  }, { roughness: 0.35 });
  // PalaMangano: pale grey panel wall 24 x 14.5 m, a darker plinth, vertical joints; and the dark green ribbed roof
  defMat('owHall', 256, 160, [24, 14.5], (g, w, h) => {
    g.fillStyle = '#d9d6cc'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 2, 7501, ['rgba(90,85,70,0.10)', 'rgba(255,255,250,0.10)']);
    g.fillStyle = 'rgba(70,66,55,0.18)'; for (let x = 0; x < w; x += w / 20) g.fillRect(x, 0, 1.5, h);
    g.fillStyle = '#9d9a90'; g.fillRect(0, h * 0.9, w, h * 0.1); g.fillStyle = '#b8b5aa'; g.fillRect(0, h * 0.04, w, 5);
  });
  defMat('owGreen', 128, 128, [8, 8], (g, w, h) => {
    g.fillStyle = '#44563f'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 7502, ['rgba(20,35,20,0.20)', 'rgba(140,165,120,0.12)']);
    g.fillStyle = 'rgba(15,30,15,0.28)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1.5, h);
  });
  // San Gabriele: cream plaster with a few narrow windows, 8 m tile; a pale roof; red dome tile
  defMat('owCream', 128, 128, [8, 8], (g, w, h) => {
    g.fillStyle = '#e3d8c2'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 400, 2, 7503, ['rgba(110,90,60,0.10)', 'rgba(255,250,235,0.12)']);
    for (const x of [64]) { g.fillStyle = '#efe7d3'; g.fillRect(x - 15, 30, 30, 70); g.beginPath(); g.arc(x, 30, 15, PI, 0); g.fill();   // a tall arched window every 8 m, pale surround
      g.fillStyle = '#39414a'; g.fillRect(x - 11, 32, 22, 66); g.beginPath(); g.arc(x, 32, 11, PI, 0); g.fill(); g.fillStyle = '#efe7d3'; g.fillRect(x - 1, 22, 2, 76); }
    g.fillStyle = 'rgba(70,55,35,0.10)'; for (let i = 0; i < 6; i++) g.fillRect((i * 23 + 7) % w, 0, 3, h * 0.6);
  });
  defMat('owPaleRoof', 64, 64, [6, 6], (g, w, h) => { g.fillStyle = '#dcd8cd'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 160, 2, 7504, ['rgba(80,80,70,0.14)', 'rgba(255,255,255,0.12)']); g.fillStyle = 'rgba(70,70,60,0.12)'; for (let x = 0; x < w; x += 10) g.fillRect(x, 0, 1, h); });
  defMat('owDome', 64, 64, [4, 4], (g, w, h) => { g.fillStyle = '#b9553b'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 160, 2, 7505, ['rgba(70,25,15,0.22)', 'rgba(230,140,100,0.15)']); g.fillStyle = 'rgba(60,20,10,0.25)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1.5, h); });
  // Pace e Bene: ochre plaster 20 x 12.9 m west front; the plain sides in the same plaster
  defMat('owOchre', 128, 128, [8, 8], (g, w, h) => { g.fillStyle = '#c09a5c'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 2, 7506, ['rgba(110,70,30,0.12)', 'rgba(240,215,160,0.14)']); streaks(g, w, h, 8, 7507, 0.08, 40, '70,45,20'); });
  defMat('owPace', 512, 308, [20.3, 12.2], (g, w, h) => {
    const X = m => m / 20.3 * w, Y = m => h - m / 12.2 * h;
    g.fillStyle = '#c09a5c'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 1200, 2, 7508, ['rgba(110,70,30,0.12)', 'rgba(240,215,160,0.14)']);
    g.fillStyle = '#d6b27a'; for (const c of [0.5, 5.4, 10, 14.6, 19.5]) g.fillRect(X(c - 0.45), Y(11.2), X(0.9), Y(0) - Y(11.2));   // pilasters
    g.fillStyle = '#d6b27a'; g.fillRect(0, Y(12.2), w, Y(11.2) - Y(12.2)); g.fillStyle = 'rgba(60,40,15,0.3)'; g.fillRect(0, Y(11.2), w, 3);   // entablature
    g.fillStyle = '#d6b27a'; g.fillRect(0, Y(5.0), w, Y(4.8) - Y(5.0));   // string course
    for (const cx of [2.9, 17.1]) {   // two tall arched windows, shuttered dark
      g.fillStyle = '#d6b27a'; g.fillRect(X(cx - 1.3), Y(10.4), X(2.6), Y(5.6) - Y(10.4)); g.fillStyle = '#3b2a22';
      g.fillRect(X(cx - 1.0), Y(9.4), X(2.0), Y(6.0) - Y(9.4)); g.beginPath(); g.arc(X(cx), Y(9.4), X(1.0), PI, 0); g.fill();
    }
    g.fillStyle = '#d6b27a'; g.fillRect(X(10 - 1.5), Y(4.6), X(3.0), Y(0) - Y(4.6));   // door frame, arched, a wooden leaf
    g.fillStyle = '#6a4326'; g.fillRect(X(10 - 1.1), Y(3.2), X(2.2), Y(0) - Y(3.2)); g.beginPath(); g.arc(X(10), Y(3.2), X(1.1), PI, 0); g.fill();
    g.fillStyle = 'rgba(60,40,15,0.2)'; g.fillRect(0, Y(0.5), w, Y(0) - Y(0.5));
  });
  defMat('ovRoof', 64, 64, [6, 6], (g, w, h) => { g.fillStyle = '#8d8d88'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 160, 2, 7431, ['rgba(60,60,55,0.18)', 'rgba(230,230,225,0.12)']); });
}

// a footprint stood on the ground as it is: walls from the highest ground under it (a plinth down to the lowest), a flat roof with a parapet course
function block(wallKey, tmY, pts, H, o = {}) {
  let hi = -1e9, lo = 1e9;
  for (const p of pts) { const y = groundY(p[0], p[1]); hi = Math.max(hi, y); lo = Math.min(lo, y); }
  const y0 = hi - 0.1;
  if (y0 - lo > 0.15) prism('stone', pts, lo - 0.3, y0 + 0.05, { c: o.plinth || '#9a9283' });
  prism(wallKey, pts, y0, y0 + H, { uvo: [0, -y0 / tmY], c: o.tint });
  prism('ovRoof', pts, y0 + H, y0 + H + 0.18, {});
  for (let i = 0; i < pts.length; i++) {   // the parapet course on every edge
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.8) continue;
    const uz = dz / l, ux = dx / l, t = Math.atan2(-uz, ux);   // rotationY(t) sends local +x to (cos t, -sin t) = the edge direction
    const M = new THREE.Matrix4().makeRotationY(t).setPosition((a[0] + b[0]) / 2, y0 + H, (a[1] + b[1]) / 2);
    bx('ovRoof', M, -l / 2, l / 2, 0, o.parapet || 0.5, -0.12, 0.12, { c: o.cap || '#bdb7aa' });
  }
  return { y0, lo, hi };
}

function buildNoce() {
  mats();
  const g0 = FP_NOCE.reduce((m, p) => Math.min(m, groundY(p[0], p[1])), 1e9);
  begin(g0);
  block('ovNoce', NOCE_H, FP_NOCE, NOCE_H, { cap: '#e6dcc2', parapet: 0.35 });
  return end('Scuola a Noce');
}

function buildAmat() {
  mats();
  const all = AMAT_BODY.concat(AMAT_PROW), g0 = all.reduce((m, p) => Math.min(m, groundY(p[0], p[1])), 1e9);
  begin(g0);
  block('ovAmat', AMAT_H, AMAT_BODY, AMAT_H, { cap: '#8d8672', parapet: 0.5, plinth: '#7c7f80' });
  // the prow: a glazed block at the west end, its top a little higher, under a red cap; the north and west faces are the glass
  let hi = -1e9, lo = 1e9; for (const p of AMAT_PROW) { const y = groundY(p[0], p[1]); hi = Math.max(hi, y); lo = Math.min(lo, y); }
  const y0 = hi - 0.1;
  if (y0 - lo > 0.15) prism('stone', AMAT_PROW, lo - 0.3, y0 + 0.05, { c: '#7c7f80' });
  prism('ovProw', AMAT_PROW, y0, y0 + AMAT_H + 1.0, {});
  prism('flat', AMAT_PROW, y0 + AMAT_H + 1.0, y0 + AMAT_H + 1.9, { c: '#9a2f2a' });
  return end('Deposito AMAT');
}

const FP_PALA = [[-4411.8,-1366.9],[-4409.2,-1317.9],[-4457.6,-1315.4],[-4460.1,-1364.4]];
const FP_PACE = [[-1926.0,432.3],[-1907.5,427.0],[-1905.6,433.5],[-1891.7,429.5],[-1889.1,438.5],[-1891.8,439.3],[-1890.7,443.2],[-1902.2,446.5],[-1920.3,451.8]];
const SGX = (px, py) => [-2992 + (px - 280) * 0.1214, -250 + (py - 280) * 0.1214];
const FP_SGN = [[262,122],[436,150],[330,415],[158,372]].map(q => SGX(...q)), FP_SGF = [[135,376],[335,420],[305,487],[142,442]].map(q => SGX(...q));
const norm2 = (x, z) => { const l = Math.hypot(x, z); return [x / l, z / l]; };
// walls of a footprint on sloping ground: a stone plinth down to the lowest point, the plastered walls from the highest
function walls(key, tm, pts, H, o = {}) {
  const gr = groundRange(pts), y0 = gr.hi - 0.1;
  if (y0 - gr.lo > 0.15) prism('stone', pts, gr.lo - 0.3, y0 + 0.05, { c: o.plinth || '#9a9283' });
  prism(key, pts, y0, y0 + H, { uvo: [0, -y0 / tm], c: o.tint });
  return y0;
}

function buildPala() {
  mats();
  const P = FP_PALA, gr = groundRange(P); begin(gr.lo);
  const H = 14.5, y0 = walls('owHall', 14.5, P, H, { plinth: '#8f8c83' });
  const e = norm2(P[1][0] - P[2][0], P[1][1] - P[2][1]), cx = P.reduce((a, q) => a + q[0], 0) / 4, cz = P.reduce((a, q) => a + q[1], 0) / 4;
  const R = frame(cx, y0 + H, cz, e[0], e[1]);   // local z runs east, so the ridge does
  gable('owGreen', 'owHall', R, 49.0, 48.6, 0, 3.0, { ov: 0.5, wc: '#d9d6cc' });
  // the pale bays against the west wall
  const a = P[3], b = P[2], W = frame((a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, -e[1] * 0 - 1, 0);
  for (let k = -3; k <= 3; k++) bx('owHall', W, k * 7 - 2.4, k * 7 + 2.4, 0, 10.5 - Math.abs(k) * 0.4, 0, 2.2, { c: '#efece1' });
  const o = end('PalaMangano');
  o.userData.solids = [[P.flat(), null, y0 + H + 3.0]];
  return o;
}

function buildSanGabriele() {
  mats();
  const N = FP_SGN, F = FP_SGF, gr = groundRange(N.concat(F)); begin(gr.lo);
  const yN = walls('owCream', 8, N, 13.0, { plinth: '#a69c88' }), yF = walls('owCream', 8, F, 9.0, { plinth: '#a69c88' });
  prism('owPaleRoof', F, yF + 9.0, yF + 9.25, {});
  const cx = N.reduce((a, q) => a + q[0], 0) / 4, cz = N.reduce((a, q) => a + q[1], 0) / 4, ax = norm2(N[3][0] - N[0][0], N[3][1] - N[0][1]);
  const R = frame(cx, yN + 13.0, cz, ax[0], ax[1]);
  gable('owPaleRoof', 'owCream', R, 21.4, 31, 0, 1.9, { ov: 0.3, wc: '#e3d8c2' });
  for (const [px, py, r, h] of [[372, 95, 4.6, 6.5], [137, 275, 3.4, 5.5]]) {
    const [x, z] = SGX(px, py), y = groundY(x, z) - 0.2;
    cyl('owCream', r, r, h, 12, { p: [x, y, z] });
    sphere('owDome', r, { p: [x, y + h, z], ky: 0.85, seg: 12 });
  }
  const o = end('San Gabriele Arcangelo');
  o.userData.solids = [[N.flat(), null, yN + 14], [F.flat(), null, yF + 9]];
  return o;
}

function buildPace() {
  mats();
  const P = FP_PACE, gr = groundRange(P); begin(gr.lo);
  const H = 12.2, y0 = walls('owOchre', 8, P, H, { plinth: '#8d7f66' });
  // the west front: the edge from the last point to the first, 20.3 m, outward normal to the west
  const a = P[8], b = P[0], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
  const F = frame((a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, tz, -tx);   // (tz,-tx) = (-0.96, 0.28): outwards
  panel('owPace', l, H, { M: F, p: [0, 0, 0.04], uvk: [1, 1] });
  const ob = obb(P), R = frame(ob.cx, y0 + H, ob.cz, ob.ux, ob.uz);
  gable('tile', 'owOchre', R, ob.d, ob.w, 0, 2.4, { ov: 0.35, wc: '#c09a5c' });
  const o = end('Chiesa di Santa Maria della Pace');
  o.userData.solids = [[P.flat(), null, y0 + H + 2.4]];
  return o;
}

const mid = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
export const OUT_OVEST = [
  { name: 'Scuola a Noce, il lungo blocco sul viale', x: mid(FP_NOCE)[0], z: mid(FP_NOCE)[1], radius: 62, skipIds: ['w243920718'], build: buildNoce },
  { name: 'PalaMangano', x: -4435, z: -1341, radius: 62, skipIds: ['w279171720'], build: buildPala },
  { name: 'San Gabriele Arcangelo', x: -2992, z: -250, radius: 40, skipIds: ['w279323827'], build: buildSanGabriele },
  { name: 'Santa Maria della Pace (Pace e Bene)', x: -1908, z: 439, radius: 38, skipIds: ['w747164879'], build: buildPace },
  { name: 'Deposito AMAT di via Roccazzo', x: -5451, z: -1054, radius: 70, skipIds: ['w197367306'], build: buildAmat },
];
