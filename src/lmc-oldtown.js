// Old-town palazzi, batch 3 of the missing landmarks (the owner's list of 5 Dec 2026; the small churches of the batch are rows of src/lmc-churches-data.js, the Sapienza is in
// src/lmc-batchG.js). Built in code with the landmark kit (src/lmc-kit.js).
// Palazzo Galletti di San Cataldo (r4779985, Piazza Marina). Photos (Bing Images, Dec 2026: "Palazzo Galletti di San Cataldo", balarm/Alamy/Experience Sicily views from the piazza):
// a neo-Gothic block in honey-yellow ashlar, four storeys, swallowtail merlons all round the roof, a tall pointed portal in the middle of the ground floor, pointed two-light windows with
// a slim column on the upper floors, small iron balconies on the first floor, string courses between the floors, dark green shutters. The front is the 20.7 m edge on the piazza.
import * as THREE from 'three';
import { PI, bx, extrude, shell, begin, end, defMat, mul, tr, frame, groundY, initShared, paintAshlar, noiseDots, pairsOf, groundRange, statue } from './lmc-kit.js';

const GAL = {
  id: 'r4779985.0', p: [721.2, -148.2, 728.1, -141.4, 731.5, -135.6, 719.9, -128.0, 715.7, -124.0, 713.5, -126.3, 711.3, -124.5, 708.0, -127.6, 710.4, -129.9, 706.1, -134.1],
  mid: [713.65, -141.15], n: [-0.682, -0.731], W: 20.7, H: 19.5,
};
const HONEY = '#d2ae6e', HONEYD = '#a9874d';

// the front: x from -W/2 to W/2, y up; four floors
function paintGalletti(g, w, h) {
  const { W, H } = GAL, sx = w / W, sy = h / H, X = x => (x + W / 2) * sx, Y = y => h - y * sy;
  const R = (a, b, c, d, col) => { g.fillStyle = col; g.fillRect(X(a), Y(d), (c - a) * sx, (d - b) * sy); };
  const point = (x, y0, y1, ww, col) => { const r = ww / 2, ys = y1 - 1.5 * r; g.fillStyle = col; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(ys)); g.quadraticCurveTo(X(x - r * 0.9), Y(ys + r * 1.0), X(x), Y(y1)); g.quadraticCurveTo(X(x + r * 0.9), Y(ys + r * 1.0), X(x + r), Y(ys)); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  paintAshlar(g, w, h, W, H, 0.42, 0.95, HONEY, '#9c7d48', 9301, 1.4, 0.08);
  noiseDots(g, w, h, w * h / 70, 2, 9302, ['rgba(120,85,40,0.12)', 'rgba(255,240,200,0.1)']);
  R(-W / 2, 0, W / 2, 0.8, HONEYD);
  for (const y of [5.2, 9.6, 13.8]) { R(-W / 2, y, W / 2, y + 0.35, '#e2c48a'); R(-W / 2, y - 0.1, W / 2, y, 'rgba(70,50,25,0.35)'); }   // string courses
  // ground floor: the portal and two arched shop doors each side
  point(0, 0.8, 4.9, 3.0, '#e2c48a'); point(0, 0.8, 4.6, 2.4, '#2a1e16'); R(-1.2, 0.8, 1.2, 3.3, '#3e2a1c');
  for (const x of [-7.4, -4.0, 4.0, 7.4]) { point(x, 0.8, 3.9, 1.9, '#e2c48a'); point(x, 0.8, 3.7, 1.5, '#2c3a2e'); }
  // the upper floors: four pointed two-light windows a floor, the first floor with balconies
  for (const [y0, y1] of [[6.1, 9.0], [10.4, 13.2], [14.5, 16.9]]) for (const x of [-7.4, -2.6, 2.6, 7.4]) {
    point(x, y0, y1, 2.0, '#e2c48a'); point(x, y0 + 0.1, y1 - 0.15, 1.6, '#2f4434');
    R(x - 0.06, y0 + 0.1, x + 0.06, y1 - 0.7, '#e2c48a');   // the slim column between the lights
    for (const s of [-0.4, 0.4]) point(x + s, y0 + 0.1, y1 - 0.5, 0.62, 'rgba(20,28,24,0.9)');
    if (y0 === 6.1) { R(x - 1.3, y0 - 0.3, x + 1.3, y0, '#5c5650'); for (let k = -1.2; k <= 1.2; k += 0.3) R(x + k - 0.03, y0, x + k + 0.03, y0 + 0.9, '#2f2c29'); R(x - 1.3, y0 + 0.85, x + 1.3, y0 + 0.95, '#2f2c29'); }
  }
  // soot and rain streaks
  for (let i = 0; i < 40; i++) { const x = (i * 37 % 97) / 97 * W - W / 2, y = 5 + (i * 53 % 89) / 89 * 13; g.fillStyle = 'rgba(70,52,30,0.10)'; g.fillRect(X(x), Y(y), 0.12 * sx, 1.6 * sy); }
}

