// The Cantieri Navali shipyard and the ro-ro quays of the port of Palermo (outskirts lane ovest, 12 Dec 2026): what makes the northern waterfront recognisable from a distance.
// Built once for the whole map like src/city/skyline.js, so the cranes show from anywhere (the landmark models and the quay props only exist inside the 450 m of full detail).
//   cranes     luffing tower cranes of the shipyard and yellow harbour cranes of the ferry quays, one merged mesh each (about 400 triangles), re-seated when their tile arrives
//   ship       one hull in the flooded dock beside the empty one (a plain white cruise hull, no names, no logos)
//   aprons     the dark asphalt of the ferry quays and the trailer lots (the ground there is bleached sand in the game; Mapillary 292187089155504, 194387225863309 show grey-blue tarmac)
//   basin      the empty dock (bacino) is a water basin with stone walls: dockCarve() lowers the terrain inside it (called by quays.js carve), the walls and copings are drawn here
// Sources looked at (nothing copied): Esri World Imagery z19 over the yard (positions, directions of the booms, the outline of the basin and the hull in the other dock); Wikimedia
// Commons "Cantieri navali palermo3.jpg" (luffing cranes with a tall splayed four-legged trestle, a cab on top, a lattice jib and a backstay, cream and pale yellow paint, over a grey
// corrugated fence) and "Cantieri navali palermo2.jpg" (the big shed behind the gate, no use here). NOT verified: the heights of the cranes (no photo gives a scale; the numbers are
// guesses from the trestle and the jib in the Commons photo, 55 to 75 m to the tip), the exact boom headings (read from the aerial, the booms swing), whether the hull is there
// habitually (the aerial shows a cruise ship in dock; it is one instance, drawn once).
import * as THREE from 'three';
import { groundY } from '../core/core.js';

const T = 500;
// ---- the empty dock (water basin), game metres, read off the aerial ----
const BASIN = [[747.5, -2695], [794.6, -2698.3], [887.2, -2402.5], [830.4, -2383], [791.7, -2500]];
const BB = [Math.min(...BASIN.map(p => p[0])) - 14, Math.min(...BASIN.map(p => p[1])) - 14, Math.max(...BASIN.map(p => p[0])) + 14, Math.max(...BASIN.map(p => p[1])) + 14];
export const WATER_HOLES = [BASIN.flat()];   // flooded basins the coastline mask paints as water (src/environment/sea.js)
const DECK = 1.6, FLOOR = -7, DECK_W = 6, BLEND = 8;
export function dockCarve(x, z, y) {
  if (x < BB[0] || x > BB[2] || z < BB[1] || z > BB[3]) return y;
  let inside = false, best = 1e9;
  for (let i = 0, j = BASIN.length - 1; i < BASIN.length; j = i, i++) {
    const [xi, zi] = BASIN[i], [xj, zj] = BASIN[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    const dx = xj - xi, dz = zj - zi, t = Math.max(0, Math.min(1, ((x - xi) * dx + (z - zi) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - xi - dx * t, z - zi - dz * t);
    if (d < best) best = d;
  }
  if (inside) return best < 2 ? FLOOR * (best / 2) + DECK * (1 - best / 2) : FLOOR;
  if (best < DECK_W) return DECK;
  if (best < DECK_W + BLEND) { const t = (best - DECK_W) / BLEND, s = t * t * (3 - 2 * t); return DECK * (1 - s) + y * s; }
  return y;
}

// ---- small geometry helpers: everything is boxes and struts, merged with vertex colours ----
class Soup {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, col) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // a box between two corners of a local frame: centre, half sizes, axes (unit vectors u, v, w)
  obox(c, h, u, v, w, col) {
    const P = (i, j, k) => [c[0] + u[0] * h[0] * i + v[0] * h[1] * j + w[0] * h[2] * k, c[1] + u[1] * h[0] * i + v[1] * h[1] * j + w[1] * h[2] * k, c[2] + u[2] * h[0] * i + v[2] * h[1] * j + w[2] * h[2] * k];
    const q = (a, b, cc, d) => this.quad(a, b, cc, d, col);
    q(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)); q(P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1));
    q(P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)); q(P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1));
    q(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)); q(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1));
  }
  // an upright box (axis aligned in the crane's frame)
  box(x, y, z, sx, sy, sz, col) { this.obox([x, y + sy / 2, z], [sx / 2, sy / 2, sz / 2], [1, 0, 0], [0, 1, 0], [0, 0, 1], col); }
  // a thin bar from a to b
  strut(a, b, t, col) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, w = [d[0] / L, d[1] / L, d[2] / L];
    let u = Math.abs(w[1]) < 0.95 ? [-w[2], 0, w[0]] : [1, 0, 0]; const ul = Math.hypot(...u); u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    this.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [t / 2, t / 2, L / 2], u, v, w, col);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
