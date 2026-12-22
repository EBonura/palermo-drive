// Low-poly tree geometries that are shared by the props (single trees, src/props/props.js) and the forest instancing of the tiles (src/city/world.js):
// the plane tree (Via della Liberta and the old avenues, leafy and bare), the stone pine (the umbrella pine of the Favorita, Viale Regione Siciliana and the Mondello villas), the Aleppo pine (Pellegrino, Monte Gallo and the hills),
// the ficus (buttressed trunk, the big dark trees of the squares), the holm oak, a generic broadleaf, the orange, the jacaranda, the oleander shrub, and the fan and date palms.
// A crown is a few solid faceted lobes (Mini.lobe: a jittered icosahedron of 20 or 80 faces, flattened underneath, light on top and dark under and inside, lit as one crown) that sit on the tips of real branches, with a fringe of small
// open leaf sprays (Mini.sprig, 5 triangles) to break the outline; the pines of the woods use the same lobes in the cheap `*_lo` shapes. The palms are ribbons of quads with notched edges and fans of blades, not combs of leaflets.
// Sprays and fronds need two-sided materials. Atlas UVs carry both bark
// and foliage. Only models with cutout cards require alpha testing.
import { CITRUS, OLEANDER, SPRAY_Y, SPRAY_RADIUS, CROWN_X, CROWN_Y } from './tree-accent.js';
import * as THREE from 'three';

