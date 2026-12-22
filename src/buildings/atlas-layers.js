import { romaBay } from './roma-procida.js';
// The painters of the buildings' wall atlas: every layer of it (facades, roofs, railings, the weathering noise) drawn with canvas 2D on a 256 px tile, and the groups of variant layers the building shader picks
// from. No THREE, no game data and no DOM beyond document.createElement('canvas'), so the same file runs on the main thread (src/buildings/buildings.js) and in a pool worker (src/buildings/atlas-task.js, src/workers/work-pool.js: the worker
// gives itself a document that makes OffscreenCanvas). Every layer is seeded by its index (paintLayer): the same pixels come back wherever it is drawn.
import { paintSperone } from './sperone.js';
import { estatePainters, drainpipe, windowBox, slabEdge, balconyBay, lobby, arcade } from './estate-layers.js';
import { skim, groundRender, flankRender, hedge } from './rendered-walls.js';
import { shopfront, groundDetails, tools } from './shopfronts.js';
import { heroLayers } from './hero-facades.js';
import { uniLayers } from './uni-facades.js';
import { paintRoofKit } from './roof-kit.js';
import { coppi, seamRoof, terraceJoints } from './roof-layers.js';
import { coastalPainters, beachFront } from './coastal-layers.js';
import { shutterDetail, sillRail, condenser, balconyScreen } from './upper-details.js';
import { shopBay, spray } from './suburban-fronts.js';
import { industrialPainters } from './industrial-layers.js';
import { retailLayers } from './out-ovest-layers.js';
import { rng } from '../core/rng.js';
import { paintKit } from './clutter-kit.js';


export const T = 256;
export const LAYERS = [], LID = {};
function layer(name, fn) { LID[name] = LAYERS.length; LAYERS.push({ name, fn }); }

const SH = { g: ['#30644e', '#163c31'], b: ['#3c2724', '#2a1a17'], t: ['#547174', '#3f5759'], k: ['#2f3a35', '#222b27'] };

function wrapped(x, y, rad, fn) {
  for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) {
    const X = x + dx, Y = y + dy;
    if (X + rad > 0 && X - rad < T && Y + rad > 0 && Y - rad < T) fn(X, Y);
  }
}
function peel(g, r, cx, cy, s) {
  g.save(); g.beginPath();
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283, rr = s * (.45 + r() * .75), x = cx + Math.cos(a) * rr * 1.3, y = cy + Math.sin(a) * rr * .8;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath(); g.fillStyle = '#cdb68e'; g.fill();
  g.shadowColor = 'rgba(40,30,20,.3)'; g.shadowBlur = 5; g.strokeStyle = 'rgba(70,52,34,.22)'; g.lineWidth = 1; g.stroke(); g.shadowBlur = 0; g.clip();
  // exposed ashlar underneath
  for (let y = cy - s; y < cy + s; y += 9) { g.fillStyle = 'rgba(80,58,34,.35)'; g.fillRect(cx - s * 2, y, s * 4, 1.5); const off = (((y - cy) / 9) | 0) % 2 * 9; for (let x = cx - s * 2 + off; x < cx + s * 2; x += 18) g.fillRect(x, y, 1.5, 9); }
  for (let i = 0; i < 12; i++) { g.fillStyle = r() < .5 ? 'rgba(140,108,70,.3)' : 'rgba(226,208,168,.35)'; g.fillRect(cx + (r() - .5) * s * 2.8, cy + (r() - .5) * s * 1.8, 5 + r() * 12, 4 + r() * 6); }
  g.restore();
}
function streak(g, x, y0, len, w, a = .13) {
  const gr = g.createLinearGradient(0, y0, 0, y0 + len);
  gr.addColorStop(0, `rgba(45,38,30,${a*.72})`); gr.addColorStop(1, 'rgba(45,38,30,0)');
  // Runoff splits and narrows as it dries. Keep the old seed stream and
  // use a single gradient for both tails, even on long façades.
  g.fillStyle = gr; g.beginPath();
  g.moveTo(x - w * .5, y0); g.lineTo(x + w * .5, y0);
  g.lineTo(x + w * .32, y0 + len * .2); g.lineTo(x + w * .28, y0 + len * .72);
  g.lineTo(x + w * .12, y0 + len * .33); g.lineTo(x - w * .04, y0 + len * .25);
  g.lineTo(x - w * .22, y0 + len); g.closePath(); g.fill();
}
// Smooth, seamlessly tiling blotches: a tiny random grid tiled 3x3 and bilinearly upscaled.
function softNoise(g, r, cells, rgb, amax, sy = 1) {
  const n = cells, sm = document.createElement('canvas'); sm.width = n * 3; sm.height = Math.max(1, Math.round(n * sy)) * 3;
  const sg = sm.getContext('2d'), rows = sm.height / 3;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    sg.fillStyle = `rgba(${rgb},${r() * amax})`;
    for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 3; tx++) sg.fillRect(i + tx * n, j + ty * rows, 1, 1);
  }
  g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(sm, 0, 0, sm.width, sm.height, -T, -T, 3 * T, 3 * T); g.restore();
  sm.width = sm.height = 0;   // (on iOS a canvas nobody holds still counts until the collector finds it)
}
// The wall tile is multiplied by the wall's own colour, and those palettes are already read off photos with their warmth in them. A cream tile on a cream wall counted it twice
// and every pale wall came out tan, so the tile keeps only a quarter of its yellow.
const nearWhite = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255], m = Math.max(...c); return `rgb(${c.map(v => Math.round(m + (v - m) * .25)).join()})`; };
function plaster(g, r, base = '#e7e1d3', o = {}) {
  g.fillStyle = nearWhite(base); g.fillRect(0, 0, T, T);
  softNoise(g, r, 5, '122,112,98', .17); softNoise(g, r, 9, '255,250,236', .22); softNoise(g, r, 14, '88,82,72', .11);
  softNoise(g, r, 3, '72,68,62', .13, 2.4); // vertical grime bands
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? 'rgba(90,70,50,.10)' : 'rgba(255,255,255,.12)'; g.fillRect(r() * T, r() * T, 1 + r() * 1.6, 1 + r() * 1.6); }
  const np = o.peel === undefined ? (r() < .1 ? 1 : 0) : o.peel;   // [texround2] was .38: one tan patch per tile read as a stamp repeating down a wall
  for (let i = 0; i < np; i++) { const s = 10 + r() * 16; peel(g, r, 1.7 * s + r() * (T - 3.4 * s), 1.7 * s + r() * (T - 3.4 * s), s); }
}
function dado(g, h = 30, a = .3) {
  const gr = g.createLinearGradient(0, T - h, 0, T); gr.addColorStop(0, 'rgba(60,48,36,0)'); gr.addColorStop(1, `rgba(60,48,36,${a})`);
  g.fillStyle = gr; g.fillRect(0, T - h, T, h);
}
function leaf(g, x, y, w, h, c) {
  g.fillStyle = 'rgba(31,23,16,.32)'; g.fillRect(x + 3, y + 4, w, h);
  g.fillStyle = c[0]; g.fillRect(x, y, w, h);
  for (let yy = y + 5; yy < y + h - 3; yy += 6) {
    g.fillStyle = c[1]; g.fillRect(x + 4, yy, w - 8, 2.5);
    g.fillStyle = 'rgba(255,248,224,.17)'; g.fillRect(x + 4, yy + 2.5, w - 8, 1);
  }
  g.fillStyle = c[0]; g.fillRect(x, y + h * .5, w, 5);
  g.fillStyle = 'rgba(36,27,20,.4)'; g.fillRect(x, y + h * .5 + 5, w, 2);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, 2, h); g.fillRect(x + w - 2, y, 2, h); g.fillRect(x, y, w, 2); g.fillRect(x, y + h - 2, w, 2);
}
function ped(g, x, yb, w, type, col = '#f2ecdd') {
  g.fillStyle = col; g.strokeStyle = 'rgba(60,45,30,.5)'; g.lineWidth = 1.5; g.beginPath();
  if (type === 'tri') { g.moveTo(x - 9, yb); g.lineTo(x + w / 2, yb - 28); g.lineTo(x + w + 9, yb); }
  else { g.moveTo(x - 9, yb); g.quadraticCurveTo(x + w / 2, yb - 44, x + w + 9, yb); }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(70,55,40,.35)'; g.beginPath();
  if (type === 'tri') { g.moveTo(x + 4, yb - 4); g.lineTo(x + w / 2, yb - 19); g.lineTo(x + w - 4, yb - 4); }
  else { g.moveTo(x + 4, yb - 4); g.quadraticCurveTo(x + w / 2, yb - 30, x + w - 4, yb - 4); }
  g.closePath(); g.fill();
}
// Bake edge occlusion and a broken reflection of the street opposite into the atlas.
// Blue-grey glass stays in the night shader's window range. These helpers consume
// no layout RNG, use no clip paths and need no additional maps or runtime samples.
function reveal(g, x, y, w, h) {
  const side = g.createLinearGradient(x, 0, x + w, 0);
  side.addColorStop(0, 'rgba(13,9,7,.74)');
  side.addColorStop(.085, 'rgba(13,9,7,.10)');
  side.addColorStop(.74, 'rgba(13,9,7,0)');
  side.addColorStop(.97, 'rgba(13,9,7,.21)');
  side.addColorStop(1, 'rgba(13,9,7,.58)');
  g.fillStyle = side; g.fillRect(x, y, w, h);
  const lintel = g.createLinearGradient(0, y, 0, y + h);
  lintel.addColorStop(0, 'rgba(15,14,12,.68)');
  lintel.addColorStop(.17, 'rgba(15,14,12,0)');
  lintel.addColorStop(.94, 'rgba(15,14,12,0)');
  lintel.addColorStop(1, 'rgba(15,14,12,.35)');
  g.fillStyle = lintel; g.fillRect(x, y, w, h);
}
function glazing(g, x, y, w, h, curtain = 0) {
  const tilt = ((w + y) % 7) / 7;
  const sky = g.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, 'rgba(167,193,222,.17)');
  sky.addColorStop(.36, 'rgba(170,200,229,.32)');
  sky.addColorStop(.75, 'rgba(164,186,199,.05)');
  sky.addColorStop(1, 'rgba(111,135,154,.12)');
  g.fillStyle = sky; g.fillRect(x, y, w, h);
  // Offset the reflected roof lines at the glass joins.
  const n = Math.max(2, Math.round(w / 48)), dx = w / n;
  for (let i = 0; i < n; i++) {
    const left = x + i * dx, top = y + h * (.19 + ((tilt + i * .42) % 1) * .29);
    g.fillStyle = 'rgba(16,24,33,.42)'; g.fillRect(left, top, dx, y + h - top);
    g.fillStyle = 'rgba(208,214,203,.18)'; g.fillRect(left, top, dx, 1.5);
    for (let row = top + 6; row + h * .11 < y + h; row += .23 * h) {
      g.fillStyle = 'rgba(9,14,23,.32)';
      g.fillRect(left + .11 * dx, row, dx * .23, h * .11);
      g.fillRect(left + .57 * dx, row, dx * .23, h * .11);
      g.fillStyle = 'rgba(191,184,165,.14)'; g.fillRect(left, row + h * .11, dx, 1.5);
    }
  }
  // Thin bands of limestone and iron reflected below the opposite
  // roofline. Preserve the blue glass mask used by the night lighting.
  for (let j=0; j<n; j++) {
    const l = x+j*dx, top = y+h*(.19+((tilt+j*.42)%1)*.29);
    g.fillStyle = '#edd7b447'; g.fillRect(l,top+2,dx,2);
    for (let row=top+6; row+h*.18<y+h; row+=.23*h) {
      g.fillStyle = '#10141c73'; g.fillRect(l,row+h*.065,dx,2);
      for (let k=0;k<6;k++) g.fillRect(l+k*dx/6,row+h*.065,1.5,h*.07);
      g.fillStyle = '#f3e6d035'; g.fillRect(l,row+h*.135,dx,1.5);
    }
    const light = g.createLinearGradient(l,y,l+dx,y+h*.15);
    light.addColorStop(0,'#d5ecff00'); light.addColorStop(.6,'#afddff22'); light.addColorStop(.62,'#daf1ff06');
    g.fillStyle = light; g.fillRect(l,y,dx,h);
  }
  if (curtain) {
    const pleat = g.createLinearGradient(x, 0, x + w * curtain, 0);
    for (let i = 0; i <= 10; i++) pleat.addColorStop(i / 10, i % 2 ? 'rgba(241,234,214,.67)' : 'rgba(181,171,157,.4)');
    g.fillStyle = pleat; g.fillRect(x, y, w * curtain, h * .95);
  }
  reveal(g, x, y, w, h);
}
// The exposed limestone edge and its shaded return are broad enough to survive
// mip filtering from the opposite pavement. All the relief is baked at load.
function surround(g, x, y, w, h, fr, modern = false) {
  const l = x - fr, t = y - fr, r = x + w + fr, b = y + h + fr;
  const len = Math.min(18, T - r);
  if (len > 0) {
    const shadow = g.createLinearGradient(r, 0, r + len, 0);
    shadow.addColorStop(0, 'rgba(41,30,22,.54)');
    shadow.addColorStop(1, 'rgba(54,35,21,0)');
    g.fillStyle = shadow; g.fillRect(r, t + 5, len, b - t);
  }
  g.fillStyle = modern ? '#777568' : '#ac8963';
  g.fillRect(l - 3, t - 3, w + 2 * fr + 6, h + 2 * fr + 6);
  g.fillStyle = '#fff5da'; g.fillRect(l - 3, t - 3, w + 2 * fr + 6, 2);
  g.fillRect(l - 3, t, 2, b - t);
  g.fillStyle = 'rgba(48,32,17,.4)'; g.fillRect(r, t, 3, b - t);
  if (b < T - 12) {
    streak(g, x + w / 2 + 4, b + 3, 35, w + 2 * fr + 8, .45);
    streak(g, r - 2, b + 3, 70, 8, .27);
    streak(g, l + 4, b + 3, 47, 4, .22);
  }
}
function recess(g, x, y, w, h) {
  const shade = g.createLinearGradient(0, y, 0, y + h);
  shade.addColorStop(0, 'rgba(24,17,11,.7)');
  shade.addColorStop(.18, 'rgba(24,17,11,.12)');
  shade.addColorStop(.62, 'rgba(24,17,11,0)');
  shade.addColorStop(1, 'rgba(255,225,168,.11)');
  g.fillStyle = shade; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(17,11,9,.5)'; g.fillRect(x, y, 5, h);
  g.fillRect(x, y, w, 4);
  g.fillStyle = 'rgba(245,205,148,.48)'; g.fillRect(x + w - 2, y, 2, h);
}
function win(g, x, y, w, h, o = {}) {
  const fr = o.fr ?? 7;
  surround(g, x, y, w, h, fr);
  g.fillStyle = 'rgba(40,30,20,.35)'; g.fillRect(x - fr + 3, y - fr + 3, w + 2 * fr, h + 2 * fr);
  g.fillStyle = o.frc || '#f8f4ea'; g.fillRect(x - fr, y - fr, w + 2 * fr, h + 2 * fr);
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, o.lit ? '#d8b878' : '#46525e'); gr.addColorStop(1, o.lit ? '#9a7a48' : '#1c2228');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  glazing(g, x, y, w, h, o.curtain ? .45 : 0);
  g.fillStyle = '#e6e0d2'; g.fillRect(x + w / 2 - 1.5, y, 3, h); if (h > 90) g.fillRect(x, y + h * .35, w, 2.5);
  if (o.sill !== false) {
    g.fillStyle = '#f2ecdf'; g.fillRect(x - fr - 6, y + h + fr, w + 2 * fr + 12, 6);
    g.fillStyle = 'rgba(30,20,10,.35)'; g.fillRect(x - fr - 6, y + h + fr + 6, w + 2 * fr + 12, 3);
  }
  if (o.sh) {
    const c = SH[o.sh], st = o.st || 'open', lw = w / 2 + .5;
    if (st === 'closed') { leaf(g, x, y, lw, h, c); leaf(g, x + w - lw, y, lw, h, c); }
    else if (st === 'half') { leaf(g, x, y, lw, h, c); leaf(g, x + w + fr, y, lw, h, c); }
    else { leaf(g, x - fr - lw, y, lw, h, c); leaf(g, x + w + fr, y, lw, h, c); }
  }
  recess(g, x, y, w, h);
}
function ashlar(g, r, x0, y0, x1, y1, base, rowH = 32, bw = 64, dark = .26) {
  g.fillStyle = base; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  let row = 0;
  for (let y = y0; y < y1; y += rowH, row++) {
    const h = Math.min(rowH, y1 - y);
    for (let x = x0 - (row % 2) * bw / 2; x < x1; x += bw) {
      const xa = Math.max(x0, x), xb = Math.min(x1, x + bw);
      if (xb <= xa) continue;
      g.fillStyle = r() < .5 ? `rgba(255,245,220,${r() * .08})` : `rgba(90,65,35,${r() * .1})`; g.fillRect(xa, y, xb - xa, h);
      g.fillStyle = `rgba(70,50,30,${dark + .06})`; g.fillRect(xa, y, 1.6, h);
      if (xb - xa > 5 && h > 5) {
        g.fillStyle = 'rgba(255,248,228,.44)'; g.fillRect(xa + 1.6, y + 1.8, xb - xa - 3, 1.5);
        g.fillStyle = 'rgba(81,61,42,.13)'; g.fillRect(xa + 2, y + h - 2, xb - xa - 2, 2);
      }
    }
    g.fillStyle = `rgba(70,50,30,${dark})`; g.fillRect(x0, y, x1 - x0, 2);
  }
}
function pilaster(g, x, w, base = '#f1ebdb') {
  g.fillStyle = base; g.fillRect(x, 0, w, T);
  const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(80,60,40,.25)'); gr.addColorStop(.25, 'rgba(0,0,0,0)'); gr.addColorStop(.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,45,30,.3)');
  g.fillStyle = gr; g.fillRect(x, 0, w, T);
}
function band(g, y, h, col = '#f4eee0') {
  g.fillStyle = col; g.fillRect(0, y, T, h); g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(0, y + h, T, 3);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, y, T, 1.5);
}
function sign(g, r, x, y, w, h) {
  const cols = ['#27384f', '#5a1f26', '#1f4a36', '#2d2d2f', '#6b5524', '#3b2a4d'];
  const names = ['SARTORIA', 'CARTOLERIA', 'SALUMERIA', 'OTTICA', 'MERCERIA', 'ENOTECA'];
  const index = (r() * cols.length) | 0, ink = r() < .5 ? '#e9e0c0' : '#e8b83a';
  g.fillStyle = cols[index]; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, w, 3);
  g.strokeStyle = ink; g.lineWidth = 1; g.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
  lettering(g, names[index], x + w / 2, y + h * .53, h * .55, ink, w - 28);
}
function rollShutter(g, r, x, y, w, h, col = '#6c6c6a') {
  g.fillStyle = col; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,.28)'; for (let yy = y + 3; yy < y + h; yy += 5) g.fillRect(x, yy, w, 2);
  g.fillStyle = 'rgba(255,255,255,.08)'; for (let yy = y + 5; yy < y + h; yy += 5) g.fillRect(x, yy, w, 1);
  for (let i = 0; i < 5; i++) streak(g, x + r() * w, y + r() * h * .4, h * .5, 6 + r() * 12, .2);
  if (r() < .6) { g.fillStyle = `rgba(${(r() * 200) | 0},${(r() * 200) | 0},${(r() * 200) | 0},.45)`; for (let i = 0; i < 4; i++) g.fillRect(x + r() * (w - 40), y + h * (.3 + r() * .5), 14 + r() * 30, 3 + r() * 4); }
  reveal(g, x, y, w, h);
  g.fillStyle = '#4b4b49'; g.fillRect(x, y + h - 5, w, 5);
  if (h > 100) {
    for (const u of [.22, .78]) {
      g.fillStyle = '#25221f'; g.fillRect(x + u * w - 8, y + h - 18, 16, 8);
      g.fillStyle = '#ada89c'; g.fillRect(x + u * w - 8, y + h - 11, 16, 2);
    }
    g.fillStyle = '#383530'; g.fillRect(x + w / 2 - 4, y + h - 14, 8, 14);
    g.fillStyle = '#d0ae69'; g.fillRect(x + w / 2 - 2, y + h - 11, 4, 4);
  }
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, 3, h); g.fillRect(x + w - 3, y, 3, h);
}

