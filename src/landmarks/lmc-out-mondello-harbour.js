// Outskirts lane "est", Mondello harbour (12 Dec 2026). Read off the Esri aerial (zoom 18, about 0.22 m a pixel) and the earlier Mondello landmark file (lmc-mondello.js):
// the real little port is a quay along the road, a long concrete pier (the pontile) with boats on both sides, two floating pontoons with rows of white motor boats and yachts stern-in
// on both sides, a third pontoon along the west wall of the east mole, and the mole itself: a wide paved quay with a rubble breakwater round its outer edge.
// Built here: the pontoons and their boats (a lean hull: one 5-point prism, a cabin box on about half), the pontile (longer than the old one, see lmc-mondello.js), the rubble of the
// breakwater. The paving of the quay and the mole goes in the tile's paving layer (MONDELLO_PAVING in src/city/roof-fix-aerial.js).
// Not verified from a photo: the boat count and colours (counted from the aerial, hulls white with a few blue and red), the exact length of the pontoons (good to a few metres).
import * as THREE from 'three';
import { defMats as boatMats } from './lmc-mondello.js';
import { box, prism, part, begin, end, groundY, initShared, RNG } from './lmc-kit.js';

const SEAL = -0.2;
// aerial pixels (1600 x 900 view centred on (-2985, -10105), 0.2225 m a pixel) to game metres
const W = (px, py) => [-2985 + (px - 800) * 0.2225, -10105 + (py - 450) * 0.2225];
// [from px, to px, boats on side -1 (left of the way from->to), boats on side +1]
const PONTOONS = [
  { a: [845, 300], b: [1000, 690], n: [27, 27], deck: 1.8 },
  { a: [470, 585], b: [790, 885], n: [22, 14], deck: 1.8 },
  { a: [1035, 285], b: [1098, 445], n: [0, 13], deck: 1.4 },
];
const PIER = { a: [690, 340], b: [812, 642], n: [24, 20] };   // the concrete pontile
const RUBBLE_PX = [[1300, 262], [1352, 292], [1340, 332], [1295, 378], [1245, 432], [1210, 482], [1228, 560], [1248, 607]];
const HULL_COLS = ['#f3f1ea', '#f3f1ea', '#eceae0', '#f3f1ea', '#e6e3d8', '#2c61a8', '#c8342c', '#d9d4c3'];
let MATS = false;

function boat(r, x, z, bowDx, bowDz, len) {
  const y = groundY(x, z); if (y > -0.35) return;   // only afloat
  const w = len * 0.2, yaw = Math.atan2(bowDx, bowDz), M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), L = len / 2;
  const c = HULL_COLS[Math.floor(r() * HULL_COLS.length)];
  prism('mnHull', [[-w, -L], [-w, L * 0.15], [0, L], [w, L * 0.15], [w, -L]], SEAL - 0.15, SEAL + 0.5, { M, c, noao: true });
  if (r() < 0.55) box('mnHull', w * 1.2, 0.7, len * 0.3, { M, p: [0, SEAL + 0.5, -L * 0.2], c: r() < 0.7 ? '#f6f4ee' : '#8aa2b4', noao: true });
}

function buildHarbour() {
  if (!MATS) { MATS = true; initShared(); boatMats(); }
  const r = RNG(9051); begin(SEAL);
  for (const P of PONTOONS) {
    const [ax, az] = W(...P.a), [bx, bz] = W(...P.b), L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
    for (let u = 0; u < L; u += 4) {   // the floating deck, in 4 m lengths, only where there is water under it
      const l = Math.min(4, L - u), mx = ax + tx * (u + l / 2), mz = az + tz * (u + l / 2);
      if (groundY(mx, mz) < -0.1) box('flat', P.deck, 0.35, l + 0.05, { p: [mx, SEAL - 0.1, mz], ry: Math.atan2(tx, tz), c: '#8f9396', noao: true });
    }
    [-1, 1].forEach((side, si) => { const n = P.n[si]; for (let k = 0; k < n; k++) {
      if (r() < 0.08) continue; const u = (k + 0.5) * (L - 6) / n + 4, len = 5.5 + r() * 4.5, d = P.deck / 2 + 0.3 + len / 2;
      boat(r, ax + tx * u + nx * side * d, az + tz * u + nz * side * d, nx * -side, nz * -side, len);   // stern to the pontoon, bow out
    } });
  }
  { // the pontile: a concrete pier, 4.6 m wide, its top 1.1 m above the sea, boats along both sides
    const [ax, az] = W(...PIER.a), [bx, bz] = W(...PIER.b), L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
    box('flat', 4.6, 1.5, L, { p: [(ax + bx) / 2, SEAL - 0.4, (az + bz) / 2], ry: Math.atan2(tx, tz), c: '#c9c3b4', noao: true });
    [-1, 1].forEach((side, si) => { const n = PIER.n[si]; for (let k = 0; k < n; k++) {
      if (r() < 0.1) continue; const u = (k + 0.5) * (L - 8) / n + 6, len = 4.5 + r() * 4, d = 2.3 + 0.3 + len / 2;
      boat(r, ax + tx * u + nx * side * d, az + tz * u + nz * side * d, nx * -side, nz * -side, len);
    } });
  }
  { // the rubble armour round the outer edge of the mole: ragged boulders in two rows
    for (let i = 0; i < RUBBLE_PX.length - 1; i++) {
      const [ax, az] = W(...RUBBLE_PX[i]), [bx, bz] = W(...RUBBLE_PX[i + 1]), L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = tz, nz = -tx;   // normal pointing out to sea (east)
      for (let t = 0; t < L; t += 3.2) for (let row = 0; row < 2; row++) {
        const d = 1.5 + row * 3.6 + r() * 1.4, s = 1.1 + r() * 0.9, x = ax + tx * t + nx * d, z = az + tz * t + nz * d, y = Math.max(groundY(x, z), SEAL - 0.3) + s * 0.25;
        if (groundY(x, z) < -2.2) continue;
        part('flat', new THREE.IcosahedronGeometry(1, 0), { p: [x, y, z], s: [s * 1.3, s * 0.8, s * 1.1], ry: r() * 6, c: ['#c4c2bb', '#aeaca5', '#9a9892'][(r() * 3) | 0], noao: true });
      }
    }
  }
  return end('Mondello harbour pontoons');
}
export const OUT_MONDELLO_HARBOUR = [
  { name: 'Mondello harbour pontoons', x: -2985, z: -10095, radius: 150, skipIds: [], build: buildHarbour },
];
