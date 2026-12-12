// The raised footbridges (passerelle) of Viale Regione Siciliana, west side: a white steel Warren truss with a dark perforated panel behind it, and at each end a red stair house.
// Photos looked at (Mapillary, not copied), seen from the carriageways: 3551243071766824, 1438084129859529, 276845894096548 (b1064825711, x -2725 z 954: white triangle lattice,
// grey panel band, red housing with a yellow handrail on the east pavement), 786615065613726 (b326079703, x -2796 z -1037: lattice, red-brown glazed housing),
// 2668635000108554 (b325916307, x -2815 z -21: white lattice over a red concrete pier).
// Not verified: whether the span has a roof (drawn open), the housing's real length (drawn over the whole 12 m ramp of the map data), the truss depth (2.7 m by eye against cars),
// the red pier of b325916307 (drawn as the same stair house).
// Called from footSteel in bridges.js, in place of its generic truss and steps, for the ids in RED_FOOT.
import * as THREE from 'three';
export const RED_FOOT = new Set(['b1064825711', 'b326079703', 'b325916307']);
const WHITE = new THREE.Color('#ecebe6'), PANEL = new THREE.Color('#737b82'), RED = new THREE.Color('#7e3631'), RED_D = new THREE.Color('#722e2a'), DOOR = new THREE.Color('#25282b');
const TOP = 2.7;
// c: { B, quad, fquad, po, L, end, P, bar, ground }
export function footRed(c) {
  const { B, quad, fquad, po, L, end, P, bar, ground } = c;
  const s0 = end, s1 = L - end, span = s1 - s0, y = P(s0).y, n = Math.max(4, Math.round(span / 2.6));
  for (const sg of [1, -1]) {
    const S = (s, h, inset = 0) => { const q = P(s), o = sg * (po - 0.05 - inset); return [q.x + q.nx * o, y + h, q.z + q.nz * o]; }, nx = P(s0).nx * sg, nz = P(s0).nz * sg;
    const n0 = P(s0), n1 = P(s1);
    // the dark panel, seen from both sides (a little inside the white members)
    const a = S(s0, 0.25, 0.05), b = S(s1, 0.25, 0.05), d = S(s1, TOP - 0.15, 0.05), e = S(s0, TOP - 0.15, 0.05);
    quad(B, a, b, d, e, nx, 0, nz, PANEL, null, 0.9); quad(B, e, d, b, a, -nx, 0, -nz, PANEL, null, 0.8);
    bar(S(s0, TOP), S(s1, TOP), 0.3, nx, nz, WHITE);       // top chord
    bar(S(s0, -0.1), S(s1, -0.1), 0.45, nx, nz, WHITE);    // bottom chord
    for (let i = 0; i < n; i++) {                           // Warren diagonals
      const sa = s0 + span * i / n, sb = s0 + span * (i + 1) / n;
      i % 2 ? bar(S(sa, TOP), S(sb, 0.05), 0.2, nx, nz, WHITE) : bar(S(sa, 0.05), S(sb, TOP), 0.2, nx, nz, WHITE);
    }
    void n0; void n1;
  }
  // the stair houses over the two ramps: red walls from the ground to the roof, which follows the climb
  const HOUSE = Math.min(6, end);
  for (const [sa, sb0] of [[0, end], [L, L - end]]) {
    // the rest of the ramp, between the house and the span: a grey panel parapet that follows the climb
    const dir = sb0 > sa ? 1 : -1, sb = sa + dir * HOUSE;
    for (let k = 0; k < 3; k++) {
      const u = sb + (sb0 - sb) * k / 3, v = sb + (sb0 - sb) * (k + 1) / 3, qa = P(u), qb = P(v);
      for (const sg of [1, -1]) {
        const o = sg * (po - 0.05), A = [qa.x + qa.nx * o, qa.y, qa.z + qa.nz * o], Bq = [qb.x + qb.nx * o, qb.y, qb.z + qb.nz * o];
        const up = h => [[A[0], A[1] + h, A[2]], [Bq[0], Bq[1] + h, Bq[2]]];
        const [a1, b1] = up(0.1), [a2, b2] = up(1.35);
        fquad(B, a1, b1, b2, a2, qa.nx * sg, 0, qa.nz * sg, PANEL, null, 0.95); fquad(B, a1, b1, b2, a2, -qa.nx * sg, 0, -qa.nz * sg, PANEL, null, 0.85);
        bar(a2, b2, 0.16, qa.nx * sg, qa.nz * sg, WHITE);
      }
    }
    const K = 2, w = po + 0.3, col = [];
    for (let k = 0; k <= K; k++) { const s = sa + (sb - sa) * k / K, q = P(s), g = [-1, 1].map(sg => ground(q.x + q.nx * sg * w, q.z + q.nz * sg * w)); col.push({ q, top: q.y + TOP - 0.1, bot: [g[0] === undefined ? q.y - 6 : g[0] - 0.4, g[1] === undefined ? q.y - 6 : g[1] - 0.4] }); }
    const at = (k, sg, yy) => [col[k].q.x + col[k].q.nx * sg * w, yy, col[k].q.z + col[k].q.nz * sg * w];
    for (const sg of [1, -1]) for (let k = 0; k < K; k++) {
      const i = sg > 0 ? 1 : 0, A = col[k], Bq = col[k + 1];
      fquad(B, at(k, sg, A.bot[i]), at(k + 1, sg, Bq.bot[i]), at(k + 1, sg, Bq.top), at(k, sg, A.top), A.q.nx * sg, 0, A.q.nz * sg, k % 2 ? RED : RED_D, null, 0.95);
    }
    for (let k = 0; k < K; k++) fquad(B, at(k, 1, col[k].top), at(k, -1, col[k].top), at(k + 1, -1, col[k + 1].top), at(k + 1, 1, col[k + 1].top), 0, 1, 0, RED, null, 1);
    // the outer end wall, with a dark doorway
    const o = col[0], t = col[K].q, tx = t.x - o.q.x, tz = t.z - o.q.z, tl = Math.hypot(tx, tz) || 1, ox = -tx / tl, oz = -tz / tl;
    fquad(B, at(0, 1, o.bot[1]), at(0, -1, o.bot[0]), at(0, -1, o.top), at(0, 1, o.top), ox, 0, oz, RED, null, 0.9);
    const dh = 0.8, f = 0.04, dy = o.q.y;
    const D = (sg, yy) => [o.q.x + o.q.nx * sg * dh + ox * f, yy, o.q.z + o.q.nz * sg * dh + oz * f];
    fquad(B, D(1, dy), D(-1, dy), D(-1, dy + 2.2), D(1, dy + 2.2), ox, 0, oz, DOOR, null, 0.8);
  }
}
