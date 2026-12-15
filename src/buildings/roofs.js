// Rooftops of Palermo, built in code into the buildings' merged buffers (src/buildings/buildings.js), like the street clutter (src/buildings/clutter.js): no draw call of their own.
// Old town: from the air the centro storico is a field of terracotta coppi, hipped round each block and round its courtyards, with terraces in between.
// ringRoof() lays that roof on any footprint, convex or not, with courtyards: every wall gets a slope that rises inward to a line set back d metres
// (the outline inset by d, mitred at the corners), and what is left in the middle is a flat terrace at ridge height.
// ?roofs=off leaves the new roofs out (for comparing).

import { ROOF_UV } from './roof-kit.js';
export const ROOFS = typeof location === 'undefined' || new URLSearchParams(location.search).get('roofs') !== 'off';

// Every ring is wound so that (uz, -ux) of each edge points away from the building (src/buildings/buildings.js: outer ring positive area, courtyards reversed).
// Inset each ring by d along -normal, mitred. Returns null when the inset folds (an edge flips, a corner shoots out, rings cross).
export function insetRings(rings, d, dE = null) {   // dE: optional per-edge set-backs (dE[ring][edge]), else d everywhere
  const out = [];
  for (let r = 0; r < rings.length; r++) {
    const pts = rings[r], N = pts.length, q = [];
    for (let i = 0; i < N; i++) {
      const p = pts[(i + N - 1) % N], c = pts[i], n = pts[(i + 1) % N];
      let ax = c[0] - p[0], az = c[1] - p[1], bx = n[0] - c[0], bz = n[1] - c[1];
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la < 1e-4 || lb < 1e-4) return null;
      ax /= la; az /= la; bx /= lb; bz /= lb;
      const n1x = az, n1z = -ax, n2x = bz, n2z = -bx, dot = n1x * n2x + n1z * n2z;
      if (dot < -0.6) return null;   // a needle corner: the mitre would shoot far out
      const d1 = dE ? dE[r][(i + N - 1) % N] : d, d2 = dE ? dE[r][i] : d, cr = ax * bz - az * bx;
      if (Math.abs(cr) < 0.08) { const dm = (d1 + d2) / 2; q.push([c[0] - (n1x + n2x) / 2 * dm, c[1] - (n1z + n2z) / 2 * dm, dm]); continue; }   // nearly straight on
      // where the two offset lines meet: c - n1 d1 + a t = c - n2 d2 + b s
      const ox = -n2x * d2 + n1x * d1, oz = -n2z * d2 + n1z * d1, t = (ox * bz - oz * bx) / cr;
      q.push([c[0] - n1x * d1 + ax * t, c[1] - n1z * d1 + az * t, (d1 + d2) / 2]);
    }
    for (let i = 0; i < N; i++) {   // no edge may turn round
      const a = pts[i], b = pts[(i + 1) % N], A = q[i], B = q[(i + 1) % N];
      if ((b[0] - a[0]) * (B[0] - A[0]) + (b[1] - a[1]) * (B[1] - A[1]) <= 0.05) return null;
    }
    out.push(q);
  }
  // no two inset edges may cross (within a ring or between the outline and a courtyard)
  const E = [];
  for (const q of out) for (let i = 0; i < q.length; i++) E.push([q[i], q[(i + 1) % q.length]]);
  if (E.length > 260) return null;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
    const [a, b] = E[i], [c, e] = E[j];
    if (a === c || a === e || b === c || b === e) continue;
    const d1 = cr(c, e, a), d2 = cr(c, e, b), d3 = cr(a, b, c), d4 = cr(a, b, e);
    if (((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))) return null;
  }
  return out;
}

// The outline the slopes follow: walls shorter than minLen merged away and near-straight runs straightened (lidar-traced outlines have many 1 m steps,
// which fold as soon as they are inset). The flat roof stays under it at the eave, so where the two part by a few decimetres nothing shows through.
export function simplifyRing(pts, tol = 0.5, minLen = 1.4) {
  let P = pts.slice();
  for (let pass = 0; pass < 4 && P.length > 3; pass++) {
    let changed = false;
    for (let i = 0; i < P.length && P.length > 3; i++) {
      const N = P.length, a = P[(i + N - 1) % N], b = P[i], c = P[(i + 1) % N];
      const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1, off = Math.abs((b[0] - a[0]) * dz - (b[1] - a[1]) * dx) / l;
      const lab = Math.hypot(b[0] - a[0], b[1] - a[1]), lbc = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (off < tol || (Math.min(lab, lbc) < minLen && off < tol * 2.4)) { P.splice(i, 1); i--; changed = true; }
    }
    if (!changed) break;
  }
  return P;
}

