import sideBayProfiles from '../../assets/facades/church-side-bays.json' with { type: 'json' };
import { createFacadePainter } from '../architecture/facade-painter.js';
import { PI, noiseDots, paintAshlar, streaks } from '../lmc-kit.js';

const emptyLayers = [];

// Negative metres are offsets from the top. A pair gives a height fraction and an offset.
function bayHeight(value, height) {
  if (value === 'top') return height;
  if (Array.isArray(value)) return height * value[0] + value[1];
  return value < 0 ? height + value : value;
}

function drawBayLayers(painter, layers, height, tint) {
  for (const [kind, x, lower, span, upper, color] of layers) {
    if (kind === 'rect') {
      painter.R(x, bayHeight(lower, height), span, bayHeight(upper, height), tint(color));
      continue;
    }
    const base = bayHeight(lower, height), top = bayHeight(span, height);
    if (kind === 'arch') painter.arch(x, base, top, upper, tint(color));
    else {
      const radius = upper / 2, spring = top - radius * 1.15;
      painter.pointed(x, base, top, upper, tint(color), spring, spring + radius * 0.9);
    }
  }
}

export function churchSideBayPainter(id, variant, metresHigh, seed, palette) {
  const {
    surface, grain, before = emptyLayers, after, variants, weather, width = 4.5,
  } = sideBayProfiles[id];
  const layers = variants[variant];
  const tint = color => color[0] === '$' ? palette[color.slice(1)] : color;
  return (g, w, h) => {
    const painter = createFacadePainter(g, w, h, width, metresHigh);
    if (surface.ashlar) {
      const [course, block, base, joint, jointWidth, variation] = surface.ashlar;
      paintAshlar(g, w, h, width, metresHigh, course, block, base, joint, surface.ashlarSeed?.[variant] ?? seed, jointWidth, variation);
    } else {
      g.fillStyle = tint(surface.color);
      g.fillRect(0, 0, w, h);
    }
    const [noiseArea, noiseSeedOffset, noiseColors] = grain;
    noiseDots(g, w, h, w * h / noiseArea, 2, seed + noiseSeedOffset, noiseColors);
    drawBayLayers(painter, before, metresHigh, tint);
    drawBayLayers(painter, layers, metresHigh, tint);
    drawBayLayers(painter, after, metresHigh, tint);
    const [count, seedOffset, color, alpha = 0.1, length = 80] = weather;
    streaks(g, w, h, count, seed + seedOffset, alpha, length, color);
  };
}

