// City landmark: the Cattedrale di Palermo with its bell tower across Via Matteo Bonello. Registered in src/landmarks/landmarks-city.js. It replaces the OSM footprint w49750033.
// Frame F: origin on the nave's axis level with the middle of the building, local x (a below) towards the apses, local z (b) towards the piazza, y up from the lowest ground of the footprint.
// The plan is the OSM footprint read together with the aerial (Esri World Imagery, looked at): nave, transept and choir under one tiled roof height, chapels with seven cupolas along each side, the low range
// along the piazza, the gallery and the two tall blocks by the eastern towers, the three apses, the parvis on Via Bonello and the two OSM bridge ways that are the arches to the bell tower.
// Reference photos (Wikimedia Commons, looked at, nothing copied or stored): "0482, 0484 to 0490, 0498, 0501, 0511 - Palermo, Cattedrale - Foto Giovanni Dall'Orto", "+ 1184 wurde mit dem Bau der Kathedrale
// in Palermo begonnen" (the arches from Corso Vittorio Emanuele), "Cattedrale Palermo 14 07 2019 03" and "Cattedrale PA esterni 06, 14" (Via dell'Incoronazione), "Cathedral (Palermo) 20 06 2026 42" (the bell
// tower from the roof), "Cattedrale palermo 2, 3" (the west front), "Bell tower Cathedral of Palermo", "Cattedrale di Palermo Ap 2024"; Mapillary 403846789089262, 300607022930286 (the roofs).
// Not verified: heights are read off the photos against the plan; the carving of the porch gable and of the inlays is suggested, not copied; the parvis statues are generic saints.
import * as THREE from 'three';
import { PI, bx, box, cyl, lathe, sphere, part, panel, extrude, prism, begin, endSteps, pauseModel, defMat, mul, tr, rotY, frame, groundRange, initShared, noiseDots, paintAshlar, streaks, statue, balus } from './lmc-kit.js';
import { streamed } from './parts.js';

const TWO = 2 * PI;
// The nave runs 5 degrees off the long sides of the footprint's bounding box.
const O = [-459.68, 148.7], AX = [0.8478, -0.5304], BX = [0.5304, 0.8478];
const world = (a, b) => [O[0] + a * AX[0] + b * BX[0], O[1] + a * AX[1] + b * BX[1]];
const ST = '#d0bda6', PALE = '#e6d8c4', SHADE = '#a99480', LEADC = '#ffffff', ROOF = '#ffffff', FLAT = '#aaa08a', LAVA = '#453b34';

