// Street clutter on the facades, built in code like every other piece of the city: split air-conditioner units, satellite dishes, potted plants and washing.
// src/buildings/buildings.js calls these while it emits a wall's balconies and bays; they write into the same merged buffers (GB: gb the opaque mesh, rb the
// alpha-tested one of the railings), so the clutter costs no draw call of its own. Pictures come from the atlas tile 'kit' (src/buildings/clutter-kit.js).
// A wall frame F = { ux, uz } along the wall (left to right as the viewer reads it) and { nx, nz } out of it. Positions are world metres.
// Triangles: AC unit 8 on a slab, 12 hung; dish 8; pot 2 + 2 (leaves); washing 2 per 1.1 m.
// ?clutter=off leaves it all out (for comparing).
import { KIT_UV } from './clutter-kit.js';

export const CLUTTER = typeof location === 'undefined' || new URLSearchParams(location.search).get('clutter') !== 'off';

// Hot Bird sits about due south of Palermo, 43 degrees up: every dish in town points the same way (south is +z in the game).
const SD = [0, Math.sin(43 * Math.PI / 180), Math.cos(43 * Math.PI / 180)];

export const COUNT = { ac: 0, acHung: 0, dish: 0, pots: 0, wash: 0, cable: 0, run: 0 };   // how many of each were built (for ?debug and the tri budget)