// The painted bays and front atlases preserve the original command and seed order.
function tools(g, w, h, FW, FH) {
  const painter = createFacadePainter(g, w, h, FW, FH, { originX: -FW / 2 });
  const { R } = painter;
  const pointed = (x, base, spring, width, top, color) => painter.pointed(x, base, top, width, color, spring, spring + (top - spring) * 0.55);
  const pil = (x, y0, y1, ww, c, ch = '#d8c298') => {
    R(x - ww / 2, y0, x + ww / 2, y1, c); R(x - ww / 2, y0, x - ww / 2 + 0.12, y1, 'rgba(255,240,200,0.35)'); R(x + ww / 2 - 0.14, y0, x + ww / 2, y1, 'rgba(60,40,20,0.35)');
    R(x - ww / 2 - 0.12, y1 - 0.5, x + ww / 2 + 0.12, y1, ch); R(x - ww / 2 - 0.1, y0, x + ww / 2 + 0.1, y0 + 0.35, ch);
  };
  return { ...painter, pointed, pil };
}
const finish = (g, w, h, t, seed, ys, col = '70,50,35') => {
  for (const y of ys) { const gs = g.createLinearGradient(0, t.Y(y - 1.4), 0, t.Y(y - 2.9)); gs.addColorStop(0, 'rgba(50,30,15,0.26)'); gs.addColorStop(1, 'rgba(50,30,15,0)'); g.fillStyle = gs; g.fillRect(0, t.Y(y - 1.4), w, 1.5 * t.sy); }
  streaks(g, w, h, 30, seed, 0.1, 100, col);
  const gb = g.createLinearGradient(0, t.Y(0), 0, t.Y(3)); gb.addColorStop(0, 'rgba(40,28,18,0.3)'); gb.addColorStop(1, 'rgba(40,28,18,0)'); g.fillStyle = gb; g.fillRect(0, t.Y(3), w, 3 * t.sy);
};
// a side wall bay bw x hm metres: ashlar or plaster, a half pilaster at each edge, optional windows, a cornice at the top
export function paintChurchBay(g, w, h, o, seed) {
  const {width: bw, height: hm} = o;
  const t = tools(g, w, h, bw, hm), { R } = t;
  if (o.ashlar) paintAshlar(g, w, h, bw, hm, o.course || 0.5, o.block || 1.1, o.base, o.joint, seed, 1.2, 0.07);
  else { g.fillStyle = o.base; g.fillRect(0, 0, w, h); noiseDots(g, w, h, w * h / 70, 2, seed, ['rgba(120,80,50,0.08)', 'rgba(255,245,225,0.09)']); }
  R(-bw / 2, 0, -bw / 2 + 0.4, hm, o.trim); R(bw / 2 - 0.4, 0, bw / 2, hm, o.trim);
  for (const q of o.windows || []) { R(-q.w / 2 - 0.3, q.y0 - 0.25, q.w / 2 + 0.3, q.y1 + 0.5, o.windowTrim || o.trim); R(-q.w / 2, q.y0, q.w / 2, q.y1, '#262c33'); R(-q.w / 2, (q.y0 + q.y1) / 2, q.w / 2, (q.y0 + q.y1) / 2 + 0.07, '#6a6256'); R(-0.04, q.y0, 0.04, q.y1, '#6a6256'); }
  R(-bw / 2, hm - 0.8, bw / 2, hm, o.cornice || o.trim); R(-bw / 2, hm - 1.15, bw / 2, hm - 0.8, 'rgba(50,30,15,0.28)');
  streaks(g, w, h, 10, seed + 5, 0.1, 70, '70,50,35');
}
const GV = { FW: 18.6, FH: 18.4, LOW: 11.6, TOP: 18.0, EAVE: 11.4, NT: 14.0, NW: 6.0, RISE: 3.2, DZ: -15.5, NZ1: -29.8 };
function gvFront(g, w, h) {
  const { FW, FH, LOW, TOP } = GV, t = tools(g, w, h, FW, FH), { R, tri, pil, ell, X, Y, sx, sy } = t;
  paintAshlar(g, w, h, FW, FH, 0.55, 1.25, '#d5ba8b', '#a08863', 7101, 1.2, 0.07);
  for (let i = 0; i < 7; i++) { const cx = X(-8 + i * 2.7), cy = Y(2 + (i % 4) * 4.5), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 4 * sx); gr.addColorStop(0, 'rgba(150,100,55,0.15)'); gr.addColorStop(1, 'rgba(150,100,55,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  R(-FW / 2, 0, FW / 2, 0.8, '#b49a70');
  for (const s of [-1, 1]) {
    for (const [x, ww] of [[8.2, 1.8], [3.9, 1.2]]) { R(s * x - ww / 2 - 0.15, 0, s * x + ww / 2 + 0.15, 1.6, '#c4a97c'); pil(s * x, 1.6, LOW - 1.5, ww, '#cdb283'); }
    // small door and the lattice window over it
    const x = s * 6.05;
    R(x - 0.95, 0, x + 0.95, 3.3, '#d6bf93'); R(x - 0.65, 0, x + 0.65, 2.9, '#5b4129'); R(x - 0.65, 1.4, x + 0.65, 1.45, '#3b2a1b');
    R(x - 1.2, 3.8, x + 1.2, 4.9, '#cfb589');
    R(x - 1.25, 5.4, x + 1.25, 9.8, '#d8c294'); R(x - 0.72, 5.9, x + 0.72, 9.2, '#262c33'); g.strokeStyle = 'rgba(150,150,145,0.55)'; g.lineWidth = 1;
    for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(X(x - 0.72), Y(5.9 + (k + 4) * 0.4)); g.lineTo(X(x + 0.72), Y(5.9 + (k + 5) * 0.4)); g.stroke(); g.beginPath(); g.moveTo(X(x + 0.72), Y(5.9 + (k + 4) * 0.4)); g.lineTo(X(x - 0.72), Y(5.9 + (k + 5) * 0.4)); g.stroke(); }
    R(x - 1.45, 9.2, x + 1.45, 9.8, '#d2ba8e'); R(x - 1.45, 5.15, x + 1.45, 5.55, '#cfb589');
  }
  // the entablature: architrave, carved frieze with a row of brackets, cornice
  R(-FW / 2, LOW - 1.5, FW / 2, LOW, '#c3a977'); R(-FW / 2, LOW - 1.5, FW / 2, LOW - 1.35, 'rgba(60,40,20,0.4)'); R(-FW / 2, LOW - 0.45, FW / 2, LOW, '#dcc59a');
  for (let x = -FW / 2 + 0.3; x < FW / 2; x += 0.55) R(x, LOW - 1.2, x + 0.22, LOW - 0.55, 'rgba(70,50,30,0.35)');
  // the middle door
  R(-1.6, 0, 1.6, 5.3, '#dcc597'); R(-1.25, 0, 1.25, 4.8, '#6b4a2e'); R(-0.04, 0, 0.04, 4.8, '#2a1d12');
  for (const y of [0.4, 1.9, 3.4]) { R(-1.15, y, -0.1, y + 1.3, 'rgba(0,0,0,0.16)'); R(0.1, y, 1.15, y + 1.3, 'rgba(0,0,0,0.16)'); }
  R(-1.7, 4.8, 1.7, 5.3, '#d2ba8e'); R(-2.05, 5.3, 2.05, 5.6, '#cfb589');
  // upper order: two pilasters, the oval oculus in its cartouche, the scrolled wings, the attic frieze
  for (const s of [-1, 1]) pil(s * 3.6, LOW, TOP - 1.95, 0.9, '#cdb283');
  ell(0, 14.0, 1.45, 1.8, '#cdb288'); ell(0, 14.0, 1.15, 1.5, '#b9a073'); ell(0, 14.0, 0.7, 0.98, '#252a30'); R(-0.04, 13.0, 0.04, 15.0, '#6a6256');
  g.strokeStyle = '#8f7650'; g.lineWidth = 1.3; for (const s of [-1, 1]) { g.beginPath(); g.arc(X(s * 4.0), Y(LOW + 3.9), 0.5 * sx, 0, 2 * PI); g.stroke(); g.beginPath(); g.arc(X(s * 6.5), Y(LOW + 0.7), 0.4 * sx, 0, 2 * PI); g.stroke(); }
  R(-5.3, TOP - 1.9, 5.3, TOP - 0.85, '#b69b6c'); for (let x = -5.0; x < 5.0; x += 0.42) { R(x, TOP - 1.7, x + 0.18, TOP - 1.05, 'rgba(70,50,30,0.38)'); }
  finish(g, w, h, t, 7102, [LOW, TOP - 0.85]);
}

