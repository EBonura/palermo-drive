// The painters of the baked walls' texture array (src/walls/wall-tex.js): one 512 px layer per kind, drawn with canvas 2D and a seeded generator. No THREE and no game data, so the same file runs on the main thread and in a
// pool worker (src/walls/wall-task.js, which gives the worker a document that makes OffscreenCanvas, as src/workers/worker.js does for the buildings' atlas).
import { rng } from '../core/rng.js';


export const S = 512;
// layer order is part of the contract with src/walls/fences.js
export const LAYER = {
  w: { i: 0, pw: 4.0, ph: 3.0 },   // plaster with age stains: garden and parcel walls
  d: { i: 1, pw: 3.2, ph: 1.6 },   // dry-stone: stacked stones
  r: { i: 2, pw: 3.2, ph: 2.4 },   // retaining wall: rough rubble masonry in grey mortar
  c: { i: 3, pw: 3.6, ph: 2.7 },   // city wall: big tufa blocks
  j: { i: 4, pw: 3.0, ph: 1.5 },   // cast concrete, board marked, with panel seams
  h: { i: 5, pw: 2.4, ph: 2.4 },   // hedge: leafy clumps
  cap: { i: 6, pw: 2.0, ph: 2.0 }, // the top of a wall: coping stone
  x: { i: 7, pw: 4.0, ph: 3.0 },   // worn city wall: patched lime wash, torn posters and black-bordered notices, spray tags (long street walls, src/walls/fence-walls.js)
  p: { i: 8, pw: 4.0, ph: 3.0 },   // hoarding: corrugated sheet on posts, rust, pasted bills, tags
  n: { i: 9, pw: 4.0, ph: 3.0 },   // lime wash without a fallen patch: village, garden and parapet walls (src/walls/fence-walls.js), so not every plaster wall carries the same torn mark
  o: { i: 10, pw: 3.2, ph: 2.4 },  // old rubble wall grown over: moss in the joints, ivy hanging from the top, weeds (the lanes of the hills and the countryside, zw22)
  m: { i: 11, pw: 4.0, ph: 3.0 },  // old render gone grey and mossy: black algae runs from the top, moss, a curtain of ivy here and there
  t: { i: 12, pw: 4.8, ph: 3.6 },  // cast in place concrete of the tunnel cuttings and portals (src/roads/bridges.js, concreteMaterial): lifts of 1.2 m, an expansion joint every 4.8 m; its alpha is the streak mask
  v: { i: 13, pw: 4.0, ph: 3.0 },   // villa wall: a clipped hedge over a pale stone plinth (the garden walls of the villa quarters, src/walls/fence-walls.js villaWall): the top 1.5 m is the green, the rest the plinth
  u: { i: 14, pw: 4.0, ph: 3.0 },   // the same hedge on a cream plaster plinth
  k: { i: 16, pw: 3.2, ph: 3.2 },   // old rubble stone wall of the hills and lanes (outskirts pass): irregular grey and ochre fieldstones of mixed size in pale lime mortar, no courses, a few weeds at the foot only
  b: { i: 15, pw: 3.0, ph: 3.0 },   // the plot wall of the industrial estates (src/city/ind-zones.js, src/walls/fence-walls.js): cream precast block panels in courses, a white pilaster every 3 m with a capped top, a stained and weedy foot
};
export const N_LAYERS = 17;

// run `fn(x, y)` for the element at (x, y) of size (w, h) and for its copies across the edges of the tile, so the texture repeats without a seam
function wrap(x, y, w, h, fn) {
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const X = x + dx * S, Y = y + dy * S;
    if (X > S || Y > S || X + w < 0 || Y + h < 0) continue;
    fn(X, Y);
  }
}
const speckles = (g, r, n, cols, a = 1) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const s = 1 + r() * 2; g.fillStyle = cols[i % cols.length]; wrap(r() * S, r() * S, s, s, (X, Y) => g.fillRect(X, Y, s, s)); } };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const jit = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(v * k))));

// courses of stones: rows of height `rh` (metres, +-var), stones of width `sw` (+-var), colours from `pal`, joints in `joint`; `round` rounds the corners (px)
function courses(g, r, sx, sy, o) {
  g.fillStyle = o.joint; g.fillRect(0, 0, S, S);
  // row heights and stone widths are scaled to add up to exactly the tile, so the courses meet across the edges and the texture repeats without a seam
  const fit = (list) => { const t = list.reduce((a, v) => a + v, 0); return list.map(v => v * S / t); };
  const rows = []; let tot = 0; while (tot < S) { const v = o.rh * (1 + (r() - 0.5) * o.rv) * sy; rows.push(v); tot += v; }
  if (tot - S > rows[rows.length - 1] * 0.5) { rows.pop(); }
  let y = 0;
  for (const rh of fit(rows)) {
    const ws = []; let t = 0; while (t < S) { const v = o.sw * (1 + (r() - 0.5) * o.sv) * sx; ws.push(v); t += v; }
    if (t - S > ws[ws.length - 1] * 0.5) ws.pop();
    let x = 0;
    for (const sw of fit(ws)) {
      const k = 0.88 + r() * 0.24, c = jit(o.pal[(r() * o.pal.length) | 0], k), gap = o.gap;
      wrap(x, y, sw, rh, (X, Y) => {
        g.fillStyle = rgba(c, 1);
        g.beginPath(); if (g.roundRect) g.roundRect(X + gap, Y + gap, sw - 2 * gap, rh - 2 * gap, o.round); else g.rect(X + gap, Y + gap, sw - 2 * gap, rh - 2 * gap); g.fill();
        g.fillStyle = 'rgba(255,255,245,0.16)'; g.fillRect(X + gap + 1, Y + gap, sw - 2 * gap - 2, 2);          // the lit top edge
        g.fillStyle = 'rgba(30,24,16,0.20)'; g.fillRect(X + gap + 1, Y + rh - gap - 3, sw - 2 * gap - 2, 3);      // the shadow under it
        if (o.pits) for (let q = 0; q < o.pits; q++) { g.fillStyle = 'rgba(40,32,22,0.28)'; const px = X + gap + r() * (sw - 2 * gap), py = Y + gap + r() * (rh - 2 * gap), pr = 1 + r() * 2.2; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill(); }
      });
      x += sw;
    }
    y += rh;
  }
}