// ---- generic
layer('blank', (g, r) => { plaster(g, r, '#e7e1d3', { peel: 0 }); for (let i = 0; i < 3; i++) streak(g, 30 + r() * 190, r() * 80, 100 + r() * 100, 6 + r() * 10, .09); skim(g, r); });
// The ground selector maps blank_g to the g_blank group below. Use its
// retired single-variant slot for rooftop services, preserving layer order.
layer('roof_kit', paintRoofKit);
layer('cornice', (g, r) => {
  g.fillStyle = '#efe8d6'; g.fillRect(0, 0, T, T);
  let gr = g.createLinearGradient(0, 0, 0, 70); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(60,45,30,.3)'); g.fillStyle = gr; g.fillRect(0, 0, T, 70);
  for (let x = 6; x < T; x += 32) { g.fillStyle = '#e4dcc6'; g.fillRect(x, 78, 20, 56); g.fillStyle = 'rgba(40,30,20,.45)'; g.fillRect(x + 20, 78, 12, 56); }
  gr = g.createLinearGradient(0, 138, 0, T); gr.addColorStop(0, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(50,38,26,.35)'); g.fillStyle = gr; g.fillRect(0, 138, T, T - 138);
  // Make the mouldings and the dentils read at grazing angles.
  for (const y of [28, 64, 135, 163, 216]) {
    g.fillStyle = '#fff5dc99'; g.fillRect(0, y, T, 4);
    g.fillStyle = '#543e2766'; g.fillRect(0, y + 4, T, 6);
  }
  for (let x = 6; x < T; x += 32) {
    g.fillStyle = '#fff7e6a8'; g.fillRect(x, 78, 3, 55);
    g.fillStyle = '#5d4b354a'; g.fillRect(x + 16, 78, 4, 55);
    streak(g, x + 13, 144, 35 + r() * 75, 3 + r() * 7, .13);
  }
  for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(90,70,50,.1)'; g.fillRect(r() * T, r() * T, 2, 2); }
});
layer('terrace_b', (g, r) => { // bitumen membrane
  g.fillStyle = '#8c8984'; g.fillRect(0, 0, T, T);
  softNoise(g, r, 6, '200,200,196', .3); softNoise(g, r, 8, '40,38,36', .25); softNoise(g, r, 16, '60,58,56', .15);
  terraceJoints(g, r, 64, true);
  for (let i = 0; i < 1200; i++) { g.fillStyle = r() < .5 ? 'rgba(30,30,30,.15)' : 'rgba(255,255,255,.12)'; g.fillRect(r() * T, r() * T, 1.5, 1.5); }
});
layer('terrace_c', (g, r) => { // cotto / cement tiles
  g.fillStyle = '#b4745a'; g.fillRect(0, 0, T, T);
  for (let y = 0; y < T; y += 32) for (let x = 0; x < T; x += 32) { g.fillStyle = `rgba(${r() < .5 ? '255,220,190' : '60,30,20'},${r() * .12})`; g.fillRect(x, y, 32, 32); }
  terraceJoints(g, r, 32);
  softNoise(g, r, 8, '230,220,200', .2); softNoise(g, r, 10, '50,30,20', .15);
});
layer('terrace', (g, r) => {
  g.fillStyle = '#d3ccbf'; g.fillRect(0, 0, T, T);
  softNoise(g, r, 6, '255,252,244', .25); softNoise(g, r, 8, '80,70,60', .2); softNoise(g, r, 16, '90,80,70', .1);
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() < .5 ? 'rgba(70,60,50,.1)' : 'rgba(255,255,255,.14)'; g.fillRect(r() * T, r() * T, 1.5, 1.5); }
  terraceJoints(g, r, 128);
  g.strokeStyle = 'rgba(50,45,40,.45)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); let x = r() * T, y = r() * T; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - .5) * 30; y += (r() - .3) * 20; g.lineTo(x, y); } g.stroke(); }
});
layer('tiles', (g, r) => coppi(g, r, ['#b5623f', '#c06c45', '#a95a3a', '#b9663f', '#c4784f']));
layer('tiles_grey', (g, r) => coppi(g, r, ['#7d7f80', '#85878a', '#74777a', '#8a8b88']));
// Wrought-iron collars, raised rivets and a rounded handrail baked into
// the same alpha-tested balcony tile. Leave the gaps open at every level.
function ironwork(g, top, pitch, offset) {
  const metal = g.createLinearGradient(0,top,0,top+10);
  metal.addColorStop(0,'#413a32'); metal.addColorStop(.25,'#958776');
  metal.addColorStop(.5,'#484038'); metal.addColorStop(1,'#15161a');
  g.fillStyle = metal; g.fillRect(0,top,T,10);
  for (let x=offset;x<T;x+=pitch) {
    g.fillStyle = '#af927858'; g.fillRect(x-2,top+10,1.6,224-top);
    for (const y of [top+16,208]) {
      g.fillStyle = '#19181a'; g.fillRect(x-6,y,12,13);
      g.fillStyle = '#65543e'; g.fillRect(x-5,y+2,10,8);
      g.fillStyle = '#c39c6c'; g.fillRect(x-5,y+2,10,1.8); g.fillRect(x-3,y+4,2,5);
    }
  }
}
layer('rail_a', g => { // plain iron verticals on a transparent tile
  g.clearRect(0, 0, T, T); g.fillStyle = '#26262c';
  g.fillRect(0, 22, T, 9); g.fillRect(0, T - 20, T, 9); g.fillRect(0, 70, T, 4);
  for (let x = 16; x < T; x += 32) { g.fillRect(x - 3, 22, 6, T - 20); g.beginPath(); g.moveTo(x - 5, 22); g.lineTo(x, 8); g.lineTo(x + 5, 22); g.fill(); }
  ironwork(g,22,32,16);
  for (let x=16;x<T;x+=32) {
    g.strokeStyle = '#352f2c'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x,93); g.lineTo(x+12,139); g.lineTo(x,185); g.lineTo(x-12,139); g.closePath(); g.stroke();
    g.fillStyle = '#887253'; g.beginPath(); g.arc(x,139,6,0,Math.PI*2); g.fill();
  }
});
layer('rail_b', g => { // bellied / scrolled wrought iron
  g.clearRect(0, 0, T, T); g.fillStyle = '#26262c'; g.strokeStyle = '#26262c'; g.lineWidth = 5;
  g.fillRect(0, 14, T, 10); g.fillRect(0, T - 22, T, 10);
  for (let x = 0; x < T; x += 64) {
    g.lineWidth = 6; g.beginPath(); g.moveTo(x + 4, 24); g.lineTo(x + 4, T - 22); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 4, 40); g.bezierCurveTo(x + 62, 30, x + 62, 110, x + 32, 130); g.bezierCurveTo(x + 4, 150, x + 2, 200, x + 30, 215); g.stroke();
    g.beginPath(); g.arc(x + 32, 132, 16, 0, 6.3); g.stroke();
    g.beginPath(); g.arc(x + 32, 132, 5, 0, 6.3); g.fill();
    g.beginPath(); g.moveTo(x + 64 + 4, 40); g.bezierCurveTo(x + 6, 30, x + 6, 110, x + 36, 130); g.stroke();
  }
  ironwork(g,14,64,4);
  for (let x=32;x<T;x+=64) {
    g.strokeStyle = '#534535'; g.lineWidth = 4;
    g.beginPath(); g.arc(x,132,10,0,2*Math.PI); g.stroke();
    g.fillStyle = '#b99868'; g.beginPath(); g.arc(x,130,4,0,2*Math.PI); g.fill();
  }
});

