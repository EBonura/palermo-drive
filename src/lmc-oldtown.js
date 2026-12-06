// Old-town palazzi, batch 3 of the missing landmarks (the owner's list of 5 Dec 2026; the small churches of the batch are rows of src/lmc-churches-data.js, the Sapienza is in
// src/lmc-batchG.js). Built in code with the landmark kit (src/lmc-kit.js).
// Palazzo Galletti di San Cataldo (r4779985, Piazza Marina). Photos (Bing Images, Dec 2026: "Palazzo Galletti di San Cataldo", balarm/Alamy/Experience Sicily views from the piazza):
// a neo-Gothic block in honey-yellow ashlar, four storeys, swallowtail merlons all round the roof, a tall pointed portal in the middle of the ground floor, pointed two-light windows with
// a slim column on the upper floors, small iron balconies on the first floor, string courses between the floors, dark green shutters. The front is the 20.7 m edge on the piazza.
import * as THREE from 'three';
import { PI, bx, extrude, shell, begin, end, defMat, mul, tr, frame, groundY, initShared, paintAshlar, noiseDots, pairsOf, groundRange } from './lmc-kit.js';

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

export const OLDTOWN_LANDMARKS = [
  { name: 'Palazzo Galletti', x: GAL.mid[0], z: GAL.mid[1], radius: 22, skipIds: [GAL.id], build: buildGalletti },
];