// growth on old walls: leaves (ivy) in curtains hanging from the top of the wall (y 0 of the layer is the wall top), moss in patches, tufts of weeds
const LEAF = [[58, 82, 38], [78, 104, 50], [46, 64, 30], [96, 120, 62], [66, 92, 44], [112, 130, 70]];
function leaf(g, r, x, y, sz, a = 0.95) {
  const c = jit(LEAF[(r() * LEAF.length) | 0], 0.85 + r() * 0.3), w = sz * (0.8 + r() * 0.5), h = sz * (0.55 + r() * 0.3), ang = r() * 6.28;
  wrap(x - w, y - w, 2 * w, 2 * w, (X, Y) => { g.save(); g.translate(X + w, Y + w); g.rotate(ang); g.fillStyle = rgba(c, a); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(16,24,10,0.3)'; g.fillRect(-w * 0.7, -0.5, w * 1.4, 1); g.restore(); });
}
function ivy(g, r, sx, sy, n, maxLen) {   // n curtains, each 0.3 to 1.1 m wide, hanging 0.25 m to maxLen m, thinning out downwards; a leafy fringe along the top
  for (let x = 0; x < S; x += 2) { const d = (0.04 + r() * 0.12) * sy; for (let k = 0; k < 3; k++) if (r() < 0.75) leaf(g, r, x + r() * 4, r() * d, 4 + r() * 4); }
  for (let i = 0; i < n; i++) {
    const cx = r() * S, w = (0.3 + r() * 0.8) * sx, len = (0.25 + r() * (maxLen - 0.25)) * sy;
    g.strokeStyle = 'rgba(52,44,30,0.5)'; g.lineWidth = 1.3;   // the stems
    for (let k = 0; k < 4; k++) { let x = cx + (r() - 0.5) * w, y = 0; g.beginPath(); g.moveTo(x, y); while (y < len) { x += (r() - 0.5) * 6; y += 8 + r() * 10; g.lineTo(x, y); } g.stroke(); }
    const m = Math.round(w * len / 22);
    for (let k = 0; k < m; k++) { const t = Math.pow(r(), 1.6), y = t * len, x = cx + (r() - 0.5) * w * (1 - 0.45 * t); leaf(g, r, x, y, 4 + r() * 4 * (1 - 0.4 * t)); }
  }
}
function moss(g, r, n, y0, y1, a0) {   // soft green patches between y0 and y1 (fractions of the layer height)
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = (y0 + r() * (y1 - y0)) * S, rx = 6 + r() * 26, ry = 4 + r() * 14, c = r() < 0.5 ? [82, 100, 50] : r() < 0.5 ? [64, 78, 40] : [110, 120, 62];
    wrap(x - rx, y - ry, 2 * rx, 2 * ry, (X, Y) => { const gr = g.createRadialGradient(X + rx, Y + ry, 1, X + rx, Y + ry, rx); gr.addColorStop(0, rgba(c, a0 + r() * 0.25)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.ellipse(X + rx, Y + ry, rx, ry, r() * 3, 0, 7); g.fill(); });
  }
}
function weeds(g, r, sx, sy, n, y0) {   // tufts of grass and weeds, low on the wall (below y0 m from the top) and in its cracks
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = (y0 + r() * (S / sy - y0)) * sy, k = 5 + ((r() * 7) | 0), hgt = (0.08 + r() * 0.2) * sy;
    g.lineWidth = 1.6; g.lineCap = 'round';
    for (let q = 0; q < k; q++) { const c = jit(LEAF[(r() * LEAF.length) | 0], 1.05 + r() * 0.25), ang = -Math.PI / 2 + (r() - 0.5) * 1.6, l = hgt * (0.5 + r() * 0.6); g.strokeStyle = rgba(c, 0.9); wrap(x - l, y - l, 2 * l, 2 * l, (X, Y) => { g.beginPath(); g.moveTo(X + l, Y + l); g.quadraticCurveTo(X + l + Math.cos(ang) * l * 0.5, Y + l + Math.sin(ang) * l * 0.6, X + l + Math.cos(ang) * l, Y + l + Math.sin(ang) * l); g.stroke(); }); }
    if (r() < 0.4) for (let q = 0; q < 5; q++) leaf(g, r, x + (r() - 0.5) * 14, y - r() * hgt * 0.6, 3 + r() * 3);
  }
  g.lineCap = 'butt';
}

// A villa garden wall (Mapillary, Via Mattei, Via Saline, Via Apollo, Viale Venere): a clipped hedge 1.5 m deep from the wall top (y 0), dense and flat faced, in three or four greens with the odd bougainvillea splash,
// over a pale plinth: rough blocks of tufa and grey limestone, or cream plaster. The vertex colour is near white; the cap (src/walls/fences.js) is the hedge layer's leaves in green.
function hedgeWall(g, r, sx, sy, plinth) {
  const edge = 1.5 * sy, rag = x => edge + (Math.sin(x / S * 6.283 * 3) * 0.1 + Math.sin(x / S * 6.283 * 8 + 1) * 0.06) * sy;
  if (plinth === 'stone') {
    courses(g, r, sx, sy, { joint: '#aaa28e', rh: 0.26, rv: 0.8, sw: 0.5, sv: 1.1, gap: 1.6, round: 3, pits: 4, pal: [[228, 218, 190], [216, 204, 174], [234, 226, 202], [208, 200, 178], [196, 194, 184], [184, 182, 172], [222, 210, 180], [206, 192, 160]] });
    moss(g, r, 30, 0.6, 1.0, 0.18);
  } else {
    g.fillStyle = '#e8e0c8'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S, rx = 30 + r() * 80, ry = 20 + r() * 50, c = r() < 0.5 ? rgba([140, 120, 84], 0.03 + r() * 0.04) : rgba([255, 252, 238], 0.05 + r() * 0.06); wrap(x - rx, y - ry, 2 * rx, 2 * ry, (X, Y) => { g.fillStyle = c; g.beginPath(); g.ellipse(X + rx, Y + ry, rx, ry, r() * 3, 0, 7); g.fill(); }); }
    g.fillStyle = 'rgba(110,100,80,0.28)'; g.fillRect(0, S - 0.22 * sy, S, 0.22 * sy);   // the damp, dirty foot
    g.strokeStyle = 'rgba(60,50,38,0.35)'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { let x = r() * S, y = edge + r() * (S - edge) * 0.7; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 8; y += 6 + r() * 12; g.lineTo(x, y); } g.stroke(); }
  }
  g.fillStyle = '#3f5a2c'; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= S; x += 8) g.lineTo(x, rag(x) + 5); g.lineTo(S, 0); g.closePath(); g.fill();   // the dark body of the hedge
  const tones = [[104, 140, 66], [78, 112, 52], [122, 154, 76], [60, 92, 44], [138, 164, 86], [88, 124, 56], [70, 104, 60]];
  for (let i = 0; i < 3400; i++) {
    const x = r() * S, y = r() * (edge + 0.1 * sy), w = 4 + r() * 6, h = 2.5 + r() * 3.5, a = r() * 6.28;
    if (y > rag(x)) continue;
    const c = jit(tones[(r() * tones.length) | 0], 0.88 + r() * 0.24);
    wrap(x - w, y - w, 2 * w, 2 * w, (X, Y) => { g.save(); g.translate(X + w, Y + w); g.rotate(a); g.fillStyle = rgba(c, 0.98); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill(); g.restore(); });
  }
  for (let i = 0; i < 10; i++) {   // bougainvillea: a few splashes, each a cluster of small papery bracts
    const cx = r() * S, cy = r() * edge * 0.85, n = 14 + ((r() * 16) | 0), c = r() < 0.7 ? [200, 56, 122] : r() < 0.5 ? [222, 118, 150] : [226, 140, 60];
    for (let k = 0; k < n; k++) { const x = cx + (r() - 0.5) * 34, y = cy + (r() - 0.5) * 22, rr = 2 + r() * 2.6; wrap(x - rr, y - rr, 2 * rr, 2 * rr, (X, Y) => { g.fillStyle = rgba(jit(c, 0.9 + r() * 0.2), 0.95); g.beginPath(); g.arc(X + rr, Y + rr, rr, 0, 7); g.fill(); }); }
  }
  for (let x = 0; x < S; x += 5) { const e = rag(x), n = 1 + ((r() * 2) | 0); for (let k = 0; k < n; k++) leaf(g, r, x + r() * 5, e + (r() - 0.55) * 0.1 * sy, 3 + r() * 3); }   // the fringe where the green meets the plinth
  const sh = g.createLinearGradient(0, rag(S / 2), 0, rag(S / 2) + 0.3 * sy); sh.addColorStop(0, 'rgba(20,28,12,0.32)'); sh.addColorStop(1, 'rgba(20,28,12,0)'); g.fillStyle = sh; g.fillRect(0, rag(S / 2) + 2, S, 0.3 * sy);   // the shade under the hedge
  weeds(g, r, sx, sy, 6, 2.3);
  speckles(g, r, 2200, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.07)']);
}