function buildGalletti() {
  initShared();
  const pts = pairsOf(GAL.p), gr = groundRange(pts), { mid, n, W, H } = GAL;
  const y0 = Math.min(gr.lo, groundY(mid[0], mid[1]));
  const F = frame(mid[0], y0, mid[1], n[0], n[1]);
  defMat('ogGalF', 512, 512, [W, H], paintGalletti);
  defMat('ogGalW', 128, 128, [3.2, 3.2], (g, w, h) => paintAshlar(g, w, h, 3.2, 3.2, 0.42, 0.95, HONEY, '#9c7d48', 9311, 1.4, 0.08));
  begin(y0);
  shell('ogGalW', pts, [], y0, H, { lo: gr.lo - 1.5, roof: '#8f8678', cc: '#e2c48a' });
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.lineTo(-W / 2, 0);
  extrude('ogGalF', s, 0.3, { M: F, uv: 'keep', uvk: [1 / W, 1 / H], uvo: [0.5, 0], noao: true });
  // swallowtail merlons round the whole roof
  for (let i = 0; i < pts.length; i++) {
    const A = pts[i], B = pts[(i + 1) % pts.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); if (l < 2) continue;
    const M = frame((A[0] + B[0]) / 2, y0 + H + 0.35, (A[1] + B[1]) / 2, -dz / l, dx / l), k = Math.floor(l / 1.3);
    bx('ogGalW', M, -l / 2, l / 2, 0, 0.5, -0.3, 0.3, { c: '#e6cf9f' });
    for (let j = 0; j < k; j++) {
      const x = -l / 2 + (j + 0.5) * (l / k);
      bx('ogGalW', M, x - 0.32, x + 0.32, 0.5, 1.2, -0.25, 0.25, { c: '#e6cf9f' });
      for (const sg of [-1, 1]) bx('ogGalW', M, x + sg * 0.32 - (sg > 0 ? 0.22 : 0), x + sg * 0.32 + (sg > 0 ? 0 : 0.22), 1.2, 1.6, -0.25, 0.25, { c: '#e6cf9f' });   // the two horns of the swallowtail
    }
  }
  const o = end('Palazzo Galletti'); o.userData.solids = [[GAL.p, null, y0 + H]]; return o;
}