const SM = { FW: 16.9, FH: 18.0, BD: 9.0, STR: 9.5, COR: 16.1, EAVE: 11.0, NT: 13.6, NW: 5.0, RISE: 3.2, AX: -0.0745 };
const SM_HOLES = [[-5.75, -2.5, 5.0], [-1.9, 1.9, 5.2], [2.5, 5.75, 5.0]];   // x0, x1, springing
function smFront(g, w, h) {
  const { FW, FH, STR, COR } = SM, t = tools(g, w, h, FW, FH), { R, arch, pointed, X, Y, sx, sy, pil } = t;
  paintAshlar(g, w, h, FW, FH, 0.5, 1.1, '#c9ae80', '#92795a', 7201, 1.2, 0.07);
  for (let i = 0; i < 9; i++) { const cx = X(-7.5 + i * 1.9), cy = Y(3 + (i * 5) % 6), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 2.6 * sx); gr.addColorStop(0, 'rgba(120,135,140,0.22)'); gr.addColorStop(1, 'rgba(120,135,140,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  // upper storey in ochre plaster
  R(-FW / 2, STR + 0.2, FW / 2, COR, '#d8b684'); noiseDots(g, w, h, 500, 2, 7202, ['rgba(150,100,50,0.1)', 'rgba(255,240,205,0.1)']);
  R(-FW / 2, STR, FW / 2, STR + 0.35, '#dbc39d'); R(-FW / 2, STR - 0.12, FW / 2, STR, 'rgba(50,30,15,0.35)');
  // the piers: moulded edge, two arched niches
  for (const s of [-1, 1]) {
    const x = s * 7.1; R(x - 1.3, 0, x + 1.3, STR, '#c3a87a'); R(x - 1.3, 0, x - 1.15, STR, 'rgba(255,240,200,0.3)'); R(x + 1.15, 0, x + 1.3, STR, 'rgba(50,30,15,0.3)');
    for (const [y0, y1] of [[1.7, 4.5], [5.8, 8.4]]) { arch(x, y0, y1, 1.8, '#d6bd96'); arch(x, y0 + 0.15, y1 - 0.15, 1.35, '#9d8a6c'); R(x - 0.25, y0 + 0.15, x + 0.25, y0 + 1.2, '#cdbb99'); }
    R(x - 1.4, 4.8, x + 1.4, 5.1, '#d9c19b'); R(x - 1.4, 0, x + 1.4, 0.7, '#b3996d');
  }
  // archivolts round the three arches (the openings are cut through the shape)
  g.lineCap = 'butt';
  for (const [x0, x1, ys] of SM_HOLES) { const r = (x1 - x0) / 2, cx = (x0 + x1) / 2; for (const [off, wd, col] of [[0.27, 0.54, '#d9c19b'], [0.55, 0.08, 'rgba(60,40,20,0.45)']]) { g.strokeStyle = col; g.lineWidth = wd * sx; g.beginPath(); g.moveTo(X(cx - r - off), Y(0.35)); g.lineTo(X(cx - r - off), Y(ys)); g.arc(X(cx), Y(ys), (r + off) * sx, PI, 0); g.lineTo(X(cx + r + off), Y(0.35)); g.stroke(); } }
  // upper storey: three recessed pointed windows between fluted pilasters
  for (const s of [-1, 1]) { for (const d of [6.3, 7.5]) pil(s * d, STR + 0.35, COR - 0.35, 0.6, '#d9bf91', '#e0c9a2'); pil(s * 2.2, STR + 0.35, COR - 0.35, 0.6, '#d9bf91', '#e0c9a2'); for (const d of [6.3, 7.5, 2.2]) for (let k = -1; k <= 1; k += 2) R(s * d + k * 0.12 - 0.02, STR + 0.8, s * d + k * 0.12 + 0.02, COR - 0.8, 'rgba(70,45,20,0.3)'); }
  for (const x of [-4.2, 0, 4.2]) {
    pointed(x, STR + 0.7, 13.6, 2.7, 15.6, '#e0c9a0'); pointed(x, STR + 0.85, 13.6, 2.35, 15.4, '#d0a876');
    R(x - 0.7, 10.7, x + 0.7, 13.9, '#e3d4b4'); R(x - 0.55, 10.9, x + 0.55, 13.7, '#6b3a2c'); R(x - 0.45, 11.0, x + 0.45, 13.1, '#d7dee0'); R(x - 0.45, 13.2, x + 0.45, 13.6, '#d7dee0'); R(x - 0.04, 11.0, x + 0.04, 13.6, '#6b3a2c'); R(x - 0.45, 12.0, x + 0.45, 12.06, '#6b3a2c');
    g.strokeStyle = '#a9855a'; g.lineWidth = 1.3; g.beginPath(); g.arc(X(x), Y(14.5), 0.36 * sx, 0, 2 * PI); g.stroke();
  }
  // cornice with a frieze of shell brackets
  R(-FW / 2, COR, FW / 2, FH, '#d2b98e'); R(-FW / 2, COR, FW / 2, COR + 0.2, 'rgba(50,30,15,0.4)');
  for (let x = -FW / 2 + 0.25; x < FW / 2 - 0.1; x += 0.5) { R(x, COR + 0.4, x + 0.2, COR + 1.1, '#8a7656'); g.fillStyle = '#e1cba4'; g.beginPath(); g.arc(X(x + 0.1), Y(COR + 1.15), 0.26 * sx, PI, 0); g.fill(); }
  R(-FW / 2, FH - 0.3, FW / 2, FH, '#dcc7a0');
  finish(g, w, h, t, 7203, [STR, COR]);
}
function smDoor(g, w, h) { g.fillStyle = '#7b6a52'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 7231, ['rgba(40,30,20,0.2)', 'rgba(200,185,150,0.18)']); }