// fieldstone: angular stones of very mixed size packed tight on the tile (toroidal, so it repeats), grey-brown, a little dark mortar between; y 0 is the wall top, which carries a dark stained band
// and weathering streaks running down. Photo: Mapillary 487438122502598 (Baida lane), small angular stones and larger blocks, tan-grey, plaster patches, dark under the top.
function fieldstone(g, r, sx, sy) {
  g.fillStyle = '#78756a'; g.fillRect(0, 0, S, S);
  const placed = [], tor = (a, b) => { let d = Math.abs(a - b); return d > S / 2 ? S - d : d; };
  const classes = [[0.13, 200], [0.09, 900], [0.065, 4000], [0.045, 8000], [0.03, 9000], [0.022, 9000]];   // [mean radius in metres, tries]
  for (const [rm, tries] of classes) for (let t = 0; t < tries; t++) {
    const rad = rm * sx * (0.7 + r() * 0.6), x = r() * S, y = r() * S, sq = 0.55 + r() * 0.35;
    let ok = true;
    for (const q of placed) { if (Math.hypot(tor(x, q.x), tor(y, q.y) / 0.72) < (rad + q.rad) * 0.8) { ok = false; break; } }
    if (ok) placed.push({ x, y, rad, sq, rot: (r() - 0.5) * 0.6 });
  }
  const pal = [[152, 148, 140], [136, 133, 126], [160, 152, 138], [122, 120, 114], [146, 143, 136], [168, 160, 146], [110, 108, 102], [156, 148, 134]];
  for (const q of placed) {
    const n = 5 + ((r() * 3) | 0), pts = [], c = jit(pal[(r() * pal.length) | 0], 0.88 + r() * 0.24), a0 = r() * 6.28;
    for (let i = 0; i < n; i++) { const a = a0 + (i + (r() - 0.5) * 0.45) / n * 6.283, rr = q.rad * (0.72 + r() * 0.5); pts.push([Math.cos(a) * rr, Math.sin(a) * rr * q.sq]); }
    const cs = Math.cos(q.rot), sn = Math.sin(q.rot);
    wrap(q.x - q.rad * 1.3, q.y - q.rad * 1.3, 2.6 * q.rad, 2.6 * q.rad, (X, Y) => {
      const path = (dx, dy) => { g.beginPath(); pts.forEach((p, i) => { const px = X + p[0] * cs - p[1] * sn + dx, py = Y + p[0] * sn + p[1] * cs + dy; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); };
      path(1, 1.5); g.fillStyle = 'rgba(30,26,18,0.35)'; g.fill();
      path(0, 0); g.fillStyle = rgba(c, 1); g.fill();
      path(0, 0); g.save(); g.clip(); const gr = g.createLinearGradient(X - q.rad, Y - q.rad, X + q.rad, Y + q.rad); gr.addColorStop(0, 'rgba(255,250,235,0.16)'); gr.addColorStop(0.55, 'rgba(255,250,235,0)'); gr.addColorStop(1, 'rgba(30,24,16,0.2)'); g.fillStyle = gr; g.fillRect(X - q.rad * 1.3, Y - q.rad * 1.3, 2.6 * q.rad, 2.6 * q.rad); g.restore();
    });
  }
  for (let i = 0; i < 18; i++) { const x = r() * S, w = (0.05 + r() * 0.2) * sx, len = (0.6 + r() * 1.6) * sy;   // weathering streaks from the top
    wrap(x, 0, w, len, (X, Y) => { const gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, 'rgba(30,26,18,0.13)'); gr.addColorStop(1, 'rgba(30,26,18,0)'); g.fillStyle = gr; g.fillRect(X, 0, w, len); }); }
  const band = g.createLinearGradient(0, 0, 0, 0.55 * sy); band.addColorStop(0, 'rgba(28,24,16,0.34)'); band.addColorStop(1, 'rgba(28,24,16,0)'); g.fillStyle = band; g.fillRect(0, 0, S, 0.55 * sy);   // the stained top
  weeds(g, r, sx, sy, 4, 2.3);
  speckles(g, r, 4000, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)']);
}