// Try a set-back of dMax metres, then smaller ones, until the inset holds. Returns { d, inner } or null.
// How deep the building is behind each wall: a ray from the wall's middle straight in, to the first other wall (outline or courtyard).
export function edgeDepths(rings) {
  const E = []; for (const P of rings) for (let i = 0; i < P.length; i++) E.push([P[i], P[(i + 1) % P.length]]);
  return rings.map(P => P.map((a, i) => {
    const b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, rx = -dz / l, rz = dx / l;   // -normal: inward
    let best = 1e9;
    for (const [c, e] of E) {
      const sx = e[0] - c[0], sz = e[1] - c[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue;
      const t = ((c[0] - mx) * sz - (c[1] - mz) * sx) / den, u = ((c[0] - mx) * rz - (c[1] - mz) * rx) / den;
      if (t > 0.05 && u >= 0 && u <= 1 && t < best) best = t;
    }
    return Math.min(best, l);   // a hip end: no deeper than the wall is long (the end of a wing sets back half its width)
  }));
}

export function fitRing(rings, dMax) {
  // first each wall its own set-back (half the depth behind it, so the slopes of a narrow wing meet at a ridge and a deep block keeps a terrace in the middle)
  const dep = edgeDepths(rings);
  for (const k of [0.46, 0.4, 0.32]) {
    const dE = dep.map(R => R.map(w => Math.max(1.1, Math.min(dMax, w * k))));
    const inner = insetRings(rings, 0, dE);
    if (inner) return { d: dMax, dE, inner };
  }
  for (const d of [dMax, dMax * 0.8, dMax * 0.62, dMax * 0.48, dMax * 0.36, dMax * 0.26, dMax * 0.19]) {
    if (d < 1.1) break;
    const inner = insetRings(rings, d);   // uniform: every vertex carries d
    if (inner) return { d, inner };
  }
  return null;
}

// Small convex roofs have a ridge, sometimes just one point. Project the
// courses into the plane of each face. In ridge coordinates both corners
// at a short end can have the same UV, smearing a whole hip into a stripe.
// Local UVs also avoid losing detail to distant world coordinates.
export function hipSlopes(gb, points, ridge, ax, az, y, rise, lay, col, k) {
  const { ua, ub, vm } = ridge;
  const peak = p => {
    const u = Math.min(ub, Math.max(ua, p[0] * ax + p[1] * az));
    return [u * ax - vm * az, u * az + vm * ax];
  };
  const n = points.length;
  let A = peak(points[0]);
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n], B = peak(b);
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < .001) { A = B; continue; }
    const ux = dx / len, uz = dz / len;
    const top = q => {
      const x = q[0] - a[0], z = q[1] - a[1];
      return [q[0], y + rise, q[1], (x * ux + z * uz) / 3,
        Math.hypot(rise, z * ux - x * uz) * 1.15 / 3, k];
    };
    const e = [a[0], y, a[1], 0, 0, k * .92], high = top(B);
    gb.tUp(e, [b[0], y, b[1], len / 3, 0, k * .92], high, lay, col);
    if (Math.hypot(A[0] - B[0], A[1] - B[1]) > .05) gb.tUp(e, high, top(A), lay, col);
    A = B;
  }
}

// The slopes: one quad per wall from the eave (y0) to the set-back line (y1). Texture laid along the wall and up the slope (3 m a tile, as the hipped roofs).
export function ringSlopes(gb, rings, inner, y0, pitch, lay, col, k = 1, eave = 0.35, fascia = null) {   // each set-back vertex stands pitch * its set-back above the eave (inner[r][i][2])
  // the eave: the coppi run on past the wall by `eave` metres (the same plane, so lower), ending in a thin fascia (the gutter board)
  const out = eave > 0 ? insetRings(rings, -eave) : null, ye = y0 - eave * pitch;
  for (let r = 0; r < rings.length; r++) {
    const P = out ? out[r] : rings[r], Q = inner[r], N = P.length, yb = out ? ye : y0;
    for (let i = 0; i < N; i++) {
      const a = P[i], b = P[(i + 1) % N], A = Q[i], B = Q[(i + 1) % N];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.02) continue;
      const ux = dx / l, uz = dz / l, nx = uz, nz = -ux, u = p => (p[0] * ux + p[1] * uz) / 3;
      const de = (A[2] + B[2]) / 2 + (out ? eave : 0), sl = Math.hypot(de * pitch, de), ny = de / sl, nh = de * pitch / sl, v = sl * 1.15 / 3;
      const kk = k * (0.96 + 0.08 * (((i * 7 + r * 3) % 5) / 4));   // each slope a touch lighter or darker, as the sun and the moss have it
      gb.q([a[0], yb, a[1], u(a), 0, kk * 0.92], [b[0], yb, b[1], u(b), 0, kk * 0.92], [B[0], y0 + B[2] * pitch, B[1], u(B), v, kk], [A[0], y0 + A[2] * pitch, A[1], u(A), v, kk], nx * nh, ny, nz * nh, lay, col);
      if (out && fascia) gb.q([a[0], yb - 0.14, a[1], 0, 0, .8], [b[0], yb - 0.14, b[1], .3, 0, .8], [b[0], yb, b[1], .3, .1, .85], [a[0], yb, a[1], 0, .1, .85], nx, 0, nz, fascia.L, fascia.col);
    }
  }
  return !!out;
}