const TAU = Math.PI * 2;
// U/V bounds in the original card, with padding for minification and
// edge filtering. The V origin is at the bottom of the canvas. Shrink the
// quad and UVs together so the projected leaf size and position stay fixed.
const CROP = [
  [.13,0,.95,.81], [.13,0,.96,.81], [.015,0,.98,.935], [.025,0,.97,.88]
];
const SOLID = [0.875, 0.25];
// leaf card size and density per level (full, lo, lo2): fewer, bigger cards where the leaf atlas does the work, the count falls with the square of the size (bigger and fewer cover the same)
const CARD_SZ = [1.7, 1.9, 2.8], CARD_DENS = [0.95, 0.3, 0.1], CLUMP2 = 2.2, CLUMP1 = 1.4;
const TREECHECK = typeof location !== 'undefined' && location.search.includes('treecheck');   // tools/perf/probe.js draws the cards in the order they were made again
let LO = false;   // building the far version (treeGeo(name, true)): crowns of fewer, bigger leaf cards, no clumps on the branch tips, no bark detail   // the opaque white cell of the leaf atlas
const C = h => new THREE.Color(h);
const rnd = seed => { let s = (Math.imul(Math.floor(seed * 1000) | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// a vector turned about the vertical axis, and tilted from the vertical by `tilt`: the direction of a branch that leaves its parent at that angle
const dirOf = (yaw, tilt) => [Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw)];
const tint = (col, r, g, b) => col.clone().multiply(new THREE.Color(r, g, b));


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
  constructor() { this.p = []; this.c = []; this.n = []; this.uv = []; this.tips = []; }   // tips: the ends of the branches (boughs), which a card crown always covers with leaves
  // every vertex has a uv into the leaf atlas (src/props/tree-detail.js leafAtlas); only leaf cards need an alpha-tested material. Tube vertices store opaque bark coordinates in slot 4.
  vert(v, col, k, nn, uv = SOLID) { this.p.push(v[0], v[1], v[2]); const kk = (v[3] === undefined ? 1 : v[3]) * k; this.c.push(col.r * kk, col.g * kk, col.b * kk); const normal = v[5] || nn; this.n.push(normal[0], normal[1], normal[2]); if (uv !== SOLID) this.usesAtlas = true; const tex = v[4] || uv; this.uv.push(tex[0], tex[1]); }
  // A leaf card: a square of the leaf atlas (cell: 0 broad lobed leaves, 1 small oval leaves, 2 needle tufts, 3 big glossy ficus leaves) centred on c, turned to face about `face` and spun at random, size metres across.
  // All four corners take the lighting normal nn (the crown's own outward normal, not the card's): the crown is lit as one soft mass, like a cloud, while the cut-out leaves give it a ragged, see-through outline.
  card(c, face, size, cell, col, k, nn, seed, spray) {
    const r = rnd(seed), f = norm(face), t0 = Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = norm(cross(t0, f)), v0 = cross(f, u0), a = r() * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const u = add(mul(u0, ca * size * 0.5), mul(v0, sa * size * 0.5)), v = add(mul(u0, -sa * size * 0.5), mul(v0, ca * size * 0.5));
    const [left,bottom,right,top] = CROP[cell];
    const e = .003;
    for (const i of [0,1,2,0,2,3]) {
      const x = (i===1 || i===2) ? right : left, y = i>1 ? top : bottom;
      const q = add(add(c,mul(u,x*2-1)),mul(v,y*2-1));
      const uv = spray
        ? [(spray + (i===1 || i===2 ? SPRAY_RADIUS : -SPRAY_RADIUS))/1024,
           1 - (SPRAY_Y + (i>1 ? -SPRAY_RADIUS : SPRAY_RADIUS))/512]
        : [cell*.25 + e + x*(.25-2*e), .5 + e + y*(.5-2*e)];
      this.vert(q,col,k*(.86+.09*x+.14*y-.01*Math.min(x,y)),nn,uv);
    }
    return this;
  }
  // a triangle with its own colour; the lighting normal is the face normal turned `w` of the way to `hint` (a crown-wide normal); the winding is made to face the way the normal does
  tri(a, b, c, col, k = 1, hint = null, w = 0) {
    let fn = norm(cross(sub(b, a), sub(c, a)));
    if (hint) { if (dot(fn, hint) < 0) { const t = b; b = c; c = t; fn = mul(fn, -1); } fn = norm(add(mul(fn, 1 - w), mul(hint, w))); }
    this.vert(a, col, k, fn); this.vert(b, col, k, fn); this.vert(c, col, k, fn); return this;
  }
  // a branch or trunk: a tube along a polyline (a bend or two make it organic), radii[i] at path[i], seg sides, bark colour col (col2: the other patch colour of a mottled bark, mot: how much of it)
  tube(path, radii, seg, col, o = {}) {   // (path and radii are reassigned for the far levels)
    if (LO) seg = Math.max(3, Math.round(seg * (LO === 2 ? 0.45 : 0.6)));
    if (LO === 2 && radii[0] < 0.3 && !o.keep) return this;   // the very far version: no thin limbs, the crown cards stand in for them
    // Palm scars are already painted into the atlas. Preserve the foot,
    // bend and crown and keep the original texture height at each ring.
    let height;
    if (o.plane && !LO) {
      // One extra ring to flare at pavement height without ballooning
      // the shaft. Keep the texture anchored to physical height.
      const foot = lerp(path[0], path[1], .19);
      path = [path[0], foot, ...path.slice(1)];
      radii = [radii[0]*1.24,radii[0]*.92,...radii.slice(1)];
      height = path.map(p=>p[1]/path.at(-1)[1]);
    } else if (o.palm) {
      const last = path.length - 1;
      const keep = LO ? [0, 1, Math.round(last * .45), Math.round(last * .75), last]
        : path.map((_, i) => i).filter(i => i <= 1 || i === last || i % 2 === 0);
      height = keep.map(i => i / last);
      path = keep.map(i => path[i]);
      radii = keep.map(i => radii[i]);
    } else if (LO && path.length > 2) { const keep = LO === 2 ? [0, path.length - 1] : path.map((_, i) => i).filter(i => i === 0 || i === path.length - 1 || i % 2 === 0); path = keep.map(i => path[i]); radii = keep.map(i => radii[i]); }   // (a bend or two fewer; the ends stay)
    const r = rnd(o.seed ?? 1), rings = []; let U = null;
    for (let i = 0; i < path.length; i++) {
      const T = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
      if (!U) { U = Math.abs(T[1]) < 0.9 ? norm(cross([0, 1, 0], T)) : [1, 0, 0]; } else { U = sub(U, mul(T, dot(U, T))); U = norm(U); }
      const V = cross(T, U), ring = [];
      const kv = (o.dark ?? 0.72) + (1 - (o.dark ?? 0.72)) * Math.min(1, i / Math.max(1, path.length - 1)) * (o.grad ?? 1) + (o.band && i % 2 ? -o.band : 0);
      for (let k = 0; k < seg; k++) { const th = (o.rot ?? 0.3) + TAU * k / seg, f = 1 + (o.flute ? o.flute * (k & 1 ? 1 : -1) : 0), rr = radii[i] * f; ring.push([path[i][0] + (U[0] * Math.cos(th) + V[0] * Math.sin(th)) * rr, path[i][1] + (U[1] * Math.cos(th) + V[1] * Math.sin(th)) * rr, path[i][2] + (U[2] * Math.cos(th) + V[2] * Math.sin(th)) * rr, kv]); }
      rings.push(ring);
    }
    // Cylindrical bark mapping stays on the branch as it bends. Duplicate
    // only the UV seam. Thin twigs keep their solid colour.
    const bark = radii[0] >= .11;
    if (bark) {
      const start = o.palm === 'date' ? .5 : o.palm === 'fan' ? .625 : o.plane ? .40625 : .25;
      const width = o.palm ? .125 : o.plane ? .09375 : .15625;
      for (let i=0; i<rings.length; i++) {
        const ring = rings[i], v = .018+.464*(height ? height[i] : i/(rings.length-1));
        // Pine bark gets its mottling from the atlas. Radial normals
        // are shared by neighbouring facets and at each bend, so a trunk
        // shades continuously and weldModel can reuse the complete ring.
        if (o.pine) for (const v of ring) v[5] = norm(sub(v,path[i]));
        ring.push(ring[0].slice());
        for (let j=0; j<=seg; j++) ring[j][4] = [start+.008+(width-.016)*j/seg,v];
      }
    }
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < seg; k++) {
      const j = bark ? k+1 : (k+1)%seg, a = rings[i][k], b = rings[i][j], c = rings[i + 1][j], d = rings[i + 1][k], mid = mul(add(add(a, b), add(c, d)), 0.25), ax = lerp(path[i], path[i + 1], 0.5), out = norm(sub(mid, ax));
      if (o.pine) {
        this.tri(a,b,c,col,1,out).tri(a,c,d,col,1,out);
        continue;
      }
      const cc = o.col2 && r() < (o.mot ?? 0.3) ? o.col2 : col, jit = 1 + (r() - 0.5) * (o.jit ?? 0.2);
      this.tri(a, b, c, cc, jit, out, 0.9).tri(a, c, d, cc, jit, out, 0.9);
    }
    if (o.cap && bark) for (const v of rings[rings.length-1]) v.length = 4;
    if (o.cap) { const e = rings[rings.length - 1], c0 = path[path.length - 1]; for (let k = 0; k < seg; k++) this.tri(c0, e[k], e[(k + 1) % seg], col, 0.9, [0, 1, 0], 0.8); }
    return this;
  }
  // a faceted blob (a closed solid core of a dense crown, so no sky shows through the middle of an oak): an icosahedron stretched to the radii, the bottom flattened, every point pushed in or out
  blob(c, rx, ry, rz, col, seed, o = {}) {
    const r = rnd(seed), t = 1.618, P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => { const n = norm(v), j = 1 + (r() - 0.5) * (o.jit ?? 0.3); return [n[0] * j, n[1] * j, n[2] * j]; });
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const at = p => [c[0] + p[0] * rx, c[1] + p[1] * (p[1] < 0 ? ry * (o.flat ?? 0.6) : ry), c[2] + p[2] * rz];
    for (const f of F) { const a = P[f[0]], b = P[f[1]], d = P[f[2]], cen = norm(add(add(a, b), d)), up = 0.5 + 0.5 * cen[1]; this.tri(at(a), at(b), at(d), col, (o.kLow ?? 0.55) + (1 - (o.kLow ?? 0.55)) * up * (0.85 + 0.3 * r()), cen, 0.8); }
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
    const r = rnd(seed), { P, F } = ico(LO ? 0 : (o.detail ?? 0)), jit = o.jit ?? 0.34, flat = o.flat ?? 0.6, cols = o.cols || [col], cen = o.cen || c, R = o.R || [rx, ry, rz], kLow = o.kLow ?? 0.55, bias = o.bias ?? 0.6, others = o.others || [];
    const V = P.map(p => { const j = 1 + (r() - 0.5) * jit; return [p[0] * j, p[1] * j, p[2] * j]; });
    const at = p => [c[0] + p[0] * rx, c[1] + p[1] * (p[1] < 0 ? ry * flat : ry), c[2] + p[2] * rz];
    // Let sunlight wrap across a clump even when it has only 20 faces.
    // Share the local and canopy normals at corners, retaining the original
    // face winding, colour variation and seeded distribution of leaf cards.
    const points = V.map(p => {
      const v = at(p);
      const outward = norm([(v[0]-cen[0])/R[0], (v[1]-cen[1])/R[1], (v[2]-cen[2])/R[2]]);
      v[5] = norm(add(mul(norm(p), 1-bias), mul(outward, bias)));
      v[3] = 1 + .18*p[1];
      return v;
    });
    for (const f of F) {
      const a = points[f[0]], b = points[f[1]], d = points[f[2]], fc = mul(add(add(a, b), d), 1 / 3);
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
  // The leaf cards of a crown cover each other. Drawn from the outside of the
  // crown inwards, a leaf in front is mostly there before the ones behind it,
  // and the depth test spares those their light and shadow. The same triangles
  // in another order: the picture is the same.
  outerFirst() {
    const { p, uv } = this, n = p.length / 9, lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9];
    const mid = (t, a) => (p[t*9+a] + p[t*9+3+a] + p[t*9+6+a]) / 3;
    for (let t = 0; t < n; t++) if (uv[t*6] < .25 || uv[t*6+1] > .5) for (let a = 0; a < 3; a++) { const v = mid(t,a); lo[a] = Math.min(lo[a],v); hi[a] = Math.max(hi[a],v); }
    if (lo[0] > hi[0]) return;
    const far = t => { let d = 0; for (let a = 0; a < 3; a++) d += ((mid(t,a) - (lo[a]+hi[a])/2) / Math.max(.1, hi[a]-lo[a])) ** 2; return d; };
    const same = (t, u) => { for (let a = 0; a < 3; a++) if (p[t*9+a] !== p[u*9+a] || p[t*9+6+a] !== p[u*9+3+a]) return false; return true; };
    const key = new Float64Array(n), order = Array.from({ length: n }, (_, t) => t);
    for (let t = 0; t < n; t++) {
      key[t] = far(t);
      if (t + 1 < n && same(t,t+1)) { key[t] = key[t+1] = (key[t] + far(t+1)) / 2; t++; }   // the two halves of a card stay together
    }
    order.sort((a, b) => key[b] - key[a] || a - b);
    for (const [name, k] of [['p',9],['c',9],['n',9],['uv',6]]) {
      const src = this[name], out = new Array(src.length);
      for (let i = 0; i < n; i++) for (let v = 0; v < k; v++) out[i*k+v] = src[order[i]*k+v];
      this[name] = out;
    }
    return order;
  }
  geo() {
    const order = this.usesAtlas ? this.outerFirst() : null;
    const g = new THREE.BufferGeometry();
    if (order && TREECHECK) g.userData.treeOrder = order;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.userData.solidTree = !this.usesAtlas;
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

// ------------------------------------------------------------------ branching
// A small branching generator: from p0 a bough of length L leaves in direction d, bends, and forks into `kids` boughs; returns the tips. Seeded, so every model is one fixed individual.
// o: {len: [L0, shrink], r: [r0, shrink], fork: tilt of the children, kids, levels, up: pull to the vertical, wob: bend, seg, col, col2, mot, keep(tilt): fn on the last level}
function boughs(m, p0, d0, L0, r0, o, seed, level = 0, out = []) {
  const r = rnd(seed + level * 17.3), wob = o.wob ?? 0.25, up = o.up ?? 0.18, n = Array.isArray(o.nseg) ? o.nseg[Math.min(level, o.nseg.length - 1)] : (o.nseg ?? 3);   // (nseg: segments of a bough, one number or one per level)
  if (o.fan && level === 0) {   // no bough of its own: the first fork is the trunk top, the limbs leave it at once
    if (LO === 2 && !o.twig) m.fork = { origin:p0, radius:r0, bark:o.col };
    const kids = typeof o.kids === 'function' ? o.kids(0, r) : (o.kids ?? 2);
    // Give the scaffold limbs separate sectors. A short upright leader
    // and longer lateral limbs produce uneven tiers of branch tips.
    const start = seed * 2.39996;
    for (let k = 0; k < kids; k++) {
      const yaw = start + (k + (r() - .5) * .52) * TAU / kids;
      const tilt = (o.fork0 ?? o.fork ?? .7) * (k === 0 ? .65 : 1.08 + .36*r());
      const reach = k === 0 ? 1.1 : .82 + .23*r();
      const branch = norm(add(mul(d0, .35), mul(dirOf(yaw, tilt), .9)));
      boughs(m, p0, branch, L0*reach, r0, o, seed + 53*(k+1), 1, out);
    }
    return out;
  }
  let d = d0, p = p0; const path = [p0];
  for (let i = 1; i <= n; i++) { d = norm(add(add(d, [(r() - 0.5) * wob, 0, (r() - 0.5) * wob]), [0, up / n, 0])); p = add(p, mul(d, L0 / n)); path.push(p); }
  const rad = path.map((_, i) => r0 * (1 - (level ? .58 : .45) * i / n)), r1 = rad[n], last = level >= o.levels - 1;
  if (o.taperTips && last) taper(m, p0, p, r0, o.col);
  else if (LO === 2 && o.twig) {
    // Let the child branch overlap its parent at the thinner end.
    taper(m, p0, last ? p : lerp(p0, p, 1.14), r0, o.col);
  } else if (!(LO === 2 && level > 0) && !(LO === 1 && last && level > 1)) m.tube(path, rad, o.segs ? o.segs[Math.min(level, o.segs.length - 1)] : (level === 0 ? 5 : 4), o.col, { seed: seed + level, col2: o.col2, mot: o.mot, dark: level ? 0.85 : 0.7, cap: last && !o.twig });
  if (last) {
    m.tips.push(p, lerp(path[0], p, 0.5));
    if (o.twig) m.tuft(p, d, o.twig, o.col2 || o.col, seed + 5, { n: LO === 2 ? 2 : (o.twigN ?? 5), spread: 0.9, wide: 0.05, hint: [0, 1, 0], w: 0.5 });   // a broom of bare twigs on the end of a bare limb
    out.push({ p, d, r: r1, level }); return out;
  }
  const kids = typeof o.kids === 'function' ? o.kids(level, r) : (o.kids ?? 2);
  for (let k = 0; k < kids; k++) {
    const yaw = r() * TAU + k * TAU / kids, tilt = (o.fork ?? 0.7) * (0.65 + 0.7 * r());
    const dk = norm(add(mul(d, 0.55), mul(dirOf(yaw, tilt), 0.9)));
    boughs(m, p, dk, L0 * (o.shrink ?? 0.72) * (0.85 + 0.3 * r()), r1 * 0.88, o, seed + 31 * (k + 1) + level * 7, level + 1, out);
  }
  return out;
}


// The dense centre of a small tree is visible between its outer sprays.
// Cross the two leaf masks on a slope so the crown also reads from above.
function leafPad(m, c, u, v, x, z, col, index) {
  const cx = CROWN_X[index%2];
  m.usesAtlas = true;
  for (const t of [0,1,2,0,2,3]) {
    const s = t===1||t===2 ? 1 : -1, h = t>1 ? 1 : -1;
    const p = add(add(c,mul(u,s)),mul(v,h));
    const n = norm([s*x-z, .35+h*.45, s*z+x]);
    m.vert(p,col,1.12 + h*.44,n,[(cx+s*SPRAY_RADIUS)/1024,1-(CROWN_Y-h*SPRAY_RADIUS)/512]);
  }
}

function leafyCore(m, l, i, col, scale) {
  const [rx, ry, rz] = l.r;
  const count = LO ? 2 : 3;
  for (let j=0; j<count; j++) {
    const angle = i*2.4 + j*Math.PI/count, x = Math.cos(angle), z = Math.sin(angle);
    const slope = j===2 ? -.84 : .34;
    leafPad(m, l.c, [rx*x*scale,0,rz*z*scale],
      [-z*rx*scale*slope,ry*scale*(j === 2 ? .5 : 1),x*rz*scale*slope], x,z,col,i+j);
  }
}

// The last level used to discard every limb but still draw the leaves or
// twigs at their ends. Keep a continuous scaffold in the same budget.
// Two crossed tapers stay visible end-on and cost two triangles per fork.
function taper(m, start, end, radius, bark) {
  const axis = norm(sub(end, start));
  const side = norm(cross(axis, Math.abs(axis[1]) > .9 ? [1,0,0] : [0,1,0]));
  for (const v of [side, cross(axis,side)]) {
    const w = mul(v, radius);
    m.tri(add(start,w), sub(start,w), end, bark);
  }
}

// Printed masses tucked into the last atlas cell cover the same branch
// ends in upright and overhead views, without the holes of edge-on leaves.
function farCrown(m, lobes, o) {
  const { origin, radius, bark } = m.fork;
  // The 24-triangle plane has room for three high forks. Match each
  // variant's crown (one rounded, the other wider and more open).
  const plane = o.leaf === 0;
  const pads = plane ? [-1,0,1].map(i => {
    const wide = o.wide;
    return { c:[i*(wide ? 3.1 : 2.3), 11.1-Math.abs(i)*(wide ? .7 : 1.6), i ? 1 : -1.4],
      r:[3.7, 3.1, 3.7] };
  }) : lobes;
  for (const [i, {c,r}] of pads.entries()) {
    taper(m, origin, c, radius*1.18, bark);
    const col = o.cols[i%o.cols.length], a = i*2.4 + .4;
    const width = r[0]*(o.leaf===3 ? .89 : plane ? .76 : .74);
    const height = r[1]*(o.leaf===2 ? 1.06 : .82);
    for (let j=0; j<2; j++) {
      const x = Math.cos(a+j*Math.PI*.5), z = Math.sin(a+j*Math.PI*.5);
      const u = [width*x, 0, width*z], v = [-z*width*.38,height,x*width*.38];
      if (plane && !j) {
        m.card(c, cross(u,v), width*2.23, o.leaf, col, 1.3, norm([-z,.45,x]), o.seed+i);
        continue;
      }
      leafPad(m, c, u, v, x, z, col, i+j);
    }
    if (!plane && !(i%2)) {
      const n = [Math.cos(a),.45,Math.sin(a)];
      m.card(add(c,mul(n,r[0]*.6)), n, Math.min(r[1]*1.4,r[0]*1.12), o.leaf, col, 1.28, norm(n), o.seed+i);
    }
  }
  return m;
}

// A crown of leaf cards (o.leaf: the atlas cell), the way the good-looking browser games do their trees: a dark solid core in every lobe, much smaller than the lobe, so the middle of the crown is a mass and
// no sky shows straight through it, and many cut-out cards of leaves spread through the outer part of every lobe, facing every way. The outline is then made of leaves (ragged, with sky between the clumps)
// and not of facets. Lighting: each card takes the crown's outward normal, so the crown shades as one soft volume; colour darker below and inside, lighter and warmer on the sunlit top.
// o.cards: cards per square metre of lobe shell (density), o.card: card size in metres, o.core: the core's size as a share of the lobe, o.open: how far in from the shell the cards may go (0 shell only, 1 to the centre)
function cardCrown(m, lobes, o, level = LO) {
  if (m.fork) return farCrown(m, lobes, o);
  const r = rnd(o.seed * 13 + 1), cols = o.cols, cen = o.cen, R = o.R, kLow = Math.max(0.68, o.kLow ?? 0.55), gain = (o.gain ?? 1.1) * (o.cardGain ?? 1.3), core = o.core ?? 0.45, sz = (o.card ?? 1.85 * (o.size ?? 1)) * (level === 2 ? CARD_SZ[2] : level ? CARD_SZ[1] : (o.k0 ?? CARD_SZ[0])), dens = (o.cards ?? 1.1) * 0.85 * (level === 2 ? CARD_DENS[2] : level ? CARD_DENS[1] : (o.d0 ?? CARD_DENS[0])), open = o.open ?? 0.45;
  const white = o.spray && C(0xffffff);
  const darkCols = cols.map(c => c.clone().multiplyScalar(0.72));
  if (o.sharedCore) {
    const { centre, radius, height } = o.sharedCore;
    m.lobe(centre, radius, height, radius, darkCols[0], 131,
      {cen, R, jit:.1, flat:.9, cols:darkCols, gain:.8});
  }
  lobes.forEach((l, i) => {
    if (!core || l.r[0] <= (o.coreMin ?? 1.6)) return;
    if (o.leafy) return leafyCore(m, l, i, cols[i%cols.length], core*(LO ? 1.1 : 1.26));
    m.lobe(l.c, l.r[0]*core, l.r[1]*core, l.r[2]*core, darkCols[0], o.seed*3+i*17,
      { detail:0, jit:.3, flat:.7, cols:darkCols, cen, R, kLow, bias:.8, gain, others:[], w:.9 });
  });
  // the cards gather in clumps (a few leafy masses on the shell of every lobe, with sky between them), the way a real crown is a cluster of branch ends and not an even ball
  const hiddenAt = (p, li) => { for (let lj = 0; lj < lobes.length; lj++) { if (lj === li) continue; const q = lobes[lj], v = [(p[0] - q.c[0]) / q.r[0], (p[1] - q.c[1]) / q.r[1], (p[2] - q.c[2]) / q.r[2]]; if (dot(v, v) < 0.6) return true; } return false; };
  const clump = (o.clump ?? 1.5) * (level === 2 ? CLUMP2 : level ? CLUMP1 : 1);   // clump radius in metres (the very far version: fewer, bigger clumps)
  // the clump centres: spread over the shell of every lobe, and one on every branch tip and half-way along the last boughs, so no branch ends in thin air
  const C0 = [];
  lobes.forEach((l, li) => {
    const rm = (l.r[0] * l.r[1] + l.r[0] * l.r[2] + l.r[1] * l.r[2]) / 3, area = 4 * Math.PI * rm, nc = Math.max(2, Math.round(area / (clump * clump * (o.cover ?? 2.3))));
    for (let ci = 0; ci < nc; ci++) {
      const y = 1 - 2 * (ci + 0.5) / nc * (o.under ?? 0.85), rr = Math.sqrt(Math.max(0, 1 - y * y)), a = ci * 2.39996 + li * 1.3 + r() * 0.6, dd = 0.9 - 0.3 * r();
      const dx = Math.cos(a) * rr, dz = Math.sin(a) * rr, cc = [l.c[0] + dx * l.r[0] * dd, l.c[1] + y * l.r[1] * dd * (y < 0 ? (o.flat ?? 0.75) : 1), l.c[2] + dz * l.r[2] * dd];
      if (!hiddenAt(cc, li)) C0.push({ cc, own: norm([dx, y, dz]), crs: clump * (0.75 + 0.5 * r()), li });
    }
  });
  for (const t of level ? [] : m.tips) {
    if (t[1] < cen[1] - R[1] * 1.3) continue;   // a root or a low limb of a ficus: not a branch end of the crown
    if (C0.some(c => len(sub(c.cc, t)) < clump * 0.7)) continue;
    const own = norm([(t[0] - cen[0]) / R[0], (t[1] - cen[1]) / R[1] + 0.3, (t[2] - cen[2]) / R[2]]);
    C0.push({ cc: add(t, mul(own, clump * 0.35)), own, crs: clump * (0.8 + 0.3 * r()), li: -1 });
  }
  C0.forEach(({ cc, own, crs, li }, ci) => {
      const n = Math.max(level === 2 ? 1 : level ? 2 : (o.minN ?? 2), Math.round(dens * 4 * crs * crs / (sz * sz) * 2.4));
      for (let i = 0; i < n; i++) {
        const u = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], ul = Math.max(0.3, len(u)), k = Math.min(crs * 0.9, crs * Math.pow(r(), 0.6) / ul);
        const p = [cc[0] + u[0] * k + own[0] * crs * 0.1, cc[1] + u[1] * k * 0.75 + own[1] * crs * 0.1, cc[2] + u[2] * k + own[2] * crs * 0.1];
        const glob = norm([(p[0] - cen[0]) / R[0], (p[1] - cen[1]) / R[1] * 0.8 + 0.25, (p[2] - cen[2]) / R[2]]), loc = norm(sub(p, cc)), nn = norm(add(add(mul(glob, 0.55), mul(own, 0.25)), mul(loc, 0.2)));
        const hy = Math.max(0, Math.min(1, (p[1] - (cen[1] - R[1])) / (2 * R[1]))), depth = Math.min(1, Math.hypot((p[0] - cen[0]) / R[0], (p[1] - cen[1]) / R[1], (p[2] - cen[2]) / R[2]));
        const inC = Math.min(1, len(sub(p, cc)) / crs), lit = (kLow + (1 - kLow) * (0.35 + 0.65 * hy) * (0.55 + 0.45 * depth) * (0.75 + 0.25 * inC)) * gain;
        const base = cols[Math.floor(r() * cols.length)], col = tint(base, 0.95 + 0.1 * r(), 0.96 + 0.08 * r(), 0.92 + 0.14 * r());
        const face = norm(add(mul(norm(add(own, loc)), 0.85), [(r() - 0.5) * 0.7, (r() - 0.5) * 0.6 + 0.25, (r() - 0.5) * 0.7]));
        // Print the accents on existing foliage. Use the same random samples
        // for position, orientation and lighting on all species.
        const spray = o.spray && i === 0 && ci % 2 === 0 ? o.spray : 0;
        const size = sz * (0.75 + 0.5 * r());
        // Keep printed sprays on the branch tip and turn them towards
        // the street rather than presenting a thin edge at eye level.
        // As foliage thins, pull the outer sprays back to their parent
        // lobes. This keeps isolated lilac clusters attached to the forks.
        let anchor = p;
        if (spray) anchor = lerp(cc, cen, .1);
        else if (o.spray) anchor = lerp(p, cc, level ? .72 : .25);
        else if (li >= 0 && o.leaf !== 2) {
          const pull = o.cluster ?? (o.leafy ? .24 : .12);
          anchor = lerp(p, lobes[li].c, level ? pull : pull*.48);
        }
        const facing = spray ? [nn[0], .32 * nn[1], nn[2]] : face;
        // A flush of warm new growth above cool, shaded inner foliage.
        const flush = Math.min(1, Math.max(0, hy * .72 + own[1]*.24 + inC*.24));
        if (!spray) {
          col.r *= .69 + .66*flush;
          col.g *= .86 + .23*flush;
          col.b *= 1.24 - .37*flush;
        }
        const shade = lit * (.76 + .19 * r() + .26*flush);
        // Cull only after the final random sample, so every surviving
        // leaf keeps its exact position, orientation, size and colour.
        if (o.sharedCore?.inside(p) || (o.innerCutoff && depth < o.innerCutoff)) continue;
        m.card(anchor, facing, spray ? size * .89 : size, o.leaf, spray ? white : col, shade, nn, o.seed * 977 + (li + 1) * 131 + ci * 31 + i, spray);
      }
  });
  return m;
}

// A crown: a few solid lobes (see Mini.lobe) with a fringe of leaf sprays on their shells (L: [{c, r: [rx, ry, rz], d: detail, n: sprays}])
function crown(m, L, o, level = LO) {
  if (o.sat && level !== 2) {   // satellite lobes (not on the very far version: one lump less to draw where nobody sees it): small bumps on the shell of the big ones, so the crown is a cluster of leaf masses with a broken outline and not three smooth lumps
    const rr = rnd(o.seed * 5 + 3), extra = [];
    for (const l of L) { if (l.r[0] < 1.1) continue; for (let k = 0; k < (level ? 1 : o.sat); k++) { const a = rr() * TAU, y = -0.1 + 0.9 * rr(), q = Math.sqrt(1 - y * y), sc = 0.36 + 0.2 * rr(); extra.push({ c: [l.c[0] + Math.cos(a) * q * l.r[0] * 0.8, l.c[1] + y * l.r[1] * 0.82, l.c[2] + Math.sin(a) * q * l.r[2] * 0.8], r: [l.r[0] * sc, l.r[1] * sc * 1.1, l.r[2] * sc], n: 1, d: 0 }); } }
    L = L.concat(extra);
  }
  const lobes = L.map(l => ({ c: l.c, r: l.r, n: l.n ?? 0, s: l.s ?? 1 }));
  if (o.leaf !== undefined) return cardCrown(m, lobes, o, level);
  L.forEach((l, i) => m.lobe(l.c, l.r[0], l.r[1], l.r[2], o.cols[0], o.seed * 3 + i * 17, { detail: l.d ?? 0, jit: l.j ?? o.jit, flat: l.flat ?? o.flat, cols: o.cols, cen: o.cen, R: o.R, kLow: o.kLow, bias: o.bias, gain: o.gain, others: lobes.filter((_, j) => j !== i), inside: o.hide ?? 0.42, w: o.w }));
  if (lobes.some(l => l.n)) m.foliage(lobes, { disc: 5, seed: o.seed, cols: o.cols, centre: o.cen, radius: o.R, size: o.size, gain: o.gain, kLow: o.kLow, inside: 0.74, bias: o.bias, core: 0, cup: o.cup, w: o.sw });
  return m;
}

// ------------------------------------------------------------------ palms
// Washingtonia / Trachycarpus (palm_fan_*): a slender, slightly leaning trunk in rings of leaf scars with a shaggy dead skirt, and a head of palmate fronds at every angle: each a stalk with a fan of narrow, hanging
// leaflet blades that part towards the tips (young fronds stand up, old ones arch over and hang), so the outline is spiky and the sky shows between the blades.
function fanPalm(H, n, seed, o = {}) {
  const m = new Mini(), r = rnd(seed * 3.3), trunk = C(o.trunk ?? '#8a7c66'), trunk2 = C('#80745e'), dead = C('#85774a'), dead2 = C('#6d6038'), greens = ['#4a7a2b', '#5a8a30', '#42702a', '#66953a'].map(C);
  const lean = [(r() - 0.5) * 0.12 * H, (r() - 0.5) * 0.12 * H], pts = [], rad = [], rings = Math.max(6, Math.round(H / 0.5));
  for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push([lean[0] * t * t + (i ? (r() - 0.5) * 0.05 : 0), H * t, lean[1] * t * t]); rad.push(0.3 - 0.1 * t + (i & 1 ? 0.025 : 0) + (i === 0 ? 0.08 : 0)); }
  m.tube(pts, rad, 6, trunk, { palm: 'fan', col2: trunk2, mot: 0.35, band: 0.1, seed, rot: 0.2, dark: 0.8, jit: 0.25 });
  const top = pts[rings];
  for (let i = 0; i < (LO ? 6 : 12); i++) {   // the skirt: the dead fronds hanging down the trunk under the head, a shaggy sleeve
    const a = i * TAU / (LO ? 6 : 12) + r() * 0.4, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, L = 1.6 + 1.3 * r(), cl = i & 1 ? dead : dead2;
    m.tri([top[0] + dx * 0.22, top[1] - 0.05, top[2] + dz * 0.22], [top[0] + dx * 0.6 + px * 0.3, top[1] - L, top[2] + dz * 0.6 + pz * 0.3], [top[0] + dx * 0.6 - px * 0.3, top[1] - L + 0.3, top[2] + dz * 0.6 - pz * 0.3], cl, 0.85, [dx, 0, dz], 0.6);
  }
  const total = Math.round(n * 1.3 * (LO === 2 ? 0.4 : LO ? 0.82 : 0.95));
  for (let i = 0; i < total; i++) {
    // Independent seeds keep the surviving fronds anchored across levels.
    const r = rnd(seed * 13.3 + i * 31);
    const a = i * 2.39996 + seed, tier = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2, el = [1.33, .53, -.21][tier] + (r() - 0.5) * 0.59, ce = Math.cos(el), se = Math.sin(el), Ls = [1.12, 1.62, 1.79][tier] + 0.4 * r(), dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const hub = [top[0] + dx * ce * Ls, top[1] + 0.25 + se * Ls - (tier ? 0.3 : 0), top[2] + dz * ce * Ls];
    // A continuous petiole with a slight twist, visible from street level.
    const base = [px * .09, -.04, pz * .09], end = [px * .055, .035, pz * .055];
    const stem = C('#798b40'), normal = [px, .2, pz];
    m.tri(add(top, base), sub(top, base), add(hub, end), stem, .85, normal, .5);
    m.tri(sub(top, base), sub(hub, end), add(hub, end), stem, 1, normal, .5);
    const col = greens[(i + tier) % 4], M = 6, fan = 2.0 + 0.3 * r(), Lb = [1.7, 2.1, 2.4][tier] * (0.9 + 0.2 * r()), droop = [0.5, 0.9, 1.5][tier];
    for (let j = 0; j < M; j++) {   // a segment of the blade: a kite with a kink, rising from the hub and falling at the tip
      const f = (j / (M - 1) - 0.5) * fan, ang = a + f, cx = Math.cos(ang), cz = Math.sin(ang), w = 0.6 + 0.4 * Math.cos(f * 1.3), L = Lb * (0.7 + 0.35 * w) * (0.9 + 0.2 * r()), tx = -Math.sin(ang), tz = Math.cos(ang);
      const sd = .1 + .03 * r(), kw = (LO ? .30 : .19) + .04 * r(), kv = .85 + .3 * r();
      // Consume the same random sequence before thinning the fan.
      if (LO && (j === 1 || j === 4)) continue;
      // Young fans open upwards. Rotate around the transverse axis so the
      // outer blades spread sideways while the centre blade follows the stem.
      const pitch = el * .83, reach = L * Math.cos(f);
      const x = cx * L + dx * reach * (Math.cos(pitch) - 1);
      const z = cz * L + dz * reach * (Math.cos(pitch) - 1);
      const y = reach * Math.sin(pitch), fall = droop * L * (.3 + .35 * Math.abs(f));
      const kin = [hub[0] + x * .5, hub[1] + y * .58 + L * .13 - fall * .16, hub[2] + z * .5];
      const tip = [hub[0] + x, hub[1] + y - fall * .81, hub[2] + z];
      const cc = j & 1 ? col : tint(col, 1.1, 1.08, 0.95);
      if (LO || (j > 0 && j < M - 1)) {
        // Only the outer edges of the fan need full-width bases.
        m.tri(LO ? hub : [...hub, .85], [kin[0] - tx * kw, kin[1], kin[2] - tz * kw], [kin[0] + tx * kw, kin[1], kin[2] + tz * kw], cc, kv, [.35 * cx, 1, .35 * cz], .9);
      } else {
        m.tri([hub[0] + tx * sd, hub[1], hub[2] + tz * sd, 0.85], [hub[0] - tx * sd, hub[1], hub[2] - tz * sd, 0.85], [kin[0] + tx * kw, kin[1], kin[2] + tz * kw, 1], cc, kv, [0.35 * cx, 1, 0.35 * cz], 0.9);
        m.tri([hub[0] - tx * sd, hub[1], hub[2] - tz * sd, 0.85], [kin[0] - tx * kw, kin[1], kin[2] - tz * kw, 1], [kin[0] + tx * kw, kin[1], kin[2] + tz * kw, 1], cc, kv, [0.35 * cx, 1, 0.35 * cz], 0.9);
      }
      m.tri([kin[0] + tx * kw, kin[1], kin[2] + tz * kw, 1], [kin[0] - tx * kw, kin[1], kin[2] - tz * kw, 1], [tip[0], tip[1], tip[2], 1], cc, kv * 1.05, [0.35 * cx, 1, 0.35 * cz], 0.9);
    }
  }
  return m.geo();
}
// Phoenix canariensis (palm_date_*): the palm of the Foro Italico, Piazza Due Palme and the old avenues (Commons photos "Foro italico 4" and "Palermo-Piazza-Due-Palme"): a thick trunk in a pineapple
// pattern of diamond leaf scars with a swelling under the crown, and a big dense dome of long feather fronds. Each frond is a curved rachis (a thin ribbon) with pairs of narrow leaflets in a V, the young fronds
// standing up round the heart, the old ones arching over and the lowest hanging; the dead ones at the bottom are brown. n: how many fronds in the tiers (19 and 20 of the old model became about 38 and 40).
function datePalm(H, n, seed) {
  const m = new Mini(), r = rnd(seed * 2.9), trunk = C('#a08a62'), trunk2 = C('#938063'), dead = C('#8b7a4a');
  const lx = (r() - 0.5) * 0.08 * H, lz = (r() - 0.5) * 0.08 * H, rings = Math.max(8, Math.round(H / 0.42)), pts = [], rad = [];
  for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push([lx * t * t, H * t, lz * t * t]); rad.push(0.52 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 6)) * (1 - t) + 0.12 * t * t * t - 0.05 * t + (i & 1 ? 0.035 : 0)); }   // flared at the foot, scar rings (alternate rings a little fatter), a swelling under the crown
  m.tube(pts, rad, 7, trunk, { palm: 'date', col2: trunk2, mot: 0.3, seed, band: 0.04, dark: 0.8, jit: 0.09, rot: 0.2 });
  const top = [pts[rings][0], H + 0.15, pts[rings][2]];
  m.tube([[top[0], H - 0.2, top[2]], [top[0], H + 0.45, top[2]]], [0.6, 0.38], 7, C('#6c5a3a'), { seed, cap: true, dark: 0.9 });
  const greens = ['#3f6c2a', '#4a7830', '#55843a', '#3a6527', '#628f3e'].map(C), Lbase = Math.max(3.6, Math.min(5.0, 0.6 * H + 0.5));
  const tiers = [{ k: 0.24, p: 1.3, bend: 0.65, L: 0.85, lf: 0.85 }, { k: 0.34, p: 0.95, bend: 0.95, L: 1.0, lf: 1.0 }, { k: 0.42, p: 0.5, bend: 1.15, L: 1.05, lf: 1.0 }];
  const total = Math.round(n * 1.95 * (LO === 2 ? 0.5 : LO ? 0.72 : 0.85));   // n of the old model counted only the big fronds
  tiers.forEach((T, ti) => {
    const cnt = Math.round(total * T.k);
    for (let i = 0; i < cnt; i++) {
      // Select a subset of the same fronds when viewed from farther away.
      const order = i + ti * 100;
      const r = rnd(seed * 9.7 + order * 37);
      const a = i * 2.39996 + seed + ti * 1.37, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, Lr = Lbase * T.L * (.77 + .39 * r()), p0 = T.p + (r() - 0.5) * 0.3, bend = T.bend * (.87 + .47 * r());
      const dry = ti === 2 && i % 6 === 0;   // an old brown frond hanging at the bottom
      const NS = 9, rach = [top.slice()]; let q = top.slice();
      for (let st = 1; st <= NS; st++) { const t = st / NS, pitch = p0 - bend * Math.pow(t, 1.15), cp = Math.cos(pitch), sp = Math.sin(pitch); q = [q[0] + dx * cp * Lr / NS, q[1] + sp * Lr / NS, q[2] + dz * cp * Lr / NS]; rach.push(q); }
      const col = dry ? dead : greens[(i + ti) % greens.length], col2 = tint(col, 1.12, 1.1, 0.92);
      // The four-pixel midrib is already painted on cell 4. Fold the
      // halves along it and trim their clear margins together with UVs.
      // The first medium bend is later, so needs the full tip width.
      const W = 1.7 * T.lf * (dry ? 0.7 : 1), K = dry ? 0.85 : 1, nrm = [0.3 * dx, 1, 0.3 * dz];
      const width = st => LO === 2 ? .80 : st === 0 ? .30 : st === 3 ? .64 : .80;
      const edge = (st, sg) => {
        const A = rach[st], t = st / NS, f = width(st);
        return [A[0] + sg * px * W * .95 * f, A[1] - (.3 * W + .1 * t) * f, A[2] + sg * pz * W * .95 * f];
      };
      const STEPS = LO === 2 ? [0, 9] : LO ? [0, 4, 9] : [0, 3, 6, 9];
      for (let si = 0; si < STEPS.length - 1; si++) {
        const st = STEPS[si], sn = STEPS[si + 1];
        const v0 = .003 + (st / NS) * 0.494, v1 = .003 + (sn / NS) * 0.494, A = rach[st], B = rach[sn], k0 = (0.8 + 0.5 * st / NS) * K, k1 = (0.8 + 0.5 * sn / NS) * K;
        for (const sg of [-1, 1]) {
          const Ea = edge(st, sg), Eb = edge(sn, sg), ua = .125 + sg * .122 * width(st), ub = .125 + sg * .122 * width(sn), cc = sg < 0 ? col : col2;
          m.vert(A, cc, k0, nrm, [.125, v0]); m.vert(Ea, cc, k0, nrm, [ua, v0]); m.vert(Eb, cc, k1, nrm, [ub, v1]);
          m.vert(A, cc, k0, nrm, [.125, v0]); m.vert(Eb, cc, k1, nrm, [ub, v1]); m.vert(B, cc, k1, nrm, [.125, v1]);
        }
      }
    }
  });
  return m.geo();
}

