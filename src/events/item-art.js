// Art for the street collectibles that are not pub stock: the twelve foods of the food hunts (src/events/event-food.js, one shape per src/events/event-places.js ITEMS key) and the happy leaf of the rave
// errand (src/events/event-rave.js). Same technique as the rest of the item art: one merged, vertex-coloured, non-indexed geometry per item, drawn unlit (MeshBasicMaterial) by an InstancedMesh, so a hunt costs
// one draw call. Form comes from light baked into the vertex colours (bake()), because the material has no lighting. Each shape stays under about 550 triangles; every food sits on a pale plate or cup so
// it stands out from the asphalt. FOOD_ART[key]() returns a fresh geometry about 1.5 m across.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const L = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const C = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const at = (g, x, y, z) => g.translate(x, y, z);
const cyl = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, Math.min(s, 9), 1);
const sph = (r, sx = 1, sy = 1, sz = 1, w = 10, h = 7) => new THREE.SphereGeometry(r, Math.min(w, 7), Math.min(h, 4)).scale(sx, sy, sz);
const bit = (r, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 0).scale(sx, sy, sz);
const tor = (r, t, s = 14) => new THREE.TorusGeometry(r, t, 3, Math.min(s, 9)).rotateX(Math.PI / 2);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const plate = (r = 0.62) => [C(at(cyl(r, r * 0.92, 0.05, 20), 0, 0.025, 0), '#efe6d2'), C(at(tor(r, 0.03, 20), 0, 0.05, 0), '#d8cdb4')];
// baked light: top faces lighter, undersides darker (the game's items are unlit, so this is the only form they get)
// Baked key, cool fill and reflected light. Use a coordinate hash so seams
// share colour and adding a garnish never changes the scatter RNG.
function bake(g, glass) {
  const {normal:n, color:c, position:p} = g.attributes;
  for (let i=0; i<c.count; i++) {
    const x=n.getX(i), y=n.getY(i), z=n.getZ(i);
    const key = Math.max(0, x*L.x + y*L.y + z*L.z);
    const rim = Math.max(0, -.83*x + .32*y - .45*z);
    const r=c.getX(i), green=c.getY(i), b=c.getZ(i);
    const crust = !glass && r>green*1.36 && green>b*1.45;
    const hash = Math.sin(p.getX(i)*127 + p.getY(i)*311 + p.getZ(i)*74)*43758;
    const variation = crust ? .75+.46*(hash-Math.floor(hash)) : 1;
    const light = (.39+.15*y+.62*key+.23*rim) * variation;
    // Narrow studio reflection on cylindrical glass, soft sheen on pastry.
    const stripe = Math.max(0,.59*x+.807*z);
    const shine = glass ? .23*stripe**34 + .14*rim**8 : .055*key**9;
    c.setXYZ(i, Math.min(1,r*light+shine), Math.min(1,green*light+shine),
      Math.min(1,b*(light+.08*rim)+shine*(glass?1.1:.82)));
  }
  return g;
}
function fin(P, lift = 0.62, k = 1.5, glass = false) { const g = bake(mergeGeometries(P), glass); g.translate(0, lift, 0); g.scale(k, k, k); return g; }
// height of the surface of a sph() dome (the low ring count makes it sit lower than a true sphere): centre height c, half height hh, radius R
const dome = (c, hh, R) => d => c + hh * (d < 0.707 * R ? 1 - 0.586 * d / R : 0.707 * (1 - (d - 0.707 * R) / (0.293 * R))) + 0.004;
const scatter = (n, r, y, mk, hex) => { const out = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r; out.push(C(at(mk(), Math.cos(a) * d, typeof y === 'function' ? y(d) : y, Math.sin(a) * d), hex)); } return out; };