const EU = { FW: 10.8, FH: 13.6, BH: 12.2 };
const EU_TONDI = [-3.75, -1.05, 1.05, 3.75];
function euFront(g, w, h) {
  const { FW, FH } = EU, t = tools(g, w, h, FW, FH), { R, arch, tri, ell, X, Y, sx, sy, pil } = t;
  paintAshlar(g, w, h, FW, FH, 0.5, 1.0, '#cbb28a', '#8f7a5a', 7301, 1.2, 0.08);
  for (let i = 0; i < 6; i++) { const cx = X(-4.5 + i * 1.8), cy = Y(2 + (i * 7) % 11), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 2.4 * sx); gr.addColorStop(0, 'rgba(100,80,50,0.2)'); gr.addColorStop(1, 'rgba(100,80,50,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  R(-FW / 2, 0, FW / 2, 0.6, '#a89070');
  // ground floor: a shop arch each side, the portal in the middle
  for (const s of [-1, 1]) { const x = s * 3.85; arch(x, 0.6, 4.8, 3.3, '#d1b98f'); arch(x, 0.75, 4.6, 2.95, '#5b2f31'); for (const dx of [-0.75, 0.75]) R(x + dx - 0.04, 0.75, x + dx + 0.04, 3.4, '#2b1b16'); R(x - 1.45, 2.5, x + 1.45, 2.58, '#2b1b16'); R(x - 1.2, 0.75, x + 1.2, 1.3, '#4a2f20'); }
  R(-1.95, 0.6, 1.95, 5.2, '#cdb289'); R(-1.3, 0.6, 1.3, 4.4, '#1d1a18'); R(-1.3, 3.6, 1.3, 4.4, '#2a2522'); g.strokeStyle = '#6a625a'; g.lineWidth = 1.2; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(X(k * 0.4), Y(3.6)); g.lineTo(X(k * 0.4), Y(4.4)); g.stroke(); }
  R(-3.4, 4.7, 3.4, 5.3, '#bfa57b'); R(-3.4, 4.7, 3.4, 4.82, 'rgba(50,30,15,0.4)');
  // middle storey: two glazed arches, the blind arch with the arms between them
  R(-FW / 2, 5.3, FW / 2, 5.75, '#c4aa80');
  for (const s of [-1, 1]) { const x = s * 3.85; arch(x, 5.75, 9.1, 3.3, '#c4aa80'); arch(x, 5.9, 8.95, 2.95, '#7d95a0'); const gr = g.createLinearGradient(0, Y(9), 0, Y(5.9)); gr.addColorStop(0, 'rgba(210,230,235,0.35)'); gr.addColorStop(1, 'rgba(20,30,40,0.3)'); g.fillStyle = gr; g.fillRect(X(x - 1.5), Y(9), 3 * sx, 3.1 * sy); }
  arch(0, 5.75, 9.4, 4.4, '#c4aa80'); arch(0, 6.1, 9.2, 3.7, '#e0d3b6'); R(-1.9, 5.75, 1.9, 6.3, '#8d7c60');
  for (const s of [-1, 1]) for (const dx of [0.5, 1.1]) R(s * dx - 0.07, 6.5, s * dx + 0.07, 8.0, '#cbbfa5');
  ell(0, 7.6, 0.5, 0.55, '#b9ad94'); tri(-0.8, 0.8, 8.0, 0.5, '#b9ad94'); R(-0.4, 6.4, 0.4, 7.0, '#b0a58c');
  R(-FW / 2, 9.4, FW / 2, 9.95, '#c4aa80'); R(-FW / 2, 9.4, FW / 2, 9.52, 'rgba(50,30,15,0.4)');
  // top storey: the shadowed hollows of the four wreath roundels (the wreaths and busts are modelled)
  for (const x of EU_TONDI) { ell(x + 0.1, 11.1, 0.88, 0.88, 'rgba(50,36,20,0.4)'); ell(x, 11.2, 0.55, 0.55, '#5f523d'); }
  // shafts and edge pilasters (painted shading under the solid ones), the top frieze
  for (const s of [-1, 1]) { pil(s * 5.15, 0.6, 12.3, 0.6, '#c4aa7e'); }
  R(-FW / 2, 12.3, FW / 2, FH, '#c0a77c'); R(-FW / 2, 12.3, FW / 2, 12.42, 'rgba(50,30,15,0.4)'); for (let x = -FW / 2 + 0.2; x < FW / 2; x += 0.4) R(x, 12.6, x + 0.16, 13.1, 'rgba(70,50,30,0.35)');
  finish(g, w, h, t, 7302, [5.3, 9.95, 13.0], '60,45,30');
}

