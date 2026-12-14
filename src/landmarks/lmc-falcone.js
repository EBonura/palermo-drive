// The Albero Falcone: the Ficus macrophylla in front of number 23 of Via Emanuele Notarbartolo, the house where Giovanni Falcone lived, which since May 1992 people have covered
// with notes, letters, photographs, children's drawings and flowers. A quiet landmark: one tree on its raised bed on the pavement, the notes round its trunk, flowers at its foot.
// Same toolkit as the other city landmarks (src/landmarks/lmc-kit.js), and the bark, leaves and tube builder of the Villa Garibaldi figs (src/landmarks/lmc-g.js).
//
// Sources: the OSM node n13004387627 (natural=tree, name "Albero Falcone", species Ficus macrophylla, height 14.5 m, circumference 291 cm, register ref 001/G273/PA/19, the first entry of the
// Regione's list of monumental trees); balarm.it (3 May 2024: a large ficus leaning towards the road, standing on a concrete block, the notes on its trunk handed to the Fondazione Falcone
// before the pruning); palermostreetfood.com (the tree stands before the portal of the house). The street and the building are the map's (Via Emanuele Notarbartolo, OSM w1084251019).
// Not verified, drawn as the likeliest reading: the size and height of the raised bed, the exact lean, the shape of the crown after the 2024 pruning, how many notes there are today and
// how high they reach. No note is readable and no face is drawn: they are small pale sheets, coloured drawings and photo-sized rectangles, read as a whole from the road.
import * as THREE from 'three';
import { streamed } from './parts.js';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { PI, bx, cyl, cone, begin, endSteps, pauseModel, defMat, part, panel, frame, mul, tr, rotY, groundY, initShared, RNG } from './lmc-kit.js';
import { gardenMats, stem, blob } from './lmc-g.js';
import { unit, siteRect } from './lmc-monuments.js';

// the tree's foot (OSM n13004387627) and the way to the road (local +z), square to Via Emanuele Notarbartolo; local +x runs along the street, east
export const ALBERO = { O: [-1362.2, -1886.9], N: unit(0.296, 0.955) };
const BED = 1.75, BED_H = 0.45;   // half the side of the raised bed, its height