const col = h => new THREE.Color(h);

// A luffing tower crane in its own frame: +z is where the jib points, y up, the foot at the origin. Thick members only (they must read from a kilometre):
// a four-legged tapering trestle, a big slewing machinery house, a box-truss jib with cross pieces, a counterweight and a backstay. Pale grey with rust tint as in the Commons photo.
//   Ht trestle height, G half gauge at the foot, Lj jib length, ang jib elevation (rad), body / accent / rust colours.
function crane(S, { Ht, G, Lj, ang, body, accent, rust = '#9a7a63' }) {
  const B = col(body), A = col(accent), R = col(rust), top = G * 0.36, k = G / 7;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.strut([sx * G, 0, sz * G], [sx * top, Ht, sz * top], 1.5 * k, B);        // four splayed legs
  for (const f of [0.22, 0.48, 0.74]) { const h = Ht * f, g = G + (top - G) * f, t = 1.0 * k; S.box(0, h - t / 2, g, 2 * g, t, t, B); S.box(0, h - t / 2, -g, 2 * g, t, t, B); S.box(g, h - t / 2, 0, t, t, 2 * g, B); S.box(-g, h - t / 2, 0, t, t, 2 * g, B); }
  for (const [f0, f1] of [[0, 0.22], [0.22, 0.48], [0.48, 0.74]]) { const g0 = G + (top - G) * f0, g1 = G + (top - G) * f1; for (const sz of [-1, 1]) { S.strut([-g0, Ht * f0, sz * g0], [g1, Ht * f1, sz * g1], 0.7 * k, B); S.strut([g0, Ht * f0, sz * g0], [-g1, Ht * f1, sz * g1], 0.7 * k, B); } }   // cross bracing on two faces
  S.box(0, Ht, 0, top * 2 + 4, 1.6, top * 2 + 4, R);                                                                                // the slewing ring
  S.box(0, Ht + 1.6, -top * 0.9, top * 2 + 4, 6.5, top * 2 + 9, B);                                                                   // machinery house
  S.box(0, Ht + 1.6 + 6.5, -top * 0.9, top * 2 + 1, 1.2, top * 2 + 7, R);                                                          // its roof
  S.box(0, Ht + 2.4, top * 1.9, 4.6, 5.5, 4.6, A);                                                                                  // the cab in front, offset
  S.box(0, Ht + 1.6, -top * 3.6, top * 2 + 2, 5, 5, R);                                                                             // counterweight
  const pv = [0, Ht + 5, top * 1.8], tip = [0, pv[1] + Math.sin(ang) * Lj, pv[2] + Math.cos(ang) * Lj], w = 1.7 * Math.max(1, k * 0.8);   // the jib: a box truss of four chords
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const off = (x, y, e) => [x + sx * w, y + sy * w * 0.7, e]; S.strut(off(0, pv[1], pv[2]), off(0, tip[1] - w * 0.3 * (1 - Math.abs(sy)), tip[2]), 0.9 * k + 0.2, A); }
  for (let i = 1; i <= 8; i++) { const f = i / 8.5, y = pv[1] + (tip[1] - pv[1]) * f, z = pv[2] + (tip[2] - pv[2]) * f; S.box(0, y - w * 0.7, z, 2 * w, 0.7, 0.9, A); S.box(0, y + w * 0.7 - 0.7, z, 2 * w, 0.7, 0.9, A); S.box(-w, y - w * 0.7, z, 0.7, 1.4 * w, 0.9, A); S.box(w, y - w * 0.7, z, 0.7, 1.4 * w, 0.9, A); }
  const mast = [0, Ht + 20, -top * 1.5];                                                                                            // A-frame behind and the backstay to the tip
  S.strut([-top * 0.8, Ht + 3, -top * 1.5], mast, 1.3 * k + 0.3, B); S.strut([top * 0.8, Ht + 3, -top * 1.5], mast, 1.3 * k + 0.3, B); S.strut(mast, tip, 0.5, R);
  S.strut(tip, [0, tip[1] - Ht * 0.5, tip[2]], 0.2, R);
}
// the cranes: [name, x, z, heading (rad, atan2(dx, dz) of the jib), kind]. Headings read off the aerial.
const KINDS = {
  big:    { Ht: 34, G: 9.0, Lj: 52, ang: 1.08, body: '#c9cbc9', accent: '#b9bcb9' },   // pale grey lattice, about 80 m to the tip: the tall one by the long sheds (estimate)
  yard:   { Ht: 25, G: 7.5, Lj: 40, ang: 0.95, body: '#c4c6c3', accent: '#d8b640' },   // about 58 m, a yellow jib (the photo shows both)
  dock:   { Ht: 17, G: 6.5, Lj: 36, ang: 0.9,  body: '#cfcfc9', accent: '#bfc1bc' },   // dock-wall cranes, pale grey, about 44 m
  dockY:  { Ht: 17, G: 6.5, Lj: 36, ang: 0.9,  body: '#cfcfc9', accent: '#d9c24a' },   // the one yellow jib at the dock mouth
  harbour: { Ht: 14, G: 7.5, Lj: 48, ang: 0.55, body: '#5878a8', accent: '#d9b83a' },  // the two harbour cranes on the ro-ro quay: blue lattice trestle, yellow boom, about 40 m
};
const CRANES = [
  ['C2 big tower crane by the long sheds', 643.5, -2467, 3.24, 'big'],
  ['C1 shed corner', 638.6, -2584.5, 0.2, 'yard'],
  ['C3 dock wall', 864.5, -2536, 2.99, 'dock'],
  ['C4 dock wall, end', 975, -2474, 1.37, 'dock'],
  ['C5 dock mouth', 853, -2352, 1.47, 'dockY'],
  ['C6 sheds south end', 770, -2335, 1.22, 'yard'],
  ['C7 north of the empty dock', 796, -2744, 0, 'yard'],
  ['G1 harbour crane', 127, -1869, 2.01, 'harbour'],
  ['G2 harbour crane', 135, -1755, 1.89, 'harbour'],
];

