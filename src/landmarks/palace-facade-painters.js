import { PI, noiseDots, streaks, RNG } from '../lmc-kit.js';

// Facade textures retain their original painting functions and command order.
function region(g, px, py, pw, ph, Wm, Hm) {
  const sx = pw / Wm, sy = ph / Hm, X = x => px + x * sx, Y = y => py + ph - y * sy;
  const R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const poly = (p, c) => { g.fillStyle = c; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath(); g.fill(); };
  const arch = (x, y0, y1, w, c) => { const r = w / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.ellipse(X(x), Y(y1 - r), r * sx, r * sy, 0, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), r * sx, r * sy, 0, 0, 2 * PI); g.fill(); };
  const line = (pts, t, c) => { g.strokeStyle = c; g.lineWidth = Math.max(1, t * sx); g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.stroke(); };
  // a curve [start, control, end, control, end, ...]
  const curve = (p, t, c) => { g.strokeStyle = c; g.lineWidth = Math.max(1, t * sx); g.beginPath(); g.moveTo(X(p[0][0]), Y(p[0][1])); for (let i = 1; i + 1 < p.length; i += 2) g.quadraticCurveTo(X(p[i][0]), Y(p[i][1]), X(p[i + 1][0]), Y(p[i + 1][1])); g.stroke(); };
  const blob = (p, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(p[0][0]), Y(p[0][1])); for (let i = 1; i + 1 < p.length; i += 2) g.quadraticCurveTo(X(p[i][0]), Y(p[i][1]), X(p[i + 1][0]), Y(p[i + 1][1])); g.closePath(); g.fill(); };
  const text = (t, x, y, h, w, c, rot = 0, font = 'serif') => { g.save(); g.translate(X(x), Y(y)); g.rotate(rot); const len = w * (rot ? sy : sx), ht = h * (rot ? sx : sy); g.fillStyle = c; g.font = `bold ${Math.max(5, Math.round(ht))}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0, len); g.restore(); };
  // louvred shutters or a closed leaf filling x0..x1
  const louvre = (x0, y0, x1, y1, c, mid = true) => { R(x0, y0, x1, y1, c); for (let y = y0 + 0.14; y < y1 - 0.05; y += 0.19) R(x0, y, x1, y + 0.05, 'rgba(0,0,0,0.3)'); if (mid) R((x0 + x1) / 2 - 0.035, y0, (x0 + x1) / 2 + 0.035, y1, 'rgba(0,0,0,0.45)'); };
  return { sx, sy, X, Y, R, poly, arch, circ, line, curve, blob, text, louvre };
}
// panel() options that show the part x0..x1, y0..y1 (metres) of such a region
function base(g, w, h, c, seed, a = 0.07) {
  g.fillStyle = c;
  g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 70, 1.8, seed, [`rgba(90,60,35,${a})`, 'rgba(255,248,232,0.08)']);
}

function wear(g, w, h, seed, n, a = 0.09) {
  const r = RNG(seed);
  for (let i = 0; i < 6; i++) { const x = r() * w, y = r() * h, rad = (0.1 + r() * 0.2) * Math.max(w, h), k = r() < 0.6 ? '60,42,25' : '255,246,225', gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, `rgba(${k},${a * (0.5 + r() * 0.6)})`); gr.addColorStop(1, `rgba(${k},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  streaks(g, w, h, n, seed + 3, a, h * 0.14, '60,46,32');
}
// rough stone blocks between y0 and y1
function rocks(p, x0, x1, y0, y1, hh, bw, cols, joint, seed) {
  const r = RNG(seed); p.R(x0, y0, x1, y1, joint);
  for (let y = y0; y < y1 - 0.05; y += hh) { let x = x0 - r() * bw; while (x < x1) { const w = bw * (0.6 + r() * 0.8), a = Math.max(x0, x + 0.05), b = Math.min(x1, x + w - 0.05), t = Math.min(y1, y + hh - 0.07); if (b > a) { p.R(a, y + 0.04, b, t, cols[(r() * cols.length) | 0]); p.R(a, t - 0.09, b, t, 'rgba(255,250,235,0.18)'); p.R(a, y + 0.04, b, y + 0.13, 'rgba(30,22,14,0.2)'); } x += w; } }
}
const FEW = 49.2, FEH = 22.8, FETOP = 27, FEP = 15.8, FEBAY = 4.35;   // west front, roof height, gable height, width of an end pavilion, bay
const FEAX = [3.3, 7.7, 12.0], FECX = [18.4, 22.5, 26.7, 30.8];
const FECREAM = '#d6c8a8', FESTONE = '#8f877a', FETRIM = '#e4d9bd', FEGREEN = '#37493d';
const FEC = [576, 288], FER = [0, 5, 516, 283, FEW, FETOP], FEPL = [524, 49, 48, 239, FEBAY, FEH];
// one storey set of a pavilion window axis at x (v: which shutters stand open)
function feAxis(p, x, v) {
  const { R, arch, louvre, poly } = p;
  // the barred window in the rock base
  R(x - 0.95, 1.2, x + 0.95, 3.1, '#a49f93'); R(x - 0.7, 1.35, x + 0.7, 2.9, '#24272a'); for (let k = -0.55; k < 0.6; k += 0.35) R(x + k, 1.35, x + k + 0.08, 2.9, '#585c5c'); R(x - 0.7, 2.1, x + 0.7, 2.2, '#585c5c');
  // the round headed window of the banded floor: voussoirs, open shutters, panel under the sill
  arch(x, 4.9, 7.85, 2.5, '#c3b290'); arch(x, 4.9, 7.4, 1.6, FETRIM); arch(x, 4.9, 7.28, 1.35, '#39424a'); R(x - 0.04, 4.9, x + 0.04, 7.2, '#cfc8b6');
  louvre(x - 1.28, 4.9, x - 0.72, 7.0, FEGREEN, false); louvre(x + 0.72, 4.9, x + 1.28, 7.0, FEGREEN, false);
  R(x - 0.85, 4.65, x + 0.85, 4.88, FETRIM); R(x - 0.7, 4.05, x + 0.7, 4.55, '#bfae8c');
  // first floor under its pediment
  R(x - 0.98, 9.35, x + 0.98, 12.25, FETRIM); louvre(x - 0.68, 9.6, x + 0.68, 11.9, FEGREEN); poly([[x - 1.25, 12.25], [x + 1.25, 12.25], [x, 13.2]], '#c8b794'); R(x - 1.1, 12.15, x + 1.1, 12.28, 'rgba(60,45,25,0.35)');
  R(x - 0.95, 8.6, x + 0.95, 9.35, '#cbbb99'); for (let k = -0.75; k < 0.8; k += 0.25) R(x + k, 8.7, x + k + 0.1, 9.2, '#a8987a');
  // second and third floors
  for (const [y0, y1, open] of [[14.7, 17.2, v % 3 === 1], [19.0, 21.3, v % 2 === 0]]) {
    R(x - 0.9, y0 - 0.15, x + 0.9, y1 + 0.2, FETRIM); R(x - 1.05, y1 + 0.3, x + 1.05, y1 + 0.55, '#c6b592'); R(x - 1.05, y1 + 0.22, x + 1.05, y1 + 0.3, 'rgba(60,45,25,0.35)');
    if (open) { R(x - 0.65, y0, x + 0.65, y1, '#50606a'); R(x - 0.04, y0, x + 0.04, y1, '#e6e2d6'); louvre(x - 1.18, y0, x - 0.68, y1, FEGREEN, false); louvre(x + 0.68, y0, x + 1.18, y1, FEGREEN, false); } else louvre(x - 0.65, y0, x + 0.65, y1, FEGREEN);
    R(x - 0.8, y0 - 0.75, x + 0.8, y0 - 0.22, '#c4b492');
  }
}
function feBands(p, x0, x1) {
  const { R } = p;
  rocks(p, x0, x1, 0, 3.8, 0.62, 0.9, ['#aaa69b', '#b8b3a6', '#989489', '#a29a8b'], '#6b665d', 4101);
  for (let y = 4.25; y < 8.0; y += 0.45) R(x0, y, x1, y + 0.07, 'rgba(100,75,45,0.38)');
  for (let y = 8.9; y < 13.3; y += 0.5) R(x0, y, x1, y + 0.05, 'rgba(100,75,45,0.22)');
  R(x0, 3.75, x1, 3.98, '#bdb6a6'); R(x0, 8.0, x1, 8.42, FETRIM); R(x0, 7.88, x1, 8.0, 'rgba(60,45,25,0.4)');
  R(x0, 13.4, x1, 13.65, FETRIM); for (let x = x0 + 0.1; x < x1; x += 0.36) R(x, 13.15, x + 0.18, 13.4, '#a8977a');
  R(x0, 21.55, x1, 22.1, '#bba988'); for (let x = x0 + 0.3; x < x1; x += 0.72) R(x, 21.6, x + 0.3, 22.1, FETRIM); R(x0, 22.1, x1, FEH, FETRIM);
}
function feTex(g, w, h) {
  base(g, w, h, FECREAM, 4100);
  const p = region(g, ...FER), { R, arch, louvre, poly, text, circ, curve } = p;
  for (const [x0, x1, ax] of [[0, FEP, FEAX], [FEW - FEP, FEW, FEAX.map(a => FEW - a).reverse()]]) {
    feBands(p, x0, x1); ax.forEach((x, i) => feAxis(p, x, i + (x0 ? 1 : 0)));
    for (const x of [x0 + 0.6, x1 - 0.6]) { R(x - 0.55, 8.42, x + 0.55, 21.55, '#dbcfb1'); R(x - 0.55, 8.42, x - 0.45, 21.55, 'rgba(255,250,235,0.5)'); R(x + 0.42, 8.42, x + 0.55, 21.55, 'rgba(80,60,35,0.3)'); R(x - 0.25, 14.3, x + 0.25, 18.6, '#d0c2a0'); circ(x, 20.6, 0.25, '#bba988'); }
  }
  // the middle: grey stone ground floor with the three arches
  const c0 = FEP, c1 = FEW - FEP, cx = FEW / 2;
  rocks(p, c0, c1, 0, 3.8, 0.62, 1.0, ['#878074', '#968e80', '#7a746a'], '#4f4a43', 4102);
  R(c0, 3.8, c1, 7.7, FESTONE); for (let y = 4.2; y < 7.6; y += 0.48) R(c0, y, c1, y + 0.07, 'rgba(40,32,22,0.38)');
  arch(cx, 0, 7.15, 4.0, '#b0a796'); arch(cx, 0, 6.55, 3.0, '#26211c'); for (let x = cx - 1.35; x < cx + 1.4; x += 0.3) R(x, 4.5, x + 0.06, 5.9, '#6a5f4d'); R(cx - 1.5, 4.4, cx + 1.5, 4.6, '#4c4336'); R(cx - 0.04, 0, cx + 0.04, 4.4, '#4a3b2a');
  for (const s of [-1, 1]) {
    const x = cx + s * 4.2; arch(x, 4.9, 7.35, 3.1, '#aba291'); arch(x, 5.0, 7.0, 2.3, '#2b2925'); for (let k = -0.95; k < 1; k += 0.32) R(x + k, 5.05, x + k + 0.07, 6.5, '#5e594e');
    R(x - 1.25, 0, x + 1.25, 4.75, '#aaa292'); R(x - 0.95, 0, x + 0.95, 4.4, '#2c241c'); R(x - 0.04, 0, x + 0.04, 4.4, '#151008');
    for (const k of [-2.1, 2.1]) R(x + k - 0.28, 0, x + k + 0.28, 7.5, '#a39a8a');
    const o = cx + s * 7.6; arch(o, 4.4, 7.4, 1.6, '#c0b7a3'); arch(o, 4.4, 7.2, 1.3, '#39424a'); louvre(o - 1.1, 4.4, o - 0.68, 6.8, FEGREEN, false); louvre(o + 0.68, 4.4, o + 1.1, 6.8, FEGREEN, false); R(o - 0.7, 1.35, o + 0.7, 2.9, '#24272a');
  }
  R(c0, 7.7, c1, 9.0, '#9a9284');
  // the floors of the middle
  FECX.forEach((x, i) => {
    R(x - 0.98, 9.0, x + 0.98, 12.0, FETRIM); louvre(x - 0.68, 9.1, x + 0.68, 11.7, FEGREEN); if (i === 1) { p.blob([[x - 1.2, 12.0], [x, 13.7], [x + 1.2, 12.0]], '#c8b794'); } else poly([[x - 1.2, 12.0], [x + 1.2, 12.0], [x, 12.95]], '#c8b794');
    for (const [y0, y1, open] of [[13.0, 15.3, i === 3], [16.9, 19.5, i < 2]]) { R(x - 0.85, y0 - 0.15, x + 0.85, y1 + 0.18, FETRIM); R(x - 1.0, y1 + 0.25, x + 1.0, y1 + 0.48, '#c6b592'); if (open) { R(x - 0.6, y0, x + 0.6, y1, '#56656c'); louvre(x - 1.12, y0, x - 0.63, y1, FEGREEN, false); louvre(x + 0.63, y0, x + 1.12, y1, FEGREEN, false); } else louvre(x - 0.6, y0, x + 0.6, y1, FEGREEN); R(x - 0.75, y0 - 0.65, x + 0.75, y0 - 0.22, '#c4b492'); }
  });
  R(c0, 12.55, c1, 12.72, '#bdac8c'); for (let x = c0; x < c1; x += 0.36) R(x, 12.35, x + 0.18, 12.55, '#ab9a7c');
  R(c0, 20.65, c1, 21.15, FETRIM); R(c0, 20.5, c1, 20.65, 'rgba(60,45,25,0.4)');
  for (const x of [cx - 4.2, cx, cx + 4.2]) { R(x - 1.55, 21.35, x + 1.55, 23.95, FETRIM); for (const [k, ww] of [[-1.05, 0.55], [0, 1.0], [1.05, 0.55]]) louvre(x + k - ww / 2, 21.55, x + k + ww / 2, 23.7, FEGREEN, ww > 0.8); R(x - 1.4, 21.15, x + 1.4, 21.5, '#c4b492'); }
  R(c0 + 0.8, 24.05, c1 - 0.8, 25.35, '#ded2b4'); text('FERROVIE DELLO STATO', cx, 24.7, 1.15, 14.2, '#4a4435');
  curve([[c0 + 0.7, 25.55], [cx, 28.3], [c1 - 0.7, 25.55]], 0.4, '#bba988');
  for (const x of [c0 + 1.1, c1 - 1.1]) { circ(x, 24.7, 0.42, '#6d6a58'); R(x - 0.5, 21.2, x + 0.5, 23.6, '#d0c2a0'); }
  // the bare walls: base, courses, cornice and one plain window a storey
  const q = region(g, ...FEPL);
  feBands(q, 0, FEBAY);
  for (const [y0, y1] of [[5.0, 7.2], [9.6, 11.8], [14.8, 17.1], [19.0, 21.2]]) { q.R(1.4, y0 - 0.15, 2.95, y1 + 0.15, '#dcd0b2'); q.louvre(1.55, y0, 2.8, y1, '#4a574a'); }
  q.R(1.5, 1.4, 2.85, 2.8, '#2c2f30');
  wear(g, w, h, 4103, 90, 0.08);
}

const UTW = 24.2, UTH = 19.6, UTFL = [5.75, 9.9, 14.05], UTBAY = UTW / 5, UTC = [384, 312], UTR = [0, 0, 384, 312, UTW, UTH];
const UTCREAM = '#d5bd93', UTSTONE = '#948672', UTTRIM = '#cbb28a', UTIRON = '#34302e';
function utTex(g, w, h) {
  base(g, w, h, UTCREAM, 4200);
  const p = region(g, ...UTR), { R, curve, louvre, text, circ } = p;
  for (let y = 5.9; y < 18.0; y += 0.36) R(0, y, UTW, y + 0.03, 'rgba(100,75,45,0.2)');
  rocks(p, 0, UTW, 1.9, 5.45, 0.36, 1.3, ['#9a8b73', '#a89880', '#8e806b', '#948470'], '#5e5344', 4201);
  R(0, 0, UTW, 1.9, '#8f877a'); R(0, 1.72, UTW, 1.95, '#a9a091'); R(0, 0, UTW, 0.35, '#7a7268');
  for (let i = 0; i < 5; i++) {
    const x = UTBAY * (i + 0.5);
    if (i !== 2) {
      R(x - 1.0, 2.15, x + 1.0, 5.05, '#7d705e'); louvre(x - 0.8, 2.25, x + 0.8, 4.9, '#4c3b32'); R(x - 1.05, 2.0, x + 1.05, 2.2, '#a89a84');
      R(x - 0.75, 0.45, x + 0.75, 1.0, '#2f2a25'); for (let k = -0.65; k < 0.7; k += 0.26) R(x + k, 1.2, x + k + 0.09, 1.65, '#6c6357');
    }
    UTFL.forEach((f, j) => {
      const top = f + 3.05;
      R(x - 0.95, f, x + 0.95, top + 0.16, UTTRIM); R(x - 0.75, f, x + 0.75, top, '#211c19');
      if ((i + j * 2) % 5 === 3) { louvre(x - 1.2, f, x - 0.72, top, '#5d453f', false); louvre(x + 0.72, f, x + 1.2, top, '#5d453f', false); R(x - 0.04, f, x + 0.04, top, '#8f7d70'); } else louvre(x - 0.75, f, x + 0.75, top, j < 2 ? '#6e4c48' : '#5b463e');
      // the carved lintel and the little leaf panels beside the window
      R(x - 1.05, top + 0.28, x + 1.05, top + 0.45, '#b99f78'); R(x - 1.05, top + 0.2, x + 1.05, top + 0.28, 'rgba(70,50,28,0.4)');
      curve([[x - 1.15, top + 0.5], [x - 0.6, top + 0.55], [x - 0.35, top + 0.82], [x - 0.15, top + 0.95], [x, top + 0.68]], 0.09, '#a88e68');
      curve([[x + 1.15, top + 0.5], [x + 0.6, top + 0.55], [x + 0.35, top + 0.82], [x + 0.15, top + 0.95], [x, top + 0.68]], 0.09, '#a88e68');
      for (const s of [-1, 1]) { R(x + s * 1.42 - 0.3, f + 1.75, x + s * 1.42 + 0.3, f + 2.0, '#c2a880'); circ(x + s * 1.42, f + 1.87, 0.09, '#a58c66'); }
      R(x - 1.5, f - 0.5, x + 1.5, f - 0.05, 'rgba(70,50,28,0.25)');
    });
    for (const s of [-0.75, 0.75]) R(x + s - 0.13, 18.15, x + s + 0.13, 19.0, '#bea37a');
  }
  // frieze under the cornice, the string courses
  R(0, 18.2, UTW, 18.85, '#bfa57b'); for (let x = 0.3; x < UTW; x += 0.42) circ(x, 18.5, 0.1, '#d9c298');
  for (let i = 0; i <= 5; i++) { const x = Math.min(UTW - 0.32, Math.max(0.32, i * UTBAY)); R(x - 0.52, 5.7, x - 0.3, 19.0, 'rgba(70,48,24,0.3)'); R(x + 0.3, 5.7, x + 0.42, 19.0, 'rgba(255,245,220,0.35)'); }
  for (const y of [5.5, 17.95]) { R(0, y, UTW, y + 0.18, '#c4ab82'); R(0, y - 0.1, UTW, y, 'rgba(60,45,25,0.35)'); }
  R(0, 19.0, UTW, UTH, '#c6ad85'); R(0, 19.0, UTW, 19.12, 'rgba(60,45,25,0.45)');
  // the door with its stone surround and date
  const x = UTW / 2;
  R(x - 1.55, 0, x + 1.55, 5.45, '#9c9180'); R(x - 1.08, 0, x + 1.08, 4.55, '#17120f'); R(x + 0.22, 0.2, x + 1.0, 4.45, '#4a302a'); for (let y = 0.6; y < 4.2; y += 0.9) R(x + 0.36, y, x + 0.86, y + 0.6, '#5b3b32');
  R(x - 1.7, 4.65, x + 1.7, 5.3, '#a89d8a'); text('A.D. MDCCCCIII', x, 4.99, 0.48, 2.7, '#4a4033');
  wear(g, w, h, 4202, 60, 0.1);
}

const DAW = 16.9, DAH = 20.0, DADW = 5.6, DAAX = [3.05, 8.45, 13.85], DAC = [432, 384], DAR = [0, 2, 320, 380, DAW, DAH], DAD = [326, 2, 106, 380, DADW, DAH];
const DARED = '#b24a3b', DAOCH = '#d9a655', DALIT = '#e8c37c', DASTONE = '#c9bca2', DAGREEN = '#27463d', DATEAL = '#35605f';
// the whiplash ornament and the windows of one bay at x; foot: 'win' or 'door'
function daBay(p, x, foot) {
  const { R, arch, blob, curve, louvre, circ, text, poly } = p;
  if (foot === 'win') {
    blob([[x - 1.25, 3.2], [x - 0.95, 4.5], [x - 0.5, 4.7], [x - 0.1, 4.9], [x, 5.75], [x + 0.1, 4.9], [x + 0.5, 4.7], [x + 0.95, 4.5], [x + 1.25, 3.2], [x, 4.0], [x - 1.25, 3.2]], DAOCH);
    R(x - 0.95, 1.95, x + 0.95, 4.35, DAOCH); R(x - 0.75, 2.1, x + 0.75, 4.2, '#d8d6cc'); R(x - 0.66, 2.2, x + 0.66, 4.1, '#304340'); R(x - 0.04, 2.2, x + 0.04, 4.1, '#d8d6cc'); louvre(x - 1.3, 2.1, x - 0.78, 4.2, DAGREEN, false); louvre(x + 0.78, 2.1, x + 1.3, 4.2, DAGREEN, false);
  } else {
    blob([[x - 2.2, 0], [x - 2.05, 4.6], [x - 1.2, 5.5], [x - 0.5, 6.1], [x, 6.2], [x + 0.5, 6.1], [x + 1.2, 5.5], [x + 2.05, 4.6], [x + 2.2, 0]], DASTONE);
    R(x - 1.55, 0, x + 1.55, 4.75, '#dec894'); R(x - 1.75, 4.65, x + 1.75, 4.95, '#e6d3a4'); R(x - 1.15, 0, x + 1.15, 4.0, '#c8ae74'); R(x - 0.95, 0, x + 0.95, 3.85, DAGREEN);
    R(x - 0.03, 0, x + 0.03, 3.85, '#12221d'); for (const s of [-1, 1]) { R(x + s * 0.48 - 0.32, 1.9, x + s * 0.48 + 0.32, 3.55, '#141d1b'); for (let y = 2.1; y < 3.5; y += 0.32) R(x + s * 0.48 - 0.32, y, x + s * 0.48 + 0.32, y + 0.05, '#5f6a5c'); R(x + s * 0.48 - 0.32, 0.3, x + s * 0.48 + 0.32, 1.55, '#315348'); }
    poly([[x - 0.28, 4.6], [x + 0.28, 4.6], [x + 0.28, 4.3], [x, 4.08], [x - 0.28, 4.3]], '#e9dcb8'); circ(x - 1.9, 3.2, 0.22, '#f2efe4'); text('36', x - 1.9, 3.2, 0.26, 0.36, '#25324a');
  }
  // piano nobile: the tall ochre field with its curling crown, the round headed window
  blob([[x - 1.9, 6.6], [x - 1.45, 7.2], [x - 1.4, 9.2], [x - 1.8, 10.6], [x - 0.8, 10.9], [x - 0.15, 11.3], [x - 0.12, 12.55], [x, 12.6], [x + 0.12, 12.55], [x + 0.15, 11.3], [x + 0.8, 10.9], [x + 1.8, 10.6], [x + 1.4, 9.2], [x + 1.45, 7.2], [x + 1.9, 6.6]], DAOCH);
  for (const s of [-1, 1]) { curve([[x + s * 1.35, 10.1], [x + s * 1.2, 11.0], [x + s * 0.55, 10.75], [x + s * 0.1, 10.55], [x + s * 0.2, 11.5]], 0.12, DALIT); curve([[x + s * 1.6, 10.55], [x + s * 0.75, 11.25], [x + s * 0.3, 12.1]], 0.09, '#b8863f'); circ(x + s * 0.5, 11.1, 0.13, '#a97b3a'); circ(x + s * 0.5, 11.1, 0.06, DALIT); }
  arch(x, 6.6, 10.3, 1.95, DALIT); arch(x, 6.6, 10.15, 1.65, DATEAL); arch(x, 6.6, 9.95, 1.38, '#cfd0c6'); R(x - 0.7, 9.2, x + 0.7, 9.3, DATEAL); for (let k = -0.45; k < 0.5; k += 0.45) R(x + k - 0.025, 9.3, x + k + 0.025, 9.9, DATEAL);
  for (const s of [-1, 1]) { R(x + s * 0.35 - 0.26, 7.9, x + s * 0.35 + 0.26, 9.1, '#415a60'); R(x + s * 0.35 - 0.26, 6.7, x + s * 0.35 + 0.26, 7.75, '#b9bcae'); }
  R(x - 0.04, 6.6, x + 0.04, 9.2, '#e8e6da');
  // the two upper windows with their crowns
  for (const [f, top, hw] of [[12.75, 15.35, 0.72], [16.4, 18.6, 0.66]]) {
    blob([[x - hw - 0.35, f], [x - hw - 0.1, top - 0.6], [x - hw - 0.55, top + 0.15], [x - 0.3, top + 0.15], [x, top + 0.75], [x + 0.3, top + 0.15], [x + hw + 0.55, top + 0.15], [x + hw + 0.1, top - 0.6], [x + hw + 0.35, f]], DAOCH);
    R(x - hw - 0.08, f, x + hw + 0.08, top + 0.08, DALIT); louvre(x - hw, f, x + hw, top, DATEAL);
    curve([[x - hw - 0.2, top + 0.12], [x - 0.35, top + 0.5], [x, top + 0.28], [x + 0.35, top + 0.5], [x + hw + 0.2, top + 0.12]], 0.09, '#b8863f');
  }
  R(x - 1.3, 5.75, x + 1.3, 6.2, 'rgba(60,25,15,0.18)');
}
// the walls between the bays: base, the ochre bands that wave between the floors, the carved course, the cornice
function daWalls(p, x0, x1, ax) {
  const { R, curve, circ } = p;
  for (const [y, a] of [[11.85, 0.45], [15.75, 0.35], [18.95, 0.2]]) { curve([[x0, y], [(x0 + x1) / 2, y], [x1, y]], 0.14, DAOCH); for (const x of ax) { curve([[x - 2.7, y], [x - 2.0, y - a * 0.3], [x - 1.55, y - a], [x - 1.1, y - a * 1.8], [x - 0.9, y - 0.1]], 0.2, DAOCH); curve([[x + 2.7, y], [x + 2.0, y - a * 0.3], [x + 1.55, y - a], [x + 1.1, y - a * 1.8], [x + 0.9, y - 0.1]], 0.2, DAOCH); } }
  rocks(p, x0, x1, 0, 1.75, 0.55, 0.8, ['#93877a', '#a09384', '#857a6e'], '#5d5449', 4301); R(x0, 1.75, x1, 1.95, DASTONE);
  R(x0, 5.85, x1, 6.55, DASTONE); R(x0, 5.75, x1, 5.87, 'rgba(60,30,15,0.4)'); for (let x = x0 + 0.25; x < x1; x += 0.62) { circ(x, 6.2, 0.16, '#a89a80'); R(x - 0.03, 5.9, x + 0.03, 6.5, '#e3d8c0'); }
  R(x0, 19.15, x1, DAH, DAOCH); for (let x = x0 + 0.1; x < x1; x += 0.52) { R(x, 19.2, x + 0.22, 19.72, '#9a7038'); R(x + 0.22, 19.2, x + 0.3, 19.72, DALIT); } R(x0, 19.76, x1, DAH, DALIT);
}
function daTex(g, w, h) {
  base(g, w, h, DARED, 4300, 0.1);
  const p = region(g, ...DAR);
  daWalls(p, 0, DAW, DAAX);
  for (const x of DAAX) daBay(p, x, 'win');
  for (const [x, s] of [[0, 1], [DAW, -1]]) { p.blob([[x, 1.9], [x + s * 1.1, 2.4], [x + s * 0.7, 6.0], [x + s * 0.5, 9.0], [x + s * 0.95, 11.3], [x + s * 0.35, 12.0], [x + s * 0.85, 14.0], [x + s * 0.4, 16.0], [x + s * 1.0, 18.4], [x + s * 0.5, 19.2], [x, 19.2]], DAOCH); p.curve([[x + s * 0.4, 6.8], [x + s * 0.15, 9.0], [x + s * 0.55, 10.8]], 0.12, DALIT); }
  const q = region(g, ...DAD);
  daWalls(q, 0, DADW, [DADW / 2]); daBay(q, DADW / 2, 'door');
  wear(g, w, h, 4302, 45, 0.07);
}

const ZIW = 24.7, ZIH = 20.9, ZIAX = [2.9, 7.9, 12.35, 16.8, 21.8], ZICOL = [5.6, 10.1, 14.6, 19.05], ZISW = 5.24;
const ZIC = [480, 352], ZIR = [0, 36, 384, 316, ZIW, ZIH], ZIS = [388, 36, 80, 316, ZISW, ZIH], ZIF = [470, 36, 10, 316, 1, 7];
const ZICREAM = '#e4cd96', ZITRIM = '#efdcae', ZIBRN = '#795538', ZIWHITE = '#e6e0cf';
function ziWin(p, x, y0, y1, w, open) {
  const { R, louvre } = p;
  R(x - w / 2 - 0.22, y0, x + w / 2 + 0.22, y1 + 0.24, ZITRIM); R(x - w / 2 - 0.32, y1 + 0.24, x + w / 2 + 0.32, y1 + 0.42, '#d4bb84'); R(x - w / 2 - 0.32, y1 + 0.16, x + w / 2 + 0.32, y1 + 0.24, 'rgba(90,60,25,0.4)');
  if (open) { R(x - w / 2, y0, x + w / 2, y1, '#6f8290'); R(x - 0.04, y0, x + 0.04, y1, '#eee9da'); R(x - w / 2, y0 + (y1 - y0) * 0.62, x + w / 2, y0 + (y1 - y0) * 0.62 + 0.07, '#eee9da'); louvre(x - w / 2 - 0.42, y0, x - w / 2, y1, ZIBRN, false); louvre(x + w / 2, y0, x + w / 2 + 0.42, y1, ZIBRN, false); } else louvre(x - w / 2, y0, x + w / 2, y1, ZIBRN);
}
function ziWalls(p, x0, x1) {
  const { R } = p;
  R(x0, 0.8, x1, 6.25, '#d6bd87'); for (let y = 0.8, j = 0; y < 6.1; y += 0.5, j++) { R(x0, y, x1, y + 0.07, 'rgba(90,62,30,0.38)'); for (let x = x0 + (j % 2) * 0.55; x < x1; x += 1.1) R(x, y, x + 0.06, y + 0.5, 'rgba(90,62,30,0.25)'); }
  R(x0, 0, x1, 0.8, '#a69a82'); R(x0, 6.15, x1, 6.35, ZITRIM);
  for (const y of [11.75, 15.9]) { R(x0, y, x1, y + 0.2, ZITRIM); R(x0, y - 0.08, x1, y, 'rgba(90,60,25,0.3)'); }
  R(x0, 19.15, x1, 19.4, '#d9c18a'); R(x0, 19.4, x1, 19.9, ZITRIM); for (let x = x0 + 0.1; x < x1; x += 0.34) R(x, 19.9, x + 0.18, 20.25, '#a88f5c'); R(x0, 20.25, x1, ZIH, ZITRIM);
}
function ziGround(p, x) {
  const { R, arch, louvre } = p;
  arch(x, 2.35, 5.1, 2.35, '#c8ad76'); arch(x, 2.3, 4.7, 1.75, '#4a3322'); arch(x, 2.4, 4.55, 1.45, '#6b7a80'); R(x - 0.05, 2.4, x + 0.05, 4.5, '#4a3322'); R(x - 0.72, 3.75, x + 0.72, 3.84, '#4a3322'); louvre(x - 1.2, 2.35, x - 0.8, 4.0, ZIBRN, false); louvre(x + 0.8, 2.35, x + 1.2, 4.0, ZIBRN, false);
  R(x - 1.0, 1.1, x + 1.0, 2.3, ZIWHITE); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const u = x - 1.0 + i * 0.4 + (j % 2) * 0.2, v = 1.25 + j * 0.3; if (u > x + 0.9) continue; p.poly([[u + 0.03, v], [u + 0.2, v + 0.15], [u + 0.37, v], [u + 0.2, v - 0.15]], '#4d4436'); }
  R(x - 1.1, 2.25, x + 1.1, 2.4, ZITRIM); R(x - 1.1, 1.0, x + 1.1, 1.12, ZITRIM);
}
function ziTex(g, w, h) {
  base(g, w, h, ZICREAM, 4400, 0.06);
  // the strip of stone balusters, the balconies' fronts
  g.fillStyle = '#8f8772'; g.fillRect(0, 0, w, 34); g.fillStyle = ZIWHITE; g.fillRect(0, 0, w, 6); g.fillRect(0, 28, w, 6);
  for (let x = 3; x < w; x += 11) { g.fillStyle = ZIWHITE; g.fillRect(x + 2, 5, 4, 24); g.fillRect(x, 15, 8, 8); g.fillRect(x + 1, 9, 6, 3); g.fillStyle = 'rgba(60,50,30,0.25)'; g.fillRect(x + 6, 5, 2, 24); }
  const p = region(g, ...ZIR), { R, arch, circ, text, line, poly } = p;
  ziWalls(p, 0, ZIW);
  for (const x0 of [0, ZIW - 1.25]) for (let y = 6.4, j = 0; y < 19.1; y += 0.42, j++) { R(x0, y, x0 + 1.25, y + 0.34, j % 2 ? '#ecd8a6' : '#e8d29c'); R(x0, y + 0.34, x0 + 1.25, y + 0.42, 'rgba(90,60,25,0.35)'); }
  ZIAX.forEach((x, i) => {
    if (i !== 2) ziGround(p, x);
    ziWin(p, x, 6.8, 9.7, 1.4, false);
    R(x - 1.05, 10.1, x + 1.05, 10.35, ZITRIM); if (i === 0 || i === 4) poly([[x - 1.15, 10.35], [x + 1.15, 10.35], [x, 11.15]], '#d9c08a'); else p.blob([[x - 1.15, 10.35], [x, 11.75], [x + 1.15, 10.35]], '#d9c08a');
    ziWin(p, x, 12.2, 14.7, 1.35, i === 2 || i === 3);
    ziWin(p, x, 16.3, 18.45, 1.25, i === 3);
    for (const y of [11.85, 15.95]) R(x - 1.35, y - 0.55, x + 1.35, y - 0.1, 'rgba(90,60,25,0.22)');
  });
  for (const x of ZICOL) { R(x - 0.55, 6.35, x + 0.55, 19.15, 'rgba(255,245,210,0.18)'); R(x + 0.42, 6.35, x + 0.55, 19.15, 'rgba(90,60,25,0.22)'); }
  // the door and the two banners
  const cx = ZIAX[2];
  arch(cx, 0, 5.75, 3.9, '#cdb27a'); arch(cx, 0, 5.2, 2.85, '#3d2417'); for (let i = 1; i < 10; i++) { const a = i / 10 * PI; line([[cx, 3.8], [cx + Math.cos(a) * 1.32, 3.8 + Math.sin(a) * 1.32]], 0.07, '#6a442c'); } R(cx - 1.42, 3.65, cx + 1.42, 3.82, '#2a180e');
  R(cx - 0.04, 0, cx + 0.04, 3.65, '#1d1008'); for (const s of [-1, 1]) { R(cx + s * 0.68 - 0.5, 1.2, cx + s * 0.68 + 0.5, 3.45, '#241c18'); R(cx + s * 0.68 - 0.06, 1.2, cx + s * 0.68 + 0.06, 3.45, '#5a3a26'); R(cx + s * 0.68 - 0.5, 0.2, cx + s * 0.68 + 0.5, 0.95, '#52341f'); }
  circ(cx, 5.65, 0.32, '#bba26c');
  for (const [x, t] of [[cx - 2.4, 'Palazzo Ziino'], [cx + 2.4, 'Arte e Cultura']]) { R(x - 0.42, 1.35, x + 0.42, 5.2, '#f4f1e8'); text(t, x, 3.28, 0.52, 3.5, '#28324a', -PI / 2); }
  // the side on Via De Spuches: one bay
  const q = region(g, ...ZIS), c = ZISW / 2;
  ziWalls(q, 0, ZISW); ziGround(q, c);
  ziWin(q, c, 6.8, 9.7, 1.4, false); q.R(c - 1.2, 10.15, c + 1.2, 10.5, '#d9c08a'); ziWin(q, c, 12.2, 14.7, 1.35, false); ziWin(q, c, 16.3, 18.45, 1.25, false);
  // flutes for the columns
  const f = region(g, ...ZIF); f.R(0, 0, 1, 7, '#ecd9a8'); f.R(0.08, 0, 0.42, 7, '#bfa36c'); f.R(0.42, 0, 0.62, 7, '#d9c18c'); f.R(0.82, 0, 1, 7, '#f6e6bc');
  wear(g, w, h, 4402, 40, 0.07);
}

