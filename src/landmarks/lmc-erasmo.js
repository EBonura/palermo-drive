// Sant'Erasmo, from the little harbour to the south bank of the Oreto (22 Dec 2026): the pale gravel round the south side of the harbour, the bank of white quarry boulders that starts there, goes round the short jetty and
// on along the shore to the river, and past it to the meadow of the former tip. Read off the Esri aerial (zoom 18 and 19) and Mapillary 598946061275720, 129994672687994 (gravel, the low white wall), 406435990814405 (gravel, lawn, boulders).
// The game had bare brown earth to the water. The quays are in src/city/erasmo-ground.js. Not verified: the size of the boulders south of the jetty (no photo of that stretch, only the aerial).
import { armour } from './riprap.js';
import { shoreLine } from '../geometry/shore-line.js';
import { lerpAt } from '../roads/foro-walk.js';
import { streamed } from './parts.js';
import { SHORE_SCRUB, TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';
import { defMats as shoreMats } from './lmc-corallo.js';
import { begin, endSteps, pauseModel, collectPart, box, gridMesh, groundY, initShared, defMat, noiseSteps } from './lmc-kit.js';

const L = shoreLine([[1508.4, 336.2],[1522.4, 344],[1533.2, 348.1],[1541.8, 348.4],[1548.2, 345.8],[1554.7, 341.4],[1565, 332.5],[1585.1, 326.6],[1593, 327.4],[1593.7, 331.9],[1590.9, 336.2],[1582.6, 345.5],[1603.7, 370.2],[1669.9, 349],[1673.2, 354],[1616.2, 374],[1614.2, 378.9],[1613.1, 388.6],[1613.6, 395.4],[1617.1, 404.9],[1620.5, 409],[1624.2, 411],[1629, 412.2],[1632.2, 416.8],[1636.3, 421.1],[1645.6, 425],[1649, 425.2],[1655.2, 435.2],[1658.4, 438.1],[1706.1, 493.1],[1717.8, 513.9],[1725.4, 535.5],[1732.8, 551.6],[1737.1, 562.6],[1749, 567.7],[1768.9, 581.7],[1793.2, 595.3],[1843.2, 624.7],[1861.8, 641],[1884.3, 655.3],[1901, 673.8],[1916.2, 701.3],[1935.3, 727.7],[1948.1, 743.6],[1964.9, 757.4]]);
// metres along L of the point nearest to (x, z)
const along = (x, z) => { let b = 1e9, at = 0; for (let s = 0; s < L.length; s += 1) { const [a, c] = L.at(s, 0), d = Math.hypot(a - x, c - z); if (d < b) { b = d; at = s; } } return at; };
const S = { quay: along(1515, 340), stones: along(1558, 338), spit: along(1592, 330), jetty0: along(1604, 370), jetty1: along(1615, 377), river: along(1733, 552), bank: along(1738, 564) };
const inner = s => lerpAt([[S.stones, 1.5], [S.spit, 3.5], [S.jetty0 - 6, 6], [S.jetty0, 3], [S.jetty1, 3], [S.jetty1 + 8, 6.5], [S.river, 6.5], [S.bank, 3.2], [L.length, 3.2]], s);
const outer = s => lerpAt([[S.stones, -1], [S.spit, -2.5], [S.river, -2.5], [S.bank, -1.4], [L.length, -1.4]], s);
// the inner edge of the gravel, from the quay to the boulders by the jetty: the kerb of the square, the path, the lawn
const INNER = [[1514, 350], [1518, 366], [1565, 353.5], [1572, 352.5], [1579, 352], [1594, 371], [1606, 388]];
// where along the shore each of those points faces, so the rows of the gravel do not cross at the spit
const FACING = [S.quay, along(1533, 348), along(1555, 341), S.spit, along(1583, 346), S.jetty0 - 3, S.jetty1 + 5];

const tileOf = (x, z) => Math.floor(x / 500) + '_' + Math.floor(z / 500);
function* build(key) {
  initShared(); shoreMats();
  defMat('erGhiaia', 128, 128, [2.6, 2.6], function* (g, w, h) {   // rounded pale gravel
    g.fillStyle = '#b9b5ab'; g.fillRect(0, 0, w, h); yield* noiseSteps(g, w, h, 3600, 2.1, 6601, ['rgba(236,233,224,0.6)', 'rgba(112,108,100,0.42)', 'rgba(168,160,146,0.6)', 'rgba(206,202,194,0.6)']);
  }, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 });
  defMat('erMasso', 128, 128, [4.5, 4.5], function* (g, w, h) {   // quarry limestone, nearly white in the aerial, grey where it broke
    g.fillStyle = '#fbf7ee'; g.fillRect(0, 0, w, h); yield* noiseSteps(g, w, h, 900, 6, 6602, ['rgba(150,148,142,0.16)', 'rgba(255,255,250,0.3)', 'rgba(178,160,130,0.13)']); yield* noiseSteps(g, w, h, 1500, 1.3, 6603, ['rgba(70,66,60,0.28)', 'rgba(255,255,250,0.4)']);
  });
  defMat('erPrato', 128, 128, [3, 3], function* (g, w, h) {
    g.fillStyle = '#4d6a2c'; g.fillRect(0, 0, w, h); yield* noiseSteps(g, w, h, 4200, 1.4, 6604, ['rgba(40,72,16,0.4)', 'rgba(122,140,70,0.35)', 'rgba(84,106,46,0.5)']);
  }, { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -7 });
  const mine = (x, z) => tileOf(x, z) === key;
  const [stones, , near] = yield* armour({ line: L, from: S.stones, to: L.length - 2, seed: 517, lift: 3, mine, ground: groundY, inner, outer,
    crest: s => { const [x, z] = L.at(Math.min(s, L.length - 1), inner(s) + 1); return Math.min(2.6, Math.max(.7, groundY(x, z) + .3)); } });
  begin(0);
  if (stones) collectPart('erMasso', stones);
  for (const p of near) collectPart('erMasso', p);
  yield* pauseModel();
  if (key === '3_0') {
    const M = 7, P = [];
    for (let q = 0; q < FACING.length - 1; q++) for (let k = q ? 1 : 0; k <= 6; k++) {
      const u = k / 6, a = L.at(FACING[q] + (FACING[q + 1] - FACING[q]) * u, -4), b = [0, 1].map(c => INNER[q][c] + (INNER[q + 1][c] - INNER[q][c]) * u), row = [];
      for (let j = 0; j <= M; j++) { const x = a[0] + (b[0] - a[0]) * j / M, z = a[1] + (b[1] - a[1]) * j / M; row.push([x, Math.max(groundY(x, z), -1.2) + .1, z]); }
      P.push(row);
    }
    gridMesh('erGhiaia', P, (i, j, q) => [q[0] / 2.6, q[2] / 2.6]);
    // the lawn between the path and the houses, up to the gravel
    const near = INNER.slice(1), far = [[1521, 383], [1562, 371], [1569, 369], [1574, 367], [1583, 379], [1593, 391]], G = [];
    for (let i = 0; i < near.length - 1; i++) for (let k = i ? 1 : 0; k <= 5; k++) { const row = []; for (let j = 0; j <= 5; j++) { const u = k / 5, v = j / 5, c = [0, 1].map(q => (near[i][q] * (1 - u) + near[i + 1][q] * u) * (1 - v) + (far[i][q] * (1 - u) + far[i + 1][q] * u) * v); row.push([c[0], groundY(c[0], c[1]) + .07, c[1]]); } G.push(row); }
    gridMesh('erPrato', G, (i, j, q) => [q[0] / 3, q[2] / 3]);
    // the low white wall in an L between the path and the gravel, and the concrete landing at the end of the path
    const wall = (x, z, len, ry) => box('bcConcrete', len, .62, .5, { p: [x, groundY(x, z) + .05, z], ry, c: '#f7f3ea' });
    wall(1535, 359.4, 13, .28); wall(1540.2, 355.2, 5.4, .28 + Math.PI / 2);
    box('bcConcrete', 5.5, .3, 6.5, { p: [1562, groundY(1562, 350.5) + .02, 350.5], ry: .28, c: '#e6e0d4' });
  }
  return yield* endSteps("Sant'Erasmo shore " + key);
}
for (let s = 0; s < L.length; s += 5) for (let d = 1; d < Math.max(inner(s), s < S.jetty0 ? 14 : 0); d += 5) { const [x, z] = L.at(s, d); WEED_CLEAR.push([x, z, 3.6]); TREE_CLEAR.push([x, z, 5]); }
// the rough ground behind the boulders (the aerial: dry grass, scrub and paths)
for (let s = S.jetty1 + 40; s < L.length; s += 9) for (let d = 14; d < 70; d += 12) { const [x, z] = L.at(s, d); SHORE_SCRUB.push([x, z, 8.5]); }
const gone = o => o.k === 'r' && o.p.length >= 4 && ((Math.abs(o.p[0] - 1554.1) < .3 && Math.abs(o.p[1] - 258.8) < .3) || (o.p.length === 4 && Math.abs(o.p[2] - 1511.4) < .3 && Math.abs(o.p[3] - 348.5) < .3) || (o.p.length === 6 && Math.abs(o.p[2] - 1492.7) < .3 && Math.abs(o.p[3] - 284.2) < .3));   // the quays draw these walls now
const garden = o => o.k === 'w' && Math.abs(o.p[0] - 1553.6) < .8 && Math.abs(o.p[1] - 360) < 1.2;   // a wall across the lawn, not on the aerial or the photos
const clearFences = f => (f || []).filter(o => !gone(o) && !garden(o));
export const ERASMO_SHORE = ['2_0', '3_0', '3_1'].map(key => { const [i, j] = key.split('_').map(Number);
  return { name: "Sant'Erasmo shore " + key, x: i * 500 + 250, z: j * 500 + 250, radius: 360, skipIds: [], clearFences, ...streamed(() => build(key)) }; });
