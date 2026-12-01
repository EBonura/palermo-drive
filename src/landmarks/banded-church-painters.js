import { PI, noiseDots, streaks } from '../lmc-kit.js';

// Facade texture resources for the banded bay and stucco church family.
function P(g, w, h, FW, FH) {
  const sx = w / FW, sy = h / FH, X = x => (x + FW / 2) * sx, Y = y => h - y * sy;
  const R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const arch = (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  const tri = (x0, x1, y, hh, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(x0), Y(y)); g.lineTo(X((x0 + x1) / 2), Y(y + hh)); g.lineTo(X(x1), Y(y)); g.fill(); };
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), r * sx, 0, 2 * PI); g.fill(); };
  const pil = (x, y0, y1, ww, c, hi = 'rgba(255,240,205,0.30)', sh = 'rgba(50,30,15,0.30)') => { R(x - ww / 2, y0, x + ww / 2, y1, c); R(x - ww / 2, y0, x - ww / 2 + 0.1, y1, hi); R(x + ww / 2 - 0.12, y0, x + ww / 2, y1, sh); R(x - ww / 2 - 0.1, y1 - 0.4, x + ww / 2 + 0.1, y1, c); R(x - ww / 2 - 0.1, y1 - 0.4, x + ww / 2 + 0.1, y1 - 0.34, sh); };
  const shade = (yTop, len) => { const gs = g.createLinearGradient(0, Y(yTop), 0, Y(yTop - len)); gs.addColorStop(0, 'rgba(50,30,15,0.28)'); gs.addColorStop(1, 'rgba(50,30,15,0)'); g.fillStyle = gs; g.fillRect(0, Y(yTop), w, len * sy); };
  const foot = () => { const gb = g.createLinearGradient(0, Y(0), 0, Y(3)); gb.addColorStop(0, 'rgba(40,28,18,0.32)'); gb.addColorStop(1, 'rgba(40,28,18,0)'); g.fillStyle = gb; g.fillRect(0, Y(3), w, 3 * sy); };
  return { sx, sy, X, Y, R, arch, tri, circ, pil, shade, foot };
}
// side wall bay 4.5 m wide: plaster, a stone pilaster edge each side, one arched window, a cornice
export function paintBandedWall(g, w, h, hm, seed, { base, trim: stone, highlight: trim }) {
  const sx = w / 4.5, sy = h / hm, X = x => x * sx, Y = y => h - y * sy;
  const R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const arch = (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 70, 2, seed, ['rgba(130,105,70,0.09)', 'rgba(255,248,230,0.08)']);
  R(0, 0, 0.5, hm, stone); R(4.0, 0, 4.5, hm, stone);
  if (hm > 6) { R(0, 0, 4.5, 0.9, 'rgba(70,55,40,0.35)'); arch(2.25, hm - 5.6, hm - 1.7, 1.5, stone); arch(2.25, hm - 5.35, hm - 1.95, 1.0, '#2b3540'); }
  else { arch(2.25, hm * 0.2, hm - 0.8, 1.3, stone); arch(2.25, hm * 0.2 + 0.2, hm - 1.0, 0.9, '#2b3540'); }
  R(0, hm - 0.6, 4.5, hm, trim); R(0, hm - 0.95, 4.5, hm - 0.6, 'rgba(50,30,15,0.28)');
  streaks(g, w, h, 10, seed + 5, 0.1, 80, '70,50,35');
}
const SO_LOW = 9.3, SO_UPC = 14.2, SO_APEX = 15.8, SO_STN = '#c7a064', SO_WH = '#efe8d9', SO_MAR = '#b9b3a6';
function paintSO(g, w, h) {
  const { R, arch, tri, circ, pil, shade, foot, X, Y, sx } = P(g, w, h, 12.8, SO_APEX);
  g.fillStyle = SO_WH; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 55, 2, 7101, ['rgba(150,125,90,0.08)', 'rgba(255,250,240,0.10)']);
  R(-6.4, 0, 6.4, 1.0, '#a89880');
  for (const sg of [-1, 1]) {
    for (const [c, ww] of [[2.5, 1.2], [4.5, 1.8]]) {
      const x = sg * c; pil(x, 1.0, SO_LOW - 1.3, ww, SO_STN);
      R(x - ww / 2 + 0.22, 1.6, x + ww / 2 - 0.22, 2.9, '#b78e55'); R(x - ww / 2 + 0.22, 3.4, x + ww / 2 - 0.22, SO_LOW - 1.9, 'rgba(120,85,45,0.28)');
    }
  }
  R(-6.4, SO_LOW - 1.3, 6.4, SO_LOW, SO_STN); R(-6.4, SO_LOW - 1.3, 6.4, SO_LOW - 1.2, 'rgba(50,30,15,0.4)');
  for (let x = -5.6; x <= 5.7; x += 1.6) R(x - 0.25, SO_LOW - 1.15, x + 0.25, SO_LOW - 0.45, '#b78e55');
  R(-6.4, SO_LOW - 0.25, 6.4, SO_LOW, '#d9b278');
  // portal: grey marble, door, broken curved pediment
  R(-2.0, 1.0, 2.0, 6.0, SO_MAR); R(-1.1, 1.0, 1.1, 5.8, '#3b2b20'); R(-0.03, 1.0, 0.03, 5.8, '#1d140d');
  for (let y = 1.6; y < 5.6; y += 1.2) { R(-1.0, y, -0.1, y + 1.0, 'rgba(0,0,0,0.14)'); R(0.1, y, 1.0, y + 1.0, 'rgba(0,0,0,0.14)'); }
  R(-2.4, 5.9, 2.4, 6.5, '#a8a396'); R(-1.95, 6.5, 1.95, 6.7, '#8f8a7e');
  for (const sg of [-1, 1]) { g.fillStyle = SO_MAR; g.beginPath(); g.moveTo(X(sg * 2.2), Y(6.6)); g.quadraticCurveTo(X(sg * 1.6), Y(7.6), X(sg * 0.9), Y(7.5)); g.quadraticCurveTo(X(sg * 1.3), Y(7.2), X(sg * 1.5), Y(6.6)); g.fill(); }
  circ(-1.7, 4.3, 0.28, '#8f8a7e'); circ(1.7, 4.3, 0.28, '#8f8a7e'); R(-2.0, 0.0, 2.0, 1.0, '#9d978a');
  // upper order
  R(-6.4, SO_LOW, 6.4, SO_UPC, SO_WH);
  for (const sg of [-1, 1]) {
    R(sg * 4.8 - 1.55, SO_LOW, sg * 4.8 + 1.55, SO_LOW + 1.3, SO_STN); R(sg * 4.8 - 1.4, SO_LOW + 0.2, sg * 4.8 + 1.4, SO_LOW + 1.1, '#d6ccb8');
    pil(sg * 3.2, SO_LOW + 1.3, SO_UPC - 0.9, 0.75, SO_STN); pil(sg * 6.0, SO_LOW + 1.3, SO_UPC - 0.9, 0.7, SO_STN);
    arch(sg * 4.65, SO_LOW + 1.4, 13.9, 1.9, SO_STN); arch(sg * 4.65, SO_LOW + 1.5, 13.6, 1.35, '#27221d');
    R(sg * 4.65 - 0.65, SO_LOW + 1.5, sg * 4.65 + 0.65, SO_LOW + 2.4, '#d9cdb4'); for (let b = -0.5; b <= 0.5; b += 0.25) R(sg * 4.65 + b - 0.04, SO_LOW + 1.55, sg * 4.65 + b + 0.04, SO_LOW + 2.35, '#6a5c4a');
  }
  R(-2.9, 9.8, 2.9, 13.4, SO_STN); R(-2.65, 10.05, 2.65, 13.15, '#e6dcc6');
  R(-1.15, 9.7, 1.15, 13.0, SO_STN); R(-0.8, 9.95, 0.8, 12.4, '#2f3d4c'); for (const y of [10.7, 11.5]) R(-0.8, y, 0.8, y + 0.06, '#8d7b5f'); R(-0.03, 9.95, 0.03, 12.4, '#8d7b5f');
  g.fillStyle = SO_STN; g.beginPath(); g.ellipse(X(0), Y(12.95), 1.5 * sx, 0.55 * sx, 0, PI, 0); g.fill(); R(-1.5, 12.9, 1.5, 13.0, '#a98250');
  for (const sg of [-1, 1]) { R(sg * 1.65 - 0.45, 10.0, sg * 1.65 + 0.45, 12.4, '#bd9660'); circ(sg * 1.65, 10.15, 0.4, '#a98250'); circ(sg * 1.65, 12.0, 0.25, '#d2ac74'); }
  R(-6.4, SO_UPC - 0.9, 6.4, SO_UPC, SO_STN); R(-6.4, SO_UPC - 0.95, 6.4, SO_UPC - 0.88, 'rgba(50,30,15,0.4)');
  tri(-4.4, 4.4, SO_UPC, 1.6, SO_STN); tri(-3.7, 3.7, SO_UPC + 0.22, 1.15, SO_WH); circ(0, SO_UPC + 0.75, 0.45, '#b8956a');
  shade(SO_LOW, 1.6); shade(SO_UPC, 1.4); streaks(g, w, h, 30, 7102, 0.1, 100, '70,50,35'); foot();
}