const PAINT = {
  k(g, r, sx, sy) { fieldstone(g, r, sx, sy); },
  w(g, r, sx, sy, clean) {   // plaster: pale lime wash, soft mottling, rain streaks, damp, a patch where the plaster has fallen, hairline cracks
    g.fillStyle = '#ece6d7'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) { const x = r() * S, y = r() * S, rx = 40 + r() * 90, ry = 30 + r() * 70, c = r() < 0.6 ? rgba([125, 104, 72], 0.015 + r() * 0.03) : rgba([255, 252, 240], 0.03 + r() * 0.05); wrap(x - rx, y - ry, 2 * rx, 2 * ry, (X, Y) => { g.fillStyle = c; g.beginPath(); g.ellipse(X + rx, Y + ry, rx, ry, r() * 3, 0, 7); g.fill(); }); }
    for (let i = 0; i < 44; i++) {   // rain streaks run down from a ledge or a crack
      const x = r() * S, y = r() * S * 0.55, len = (0.4 + r() * 1.4) * sy, w = (0.015 + r() * 0.05) * sx, a = 0.04 + r() * 0.09;
      wrap(x, y, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, rgba([98, 82, 58], a)); gr.addColorStop(1, rgba([98, 82, 58], 0)); g.fillStyle = gr; g.fillRect(X, Y, w, len); });
    }
    // places where the plaster has come off, each different: a few big and shallow ones at the damp foot or under the coping, several small ones, a tonal spread of the stone under
    // (grey, ochre, tufa), a ragged edge with a lip of render, a shadow along its top. The old three identical tan patches repeated every 4 m as a stamp.
    const stones = [[176, 164, 140], [190, 170, 126], [162, 156, 146], [196, 178, 142], [150, 142, 128]];
    for (let i = 0; i < (clean ? 0 : 4); i++) {   // [texround2] was 9 (three big and six small): the same nine marks came back every 4 m; two shallow ones and two small remain, the soft stains below carry the variation
      const big = i < 2, w = (big ? 0.5 + r() * 0.7 : 0.12 + r() * 0.3) * sx, h = (big ? 0.3 + r() * 0.35 : 0.1 + r() * 0.22) * sy, x = r() * S, y = big ? (r() < 0.5 ? S * (0.72 + r() * 0.2) : r() * S * 0.2) : r() * S, sc = stones[(r() * stones.length) | 0];
      wrap(x, y, w, h, (X, Y) => {
        g.save(); g.beginPath(); const m = 14; for (let q = 0; q < m; q++) { const a = q / m * 6.283, rr = 0.62 + r() * 0.38; g[q ? 'lineTo' : 'moveTo'](X + w / 2 + Math.cos(a) * w / 2 * rr, Y + h / 2 + Math.sin(a) * h / 2 * rr); } g.closePath(); g.clip();
        g.fillStyle = rgba(sc, 0.82); g.fillRect(X - 2, Y - 2, w + 4, h + 4);
        const rr2 = rng(Math.floor(X * 7 + Y * 3)); for (let q = 0; q < 18; q++) { g.fillStyle = rgba(jit(sc, 0.78 + rr2() * 0.4), 0.75); g.fillRect(X + rr2() * w, Y + rr2() * h, 3 + rr2() * 9, 2 + rr2() * 5); }
        const sh = g.createLinearGradient(X, Y, X + w * 0.3, Y + h * 0.5); sh.addColorStop(0, 'rgba(30,24,16,0.5)'); sh.addColorStop(1, 'rgba(30,24,16,0)'); g.fillStyle = sh; g.fillRect(X - 2, Y - 2, w + 4, h + 4);
        g.restore();
        g.beginPath(); for (let q = 0; q < 14; q++) { const a = q / 14 * 6.283, rr = 0.62 + r() * 0.38; g[q ? 'lineTo' : 'moveTo'](X + w / 2 + Math.cos(a) * w / 2 * rr, Y + h / 2 + Math.sin(a) * h / 2 * rr); } g.closePath();
        g.strokeStyle = 'rgba(255,252,238,0.2)'; g.lineWidth = 2; g.stroke();
      });
    }
    for (let i = 0; i < 9; i++) {   // large soft stains: damp, soot, a fresher wash: tonal variation across the tile so no stretch of wall is one colour
      const x = r() * S, y = r() * S, rad = 70 + r() * 110, k = r(), c = k < 0.4 ? '96,82,60' : k < 0.7 ? '255,250,236' : '150,110,78', a = 0.04 + r() * 0.07;
      wrap(x - rad, y - rad, 2 * rad, 2 * rad, (X, Y) => { const gr = g.createRadialGradient(X, Y, 1, X, Y, rad); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(X - rad, Y - rad, 2 * rad, 2 * rad); });
    }
    g.strokeStyle = 'rgba(70,60,48,0.45)'; g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 16; y += 6 + r() * 18; g.lineTo(x, y); } g.stroke(); }
    speckles(g, r, 5200, ['rgba(80,66,46,0.10)', 'rgba(255,255,248,0.10)', 'rgba(110,95,70,0.08)']);
  },
  n(g, r, sx, sy) { PAINT.w(g, r, sx, sy, true); },   // the same lime wash, stains and hairline cracks, no fallen patch
  d(g, r, sx, sy) {   // dry-stone: irregular stones stacked without mortar, dark gaps, a little moss
    courses(g, r, sx, sy, { joint: '#3d372e', rh: 0.27, rv: 0.85, sw: 0.62, sv: 1.1, gap: 3.5, round: 13, pits: 3, pal: [[170, 162, 142], [186, 176, 152], [150, 144, 128], [196, 184, 158], [160, 152, 134]] });
    for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, rr = 3 + r() * 9; wrap(x - rr, y - rr, 2 * rr, 2 * rr, (X, Y) => { g.fillStyle = rgba([86, 100, 56], 0.18 + r() * 0.2); g.beginPath(); g.ellipse(X, Y, rr, rr * 0.6, r() * 3, 0, 7); g.fill(); }); }
    speckles(g, r, 2500, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.09)']);
  },
  r(g, r, sx, sy) {   // retaining wall: small rough rubble in pale grey mortar, darker at the damp foot of the tile
    courses(g, r, sx, sy, { joint: '#9a9484', rh: 0.17, rv: 0.6, sw: 0.3, sv: 0.8, gap: 2.4, round: 4, pits: 2, pal: [[142, 136, 122], [158, 150, 132], [126, 122, 110], [168, 158, 136], [136, 130, 118]] });
    for (let i = 0; i < 30; i++) { const x = r() * S, y = r() * S, w = (0.3 + r() * 0.9) * sx, a = 0.05 + r() * 0.1; wrap(x, y, w, S * 0.3, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + S * 0.3); gr.addColorStop(0, rgba([40, 36, 28], a)); gr.addColorStop(1, rgba([40, 36, 28], 0)); g.fillStyle = gr; g.fillRect(X, Y, w * 0.2, S * 0.3); }); }
    speckles(g, r, 3000, ['rgba(0,0,0,0.11)', 'rgba(255,255,255,0.08)']);
  },
  c(g, r, sx, sy) {   // city wall: big tufa blocks in running bond, honey colour, pitted, the odd repaired block
    courses(g, r, sx, sy, { joint: '#8d7b55', rh: 0.675, rv: 0.04, sw: 1.2, sv: 0.12, gap: 3.5, round: 5, pits: 22, pal: [[236, 220, 176], [226, 208, 162], [242, 228, 186], [218, 198, 152], [230, 214, 168]] });
    for (let i = 0; i < 26; i++) { const x = r() * S, w = (0.02 + r() * 0.05) * sx, len = (0.6 + r() * 1.4) * sy, y = r() * S; wrap(x, y, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, 'rgba(70,56,34,0.16)'); gr.addColorStop(1, 'rgba(70,56,34,0)'); g.fillStyle = gr; g.fillRect(X, Y, w, len); }); }
    speckles(g, r, 4000, ['rgba(0,0,0,0.10)', 'rgba(255,250,230,0.10)']);
  },
  j(g, r, sx, sy) {   // cast concrete: board marks, panel seams every 1.5 m, tie holes, stains
    g.fillStyle = '#c4c1b6'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 0.15 * sy) { g.fillStyle = `rgba(${r() < 0.5 ? '60,58,52' : '255,255,250'},${0.03 + r() * 0.05})`; g.fillRect(0, y, S, 0.15 * sy * (0.4 + r() * 0.5)); }
    for (let x = 0; x < S; x += 1.5 * sx) { g.fillStyle = 'rgba(40,38,34,0.38)'; g.fillRect(x, 0, 2.5, S); g.fillStyle = 'rgba(255,255,250,0.2)'; g.fillRect(x + 2.5, 0, 1.5, S); }
    for (let x = 0.75 * sx; x < S; x += 1.5 * sx) for (const yy of [0.35, 1.1]) { g.fillStyle = 'rgba(40,38,34,0.5)'; g.beginPath(); g.arc(x, yy * sy, 3.2, 0, 7); g.fill(); g.fillStyle = 'rgba(120,70,40,0.25)'; g.fillRect(x - 1, yy * sy + 2, 2, 0.2 * sy); }
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S * 0.7, len = (0.2 + r() * 0.7) * sy, w = (0.02 + r() * 0.05) * sx, a = 0.04 + r() * 0.09; wrap(x, y, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, rgba([60, 56, 48], a)); gr.addColorStop(1, rgba([60, 56, 48], 0)); g.fillStyle = gr; g.fillRect(X, Y, w, len); }); }
    speckles(g, r, 6000, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.10)']);
  },
  h(g, r, sx, sy) {   // clipped hedge: dense small leaves in clumps, dark between the clumps; near neutral so the vertex green colours it
    g.fillStyle = '#6c7a58'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S, rr = 24 + r() * 46; wrap(x - rr, y - rr, 2 * rr, 2 * rr, (X, Y) => { g.fillStyle = rgba([r() < 0.5 ? 54 : 90, r() < 0.5 ? 66 : 100, 44], 0.35); g.beginPath(); g.ellipse(X, Y, rr, rr * 0.8, r() * 3, 0, 7); g.fill(); }); }
    const tones = [[196, 210, 170], [172, 190, 146], [214, 226, 188], [150, 170, 126], [228, 236, 200], [120, 140, 100]];
    for (let i = 0; i < 2600; i++) {
      const x = r() * S, y = r() * S, w = 7 + r() * 11, h = 4 + r() * 6, a = r() * 6.28, c = jit(tones[(r() * tones.length) | 0], 0.9 + r() * 0.2);
      wrap(x - w, y - w, 2 * w, 2 * w, (X, Y) => { g.save(); g.translate(X, Y); g.rotate(a); g.fillStyle = rgba(c, 0.95); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(20,28,12,0.28)'; g.fillRect(-w * 0.6, -0.5, w * 1.2, 1); g.restore(); });
    }
    for (let i = 0; i < 160; i++) { const x = r() * S, y = r() * S, rr = 4 + r() * 10; wrap(x - rr, y - rr, 2 * rr, 2 * rr, (X, Y) => { g.fillStyle = 'rgba(22,34,14,0.38)'; g.beginPath(); g.ellipse(X, Y, rr, rr * 0.6, r() * 3, 0, 7); g.fill(); }); }
  },
  x(g, r, sx, sy) {   // a worn street wall: the lime wash gone patchy, repairs in other washes, a band of torn posters and death notices at hand height, spray tags
    g.fillStyle = '#e6dfcf'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S, rx = 30 + r() * 80, ry = 24 + r() * 60, c = r() < 0.6 ? rgba([125, 104, 72], 0.02 + r() * 0.04) : rgba([255, 252, 240], 0.03 + r() * 0.05); wrap(x - rx, y - ry, 2 * rx, 2 * ry, (X, Y) => { g.fillStyle = c; g.beginPath(); g.ellipse(X + rx, Y + ry, rx, ry, r() * 3, 0, 7); g.fill(); }); }
    const tones = [[212, 198, 168], [198, 198, 188], [226, 204, 194], [200, 184, 158], [188, 178, 160], [222, 214, 190]];
    for (let i = 0; i < 7; i++) {   // repair patches: ragged rectangles of a slightly different wash, a darker edge
      const w = (0.4 + r() * 1.1) * sx, h = (0.3 + r() * 0.8) * sy, x = r() * S, y = r() * S, c = tones[(r() * tones.length) | 0];
      wrap(x, y, w, h, (X, Y) => { g.beginPath(); g.moveTo(X, Y); for (let q = 1; q <= 6; q++) g.lineTo(X + w * q / 6, Y + (r() - 0.5) * 5); for (let q = 1; q <= 5; q++) g.lineTo(X + w + (r() - 0.5) * 5, Y + h * q / 5); for (let q = 5; q >= 0; q--) g.lineTo(X + w * q / 6, Y + h + (r() - 0.5) * 5); for (let q = 4; q >= 1; q--) g.lineTo(X + (r() - 0.5) * 5, Y + h * q / 5); g.closePath(); g.fillStyle = rgba(c, 0.85); g.fill(); g.strokeStyle = 'rgba(80,66,48,0.35)'; g.lineWidth = 1.2; g.stroke(); });
    }
    for (let i = 0; i < 34; i++) {   // rain streaks
      const x = r() * S, y = r() * S * 0.55, len = (0.4 + r() * 1.4) * sy, w = (0.015 + r() * 0.05) * sx, a = 0.05 + r() * 0.1;
      wrap(x, y, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, rgba([98, 82, 58], a)); gr.addColorStop(1, rgba([98, 82, 58], 0)); g.fillStyle = gr; g.fillRect(X, Y, w, len); });
    }
    // posters: pasted over one another along a band 0.5 to 1.5 m below the top; an off-white bill, a yellow one, a red one, a blue one, and the black-bordered death notice
    const pal = [[238, 236, 226], [232, 206, 90], [208, 74, 64], [112, 150, 204], [240, 168, 90], [244, 244, 238], [226, 226, 220], [238, 236, 226]];
    let px = r() * 0.3 * sx;
    while (px < S - 0.2 * sx) {
      const pw = (0.45 + r() * 0.5) * sx, ph = (0.6 + r() * 0.6) * sy, py = (0.4 + r() * 0.45) * sy, notice = r() < 0.22, c = notice ? [244, 244, 238] : pal[(r() * pal.length) | 0];
      wrap(px, py, pw, ph, (X, Y) => {
        g.fillStyle = 'rgba(40,34,26,0.25)'; g.fillRect(X + 2, Y + 2, pw, ph);   // its shadow
        g.fillStyle = rgba(c, 1); g.fillRect(X, Y, pw, ph);
        if (notice) { g.strokeStyle = '#1c1b1a'; g.lineWidth = 3; g.strokeRect(X + 3, Y + 3, pw - 6, ph - 6); g.fillStyle = '#1c1b1a'; g.fillRect(X + pw * 0.38, Y + ph * 0.12, pw * 0.24, ph * 0.1); }   // the cross
        else { g.fillStyle = rgba(jit(c, 0.62), 0.9); g.fillRect(X + pw * 0.08, Y + ph * 0.08, pw * 0.84, ph * (0.18 + r() * 0.2)); }   // the headline
        for (let q = 0; q < 6; q++) { g.fillStyle = 'rgba(30,28,26,0.55)'; g.fillRect(X + pw * 0.1, Y + ph * (0.5 + q * 0.07), pw * (0.4 + r() * 0.45), 1.6); }   // lines of print
        if (r() < 0.7) { g.fillStyle = rgba([232, 224, 206], 1); g.beginPath(); const t = (0.15 + r() * 0.3) * Math.min(pw, ph); const c0 = r() < 0.5; g.moveTo(X + (c0 ? 0 : pw), Y + ph); g.lineTo(X + (c0 ? t : pw - t), Y + ph); g.lineTo(X + (c0 ? 0 : pw), Y + ph - t); g.fill(); }   // a torn corner, the wall showing
        g.strokeStyle = 'rgba(30,26,20,0.35)'; g.lineWidth = 1; g.strokeRect(X, Y, pw, ph);
      });
      px += pw * (r() < 0.4 ? 0.75 : 1.0) + (0.05 + r() * 0.9) * sx;
    }
    for (let i = 0; i < 4; i++) {   // spray tags: a loose scrawl and a stroke, low on the wall
      let x = r() * S, y = (1.1 + r() * 1.5) * sy; const col = ['rgba(20,20,22,0.85)', 'rgba(30,60,140,0.8)', 'rgba(170,30,30,0.8)', 'rgba(20,20,22,0.85)'][i];
      g.strokeStyle = col; g.lineWidth = 3 + r() * 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 9; k++) { x += (r() - 0.35) * 26; y += (r() - 0.5) * 34; g.lineTo(x, y); }
      g.stroke();
    }
    g.lineCap = 'butt';
    speckles(g, r, 5000, ['rgba(80,66,46,0.10)', 'rgba(255,255,248,0.10)', 'rgba(110,95,70,0.08)']);
  },
  p(g, r, sx, sy) {   // hoarding: corrugated sheets (2 m wide) on dark posts, bolts and rust runs, a grid of pasted bills, a tag, dirt at the foot; near neutral so the vertex colour is the paint
    g.fillStyle = '#c8c6c0'; g.fillRect(0, 0, S, S);
    const rib = 0.1 * sx;
    for (let x = 0; x < S; x += rib) { g.fillStyle = 'rgba(255,255,250,0.18)'; g.fillRect(x, 0, rib * 0.35, S); g.fillStyle = 'rgba(30,28,24,0.2)'; g.fillRect(x + rib * 0.55, 0, rib * 0.4, S); }
    for (let i = 0; i < 30; i++) { const x = r() * S, y = r() * S, rx = 20 + r() * 70, ry = 20 + r() * 60; wrap(x - rx, y - ry, 2 * rx, 2 * ry, (X, Y) => { g.fillStyle = r() < 0.5 ? rgba([40, 34, 26], 0.05 + r() * 0.06) : rgba([255, 255, 248], 0.05 + r() * 0.06); g.beginPath(); g.ellipse(X + rx, Y + ry, rx, ry, r() * 3, 0, 7); g.fill(); }); }
    for (let x = 0; x < S; x += 2.0 * sx) {   // the posts every 2 m, the bolts down them
      g.fillStyle = 'rgba(36,34,30,0.8)'; g.fillRect(x - 0.05 * sx, 0, 0.1 * sx, S);
      for (const yy of [0.2, 1.0, 1.8, 2.6]) { g.fillStyle = 'rgba(20,18,16,0.7)'; g.beginPath(); g.arc(x + 0.12 * sx, yy * sy, 2.6, 0, 7); g.fill(); const gr = g.createLinearGradient(0, yy * sy, 0, yy * sy + 0.5 * sy); gr.addColorStop(0, 'rgba(140,70,30,0.45)'); gr.addColorStop(1, 'rgba(140,70,30,0)'); g.fillStyle = gr; g.fillRect(x + 0.1 * sx, yy * sy, 4, 0.5 * sy); }
    }
    for (let i = 0; i < 18; i++) { const x = r() * S, y = r() * S * 0.6, len = (0.3 + r() * 1.2) * sy, w = (0.02 + r() * 0.06) * sx; wrap(x, y, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, 'rgba(130,66,32,0.4)'); gr.addColorStop(1, 'rgba(130,66,32,0)'); g.fillStyle = gr; g.fillRect(X, Y, w, len); }); }
    // a run of identical pasted bills along one sheet, hand high, with a gap where one was torn off
    const bx = (r() < 0.5 ? 0.15 : 2.15) * sx, bw = 0.42 * sx, bh = 0.62 * sy, col = [[238, 234, 222], [238, 234, 222], [236, 224, 176], [228, 196, 184], [204, 216, 226]][(r() * 5) | 0];   // paper, not paint
    for (let k = 0; k < 4; k++) {
      if (k === 2 && r() < 0.6) continue;
      const X = bx + k * (bw + 0.02 * sx), Y = 0.9 * sy;
      g.fillStyle = rgba(col, 1); g.fillRect(X, Y, bw, bh); g.fillStyle = rgba(jit(col, 0.8), 0.9); g.fillRect(X + 3, Y + 3, bw - 6, bh * 0.3);
      for (let q = 0; q < 5; q++) { g.fillStyle = 'rgba(30,28,26,0.5)'; g.fillRect(X + 5, Y + bh * (0.45 + q * 0.09), bw * (0.4 + r() * 0.45), 1.5); }
      g.strokeStyle = 'rgba(30,26,20,0.35)'; g.strokeRect(X, Y, bw, bh);
    }
    let x = r() * S, y = (1.9 + r() * 0.8) * sy; g.strokeStyle = 'rgba(20,20,22,0.8)'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.3) * 24; y += (r() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke(); g.lineCap = 'butt';
    const gr = g.createLinearGradient(0, S * 0.8, 0, S); gr.addColorStop(0, 'rgba(60,50,38,0)'); gr.addColorStop(1, 'rgba(60,50,38,0.3)'); g.fillStyle = gr; g.fillRect(0, S * 0.8, S, S * 0.2);
    speckles(g, r, 4000, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.10)']);
  },
  o(g, r, sx, sy) {   // old rubble grown over: weathered stones in dark mortar, moss in the joints and over the lower stones, ivy hanging from the top, weeds in the cracks
    courses(g, r, sx, sy, { joint: '#6f6a5c', rh: 0.21, rv: 0.75, sw: 0.4, sv: 1.0, gap: 2.8, round: 7, pits: 2, pal: [[168, 160, 140], [184, 172, 148], [150, 146, 132], [190, 180, 156], [158, 150, 128], [140, 138, 126]] });
    for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S * 0.5, w = (0.1 + r() * 0.5) * sx, len = (0.5 + r() * 1.5) * sy, a = 0.06 + r() * 0.12; wrap(x, y, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, rgba([36, 38, 28], a)); gr.addColorStop(1, rgba([36, 38, 28], 0)); g.fillStyle = gr; g.fillRect(X, Y, w, len); }); }
    moss(g, r, 120, 0.05, 1.0, 0.3);
    moss(g, r, 90, 0.4, 1.0, 0.35);
    weeds(g, r, sx, sy, 26, 0.6);
    ivy(g, r, sx, sy, 3, 1.5);
    speckles(g, r, 2500, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.07)', 'rgba(70,90,40,0.15)']);
  },
  m(g, r, sx, sy) {   // old render: the lime wash gone grey, black algae running from the top, moss and damp, an ivy curtain, weeds at the foot
    PAINT.w(g, r, sx, sy, true);
    g.fillStyle = 'rgba(128,124,108,0.32)'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { const x = r() * S, len = (0.3 + r() * 1.6) * sy, w = (0.04 + r() * 0.3) * sx, a = 0.08 + r() * 0.2; wrap(x, 0, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, rgba([34, 38, 30], a)); gr.addColorStop(1, rgba([34, 38, 30], 0)); g.fillStyle = gr; g.fillRect(X, Y, w, len); }); }
    for (let i = 0; i < 14; i++) { const x = r() * S, y = (0.3 + r() * 0.7) * S, rad = 50 + r() * 90; wrap(x - rad, y - rad, 2 * rad, 2 * rad, (X, Y) => { const gr = g.createRadialGradient(X, Y, 1, X, Y, rad); gr.addColorStop(0, 'rgba(60,66,44,0.22)'); gr.addColorStop(1, 'rgba(60,66,44,0)'); g.fillStyle = gr; g.fillRect(X - rad, Y - rad, 2 * rad, 2 * rad); }); }
    moss(g, r, 80, 0.3, 1.0, 0.25);
    weeds(g, r, sx, sy, 14, 0.8);
    ivy(g, r, sx, sy, 2, 1.8);
    speckles(g, r, 3000, ['rgba(0,0,0,0.10)', 'rgba(70,90,40,0.12)']);
  },
  b(g, r, sx, sy) {   // Via Pecoraino (Mapillary 06950399, 09472690, 21803980, 17760660, 01417714): the wall of a plot is cream concrete block, laid in courses, with white pilasters every 3 m that stand a little proud and run over the top; y 0 is the top
    g.fillStyle = '#e9e5d6'; g.fillRect(0, 0, S, S);
    const rows = 6, rh = S / rows;
    for (let k = 0; k < rows; k++) {   // courses: blocks of 0.5 m, each a shade of its own, joints in a darker cream
      for (let x = -((k & 1) * 0.25) * sx; x < S; x += 0.5 * sx) { const t = r(); g.fillStyle = t < 0.5 ? 'rgba(255,252,238,0.16)' : t < 0.85 ? 'rgba(120,108,80,0.07)' : 'rgba(110,100,76,0.15)'; g.fillRect(x + 1, k * rh + 1, 0.5 * sx - 2, rh - 2); }
      g.fillStyle = 'rgba(96,88,68,0.34)'; g.fillRect(0, k * rh, S, 2);
      for (let x = -((k & 1) * 0.25) * sx; x < S; x += 0.5 * sx) g.fillRect(x, k * rh, 1.5, rh);
    }
    for (let i = 0; i < 40; i++) { const x = r() * S, len = (0.3 + r() * 1.4) * sy, w = (0.03 + r() * 0.2) * sx, a = 0.04 + r() * 0.1; wrap(x, 0, w, len, (X, Y) => { const gr = g.createLinearGradient(0, Y, 0, Y + len); gr.addColorStop(0, rgba([70, 62, 44], a)); gr.addColorStop(1, rgba([70, 62, 44], 0)); g.fillStyle = gr; g.fillRect(X, Y, w, len); }); }
    const foot = g.createLinearGradient(0, S * 0.8, 0, S); foot.addColorStop(0, 'rgba(70,64,48,0)'); foot.addColorStop(1, 'rgba(70,64,48,0.34)'); g.fillStyle = foot; g.fillRect(0, S * 0.8, S, S * 0.2);   // dirt at the foot
    weeds(g, r, sx, sy, 8, 0.3);
    const pw = 0.34 * sx;   // the pilaster: white, a shadow edge on the right, a darker line where it meets the panel
    wrap(-pw / 2, 0, pw, S, (X, Y) => { g.fillStyle = '#ffffff'; g.fillRect(X, Y, pw, S); g.fillStyle = 'rgba(90,84,66,0.38)'; g.fillRect(X + pw - 4, Y, 4, S); g.fillStyle = 'rgba(90,84,66,0.35)'; g.fillRect(X, Y, 2, S); for (let y = rh; y < S; y += rh) { g.fillStyle = 'rgba(120,112,90,0.16)'; g.fillRect(X, y, pw, 1.5); } });
    speckles(g, r, 4000, ['rgba(0,0,0,0.09)', 'rgba(255,255,255,0.08)']);
  },
  v(g, r, sx, sy) { hedgeWall(g, r, sx, sy, 'stone'); },   // villa wall on a plinth of pale tufa and grey limestone blocks (src/walls/fence-walls.js villaWall): the top 1.5 m is clipped hedge
  u(g, r, sx, sy) { hedgeWall(g, r, sx, sy, 'plaster'); },  // the same hedge on a cream plaster plinth
  t(g, r, sx, sy) {   // cast in place concrete: y 0 of the layer is the top of a lift (bridges.js maps v to minus the metres above the wall's foot), three lifts of 1.2 m with board marks,
    // an expansion joint at x 0, formwork joints between, tie holes, cement mottling, a few rust runs and repairs. Height dependent dirt (streaks off the coping, the dirty foot, moss) is the shader's.
    g.fillStyle = '#dddbd5'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) {   // mottling: the pour, cement laitance, curing
      const x = r() * S, y = r() * S, rx = 30 + r() * 90, ry = 20 + r() * 50, c = r() < 0.55 ? [118, 110, 96] : r() < 0.6 ? [255, 252, 244] : [150, 140, 118], a = 0.025 + r() * 0.05;
      wrap(x - rx, y - ry, 2 * rx, 2 * ry, (X, Y) => { const gr = g.createRadialGradient(X + rx, Y + ry, 1, X + rx, Y + ry, rx); gr.addColorStop(0, rgba(c, a)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.ellipse(X + rx, Y + ry, rx, ry, r() * 3, 0, 7); g.fill(); });
    }
    const lift = 1.2 * sy;
    for (let y0 = 0; y0 < S - 1; y0 += lift) {   // board marks: planks 12 to 20 cm, each a shade off, a hairline between them
      let y = y0;
      while (y < y0 + lift - 4) {
        const h = Math.min((0.12 + r() * 0.08) * sy, y0 + lift - y), k = r();
        g.fillStyle = k < 0.5 ? rgba([70, 66, 58], 0.02 + r() * 0.04) : rgba([255, 255, 250], 0.03 + r() * 0.05); g.fillRect(0, y, S, h);
        g.fillStyle = 'rgba(60,56,50,0.07)'; g.fillRect(0, y + h - 1, S, 1);
        y += h;
      }
      // the lift joint: a groove and the grout that bled out under it
      g.fillStyle = 'rgba(46,42,36,0.30)'; g.fillRect(0, y0 - 1, S, 2); if (y0 === 0) g.fillRect(0, S - 1, S, 1);
      g.fillStyle = 'rgba(255,255,248,0.22)'; g.fillRect(0, y0 + 1.5, S, 1.5);
      const gr = g.createLinearGradient(0, y0 + 3, 0, y0 + 3 + 0.12 * sy); gr.addColorStop(0, 'rgba(70,64,54,0.12)'); gr.addColorStop(1, 'rgba(70,64,54,0)'); g.fillStyle = gr; g.fillRect(0, y0 + 3, S, 0.12 * sy);
      for (let x = 0.3 * sx; x < S; x += 0.6 * sx) for (const yy of [0.3, 0.9]) {   // tie holes, filled: a dark plug in a paler ring
        if (r() < 0.12) continue;
        const X = x + (r() - 0.5) * 3, Y = y0 + yy * sy;
        g.fillStyle = 'rgba(255,255,248,0.18)'; g.beginPath(); g.arc(X, Y, 4.2, 0, 7); g.fill();
        g.fillStyle = 'rgba(52,48,42,0.30)'; g.beginPath(); g.arc(X, Y, 2.2, 0, 7); g.fill();
        if (r() < 0.12) { const len = (0.15 + r() * 0.5) * sy, gr2 = g.createLinearGradient(0, Y, 0, Y + len); gr2.addColorStop(0, 'rgba(130,72,36,0.30)'); gr2.addColorStop(1, 'rgba(130,72,36,0)'); g.fillStyle = gr2; g.fillRect(X - 1.5, Y + 2, 3, len); }   // a rust run
      }
    }
    for (const [x, a, w] of [[0, 0.5, 3.5], [1.2, 0.1, 1.5], [2.4, 0.22, 2], [3.6, 0.1, 1.5]]) {   // the expansion joint (sealant), a formwork joint, the plywood panel seams
      const X = x * sx; g.fillStyle = `rgba(40,36,32,${a})`; wrap(X - w / 2, 0, w, S, (XX, YY) => g.fillRect(XX, YY, w, S));
      g.fillStyle = `rgba(255,255,248,${a * 0.45})`; wrap(X + w / 2, 0, 1.5, S, (XX, YY) => g.fillRect(XX, YY, 1.5, S));
    }
    for (let i = 0; i < 3; i++) {   // patch repairs and honeycombing along a lift joint: rougher, a shade darker or paler
      const w = (0.2 + r() * 0.6) * sx, h = (0.08 + r() * 0.2) * sy, x = r() * S, y = Math.floor(r() * 3) * lift + (r() < 0.5 ? -h * 0.6 : 2), c = r() < 0.5 ? [150, 144, 132] : [214, 210, 200];
      wrap(x, y, w, h, (X, Y) => { g.fillStyle = rgba(c, 0.18); g.beginPath(); g.ellipse(X + w / 2, Y + h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); for (let q = 0; q < 26; q++) { g.fillStyle = 'rgba(50,46,40,0.18)'; g.fillRect(X + r() * w, Y + r() * h, 1 + r() * 2, 1 + r() * 2); } });
    }
    speckles(g, r, 9000, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.10)', 'rgba(90,80,64,0.09)']);
  },
  cap(g, r, sx, sy) {   // coping: pale slabs with fine joints and a little weathering
    g.fillStyle = '#d9d3c4'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 1.0 * sy) for (let x = ((y / sy) % 2) * 0.5 * sx; x < S + sx; x += 1.0 * sx) { const k = 0.92 + r() * 0.14; g.fillStyle = `rgba(${Math.round(222 * k)},${Math.round(216 * k)},${Math.round(200 * k)},1)`; g.fillRect(x + 1, y + 1, 1.0 * sx - 2, 1.0 * sy - 2); }
    speckles(g, r, 3500, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.10)']);
  },
};