// The colour of an old-town coppi roof, as a multiplier over the 'tiles' layer (already terracotta): most a warm faded orange, some newer and redder,
// some grey with age and lichen. h is a 0..1 hash of the building.
export function coppiTint(THREE, h, h2) {   // multipliers over the 'tiles' layer: blue above red takes the orange down to the dusty, sun-bleached coppi of the photos
  const c = new THREE.Color();
  if (h < 0.18) c.setRGB(0.82, 1.1, 1.36);         // weathered, greyed by lichen and dust
  else if (h < 0.3) c.setRGB(1.02, 1.0, 1.0);      // newer, brighter
  else if (h < 0.4) c.setRGB(0.86, 0.86, 0.88);    // dark and old
  else c.setRGB(0.93, 1.0, 1.1);                   // most: a dusty faded orange
  return c.multiplyScalar(0.92 + 0.12 * h2);
}

// Chimneys (comignoli) on a ring roof: a plastered stack standing on a slope, a little cap on top. n of them, on the longer walls.
export function chimneys(gb, rings, inner, y0, pitch, col, n, R, L) {
  const P = rings[0], Q = inner[0], N = P.length;
  for (let j = 0; j < n; j++) {
    const i = (R() * N) | 0, a = P[i], b = P[(i + 1) % N], A = Q[i], B = Q[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 4) continue;
    const t = 0.2 + 0.6 * R(), s = 0.45 + 0.35 * R(), ex = a[0] + (b[0] - a[0]) * t, ez = a[1] + (b[1] - a[1]) * t, ix = A[0] + (B[0] - A[0]) * t, iz = A[1] + (B[1] - A[1]) * t, de = A[2] + (B[2] - A[2]) * t;
    const x = ex + (ix - ex) * s, z = ez + (iz - ez) * s, y = y0 + de * s * pitch, w = 0.5 + 0.25 * R(), h = 0.9 + 0.6 * R(), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    const C4 = (hw, hd) => [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [x + ux * u - uz * v, z + uz * u + ux * v]);
    const side = (Pp, y1, y2, c, k) => { for (let q = 0; q < 4; q++) { const p = Pp[q], r = Pp[(q + 1) % 4], dx = r[0] - p[0], dz = r[1] - p[1], ll = Math.hypot(dx, dz) || 1; gb.q([p[0], y1, p[1], 0, 0, k * .85], [r[0], y1, r[1], .2, 0, k * .85], [r[0], y2, r[1], .2, .3, k], [p[0], y2, p[1], 0, .3, k], dz / ll, 0, -dx / ll, L, c); } };
    const S = C4(w / 2, w / 2), T = C4(w / 2 + 0.08, w / 2 + 0.08);
    side(S, y - 0.4, y + h, col, 1);
    side(T, y + h, y + h + 0.1, col, 0.8);
    gb.q([T[0][0], y + h + 0.1, T[0][1], 0, 0, .7], [T[1][0], y + h + 0.1, T[1][1], 1, 0, .7], [T[2][0], y + h + 0.1, T[2][1], 1, 1, .7], [T[3][0], y + h + 0.1, T[3][1], 0, 1, .7], 0, 1, 0, L, col);
  }
}

// ---------- terrace life ----------
// A Palermo terrace (from the photos: Via Maqueda, the Kalsa, the 60s palazzine): the stair housing (casotto) with its door, a cluster of water tanks
// (the city has rationed water for decades: blue and white plastic drums upright, grey steel and blue plastic lying on stands), TV aerials, a dish or two,
// a solar water heater, split AC units, a washing line on two posts, now and then a tin-roofed shed and a row of pots.
// Everything is boxes, few-sided cylinders and flat cards in the building chunk's two merged buffers (gb opaque, rb cutout).
// About 60 to 220 triangles a terrace, by its size.
export const ROOF_COUNT = { terraces: 0, tanks: 0, casotti: 0, aerials: 0, dishes: 0, solar: 0, ac: 0, lines: 0, sheds: 0 };