const LU_LOW = 7.6, LU_ATT = 9.0, LU_UPC = 12.2, LU_APEX = 14.2, LU_ST = '#a89680', LU_LT = '#b9a68a', LU_DK = '#7d6e5a', LU_PL = '#d4b98f';
function paintLU(g, w, h) {
  const { R, arch, tri, circ, pil, shade, foot, X, Y, sx } = P(g, w, h, 11.2, LU_APEX);
  g.fillStyle = LU_ST; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 45, 2, 7201, ['rgba(70,55,38,0.12)', 'rgba(235,220,190,0.10)', 'rgba(40,30,20,0.10)']);
  g.fillStyle = 'rgba(60,45,30,0.12)'; for (let y = 1.7; y < LU_LOW - 1.5; y += 0.55) g.fillRect(0, Y(y), w, 1);
  R(-5.6, 0, 5.6, 1.7, '#8c7c66');
  for (const sg of [-1, 1]) {
    pil(sg * 2.05, 1.7, LU_LOW - 1.4, 0.8, LU_LT); pil(sg * 3.25, 1.7, LU_LOW - 1.4, 0.8, LU_LT); pil(sg * 5.3, 1.7, LU_LOW - 1.4, 0.6, LU_LT);
    R(sg * 4.3 - 0.5, 1.7, sg * 4.3 + 0.5, 3.0, LU_DK); arch(sg * 4.3, 1.9, 3.9, 1.0, '#5b4e3d'); arch(sg * 4.3, 2.1, 3.7, 0.7, '#3d3429');
    R(sg * 4.3 - 0.5, 4.7, sg * 4.3 + 0.5, 6.0, 'rgba(70,55,38,0.3)');
  }
  R(-1.3, 0, 1.3, 4.0, LU_LT); R(-1.0, 0, 1.0, 3.7, '#4a3626'); R(-0.03, 0, 0.03, 3.7, '#2a1d12'); for (let y = 0.5; y < 3.5; y += 1.0) { R(-0.9, y, -0.08, y + 0.8, 'rgba(0,0,0,0.14)'); R(0.08, y, 0.9, y + 0.8, 'rgba(0,0,0,0.14)'); }
  tri(-1.8, 1.8, 4.0, 1.1, LU_LT); tri(-1.3, 1.3, 4.12, 0.7, LU_DK);
  R(-5.6, LU_LOW - 1.4, 5.6, LU_LOW, LU_LT); R(-5.6, LU_LOW - 1.4, 5.6, LU_LOW - 1.3, 'rgba(40,30,20,0.4)'); R(-5.6, LU_LOW - 1.0, 5.6, LU_LOW - 0.6, LU_DK);
  for (const sg of [-1, 1]) { R(sg * 2.65 - 0.65, LU_LOW - 1.2, sg * 2.65 + 0.65, LU_LOW - 0.5, '#8c7c66'); R(sg * 5.3 - 0.4, LU_LOW - 1.2, sg * 5.3 + 0.4, LU_LOW - 0.5, '#8c7c66'); }
  // attic with the garland panel
  R(-5.4, LU_LOW, 5.4, LU_ATT, LU_ST); R(-2.5, LU_LOW + 0.3, 2.5, LU_ATT - 0.2, '#9a8870');
  g.strokeStyle = LU_DK; g.lineWidth = 1.5; for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(X(sg * 2.2), Y(8.7)); g.quadraticCurveTo(X(sg * 1.1), Y(7.8), X(0), Y(8.7)); g.stroke(); }
  R(-5.4, LU_ATT - 0.2, 5.4, LU_ATT, LU_LT);
  // scroll wings in plaster, upper order in stone
  R(-5.6, LU_ATT, 5.6, LU_UPC, LU_PL);
  noiseDots(g, w, h, w * h / 70, 2, 7202, ['rgba(130,100,60,0.10)', 'rgba(255,245,220,0.10)']);
  R(-3.3, LU_ATT, 3.3, LU_UPC, LU_ST);
  for (const sg of [-1, 1]) { pil(sg * 2.1, LU_ATT, LU_UPC - 0.6, 0.55, LU_LT); pil(sg * 2.9, LU_ATT, LU_UPC - 0.6, 0.55, LU_LT); }
  R(-0.95, 9.6, 0.95, 11.9, LU_LT); R(-0.7, 9.8, 0.7, 11.7, '#3a3a32'); R(-0.03, 9.8, 0.03, 11.7, '#8d7b5f'); R(-0.7, 10.7, 0.7, 10.75, '#8d7b5f');
  g.fillStyle = LU_LT; g.beginPath(); g.ellipse(X(0), Y(11.9), 1.35 * sx, 0.5 * sx, 0, PI, 0); g.fill(); R(-1.35, 11.85, 1.35, 11.95, LU_DK);
  R(-3.6, LU_UPC - 0.55, 3.6, LU_UPC, LU_LT); R(-3.6, LU_UPC - 0.6, 3.6, LU_UPC - 0.53, 'rgba(40,30,20,0.4)');
  tri(-3.7, 3.7, LU_UPC, 2.0, LU_LT); tri(-3.0, 3.0, LU_UPC + 0.18, 1.55, '#9a8870'); circ(0, LU_UPC + 0.85, 0.38, LU_DK);
  shade(LU_LOW, 1.5); shade(LU_UPC, 1.2); streaks(g, w, h, 34, 7203, 0.12, 100, '60,45,30'); foot();
}

