// City landmark: the Castello di Maredolce (Palazzo della Favara) at Brancaccio. Registered in src/landmarks/landmarks-city.js; it replaces the OSM footprint w44835616, whose outline stays as the collision walls.
// The plan is the footprint read with the aerial (Esri World Imagery, looked at): the taller block on the corner between the street and the lake side, the lower ranges running off it, the inner strip on the court.
// The faces come from Commons photos (looked at, nothing stored): "Castello di Maredolce 01, 02, 09", "Casteddu dâ Favara" (the street front), "Maredolce 7, 8, 9", "Le palais de la Favara (Palerme)" (the side
// that stood in the lake). Pale small-coursed limestone over a foot of rough blocks, shallow blind arches with a slit in each, walled-up windows, stone spouts, plain tops at different heights, a round turret on
// the roof. Not verified: heights are the lidar mean (8.8 m) split by eye between the two levels, and the great arch of "Maredolce 7" is left out because its place on the plan is not certain.
import * as THREE from 'three';
import { bx, cyl, part, panel, extrude, prism, begin, end, defMat, mul, tr, frame, groundRange, initShared, noiseDots, paintAshlar, streaks } from './lmc-kit.js';

const A = [2260.5, 2585.3], U = [0.802, 0.597], V = [0.604, -0.797];   // the corner of the two fronts, along the lake side, along the street
const W = ([u, v]) => [A[0] + u * U[0] + v * V[0], A[1] + u * U[1] + v * V[1]];
const HIGH = 10.6, LOW = 8.5, STRIP = 6.2, TH = 10.6;
const PALE = '#fff8ea', STONE = '#f6efe0', DARK = '#2b2723';
const BLOCKS = [   // outline, height, the edges to draw: [index, face, from height]
  [[[0, 0], [19, 0], [19, 7.9], [17.6, 7.9], [17.6, 12], [9.5, 12], [9.5, 21.6], [0, 21.6]], HIGH, [[0, 'mdLake', 0], [1, 'mdStreet', LOW - .6], [2, 'mdStreet', 0], [3, 'mdStreet', 0], [4, 'mdStreet', 0], [5, 'mdStreet', STRIP - .6], [6, 'mdStreet', LOW - .6], [7, 'mdStreet', 0]]],
  [[[0, 21.6], [9.5, 21.6], [9.5, 28.2], [6.8, 28.2], [6.8, 31.6], [0, 31.6]], LOW, [[1, 'mdStreet', STRIP - .6], [2, 'mdStreet', 0], [3, 'mdStreet', 0], [4, 'mdStreet', 0], [5, 'mdStreet', 0]]],
  [[[9.5, 12], [13, 12], [13, 28.2], [9.5, 28.2]], STRIP, [[1, 'mdStreet', 0], [2, 'mdStreet', 0]]],
  [[[19, 0], [55.4, 0], [55.4, 14], [47.3, 14], [47.3, 7.9], [19, 7.9]], LOW, [[0, 'mdLake', 0], [1, 'mdLake', 0], [2, 'mdStreet', 0], [3, 'mdStreet', 0], [4, 'mdStreet', 0]]],
];

const WALL = [[[0, 31.6], [2, 49.3], 4.4], [[2, 49.3], [34, 51.8], 5], [[34, 51.8], [36, 38.5], 5]], RANGE = [36, 31, 56, 38.6];   // [from, to, height]; the low range as u0, v0, u1, v1
// The house the map still has across the street is gone on the aerial: an empty plot behind a low wall with a gate ("Castello di Maredolce 01").
const PLOT = [[2282.5, 2552], [2271.4, 2566.7], [2267.8, 2567.5], [2263.3, 2563]];
const line = (P, Q) => [...W(P), ...W(Q)];
const [r0, r1, r2, r3] = RANGE, WALLS = [...WALL.map(w => line(w[0], w[1])), line([r0, r1], [r2, r1]), line([r2, r1], [r2, r3]), line([r2, r3], [r0, r3]), line([r0, r3], [r0, r1]), ...PLOT.slice(1).map((q, i) => [...PLOT[i], ...q])];

