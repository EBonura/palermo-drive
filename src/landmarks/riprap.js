// Rock armour (scogliera artificiale): the bank of quarry boulders and concrete cubes that keeps the sea off a built shore, laid along a shoreline.
// Seen from the Foro Italico (Commons "Vista del mare dal Foro Italico.jpg", "Monte Pellegrino dal Foro Italico.jpg", "Palermo boardwalk, Sicily, Italy (9458322490).jpg"): next to the walk a slope of
// broken pale grey blocks 0.5 to 1.5 m across, towards the water a row of concrete cubes of about 2.4 m, tilted and shouldering one another, and loose cubes and blocks awash in front of them.
// Every stone is a closed lump sunk in the ground, so nothing has to fit the terrain under it. One mesh a streamed tile, flat shaded, packed as the Corallo shore is.
import * as THREE from 'three';
import { sliceOver } from '../core/slice.js';
import { packShore } from './lmc-corallo.js';

const TAU = Math.PI * 2, TM = 4.5;   // TM: metres to a repeat of the rock texture (bcScoglio)
const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function lumps() {
  let P = new Float32Array(9 << 13), N = new Float32Array(9 << 13), U = new Float32Array(6 << 13), n = 0;
  const grow = a => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
  // a triangle wound to face away from (ox, oy, oz)
  function tri(ox, oy, oz, a, b, c) {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nx * (a[0] - ox) + ny * (a[1] - oy) + nz * (a[2] - oz) < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (n * 9 === P.length) { P = grow(P); N = grow(N); U = grow(U); }
    const h = Math.hypot(nx, nz) || 1, sx = nz / h, sz = -nx / h; let o = n * 9, q = n * 6;
    for (const v of [a, b, c]) {
      P[o] = v[0]; P[o + 1] = v[1]; P[o + 2] = v[2]; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz; o += 3;
      if (Math.abs(ny) > 0.55) { U[q] = v[0] / TM; U[q + 1] = v[2] / TM; } else { U[q] = (v[0] * sx + v[2] * sz) / TM; U[q + 1] = v[1] / TM; }
      q += 2;
    }
    n++;
  }
  return {
    // a quarry block: 4 to 6 uneven sides under a smaller, tilted, broken top (13 triangles or so)
    stone(x, y, z, r, h, sd) {
      const k = 4 + Math.floor(hash(sd, 1) * 2.7), a0 = hash(sd, 2) * TAU, el = 0.75 + hash(sd, 3) * 0.55, tx = (hash(sd, 4) - 0.5) * 0.9, tz = (hash(sd, 5) - 0.5) * 0.9, lo = [], up = [], tr = 0.5 + hash(sd, 6) * 0.35;
      for (let m = 0; m < k; m++) {
        const a = a0 + (m + (hash(sd * 7, m) - 0.5) * 0.7) * TAU / k, q = r * (0.8 + 0.4 * hash(sd * 13, m)), cx = Math.cos(a) * el, cz = Math.sin(a) / el, u = q * tr * (0.8 + 0.4 * hash(sd * 3, m));
        lo.push([x + cx * q * 1.08, y - r * 0.45, z + cz * q * 1.08]); up.push([x + cx * u, y + h + (cx * u * tx + cz * u * tz) + (hash(sd * 5, m) - 0.5) * h * 0.3, z + cz * u]);
      }
      const oy = y; for (let m = 0; m < k; m++) { const e = (m + 1) % k; tri(x, oy, z, lo[m], up[m], lo[e]); tri(x, oy, z, lo[e], up[m], up[e]); if (m > 0 && e > 0) tri(x, oy, z, up[0], up[m], up[e]); }
    },
    // the same block from far away: three or four of its corners under the middle of its top. It lies inside the full one, so it can stay in place under it (4 triangles or so)
    far(x, y, z, r, h, sd) {
      const k = 4 + Math.floor(hash(sd, 1) * 2.7), a0 = hash(sd, 2) * TAU, el = 0.75 + hash(sd, 3) * 0.55, lo = [], step = k === 6 ? 2 : 1, top = [x, y + h, z];
      for (let m = 0; m < k; m += step) { const a = a0 + (m + (hash(sd * 7, m) - 0.5) * 0.7) * TAU / k, q = r * (0.8 + 0.4 * hash(sd * 13, m)) * 1.08; lo.push([x + Math.cos(a) * el * q, y - r * 0.45, z + Math.sin(a) / el * q]); }
      for (let m = 0; m < lo.length; m++) tri(x, y, z, lo[m], top, lo[(m + 1) % lo.length]);
    },
    // a cast concrete cube of side a, turned by yaw and leaning by (lx, lz): five faces, the underside is never seen
    cube(x, y, z, a, yaw, lx, lz) {
      const c = Math.cos(yaw), s = Math.sin(yaw), h = a / 2, V = [];
      for (const v of [-h, h]) for (const [u, w] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { const py = v + u * lx + w * lz, pu = u - v * lx, pw = w - v * lz; V.push([x + pu * c - pw * s, y + h + py, z + pu * s + pw * c]); }
      for (const [i, j, k, l] of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) { tri(x, y + h, z, V[i], V[j], V[k]); tri(x, y + h, z, V[i], V[k], V[l]); }
    },
    count: () => n, take: () => [P.subarray(0, n * 9), N.subarray(0, n * 9), U.subarray(0, n * 6)], clear: () => { n = 0; },
  };
}

// The armour of one tile. o: line (shoreLine, sea on its left), from, to (metres along), inner(s) and outer(s) the bank's two edges (metres inland of the line; the outer one may be negative, in the water),
// crest(s) the height its top reaches by the inner edge, cubes(s) metres inland of the row of concrete cubes (null: none there), mine(x, z) whether a spot belongs to this tile, ground(x, z).
// Answers [stones, cubes, near]: packed parts for collectPart. stones is the light version of the boulders, drawn at any distance; near holds the full boulders, one part every CELL metres of shore,
// shown within NEAR metres (src/landmarks/lmc-lod.js). stones and cubes may be null.
// A near part is only a list of its boulders and its box until the camera comes close: src/landmarks/lmc-lod.js runs build() then, and lets the geometry go again further off.
const CELL = 80, NEAR = 100;
function nearPart(list, box, count, lift) {
  const at = Float64Array.from(list);
  function* shape() {
    const L = lumps();
    for (let i = 0; i < at.length; i += 6) { if (sliceOver()) yield; L.stone(at[i], at[i + 1], at[i + 2], at[i + 3], at[i + 4], at[i + 5]); }
    return L.take();
  }
  const empty = new THREE.BufferGeometry();
  empty.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  empty.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(0), 2));
  empty.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(0), 3, true));
  empty.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(0), 3, true));
  empty.setIndex(new THREE.BufferAttribute(new Uint16Array(0), 1));
  empty.boundingBox = box; empty.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return { near: NEAR, count, packedGeometry: empty, shape, *build() { const g = (yield* packShore(...yield* shape(), lift)).packedGeometry; g.boundingBox = box; g.boundingSphere = empty.boundingSphere; return g; } };
}
export function* armour(o) {
  const A = lumps(), B = lumps(), F = lumps(), SEA = -0.2, near = []; let list = [];
  const flush = () => { if (!A.count()) return; near.push(nearPart(list, new THREE.Box3().setFromArray(A.take()[0]), A.count() * 3, o.lift || 0)); list = []; A.clear(); };
  let row = 0, nextCube = -1e9, cell = o.from;
  for (let s = o.from; s < o.to; row++) {
    if (sliceOver()) yield;
    if (s - cell >= CELL) { flush(); cell = s; }
    const din = o.inner(s), dout = o.outer(s), cr = o.crest(s), W = din - dout, dc = o.cubes?.(s);
    let d = din - 0.5, j = 0;
    while (d > dout) {
      const u = (din - d) / W, sd = row * 7919 + j * 104729 + (o.seed || 0), big = 0.62 + 0.5 * u + hash(sd, 11) * 0.55 * (0.6 + u), jx = (hash(sd, 12) - 0.5) * 1.1, jd = (hash(sd, 13) - 0.5) * 0.7;   // small by the walk, bigger out
      const [x, z] = o.line.at(Math.max(0, Math.min(o.line.length - 0.01, s + jx + (j & 1) * 0.9)), d + jd);
      if (o.mine(x, z)) {
        const top = cr - (cr + 0.1) * Math.pow(u, 1.5) + (hash(sd, 14) - 0.5) * 0.5, g = Math.max(o.ground(x, z), SEA - 1.3), y = Math.max(g - 0.1, top - big * 0.75);
        const h = 0.45 * big + hash(sd, 15) * 0.4 * big; A.stone(x, y, z, big, h, sd); list.push(x, y, z, big, h, sd); F.far(x, y, z, big, h, sd);
      }
      d -= big * 1.5; j++;
    }
    if (dc != null && s >= nextCube) {   // the row of cubes, shoulder to shoulder, and loose ones tumbled in front of it
      const sd = row * 6101 + 17; nextCube = s + 2.2;
      { const [x, z] = o.line.at(s, dc + (hash(sd, 1) - 0.5) * 1.1), t = o.line.dir(s), a = 2.1 + hash(sd, 2) * 0.5, wild = hash(sd, 16) < 0.25 ? 1 : 0.35;   // most stand in line, one in four has rolled
        if (o.mine(x, z)) B.cube(x, cr * 0.8 - a * 0.55 + hash(sd, 3) * 0.35, z, a, Math.atan2(t[3], t[2]) + (hash(sd, 4) - 0.5) * 1.2 * wild, (hash(sd, 5) - 0.5) * 0.9 * wild, (hash(sd, 6) - 0.5) * wild); }
      if (hash(sd, 7) < 0.36) { const [x, z] = o.line.at(s, dc - 2.8 - hash(sd, 8) * 3); if (o.mine(x, z)) B.cube(x, SEA - 1.5 + hash(sd, 9) * 0.9, z, 2.3, hash(sd, 10) * TAU, (hash(sd, 11) - 0.5) * 0.9, (hash(sd, 12) - 0.5) * 0.9); }
    }
    s += 1.7;
  }
  flush();
  const out = [];
  for (const L of [F, B]) out.push(L.count() ? yield* packShore(...L.take(), o.lift || 0) : null);
  return [...out, near];
}