// ---- the hull in the flooded dock: plan in (along, across), height from -8 to +14, superstructure tiers ----
function hullGeo() {
  const S = new Soup(), L = 276, DARK = col('#2a3340'), WH = col('#e8e9e7'), DK = col('#9a9fa3'), SU = col('#f0f0ee'), FN = col('#b8402f');
  const T = [0, 0.04, 0.08, 0.13, 0.3, 0.5, 0.7, 0.78, 0.86, 0.93, 0.98, 1];
  const half = t => t < 0.13 ? 16 * (0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - ((0.13 - t) / 0.13) ** 2))) : t < 0.78 ? 16 : 16 * Math.sqrt(Math.max(0, 1 - ((t - 0.78) / 0.22) ** 1.5));
  const deckY = t => 12 + 5 * Math.pow(Math.abs(t - 0.45) * 1.8, 2.2);           // sheer: the deck line rises to both ends
  const ring = t => { const x = (t - 0.5) * L, b = half(t), d = deckY(t), kb = b * 0.55; return [[x, -8, -kb], [x, 4, -b], [x, d, -b], [x, d, b], [x, 4, b], [x, -8, kb]]; };
  const R = T.map(ring);
  for (let i = 0; i < R.length - 1; i++) { const a = R[i], b = R[i + 1];
    S.quad(a[0], b[0], b[1], a[1], DARK); S.quad(a[1], b[1], b[2], a[2], WH);                       // port side: dark lower hull, pale upper
    S.quad(a[5], a[4], b[4], b[5], DARK); S.quad(a[4], a[3], b[3], b[4], WH);                       // starboard
    S.quad(a[2], b[2], b[3], a[3], DK);                                                              // deck
    S.quad(a[0], a[5], b[5], b[0], DARK); }                                                          // bottom
  const x0 = -0.5 * L, y1 = 14;
  const blk = (u, w, wy, h, bw, c) => S.box(x0 + u, wy, 0, w, h, bw, c);
  blk(60, 120, y1, 8, 24, SU); blk(66, 100, y1 + 8, 8, 22, SU); blk(74, 78, y1 + 16, 8, 19, SU);     // stepped cabin block
  blk(150, 34, y1 + 24, 6, 15, SU); blk(160, 12, y1 + 30, 4, 10, SU);                                // bridge house
  blk(108, 14, y1 + 24, 10, 10, FN); blk(108, 16, y1 + 34, 1.2, 11, DARK);                           // the funnel and its black top
  blk(205, 40, y1, 3, 16, SU);                                                                       // forecastle housing
  return S.geo();
}
const SHIP = { x: 894.5, z: -2587, yaw: Math.atan2(-0.243, -0.97) };   // bow towards the north: local +x (the bow) points along (-0.243, -0.97) in x, z


