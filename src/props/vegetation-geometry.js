// Low-poly tree geometries that are shared by the props (single trees, src/props.js) and the forest instancing of the tiles (src/world.js):
// the plane tree (Via della Liberta and the old avenues, leafy and bare), the stone pine (the umbrella pine of the Favorita, Viale Regione Siciliana and the Mondello villas), the Aleppo pine (Pellegrino, Monte Gallo and the hills),
// the ficus (buttressed trunk, the big dark trees of the squares), the holm oak, a generic broadleaf, the orange, the jacaranda, the oleander shrub, and the fan and date palms.
// A crown is a few solid faceted lobes (Mini.lobe: a jittered icosahedron of 20 or 80 faces, flattened underneath, light on top and dark under and inside, lit as one crown) that sit on the tips of real branches, with a fringe of small
// open leaf sprays (Mini.sprig, 5 triangles) to break the outline; the pines of the woods use the same lobes in the cheap `*_lo` shapes. The palms are ribbons of quads with notched edges and fans of blades, not combs of leaflets.
// Sprays and fronds are open sheets, so these geometries need a two-sided material (the props `dbl` material, `treeMat` in src/world.js). Vertex coloured in linear colours with their own normals, no uvs, no alpha test;
// built once, 55 to 500 triangles a tree (the woods of the tiles use the `*_lo` shapes, 80 to 95).

const builders = new WeakMap();

export function vegetationGeometry(THREE, profile) {
  let build = builders.get(THREE);
  if (!build) { build = createBuilder(THREE); builders.set(THREE, build); }
  return build(profile);
}