const cache = {};
const BUILD = {
  // Platanus x acerifolia: a tall pale mottled trunk that forks high into big limbs, and a broad round crown of bright yellowish-green lumps with the sky between them
  plane(v = 0) {   // v: the second individual (another trunk, another number of limbs, another crown), so a row of planes is not one tree repeated
    const m = new Mini(), bark = C('#cdc4ad'), bark2 = C('#aea489');
    const trunk = v ? [[0, 0, 0], [-0.35, 2.4, 0.2], [-0.2, 4.7, 0.45]] : [[0, 0, 0], [0.18, 2.6, 0.0], [0.05, 5.2, 0.1]];
    m.tube(trunk, [0.44, 0.34, 0.28], 6, bark, { plane: true, flute: .055, col2: bark2, mot: 0.16, seed: 8 + v, dark: 0.8, jit: 0.15 });
    const tips = boughs(m, trunk[2], [0, 1, 0], v ? 3.4 : 3.0, 0.24, { levels: 3, fan: 1, kids: lv => lv === 0 ? (v ? 3 : 4) : 2, fork0: v ? 0.7 : 0.62, fork: 0.55, shrink: 0.72, up: 0.3, wob: 0.35, col: bark, col2: bark2, mot: 0.3, nseg: [2, 2, 1], segs: [5, 4, 3] }, 23 + 40 * v);
    const L = tips.filter((_, i) => i % 2 === 0 || i === 1 || i === 5).map((t, i) => ({ c: [t.p[0] + t.d[0] * 0.5, t.p[1] + 1.0 + t.d[1] * 0.3, t.p[2] + t.d[2] * 0.5], r: [3.55 - .35*(i%3), 2.25 + .42*(i&1), 3.25 + .44*(i&1)], n: 2, d: i < 2 ? 1 : 0 }));
    L.push({ c: [0.1, v ? 10.4 : 10.0, 0], r: [3.4, 2.4, 3.4], n: 2, d: 1 });
    crown(m, L, { leaf: 0, wide: v, innerCutoff:v ? .74 : 0, cards: 0.95, core: 0, sat: 2, seed: 14 + 17 * v, cols: ['#7a9448', '#86a050', '#6d8a40', '#93a85a'].map(C), cen: [0.1, 8.6, 0], R: [6.3, 3.9, 6.3], size: 0.95, kLow: 0.55, gain: 1.1, inside: 0.62, bias: 0.55 });
    return m.geo();
  },
  // Pinus pinea: a tall straight trunk, orange-brown in plates, that rises bare to 9 m and spreads into a few stout limbs, and a wide, flat-topped umbrella of dark green clouds with the sky between
  stone(v = 0) {
    const m = new Mini(), bark = C('#715847'), r = rnd(6 + v);
    const trunk = v ? [[0, 0, 0], [-0.3, 3.0, 0.2], [-0.7, 6.0, 0.4], [-0.5, 8.3, 0.3]] : [[0, 0, 0], [0.2, 3.0, 0.05], [0.4, 6.0, -0.05], [0.3, 9.0, 0.05]];
    m.tube(trunk, [0.5, 0.38, 0.31, 0.27], 6, bark, { pine: true, dark: 0.62 });
    const top = trunk[3], pads = v ? [[-0.6, 10.0, 0.3, 4.3, 2.3, 4.0], [-4.3, 9.1, 1.0, 3.1, 1.8, 3.0], [3.5, 9.5, -1.6, 3.3, 1.9, 3.2]] : [[0.3, 10.8, 0.2, 4.7, 2.4, 4.4], [4.2, 10.0, 1.6, 3.3, 1.9, 3.2], [-3.9, 10.2, -1.6, 3.5, 2.0, 3.3], [0.4, 9.9, -4.3, 3.0, 1.8, 2.9]];
    // The umbrella spreads in shelves. Keep the same horizontal plan
    // and lift each limb, its wood and all its sprays together.
    const rises = v ? [-.34, -.34, -.34] : [.35, -.1, .4, -.28];
    pads.forEach((pad,i) => { pad[1] += rises[i]; });
    if (LO === 2) m.fork = { origin: top, radius:.27, bark };
    const L = pads.map(([x, y, z, rx, ry, rz], i) => { m.tube([top, [x * 0.7, y - 1.2, z * 0.7]], [0.27, 0.12], 4, bark, { pine: true, dark: 0.8 }); return { c: [x, y, z], r: [rx, ry * (LO ? 0.62 : 1), rz], n: 2, d: i < 1 ? 1 : 0, flat: 0.5 }; });   // (the far versions keep the pads flat: thin discs on a tall bare trunk, not domes)
    // The dense near sprays already shade the umbrella. Omit their
    // buried centres and solid backing. The sparser middle level still
    // needs the primary pads to keep the gaps between branches natural.
    crown(m, L, { ...(LO ? { card: LO === 2 ? 1.0 : 1.2, clump: LO === 2 ? 1.0 : 1.25, cover: 3.2 } : { k0: 1.35, d0: 1, minN: 3 }), leaf: 2, core: LO ? .45 : 0, coreMin: 1.8, innerCutoff: LO ? 0 : .38, cardGain: 1.6, sat: 2, seed: 12 + v, cols: ['#3a6234', '#44703c', '#355a30', '#527a40'].map(C), cen: [0.2, v ? 9.86 : 10.2, 0], R: [6.4, 3.0, 6.4], size: 1.1, kLow: 0.6, gain: 1.0, inside: 0.7, bias: 0.6, jit: 0.42 });
    return m.geo();
  },
  // Ficus macrophylla / magnolioides (the big dark trees of the squares and the avenues): a huge fluted trunk on flaring buttress roots that splits at once into heavy limbs, a very wide, dense, dark dome, aerial roots hanging
  ficus() {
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
    const middle = LO && LO !== 2;
    const tips = boughs(m, [0, 2.5, 0], [0, 1, 0], 4.4, 0.8, { levels: 3, fan: 1, taperTips: middle, kids: lv => lv === 0 ? 5 : lv === 1 ? 2 : 2, fork0: 1.2, fork: 0.8, shrink: 0.8, up: 0.12, wob: 0.55, col: bark, col2: bark2, mot: 0.3, nseg: [3, 2, 2], segs: [6, 4, 3] }, 41);
    const nl = LO === 2 ? 6 : LO ? 12 : tips.length, kl = LO === 2 ? 1.7 : LO ? 1.35 : 1;   // the far versions: fewer, wider lobes
    const L = tips.filter((_, i) => Math.floor(i * nl / tips.length) !== Math.floor((i - 1) * nl / tips.length) || i === 0).slice(0, nl).map((t, i) => ({ c: [t.p[0] + t.d[0] * 1.2, t.p[1] + 1.1, t.p[2] + t.d[2] * 1.2], r: [(2.25 + 0.4 * (i % 3)) * kl, 1.5 * (kl > 1 ? 1.2 : 1), (2.25 + 0.4 * ((i + 1) % 3)) * kl], n: 2, d: i < 3 ? 1 : 0 }));
    // Keep a low central mass under the high leader at long range.
    if (LO === 2) for (const l of L) l.c[1] = Math.min(l.c[1], 10.25);
    L.push({ c: [0, 8.25, 0], r: [3.05, 2.18, 3.05], n: 2, d: 1 });
    // aerial roots: a curtain of thin columns from the limbs to the ground, and a few thick ones against the trunks
    for (let i = 0; i < (LO ? 6 : 10); i++) {
      const t = tips[i % tips.length], k = 0.25 + 0.7 * ((i * 0.37) % 1), x = t.p[0] * k, z = t.p[2] * k, y0 = (t.p[1] - 2.6) * k + 2.7, sway = 0.15 * Math.sin(i * 1.7);
      m.tube([[x, y0, z], [x * 1.01 + sway, y0 * 0.55, z * 1.01], [x * 1.02, 0.12, z * 1.02 - sway]], [0.07 + 0.03 * (i % 3), 0.06, 0.05], 3, bark2, { seed: 5 + i, dark: 0.85 });
    }
    // Keep the exposed hanging roots and buttresses at medium range,
    // but omit the seven cylinders tucked into the fused trunk.
    if (!LO) for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, rr = 1.9 + 0.5 * (i % 2); m.tube([[Math.cos(a) * 1.4, 3.0, Math.sin(a) * 1.4], [Math.cos(a) * rr, 1.5, Math.sin(a) * rr], [Math.cos(a) * rr * 1.05, 0.0, Math.sin(a) * rr * 1.05]], [0.16, 0.14, 0.17], 5, bark2, { seed: 15 + i, dark: 0.8, flute: 0.2 }); }
    // The ten spreading branches overlap above the trunk. Replace
    // seventeen interior solids there with one dark backing for the
    // medium crown. Keep a rim of ordinary sprays over its outer edges.
    const sharedCore = middle ? {
      centre: [0,9,0], radius: 5.25, height: 1.8,
      inside: p => Math.abs(p[1]-9) < 1.35 && p[0]**2+p[2]**2 < 16
    } : null;
    crown(m, L, { leaf: 3, innerCutoff:LO ? .61 : .48, sharedCore, core: middle ? 0 : .45, cardGain: 1.45, sat: 1, seed: 21, cols: ['#3a5e2a', '#4a7232', '#2f5025', '#5f8a3a', '#7a9a44'].map(C), cen: [0, 7.4, 0], R: [9.0, 3.6, 9.0], size: 1.15, gain: 1.0, kLow: 0.55, inside: 0.55, bias: 0.5 });
    return m.geo();
  },
  // Quercus ilex and the other dark broadleaves of the Favorita (holm oak, carob, eucalyptus): a short thick forked trunk and a big, dense, very dark lobed dome that meets the next one along an avenue (the tunnel of Viale Diana)
  holm(v = 0) {   // v: the second individual: a leaning trunk that forks lower into three heavy limbs
    const m = new Mini(), bark = C('#4a4036'), bark2 = C('#352d26');
    const trunk = v ? [[0, 0, 0], [-0.4, 1.6, 0.2], [-0.6, 3.1, 0.3]] : [[0, 0, 0], [0.08, 1.8, 0], [0.1, 3.6, 0]];
    m.tube(trunk, [0.55, 0.42, 0.34], 6, bark, { col2: bark2, mot: 0.4, seed: 5 + v, dark: 0.7 });
    const tips = boughs(m, trunk[2], [0, 1, 0], v ? 2.4 : 2.7, 0.3, { levels: 2, fan: 1, kids: v ? 3 : 4, fork0: v ? 1.1 : 0.95, fork: 0.85, shrink: 0.78, up: 0.25, wob: 0.3, col: bark, col2: bark2, mot: 0.3, nseg: 2, segs: [5, 4] }, 61 + 20 * v);
    const L = tips.slice(0, 4).map((t, i) => ({ c: [t.p[0] + t.d[0] * 0.8, t.p[1] + 1.4, t.p[2] + t.d[2] * 0.8], r: [2.85 + .2*(i%2), 1.8 + .35*(i%3), 2.85], n: 2, d: i < 2 ? 1 : 0 }));
    L.push({ c: [v ? -0.4 : 0.1, v ? 7.0 : 7.6, 0], r: [3.1, 2.4, 3.1], n: 2, d: 1 });
    crown(m, L, { leaf: 1, leafy:v, core:v ? .55 : .45, innerCutoff:v ? .60 : .51, cardGain: 1.85, sat: 2, seed: 51 + v, cols: ['#24391f', '#2b4526', '#2e4a2f', '#213519', '#30492c'].map(C), cen: [0.1, 6.6, 0], R: [5.0, 3.4, 5.0], size: 1.1, gain: 0.95, kLow: 0.6, inside: 0.62, bias: 0.55 });
    return m.geo();
  },
  holm_b() { return this.holm(1); },
  // a generic broadleaf (carob, olive, jacaranda): a slim forked trunk and a rounder, smaller crown (the species tint of src/props/species.js turns it into each)
  tree() {
    const m = new Mini(), bark = C('#6e5a44'), bark2 = C('#52422f');
    m.tube([[0, 0, 0], [0.1, 1.5, 0], [0.1, 2.8, 0]], [0.26, 0.2, 0.17], 5, bark, { keep:1, col2: bark2, mot: 0.35, seed: 7 });
    const tips = boughs(m, [0.1, 2.7, 0], [0, 1, 0], 1.9, 0.14, { levels: 2, fan: 1, kids: 3, fork0: 0.8, fork: 0.75, shrink: 0.7, up: 0.25, wob: 0.3, col: bark, nseg: 2, segs: [4, 4] }, 71);
    const L = tips.slice(0, 3).map((t, i) => ({ c: [t.p[0] + t.d[0] * 0.6, t.p[1] + 0.9, t.p[2] + t.d[2] * 0.6], r: [1.9, 1.6, 1.9], n: 5, d: i === 0 ? 1 : 0 }));
    L.push({ c: [0.1, 5.4, 0], r: [1.9, 1.5, 1.9], n: 5, d: 0 });
    crown(m, L, { leaf: 1, innerCutoff:.64, card: 1.15, clump: 0.95, cards: 1.5, core: 0.5, coreMin: 1.2, sat: 3, seed: 31, cols: ['#587e3a', '#648a40', '#527a38'].map(C), cen: [0, 4.8, 0], R: [3.2, 2.5, 3.2], size: 1.0, kLow: 0.55, inside: 0.62, bias: 0.5 });
    return m.geo();
  },
  // Nerium oleander: an upright vase-shaped clump of dark grey-green narrow leaves with pink flower clusters (the shrub of the medians and the verges): a low base and two uneven stems, a few leaf sprays on the outline, flowers on the shell
  oleander() {
    const m = new Mini();
    const L = [{ c: [0, 0.6, 0], r: [1.0, 1.1, 1.0], d: 0, n: 3, flat: 0.55 }, { c: [-.28, 1.34, .1], r: [.71, 1.03, .68], n: 2 }, { c: [.46, 1.18, -.17], r: [.49, .74, .56], d: 0, n: 3, flat: 0.6 }];
    // Overlapping tilted sprays keep the two flowering stems connected.
    crown(m, L, { leaf: 1, leafy:true, spray: OLEANDER, card: LO === 2 ? .44 : .65, clump: LO === 2 ? .35 : .5, cards: 1.35, core: LO === 2 ? .69 : .55, coreMin: 0.5, open: 0.3, seed: 77, cols: ['#4c6e3c', '#58793f', '#42643a', '#5f8244'].map(C), cen: [0.05, 1.4, 0.03], R: [1.1, 1.6, 1.1], size: 0.6, kLow: 0.6, inside: 0.7, bias: 0.5, jit: 0.4, gain: 1.15 });
    return m.geo();
  },
  // macchia: a clump of wild scrub (lentisk, bramble, young carob) for the plots of the outskirts (src/props/props.js): four low lobes of small-leaf cards round dark cores, near-white so the tint of the place colours it
  macchia() {
    const m = new Mini(), L = [[0, 0.55, 0, 1.0, 0.7, 0.9], [.86, .38, .14, .67, .42, .6], [-0.6, 0.38, -0.45, 0.65, 0.48, 0.6], [-.34, .88, .28, .48, .6, .46]].map(([x, y, z, rx, ry, rz]) => ({ c: [x, y, z], r: [rx, ry, rz], n: 1 }));
    crown(m, L, { leaf: 1, leafy:true, card: 0.7, clump: 0.55, cards: 0.8, core: 0.7, coreMin: LO ? 0.8 : 0.4, open: 0.35, flat: 0.5, under: 0.7, seed: 91, cols: ['#d8ddd0', '#c4cbbb', '#e6e8de', '#b8c0ad'].map(C), cen: [0, 0.6, 0], R: [1.4, 0.9, 1.3], size: 0.6, kLow: 0.62, gain: 0.85 });
    return m.geo();
  },
  // Jacaranda mimosifolia (Via Ruggero Settimo, the squares of the old avenues in June): a spreading, slightly flat crown of light feathery green that is half lilac with blossom
  jacaranda() {
    const m = new Mini(), bark = C('#6b5d50'), bark2 = C('#4f443a');
    m.tube([[0, 0, 0], [-0.15, 1.8, 0.1], [-0.05, 3.4, 0.25]], [0.32, 0.25, 0.2], 5, bark, { col2: bark2, mot: 0.35, seed: 13 });
    const tips = boughs(m, [-0.05, 3.3, 0.25], [0, 1, 0], 2.4, 0.17, { levels: 2, fan: 1, kids: 3, fork0: 0.85, fork: 0.7, shrink: 0.7, up: 0.2, wob: 0.35, col: bark, nseg: 2, segs: [4, 4] }, 83);
    const L = tips.slice(0, 3).map((t, i) => ({ c: [t.p[0] + t.d[0] * 0.8, t.p[1] + 0.9, t.p[2] + t.d[2] * 0.8], r: [2.7, 1.35 + .25*i, 2.6], n: 3, d: i < 2 ? 1 : 0, flat: 0.5 }));
    L.push({ c: [0, 6.45, 0], r: [2.6, 1.6, 2.6], n: 3, d: 1, flat: 0.5 });
    crown(m, L, { ...(LO ? {} : { k0: 1.45, d0: 1, minN: 3 }), leaf: 1, leafy:true, cluster:.52, core:.6, innerCutoff:.54, sat: 2, seed: 33, cols: ['#b9a6dc', '#a891d2', '#c4b4e4', '#9d88cc', '#8fb066', '#a2c27a'].map(C), cen: [0, 6.2, 0], R: [4.2, 2.5, 4.2], size: 0.9, kLow: 0.68, gain: 1.15, inside: 0.62, bias: 0.5 });
    return m.geo();
  },
  // bitter orange / citrus street tree: short trunk, small dense round crown with a few fruit
  orange() {
    const m = new Mini();
    const bark = C('#5b4a3a'), top = 2.55;   // meet the crown at all levels
    if (LO === 2) {
      // The thin-trunk cull in tube() used to leave this crown floating.
      // Spend the four former fruit triangles on two crossing silhouettes.
      for (const [x, z] of [[.16, 0], [0, .16]]) {
        const a = [-x, 0, -z], b = [x, 0, z], c = [x*.63, top, z*.63], d = [-x*.63, top, -z*.63];
        m.tri(a, b, c, bark).tri(a, c, d, bark);
      }
    } else {
      const fork = [.08, 1.45, .02];
      m.tube([[0,0,0], fork], [.17,.12], 5, bark, { seed:9, keep:1 });
      taper(m, fork, [.87,2.63,.43], .12, bark);
      taper(m, fork, [-.61,2.87,-.42], .11, bark);
    }
    crown(m, [{ c: [0, 3.0, 0], r: [1.7, 1.4, 1.7], d: 1, n: 5 }, { c: [1.03, 2.68, .49], r: [1.1, 0.9, 1.1], d: 0, n: 3 }, { c: [-.94, 2.94, -.51], r: [1.1, 0.9, 1.1], d: 0, n: 3 }, { c: [-.28, 3.83, -.24], r: [1.2, 0.9, 1.2], d: 0, n: 3 }], { leaf: 1, leafy:true, spray: CITRUS, card: 0.95, clump: 0.8, cards: 1.55, core: 0.63, coreMin: 0.8, open: 0.3, sat: 3, seed: 41, cols: ['#46703a', '#527c40', '#3f6a34'].map(C), cen: [0, 3.0, 0], R: [1.9, 1.5, 1.9], size: 0.8, kLow: 0.55, inside: 0.6, bias: 0.6 });
    return m.geo();
  },
  // Pinus halepensis: a slender, often leaning grey-red trunk and a thin, irregular crown in light olive-green with the sky showing between the tufts of needles
  aleppo(lo) {   // lo: the cheaper one the woods of the tiles are planted with (src/city/world.js); the full one stands along roads and as single props
    const m = new Mini(), bark = C('#805f4d');
    const tips = [], trunk = lo ? [[0, 0, 0], [0.55, 3.0, 0.1], [0.95, 6.0, 0.3]] : [[0, 0, 0], [0.35, 2.2, 0.05], [0.6, 4.2, 0.2], [0.95, 6.0, 0.3]];
    m.tube(trunk, lo ? [0.32, 0.22, 0.12] : [0.34, 0.26, 0.2, 0.12], lo ? 4 : 5, bark, { pine: true, dark: 0.68 });
    if (lo) tips.push(trunk[2], [-1.3, 5.2, -0.4]);
    else {
      for (const [p, d, L] of [[trunk[2], [0.75, 0.55, 0.2], 2.6], [trunk[1], [-0.8, 0.55, -0.3], 2.8], [trunk[3], [0.2, 0.9, -0.5], 1.6]]) { const e = add(p, mul(norm(d), L)); if (LO === 2) taper(m, p, e, .13, bark); else m.tube([p, e], [0.13, 0.06], 4, bark, { pine: true }); tips.push(e); }
      tips.push(trunk[3]);
    }
    // Keep identical needle cards through the last transition. Only
    // simplify the trunk and limbs, avoiding the old four solid cores.
    const L = tips.map((p, i) => ({ c: [p[0], p[1] + 0.45, p[2]], r: [(lo ? 2.1 : 1.9) - 0.25 * (i & 1), 0.8, lo ? 2.0 : 1.8], n: lo ? 2 : 3, flat: 0.45 }));
    crown(m, L, { ...(LO ? {} : { k0: 1.1, d0: 0.75, minN: 3 }), leaf: lo ? undefined : 2, core: 0, sat: lo ? 0 : 1, seed: 9, cols: ['#718f42', '#678640', '#779545', '#7e9b4a'].map(C), cen: [0.4, 6.0, 0.1], R: [3.2, 2.2, 3.2], size: lo ? 1.3 : 1.0, gain: 1.0, kLow: 0.65, bias: 0.4, cup: 0.45, jit: 0.45 }, LO === 2 ? 1 : LO);
    return m.geo();
  },
  plane_b() { return this.plane(1); },
  // the same plane in winter, and as the street planes of Via Ernesto Basile and Viale Michelangelo are in the photos: no leaves, big pale limbs that fork and fork again, a broom of twigs on every end
  plane_bare(v = 0) {
    const m = new Mini(), bark = C('#9a9582'), bark2 = C('#6f6a58'), twig = C('#5f5849');
    const trunk = v ? [[0, 0, 0], [-0.2, 1.5, 0.2], [-0.05, 2.9, 0.25]] : [[0, 0, 0], [0.1, 1.6, 0.0], [0.0, 3.2, 0.1]];
    m.tube(trunk, [0.52, 0.4, 0.34], 7, bark, { plane: true, flute: .055, col2: bark2, mot: 0.16, seed: 8, dark: 0.7, jit: 0.2 });
    boughs(m, trunk[2], [0, 1, 0], 2.9, 0.36, { levels: 3, fan: 1, kids: lv => lv === 0 ? (v ? 5 : 4) : (v ? 2 : 3), fork0: v ? 0.7 : 0.62, fork: 0.85, shrink: 0.75, up: 0.3, wob: 0.4, col: bark, col2: twig, mot: 0.25, nseg: 2, segs: [5, 5, 4], twig: 1.5, twigN: 7 }, 23 + 40 * v);
    return m.geo();
  },
  plane_bare_b() { return this.plane_bare(1); },
  aleppo_lo() { return this.aleppo(1); },
  // Cupressus sempervirens, the columnar cypress of the villas and theatres (the Teatro di Verdura, src/landmarks/lmc-verdura.js): a short trunk and one dense dark column, 17 m tall,
  // 5.2 m across (v: the broader one, 6.6 m). Solid, no leaf cards: six sides near, five and four far
  cypress(v = 0) {
    const m = new Mini(), H = 17, R = v ? 3.3 : 2.6, seg = LO === 2 ? 4 : LO ? 5 : 6, r = rnd(61 + v), cols = ['#28482b', '#254329', '#2c4e2f'].map(C);
    m.tube([[0, 0, 0], [0, 2.0, 0]], [0.34, 0.26], 5, C('#5b4a3a'), { seed: 5, keep: 1 });
    const prof = [[0.4 * R, 1.3], [0.9 * R, 0.14 * H], [R, 0.38 * H], [0.95 * R, 0.62 * H], [0.74 * R, 0.82 * H], [0.4 * R, 0.95 * H], [0.03, H]];
    // Stagger the tufts round the spire, with a narrow wind-bent tip.
    const rings = prof.map(([radius,y],i) => Array.from({length:seg}, (_,k) => {
      const a = TAU*k/seg + .21*Math.sin(i*2.6);
      const r = radius*(.89+.11*Math.sin(a*3+i*2+v));
      const bend = (y/H)**2;
      return [Math.cos(a)*r + (v ? -.64 : .44)*bend,
        y + .18*r*Math.sin(2*a+i), Math.sin(a)*r + .27*bend];
    }));
    for (let i = 0; i < prof.length - 1; i++) {
      const A = rings[i], B = rings[i+1];
      for (let k = 0; k < seg; k++) {
        const j = (k + 1) % seg, mid = [(A[k][0] + A[j][0]) / 2, 0, (A[k][2] + A[j][2]) / 2], out = norm([mid[0], 0.25 * Math.hypot(mid[0], mid[2]), mid[2]]), col = cols[(r() * cols.length) | 0], kk = 0.96 + r() * 0.08;
        m.tri(A[k], B[k], B[j], col, kk, out, 0.9).tri(A[k], B[j], A[j], col, kk, out, 0.9);
      }
    }
    return m.geo();
  },
  cypress_b() { return this.cypress(1); },
  // the cheap shapes the woods of the tiles are planted with (src/city/world.js): a trunk and three solid lobes, 90 to 120 triangles
  stone_lo() {
    const m = new Mini(), bark = C('#665040'), bark2 = C('#4b392e');
    m.tube([[0, 0, 0], [0.4, 5.0, 0], [0.3, 8.3, 0.05]], [0.46, 0.32, 0.26], 4, bark, { col2: bark2, mot: 0.4, seed: 4, dark: 0.6, jit: 0.3 });
    crown(m, [[0.2, 9.6, 0.2, 4.4, 1.9, 4.2], [3.9, 9.1, 1.7, 3.2, 1.5, 3.1], [-3.7, 9.3, -1.7, 3.4, 1.5, 3.2]].map(([x, y, z, rx, ry, rz]) => ({ c: [x, y, z], r: [rx, ry, rz], n: 2, flat: 0.5 })), { seed: 12, cols: ['#2b4a2b', '#33563a', '#2e5033', '#37593b'].map(C), cen: [0.2, 9.4, 0], R: [5.8, 2.6, 5.8], size: 1.5, gain: 0.95, kLow: 0.62, bias: 0.6, jit: 0.42 });
    return m.geo();
  },
  holm_lo() {
    const m = new Mini(), bark = C('#4a4036'), bark2 = C('#352d26');
    m.tube([[0, 0, 0], [0.1, 3.6, 0]], [0.5, 0.32], 4, bark, { col2: bark2, mot: 0.4, seed: 5, dark: 0.7 });
    crown(m, [[2.0, 6.0, 0.6, 2.8, 2.2, 2.7], [-1.8, 6.3, -0.9, 2.7, 2.2, 2.6], [0.2, 7.6, 0, 2.8, 2.1, 2.7]].map(([x, y, z, rx, ry, rz]) => ({ c: [x, y, z], r: [rx, ry, rz], n: 2 })), { seed: 51, cols: ['#24391f', '#2b4526', '#2e4a2f', '#213519', '#30492c'].map(C), cen: [0.1, 6.8, 0], R: [5, 3.3, 5], size: 1.4, gain: 0.95, kLow: 0.6, bias: 0.55 });
    return m.geo();
  },
  stone_b() { return this.stone(1); },
  palm_fan_a() { return fanPalm(9, 20, 1); },
  palm_fan_b() { return fanPalm(13, 21, 2); },
  palm_fan_c() { return fanPalm(6.5, 17, 3); },
  palm_date_a() { return datePalm(5, 19, 1); },
  palm_date_b() { return datePalm(7.5, 20, 2); },
};

// treeGeo(name): the model; treeGeo(name, true): its far version for the props' level of detail (src/props/props.js), the same trunk and crown shape in about a third of the triangles
// treeGeo(name, 2): the very far version (cells beyond LOD_D2 in src/props/props.js), fewer and bigger cards again, for trees a few dozen pixels tall
export const treeGeo = (name, lo = false) => { const k = lo ? name + '~lo' + (lo === 2 ? '2' : '') : name; if (cache[k]) return cache[k]; LO = lo; try { return cache[k] = BUILD[name](); } finally { LO = false; } };
