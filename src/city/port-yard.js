// The Cantieri Navali shipyard and the ro-ro quays of the port of Palermo (outskirts lane ovest, 12 Dec 2026): what makes the northern waterfront recognisable from a distance.
// Built once for the whole map like src/city/skyline.js, so the cranes show from anywhere (the landmark models and the quay props only exist inside the 450 m of full detail).
//   cranes     luffing tower cranes of the shipyard and yellow harbour cranes of the ferry quays, one merged mesh each (shared indexed geometry per kind), re-seated when their tile arrives
//   ship       one hull in the flooded dock beside the empty one (a plain white cruise hull, no names, no logos)
//   aprons     the dark asphalt of the ferry quays and the trailer lots (the ground there is bleached sand in the game; Mapillary 292187089155504, 194387225863309 show grey-blue tarmac)
//   basin      the empty dock (bacino) is a water basin with stone walls: dockCarve() lowers the terrain inside it (called by quays.js carve), the walls and copings are drawn here
// Sources looked at (nothing copied): Esri World Imagery z19 over the yard (positions, directions of the booms, the outline of the basin and the hull in the other dock); Wikimedia
// Commons "Cantieri navali palermo3.jpg" (luffing cranes with a tall splayed four-legged trestle, a cab on top, a lattice jib and a backstay, cream and pale yellow paint, over a grey
// corrugated fence) and "Cantieri navali palermo2.jpg" (the big shed behind the gate, no use here). NOT verified: the heights of the cranes (no photo gives a scale; the numbers are
// guesses from the trestle and the jib in the Commons photo, 55 to 75 m to the tip), the exact boom headings (read from the aerial, the booms swing), whether the hull is there
// habitually (the aerial shows a cruise ship in dock; it is one instance, drawn once).
import * as THREE from 'three';
import { freightAtlas } from '../props/freight-atlas.js';
import { craneGeometry } from './yard-cranes.js';
import { finishHull, shipFinish } from './ship-finish.js';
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