// ---------- painters: X, Y in metres on the wall ----------
function kit(g, w, h, W, H) {
  const sx = w / W, sy = h / H, X = x => x * sx, Y = y => h - y * sy;
  const rect = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const trace = (x, y0, y1, ww) => { const r = ww / 2, s = Math.max(y0, y1 - ww * 0.95); g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(s)); g.quadraticCurveTo(X(x - r), Y(s + (y1 - s) * 0.72), X(x), Y(y1)); g.quadraticCurveTo(X(x + r), Y(s + (y1 - s) * 0.72), X(x + r), Y(s)); g.lineTo(X(x + r), Y(y0)); };
  const pointed = (x, y0, y1, ww, c) => { trace(x, y0, y1, ww); g.fillStyle = c; g.fill(); };
  // a moulded blind arch: lit edge, shaded reveal, field
  const blind = (x, y0, y1, ww, t, field) => { pointed(x, y0, y1 + t, ww + 2 * t, '#ead2a4'); pointed(x + 0.03, y0, y1 + t * 0.35, ww + t * 0.7, 'rgba(70,46,24,0.55)'); pointed(x, y0, y1, ww, field); };
  const dash = (n, f, c, lw) => { g.save(); g.strokeStyle = c; g.lineWidth = lw * sx; g.setLineDash([n * sx, f * sx]); g.stroke(); g.restore(); };
  const rose = (x, y, r) => { g.fillStyle = '#e3cb9e'; g.beginPath(); g.ellipse(X(x), Y(y), r * sx, r * sy, 0, 0, 7); g.fill(); g.fillStyle = LAVA; g.beginPath(); g.ellipse(X(x), Y(y), r * .84 * sx, r * .84 * sy, 0, 0, 7); g.fill();
    g.fillStyle = '#dcc293'; g.beginPath(); g.ellipse(X(x), Y(y), r * .7 * sx, r * .7 * sy, 0, 0, 7); g.fill(); g.fillStyle = LAVA;
    for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(X(x + Math.cos(k * PI / 4) * r * .43), Y(y + Math.sin(k * PI / 4) * r * .43), r * .17 * sx, r * .17 * sy, 0, 0, 7); g.fill(); } g.beginPath(); g.ellipse(X(x), Y(y), r * .13 * sx, r * .13 * sy, 0, 0, 7); g.fill(); };
  const cornice = (y, hh, p) => { rect(0, y, W, y + hh, '#dfc596'); rect(0, y, W, y + hh * .18, 'rgba(64,42,22,0.6)'); for (let x = p / 2; x < W; x += p) { pointed(x, y + hh * .12, y + hh * .62, p * .62, '#6b5236'); rect(x - p * .5, y + hh * .08, x - p * .3, y + hh * .5, '#ead2a4'); } rect(0, y + hh * .72, W, y + hh, '#efdab0'); rect(0, y + hh * .68, W, y + hh * .74, 'rgba(70,46,24,0.45)'); };
  return { rect, trace, pointed, blind, dash, rose, cornice, X, Y, sx, sy };
}
const stains = (g, w, h, seed, n = 5) => { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, q = (0.15 + r() * .25) * w, c = i % 3 ? '92,62,34' : '255,240,205', gr = g.createRadialGradient(x, y, 1, x, y, q); gr.addColorStop(0, `rgba(${c},0.17)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); } };
// the stone of the Cattedrale is a grey beige in every photo: the painted walls lose a good part of their yellow
const aged = paint => (g, w, h) => { paint(g, w, h); g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,0.38)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; };
function paintCoppi(g, w, h) {   // the nave roof: weathered sandy orange coppi, in rows a third of a metre apart
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = '#d39a6c'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 21.34) { const t = r(), c = g.createLinearGradient(x, 0, x + 16, 0); c.addColorStop(0, '#94603f'); c.addColorStop(.4, t < .3 ? '#e3b387' : t < .7 ? '#dba274' : '#cd9266'); c.addColorStop(.7, '#d59d70'); c.addColorStop(1, '#94603f'); g.fillStyle = c; g.fillRect(x, y, 16, 22); g.fillStyle = 'rgba(92,52,30,0.5)'; g.fillRect(x + 1, y + 19, 14, 2); }
}
function paintWall(g, w, h) {   // 6 x 12 m: the upper walls of nave, transept and choir. Two tiers of blind lancets round one window, a frieze, the corbelled cornice
  const k = kit(g, w, h, 6, 12); paintAshlar(g, w, h, 6, 12, 0.36, 0.8, '#d3b485', '#9c7d53', 7101, 1.2, 0.06); stains(g, w, h, 7102, 7);
  for (const x of [0.55, 1.6, 4.4, 5.45]) { k.blind(x, 0.6, 4.1, 0.62, 0.13, '#c5a575'); k.blind(x, 4.9, 8.9, 0.62, 0.13, '#c9aa7a'); }
  k.rect(0, 4.45, 6, 4.68, '#e6cd9f'); k.rect(0, 4.38, 6, 4.47, 'rgba(70,46,24,0.5)');
  k.blind(3, 3.2, 7.4, 1.5, 0.22, '#bb9a69'); k.pointed(3, 3.4, 7.0, 1.05, '#262326'); k.pointed(3, 3.4, 4.6, 0.95, '#38343a');
  k.rect(0, 9.35, 6, 9.95, '#ddc293'); for (let x = 0.15; x < 6; x += 0.3) k.rect(x, 9.5, x + 0.13, 9.8, '#6d5439'); k.rect(0, 9.28, 6, 9.36, 'rgba(70,46,24,0.45)');
  k.cornice(10.6, 1.4, 0.5); streaks(g, w, h, 34, 7103, 0.13, 160, '70,46,26');
}
function paintLow(g, w, h) {   // 4 x 9.5 m: the range along the piazza. Bare stone below, a row of colonnettes and small windows under the merlons
  const k = kit(g, w, h, 4, 9.5); paintAshlar(g, w, h, 4, 9.5, 0.42, 0.95, '#cdae80', '#957650', 7111, 1.2, 0.09); stains(g, w, h, 7112, 8);
  k.rect(0, 5.5, 4, 6.0, '#dfc697'); k.rect(0, 5.42, 4, 5.54, 'rgba(66,43,22,0.6)');
  for (let x = 0.25; x < 4; x += 0.5) { if (Math.abs(x - 2) < 0.45) continue; k.blind(x, 6.05, 8.0, 0.32, 0.06, '#ab8b5d'); }
  for (let x = 0; x < 4.1; x += 0.5) if (Math.abs(x - 2) > 0.3) { k.rect(x - 0.06, 6.05, x + 0.05, 7.75, '#eed8ad'); k.rect(x + 0.05, 6.05, x + 0.09, 7.7, 'rgba(60,40,22,0.5)'); }
  k.blind(2, 6.05, 8.05, 0.62, 0.11, '#a78758'); k.pointed(2, 6.15, 7.85, 0.46, '#262326');
  k.cornice(8.3, 1.2, 0.5); streaks(g, w, h, 26, 7113, 0.17, 150, '66,44,26');
  const f = g.createLinearGradient(0, h, 0, h * 0.72); f.addColorStop(0, 'rgba(58,42,28,0.38)'); f.addColorStop(1, 'rgba(58,42,28,0)'); g.fillStyle = f; g.fillRect(0, h * 0.72, w, h * 0.28);
}
function paintGallery(g, w, h) {   // 3.6 x 5.4 m: the gallery by the clock tower, pointed arches crossing one another on colonnettes with a window in every second field
  const k = kit(g, w, h, 3.6, 5.4); paintAshlar(g, w, h, 3.6, 5.4, 0.36, 0.8, '#c9a97a', '#94754e', 7121, 1.2, 0.07);
  for (const x of [0.9, 2.7]) k.pointed(x, 0.3, 3.4, 0.9, '#a98a5c'); k.pointed(0.9, 0.35, 2.7, 0.5, '#262326');
  for (const x of [-0.9, 0, 0.9, 1.8, 2.7, 3.6, 4.5]) { k.trace(x, 0.3, 3.95, 1.8); g.strokeStyle = 'rgba(66,44,24,0.7)'; g.lineWidth = 0.3 * k.sx; g.stroke(); k.trace(x, 0.3, 3.95, 1.8); g.strokeStyle = '#e8d0a2'; g.lineWidth = 0.2 * k.sx; g.stroke(); k.dash(0.1, 0.1, '#7c6142', 0.07); }
  k.cornice(4.2, 1.2, 0.45); streaks(g, w, h, 12, 7123, 0.14, 90, '66,44,26');
}
function paintLancets(g, w, h) {   // 3 x 8 m: the tall blocks beside the eastern towers
  const k = kit(g, w, h, 3, 8); paintAshlar(g, w, h, 3, 8, 0.36, 0.8, '#d5b789', '#9c7d53', 7131, 1.2, 0.06); stains(g, w, h, 7132, 4);
  for (const x of [0.75, 2.25]) { k.blind(x, 0.5, 6.0, 0.86, 0.13, '#c7a878'); for (const y of [1.1, 3.0]) k.pointed(x, y, y + 1.3, 0.42, '#2b2628'); }
  k.cornice(6.9, 1.1, 0.5); streaks(g, w, h, 14, 7133, 0.12, 120, '70,46,26');
}
function paintApse(g, w, h) {   // 5.87 x 19 m, three to the great apse: crossing arches edged with lava inlay, rosettes, the bands of circles, the corbelled crown
  const k = kit(g, w, h, 5.87, 19), W = 5.87, B = W / 2; paintAshlar(g, w, h, W, 19, 0.36, 0.8, '#cba97a', '#8f6f49', 7141, 1.2, 0.09); stains(g, w, h, 7142, 9);
  // lower tier: broad blind arches with a rosette in each and one between
  for (const x of [B / 2, B * 1.5]) { k.blind(x, 0.3, 5.6, 2.1, 0.24, '#c19d6c'); k.blind(x, 0.3, 4.9, 1.35, 0.13, '#b8935f'); k.rose(x, 3.9, 0.5); }
  for (const x of [0, B, W]) k.rose(x, 5.75, 0.42);
  k.rect(0, 6.5, W, 7.7, '#d9bf90'); for (const y of [6.5, 7.6]) { k.rect(0, y, W, y + 0.1, LAVA); } for (let x = 0; x <= W + 0.1; x += W / 6) k.rose(x, 7.1, 0.42);
  for (let x = 0; x < W; x += 0.24) k.rect(x, 7.78, x + 0.12, 7.9, LAVA);
  // upper tier: a closed window between two inlaid fields under arches that cross
  k.blind(B, 7.95, 13.3, 1.5, 0.2, '#d09a78'); k.trace(B, 7.95, 13.3, 1.85); k.dash(0.12, 0.12, LAVA, 0.13);
  for (const x of [0, W]) { k.blind(x, 7.95, 12.7, 1.3, 0.16, '#c5a271'); k.trace(x, 7.95, 12.7, 1.5); k.dash(0.12, 0.12, LAVA, 0.12); for (let q = 0; q < 4; q++) { const y = 8.5 + q * 0.95; for (let i = -5; i <= 5; i++) { k.rect(x + i * .11 - .035, y + ((i + q) & 1 ? 0 : .16), x + i * .11 + .035, y + .14 + ((i + q) & 1 ? 0 : .16), LAVA); } } k.rose(x, 11.7, 0.34); }
  for (const x of [-B, 0, B, W, W + B]) { k.trace(x, 7.95, 15.3, B * 2 - 0.5); g.strokeStyle = 'rgba(64,42,22,0.6)'; g.lineWidth = 0.42 * k.sx; g.stroke(); k.trace(x, 7.95, 15.3, B * 2 - 0.5); g.strokeStyle = '#e2c898'; g.lineWidth = 0.32 * k.sx; g.stroke(); k.dash(0.13, 0.13, LAVA, 0.15); }
  for (const x of [B / 2, B * 1.5]) k.rose(x, 15.35, 0.44); for (const x of [0, B, W]) k.rose(x, 14.2, 0.36);
  k.rect(0, 16.05, W, 17.0, '#d9bf90'); for (const y of [16.05, 16.9]) k.rect(0, y, W, y + 0.1, LAVA); for (let x = 0.25; x < W; x += 0.49) k.rose(x, 16.52, 0.27);
  k.cornice(17.1, 1.9, 0.587); streaks(g, w, h, 40, 7143, 0.16, 190, '58,40,26');
  const f = g.createLinearGradient(0, h, 0, h * 0.85); f.addColorStop(0, 'rgba(50,38,28,0.35)'); f.addColorStop(1, 'rgba(50,38,28,0)'); g.fillStyle = f; g.fillRect(0, h * 0.85, w, h * 0.15);
}
function paintStorey(g, w, h) {   // 4.6 x 4.4 m: one storey of a tower, a two-light window under its relieving arch between clusters of shafts
  const k = kit(g, w, h, 4.6, 4.4); paintAshlar(g, w, h, 4.6, 4.4, 0.36, 0.8, '#c8a676', '#8e6e48', 7151, 1.2, 0.08);
  k.blind(2.3, 0.35, 3.7, 2.5, 0.22, '#b28e5e'); k.blind(2.3, 0.35, 3.3, 2.0, 0.1, '#a5814f');
  for (const x of [1.82, 2.78]) { k.pointed(x, 0.4, 2.45, 0.8, '#ead2a4'); k.pointed(x, 0.4, 2.3, 0.62, '#1f1c1e'); } k.rect(2.22, 0.4, 2.38, 1.8, '#f2dfb8'); k.rose(2.3, 2.85, 0.3);
  for (const s of [0, 1]) for (const x of [0.22, 0.52, 0.8]) { const q = s ? 4.6 - x : x; k.rect(q - 0.09, 0.3, q + 0.07, 3.55, '#e6cc9c'); k.rect(q + 0.07, 0.3, q + 0.13, 3.55, 'rgba(56,36,20,0.6)'); k.rect(q - 0.13, 3.4, q + 0.13, 3.65, '#efdab0'); }
  k.rect(0, 3.85, 4.6, 4.4, '#dcc192'); k.rect(0, 3.8, 4.6, 3.92, 'rgba(56,36,20,0.65)'); for (let x = 0.1; x < 4.6; x += 0.28) k.rect(x, 3.98, x + 0.14, 4.15, '#7c6142'); k.rect(0, 0, 4.6, 0.25, '#dcc192');
  streaks(g, w, h, 12, 7153, 0.18, 80, '56,38,24');
}
function paintDrum(g, w, h) {   // a sixteenth of the drum, 3.7 x 6 m: warm stone, a pair of pilasters and a pedimented window
  const k = kit(g, w, h, 3.7, 6); paintAshlar(g, w, h, 3.7, 6, 0.45, 1.0, '#cda06c', '#94693f', 7161, 1.2, 0.06);
  for (const x of [0.05, 0.42, 3.05, 3.42]) { k.rect(x, 0.3, x + 0.25, 4.9, '#e0bb88'); k.rect(x + 0.25, 0.3, x + 0.31, 4.9, 'rgba(70,40,18,0.5)'); k.rect(x - 0.05, 4.6, x + 0.3, 4.95, '#ebcfa0'); }
  k.rect(1.05, 0.9, 2.65, 4.0, '#e6c693'); k.rect(1.27, 1.1, 2.43, 3.8, '#2a2c33'); g.fillStyle = '#e6c693'; g.beginPath(); g.moveTo(k.X(0.9), k.Y(4.05)); g.lineTo(k.X(1.85), k.Y(4.7)); g.lineTo(k.X(2.8), k.Y(4.05)); g.fill();
  for (const x of [1.63, 2.03]) k.rect(x, 1.1, x + 0.04, 3.8, '#68717a'); for (const y of [1.8, 2.5, 3.2]) k.rect(1.27, y, 2.43, y + 0.04, '#68717a');
  k.rect(0, 5.05, 3.7, 6, '#dfbd8a'); k.rect(0, 5.0, 3.7, 5.14, 'rgba(70,40,18,0.55)'); for (let x = 0.1; x < 3.7; x += 0.37) k.rect(x, 5.45, x + 0.2, 5.65, '#966c41'); streaks(g, w, h, 10, 7163, 0.2, 90, '70,40,20');
}
function paintDome(g, w, h) {   // one gore of the dome: blue-green lead between ribs
  g.fillStyle = '#718b8b'; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(10,25,28,0.2)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, 130, 5, 7171, ['rgba(180,205,195,0.12)', 'rgba(40,60,64,0.12)']); g.fillStyle = '#a9bdb8'; g.fillRect(0, 0, 4, h); g.fillStyle = '#3e5254'; g.fillRect(4, 0, 2, h); g.fillStyle = 'rgba(40,58,60,0.55)'; g.fillRect(w * .52, 0, 1.5, h);
  for (let y = 18; y < h; y += 26) { g.fillStyle = 'rgba(32,48,50,0.4)'; g.fillRect(6, y, w - 6, 1.5); } streaks(g, w, h, 6, 7172, 0.15, 110, '40,52,50');
}
function paintClock(g, w, h) {
  g.clearRect(0, 0, w, h); const c = w / 2, disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); };
  disc(c - 1, '#6b5a42'); disc(c - 7, '#f0ebdd'); disc(c - 40, '#ddd5c2'); g.fillStyle = '#26221e'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${(w * .1) | 0}px serif`;
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { g.save(); g.translate(c, c); g.rotate(i * PI / 6); g.fillText(t, 0, -c + 24); g.restore(); });
  g.strokeStyle = '#26221e'; for (const [a, r, lw] of [[2.6, .24, 7], [5.05, .35, 5]]) { g.lineWidth = lw; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * w * r, c - Math.cos(a) * w * r); g.stroke(); } disc(6, '#26221e');
}
function paintMerlons(g, w, h) {   // two merlons to 3 m, the tall ogee kind with a shoulder each side
  g.clearRect(0, 0, w, h); for (const x of [0, w / 2]) { const m = x + w / 4, r = w * 0.17; g.beginPath(); g.moveTo(m - r, h); g.lineTo(m - r, h * .42); g.quadraticCurveTo(m - r * 1.25, h * .2, m - r * .5, h * .22); g.quadraticCurveTo(m - r * .3, h * .06, m, h * .03); g.quadraticCurveTo(m + r * .3, h * .06, m + r * .5, h * .22); g.quadraticCurveTo(m + r * 1.25, h * .2, m + r, h * .42); g.lineTo(m + r, h); g.closePath(); g.fillStyle = '#c4a475'; g.fill(); g.fillStyle = 'rgba(70,46,26,0.4)'; g.fillRect(m - r * .5, h * .5, r, h * .22); }
  g.fillStyle = '#c4a475'; g.fillRect(0, h * .86, w, h * .14);
}
function mats() {
  initShared();
  defMat('cdTile', 128, 128, [2, 2], paintCoppi);
  defMat('cdStone', 256, 256, [3.6, 3.6], (g, w, h) => { paintAshlar(g, w, h, 3.6, 3.6, 0.4, 0.9, '#e9dcc4', '#b7a27f', 7181, 1.2, 0.08); noiseDots(g, w, h, 260, 3, 7182, ['rgba(110,78,46,0.10)', 'rgba(255,248,226,0.14)']); });
  defMat('cdWall', 384, 768, [6, 12], aged(paintWall)); defMat('cdLow', 256, 608, [4, 9.5], aged(paintLow)); defMat('cdGallery', 256, 384, [3.6, 5.4], aged(paintGallery));
  defMat('cdLancets', 192, 512, [3, 8], aged(paintLancets)); defMat('cdApse', 512, 1536, [5.87, 19], aged(paintApse)); defMat('cdStorey', 256, 256, [4.6, 4.4], aged(paintStorey));
  defMat('cdDrum', 224, 352, [3.7, 6], paintDrum); defMat('cdDome', 64, 256, [1, 1], paintDome); defMat('cdClock', 256, 256, [1, 1], paintClock, { alphaTest: 0.5 });
  defMat('cdInscr', 384, 48, [1, 1], (g, w, h) => { g.fillStyle = '#ddd2b9'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a7a5c'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#3a3128'; g.font = `bold ${(h * .52) | 0}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OPERIBVS CREDITE', w / 2, h / 2 + 1); });
  defMat('cdMerlon', 96, 64, [3, 1.5], aged(paintMerlons), { alphaTest: 0.5, side: THREE.DoubleSide });
}

const pointedPath = (p, x, w, h, sh, y0 = 0.03) => { const r = w / 2; p.moveTo(x - r, y0); p.lineTo(x - r, sh); p.quadraticCurveTo(x - r, sh + (h - sh) * 0.8, x, h); p.quadraticCurveTo(x + r, sh + (h - sh) * 0.8, x + r, sh); p.lineTo(x + r, y0); p.lineTo(x - r, y0); return p; };

function* buildCattedrale() {
  mats();
  const ring = PLAN.map(p => world(...p)), gr = groundRange(ring), y = gr.lo;
  begin(y);
  const F = frame(O[0], y, O[1], BX[0], BX[1]), at = (a, h, b) => mul(F, tr(a, h, b)), S = (key, M, x0, x1, y0, y1, z0, z1, c, o) => bx(key, M, x0, x1, y0, y1, z0, z1, { c, ...o });
  // one wall seen from outside, from P to Q with the building on the left-hand side looking along it; the picture's foot at y0, whole repeats along the length
  const faceOf = (P, Q, h0) => { const da = Q[0] - P[0], db = Q[1] - P[1], len = Math.hypot(da, db); return [mul(F, mul(tr((P[0] + Q[0]) / 2, h0, (P[1] + Q[1]) / 2), rotY(Math.atan2(-db, da)))), len]; };
  const wall = (key, P, Q, y0, y1, tw, th, o = {}) => { const [M, len] = faceOf(P, Q, y0); panel(key, len, y1 - y0, { M, uvk: [Math.max(1, Math.round(len / tw)), (y1 - y0) / th], noao: false, ...o }); };
  const plain = (P, Q, y0, y1, c = ST) => { const [M, len] = faceOf(P, Q, y0); panel('cdStone', len, y1 - y0, { M, uvk: [len / 3.6, (y1 - y0) / 3.6], c, noao: false }); };
  // merlons along the wall head: the course they stand on, a front and a back picture
  const merlons = (P, Q, h, c = '#ffffff') => { const [M, len] = faceOf(P, Q, h); S('cdStone', M, -len / 2, len / 2, -0.05, 0.22, -0.5, 0.22, PALE); for (const z of [-0.42, 0.12]) panel('cdMerlon', len, 1.5, { M: mul(M, tr(0, 0.1, z)), uvk: [Math.max(0.5, Math.round(len / 1.5) / 2), 1], c }); };
  const deck = (pts, h, c = FLAT) => prism('flat', pts, h - 0.12, h, { M: F, c, noao: true });
  const rect = (a0, a1, b0, b1) => [[a0, b1], [a1, b1], [a1, b0], [a0, b0]];                   // south, east, north, west side in turn
  const sides = (pts, f) => pts.forEach((p, i) => f(p, pts[(i + 1) % pts.length], i));

  // ---- nave, transept and choir: one wall head at 22 m under tiled roofs
  const N = 7.8, HW = 22, T0 = 6, T1 = 21, TN = -20.4, TS = 16.2, W0 = -49.5, E1 = 38.5, LOW = 10.6;
  const upper = (P, Q) => { wall('cdWall', P, Q, HW - 12, HW, 6, 12); merlons(P, Q, HW); };
  upper([W0, N], [T0, N]); upper([T0, -N], [W0, -N]);
  upper([T0, TS], [T1, TS]); upper([T1, TS], [T1, N]); upper([T0, N], [T0, TS]);
  upper([T1, TN], [T0, TN]); upper([T0, TN], [T0, -N]); upper([T1, -N], [T1, TN]); plain([T1, TN], [T0, TN], -1, HW - 12); plain([T1, -N], [T1, TN], -1, HW - 12); plain([T0, TN], [T0, -N], 8, HW - 12);
  upper([T1, N], [E1, N]); upper([E1, -N], [T1, -N]); plain([E1, N], [E1, -N], -1, HW); merlons([E1, N], [E1, -N], HW);
  const roof = (tris) => { const P = [], v = p => new THREE.Vector3(p[0], p[1], p[2]); for (let [a, b, c] of tris) { const n = v(b).sub(v(a)).cross(v(c).sub(v(a))); if (n.y < 0) [b, c] = [c, b]; P.push(...a, ...b, ...c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); part('cdTile', g, { M: F, c: ROOF, noao: true }); };
  const quad = (a, b, c, d) => [[a, b, c], [a, c, d]], RY = HW + 0.05, RT = 24.6, n = N - 0.45;
  roof([...quad([W0, RY, n], [T0, RY, n], [T0, RT, 0], [W0, RT, 0]), ...quad([W0, RY, -n], [T0, RY, -n], [T0, RT, 0], [W0, RT, 0]), ...quad([T1, RY, n], [E1, RY, n], [E1, RT, 0], [T1, RT, 0]), ...quad([T1, RY, -n], [E1, RY, -n], [E1, RT, 0], [T1, RT, 0])]);
  const TM = (T0 + T1) / 2, t0 = T0 + .45, t1 = T1 - .45;                                      // the transept arms: hipped at the ends, running in under the drum
  for (const e of [TS - .45, TN + .45]) { const s = Math.sign(e), r = e - s * 6.5; roof([[[t0, RY, e], [t1, RY, e], [TM, RT, r]], ...quad([t0, RY, e], [TM, RT, r], [TM, RT, 0], [t0, RY, 0]), ...quad([t1, RY, e], [TM, RT, r], [TM, RT, 0], [t1, RY, 0])]); }
  yield* pauseModel();

  // ---- the dome (Fuga, 1781 to 1801) over the crossing
  const D = at(TM, HW, 0), Rd = 8.4;
  cyl('cdStone', Rd + .5, Rd + .7, 2.2, 24, { M: D, c: SHADE });
  cyl('cdDrum', Rd, Rd, 6.6, 32, { M: mul(D, tr(0, 2.2, 0)), uvk: [16, 1], noao: true });
  for (let k = 0; k < 8; k++) { const R = mul(D, mul(rotY(k * PI / 4), tr(0, 0, Rd))); S('cdStone', R, -.75, .75, 2.2, 7.6, -.2, .4, '#d3aa78'); S('cdStone', R, -.95, .95, 7.5, 8.8, -.2, .62, '#e0bb88'); lathe('cdStone', [[.3, 0], [.42, .5], [.2, .9], [.3, 1.2], [0, 1.7]], 6, { M: mul(R, tr(0, 9.4, .1)), c: PALE }); }
  cyl('cdStone', Rd + .75, Rd + .45, .6, 32, { M: mul(D, tr(0, 8.8, 0)), c: '#e0bb88' }); cyl('cdStone', Rd - .05, Rd + .1, .9, 32, { M: mul(D, tr(0, 9.4, 0)), c: '#d3aa78' });
  const prof = []; for (let i = 0; i <= 12; i++) { const q = i / 12 * PI / 2 * .955; prof.push([(Rd - .15) * Math.pow(Math.cos(q), .92), 9.3 * Math.pow(Math.sin(q), .95)]); }
  lathe('cdDome', prof, 32, { M: mul(D, tr(0, 10.2, 0)), uv: 'keep', uvk: [16, 1], noao: true });
  const L = mul(D, tr(0, 19.2, 0));
  cyl('cdStone', 1.55, 1.85, .7, 12, { M: L, c: PALE }); cyl('dark', .95, .95, 2.6, 8, { M: mul(L, tr(0, .7, 0)), c: '#2a2c33', noao: true });
  for (let k = 0; k < 8; k++) S('cdStone', mul(L, mul(rotY(k * PI / 4), tr(0, 0, 1.15))), -.24, .24, .7, 3.3, -.25, .25, '#dcb888');
  cyl('cdStone', 1.65, 1.5, .4, 12, { M: mul(L, tr(0, 3.3, 0)), c: PALE }); lathe('cdDome', [[1.3, 0], [1.2, .6], [.6, 1.3], [.4, 2.1], [.55, 2.4], [0, 3.1]], 12, { M: mul(L, tr(0, 3.7, 0)), uv: 'keep', uvk: [8, 1], noao: true });
  const cross = (M, h) => { S('flat', M, -.05, .05, 0, h, -.05, .05, '#2b2620', { noao: true }); S('flat', M, -h * .22, h * .22, h * .66, h * .66 + .1, -.05, .05, '#2b2620', { noao: true }); };
  cross(mul(L, tr(0, 6.7, 0)), 1.9);
  yield* pauseModel();

  // ---- the chapels along both sides with their cupolas
  const NW = -17.8, NE = -20.2;
  deck([[W0, 14.4], [T0, 14.4], [T0, N], [W0, N]], LOW); deck([[-52.5, NW], [-52.5, -N], [T0, -N], [T0, NE]], LOW + .4);
  for (const sg of [-1, 1]) for (let k = 0; k < 7; k++) {
    const C = at(-40.5 + k * 6.75, LOW + (sg < 0 ? .4 : 0), sg * 11.1);
    cyl('cdStone', 1.75, 1.8, 1.9, 8, { M: C, c: '#dad2c2' }); cyl('cdStone', 2.0, 1.9, .3, 8, { M: mul(C, tr(0, 1.9, 0)), c: '#e8e2d5' });
    for (let q = 0; q < 4; q++) extrude('dark', pointedPath(new THREE.Shape(), 0, .8, 1.35, .9, 0), .05, { M: mul(C, mul(rotY(q * PI / 2 + PI / 8), tr(0, .3, 1.63))), c: '#2b2a2c', cs: 3, noao: true });
    lathe('flat', [[1.85, 0], [1.75, .55], [1.3, 1.15], [.6, 1.5], [.42, 1.55]], 12, { M: mul(C, tr(0, 2.2, 0)), c: '#a5a267' });
    cyl('cdStone', .4, .45, .85, 8, { M: mul(C, tr(0, 3.7, 0)), c: '#e8e2d5' }); cyl('flat', .03, .55, .5, 8, { M: mul(C, tr(0, 4.55, 0)), c: '#a5a267' });
  }
  // ---- Via dell'Incoronazione: a bare wall, small windows under the merlons, and the portico of coupled columns closed with yellow plaster round the north door
  const nz = a => NW + (NE - NW) * (a + 52.5) / (T0 + 52.5);
  plain([T0, NE], [-52.5, NW], -1.2, LOW + .4, '#c0b39e'); merlons([T0, NE], [-52.5, NW], LOW + .4); plain([-52.5, NW], [-52.5, -N], -1.2, LOW + .4); merlons([-52.5, NW], [-52.5, -N], LOW + .4);
  { const [M, len] = faceOf([T0, NE], [-52.5, NW], 0), X = a => T0 - len / 2 - a + 0, DX = -18;
    const win = (x, h, w, hh) => { S('cdStone', M, x - w / 2 - .2, x + w / 2 + .2, h - .2, h + hh + .2, 0, .1, PALE); S('dark', M, x - w / 2, x + w / 2, h, h + hh, .05, .13, '#25232a', { noao: true }); };
    for (const a of [2, -31, -36, -41, -46]) win(X(a), 6.9, .9, 1.5); for (const a of [-7.5, -14, -22, -28.5]) win(X(a), 7.9, 1.5, 1.2);
    S('flat', M, X(-4), X(-29), 0, 6.6, .02, .1, '#d6ac62'); S('cdStone', M, X(-3.6), X(-29.4), -1, .75, .02, .95, '#a79984'); S('cdStone', M, X(-3.6), X(-29.4), 6.6, 7.4, .02, .7, SHADE); S('cdStone', M, X(-3.4), X(-29.6), 7.3, 7.55, .02, 1.05, PALE);
    for (const a of [-4.6, -7.6, -8.7, -11.7, -12.8, -15.2, -20.8, -23.2, -24.3, -27.3, -28.4]) { const x = X(a); cyl('marble', .4, .46, 5.3, 10, { M: mul(M, tr(x, .75, .4)), c: '#b8a48b' }); cyl('marble', .54, .4, .5, 8, { M: mul(M, tr(x, 6.02, .4)), c: PALE }); S('cdStone', M, x - .6, x + .6, .55, .95, .02, .98, SHADE); }
    const x = X(DX); extrude('dark', pointedPath(new THREE.Shape(), x, 2.1, 4.9, 3.1, 0), .1, { M: mul(M, tr(0, .3, .14)), c: '#4a2f22', cs: 5, noao: true });
    { const s = pointedPath(new THREE.Shape(), x, 2.9, 5.6, 3.3, 0); s.holes.push(pointedPath(new THREE.Path(), x, 2.1, 4.9, 3.1, .02)); extrude('marble', s, .42, { M: mul(M, tr(0, .3, .1)), c: '#cfc8ba', cs: 5 }); }
    for (const sg of [-1, 1]) { cyl('marble', .24, .27, 4.7, 8, { M: mul(M, tr(x + sg * 1.85, 1.0, .75)), c: '#d6d0c2' }); S('marble', M, x + sg * 1.45, x + sg * 2.25, -.5, 1.0, .1, 1.15, '#c2baaa'); S('marble', M, x + sg * 1.4, x + sg * 2.3, 5.7, 6.2, .1, 1.1, '#d6d0c2'); box('marble', 1.25, .28, .75, { M, p: [x + sg * 1.5, 6.35, .7], rz: sg * -.42, c: '#d6d0c2' }); }
    extrude('flat', pointedPath(new THREE.Shape(), x, 3.6, 10.1, 8.4, 0), .16, { M: mul(M, tr(0, .0, .02)), c: '#d6ac62', cs: 6 }); S('marble', M, x - .55, x + .55, 6.3, 7.9, .15, .5, '#d6d0c2'); statue('marble', mul(M, tr(x, 7.9, .45)), 1.8, { c: '#e2dccd' });
    // the shrine of the Madonna on the transept wall
    const K = faceOf([T1, TN], [T0, TN], 0)[0]; S('cdStone', K, -1.1, 1.1, -.5, .9, .0, .75, SHADE); S('marble', K, -1.0, 1.0, .9, 4.3, 0, .45, '#cbbda2'); S('marble', K, -.6, .6, 1.4, 3.8, .4, .5, '#e6dfd0'); S('flat', K, -.45, .45, 1.55, 3.65, .48, .53, '#b98a52'); S('flat', K, -.18, .18, 2.2, 3.1, .5, .56, '#3d5570', { noao: true }); S('cdStone', K, -1.35, 1.35, 4.3, 4.6, 0, .85, PALE); S('tile', K, -1.2, 1.2, 4.6, 4.9, 0, .7, '#7f9c7c');
  }
  yield* pauseModel();

  // ---- the piazza side: the corner block, the range along the garden, the gallery with the crossing arches
  const lowBox = (key, a0, a1, b0, b1, h, tw, th, skip = '') => { const R = rect(a0, a1, b0, b1); sides(R, (P, Q, i) => { if (skip.includes('senw'[i])) return; key ? wall(key, P, Q, h - th, h, tw, th) : plain(P, Q, h - th, h); if (h - th > -.5) plain(P, Q, -1.2, h - th, '#b5a790'); merlons(P, Q, h); }); deck(R, h); };
  const lunette = (P, Q, u, h, r) => { const M = mul(faceOf(P, Q, 0)[0], tr(u, h, 0)); const s = new THREE.Shape(); s.absarc(0, 0, r + .35, 0, PI, false); s.lineTo(r + .35, 0); extrude('cdStone', s, .16, { M, c: PALE, cs: 8 }); const d = new THREE.Shape(); d.absarc(0, .1, r, 0, PI, false); d.lineTo(r, .1); extrude('dark', d, .2, { M, c: '#26242a', cs: 8, noao: true }); };
  { const a0 = -48.9, a1 = -38.1, b1 = 24.9; plain([a0, b1], [a1, b1], -1.2, LOW, '#c5b8a3'); plain([a0, N], [a0, b1], -1.2, LOW, '#c5b8a3'); plain([a1, b1], [a1, N], -1.2, LOW); deck([[a0, b1], [a1, b1], [a1, 14.4], [a0, 14.4]], LOW);
    for (const [P, Q] of [[[a0, b1], [a1, b1]], [[a0, N], [a0, b1]], [[a1, b1], [a1, 14.4]]]) { merlons(P, Q, LOW); const [M, len] = faceOf(P, Q, 0); S('cdStone', M, -len / 2, len / 2, 5.3, 5.6, 0, .18, PALE); S('cdStone', M, -len / 2, len / 2, LOW - .7, LOW - .4, 0, .2, PALE); }
    lunette([a0, N], [a0, b1], 1.4, 6.2, 1.5); lunette([a0, b1], [a1, b1], 0, 6.2, 1.5); const [M] = faceOf([a0, N], [a0, b1], 0); S('dark', M, .2, 2.7, 3.0, 4.6, 0, .08, '#2b2a2c', { noao: true }); }
  lowBox('cdLow', -20, 40.2, 14.4, 23.6, 9.5, 4, 9.5, 'nw'); lowBox('cdLow', 40.2, 53.4, 15.4, 23.3, 8.6, 4, 9.5, 'w');
  deck([[T1, 20], [40.4, 20], [40.4, N], [T1, N]], 14.9);
  for (const [P, Q] of [[[T1, 20], [40.4, 20]], [[40.4, 20], [40.4, 14]], [[T1, 14], [T1, 20]]]) { wall('cdGallery', P, Q, 9.5, 14.9, 3.6, 5.4); merlons(P, Q, 14.9); }
  yield* pauseModel();

  // ---- towers: a plain shaft with a column at each corner, then storeys of two-light windows, turrets and gables round a stone spire
  const tower = (a, b, half, shaft, floors, o = {}) => {
    const M = at(a, 0, b), w = half * 2, sh = o.floor || 4.4; let h = shaft;
    if (!o.noShaft) { sides(rect(a - half, a + half, b - half, b + half), (P, Q) => plain(P, Q, -1.2, shaft)); for (const q of o.strings || [shaft * .36, shaft * .68]) S('cdStone', M, -half - .22, half + .22, q, q + .35, -half - .22, half + .22, PALE);
      for (const i of [-1, 1]) for (const j of [-1, 1]) cyl('cdStone', .27, .3, shaft, 6, { M: mul(M, tr(i * half, 0, j * half)), c: PALE }); }
    S('cdStone', M, -half - .4, half + .4, h - .1, h + .5, -half - .4, half + .4, PALE); h += .5;
    for (let f = 0; f < floors; f++) {
      const r = half - .12 - f * .1; sides(rect(-r, r, -r, r), (P, Q) => { const c = [a + P[0], b + P[1]], d = [a + Q[0], b + Q[1]]; wall('cdStorey', c, d, h, h + sh, w, sh, { noao: true }); });
      for (const i of [-1, 1]) for (const j of [-1, 1]) cyl('cdStone', .34, .34, sh, 6, { M: mul(M, tr(i * r, h, j * r)), c: '#cfc2ad' });
      h += sh; S('cdStone', M, -r - .32, r + .32, h - .28, h + .12, -r - .32, r + .32, PALE);
    }
    const r = half - .1 - floors * .1, gab = new THREE.Shape(); gab.moveTo(-r * .8, 0); gab.lineTo(r * .8, 0); gab.lineTo(0, r * 1.05); gab.lineTo(-r * .8, 0);
    for (let q = 0; q < 4; q++) extrude('cdStone', gab, .4, { M: mul(M, mul(rotY(q * PI / 2), tr(0, h + .1, r - .3))), c: ST });
    for (const i of [-1, 1]) for (const j of [-1, 1]) { cyl('cdStone', r * .19, r * .23, r * .95, 6, { M: mul(M, tr(i * r * .95, h, j * r * .95)), c: '#c0b19b' }); cyl('cdStone', 0, r * .25, r * .8, 6, { M: mul(M, tr(i * r * .95, h + r * .95, j * r * .95)), c: SHADE }); }
    const sp = o.spire || 4.6; cyl('cdStone', .12, r * .62, sp, 8, { M: mul(M, tr(0, h, 0)), c: '#b0a18a' }); sphere('cdStone', .24, { M: mul(M, tr(0, h + sp, 0)), c: PALE, seg: 6 }); cross(mul(M, tr(0, h + sp + .15, 0)), 1.2);
    return h;
  };
  tower(-52.3, 10, 2.7, 19.5, 3); tower(-52.3, -10.2, 2.7, 19.5, 3);
  tower(37.3, 13.4, 2.8, 22.6, 3); tower(36.4, -13, 2.8, 22.6, 3);
  yield* pauseModel();
  { const M = at(37.3, 0, 13.4); S('cdStone', M, -2.4, 2.4, 22.0, 22.35, 2.7, 3.35, PALE); panel('cdClock', 3.9, 3.9, { M: mul(M, tr(0, 17.95, 2.96)) }); S('cdStone', M, -2.3, 2.3, 16.7, 17.6, 2.7, 3.0, SHADE); panel('cdInscr', 4.2, .55, { M: mul(M, tr(0, 16.95, 3.03)) }); }
  // the tall blocks that lean on the eastern towers, each with its round window
  for (const [b0, b1] of [[6, 14.6], [-14.2, -6]]) { const R = rect(26.5, 34.8, b0, b1); sides(R, (P, Q, i) => { if (i === (b0 > 0 ? 2 : 0)) return; wall('cdLancets', P, Q, 18.2, 26.2, 3, 8); plain(P, Q, b0 > 0 ? 9 : -1.2, 18.2); merlons(P, Q, 26.2); }); deck(R, 26.2);
    const M = at(30.6, 16.4, b0 > 0 ? b1 : b0), Q = b0 > 0 ? M : mul(M, rotY(PI)); cyl('cdStone', 2.15, 2.15, .3, 24, { M: mul(Q, new THREE.Matrix4().makeRotationX(PI / 2)), c: PALE }); cyl('dark', 1.75, 1.75, .36, 24, { M: mul(Q, new THREE.Matrix4().makeRotationX(PI / 2)), c: '#25262b', noao: true });
    for (const t of [-.9, 0, .9]) { S('flat', Q, t - .04, t + .04, -1.6, 1.6, .3, .42, '#6e6658', { noao: true }); S('flat', Q, -1.6, 1.6, t - .04, t + .04, .3, .42, '#6e6658', { noao: true }); } }
  { const R = [[T1, -N], [26.5, -N], [26.5, -14.4], [T1, -14.4]]; deck(R, 14.6); wall('cdGallery', [26.5, -14.4], [T1, -14.4], 9.2, 14.6, 3.6, 5.4); plain([26.5, -14.4], [T1, -14.4], -1.2, 9.2); merlons([26.5, -14.4], [T1, -14.4], 14.6); }

  // ---- the three apses on Piazza Settangeli
  const apse = (a, b, R, H, reps, vk) => { const A = at(a, -.4, b); cyl('cdApse', R, R, H + .4, 28, { M: A, t0: -PI * .06, tl: PI * 1.12, open: true, uv: 'keep', uvk: [reps, vk], noao: true }); cyl('flat', R - .1, R - .1, .15, 28, { M: at(a, H, b), c: FLAT, noao: true });
    const m = Math.round(R * PI * 1.1 / 1.45), hw = R * Math.sin(PI * 1.1 / m / 2); for (let i = 0; i < m; i++) { const K = mul(at(a, H, b), mul(rotY(-PI * .05 + (i + .5) * PI * 1.1 / m), tr(0, 0, R + .12))); S('cdStone', K, -hw, hw, -.1, .25, -.35, .2, PALE); panel('cdMerlon', hw * 2, 1.4, { M: K, uvk: [.5, 1] }); } };
  apse(E1 + 2.2, 0, 5.7, 19.2, 3, 1); apse(E1, 8.7, 2.5, 13.4, 1.5, .98); apse(E1, -8.7, 2.5, 13.4, 1.5, .98);
  for (const s of [-1, 1]) { S('cdStone', F, E1, E1 + 2.2, -1.2, 19.2, s * 5.6 - .1, s * 5.6 + .1, ST); const P = s > 0 ? [E1 + .15, 11.4] : [E1 + .15, -5.6], Q = s > 0 ? [E1 + .15, 5.6] : [E1 + .15, -11.4]; wall('cdApse', P, Q, -.4, 13.4, 5.87, 13.8); merlons(P, Q, 13.4); }
  yield* pauseModel();

  // ---- the west front: the gabled moulding, the two-light window, the portal of many orders between the saints of the parvis
  { const [M] = faceOf([W0, -N], [W0, N], 0); plain([W0, -N], [W0, N], -1.2, HW, '#ccbfab'); merlons([W0, -N], [W0, N], HW); S('cdStone', M, -N, N, HW - .9, HW - .5, 0, .3, PALE);
    const zig = [[-7.4, 12.4], [-4.4, 13], [-4.4, 15.4], [0, 18.6], [4.4, 15.4], [4.4, 13], [7.4, 12.4]]; for (let i = 0; i < 6; i++) { const [x0, y0] = zig[i], [x1, y1] = zig[i + 1], l = Math.hypot(x1 - x0, y1 - y0); box('cdStone', l + .2, .34, .32, { M, p: [(x0 + x1) / 2, (y0 + y1) / 2 - .17, .16], rz: Math.atan2(y1 - y0, x1 - x0), c: SHADE }); }
    { const s = pointedPath(new THREE.Shape(), 0, 3.4, 16.9, 14.9, 12.6); s.holes.push(pointedPath(new THREE.Path(), 0, 2.2, 16.0, 14.6, 12.9)); extrude('marble', s, .3, { M, c: '#d8cbb0', cs: 5 }); extrude('marble', pointedPath(new THREE.Shape(), 0, 2.2, 16.0, 14.6, 12.9), .05, { M, c: '#cbbd9f', cs: 5 }); for (const x of [-.55, .55]) extrude('dark', pointedPath(new THREE.Shape(), x, .85, 15.1, 14.5, 12.9), .1, { M, c: '#232126', cs: 4, noao: true }); cyl('marble', .1, .1, 1.7, 6, { M: mul(M, tr(0, 12.9, .2)), c: '#efe6d2' }); }
    for (let q = 0; q < 5; q++) { const s = pointedPath(new THREE.Shape(), 0, 4.2 + q * .75, 7.3 + q * .62, 4.8, 0); s.holes.push(pointedPath(new THREE.Path(), 0, 3.5 + q * .75, 6.75 + q * .62, 4.8)); extrude('marble', s, .85 - q * .15, { M, c: q & 1 ? '#c9b48f' : '#e6d8ba', cs: 6 }); }
    extrude('bronze', pointedPath(new THREE.Shape(), 0, 3.5, 6.75, 4.8, 0), .12, { M, c: '#4f6257', cs: 6 }); for (let i = 0; i < 6; i++) S('bronze', M, -1.72, 1.72, .7 + i * .82, .76 + i * .82, .1, .18, '#3b4b43', { noao: true }); S('bronze', M, -.05, .05, .1, 6.5, .1, .2, '#33423b', { noao: true });
    box('marble', 1.3, 1.6, .6, { M, p: [0, 9.7, .35], c: '#e6d8ba' }); cyl('marble', 0, .95, 1.1, 4, { M: mul(M, mul(tr(0, 11.3, .35), rotY(PI / 4))), c: '#d8c9a6' });
    // the parvis: a balustrade on Via Bonello between pedestals, an iron gate in the middle
    for (const s of [-1, 1]) { S('marble', M, s * 2.4, s * 3.7, -1, 2.3, 4.7, 6, '#d9d0bc'); S('marble', M, s * 2.25, s * 3.85, 2.3, 2.6, 4.55, 6.15, '#eae2d0'); statue('marble', mul(M, tr(s * 3.05, 2.6, 5.35)), 2.6, { c: '#e3dccb' }); S('marble', M, s * 3.7, s * 7.3, -1, .35, 5.1, 5.6, '#cfc5af'); balus(mul(M, tr(s * 5.5, .35, 5.35)), 3.6, 1.0); } 
    S('flat', M, -2.4, 2.4, 2.0, 2.08, 5.3, 5.38, '#24252a', { noao: true }); for (let i = 0; i <= 16; i++) S('flat', M, -2.4 + i * .3 - .02, -2.4 + i * .3 + .02, 0, 2.3, 5.32, 5.36, '#24252a', { noao: true });
    S('stone', M, -8, 8, -1.2, .12, 0, 6, '#cabfa8'); }
  yield* pauseModel();

  // ---- the two arches over Via Bonello and the bell tower on the archbishop's palace
  const S0 = -67.2, S1 = -54.8, mid = (S0 + S1) / 2;
  for (const b of [9.3, -8.6]) { const s = new THREE.Shape(), r = (S1 - S0) / 2; s.moveTo(-r, 7.5); s.lineTo(-r, 19.4); s.lineTo(r, 18.6); s.lineTo(r, 7.5); s.quadraticCurveTo(r - .1, 13.9, 0, 16.6); s.quadraticCurveTo(-r + .1, 13.9, -r, 7.5);
    extrude('cdStone', s, 2.0, { M: at(mid, 0, b - 1.0), c: '#cbbea8', cs: 10 });
    for (const z of [-1.12, 1.0]) { const o = new THREE.Shape(), q = r; o.moveTo(-q, 7.5); o.quadraticCurveTo(-q + .1, 13.9, 0, 16.6); o.quadraticCurveTo(q - .1, 13.9, q, 7.5); o.lineTo(q, 9.2); o.quadraticCurveTo(q - .5, 14.7, 0, 17.3); o.quadraticCurveTo(-q + .5, 14.7, -q, 9.2); extrude('cdStone', o, .12, { M: at(mid, 0, b + z), c: PALE, cs: 10 }); }
    box('cdStone', r * 2, .35, 2.4, { M: F, p: [mid, 18.85, b], rz: -.8 / (2 * r), c: PALE });
  }
  { const a0 = -77.5, a1 = -67, b0 = -10.2, b1 = 11, H = 25.5, R = rect(a0, a1, b0, b1); sides(R, (P, Q) => { plain(P, Q, -1.2, H - 5.4, '#beaf99'); wall('cdGallery', P, Q, H - 5.4, H, 3.6, 5.4); merlons(P, Q, H); }); deck(R, H);
    for (const a of [a0 + .7, a1 - .7]) for (const b of [b0 + .7, b1 - .7]) { const M = at(a, H - 5, b); cyl('cdStone', 1.25, 1.3, 9, 8, { M, c: ST }); for (const q of [4.2, 8.8]) cyl('cdStone', 1.45, 1.45, .3, 8, { M: mul(M, tr(0, q, 0)), c: PALE }); cyl('cdStone', .08, 1.35, 4.2, 8, { M: mul(M, tr(0, 9.1, 0)), c: SHADE }); }
    tower(-72, -2, 3.6, H, 2, { noShaft: true, floor: 7.2, spire: 9 }); }
  yield* pauseModel();
  porch(at(-29, 0, 23.6), S);
  return yield* endSteps('Cattedrale');
}

// The south porch (Antonio Gambara, 1465): three pointed arches under a carved gable between two turrets, with the vaulted loggia and the doorway behind.
function porch(P, S) {
  const W = 18, D = 4.1, arches = [[0, 6.0, 9.6, 5.4], [-6.3, 3.9, 7.9, 4.8], [6.3, 3.9, 7.9, 4.8]], PM = mul(P, tr(0, 0, D)), C = '#cfc4b1';
  const out = new THREE.Shape(); out.moveTo(-W / 2, -1); out.lineTo(W / 2, -1); out.lineTo(W / 2, 11.2); out.lineTo(0, 15.6); out.lineTo(-W / 2, 11.2); out.lineTo(-W / 2, -1);
  for (const a of arches) out.holes.push(pointedPath(new THREE.Path(), ...a));
  extrude('cdStone', out, .8, { M: mul(PM, tr(0, 0, -.8)), c: C, cs: 6 });
  for (const [x, w, h, sh] of arches) {
    for (const [t, d, c] of [[.5, .14, PALE], [.24, .28, SHADE]]) { const m = pointedPath(new THREE.Shape(), x, w + 2 * t, h + t * 1.3, sh); m.holes.push(pointedPath(new THREE.Path(), x, w, h, sh)); extrude('cdStone', m, d, { M: PM, c, cs: 6 }); }
    for (const s of [-1, 1]) { const cx = x + s * (w / 2 + .05); cyl('marble', .2, .23, sh - .5, 8, { M: mul(PM, tr(cx, .2, .1)), c: '#e6dfd0' }); S('cdStone', PM, cx - .36, cx + .36, sh - .3, sh + .1, -.7, .5, PALE); S('cdStone', PM, cx - .34, cx + .34, -.4, .25, -.4, .45, PALE); }
  }
  S('cdStone', P, -W / 2, W / 2, -1, 11, -9.2, -.6, '#bdb19c'); S('flat', P, -W / 2 + .1, W / 2 - .1, 9.7, 9.9, -.6, D - .8, '#8f7d5f'); S('stone', P, -W / 2, W / 2, -1, .12, -.6, D + .8, '#cabfa8');
  for (const [x, w, h, k] of [[0, 3.2, 6.6, 1], [-6.3, 1.7, 4.2, 0], [6.3, 1.7, 4.2, 0]]) { extrude('dark', pointedPath(new THREE.Shape(), x, w, h, h * .62, .1), .06, { M: mul(P, tr(0, 0, -.6)), c: '#4a3322', cs: 5, noao: true }); for (let q = 1; q <= 2 + k; q++) { const m = pointedPath(new THREE.Shape(), x, w + q * .5, h + q * .45, h * .62, .1); m.holes.push(pointedPath(new THREE.Path(), x, w + (q - 1) * .5, h + (q - 1) * .45, h * .62, .1)); extrude('cdStone', m, .1 * (4 + k - q), { M: mul(P, tr(0, 0, -.6)), c: q & 1 ? PALE : SHADE, cs: 5 }); } }
  // the frieze with its little arcade, the vine and the roundel of the gable
  S('cdStone', PM, -W / 2 - .1, W / 2 + .1, 10.1, 10.32, 0, .3, PALE); S('cdStone', PM, -W / 2 - .25, W / 2 + .25, 11.1, 11.5, 0, .5, PALE);
  for (let x = -W / 2 + .6; x < W / 2 - .3; x += .72) extrude('dark', pointedPath(new THREE.Shape(), x, .4, .7, .4, 0), .04, { M: mul(PM, tr(0, 10.36, 0)), c: '#735b3e', cs: 2, noao: true });
  for (let x = -7; x <= 7.01; x += 1) { const h = 3.5 * (1 - Math.abs(x) / 9); if (Math.abs(x) > 1.4) extrude('dark', pointedPath(new THREE.Shape(), x, .55, h, h * .6, 0), .05, { M: mul(PM, tr(0, 11.6, 0)), c: '#92774f', cs: 2, noao: true }); }
  statue('cdStone', mul(PM, tr(0, 11.7, .15)), 2.2, { c: PALE }); for (const s of [-1, 1]) sphere('cdStone', .45, { M: mul(PM, tr(s * 1.05, 12.5, .1)), c: PALE, seg: 6, ky: 1.4 });
  const rake = Math.atan2(4.4, W / 2), len = Math.hypot(4.4, W / 2);
  for (const s of [-1, 1]) { box('cdStone', len + .3, .42, 1.1, { M: PM, p: [s * W / 4, 13.4, -.2], rz: -s * rake, c: PALE }); box('cdStone', len + .2, .22, D + 5, { M: PM, p: [s * W / 4, 13.5, -(D + 5) / 2 - .5], rz: -s * rake, c: '#c4c0b4', noao: true }); }
  // the turrets: three storeys of niches between shafts, under a crown of merlons
  for (const s of [-1, 1]) { const x = s * (W / 2 + .9), M = mul(PM, tr(x, 0, -.9)); S('cdStone', M, -1.05, 1.05, -1, 12.4, -1.05, 1.05, ST); for (const i of [-1, 1]) for (const j of [-1, 1]) cyl('cdStone', .2, .22, 13, 6, { M: mul(M, tr(i * 1.05, -.6, j * 1.05)), c: PALE });
    for (const q of [0, 3.4, 6.6, 9.7, 12.3]) S('cdStone', M, -1.32, 1.32, q, q + .3, -1.32, 1.32, PALE); for (const q of [.6, 3.9, 7.1, 10.1]) for (const r of [0, 1, 2, 3]) extrude('dark', pointedPath(new THREE.Shape(), 0, .85, 2.0, 1.3, 0), .04, { M: mul(M, mul(rotY(r * PI / 2), tr(0, q, 1.05))), c: '#7a6042', cs: 3, noao: true });
    for (let r = 0; r < 4; r++) panel('cdMerlon', 2.6, 1.3, { M: mul(M, mul(rotY(r * PI / 2), tr(0, 12.6, 1.25))), uvk: [1, 1] }); }
}

// The footprint in the frame above, for the ground under it.
const PLAN = [[-52.7, -17.8], [.9, -20], [27.3, -20.6], [38.4, -16], [47.8, 0], [40.6, 15.8], [53.4, 23.3], [-20, 24.5], [-19.8, 27.6], [-38.1, 27.8], [-48.9, 24.9], [-55.2, 10.3], [-55.7, -6.5]];
const seg = (P, Q) => [...world(...P), ...world(...Q)].map(v => Math.round(v * 10) / 10);
const block = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map((p, i, r) => seg(p, r[(i + 1) % 4]));
export const CATTEDRALE = { name: 'Cattedrale', x: -456, z: 151, radius: 115, skipIds: ['w49750033'], walls: [...block(-40.2, -17.8, 19, 29), ...block(38.5, 46.5, -5.6, 5.6)], ...streamed(buildCattedrale) };