export function makeClutter({ KIT, BLANK, col }) {
  const AC = col('#e4e2db'), DISH = col('#dddbd4'), DISHB = col('#c9c7c0'), ARM = col('#6b6a66'), WHITE = col('#ffffff'), WIRE = col('#1e1e20'), WIRE2 = col('#3a3936');
  const [a0, b0, a1, b1] = KIT_UV.ac, [w0, x0, w1, x1] = KIT_UV.wash, [l0, m0, l1, m1] = KIT_UV.leaf, [p0, q0, p1, q1] = KIT_UV.pot;

  // a box against the wall: bottom centre (x, y, z) on the wall plane, w along the wall, h up, d out; front face pictured (uv rect) or plain
  function box(gb, x, y, z, F, w, h, d, front, cf, cs, k = 1, bottom = true) {
    const { ux, uz, nx, nz } = F, hw = w / 2;
    const bx0 = x - ux * hw, bz0 = z - uz * hw, bx1 = x + ux * hw, bz1 = z + uz * hw, fx0 = bx0 + nx * d, fz0 = bz0 + nz * d, fx1 = bx1 + nx * d, fz1 = bz1 + nz * d, yt = y + h;
    if (front) gb.q([fx0, y, fz0, front[0], front[1], k], [fx1, y, fz1, front[2], front[1], k], [fx1, yt, fz1, front[2], front[3], k], [fx0, yt, fz0, front[0], front[3], k], nx, 0, nz, KIT, cf);
    else gb.q([fx0, y, fz0, 0, 0, k], [fx1, y, fz1, .2, 0, k], [fx1, yt, fz1, .2, .2, k], [fx0, yt, fz0, 0, .2, k], nx, 0, nz, BLANK, cf);
    gb.q([bx0, yt, bz0, 0, 0, k], [bx1, yt, bz1, .2, 0, k], [fx1, yt, fz1, .2, .1, k], [fx0, yt, fz0, 0, .1, k], 0, 1, 0, BLANK, cs);
    if (bottom) gb.q([bx0, y, bz0, 0, 0, k * .62], [bx1, y, bz1, .2, 0, k * .62], [fx1, y, fz1, .2, .1, k * .62], [fx0, y, fz0, 0, .1, k * .62], 0, -1, 0, BLANK, cs);
    gb.q([bx0, y, bz0, 0, 0, k * .82], [fx0, y, fz0, .1, 0, k * .82], [fx0, yt, fz0, .1, .1, k * .82], [bx0, yt, bz0, 0, .1, k * .82], -ux, 0, -uz, BLANK, cs);
    gb.q([bx1, y, bz1, 0, 0, k * .82], [fx1, y, fz1, .1, 0, k * .82], [fx1, yt, fz1, .1, .1, k * .82], [bx1, yt, bz1, 0, .1, k * .82], ux, 0, uz, BLANK, cs);
  }

  // the outdoor half of a split air conditioner, standing on a slab or hung on the wall at (x, y, z)
  function acUnit(gb, x, y, z, F, small, hung) {
    const w = small ? 0.7 : 0.82, h = small ? 0.48 : 0.56; COUNT[hung ? 'acHung' : 'ac']++;
    box(gb, x, y, z, F, w, h, 0.28, [a0, b0, a1, b1], WHITE, AC, 1, hung);   // on a slab its underside is never seen
    if (hung) { const { ux, uz, nx, nz } = F, e = w * 0.46, yb = y - 0.05;   // the bracket: one dark strip under it, from the wall out
      gb.q([x - ux * e, yb, z - uz * e, 0, 0, .7], [x + ux * e, yb, z + uz * e, .1, 0, .7], [x + ux * e + nx * 0.34, yb, z + uz * e + nz * 0.34, .1, .1, .7], [x - ux * e + nx * 0.34, yb, z - uz * e + nz * 0.34, 0, .1, .7], 0, -1, 0, BLANK, ARM); }
  }

  // a dish on a short arm off the wall (or a rail post) at (x, y, z); left out on walls facing north, where it would see the building
  function dish(gb, x, y, z, F) {
    const { nx, nz } = F;
    if (nx * SD[0] + nz * SD[2] / Math.hypot(SD[0], SD[2]) < -0.25) return false;
    const cx = x + nx * 0.42, cz = z + nz * 0.42, cy = y + 0.1, R = 0.3; COUNT.dish++;
    // a disc's two in-plane axes: e1 horizontal (east-west), e2 = SD x e1
    const e1 = [1, 0, 0], e2 = [SD[1] * e1[2] - SD[2] * e1[1], SD[2] * e1[0] - SD[0] * e1[2], SD[0] * e1[1] - SD[1] * e1[0]];
    const ring = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 6.2832, c = Math.cos(a) * R, s = Math.sin(a) * R * 0.92; return [cx + e1[0] * c + e2[0] * s, cy + e1[1] * c + e2[1] * s, cz + e1[2] * c + e2[2] * s]; });
    const mid = [cx + SD[0] * 0.05, cy + SD[1] * 0.05, cz + SD[2] * 0.05];
    const bl = Math.hypot(nx, 0.4, nz), BN = [nx / bl, 0.4 / bl, nz / bl];
    for (let i = 0; i < 6; i++) {
      const p = ring[i], q = ring[(i + 1) % 6];
      gb.t([mid[0], mid[1], mid[2], 0, 0, 1], [p[0], p[1], p[2], .1, 0, .95], [q[0], q[1], q[2], .1, .1, .95], SD[0], SD[1], SD[2], BLANK, DISH);
      // the back, as its own fan lit like the wall it hangs on (a two-sided face lit from below read as a dark brown blob)
      const v0 = gb.n;
      gb.t([cx - SD[0] * 0.04, cy - SD[1] * 0.04, cz - SD[2] * 0.04, 0, 0, .9], [p[0], p[1], p[2], .1, 0, .9], [q[0], q[1], q[2], .1, .1, .9], -SD[0], -SD[1], -SD[2], BLANK, DISHB);
      for (let v = v0; v < gb.n; v++) { gb.N[v * 3] = BN[0]; gb.N[v * 3 + 1] = BN[1]; gb.N[v * 3 + 2] = BN[2]; }   // wound to face away from the satellite, shaded as if it faced the street
    }
    // the arm: a thin strip from the wall to the back of the dish
    gb.q([x, y, z, 0, 0, .8], [cx, cy - 0.02, cz, .1, 0, .8], [cx, cy + 0.03, cz, .1, .1, .9], [x, y + 0.05, z, 0, .1, .9], F.ux, 0, F.uz, BLANK, ARM);
    return true;
  }

  // n terracotta pots in a row along the wall from (x, y, z), leaves on top in the cutout mesh
  function pots(gb, rb, x, y, z, F, n, step = 0.42) {
    const { ux, uz, nx, nz } = F; COUNT.pots += n;
    for (let i = 0; i < n; i++) {
      const px = x + ux * step * i, pz = z + uz * step * i, s = 0.26 + 0.06 * ((i * 7) % 3) / 2, hgt = s * 0.95;
      const fx = px + nx * s, fz = pz + nz * s, hw = s / 2;   // only the face the street sees, then one card of leaves just behind it
      gb.q([fx - ux * hw, y, fz - uz * hw, p0, q0, .95], [fx + ux * hw, y, fz + uz * hw, p1, q0, .95], [fx + ux * hw, y + hgt, fz + uz * hw, p1, q1, .95], [fx - ux * hw, y + hgt, fz - uz * hw, p0, q1, .95], nx, 0, nz, KIT, WHITE);
      const cx = px + nx * s * 0.45, cz = pz + nz * s * 0.45, lw = s * 0.85 + 0.1, lh = 0.34 + 0.1 * (i % 2), yb = y + hgt * 0.7;
      rb.q([cx - ux * lw, yb, cz - uz * lw, l0, m0, 1], [cx + ux * lw, yb, cz + uz * lw, l1, m0, 1], [cx + ux * lw, yb + lh * 2, cz + uz * lw, l1, m1, 1], [cx - ux * lw, yb + lh * 2, cz - uz * lw, l0, m1, 1], nx, 0, nz, KIT, WHITE);
    }
  }

  // washing hung on a line from (xa, za) to (xb, zb), top at y, in front of the wall (normal F). Pieces of about 0.6 m, each showing its own half of the picture
  // (one of four starting points, mirrored or not, a little longer or shorter), so a line never repeats the same washing every metre.
  function washing(rb, xa, za, xb, zb, y, F, h = 0.75) {
    const len = Math.hypot(xb - xa, zb - za), n = Math.max(1, Math.round(len / 0.6)), hw = (w1 - w0) / 2; COUNT.wash += n;
    let seed = Math.abs(Math.floor(xa * 7.3 + za * 3.1 + y * 11.7)) % 9973;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed % 1000) / 1000; };
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, X0 = xa + (xb - xa) * t0, Z0 = za + (zb - za) * t0, X1 = xa + (xb - xa) * t1, Z1 = za + (zb - za) * t1;
      const s0 = w0 + hw * Math.floor(rnd() * 4) / 3, [ua, ub] = rnd() < 0.5 ? [s0, s0 + hw] : [s0 + hw, s0], hh = h * (0.8 + 0.35 * rnd());
      const vb = x1 - (x1 - x0) * Math.min(1, hh / h);   // a shorter piece shows only the top of the picture, so nothing is squashed
      rb.q([X0, y - hh, Z0, ua, vb, 1], [X1, y - hh, Z1, ub, vb, 1], [X1, y, Z1, ub, x1, 1], [X0, y, Z0, ua, x1, 1], F.nx, 0, F.nz, KIT, WHITE);
    }
  }

  // a cable slung across the street from (x0, y0, z0) to (x1, y1, z1), sagging `sag` metres in the middle: n segments of two crossed strips (seen from below and from the side)
  function cable(rb, x0, y0, z0, x1, y1, z1, sag, n = 6, wd = 0.045) {
    COUNT.cable++;
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, sx = -dz / l * wd / 2, sz = dx / l * wd / 2, hy = wd / 2;
    const P = i => { const t = i / n; return [x0 + dx * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + dz * t]; };
    for (let i = 0; i < n; i++) {
      const a = P(i), b = P(i + 1);
      rb.q([a[0] - sx, a[1], a[2] - sz, 0, 0, 1], [b[0] - sx, b[1], b[2] - sz, .1, 0, 1], [b[0] + sx, b[1], b[2] + sz, .1, .1, 1], [a[0] + sx, a[1], a[2] + sz, 0, .1, 1], 0, -1, 0, BLANK, WIRE);   // flat: seen from below
      rb.q([a[0], a[1] - hy, a[2], 0, 0, 1], [b[0], b[1] - hy, b[2], .1, 0, 1], [b[0], b[1] + hy, b[2], .1, .1, 1], [a[0], a[1] + hy, a[2], 0, .1, 1], dz / l, 0, -dx / l, BLANK, WIRE);   // upright: seen from the side
    }
  }

  // a bundle of cables run along a facade at height y from t0 to t1 metres along the wall (a = its start, F its frame), clipped to the wall every `step` m and drooping between
  function wallRun(rb, ax, az, F, t0, t1, y, step = 3.2, k = 1) {
    COUNT.run++;
    const { ux, uz, nx, nz } = F, o = 0.05, n = Math.max(1, Math.round((t1 - t0) / step)), hs = (t1 - t0) / n, th = 0.07;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {   // each span in two pieces, low in the middle
      const ta = t0 + hs * (i + j / 2), tb = t0 + hs * (i + (j + 1) / 2), ya = y - (j ? 0.09 : 0), yb = y - (j ? 0 : 0.09);
      const xa = ax + ux * ta + nx * o, za = az + uz * ta + nz * o, xb = ax + ux * tb + nx * o, zb = az + uz * tb + nz * o;
      rb.q([xa, ya - th, za, 0, 0, k], [xb, yb - th, zb, .1, 0, k], [xb, yb, zb, .1, .1, k], [xa, ya, za, 0, .1, k], nx, 0, nz, BLANK, WIRE2);
    }
  }

  // a cable straight up the front at (x, z) from y0 to y1, clipped close to the wall
  function wallDrop(rb, x, z, F, y0, y1, wd = 0.05) {
    const { ux, uz, nx, nz } = F, o = 0.05, h = wd / 2, px = x + nx * o, pz = z + nz * o;
    rb.q([px - ux * h, y0, pz - uz * h, 0, 0, 1], [px + ux * h, y0, pz + uz * h, .1, 0, 1], [px + ux * h, y1, pz + uz * h, .1, .1, 1], [px - ux * h, y1, pz - uz * h, 0, .1, 1], nx, 0, nz, BLANK, WIRE2);
  }

  return { acUnit, dish, pots, washing, box, cable, wallRun, wallDrop };
}

// what one balcony carries, decided from its own hash (0..1 values): a = AC, w = washing, p = pots, d = dish. Old-town and post-war habits differ.
export const HABIT = {
  pw: { ac: 0.3, acWall: 0.15, wash: 0.2, pots: 0.3, dish: 0.07 },
  old: { ac: 0.10, acWall: 0.16, wash: 0.3, pots: 0.42, dish: 0.05 },
  pal: { ac: 0.12, acWall: 0.08, wash: 0.1, pots: 0.35, dish: 0.03 },
};
