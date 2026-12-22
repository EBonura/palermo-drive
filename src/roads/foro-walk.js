// The sea walk of the Foro Italico as plain numbers: the shoreline, the kerb between the walk and the boulders, the widths along it. The model (src/landmarks/lmc-foro-seafront.js), the
// ground's physics mask (src/city/world.js: the walk is a hard surface as high as a pavement) and the crowd's mask (src/streetlife/pedestrians.js: people keep to the walk, off the boulders) share them.
import { shoreLine } from '../geometry/shore-line.js';

export const C = shoreLine([[980.7, -511.5], [998.9, -498.1], [1064, -448], [1080.6, -435.8], [1122.9, -401.4], [1154.3, -366.5], [1314.6, -175], [1379.4, -91.2], [1421.9, -26.9], [1443.1, -13.8], [1456.7, -1.8], [1471.5, 13.4],
  [1482.5, 29], [1518.7, 96.3], [1560.1, 161.1], [1591.8, 164.7], [1606.3, 187.8], [1636.7, 245.4]]);
export const KERB = [[978.2, -506], [1000, -489.6], [1117.6, -394.7], [1155.7, -345.4], [1210.2, -277.2], [1271.6, -199.3], [1364.4, -84.4], [1375.5, -64.8], [1398.4, -29.3], [1440.1, 0], [1446.8, 4.7], [1470.9, 43.8], [1500, 93.1], [1544.6, 166.3], [1577.3, 174.8], [1614.6, 234.5]];
// metres from the shoreline in to the kerb, every metre along it
const KD = [];
for (let s = 0; s <= C.length; s++) {
  const [x, z, tx, tz] = C.dir(Math.min(s, C.length - 0.01)), nx = -tz, nz = tx; let best = 1e9;
  for (let i = 0; i < KERB.length - 1; i++) { const [ax, az] = KERB[i], dx = KERB[i + 1][0] - ax, dz = KERB[i + 1][1] - az, q = nx * dz - nz * dx; if (Math.abs(q) < 1e-6) continue; const d = ((ax - x) * dz - (az - z) * dx) / q, u = ((ax - x) * nz - (az - z) * nx) / q; if (u >= -0.02 && u <= 1.02 && d > 0 && d < best) best = d; }
  KD.push(best < 30 ? best : KD.length ? KD[KD.length - 1] : 8);
}
export const kd = s => { const i = Math.max(0, Math.min(KD.length - 2, Math.floor(s))), u = Math.max(0, Math.min(1, s - i)); return KD[i] * (1 - u) + KD[i + 1] * u; };
export const END = 893, BLUE = [340, 545];   // metres along: where the walk ends at the mole, where the paint begins and ends
export const lerpAt = (t, s) => { for (let i = 0; i < t.length - 1; i++) if (s <= t[i + 1][0]) { const [a, b] = t[i], [c, d] = t[i + 1]; return b + (d - b) * Math.max(0, (s - a) / (c - a)); } return t[t.length - 1][1]; };
export const blueW = s => lerpAt([[340, 4.5], [368, 5.5], [392, 9], [410, 11.5], [470, 11.5], [500, 8], [530, 6], [545, 5]], s);   // width of the painted strip
export const walkW = s => lerpAt([[0, 6], [200, 8], [240, 9], [340, 9], [400, 16], [470, 15], [545, 12], [640, 11], [656, 22], [893, 25]], s);   // the kerb to the inner edge of the walk

// the outlines of the walk and of the boulder bank, cut in pieces of 50 m or so: flat x, z rings, those that reach the tile (i, j) of `size` metres
const ring = (s0, s1, a, b) => { const o = []; for (let s = s0; ; s = Math.min(s1, s + 5)) { o.push(...C.at(s, a(s))); if (s === s1) break; } for (let s = s1; ; s = Math.max(s0, s - 5)) { o.push(...C.at(s, b(s))); if (s === s0) break; } return o; };
const pieces = (end, a, b) => { const o = []; for (let s = 0; s < end; s += 50) o.push(ring(s, Math.min(end, s + 50), a, b)); return o; };
const WALK = pieces(END, s => kd(s) + 0.4, s => kd(s) + walkW(s)), BANK = pieces(C.length - 0.01, () => -4, s => kd(s) + 0.4);
const near = (r, i, j, size) => { for (let k = 0; k < r.length; k += 2) if (r[k] > i * size - 5 && r[k] < (i + 1) * size + 5 && r[k + 1] > j * size - 5 && r[k + 1] < (j + 1) * size + 5) return true; return false; };
export const foroWalk = (i, j, size) => i < 1 || i > 3 || j < -2 || j > 0 ? [] : WALK.filter(r => near(r, i, j, size)).map(r => [r]);
export const foroBank = (i, j, size) => i < 1 || i > 3 || j < -2 || j > 0 ? [] : BANK.filter(r => near(r, i, j, size)).map(r => [r]);