export function makeTerrace({ THREE, LID, CL, inPoly, KIT_LEAF = null }) {
  const C = c => new THREE.Color(c), L = LID.blank, hardware = LID.roof_kit;
  const TANK_UP = [C('#3f7fc4'), C('#3a74b8'), C('#e9e9e2'), C('#e3e1d6'), C('#2d2f31'), C('#d8cfb4'), C('#4a86c8')];   // upright plastic drums: mostly blue, some white, the odd black or beige
  const TANK_LY = [C('#a3a8aa'), C('#9a9fa0'), C('#3f7fc4'), C('#e6e6de'), C('#b0b2ad')];   // lying: galvanised steel or plastic
  const GUAINA = [C('#c4c8ca'), C('#b7bbbd'), C('#5e5d5a'), C('#7b4a3c'), C('#9b9a94')];   // silver paint, black membrane, red-brown, grey
  const WHITE = C('#ffffff'), STAND = C('#6d6e6b'), DOOR = [C('#5b4a3a'), C('#3f5e4a'), C('#6b6f73'), C('#7a5536')], DARK = C('#3a3a3a'), FRAME = C('#b9bcbc'), POLE = C('#8d8f8c'), TIN = C('#8e938f'), TIN2 = C('#b2b5b0');

  // a box: centre (cx, cz), w along angle a, d across, from y0 to y1; sides lit by their own normal
  function box(gb, cx, cz, w, d, a, y0, y1, col, k = 1, top = true, lay = L) {
    const c = Math.cos(a), s = Math.sin(a), hw = w / 2, hd = d / 2;
    const P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [cx + u * c - v * s, cz + u * s + v * c]);
    for (let i = 0; i < 4; i++) {
      const p = P[i], q = P[(i + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
      gb.q([p[0], y0, p[1], 0, 0, k * .82], [q[0], y0, q[1], l / 3, 0, k * .82], [q[0], y1, q[1], l / 3, (y1 - y0) / 3, k], [p[0], y1, p[1], 0, (y1 - y0) / 3, k], dz / l, 0, -dx / l, lay, col);
    }
    if (top) gb.q([P[0][0], y1, P[0][1], 0, 0, k], [P[1][0], y1, P[1][1], 1, 0, k], [P[2][0], y1, P[2][1], 1, 1, k], [P[3][0], y1, P[3][1], 0, 1, k], 0, 1, 0, lay, col);
    return P;
  }
  // a thin upright bar (a mast, a post): two crossed cards, 4 triangles
  function bar(gb, x, z, y0, y1, w, col) {
    const h = w / 2;
    gb.q([x - h, y0, z, 0, 0, 1], [x + h, y0, z, .1, 0, 1], [x + h, y1, z, .1, .1, 1], [x - h, y1, z, 0, .1, 1], 0, 0, 1, L, col);
    gb.q([x, y0, z - h, 0, 0, .9], [x, y0, z + h, .1, 0, .9], [x, y1, z + h, .1, .1, .9], [x, y1, z - h, 0, .1, .9], 1, 0, 0, L, col);
  }
  // a thin horizontal rod of length l along angle a at height y: one upright card, 2 triangles
  function rod(gb, x, z, y, l, a, w, col) {
    const ux = Math.cos(a) * l / 2, uz = Math.sin(a) * l / 2;
    gb.q([x - ux, y - w / 2, z - uz, 0, 0, 1], [x + ux, y - w / 2, z + uz, .1, 0, 1], [x + ux, y + w / 2, z + uz, .1, .1, 1], [x - ux, y + w / 2, z - uz, 0, .1, 1], -Math.sin(a), 0.5, Math.cos(a), L, col);
  }
  // an upright cylinder, n sides, with a cap
  function cylUp(gb, cx, cz, r, y0, y1, col, n = 6, k = 1) {
    const [u0, v0, u1, v1] = ROOF_UV.upright, [l, b, right, top] = ROOF_UV.lid;
    const du = (u1 - u0) / n, radius = (right - l) / 2;
    let x0 = cx + r, z0 = cz, prevU = right, prevV = b + radius;
    for (let i = 0; i < n; i++) {
      const a = (i + 1) * Math.PI * 2 / n, am = (i + .5) * Math.PI * 2 / n;
      const c = Math.cos(a), s = Math.sin(a), x1 = cx + c * r, z1 = cz + s * r;
      const u = u0 + i * du, lidU = l + radius * (1 + c), lidV = b + radius * (1 + s);
      gb.q([x0, y0, z0, u, v0, k * .8], [x1, y0, z1, u + du, v0, k * .8], [x1, y1, z1, u + du, v1, k], [x0, y1, z0, u, v1, k], Math.cos(am), 0, Math.sin(am), hardware, col);
      if (i >= 1 && i <= n - 2) gb.tUp([cx + r, y1, cz, right, top - radius, k], [x0, y1, z0, prevU, prevV, k], [x1, y1, z1, lidU, lidV, k], hardware, col);
      x0 = x1; z0 = z1; prevU = lidU; prevV = lidV;
    }
  }
  // a lying cylinder along angle a, centre (cx, y, cz), radius r, length l; n sides, two end caps
  function cylLy(gb, cx, y, cz, r, l, a, col, n = 6, k = 1) {
    const ux = Math.cos(a), uz = Math.sin(a), px = -uz, pz = ux, h = l / 2;
    const [u0, v0, u1, v1] = ROOF_UV.horizontal, dv = (v1 - v0) / n;
    const [left, bottom, right, top] = ROOF_UV.end;
    const ring = Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * 6.2832; return [Math.cos(t), Math.sin(t)]; });   // (across, up)
    for (let i = 0; i < n; i++) {
      const [c0, s0] = ring[i], [c1, s1] = ring[(i + 1) % n], cm = (c0 + c1) / 2, sm = (s0 + s1) / 2, ml = Math.hypot(cm, sm);
      const A = [cx - ux * h + px * c0 * r, y + s0 * r, cz - uz * h + pz * c0 * r], B = [cx + ux * h + px * c0 * r, y + s0 * r, cz + uz * h + pz * c0 * r];
      const Cc = [cx + ux * h + px * c1 * r, y + s1 * r, cz + uz * h + pz * c1 * r], D = [cx - ux * h + px * c1 * r, y + s1 * r, cz - uz * h + pz * c1 * r];
      const kk = k * (0.8 + 0.2 * Math.max(0, sm / ml));
      const v = v0 + i * dv;
      gb.q([...A, u0, v, kk], [...B, u1, v, kk], [...Cc, u1, v + dv, kk], [...D, u0, v + dv, kk], px * cm / ml, sm / ml, pz * cm / ml, hardware, col);
    }
    for (const e of [-1, 1]) for (let i = 1; i < n - 1; i++) {   // the ends
      const p = j => [cx + ux * h * e + px * ring[j][0] * r, y + ring[j][1] * r, cz + uz * h * e + pz * ring[j][0] * r,
        left + (right - left) * (.5 + .5 * ring[j][0]), bottom + (top - bottom) * (.5 + .5 * ring[j][1]), k * .9];
      gb.t(p(0), p(i), p(i + 1), ux * e, 0, uz * e, hardware, col);
    }
  }
  // a TV aerial: a mast and two or three crossbars (a Yagi seen from afar)
  function aerial(gb, x, z, y, h, a, R) {
    bar(gb, x, z, y, y + h, 0.07, POLE);
    const n = 2 + (R() < 0.5);
    for (let i = 0; i < n; i++) { const yy = y + h - 0.15 - i * 0.55; rod(gb, x, z, yy, 1.3 - i * 0.25, a, 0.05, POLE); }
  }
  // a solar water heater on its frame: the panel tilted to the south (+z), the tank lying across its top
  function solar(gb, supports, x, z, y) {
    const w = 2.0, dz = 1.0, yb = y + 0.35, yt = y + 1.25, z0 = z + 0.5, z1 = z - 0.5;
    const n = [0, Math.cos(0.73), Math.sin(0.73)];
    const [u, v, U, V] = ROOF_UV.collector;
    gb.q([x - w / 2, yb, z0, u, v, 1], [x + w / 2, yb, z0, U, v, 1], [x + w / 2, yt, z1, U, V, 1], [x - w / 2, yt, z1, u, V, 1], n[0], n[1], n[2], hardware, WHITE);
    gb.q([x - w / 2, yb, z0, 0, 0, .7], [x + w / 2, yb, z0, 1, 0, .7], [x + w / 2, yt, z1, 1, 1, .7], [x - w / 2, yt, z1, 0, 1, .7], 0, -n[1], -n[2], L, FRAME);   // its back
    bar(supports, x - w / 2 + 0.05, z1, y, yt, 0.06, FRAME); bar(supports, x + w / 2 - 0.05, z1, y, yt, 0.06, FRAME);
    cylLy(gb, x, yt + 0.28, z1 - 0.1, 0.28, w + 0.1, 0, TANK_UP[2], 5);
    ROOF_COUNT.solar++;
  }

  // gb opaque, rb cutout; outer/holes the terrace (rings as src/buildings/buildings.js winds them), y its floor, area m2, seed a number, o: { col: plaster, pw: post-war block }
  function terrace(gb, rb, outer, holes, y, area, seed, o = {}) {
    if (area < 30) return;
    // Thin supports are cards. In the opaque front-face batch both
    // crossed planes disappear from one quadrant, leaving bars in the sky.
    // Use the existing two-sided batch with the same opaque white texel.
    const supports = rb || gb;
    let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const p of outer) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    const rings = [outer, ...holes], taken = [];
    const clear = (x, z) => {
      let m = 1e9;
      for (const ring of rings) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
        let t = L2 > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
      }
      for (const [tx, tz, tr] of taken) m = Math.min(m, Math.hypot(x - tx, z - tz) - tr);
      return m;
    };
    const spot = (cl, near) => {
      for (let i = 0; i < 16; i++) {
        const x = near && i < 10 ? near[0] + (R() - 0.5) * near[2] : x0 + R() * (x1 - x0), z = near && i < 10 ? near[1] + (R() - 0.5) * near[2] : z0 + R() * (z1 - z0);
        if (!inPoly(outer, x, z) || holes.some(h => inPoly(h, x, z))) continue;
        if (clear(x, z) >= cl) return [x, z];
      }
      return null;
    };
    // the wall direction of the terrace's longest edge: things line up with the building
    let ang = 0, bl = 0;
    for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
    ROOF_COUNT.terraces++;
    const big = Math.min(1, area / 400);

    // the stair housing (casotto): plaster like the building, a door, a thin slab on top that juts out a little
    let cas = null;
    if (area > 55 && R() < 0.85) {
      const w = 2.4 + R() * 1.2, d = 2.6 + R() * 1.6, h = 2.4 + R() * 0.35, p = spot(Math.max(w, d) / 2 + 0.3);
      if (p) {
        const col = (o.col || C('#d9d0bc')).clone().multiplyScalar(0.97 + 0.08 * R());
        const P = box(gb, p[0], p[1], w, d, ang, y, y + h, col, 1, false);
        box(gb, p[0], p[1], w + 0.3, d + 0.3, ang, y + h, y + h + 0.14, col.clone().multiplyScalar(0.92), 1);
        const f = (R() * 4) | 0, a = P[f], b = P[(f + 1) % 4], ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez), nx = ez / el, nz = -ex / el, m = 0.5 + (R() - 0.5) * 0.3, dw = 0.9 / el;
        const dx0 = a[0] + ex * (m - dw / 2) + nx * 0.02, dz0 = a[1] + ez * (m - dw / 2) + nz * 0.02, dx1 = a[0] + ex * (m + dw / 2) + nx * 0.02, dz1 = a[1] + ez * (m + dw / 2) + nz * 0.02;
        const [u, v, U, V] = ROOF_UV.door;
        gb.q([dx0, y, dz0, u, v, .9], [dx1, y, dz1, U, v, .9], [dx1, y + 2.05, dz1, U, V, .9], [dx0, y + 2.05, dz0, u, V, .9], nx, 0, nz, hardware, DOOR[(R() * DOOR.length) | 0]);
        cas = [p[0], p[1], Math.max(w, d) * 0.75, y + h + 0.14, P]; taken.push([p[0], p[1], Math.max(w, d) / 2 + 0.2]); ROOF_COUNT.casotti++;
        if (R() < 0.45) {
          // Keep the same five random samples per drum but fit pairs and trios
          // to the rotated slab. Independent world-axis offsets merged tanks.
          const nt = 1 + (R() < .5) + (R() < .3), ca = Math.cos(ang), sa = Math.sin(ang);
          const limit = Math.min(.65, Math.min(w, d) / 4 - .04), gap = limit + .04;
          for (let i = 0; i < nt; i++) {
            const u = (nt === 1 ? (w - 1.4) : .02) * (R() - .5) + (nt > 1 && i < 2 ? (2 * i - 1) * gap : 0);
            const v = nt < 3 ? (d - 1.4) * (R() - .5) : (R() - .5) * .02 + (i === 2 ? .87 : -.87) * gap;
            const rr = .45 + R() * (limit - .45);
            cylUp(gb, p[0] + u * ca - v * sa, p[1] + u * sa + v * ca, rr, cas[3], cas[3] + 1.1 + R() * .5, TANK_UP[(R() * TANK_UP.length) | 0], 6);
            ROOF_COUNT.tanks++;
          }
        }
      }
    }

    // patches of the waterproofing (guaina): silver-painted, black or red-brown sheets laid over the old floor, the commonest look of a terrace from above
    const nPatch = Math.round(0.8 + (0.8 + 2.4 * big) * R());
    for (let i = 0; i < nPatch; i++) {
      let w = 2.5 + R() * 5 * (0.4 + big), d = 2 + R() * 4 * (0.4 + big); const p = spot(0.3); if (!p) continue;
      const ca = Math.cos(ang), sa = Math.sin(ang), c = (u, v) => [p[0] + ca * u - sa * v, p[1] + sa * u + ca * v];
      let Q = null;
      for (let t = 0; t < 3 && !Q; t++, w *= 0.6, d *= 0.6) { const q4 = [c(-w / 2, -d / 2), c(w / 2, -d / 2), c(w / 2, d / 2), c(-w / 2, d / 2)]; if (q4.every(q => inPoly(outer, q[0], q[1]) && !holes.some(h => inPoly(h, q[0], q[1])))) Q = q4; }
      if (!Q) continue;
      const col = GUAINA[(R() * GUAINA.length) | 0], yy = y + 0.015 + i * 0.004;
      gb.tUp([Q[0][0], yy, Q[0][1], 0, 0, 1], [Q[1][0], yy, Q[1][1], 1, 0, 1], [Q[2][0], yy, Q[2][1], 1, 1, 1], L, col); gb.tUp([Q[0][0], yy, Q[0][1], 0, 0, 1], [Q[2][0], yy, Q[2][1], 1, 1, 1], [Q[3][0], yy, Q[3][1], 0, 1, 1], L, col);
    }
    // a row of drums along a parapet (the photos: four or five blue and white drums in a line against the wall)
    if (R() < 0.45 + 0.3 * big) {
      const i = (R() * outer.length) | 0, a = outer[i], b = outer[(i + 1) % outer.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > 4) {
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = -uz, nz = ux, n = Math.min(6, 2 + Math.floor(R() * (l - 3) / 1.6)), t0 = 1 + R() * Math.max(0, l - 2 - n * 1.45), col0 = (R() * TANK_UP.length) | 0;
        for (let j = 0; j < n; j++) {
          const rr = 0.52 + 0.1 * R(), x = a[0] + ux * (t0 + j * 1.45) + nx * (rr + 0.45), z = a[1] + uz * (t0 + j * 1.45) + nz * (rr + 0.45);
          if (clear(x, z) < rr + 0.2) continue;
          cylUp(gb, x, z, rr, y, y + 1.3 + 0.4 * R(), TANK_UP[R() < 0.7 ? col0 : (R() * TANK_UP.length) | 0], 6); taken.push([x, z, rr + 0.1]); ROOF_COUNT.tanks++;
        }
      }
    }
    // water tanks: a cluster, near the casotto when there is one
    const nTank = Math.max(2, Math.min(7, Math.round((1.2 + 2.6 * big) * (0.6 + 0.8 * R()))));
    const near = cas ? [cas[0], cas[1], cas[2] * 2 + 3] : null;
    for (let i = 0; i < nTank; i++) {
      if (R() < 0.62) {   // upright drum on a low block stand
        const rr = 0.5 + R() * 0.25, p = spot(rr + 0.35, near); if (!p) continue;
        const st = R() < 0.5 ? 0.3 : 0; if (st) box(gb, p[0], p[1], rr * 1.7, rr * 1.7, ang, y, y + st, STAND, 0.9, false);   // on a block stand, or straight on the floor
        cylUp(gb, p[0], p[1], rr, y + st, y + st + 1.2 + R() * 0.6, TANK_UP[(R() * TANK_UP.length) | 0], 6);
        taken.push([p[0], p[1], rr + 0.15]);
      } else {   // lying on two trestles
        const rr = 0.42 + R() * 0.2, l = 1.6 + R() * 0.8, p = spot(l / 2 + 0.3, near); if (!p) continue;
        const a = ang + (R() < 0.5 ? 0 : 1.5708), ca = Math.cos(a), sa = Math.sin(a);
        for (const e of [-0.35, 0.35]) rod(supports, p[0] + ca * l * e, p[1] + sa * l * e, y + 0.17, rr * 1.7, a + 1.5708, 0.35, STAND);   // two trestles
        cylLy(gb, p[0], y + 0.35 + rr, p[1], rr, l, a, TANK_LY[(R() * TANK_LY.length) | 0], 5);
        taken.push([p[0], p[1], l / 2]);
      }
      ROOF_COUNT.tanks++;
    }

    // TV aerials: on the casotto, or on the terrace
    const nAer = (R() < 0.75) + (R() < 0.35 * (0.5 + big)) + (R() < 0.15 * big);
    for (let i = 0; i < nAer; i++) {
      if (cas && i === 0) { const P = cas[4], q = P[(R() * 4) | 0]; aerial(supports, q[0] * 0.8 + cas[0] * 0.2, q[1] * 0.8 + cas[1] * 0.2, cas[3], 2.2 + R() * 1.6, R() * 3.14, R); }
      else { const p = spot(0.6); if (p) aerial(supports, p[0], p[1], y, 2.6 + R() * 2.2, R() * 3.14, R); }
      ROOF_COUNT.aerials++;
    }
    // satellite dishes on short poles, all looking south
    const nDish = (R() < 0.45) + (R() < 0.22 * (0.5 + big));
    for (let i = 0; i < nDish; i++) { const p = spot(0.7); if (!p) continue; bar(supports, p[0], p[1], y, y + 1.0, 0.06, POLE); if (CL.dish(gb, p[0], y + 0.9, p[1] - 0.1, { ux: 1, uz: 0, nx: 0, nz: 1 })) ROOF_COUNT.dishes++; taken.push([p[0], p[1], 0.5]); }
    // a solar water heater
    if (R() < 0.22 + 0.15 * big) { const p = spot(1.3); if (p) { solar(gb, supports, p[0], p[1], y); taken.push([p[0], p[1], 1.2]); } }
    // split AC units, standing on the terrace (more on the post-war blocks)
    const nAc = Math.round(R() * (o.pw ? 3 : 1.6) * (0.4 + big));
    for (let i = 0; i < nAc; i++) { const p = spot(0.6); if (!p) continue; const a = ang + ((R() * 4) | 0) * 1.5708; CL.acUnit(gb, p[0], y, p[1], { ux: Math.cos(a), uz: Math.sin(a), nx: Math.sin(a), nz: -Math.cos(a) }, R() < 0.5, false); taken.push([p[0], p[1], 0.55]); ROOF_COUNT.ac++; }
    // a washing line between two posts
    if (rb && R() < 0.42) {
      const l = 2.6 + R() * 2.2, p = spot(l / 2 + 0.3);
      if (p) {
        const a = ang + (R() < 0.5 ? 0 : 1.5708), ca = Math.cos(a), sa = Math.sin(a), xa = p[0] - ca * l / 2, za = p[1] - sa * l / 2, xb = p[0] + ca * l / 2, zb = p[1] + sa * l / 2, yt = y + 1.85;
        bar(supports, xa, za, y, yt + 0.05, 0.06, POLE); bar(supports, xb, zb, y, yt + 0.05, 0.06, POLE);
        const F = { ux: ca, uz: sa, nx: sa, nz: -ca };
        CL.washing(rb, xa, za, xb, zb, yt, F, 0.7);
        CL.washing(rb, xb, zb, xa, za, yt, { ux: -ca, uz: -sa, nx: -sa, nz: ca }, 0.7);   // seen from both sides
        taken.push([p[0], p[1], l / 2]); ROOF_COUNT.lines++;
      }
    }
    // a tin-roofed shed (a lean-to of corrugated sheet), on bigger terraces now and then
    if (area > 120 && R() < 0.2) {
      const w = 2.2 + R() * 1.6, d = 1.8 + R() * 1.2, p = spot(Math.max(w, d) / 2 + 0.2);
      if (p) {
        const h0 = 1.9, h1 = 2.3, ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, pz = ca, hw = w / 2, hd = d / 2;
        box(gb, p[0], p[1], w, d, ang, y, y + h0, (o.col || TIN2).clone().multiplyScalar(0.9), 0.95, false);
        const c = (u, v, yy) => [p[0] + ca * u + px * v, yy, p[1] + sa * u + pz * v];
        const A = c(-hw - 0.15, -hd - 0.2, y + h0), B = c(hw + 0.15, -hd - 0.2, y + h0), Cc = c(hw + 0.15, hd + 0.1, y + h1), D = c(-hw - 0.15, hd + 0.1, y + h1);
        gb.tUp([...A, 0, 0, 1], [...B, w / 1.2, 0, 1], [...Cc, w / 1.2, 1, 1], LID.roof_metal ?? L, TIN); gb.tUp([...A, 0, 0, 1], [...Cc, w / 1.2, 1, 1], [...D, 0, 1, 1], LID.roof_metal ?? L, TIN);
        taken.push([p[0], p[1], Math.max(w, d) / 2]); ROOF_COUNT.sheds++;
      }
    }
    // A pergola in the corner. Alternate vines with slatted timber shades along the coast.
    if (rb && KIT_LEAF && R() < (o.pw ? 0.08 : 0.2)) {
      const w = 2.4 + R() * 1.6, d = 2.2 + R() * 1.2, p = spot(Math.max(w, d) / 2 + 0.2);
      if (p) {
        const ca = Math.cos(ang), sa = Math.sin(ang), c = (u, v) => [p[0] + ca * u - sa * v, p[1] + sa * u + ca * v];
        const timber = o.seaside && w > 3, yt = y + 2.25, layer = timber ? LID.deck : LID.kit;
        const [l0, m0, l1, m1] = timber ? [0, 0, w / 2.5, d / 2.5] : KIT_LEAF;
        const Q = [c(-w / 2, -d / 2), c(w / 2, -d / 2), c(w / 2, d / 2), c(-w / 2, d / 2)];
        for (const q of Q) bar(supports, q[0], q[1], y, yt, 0.09, timber ? DOOR[0] : POLE);
        rb.q([Q[0][0], yt, Q[0][1], l0, m0, 1], [Q[1][0], yt, Q[1][1], l1, m0, 1], [Q[2][0], yt, Q[2][1], l1, m1, 1], [Q[3][0], yt, Q[3][1], l0, m1, 1], 0, 1, 0, layer, WHITE);
        rb.q([Q[0][0], yt - 0.02, Q[0][1], l0, m0, .7], [Q[1][0], yt - 0.02, Q[1][1], l1, m0, .7], [Q[2][0], yt - 0.02, Q[2][1], l1, m1, .7], [Q[3][0], yt - 0.02, Q[3][1], l0, m1, .7], 0, -1, 0, layer, WHITE);   // seen from below too
        taken.push([p[0], p[1], Math.max(w, d) / 2]);
      }
    }
    // a row of pots along a parapet, facing in
    if (R() < 0.3) {
      const i = (R() * outer.length) | 0, a = outer[i], b = outer[(i + 1) % outer.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > 3) {
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = -uz, nz = ux, n = Math.min(8, Math.floor((l - 1) / 0.45)), t0 = 0.5 + R() * Math.max(0, l - 1 - n * 0.45);
        CL.pots(gb, rb, a[0] + ux * t0 + nx * 0.3, y, a[1] + uz * t0 + nz * 0.3, { ux, uz, nx, nz }, n);
      }
    }
  }
  return { terrace, cylUp };
}
