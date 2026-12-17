// Outskirts, lane sud 2 (12 Dec 2026): special structures of the Oreto valley, built with the landmark kit.
// 1. The Corso dei Mille bridge over the Oreto (the road bridges b24818385 and b360626166 with the cycle path b1154133506): three white steel tube arches with thin hangers.
//    One thin arch over the outer cycle path (east side) and two thick ones either side of the median between the two carriageways. The game drew plain decks with a railing.
//    Photos looked at (Mapillary, not copied): 331133638516060, 539974953819879, 577936009858658, 187721523174365, 947778986061017 (2019 to 2022, from the carriageways, white arches over the pavements, hangers, grey railings).
//    Arch ends read off the Esri aerial (12.5 px per metre, ends within about 1.5 m); the deck height at the ends is the game's own ground there.
//    Not verified: the rise (about 5.5 m for the thin arch, 8 m for the thick ones, read by eye against cars and lamp posts), the lean of the thick arches (photo 539974953819879 suggests they tilt a little; drawn upright),
//    the hanger count and spacing, the cross-section (drawn as round tubes).
import * as THREE from 'three';
import { cyl, bx, defMat, initShared, begin, end, groundY } from './lmc-kit.js';

const WHITE = '#eeeeea';
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
// a tube from a to b ([x, y, z]), radius r
function tube(a, b, r, seg = 6, c = WHITE) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); if (len < 0.01) return;
  _q.setFromUnitVectors(_up, d.normalize());
  const M = new THREE.Matrix4().compose(new THREE.Vector3(a[0], a[1], a[2]), _q, new THREE.Vector3(1, 1, 1));
  cyl('flat', r, r, len * 1.03, seg, { M, c, noao: true });
}
// a tied arch: springing points A and B on the deck (ground height there + 0.25), rise in the middle, N rib pieces, hangers every second joint
function arch(A, B, rise, r, nHang, rh = 0.053) {
  const ya = groundY(A[0], A[1]) + 0.25, yb = groundY(B[0], B[1]) + 0.25, N = 14, P = [];
  for (let i = 0; i <= N; i++) { const t = i / N; P.push([A[0] + (B[0] - A[0]) * t, ya + (yb - ya) * t + rise * 4 * t * (1 - t), A[1] + (B[1] - A[1]) * t]); }
  for (let i = 0; i < N; i++) tube(P[i], P[i + 1], r, 6);
  for (const h of [.39,.86]) tube([A[0],ya+h,A[1]],[B[0],yb+h,B[1]],.055,4,'#9ba3a8');
  for (let k = 1; k <= nHang; k++) {
    const t = k / (nHang + 1), i = Math.round(t * N), p = P[i], deck = ya + (yb - ya) * (i / N);
    tube([p[0], deck + 0.1, p[2]], p, rh, 4);
  }
  for (const [x, z, y] of [[A[0], A[1], ya], [B[0], B[1], yb]]) bx('flat', null, x - 0.6, x + 0.6, y - 0.4, y + 0.5, z - 0.6, z + 0.6, { c: WHITE });
}
function buildMilleArches() {
  initShared(); begin(groundY(1160, 1060));
  arch([1155.2, 1043.2], [1179.2, 1061.6], 5.5, 0.4, 9);    // thin arch over the cycle path, east side
  arch([1146.8, 1050.4], [1174.4, 1071.2], 8, 0.55, 6);      // thick arch, median edge of the north-west carriageway
  arch([1140.8, 1058.4], [1168.8, 1079.6], 8, 0.55, 6);      // thick arch, median edge of the south-east carriageway
  return end('Ponte Corso dei Mille, archi');
}
export const OUT_SUD2 = [
  { name: 'Ponte Corso dei Mille, archi', x: 1160, z: 1061, radius: 40, skipIds: [], build: buildMilleArches },
];