function foot(g, w, h, tw, seed) {   // the rough blocks of the bottom metre and a half, worn and stained
  const top = Math.round(h * (1 - 1.5 / TH)), c = document.createElement('canvas'); c.width = w; c.height = h - top;
  const k = c.getContext('2d'); paintAshlar(k, w, c.height, tw, 1.5, .5, 1.1, '#c9b998', '#7d705a', seed, 2, .12); g.drawImage(c, 0, top);
  const s = g.createLinearGradient(0, h, 0, top - 30); s.addColorStop(0, 'rgba(70,58,44,.42)'); s.addColorStop(1, 'rgba(70,58,44,0)'); g.fillStyle = s; g.fillRect(0, top - 30, w, h - top + 30); c.width = c.height = 0;
}
function paintLake(g, w, h) {   // 11 x 10.6 m of the lake side
  const X = x => x * w / 11, Y = y => h - y * h / TH, R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); };
  paintAshlar(g, w, h, 11, TH, .24, .5, '#e2d4b2', '#b5a585', 4401, 1, .09); noiseDots(g, w, h, 420, 4, 4402, ['rgba(120,98,66,.12)', 'rgba(255,248,224,.16)']); foot(g, w, h, 11, 4403);
  const arch = (cx, y0, y1, ww, c) => { const r = X(ww) / 2; g.beginPath(); g.moveTo(X(cx) - r, Y(y0)); g.lineTo(X(cx) - r, Y(y1) + r * 1.1); g.quadraticCurveTo(X(cx) - r, Y(y1) + r * .25, X(cx), Y(y1)); g.quadraticCurveTo(X(cx) + r, Y(y1) + r * .25, X(cx) + r, Y(y1) + r * 1.1); g.lineTo(X(cx) + r, Y(y0)); g.closePath(); g.fillStyle = c; g.fill(); };
  for (const cx of [2.6, 8.2]) {
    arch(cx, 4.9, 7.5, 1.6, '#f0e4c6'); arch(cx + .05, 4.9, 7.36, 1.36, 'rgba(84,66,42,.62)'); arch(cx + .1, 4.9, 7.26, 1.22, '#cbbb97');
    R(cx - .24, 5.2, cx + .24, 6.3, DARK); R(cx - .4, 6.3, cx + .4, 6.48, '#a99a7a'); R(cx - .36, 5.06, cx + .36, 5.2, '#efe3c6');
    R(cx - .62, 2.7, cx + .62, 4.0, 'rgba(84,66,42,.5)'); R(cx - .56, 2.7, cx + .56, 3.92, '#b79f7e'); for (let y = 2.8; y < 3.9; y += .12) R(cx - .56, y, cx + .56, y + .02, 'rgba(90,66,44,.35)'); R(cx - .75, 4.0, cx + .75, 4.22, '#e9dcbc');
  }
  for (const [x, y] of [[5.4, 6.6], [5.7, 4.2], [.5, 5.8], [10.4, 6.9]]) { R(x - .1, y, x + .1, y + .55, DARK); R(x - .22, y + .55, x + .22, y + .66, '#efe3c6'); }
  streaks(g, w, h, 34, 4404, .12, 130, '84,66,42');
}
function paintStreet(g, w, h) {   // 11 x 10.6 m of the street front and the court: larger squared blocks, greyer
  paintAshlar(g, w, h, 11, TH, .4, .85, '#dccfb0', '#ab9c7c', 4411, 1.2, .09); noiseDots(g, w, h, 380, 5, 4412, ['rgba(104,86,60,.14)', 'rgba(255,246,222,.14)']); foot(g, w, h, 11, 4413);
  streaks(g, w, h, 40, 4414, .15, 150, '78,62,42');
}
const arc = (p, w, h, sh) => { const r = w / 2; p.moveTo(-r, 0); p.lineTo(-r, sh); p.quadraticCurveTo(-r, sh + (h - sh) * .8, 0, h); p.quadraticCurveTo(r, sh + (h - sh) * .8, r, sh); p.lineTo(r, 0); p.lineTo(-r, 0); return p; };

