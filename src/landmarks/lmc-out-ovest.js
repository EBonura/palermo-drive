// The west of the city, outskirts pass of 12 Dec 2026 (lane "ovest"): buildings the tiles draw as tall residential blocks because their height is only the generic estimate,
// where street photos show something else. Each replaces the generic building on its own OSM footprint (read from the tiles) and is built in code with the landmark kit
// (src/landmarks/lmc-kit.js); the heights are also in src/city/height-fix-ovest.js so the low-detail ring agrees.
//   1. The long school block on the Viale at Noce (w243920718, 7,978 m2, generic 18 m): two storeys, about 8.6 m, ribbon windows in groups under a pale parapet band, buff plaster.
//      Photos (Mapillary, 2024): 1766975913832322, 1829550224217199, 373708542290520, 457218180113643, 736434008701023 (the building seen across the Viale behind a row of trees).
//      Not verified: the colour of the long sides away from the road, the exact count of window bays, the courtyard side.
//   2. The AMAT depot on Via Roccazzo (w197367306, 4,704 m2, generic 21.4 m): a long hall of about 11.5 m, dark slate-grey plinth wall, beige-grey cladding above with a ribbon of windows
//      in dark red frames, and at the west end the faceted red and black glazed prow that stands out over the corner of the road, with a red cap.
//      Photos: 570010243968341, 494981428613172 (Mapillary). Not verified: the south and east faces, the roof, the height to the metre (read from the ribbon's proportions).
import * as THREE from 'three';
import { PI, bx, prism, defMat, groundY, initShared, begin, end, RNG, noiseDots } from './lmc-kit.js';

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

const mid = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
export const OUT_OVEST = [
  { name: 'Scuola a Noce, il lungo blocco sul viale', x: mid(FP_NOCE)[0], z: mid(FP_NOCE)[1], radius: 62, skipIds: ['w243920718'], build: buildNoce },
  { name: 'Deposito AMAT di via Roccazzo', x: -5451, z: -1054, radius: 70, skipIds: ['w197367306'], build: buildAmat },
];