// The notes on the trunk: on a clear sheet, many small papers at slight angles: white and cream letters with lines of writing that cannot be read, coloured children's drawings
// (a sun, a heart, a house, a rainbow, a figure, scribbled grass), photo-sized prints in faded tones, a few laminated sheets that catch the light, and the odd ribbon.
function paintNotes(g, w, h) {
  g.clearRect(0, 0, w, h);
  const r = RNG(2301), rr = (a, b) => a + (b - a) * r();
  const PAPER = ['#f6f3ea', '#fbf8ef', '#efe8d6', '#f4eed2', '#fdfbf4', '#e9f0f4'], PASTEL = ['#f7e27a', '#f5b8c4', '#bfe0f2', '#c9e8b5', '#fcd3a1'], PHOTO = ['#8f8676', '#a39279', '#7c7d80', '#b2a48e', '#6f6a62'];
  const drawing = (W, H) => {   // a child's drawing, a few strokes of felt pen
    const k = (r() * 6) | 0; g.lineWidth = 2; g.lineCap = 'round';
    if (k === 0) { g.fillStyle = '#f2c230'; g.beginPath(); g.arc(W * 0.3, H * 0.3, W * 0.14, 0, 7); g.fill(); g.strokeStyle = '#f2c230'; for (let i = 0; i < 8; i++) { const a = i * PI / 4; g.beginPath(); g.moveTo(W * 0.3 + Math.cos(a) * W * 0.18, H * 0.3 + Math.sin(a) * W * 0.18); g.lineTo(W * 0.3 + Math.cos(a) * W * 0.26, H * 0.3 + Math.sin(a) * W * 0.26); g.stroke(); } }
    if (k === 1) { g.fillStyle = '#d6303e'; g.beginPath(); g.moveTo(W * 0.5, H * 0.78); g.bezierCurveTo(W * 0.05, H * 0.45, W * 0.25, H * 0.08, W * 0.5, H * 0.32); g.bezierCurveTo(W * 0.75, H * 0.08, W * 0.95, H * 0.45, W * 0.5, H * 0.78); g.fill(); }
    if (k === 2) { g.fillStyle = '#e2763a'; g.fillRect(W * 0.28, H * 0.45, W * 0.44, H * 0.38); g.fillStyle = '#c23b32'; g.beginPath(); g.moveTo(W * 0.2, H * 0.47); g.lineTo(W * 0.5, H * 0.18); g.lineTo(W * 0.8, H * 0.47); g.fill(); g.fillStyle = '#3c78c8'; g.fillRect(W * 0.44, H * 0.62, W * 0.12, H * 0.21); }
    if (k === 3) { ['#d6303e', '#f08a2c', '#f2c230', '#4aa64a', '#3c78c8', '#8a5cc8'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 2.2; g.beginPath(); g.arc(W * 0.5, H * 0.85, W * (0.42 - i * 0.055), PI, 2 * PI); g.stroke(); }); }
    if (k === 4) { g.strokeStyle = '#2a2a3a'; g.beginPath(); g.arc(W * 0.5, H * 0.28, W * 0.1, 0, 7); g.moveTo(W * 0.5, H * 0.38); g.lineTo(W * 0.5, H * 0.65); g.moveTo(W * 0.3, H * 0.48); g.lineTo(W * 0.7, H * 0.48); g.moveTo(W * 0.5, H * 0.65); g.lineTo(W * 0.36, H * 0.86); g.moveTo(W * 0.5, H * 0.65); g.lineTo(W * 0.64, H * 0.86); g.stroke(); }
    if (k === 5) { g.strokeStyle = '#3f9a3a'; for (let i = 0; i < 9; i++) { const x = W * (0.12 + i * 0.095); g.beginPath(); g.moveTo(x, H * 0.9); g.lineTo(x + rr(-3, 3), H * rr(0.55, 0.7)); g.stroke(); } g.fillStyle = '#d6303e'; g.beginPath(); g.arc(W * 0.66, H * 0.5, W * 0.08, 0, 7); g.fill(); }
  };
  const scrawl = (W, H, ink) => { g.fillStyle = ink; const n = 3 + ((r() * 5) | 0); for (let i = 0; i < n; i++) { let u = W * 0.12; const y = H * (0.2 + i * 0.6 / n), end = W * rr(0.55, 0.88); while (u < end) { const l = rr(2, 7); g.fillRect(u, y, Math.min(l, end - u), 1.2); u += l + 1.8; } } };
  const sheet = (x, y, W, H) => {
    g.save(); g.translate(x, y); g.rotate(rr(-0.22, 0.22));
    g.fillStyle = 'rgba(30,24,16,0.28)'; g.fillRect(-W / 2 + 1.5, -H / 2 + 1.8, W, H);   // its shadow on the bark
    const k = r();
    if (k < 0.34) { g.fillStyle = PAPER[(r() * PAPER.length) | 0]; g.fillRect(-W / 2, -H / 2, W, H); g.translate(-W / 2, -H / 2); scrawl(W, H, r() < 0.7 ? '#3a4a8a' : '#2a2a2a'); }
    else if (k < 0.68) { g.fillStyle = r() < 0.45 ? '#fbfaf5' : PASTEL[(r() * PASTEL.length) | 0]; g.fillRect(-W / 2, -H / 2, W, H); g.translate(-W / 2, -H / 2); drawing(W, H); }
    else if (k < 0.88) { g.fillStyle = '#f4f2ec'; g.fillRect(-W / 2, -H / 2, W, H); g.fillStyle = PHOTO[(r() * PHOTO.length) | 0]; g.fillRect(-W / 2 + 1.5, -H / 2 + 1.5, W - 3, H * 0.78); }
    else { g.fillStyle = PASTEL[(r() * PASTEL.length) | 0]; g.fillRect(-W / 2, -H / 2, W, H); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(-W / 2, -H / 2, W, H * 0.3); g.translate(-W / 2, -H / 2); scrawl(W, H, '#555'); }
    g.restore();
  };
  for (let i = 0; i < 300; i++) { const W = rr(16, 30), H = W * rr(1.05, 1.45); sheet(rr(0, w), rr(H * 0.4, h - H * 0.4), W, H); }
  for (let i = 0; i < 5; i++) { const y = rr(10, h - 10); g.fillStyle = r() < 0.5 ? '#c8202a' : '#f2f2f2'; g.fillRect(0, y, w, 2.2); }   // ribbons tied round the trunk
}
function mats() {
  initShared(); gardenMats();
  defMat('afNotes', 512, 256, [1, 1], paintNotes, { alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
  defMat('afBed', 64, 64, [1.2, 1.2], (g, w, h) => { g.fillStyle = '#d2cbbd'; g.fillRect(0, 0, w, h); const r = RNG(2302); for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,80,64,0.16)' : 'rgba(255,255,250,0.3)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } g.fillStyle = 'rgba(60,50,40,0.18)'; g.fillRect(0, h * 0.8, w, h * 0.2); });
}