const AN_WING = 9.6, AN_ENT = 13.0, AN_TOP = 14.2, AN_APEX = 16.8, AN_OC = '#d4a65a', AN_WH = '#f0eadc';
function paintAN(g, w, h) {
  const { R, arch, tri, circ, pil, shade, foot, X, Y, sx } = P(g, w, h, 17.1, AN_APEX);
  g.fillStyle = AN_WH; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 55, 2, 7301, ['rgba(150,125,90,0.08)', 'rgba(255,250,240,0.10)']);
  R(-8.55, 0, 8.55, 1.1, '#a89880');
  // wings: ochre end pilaster, cornice, oculus
  for (const sg of [-1, 1]) {
    pil(sg * 8.0, 1.1, AN_WING - 1.0, 1.1, AN_OC); R(sg * 6.4 - 1.6, AN_WING - 1.0, sg * 6.4 + 1.6, AN_WING, AN_OC); R(sg * 6.4 - 1.6, AN_WING - 1.05, sg * 6.4 + 1.6, AN_WING - 0.98, 'rgba(50,30,15,0.4)');
    circ(sg * 6.5, 6.4, 0.95, AN_OC); circ(sg * 6.5, 6.4, 0.7, '#2b3540'); R(sg * 6.5 - 1.2, 3.6, sg * 6.5 + 1.2, 3.75, 'rgba(0,0,0,0.05)');
  }
  // central front: corner pilasters, entablature with a frieze of blocks, pediment with an oculus
  for (const sg of [-1, 1]) { pil(sg * 4.05, 1.1, AN_ENT - 0.3, 1.3, AN_OC); R(sg * 4.05 - 0.45, 1.8, sg * 4.05 + 0.45, AN_ENT - 1.5, 'rgba(120,85,45,0.22)'); }
  R(-4.7, AN_ENT, 4.7, AN_TOP, AN_OC); R(-4.7, AN_ENT + 0.2, 4.7, AN_TOP - 0.45, AN_WH);
  for (let x = -4.2; x <= 4.3; x += 1.2) { R(x - 0.25, AN_ENT + 0.2, x + 0.25, AN_TOP - 0.45, AN_OC); R(x - 0.15, AN_ENT + 0.35, x - 0.1, AN_TOP - 0.55, 'rgba(120,85,45,0.5)'); R(x + 0.1, AN_ENT + 0.35, x + 0.15, AN_TOP - 0.55, 'rgba(120,85,45,0.5)'); }
  tri(-4.7, 4.7, AN_TOP, 2.6, AN_OC); tri(-4.0, 4.0, AN_TOP + 0.28, 2.05, AN_WH); circ(0, AN_TOP + 1.05, 0.62, AN_OC); circ(0, AN_TOP + 1.05, 0.42, '#2b3540');
  // portal, curved broken pediment, window with scrolls
  R(-1.9, 1.1, 1.9, 5.6, AN_OC); R(-1.2, 1.1, 1.2, 5.3, '#2d4a52'); R(-0.03, 1.1, 0.03, 5.3, '#12222a');
  for (let y = 1.6; y < 5.0; y += 0.9) for (const x of [-0.95, -0.4, 0.4, 0.95]) circ(x, y, 0.06, '#9ab0b0');
  circ(0, 5.95, 0.4, '#8c6a3c'); R(-2.4, 5.6, 2.4, 6.3, '#c39648'); R(-2.5, 6.25, 2.5, 6.4, 'rgba(50,30,15,0.45)');
  for (const sg of [-1, 1]) { g.fillStyle = AN_OC; g.beginPath(); g.moveTo(X(sg * 2.5), Y(6.4)); g.quadraticCurveTo(X(sg * 2.3), Y(7.4), X(sg * 0.6), Y(7.5)); g.lineTo(X(sg * 0.6), Y(6.9)); g.quadraticCurveTo(X(sg * 1.5), Y(6.9), X(sg * 1.8), Y(6.4)); g.fill(); }
  R(-0.7, 6.4, 0.7, 7.6, '#c39648');
  R(-1.0, 7.6, 1.0, 11.0, AN_OC); R(-0.7, 7.85, 0.7, 10.75, '#31404a'); R(-0.03, 7.85, 0.03, 10.75, '#7a6a52'); for (const y of [8.7, 9.7]) R(-0.7, y, 0.7, y + 0.05, '#7a6a52');
  R(-1.35, 10.95, 1.35, 11.4, '#c39648'); g.fillStyle = '#c39648'; g.beginPath(); g.moveTo(X(-0.8), Y(11.4)); g.lineTo(X(0), Y(11.9)); g.lineTo(X(0.8), Y(11.4)); g.fill();
  for (const sg of [-1, 1]) { circ(sg * 1.5, 7.9, 0.4, AN_OC); circ(sg * 1.5, 7.9, 0.2, AN_WH); R(sg * 1.5 - 0.1, 7.9, sg * 1.5 + 0.1, 8.9, AN_OC); }
  shade(AN_ENT, 1.5); shade(AN_WING, 1.2); streaks(g, w, h, 30, 7302, 0.09, 100, '70,50,35'); foot();
}