// ---- simple hull and basin geometry, merged with vertex colours ----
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
  // an upright box (axis aligned in local coordinates)
  box(x, y, z, sx, sy, sz, col) { this.obox([x, y + sy / 2, z], [sx / 2, sy / 2, sz / 2], [1, 0, 0], [0, 1, 0], [0, 0, 1], col); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
const col = h => new THREE.Color(h);

// A luffing tower crane in its own frame: +z is where the jib points, y up, the foot at the origin. Wide chords carry the silhouette:
// a four-legged tapering trestle, a big slewing machinery house, a box-truss jib with cross pieces, a counterweight and a backstay. Pale grey with rust tint as in the Commons photo.
//   Ht trestle height, G half gauge at the foot, Lj jib length, ang jib elevation (rad), body / accent / rust colours.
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
  // Close the transom and the gap below the aft accommodation.
  const stern = R[0];
  S.quad(stern[0],stern[1],stern[4],stern[5],DARK);
  S.quad(stern[1],stern[2],stern[3],stern[4],WH);
  const bands = [[S.p.length/3,0]];
  const block = (x,w,y,h,width,c,strip=0,z=0) => {
    S.box(x,y,z,w,h,width,c);
    bands.push([S.p.length/3,strip,y,h]);
  };
  // An uninterrupted stack supports the navigating bridge. The stepped
  // decks tuck into the curved hull instead of sitting above its sheer.
  block(-12,230,10,8,27,WH,2);
  block(-15,218,18,6,25,WH,3);
  block(-10,202,24,7,24,SU,1);
  block(-8,192,31,7,23,SU,1);
  block(-1,169,38,4,21,WH,3);
  block(79,17,42,4,32,SU,3);
  block(79,18,46,1,33,SU);
  block(-38,19,42,10,13,FN);
  block(-38,19.25,48,1.1,13.25,WH);
  block(-38,19.25,50,1.1,13.25,DARK);
  block(-38,20,52,2,14,DARK);
  block(64,1,42,11,1,WH);
  block(64,1,50,1,10,WH);
  block(114,19,15,2,11,WH);
  // The promenade hides the inner faces of the tapered lifeboats.
  const orange = col('#dc6523'), cap = col('#fdb65d');
  for (const side of [-1,1]) for (let i=0;i<6;i++) {
    const x=-86+i*28, z=side*15.2;
    const a=[x-7,18,z], b=[x+7,18,z], c=[x+9,20.5,z], d=[x-9,20.5,z];
    const e=[x-9,20.5,side*12], f=[x+9,20.5,side*12];
    S.quad(a,b,c,d,orange);
    S.quad(d,c,f,e,cap);
    S.tri(a,d,e,orange); S.tri(b,c,f,orange);
    S.quad(a,b,f,e,DARK);
    S.quad([x-7,19.7,z+side*.05],[x+7,19.7,z+side*.05],
           [x+7,20.2,z+side*.05],[x-7,20.2,z+side*.05],DARK);
  }
  for (const x of [25,43]) {
    const point=(i,r,y)=>[x+r*Math.cos(i*Math.PI/4),y,r*Math.sin(i*Math.PI/4)];
    for(let i=0;i<8;i++) {
      S.quad(point(i,2,42),point(i+1,2,42),point(i+1,2.8,45),point(i,2.8,45),WH);
      S.tri(point(i,2.8,45),point(i+1,2.8,45),[x,47,0],SU);
    }
  }
  bands.push([S.p.length/3,0]);
  return finishHull(S.geo(),bands);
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
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, map: freightAtlas() });
  const cranes = new Map();
  const items = [];
  for (const [, x, z, yaw, kind] of CRANES) {
    if (!cranes.has(kind)) cranes.set(kind, craneGeometry(KINDS[kind]));   // drawn 1.15 times larger than the numbers say: they have to read from a kilometre
    const m = new THREE.Mesh(cranes.get(kind), mat); m.rotation.y = yaw; m.scale.setScalar(1.15); m.position.set(x, groundY(x, z) - 0.3, z); m.castShadow = true; root.add(m); items.push({ m, x, z });
  }
  // the hull: its local x is the bow direction; three's rotation.y turns +x towards -z for positive angles, so use atan2 of the (dz, dx) components
  { const m = new THREE.Mesh(hullGeo(), shipFinish()); m.rotation.y = -Math.atan2(-0.97, -0.243); m.position.set(SHIP.x, 0, SHIP.z); root.add(m); }
  const apron = new THREE.Mesh(apronGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); apron.receiveShadow = true; root.add(apron);
  // the basin: stone wall from the deck down into the water, and a coping
  {
    const S = new Soup(), wall = col('#9b958a'), cope = col('#cbc5b6');
    const cx = BASIN.reduce((a, p) => a + p[0], 0) / BASIN.length, cz = BASIN.reduce((a, p) => a + p[1], 0) / BASIN.length;
    for (let i = 0; i < BASIN.length; i++) {
      const a = BASIN[i], b = BASIN[(i + 1) % BASIN.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); let nx = dz / L, nz = -dx / L; if ((a[0] - cx) * nx + (a[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
      S.quad([a[0], FLOOR, a[1]], [b[0], FLOOR, b[1]], [b[0], DECK + 0.05, b[1]], [a[0], DECK + 0.05, a[1]], wall);
      S.quad([a[0], DECK + 0.12, a[1]], [b[0], DECK + 0.12, b[1]], [b[0] + nx * 1.6, DECK + 0.12, b[1] + nz * 1.6], [a[0] + nx * 1.6, DECK + 0.12, a[1] + nz * 1.6], cope);
    }
    const m = new THREE.Mesh(S.geo(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide })); m.receiveShadow = true; root.add(m);
  }
  const unsub = world && world.onTile ? world.onTile((ev, t) => {
    if (ev !== 'full') return;
    if (APRONS.some(q => Math.floor(q[0][0] / T) === t.i && Math.floor(q[0][1] / T) === t.j)) { apron.geometry.dispose(); apron.geometry = apronGeo(); }
    for (const s of items) if (Math.floor(s.x / T) === t.i && Math.floor(s.z / T) === t.j) s.m.position.y = groundY(s.x, s.z) - 0.3;
  }) : null;
  return { root, dispose() {
    unsub?.(); scene.remove(root);
    for (const geo of cranes.values()) geo.dispose();
    for (const child of root.children) if (child.material !== mat) {
      child.geometry.dispose();
      child.material.map?.dispose();
      child.material.dispose();
    }
    mat.dispose();  // the atlas remains shared with streamed yards
  } };
}
