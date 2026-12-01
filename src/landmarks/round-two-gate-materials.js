import { defMat, noiseDots, PI, RNG, streaks } from '../lmc-kit.js';

// canvas painter in metres
function painter(g, w, h, FW, FH, x0 = -FW / 2) {
  const sx = w / FW, sy = h / FH, X = x => (x - x0) * sx, Y = y => h - y * sy;
  const R = (a, b, c, d, col) => { g.fillStyle = col; g.fillRect(X(a), Y(d), (c - a) * sx, (d - b) * sy); };
  const poly = (p, col) => { g.fillStyle = col; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath(); g.fill(); };
  const line = (a, b, c, d, t, col) => { g.strokeStyle = col; g.lineWidth = Math.max(1, t * sx); g.beginPath(); g.moveTo(X(a), Y(b)); g.lineTo(X(c), Y(d)); g.stroke(); };
  const arch = (x, y0, y1, ww, col) => { const r = ww / 2; g.fillStyle = col; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.ellipse(X(x), Y(y1 - r), r * sx, r * sy, 0, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  const blob = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(X(x), Y(y), rx * sx, ry * sy, 0, 0, 2 * PI); g.fill(); };
  return { R, poly, line, arch, blob, X, Y, sx, sy };
}
const VW = 5.8, VH = 20.1, VOCH = '#caa674';
function vicFront(g, w, h) {
  const p = painter(g, w, h, VW, VH), { R, arch, line } = p;
  g.fillStyle = VOCH; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, 900, 2.2, 5101, ['rgba(120,85,50,0.10)', 'rgba(255,240,205,0.10)']);
  const r = RNG(5102);
  for (let i = 0; i < 26; i++) p.blob(-2.9 + r() * 5.8, r() * r() * 4.4, 0.2 + r() * 0.55, 0.12 + r() * 0.45, r() < 0.5 ? 'rgba(232,216,184,0.55)' : 'rgba(110,80,50,0.28)');   // peeled render at the foot
  // the niche between the columns: a moulded frame, the hollow in shade on its upper left, a sill
  arch(0, 5.55, 10.85, 3.15, '#dcba88'); arch(0, 5.55, 10.55, 2.6, '#a98a62'); arch(0.22, 5.55, 10.3, 2.15, '#c09c6c');
  R(-1.85, 5.3, 1.85, 5.58, '#dcbb8a'); R(-1.85, 5.1, 1.85, 5.3, 'rgba(70,45,25,0.35)'); R(-1.55, 8.9, -1.25, 9.1, '#dcbb8a'); R(1.25, 8.9, 1.55, 9.1, '#dcbb8a');
  // entablature: architrave lines, the frieze with triglyphs and three carved panels, shadow under the cornice
  R(-VW / 2, 12.35, VW / 2, 13.3, '#c2a070'); R(-VW / 2, 12.78, VW / 2, 12.86, 'rgba(70,45,25,0.35)'); R(-VW / 2, 13.2, VW / 2, 13.34, '#dcbd8c');
  R(-VW / 2, 13.34, VW / 2, 14.5, '#bd9c6e');
  for (let i = 0; i < 4; i++) { const x = -2.45 + i * 1.633; for (let k = -1; k <= 1; k++) R(x + k * 0.15 - 0.04, 13.4, x + k * 0.15 + 0.04, 14.4, 'rgba(75,50,28,0.5)'); }
  for (const x of [-1.63, 0, 1.63]) {
    R(x - 0.52, 13.4, x + 0.52, 14.44, '#cfb085'); R(x - 0.44, 13.48, x + 0.44, 14.36, '#9f8360');
    for (let k = 0; k < 16; k++) p.blob(x - 0.36 + r() * 0.72, 13.58 + r() * 0.68, 0.06 + r() * 0.13, 0.05 + r() * 0.1, r() < 0.55 ? '#c9ab80' : '#7e6648');
  }
  R(-VW / 2, 14.3, VW / 2, 14.5, 'rgba(60,40,22,0.4)');
  // the wall behind the balusters, in shade
  R(-2.05, 17.0, 2.05, 19.05, '#8d7352'); R(-2.05, 18.7, 2.05, 19.05, '#6e5a40');
  streaks(g, w, h, 40, 5103, 0.16, 60, '55,38,22');
  line(-VW / 2, 3.45, VW / 2, 3.45, 0.08, 'rgba(70,45,25,0.4)');
}
const LW = 2.6;
function leoPaint(g, w, h) {   // three faces of 2.6 x 3.1 m side by side: a plain sunk panel, then the two lettered ones
  const r = RNG(5301);
  g.fillStyle = '#c8b994'; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, 1500, 2, 5302, ['rgba(90,75,50,0.14)', 'rgba(250,240,215,0.14)']);
  for (let f = 0; f < 3; f++) {
    const p = painter(g, w / 3, h, LW, 3.1), { R } = p;
    g.save(); g.translate(f * w / 3, 0);
    R(-1.05, 0.2, 1.05, 2.85, '#ddcfae'); R(-0.98, 0.27, 0.98, 2.78, '#8f7f60'); R(-0.92, 0.27, 0.98, 2.72, '#c3b390');
    if (f) {
      R(-0.88, 1.65, 0.88, 2.5, '#e2d6b6'); R(-0.8, 1.72, 0.8, 2.43, '#a2906c'); R(-0.74, 1.76, 0.74, 2.37, '#d8caa6'); p.blob(0, 2.55, 0.2, 0.16, '#d8caa6'); p.blob(0, 2.55, 0.1, 0.08, '#8f7f60'); p.blob(0, 1.1, 0.16, 0.34, '#a8967a');
      g.fillStyle = '#3c3224'; g.font = `bold ${Math.round(0.24 * p.sy)}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(f === 1 ? 'REAL TENUTA' : 'LA FAVORITA', p.X(0), p.Y(2.06), 1.42 * p.sx);
    }
    for (let i = 0; i < 9; i++) { const x = -1.3 + r() * 2.6, ww = 0.05 + r() * 0.28; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, `rgba(48,42,34,${0.25 + r() * 0.3})`); gr.addColorStop(0.3 + r() * 0.6, 'rgba(48,42,34,0)'); g.fillStyle = gr; g.fillRect(p.X(x), 0, ww * p.sx, h); }
    g.restore();
  }
}
const MZA = { l: -1.95, r: 1.25, s: 4.4, a: 6.15 }, MZD = { l: -6.35, r: -5.5, h: 2.45 };
function mzArchPath(p, A, grow = 0) {
  const l = A.l - grow, r = A.r + grow, c = (l + r) / 2, a = A.a + grow, k = A.s + (a - A.s) * 0.68;
  p.moveTo(l, -0.6); p.lineTo(l, A.s); p.quadraticCurveTo(l, k, c, a); p.quadraticCurveTo(r, k, r, A.s); p.lineTo(r, -0.6);
}
function mzPaint(g, w, h) {
  const p = painter(g, w, h, 18, 10.5), { R, blob, line, X, Y } = p, r = RNG(5201);
  g.fillStyle = '#8f7e60'; g.fillRect(0, 0, w, h);
  // courses of rough blocks, darker and bigger low down
  for (let y = -0.2; y < 10.5; y += 0.34) for (let x = -9.2 + r() * 0.5; x < 9;) {
    const bw = 0.25 + r() * (x > 0.5 && y < 6 ? 0.75 : 0.45), k = r(), dim = y < 2.5 ? 0.82 : x < -5.5 ? 0.88 : 1;
    const c = [[166, 144, 108], [146, 126, 94], [182, 160, 120], [122, 106, 82], [158, 132, 92]][(k * 5) | 0];
    R(x + 0.03, y + 0.03 + (r() - 0.5) * 0.07, x + bw - 0.02, y + 0.31 + (r() - 0.5) * 0.07, `rgb(${c[0] * dim | 0},${c[1] * dim | 0},${c[2] * dim | 0})`);
    x += bw;
  }
  // remains of render, mostly high on the wall
  for (const [cx, cy, rx, ry, n] of [[-5.2, 6.2, 1.7, 1.3, 34], [-2.9, 7.0, 1.5, 0.9, 22], [3.9, 6.9, 3.2, 0.75, 46], [0.3, 6.6, 1.0, 1.0, 16], [5.6, 5.2, 1.4, 1.1, 14], [-1.5, 8.1, 1.2, 0.6, 12]]) for (let i = 0; i < n * 3; i++) { const x = cx + (r() - 0.5) * 2.2 * rx, y = cy + (r() - 0.5) * 2.2 * ry, s = 0.08 + r() * 0.42; p.poly([[x - s, y], [x - s * 0.3, y + s * (0.3 + r() * 0.5)], [x + s * (0.5 + r() * 0.5), y + s * 0.2], [x + s * 0.4, y - s * (0.2 + r() * 0.4)]], `rgba(${188 + r() * 14 | 0},${170 + r() * 13 | 0},${136 + r() * 12 | 0},0.42)`); }
  for (let i = 0; i < 55; i++) { const x = -8.6 + r() * 17.2, y = 0.5 + r() * 6.5, s = 0.06 + r() * 0.2; R(x, y, x + s, y + s * 0.8, 'rgba(38,28,18,0.7)'); }
  // the line of the old stair, the course under the crest on the right
  for (let i = 0; i < 12; i++) { const x = -6.2 + i * 0.33, y = 4.35 + i * 0.25; R(x, y, x + 0.34, y + 0.09, 'rgba(225,208,172,0.8)'); R(x, y - 0.13, x + 0.34, y, 'rgba(50,36,22,0.6)'); }
  R(0.6, 7.0, 6.9, 7.14, 'rgba(60,45,28,0.5)');
  // the ring of stones round the pointed arch
  const ring = (grow, col, t) => { g.strokeStyle = col; g.lineWidth = t * p.sx; g.beginPath(); const q = { moveTo: (x, y) => g.moveTo(X(x), Y(y)), lineTo: (x, y) => g.lineTo(X(x), Y(y)), quadraticCurveTo: (a, b, c, d) => g.quadraticCurveTo(X(a), Y(b), X(c), Y(d)) }; mzArchPath(q, MZA, grow); g.stroke(); };
  ring(0.22, '#b6a07a', 0.45); ring(0.46, 'rgba(50,36,22,0.55)', 0.07); ring(0.02, 'rgba(45,32,20,0.6)', 0.09);
  R(6.2, 0.35, 7.45, 2.95, '#a8926e'); R(6.35, 0.5, 7.3, 2.8, '#1e1812');
  streaks(g, w, h, 34, 5202, 0.22, 34, '40,30,18');
  noiseDots(g, w, h, 1400, 1.3, 5203, ['rgba(40,28,16,0.22)', 'rgba(240,225,190,0.14)']);
  line(MZD.l - 0.1, 0, MZD.l - 0.1, MZD.h, 0.16, '#b6a07a'); line(MZD.r + 0.1, 0, MZD.r + 0.1, MZD.h, 0.16, '#b6a07a'); R(MZD.l - 0.2, MZD.h, MZD.r + 0.2, MZD.h + 0.18, '#b6a07a');
}
export function prepareRoundTwoGateMaterials() {
  defMat('g1VicF', 160, 512, [VW, VH], vicFront);
  defMat('g1LeoF', 288, 128, [LW * 3, 3.1], leoPaint);
  defMat('g1MazF', 288, 168, [18, 10.5], mzPaint);
}