const GR_LOW = 10.2, GR_BAL = 11.9, GR_UPC = 16.9, GR_TOP = 19.4, GR_SIDE = 20.8, GR_ST = '#9d8e74', GR_LT = '#b3a489', GR_DK = '#625542';
const GR_PIL = [2.62, 3.5, 6.12], GR_UPIL = [2.3, 3.05];   // pilaster centres: the pair and the corner one below, the pair above
function paintGR(g, w, h) {
  const { R, arch, tri, circ, shade, foot, X, Y, sx, sy } = P(g, w, h, 13.0, GR_TOP);
  g.fillStyle = GR_ST; g.fillRect(0, 0, w, h);
  const r = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  for (let y = 0, j = 0; y < GR_TOP; y += 0.55, j++) { for (let x = -6.5 - (j % 2) * 0.6, i = 0; x < 6.5; x += 1.25, i++) { const v = r(j * 41 + i * 13 + 5); if (v < 0.42) R(x, y, x + 1.22, y + 0.52, v < 0.2 ? 'rgba(226,208,170,0.3)' : 'rgba(80,66,46,0.2)'); } R(-6.5, y, 6.5, y + 0.035, 'rgba(60,46,30,0.22)'); }
  noiseDots(g, w, h, w * h / 28, 2, 7401, ['rgba(60,48,34,0.2)', 'rgba(228,214,184,0.14)', 'rgba(40,30,20,0.14)']);
  const sunk = (x0, y0, x1, y1) => { R(x0, y0, x1, y1, 'rgba(70,56,38,0.42)'); R(x0 + 0.08, y0, x1, y1 - 0.08, 'rgba(210,192,155,0.4)'); };
  const leaves = (x0, y0, x1, y1, n, seed) => { for (let i = 0; i < n; i++) { const x = x0 + r(seed + i) * (x1 - x0), y = y0 + r(seed + i * 7 + 3) * (y1 - y0); circ(x + 0.04, y - 0.05, 0.1, 'rgba(50,38,24,0.55)'); circ(x, y, 0.09, r(seed + i * 3) < 0.5 ? '#dccba8' : '#b5a283'); } };
  const swag = (x0, x1, y, drop) => { for (let i = 0; i <= 12; i++) { const t = i / 12, x = x0 + (x1 - x0) * t, yy = y - drop * 4 * t * (1 - t), rr = 0.08 + 0.1 * Math.sin(PI * t); circ(x + 0.04, yy - 0.06, rr, 'rgba(46,34,22,0.5)'); circ(x, yy, rr, i % 2 ? '#d8c6a0' : '#bba886'); } };
  const volute = (x, y, rr) => { g.strokeStyle = 'rgba(58,45,28,0.8)'; g.lineWidth = Math.max(1, sx * 0.09); g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 4.6 * PI, q = rr * (1 - i / 66); const px = X(x + Math.sign(x) * Math.cos(a) * q), py = Y(y + Math.sin(a) * q); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); };
  // plinth with its panels
  R(-6.5, 0, 6.5, 1.75, '#948773'); R(-6.5, 1.6, 6.5, 1.75, GR_LT); for (const x of [-5.0, -3.06, 3.06, 5.0]) sunk(x - 0.6, 0.35, x + 0.6, 1.3);
  // the lower order: pilasters with sunk shafts and carved capitals
  for (const sg of [-1, 1]) for (const c of GR_PIL) { const x = sg * c, hw_ = 0.36; R(x - hw_, 1.75, x + hw_, 8.6, GR_LT); sunk(x - 0.2, 2.1, x + 0.2, 7.6); R(x - hw_ - 0.07, 1.75, x + hw_ + 0.07, 2.0, '#d0c0a0'); R(x - hw_ - 0.07, 7.85, x + hw_ + 0.07, 8.6, '#b9a888'); leaves(x - hw_, 7.9, x + hw_, 8.45, 14, 100 + c * 17 + sg); R(x - hw_ - 0.1, 8.45, x + hw_ + 0.1, 8.62, '#d8c8a6'); }
  // side windows in their scrolled frames
  for (const sg of [-1, 1]) { const x = sg * 4.8; R(x - 0.86, 3.35, x + 0.86, 6.45, GR_LT); R(x - 0.68, 3.5, x + 0.68, 6.3, '#7a6c56'); R(x - 0.5, 3.65, x + 0.5, 6.1, '#1e1b18'); g.strokeStyle = '#6e6456'; g.lineWidth = 1; for (let i = -6; i <= 10; i++) { g.save(); g.beginPath(); g.rect(X(x - 0.5), Y(6.1), sx, 2.45 * sy); g.clip(); g.beginPath(); g.moveTo(X(x - 0.5 + i * 0.25), Y(3.65)); g.lineTo(X(x - 0.5 + i * 0.25 + 1.2), Y(6.1)); g.moveTo(X(x + 0.5 - i * 0.25), Y(3.65)); g.lineTo(X(x - 0.7 - i * 0.25), Y(6.1)); g.stroke(); g.restore(); }
    swag(x - 0.8, x + 0.8, 7.1, 0.3); leaves(x - 0.7, 6.5, x + 0.7, 6.85, 14, 300 + sg); leaves(x - 0.6, 2.7, x + 0.6, 3.25, 14, 320 + sg); circ(x, 7.45, 0.18, '#d4c29e'); }
  // the door and its frame: consoles with hanging fruit, a frieze of garlands and heads, a triangular pediment
  R(-1.75, 0.9, 1.75, 6.5, GR_LT); R(-1.45, 0.9, 1.45, 6.25, GR_DK); R(-1.2, 0.9, 1.2, 6.0, '#3e2620'); R(-0.025, 0.9, 0.025, 6.0, '#180c08');
  for (let y = 1.15; y < 5.6; y += 0.82) for (const x of [-1.08, -0.56, 0.1, 0.62]) { R(x, y, x + 0.46, y + 0.66, 'rgba(14,6,4,0.45)'); R(x + 0.08, y + 0.08, x + 0.4, y + 0.58, '#4c3027'); R(x + 0.08, y + 0.53, x + 0.4, y + 0.58, 'rgba(255,200,170,0.15)'); }
  for (const sg of [-1, 1]) { leaves(sg * 1.98 - 0.25, 2.0, sg * 1.98 + 0.25, 4.6, 34, 400 + sg); volute(sg * 1.98, 4.95, 0.36); }
  R(-1.9, 6.45, 1.9, 7.4, '#a08f72'); swag(-1.75, -0.2, 7.15, 0.38); swag(0.2, 1.75, 7.15, 0.38); for (const x of [-1.0, 1.0]) circ(x, 7.15, 0.2, '#ded0ae'); R(-0.18, 6.35, 0.18, 7.45, '#d6c5a1'); leaves(-0.18, 6.5, 0.18, 7.35, 8, 450);
  R(-2.2, 7.45, 2.2, 7.7, '#d8c8a6'); tri(-2.2, 2.2, 7.7, 1.45, GR_LT); tri(-1.6, 1.6, 7.82, 0.95, '#8d7c60'); tri(-1.45, 1.45, 7.82, 0.82, '#a99877');
  for (const sg of [-1, 1]) { R(sg * 4.8 - 0.85, 8.0, sg * 4.8 + 0.85, 8.5, '#9b8b6e'); circ(sg * 4.8, 8.25, 0.14, '#d8c8a6'); }
  // the carved frieze and the main cornice
  R(-6.5, 8.62, 6.5, 9.35, '#b6a585'); for (const [a, b] of [[-6.4, -2.2], [2.2, 6.4]]) leaves(a, 8.7, b, 9.25, 70, 500 + a); for (const sg of [-1, 1]) for (const c of GR_PIL) { circ(sg * c, 8.98, 0.24, '#ded0ae'); circ(sg * c, 8.98, 0.1, GR_DK); }
  R(-6.5, 9.35, 6.5, GR_LOW, GR_LT); R(-6.5, 9.35, 6.5, 9.47, 'rgba(40,30,18,0.55)'); R(-6.5, 9.75, 6.5, 9.85, 'rgba(40,30,18,0.35)');
  // the attic: panels with garlands, diamond panels over the pilasters, the little balustrade in the middle
  R(-6.5, GR_LOW, 6.5, GR_BAL, '#ad9d80');
  for (const sg of [-1, 1]) { sunk(sg * 4.85 - 1.1, 10.4, sg * 4.85 + 1.1, 11.55); swag(sg * 4.85 - 0.85, sg * 4.85 + 0.85, 11.3, 0.45); const x = sg * 2.65; sunk(x - 0.7, 10.4, x + 0.7, 11.55); g.strokeStyle = '#dccba8'; g.lineWidth = Math.max(1, sx * 0.08); g.beginPath(); g.moveTo(X(x - 0.55), Y(10.98)); g.lineTo(X(x), Y(11.45)); g.lineTo(X(x + 0.55), Y(10.98)); g.lineTo(X(x), Y(10.5)); g.closePath(); g.stroke(); circ(x, 10.98, 0.13, '#dccba8'); }
  R(-1.55, GR_LOW, 1.55, GR_BAL, '#3a3128'); for (let x = -1.3; x <= 1.31; x += 0.37) { R(x - 0.075, 10.35, x + 0.075, 11.65, GR_LT); circ(x, 10.85, 0.14, GR_LT); }
  R(-1.55, GR_LOW, 1.55, 10.38, GR_LT); R(-1.55, 11.6, 1.55, GR_BAL, GR_LT); R(-6.5, GR_BAL - 0.18, 6.5, GR_BAL + 0.1, '#d3c3a1');
  // the upper order: the arched window with its fan of glazing bars, paired pilasters with shell capitals and drops, the scrolled wings
  R(-5.4, GR_BAL + 0.1, 5.4, GR_UPC, GR_ST); noiseDots(g, w, Y(GR_BAL), w * 70, 2, 7403, ['rgba(60,48,34,0.16)', 'rgba(228,214,184,0.12)']);
  for (const sg of [-1, 1]) { for (const c of GR_UPIL) { const x = sg * c; R(x - 0.31, GR_BAL + 0.1, x + 0.31, 16.1, GR_LT); sunk(x - 0.17, 12.3, x + 0.17, 14.2); leaves(x - 0.25, 14.3, x + 0.25, 15.1, 14, 600 + c * 9 + sg); circ(x, 15.62, 0.33, '#d8c8a6'); for (let a = -2; a <= 2; a++) { g.strokeStyle = 'rgba(70,54,32,0.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(x), Y(15.35)); g.lineTo(X(x + a * 0.14), Y(15.9)); g.stroke(); } } volute(sg * 4.35, 12.95, 0.78); leaves(sg * 3.9 - 0.35, 13.9, sg * 3.9 + 0.35, 15.2, 18, 650 + sg); }
  arch(0, GR_BAL, 16.35, 3.5, GR_LT); arch(0, GR_BAL, 16.1, 3.0, '#8a7a5e'); arch(0, GR_BAL, 15.85, 2.5, '#5a4c3a'); arch(0, GR_BAL + 0.1, 15.65, 2.15, '#56656e');
  { const gr_ = g.createLinearGradient(0, Y(15.6), 0, Y(12)); gr_.addColorStop(0, 'rgba(190,205,215,0.5)'); gr_.addColorStop(1, 'rgba(190,205,215,0.05)'); arch(0, GR_BAL + 0.1, 15.65, 2.15, gr_); }
  g.strokeStyle = '#3a3026'; g.lineWidth = Math.max(1, sx * 0.07); for (const x of [-0.45, 0.45]) R(x - 0.035, GR_BAL, x + 0.035, 14.55, '#3a3026'); R(-1.075, 14.5, 1.075, 14.6, '#3a3026'); for (let i = 1; i < 6; i++) { const a = i / 6 * PI; g.beginPath(); g.moveTo(X(0), Y(14.55)); g.lineTo(X(Math.cos(a) * 1.05), Y(14.55 + Math.sin(a) * 1.05)); g.stroke(); } g.beginPath(); g.arc(X(0), Y(14.55), 0.55 * sx, PI, 2 * PI); g.stroke();
  R(-0.15, 16.0, 0.15, 16.5, '#ddceac');
  R(-3.7, 16.1, 3.7, GR_UPC, GR_LT); R(-3.7, 16.1, 3.7, 16.2, 'rgba(40,30,18,0.5)'); R(-3.7, 16.5, 3.7, 16.58, 'rgba(40,30,18,0.35)');
  // the broken curved pediment, the two scrolls and the coat of arms between them
  R(-3.9, GR_UPC, 3.9, GR_TOP, GR_ST);
  for (const sg of [-1, 1]) { g.strokeStyle = GR_LT; g.lineWidth = 0.42 * sx; g.beginPath(); g.moveTo(X(sg * 3.75), Y(17.05)); g.quadraticCurveTo(X(sg * 2.9), Y(18.45), X(sg * 1.35), Y(18.55)); g.stroke(); volute(sg * 1.15, 18.25, 0.48); leaves(sg * 2.2 - 0.6, 17.1, sg * 2.2 + 0.6, 17.6, 16, 700 + sg); }
  circ(0, 18.05, 0.8, '#d8c8a6'); circ(0, 18.05, 0.55, '#a8977a'); leaves(-0.75, 17.15, 0.75, 18.9, 34, 750); g.fillStyle = '#ded0ae'; g.beginPath(); g.ellipse(X(0), Y(18.05), 0.36 * sx, 0.5 * sy, 0, 0, 2 * PI); g.fill();
  shade(GR_LOW - 0.85, 0.9); shade(GR_UPC - 0.8, 0.7); streaks(g, w, h, 44, 7402, 0.17, 120, '44,34,24'); foot();
}
// the plain cream flank of the block the church stands in: three floors of small windows
function paintGrSide(g, w, h) {
  const sx = w / 4.5, sy = h / GR_SIDE, R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(x0 * sx, h - y1 * sy, (x1 - x0) * sx, (y1 - y0) * sy); };
  g.fillStyle = '#d6c4a2'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, w * h / 60, 2.5, 7431, ['rgba(130,105,70,0.1)', 'rgba(255,248,230,0.1)']);
  R(0, 0, 4.5, 2.2, 'rgba(105,92,72,0.45)');
  for (const y of [6.2, 11.4, 16.4]) { R(1.55, y - 0.15, 2.95, y + 2.05, '#bda882'); R(1.75, y, 2.75, y + 1.85, '#4a4238'); R(2.22, y, 2.28, y + 1.85, '#8d7f66'); }
  R(0, GR_SIDE - 0.4, 4.5, GR_SIDE, '#bca780'); streaks(g, w, h, 12, 7432, 0.13, 110, '80,62,42');
}

export const bandedFacadePainters = Object.freeze({
  'sant-orsola': paintSO, 'madonna-del-lume': paintLU, 'sant-antonio-padova': paintAN, 'santa-maria-grotta-cassaro': paintGR,
});
export { paintGrSide };
