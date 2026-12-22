// Foro Italico, the sea front between the Cala and Sant'Erasmo: the boulder bank with its concrete cubes, the kerb, the walk, the blue painted stretch with the tiled seats of Italo Rota (2005), the lamps.
// Photos looked at (Wikimedia Commons, category "Foro Italico (Palermo)"): "Vista del mare dal Foro Italico.jpg" (kerb, scalloped paint, boulders, cubes), "Tarraza a Mare (1036620363).jpg" (the painted
// walk along its length, cream band, gravel, lamps), "Pra pegar um solzinho (1036620315).jpg" (the seats: white tiles with coloured spots, blue ends, a dark blue cushion), "Morning boardwalk,
// Palermo, Italy (9458355436).jpg", "Monte Pellegrino dal Foro Italico.jpg", "Foro Italico - Palermo - panoramio - kajikawa (1).jpg" (the north stretch: earth and gravel, a low concrete parapet),
// "Palermo boardwalk, Sicily, Italy (9458322490).jpg". Measured on the Esri aerial (zoom 18, 0.47 m a pixel), straightened along the shore: the bank is 9 m wide at the north end and 17 m from the Kalsa
// on, the paint runs from metre 340 to 545, each seat is where the aerial shows it. The shoreline is the map's, the kerb its retaining wall (taken out of the fences and drawn here).
// Not verified and left out: the dark strip and the blue canopy on the terrace before Villa a Mare (no street photo), the exact count of cubes, the heights of the kerb and the lamps (read by eye).
import * as THREE from 'three';
import { armour } from './riprap.js';
import { C, KERB, kd, END, BLUE, lerpAt, blueW, walkW } from '../roads/foro-walk.js';
import { streamed } from './parts.js';
import { TREE_CLEAR, WEED_CLEAR, OWN_BENCH } from '../props/tree-clear.js';
import { defMats as shoreMats } from './lmc-corallo.js';
import { begin, endSteps, pauseModel, collectPart, box, cyl, gridMesh, groundY, initShared, defMat, frame, noiseSteps, RNG } from './lmc-kit.js';

const T = 500;
// The seats: [metres along, metres from the shoreline, 1 across the walk / 0 along it], read off the aerial
const SEATS = [[375.2, 20.6, 0], [379.8, 20.6, 0], [390.6, 21.4, 1], [392.6, 21.4, 1], [394.6, 21.4, 1], [396.6, 21.4, 1], [398.6, 21.4, 1], [392.5, 26, 0], [397.5, 26, 0], [406, 23, 1], [408.6, 21.2, 0], [406.6, 27.2, 1],
  [414.5, 23, 1], [414.5, 26.7, 1], [417.4, 29, 0], [420.8, 23.2, 1], [422.3, 23.2, 1], [420.8, 26.9, 1], [422.3, 26.9, 1], [425.4, 29.2, 0], [428.3, 23.2, 1], [428.3, 26.8, 1],
  [443.3, 23.6, 1], [443.3, 27.3, 1], [446.4, 29.6, 0], [449.6, 24, 1], [451.1, 24, 1], [449.6, 27.7, 1], [451.1, 27.7, 1], [454, 29.8, 0], [457.1, 24.3, 1], [457.1, 27.9, 1], [464.4, 22.8, 0], [464.4, 29.5, 0], [466.6, 25, 1],
  [473, 23.4, 1], [475, 23.4, 1], [477, 23.4, 1], [479, 23.4, 1], [481, 23.4, 1], [474.2, 27.2, 0], [480.6, 27, 0], [493.4, 22.6, 0], [498.2, 22.6, 0]];
const SL = 3.1, SW = 1.15, SH = 0.46;   // a seat: length, width, height

const keyOf = (x, z) => { const k = Math.floor(x / T) + '_' + Math.floor(z / T); return k === '1_-2' || k === '2_-2' || k === '1_-1' ? '2_-1' : k; };   // the northern tip goes with the tile of the walk