// ---- asphalt aprons of the ro-ro port: convex quads read off the aerial (game metres), flat decals just over the ground ----
const APRONS = [
  [[165, -1672], [410, -1686], [425, -1622], [167, -1575]],     // the quay between the first two berths
  [[167, -1459], [500, -1498], [527, -1416], [210, -1387]],     // the long quay with the trailers and the car park
  [[64, -1950], [154, -1950], [154, -1770], [64, -1770]],        // the trailer lots by the harbour cranes
  [[49, -1747], [124, -1747], [124, -1620], [49, -1620]],
];
function apronGeo() {
  const S = new Soup(), c = col('#7c7e82');
  for (const poly of APRONS) {
    let y = -1e9; for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) { const u = a / 6, v = b / 6, x = (poly[0][0] * (1 - u) + poly[1][0] * u) * (1 - v) + (poly[3][0] * (1 - u) + poly[2][0] * u) * v, z = (poly[0][1] * (1 - u) + poly[1][1] * u) * (1 - v) + (poly[3][1] * (1 - u) + poly[2][1] * u) * v; y = Math.max(y, groundY(x, z)); } y += 0.12;   // the highest ground under the quad
    const c0 = poly[0];
    for (let i = 1; i < poly.length - 1; i++) { const a = poly[i], b = poly[i + 1]; S.tri([c0[0], y, c0[1]], [b[0], y, b[1]], [a[0], y, a[1]], c); }
  }
  return S.geo();
}

export function buildPortYard({ scene, world }) {
  const root = new THREE.Group(); root.name = 'port-yard'; scene.add(root);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: true });
  const items = [];
  for (const [, x, z, yaw, kind] of CRANES) {
    const S = new Soup(); crane(S, KINDS[kind]);   // drawn 1.15 times larger than the numbers say: they have to read from a kilometre
    const m = new THREE.Mesh(S.geo(), mat); m.rotation.y = yaw; m.scale.setScalar(1.15); m.position.set(x, groundY(x, z) - 0.3, z); m.frustumCulled = false; m.castShadow = true; root.add(m); items.push({ m, x, z });
  }
  // the hull: its local x is the bow direction; three's rotation.y turns +x towards -z for positive angles, so use atan2 of the (dz, dx) components
  { const m = new THREE.Mesh(hullGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide })); m.rotation.y = -Math.atan2(-0.97, -0.243); m.position.set(SHIP.x, 0, SHIP.z); m.frustumCulled = false; root.add(m); }
  const apron = new THREE.Mesh(apronGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); apron.frustumCulled = false; apron.receiveShadow = true; root.add(apron);
  // the basin: stone wall from the deck down into the water, and a coping
  {
    const S = new Soup(), wall = col('#9b958a'), cope = col('#cbc5b6');
    const cx = BASIN.reduce((a, p) => a + p[0], 0) / BASIN.length, cz = BASIN.reduce((a, p) => a + p[1], 0) / BASIN.length;
    for (let i = 0; i < BASIN.length; i++) {
      const a = BASIN[i], b = BASIN[(i + 1) % BASIN.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); let nx = dz / L, nz = -dx / L; if ((a[0] - cx) * nx + (a[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
      S.quad([a[0], FLOOR, a[1]], [b[0], FLOOR, b[1]], [b[0], DECK + 0.05, b[1]], [a[0], DECK + 0.05, a[1]], wall);
      S.quad([a[0], FLOOR, a[1]], [a[0], DECK + 0.05, a[1]], [b[0], DECK + 0.05, b[1]], [b[0], FLOOR, b[1]], wall);   // (both faces: the winding follows the polygon)
      S.quad([a[0], DECK + 0.12, a[1]], [b[0], DECK + 0.12, b[1]], [b[0] + nx * 1.6, DECK + 0.12, b[1] + nz * 1.6], [a[0] + nx * 1.6, DECK + 0.12, a[1] + nz * 1.6], cope);
      S.quad([a[0], DECK + 0.12, a[1]], [a[0] + nx * 1.6, DECK + 0.12, a[1] + nz * 1.6], [b[0] + nx * 1.6, DECK + 0.12, b[1] + nz * 1.6], [b[0], DECK + 0.12, b[1]], cope);
    }
    const m = new THREE.Mesh(S.geo(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.receiveShadow = true; root.add(m);
  }
  const unsub = world && world.onTile ? world.onTile((ev, t) => {
    if (ev !== 'full') return;
    if (APRONS.some(q => Math.floor(q[0][0] / T) === t.i && Math.floor(q[0][1] / T) === t.j)) { apron.geometry.dispose(); apron.geometry = apronGeo(); }
    for (const s of items) if (Math.floor(s.x / T) === t.i && Math.floor(s.z / T) === t.j) s.m.position.y = groundY(s.x, s.z) - 0.3;
  }) : null;
  return { root, dispose() { if (unsub) unsub(); scene.remove(root); } };
}