const BRW = 52.5, BRH = 16.0, BRC = [640, 200], BRR = [0, 2, 640, 196, BRW, BRH], BRP = 32.1;   // (x from the east end; the portal's axis)
const BRWHITE = '#efeade', BROCH = '#cb9a45', BRASH = '#b58c57', BRFOOT = '#a38661';
const BRWIN = [[18.1, 3.2], [24.1, 3.1], [32.0, 3.0], [39.0, 2.5], [43.0, 2.3], [46.7, 2.1]];   // upper windows: axis, width of the frame
function brTex(g, w, h) {
  base(g, w, h, BRWHITE, 4500, 0.03);
  const p = region(g, ...BRR), { R, arch, circ, line, text } = p, r = RNG(4501);
  // the rough foot, the ochre ashlar ground floor, the string course
  R(0, 2.5, BRW, 6.85, BRASH); for (let y = 2.5, j = 0; y < 6.7; y += 0.62, j++) { R(0, y, BRW, y + 0.07, 'rgba(80,52,22,0.45)'); for (let x = (j % 2) * 0.6 + r() * 0.3; x < BRW; x += 1.25) R(x, y, x + 0.08, y + 0.62, 'rgba(80,52,22,0.35)'); }
  rocks(p, 0, BRW, 0, 2.5, 0.55, 1.2, ['#a68a63', '#b49a70', '#97805c', '#ab8c5e'], '#6e5a3e', 4502);
  R(0, 6.8, BRW, 7.3, BROCH); R(0, 6.68, BRW, 6.8, 'rgba(70,45,15,0.4)'); R(0, 7.22, BRW, 7.3, '#e0b562');
  // the dentil cornice; ochre quoin at the west end
  R(0, 15.15, BRW, BRH, BROCH); for (let x = 0.1; x < BRW; x += 0.5) R(x, 15.28, x + 0.26, 15.6, '#e5bd6c'); R(0, 15.12, BRW, 15.24, 'rgba(70,45,15,0.45)'); R(BRW - 1.0, 7.3, BRW, 15.15, '#d2a24c');
  for (const [x, fw] of BRWIN) {
    R(x - fw / 2, x === 32.0 ? 7.85 : 7.55, x + fw / 2, 10.95, BROCH); const iw = fw * 0.62; R(x - iw / 2, 8.0, x + iw / 2, 10.45, '#2b2620');
    for (let k = x - iw / 2 + 0.2; k < x + iw / 2; k += 0.3) R(k, 8.0, k + 0.07, 10.45, '#6a604f'); for (let y = 8.25; y < 10.4; y += 0.32) R(x - iw / 2, y, x + iw / 2, y + 0.07, '#6a604f');
  }
  for (const [x, ww] of [[17.8, 2.1], [23.9, 2.1], [31.7, 1.9], [38.6, 1.6], [42.2, 1.5], [45.6, 1.4], [49.4, 1.3]]) { R(x - ww / 2, 13.35, x + ww / 2, 15.0, BROCH); R(x - ww * 0.27, 13.72, x + ww * 0.27, 14.65, x < 20 ? '#35302a' : BRWHITE); if (x < 20) for (let k = -0.4; k < 0.5; k += 0.26) R(x + k, 13.72, x + k + 0.06, 14.65, '#77705f'); }
  for (const [x, y] of [[28.1, 14.5], [28.1, 11.8], [39.9, 14.9], [40.5, 14.9]]) { R(x - 0.2, y - 0.2, x + 0.2, y + 0.2, '#2c2a28'); line([[x - 0.18, y - 0.18], [x + 0.18, y + 0.18]], 0.06, '#77736c'); line([[x - 0.18, y + 0.18], [x + 0.18, y - 0.18]], 0.06, '#77736c'); }
  for (const x of [42.6, 47.7]) { circ(x, 12.75, 0.55, '#cfc9bc'); circ(x, 12.75, 0.42, '#7f8588'); }
  // plaques with their lines of writing, and the name over the portal
  for (const x of [28.15, 35.75]) { R(x - 1.35, 8.55, x + 1.35, 10.05, '#a7a69f'); R(x - 1.17, 8.68, x + 1.17, 9.92, '#dcd8cc'); text('D . O . M', x, 9.76, 0.22, 1.4, '#4e4a42'); for (let y = 8.82; y < 9.55; y += 0.17) R(x - 1.0 + r() * 0.15, y, x + 1.0 - r() * 0.15, y + 0.06, 'rgba(60,55,48,0.6)'); }
  R(BRP - 1.45, 7.28, BRP + 1.45, 7.8, '#d9d6cb'); text('MONTE DI SANTA ROSALIA', BRP, 7.54, 0.36, 2.7, '#37332c');
  // ground floor windows under their flat arches
  for (const [x, ww, y0, y1] of [[18.0, 1.9, 2.6, 4.85], [24.2, 1.45, 2.75, 5.05], [39.4, 1.0, 3.35, 5.45], [43.3, 0.85, 3.35, 5.45], [46.9, 0.85, 3.35, 5.5], [50.4, 0.85, 3.35, 5.55]]) {
    for (let k = -2; k <= 2; k++) line([[x + k * ww * 0.22, y1], [x + k * ww * 0.34, y1 + 0.75]], 0.08, 'rgba(80,52,22,0.55)');
    R(x - ww / 2 - 0.12, y0 - 0.15, x + ww / 2 + 0.12, y1 + 0.08, '#8b6c43'); R(x - ww / 2, y0, x + ww / 2, y1, x < 20 ? '#59626a' : '#25221d'); if (x < 30) { for (let k = x - ww / 2 + 0.28; k < x + ww / 2; k += 0.34) R(k, y0, k + 0.07, y1, '#2c2a28'); for (let y = y0 + 0.3; y < y1; y += 0.34) R(x - ww / 2, y, x + ww / 2, y + 0.06, '#2c2a28'); }
  }
  // the portal: the passage seen through the gate, the grille in its arch
  R(BRP - 2.75, 0, BRP + 2.75, 6.8, BRASH); arch(BRP, 0, 6.85, 5.1, '#7d6a4d'); arch(BRP, 0, 6.15, 3.2, '#2a221a');
  R(BRP - 0.95, 0, BRP + 1.15, 3.35, '#c9b695'); arch(BRP + 0.1, 0, 3.9, 2.0, '#8f7c5e'); arch(BRP + 0.1, 0, 3.55, 1.55, '#e3d6ba'); R(BRP - 0.65, 0, BRP + 0.85, 0.7, '#8f8a80');
  for (const [x, y] of [[BRP - 0.8, 0.9], [BRP + 0.95, 1.0]]) { circ(x, y, 0.42, '#3f5a33'); R(x - 0.2, 0.15, x + 0.2, 0.65, '#33302a'); }
  for (let x = BRP - 1.45; x < BRP + 1.5; x += 0.36) R(x, 3.9, x + 0.08, Math.min(6.1, 4.55 + Math.sqrt(Math.max(0, 2.56 - (x - BRP) ** 2))), '#3d2f22'); for (let y = 4.2; y < 5.9; y += 0.36) R(BRP - 1.5, y, BRP + 1.5, y + 0.08, '#3d2f22'); R(BRP - 1.6, 3.78, BRP + 1.6, 3.98, '#2c2118');
  // the signs
  R(28.0, 1.75, 29.45, 3.85, '#b0211d'); text('Palazzo', 28.72, 3.5, 0.28, 1.2, '#f2e6dc'); text('Branciforte', 28.72, 3.18, 0.28, 1.25, '#f2e6dc'); for (let y = 2.0; y < 2.9; y += 0.18) R(28.2, y, 29.25, y + 0.05, 'rgba(242,230,220,0.7)');
  R(35.35, 2.65, 36.55, 3.3, '#4c2420'); text('Palazzo Branciforte', 35.95, 2.98, 0.2, 1.1, '#d9b9a8');
  wear(g, w, h, 4503, 26, 0.045);
}

export const palacePainters = Object.freeze({ feTex, utTex, daTex, ziTex, brTex });
