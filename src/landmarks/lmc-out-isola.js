// The west shore of Isola delle Femmine along Viale Marino (22 Dec 2026), 550 m from the point at z -9154 down to the beach at z -8655.
// Read off the Esri aerial (zoom 19) and Mapillary 290077326142758, 809710359958270, 309791253926794, 524955465328565, 476449490133614, 290111516097565, 205295334610117: a grey karst shelf 30 to 50 m wide with low scrub, behind it
// a plain concrete wall below waist height, and between wall and road a cycle lane with a white and a yellow line; north of z -8965 a pale paved walk with short palms lies between lane and wall. The game had bare earth to the
// waterline and the map's walls at the default 2 m. Not verified: the height of the wall (read as about 0.9 m) and the spacing of the palms. The walk is about 4 m narrower than on the aerial, because the map's wall is kept where it is.
import { makeShore, defMats as shoreMats } from './lmc-corallo.js';
import { streamed } from './parts.js';
import { begin, endSteps, pauseModel, defMat, groundY, gridMesh, initShared, palm, pairsOf, RNG } from './lmc-kit.js';
import { SHORE_SCRUB, TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';

const COAST = [-10356,-9154,-10362,-9148,-10367,-9139,-10370,-9128,-10368,-9095,-10343,-9057,-10340,-9047,-10337,-9033,-10336,-9025,-10335,-9016,-10330,-8997,-10329,-8991,-10331,-8986,-10338,-8975,-10343,-8966,-10344,-8958,-10342,-8937,-10347,-8890,-10337,-8838,-10327,-8803,-10325,-8782,-10312,-8765,-10320,-8742,-10318,-8722,-10295,-8687,-10276,-8655];
// the walls of the two tiles on the sea side of the road, north to south
const WALL = pairsOf([-10299.5,-9193.7,-10300.7,-9122.2,-10302.7,-9000,-10303.5,-8965.7,-10301.6,-8964.7,-10300.1,-8878.1,-10294,-8826.7,-10286.1,-8753,-10280.5,-8713.5,-10250.9,-8653.7,-10251.2,-8615.7]);
const ROAD = pairsOf([-10291.7,-9190.8,-10293.2,-9144.6,-10293.4,-9131.1,-10293.8,-9106.7,-10295.5,-9000,-10296.4,-8936,-10296.3,-8909.4,-10296,-8897.1,-10294.7,-8883.4,-10292.9,-8867.2,-10276.5,-8724.1,-10274.3,-8714,-10271,-8706.3,-10251.7,-8668.3,-10248.2,-8660.9,-10246.7,-8653.8,-10246,-8616]);
// the map gives the road a single lane of 3 m; on the photos two lanes and the cycle lane run side by side, so the tarmac goes on from its edge
const WALK_END = -8965, LANE = [1.45, 5.05];
function wallD(x, z) {
  let best = 1e9;
  for (let i = 0; i < WALL.length - 1; i++) {
    const [ax, az] = WALL[i], dx = WALL[i + 1][0] - ax, dz = WALL[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
// a row every 4 m along the road: the point on its centre line, the way to the sea, metres to the wall, metres run
const ROWS = []; {
  let run = 0;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az] = ROAD[i], L = Math.hypot(ROAD[i + 1][0] - ax, ROAD[i + 1][1] - az), tx = (ROAD[i + 1][0] - ax) / L, tz = (ROAD[i + 1][1] - az) / L;
    for (let t = 0; t < L; t += 4) ROWS.push([ax + tx * t, az + tz * t, -tz, tx, 0, run + t]);
    run += L;
  }
  const n = ROWS.map(r => [r[2], r[3]]);   // an even bend instead of a kink at every joint
  ROWS.forEach((r, i) => { let a = 0, b = 0; for (let k = Math.max(0, i - 2); k <= Math.min(ROWS.length - 1, i + 2); k++) { a += n[k][0]; b += n[k][1]; } const l = Math.hypot(a, b); r[2] = a / l; r[3] = b / l; r[4] = Math.max(LANE[1] - .4, wallD(r[0], r[1]) - .12); });
}
for (const [x, z, nx, nz, w] of ROWS) { WEED_CLEAR.push([x + nx * (w - 1.6), z + nz * (w - 1.6), 2.2]); TREE_CLEAR.push([x + nx * w, z + nz * w, 5]); SHORE_SCRUB.push([x + nx * (w + 6), z + nz * (w + 6), 5.6]); }

const isWall = o => o.k === 'w' && o.h >= 2 && o.p.every((v, i) => i % 2 || wallD(v, o.p[i + 1]) < .5);
// the little plots fenced on the bare shelf (z -9155 to -9137 and -8870 to -8836) are not on the aerial; those of the lido (z -9027 to -8964) are
const plot = o => o.k === 'f' && o.p.every((v, i) => i % 2 || (v < -10299 && v > -10340 && ((o.p[i + 1] > -9156 && o.p[i + 1] < -9137) || (o.p[i + 1] > -8871 && o.p[i + 1] < -8836))));
const clearFences = f => (f || []).filter(o => !plot(o)).map(o => isWall(o) ? { ...o, h: .92, look: { h: .92, th: .3, ly: 'n', col: '#d9d7d0' } } : o);

function* buildLane(ti, tj) {
  initShared(); shoreMats();
  defMat('isLane', 256, 64, [1, 4], (g, w, h) => {   // across: the road's side at u 0. Tarmac, a worn white line, a yellow one, then the cycle lane
    g.fillStyle = '#777573'; g.fillRect(0, 0, w, h); const r = RNG(2212);
    for (let i = 0; i < 500; i++) { g.fillStyle = r() < .5 ? 'rgba(40,40,44,.14)' : 'rgba(150,146,138,.12)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    g.fillStyle = '#cfccc2'; g.fillRect(112, 0, 9, h); g.fillStyle = '#c79a3c'; g.fillRect(130, 0, 9, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(80,80,84,.5)'; g.fillRect(110 + r() * 30, r() * h, 1 + r() * 2, 1 + r() * 2); }
  });
  begin(0);
  const own = (r) => Math.floor(r[0] / 500) === ti && Math.floor(r[1] / 500) === tj, line = ROWS.filter((r, i) => own(r) || (i && own(ROWS[i - 1])));
  const deck = (key, rows, a, b, y, uv, c) => rows.length > 1 && gridMesh(key, rows.map(r => [0, .5, 1].map(u => { const d = a(r) + (b(r) - a(r)) * u, x = r[0] + r[2] * d, z = r[1] + r[3] * d; return [x, groundY(x, z) + y, z]; })), uv(rows), { c });
  const walk = line.filter(r => r[1] < WALK_END), south = line.filter(r => r[1] > WALK_END - 4.5);
  deck('isLane', walk, () => LANE[0], () => LANE[1], .1, q => (i, j) => [j / 2, q[i][5] / 4]);
  deck('isLane', south, () => LANE[0], r => r[4], .1, q => (i, j) => [j / 2, q[i][5] / 4]);
  yield* pauseModel();
  deck('bcConcrete', walk, () => LANE[1], r => r[4], .16, q => (i, j) => [j / 4, q[i][5] / 3], '#efe3d2');
  walk.forEach((r, i) => { if (i % 6 === 3 && own(r)) { const d = LANE[1] + .75, x = r[0] + r[2] * d, z = r[1] + r[3] * d; palm(x, groundY(x, z) + .1, z, 2.8 + (i % 4) * .35); } });
  return yield* endSteps('Viale Marino, Isola delle Femmine ' + ti + '_' + tj);
}
const bare = (x, z) => wallD(x, z) < 7 || (z > -9032 && z < -8962 && x > -10326);   // a strip of earth and scrub behind the wall, and the platforms of the lido
export const OUT_ISOLA = [
  ...makeShore({ seaDir: [-1, 0], sideSign: 1, lift: 1.6, name: 'Isola delle Femmine west shore', COAST: [COAST], ROAD: [], SCRUB: [], PROM_IN: 4.6, PROM_W: 7, style: 'none', cells: 160, band: .9,
    skip: () => false, skipRock: bare, headland: z => z < -8860 ? 20 : z < -8740 ? 12 : 3, scrubSkip: () => true }),
  ...[[-21, -19], [-21, -18]].map(([ti, tj]) => ({ name: 'Viale Marino, Isola delle Femmine ' + ti + '_' + tj, x: ti * 500 + 250, z: tj * 500 + 250, radius: 360, skipIds: tj === -19 ? ['w627110158'] : [], clearFences, ...streamed(() => buildLane(ti, tj)) })),
];