const shapes = {
  pizzette() { const P = plate(); seed = 3;
    P.push(C(at(tor(0.44, 0.075, 18), 0, 0.12, 0), '#d9a24e'), C(at(cyl(0.44, 0.44, 0.06, 18), 0, 0.1, 0), '#c8402c'));
    P.push(...scatter(6, 0.32, 0.14, () => bit(0.1, 1, 0.35, 1, 8, 5), '#f6efd8'), ...scatter(4, 0.3, 0.17, () => bit(0.07, 1.6, 0.25, 0.9, 6, 4), '#2f8f3a')); return fin(P); },
  arancine() { seed = 5; const P = [C(at(cyl(0.43, 0.3, 0.26, 14), 0, 0.13, 0), '#f4efe2'), C(at(cyl(0.435, 0.405, 0.07, 14), 0, 0.2, 0), '#c8402c'), C(at(new THREE.ConeGeometry(0.42, 0.85, 9), 0, 0.68, 0), '#dc8d2c'), C(at(bit(0.06, 1, 1, 1), 0, 1.1, 0), '#8a4a1c')];
    for (let i = 0; i < 6; i++) { const t = 0.1 + rnd() * 0.55, a = rnd() * 6.283, r = 0.42 * (1 - t / 0.85) * 0.98; P.push(C(at(bit(0.035, 1, 1, 1), Math.cos(a) * r, 0.255 + t, Math.sin(a) * r), '#a85d1a')); }
    return fin(P, 0.5); },
  panelle() { seed = 9; const P = [...plate(0.66), C(at(sph(0.5, 1, 0.42, 1, 14, 6), 0, 0.2, 0), '#e0b264'),
      C(at(box(1.0, 0.07, 0.62), 0, 0.37, 0), '#ecc83e'), C(at(box(0.96, 0.07, 0.58), 0.04, 0.44, 0.03), '#e2b92c'), C(at(box(0.9, 0.07, 0.56), -0.03, 0.51, -0.02), '#ecc83e'),
      C(at(sph(0.5, 1, 0.5, 1, 14, 7).rotateX(0), 0, 0.57, 0), '#e8c27a')];
    P.push(...scatter(6, 0.28, dome(0.57, 0.25, 0.5), () => bit(0.03, 1.5, 0.7, 1, 5, 3), '#f8f1de')); return fin(P, 0.55); },
  crocche() { const P = [C(at(new THREE.ConeGeometry(0.34, 0.6, 10, 1, true).rotateZ(Math.PI / 2).translate(-0.28, 0.25, 0.28), 0, 0, 0), '#f1ead8'), C(at(new THREE.ConeGeometry(0.34, 0.6, 10, 1, true).rotateZ(Math.PI / 2).translate(-0.28, 0.25, 0.28), 0, 0, 0), '#f1ead8')];
    P.length = 0; P.push(...plate(0.66));
    const log = (y, z, c) => [C(at(cyl(0.2, 0.2, 0.7, 12).rotateZ(Math.PI / 2), 0, y, z), c), C(at(bit(0.21, 1, 1, 1), 0.35, y, z), '#c47c2a'), C(at(bit(0.21, 1, 1, 1), -0.35, y, z), '#c47c2a'), C(at(tor(0.205, 0.02, 10).rotateZ(Math.PI / 2), 0.0, y, z), '#9a5f1c')];
    P.push(...log(0.22, -0.2, '#e0a640'), ...log(0.22, 0.2, '#d89a38'), ...log(0.46, 0, '#e8b04a')); return fin(P); },
  setteveli() { const cols = ['#2a160c', '#7a4a2a', '#e8d3a8', '#4a2a16', '#a8743a', '#2a160c', '#7a4a2a'], P = [...plate(0.7)]; const th = 1.15;
    cols.forEach((c, i) => P.push(C(at(new THREE.CylinderGeometry(0.72, 0.72, 0.075, 6, 1, false, 0, th).translate(0, 0.1 + i * 0.075, 0).rotateY(-th / 2 + 0.2).translate(-0.28, 0, 0), 0, 0, 0), c)));
    P.push(C(at(new THREE.CylinderGeometry(0.72, 0.72, 0.03, 6, 1, false, 0, th).translate(0, 0.66, 0).rotateY(-th / 2 + 0.2).translate(-0.28, 0, 0), 0, 0, 0), '#1c0e07')); return fin(P, 0.5); },
  cannoli() { seed = 2; const P = [...plate(0.68)];
    const shell = (rot, x, z, y) => { const a = []; const add = g => { g.rotateZ(Math.PI / 2).rotateY(rot).translate(x, y, z); return g; };
      a.push(C(add(cyl(0.17, 0.17, 0.95, 12)), '#d9a350'), C(add(cyl(0.15, 0.15, 0.97, 12)).clone(), '#d9a350'));
      for (let i = -3; i <= 3; i++) a.push(C(add(tor(0.175, 0.018, 12).rotateZ(Math.PI / 2).translate(0, 0, 0)).clone().translate(0, 0, 0), '#b8782e'));
      return a; };
    // two shells crossing, ricotta ends, cherry and pistachio
    const mk = (rot, y, x, z) => { const g = new THREE.Group(); return { rot, y, x, z }; };
    const arr = [mk(0.5, 0.25, 0, 0.12), mk(-0.4, 0.5, 0, -0.12)];
    arr.forEach(s => { const sh = cyl(0.17, 0.17, 0.95, 12).rotateZ(Math.PI / 2).rotateY(s.rot).translate(s.x, s.y, s.z); P.push(C(sh, '#d9a350'));
      for (const e of [-1, 1]) { const ex = Math.cos(s.rot) * 0.5 * e, ez = -Math.sin(s.rot) * 0.5 * e; P.push(C(at(bit(0.17, 1, 1, 1), s.x + ex, s.y, s.z + ez), '#fbf6e8')); }
      for (let i = 0; i <= 0; i++) { const ex = Math.cos(s.rot) * 0.28 * i, ez = -Math.sin(s.rot) * 0.17 * i; P.push(C(at(tor(0.175, 0.02, 10).rotateY(0).rotateZ(Math.PI / 2).rotateY(s.rot), s.x + ex, s.y, s.z + ez), '#b8782e')); } });
    P.push(C(at(bit(0.07, 1, 1, 1), 0.44, 0.4, -0.12), '#d8202c'), C(at(bit(0.04, 1, 1, 1), -0.46, 0.66, -0.31), '#7ab83a'), C(at(bit(0.04, 1, 1, 1), -0.4, 0.64, -0.27), '#7ab83a'), C(at(bit(0.04, 1, 1, 1), -0.52, 0.64, -0.35), '#7ab83a')); return fin(P); },
  cassatine() { seed = 4; const P = [C(at(cyl(0.36, 0.28, 0.24, 14), 0, 0.12, 0), '#f1ead8'), C(at(tor(0.36, 0.03, 14), 0, 0.24, 0), '#d8cdb4'), C(at(sph(0.42, 1, 0.95, 1, 16, 9), 0, 0.34, 0), '#9fd18a'),
      C(at(tor(0.3, 0.025, 16), 0, 0.58, 0), '#ffffff'), C(at(tor(0.4, 0.025, 16), 0, 0.42, 0), '#ffffff'), C(at(tor(0.15, 0.025, 12), 0, 0.72, 0), '#ffffff'),
      C(at(bit(0.075, 1, 1, 1), 0, 0.8, 0), '#d8202c'), C(at(bit(0.06, 1.6, 0.6, 1), 0.24, 0.66, 0.12), '#e89a2c'), C(at(bit(0.06, 1.6, 0.6, 1), -0.2, 0.64, 0.18), '#e8c83a'), C(at(bit(0.06, 1.6, 0.6, 1), -0.02, 0.6, -0.26), '#e89a2c')]; return fin(P, 0.55); },
  iris() { seed = 11; const P = [...plate(0.64), C(at(sph(0.52, 1, 0.82, 1, 16, 10), 0, 0.5, 0), '#d58a3a'), C(at(sph(0.3, 1, 0.5, 1, 12, 6), 0, 0.82, 0), '#e8ac52'),
      C(at(sph(0.2, 0.5, 0.9, 1.1, 8, 6), 0.46, 0.52, 0.0), '#fbf6e8'), C(at(bit(0.05, 1, 1, 1), 0.58, 0.6, 0.06), '#3a1e10'), C(at(bit(0.05, 1, 1, 1), 0.6, 0.46, -0.08), '#3a1e10')];
    P.push(...scatter(8, 0.4, dome(0.5, 0.426, 0.52), () => bit(0.03, 1, 0.8, 1, 4, 3), '#fffaf0')); return fin(P, 0.5); },
  sfincioni() { seed = 8; const P = [...plate(0.7), C(at(box(1.0, 0.2, 0.64), 0, 0.15, 0), '#e0a23a'), C(at(box(0.92, 0.07, 0.56), 0, 0.28, 0), '#d6502a'), C(at(box(0.5, 0.04, 0.03), -0.1, 0.33, 0.1), '#7a1c10'), C(at(box(0.4, 0.04, 0.03), 0.1, 0.33, -0.1), '#7a1c10')];
    P.push(...scatter(5, 0.38, 0.33, () => bit(0.08, 1.2, 0.4, 0.8, 6, 4), '#efe0b8'), ...scatter(8, 0.4, 0.32, () => bit(0.03, 1, 0.6, 1, 4, 3), '#e8b84a')); return fin(P, 0.55); },
  meusa() { seed = 13; const P = [...plate(0.66), C(at(sph(0.5, 1, 0.34, 1, 14, 5), 0, 0.17, 0), '#e2bc74'), C(at(cyl(0.47, 0.47, 0.1, 14), 0, 0.3, 0), '#5a2a2a'), C(at(cyl(0.45, 0.45, 0.05, 14), 0, 0.37, 0), '#8a4a3a'), C(at(sph(0.5, 1, 0.55, 1, 14, 7), 0, 0.4, 0), '#e8c47c'),
      C(at(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).translate(0.2, 0.3, 0.42), 0, 0, 0), '#f4dc3a')];
    P.push(...scatter(6, 0.28, dome(0.4, 0.275, 0.5), () => bit(0.03, 1.5, 0.7, 1, 5, 3), '#f8f1de')); return fin(P, 0.5); },
  stigghiole() { seed = 6; const P = [C(at(cyl(0.45, 0.4, 0.07, 14), 0, 0.035, 0), '#6a5a48'), C(at(cyl(0.025, 0.025, 1.3, 6), 0, 0.7, 0), '#b88a50')];
    for (let i = 0; i < 5; i++) P.push(C(at(tor(0.17 + (i % 2) * 0.02, 0.075, 8), 0, 0.2 + i * 0.16, 0), i % 2 ? '#8a6a3a' : '#6f8f45'));
    P.push(C(at(sph(0.2, 1, 0.6, 1, 8, 5), 0, 0.98, 0), '#6f8f45'), C(at(bit(0.06, 1, 1, 1), 0.14, 0.4, 0.14), '#2a1a10'), C(at(bit(0.06, 1, 1, 1), -0.12, 0.62, 0.16), '#2a1a10'), C(at(bit(0.06, 1, 1, 1), 0.1, 0.84, -0.15), '#2a1a10')); return fin(P, 0.4); },
  brioche() { seed = 15; const P = [...plate(0.66), C(at(sph(0.52, 1, 0.62, 1, 16, 9), 0, 0.4, 0), '#d9923a'), C(at(sph(0.45, 1, 0.4, 1, 14, 6), 0, 0.55, 0), '#e8b055'), C(at(sph(0.2, 1, 0.85, 1, 10, 7), 0, 0.86, 0), '#e8b055'),
      C(at(sph(0.2, 1, 1, 1, 10, 7), 0.44, 0.48, 0.14), '#f6a8ba'), C(at(sph(0.2, 1, 1, 1, 10, 7), 0.42, 0.46, -0.2), '#fff0c4'), C(at(cyl(0.15, 0.05, 0.14, 8), 0.4, 0.28, -0.04), '#e8c47c')]; return fin(P, 0.5); },
  leaf() { const P = []; const N = 7;
    for (let i = 0; i < N; i++) { const a = (i / (N - 1) - 0.5) * 2.5, len = i === 3 ? 0.62 : 0.5 - Math.abs(i - 3) * 0.04; const lf = new THREE.ConeGeometry(0.075, len * 2, 6).scale(1, 1, 0.28); lf.translate(0, len, 0).rotateZ(-a * 0.8); lf.translate(0, 0.3, 0); P.push(C(lf, i % 2 ? '#2f9a34' : '#46b83f')); }
    P.push(C(at(cyl(0.03, 0.04, 0.5, 6), 0, 0.05, 0), '#2a7a2c'), C(at(sph(0.17, 1, 1, 1, 10, 8), 0, 0.42, 0.06), '#ffd83a'), C(at(bit(0.025, 1, 1, 1), -0.06, 0.46, 0.2), '#1a1208'), C(at(bit(0.025, 1, 1, 1), 0.06, 0.46, 0.2), '#1a1208'), C(at(new THREE.TorusGeometry(0.07, 0.013, 5, 8, Math.PI).rotateZ(Math.PI), 0, 0.4, 0.2), '#1a1208'));
    return fin(P, 0.6, 1.5); },
};
const { leaf, ...foods } = shapes;
export const leafArt = leaf;

// The twelve things of the item system that no hunt or errand had a shape for (the other twelve reuse the foods above and the pub stock of src/events/event-pubs.js). Same recipe and budget as the foods;
// where the outline is the point (the arancine, the bottle, the cups, the glass) the geometry is turned on a lathe or built straight from three with a few more sides than the capped helpers give, and
// paint() colours it triangle by triangle, so one turned shape carries its label, its liquid or its kernels. ITEM_ART[key]() returns a fresh geometry.
const tube = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s, 1);
const disc = (r, s = 10) => new THREE.CircleGeometry(r, s).rotateX(-Math.PI / 2);   // faces up
const lathe = (pts, s = 10) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s);
// colour per triangle from fn(centroid x, y, z, triangle index); flat gives every triangle its own normal, so the baked light facets it
const paint = (g, fn, flat) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); if (flat) g.computeVertexNormals(); const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i += 3) { c.set(fn((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, i / 3)); for (let k = 0; k < 3; k++) { a[(i + k) * 3] = c.r; a[(i + k) * 3 + 1] = c.g; a[(i + k) * 3 + 2] = c.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
// n crumbs on an ellipsoid of half axes (ax, ay, az) centred at height cy, within an arc of bearings (a0, da) and of elevations (e0, de)
const crumbs = (n, ax, ay, az, cy, hex, r = 0.035, a0 = 0, da = 6.283, e0 = -0.25, de = 1.2) => { const out = []; for (let i = 0; i < n; i++) { const a = a0 + rnd() * da, e = e0 + rnd() * de, ce = Math.cos(e); out.push(C(at(bit(r), ax * ce * Math.cos(a) * 0.97, cy + ay * Math.sin(e) * 0.97, az * ce * Math.sin(a) * 0.97), hex)); } return out; };
const napkin = (y = 0.06) => C(at(box(0.8, 0.02, 0.8).rotateY(0.6), 0, y, 0), '#fbf8f0');
// lettering as flat strokes: a word in capitals, u wide per unit, w thick, facing +z, starting at the origin
const stroke = (x1, y1, x2, y2, w) => new THREE.PlaneGeometry(Math.hypot(x2 - x1, y2 - y1) + w, w).rotateZ(Math.atan2(y2 - y1, x2 - x1)).translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
const GLYPH = { P: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0.8, 1.6, 0.8, 0.8], [0.8, 0.8, 0, 0.8]], I: [[0.4, 0, 0.4, 1.6]], E: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0, 0.8, 0.6, 0.8], [0, 0, 0.8, 0]], T: [[0.4, 0, 0.4, 1.6], [0, 1.6, 0.8, 1.6]],
  R: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0.8, 1.6, 0.8, 0.8], [0.8, 0.8, 0, 0.8], [0.3, 0.8, 0.8, 0]], O: [[0, 0, 0, 1.6], [0, 1.6, 0.8, 1.6], [0.8, 1.6, 0.8, 0], [0.8, 0, 0, 0]] };