function* buildAlbero() {
  mats();
  const S = ALBERO, cx = S.O[0], cz = S.O[1], gy = groundY(cx, cz), M = frame(cx, gy, cz, S.N[0], S.N[1]);
  begin(gy);
  const r = RNG(2310), rr = (a, b) => a + (b - a) * r();
  // world point of the local (x, y above the foot, z)
  const L = (x, y, z) => { return [cx + x * S.N[1] + z * S.N[0], gy + y, cz - x * S.N[0] + z * S.N[1]]; };
  const A = (a, d, y, lean = 0) => L(Math.cos(a) * d, y, Math.sin(a) * d + lean * y);   // a in the local frame, 0 along the street; lean: metres towards the road per metre up

  // the raised bed: a pale concrete kerb with a worn top, soil and a little ivy inside
  const T = 0.16;
  for (const [x0, x1, z0, z1] of [[-BED, BED, -BED, -BED + T], [-BED, BED, BED - T, BED], [-BED, -BED + T, -BED + T, BED - T], [BED - T, BED, -BED + T, BED - T]]) bx('afBed', M, x0, x1, -0.3, BED_H, z0, z1, { noao: true });
  bx('g_soil', M, -BED + T, BED - T, -0.3, BED_H - 0.08, -BED + T, BED - T, { noao: true });
  for (let i = 0; i < 7; i++) { const a = rr(0, 2 * PI), d = rr(0.95, 1.35), p = L(Math.cos(a) * d, BED_H - 0.05, Math.sin(a) * d); blob('g_leaf', p[0], p[1], p[2], rr(0.28, 0.42), { ky: 0.45, det: 0, seed: 40 + i, c: '#9fb88f' }); }

  yield* pauseModel();
  // the trunk: a core of fused pale strands about 0.93 m across at chest height (291 cm round), roots flaring over the kerb of the bed to the pavement, leaning a little to the road
  const LEAN = 0.09, FORK = 4.4, BARK = ['#ffffff', '#eee6d8', '#fff4e2', '#e2dace'];
  stem('g_bark', [A(0, 0, BED_H - 0.4), A(0, 0, 1.4, LEAN), A(0, 0, FORK, LEAN)], [0.5, 0.44, 0.5], 9, { c: '#d6ccbc' });
  const nStr = 9;
  yield* pauseModel();
  for (let i = 0; i < nStr; i++) {
    const a = i * 2 * PI / nStr + rr(-0.15, 0.15), w = rr(0.15, 0.22), over = r() < 0.4;
    const pts = over ? [A(a, BED + 0.35, -0.08), A(a, BED + 0.02, BED_H + 0.04), A(a, 0.95, BED_H + 0.12)] : [A(a, 1.05, BED_H - 0.1)];
    pts.push(A(a, 0.52, BED_H + 0.55, LEAN), A(a + rr(-0.3, 0.3), 0.4, 1.8, LEAN), A(a + rr(-0.3, 0.3), 0.45, FORK + 0.3, LEAN));
    stem('g_bark', pts, pts.map((_, k) => k === 0 ? (over ? 0.04 : 0.1) : k === 1 && over ? w * 0.6 : w), 5, { c: BARK[(r() * BARK.length) | 0] });
  }
  // the notes, on a sleeve just off the bark from 0.75 to 2.35 m: one open cylinder, its sheets cut out of a clear texture
  const nb = new THREE.CylinderGeometry(0.62, 0.66, 1.6, 14, 1, true); nb.translate(0, 0.75 + 0.8, 0);
  { const p = nb.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + LEAN * p.getY(i)); }   // lean with the trunk
  part('afNotes', nb, { M, uv: 'keep', uvk: [1.25, 1], noao: true });

  // limbs: six heavy ones from the fork, the longer reaching out over the road
  const limbs = [];
  yield* pauseModel();
  for (let i = 0; i < 6; i++) {
    const a = i * 2 * PI / 6 + rr(-0.25, 0.25), toRoad = Math.max(0, Math.sin(a)), len = rr(4.4, 5.8) + toRoad * 1.6, el = rr(0.42, 0.62);
    const y0 = FORK - 0.4, d1 = 0.4 + Math.cos(el) * len, y1 = y0 + 1.6 + Math.sin(el) * len, b = rr(-0.12, 0.12);
    stem('g_bark', [A(a, 0.3, y0, LEAN), A(a + b, 0.75, y0 + 1.5, LEAN), A(a + b, d1 * 0.55, y0 + (y1 - y0) * 0.72, LEAN), A(a, d1, y1, LEAN)], [0.34, 0.27, 0.18, 0.08], 6, { c: BARK[(r() * BARK.length) | 0] });
    limbs.push({ a, d1, y0: y0 + 1.5, y1 });
  }
  // a few aerial roots hanging from the limbs, short of the pavement
  for (let i = 0; i < 8; i++) {
    const l = limbs[i % limbs.length], t = rr(0.25, 0.75), d = 0.4 + (l.d1 - 0.4) * t, top = l.y0 + (l.y1 - l.y0) * t, a = l.a + rr(-0.15, 0.15), bot = Math.max(BED_H + 0.5, top - rr(1.2, 3.0));
    stem('g_bark', [A(a, d, bot, LEAN), A(a, d, top, LEAN)], [0.02, 0.04], 3, { c: r() < 0.5 ? '#cdbfa8' : '#a8957c' });
  }
  yield* pauseModel();
  // the crown: about 15 m across and 14.5 m high, a dense rounded dome, dark beneath and lighter on top, set over the road side
  const crown = (n, rad, y0, y1, r0, r1, ky, k0) => { for (let i = 0; i < n; i++) { const a = (i + rr(0, 0.8)) * 2 * PI / n, d = rad * rr(0.75, 1.05), y = rr(y0, y1), p = A(a, d, y, LEAN), c = y > 12 ? (r() < 0.5 ? '#fffff0' : '#f0ffd0') : y > 10 ? '#e4f2d0' : '#b6c8ae'; blob('g_leaf', p[0], p[1], p[2] , rr(r0, r1), { ky, seed: k0 + i * 7, jit: 0.42, ry: r() * 6, c, smooth: true }); } };
  limbs.forEach((l, i) => { const p = A(l.a, l.d1, l.y1 + 0.9, LEAN); blob('g_leaf', p[0], p[1], p[2], rr(2.4, 3.0), { ky: 0.72, seed: 600 + i, jit: 0.42, ry: r() * 6, c: '#c8d8bc', smooth: true }); });
  crown(9, 5.8, 7.4, 9.0, 2.5, 3.2, 0.7, 700); crown(7, 3.9, 9.8, 11.4, 2.7, 3.3, 0.74, 800); crown(3, 1.6, 12.2, 12.8, 2.4, 2.9, 0.76, 900);
  yield* pauseModel();
  for (let i = 0; i < 22; i++) {
    const a = r() * 2 * PI, h = rr(7, 13), d = (h < 10 ? rr(6.8, 8.0) : rr(4.2, 5.8)), w = rr(1.6, 2.4), p = A(a, d, h, LEAN);
    panel('g_card', w, w * 0.75, { p, ry: PI / 2 - a + rr(-0.5, 0.5), rx: rr(-0.35, 0.15), c: h > 11 ? '#ffffee' : '#dcecc4', noao: true });
  }

  // at the foot, on the kerb towards the street and the house: a few bunches of flowers in cellophane and two candles in red glass
  yield* pauseModel();
  const flower = new THREE.IcosahedronGeometry(0.075, 0);
  const FL = ['#d6303e', '#f2f2ea', '#f2c230', '#e86aa0', '#f08a2c'];
  for (let i = 0; i < 7; i++) {   // bunches lying on the top of the kerb and leaning on it from the pavement, most on the road side
    const front = i < 5, x = rr(-1.3, 1.3), lying = r() < 0.5, z = front ? BED - 0.08 : -BED + 0.08, y = lying ? BED_H : 0;
    const K = mul(M, mul(tr(x, y, z + (lying ? 0 : (front ? 0.12 : -0.12))), mul(rotY(rr(-0.6, 0.6) + (front ? 0 : PI) + (lying ? PI / 2 : 0)), new THREE.Matrix4().makeRotationX(lying ? PI / 2 - 0.1 : -0.35))));
    cone('flat', 0.09, 0.42, 5, { M: K, p: [0, 0, 0], c: '#cfe0dc', noao: true });   // the cellophane, narrow end down
    for (let k = 0; k < 4; k++) part('flat', flower, { M: K, p: [rr(-0.08, 0.08), 0.42 + rr(-0.03, 0.05), rr(-0.08, 0.08)], c: FL[(r() * FL.length) | 0], noao: true });
  }
  for (const x of [0.5, -0.7]) cyl('flat', 0.05, 0.05, 0.16, 6, { M, p: [x, BED_H, BED - 0.08], c: '#b8242c', noao: true });   // two candles in red glass
  return yield* endSteps('Albero Falcone');
}

// No generic tree within 8 m (the map's tree on this spot is this one) and none of the pavement's bollards on the bed
TREE_CLEAR.push([ALBERO.O[0], ALBERO.O[1], 8]);
export const ALBERO_FALCONE = { name: 'Albero Falcone', x: ALBERO.O[0], z: ALBERO.O[1], radius: 18, skipIds: [], ...streamed(buildAlbero), walls: siteRect(ALBERO, -BED, BED, -BED, BED) };