function buildMaredolce() {
  initShared();
  const gr = groundRange(BLOCKS.flatMap(b => b[0].map(W))), gy = (gr.lo + gr.hi) / 2; begin(gy);
  defMat('mdLake', 704, 672, [11, TH], paintLake); defMat('mdStreet', 512, 496, [11, TH], paintStreet);
  // one wall between two points of the plan, its foot at the ground, facing away from the middle of its block
  const face = (P, Q, c) => { const p = W(P), q = W(Q), m = W(c), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, len = Math.hypot(q[0] - p[0], q[1] - p[1]); let nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len; if (nx * (m[0] - x) + nz * (m[1] - z) > 0) { nx = -nx; nz = -nz; } return [frame(x, gy, z, nx, nz), len]; };
  for (const [pts, H, edges] of BLOCKS) {
    for (const [i, key, y0] of edges) {
      const P = pts[i], Q = pts[(i + 1) % pts.length], d = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      const inward = [-(Q[1] - P[1]) / d, (Q[0] - P[0]) / d], [M, len] = face(P, Q, [(P[0] + Q[0]) / 2 + inward[0], (P[1] + Q[1]) / 2 + inward[1]]);   // the outlines run with their inside on the left
      const g = new THREE.PlaneGeometry(len, H - y0); g.translate(0, (H + y0) / 2, 0); const uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) * Math.max(1, Math.round(len / 11 * 2) / 2), (y0 + uv.getY(k) * (H - y0)) / TH);
      part(key, g, { M, uv: 'keep', c: '#ffffff' });
      if (!y0) panel('stone', len, 2.5 + gy - gr.lo, { M: mul(M, tr(0, gr.lo - gy - 2.5, 0)), uvk: [len / 3, 1], c: '#a89a80' });
      bx('mdStreet', M, -len / 2, len / 2, H - .7, H, -.55, -.01, { c: PALE });
    }
    prism('flat', pts.map(W), gy + H - .75, gy + H - .6, { c: H === STRIP ? '#cfa98e' : '#a58a72', noao: true });
  }
  // the lake side: stone spouts under the parapets
  { const [M, len] = face([0, 0], [55.4, 0], [27, 4]); for (let x = -len / 2 + 2.4; x < len / 2; x += 5.6) bx('mdStreet', M, x - .11, x + .11, 7.6, 7.82, 0, .75, { c: PALE }); }
  // the street front: moulded pointed windows on the low part, two rows of small ones and two doors on the tall one
  const [S, L] = face([0, 0], [0, 31.6], [5, 15]), sx = v => (S.elements[0] * V[0] + S.elements[2] * V[1] > 0 ? 1 : -1) * (v - L / 2);
  const open = (v, y, w, h, o = {}) => { const M = mul(S, tr(sx(v), y, 0)); if (o.ring) { const s = arc(new THREE.Shape(), w + o.ring * 2, h + o.ring * 1.3, h * .62); s.holes.push(arc(new THREE.Path(), w, h, h * .6)); extrude('mdStreet', s, .14, { M, c: PALE, cs: 5 }); } extrude(o.key || 'dark', arc(new THREE.Shape(), w, h, h * .6), .05, { M, c: o.c || DARK, cs: 5, noao: true }); };
  for (const v of [29, 25.4]) { open(v, 4.9, 1.5, 2.5, { ring: .28, key: 'mdStreet', c: '#cbbd9e' }); bx('dark', mul(S, tr(sx(v), 5.2, .05)), -.25, .25, 0, 1.3, 0, .03, { c: DARK, noao: true }); }
  for (const v of [18.6, 15.8, 12.8, 9.4]) { open(v, 6.9, .7, 1.5, { ring: .16 }); if (v !== 9.4) open(v - .3, 4.3, .6, 1.2, { ring: .14 }); }
  for (const v of [9.2, 3.6]) { open(v, 0, 2.0, 4.1, { ring: .34, key: 'flat', c: '#6d5a45' }); for (const x of [-.6, 0, .6]) bx('flat', mul(S, tr(sx(v), 0, .05)), x - .02, x + .02, .1, 3.2, 0, .03, { c: '#3f3226', noao: true }); }
  open(5.6, 7.0, .8, 1.6, { ring: .18 }); open(2.2, 6.6, .6, 1.2, { ring: .14 });
  // the court: a row of plain doors
  { const [M] = face([19, 7.9], [47.3, 7.9], [33, 3]); for (let x = -11.5; x < 12; x += 4.6) { bx('dark', M, x - .6, x + .6, 0, 2.5, -.02, .04, { c: DARK, noao: true }); bx('mdStreet', M, x - .8, x + .8, 2.5, 2.75, 0, .1, { c: PALE }); } }
  // the far side of the court on the aerial: a long wall, a step, and the low range with its tiled roof
  for (const [P, Q, h] of WALL) { const p = W(P), q = W(Q), len = Math.hypot(q[0] - p[0], q[1] - p[1]); bx('mdStreet', frame((p[0] + q[0]) / 2, gy, (p[1] + q[1]) / 2, -(q[1] - p[1]) / len, (q[0] - p[0]) / len), -len / 2, len / 2, -1.5, h, -.4, .4, { c: '#ffffff' }); }
  { const c = W([(RANGE[0] + RANGE[2]) / 2, (RANGE[1] + RANGE[3]) / 2]), M = frame(c[0], gy, c[1], -V[0], -V[1]), a = (RANGE[2] - RANGE[0]) / 2, b = (RANGE[3] - RANGE[1]) / 2;
    bx('mdStreet', M, -a, a, -1.5, 4.2, -b, b, { c: '#ffffff' }); bx('tile', M, -a - .2, a + .2, 4.2, 4.4, -b - .2, b + .2, {});
    for (let x = -a + 2.4; x < a - 1; x += 4.2) bx('dark', M, x - .55, x + .55, 0, 2.4, b - .02, b + .04, { c: DARK, noao: true }); }
  for (let i = 1; i < PLOT.length; i++) { const p = PLOT[i - 1], q = PLOT[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), M = frame((p[0] + q[0]) / 2, gy, (p[1] + q[1]) / 2, -(q[1] - p[1]) / len, (q[0] - p[0]) / len); bx('plaster', M, -len / 2 - .1, len / 2 + .1, -1.5, 2.1, -.13, .13, { c: '#d3cbb6' }); bx('plaster', M, -len / 2 - .12, len / 2 + .12, 2.1, 2.2, -.18, .18, { c: '#cbbd9e' }); }
  // the turret on the roof, by the step
  const T = W([3.2, 23.6]); cyl('mdStreet', 1.35, 1.35, 3.6, 12, { p: [T[0], gy + LOW - .7, T[1]], c: STONE }); cyl('mdStreet', 1.6, 1.42, .4, 12, { p: [T[0], gy + LOW + 2.7, T[1]], c: '#ece2cc' }); cyl('mdStreet', 1.5, 1.5, .5, 12, { p: [T[0], gy + LOW + 3.1, T[1]], c: STONE });
  return end('Castello di Maredolce');
}
export const MAREDOLCE = { name: 'Castello di Maredolce', x: 2288, z: 2587, radius: 50, skipIds: ['w44835616', 'w80721310', 'w80721283'], dropWalls: ['w80721310', 'w80721283'], walls: WALLS, build: buildMaredolce };