const word = (txt, u, w) => mergeGeometries([...txt].flatMap((ch, i) => GLYPH[ch].map(q => stroke((i * 1.15 + q[0]) * u, q[1] * u, (i * 1.15 + q[2]) * u, q[3] * u, w))));
// a turned shape coloured ring by ring up its profile
const turn = (pts, cols, s = 10) => { const m = pts.length - 1; return paint(lathe(pts, s), (x, y, z, t) => cols[(t % (2 * m)) >> 1]); };
// a ball of radius r with a wedge bitten out (it spans f0 radians): rings are [radius, colour] discs laid on the two cut faces, dots the bits in the filling
const bitten = (r, f0, skin, edge, rings, dots) => { const half = () => new THREE.CircleGeometry(1, 7, Math.PI / 2, Math.PI);
  const face = q => { const F = [[r, edge], ...rings].map(([k, c], i) => { const g = half().scale(k, k, 1); if (q < 0) g.rotateX(Math.PI); return C(g.translate(0, 0, q * 0.004 * i), c); });
    for (const [x, y] of [[-0.3, 0.16], [-0.23, -0.23], [-0.48, -0.04]]) F.push(C(at(bit(0.03), x * r, y * r, q * 0.012), dots)); return F; };
  return [C(new THREE.SphereGeometry(r, 10, 7, 0, f0), skin), ...face(-1), ...face(1).map(g => g.rotateY(f0))]; };
// the two halves of a sesame bun: the bottom with its crumb up, the top (a lid, crumb underneath) with n seeds
const bunBottom = () => turn([[0, 0], [0.42, 0], [0.47, 0.06], [0.45, 0.13], [0, 0.13]], ['#c98a34', '#d99a3c', '#d99a3c', '#f4e2b0'], 9);
const bunTop = (n = 8) => mergeGeometries([C(lathe([[0.46, 0], [0.48, 0.08], [0.4, 0.22], [0.2, 0.31], [0, 0.33]], 9), '#d99a3c'), C(new THREE.CircleGeometry(0.46, 9).rotateX(Math.PI / 2), '#f4e2b0'),
  ...scatter(n, 0.36, d => (d < 0.2 ? 0.335 - 0.1 * d : 0.315 - 0.45 * (d - 0.2)), () => new THREE.TetrahedronGeometry(0.03).scale(1.55,.75,.83).rotateY(rnd()*3), '#fbf3d8')]);