// ====================================================================================================
// More palazzi, one parametric front each (2026-12-06), from photos found on Bing Images: Aiutamicristo (Via Garibaldi: a long front of honey stone, wide pointed arches on the ground
// floor, rectangular windows with small balconies, merlons), Sambuca (Via della Vetriera side: ochre plaster, tall windows with green shutters, one balcony running along the first floor),
// Asmundo (Via Pietro Novelli, by the Cathedral: salmon plaster, cream stone frames with pediments, balconies on the first two floors, shop arches), Guggino (Piazza Pretoria: pale stone,
// ornate pediments, balconies on three floors, a balustrade with statues on the roof). Each front is the street edge of the OSM footprint; the rest of the block is a plain shell in its colour.
// Not portraits: the bays, the number of windows and the ornaments are generic; the colours, the storeys and the kind of windows, balconies and ground floor follow the photos.
// their footprints (the baked tiles)
const PALAZZI_P = {"w86870880":[32.8,2.5,55.8,-8.6,59.6,3.1,61.4,7.6,40.4,21.2,33.9,25.4,28.7,14.2,31.5,10.5,32.2,8.9,32.9,6.4],"w249119795":[-459.5,253.8,-449.9,248.7,-441.7,244.3,-429.1,267.7,-424.7,275.7,-442.5,285.1],"w279888664":[729.9,-50.2,739.5,-34.5,730.5,-29.0,758.4,13.9,760.8,17.5,749.3,27.5,743.4,18.3,745.1,15.9,739.6,7.7,730.7,-5.7,719.7,0.9,728.6,14.9,727.7,15.1,730.8,20.0,726.1,23.2,729.6,28.2,733.8,24.6,738.1,30.8,740.9,34.8,732.3,42.4,716.2,56.3,708.5,45.5,712.7,42.4,711.9,41.2,715.7,38.0,716.7,39.5,728.1,29.7,713.8,8.6,707.4,-1.9,707.0,-1.6,704.1,-6.0,700.0,-12.1,698.9,-11.5,690.5,-23.7],"r3233025.0":[492.5,227.7,495.0,233.2,514.8,277.3,573.4,251.3,571.4,246.2,555.4,212.3,503.6,235.2,501.5,230.4,499.0,224.7]};
const PALAZZI = [
  { id: 'r3233025.0', n: 'Palazzo Aiutamicristo', f: [504.9, 255.2, -0.912, 0.41, 48.3], H: 19, fl: 3, wall: '#c9a46a', stone: true, gf: 'pointed', win: 'rect', bal: [1], merlons: true, sh: '#3d4a3a' },
  { id: 'w279888664', n: 'Palazzo Sambuca', f: [744.5, -7.5, 0.838, -0.545, 51.2], H: 15, fl: 3, wall: '#d9b46c', gf: 'doors', win: 'tall', bal: ['run1'], sh: '#3f5a3c' },
  { id: 'w249119795', n: 'Palazzo Asmundo', f: [-435.4, 256.0, 0.88, -0.474, 26.6], H: 22, fl: 4, wall: '#cf947a', frame: '#efe2c6', gf: 'shops', win: 'ped', bal: [1, 2], sh: '#5a4030' },
  { id: 'w86870880', n: 'Palazzo Guggino', f: [50.9, 14.4, 0.544, 0.839, 25.0], H: 24, fl: 4, wall: '#ddd4c3', stone: true, frame: '#f1ece0', gf: 'shops', win: 'ped', bal: [1, 2, 3], statues: true, sh: '#4a5560' },
];
function paintPalazzo(P) {
  return (g, w, h) => {
    const W = P.W, H = P.H, sx = w / W, sy = h / H, X = x => (x + W / 2) * sx, Y = y => h - y * sy, fr = P.frame || '#e8d6aa';
    const R = (a, b, c, d, col) => { g.fillStyle = col; g.fillRect(X(a), Y(d), (c - a) * sx, (d - b) * sy); };
    const arc = (x, y0, y1, ww, col, pt) => { const r = ww / 2, ys = pt ? y1 - 1.5 * r : y1 - r; g.fillStyle = col; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(ys)); if (pt) { g.quadraticCurveTo(X(x - r * 0.9), Y(ys + r), X(x), Y(y1)); g.quadraticCurveTo(X(x + r * 0.9), Y(ys + r), X(x + r), Y(ys)); } else g.arc(X(x), Y(ys), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
    if (P.stone) paintAshlar(g, w, h, W, H, 0.45, 1.0, P.wall, '#8f7a58', 9401 + P.k, 1.3, 0.07);
    else { g.fillStyle = P.wall; g.fillRect(0, 0, w, h); noiseDots(g, w, h, w * h / 50, 2, 9402 + P.k, ['rgba(110,80,50,0.12)', 'rgba(255,245,225,0.10)']); }
    const gh = 4.6, fh = (H - gh - 1.2) / P.fl, bays = Math.max(3, Math.round(W / 3.8)), bw = W / bays;
    R(-W / 2, 0, W / 2, 0.6, 'rgba(70,55,40,0.35)'); R(-W / 2, gh - 0.3, W / 2, gh, fr); R(-W / 2, H - 1.2, W / 2, H - 0.7, fr); R(-W / 2, H - 0.7, W / 2, H, P.stone ? P.wall : fr);
    for (let b = 0; b < bays; b++) {
      const x = -W / 2 + (b + 0.5) * bw, mid = b === Math.floor(bays / 2);
      // the ground floor
      if (mid) { arc(x, 0.4, gh - 0.5, 2.8, fr, P.gf === 'pointed'); arc(x, 0.4, gh - 0.7, 2.2, '#2a1e16', P.gf === 'pointed'); }
      else if (P.gf === 'pointed') { arc(x, 0.4, gh - 0.6, bw * 0.62, fr, true); arc(x, 0.4, gh - 0.8, bw * 0.5, '#33302b', true); }
      else if (P.gf === 'shops') { arc(x, 0.4, gh - 0.6, bw * 0.6, fr, false); R(x - bw * 0.25, 0.4, x + bw * 0.25, gh - 1.6, '#3b3a36'); R(x - bw * 0.25, gh - 1.6, x + bw * 0.25, gh - 1.2, '#7a2f22'); }
      else { R(x - 0.7, 0.4, x + 0.7, 3.0, fr); R(x - 0.55, 0.4, x + 0.55, 2.85, '#4a3a2a'); }
      // the upper floors
      for (let f = 0; f < P.fl; f++) {
        const y0 = gh + f * fh + 0.5, ww = P.win === 'tall' ? 1.3 : 1.2, wh = Math.min(fh - 1.1, P.win === 'tall' ? 2.9 : 2.4) * (f === P.fl - 1 ? 0.8 : 1);
        R(x - ww / 2 - 0.22, y0 - 0.1, x + ww / 2 + 0.22, y0 + wh + 0.15, fr);
        R(x - ww / 2, y0, x + ww / 2, y0 + wh, '#1d1c1b'); R(x - ww / 2, y0, x - ww / 2 + 0.36, y0 + wh, P.sh); R(x + ww / 2 - 0.36, y0, x + ww / 2, y0 + wh, P.sh);
        if (P.win === 'ped' && f < P.fl - 1) { g.fillStyle = fr; g.beginPath(); g.moveTo(X(x - ww / 2 - 0.35), Y(y0 + wh + 0.2)); g.lineTo(X(x), Y(y0 + wh + 0.85)); g.lineTo(X(x + ww / 2 + 0.35), Y(y0 + wh + 0.2)); g.fill(); }
        const hasBal = P.bal.includes(f + 1) || (P.bal.includes('run1') && f === 0);
        if (hasBal) { const bx0 = P.bal.includes('run1') ? x - bw / 2 : x - ww / 2 - 0.5, bx1 = P.bal.includes('run1') ? x + bw / 2 : x + ww / 2 + 0.5; R(bx0, y0 - 0.3, bx1, y0 - 0.1, '#5c5650'); for (let k = bx0 + 0.1; k < bx1; k += 0.25) R(k, y0 - 0.1, k + 0.05, y0 + 0.9, '#2b2926'); R(bx0, y0 + 0.85, bx1, y0 + 0.95, '#2b2926'); }
      }
      if (b < bays - 1 && P.stone) R(x + bw / 2 - 0.05, gh, x + bw / 2 + 0.05, H - 1.2, 'rgba(70,55,35,0.18)');
    }
    for (let i = 0; i < 30; i++) { const x = (i * 37 % 97) / 97 * W - W / 2, y = gh + (i * 53 % 89) / 89 * (H - gh); g.fillStyle = 'rgba(70,52,30,0.09)'; g.fillRect(X(x), Y(y), 0.12 * sx, 1.8 * sy); }
  };
}
function buildPalazzo(P) {
  initShared();
  const [mx, mz, nx, nz, L] = P.f, W = Math.min(L - 0.4, 50), H = P.H, Q = { ...P, W };
  const pts = pairsOf(P.p), gr = groundRange(pts), y0 = Math.min(gr.lo, groundY(mx, mz));
  const F = frame(mx, y0, mz, nx, nz), key = 'ogPal' + P.k;
  defMat(key, Math.min(1024, Math.round(W * 22)), Math.round(H * 22), [W, H], paintPalazzo(Q));
  defMat(key + 'w', 64, 64, [3, 3], P.stone ? (g, w, h) => paintAshlar(g, w, h, 3, 3, 0.45, 1.0, P.wall, '#8f7a58', 9411 + P.k, 1.3, 0.07) : (g, w, h) => { g.fillStyle = P.wall; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 120, 2, 9412 + P.k, ['rgba(110,80,50,0.12)', 'rgba(255,245,225,0.10)']); });
  defMat('ogStat', 0, 0, [1, 1], null, { roughness: 0.8 });
  begin(y0);
  shell(key + 'w', pts, [], y0, H, { lo: gr.lo - 1.5, roof: '#8f8678', cc: P.frame || '#e8d6aa' });
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.lineTo(-W / 2, 0);
  extrude(key, s, 0.3, { M: F, uv: 'keep', uvk: [1 / W, 1 / H], uvo: [0.5, 0], noao: true });
  bx(key + 'w', F, -W / 2 - 0.15, W / 2 + 0.15, H - 0.75, H - 0.3, 0, 0.75, { c: '#f2ead8', noao: true });   // the cornice
  if (P.merlons) for (let x = -W / 2 + 0.6; x < W / 2 - 0.3; x += 1.3) bx(key + 'w', F, x - 0.35, x + 0.35, H, H + 1.0, 0.0, 0.4, { c: '#e6cf9f' });
  if (P.statues) {
    bx(key + 'w', F, -W / 2, W / 2, H, H + 0.25, 0, 0.5, { c: '#efe8da' }); for (let x = -W / 2 + 0.3; x < W / 2; x += 0.45) bx(key + 'w', F, x - 0.07, x + 0.07, H + 0.25, H + 1.0, 0.15, 0.35, { c: '#efe8da' });
    bx(key + 'w', F, -W / 2, W / 2, H + 1.0, H + 1.2, 0, 0.5, { c: '#efe8da' });
    for (let x = -W / 2 + 2; x < W / 2 - 1; x += 4.2) statue('ogStat', mul(F, tr(x, H + 1.2, 0.25)), 1.9, { c: '#e9e3d6' });
  }
  const o = end(P.n); o.userData.solids = [[P.p, null, y0 + H]]; return o;
}

export const OLDTOWN_LANDMARKS = [
  { name: 'Palazzo Galletti', x: GAL.mid[0], z: GAL.mid[1], radius: 22, skipIds: [GAL.id], build: buildGalletti },
  ...PALAZZI.map((P, k) => { P.k = k; P.p = PALAZZI_P[P.id]; return { name: P.n, x: P.f[0], z: P.f[1], radius: 30, skipIds: [P.id], build: () => buildPalazzo(P) }; }),
];