// ---- ground floors (one bay each; the tile is the real ground-floor height)
layer('g_arch', (g, r) => {
  plaster(g, r, '#e0d8c4', { peel: 0 });
  ashlar(g, r, 0, 0, 52, T, '#f0e8d4', 30, 52); ashlar(g, r, 204, 0, T, T, '#f0e8d4', 30, 52);
  g.fillStyle = '#d8cdb2'; g.beginPath(); g.moveTo(40, T); g.lineTo(40, 104); g.arc(128, 104, 88, Math.PI, 0); g.lineTo(216, T); g.fill(); // voussoir ring
  const gr = g.createLinearGradient(0, 40, 0, T); gr.addColorStop(0, '#15110e'); gr.addColorStop(1, '#3a2f26');
  g.fillStyle = gr; g.beginPath(); g.moveTo(58, T); g.lineTo(58, 108); g.arc(128, 108, 70, Math.PI, 0); g.lineTo(198, T); g.fill();
  g.fillStyle = 'rgba(190,170,130,.5)'; g.fillRect(100, 190, 56, 66); // courtyard daylight far inside
  g.fillStyle = '#f4ecd8'; g.fillRect(112, 20, 32, 30); g.fillStyle = 'rgba(60,45,30,.4)'; g.fillRect(112, 20, 2, 30); g.fillRect(142, 20, 2, 30); // keystone
  g.fillStyle = '#b9ae98'; g.fillRect(40, T - 8, 176, 8);
  dado(g, 40, .35);
});
layer('g_shop_s', (g, r) => {
  plaster(g, r, '#e2dccd', { peel: r() < .4 ? 1 : 0 });
  g.fillStyle = '#f1ebdb'; g.fillRect(0, 0, 14, T); g.fillRect(T - 14, 0, 14, T);
  sign(g, r, 24, 24, 208, 40);
  g.fillStyle = '#d9d2c0'; g.fillRect(20, 66, 216, 4);
  rollShutter(g, r, 26, 70, 204, 170);
  g.fillStyle = '#c6bda7'; g.fillRect(14, 240, 228, 16);
  dado(g, 30, .3);
});
// Via Roma: a dark inset behind a thin metal bead and the pale stone
// threshold. Keep the reflection above merchandise, just under the fascia.
function shopGlass(g, x, y, w, h) {
  const {box, ramp} = tools(g);
  ramp(x, y, w, 18, '#20191480', '#20191400');
  box(x, y, 4, h, '#12192252');
  box(x + w - 2, y, 2, h, '#eadcc37a');
  box(x - 1, y, 1.5, h, '#faf3e4ad');
  box(x, y + h - 4, w, 4, '#17181c7d');
  box(x, y + h, w, 2, '#d7c7abcc');
  if (w > 60) {
    box(x, y + 22, w, 3, '#201f20ad');
    box(x, y + 21, w, 1, '#f5e6cda6');
    box(x + 6, y + 12, w * .32, 2, '#fff6d9a6');
  }
}
function store(type) {
  return (g,r) => {
    plaster(g,r,'#e1d8c4',{peel:0});
    shopfront(g,r,type);
    if (type === 'bottega' || type.startsWith('mk_')) return;
    const top = type === 'shop_o' || type === 'bar' ? 85 : 77;
    for (const x of [29, 102]) shopGlass(g, x, top, 70, 222 - top);
    shopGlass(g, 184, top, 42, 219 - top);
    const { box, ramp } = tools(g);
    box(15, 69, 3, 166, '#362d2570');
    box(238, 69, 2, 166, '#fff5d7ad');
    ramp(12, 236, 232, 7, '#eee3c9', '#9f9587');
    box(12, 243, 232, 2, '#52483f');
  };
}
layer('g_shop_o',store('shop_o'));
const coastal = coastalPainters({ plaster, owin, oleaf, dado, pwLaundry, acUnit, ashlar, glazing, rollShutter });
layer('g_door', (g, r) => coastal.entry(g, r, 0));
layer('g_door2', (g, r) => coastal.entry(g, r, 1));
const GARS = [coastal.garage('#a6a8a2'), coastal.garage('#6a5a4a'), coastal.garage('#50705a'), coastal.garage('#7a7b76', true)];
layer('g_win', (g, r) => {
  plaster(g, r, '#dfd8c6', { peel: 1 });
  owin(g, r, 84, 92, 88, 96, { sh: 'g', st: 'half', fr: 8, sill: 1, hood: 1 });
  drainpipe(g, 50, 256);
  g.strokeStyle = '#1e1e22'; g.lineWidth = 3.5; for (let x = 92; x < 170; x += 14) { g.beginPath(); g.moveTo(x, 92); g.lineTo(x, 188); g.stroke(); }
  g.beginPath(); g.moveTo(84, 140); g.lineTo(172, 140); g.stroke();
  dado(g, 70, .45);
});
layer('pw_shop',store('pw_shop'));
// ---- shopfront variety (board item 2): a bar, a tabaccheria, a bakery, a greengrocer with goods outside, a palazzo portone, a chemist, and the market fronts with the shutter rolled up.
// Text is drawn with the canvas font; the atlas is painted once at load.
function lettering(g, txt, x, y, size, col, w) {
  g.save(); g.translate(x, y); g.scale(-1, 1);   // the facade strips run their u against the reading direction: paint the lettering mirrored so it reads right on the wall
  g.font = `bold ${size}px "Arial Narrow", Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(txt, 0, 0, w); g.restore();
}
function glassFront(g, x, y, w, h, lit = '#e8c88a', dark = '#6a4a2c') {   // a shop window: warm interior behind dark metal frames
  g.fillStyle = '#3a342c'; g.fillRect(x - 5, y - 5, w + 10, h + 10);
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, lit); gr.addColorStop(1, dark);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  // Back wall, overhead spots, shelf and kick plate seen through the glass.
  g.fillStyle = 'rgba(35,24,16,.29)'; g.fillRect(x, y, w, h);
  for (const u of [.22, .78]) {
    const cx = x + w * u, cy = y + h * .11;
    const beam = g.createRadialGradient(cx, cy, 1, cx, cy, w * .31);
    beam.addColorStop(0, 'rgba(255,241,202,.8)'); beam.addColorStop(1, 'rgba(254,200,123,0)');
    g.fillStyle = beam; g.fillRect(x, y, w, h);
    g.fillStyle = '#fff2ce'; g.fillRect(cx - 6, cy, 12, 2.5);
  }
  g.fillStyle = 'rgba(19,15,12,.5)'; g.fillRect(x, y + h * .79, w, h * .21);
  g.fillStyle = '#d5b67f'; g.fillRect(x, y + h * .79, w, 2);
  glazing(g, x, y, w, h);
}
function stripedAwning(g, x, y, w, h, c0, c1, scallop = 8) {
  const n = Math.round(w / 18), sw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? c1 : c0; g.fillRect(x + i * sw, y, sw, h);
    g.beginPath(); g.arc(x + i * sw + sw / 2, y + h, sw / 2, 0, Math.PI); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + h - 5, w, 5); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, w, 3);
}
function crateRow(g, r, x0, x1, y, h, cols) {   // crates of produce standing in front of a shop: wooden box, heap on top
  for (let x = x0; x + 34 <= x1; x += 38) {
    g.fillStyle = '#9a7c4c'; g.fillRect(x, y + h * .45, 34, h * .55); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y + h * .45, 34, 3); g.fillRect(x, y + h * .75, 34, 2);
    g.fillStyle = cols[(r() * cols.length) | 0]; g.beginPath(); g.moveTo(x + 2, y + h * .5); g.quadraticCurveTo(x + 17, y - 2, x + 32, y + h * .5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + 8, y + h * .3, 5, 3);
  }
}
const PRODUCE = ['#e0771c', '#c8301c', '#e8c82a', '#5d8a35', '#7a2c60', '#d84a1c', '#8aaa38'];
for (const type of ['bar','tabacchi','pane','bottega']) layer('g_'+type,store(type));
layer('g_portone', (g, r) => {   // palazzo portone: ashlar jambs, a round arch with a carved keystone, two tall studded leaves shut
  plaster(g, r, '#ddd4be', { peel: 0 });
  ashlar(g, r, 0, 0, 56, T, '#ece4cf', 30, 56); ashlar(g, r, 200, 0, T, T, '#ece4cf', 30, 56);
  g.fillStyle = '#d4c9ae'; g.beginPath(); g.moveTo(52, T); g.lineTo(52, 112); g.arc(128, 112, 76, Math.PI, 0); g.lineTo(204, T); g.fill();   // the arch ring
  g.fillStyle = '#f2ead4'; g.fillRect(114, 22, 28, 28); g.fillStyle = 'rgba(60,45,30,.4)'; g.fillRect(114, 22, 2, 28); g.fillRect(140, 22, 2, 28);   // keystone
  g.fillStyle = '#3a2418'; g.beginPath(); g.moveTo(64, T); g.lineTo(64, 116); g.arc(128, 116, 64, Math.PI, 0); g.lineTo(192, T); g.fill();   // the wood
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(126, 56, 4, T - 56);
  for (const x of [72, 134]) for (let y = 112; y < T - 14; y += 24) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y, 50, 18); g.fillStyle = '#b8924a'; for (const dx of [8, 24, 40]) g.fillRect(x + dx, y + 6, 3, 3); }   // panels and studs
  g.fillStyle = '#c9a24a'; g.fillRect(116, 150, 6, 22); g.fillRect(134, 150, 6, 22);                                                                      // ring handles
  g.fillStyle = '#d8d0b8'; g.fillRect(206, 120, 30, 42); g.fillStyle = '#4a4a46'; for (let i = 0; i < 4; i++) g.fillRect(212, 126 + i * 8, 18, 4);          // the buzzer plate
  g.fillStyle = '#b9ae98'; g.fillRect(40, T - 10, 176, 10); dado(g, 40, .35);
});
for (const type of ['farm','mk_a','mk_b','mk_c']) layer('g_'+type,store(type));

// ---- upper floors: baroque palazzo
function barUp(g, r, sh) {
  plaster(g, r, '#e6dcc6');
  pilaster(g, 0, 20); pilaster(g, T - 20, 20);
  band(g, T - 8, 5, '#f1ead8');
  win(g, 88, 44, 80, 150, { sh, st: r() < .6 ? 'closed' : 'half', fr: 8 });
  g.fillStyle = '#f4eedd'; g.fillRect(118, 28, 20, 18); g.fillStyle = 'rgba(60,45,30,.4)'; g.fillRect(118, 28, 2, 18);
  streak(g, 100, 214, 36, 9); streak(g, 158, 214, 40, 8); streak(g, 60, 0, 50, 14, .16); streak(g, 196, 0, 44, 10, .14);
}
layer('bar_up_g', (g, r) => barUp(g, r, 'g'));
layer('bar_up_b', (g, r) => barUp(g, r, 'b'));
function barNob(g, r, type) {
  plaster(g, r, '#e6dcc6');
  pilaster(g, 0, 20); pilaster(g, T - 20, 20);
  band(g, T - 8, 5, '#f1ead8');
  ped(g, 74, 52, 108, type);
  win(g, 74, 58, 108, 188, { sh: 'g', st: 'open', fr: 9, sill: false, curtain: r() < .3 });
  g.fillStyle = '#d8cfba'; g.fillRect(56, 246, 144, 10); // balcony slab edge painted for far views
  streak(g, 90, 8, 40, 9); streak(g, 168, 8, 30, 8);
}
layer('bar_nob_tri', (g, r) => barNob(g, r, 'tri'));
layer('bar_nob_seg', (g, r) => barNob(g, r, 'seg'));

// ---- 19th century palazzo
function n19Up(g, r, sh) {
  plaster(g, r, '#e5dfd0');
  band(g, T - 9, 6, '#f2ecdd');
  win(g, 90, 34, 76, 190, { sh, st: ['closed', 'half', 'open'][(r() * 3) | 0], fr: 7, sill: false });
  g.fillStyle = '#f2ecdd'; g.fillRect(78, 22, 100, 8); // flat lintel
  streak(g, 100, 226, 30, 8); streak(g, 156, 226, 30, 8); streak(g, 40, 0, 56, 12, .16); streak(g, 210, 0, 40, 9, .14);
}
layer('n19_up_g', (g, r) => n19Up(g, r, 'g'));
layer('n19_up_b', (g, r) => n19Up(g, r, 'b'));
layer('n19_up_t', (g, r) => n19Up(g, r, 't'));
layer('n19_nob', (g, r) => {
  plaster(g, r, '#e5dfd0');
  band(g, T - 9, 6, '#f2ecdd');
  ped(g, 82, 52, 92, 'seg');
  win(g, 82, 58, 92, 190, { sh: 'b', st: 'open', fr: 8, sill: false });
  streak(g, 90, 6, 34, 9);
});

// ---- plain residential
for (const [i, letter] of [...'abcde'].entries()) layer('res_' + letter, (g, r) => coastal.upper(g, r, i));

// ---- church / civic stone
// Church walls, drawn the way a Palermo church wall reads from the street: dressed limestone in fine courses, a pilaster at each bay edge (half a pier on each side of the tile, so two bays meet in one),
// a plinth, a deep modillion cornice with the tall arched clerestory window under it, a monumental portal with a pediment and a rose window over it. One storey of the nave wall is 6.4 m (a tile).
// (ch_low stays the plain ashlar of every stone building's party walls; the church ground floor is ch_base.)
layer('ch_low', (g, r) => { ashlar(g, r, 0, 0, T, T, '#e6e1d3', 36, 72); dado(g, 50, .35); for (let i = 0; i < 4; i++) streak(g, r() * T, r() * 60, 120, 10, .12); });
function chStone(g, r) {   // dressed limestone: tight courses, soft warm and cool wash, damp bands, a few lighter replacement stones
  ashlar(g, r, 0, 0, T, T, '#eae5d7', 32, 64, .13);
  softNoise(g, r, 3, '150,112,80', .1); softNoise(g, r, 6, '98,84,66', .1); softNoise(g, r, 3, '60,52,44', .08, 2.4); softNoise(g, r, 11, '255,252,240', .08);
  for (let i = 0; i < 5; i++) { const x = ((r() * 4) | 0) * 64 + 3, y = ((r() * 8) | 0) * 32 + 2; g.fillStyle = 'rgba(255,248,226,.16)'; g.fillRect(x, y, 61, 30); }
}
function chPiers(g, w = 15, cap = 0) {   // half a pilaster on each side of the tile: lit left edge, shaded right edge and a soft shadow thrown on the wall to the right of it; cap: y of its capital (0: none)
  for (const x of [0, T - w]) {
    g.fillStyle = 'rgba(255,250,236,.17)'; g.fillRect(x, 0, w, T);
    if (x) { g.fillStyle = 'rgba(255,252,240,.5)'; g.fillRect(x, 0, 2.2, T); }
    else { g.fillStyle = 'rgba(50,38,24,.42)'; g.fillRect(w - 2.8, 0, 2.8, T); const gr = g.createLinearGradient(w, 0, w + 14, 0); gr.addColorStop(0, 'rgba(40,30,18,.26)'); gr.addColorStop(1, 'rgba(40,30,18,0)'); g.fillStyle = gr; g.fillRect(w, 0, 14, T); }
    if (cap) { g.fillStyle = 'rgba(255,250,236,.4)'; g.fillRect(x - (x ? 4 : 0), cap, w + 4, 9); g.fillStyle = 'rgba(40,30,18,.42)'; g.fillRect(x - (x ? 4 : 0), cap + 9, w + 4, 3); }
  }
}
function chGlass(g, x, y, w, h) {   // dark glass with a faint reflection, bluish dark so the night shader lights it
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#34414f'); gr.addColorStop(1, '#10161e'); g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(200,215,230,.13)'; g.beginPath(); g.moveTo(x, y + h * .6); g.lineTo(x + w * .6, y); g.lineTo(x + w, y); g.lineTo(x, y + h * .95); g.fill();
}
// Recessed glazing and an ashlar arch. The warm moulding casts a narrow
// shadow over the pane. Keep its dark blue glass for the night shader.
function archedLight(g, y, radius, sill) {
  const x = 128;
  g.save();
  archPath(g, x, y, radius, sill); g.clip();
  chGlass(g, x-radius, y-radius, radius*2, sill-y+radius);
  g.strokeStyle = '#171513'; g.lineWidth = 7; archPath(g,x,y,radius,sill); g.stroke();
  g.strokeStyle = '#c5bca5'; g.lineWidth = 2; g.beginPath();
  for (const a of [Math.PI*.25, Math.PI*.5, Math.PI*.75]) {
    g.moveTo(x,y); g.lineTo(x+Math.cos(a)*(radius-3),y-Math.sin(a)*(radius-3));
  }
  g.moveTo(x-radius,y); g.lineTo(x+radius,y); g.moveTo(x,y); g.lineTo(x,sill);
  g.stroke(); g.restore();
  g.save();
  g.strokeStyle = 'rgba(60,42,26,.38)'; g.lineWidth = 1.4; g.beginPath();
  for (let i=0; i<=10; i++) {
    const a=i*Math.PI/10, dx=Math.cos(a), dy=-Math.sin(a);
    g.moveTo(x+(radius+1)*dx,y+(radius+1)*dy);
    g.lineTo(x+(radius+10)*dx,y+(radius+10)*dy);
  }
  g.stroke(); g.restore();
}
layer('ch_base', (g, r) => {   // the church ground floor: courses of ashlar, a moulded plinth, a stone string course along the top; mostly blind
  chStone(g, r);
  chPiers(g);
  g.fillStyle = 'rgba(70,56,40,.22)'; g.fillRect(0, T - 52, T, 52);                                       // plinth: darker, grimed stone
  g.fillStyle = '#ece5d1'; g.fillRect(0, T - 58, T, 7); g.fillStyle = 'rgba(255,255,250,.55)'; g.fillRect(0, T - 58, T, 1.6); g.fillStyle = 'rgba(40,30,20,.36)'; g.fillRect(0, T - 51, T, 4);
  for (let i = 0; i < 3; i++) streak(g, r() * T, r() * 80, 130, 10, .13);
  g.fillStyle = '#ece5d1'; g.fillRect(0, 0, T, 6); g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(0, 6, T, 4);   // the string course that closes the ground floor
});
layer('ch_mid', (g, r) => { chStone(g, r); chPiers(g); for (let i = 0; i < 3; i++) streak(g, 40 + r() * 170, r() * 120, 120, 10, .13); });   // plain pilastered nave wall (also the church's party walls)
layer('ch_top', (g, r) => {   // the clerestory: a modillion cornice under the roof, a tall round-arched window with a moulded surround and a keystone, a sill
  chStone(g, r);
  chPiers(g, 15, 34);
  const gr = g.createLinearGradient(0, 40, 0, 96); gr.addColorStop(0, 'rgba(40,30,18,.34)'); gr.addColorStop(1, 'rgba(40,30,18,0)'); g.fillStyle = gr; g.fillRect(0, 40, T, 56);   // the cornice's shadow on the wall
  g.fillStyle = '#efe9d6'; g.fillRect(0, 0, T, 10); g.fillStyle = 'rgba(255,255,250,.6)'; g.fillRect(0, 0, T, 2); g.fillStyle = 'rgba(40,30,18,.3)'; g.fillRect(0, 10, T, 5);
  g.fillStyle = '#e4dcc6'; g.fillRect(0, 15, T, 24);
  for (let x = 4; x < T; x += 16) { g.fillStyle = '#efe9d6'; g.fillRect(x, 15, 9, 19); g.fillStyle = 'rgba(40,30,18,.4)'; g.fillRect(x + 9, 15, 3, 19); g.fillStyle = 'rgba(40,30,18,.28)'; g.fillRect(x - 1, 34, 11, 5); }
  g.fillStyle = 'rgba(255,255,250,.45)'; g.fillRect(0, 39, T, 2); g.fillStyle = 'rgba(40,30,18,.38)'; g.fillRect(0, 41, T, 3);
  const cx = 128, sp = 128, hw = 30, sill = 214, fr = 12;
  g.save(); g.shadowColor = 'rgba(40,30,20,.45)'; g.shadowBlur = 6; g.shadowOffsetX = 3; g.shadowOffsetY = 4; g.fillStyle = '#efe8d5'; archPath(g, cx, sp, hw + fr, sill + fr); g.fill(); g.restore();
  g.fillStyle = '#efe8d5'; archPath(g, cx, sp, hw + fr, sill + fr); g.fill();
  g.fillStyle = 'rgba(255,252,240,.5)'; g.fillRect(cx - hw - fr, sp, 2.5, sill - sp + fr); g.fillStyle = 'rgba(60,45,30,.3)'; g.fillRect(cx + hw + fr - 2.5, sp, 2.5, sill - sp + fr);
  g.fillStyle = '#16120f'; archPath(g, cx, sp, hw, sill); g.fill();
  g.save(); archPath(g, cx, sp, hw - 5, sill); g.clip(); chGlass(g, cx - hw, sp - hw, hw * 2, sill - sp + hw); g.fillStyle = '#e4ddcc'; g.fillRect(cx - 1.5, sp - hw, 3, sill - sp + hw); g.fillRect(cx - hw, sp + 28, hw * 2, 2.5); g.restore();
  g.fillStyle = '#e4dbc2'; g.beginPath(); g.moveTo(cx - 10, sp - hw - fr + 3); g.lineTo(cx + 10, sp - hw - fr + 3); g.lineTo(cx + 13, sp - hw - fr - 12); g.lineTo(cx - 13, sp - hw - fr - 12); g.closePath(); g.fill(); g.strokeStyle = 'rgba(60,45,30,.5)'; g.lineWidth = 1.4; g.stroke();   // keystone
  g.fillStyle = '#f2ecdd'; g.fillRect(cx - hw - fr - 7, sill + fr, 2 * (hw + fr) + 14, 7); g.fillStyle = 'rgba(40,30,20,.4)'; g.fillRect(cx - hw - fr - 7, sill + fr + 7, 2 * (hw + fr) + 14, 4);
  g.fillStyle = 'rgba(70,58,44,.16)'; g.fillRect(cx - hw - fr, sill + fr + 11, 2 * (hw + fr), 28);
  for (let i = 0; i < 2; i++) streak(g, 40 + r() * 170, 120 + r() * 60, 90, 10, .12);
});
layer('ch_door', (g, r) => {   // the portal: two columns on plinths carrying an entablature and a curved pediment, wooden doors under a glazed lunette, three steps
  chStone(g, r); chPiers(g);
  const cx = 128;
  g.save(); g.shadowColor = 'rgba(40,30,20,.45)'; g.shadowBlur = 7; g.shadowOffsetX = 4; g.shadowOffsetY = 4; g.fillStyle = '#efe8d5'; g.fillRect(36, 70, 184, T - 70); g.restore();   // the aedicule stands proud
  g.fillStyle = '#ece4cf'; g.fillRect(36, 70, 184, T - 70);
  for (const x of [38, 186]) {   // columns: lit and shaded side, capital, base
    const cg = g.createLinearGradient(x, 0, x + 32, 0); cg.addColorStop(0, '#f6f0df'); cg.addColorStop(.4, '#eae2cd'); cg.addColorStop(1, '#a89f8a'); g.fillStyle = cg; g.fillRect(x, 92, 32, T - 92);
    g.fillStyle = '#efe8d5'; g.fillRect(x - 4, 86, 40, 10); g.fillStyle = 'rgba(40,30,18,.4)'; g.fillRect(x - 4, 96, 40, 3); g.fillStyle = '#e0d7c0'; g.fillRect(x - 5, T - 28, 42, 28); g.fillStyle = 'rgba(40,30,18,.3)'; g.fillRect(x - 5, T - 28, 42, 3);
  }
  g.fillStyle = '#efe8d5'; g.fillRect(28, 62, 200, 26); g.fillStyle = 'rgba(255,255,250,.55)'; g.fillRect(28, 62, 200, 2); g.fillStyle = 'rgba(40,30,18,.4)'; g.fillRect(28, 88, 200, 4);   // entablature
  g.fillStyle = 'rgba(40,30,18,.26)'; g.beginPath(); g.moveTo(26, 64); g.quadraticCurveTo(cx, 6, 230, 64); g.closePath(); g.fill();   // pediment: shadow, stone, dark tympanum
  g.fillStyle = '#efe8d5'; g.strokeStyle = 'rgba(60,45,30,.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(24, 62); g.quadraticCurveTo(cx, 0, 232, 62); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(70,55,40,.42)'; g.beginPath(); g.moveTo(44, 58); g.quadraticCurveTo(cx, 18, 212, 58); g.closePath(); g.fill();
  g.fillStyle = '#e4dbc2'; g.beginPath(); g.arc(cx, 40, 8, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,45,30,.5)'; g.stroke();
  // Warm stone trim, dark undercuts, joints in the column drums.
  g.fillStyle = 'rgba(142,88,46,.22)'; g.fillRect(36,70,184,168);
  for (const x of [38,186]) {
    for (const y of [102,108,144,184,218,224]) {
      g.fillStyle = 'rgba(62,39,19,.38)'; g.fillRect(x,y,32,1.5);
      g.fillStyle = 'rgba(255,248,220,.55)'; g.fillRect(x,y+1.5,28,1);
    }
    g.fillStyle = 'rgba(47,30,18,.22)'; g.fillRect(x+32,100,4,124);
  }
  g.fillStyle = '#998469'; g.fillRect(34,68,188,2); g.fillRect(34,83,188,2);
  for (let i=40; i<220; i+=12) {
    g.fillStyle = '#947958'; g.fillRect(i,71,8,8);
    g.fillStyle = '#eee3c9'; g.fillRect(i-1,71,7,6);
  }
  g.fillStyle = '#16120f'; archPath(g, cx, 130, 38, T - 18); g.fill();   // the doorway: dark arched opening, glazed lunette, two timber leaves
  g.save(); archPath(g, cx, 130, 33, T - 18); g.clip(); chGlass(g, cx - 38, 92, 76, 40); oleaf(g, r, cx - 38, 138, 38, T - 156, WOOD[0]); oleaf(g, r, cx, 138, 38, T - 156, WOOD[0]); g.fillStyle = '#e4ddcc'; g.fillRect(cx - 38, 134, 76, 5); g.restore();
  g.fillStyle = 'rgba(255,252,240,.4)'; g.fillRect(cx - 41, 128, 3, T - 146); g.fillStyle = 'rgba(40,30,18,.4)'; g.fillRect(cx + 38, 128, 3, T - 146);
  archedLight(g,130,33,134);
  for (const x of [121,135]) {
    g.fillStyle = '#241915'; g.fillRect(x-3,174,6,14);
    g.fillStyle = '#d3ad62'; g.fillRect(x-1,175,2,10);
  }
  for (let i = 0; i < 3; i++) { g.fillStyle = i % 2 ? '#d8cfb8' : '#e6dec9'; g.fillRect(24 - i * 4, T - 18 + i * 6, 208 + i * 8, 6); g.fillStyle = 'rgba(40,30,18,.3)'; g.fillRect(24 - i * 4, T - 18 + i * 6 + 5, 208 + i * 8, 1.5); }   // steps
});
layer('ch_rose', (g, r) => {   // the storey over the portal: a rose window in a stone ring with spokes, pier edges either side
  chStone(g, r); chPiers(g);
  const cx = 128, cy = 128, R = 54;
  g.save(); g.shadowColor = 'rgba(40,30,20,.45)'; g.shadowBlur = 7; g.shadowOffsetX = 4; g.shadowOffsetY = 4; g.fillStyle = '#efe8d5'; g.beginPath(); g.arc(cx, cy, R + 13, 0, 7); g.fill(); g.restore();
  g.fillStyle = '#efe8d5'; g.beginPath(); g.arc(cx, cy, R + 13, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,45,30,.4)'; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, R + 8, 0, 7); g.stroke();
  g.fillStyle = '#16120f'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, R - 5, 0, 7); g.clip(); chGlass(g, cx - R, cy - R, 2 * R, 2 * R); g.restore();
  g.strokeStyle = '#e4ddcc'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
  g.beginPath(); g.arc(cx, cy, R * .5, 0, 7); g.stroke(); g.fillStyle = '#e4ddcc'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
  g.fillStyle = 'rgba(70,58,44,.16)'; g.fillRect(cx - R - 10, cy + R + 16, 2 * R + 20, 24);
});


// ---- stone (exposed tufa) upper floors, arched / pedimented windows, rusticated ground floor
function stoneUp(g, r, sh, kind) {
  ashlar(g, r, 0, 0, T, T, '#e6e2d6', 32, 64, .22);
  band(g, T - 8, 5, '#efe6cf');
  if (kind === 'arch') {
    g.fillStyle = '#f2ead4'; g.beginPath(); g.moveTo(74, 214); g.lineTo(74, 80); g.arc(128, 80, 54, Math.PI, 0); g.lineTo(182, 214); g.fill();
    g.fillStyle = '#242a31'; g.beginPath(); g.moveTo(84, 214); g.lineTo(84, 82); g.arc(128, 82, 44, Math.PI, 0); g.lineTo(172, 214); g.fill();
    archedLight(g,82,44,214);
    g.fillStyle = '#d9d0bc'; g.fillRect(122, 26, 12, 12); g.fillStyle = '#c9bfa8'; g.fillRect(68, 214, 120, 7);
    if (sh) { leaf(g, 48, 90, 24, 124, SH[sh]); leaf(g, 184, 90, 24, 124, SH[sh]); }
  } else win(g, 88, 44, 80, 150, { sh, st: 'half', fr: 9, frc: '#efe6cf' });
  streak(g, 100, 214, 36, 9); streak(g, 60, 0, 50, 14, .16);
}
layer('st_up_g', (g, r) => stoneUp(g, r, 'g', 'rect'));
layer('st_up_b', (g, r) => stoneUp(g, r, 'b', 'rect'));
layer('st_arch_up', (g, r) => stoneUp(g, r, null, 'arch'));
function archUp(g, r, sh) {
  plaster(g, r, '#e5dfd0'); band(g, T - 9, 6, '#f2ecdd');
  g.fillStyle = '#f6f1e4'; g.beginPath(); g.moveTo(80, 220); g.lineTo(80, 84); g.arc(128, 84, 48, Math.PI, 0); g.lineTo(176, 220); g.fill();
  g.fillStyle = '#2a3038'; g.beginPath(); g.moveTo(90, 220); g.lineTo(90, 86); g.arc(128, 86, 38, Math.PI, 0); g.lineTo(166, 220); g.fill();
  archedLight(g,86,38,220);
  g.fillStyle = '#e6e0d2'; g.fillRect(126, 48, 4, 172); g.fillRect(90, 130, 76, 3);
  leaf(g, 54, 84, 24, 136, SH[sh]); leaf(g, 178, 84, 24, 136, SH[sh]);
  streak(g, 100, 226, 28, 8); streak(g, 44, 0, 50, 12, .15);
}
layer('arch_up_g', (g, r) => archUp(g, r, 'g'));
layer('arch_up_b', (g, r) => archUp(g, r, 'b'));
layer('ped_up', (g, r) => {
  plaster(g, r, '#e5dfd0'); band(g, T - 9, 6, '#f2ecdd');
  ped(g, 82, 60, 92, r() < .5 ? 'tri' : 'seg');
  win(g, 82, 64, 92, 150, { sh: 'b', st: 'open', fr: 8, sill: true });
  streak(g, 90, 8, 34, 9);
});
layer('g_rust_win', (g, r) => {
  ashlar(g, r, 0, 0, T, T, '#e0dcd0', 36, 72, .3);
  win(g, 90, 92, 76, 84, { fr: 9, frc: '#d8cdb0', sill: false });
  g.strokeStyle = '#1e1e22'; g.lineWidth = 3.5; for (let x = 98; x < 166; x += 13) { g.beginPath(); g.moveTo(x, 92); g.lineTo(x, 176); g.stroke(); }
  dado(g, 50, .4);
});

// ---- district layers: Liberty villas, 1960s-70s "sacco di Palermo" blocks, ZEN insulae, fishermen's houses, sheds and silos, ruins, beach clubs.
// Colours here stay light and neutral where the zone palette should tint them (see the atlas shader); shutters, awnings and ironwork are painted at full colour.
Object.assign(SH, { l: ['#4f7a9e', '#3a5c7a'], w: ['#ebe7dc', '#cfc9ba'], d: ['#6a4a30', '#4a3220'], p: ['#6f8f62', '#566f4c'], s: ['#9a8466', '#7c6a50'] });
function tapp(g, x, y, w, h, col) { // roller blind (tapparella): slats, dark gaps, bottom bar
  g.fillStyle = col; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,.26)'; for (let yy = y + 4; yy < y + h - 4; yy += 6) g.fillRect(x, yy, w, 2);
  g.fillStyle = 'rgba(255,255,255,.1)'; for (let yy = y + 6; yy < y + h - 4; yy += 6) g.fillRect(x, yy, w, 1);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y + h - 5, w, 5); g.fillRect(x, y, 3, h); g.fillRect(x + w - 3, y, 3, h);
}
function awnDrop(g, x, y, w, h, c1, c2 = '#f2eee4') { // vertical drop awning (tenda a caduta), striped, scalloped hem
  const n = 8, sw = w / n;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(x + i * sw, y, sw + .5, h); g.beginPath(); g.arc(x + i * sw + sw / 2, y + h, sw / 2, 0, Math.PI); g.fill(); }
  const { ramp, box } = tools(g);
  for (let i = 0; i < n; i++) ramp(x + sw * i, y, sw, h, '#371d1470', '#ffffd82b', true);
  ramp(x, y, w, h, '#28160b85', '#fff6dc00');
  box(x, y + h - 3, w, 2, '#5b32244d');
  slabEdge(g, x - 3, y - 6, w + 6, 6, '#d6cdaf');
}
function acUnit(g, x, y) {
  g.fillStyle = 'rgba(33,28,20,.39)'; g.fillRect(x + 4, y + 5, 44, 25);
  g.fillStyle = '#d5d2c4'; g.fillRect(x, y, 44, 24);
  g.fillStyle = '#fff9e6'; g.fillRect(x, y, 44, 2);
  g.fillStyle = '#464940'; g.beginPath(); g.arc(x + 13, y + 12, 9.5, 0, 2 * Math.PI); g.fill();
  g.fillStyle = '#acae9e'; for (let i = 5; i <= 19; i += 3) g.fillRect(x + 4, y + i, 18, 1.2);
  g.fillStyle = '#65645c'; g.fillRect(x + 26, y + 2, 1.5, 22); g.fillRect(x + 31, y + 6, 10, 3);
  g.fillRect(x + 5, y + 24, 5, 4); g.fillRect(x + 35, y + 24, 5, 4);
}

// Rail strips repeat across the entire floor. Plants are placed by bay in
// the window painters and balcony clutter, never tiled with the parapet.
// These railing textures have a continuous opaque plinth at least 42 px
// high. In a 1.17 m strip it can also cover the 17 cm slab edge.
export const PLINTH_RAILS = new Set(['rail_s', 'rail_c', 'rail_g', 'rail_x', 'rail_r', 'rail_m']);

function parapet(g, r, top, cap) {
  const { box, ramp } = tools(g);
  g.clearRect(0, 0, T, T);
  // Uditore / Leonardo da Vinci Alta. Pale rendered balcony bands with
  // inset joints, a shadow under the coping and a separate lower fascia.
  // https://pic.trovacasa.it/image/1900577098/m-c.jpg
  box(0, top, T, T - top, '#e5ded1');
  softNoise(g, r, 4, '83,67,45', .17);
  g.clearRect(0, 0, T, top);
  for (const x of [16, 144]) {
    box(x, top + 12, 2, 196 - top, '#59472f38');
    box(x + 2, top + 14, 2, 194 - top, '#fff9e586');
  }
  ramp(0, 199, T, 9, '#eadfca00', '#fff8eeaa');
  box(0, 208, T, 6, '#755b4899');
  ramp(0, 214, T, 42, '#d2c6ad', '#b0a38d');
  slabEdge(g, 0, top, T, 12, '#f6f3ea');
  ramp(0, top + 12, T, 66, '#49332552', '#49332500');
  ramp(0, 217, T, 39, '#52352400', '#52352433');
  for (let i = 0; i < 9; i++)
    ramp(4 + r() * 242, top + 13, 2 + r() * 8, 15 + r() * 91, '#72523722', '#72523700');
  // Two precast panels between uprights. A chipped lower reveal,
  // streaks from the coping and a vertical shadow at each expansion joint.
  for (const x of [16, 144]) {
    ramp(x, top + 13, 16, 193 - top, '#413f4091', '#413f4000', true);
    box(x - 3, top + 13, 3, 193 - top, '#fffbea');
    for (const u of [3, 12, 90])
      ramp(x + u, top + 11, 4, 62 + u / 2, '#66524370', '#66524300');
  }
  box(0, 207, T, 7, '#5e5653');
  box(0, 214, T, 5, '#f8f7e9');
  ramp(0, 218, T, 38, '#cbc9c4', '#77736f');
  ramp(0, cap, T, 9, '#adada2', '#29282a');
  box(0, cap + 8, T, 3, '#373339');
  const step = top > 50 ? T / 10 : T / 2;
  for (let x = 8; x < T; x += step) {
    box(x, cap + 11, 5, top - cap - 11, '#353438');
    box(x, cap + 11, 1, top - cap - 11, '#949183');
    box(x - 2, top - 4, 9, 4, '#514a44');
  }
}
layer('rail_c', (g, r) => parapet(g, r, 92, 10)); // solid parapet with thin iron bars
layer('rail_g', (g, r) => { // 1990s+ balcony: anodised aluminium frame, tinted glass panels, a low solid kerb (Lazio, Strasburgo, Uditore condos)
  g.clearRect(0, 0, T, T);
  g.fillStyle = '#e4e1d8'; g.fillRect(0, 214, T, T - 214); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 214, T, 4);
  g.fillStyle = '#8f9894'; g.fillRect(0, 10, T, 8); g.fillStyle = '#7d8682'; g.fillRect(0, 202, T, 12);
  for (let x = 0; x < T; x += 64) {
    const gr = g.createLinearGradient(x, 18, x + 64, 202); gr.addColorStop(0, '#9fb8b2'); gr.addColorStop(.5, '#7f9a98'); gr.addColorStop(1, '#a9bfba');
    g.fillStyle = gr; g.fillRect(x + 3, 18, 58, 184);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(x + 6, 190); g.lineTo(x + 34, 24); g.lineTo(x + 48, 24); g.lineTo(x + 18, 196); g.fill();
    const { box, oval, ramp } = tools(g);
    ramp(x + 4, 18, 57, 184, '#2a413d5b', '#c5dbd85b');
    box(x, 18, 4, 184, '#7c8782');
    box(x + 1, 18, 1.5, 184, '#e7eadd');
    for (const y of [32, 184]) {
      oval(x + 8, y + 1, 3.5, 4, '#414e48'); oval(x + 8, y, 2, 2, '#eeeadd');
    }
  }
  g.fillStyle = '#8f9894'; g.fillRect(T - 4, 18, 4, 184);
});
layer('rail_l', (g) => { // Liberty ironwork: whiplash curves and lyre scrolls
  g.clearRect(0, 0, T, T); g.fillStyle = '#26262c'; g.strokeStyle = '#26262c';
  g.fillRect(0, 12, T, 9); g.fillRect(0, T - 22, T, 11);
  for (let x = 0; x < T; x += 64) {
    g.lineWidth = 5; g.beginPath(); g.moveTo(x + 2, 21); g.lineTo(x + 2, T - 22); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 32, 40); g.bezierCurveTo(x + 62, 60, x + 8, 120, x + 32, 150); g.bezierCurveTo(x + 50, 175, x + 48, 205, x + 30, 214); g.stroke();
    g.beginPath(); g.moveTo(x + 32, 40); g.bezierCurveTo(x + 2, 60, x + 56, 120, x + 32, 150); g.bezierCurveTo(x + 14, 175, x + 16, 205, x + 34, 214); g.stroke();
    g.beginPath(); g.arc(x + 32, 36, 6, 0, 6.3); g.fill();
    g.lineWidth = 3; g.beginPath(); g.arc(x + 32, 224, 9, 0, 6.3); g.stroke();
  }
  // Pick out the iron's patina without changing the cutout silhouette.
  g.save(); g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#796c52'; g.fillRect(0, 12, T, 2); g.fillRect(0, T - 22, T, 2);
  for (let x = 0; x < T; x += 64) {
    g.fillStyle = '#605c51'; g.fillRect(x, 21, 1.5, 213);
    g.fillStyle = '#967648'; g.fillRect(x + 25, 29, 14, 14); g.fillRect(x + 19, 215, 26, 6);
    g.fillStyle = '#c0a977'; g.fillRect(x + 28, 32, 5, 3);
  }
  g.restore();
});

// ---- Liberty (stile floreale): ornate stucco frames, whiplash lintels, polychrome bands, wooden doors
layer('lib_up_a', (g, r) => coastal.liberty(g, r, 'single'));
layer('lib_up_b', (g, r) => coastal.liberty(g, r, 'pair'));
layer('lib_nob', (g, r) => coastal.liberty(g, r, 'noble'));
layer('g_lib', (g, r) => coastal.liberty(g, r, 'door'));

// ---- post-war blocks, 1950s to 1980s (sacco di Palermo): a concrete frame with render panels, a French window and a deep balcony in the living-room bay, plain windows in the others, tapparelle in every state.
// Variants are gathered in groups (PWD balcony-door bays, PWW plain bays, PWBD and PWBW the same on exposed brick, PWG shop fronts); the shader picks one per bay and floor. Balconies are geometry (buildings.js, pwBalc).
function pwRender(g, r) {   // the render panel of one flat: neutral light render (no warm blotches, the building colour tints it), a lighter slab band at the foot, a shadow under the slab above
  g.fillStyle = '#ebe8e1'; g.fillRect(0, 0, T, T); softNoise(g, r, 5, '110,102,92', .14); softNoise(g, r, 9, '255,255,250', .2); softNoise(g, r, 3, '70,66,60', .14, 2.4);
  // Trade the subpixel grain for visible fittings. Consume the same samples
  // so the local palette, pier weathering and shade selections stay stable.
  for (let i = 0; i < 500; i++) {
    const light = r() >= .5, x = r() * T, y = r() * T, w = 1 + r() * 1.6, h = 1 + r() * 1.6;
    if (i % 3 === 0) {
      g.fillStyle = light ? 'rgba(255,255,255,.16)' : 'rgba(80,74,66,.14)';
      g.fillRect(x, y, w * 1.3, h * 1.3);
    }
  }
  const gr = g.createLinearGradient(0, 0, 0, 56); gr.addColorStop(0, 'rgba(40,34,28,.48)'); gr.addColorStop(1, 'rgba(40,34,28,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 56);
  for (let i = 0; i < 2; i++) streak(g, 20 + r() * 216, 0, 60 + r() * 90, 6 + r() * 12, .1);
  pwFrame(g, r);
}
// [texround2] the concrete frame of a post-war block: a pier on each side of the bay (two of them side by side between flats), a shade darker and greyer than the painted infill, board marks, a shadow line where the infill is set back,
// and a rust stain at the foot of the pier. The slab band is already at the foot of the tile.
function pwFrame(g, r, pw = 17) {
  for (const x of [0, T - pw]) {
    g.fillStyle = 'rgba(122,118,108,.34)'; g.fillRect(x, 0, pw, T);
    g.fillStyle = 'rgba(40,36,30,.07)'; for (let y = 6; y < T; y += 9 + (r() * 4 | 0)) g.fillRect(x, y, pw, 1.4);   // board marks
    g.fillStyle = 'rgba(30,26,20,.3)'; g.fillRect(x === 0 ? pw : x - 2.5, 0, 2.5, T - 24);                           // the infill set back from the pier
    g.fillStyle = 'rgba(255,255,248,.22)'; g.fillRect(x === 0 ? 0 : T - 2, 0, 2, T);
    if (r() < .6) streak(g, x + pw / 2, T - 24 - 50, 56 + r() * 40, 4 + r() * 4, .2);
  }
  balconyBay(g, r, pw);
  // The beam below each slab and the recessed plaster must read at
  // driving distance, once each floor shrinks to only 20–30 pixels.
  const { box, ramp } = tools(g);
  ramp(pw, 0, T - 2*pw, 92, '#161d277e', '#161d2700');
  ramp(0, 228, T, 28, '#fcf9e9', '#aaa9a6');
  box(0, 234, T, 3, '#534c434a');
  box(0, 250, T, 6, '#4d4945');
  for (const x of [5, 17, 229, 242]) {
    ramp(x, 232, 4, 18, '#6145296d', '#61452900');
    ramp(x + 3, 0, 7, 71, '#342c2444', '#342c2400');
  }
}
function sillStain(g, r, x, y, w, k = 1) {   // rain runs off a sill and leaves two or three dirty streaks below it, wider at the ends
  for (let i = 0; i < 3; i++) { const sx = x + (i === 1 ? .5 : i === 0 ? .08 : .92) * w + (r() - .5) * 6; streak(g, sx, y, (36 + r() * 70) * k, 5 + r() * 9, .13 + r() * .1); }
}
function potRow(g, r, x, y, n = 3) {   // flower pots on a ledge
  for (let i = 0; i < n; i++) { const px = x + i * 22 + r() * 6; g.fillStyle = '#a4573a'; g.fillRect(px, y - 11, 14, 11); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(px, y - 3, 14, 3);
    g.fillStyle = ['#4f7a3a', '#5f8a45', '#3f6a30'][(r() * 3) | 0]; g.beginPath(); g.arc(px + 7, y - 15, 8, 0, 6.3); g.arc(px + 2, y - 11, 5, 0, 6.3); g.arc(px + 12, y - 11, 5, 0, 6.3); g.fill(); if (r() < .5) { g.fillStyle = ['#c8302a', '#e8c830', '#e8e4d8'][(r() * 3) | 0]; g.beginPath(); g.arc(px + 4 + r() * 6, y - 18, 2.4, 0, 6.3); g.fill(); } }
}
function dishAt(g, x, y) { g.fillStyle = '#d6d4cc'; g.beginPath(); g.ellipse(x, y, 14, 11, -0.5, 0, 6.3); g.fill(); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + 2, y + 1, 8, 6, -0.5, 0, 6.3); g.fill(); g.fillStyle = '#6a6a66'; g.fillRect(x + 9, y - 9, 2, 14); g.fillRect(x - 1, y + 9, 3, 9); }   // a satellite dish
function grilleAt(g, x, y, w, h) { g.fillStyle = '#26262a'; for (let xx = x + 3; xx < x + w; xx += 11) g.fillRect(xx, y, 3, h); g.fillRect(x, y + h * .4, w, 3); g.fillRect(x, y, w, 3); g.fillRect(x, y + h - 3, w, 3); }   // iron window grille
const BRICKS = ['#a65e46', '#9a5440', '#b06a4e', '#8f4f3c', '#b87454', '#a0604a', '#9c7a62'];
function pwBrick(g, r) {   // exposed facing brick (klinker) in running bond, a concrete slab band at the foot
  g.fillStyle = '#b9ae9e'; g.fillRect(0, 0, T, T);
  const rows = 42, rh = T / rows, nb = 13, bw = T / nb;
  for (let j = 0; j < rows; j++) for (let i = 0; i < nb; i++) {
    const x = i * bw + (j % 2) * bw / 2, c = BRICKS[(r() * BRICKS.length) | 0];
    g.fillStyle = c; g.fillRect(x + .8, j * rh + .6, bw - 1.6, rh - 1.2); if (x + bw > T) g.fillRect(x - T + .8, j * rh + .6, bw - 1.6, rh - 1.2);
  }
  softNoise(g, r, 6, '40,20,10', .18); softNoise(g, r, 4, '255,240,220', .1);
  g.fillStyle = '#d9d5ca'; g.fillRect(0, T - 24, T, 24); g.fillStyle = 'rgba(40,34,28,.3)'; g.fillRect(0, T - 24, T, 3);
  const gr = g.createLinearGradient(0, 0, 0, 30); gr.addColorStop(0, 'rgba(30,20,14,.28)'); gr.addColorStop(1, 'rgba(30,20,14,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 30);
}
// Zisa and the tram corridor (photo study zs22 / zw27). The sliders
// often enclose the whole balcony, with a pale opaque apron, narrow
// fanlights and overlapping aluminium tracks. Keep all this in one bay.
function enclosedLoggia(g, service) {
  const { box, ramp } = tools(g);
  const trim = service ? '#acaa9f' : '#e3e6e3';
  box(7, 15, 242, 217, '#363537');
  ramp(12, 20, 232, 183, '#b8d0dd', '#344456');
  // Behind one open pane: a deeply shadowed door, curtain and sill.
  const gap = service ? 71 : 129;
  box(gap, 63, 56, 131, '#182334');
  ramp(gap + 3, 70, 27, 117, '#7d736d', '#443532', true);
  for (let i = 0; i < 4; i++) {
    const x = 12 + i * 58;
    if (Math.abs(x - gap) > 4) {
      const y = 87 + i * 6;
      box(x, y, 58, 109 - i * 6, '#8a939678');
      box(x, y + 1, 58, 5, '#dae9e976');
      for (let j = 0; j < 2; j++) box(x + 6 + j*28, y + 10, 18, 39, '#212d3c76');
      ramp(x, 63, 58, 130, '#deeffc42', '#24323e29', true);
    }
    box(x, 20, 6, 176, trim); box(x + 6, 20, 3, 176, '#303d47');
    box(x + 2, 21, 1, 175, '#f7fffd');
  }
  box(11, 56, 234, 7, trim); box(11, 63, 234, 3, '#20313a');
  box(11, 177, 234, 51, trim);
  ramp(11, 182, 234, 44, '#555e61aa', '#eef1e526');
  for (let x = 16; x < 243; x += 8) box(x, 183, 2, 43, '#53616071');
  ramp(7, 15, 242, 29, '#101316ca', '#1c202300');
}

function pwWin(g, r, x, y, w, h, o = {}) {   // a flat's window or French window: frame set in the wall, glass, then tapparella, louvred shutters, curtain
  const fr = o.fr ?? 5, fc = o.frame || '#e4e0d4';
  // Recessed balcony doors sit deeper than the flat's smaller windows.
  const { box, ramp, frame } = tools(g);
  if (o.door) {
    const extra = o.perc ? 50 : 26;
    const left = Math.max(21, x - extra), width = T - 2 * left;
    ramp(left, y - 28, width, h + 28, '#48372dc0', '#96765470');
    reveal(g, left, y - 28, width, h + 28);
    slabEdge(g, left - 3, y - 34, width + 6, 7, '#dedacf');
  }
  surround(g, x, y, w, h, fr, true);
  g.fillStyle = 'rgba(30,24,18,.34)'; g.fillRect(x - fr + 3, y - fr + 4, w + 2 * fr, h + 2 * fr);
  g.fillStyle = fc; g.fillRect(x - fr, y - fr, w + 2 * fr, h + 2 * fr);
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#34414f'); gr.addColorStop(1, '#10161e'); g.fillStyle = gr; g.fillRect(x, y, w, h);
  glazing(g, x, y, w, h, o.curt);
  if (!o.ground) {
    // Blue-grey sky over a dark lower pane, preserving night lights.
    ramp(x, y, w, h * .79, '#a5c4dbca', '#7390af00');
    box(x, y + h * .50, w, 4, '#bdd8e873');
    ramp(x, y, 11, h, '#172331ac', '#1b252d00', true);
    box(x + w - 4, y, 3, h, '#dff2ff79');
  }
  g.fillStyle = fc; const n = o.leaves || 1; for (let i = 1; i < n; i++) g.fillRect(x + w * i / n - 1.5, y, 3, h);
  if (o.door) {
    box(x, y + h * .22, w, 3, fc);
    frame(x + w / 2 - 9, y + h * .56, 3, 14, '#bcaa85');
    box(x, y + h - 12, w, 12, '#a7a399');
    box(x, y + h - 12, w, 2, '#e9e4d7');
  } else {
    box(x - fr, y - fr - 2, w + 2 * fr, 3, '#c7b893');
  }
  if (o.blind) {
    const drop = h * o.down + 2;
    slabEdge(g, x - fr - 3, y - fr - 17, w + 2 * fr + 6, 17, '#dbd4c6');
    tapp(g, x - 1, y - 2, w + 2, drop, o.blind);
    for (const u of [x - 2, x + w - 2]) frame(u, y - 3, 4, h + 3, '#9f9a8e');
    ramp(x, y, w, drop, '#18151052', '#ffffff00', true);
    if (!o.ground) {
      shutterDetail(g, x, y, w, Math.min(h, drop));
      ramp(x, y, w, Math.min(drop, 24), '#261e1bbc', '#261e1b00');
      box(x, y + drop - 6, w, 4, '#4a4844');
      if (drop < h - 12) ramp(x, y + drop - 2, w, 13, '#101820b8', '#10182000');
    }
    if (drop < h - 3) streak(g, x + w / 2, y + drop - 2, Math.min(h - drop, 24), w, .58);
  }
  if (o.perc) {
    const c = SH[o.perc];
    if (o.pst === 'open') {
      // Wide three-light windows need folding leaves. A full-width leaf
      // would run through the corner pier and be cropped by the atlas.
      const span = Math.min(w / 2, x - fr - 19, T - x - w - fr - 19);
      for (const left of [x - fr - span, x + w + fr]) {
        leaf(g, left, y, span, h, c);
        if (span < w / 2) frame(left + span / 2 - 2, y, 4, h, c[0]);
        for (const v of [y + 8, y + h - 13]) box(left + 2, v, span - 4, 3, '#241d166d');
      }
    } else {
      for (const left of [x, x + w / 2]) {
        leaf(g, left, y, w / 2, h, c);
        ramp(left, y, w / 2, h, '#352d236d', '#fdf8e429', true);
      }
      for (const v of [y + 8, y + h - 14]) {
        for (const u of [x + 3, x + w - 18]) frame(u, v, 15, 4, '#615b50');
      }
      frame(x + w / 2 - 4, y + h * .5, 8, 12, '#9d855b');
    }
  }
  recess(g, x, y, w, h);
  if (o.sill) sillStain(g, r, x - fr, y + h + fr + 8, w + 2 * fr);
  if (o.sill) slabEdge(g, x - fr - 7, y + h + fr, w + 2 * fr + 14, 8, '#f1eadb');
}
function pwLaundry(g, r, y, n = 5) {
  const left = n === 5 ? 40 : 8, span = T - left * 2;
  g.strokeStyle = '#48443e'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(left, y); g.quadraticCurveTo(T / 2, y + 15, T - left, y + 3); g.stroke();
  const cloth = ['#fff9e6', '#b43b31', '#2e5881', '#e0ae49', '#f7f1de', '#3f7762'];
  for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, cx = left + u * span, cy = y + 30 * u - 27 * u * u;
    const colour = cloth[(r() * cloth.length) | 0], w = 16 + r() * 8, h = 23 + r() * 17;
    g.save(); g.translate(cx, cy); g.rotate((i % 3 - 1) * .09);
    g.fillStyle = 'rgba(48,32,23,.26)'; g.fillRect(5 - w / 2, 6, w, h);
    // One rosanero shirt and a striped bath towel among the everyday wash.
    // Reuse the same seeded draws and the same atlas slots in the worker.
    const home = i === 1 && y === 112;
    g.fillStyle = home ? '#e892ab' : colour;
    g.fillRect(-w / 2, 0, w, h);
    if (i % 2) {
      g.fillRect(-w / 2 - 5, 1, w + 10, h * .3);
      g.fillStyle = 'rgba(34,23,17,.48)'; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI); g.fill();
    }
    if (home) {
      g.fillStyle = '#29232c';
      g.fillRect(-w / 2 - 5, h * .3, 5, 2);
      g.fillRect(w / 2, h * .3, 5, 2);
      g.fillRect(-4, 9, 3, 10);
      g.fillRect(2, 9, 3, 10);
    } else if (i === 2) {
      g.fillStyle = '#fff8e580';
      for (let row = 3; row < h - 2; row += 6) g.fillRect(-w / 2, row, w, 2);
    }
    g.fillStyle = 'rgba(30,24,19,.25)'; g.fillRect(-w / 2 + 4, 0, 3, h);
    g.fillStyle = 'rgba(255,249,220,.4)'; g.fillRect(-w / 2, h - 5, w, 2);
    g.fillStyle = '#996839'; g.fillRect(-w / 2 + 1, -3, 2, 6); g.fillRect(w / 2 - 3, -3, 2, 6);
    g.restore();
  }
}
const PWBL = ['#c5c2b7', '#948880', '#506960', '#cbc7bd', '#664e42'];   // tapparella colours: grey, brown, green, putty, dark brown
const pwBl = r => PWBL[(r() * PWBL.length) | 0];
const PWD = [   // bays with the balcony door
  (g, r) => { pwRender(g, r); pwWin(g, r, 62, 58, 132, 176, { door: 1, leaves: 3, blind: pwBl(r), down: .78 }); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, blind: pwBl(r), down: .45 }); condenser(g, 183, 96, 1); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, curt: .5, perc: r() < .5 ? 'w' : 'g', pst: 'open' }); },
  (g, r) => {   // Enclosed veranda with sliding aluminium glazing.
    pwRender(g, r);
    enclosedLoggia(g, false);
    windowBox(g, r, 181, 226, 1.25);
  },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, blind: pwBl(r), down: .2 }); pwLaundry(g, r, 128); },
  // [texround2] more bays with the balcony door, so a column of balconies does not repeat one flat
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, perc: 'w', pst: 'open', curt: .3 }); windowBox(g, r, 53, 231, 1.3); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, blind: '#4d6a4e', down: 1 }); balconyScreen(g, 36, 106, '#45735e', '#568168'); windowBox(g, r, 53, 230, 1.35); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 66, 88, 168, { door: 1, leaves: 2, curt: .35 }); awnDrop(g, 66, 46, 124, 70 + r() * 40, ['#c9803a', '#2f6a8a', '#b8322e', '#d8c070'][(r() * 4) | 0]); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, blind: '#8c8a80', down: .75 }); condenser(g, 27, 136, -1); drip(g, r, 28, 136); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 58, 88, 176, { door: 1, leaves: 2, perc: 'g', pst: 'closed' }); pwLaundry(g, r, 112); },
];
const PWW = [   // plain bays
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 70, 88, 118, { blind: pwBl(r), down: .7, sill: 1 }); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 70, 88, 118, { leaves: 2, perc: 'w', pst: 'closed', sill: 1 }); },
  (g, r) => {   // Stairwell glazing above the return flight.
    pwRender(g, r); pwWin(g, r, 94, 48, 72, 157, { fr: 5, leaves: 2, sill: 1, frame: '#a89b87' });
    for (const y of [87, 126, 165]) slabEdge(g, 94, y, 72, 4, '#c7b392');
    drainpipe(g, 190, 232); condenser(g, 32, 154, -1);
  },
  (g, r) => { pwRender(g, r); pwWin(g, r, 50, 78, 156, 104, { leaves: 3, blind: pwBl(r), down: .25, sill: 1 }); balconyScreen(g, 38, 59, '#386856', '#477e64'); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 86, 88, 112, { curt: .4, sill: 1 }); awnDrop(g, 70, 52, 116, 40 + r() * 50, ['#c9803a', '#4f7a5c', '#b8322e', '#d8c070'][(r() * 4) | 0]); },
  // Potted plants, a glazed service veranda, an iron guard and folding persiane.
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 70, 88, 118, { blind: pwBl(r), down: .35, sill: 1 }); windowBox(g, r, 106, 194); windowBox(g, r, 155, 194); },
  (g, r) => { pwRender(g, r); enclosedLoggia(g, true); },
  (g, r) => {
    pwRender(g, r); pwWin(g, r, 64, 54, 128, 136, { leaves: 2, curt: .4, sill: 1 });
    windowBox(g, r, 149, 195, 1.4); sillRail(g, 56, 152, 144);
  },
  (g, r) => { pwRender(g, r); pwWin(g, r, 50, 78, 156, 104, { leaves: 3, perc: 'w', pst: 'open', sill: 1 }); dishAt(g, 210, 48); },
  (g, r) => { pwRender(g, r); pwWin(g, r, 84, 70, 88, 118, { blind: pwBl(r), down: 1, sill: 1 }); condenser(g, 185, 130, 1); },
];
const brickBay = (door, o) => (g, r) => {
  pwBrick(g, r);
  const y = door ? 58 : 70, h = door ? 176 : 118;
  const width = o.blind ? 124 : 88, x = (T - width) / 2;
  const { ramp, box } = tools(g);
  // A pale cast surround and an oversailing lintel cut the running bond.
  box(x - 12, y - 15, width + 24, h + 24, '#d2bf9f');
  ramp(x - 12, y - 16, 13, h + 22, '#efdfc7', '#867055', true);
  ramp(x + width, y - 16, 12, h + 22, '#7f6a56', '#e7d8b7', true);
  pwWin(g, r, x, y, width, h, { ...o, door, leaves: 2, frame: '#e8e4da' });
  slabEdge(g, x - 19, y - 27, width + 38, 14, '#dfd9c5');
  for (const u of [x - 13, x + width + 5]) streak(g, u, y - 12, 43, 7, .26);
  if (o.blind) drainpipe(g, 23, 232);
  else windowBox(g, r, door ? 53 : 120, door ? 230 : 193, door ? 1.4 : 1.1);
};
const PWBD = [brickBay(1, { blind: '#7f8588', down: .5 }), brickBay(1, { curt: .5, perc: 'g', pst: 'open' })];
const PWBW = [brickBay(0, { blind: '#7a5a3e', down: .6, sill: 1 }), brickBay(0, { perc: 'w', pst: 'closed', sill: 1 })];
const PWG = ['ottica','moda','salone','fiori'].map(store);
layer('rail_s', (g, r) => parapet(g, r, 27, 4)); // high wall capped by a low tube
layer('rail_m', (g, r) => {   // white aluminium posts and three tubes
  g.clearRect(0, 0, T, T);
  const { ramp, box } = tools(g);
  for (const y of [20, 100, 180]) ramp(0, y, T, 8, '#fffdf5', '#797d76');
  for (const x of [0, 128]) box(x, 196, 12, 38, '#7c817c');
  g.fillStyle = '#d8dad6';
  for (let x = 0; x < T; x += 128) g.fillRect(x, 20, 10, T - 20);
  ramp(0, 212, T, 44, '#e4e1d8', '#b7ae9f'); box(0, 212, T, 4, '#59493688');
});
layer('rail_x', (g, r) => {   // painted iron lattice (ringhiera a losanghe) over a low kerb
  g.clearRect(0, 0, T, T); g.fillStyle = '#2c2c30'; g.strokeStyle = '#2c2c30'; g.fillRect(0, 12, T, 9); g.fillRect(0, 196, T, 8); g.lineWidth = 4;
  for (let x = -T; x < T * 2; x += T / 6) { g.beginPath(); g.moveTo(x, 204); g.lineTo(x + 192, 21); g.stroke(); g.beginPath(); g.moveTo(x + 192, 204); g.lineTo(x, 21); g.stroke(); }
  const { ramp } = tools(g);
  ramp(0, 12, T, 6, '#a7967f', '#2c2c30');
  ramp(0, 204, T, 52, '#b6b1a6', '#e4e1d8');
  slabEdge(g, 0, 204, T, 9, '#ebe2d4');
});
layer('g_pilot', (g, r) => { // open ground floor on pilotis: dark garage, two concrete columns, parked scooter
  plaster(g, r, '#e0dccf', { peel: 0 });
  arcade(g, rollShutter, r);
  dado(g, 40, .3);
});
layer('g_lobby', (g, r) => { // marble-clad entrance hall, glass doors, brass plates, canopy
  plaster(g, r, '#e0dccf', { peel: 0 });
  lobby(g, glazing); dado(g, 24, .25);
});

// ---- ZEN / large housing insulae: prefab concrete, ribbon windows, exterior stairwells, graffiti
function concrete(g, r, base = '#cfcdc6') {
  g.fillStyle = base; g.fillRect(0, 0, T, T);
  softNoise(g, r, 6, '255,255,250', .22); softNoise(g, r, 9, '60,56,50', .24); softNoise(g, r, 3, '50,46,40', .2, 2.4);
  for (let i = 0; i < 1400; i++) { g.fillStyle = r() < .5 ? 'rgba(60,56,50,.1)' : 'rgba(255,255,255,.12)'; g.fillRect(r() * T, r() * T, 1.5, 1.5); }
  g.fillStyle = 'rgba(40,36,32,.3)'; g.fillRect(0, 0, 3, T); g.fillRect(0, T - 3, T, 3); // panel joints
}
const estate = estatePainters({ concrete, glazing, tapp, pwLaundry, acUnit, dishAt, leaf,
  SH, reveal, rollShutter, tags: (g, r, x, y, w) => spray(g, x + 21, y + 9, w / 160, '#29272a'), sillStain, dado });
layer('zen_a', estate.ribbon);
layer('zen_b', estate.loggia);
layer('zen_stair', estate.stairs);
layer('zen_g', estate.ground);
const ZENUP = estate.upper;
// ---- fishermen's houses and summer houses: whitewash, painted wood doors, pastel shutters
layer('fis_door', (g, r) => coastal.entry(g, r, 2));
layer('fis_win', (g, r) => coastal.upper(g, r, 0, true));
layer('fis_a', (g, r) => coastal.upper(g, r, 4, true));

// ---- industrial sheds, silos
const workshops = industrialPainters({ concrete, softNoise, streak, dado, rollShutter });
layer('ind_a', workshops.sheet);
layer('ind_b', workshops.single);
layer('ind_roll', workshops.pair);
layer('silo', (g, r) => { // slip-formed concrete silo: pale, horizontal pour joints, vertical weathering
  g.fillStyle = '#dcdad2'; g.fillRect(0, 0, T, T);
  for (let y = 12; y < T; y += 32) { g.fillStyle = 'rgba(40,36,30,.25)'; g.fillRect(0, y, T, 2); }
  softNoise(g, r, 6, '255,255,250', .2); softNoise(g, r, 5, '60,56,50', .24); softNoise(g, r, 3, '50,46,40', .3, 3);
  for (let i = 0; i < 10; i++) streak(g, r() * T, 0, 120 + r() * 120, 3 + r() * 8, .2);
  const { box, oval } = tools(g);
  for (let y = 16; y < T; y += 32) {
    box(0, y - 2, T, 1.5, '#fffde38a');
    for (let x = 16; x < T; x += 64) {
      oval(x, y + 6, 2, 2, '#716c62');
      streak(g, x, y + 7, 6 + r() * 21, 3, .23);
    }
  }
});
layer('roof_metal', (g, r) => seamRoof(g, r, softNoise));

// ---- ruins and bombed gaps (Kalsa, Albergheria): bare tufa and brick, black openings, weeds
layer('ruin_wall', (g, r) => {
  // Low remnants of tufo masonry. Stagger the joints and wear away the
  // mortar at the corners. No phantom windows on a two-metre boundary wall.
  g.fillStyle = '#ab9a80'; g.fillRect(0, 0, T, T);
  const stone = ['#d1c3a8', '#c7baa5', '#e2d7bf', '#cbb9a2', '#dfcfae'];
  let y = 0;
  for (let row = 0; y < T; row++) {
    const h = T - y < 48 ? T - y : 22 + Math.floor(14 * r());
    const offset = row % 2 ? -16 : 0;
    for (let x = offset; x < T + offset;) {
      let w = 22 + Math.floor(35 * r());
      if (x + w + 18 > T + offset) w = T + offset - x;
      const dx = 1 + r() * 5, dy = 1 + r() * 6;
      const tint = stone[Math.floor(r() * stone.length)];
      for (const u of x < 0 ? [x, x + T] : [x]) {
        g.fillStyle = tint;
        g.beginPath(); g.moveTo(u + dx, y + 1); g.lineTo(u + w - 1, y + 1);
        g.lineTo(u + w - 1, y + h - dy); g.lineTo(u + w - 4, y + h - 1);
        g.lineTo(u + 1, y + h - 1); g.lineTo(u + 1, y + dy); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,249,214,.4)'; g.fillRect(u + dx, y + 1, w - dx - 2, 2);
        g.fillStyle = 'rgba(77,56,33,.18)'; g.fillRect(u + 1, y + h - 4, w - 5, 3);
      }
      x += w;
    }
    y += h;
  }
  for (let i = 0; i < 800; i++) {
    g.fillStyle = i % 3 ? 'rgba(78,53,28,.18)' : 'rgba(255,247,208,.38)';
    g.fillRect(r() * T, r() * T, 1 + r() * 2, 1 + r() * 3);
  }
  for (let i = 0; i < 9; i++) streak(g, r() * T, r() * 45, 60 + r() * 135, 13, .18);
  dado(g, 52, .42);
});
layer('rubble', (g, r) => {
  g.fillStyle = '#9a9488'; g.fillRect(0, 0, T, T);
  for (let i = 0; i < 700; i++) { const k = r(); g.fillStyle = k < .4 ? 'rgba(60,54,46,.45)' : k < .75 ? 'rgba(200,190,160,.5)' : 'rgba(150,80,60,.4)'; g.fillRect(r() * T, r() * T, 2 + r() * 8, 2 + r() * 6); }
  // Irregular limestone fragments, tile shards and sparse volunteer plants.
  const colours = ['#ccbaa0', '#ab9277', '#bd7853', '#d1c3a7', '#998b76'];
  for (let i = 0; i < 115; i++) {
    const x = r() * T, y = r() * T, w = 2 + r() * 7, h = 2 + r() * 4, c = colours[Math.floor(r() * colours.length)];
    wrapped(x, y, 12, (u, v) => {
      g.fillStyle = '#4d3c318c'; g.fillRect(u - w, v, 2 * w, h + 2);
      g.fillStyle = c; g.beginPath(); g.moveTo(u - w, v); g.lineTo(u, v - h); g.lineTo(u + w, v - 1);
      g.lineTo(u + w * .7, v + h); g.lineTo(u - w * .9, v + h * .6); g.fill();
      g.fillStyle = '#f4e6c587'; g.fillRect(u - w * .5, v - h * .5, w, 1.2);
    });
  }
  for (let i = 0; i < 19; i++) {
    const x = 14 + r() * (T - 28), y = 14 + r() * (T - 28);
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4;
      g.fillStyle = j % 3 ? '#646836' : '#949048';
      g.beginPath(); g.ellipse(x + 4 * Math.cos(a), y + 4 * Math.sin(a), 4 + r() * 5, 2, a, 0, Math.PI * 2); g.fill();
    }
  }
  softNoise(g, r, 6, '40,36,30', .3);
});

// ---- beach clubs and summer cabins (Mondello lido)
layer('bch_a', (g, r) => beachFront(g, r, false));
layer('bch_b', (g, r) => beachFront(g, r, true));
layer('deck', (g, r) => { // timber deck roofs and terraces
  g.fillStyle = '#a58a66'; g.fillRect(0, 0, T, T);
  const { box, oval, ramp } = tools(g);
  for (let y = 0; y < T; y += 16) {
    const x = 20 + Math.floor(r() * 215);
    ramp(0, y, T, 16, '#c7aa81', '#95764e'); box(0, y, T, 2, '#664e37');
    box(x, y, 2, 16, '#423321');
    for (const sx of [x - 4, x + 6]) oval(sx, y + 8, 1.5, 1.5, '#624a35');
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = r() < .5 ? 'rgba(255,240,210,.12)' : 'rgba(40,28,16,.14)'; g.fillRect(r() * T, r() * T, 8 + r() * 30, 1.5); }
  softNoise(g, r, 6, '255,245,220', .2); softNoise(g, r, 8, '50,34,20', .22);
});

// ---- old town (Kalsa, Albergheria, Capo, Vucciria, Quattro Canti): aged lime render in repainted patches, stone trim, tall windows in every state of repair, wooden doors, dark painted skirts.
// Every tile here starts from the same render (obase), so neighbouring bays and tiles meet without a seam. Variant layers are gathered in groups (GROUPS below): the shader picks one per bay and floor,
// so a facade does not repeat one window. Colour stays near neutral: the plaster is tinted per building by the vertex colour, the shutters and wood keep their own.
Object.assign(SH, { x: ['#467f81', '#284e4a'], r: ['#6e3b30', '#522a22'], v: ['#486539', '#273928'], o: ['#995331', '#542f20'] });
let OBASE = null, OSTONE = null, STONEF = false;   // STONEF: a stone variant of the old-town tiles is being drawn (below, `stonify`): obase gives dressed ashlar and not lime render
function obase(g) {
  if (STONEF) {
    if (!OSTONE) { OSTONE = document.createElement('canvas'); OSTONE.width = OSTONE.height = T; const c = OSTONE.getContext('2d'), r = rng(4243); ashlar(c, r, 0, 0, T, T, '#e6e1d3', 32, 64, .22); softNoise(c, r, 3, '150,112,80', .1); softNoise(c, r, 7, '98,84,66', .12); }
    g.drawImage(OSTONE, 0, 0); return;
  }
  if (!OBASE) {
    OBASE = document.createElement('canvas'); OBASE.width = OBASE.height = T;
    const c = OBASE.getContext('2d'), r = rng(31337);
    c.fillStyle = '#e8e1d0'; c.fillRect(0, 0, T, T);
    softNoise(c, r, 3, '150,112,80', .16);            // broad warm mottling: lime wash repainted here and there
    softNoise(c, r, 5, '255,250,236', .22);
    softNoise(c, r, 8, '98,84,66', .14);              // damp and grime
    softNoise(c, r, 13, '255,252,240', .10);
    softNoise(c, r, 3, '60,52,44', .1, 2.4);          // vertical grime bands
    for (let i = 0; i < 170; i++) {                   // trowel marks: short, faint, mostly horizontal strokes (wrapped so the tile repeats)
      const x = r() * T, y = r() * T, w = 10 + r() * 30, h = 1 + r() * 2.2, k = r() < .5;
      wrapped(x, y, w, (X, Y) => { c.fillStyle = k ? 'rgba(255,255,248,.10)' : 'rgba(80,64,46,.07)'; c.fillRect(X, Y, w, h); });
    }
    for (let i = 0; i < 1100; i++) { c.fillStyle = r() < .5 ? 'rgba(90,70,50,.10)' : 'rgba(255,255,255,.12)'; c.fillRect(r() * T, r() * T, 1 + r() * 1.6, 1 + r() * 1.6); }
  }
  g.drawImage(OBASE, 0, 0);
}
function opatch(g, r, n, pk = [.15, .55], sc = 1) {   // [texround2] stone showing was 42% of the patches, a hard marked blob on most tiles that read as a stamp down a facade: now 15%, a lighter outline, and `sc` makes the odd one big // pk: cumulative shares of the three kinds (stone showing, fresh wash, damp); the blind walls ask for hardly any stone   // ageing inside the tile: the stone showing where the render has gone (with a lip of render and a shadow), a patch of fresh wash, a damp stain; every call draws other shapes
  for (let i = 0; i < n; i++) {
    const k = r(), w = (24 + r() * 44) * sc, h = (18 + r() * 34) * sc, x = 18 + r() * (T - 36 - w), y = 18 + r() * (T - 36 - h);
    const blob = (jag) => { g.beginPath(); const m = 11; for (let q = 0; q < m; q++) { const a = q / m * 6.283, rr = .55 + r() * jag; g[q ? 'lineTo' : 'moveTo'](x + w / 2 + Math.cos(a) * w / 2 * rr, y + h / 2 + Math.sin(a) * h / 2 * rr); } g.closePath(); };
    if (k < pk[0]) {        // missing render: tufa blocks underneath, shadow along the top and left edge, the lip of render thick along the bottom and right
      g.save(); blob(.5); g.clip();
      g.fillStyle = r() < .5 ? '#b3a07c' : '#a8977a'; g.fillRect(x - 4, y - 4, w + 8, h + 8);
      for (let yy = y - 2, row = 0; yy < y + h + 4; yy += 11 + r() * 4, row++) { g.fillStyle = 'rgba(60,46,30,.38)'; g.fillRect(x - 4, yy, w + 8, 1.6); for (let xx = x - (row % 2) * 14; xx < x + w + 4; xx += 28 + r() * 10) g.fillRect(xx, yy, 1.6, 12); g.fillStyle = `rgba(${r() < .5 ? '255,244,214' : '80,60,38'},${.06 + r() * .1})`; g.fillRect(x - 4, yy + 2, w + 8, 9); }
      const sh = g.createLinearGradient(x, y, x + w * .5, y + h * .6); sh.addColorStop(0, 'rgba(30,22,14,.55)'); sh.addColorStop(1, 'rgba(30,22,14,0)'); g.fillStyle = sh; g.fillRect(x - 4, y - 4, w + 8, h + 8);
      g.restore();
      blob(.5); g.lineWidth = 2.2; g.strokeStyle = 'rgba(70,54,38,.3)'; g.stroke(); g.translate(1.6, 1.8); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,250,232,.3)'; g.stroke(); g.setTransform(1, 0, 0, 1, 0, 0);
    } else if (k < pk[1]) { // fresh wash over an older one: paler or warmer, a soft edge
      blob(.35); g.fillStyle = r() < .5 ? 'rgba(255,246,224,.30)' : 'rgba(196,150,108,.16)'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(90,72,52,.18)'; g.stroke();
    } else {              // a damp stain: dark soft cloud, a tide line along its upper edge
      const gr = g.createRadialGradient(x + w / 2, y + h * .6, 2, x + w / 2, y + h * .6, w * .7); gr.addColorStop(0, 'rgba(70,58,44,.20)'); gr.addColorStop(1, 'rgba(70,58,44,0)');
      g.fillStyle = gr; g.fillRect(x - w * .2, y - h * .3, w * 1.4, h * 1.6);
    }
  }
}
function oskirt(g, h = 44, col = '#2f2c2a') {   // the dark painted skirt (zoccolo) of an old-town ground floor
  g.fillStyle = col; g.fillRect(0, T - h, T, h);
  const gr = g.createLinearGradient(0, T - h, 0, T); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gr; g.fillRect(0, T - h, T, h);
  g.fillStyle = 'rgba(214,204,184,.6)'; g.fillRect(0, T - h - 3, T, 3); g.fillStyle = 'rgba(40,32,24,.3)'; g.fillRect(0, T - h, T, 3);
  g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 40; i++) g.fillRect((i * 53) % T, T - h + 6 + (i * 29) % (h - 10), 3 + i % 5, 1.5);   // chipped paint, fixed positions
  g.fillStyle = 'rgba(70,58,44,.22)'; for (let x = 0; x < T; x += 9) g.fillRect(x, T - h - 11 - ((x * 7) % 9), 9, 9);   // rising damp: a ragged tide mark above the skirt
}
function archPath(g, cx, y0, hw, base) { g.beginPath(); g.moveTo(cx - hw, base); g.lineTo(cx - hw, y0); g.arc(cx, y0, hw, Math.PI, 0); g.lineTo(cx + hw, base); g.closePath(); }
function ovouss(g, cx, y0, rin, rout) {   // the voussoirs of an arch ring (radial joints) and a keystone that stands out
  g.strokeStyle = 'rgba(60,46,30,.5)'; g.lineWidth = 1.6;
  const n = 9;
  for (let i = 1; i < n; i++) { const a = Math.PI + i / n * Math.PI, ca = Math.cos(a), sa = Math.sin(a); g.beginPath(); g.moveTo(cx + ca * rin, y0 + sa * rin); g.lineTo(cx + ca * rout, y0 + sa * rout); g.stroke(); }
  g.fillStyle = 'rgba(255,248,226,.3)'; g.beginPath(); g.moveTo(cx - 9, y0 - rin + 2); g.lineTo(cx + 9, y0 - rin + 2); g.lineTo(cx + 12, y0 - rout - 7); g.lineTo(cx - 12, y0 - rout - 7); g.closePath(); g.fill(); g.stroke();
}
function orust(g, r, x0, y0, x1, y1, stone = '#e6dcc4', rowH = 40, bw = 64) {   // rusticated ashlar: big blocks, bevelled channel joints, each a little different, pitted (bw divides the tile, so it repeats)
  g.fillStyle = stone; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  let row = 0;
  for (let y = y0; y < y1; y += rowH, row++) {
    const h = Math.min(rowH, y1 - y);
    for (let x = x0 - (row % 2) * bw / 2; x < x1; x += bw) {
      const xa = Math.max(x0, x), xb = Math.min(x1, x + bw); if (xb <= xa) continue;
      g.fillStyle = r() < .5 ? `rgba(255,248,226,${.05 + r() * .12})` : `rgba(88,64,36,${.04 + r() * .12})`; g.fillRect(xa, y, xb - xa, h);
      g.fillStyle = 'rgba(255,250,235,.26)'; g.fillRect(xa + 3, y + 3, xb - xa - 5, 2);
      g.fillStyle = 'rgba(60,44,26,.36)'; g.fillRect(xa, y + h - 4, xb - xa, 4);
      g.fillStyle = 'rgba(60,44,26,.28)'; g.fillRect(xb - 3, y, 3, h); g.fillStyle = 'rgba(255,250,235,.18)'; g.fillRect(xa, y, 2, h);
      for (let q = 0; q < 7; q++) { g.fillStyle = 'rgba(70,52,34,.22)'; g.fillRect(xa + 6 + r() * Math.max(1, xb - xa - 12), y + 8 + r() * Math.max(1, h - 14), 1.6, 1.6); }
    }
  }
}
function oleaf(g, r, x, y, w, h, c) {   // a wooden door leaf: boards, a darker panel frame, grain
  g.fillStyle = c; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, y, 3, h); g.fillRect(x + w - 3, y, 3, h); g.fillRect(x, y, w, 3);
  const visible = Math.min(h, T - 44 - y);
  for (const [oy, size] of [[.075, .52], [.66, .27]]) {
    const top = y + visible * oy, ph = visible * size;
    g.fillStyle = 'rgba(20,13,6,.37)'; g.fillRect(x + 6, top, w - 12, ph);
    g.fillStyle = 'rgba(243,189,138,.28)'; g.fillRect(x + 6, top + ph - 2, w - 12, 2);
    g.fillStyle = c; g.fillRect(x + 10, top + 4, w - 20, ph - 9);
    g.fillStyle = 'rgba(254,213,180,.17)'; g.fillRect(x + 10, top + 4, w - 20, 2);
  }
  reveal(g, x, y, w, visible);
  for (let i = 0; i < 9; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.1)' : 'rgba(255,220,170,.08)'; g.fillRect(x + 4 + r() * (w - 8), y + r() * h * .9, 1.5, 12 + r() * 40); }
}
const WOOD = ['#5b3a24', '#3b2a20', '#7a5232', '#3d5642', '#4a3326', '#34393a'];   // the last one is a grey-green, not blue: a dark bluish texel is read by the night shader as window glass and would light up a door
function shutterFinish(g,x,y,w,h,side) {
  if (w<9) return;
  const l = g.createLinearGradient(x,0,x+w,0);
  l.addColorStop(0,'#1c100e77'); l.addColorStop(.16,'#efcb871a');
  l.addColorStop(.66,'#211a1205'); l.addColorStop(1,'#09101085');
  g.fillStyle = l; g.fillRect(x,y,w,h);
  // Worn paint at the hinge side and a sun-bleached lower rail.
  g.fillStyle = '#eab8794c'; g.fillRect(x+2,y+h-9,w-4,2);
  for (const f of [.09,.54,.82]) {
    const a = side<0 ? x+1 : x+w-3;
    g.fillStyle = '#dcc19670'; g.fillRect(a,y+h*f,1.7,5);
    g.fillStyle = '#302522ad'; g.fillRect(a,y+h*f+6,1.5,4);
  }
}
function oshut(g, x, y, w, h, c) {   // a closed shutter leaf: frame, slats with a lit top edge and a dark gap, a middle rail, light from the left
  g.fillStyle = c[1]; g.fillRect(x, y, w, h);
  for (let yy = y + 4; yy < y + h - 6; yy += 6.5) {
    g.fillStyle = c[0]; g.fillRect(x + 3, yy, w - 6, 4.6);
    g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(x + 3, yy, w - 6, 1);
    g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(x + 3, yy + 4.6, w - 6, 1.9);
  }
  g.fillStyle = c[1]; g.fillRect(x, y + h * .5 - 2, w, 4); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, y + h * .5 - 2, w, 1);
  g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(x, y, 3, h); g.fillRect(x + w - 3, y, 3, h); g.fillRect(x, y, w, 3); g.fillRect(x, y + h - 3, w, 3);
  g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x + 3, y + 3, 1.5, h - 6);
  shutterFinish(g,x,y,w,h,x<128?-1:1);
  for (const v of [.13,.88]) {
    const a = x<128 ? x : x+w*.48;
    g.fillStyle = '#201e18'; g.fillRect(a,y+h*v,w*.52,3);
    g.fillStyle = '#ac9668'; g.fillRect(a+3,y+h*v,2,2);
  }
}
const SHUTTER_SPAN = .81;   // projected width at the open angle
function oshutOpen(g, x, y, w, h, c, side) {
  const vw = w * SHUTTER_SPAN, near = x + (side < 0 ? vw : 0), far = x + (side < 0 ? 0 : vw), dy = h * .045;
  g.fillStyle = 'rgba(30,22,14,.24)'; g.beginPath(); g.moveTo(near + side * 3, y + 2); g.lineTo(far + side * 7, y + dy + 4); g.lineTo(far + side * 7, y + h - dy + 4); g.lineTo(near + side * 3, y + h + 2); g.closePath(); g.fill();
  g.fillStyle = c[0]; g.beginPath(); g.moveTo(near, y); g.lineTo(far, y + dy); g.lineTo(far, y + h - dy); g.lineTo(near, y + h); g.closePath(); g.fill();
  g.save(); g.clip();
  for (let yy = y + 4; yy < y + h - 4; yy += 6.5) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, yy + 4.6, vw, 1.9); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, yy, vw, 1); }
  const sh = g.createLinearGradient(x, 0, x + vw, 0); sh.addColorStop(side < 0 ? 0 : 1, 'rgba(0,0,0,.35)'); sh.addColorStop(side < 0 ? 1 : 0, 'rgba(255,255,255,.08)'); g.fillStyle = sh; g.fillRect(x, y, vw, h);
  shutterFinish(g,x,y,vw,h,side);
  // Solid rails, a stile along the free edge and the blacksmith's strap hinges.
  g.fillStyle = c[1]; g.fillRect(x, y + h * .49, vw, 7);
  g.fillRect(far - (side > 0 ? 4 : 0), y, 4, h);
  g.fillStyle = 'rgba(255,232,190,.34)'; g.fillRect(x, y + h * .49, vw, 1.5);
  for (const v of [.13, .88]) {
    const span = vw * .53;
    g.fillStyle = '#2c281f'; g.fillRect(near, y + h * v, side * span, 3);
    g.fillStyle = '#c7a577'; g.fillRect(near + side * (span - 3), y + h * v + .5, side * 1.5, 1.5);
  }
  g.restore();
}
function oped(g, x, yb, w, type, col) {   // a window pediment: moulded raking cornice, a dark tympanum, a shadow below
  g.fillStyle = 'rgba(40,30,20,.3)'; g.beginPath();
  if (type === 'tri') { g.moveTo(x - 6, yb + 3); g.lineTo(x + w / 2, yb - 26); g.lineTo(x + w + 12, yb + 3); } else { g.moveTo(x - 6, yb + 3); g.quadraticCurveTo(x + w / 2, yb - 42, x + w + 12, yb + 3); }
  g.closePath(); g.fill();
  g.fillStyle = col; g.strokeStyle = 'rgba(60,45,30,.55)'; g.lineWidth = 1.5; g.beginPath();
  if (type === 'tri') { g.moveTo(x - 10, yb); g.lineTo(x + w / 2, yb - 30); g.lineTo(x + w + 10, yb); } else { g.moveTo(x - 10, yb); g.quadraticCurveTo(x + w / 2, yb - 48, x + w + 10, yb); }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(70,55,40,.4)'; g.beginPath();
  if (type === 'tri') { g.moveTo(x + 2, yb - 5); g.lineTo(x + w / 2, yb - 21); g.lineTo(x + w - 2, yb - 5); } else { g.moveTo(x + 2, yb - 5); g.quadraticCurveTo(x + w / 2, yb - 34, x + w - 2, yb - 5); }
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,252,240,.55)'; g.fillRect(x - 10, yb - 3, w + 20, 1.6);   // the lit top of the cornice below it
  g.fillStyle = 'rgba(60,45,30,.5)'; for (let xx = x - 6; xx < x + w + 8; xx += 6) g.fillRect(xx, yb - 1, 3, 3);   // dentils
}
function owin(g, r, x, y, w, h, o = {}) {   // a tall old-town window: moulded stone surround, a recessed opening with a deep reveal, glazing bars, shutters in some state, a bracketed sill
  const fr = o.fr ?? 9, st = o.st || 'none', stn = o.stone || '#efe8d5';
  surround(g, x, y, w, h, fr);
  g.save(); g.shadowColor = 'rgba(40,30,20,.45)'; g.shadowBlur = 7; g.shadowOffsetX = 4; g.shadowOffsetY = 5; g.fillStyle = stn; g.fillRect(x - fr, y - fr, w + 2 * fr, h + 2 * fr); g.restore();   // the surround stands proud: soft shadow down and to the right
  if (o.ped) oped(g, x - fr + 3, y - fr, w + 2 * fr - 6, o.ped, stn);
  g.fillStyle = stn; g.fillRect(x - fr, y - fr, w + 2 * fr, h + 2 * fr);
  g.fillStyle = 'rgba(255,252,240,.5)'; g.fillRect(x - fr, y - fr, 2.5, h + 2 * fr); g.fillRect(x - fr, y - fr, w + 2 * fr, 2.5);          // lit left and top edge
  g.fillStyle = 'rgba(60,45,30,.3)'; g.fillRect(x + w + fr - 2.5, y - fr, 2.5, h + 2 * fr); g.fillRect(x - fr, y + h + fr - 2.5, w + 2 * fr, 2.5);   // shaded right and bottom
  g.strokeStyle = 'rgba(60,45,30,.28)'; g.lineWidth = 1.2; g.strokeRect(x - fr + 4.5, y - fr + 4.5, w + 2 * fr - 9, h + 2 * fr - 9);               // the moulding
  if (o.hood) { g.fillStyle = stn; g.fillRect(x - fr - 7, y - fr - 10, w + 2 * fr + 14, 10); g.fillStyle = 'rgba(40,30,20,.4)'; g.fillRect(x - fr - 7, y - fr, w + 2 * fr + 14, 4); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - fr - 7, y - fr - 10, w + 2 * fr + 14, 2); g.fillStyle = 'rgba(60,45,30,.45)'; for (let xx = x - fr - 5; xx < x + w + fr + 5; xx += 7) g.fillRect(xx, y - fr - 2, 3.5, 3); }
  g.fillStyle = '#16120f'; g.fillRect(x, y, w, h);                                             // the opening
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#34414f'); gr.addColorStop(1, '#10161e');
  g.fillStyle = gr; g.fillRect(x + 6, y + 7, w - 6, h - 7);                                    // the glass, set back: a deep reveal left and top
  glazing(g, x + 6, y + 7, w - 6, h - 7, o.curt ? .5 : 0);
  g.fillStyle = '#e4ddcc'; g.fillRect(x + w / 2 - 1.5, y + 7, 3, h - 7); if (h > 110) g.fillRect(x + 6, y + h * .3, w - 6, 2.5);
  g.fillStyle = 'rgba(255,255,248,.35)'; g.fillRect(x + w / 2 - 1.5, y + 7, 1, h - 7);
  if (o.blind) tapp(g, x + 3, y + 3, w - 3, h * (.3 + r() * .5), o.blind);
  if (st !== 'none') {
    const c = SH[o.sh || 'g'], lw = w / 2 + .5;
    if (st === 'closed') { oshut(g, x, y, lw, h, c); oshut(g, x + w - lw, y, lw, h, c); }
    else if (st === 'half') { oshut(g, x, y, lw, h, c); oshutOpen(g, x + w + fr, y, lw, h, c, 1); }
    else { oshutOpen(g, x - fr - lw * SHUTTER_SPAN, y, lw, h, c, -1); oshutOpen(g, x + w + fr, y, lw, h, c, 1); }
  }
  recess(g, x, y, w, h);
  if (o.sill) {
    g.fillStyle = '#f2ecdd'; g.fillRect(x - fr - 7, y + h + fr, w + 2 * fr + 14, 7); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - fr - 7, y + h + fr, w + 2 * fr + 14, 1.6);
    g.fillStyle = 'rgba(30,20,10,.4)'; g.fillRect(x - fr - 7, y + h + fr + 7, w + 2 * fr + 14, 4);
    for (const bx of [x - fr - 3, x + w + fr - 7]) { g.fillStyle = stn; g.beginPath(); g.moveTo(bx, y + h + fr + 7); g.lineTo(bx + 10, y + h + fr + 7); g.lineTo(bx + 8, y + h + fr + 22); g.lineTo(bx + 2, y + h + fr + 15); g.closePath(); g.fill(); g.fillStyle = 'rgba(60,45,30,.35)'; g.fillRect(bx + 7, y + h + fr + 7, 3, 12); }   // the two brackets under it
    streak(g, x + w / 2, y + h + fr + 11, 42, w + 2 * fr, .21);
  }
  if (o.pots) potRow(g, r, x + 2, y + h + fr);
  if (o.ac) acUnit(g, x + w + fr + 6, y + h * .5);
}
function lintelShade(g) { const gr = g.createLinearGradient(0, 0, 0, 30); gr.addColorStop(0, 'rgba(40,30,20,.28)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 30); }
function ofloor(g, r, line = true) {   // the render of a floor: aged, a shadow under the string course above, and the string course (a projecting band) along the bottom
  obase(g); opatch(g, r, 1 + (r() < .5 ? 1 : 0)); lintelShade(g);
  for (let i = 0; i < 4; i++) {
    const x = 24 + r() * 208, len = 48 + r() * 98, w = 5 + r() * 10;
    // Feathered wash runs below the ledge, with darker centres.
    streak(g, x, 0, len, 2 * w, .06);
    streak(g, x, 0, len * .83, w, .08);
    streak(g, x - w * .2, 0, len * 1.1, 2, .09);
  }
  if (line) {
    g.fillStyle = 'rgba(40,30,20,.34)'; g.fillRect(0, T - 15, T, 4);
    g.fillStyle = '#ece5d1'; g.fillRect(0, T - 11, T, 7); g.fillStyle = 'rgba(255,255,250,.55)'; g.fillRect(0, T - 11, T, 1.6);
    g.fillStyle = 'rgba(40,30,20,.34)'; g.fillRect(0, T - 4, T, 4);
    const gr = g.createLinearGradient(0, T - 40, 0, T - 14); gr.addColorStop(0, 'rgba(70,58,44,0)'); gr.addColorStop(1, 'rgba(70,58,44,.10)'); g.fillStyle = gr; g.fillRect(0, T - 40, T, 26);
  }
}
function wash(g, r, n) {   // broad soft clouds of a warmer, cooler, darker or paler wash over the render: large, low contrast, nothing with an edge
  for (let i = 0; i < n; i++) {
    const x = r() * T, y = r() * T, rad = 50 + r() * 80, k = r(), col = k < .3 ? '170,120,84' : k < .55 ? '255,248,232' : k < .8 ? '110,100,86' : '150,160,150', a = .05 + r() * .09;
    wrapped(x, y, rad, (X, Y) => { const gr = g.createRadialGradient(X, Y, 1, X, Y, rad); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(X - rad, Y - rad, 2 * rad, 2 * rad); });
  }
}
function crack(g, r) {   // a hairline crack, faint
  g.strokeStyle = 'rgba(60,48,36,.28)'; g.lineWidth = 1; let x = 40 + r() * 170, y = 20 + r() * 40; g.beginPath(); g.moveTo(x, y);
  for (let k = 0; k < 8; k++) { x += (r() - .5) * 14; y += 8 + r() * 14; g.lineTo(x, y); } g.stroke();
}
const F0 = 34, FH = 188;   // a French window: from the top of the cell to the floor
// upper floors (one bay of one floor each)
const OUP = [
  (g, r) => owin(g, r, 90, F0, 76, FH, { st: 'closed', sh: 'g', hood: 1 }),
  (g, r) => owin(g, r, 90, F0, 76, FH, { st: 'open', sh: 'o', curt: 1, ped: 'seg', stone: '#f8dfb1' }),
  (g, r) => owin(g, r, 90, F0, 76, FH, { st: 'half', sh: 'x', hood: 1 }),
  (g, r) => owin(g, r, 90, F0, 76, FH, { blind: '#cfc8b6', ac: r() < .5, hood: 1 }),
  (g, r) => owin(g, r, 92, 62, 72, 138, { st: 'closed', sh: 'o', sill: 1, pots: 1 }),
  (g, r) => { owin(g, r, 92, 62, 72, 138, { sill: 1, curt: 1 }); pwLaundry(g, r, 24, 6); },
  (g, r) => owin(g, r, 90, F0, 76, FH, { st: 'closed', sh: 'r', hood: 1, stone: '#e4ca9f' }),
  (g, r) => { g.fillStyle = '#f1ebdb'; g.fillRect(78, 54, 100, 160); g.fillStyle = 'rgba(40,30,20,.14)'; g.fillRect(88, 64, 80, 140); g.fillStyle = 'rgba(40,30,20,.25)'; g.fillRect(88, 64, 80, 5); g.fillRect(88, 64, 5, 140); },   // a painted-in blind window
].map((f, i) => (g, r) => { ofloor(g, r); f(g, r); streak(g, 100 + (i % 3) * 20, 214, 34, 9, .14); streak(g, 60 + i * 12, 0, 50, 12, .12); });
const ONOB = [
  (g, r) => owin(g, r, 74, 56, 108, 190, { st: 'open', sh: 'v', ped: 'tri', fr: 10 }),
  (g, r) => owin(g, r, 74, 56, 108, 190, { st: 'closed', sh: 'o', ped: 'seg', fr: 10 }),
  (g, r) => owin(g, r, 70, 46, 116, 200, { st: 'half', sh: 'x', hood: 1, fr: 10 }),
  (g, r) => { owin(g, r, 54, 52, 62, 194, { st: 'open', sh: 'g', ped: 'seg', fr: 8 }); owin(g, r, 140, 52, 62, 194, { st: 'closed', sh: 'g', ped: 'seg', fr: 8 }); },
].map(f => (g, r) => { ofloor(g, r); f(g, r); g.fillStyle = '#e2d9c2'; g.fillRect(0, T - 12, T, 6); });
const OTOP = [
  (g, r) => owin(g, r, 98, 74, 60, 88, { st: 'closed', sh: 'g', sill: 1, fr: 7 }),
  (g, r) => { owin(g, r, 54, 84, 40, 60, { st: 'closed', sh: 'o', fr: 6 }); owin(g, r, 162, 84, 40, 60, { fr: 6, curt: 1 }); },
  (g, r) => owin(g, r, 96, 70, 64, 100, { st: 'half', sh: 'x', sill: 1, pots: 1, fr: 7 }),
].map(f => (g, r) => { ofloor(g, r, false); const gr = g.createLinearGradient(0, 0, 0, 46); gr.addColorStop(0, 'rgba(40,30,20,.32)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, 46); f(g, r); });
// ground floors: doors, small shops, low windows
const ODOOR = [
  (g, r) => {   // arched double door in a stone ring
    obase(g); orust(g, r, 0, 0, T, T - 44, '#e9e0c9'); oskirt(g);
    g.fillStyle = '#d9cfb6'; archPath(g, 128, 112, 78, T - 44); g.fill(); ovouss(g, 128, 112, 64, 78);
    g.fillStyle = '#17120e'; archPath(g, 128, 116, 64, T - 44); g.fill(); const c = WOOD[(r() * 3) | 0];
    g.save(); archPath(g, 128, 116, 62, T - 44); g.clip(); oleaf(g, r, 66, 54, 61, T, c); oleaf(g, r, 129, 54, 61, T, c); g.restore();
    g.fillStyle = '#c9a24a'; g.fillRect(116, 150, 5, 20); g.fillRect(135, 150, 5, 20); g.fillStyle = '#b9ae98'; g.fillRect(50, T - 50, 156, 7);
  },
  (g, r) => {   // a plain wooden door under a flat lintel with a pediment, a barred window beside it
    obase(g); opatch(g, r, 1); oskirt(g); g.fillStyle = '#f2ecdd'; g.fillRect(82, 56, 92, T - 100); ped(g, 82, 56, 92, 'seg', '#f2ecdd');
    g.fillStyle = '#17120e'; g.fillRect(92, 66, 72, T - 110); oleaf(g, r, 92, 66, 72, T - 110, WOOD[(r() * WOOD.length) | 0]); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(127, 66, 3, T - 110); g.fillStyle = '#c9a24a'; g.fillRect(118, 140, 5, 16);
    g.fillStyle = '#1b1612'; g.fillRect(190, 96, 44, 70); g.strokeStyle = '#26262c'; g.lineWidth = 3; for (let x = 198; x < 232; x += 10) { g.beginPath(); g.moveTo(x, 96); g.lineTo(x, 166); g.stroke(); } g.beginPath(); g.moveTo(190, 130); g.lineTo(234, 130); g.stroke();
    g.fillStyle = '#e4dcc4'; g.fillRect(184, 166, 56, 7); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(184, 173, 56, 3);
  },
  (g, r) => {   // a carriage door (portone carrabile): tall arch, studded boards, a wicket
    obase(g); orust(g, r, 0, 0, T, T - 44, '#e6dcc2'); oskirt(g);
    g.fillStyle = '#d4c9ae'; archPath(g, 128, 100, 90, T - 44); g.fill(); ovouss(g, 128, 100, 78, 90); g.fillStyle = '#17120e'; archPath(g, 128, 104, 78, T - 44); g.fill();
    g.save(); archPath(g, 128, 104, 76, T - 44); g.clip(); const c = WOOD[(r() * WOOD.length) | 0]; oleaf(g, r, 50, 26, 77, T, c); oleaf(g, r, 129, 26, 77, T, c); g.restore();
    for (let y = 70; y < T - 60; y += 28) for (const x of [66, 100, 150, 184]) { g.fillStyle = '#9a7a44'; g.fillRect(x, y, 4, 4); }
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(126, 28, 4, T - 72); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(142, 140, 36, 70); g.fillStyle = '#b8924a'; g.fillRect(148, 170, 5, 5);
  },
  (g, r) => {   // an open passage to a courtyard (androne)
    obase(g); oskirt(g); g.fillStyle = '#e3d9bf'; archPath(g, 128, 108, 72, T - 44); g.fill();
    const gr = g.createLinearGradient(0, 70, 0, T); gr.addColorStop(0, '#120f0c'); gr.addColorStop(1, '#2c261f'); g.fillStyle = gr; archPath(g, 128, 112, 60, T - 44); g.fill();
    g.fillStyle = 'rgba(205,185,140,.55)'; g.fillRect(104, 138, 48, 74); g.fillStyle = 'rgba(80,66,46,.6)'; g.fillRect(104, 190, 48, 22); g.fillStyle = '#d8cdb0'; g.fillRect(56, T - 50, 144, 7);
  },
  (g, r) => {   // a plain door in a stone frame
    obase(g); opatch(g, r, 1); oskirt(g); g.fillStyle = '#e4dcc6'; g.fillRect(86, 94, 84, T - 138); g.fillStyle = '#17120e'; g.fillRect(94, 102, 68, T - 146); oleaf(g, r, 94, 102, 68, T - 146, WOOD[(r() * 3) | 0]);
    g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(84, 90, 88, 4);
  },
];
const OSHOP = [
  (g, r) => {   // a little bottega shut behind dark wooden folding shutters
    obase(g); oskirt(g); g.fillStyle = '#e8dfc8'; g.fillRect(34, 40, 188, T - 84); g.fillStyle = '#16120e'; g.fillRect(42, 50, 172, T - 100);
    for (let x = 42; x < 214; x += 43) oleaf(g, r, x, 50, 43, T - 100, '#4a3426');
    g.fillStyle = r() < .5 ? '#6a2a24' : '#2f4a38'; g.fillRect(42, 20, 172, 22); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(42, 20, 172, 3);
  },
  (g, r) => {   // a metal roller shutter in a plain frame, worn and rusty, tagged
    obase(g); oskirt(g); g.fillStyle = '#e9e1cd'; g.fillRect(30, 46, 196, T - 90); rollShutter(g, r, 40, 56, 176, T - 100, r() < .5 ? '#7a7b74' : '#6b5f52');
    g.fillStyle = '#4a4a47'; g.fillRect(40, 44, 176, 14); g.fillStyle = 'rgba(150,80,40,.25)'; for (let i = 0; i < 5; i++) g.fillRect(50 + r() * 150, 120 + r() * 70, 5, 30 + r() * 30);
  },
  (g, r) => {   // an open small shop: lit window, goods, a striped awning
    obase(g); oskirt(g); g.fillStyle = '#e8dfc8'; g.fillRect(24, 30, 208, T - 74); glassFront(g, 34, 70, 120, T - 140, '#f0d090', '#7a5a34');
    crateRow(g, r, 37, 152, 153, 24, PRODUCE);
    g.fillStyle = '#2a2420'; g.fillRect(164, 70, 56, T - 140); g.fillStyle = 'rgba(210,225,240,.2)'; g.fillRect(168, 74, 48, T - 148);
    glazing(g, 168, 74, 48, T - 148);
    g.fillStyle = '#29241f'; g.fillRect(168, 98, 48, 3); g.fillRect(168, 163, 48, 3);
    g.fillStyle = '#cdb589'; g.fillRect(172, 123, 3, 24);
    const c = [['#c8281e', '#efe9d8'], ['#2f6a45', '#efe9d8'], ['#d8721c', '#efe9d8'], ['#2a5aa0', '#efe9d8']][(r() * 4) | 0]; stripedAwning(g, 26, 36, 204, 24, c[0], c[1]);
  },
  (g, r) => {   // a low arched shop opening onto a dark room, crates in front
    obase(g); oskirt(g); g.fillStyle = '#ddd2b6'; archPath(g, 128, 112, 84, T - 44); g.fill(); g.fillStyle = '#1b160f'; archPath(g, 128, 116, 72, T - 44); g.fill();
    ovouss(g, 128, 112, 72, 84);
    const lit = g.createRadialGradient(128, 96, 4, 128, 96, 77);
    lit.addColorStop(0, '#e4ab5c'); lit.addColorStop(1, '#2e1a0f');
    g.fillStyle = lit; archPath(g, 128, 116, 70, 212); g.fill();
    g.fillStyle = '#261a14'; g.fillRect(127, 47, 2, 29); g.fillRect(116, 75, 24, 5);
    g.fillStyle = '#fff2a9'; g.fillRect(120, 80, 16, 4);
    for (const y of [118, 145]) {
      g.fillStyle = '#58391e'; g.fillRect(64, y, 128, 7);
      g.fillStyle = '#c5945d'; g.fillRect(64, y, 128, 2);
      for (let x = 66; x < 189; x += 10) {
        g.fillStyle = PRODUCE[Math.floor(r() * PRODUCE.length)];
        g.fillRect(x, y - 12, 8, 12); g.fillStyle = '#f2daa1'; g.fillRect(x, y - 7, 8, 4); g.fillRect(x, y - 14, 8, 2);
      }
    }
    crateRow(g, r, 60, 200, T - 100, 54, PRODUCE);
  },
];
const OLOW = [
  (g, r) => { obase(g); oskirt(g); opatch(g, r, 1); owin(g, r, 88, 70, 80, 98, { st: 'half', sh: 'g', sill: 1, fr: 8 }); g.strokeStyle = '#26262c'; g.lineWidth = 3.5; for (let x = 96; x < 168; x += 14) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x, 168); g.stroke(); } },
  (g, r) => { obase(g); oskirt(g); opatch(g, r, 1); owin(g, r, 50, 78, 56, 84, { st: 'closed', sh: 'o', fr: 7 }); owin(g, r, 150, 78, 56, 84, { st: 'open', sh: 'o', curt: 1, fr: 7 }); },
  (g, r) => {
    obase(g); oskirt(g); opatch(g, r, 2);
    g.fillStyle = '#473d305c'; g.fillRect(46, 0, 10, T - 44); g.fillRect(183, 95, 34, 40);
    g.fillStyle = '#70695e'; g.fillRect(40, 0, 9, T - 44); g.fillRect(180, 90, 34, 40);
    g.fillStyle = '#c6bca8'; g.fillRect(41, 0, 4, T - 44); g.fillRect(181, 91, 31, 37);
    for (const y of [26, 113, 188]) {
      g.fillStyle = '#60574d'; g.fillRect(38, y, 13, 6);
      g.fillStyle = '#d1c8b1'; g.fillRect(38, y, 11, 2);
    }
    g.fillStyle = '#4e504f'; g.fillRect(186, 96, 22, 4); g.fillRect(186, 104, 22, 4); g.fillRect(205, 116, 4, 5);
  },
];
const OWALL = [   // blind side and party walls: worn plaster with soft tonal variation, a few stains and a patch or two; no hard features, so a run of tiles does not show a grid (the group picks another variant per tile)
  (g, r) => { obase(g); wash(g, r, 4); opatch(g, r, 2, [0, .5]); },
  (g, r) => { obase(g); wash(g, r, 5); for (let i = 0; i < 3; i++) streak(g, 30 + r() * 190, r() * 60, 90 + r() * 90, 8 + r() * 14, .12); opatch(g, r, 1, [0, .3]); },
  (g, r) => { obase(g); wash(g, r, 3); opatch(g, r, 1, [.3, .6]); crack(g, r); },
  (g, r) => { obase(g); wash(g, r, 4); opatch(g, r, 1, [0, .4]); g.fillStyle = 'rgba(70,58,44,.10)'; g.fillRect(96, 50, 64, 110); g.fillStyle = 'rgba(40,32,24,.14)'; g.fillRect(96, 50, 64, 3); g.fillRect(96, 50, 3, 110); g.fillStyle = 'rgba(214,202,176,.35)'; g.fillRect(92, 160, 72, 4); },   // a bricked-up opening, hardly there
  (g, r) => { obase(g); wash(g, r, 6); opatch(g, r, 2, [0, .2]); for (let i = 0; i < 2; i++) streak(g, 20 + r() * 210, 0, 120 + r() * 90, 14 + r() * 20, .09); },
  // [oldtown] the blind faces are not all blind: a flank wall that stands above its neighbour has the odd small window, a drainpipe, the ghost of a house that is gone. Three variants of those, so an exposed flank has some relief
  (g, r) => { obase(g); wash(g, r, 3); owin(g, r, 112, 64, 34, 70, { fr: 5, st: r() < .5 ? 'closed' : 'none', sh: r() < .5 ? 'g' : 'o' }); if (r() < .6) grilleAt(g, 112, 64, 34, 70); opatch(g, r, 1, [0, .3]); },   // a stair or bathroom window, small, in a plain frame (some with an iron grille)
  (g, r) => { obase(g); wash(g, r, 4); const x = 50 + r() * 150; g.fillStyle = 'rgba(40,32,24,.28)'; g.fillRect(x + 5, 0, 8, T); g.fillStyle = '#8c887c'; g.fillRect(x, 0, 8, T); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x, 0, 2, T); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 20; y < T; y += 70) g.fillRect(x - 2, y, 12, 4);   // a drainpipe with its brackets, a meter box, a cable
    g.fillStyle = '#d4cdba'; g.fillRect(x + 22, 118, 30, 38); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 22, 156, 30, 3); g.fillStyle = 'rgba(30,26,22,.55)'; g.fillRect(x + 8, 128, 14, 1.6); g.fillRect(x + 52, 135, 60 + r() * 60, 1.6); opatch(g, r, 1, [0, .2]); },
  (g, r) => { obase(g); wash(g, r, 3); const cut = 70 + r() * 80; g.fillStyle = 'rgba(255,248,230,.20)'; g.beginPath(); g.moveTo(-4, T + 4); g.lineTo(-4, cut); g.lineTo(T * (.55 + r() * .3), cut + 50 * (r() - .5)); g.lineTo(T * (.55 + r() * .3), T + 4); g.closePath(); g.fill();   // the ghost of a demolished neighbour: a paler patch with the slope of its roof, the line of its floors
    g.strokeStyle = 'rgba(70,56,40,.22)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, cut); g.lineTo(T * .7, cut + 8); g.stroke(); g.fillStyle = 'rgba(70,56,40,.12)'; for (let y = cut + 70; y < T; y += 92) g.fillRect(0, y, T * .62, 3); },
];
// [texround2] Plain walls (party walls and short edges: L.blank, 4 m tiles; the blind ground floors of the suburbs: blank_g) used to be one tile with one tan patch, so the patch came back every 4 m in a grid.
// Now groups of seven and six variants on the same render (obase, so the tiles meet without a seam): big soft clouds of wash, damp and rain, the odd crack, and one variant in seven with a single large patch of stone.
const BLANKW = [
  (g, r) => { obase(g); wash(g, r, 4); },
  (g, r) => { obase(g); wash(g, r, 5); for (let i = 0; i < 2; i++) streak(g, 30 + r() * 190, r() * 40, 120 + r() * 90, 18 + r() * 24, .08); },
  (g, r) => { obase(g); wash(g, r, 3); opatch(g, r, 1, [0, .5]); },
  (g, r) => { obase(g); wash(g, r, 4); crack(g, r); },
  (g, r) => { obase(g); wash(g, r, 6); const gr = g.createLinearGradient(0, T * .55, 0, T); gr.addColorStop(0, 'rgba(70,58,44,0)'); gr.addColorStop(1, 'rgba(70,58,44,.14)'); g.fillStyle = gr; g.fillRect(0, T * .55, T, T * .45); },
  (g, r) => { obase(g); wash(g, r, 3); opatch(g, r, 1, [0, .25]); for (let i = 0; i < 2; i++) streak(g, 20 + r() * 210, 0, 100 + r() * 100, 14 + r() * 20, .08); },
  (g, r) => { obase(g); wash(g, r, 3); opatch(g, r, 1, [1, 1], 1.7); },
];
const BLANKG = [   // the blind ground floor: the same, with the damp foot of the wall
  (g, r) => { obase(g); wash(g, r, 3); dado(g, 70, .38); },
  (g, r) => { obase(g); wash(g, r, 4); dado(g, 54, .46); streak(g, 40 + r() * 170, 0, 120 + r() * 80, 20 + r() * 20, .08); },
  (g, r) => { obase(g); wash(g, r, 3); dado(g, 80, .34); opatch(g, r, 1, [0, .4]); },
  (g, r) => { obase(g); wash(g, r, 5); dado(g, 60, .42); crack(g, r); },
  (g, r) => { obase(g); wash(g, r, 4); dado(g, 64, .4); g.fillStyle = 'rgba(70,58,44,.10)'; for (let x = 0; x < T; x += 8) g.fillRect(x, T - 92 - ((x * 7) % 11), 8, 11); },   // a ragged tide mark of rising damp
  (g, r) => { obase(g); wash(g, r, 3); dado(g, 58, .4); opatch(g, r, 1, [1, 1], 1.5); },
];
// Corso Finocchiaro Aprile and the side streets. Each shop keeps its trade
// across repaints, including when the worker builds the layers out of order.
function streetShop(trade, fascia, shutter, open = false) {
  return (g,r) => {
    plaster(g,r,'#e2dccd',{peel:0});
    const {box,frame,text,ramp,oval,lamp}=tools(g);
    for(const x of [0,T-14]) box(x,0,14,T,'#f1ebdb');
    frame(22,23,212,42,fascia);
    text(trade,128,45,23,194,'#fff1ce',open?'Georgia':'Arial');
    box(20,66,216,4,'#d9d2c0');
    if (open) {
      // A narrow entry to the left of a lit deli counter, with hanging
      // salami, cheeses, jars on the back wall and price cards on the glass.
      box(26,85,204,155,'#392821');
      ramp(31,91,139,138,'#73442e','#d6a465');
      for(const x of [52,108,148]) lamp(x,107,33);
      for(let i=0;i<6;i++){
        const x=40 + i*10, y=116+(i%3)*5;
        box(x,98,1,y-98,'#392922');
        oval(x,y+11,4,13,i%2?'#a04027':'#70211a');
        box(x-4,y+7,8,4,'#ecce91');
      }
      for(let i=0;i<6;i++){
        const x=103+i*10;
        box(x,138,8,14,i%2?'#514221':'#9b3326');
        box(x,136,8,3,'#e4bc56'); box(x,142,8,6,'#eee4ba');
      }
      frame(33,155,133,53,'#4d4944');
      ramp(36,158,127,44,'#ffe6a5','#795035');
      for(const x of [54,95,136]){
        for(let i=0;i<3;i++){
          box(x-16,187-i*6,32,6,'#ca8125');
          oval(x,187-i*6,16,3,'#ffe098');
        }
        frame(x-9,191,18,8,'#fffaee');
        text('€',x,195,7,8,'#58241d');
      }
      glazing(g,31,96,139,133);
      ramp(178,96,47,133,'#463732','#b78552');
      glazing(g,178,96,47,133);
      box(178,180,47,4,'#463732'); box(183,151,4,22,'#f4db93');
      rollShutter(g,r,26,70,204,30,shutter);
      ramp(26,100,204,16,'#2c150f99','#2c150f00');
    } else rollShutter(g,r,26,70,204,170,shutter);
    box(14,240,228,16,'#c6bda7');
    dado(g,30,.3);
  };
}
const SHOPS = [
  streetShop('FERRAMENTA','#254662','#8f8e86'),
  streetShop('SALUMERIA','#7b2224','#7a7a74',true),
  streetShop('CARTOLERIA','#315140','#74695a'),
  streetShop('MERCERIA','#58304a','#5f7062')
];
export const GMAP = { g_shop_s: 'g_shops', g_garage: 'g_gars', blank_g: 'g_blank' };   // ground-floor layer -> its group
// Stone fronts of the old town (isStone: a third or more of the buildings in the oldest zones) had the plain stoneUp window, one pane in a flat frame, whatever the street: here are the same windows, surrounds, shutters
// and hoods as the rendered fronts, on ashlar (fewer variants, to keep the atlas small), for the storeys, the piano nobile, the top floor and the blind walls.
const stonify = list => list.map(f => (g, r) => { STONEF = true; try { f(g, r); } finally { STONEF = false; } });
const OSTUP = stonify(OUP.slice(0, 5)), OSTNOB = stonify(ONOB.slice(0, 3)), OSTTOP = stonify(OTOP.slice(0, 2));
const OSTWALL = stonify([(g, r) => { obase(g); wash(g, r, 2); }, OWALL[5], OWALL[6], (g, r) => { obase(g); wash(g, r, 3); opatch(g, r, 1, [0, .3]); }]);
const OGROUPS = { zen_up: ZENUP, blank_v: BLANKW, g_blank: BLANKG, old_wall: OWALL, g_shops: SHOPS, old_up: OUP, old_nob: ONOB, old_top: OTOP, og_door: ODOOR, og_shop: OSHOP, og_low: OLOW, g_gars: GARS, pwd: PWD, pww: PWW, pwbd: PWBD, pwbw: PWBW, pwg: PWG, ost_up: OSTUP, ost_nob: OSTNOB, ost_top: OSTTOP, ost_wall: OSTWALL };
// the hand-drawn facades of the best known buildings (src/buildings/hero-facades.js): layers named hr_*, used by the walls whose spec says so (`bl`)
for (const [name, fn] of heroLayers({ T, obase, opatch, ofloor, owin, orust, ovouss, oskirt, archPath, oleaf, oshut, oshutOpen, oped, softNoise, wash, streak, SH })) layer(name, fn);
for (const [name, fn] of uniLayers({ T, glazing })) layer(name, fn);   // the university campus (src/buildings/uni-facades.js)
layer('wxnoise', (g, r) => {   // not a facade: smooth tiling noise for the weathering in the building shader (R broad patches, G vertical streaks); stored so that the linear value after sRGB decoding is the noise itself
  const im = g.createImageData(T, T), a = Array.from({ length: 64 }, () => r()), b = Array.from({ length: 128 }, () => r()), sm = t => t * t * (3 - 2 * t);
  const f = (G, nx, ny, x, y) => { const u = x / T * nx, v = y / T * ny, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j), at = (ii, jj) => G[(jj % ny) * nx + (ii % nx)]; return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv; };
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const k = (y * T + x) * 4; im.data[k] = 255 * Math.pow(f(a, 8, 8, x, y), 1 / 2.2); im.data[k + 1] = 255 * Math.pow(f(b, 32, 4, x, y), 1 / 2.2); im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0);
});
export const GROUPS = [], GROUP_SPAN = [];   // aLayer = 200 + index picks a group; uGrp[index] = (first layer, count) and the shader chooses the variant per bay and floor
for (const [name, list] of Object.entries(OGROUPS)) { list.forEach((fn, i) => layer(name + '_' + i, fn)); LID[name] = 200 + GROUPS.length; GROUP_SPAN.push([LID[name + '_0'], list.length]); GROUPS.push(name); }
LID.blank_g = LID.g_blank;
// runs of consecutive layers that used to be one window type per building become groups too: each bay and floor picks its own (blinds, awnings and shutters differ from flat to flat)
export const UPGRP = {};
for (const [name, first, n] of [['res_up', 'res_a', 5], ['n19_up', 'n19_up_g', 3], ['bar_up', 'bar_up_g', 2], ['lib_up', 'lib_up_a', 2], ['bar_nobs', 'bar_nob_tri', 2]]) {
  LID[name] = 200 + GROUPS.length; GROUP_SPAN.push([LID[first], n]); GROUPS.push(name);
  for (let i = 0; i < n; i++) UPGRP[LAYERS[LID[first] + i].name] = name;
}
// the street clutter's pictures (src/buildings/clutter-kit.js): appended last, as a one-layer group, so no other layer moves and every seed stays the same
layer('kit_0', paintKit); LID.kit = 200 + GROUPS.length; GROUP_SPAN.push([LID.kit_0, 1]); GROUPS.push('kit');
// Ground floors of the outskirts (g_sub, a group: the shader picks one per bay). Street photos of Borgo Nuovo, Brancaccio, Sperone, Noce and Uditore (Mapillary, December 2026) show the same
// front again and again under the flats: a galvanised roller shutter with spray tags, an air conditioner or a meter box on the wall over it, a small faded sign, now and then the aluminium door of the
// stair, a ground-floor flat behind a grate, a shutter half up on a shop. Appended after the kit so that no other layer moves.
function subBase(g, r, band = 34) {   // render in the block's own colour (the vertex colour tints it), a darker painted base band, damp at the foot
  plaster(g, r, '#e3ddd0', { peel: r() < .35 ? 1 : 0 });
  g.fillStyle = 'rgba(96,84,70,.30)'; g.fillRect(0, T - band, T, band); g.fillStyle = 'rgba(40,34,28,.25)'; g.fillRect(0, T - band, T, 2);
  slabEdge(g, 0, 0, T, 12, '#e4d7c1');
  tools(g).ramp(0, 12, T, 54, '#422c2163', '#422c2100');
}
function drip(g, r, x, y) { g.fillStyle = 'rgba(70,58,44,.22)'; g.fillRect(x + 8, y + 26, 4, 50 + r() * 60); g.fillRect(x + 30, y + 26, 3, 20 + r() * 30); }   // the stain under an air conditioner
function subShutter(type, colour) {
  return (g, r) => {
    subBase(g, r, 22);
    shopBay(g, r, type, colour);
    if (type === 'gate') {
      stripedAwning(g, 17, 27, 222, 25, '#d9a43a', '#fff5cb');
      tools(g).ramp(17, 55, 222, 34, '#271b147d', '#271b1400');
    } else if (type === 'tags' || type === 'lease' || type === 'meter') {
      const x = 30 + r() * 150;
      acUnit(g, x, 30); drip(g, r, x, 30);
    }
  };
}
const SUBG = [
  subShutter('tags', '#9a9c98'),
  subShutter('workshop', '#8a8c88'),
  subShutter('meter', '#a4a6a0'),
  subShutter('lease', '#55705c'),
  subShutter('gate', '#7b6a58'),
  subShutter('market', '#8e908a'),
  (g, r) => {   // Recessed bronze-framed entrance with post boxes inside and a brass intercom.
    subBase(g, r);
    const { frame, ramp, box, line, oval } = tools(g);
    frame(55, 56, 146, 200, '#d9d4c8');
    frame(68, 66, 120, 183, '#413220');
    ramp(75, 76, 106, 160, '#181411', '#987459');
    for (let y = 188; y < 230; y += 10) box(74, y, 108, 3, '#d3b389');
    for (const x of [75, 180]) line(x, 228, 128, 162, '#553621', 2);
    box(99, 88, 58, 4, '#ffebbf');
    for (const x of [85, 110]) for (let y = 118; y < 165; y += 12) {
      frame(x, y, 22, 11, '#b89a72');
      box(x + 3, y + 4, 15, 2, '#302717');
    }
    glazing(g, 75, 76, 106, 160);
    ramp(75, 76, 106, 42, '#1b150d99', '#1b150d00');
    for (const x of [73, 125, 175]) frame(x, 76, 7, 159, '#695035');
    for (const y of [102, 164, 224]) frame(73, y, 109, 6, '#675238');
    for (const x of [117, 135]) frame(x, 155, 5, 33, '#bf9b56');
    slabEdge(g, 47, 46, 162, 13, '#f2ead9');
    ramp(49, 59, 158, 21, '#342c2085', '#342c2000');
    frame(207, 120, 24, 49, '#cbb379');
    for (let i = 0; i < 7; i++) {
      box(211, 124 + i * 6, 11, 4, '#eae1bf');
      oval(225, 126 + i * 6, 1.7, 1.7, '#514433');
    }
    frame(207, 91, 24, 19, '#f0ece0');
    // Reversed like the facade UV. Avoid a font dependency on this layer.
    box(222, 96, 3, 11, '#24435f'); box(225, 97, 2, 2, '#24435f');
    for (const y of [99, 104]) {
      oval(216, y, 4, 3.7, '#24435f');
      oval(216, y, 1.6, 1.6, '#f0ece0');
    }
    for (const y of [235, 246]) frame(56, y, 145, 10, '#b9b4a6');
    acUnit(g, 8, 28);
  },
  (g, r) => {   // a flat on the ground floor: the blind half down behind an iron grate, an air conditioner, the gas pipe
    subBase(g, r, 44);
    pwWin(g, r, 70, 92, 104, 104, { ground: true, blind: '#786452', down: .47, sill: 1 });
    g.strokeStyle = '#1e1e22'; g.lineWidth = 3; for (let x = 76; x <= 170; x += 13) { g.beginPath(); g.moveTo(x, 90); g.lineTo(x, 198); g.stroke(); }
    for (const y of [112, 150, 186]) { g.beginPath(); g.moveTo(68, y); g.lineTo(176, y); g.stroke(); }
    acUnit(g, 186, 60); drip(g, r, 186, 60);
    g.fillStyle = '#d8b83a'; g.fillRect(34, 0, 4, T - 40); g.fillStyle = '#9a9a94'; g.fillRect(28, T - 70, 16, 22);   // yellow gas pipe and its meter
    const { box, ramp, frame, oval } = tools(g);
    ramp(71, 92, 104, 24, '#171310b3', '#17131000');
    frame(65, 196, 116, 7, '#d3cab7');
    ramp(65, 203, 116, 12, '#271d137b', '#271d1300');
    for (const y of [48, 118, 174]) frame(31, y, 10, 5, '#938879');
    frame(21, 185, 31, 27, '#a9a695');
    box(26, 189, 20, 7, '#443d31');
    for (const x of [29, 34, 39, 44]) box(x, 191, 2, 3, '#eee9dd');
    oval(36, 203, 4, 4, '#706c66');
    spray(g, 117, 214, .5, '#342719');
  },
];
SUBG.forEach((fn, i) => layer('g_sub_' + i, fn)); LID.g_sub = 200 + GROUPS.length; GROUP_SPAN.push([LID.g_sub_0, SUBG.length]); GROUPS.push('g_sub');
// the retail fronts and two shed walls of the west (src/buildings/out-ovest-layers.js), each a group of one so that a wall can name it
for (const [name, fn] of retailLayers({ T, glazing, reveal })) { layer(name, fn); const li = LAYERS.length - 1; LID[name] = 200 + GROUPS.length; GROUP_SPAN.push([li, 1]); GROUPS.push(name); }

// The balcony rail of the public housing estates of Sperone and Brancaccio (Mapillary, Via Sperone side streets and Via Hazon, December 2026): dark red-brown painted iron, a top rail, a middle bar
// and close verticals over a low rendered kerb. Appended last so that no other layer moves; a group of one because layer numbers from 200 up are read as groups.
layer('rail_r_0', (g, r) => {
  g.clearRect(0, 0, T, T);
  g.fillStyle = '#e6e0d2'; g.fillRect(0, 176, T, T - 176); g.fillStyle = '#f1ece0'; g.fillRect(0, 168, T, 10); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 178, T, 5);
  g.fillStyle = 'rgba(70,60,50,.1)'; for (let i = 0; i < 4; i++) g.fillRect(r() * T, 186 + r() * 50, 30 + r() * 60, 20);
  g.fillStyle = '#98432f'; g.fillRect(0, 8, T, 14); g.fillRect(0, 90, T, 9); g.fillRect(0, 160, T, 9);
  for (let x = 4; x < T; x += 21) g.fillRect(x, 22, 9, 140);
  for (const y of [8, 90, 160]) {
    g.fillStyle = '#f0b18a'; g.fillRect(0, y, T, 2);
    g.fillStyle = '#542723'; g.fillRect(0, y + 7, T, 2);
  }
  for (let x = 4; x < T; x += 21) {
    g.fillStyle = '#652b21'; g.fillRect(x, 22, 3, 138);
    g.fillStyle = '#d6a27a'; g.fillRect(x + 4, 93, 3, 3);
  }
});
LID.rail_r = 200 + GROUPS.length; GROUP_SPAN.push([LID.rail_r_0, 1]); GROUPS.push('rail_r');   // a layer of 200 and over is a group (the shader's uGrp, 32 at most): the rail is one of one


// one layer drawn on g (a T x T canvas): cleared first, seeded by its place in the atlas
export function paintLayer(g, i) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, T, T);
  LAYERS[i].fn(g, rng(9100 + i * 131));
  const r = rng(21700 + i * 131);
  if (i >= LID.g_blank_0 && i < LID.g_blank_0 + BLANKG.length) groundRender(g, r, i - LID.g_blank_0);
  if (i >= LID.blank_v_0 && i < LID.blank_v_0 + BLANKW.length) flankRender(g, r, i - LID.blank_v_0, false);
  if (i >= LID.old_wall_0 && i < LID.old_wall_0 + OWALL.length) flankRender(g, r, i - LID.old_wall_0, true);
  groundDetails(g, r, LAYERS[i].name);
}
// the painters' own canvases (the old-town render and the stone one): made again by the next layer that needs them
export function releaseLayerCanvases() { for (const c of [OBASE, OSTONE]) if (c) c.width = c.height = 0; OBASE = OSTONE = null; }

// The plot boundary of the public housing estates (Mapillary, Via Hazon and the Sperone side streets, December 2026): a low rendered plinth, a clipped dark green hedge and dark iron bars over it, 3.2 m wide and 1.6 m tall.
layer('fence_h_0', hedge);
LID.fence_h = 200 + GROUPS.length; GROUP_SPAN.push([LID.fence_h_0, 1]); GROUPS.push('fence_h');

// Street fittings. Register through the existing group lookup since indices
// >= 200 in the vertex stream refer to groups, even for a single tile.
function fitting(name, paint) {
  layer(name + '_0', paint);
  LID[name] = 200 + GROUPS.length;
  GROUP_SPAN.push([LAYERS.length - 1, 1]);
  GROUPS.push(name);
}

fitting('canvas_stripe', g => {
  for (let i = 0; i < 8; i++) {
    const x = 32*i;
    const fold = g.createLinearGradient(x,0,x+32,0);
    fold.addColorStop(0,'#aba29a'); fold.addColorStop(.18,'#eee7dc');
    fold.addColorStop(.44,'#fffdf5'); fold.addColorStop(1,'#d7cdc1');
    g.fillStyle = fold; g.fillRect(x,0,32,T);
    g.fillStyle = 'rgba(48,25,10,.25)'; g.fillRect(x,0,1,T);
  }
  const shade = g.createLinearGradient(0,0,0,T);
  shade.addColorStop(0,'rgba(32,22,17,.45)'); shade.addColorStop(.5,'rgba(30,20,12,0)');
  shade.addColorStop(1,'rgba(36,16,5,.13)'); g.fillStyle = shade; g.fillRect(0,0,T,T);
});

const enamel = [
  ['bar','#922e24','BAR','CAFFÈ'],
  ['pane','#975125','PANE','FORNO'],
  ['tabacchi','#193851','T','TABACCHI'],
  ['farm','#156449','+','FARMACIA'],
  ['market','#27523d','FRUTTA','E VERDURA'],
];
for (const [key,base,word,small] of enamel) fitting('blade_'+key, g => {
  g.fillStyle = '#271e19'; g.fillRect(0,0,T,T);
  g.fillStyle = base; g.fillRect(7,7,242,242);
  g.strokeStyle = '#ffdb92'; g.lineWidth = 4; g.strokeRect(15,15,226,226);
  lettering(g,word,128,105,word.length === 1 ? 164 : 89,'#fff1cd',198);
  lettering(g,small,128,194,35,'#ffdb92',190);
  g.fillStyle = '#ffdc99'; g.fillRect(58,164,140,3);
  const sheen = g.createLinearGradient(0,0,96,232);
  sheen.addColorStop(0,'rgba(255,252,225,.27)'); sheen.addColorStop(.56,'rgba(255,252,225,0)');
  sheen.addColorStop(1,'rgba(14,10,6,.2)'); g.fillStyle = sheen; g.fillRect(0,0,T,T);
});

// Backlit display cases inside the reveal. The shutters and entrances of
// named venues stay in their own layers. The four variants have a common sill.
for (let i = 0; i < 4; i++) fitting('vetrina_'+i, (g,r) => {
  const rect = (x,y,w,h,c) => { g.fillStyle = c; g.fillRect(x,y,w,h); };
  const dark = '#28221e', metal = '#bf985e';
  const goods = [['#ad3f1e','#ffc756','#658836'],['#ce7132','#f6c778','#e3a345'],
    ['#42664e','#76442e','#f6cf87'],['#af4641','#e2ae45','#478b85']][i];
  rect(0,0,T,T,dark);
  const wall = g.createLinearGradient(0,0,0,T);
  wall.addColorStop(0,'#261a17'); wall.addColorStop(.37,'#b26d37'); wall.addColorStop(1,'#4b2919');
  rect(6,5,244,232,wall);
  for (const x of [44,128,211]) {
    const glow = g.createRadialGradient(x,41,4,x,57,70);
    glow.addColorStop(0,'#ffedb7'); glow.addColorStop(1,'rgba(255,170,58,0)');
    rect(x-68,0,136,135,glow); rect(x-13,19,26,7,'#fff5cf');
  }
  for (let j=0;j<3;j++) {
    const y=105+j*53;
    rect(6,y,244,10,'#402619'); rect(6,y,244,3,metal);
    for (let x=10; x<238; x+=18) {
      const h=11+r()*15, c=goods[Math.floor(r()*3)];
      if (i===2) {
        rect(x+4,y-h-10,5,14,c); rect(x,y-h,13,h,c); rect(x,y-h+6,13,7,'#f2d8a7');
      } else {
        g.fillStyle=c; g.beginPath(); g.ellipse(x+9,y-h*.45,8,h*.49,i*.43,0,Math.PI*2); g.fill();
      }
      rect(x+4,y-h+3,3,5,'rgba(255,240,191,.64)');
    }
  }
  for (const x of [78,165]) { rect(x,0,9,239,dark); rect(x,0,2,239,metal); }
  g.fillStyle='rgba(189,220,233,.16)'; g.beginPath(); g.moveTo(0,145);
  g.lineTo(150,0); g.lineTo(224,0); g.lineTo(0,222); g.fill();
  rect(0,225,256,7,metal);
});

// A fishing village changes from iron balcony to shuttered room within
// the same house. Keep ground-level windows and specified walls explicit.
LID.fis_up = 200 + GROUPS.length;
GROUP_SPAN.push([LID.fis_win, 2]);
GROUPS.push('fis_up');
UPGRP.fis_win = UPGRP.fis_a = 'fis_up';

// Reuse the closed, open and half-open shutters on long garden walls.
// The remaining res_up layers include an AC unit and a projecting balcony.
LID.villa_windows = 200 + GROUPS.length;
GROUP_SPAN.push([LID.res_a, 3]);
GROUPS.push('villa_windows');

fitting('sperone', paintSperone);

fitting('procida_shop', (g,r) => romaBay(g,r,true));
fitting('procida_upper', (g,r) => romaBay(g,r,false));