function mats() {
  initShared(); shoreMats();
  defMat('fiBlu', 256, 256, [1, 1], function* (g, w, h) {   // left half: 3 m of the edge with its cream lobes, two every 5.2 m; right half: the plain worn blue
    const r = RNG(5501); g.fillStyle = '#3f7dbd'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, q = 16 + r() * 36, a = 0.07 + r() * 0.12, c = r() < 0.6 ? '150,184,206' : '34,92,160'; for (const oy of [-h, 0, h]) { const gr = g.createRadialGradient(x, y + oy, 1, x, y + oy, q); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - q, y + oy - q, 2 * q, 2 * q); } }
    for (let i = 0; i < 330; i++) { g.fillStyle = `rgba(214,212,190,${0.1 + r() * 0.3})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 2 + r() * 11); }   // the paint gone along the brushed grooves
    g.fillStyle = '#ddd8c4'; g.fillRect(0, 0, 18, h);
    for (const oy of [-h, 0, h]) for (const y of [h * 0.25, h * 0.75]) { g.beginPath(); g.moveTo(16, y + oy - 34); g.bezierCurveTo(44, y + oy - 34, 40, y + oy - 14, 74, y + oy - 17); g.bezierCurveTo(116, y + oy - 20, 116, y + oy + 12, 84, y + oy + 20); g.bezierCurveTo(52, y + oy + 27, 42, y + oy + 24, 16, y + oy + 34); g.fill(); }
    yield* noiseSteps(g, w, h, 2600, 1.5, 5502, ['rgba(255,255,240,0.13)', 'rgba(30,50,70,0.13)']);
  }, OVER);
  defMat('fiCrema', 128, 128, [4, 4], function* (g, w, h) {   // the cream walk: rolled concrete and pale gravel
    g.fillStyle = '#e6dfcd'; g.fillRect(0, 0, w, h); yield* noiseSteps(g, w, h, 2600, 1.8, 5503, ['rgba(120,104,76,0.16)', 'rgba(255,252,240,0.4)', 'rgba(170,150,112,0.16)']);
  }, OVER);
  defMat('fiCubo', 128, 128, [4.5, 4.5], function* (g, w, h) {   // cast concrete, sea worn: aggregate showing, rusty and grey stains (a part of its own: a packed mesh shares its material with nothing)
    g.fillStyle = '#efe3c8'; g.fillRect(0, 0, w, h); yield* noiseSteps(g, w, h, 1500, 4.5, 5505, ['rgba(120,104,78,0.10)', 'rgba(255,252,240,0.16)', 'rgba(90,88,82,0.09)']); yield* noiseSteps(g, w, h, 2600, 1.4, 5506, ['rgba(66,56,42,0.3)', 'rgba(255,252,240,0.35)']);
  });
  defMat('fiTile', 128, 64, [1, 1], (g, w, h) => {   // the seats' glazed tiles: eight by four, a coloured spot in each
    g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, w, h); const r = RNG(5504), S = 16, K = ['#d8432f', '#e88a35', '#e9cf55', '#6aa267', '#4d86c4', '#e39db0', '#7fb4d8', '#cddf77'];
    g.fillStyle = 'rgba(150,152,150,0.75)'; for (let i = 0; i <= 8; i++) g.fillRect(i * S - 0.5, 0, 1, h); for (let j = 0; j <= 4; j++) g.fillRect(0, j * S - 0.5, w, 1);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { g.fillStyle = K[Math.floor(r() * 8)]; g.beginPath(); g.arc(i * S + 8, j * S + 8, 3.7, 0, 7); g.fill(); }
  });
}

const OVER = { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 };   // the lawns are drawn with an offset of -5 (src/roads/streets.js)
const DECK = 0.22;   // over the lawn, which stands as high as a kerb (CURB, 0.15)
const deckY = (x, z) => groundY(x, z) + DECK;
// strips of the walk between two distances from the kerb, a point every 2.5 m along
function strip(key, mine, s0, s1, da, db, n, uvf, o = {}) {
  let P = [], S = [];
  const flush = () => { if (P.length > 1) { const Q = S; gridMesh(key, P, (i, j) => uvf(Q[i], j / n), o); } P = []; S = []; };
  for (let s = s0; ; s = Math.min(s1, s + 2.5)) {
    const k = kd(s), a = da(s), b = db(s), row = []; for (let j = 0; j <= n; j++) { const [x, z] = C.at(s, k + a + (b - a) * j / n); row.push([x, deckY(x, z) + (o.lift || 0), z]); }
    const m = C.at(s, k + 5), in0 = mine(m[0], m[1]); if (in0 || P.length) { P.push(row); S.push(s); } if (!in0) flush();   // (one row past the tile's edge, so the two halves meet)
    if (s >= s1) break;
  }
  flush();
}

function* build(key) {
  mats();
  const mine = (x, z) => keyOf(x, z) === key;
  const [stones, cubes, near] = yield* armour({ line: C, from: 0, to: C.length, seed: 91, mine, ground: groundY,
    inner: s => kd(s) - 0.35, outer: s => lerpAt([[0, -3], [215, -3], [245, 0], [900, 0], [1010, -1]], s),
    crest: s => { const [x, z] = C.at(Math.min(s, C.length - 1), kd(s) + 1); return groundY(x, z) + 0.12; },
    cubes: s => s < 236 || s > 905 ? null : kd(s) * 0.27 });
  begin(0);
  if (stones) collectPart('bcScoglio', stones);
  for (const p of near) collectPart('bcScoglio', p);
  if (cubes) collectPart('fiCubo', cubes);
  yield* pauseModel();
  // the kerb: a low concrete parapet against the stones
  { const h = s => s > 200 && s < 330 ? 0.6 : 0.3, prof = [[0.5, 0], [0.5, 1], [0, 1], [-0.05, -2.2]];
    let P = []; const flush = () => { if (P.length > 1) gridMesh('bcLime', P, (i, j, q) => [(q[0] + q[2]) / 5, q[1] / 5], { flip: true, c: '#cfcabb' }); P = []; };
    for (let s = 0; s <= END; s += 2.5) { const [mx, mz] = C.at(s, kd(s) + 0.2), g = groundY(mx, mz), row = prof.map(([d, y]) => { const [x, z] = C.at(s, kd(s) + d); return [x, y < 0 ? g + y : g + 0.02 + y * h(s), z]; }), on = mine(mx, mz); if (on || P.length) P.push(row); if (!on) flush(); }
    flush(); }
  yield* pauseModel();
  // the walk
  const cream = (s, v) => [v * 3, s / 4];
  strip('fiCrema', mine, 0, BLUE[0], () => 0.5, walkW, 4, cream);
  strip('fiCrema', mine, BLUE[0], BLUE[1], blueW, walkW, 2, cream);
  strip('fiCrema', mine, BLUE[1], END, () => 0.5, walkW, 6, cream, { c: '#f4f1ea' });
  { let P = []; const flush = () => { if (P.length > 1) gridMesh('bcLime', P, (i, j, q) => [(q[0] + q[2]) / 5, q[1] / 5], { c: '#d8d2c2' }); P = []; };   // its inner edge, a kerb's height where the ground beside it is bare
    for (let s = 0; s <= END; s += 2.5) { const [x, z] = C.at(s, kd(s) + walkW(s)), on = mine(x, z), y = deckY(x, z); if (on || P.length) P.push([[x, y - 0.5, z], [x, y, z]]); if (!on) flush(); } flush(); }
  strip('fiBlu', mine, ...BLUE, () => 0.5, s => Math.min(3, blueW(s) * 0.45), 1, (s, v) => [v * 0.48, s / 5.2]);
  strip('fiBlu', mine, ...BLUE, s => blueW(s), s => blueW(s) - Math.min(3, blueW(s) * 0.45), 1, (s, v) => [v * 0.48, s / 5.2 + 0.25], { flip: true });
  strip('fiBlu', mine, ...BLUE, s => Math.min(3, blueW(s) * 0.45), s => blueW(s) - Math.min(3, blueW(s) * 0.45), 2, (s, v) => [0.52 + v * 0.46, s / 5.2]);
  yield* pauseModel();
  // the round landing where the path over the lawn meets the paint
  { const [x, z] = C.at(434, 31.5); if (mine(x, z)) { const y = deckY(x, z); cyl('fiCrema', 4.3, 4.3, 0.12, 20, { p: [x, y - 0.03, z], uv: 'world' }); } }
  for (const [s, d, across] of SEATS) {
    const [x, z, tx, tz] = C.dir(s), px = x - tz * d, pz = z + tx * d; if (!mine(px, pz)) continue;
    const y = deckY(px, pz) - 0.03, M = across ? frame(px, y, pz, tx, tz) : frame(px, y, pz, -tz, tx);   // the frame's x runs along the seat
    box('flat', SL - 0.05, 0.12, SW - 0.05, { M, c: '#1f5fae' });
    box('fiTile', SL, SH - 0.1, SW, { M, p: [0, 0.1, 0], uv: 'keep' });
    for (const e of [-1, 1]) box('flat', 0.03, SH - 0.03, SW - 0.04, { M, p: [e * (SL / 2 + 0.005), 0.02, 0], c: '#2674c8' });
    box('flat', 0.42, 0.13, SW * 0.72, { M, p: [SL / 2 - 0.36, SH, 0], c: '#2b2f8f' });
  }
  yield* pauseModel();
  // the lamps on the inner side of the walk: a slim dark post, the projector box below, a white curved reflector on top
  for (let s = 352; s < 650; s += 26) {
    const d = kd(s) + walkW(s) - 1.2, [x, z, tx, tz] = C.dir(s), px = x - tz * d, pz = z + tx * d; if (!mine(px, pz)) continue;
    const M = frame(px, groundY(px, pz), pz, tz, -tx);   // facing the sea
    cyl('flat', 0.055, 0.075, 5.6, 6, { M, c: '#3b3a38', open: true });
    box('flat', 0.09, 1.0, 0.09, { M, p: [0.16, 5.1, 0], c: '#2c2c2c' }); box('flat', 0.36, 0.3, 0.42, { M, p: [0, 4.95, 0.22], c: '#26272a' });
    for (const [z0, y0, rx] of [[-0.25, 6.12, 0.34], [0.38, 6.0, 0.02], [1.0, 6.1, -0.32]]) box('flat', 0.95, 0.05, 0.66, { M, p: [0, y0, z0], rx, c: '#f2f1ea' });
  }
  return yield* endSteps('Foro Italico seafront ' + key);
}

// ---- what the walk keeps clear of, and the map's things that it replaces
for (let s = 0; s < END; s += 5) { const k = kd(s), w = walkW(s); for (let d = -2; d <= w + 2; d += 6) { const [x, z] = C.at(s, k + d); WEED_CLEAR.push([x, z, 4.6]); } for (let d = 0; d <= w; d += 8) { const [x, z] = C.at(s, k + d); TREE_CLEAR.push([x, z, 6.5]); } }
for (let s = 0; s < C.length; s += 6) for (let d = 1; d < kd(s); d += 6) { const [x, z] = C.at(s, d); WEED_CLEAR.push([x, z, 4.6]); }
for (let s = 368; s < 505; s += 5) { const [x, z] = C.at(s, 24.5); OWN_BENCH.push([x, z, 9]); }
const onKerb = (x, z) => KERB.some(([a, b], i) => { if (i === KERB.length - 1) return false; const dx = KERB[i + 1][0] - a, dz = KERB[i + 1][1] - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a - dx * t, z - b - dz * t) < 1.2; });
const clearFences = (f) => (f || []).filter(o => !(o.k === 'r' && o.p.length >= 6 && onKerb(o.p[0], o.p[1]) && onKerb(o.p[2], o.p[3])));
const segs = [];
for (let i = 0; i < 13; i++) segs.push([...KERB[i], ...KERB[i + 1]]);
for (const [s, d, across] of SEATS) { const [x, z, tx, tz] = C.dir(s), cx = x - tz * d, cz = z + tx * d, [ux, uz] = across ? [-tz, tx] : [tx, tz], a = SL / 2, b = SW / 2, p = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [cx + ux * u - uz * v, cz + uz * u + ux * v]); for (let i = 0; i < 4; i++) segs.push([...p[i], ...p[(i + 1) % 4]]); }
// a wall is registered with the tile that holds it: the kerb is cut where it leaves one
const cut = segs.flatMap(([ax, az, bx, bz]) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 25), o = []; for (let k = 0; k < n; k++) o.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n]); return o; });
const tileAt = (x, z) => Math.floor(x / T) + '_' + Math.floor(z / T);
export const FORO_SEAFRONT = ['2_-1', '2_0', '3_0', '1_-2'].map(key => {
  const [i, j] = key.split('_').map(Number);
  return { name: 'Foro Italico seafront ' + key, x: i * T + T / 2, z: j * T + T / 2, radius: 360, skipIds: [], clearFences, walls: cut.filter(w => tileAt((w[0] + w[2]) / 2, (w[1] + w[3]) / 2) === key),
    ...(key === '1_-2' ? { build: () => new THREE.Group() } : streamed(() => build(key))) };
});
