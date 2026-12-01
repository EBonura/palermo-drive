import * as THREE from 'three';
import {
  PI, begin, bx, clipFacadeFront, cone, defMat, end, extrude, frame, gable, initShared, mul, noiseDots,
  paintAshlar, pairsOf, prism, pyramid, rotY, sphere, statue, streaks, tr,
} from '../lmc-kit.js';
import { FP } from '../landmark-footprints.js';
import { bandedFacadePainters, paintBandedWall, paintGrSide } from './banded-church-painters.js';
import { masonryFacadePainters, paintChurchBay } from './masonry-church-painters.js';
import { paintAnSide, paintAntonioRail, paintPilasteredWall, pilasteredFacadePainters } from './terraced-church-painters.js';

// Fa?ade painters also serve texture restoration, preserving the original drawing order.
function tb(g, w, h, FW, FH) {
  const sx = w / FW, sy = h / FH, X = x => (x + FW / 2) * sx, Y = y => h - y * sy;
  const R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const arch = (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  const pointed = (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r * 1.1)); g.quadraticCurveTo(X(x - r), Y(y1 - r * 0.2), X(x), Y(y1)); g.quadraticCurveTo(X(x + r), Y(y1 - r * 0.2), X(x + r), Y(y1 - r * 1.1)); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  const tri = (x0, x1, y, hh, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(x0), Y(y)); g.lineTo(X((x0 + x1) / 2), Y(y + hh)); g.lineTo(X(x1), Y(y)); g.fill(); };
  const ell = (x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), rx * sx, ry * sy, 0, 0, 2 * PI); g.fill(); };
  const vol = (x, y, r, c, d) => { ell(x, y, r, r, c); g.strokeStyle = d; g.lineWidth = Math.max(1, 0.12 * sx); g.beginPath(); for (let a = 0; a < 9; a += 0.2) { const rr = r * (1 - a / 10); g.lineTo(X(x + Math.cos(a) * rr), Y(y + Math.sin(a) * rr)); } g.stroke(); };
  const win = (x, y0, y1, ww, glass, frame) => { R(x - ww / 2 - 0.25, y0 - 0.2, x + ww / 2 + 0.25, y1 + 0.2, frame); R(x - ww / 2, y0, x + ww / 2, y1, glass); for (let y = y0 + 0.5; y < y1; y += 0.55) R(x - ww / 2, y, x + ww / 2, y + 0.05, 'rgba(0,0,0,0.3)'); R(x - 0.04, y0, x + 0.04, y1, 'rgba(0,0,0,0.35)'); };
  return { sx, sy, X, Y, R, arch, pointed, tri, ell, vol, win };
}
function ground(g, w, h, T, seed, ys, col) {   // weathering: stains, shadow under cornices, dark foot
  noiseDots(g, w, h, w * h / 55, 2, seed, ['rgba(120,85,50,0.09)', 'rgba(255,240,210,0.07)', 'rgba(70,50,30,0.07)']);
  for (const y of ys) { const gs = g.createLinearGradient(0, T.Y(y), 0, T.Y(y - 1.7)); gs.addColorStop(0, 'rgba(30,20,10,0.34)'); gs.addColorStop(1, 'rgba(30,20,10,0)'); g.fillStyle = gs; g.fillRect(0, T.Y(y), w, 1.7 * T.sy); }
  streaks(g, w, h, 34, seed + 1, 0.12, 110, col || '50,36,24');
  const gb = g.createLinearGradient(0, T.Y(0), 0, T.Y(3)); gb.addColorStop(0, 'rgba(30,22,14,0.34)'); gb.addColorStop(1, 'rgba(30,22,14,0)'); g.fillStyle = gb; g.fillRect(0, T.Y(3), w, 3 * T.sy);
}
function paintWall(g, w, h, hm, seed, c) {   // a side bay 4.5 m wide: plain wall, a pilaster edge each side, one arched window, a cornice
  const sx = w / 4.5, sy = h / hm, X = x => x * sx, Y = y => h - y * sy;
  const R = (x0, y0, x1, y1, col) => { g.fillStyle = col; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const arch = (x, y0, y1, ww, col) => { const r = ww / 2; g.fillStyle = col; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  g.fillStyle = c.base; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 70, 2, seed, ['rgba(120,85,50,0.1)', 'rgba(255,240,210,0.08)']);
  R(0, 0, 0.5, hm, c.trim); R(4.0, 0, 4.5, hm, c.trim);
  R(0, 0, 4.5, 0.9, c.foot); arch(2.25, hm - 5.2, hm - 1.4, 1.5, c.trim); arch(2.25, hm - 5.0, hm - 1.6, 1.1, '#2a2d33');
  R(0, hm - 0.7, 4.5, hm, c.trim); R(0, hm - 1.1, 4.5, hm - 0.7, 'rgba(40,25,10,0.3)');
  streaks(g, w, h, 8, seed + 5, 0.1, 80, '50,36,24');
}

function paintNinfa(g, w, h, FW, FH) {
  const LOW = 10.8, UP = 17.0;
  const T = tb(g, w, h, FW, FH), { R, tri, ell, vol, win, arch } = T;
  const BASE = '#a68259', ST = '#bd9a6e', STH = '#d0b184', DK = '#4f3d2d';
  g.fillStyle = BASE; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { const cx = T.X(-11 + i * 3.7), cy = T.Y(3 + (i % 3) * 5), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 4.5 * T.sx); gr.addColorStop(0, 'rgba(70,50,30,0.2)'); gr.addColorStop(1, 'rgba(70,50,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  R(-FW / 2, 0, FW / 2, 0.9, '#7b6244');
  const pil = (x, ww, y1) => { R(x - ww / 2, 0.9, x + ww / 2, y1, ST); R(x - ww / 2, 0.9, x - ww / 2 + 0.1, y1, 'rgba(255,235,190,0.3)'); R(x + ww / 2 - 0.12, 0.9, x + ww / 2, y1, 'rgba(50,30,15,0.35)'); R(x - ww / 2 - 0.1, y1 - 0.4, x + ww / 2 + 0.1, y1, STH); };
  for (const s of [-1, 1]) { pil(s * 11.6, 2.4, LOW - 1.5); R(s * 11.6 - 0.8, 2.2, s * 11.6 + 0.8, LOW - 2.4, 'rgba(60,40,20,0.22)'); pil(s * 2.8, 0.7, LOW - 1.5); pil(s * 4.1, 0.7, LOW - 1.5); }
  // the three doors, a relief over each
  for (const x of [-7.3, 0, 7.3]) {
    R(x - 1.7, 0.9, x + 1.7, 5.4, STH); R(x - 1.3, 0.9, x + 1.3, 5.1, DK);
    if (x === 0) { R(x - 1.9, 5.4, x + 1.9, 5.9, STH); } else { tri(x - 2.1, x + 2.1, 5.4, 1.1, STH); tri(x - 1.4, x + 1.4, 5.5, 0.65, BASE); }
  }
  for (const x of [-7.3, 7.3]) { R(x - 1.4, 6.5, x + 1.4, 9.2, STH); R(x - 1.2, 6.7, x + 1.2, 9.0, '#9a7a58'); R(x - 0.5, 7.2, x + 0.5, 8.6, '#c9ad86'); }
  ell(0, 7.8, 1.7, 1.7, STH); ell(0, 7.8, 1.45, 1.45, '#9a7a58'); ell(0, 7.8, 0.8, 0.8, '#c9ad86');
  R(-FW / 2, LOW - 1.5, FW / 2, LOW, ST); R(-FW / 2, LOW - 1.55, FW / 2, LOW - 1.4, 'rgba(40,25,10,0.45)'); R(-FW / 2, LOW - 0.45, FW / 2, LOW, STH);
  for (let x = -12; x < 12.2; x += 1.2) R(x, LOW - 1.3, x + 0.5, LOW - 0.6, 'rgba(60,40,20,0.3)');
  // upper order: window under a curved pediment, paired pilasters, scrolls
  for (const s of [-1, 1]) { pil(s * 3.4, 0.7, UP - 0.7); pil(s * 4.5, 0.7, UP - 0.7); }
  R(-1.6, 12.0, 1.6, 16.2, STH); win(0, 12.3, 15.8, 2.4, '#2c3036', STH); arch(0, 15.8, 17.0, 3.4, STH); arch(0, 15.9, 16.8, 2.6, BASE);
  for (const s of [-1, 1]) { ell(s * 7.2, 13.6, 0.85, 1.9, STH); vol(s * 7.6, 11.9, 0.7, STH, '#7e6347'); }
  R(-6.4, UP - 0.7, 6.4, UP, ST); R(-6.6, UP, 6.6, UP + 0.35, STH);
  tri(-6.3, 6.3, UP + 0.35, 2.9, STH); tri(-5.2, 5.2, UP + 0.6, 2.3, '#b08c62'); ell(0, UP + 1.5, 1.1, 0.7, '#cdb48a');
  ground(g, w, h, T, 8101, [LOW, UP]);
}

function paintMatteo(g, w, h, FW, FH) {
  const LOW = 8.4, UP = 14.4;
  const T = tb(g, w, h, FW, FH), { R, tri, ell, vol, win, arch } = T;
  const LO = '#8d877a', MID = '#b4ad9e', WH = '#e7dfcc', ST = '#c6bfae', DK = '#3a3631';
  g.fillStyle = LO; g.fillRect(0, 0, w, h);
  R(-FW / 2, LOW, FW / 2, UP + 0.6, MID); R(-FW / 2, UP + 0.6, FW / 2, FH, WH);
  R(-FW / 2, 0, FW / 2, 0.9, '#6f695d');
  const pil = (x, ww, y0, y1) => { R(x - ww / 2, y0, x + ww / 2, y1, ST); R(x + ww / 2 - 0.12, y0, x + ww / 2, y1, 'rgba(40,30,20,0.3)'); R(x - ww / 2 - 0.1, y1 - 0.35, x + ww / 2 + 0.1, y1, '#d6cfbd'); };
  for (const s of [-1, 1]) { pil(s * 8.5, 1.8, 0.9, LOW - 1.3); pil(s * 3.2, 0.9, 0.9, LOW - 1.3); }
  // lower order: window left, portal with a statue niche over it in the middle, pedimented door right
  win(-5.8, 2.4, 6.4, 2.3, '#262a30', ST);
  R(-1.5, 0.9, 1.5, 5.0, ST); R(-1.15, 0.9, 1.15, 4.7, '#3c2c20'); R(-1.7, 5.0, 1.7, 5.4, '#d6cfbd');
  arch(0, 5.9, 8.0, 1.6, ST); arch(0, 6.05, 7.85, 1.2, '#4d4a44'); R(-0.3, 6.05, 0.3, 7.2, '#d9d2c0');
  R(5.6 - 1.2, 0.9, 5.6 + 1.2, 4.2, ST); R(5.6 - 0.9, 0.9, 5.6 + 0.9, 3.9, DK); tri(5.6 - 1.6, 5.6 + 1.6, 4.2, 0.9, '#d6cfbd'); tri(5.6 - 1.0, 5.6 + 1.0, 4.3, 0.5, LO);
  R(5.6 - 0.9, 5.2, 5.6 + 0.9, 6.9, ST); R(5.6 - 0.7, 5.4, 5.6 + 0.7, 6.7, '#4d4a44');
  R(-FW / 2, LOW - 1.3, FW / 2, LOW, '#a8a191'); R(-FW / 2, LOW - 0.4, FW / 2, LOW, '#d0c9b6');
  // upper order: niches with statues, oculus, volutes, cartouche
  for (const s of [-1, 1]) {
    const x = s * 5.7; R(x - 1.2, 9.5, x + 1.2, 13.7, ST); arch(x, 9.8, 13.3, 1.7, '#5a554c'); R(x - 0.3, 9.8, x + 0.3, 12.0, '#d8d1bf'); ell(x, 12.3, 0.25, 0.3, '#d8d1bf'); tri(x - 1.5, x + 1.5, 13.7, 0.7, '#d6cfbd');
    vol(s * 8.5, 12.8, 1.0, '#cfc8b6', '#756f63'); vol(s * 3.2, 10.0, 0.7, '#d1cab8', '#756f63');
  }
  ell(0, 11.3, 2.0, 2.0, '#d6cfbd'); ell(0, 11.3, 1.55, 1.55, '#2f3137'); ell(0, 14.0, 0.9, 0.7, '#cfc8b6'); ell(0, 14.0, 0.6, 0.45, '#8a8374');
  R(-FW / 2, UP - 0.5, FW / 2, UP + 0.2, '#d0c9b6'); R(-FW / 2, UP - 0.6, FW / 2, UP - 0.5, 'rgba(40,25,10,0.35)');
  // bell gable: three arched openings, scrolls
  for (const x of [-2.0, 2.0]) { arch(x, UP + 2.4, UP + 5.1, 2.0, '#d9d0bb'); arch(x, UP + 2.55, UP + 4.95, 1.6, '#2b2a2c'); }
  arch(0, UP + 0.9, UP + 2.7, 1.5, '#d9d0bb'); arch(0, UP + 1.0, UP + 2.6, 1.1, '#2b2a2c');
  for (const s of [-1, 1]) vol(s * 4.7, UP + 1.3, 0.95, '#f0e9d6', '#a39b86');
  R(-FW / 2, UP + 0.55, FW / 2, UP + 0.9, '#d8d0bb');
  ground(g, w, h, T, 8201, [LOW, UP], '40,36,30');
}

function paintAnna(g, w, h, FW, FH) {
  const LOW = 8.9, UP = 16.6;
  const T = tb(g, w, h, FW, FH), { R, tri, ell, vol, win, arch } = T;
  const WALL = '#6f5a47', OCH = '#a98962', OCHH = '#c3a478', DK = '#3a2a1e', WOOD = '#b9783c';
  g.fillStyle = WALL; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) { const cx = T.X(-12 + i * 3.4), cy = T.Y(3 + (i % 3) * 5), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 4 * T.sx); gr.addColorStop(0, 'rgba(160,130,90,0.16)'); gr.addColorStop(1, 'rgba(160,130,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  R(-FW / 2, 0, FW / 2, 0.9, '#54443a');
  // lower order: central door, broken pediment, Pieta relief, four niches, two small doors
  R(-2.1, 0.9, 2.1, 6.3, OCH); R(-1.6, 0.9, 1.6, 5.7, WOOD); R(-0.04, 0.9, 0.04, 5.7, '#6a4020'); for (let y = 1.6; y < 5.6; y += 1.3) { R(-1.5, y, -0.1, y + 1.1, 'rgba(0,0,0,0.14)'); R(0.1, y, 1.5, y + 1.1, 'rgba(0,0,0,0.14)'); }
  R(-2.8, 6.3, -0.3, 6.8, OCHH); R(0.3, 6.3, 2.8, 6.8, OCHH); tri(-2.8, -0.2, 6.8, 0.6, OCHH); tri(0.2, 2.8, 6.8, 0.6, OCHH);
  R(-1.7, 6.9, 1.7, 8.7, OCH); R(-1.5, 7.1, 1.5, 8.5, '#8f7456'); ell(0, 7.8, 0.7, 0.55, '#cdbb98');
  for (const s of [-1, 1]) {
    for (const x of [s * 10.7, s * 7.3]) { R(x - 1.0, 3.2, x + 1.0, 7.9, OCH); arch(x, 3.5, 7.7, 1.5, '#4c3a2b'); R(x - 0.35, 3.5, x + 0.35, 5.9, '#d6c7a8'); ell(x, 6.2, 0.25, 0.3, '#d6c7a8'); R(x - 0.9, 3.0, x + 0.9, 3.5, OCHH); }
    R(s * 7.3 - 0.8, 0.9, s * 7.3 + 0.8, 3.0, WOOD); R(s * 7.3 - 0.6, 0.9, s * 7.3 + 0.6, 2.8, 'rgba(0,0,0,0.15)');
    R(s * 12.7 - 0.7, 0.9, s * 12.7 + 0.7, 2.5, '#5d4635');
  }
  R(-FW / 2, LOW - 1.0, FW / 2, LOW, OCH); R(-FW / 2, LOW - 1.05, FW / 2, LOW - 0.95, 'rgba(30,20,10,0.5)'); R(-FW / 2, LOW - 0.3, FW / 2, LOW, OCHH);
  // upper order: window over a balustrade, angels cartouche, columns come from 3D parts
  R(-7.6, LOW, 7.6, UP, '#7b6550'); R(-1.6, 10.0, 1.6, 14.2, OCH); win(0, 10.3, 13.8, 2.0, '#4b3322', OCHH); R(-1.8, 14.2, 1.8, 14.6, OCHH);
  R(-2.4, 9.0, 2.4, 9.9, OCH); for (let x = -2.2; x < 2.3; x += 0.55) R(x, 9.1, x + 0.22, 9.8, '#d3c4a4');
  R(-2.3, 14.8, 2.3, 16.0, OCH); R(-1.7, 15.0, 1.7, 15.8, '#d4c5a5'); ell(0, 15.3, 0.9, 0.6, '#e5d9bd');
  R(-FW / 2, UP - 0.6, FW / 2, UP - 0.1, 'rgba(0,0,0,0)');
  R(-3.7, UP - 0.1, 3.7, UP + 0.5, OCHH); arch(0, UP + 0.5, UP + 2.6, 5.2, OCH); ell(0, UP + 1.3, 1.1, 0.9, '#cdb98f'); ell(0, UP + 1.3, 0.75, 0.6, '#8f7456');
  for (const s of [-1, 1]) { vol(s * 9.8, UP - 5.6, 0.7, OCHH, '#6f573f'); R(s * 8.2 - 0.3, LOW + 1.2, s * 8.2 + 0.3, UP - 3.2, 'rgba(180,150,105,0.5)'); }
  ground(g, w, h, T, 8301, [LOW, UP], '40,28,18');
}

function paintGancia(g, w, h, FW, FH) {
  const T = tb(g, w, h, FW, FH), { R, tri, ell, arch, pointed } = T;
  paintAshlar(g, w, h, FW, FH, 0.42, 1.15, '#cda56a', '#a2804e', 8401, 1.4, 0.08);
  for (let i = 0; i < 6; i++) { const cx = T.X(-9 + i * 3.6), cy = T.Y(2 + (i % 3) * 5.5), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 4.5 * T.sx); gr.addColorStop(0, 'rgba(90,60,30,0.16)'); gr.addColorStop(1, 'rgba(90,60,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  // the pointed portal with stepped archivolts, the door in dark green-black
  pointed(0, 0, 7.4, 5.2, '#b89258'); pointed(0, 0, 7.0, 4.6, '#d6b57e'); pointed(0, 0, 6.5, 3.8, '#a98350'); pointed(0, 0, 6.1, 3.2, '#232a28');
  R(-1.7, 0, 1.7, 3.0, '#2a312e'); for (let x = -1.5; x < 1.6; x += 0.5) R(x, 0, x + 0.08, 3.0, 'rgba(120,130,125,0.25)');
  // the big blind lunette above, a narrow lancet window high up
  g.fillStyle = '#d3ae72'; g.beginPath(); g.moveTo(T.X(-4.4), T.Y(9.0)); g.lineTo(T.X(4.4), T.Y(9.0)); g.arc(T.X(0), T.Y(9.0), 4.4 * T.sx, 0, PI, true); g.fill();
  g.fillStyle = '#b8895c'; g.beginPath(); g.moveTo(T.X(-4.0), T.Y(9.1)); g.lineTo(T.X(4.0), T.Y(9.1)); g.arc(T.X(0), T.Y(9.1), 4.0 * T.sx, 0, PI, true); g.fill();
  R(-4.6, 8.6, 4.6, 9.0, '#c19a62');
  pointed(0, 13.2, 18.0, 1.9, '#d3ae72'); pointed(0, 13.4, 17.8, 1.4, '#3e342a');
  for (const [x, y] of [[-5.2, 15.5], [-1.2, 16.6], [4.8, 15.0], [7.6, 6.2], [-7.4, 11.0], [2.2, 11.0], [-5.8, 7.8]]) R(x - 0.2, y, x + 0.2, y + 0.4, '#5a4328');
  noiseDots(g, w, h, w * h / 70, 2, 8402, ['rgba(90,60,30,0.08)', 'rgba(255,235,190,0.08)']);
  streaks(g, w, h, 30, 8403, 0.1, 120, '60,42,22');
  const gb = g.createLinearGradient(0, T.Y(0), 0, T.Y(3)); gb.addColorStop(0, 'rgba(40,28,16,0.34)'); gb.addColorStop(1, 'rgba(40,28,16,0)'); g.fillStyle = gb; g.fillRect(0, T.Y(3), w, 3 * T.sy);
}
const painters = {
  'santa-ninfa': paintNinfa,
  'san-matteo': paintMatteo,
  'sant-anna': paintAnna,
  'la-gancia': paintGancia,
  ...pilasteredFacadePainters,
  ...masonryFacadePainters,
  ...bandedFacadePainters,
};
const sidePainters = { 'antonio-side': paintAnSide, 'grotta-side': paintGrSide };

const facadeSamples = [[-6, 1.5], [6, 1.5], [0, 3]];
function churchFrame({ origin, normal, terrainSamples = facadeSamples }, terrain) {
  const [ox, oz] = origin, [nx, nz] = normal;
  const toWorld = (x, z) => [ox + x * nz + z * nx, oz - x * nx + z * nz];
  const base = Math.min(...terrainSamples.map(point => terrain(...toWorld(...point))));
  return { base, matrix: frame(ox, base, oz, nx, nz), toWorld };
}

export function paintedChurchFrames(definition, terrain) {
  return [{ name: 'facade', matrix: churchFrame(definition.church, terrain).matrix.toArray() }];
}

function drawPath(shape, path) {
  for (const [command, ...points] of path) shape[command](...points);
  return shape;
}

function drawShape({ path, holes }) {
  const shape = drawPath(new THREE.Shape(), path);
  for (const hole of holes ?? []) shape.holes.push(drawPath(new THREE.Path(), hole));
  return shape;
}

const ornamentFrames = {
  translate: tr,
  yaw: rotY,
  roll: radians => new THREE.Matrix4().makeRotationZ(radians),
};

function ornamentFrame(start, steps) {
  return steps.reduce((current, [type, ...values]) => {
    if (type === 'world') return frame(values[0], 0, values[1], values[2], values[3]);
    const offset = type === 'compose' ? ornamentFrame(new THREE.Matrix4(), values) : ornamentFrames[type](...values);
    return mul(current, offset);
  }, start);
}

function emitOrnament(item, matrix, terrain, base, emitParts) {
  const { kind, material, tint, noAo } = item;
  const parent = item.frame ? ornamentFrame(matrix, item.frame) : matrix;
  const placement = item.at ? mul(parent, tr(...item.at)) : parent;
  const options = { M: placement, c: tint, noao: noAo };
  if (kind === 'pyramid') pyramid(material, ...item.size, options);
  else if (kind === 'sphere') sphere(material, item.radius, { ...options, seg: item.segments, ky: item.stretchY, kz: item.stretchZ });
  else if (kind === 'statue') statue(material, placement, item.height, { c: tint, noao: noAo });
  else if (kind === 'cone') cone(material, item.radius, item.height, item.segments, options);
  else if (kind === 'gable') {
    gable(material, item.wall, parent, item.width, item.depth, item.top, item.rise, { ov: item.overhang, c: tint, wc: item.wallTint });
  } else if (kind === 'bounds' && item.uvHeight !== undefined) {
    bx(material, parent, ...item.bounds, { c: tint, noao: noAo, uvo: [0, -base / item.uvHeight] });
  } else if (kind === 'bounds' && item.height !== undefined) {
    const [left, right, bottom, top, near, far] = item.bounds;
    const level = base + item.height;
    bx(material, parent, left, right, level + bottom, level + top, near, far, { c: tint, noao: noAo });
  } else if (kind === 'extrude') {
    extrude(material, drawShape(item), item.depth, { ...options, cs: item.curveSegments });
  } else if (kind === 'prism') {
    const points = pairsOf(item.outline);
    const bottom = item.bottom === 'terrain-foot' ? Math.min(base, ...points.map(point => terrain(...point))) - 1.5 : base + item.bottom;
    prism(material, points, bottom, base + item.top, { c: tint, noao: noAo });
  } else emitParts([item], parent);
}

export function buildPaintedChurch(definition, { terrain, footprints = FP, onlyGroup, emitParts }) {
  if (onlyGroup !== undefined && onlyGroup !== 'facade') throw new RangeError('Unknown landmark group ' + onlyGroup);
  const { key, facade, outline, origin, normal, eaves, nave, wall, seed, ornaments, terrace, sidePainter,
    clip, beforeFacade, extraSolids } = definition.church;
  const footprint = typeof outline === 'string' ? footprints[outline].p : outline;
  const { base, matrix, toWorld } = churchFrame(definition.church, terrain);
  const at = (x, y, z) => mul(matrix, tr(x, y, z));
  const ashlarBay = wall.style === 'ashlar-bay';
  const bandedBay = wall.style === 'banded-bay';
  const frontKey = key + (bandedBay ? 'F' : 'Front');
  const bodyKey = key + (bandedBay ? 'B' : ashlarBay ? 'Wall' : 'Body');
  const naveKey = nave?.bounds ? key + (bandedBay ? 'N' : 'Nave') : bodyKey;
  const naveHeight = nave ? nave.top - eaves : 0;
  const setback = terrace?.setback ?? 0;
  const solids = [];
  if (terrace?.railing) defMat('anRail', 64, 64, [1.05, 1.05], paintAntonioRail, { alphaTest: 0.5, side: THREE.DoubleSide });
  initShared();
  defMat(frontKey, ...facade.texture, [facade.width, facade.height],
    (g, w, h) => painters[facade.painter](g, w, h, facade.width, facade.height));
  const bodyPaint = sidePainter ? sidePainters[sidePainter] : ashlarBay ? (g, w, h) => paintChurchBay(g, w, h, wall, seed)
    : bandedBay ? (g, w, h) => paintBandedWall(g, w, h, eaves, seed, wall)
    : wall.style === 'pilastered' ? (g, w, h) => paintPilasteredWall(g, w, h, eaves, false, seed, wall)
      : (g, w, h) => paintWall(g, w, h, eaves, seed, wall);
  const bodyHeight = wall.height ?? eaves;
  defMat(bodyKey, 128, 256, [wall.width ?? 4.5, bodyHeight], bodyPaint);
  if (nave?.bounds) defMat(naveKey, 128, 256, [4.5, naveHeight],
    bandedBay ? (g, w, h) => paintBandedWall(g, w, h, naveHeight, seed + 20, wall)
      : (g, w, h) => paintPilasteredWall(g, w, h, naveHeight, true, seed + 10, wall));
  begin(base);
  const naveFront = -1.6;
  if (onlyGroup === undefined) {
    const points = pairsOf(footprint);
    const lowest = Math.min(...points.map(point => terrain(...point)));
    const [ox, oz] = origin, [nx, nz] = normal;
    const toLocal = ([x, z]) => {
      const dx = x - ox, dz = z - oz;
      return [dx * nz - dz * nx, dx * nx + dz * nz];
    };
    const body = clipFacadeFront(points, clip ?? -0.1 - setback, toLocal, toWorld);
    prism(bodyKey, body, Math.min(lowest, base) - 1.5, base + eaves, { uvo: [0, -base / bodyHeight] });
    prism('flat', body, base + eaves, base + eaves + 0.12, { c: '#a39a8c' });
    solids.push([setback ? body.flat() : footprint, null, base + eaves]);
    if (nave) {
      const [x0, x1, z0, z1] = nave.bounds ?? [-nave.halfWidth, nave.halfWidth, naveFront, nave.back];
      const naveScale = nave.bounds ? naveHeight : eaves;
      if (nave.top > eaves) bx(naveKey, matrix, x0, x1, eaves, nave.top,
        nave.reverseDepth ? z1 : z0, nave.reverseDepth ? z0 : z1, { uvo: [0, -(base + eaves) / naveScale] });
      const center = at(nave.bounds ? (x0 + x1) / 2 : 0, 0, (z0 + z1) / 2);
      const roofFrame = nave.bounds && !bandedBay ? mul(center, nave.quarterTurn ? rotY(PI / 2) : tr(0, 0, 0)) : center;
      const width = nave.bounds ? x1 - x0 : nave.halfWidth * 2, depth = z0 - z1;
      gable('tile', naveKey, roofFrame, nave.quarterTurn ? depth : width, nave.quarterTurn ? width : depth,
        nave.top, nave.rise, { ov: 0.35, c: '#b8744f', wc: wall.base });
      const rear = [toWorld(x0, z1), toWorld(x1, z1)], front = [toWorld(x0, z0), toWorld(x1, z0)];
      const ring = nave.bounds && !nave.reverseDepth ? [...front, ...rear.reverse()] : [...rear, ...front.reverse()];
      solids.push([ring.flat(), null, base + nave.top + nave.rise]);
    }
    for (const item of beforeFacade ?? []) emitOrnament(item, matrix, terrain, base, emitParts);
  }
  extrude(frontKey, drawShape(facade), facade.depth ?? 1.3, {
    M: at(0, terrace?.lift ?? 0, facade.z ?? -1.35 - setback), uv: 'keep', uvk: [1 / facade.width, 1 / facade.height], uvo: [0.5, 0], cs: 8, noao: true,
  });
  for (const item of ornaments) emitOrnament(item, matrix, terrain, base, emitParts);
  const group = end(definition.placement.renderName);
  if (onlyGroup === undefined) {
    for (const { outline, height } of extraSolids ?? []) {
      const top = Array.isArray(height) ? height.reduce((value, rise) => value + rise, base) : base + height;
      solids.push([outline, null, top]);
    }
    group.userData.solids = solids;
  }
  return group;
}