function createBuilder(THREE) {
  const TAU = Math.PI * 2;
  const C = h => new THREE.Color(h);
  const rnd = seed => { let s = (Math.imul(Math.floor(seed * 1000) | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // a vector turned about the vertical axis, and tilted from the vertical by `tilt`: the direction of a branch that leaves its parent at that angle
  const dirOf = (yaw, tilt) => [Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw)];
  const tint = (color, r, g, b) => new THREE.Color(color.r * r, color.g * g, color.b * b);


  // the unit icosahedron, subdivided `detail` times (cached): vertices and faces
  const ICO = {};
  function ico(detail) {
    if (ICO[detail]) return ICO[detail];
    const t = 1.618;
    let P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let d = 0; d < detail; d++) {
      const mid = new Map(), NF = [], m = (a, b) => { const k = a < b ? a * 1000 + b : b * 1000 + a; if (!mid.has(k)) { P.push(norm(mul(add(P[a], P[b]), 0.5))); mid.set(k, P.length - 1); } return mid.get(k); };
      for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); NF.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
      F = NF;
    }
    return ICO[detail] = { P, F };
  }

  class Mini {
    constructor() { this.p = []; this.c = []; this.n = []; }
    vert(v, col, k, nn) { this.p.push(v[0], v[1], v[2]); const kk = (v[3] === undefined ? 1 : v[3]) * k; this.c.push(col.r * kk, col.g * kk, col.b * kk); this.n.push(nn[0], nn[1], nn[2]); }
    // a triangle with its own colour; the lighting normal is the face normal turned `w` of the way to `hint` (a crown-wide normal); the winding is made to face the way the normal does
    tri(a, b, c, col, k = 1, hint = null, w = 0) {
      let fn = norm(cross(sub(b, a), sub(c, a)));
      if (hint) { if (dot(fn, hint) < 0) { const t = b; b = c; c = t; fn = mul(fn, -1); } fn = norm(add(mul(fn, 1 - w), mul(hint, w))); }
      this.vert(a, col, k, fn); this.vert(b, col, k, fn); this.vert(c, col, k, fn); return this;
    }
    // a branch or trunk: a tube along a polyline (a bend or two make it organic), radii[i] at path[i], seg sides, bark colour col (col2: the other patch colour of a mottled bark, mot: how much of it)
    tube(path, radii, seg, col, o = {}) {
      const r = rnd(o.seed ?? 1), rings = []; let U = null;
      for (let i = 0; i < path.length; i++) {
        const T = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
        if (!U) { U = Math.abs(T[1]) < 0.9 ? norm(cross([0, 1, 0], T)) : [1, 0, 0]; } else { U = sub(U, mul(T, dot(U, T))); U = norm(U); }
        const V = cross(T, U), ring = [];
        const kv = (o.dark ?? 0.72) + (1 - (o.dark ?? 0.72)) * Math.min(1, i / Math.max(1, path.length - 1)) * (o.grad ?? 1) + (o.band && i % 2 ? -o.band : 0);
        for (let k = 0; k < seg; k++) { const th = (o.rot ?? 0.3) + TAU * k / seg, f = 1 + (o.flute ? o.flute * (k & 1 ? 1 : -1) : 0), rr = radii[i] * f; ring.push([path[i][0] + (U[0] * Math.cos(th) + V[0] * Math.sin(th)) * rr, path[i][1] + (U[1] * Math.cos(th) + V[1] * Math.sin(th)) * rr, path[i][2] + (U[2] * Math.cos(th) + V[2] * Math.sin(th)) * rr, kv]); }
        rings.push(ring);
      }
      for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < seg; k++) {
        const j = (k + 1) % seg, a = rings[i][k], b = rings[i][j], c = rings[i + 1][j], d = rings[i + 1][k], mid = mul(add(add(a, b), add(c, d)), 0.25), ax = lerp(path[i], path[i + 1], 0.5), out = norm(sub(mid, ax));
        const cc = o.col2 && r() < (o.mot ?? 0.3) ? o.col2 : col, jit = 1 + (r() - 0.5) * (o.jit ?? 0.2);
        this.tri(a, b, c, cc, jit, out, 0.9).tri(a, c, d, cc, jit, out, 0.9);
      }
      if (o.cap) { const e = rings[rings.length - 1], c0 = path[path.length - 1]; for (let k = 0; k < seg; k++) this.tri(c0, e[k], e[(k + 1) % seg], col, 0.9, [0, 1, 0], 0.8); }
      return this;
    }
    // one spray of leaves: o.disc points on an uneven ring that alternates long and short, fanned about the point c and cupped so the edge hangs below the middle (the underside of a canopy shows many of these as dark ragged rosettes), o.disc triangles;
    // without o.disc, five pointed blades instead (the spiky look, kept for the needle-like crowns that may want it)
    sprig(c, nrm, size, col, seed, o = {}) {
      const r = rnd(seed), N = o.blades ?? 5, hint = o.hint || nrm;
      const t0 = Math.abs(nrm[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = norm(cross(t0, nrm)), v = cross(nrm, u), rot = r() * TAU;
      if (o.disc) {   // a ragged patch of leaves: a fan of N triangles to an uneven ring that alternates long and short points
        const M = o.disc, ring = [], cup = o.cup ?? 0.3, ctr = [c[0] + nrm[0] * 0.18 * size, c[1] + nrm[1] * 0.18 * size, c[2] + nrm[2] * 0.18 * size, 0.85];
        for (let i = 0; i < M; i++) {
          const a = rot + TAU * (i + (r() - 0.5) * 0.45) / M, rr = size * (i & 1 ? 0.5 + 0.25 * r() : 0.95 + 0.3 * r()), ca = Math.cos(a) * rr, sa = Math.sin(a) * rr, dn = -cup * rr * (rr / size) + (r() - 0.5) * 0.12 * size;
          ring.push([c[0] + u[0] * ca + v[0] * sa + nrm[0] * dn, c[1] + u[1] * ca + v[1] * sa + nrm[1] * dn, c[2] + u[2] * ca + v[2] * sa + nrm[2] * dn, 1]);
        }
        for (let i = 0; i < M; i++) this.tri(ctr, ring[i], ring[(i + 1) % M], col, (0.93 + 0.14 * r()) * (o.k ?? 1), hint, o.w ?? 0.85);
        return this;
      }
      for (let i = 0; i < N; i++) {
        const a = rot + TAU * i / N + (r() - 0.5) * 0.7, L = size * (0.7 + 0.55 * r()), w = (o.wide ?? 0.62) + 0.15 * r(), cup = (o.cup ?? 0.35) + 0.25 * r();
        const dir = (ang, rr, up) => { const ca = Math.cos(ang), sa = Math.sin(ang); return [c[0] + (u[0] * ca + v[0] * sa) * rr + nrm[0] * up, c[1] + (u[1] * ca + v[1] * sa) * rr + nrm[1] * up, c[2] + (u[2] * ca + v[2] * sa) * rr + nrm[2] * up]; };
        const tip = dir(a, L, -cup * L * (0.7 + 0.6 * r())), bl = dir(a - w, L * 0.3, 0.08 * L), br = dir(a + w, L * 0.3, 0.08 * L);
        tip[3] = 1; bl[3] = 0.82; br[3] = 0.82;
        this.tri(bl, tip, br, col, (0.84 + 0.32 * r()) * (o.k ?? 1), hint, o.w ?? 0.72);
      }
      return this;
    }
    // a tuft of needles: thin triangles standing out of one point in every direction of a cone about `dir` (pines)
    tuft(c, dir, size, col, seed, o = {}) {
      const r = rnd(seed), N = o.n ?? 7, hint = o.hint || dir, spread = o.spread ?? 1.3;
      const t0 = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = norm(cross(t0, dir)), v = cross(dir, u);
      for (let i = 0; i < N; i++) {
        const a = TAU * (i + r() * 0.8) / N, el = spread * (0.35 + 0.65 * r()), L = size * (0.75 + 0.5 * r()), cs = Math.sin(el), cc = Math.cos(el);
        const d = norm([dir[0] * cc + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * cs, dir[1] * cc + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * cs, dir[2] * cc + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * cs]);
        const side = norm(cross(d, [r() - 0.5, r() - 0.5 + 0.2, r() - 0.5])), wd = (o.wide ?? 0.17) * L;
        const tip = [c[0] + d[0] * L, c[1] + d[1] * L - 0.12 * L, c[2] + d[2] * L, 1], b0 = [c[0] + side[0] * wd, c[1] + side[1] * wd, c[2] + side[2] * wd, 0.78], b1 = [c[0] - side[0] * wd, c[1] - side[1] * wd, c[2] - side[2] * wd, 0.78];
        this.tri(b0, tip, b1, col, (0.82 + 0.34 * r()) * (o.k ?? 1), hint, o.w ?? 0.7);
      }
      return this;
    }
    // The foliage of a crown: lobes = [{c: [x, y, z], r: [rx, ry, rz], n: sprays}], placed on the shell of every lobe (Fibonacci spiral) unless that point is inside another lobe (so nothing is spent
    // where it cannot be seen). The lighting normal blends the lobe's own outward normal with the one of the whole crown; the colour is darker below and in the middle, lighter and warmer on the sunlit top.
    foliage(lobes, o) {
      const r = rnd(o.seed), cols = o.cols, cen = o.centre, R = o.radius, kLow = o.kLow ?? 0.55, bias = o.bias ?? 0.5, sz = o.size, needle = !!o.needle;
      lobes.forEach((lb, li) => {   // a solid core (an octahedron) in every lobe, a little darker than the leaves, so the crown is a mass and not a hollow shell
        if (o.core === 0) return;
        const k = o.core ?? 0.8, cc = cols[0].clone().multiplyScalar(0.62 * (o.gain ?? 1.3)), ax = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -0.6, 0], [0, 0, 1], [0, 0, -1]].map(q => [lb.c[0] + q[0] * lb.r[0] * k, lb.c[1] + q[1] * lb.r[1] * k, lb.c[2] + q[2] * lb.r[2] * k]);
        for (const [a, b, d] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) this.tri(ax[a], ax[b], ax[d], cc, 1, norm(sub(mul(add(add(ax[a], ax[b]), ax[d]), 1 / 3), lb.c)), 1);
      });
      lobes.forEach((lb, li) => {
        const n = lb.n;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n, y = 1 - 2 * (o.hemi ? u * 0.5 + 0.0 : u), rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + li * 1.7 + r() * 0.4, sh = 0.86 + 0.18 * r();
          const dx = Math.cos(a) * rr, dz = Math.sin(a) * rr, p = [lb.c[0] + dx * lb.r[0] * sh, lb.c[1] + y * lb.r[1] * sh, lb.c[2] + dz * lb.r[2] * sh];
          let hidden = false;
          for (let lj = 0; lj < lobes.length && !hidden; lj++) { if (lj === li) continue; const o2 = lobes[lj], q = [(p[0] - o2.c[0]) / o2.r[0], (p[1] - o2.c[1]) / o2.r[1], (p[2] - o2.c[2]) / o2.r[2]]; if (dot(q, q) < (o.inside ?? 0.74)) hidden = true; }
          if (hidden) continue;
          const own = norm([dx / lb.r[0], y / lb.r[1], dz / lb.r[2]]), glob = norm([(p[0] - cen[0]) / R[0], (p[1] - cen[1]) / R[1], (p[2] - cen[2]) / R[2]]), nn = norm(add(mul(own, 1 - bias), mul(glob, bias)));
          const hy = Math.max(0, Math.min(1, (p[1] - (cen[1] - R[1])) / (2 * R[1]))), depth = Math.min(1, Math.hypot((p[0] - cen[0]) / R[0], (p[1] - cen[1]) / R[1], (p[2] - cen[2]) / R[2])), lit = kLow + (1 - kLow) * (0.15 + 0.85 * hy) * (0.55 + 0.45 * depth) * (0.5 + 0.5 * Math.max(0, nn[1] * 0.7 + 0.4));
          const base = cols[Math.floor(r() * cols.length)], col = tint(base, 0.96 + 0.08 * r(), 0.97 + 0.06 * r(), 0.94 + 0.12 * r()).multiplyScalar(lit * (o.gain ?? 1.3));
          const s = sz * (lb.s ?? 1) * (0.7 + 0.6 * r());
          if (needle) this.tuft(p, nn, s, col, o.seed * 7 + li * 131 + i, { hint: nn, n: o.n ?? 7, spread: o.spread, wide: o.wide, w: o.w }); else this.sprig(p, nn, s, col, o.seed * 7 + li * 131 + i, { hint: nn, blades: o.blades, disc: o.disc, wide: o.wide, cup: o.cup, w: o.w });
        }
      });
      return this;
    }
    // A solid lobe of foliage: a jittered icosahedron (detail 0: 20 faces, 1: 80) stretched to the radii with a flattened bottom, one radius per vertex so the faces meet. Faces that lie inside the other lobes of the crown are left out.
    // Colour by height in the crown and by how deep inside it the face is (light on top, dark under and in the middle), the lighting normal mostly the crown's (so a crown shades as one mass and the facets only break the light up).
    lobe(c, rx, ry, rz, col, seed, o = {}) {
      const r = rnd(seed), { P, F } = ico(o.detail ?? 0), jit = o.jit ?? 0.34, flat = o.flat ?? 0.6, cols = o.cols || [col], cen = o.cen || c, R = o.R || [rx, ry, rz], kLow = o.kLow ?? 0.55, bias = o.bias ?? 0.6, others = o.others || [];
      const V = P.map(p => { const j = 1 + (r() - 0.5) * jit; return [p[0] * j, p[1] * j, p[2] * j]; });
      const at = p => [c[0] + p[0] * rx, c[1] + p[1] * (p[1] < 0 ? ry * flat : ry), c[2] + p[2] * rz];
      for (const f of F) {
        const a = at(V[f[0]]), b = at(V[f[1]]), d = at(V[f[2]]), fc = mul(add(add(a, b), d), 1 / 3);
        let hid = false;
        for (const q of others) { const u = [(fc[0] - q.c[0]) / q.r[0], (fc[1] - q.c[1]) / q.r[1], (fc[2] - q.c[2]) / q.r[2]]; if (dot(u, u) < (o.inside ?? 0.8)) { hid = true; break; } }
        if (hid) { r(); continue; }
        const own = norm(sub(fc, c)), glob = norm([(fc[0] - cen[0]) / R[0], (fc[1] - cen[1]) / R[1], (fc[2] - cen[2]) / R[2]]), nn = norm(add(mul(own, 1 - bias), mul(glob, bias)));
        const hy = Math.max(0, Math.min(1, (fc[1] - (cen[1] - R[1])) / (2 * R[1]))), depth = Math.min(1, Math.hypot((fc[0] - cen[0]) / R[0], (fc[1] - cen[1]) / R[1], (fc[2] - cen[2]) / R[2]));
        const lit = (kLow + (1 - kLow) * (0.15 + 0.85 * hy) * (0.55 + 0.45 * depth) * (0.5 + 0.5 * Math.max(0, nn[1] * 0.7 + 0.4))) * (o.gain ?? 1.2) * (0.9 + 0.2 * r());
        const base = cols[Math.floor(r() * cols.length)];
        this.tri(a, b, d, tint(base, 0.96 + 0.08 * r(), 0.97 + 0.06 * r(), 0.94 + 0.12 * r()), lit, nn, o.w ?? 0.7);
      }
      return this;
    }
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      return g;
    }
  }

  // ------------------------------------------------------------------ branching
  // A small branching generator: from p0 a bough of length L leaves in direction d, bends, and forks into `kids` boughs; returns the tips. Seeded, so every model is one fixed individual.
  // o: {len: [L0, shrink], r: [r0, shrink], fork: tilt of the children, kids, levels, up: pull to the vertical, wob: bend, seg, col, col2, mot, keep(tilt): fn on the last level}
  function boughs(m, p0, d0, L0, r0, o, seed, level = 0, out = []) {
    const r = rnd(seed + level * 17.3), wob = o.wob ?? 0.25, up = o.up ?? 0.18, n = Array.isArray(o.nseg) ? o.nseg[Math.min(level, o.nseg.length - 1)] : (o.nseg ?? 3);   // (nseg: segments of a bough, one number or one per level)
    if (o.fan && level === 0) {   // no bough of its own: the first fork is the trunk top, the limbs leave it at once
      const kids = Array.isArray(o.kids) ? o.kids[0] : (o.kids ?? 2);
      for (let k = 0; k < kids; k++) { const yaw = r() * TAU + k * TAU / kids, tilt = (o.fork0 ?? o.fork ?? 0.7) * (0.7 + 0.6 * r()); boughs(m, p0, norm(add(mul(d0, 0.35), mul(dirOf(yaw, tilt), 0.9))), L0, r0, o, seed + 53 * (k + 1), 1, out); }
      return out;
    }
    let d = d0, p = p0; const path = [p0];
    for (let i = 1; i <= n; i++) { d = norm(add(add(d, [(r() - 0.5) * wob, 0, (r() - 0.5) * wob]), [0, up / n, 0])); p = add(p, mul(d, L0 / n)); path.push(p); }
    const rad = path.map((_, i) => r0 * (1 - 0.45 * i / n)), r1 = rad[n], last = level >= o.levels - 1;
    m.tube(path, rad, o.segs ? o.segs[Math.min(level, o.segs.length - 1)] : (level === 0 ? 5 : 4), o.col, { seed: seed + level, col2: o.col2, mot: o.mot, dark: level ? 0.85 : 0.7, cap: last && !o.twig });
    if (last) {
      if (o.twig) m.tuft(p, d, o.twig, o.col2 || o.col, seed + 5, { n: o.twigN ?? 5, spread: 0.9, wide: 0.05, hint: [0, 1, 0], w: 0.5 });   // a broom of bare twigs on the end of a bare limb
      out.push({ p, d, r: r1, level }); return out;
    }
    const kids = Array.isArray(o.kids) ? o.kids[level] : (o.kids ?? 2);
    for (let k = 0; k < kids; k++) {
      const yaw = r() * TAU + k * TAU / kids, tilt = (o.fork ?? 0.7) * (0.65 + 0.7 * r());
      const dk = norm(add(mul(d, 0.55), mul(dirOf(yaw, tilt), 0.9)));
      boughs(m, p, dk, L0 * (o.shrink ?? 0.72) * (0.85 + 0.3 * r()), r1 * 0.88, o, seed + 31 * (k + 1) + level * 7, level + 1, out);
    }
    return out;
  }


  // A crown: a few solid lobes (see Mini.lobe) with a fringe of leaf sprays on their shells (L: [{c, r: [rx, ry, rz], d: detail, n: sprays}])
  function crown(m, L, o) {
    if (o.sat) {   // satellite lobes: small bumps on the shell of the big ones, so the crown is a cluster of leaf masses with a broken outline and not three smooth lumps
      const rr = rnd(o.seed * 5 + 3), extra = [];
      for (const l of L) { if (l.r[0] < 1.1) continue; for (let k = 0; k < o.sat; k++) { const a = rr() * TAU, y = -0.1 + 0.9 * rr(), q = Math.sqrt(1 - y * y), sc = 0.36 + 0.2 * rr(); extra.push({ c: [l.c[0] + Math.cos(a) * q * l.r[0] * 0.8, l.c[1] + y * l.r[1] * 0.82, l.c[2] + Math.sin(a) * q * l.r[2] * 0.8], r: [l.r[0] * sc, l.r[1] * sc * 1.1, l.r[2] * sc], n: 1, d: 0 }); } }
      L = L.concat(extra);
    }
    const lobes = L.map(l => ({ c: l.c, r: l.r, n: l.n ?? 0, s: l.s ?? 1 }));
    L.forEach((l, i) => m.lobe(l.c, l.r[0], l.r[1], l.r[2], o.cols[0], o.seed * 3 + i * 17, { detail: l.d ?? 0, jit: l.j ?? o.jit, flat: l.flat ?? o.flat, cols: o.cols, cen: o.cen, R: o.R, kLow: o.kLow, bias: o.bias, gain: o.gain, others: lobes.filter((_, j) => j !== i), inside: o.hide ?? 0.42, w: o.w }));
    if (lobes.some(l => l.n)) m.foliage(lobes, { disc: 5, seed: o.seed, cols: o.cols, centre: o.cen, radius: o.R, size: o.size, gain: o.gain, kLow: o.kLow, inside: 0.74, bias: o.bias, core: 0, cup: o.cup, w: o.sw });
    return m;
  }

  // ------------------------------------------------------------------ palms
  // Washingtonia / Trachycarpus (palm_fan_*): a slender, slightly leaning trunk in rings of leaf scars with a shaggy dead skirt, and a head of palmate fronds at every angle: each a stalk with a fan of narrow, hanging
  // leaflet blades that part towards the tips (young fronds stand up, old ones arch over and hang), so the outline is spiky and the sky shows between the blades.
  function fanPalm(H, n, seed, o = {}) {
    const m = new Mini(), r = rnd(seed * 3.3), trunk = C(o.trunk ?? '#8a7c66'), trunk2 = C('#6a5d4a'), dead = C('#85774a'), dead2 = C('#6d6038'), greens = ['#4a7a2b', '#5a8a30', '#42702a', '#66953a'].map(C);
    const lean = [(r() - 0.5) * 0.12 * H, (r() - 0.5) * 0.12 * H], pts = [], rad = [], rings = Math.max(6, Math.round(H / 0.5));
    for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push([lean[0] * t * t + (i ? (r() - 0.5) * 0.05 : 0), H * t, lean[1] * t * t]); rad.push(0.3 - 0.1 * t + (i & 1 ? 0.025 : 0) + (i === 0 ? 0.08 : 0)); }
    m.tube(pts, rad, 6, trunk, { col2: trunk2, mot: 0.35, band: 0.1, seed, rot: 0.2, dark: 0.8, jit: 0.25 });
    const top = pts[rings];
    for (let i = 0; i < 12; i++) {   // the skirt: the dead fronds hanging down the trunk under the head, a shaggy sleeve
      const a = i * TAU / 12 + r() * 0.4, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, L = 1.6 + 1.3 * r(), cl = i & 1 ? dead : dead2;
      m.tri([top[0] + dx * 0.22, top[1] - 0.05, top[2] + dz * 0.22], [top[0] + dx * 0.6 + px * 0.3, top[1] - L, top[2] + dz * 0.6 + pz * 0.3], [top[0] + dx * 0.6 - px * 0.3, top[1] - L + 0.3, top[2] + dz * 0.6 - pz * 0.3], cl, 0.85, [dx, 0, dz], 0.6);
    }
    const total = Math.round(n * 1.3);
    for (let i = 0; i < total; i++) {
      const a = i * 2.39996 + seed, tier = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2, el = [1.1, 0.5, -0.1][tier] + (r() - 0.5) * 0.3, ce = Math.cos(el), se = Math.sin(el), Ls = [0.9, 1.5, 1.9][tier] + 0.4 * r(), dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
      const hub = [top[0] + dx * ce * Ls, top[1] + 0.25 + se * Ls - (tier ? 0.3 : 0), top[2] + dz * ce * Ls], mid = lerp([top[0], top[1] + 0.2, top[2]], hub, 0.5);
      mid[1] += 0.3 * Ls * (tier === 2 ? 0.2 : 1);
      m.tri([mid[0] + px * 0.04, mid[1], mid[2] + pz * 0.04], [hub[0] + px * 0.035, hub[1], hub[2] + pz * 0.035], [hub[0] - px * 0.035, hub[1], hub[2] - pz * 0.035], C('#6a7a3a'), 1, [px, 0.2, pz], 0.5);   // the petiole
      const col = greens[(i + tier) % 4], M = 9, fan = 2.0 + 0.3 * r(), Lb = [1.7, 2.1, 2.4][tier] * (0.9 + 0.2 * r()), droop = [0.5, 0.9, 1.5][tier];
      for (let j = 0; j < M; j++) {   // a segment of the blade: a kite with a kink, rising from the hub and falling at the tip
        const f = (j / (M - 1) - 0.5) * fan, ang = a + f, cx = Math.cos(ang), cz = Math.sin(ang), w = 0.6 + 0.4 * Math.cos(f * 1.3), L = Lb * (0.7 + 0.35 * w) * (0.9 + 0.2 * r()), tx = -Math.sin(ang), tz = Math.cos(ang);
        const kin = [hub[0] + cx * L * 0.5, hub[1] + 0.25 * L * (tier === 2 ? 0.2 : 1) - droop * L * 0.08, hub[2] + cz * L * 0.5], tip = [hub[0] + cx * L, hub[1] - droop * L * (0.3 + 0.35 * Math.abs(f)) * 0.6, hub[2] + cz * L];
        const sd = 0.1 + 0.03 * r(), kw = 0.16 + 0.04 * r(), cc = j & 1 ? col : tint(col, 1.1, 1.08, 0.95), kv = 0.85 + 0.3 * r();
        m.tri([hub[0] + tx * sd, hub[1], hub[2] + tz * sd, 0.85], [hub[0] - tx * sd, hub[1], hub[2] - tz * sd, 0.85], [kin[0] + tx * kw, kin[1], kin[2] + tz * kw, 1], cc, kv, [0.35 * cx, 1, 0.35 * cz], 0.9);
        m.tri([hub[0] - tx * sd, hub[1], hub[2] - tz * sd, 0.85], [kin[0] - tx * kw, kin[1], kin[2] - tz * kw, 1], [kin[0] + tx * kw, kin[1], kin[2] + tz * kw, 1], cc, kv, [0.35 * cx, 1, 0.35 * cz], 0.9);
        m.tri([kin[0] + tx * kw, kin[1], kin[2] + tz * kw, 1], [kin[0] - tx * kw, kin[1], kin[2] - tz * kw, 1], [tip[0], tip[1], tip[2], 1], cc, kv * 1.05, [0.35 * cx, 1, 0.35 * cz], 0.9);
      }
    }
    return m.geo();
  }
  // Phoenix canariensis (palm_date_*): the palm of the Foro Italico, Piazza Due Palme and the old avenues (Commons photos "Foro italico 4" and "Palermo-Piazza-Due-Palme"): a thick trunk in a pineapple
  // pattern of diamond leaf scars with a swelling under the crown, and a big dense dome of long feather fronds. Each frond is a curved rachis (a thin ribbon) with pairs of narrow leaflets in a V, the young fronds
  // standing up round the heart, the old ones arching over and the lowest hanging; the dead ones at the bottom are brown. n: how many fronds in the tiers (19 and 20 of the old model became about 38 and 40).
  function datePalm(H, n, seed) {
    const m = new Mini(), r = rnd(seed * 2.9), trunk = C('#a08a62'), trunk2 = C('#6f5d41'), dead = C('#8b7a4a');
    const lx = (r() - 0.5) * 0.08 * H, lz = (r() - 0.5) * 0.08 * H, rings = Math.max(8, Math.round(H / 0.42)), pts = [], rad = [];
    for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push([lx * t * t, H * t, lz * t * t]); rad.push(0.52 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 6)) * (1 - t) + 0.12 * t * t * t - 0.05 * t + (i & 1 ? 0.035 : 0)); }   // flared at the foot, scar rings (alternate rings a little fatter), a swelling under the crown
    m.tube(pts, rad, 7, trunk, { col2: trunk2, mot: 0.3, seed, band: 0.12, dark: 0.8, jit: 0.2, rot: 0.2 });
    const top = [pts[rings][0], H + 0.15, pts[rings][2]];
    m.tube([[top[0], H - 0.2, top[2]], [top[0], H + 0.45, top[2]]], [0.6, 0.38], 7, C('#6c5a3a'), { seed, cap: true, dark: 0.9 });
    const greens = ['#3f6c2a', '#4a7830', '#55843a', '#3a6527', '#628f3e'].map(C), Lbase = Math.max(3.6, Math.min(5.0, 0.6 * H + 0.5));
    const tiers = [{ k: 0.24, p: 1.3, bend: 0.65, L: 0.85, lf: 0.85 }, { k: 0.34, p: 0.95, bend: 0.95, L: 1.0, lf: 1.0 }, { k: 0.42, p: 0.5, bend: 1.15, L: 1.05, lf: 1.0 }];
    const total = Math.round(n * 1.95);   // n of the old model counted only the big fronds
    let idx = 0;
    tiers.forEach((T, ti) => {
      const cnt = Math.round(total * T.k);
      for (let i = 0; i < cnt; i++, idx++) {
        const a = idx * 2.39996 + seed + ti, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, Lr = Lbase * T.L * (0.9 + 0.2 * r()), p0 = T.p + (r() - 0.5) * 0.3, bend = T.bend * (0.85 + 0.3 * r());
        const dry = ti === 2 && i % 6 === 0;   // an old brown frond hanging at the bottom
        const NS = 9, rach = [top.slice()]; let q = top.slice();
        for (let st = 1; st <= NS; st++) { const t = st / NS, pitch = p0 - bend * Math.pow(t, 1.15), cp = Math.cos(pitch), sp = Math.sin(pitch); q = [q[0] + dx * cp * Lr / NS, q[1] + sp * Lr / NS, q[2] + dz * cp * Lr / NS]; rach.push(q); }
        const col = dry ? dead : greens[(idx + ti) % greens.length], col2 = tint(col, 1.12, 1.1, 0.92);
        for (let st = 0; st < NS; st++) {   // the rachis: a thin ribbon
          const A = rach[st], B = rach[st + 1], w = 0.05 * (1 - st / NS) + 0.012;
          m.tri([A[0] - px * w, A[1], A[2] - pz * w], [A[0] + px * w, A[1], A[2] + pz * w], [B[0] - px * w, B[1], B[2] - pz * w], tint(col, 0.85, 0.85, 0.7), 0.9, [0, 1, 0], 0.7);
        }
        for (let st = 1; st < NS; st++) {   // pairs of leaflets in a V, longest in the middle of the frond, hanging a little at the tips
          const t = st / NS, A = rach[st], Tn = norm(sub(rach[st + 1], rach[st - 1])), Lf = (0.45 + 1.4 * Math.sin(Math.PI * (0.1 + 0.85 * t))) * T.lf * (dry ? 0.7 : 1) * (0.9 + 0.2 * r()), side = [px, 0, pz];
          for (const sg of [-1, 1]) {
            const d = norm([sg * side[0] * 0.9 + Tn[0] * 0.55, -0.42 + Tn[1] * 0.35, sg * side[2] * 0.9 + Tn[2] * 0.55]), tip = [A[0] + d[0] * Lf, A[1] + d[1] * Lf - 0.1 * t, A[2] + d[2] * Lf], hw = 0.14 + 0.05 * (1 - t);
            m.tri([A[0] - Tn[0] * hw, A[1] - Tn[1] * hw, A[2] - Tn[2] * hw], [A[0] + Tn[0] * hw, A[1] + Tn[1] * hw, A[2] + Tn[2] * hw], tip, st & 1 ? col : col2, 0.8 + 0.5 * t + 0.15 * r(), [0.3 * dx, 1, 0.3 * dz], 0.85);
          }
        }
      }
    });
    return m.geo();
  }

  function configuredTree(recipe) {
    const m = new Mini();
    let points, trunkColor;
    if (recipe.trunk) {
      const { points: localPoints, radii, segments, bark, shade, ...style } = recipe.trunk;
      points = localPoints;
      trunkColor = C(bark);
      m.tube(points, radii, segments, trunkColor, { ...style, col2: shade && C(shade) });
    }
    if (recipe.limbs) {
      const { radii, segments, paths, ...style } = recipe.limbs;
      for (const [from, end, seed] of paths) {
        m.tube([points[from], end], radii, segments, trunkColor, { ...style, seed });
      }
    }
    let lobes = recipe.lobes;
    if (recipe.branches) {
      const { origin = points[points.length - 1], length, radius, seed, shade, ...style } = recipe.branches;
      const endpoints = boughs(m, origin, [0, 1, 0], length, radius, {
        ...style, fan: 1, col: trunkColor, col2: shade && C(shade),
      }, seed);
      if (recipe.tips) {
        const { count, horizontal, lift, radii, sprays, detailed, vertical, flat } = recipe.tips;
        lobes = endpoints.slice(0, count).map(({ p, d }, index) => ({
          c: [p[0] + d[0] * horizontal, p[1] + lift + d[1] * vertical, p[2] + d[2] * horizontal],
          r: radii[index % radii.length], n: sprays, d: index < detailed ? 1 : 0, flat,
        })).concat(lobes);
      }
    }
    if (recipe.canopy) {
      const { palette, centre, radius, ...style } = recipe.canopy;
      crown(m, lobes, { ...style, cols: palette.map(C), cen: centre, R: radius });
    }
    if (recipe.fruit) {
      const color = C(recipe.fruit.color);
      for (const [x, y, z] of recipe.fruit.positions) {
        m.tri([x - 0.2, y, z], [x + 0.2, y, z], [x, y + 0.22, z + 0.05], color, 1.1, [x, 0.3, z], 0.8);
      }
    }
    if (recipe.blossoms) addBlossoms(m, lobes, recipe.blossoms);
    return m.geo();
  }

  function addBlossoms(mesh, lobes, profile) {
    const random = rnd(profile.seed), palette = profile.palette.map(C);
    for (const [i, lobe] of profile.lobes.entries()) {
      const { c, r } = lobes[lobe];
      const a = i * 2.4 + random(), y = 0.25 + 0.7 * random(), rr = Math.sqrt(1 - y * y);
      const q = 0.24 + 0.08 * random(), nx = Math.cos(a) * rr, nz = Math.sin(a) * rr;
      const x = c[0] + nx * r[0] * 1.02, z = c[2] + nz * r[2] * 1.02, h = c[1] + y * r[1];
      mesh.tri([x - nz * q, h - q * 0.5, z + nx * q], [x + nz * q, h - q * 0.4, z - nx * q],
        [x + nx * q * 0.6, h + q, z + nz * q * 0.6], palette[i % palette.length], 1.2, [nx, 0.5, nz], 0.6);
    }
  }

  // Ficus macrophylla / magnolioides (the big dark trees of the squares and the avenues): a huge fluted trunk on flaring buttress roots that splits at once into heavy limbs, a very wide, dense, dark dome, aerial roots hanging
  function ficus() {
    // Commons "Il ficus magnolioides piazza Marina" and "Ficus macrophylla - Piazza Marina": several huge smooth grey-brown trunks fused together and fluted, flaring into buttress roots, heavy limbs that twist out
    // nearly level, a broad crown that is airier than a dome (light comes through it), and curtains of hanging aerial roots round the trunks and under the limbs.
    const m = new Mini(), bark = C('#8f8474'), bark2 = C('#665b4c'), r = rnd(41);
    m.tube([[0, 0, 0], [0.1, 1.2, 0], [0.05, 2.6, 0.1]], [1.7, 1.35, 1.05], 9, bark, { col2: bark2, mot: 0.35, seed: 2, flute: 0.3, dark: 0.72 });
    for (let k = 0; k < 2; k++) { const a = k * 2.4 + 0.6; m.tube([[Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3], [Math.cos(a) * 1.5, 1.6, Math.sin(a) * 1.5], [Math.cos(a) * 1.0, 3.2, Math.sin(a) * 1.0]], [0.8, 0.62, 0.45], 7, bark, { col2: bark2, mot: 0.35, seed: 3 + k, flute: 0.22, dark: 0.72 }); }   // two more trunks grown into the first
    const nf = 12;
    for (let i = 0; i < nf; i++) {   // buttress roots: wedges that run up the trunk and out over the ground
      const a = TAU * i / nf + r() * 0.4, h = 1.6 + 1.5 * r(), out = 2.6 + 1.8 * r(), w = 0.3 + 0.2 * r(), ca = Math.cos(a), sa = Math.sin(a);
      const T = [ca * 1.25, h + 0.4, sa * 1.25], O = [ca * out * 1.3, 0.0, sa * out * 1.3], S1 = [ca * 1.65 - sa * w, 0, sa * 1.65 + ca * w], S2 = [ca * 1.65 + sa * w, 0, sa * 1.65 - ca * w];
      m.tri(T, S1, O, bark2, 0.9, [ca, 0.4, sa], 0.7).tri(T, O, S2, bark2, 0.8, [ca, 0.4, sa], 0.7);
    }
    const tips = boughs(m, [0, 2.5, 0], [0, 1, 0], 4.4, 0.8, { levels: 3, fan: 1, kids: [5, 3, 2], fork0: 1.2, fork: 0.8, shrink: 0.8, up: 0.12, wob: 0.55, col: bark, col2: bark2, mot: 0.3, nseg: [3, 2, 2], segs: [7, 5, 4] }, 41);
    const L = tips.map((t, i) => ({ c: [t.p[0] + t.d[0] * 1.2, t.p[1] + 1.1, t.p[2] + t.d[2] * 1.2], r: [2.3 + 0.5 * (i % 3), 1.5, 2.3 + 0.5 * ((i + 1) % 3)], n: 2, d: i < 3 ? 1 : 0 }));
    L.push({ c: [0, 8.8, 0], r: [2.8, 1.9, 2.8], n: 2, d: 1 });
    // aerial roots: a curtain of thin columns from the limbs to the ground, and a few thick ones against the trunks
    for (let i = 0; i < 16; i++) {
      const t = tips[i % tips.length], k = 0.25 + 0.7 * ((i * 0.37) % 1), x = t.p[0] * k, z = t.p[2] * k, y0 = (t.p[1] - 2.6) * k + 2.7, sway = 0.15 * Math.sin(i * 1.7);
      m.tube([[x, y0, z], [x * 1.01 + sway, y0 * 0.55, z * 1.01], [x * 1.02, 0.12, z * 1.02 - sway]], [0.07 + 0.03 * (i % 3), 0.06, 0.05], 4, bark2, { seed: 5 + i, dark: 0.85 });
    }
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, rr = 1.9 + 0.5 * (i % 2); m.tube([[Math.cos(a) * 1.4, 3.0, Math.sin(a) * 1.4], [Math.cos(a) * rr, 1.5, Math.sin(a) * rr], [Math.cos(a) * rr * 1.05, 0.0, Math.sin(a) * rr * 1.05]], [0.16, 0.14, 0.17], 5, bark2, { seed: 15 + i, dark: 0.8, flute: 0.2 }); }
    crown(m, L, { sat: 2, seed: 21, cols: ['#3a5e2a', '#456c30', '#2f5025', '#4d7634', '#3a5f2c'].map(C), cen: [0, 7.4, 0], R: [9.0, 3.6, 9.0], size: 1.15, gain: 1.0, kLow: 0.55, inside: 0.55, bias: 0.5 });
    return m.geo();
  }

  const cache = new WeakMap();
  return profile => {
    if (!cache.has(profile)) {
      const { family, height, fronds, seed, growth } = profile;
      const geometry = growth ? configuredTree(growth)
        : family === 'fan-palm' ? fanPalm(height, fronds, seed)
        : family === 'date-palm' ? datePalm(height, fronds, seed) : ficus();
      cache.set(profile, geometry);
    }
    return cache.get(profile);
  };
}