// a layer's alpha, where it carries a mask (the colour of every layer is opaque): grey on black, the red channel becomes the alpha
const MASK = {
  t(g, r, sx) {   // the water streaks of the concrete: columns the full height of the tile, wide faint sheets and narrow dark runs, ragged along their length; the shader fades each from the coping down
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 34; i++) {
      const narrow = i >= 12, x = r() * S, w = (narrow ? 0.05 + r() * 0.1 : 0.2 + r() * 0.6) * sx, a = narrow ? 0.6 + r() * 0.4 : 0.35 + r() * 0.4, n = 12;
      for (let k = 0; k < n; k++) {   // in pieces down the tile, each a little narrower or wider, a little shifted
        const y = k * S / n, ww = w * (0.6 + r() * 0.7), xx = x + (r() - 0.5) * w * 0.25, aa = a * (0.7 + r() * 0.3);
        wrap(xx - ww / 2, y, ww, S / n, (X, Y) => { const gr = g.createLinearGradient(X, 0, X + ww, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${aa})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(X, Y, ww, S / n + 0.5); });
      }
    }
  },
};
export const KINDS = Object.keys(LAYER), seedOf = kind => 4100 + KINDS.indexOf(kind) * 37;   // the generator's seed of a layer: the same pixels come back wherever it is drawn
export function pixels(kind, seed) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  // willReadFrequently in a worker too: a 512 px canvas there starts on the GPU, and with the GPU on it then draws a level or so differently from the page's canvas (measured); with the flag it is the same bytes
  const g = cv.getContext('2d', { willReadFrequently: true }), L = LAYER[kind];
  PAINT[kind](g, rng(seed), S / L.pw, S / L.ph);
  const px = g.getImageData(0, 0, S, S).data;
  if (MASK[kind]) { g.globalAlpha = 1; MASK[kind](g, rng(seed + 1), S / L.pw, S / L.ph); const m = g.getImageData(0, 0, S, S).data; for (let i = 3; i < px.length; i += 4) px[i] = m[i - 3]; }
  cv.width = cv.height = 0;   // (on iOS a canvas nobody holds still counts until the collector finds it)
  return px;
}