const panelle = (y, n = 3) => Array.from({ length: n }, (_, i) => C(at(box(0.67, 0.046, 0.44).rotateY(0.5 - i * 0.55), 0.06 * (i - 1), y + i * 0.043, 0.105), i % 2 ? '#e2b92c' : '#ecc83e'));
const crocche = (y) => [-1, 1].map(q => C(lathe([[0, -0.19], [0.08, -0.16], [0.105, -0.06], [0.105, 0.06], [0.08, 0.16], [0, 0.19]], 6).rotateZ(Math.PI / 2).rotateY(0.25 * q).translate(0.02, y, 0.1 + q * 0.11), q > 0 ? '#d08e30' : '#c07e28'));
const lemon = (x, y, z, ry = 0) => mergeGeometries([C(bit(0.11, 1.6, 0.8, 0.9).rotateY(ry).translate(x, y, z), '#f6dc3a'), C(bit(0.05, 2.2, 1, 1).rotateY(ry).translate(x, y + 0.07, z), '#fbf3a8')]);
const items = {
  arancia() {
    // Two Tarocco oranges, stems and leaves. The skin catches the baked rim light.
    const P = [];
    for (const [side,colour] of [[-1,'#ff9e16'],[1,'#f8710c']]) {
      const x=.31*side, z=-.13*side;
      P.push(C(at(new THREE.SphereGeometry(.34,11,7).scale(1,.95,1),x,.33,z),colour),
        C(at(cyl(.014,.03,.12,5).rotateZ(-side*.32),x,.67,z),'#80512c'),
        C(at(bit(.15,1.3,.19,.6).rotateZ(side*.43),x+side*.145,.742,z),'#7da42c'),
        C(at(bit(.105,1.1,.2,.7).rotateZ(-side*.37),x-side*.088,.693,z+.04),'#46882b'));
    }
    return fin(P,.44);
  },
  // calia e simienza: a coppu of straw paper, point down, heaped with toasted chickpeas and pumpkin seeds
  calia() { seed = 21; const P = [C(new THREE.ConeGeometry(0.42, 1.0, 9, 1, true).rotateX(Math.PI).translate(0, 0.5, 0), '#dcc79c'), C(at(tor(0.42, 0.022, 9), 0, 1.0, 0), '#f1e4c4'),
      C(new THREE.ConeGeometry(0.3, 0.5, 3, 1, true).scale(1, 1, 0.25).translate(0, 1.2, -0.36), '#e8d9b4'), C(at(sph(0.4, 1, 0.55, 1), 0, 0.98, 0), '#c2913e')];
    P.push(...scatter(9, 0.3, dome(0.98, 0.22, 0.4), () => bit(0.065), '#ecc874'), ...scatter(5, 0.3, dome(1.0, 0.22, 0.4), () => bit(0.06), '#c08a34'),
      ...scatter(7, 0.3, dome(1.03, 0.22, 0.4), () => new THREE.ConeGeometry(0.05, 0.17, 4).scale(1, 1, 0.35).rotateZ(1.25).rotateY(rnd() * 6.283), '#fbf7e6'));
    const g = mergeGeometries(P).rotateZ(-0.2); return fin([g], 0.45); },
  // pollanca: a boiled cob, kernel by kernel, its husk pulled back
  pollanca() { const n = 9, pts = [[0, -0.46]]; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([0.2 * (1 - 0.5 * t * t * t) * (i === n ? 0.6 : 1), -0.42 + 0.84 * t]); } pts.push([0, 0.455]);
    const m = pts.length - 1, Q = [paint(lathe(pts, 9), (x, y, z, t) => { const r = (t % (2 * m)) >> 1, s = (t / (2 * m)) | 0; return r === 0 ? '#c9d98a' : (r + s) % 2 ? '#f8d23c' : '#e3ab1c'; }, true), C(at(tube(0.05, 0.06, 0.25, 6), 0, -0.58, 0), '#9db45e')];
    for (let i = 0; i < 5; i++) Q.push(C(new THREE.ConeGeometry(0.15, 0.5 + (i % 2) * 0.16, 4).scale(1, 1, 0.22).translate(0, 0.25 + (i % 2) * 0.08, 0).rotateY(1.571).rotateX(2.0 + (i % 3) * 0.25).translate(0, -0.42, 0).rotateY(i * 1.257 + 0.5), i % 2 ? '#b9d27c' : '#a3c268'));
    return fin([...plate(0.66), mergeGeometries(Q).scale(0.85, 0.85, 0.85).rotateZ(-1.0).translate(0.04, 0.42, 0)], 0.5); },
  // mangia e bevi: a spring onion wound in pancetta off the stigghiularu's grill, on the stigghiola's stick and stand
  mangiaebevi() { const P = [C(at(cyl(0.45, 0.4, 0.07, 14), 0, 0.035, 0), '#6a5a48'), C(at(cyl(0.025, 0.025, 0.3, 6), 0, 0.15, 0), '#b88a50'), C(at(sph(0.2, 1, 1.05, 1), 0, 0.34, 0), '#f8f3e2'), C(at(cyl(0.1, 0.13, 0.75, 8), 0, 0.8, 0), '#eef0d8')];
    for (let i = 0; i < 6; i++) P.push(C(at(tor(0.125, 0.05, 8).rotateZ(0.25), 0, 0.5 + i * 0.115, 0), i % 2 ? '#f0c4aa' : '#b4432c'));
    for (let i = 0; i < 5; i++) P.push(C(new THREE.ConeGeometry(0.055, 0.5 + (i % 3) * 0.12, 4).translate(0, 0.28, 0).rotateZ(0.2 + (i % 2) * 0.3).rotateY(i * 1.257 + 0.3).translate(0, 1.12, 0), i % 2 ? '#4f9a3a' : '#6fb648'));
    P.push(C(at(bit(0.045), 0.15, 0.56, 0.1), '#2a1a10'), C(at(bit(0.045), -0.13, 0.8, 0.12), '#2a1a10'), C(at(bit(0.04), 0.06, 0.98, -0.15), '#2a1a10')); return fin(P, 0.4); },
  // arancina accarne: Palermo's round one, a wedge bitten out: saffron rice, ragù and peas
  accarne() { seed = 31; const r = 0.44, f0 = 4.5, half = () => new THREE.CircleGeometry(1, 7, Math.PI / 2, Math.PI);
    const face = s => { const F = [[r, '#c9781f'], [r * 0.9, '#f6d052'], [r * 0.5, '#8f3519']].map(([q, c], i) => { const g = half().scale(q, q, 1); if (s < 0) g.rotateX(Math.PI); return C(g.translate(0, 0, s * 0.004 * i), c); });
      F.push(C(at(bit(0.035), -0.13, 0.07, s * 0.012), '#5fa83a'), C(at(bit(0.035), -0.1, -0.1, s * 0.012), '#5fa83a')); return F; };
    const Q = [C(new THREE.SphereGeometry(r, 10, 7, 0, f0), '#dc8a26'), ...face(-1), ...face(1).map(g => g.rotateY(f0)), ...crumbs(6, r, r, r, 0, '#b3661a', 0.035, -1.25, 4.3), ...crumbs(4, r, r, r, 0, '#f0aa48', 0.03, -1.25, 4.3)];
    return fin([...plate(0.64), napkin(), mergeGeometries(Q).rotateY(2.75).translate(0, 0.5, 0)], 0.5); },
  // arancina abburru: the oval one, its end bitten off: white rice, besciamella and ham
  abburru() { seed = 33; const r = 0.33, t0 = 0.8, cy = r * Math.cos(t0), cr = r * Math.sin(t0);
    const Q = [C(new THREE.SphereGeometry(r, 10, 7, 0, 6.2832, t0, Math.PI - t0), '#e4a03c'), C(at(disc(cr), 0, cy, 0), '#c98a2c'), C(at(disc(cr * 0.88), 0, cy + 0.003, 0), '#f8eecb'), C(at(disc(cr * 0.52), 0.01, cy + 0.006, 0), '#fffdf2'),
      C(at(box(0.06, 0.012, 0.05), 0.04, cy + 0.012, 0.03), '#f08a8e'), C(at(box(0.05, 0.012, 0.06), -0.05, cy + 0.012, -0.02), '#f08a8e'), C(at(box(0.04, 0.012, 0.04), 0.02, cy + 0.012, -0.07), '#f08a8e'),
      ...crumbs(6, r, r, r, 0, '#bd7722', 0.035, 0, 6.283, -1.2, 1.8), ...crumbs(4, r, r, r, 0, '#f6c065', 0.03, 0, 6.283, -1.2, 1.8)];
    return fin([...plate(0.64), napkin(), mergeGeometries(Q).scale(1, 1.6, 1).rotateZ(-1.571 + 0.3).rotateY(0.05).translate(-0.08, 0.44, 0)], 0.5); },
  // babbaluci: a cup of small snails in their oil, garlic and parsley, and the toothpick to pull them out
  babbaluci() { seed = 41; const P = [C(at(cyl(0.44, 0.3, 0.46, 14), 0, 0.23, 0), '#f4efe2'), C(at(cyl(0.46, 0.46, 0.04, 14), 0, 0.46, 0), '#d8cdb4'), C(at(sph(0.42, 1, 0.5, 1), 0, 0.44, 0), '#7f8046')];
    // a shell: a flattened ball on edge, its coil drawn on both sides
    const shell = (c) => mergeGeometries([C(sph(0.115, 1, 1, 0.55), c), ...[1, -1].flatMap(q => [C(new THREE.CircleGeometry(0.075, 6).translate(0.01, 0, 0.058).rotateY(q > 0 ? 0 : Math.PI), '#8a6238'), C(new THREE.CircleGeometry(0.035, 4).translate(0.025, 0.01, 0.06).rotateY(q > 0 ? 0 : Math.PI), '#f1e6c4')])]);
    for (let i = 0; i < 6; i++) { const a = i === 0 ? 0 : i * 1.257 + rnd() * 0.3, d = i === 0 ? 0 : 0.25 + rnd() * 0.04, y = dome(0.46, 0.21, 0.42)(d) + 0.07;
      P.push(shell(i % 2 ? '#eadcb4' : '#d6c08c').rotateZ((rnd() - 0.5) * 0.9).rotateX((rnd() - 0.5) * 0.7).rotateY(i === 0 ? 0.6 : rnd() * 6.283).translate(Math.cos(a) * d, y + (i === 0 ? 0.03 : 0), Math.sin(a) * d)); }
    P.push(...scatter(2, 0.3, dome(0.5, 0.21, 0.42), () => bit(0.04, 1.4, 0.5, 1), '#3fa046'), C(at(cyl(0.012, 0.012, 0.5, 4).rotateZ(-0.6), 0.3, 0.75, 0.1), '#d9b77a')); return fin(P, 0.5); },
  // pasta cû fuinnu: a tin tray of baked anelletti, with the fork in it
  pastafuinnu() { seed = 51; const P = [C(new THREE.CylinderGeometry(0.74, 0.62, 0.24, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.68).translate(0, 0.12, 0), '#b9c0c6'), C(at(box(1.16, 0.03, 0.82), 0, 0.245, 0), '#e6eaec'),
      C(at(box(0.98, 0.05, 0.64), 0, 0.27, 0), '#c9541e'), C(at(sph(0.44, 1.05, 0.36, 0.7), 0, 0.27, 0), '#d8702a')];
    for (let i = 0; i < 8; i++) { const x = -0.33 + (i % 4) * 0.22 + (i > 3 ? 0.06 : 0), z = i > 3 ? 0.13 : -0.13; P.push(C(new THREE.TorusGeometry(0.075, 0.026, 3, 6).rotateX(Math.PI / 2 + (rnd() - 0.5) * 0.6).translate(x, dome(0.27, 0.16, 0.44)(Math.hypot(x, z / 0.7)) + 0.02, z + (rnd() - 0.5) * 0.06), i % 3 ? '#f6d270' : '#eebc50')); }
    P.push(...scatter(3, 0.36, 0.34, () => bit(0.05, 1.3, 0.5, 1), '#7a2e12'), ...scatter(3, 0.36, 0.34, () => bit(0.035), '#5fa83a'),
      C(box(0.05, 0.5, 0.015).translate(0, 0.25, 0).rotateZ(-0.5).translate(0.3, 0.36, -0.02), '#fbfbf6'), C(box(0.11, 0.14, 0.015).translate(0, -0.03, 0).rotateZ(-0.5).translate(0.3, 0.36, -0.02), '#fbfbf6')); return fin(P, 0.55); },
  // ascarettu: an ice lolly on its wooden stick
  ascarettu() { const sh = new THREE.Shape(); sh.moveTo(-0.2, 0); sh.lineTo(0.2, 0); sh.lineTo(0.25, 0.05); sh.lineTo(0.25, 0.6); sh.absarc(0, 0.6, 0.25, 0, Math.PI); sh.lineTo(-0.25, 0.05); sh.closePath();
    const P = [C(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 1, curveSegments: 5 }).translate(0, 0.42, -0.05), '#3fcfa2'), C(at(box(0.1, 0.48, 0.035), 0, 0.2, 0), '#dcbb80'), C(at(tube(0.05, 0.05, 0.035, 6).rotateX(Math.PI / 2), 0, -0.04, 0), '#dcbb80')];
    for (const x of [-0.12, 0.12]) for (const z of [-1, 1]) P.push(C(at(box(0.05, 0.52, 0.016), x, 0.76, z * 0.1), '#2aa882'));
    P.push(C(at(box(0.05, 0.28, 0.016), -0.215, 0.92, 0.1), '#c4f6e2'), C(at(bit(0.05, 1, 1.6, 1), 0.2, 0.36, 0), '#3fcfa2'), C(at(bit(0.03, 1, 1.4, 1), 0.2, 0.22, 0), '#3fcfa2')); const g = mergeGeometries(P).rotateZ(-0.22); return fin([g], 0.45, 1.5, true); },
  // azzusa: a small glass bottle of gazzosa, a lemon on the label, a crown cap
  azzusa() { const pts = [[0, 0], [0.19, 0], [0.21, 0.03], [0.21, 0.14], [0.217, 0.14], [0.217, 0.2], [0.217, 0.38], [0.217, 0.44], [0.21, 0.44], [0.21, 0.52], [0.19, 0.6], [0.11, 0.8], [0.085, 0.88], [0.08, 1.02], [0.098, 1.03], [0.098, 1.07], [0, 1.07]], m = pts.length - 1;
    const col = ['#9fd3c6', '#9fd3c6', '#c4ebe0', '#c4ebe0', '#2f9a4a', '#fbfbf2', '#f2d21e', '#c4ebe0', '#c4ebe0', '#c4ebe0', '#c4ebe0', '#dcf4ee', '#dcf4ee', '#e8c21e', '#e8c21e', '#f2d64a'];
    const P = [paint(lathe(pts, 10), (x, y, z, t) => col[(t % (2 * m)) >> 1])];
    for (const s of [1, -1]) P.push(C(new THREE.CircleGeometry(0.07, 6).translate(0, 0.29, 0.219).rotateY(s > 0 ? 0 : Math.PI), '#f2d21e'), C(new THREE.CircleGeometry(0.035, 3).translate(0.07, 0.34, 0.2195).rotateY(s > 0 ? 0 : Math.PI), '#2f9a4a'));
    P.push(C(at(bit(0.04), 0.2, 1.0, 0.1), '#ffffff'), C(at(bit(0.03), 0.27, 1.14, 0.02), '#ffffff'), C(at(bit(0.025), 0.2, 1.26, 0.08), '#ffffff')); return fin(P, 0.4, 1.5, true); },
  // café: an espresso in its cup, on the saucer, with the spoon and the sugar
  cafe() { const pts = [[0, 0.05], [0.13, 0.05], [0.15, 0.07], [0.25, 0.25], [0.3, 0.42], [0.275, 0.42], [0.27, 0.39], [0, 0.39]], m = pts.length - 1;
    const P = [...plate(0.58), paint(lathe(pts, 12), (x, y, z, t) => ((t % (2 * m)) >> 1) === 6 ? '#b47a38' : '#fbf8f0'), C(at(disc(0.13, 8), 0.03, 0.393, 0.02), '#5a3216'), C(at(disc(0.05, 6), -0.12, 0.394, -0.08), '#dcae68'),
      C(new THREE.TorusGeometry(0.1, 0.028, 4, 8, Math.PI).rotateZ(-Math.PI / 2).translate(0.27, 0.25, 0), '#fbf8f0'), C(at(box(0.36, 0.02, 0.045).rotateY(0.5), -0.26, 0.085, 0.36), '#b9c0c6'), C(at(bit(0.055, 1.3, 0.4, 1), -0.42, 0.09, 0.27), '#b9c0c6'),
      C(at(box(0.2, 0.03, 0.11).rotateY(-0.5), 0.2, 0.085, -0.4), '#fbfbf6'), C(at(box(0.06, 0.032, 0.112).rotateY(-0.5), 0.2, 0.085, -0.4), '#d8202c')];
    P.push(C(at(bit(0.04, 0.7, 2, 0.7), -0.04, 0.6, 0), '#f6f6f6'), C(at(bit(0.03, 0.7, 2, 0.7), 0.04, 0.77, 0.03), '#f6f6f6')); return fin(P, 0.5, 1.5, true); },
  // cicchetto killer: a small cut-crystal glass, thick bottom, filled to the rim line with amber
  cicchetto() { const pts = [[0, 0], [0.2, 0], [0.23, 0.03], [0.24, 0.16], [0.3, 0.62], [0.315, 0.74], [0.29, 0.74], [0.285, 0.64], [0, 0.64]], m = pts.length - 1;
    const P = [paint(lathe(pts, 8), (x, y, z, t) => { const j = (t % (2 * m)) >> 1, o = ((t / (2 * m)) | 0) % 2; return j === 7 ? '#e88a1a' : j === 3 ? (o ? '#d9780f' : '#f3a22a') : (o ? '#ffffff' : '#cfe6ee'); }, true)];
    for (let i = 0; i < 8; i++) for (const [y, rr, k] of [[0.28, 0.238, 0], [0.45, 0.258, 0]]) { const f = (i + 0.5 + k) * 0.7854; P.push(C(new THREE.ConeGeometry(0.07, 0.04, 4, 1, true).rotateX(Math.PI / 2).rotateY(f).translate(Math.sin(f) * rr, y, Math.cos(f) * rr), '#ffd27a')); }
    P.push(C(at(new THREE.OctahedronGeometry(0.05).scale(1, 2.2, 1), 0.3, 0.86, 0.12), '#ffffff'), C(at(new THREE.OctahedronGeometry(0.05).scale(2.2, 1, 1), 0.3, 0.86, 0.12), '#ffffff')); return fin(P, 0.5, 1.6, true); },
  // accendino si chiama Pietro: a throwaway lighter, pink, lit, the name written up both sides in marker
  accendino() { const txt = word('PIETRO', 0.1, 0.03).translate(-0.3275, -0.08, 0).rotateZ(Math.PI / 2).translate(0, 0.45, 0.104);
    const P = [C(at(box(0.42, 0.86, 0.2), 0, 0.43, 0), '#f0609c'), C(at(tube(0.1, 0.1, 0.86, 6), -0.21, 0.43, 0), '#f0609c'), C(at(tube(0.1, 0.1, 0.86, 6), 0.21, 0.43, 0), '#f0609c'), C(txt.clone(), '#1c1c20'), C(txt.rotateY(Math.PI), '#1c1c20'),
      C(at(box(0.36, 0.2, 0.19), -0.1, 0.96, 0), '#c6ccd2'), C(at(box(0.22, 0.1, 0.17), 0.19, 0.91, 0), '#1c1c20'), C(at(tube(0.07, 0.07, 0.16, 8).rotateX(Math.PI / 2), 0.05, 1.07, 0), '#5c6268'),
      C(at(lathe([[0, 0], [0.09, 0.08], [0.1, 0.18], [0.05, 0.36], [0, 0.5]], 7), -0.13, 1.06, 0), '#ffd83a'), C(at(bit(0.055, 1, 1.6, 1), -0.13, 1.2, 0), '#f07a1e')];
    return fin(P, 0.4, 1.3, true); },
  // rollò cû wurstel: a rope of rosticceria dough coiled round a wurstel, sesame on top, the wurstel out at both ends
  rollo() { seed = 61; const pts = [[0, -0.43]]; for (let i = 0; i <= 10; i++) pts.push([(i % 2 ? 0.22 : 0.17) * (i === 0 || i === 10 ? 0.75 : 1), -0.4 + i * 0.08]); pts.push([0, 0.43]);
    const m = pts.length - 1, body = paint(lathe(pts, 9), (x, y, z, t) => { const j = (t % (2 * m)) >> 1; return j === 0 || j === m - 1 ? '#c98632' : j % 2 ? '#e4a548' : '#a8641e'; });
    const q = body.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + 0.3 * q.getX(i));   // the coils run on a slant
    const Q = [body, C(tube(0.075, 0.075, 1.08, 7), '#d4604a'), C(at(bit(0.075), 0, 0.54, 0), '#c04e3c'), C(at(bit(0.075), 0, -0.54, 0), '#c04e3c')];
    for (let i = 0; i < 9; i++) { const y = -0.32 + i * 0.08, a = 1.571 + (rnd() - 0.5) * 1.6; Q.push(C(at(new THREE.TetrahedronGeometry(0.028), Math.sin(a) * 0.215, y + 0.3 * Math.sin(a) * 0.215, Math.cos(a) * 0.215), '#fbf3d8')); }
    return fin([...plate(0.64), napkin(), mergeGeometries(Q).rotateZ(Math.PI / 2 - 0.1).rotateY(0.25).translate(0, 0.3, 0)], 0.5); },
  // barchetta con salame: a plump parcel of dough on a board. A thick pale wall of soft bread all round; the two side flaps, golden and seeded, arch over the filling like a roof and cross at the ridge under a diamond of tomato; at each end the roof leaves a mouth open where the ham and two wurstel poke out over the lip
  barchetta() { seed = 63; const cap = (r, l) => lathe([[0, -l], [r * 0.85, -l + r * 0.6], [r, -l + r * 1.5], [r, l - r * 1.5], [r * 0.85, l - r * 0.6], [0, l]], 5).rotateZ(Math.PI / 2);
    const w = 0.6, h = 0.3, r = 0.22, hull = new THREE.Shape(); hull.moveTo(-w + r, -h); hull.lineTo(w - r, -h); hull.absarc(w - r, -h + r, r, -Math.PI / 2, 0); hull.lineTo(w, h - r); hull.absarc(w - r, h - r, r, 0, Math.PI / 2); hull.lineTo(-w + r, h); hull.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); hull.lineTo(-w, -h + r); hull.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
    const rise = z => 0.29 + 0.3 * Math.cos(Math.min(1, Math.abs(z) / 0.4) * Math.PI / 2) ** 0.7;
    // one flap: a sheet arched from the ridge down to the long side, between the two slanted edges that bound the mouths; top, underside and the two cut edges
    const wing = (q) => { const A = [-0.13 * q, -0.07 * q], A2 = [-0.52 * q, 0.36 * q], B = [0.13 * q, 0.07 * q], B2 = [0.4 * q, 0.36 * q], n = 5, V = [], col = [], c = new THREE.Color();
      const P = (e, i, d) => { const t = Math.min(1, i / (n - 1)), a = e ? B : A, a2 = e ? B2 : A2, x = a[0] + (a2[0] - a[0]) * t, z = a[1] + (a2[1] - a[1]) * t; return i === n ? [x + (e ? 0.07 : -0.07) * q, 0.16, (0.45 - d * 0.6) * q] : [x, rise(z) - d, z]; };
      const tri = (p0, p1, p2, up, hex) => { const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, f = nx * up[0] + ny * up[1] + nz * up[2] < 0; c.set(hex); for (const p of f ? [p0, p2, p1] : [p0, p1, p2]) { V.push(...p); col.push(c.r, c.g, c.b); } };
      for (let i = 0; i < n; i++) { const gold = ['#dc9a34', '#e6aa42', '#d08a2a', '#e2a23c'][(i + (q > 0 ? 0 : 2)) % 4], gold2 = ['#e6aa42', '#c9822a', '#e0a03a', '#d6922e'][(i + (q > 0 ? 1 : 3)) % 4];
        tri(P(0, i, 0), P(1, i, 0), P(1, i + 1, 0), [0, 1, 0], gold); tri(P(0, i, 0), P(1, i + 1, 0), P(0, i + 1, 0), [0, 1, 0], gold2);
        tri(P(0, i, 0.07), P(1, i, 0.07), P(1, i + 1, 0.07), [0, -1, 0], '#d9b070'); tri(P(0, i, 0.07), P(1, i + 1, 0.07), P(0, i + 1, 0.07), [0, -1, 0], '#d9b070');
        for (const e of [0, 1]) { const o = [(e ? 1 : -1) * q, 0.2, 0]; tri(P(e, i, 0), P(e, i + 1, 0), P(e, i + 1, 0.07), o, '#efd08e'); tri(P(e, i, 0), P(e, i + 1, 0.07), P(e, i, 0.07), o, '#efd08e'); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
    const ex = new THREE.ExtrudeGeometry(hull, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.1, bevelSegments: 1, curveSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 0.08, 0);
    const Q = [paint(ex, (x, y) => y > 0.07 ? '#f3dfb2' : '#dba659'), C(at(box(1.1, 0.03, 0.5), 0, 0.31, 0), '#f0a8a2'), wing(1), wing(-1)];
    for (const q of [-1, 1]) Q.push(C(at(bit(0.13, 1.4, 0.4, 1.5), q * 0.5, 0.34, 0), '#f8cdc6'),
      C(cap(0.09, 0.27).rotateZ(q * 0.06).rotateY(q * -0.12).translate(q * 0.4, 0.42, q * 0.09), '#c9634e'), C(cap(0.09, 0.25).rotateZ(q * 0.06).rotateY(q * 0.1).translate(q * 0.36, 0.43, q * -0.09), '#bd5844'));
    Q.push(C(at(tube(0.16, 0.18, 0.025, 4), 0, 0.59, 0), '#c62a1e'), C(at(disc(0.1, 4), 0, 0.604, 0), '#e2523a'));
    for (let i = 0; i < 30 && Q.length < 20; i++) { const x = (rnd() * 2 - 1) * 0.5, z = (rnd() * 2 - 1) * 0.34, az = Math.abs(z), k = az / 0.37; if (Math.abs(x) + az < 0.26 || Math.abs(x - (z > 0 ? -0.05 : 0.05)) > 0.1 + k * 0.34) continue; Q.push(C(at(new THREE.TetrahedronGeometry(0.027), x, rise(z) + 0.004, z), '#fbf0cc')); }
    return fin([paint(box(1.7, 0.06, 1.05).translate(0, 0.03, 0), (x, y, z, t) => y > 0.05 ? (t % 2 ? '#d8b88a' : '#d2b080') : '#b08a58').rotateY(0.12), mergeGeometries(Q).rotateY(-0.5).translate(0, 0.06, 0)], 0.5, 1.3); },
  // setteveli: a slice of the seven-layer cake, crunchy base, sponge, hazelnut and chocolate creams, mirror glaze, a hazelnut on top
  setteveli() { const R = 0.95, th = 0.8, sh = new THREE.Shape(); sh.moveTo(0, 0); for (let i = 0; i <= 4; i++) { const a = -th / 2 + th * i / 4; sh.lineTo(Math.cos(a) * R, Math.sin(a) * R); } sh.closePath();
    const lay = [['#9a6a34', 0.05], ['#3a2014', 0.07], ['#b98850', 0.09], ['#3a2014', 0.06], ['#6e4226', 0.09], ['#3a2014', 0.06], ['#e9d6ac', 0.07], ['#1c0e07', 0.035]], P = [...plate(0.7)]; let y = 0.05;
    for (const [c, h] of lay) { P.push(C(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(-0.56, y, 0), c)); y += h; }
    P.push(C(at(box(0.5, 0.008, 0.03).rotateY(0.25), 0.02, y + 0.004, -0.06), '#4a2e1e'), C(at(sph(0.07), 0.24, y + 0.06, 0.1), '#c8904a'), C(at(box(0.07, 0.008, 0.07).rotateY(0.6), 0.08, y + 0.005, 0.08), '#f2d21e'),
      C(at(box(0.4, 0.015, 0.035).rotateY(1.2), 0.05, 0.065, 0.56), '#b9c0c6'), C(at(box(0.12, 0.015, 0.1).rotateY(1.2), -0.04, 0.065, 0.34), '#b9c0c6')); return fin(P, 0.5); },
  // autista: the kiosk's glass of orange, lemon and seltz with the bicarbonate just in, foaming over the rim
  autista() { const pts = [[0, 0], [0.2, 0], [0.22, 0.03], [0.225, 0.1], [0.262, 0.6], [0.275, 0.78], [0.255, 0.78], [0.25, 0.74], [0, 0.74]], m = pts.length - 1, col = ['#e6f3f5', '#e6f3f5', '#e6f3f5', '#f5b43a', '#fff8e6', '#ffffff', '#ffffff', '#ffffff'];
    const P = [paint(lathe(pts, 10), (x, y, z, t) => { const j = (t % (2 * m)) >> 1; return j === 3 && ((t / (2 * m)) | 0) % 5 === 0 ? '#ffc95a' : col[j]; }), C(at(sph(0.27, 1, 0.55, 1), 0, 0.78, 0), '#ffffff')];
    for (const [x, y, z, r] of [[0.2, 0.84, 0.1, 0.1], [-0.16, 0.86, -0.12, 0.1], [0.02, 0.94, 0, 0.11], [0.27, 0.72, 0.1, 0.08], [0.275, 0.56, 0.11, 0.06], [0.27, 0.42, 0.12, 0.045], [-0.26, 0.74, -0.1, 0.06]]) P.push(C(at(bit(r), x, y, z), y > 0.8 ? '#fffdf4' : '#ffffff'));
    P.push(C(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(0.4).translate(-0.2, 0.84, 0.14), '#f6dc3a'), C(box(0.03, 0.75, 0.012).rotateZ(0.25).translate(-0.02, 0.9, -0.08), '#b9c0c6'),
      C(at(bit(0.03), 0.34, 1.0, 0), '#ffffff'), C(at(bit(0.022), 0.4, 1.12, 0.05), '#ffffff')); return fin(P, 0.45, 1.45, true); },
  // pizzetta ri Benny: small, thick and soft, tomato, a slice of cheese melted in the middle, oregano
  pizzetta() { seed = 71; const P = [...plate(0.64), napkin(), turn([[0, 0.06], [0.4, 0.06], [0.5, 0.1], [0.52, 0.17], [0.46, 0.22], [0.4, 0.19], [0, 0.19]], ['#c98a34', '#d99a3c', '#e0a548', '#e8b25a', '#d9963a', '#cf3b24']),
      C(at(disc(0.21, 7), 0.02, 0.195, -0.01), '#fbf6e4'), C(at(bit(0.13, 1.3, 0.22, 1), -0.05, 0.2, 0.05), '#fbf6e4'), C(at(bit(0.11, 1, 0.22, 1.4), 0.1, 0.2, -0.06), '#f4ecd0'), C(at(bit(0.08, 1.5, 0.15, 1), -0.24, 0.195, -0.16), '#b22a1a'), C(at(bit(0.07, 1, 0.15, 1.5), 0.26, 0.195, 0.14), '#b22a1a')];
    P.push(...scatter(6, 0.31, 0.224, () => new THREE.TetrahedronGeometry(0.046).scale(1.6,.38,.85).rotateY(rnd()*3), '#3f7a2e')); return fin(P, 0.5); },
  // sfinciuni: the long soft loaf with round corners, pale puffy sides, the top orange with tomato and breadcrumbs, one slice of tomato in the middle, oregano, on straw paper
  sfinciuni() { seed = 73; const w = 0.6, h = 0.27, r = 0.17, sh = new THREE.Shape(); sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.absarc(w - r, -h + r, r, -Math.PI / 2, 0); sh.lineTo(w, h - r); sh.absarc(w - r, h - r, r, 0, Math.PI / 2); sh.lineTo(-w + r, h); sh.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); sh.lineTo(-w, -h + r); sh.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
    const loaf = paint(new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 1, curveSegments: 3 }).rotateX(-Math.PI / 2).translate(0, 0.14, 0), (x, y, z) => y > 0.4 ? '#dc5c2c' : y > 0.35 ? '#cf4f24' : y > 0.14 ? '#f0d49a' : '#d9a45a');
    const P = [C(at(cyl(0.66, 0.61, 0.05, 20), 0, 0.025, 0), '#efe6d2'), C(at(box(1.15, 0.02, 0.85).rotateY(0.45), 0, 0.06, 0), '#dcc79c'), loaf, C(at(bit(0.2, 1.3, 0.12, 0.9), -0.34, 0.41, 0.02), '#c8481f'), C(at(bit(0.2, 1.2, 0.12, 0.9), 0.38, 0.41, -0.03), '#e8743a'),
      C(at(tube(0.2, 0.2, 0.03, 9), 0.02, 0.425, 0), '#d6362a'), C(at(disc(0.15, 9), 0.02, 0.442, 0), '#ee7458')];
    for (let i = 0; i < 5; i++) P.push(C(at(new THREE.TetrahedronGeometry(0.022), 0.02 + Math.cos(i * 1.257) * 0.08, 0.447, Math.sin(i * 1.257) * 0.08), '#f6d8a0'));
    P.push(...scatter(9, 0.24, 0.425, () => new THREE.TetrahedronGeometry(0.028), '#4a7a2e').map((g, i) => g.translate((i % 2 ? 0.3 : -0.3), 0, 0)), ...scatter(7, 0.24, 0.423, () => new THREE.TetrahedronGeometry(0.03), '#f0b860').map((g, i) => g.translate((i % 2 ? -0.28 : 0.3), 0, 0)));
    return fin([...P.slice(0, 2), mergeGeometries(P.slice(2)).rotateY(0.25)], 0.55); },
  // sticca ri stigghiuala: gut knotted in pale lumps along a steel skewer, browned and charred in patches, on straw paper with the lemon
  stigghiuala() { seed = 91; const Q = [C(tube(0.014, 0.014, 1.6, 4), '#c9ccd0')];
    for (let i = 0; i < 7; i++) { const y = -0.48 + i * 0.16; Q.push(C(at(new THREE.DodecahedronGeometry(0.135 + (i % 2) * 0.02).scale(1, 0.85, 1).rotateY(rnd() * 6.283).rotateX(rnd()), (rnd() - 0.5) * 0.06, y, (rnd() - 0.5) * 0.06), ['#efd0b0', '#e9c4a0', '#f3d9bf'][i % 3]));
      if (i < 6) { const a = rnd() * 6.283; Q.push(C(at(bit(0.075 + rnd() * 0.02), Math.cos(a) * 0.11, y + 0.08, Math.sin(a) * 0.11), i % 2 ? '#c98a4a' : '#a8682e')); } }
    return fin([C(at(cyl(0.64, 0.59, 0.05, 20), 0, 0.025, 0), '#efe6d2'), C(at(box(0.95, 0.02, 0.8).rotateY(0.5), 0, 0.06, 0), '#dcc79c'), lemon(0.3, 0.13, 0.36, 0.8), mergeGeometries(Q).rotateZ(Math.PI / 2 - 0.25).rotateY(0.3).translate(0, 0.32, 0)], 0.5); },
  // panino panelle e crocchè: the sesame bun open on its panelle and two crocchè
  panino() { seed = 75; return fin([...plate(0.66), napkin(), at(bunBottom(), 0, 0.07, 0), ...panelle(0.22), ...crocche(0.39), bunTop().rotateX(-0.33).translate(0, 0.43, -0.085)], 0.5); },
  // triplo panelle, crocchè e milinciani fritti: the same bun stacked three high, fried aubergine on top, a pick through it
  triplo() { seed = 77; const P = [...plate(0.66), napkin(), at(bunBottom(), 0, 0.07, 0), ...panelle(0.22), ...crocche(0.39)];
    for (let i = 0; i < 3; i++) { const x = -0.2 + i * 0.2, z = 0.1 + (i % 2) * 0.1, y = 0.5 + i * 0.012; P.push(C(at(tube(0.2, 0.2, 0.035, 8).rotateZ(0.12 * (i - 1)), x, y, z), '#4e2a3a'), C(at(disc(0.165, 8).rotateZ(0.12 * (i - 1)), x, y + 0.02, z), '#c9a654')); }
    P.push(bunTop(4).rotateX(-0.23).translate(0, 0.545, -0.06), C(at(cyl(0.012, 0.012, 0.5, 4), 0, 1.0, -0.05), '#d9b77a')); return fin(P, 0.5); },
  // pani câ mieusa: the bun heaped with slices of spleen, shreds of caciocavallo on top, the lemon beside
  mieusa() { seed = 79; const P = [...plate(0.66), napkin(), at(bunBottom(), 0, 0.07, 0), lemon(0.42, 0.13, 0.36, 0.8)];
    for (let i = 0; i < 6; i++) P.push(C(at(box(0.41, 0.044, 0.265).rotateY(rnd() * 3).rotateZ((rnd() - 0.5) * 0.3), (rnd() - 0.5) * 0.3, 0.22 + i * 0.034, 0.06 + (rnd() - 0.3) * 0.3), ['#5c3434', '#7a4a44', '#4a2a2c'][i % 3]));
    P.push(...scatter(7, 0.26, 0.42, () => box(0.21, 0.021, 0.04).rotateY(rnd() * 3), '#f6e6a0').map(g => g.translate(0, 0, 0.1)), bunTop().rotateX(-0.31).translate(0, 0.405, -0.09)); return fin(P, 0.5); },
  // iris fritta: the fried bun, flatter and darker than an arancina, bitten open on ricotta and chocolate drops
  iris() { seed = 81; const Q = [...bitten(0.44, 4.5, '#b8742a', '#9c5c1c', [[0.4, '#fbf6ea']], '#3a1e10'), ...crumbs(5, 0.44, 0.44, 0.44, 0, '#d39544', 0.03, -1.25, 4.3)];
    return fin([...plate(0.64), napkin(), mergeGeometries(Q).scale(1, 0.8, 1).rotateY(2.75).translate(0, 0.43, 0)], 0.5); },
  // brioscia cû tuppu: the brioche split on three scoops of gelato, its top with the tuppu leaning back
  brioscia() { const sc = (x, z, c) => C(at(new THREE.SphereGeometry(0.235, 8, 5), x, 0.36, z), c);
    const top = mergeGeometries([C(lathe([[0.5, 0], [0.5, 0.1], [0.38, 0.26], [0.16, 0.34], [0, 0.35]], 9), '#c07a2c'), C(new THREE.CircleGeometry(0.5, 9).rotateX(Math.PI / 2), '#f4e2b0'), C(at(sph(0.18, 1, 0.9, 1), 0, 0.42, 0), '#c8842f')]);
    return fin([...plate(0.66), at(turn([[0, 0], [0.38, 0], [0.5, 0.1], [0.5, 0.2], [0, 0.2]], ['#c98a34', '#d99a3c', '#d99a3c', '#f4e2b0'], 9), 0, 0.05, 0), sc(-0.22, 0.16, '#b7d48a'), sc(0.2, 0.2, '#f6a8ba'), sc(0, -0.12, '#fff0c4'), top.rotateX(-0.32).translate(0, 0.49, -0.12)], 0.5); },
  // cannualu câ ricutta: one big cannolo, the shell fried dark and blistered with its ends cut on the slant, ricotta bulging at both, candied orange on one, pistachio on the other, sugar along the top
  cannualu() { seed = 83; const slant = g => { const q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + 0.45 * q.getX(i)); return g; };
    const Q = [slant(paint(lathe([[0.17, -0.5], [0.22, -0.46], [0.23, -0.2], [0.23, 0.2], [0.22, 0.46], [0.17, 0.5]], 10), (x, y, z, t) => x > 0.2 ? '#ecd8b8' : (t * 7) % 4 === 0 ? '#bb7c38' : '#a5642a'))];
    for (const q of [1, -1]) Q.push(slant(C(lathe([[0.185, 0], [0.17, 0.06], [0.1, 0.11], [0, 0.13]], 8).rotateX(q > 0 ? 0 : Math.PI).translate(0, q * 0.46, 0), '#fbf8ee')));
    for (let i = 0; i < 6; i++) { const a = 0.6 + rnd() * 5, y = -0.38 + i * 0.15, x = Math.sin(a) * 0.225; Q.push(C(at(bit(0.045, 1, 1, 0.6).rotateY(a), x, y + 0.45 * x, Math.cos(a) * 0.225), i % 2 ? '#d9a45e' : '#9c5e22')); }
    Q.push(C(at(box(0.05, 0.24, 0.04).rotateZ(0.5), 0.1, 0.68, 0.05), '#f08a1e'), C(at(box(0.3, 0.012, 0.02).rotateZ(-0.42), 0, 0, 0.232), '#8f5620'));
    for (let i = 0; i < 6; i++) Q.push(C(at(new THREE.TetrahedronGeometry(0.035), Math.cos(i * 1.1) * 0.1 - 0.1, -0.57 - (i % 2) * 0.03, Math.sin(i * 1.1) * 0.1), i % 3 ? '#7ab83a' : '#5c9a2c'));
    return fin([...plate(0.66), napkin(), mergeGeometries(Q).rotateZ(Math.PI / 2 - 0.16).rotateY(-0.55).translate(0, 0.34, 0)], 0.5); },
  // Forst atturrunata: a brown longneck straight from the ice, frost on its shoulders, two ice cubes at its foot
  forst() { seed = 85; const b = '#6a3a14', d = '#4a260c', l = '#f4efe0', g = '#e8c21e';
    const P = [turn([[0, 0], [0.17, 0], [0.19, 0.03], [0.19, 0.18], [0.197, 0.18], [0.197, 0.46], [0.19, 0.46], [0.19, 0.56], [0.16, 0.68], [0.08, 0.9], [0.07, 1.1], [0.086, 1.11], [0.086, 1.15], [0, 1.15]], [d, d, b, l, l, l, b, b, b, b, g, g, g])];
    for (const q of [0, Math.PI]) P.push(C(new THREE.CircleGeometry(0.085, 3).rotateZ(Math.PI / 2).translate(0, 0.31, 0.199).rotateY(q), '#2f8a3e'), C(new THREE.CircleGeometry(0.03, 5).translate(0, 0.23, 0.2).rotateY(q), '#c8202e'));
    for (let i = 0; i < 7; i++) { const a = rnd() * 6.283, y = 0.56 + rnd() * 0.3, r = 0.19 - (y - 0.56) * 0.33; P.push(C(at(new THREE.TetrahedronGeometry(0.035), Math.cos(a) * r, y, Math.sin(a) * r), '#eef8ff')); }
    P.push(C(at(box(0.16, 0.16, 0.16).rotateY(0.5), 0.3, 0.08, 0.12), '#cfeaf6'), C(at(box(0.13, 0.13, 0.13).rotateY(-0.3).rotateZ(0.3), -0.28, 0.07, -0.1), '#e2f3fa')); return fin(P, 0.4, 1.45, true); },
  // Ceres con dita: the tall dark bottle with the long sloping shoulders, white label with a red band, gold foil over the neck and cap
  ceres() { const b = '#4f2a10', d = '#3a1c08', w = '#fbfbf6', r = '#c8202e', g = '#d9b23a', g2 = '#c29a2a';
    const P = [turn([[0, 0], [0.17, 0], [0.19, 0.03], [0.19, 0.12], [0.197, 0.12], [0.197, 0.38], [0.197, 0.47], [0.19, 0.47], [0.19, 0.5], [0.16, 0.66], [0.1, 0.86], [0.075, 1.0], [0.068, 1.16], [0.085, 1.17], [0.085, 1.22], [0, 1.22]], [d, d, b, w, w, r, b, b, b, b, g, g2, g, g, g])];
    for (const q of [0, Math.PI]) P.push(C(new THREE.CircleGeometry(0.06, 6).scale(1.3, 0.8, 1).translate(0, 0.23, 0.199).rotateY(q), g), C(new THREE.CircleGeometry(0.045, 6).translate(0, 0.94, 0.09).rotateY(q), w)); return fin(P, 0.4, 1.4, true); },
  // vinu ri paisi: a bare litre of red from the cask, corked, and the glass it is drunk from
  vinu() { const v = '#7a1822', v2 = '#952a36', e = '#cfe6dc', c = '#c8a06a', m = 10;
    const P = [paint(lathe([[0, 0], [0.2, 0], [0.22, 0.03], [0.22, 0.62], [0.2, 0.7], [0.1, 0.92], [0.08, 1.0], [0.08, 1.12], [0.096, 1.13], [0.096, 1.18], [0, 1.18]], 10), (x, y, z, t) => { const j = (t % (2 * m)) >> 1, o = ((t / (2 * m)) | 0) % 5 === 1; return j > 6 ? c : j === 6 ? e : o ? v2 : v; }),
      at(turn([[0, 0], [0.14, 0], [0.18, 0.32], [0.16, 0.32], [0.155, 0.2], [0, 0.2]], ['#aac8d9', '#bbdae4', '#ffffff', '#9daec2', v], 8), 0.44, 0, 0.1)]; return fin(P, 0.4, 1.4, true); },
  // Zibibbu: a slim bottle of golden sweet wine, cream label, and a bunch of its grapes
  zibibbu() { const v = '#e0a82a', l = '#f6efd8', k = '#8a6a1e';
    const P = [turn([[0, 0], [0.15, 0], [0.165, 0.03], [0.165, 0.2], [0.172, 0.2], [0.172, 0.5], [0.165, 0.5], [0.165, 0.66], [0.14, 0.78], [0.07, 1.0], [0.06, 1.2], [0.076, 1.21], [0.076, 1.27], [0, 1.27]], ['#c08a1c', '#c08a1c', v, l, l, l, v, v, v, k, k, '#c8a06a', '#c8a06a'])];
    for (const q of [0, Math.PI]) for (const [x, y] of [[-0.04, 0.38], [0.04, 0.38], [0, 0.31]]) P.push(C(new THREE.CircleGeometry(0.04, 6).translate(x, y, 0.174).rotateY(q), '#b9c84a'));
    for (const [x, y, z] of [[0.3, 0.08, 0.1], [0.42, 0.08, 0.06], [0.36, 0.08, 0.2], [0.36, 0.2, 0.12], [0.48, 0.08, 0.18], [0.44, 0.19, 0.14]]) P.push(C(at(bit(0.08), x, y, z), y > 0.1 ? '#d6e06a' : '#c2d052'));
    P.push(C(at(cyl(0.012, 0.012, 0.16, 4).rotateZ(0.5), 0.34, 0.32, 0.12), '#7a5a2a')); return fin(P, 0.4, 1.35, true); },
  // crocchè (the food hunt's own, not one of the 29): a heap of plump little ovals, golden, flecked with parsley, on paper with the lemon
  crocche() { seed = 95; const one = (c) => C(lathe([[0, -0.21], [0.085, -0.18], [0.12, -0.07], [0.12, 0.07], [0.085, 0.18], [0, 0.21]], 6).scale(1, 1, 0.88).rotateZ(Math.PI / 2), c), P = [...plate(0.66), napkin(), lemon(0.46, 0.13, 0.4, 0.8)];
    const put = [[-0.2, 0.19, -0.14, 0.3, 0], [0.2, 0.19, -0.16, -0.5, 0.05], [-0.22, 0.19, 0.16, -0.4, 0], [0.16, 0.19, 0.14, 0.7, -0.05], [-0.02, 0.37, -0.04, 1.2, 0.12], [0.04, 0.4, 0.14, -0.2, -0.2]];
    put.forEach(([x, y, z, ry, rz], i) => P.push(one(['#e6a93a', '#d9982e', '#efb84a'][i % 3]).scale(1.28, 1.28, 1.28).rotateZ(rz).rotateY(ry).translate(x * 1.28, 0.07 + (y - 0.07) * 1.28, z * 1.28)));
    for (const [x, y, z] of [[-0.03, 0.66, -0.03], [0.1, 0.68, 0.2], [-0.33, 0.39, 0.25], [0.3, 0.39, -0.15]]) P.push(C(at(new THREE.TetrahedronGeometry(0.028), x, y, z), '#3f7a2e')); return fin(P, 0.5); },
  // cassatina: the little round cassata in its pleated paper cup, green marzipan round the side, white icing over the top running down in drips, half a candied cherry, a strip of candied orange
  cassatina() { seed = 57; const P = [...plate(0.6), paint(lathe([[0.33, 0.05], [0.5, 0.2]], 14), (x, y, z, t) => (t >> 1) % 2 ? '#f6f0e2' : '#dcd2bc'),
      turn([[0, 0.07], [0.36, 0.07], [0.46, 0.22], [0.46, 0.38], [0.39, 0.52], [0.27, 0.6], [0, 0.63]], ['#7fb568', '#86bd6e', '#93c97a', '#a3d48a', '#aedb96', '#aedb96'], 12),
      turn([[0.33, 0.56], [0.29, 0.625], [0.16, 0.675], [0, 0.69]], ['#f3eee2', '#fbf7ee', '#ffffff'], 12)];
    for (const [a, d] of [[0.5, 0.11], [2.3, 0.08], [3.7, 0.12], [5.2, 0.07]]) P.push(C(at(bit(0.07, 1, d / 0.07, 0.6).rotateY(-a + Math.PI / 2), Math.cos(a) * 0.335, 0.57 - d * 0.35, Math.sin(a) * 0.335), '#f3eee2'));
    P.push(C(at(sph(0.14, 1, 0.75, 1), -0.03, 0.74, 0), '#d2142c'), C(at(bit(0.04), -0.08, 0.82, 0.06), '#f59aa4'), C(at(box(0.4, 0.045, 0.09).rotateZ(-0.12).rotateY(0.5), 0.16, 0.675, 0.14), '#f2a02a'));
    return fin(P, 0.5); },
};
// One shape for each of the things of the item system, by key: calia (Calia e simienza), pollanca, pizzetta (Pizzetta ri Benny), sfinciuni, stigghiuala (Sticca ri stigghiuala), mangiaebevi, panino (Panino panelle e crocchè),
// accarne and abburru (the two arancine), rollo (Rollò cû wurstel), barchetta (Barchetta con salame), babbaluci, mieusa (Pani câ mieusa), pastafuinnu (Pasta cû fuinnu), triplo, ascarettu, iris (Iris fritta), brioscia (Brioscia cû tuppu),
// cannualu (Cannualu câ ricutta), setteveli, azzusa, autista, cafe, forst (Forst atturrunata), vinu (Vinu ri paisi), zibibbu, ceres (Ceres con dita), cicchetto (Cicchetto killer), accendino (Accendino si chiama Pietro).
export const ITEM_ART = items;
// The food hunts draw the new shape wherever the item system has one for the same food (the arancina is Palermo's round one); every hunt food now has its new shape.
export const FOOD_ART = { ...foods, pizzette: items.pizzetta, arancine: items.accarne, panelle: items.panino, setteveli: items.setteveli, cannoli: items.cannualu, crocche: items.crocche, cassatine: items.cassatina, iris: items.iris, sfincioni: items.sfinciuni, meusa: items.mieusa, stigghiole: items.stigghiuala, brioche: items.brioscia };
