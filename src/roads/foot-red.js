// The raised footbridges (passerelle) of Viale Regione Siciliana, west side: a slim white bowstring Warren truss with a pale open screen of rails behind it, a dark-red stair box at each end, and for
// one of them a red flared concrete pier in the central reserve.
// Photos looked at (Mapillary, not copied), seen from the carriageways: 3551243071766824, 1438084129859529, 276845894096548 (b1064825711, x -2725 z 954: white lattice with a shallow arched top chord,
// translucent screen, red box with a yellow handrail on the east pavement), 786615065613726 (b326079703, x -2796 z -1037: lattice, red-brown box with a vertical glazed strip),
// 2668635000108554 (b325916307, x -2815 z -21: white lattice over a red tapered concrete pier with a flared head).
// Not verified: whether the span has a roof (drawn open), the box plan (about 4.5 x 6 m by eye), the truss depth and rise, the pier's size, and whether b326079703 and b1064825711 also have a pier
// (only drawn where a photo shows one: PIERS). The stair ramp inside the map data's 12 m end is hidden by the box for its outer half; the rest is drawn as a railed ramp.
// Called from footSteel in bridges.js, in place of its generic truss and steps, for the ids in RED_FOOT.
import * as THREE from 'three';
export const RED_FOOT = new Set(['b1064825711', 'b326079703', 'b325916307']);
const PIERS = { b325916307: 46 };   // arc length of the central reserve under the span, from where the footway crosses the two carriageways in the map data
const WHITE = new THREE.Color('#f0efea'), SCREEN = new THREE.Color('#c4c9cc'), RED = new THREE.Color('#7c2b27'), RED_D = new THREE.Color('#6a2320'), PIER = new THREE.Color('#8f3b35'), GLASS = new THREE.Color('#26343d'), DOOR = new THREE.Color('#25282b');
const HOUSE_L = 6, HOUSE_UP = 3;
// c: { id, B, fquad, po, L, end, P, bar, ground }
export function footRed(c) {
  const { B, fquad, po, L, end, P, bar, ground } = c;
  const s0 = end, s1 = L - end, span = s1 - s0, y = P(s0).y, n = Math.max(6, Math.round(span / 1.6));
  const top = u => 1.5 + 1.25 * Math.sin(Math.PI * u);   // the bowstring: lower at the ends, an arch between
  for (const sg of [1, -1]) {
    const S = (s, h) => { const q = P(s), o = sg * (po - 0.05); return [q.x + q.nx * o, y + h, q.z + q.nz * o]; }, q0 = P(s0), nx = q0.nx * sg, nz = q0.nz * sg;
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, sa = s0 + span * u0, sb = s0 + span * u1;
      bar(S(sa, top(u0)), S(sb, top(u1)), 0.16, nx, nz, WHITE);                                   // top chord
      i % 2 ? bar(S(sa, top(u0)), S(sb, 0.1), 0.09, nx, nz, WHITE) : bar(S(sa, 0.1), S(sb, top(u1)), 0.09, nx, nz, WHITE);   // Warren diagonals
    }
    bar(S(s0, -0.1), S(s1, -0.1), 0.45, nx, nz, WHITE);                                           // the bottom chord and edge beam
    for (const h of [0.35, 0.7, 1.05, 1.4, 1.75]) bar(S(s0, h), S(s1, h), 0.035, nx, nz, SCREEN);   // the open screen: rails, the lower two thirds
  }
  for (const [sa, sb0] of [[0, end], [L, L - end]]) {
    const dir = sb0 > sa ? 1 : -1, sb = sa + dir * HOUSE_L, w = po + 0.35;
    // the ramp between the box and the span: two rails each side
    for (let k = 0; k < 3; k++) {
      const u = sb + (sb0 - sb) * k / 3, v = sb + (sb0 - sb) * (k + 1) / 3, qa = P(u), qb = P(v);
      for (const sg of [1, -1]) {
        const o = sg * (po - 0.1);
        for (const h of [1.1, 0.55]) bar([qa.x + qa.nx * o, qa.y + h, qa.z + qa.nz * o], [qb.x + qb.nx * o, qb.y + h, qb.z + qb.nz * o], h > 1 ? 0.08 : 0.05, qa.nx * sg, qa.nz * sg, WHITE);
      }
    }
    // the box: red walls from the ground to the span's level plus HOUSE_UP, flat roof
    const qo = P(sa), qi = P(sb), yt = y + HOUSE_UP;
    const C = (q, sg, yy) => [q.x + q.nx * sg * w, yy, q.z + q.nz * sg * w];
    const gr = (q, sg) => { const g = ground(q.x + q.nx * sg * w, q.z + q.nz * sg * w); return (g === undefined ? q.y - 6 : g) - 0.4; };
    const tx = qi.x - qo.x, tz = qi.z - qo.z, tl = Math.hypot(tx, tz) || 1, fx = tx / tl, fz = tz / tl;
    for (const sg of [1, -1]) fquad(B, C(qo, sg, gr(qo, sg)), C(qi, sg, gr(qi, sg)), C(qi, sg, yt), C(qo, sg, yt), qo.nx * sg, 0, qo.nz * sg, RED, null, 0.95);
    fquad(B, C(qo, 1, gr(qo, 1)), C(qo, -1, gr(qo, -1)), C(qo, -1, yt), C(qo, 1, yt), -fx, 0, -fz, RED_D, null, 0.9);   // the outer end
    fquad(B, C(qi, 1, gr(qi, 1)), C(qi, -1, gr(qi, -1)), C(qi, -1, yt), C(qi, 1, yt), fx, 0, fz, RED_D, null, 0.9);      // the inner end
    fquad(B, C(qo, 1, yt), C(qo, -1, yt), C(qi, -1, yt), C(qi, 1, yt), 0, 1, 0, RED_D, null, 1);                       // the roof
    // the vertical glazed strip on each long side, near the outer end, and a dark doorway in the outer end
    const gb = (gr(qo, 1) + gr(qo, -1)) / 2 + 1.6, gx = P(sa + dir * 0.8), gy = P(sa + dir * 2.1);
    for (const sg of [1, -1]) {
      const A = q => [q.x + q.nx * sg * (w + 0.04), 0, q.z + q.nz * sg * (w + 0.04)], a = A(gx), b = A(gy);
      fquad(B, [a[0], gb, a[2]], [b[0], gb, b[2]], [b[0], yt - 0.5, b[2]], [a[0], yt - 0.5, a[2]], qo.nx * sg, 0, qo.nz * sg, GLASS, null, 0.8);
    }
    const f = 0.04, ox = -fx, oz = -fz, dy = (gr(qo, 1) + gr(qo, -1)) / 2 + 0.4, D = (sg, yy) => [qo.x + qo.nx * sg * 0.8 + ox * f, yy, qo.z + qo.nz * sg * 0.8 + oz * f];
    fquad(B, D(1, dy), D(-1, dy), D(-1, dy + 2.2), D(1, dy + 2.2), ox, 0, oz, DOOR, null, 0.8);
  }
  // the red flared pier in the central reserve (only where a photo shows one)
  const ps = PIERS[c.id];
  if (ps !== undefined) {
    const q = P(ps), tx = q.nz, tz = -q.nx, g = ground(q.x, q.z);
    if (g !== undefined) {
      const yb = g - 0.3, yh = q.y - 0.35, ring = (yy, a, b) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [q.x + tx * a * i + q.nx * b * j, yy, q.z + tz * a * i + q.nz * b * j]);
      const frus = (y0, a0, b0, y1, a1, b1) => {
        const r0 = ring(y0, a0, b0), r1 = ring(y1, a1, b1);
        for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4, mx = (r0[k][0] + r0[k2][0]) / 2 - q.x, mz = (r0[k][2] + r0[k2][2]) / 2 - q.z, l = Math.hypot(mx, mz) || 1; fquad(B, r0[k], r0[k2], r1[k2], r1[k], mx / l, 0, mz / l, PIER, null, 0.92); }
      };
      const yn = yh - 1.5;
      if (yn > yb + 1) { frus(yb, 0.65, 0.95, yn, 0.85, 1.25); frus(yn, 0.85, 1.25, yh, 1.25, 1.9); }
    }
  }
}