const SB = { FW: 16.6, FH: 17.7, LOW: 11.0, ATT: 11.9, UP: 15.2, ENT: 16.0, TOP: 17.5, EAVE: 10.8, NT: 13.4, NW: 5.2, RISE: 3.0, NZ1: -31.5 };
function sbFront(g, w, h) {
  const { FW, FH, LOW, ATT, UP, ENT, TOP } = SB, t = tools(g, w, h, FW, FH), { R, tri, ell, X, Y, sx, sy, pil } = t, PL = '#e0c0a6', ST = '#bfa88a', DK = '#9d8d79';
  g.fillStyle = PL; g.fillRect(0, 0, w, h); noiseDots(g, w, h, w * h / 55, 2, 7401, ['rgba(150,90,60,0.09)', 'rgba(255,240,225,0.1)', 'rgba(110,70,50,0.07)']);
  for (let i = 0; i < 6; i++) { const cx = X(-7 + i * 2.8), cy = Y(2 + (i * 5) % 9), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 3.5 * sx); gr.addColorStop(0, 'rgba(190,150,120,0.22)'); gr.addColorStop(1, 'rgba(190,150,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  R(-FW / 2, 0, FW / 2, 0.5, '#a98a6c');
  // corner pilasters in honey ashlar, inner pilasters in grey-brown stone, all on pedestals
  for (const s of [-1, 1]) {
    R(s * 7.7 - 0.7, 0, s * 7.7 + 0.7, 1.2, '#c2a47a'); pil(s * 7.7, 1.2, LOW - 1.3, 1.0, '#d9a851', '#dcc08a'); for (let y = 1.5; y < LOW - 1.5; y += 0.55) R(s * 7.7 - 0.5, y, s * 7.7 + 0.5, y + 0.04, 'rgba(90,50,10,0.35)');
    R(s * 3.4 - 0.55, 0, s * 3.4 + 0.55, 1.2, '#b8a387'); pil(s * 3.4, 1.2, LOW - 1.3, 0.8, ST, '#cdb89a');
    // window with a triangular pediment, a blind niche door under the other side
    const x = s * 5.55;
    R(x - 1.15, 4.7, x + 1.15, 7.9, '#cdb89a'); R(x - 0.62, 5.2, x + 0.62, 7.5, '#2a2828'); g.strokeStyle = 'rgba(150,140,130,0.5)'; g.lineWidth = 1; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(X(x - 0.62 + k * 0.25), Y(5.2)); g.lineTo(X(x + 0.62), Y(5.2 + (1.24 - k * 0.25) * 1.85)); g.stroke(); }
    R(x - 0.62, 5.2, x - 0.5, 7.5, '#bfae95'); R(x + 0.5, 5.2, x + 0.62, 7.5, '#bfae95'); R(x - 1.35, 4.95, x + 1.35, 5.25, '#b9a58a'); R(x - 1.35, 7.5, x + 1.35, 7.85, '#b9a58a'); tri(x - 1.5, x + 1.5, 7.85, 1.0, '#b9a58a'); tri(x - 1.0, x + 1.0, 7.95, 0.6, PL);
    const nx = s * 5.8; R(nx - 1.2, 0.3, nx + 1.2, 3.7, '#cdb89a'); R(nx - 0.85, 0.3, nx + 0.85, 3.4, '#c7a07e'); R(nx - 1.35, 3.7, nx + 1.35, 4.0, '#b9a58a'); tri(nx - 1.45, nx + 1.45, 4.0, 0.5, '#b9a58a');
  }
  // the portal: tall door, fluted jambs, lintel, broken curved pediment, crown
  R(-1.9, 0, 1.9, 4.5, '#cdb89a'); R(-1.2, 0, 1.2, 4.1, '#8b3f27'); R(-0.04, 0, 0.04, 4.1, '#3b1b10'); for (const y of [0.3, 1.7, 3.0]) { R(-1.1, y, -0.1, y + 1.1, 'rgba(0,0,0,0.14)'); R(0.1, y, 1.1, y + 1.1, 'rgba(0,0,0,0.14)'); }
  R(-2.1, 4.1, 2.1, 4.9, '#b9a58a'); R(-1.7, 4.9, 1.7, 5.3, '#a89478'); g.fillStyle = '#b9a58a';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 2.1), Y(4.9)); g.quadraticCurveTo(X(s * 1.3), Y(5.0), X(s * 0.4), Y(6.2)); g.lineTo(X(s * 0.4), Y(5.7)); g.quadraticCurveTo(X(s * 1.3), Y(4.6), X(s * 2.1), Y(4.5)); g.fill(); }
  R(-0.35, 5.7, 0.35, 6.9, '#b0997b'); ell(0, 7.1, 0.35, 0.4, '#a38a66'); R(-0.3, 7.4, 0.3, 7.6, '#9b8359');
  // the lattice panel over the door
  R(-1.65, 7.3, 1.65, 9.5, '#b8a68a'); R(-1.4, 7.55, 1.4, 9.25, '#c07a58'); g.strokeStyle = 'rgba(70,35,20,0.5)'; g.lineWidth = 1; for (let k = -6; k <= 6; k++) { g.beginPath(); g.moveTo(X(k * 0.23 - 1.0), Y(7.55)); g.lineTo(X(k * 0.23 + 1.0), Y(9.25)); g.stroke(); g.beginPath(); g.moveTo(X(k * 0.23 + 1.0), Y(7.55)); g.lineTo(X(k * 0.23 - 1.0), Y(9.25)); g.stroke(); }
  // heavy entablature
  R(-FW / 2, LOW - 1.3, FW / 2, LOW, DK); R(-FW / 2, LOW - 1.3, FW / 2, LOW - 1.15, 'rgba(30,20,10,0.4)'); for (let x = -FW / 2 + 0.3; x < FW / 2; x += 0.8) R(x, LOW - 1.0, x + 0.3, LOW - 0.35, 'rgba(40,30,20,0.4)');
  // attic band with panels, the oculus in its shaped frame, the upper pilasters, the pediment
  R(-FW / 2 + 0.3, LOW, FW / 2 - 0.3, ATT, PL); for (const s of [-1, 1]) for (const [a, b] of [[1.9, 4.0], [4.3, 7.0]]) { R(s * a - (s < 0 ? 0 : 0), LOW + 0.2, s * b, ATT - 0.2, 'rgba(150,90,60,0.35)'); R(s * a + (s < 0 ? -0.0 : 0), LOW + 0.2, s * b, ATT - 0.2, 'rgba(180,120,90,0.25)'); }
  for (const s of [-1, 1]) R(s * 7.7 - 0.4, LOW, s * 7.7 + 0.4, ATT, ST);
  R(-3.0, LOW + 0.3, 3.0, 14.0, '#e6c8b0'); tri(-3.0, 3.0, 14.0, 0.0, PL);
  ell(0, 12.3, 1.35, 1.35, '#bda98c'); ell(0, 12.3, 1.05, 1.05, '#a8957a'); ell(0, 12.3, 0.85, 0.85, '#2c3a50'); g.strokeStyle = '#8a5a3a'; g.lineWidth = 1.2; for (let k = 0; k < 5; k++) { const a = k * 2 * PI / 5; g.beginPath(); g.moveTo(X(0), Y(12.3)); g.lineTo(X(Math.cos(a) * 0.85), Y(12.3 + Math.sin(a) * 0.85)); g.stroke(); }
  g.strokeStyle = '#bfae95'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(-2.0), Y(LOW + 1.0)); g.lineTo(X(-2.0), Y(13.2)); g.quadraticCurveTo(X(-2.0), Y(13.9), X(-1.0), Y(13.9)); g.quadraticCurveTo(X(0), Y(14.3), X(1.0), Y(13.9)); g.quadraticCurveTo(X(2.0), Y(13.9), X(2.0), Y(13.2)); g.lineTo(X(2.0), Y(LOW + 1.0)); g.stroke();
  for (const s of [-1, 1]) pil(s * 3.3, ATT, UP, 0.85, ST, '#cdb89a');
  R(-3.9, UP, 3.9, ENT, '#a89478'); for (let x = -3.7; x < 3.8; x += 0.3) R(x, UP + 0.15, x + 0.12, ENT - 0.15, 'rgba(50,35,20,0.4)');
  tri(-4.15, 4.15, ENT, TOP - ENT, '#a39075'); tri(-3.55, 3.55, ENT + 0.2, TOP - ENT - 0.6, '#e0c4aa');
  finish(g, w, h, t, 7402, [LOW, ENT], '70,45,35');
}

export const masonryFacadePainters = Object.freeze({
  'san-giorgio-genovesi': gvFront, 'santa-maria-nova': smFront,
  'sant-eulalia-catalani': euFront, 'san-sebastiano': sbFront,
});
