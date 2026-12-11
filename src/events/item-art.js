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
function bake(g) { const n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < c.count; i++) { const d = n.getX(i) * L.x + n.getY(i) * L.y + n.getZ(i) * L.z, k = 0.62 + 0.46 * (d * 0.5 + 0.5); c.setXYZ(i, Math.min(1, c.getX(i) * k), Math.min(1, c.getY(i) * k), Math.min(1, c.getZ(i) * k)); } return g; }
function fin(P, lift = 0.62, k = 1.5) { const g = bake(mergeGeometries(P)); g.translate(0, lift, 0); g.scale(k, k, k); return g; }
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
export const FOOD_ART = foods;
export const leafArt = leaf;

// The twelve things of the item system that no hunt or errand had a shape for (the other twelve reuse the foods above and the pub stock of src/events/event-pubs.js). Same recipe and budget as the foods;
// where roundness is the point (the arancine, the bottle, the cups) the geometry is built straight from three with a few more sides than the capped helpers give. ITEM_ART[key]() returns a fresh geometry.
const ball = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
const tube = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s, 1);
// n crumbs on the upper part of an ellipsoid of half axes (ax, ay, az) centred at height cy
const crumbs = (n, ax, ay, az, cy, hex, r = 0.035) => { const out = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, e = -0.25 + rnd() * 1.2, ce = Math.cos(e); out.push(C(at(bit(r), ax * ce * Math.cos(a) * 0.97, cy + ay * Math.sin(e) * 0.97, az * ce * Math.sin(a) * 0.97), hex)); } return out; };
const napkin = (y = 0.06) => C(at(box(0.8, 0.02, 0.8).rotateY(0.6), 0, y, 0), '#fbf8f0');
const items = {
  // calia e simienza: a coppu of paper, point down, heaped with toasted chickpeas and pumpkin seeds
  calia() { seed = 21; const P = [C(new THREE.ConeGeometry(0.42, 1.0, 9, 1, true).rotateX(Math.PI).translate(0, 0.5, 0), '#e9dcc0'), C(at(tor(0.42, 0.025, 9), 0, 1.0, 0), '#cdbd98'),
      C(new THREE.ConeGeometry(0.3, 0.5, 3, 1, true).scale(1, 1, 0.25).translate(0, 1.2, -0.36), '#e0d2b2'), C(at(sph(0.4, 1, 0.5, 1), 0, 0.98, 0), '#c99a44')];
    P.push(...scatter(7, 0.3, dome(0.98, 0.2, 0.4), () => bit(0.07), '#e6c170'), ...scatter(4, 0.3, dome(1.0, 0.2, 0.4), () => bit(0.065), '#b98432'), ...scatter(6, 0.3, dome(1.02, 0.2, 0.4), () => bit(0.07, 1.5, 0.4, 0.8), '#f8f3e0'));
    const g = mergeGeometries(P).rotateZ(-0.2); return fin([g], 0.45); },
  // pollanca: a boiled cob, its husk pulled back
  pollanca() { const P = [...plate(0.66)], Q = [C(tube(0.15, 0.21, 0.9, 9), '#f4c832'), C(at(sph(0.15, 1, 0.9, 1), 0, 0.45, 0), '#f4c832'), C(at(tube(0.06, 0.07, 0.3, 6), 0, -0.6, 0), '#a9bf68')];
    for (let i = 0; i < 5; i++) Q.push(C(at(tor(0.208 - i * 0.012, 0.022, 9), 0, -0.34 + i * 0.17, 0), '#d39a18'));
    for (let i = 0; i < 4; i++) Q.push(C(new THREE.ConeGeometry(0.13, 0.6, 4).scale(1, 1, 0.3).translate(0, -0.3, 0).rotateX(0.75).translate(0, -0.45, 0).rotateY(i * 1.571 + 0.5), '#b9d27c'));
    P.push(mergeGeometries(Q).scale(0.82, 0.82, 0.82).rotateZ(-1.15).translate(-0.02, 0.36, 0)); return fin(P, 0.5); },
  // mangia e bevi: a spring onion wound in pancetta off the stigghiularu's grill, on the stigghiola's stick and stand
  mangiaebevi() { const P = [C(at(cyl(0.45, 0.4, 0.07, 14), 0, 0.035, 0), '#6a5a48'), C(at(cyl(0.025, 0.025, 0.3, 6), 0, 0.15, 0), '#b88a50'), C(at(sph(0.19, 1, 1.05, 1), 0, 0.33, 0), '#f6f1de'), C(at(cyl(0.11, 0.13, 0.62, 8), 0, 0.72, 0), '#e9c2a4')];
    for (let i = 0; i < 4; i++) P.push(C(at(tor(0.135, 0.06, 8).rotateZ(0.22), 0, 0.5 + i * 0.15, 0), i % 2 ? '#c8553a' : '#a8402c'));
    for (let i = 0; i < 4; i++) P.push(C(new THREE.ConeGeometry(0.06, 0.55, 5).translate(0, 0.27, 0).rotateZ(0.32 + (i % 2) * 0.15).rotateY(i * 1.571 + 0.3).translate(0, 1.0, 0), i % 2 ? '#4f9a3a' : '#6fb648'));
    P.push(C(at(bit(0.045), 0.15, 0.58, 0.1), '#2a1a10'), C(at(bit(0.045), -0.13, 0.86, 0.12), '#2a1a10')); return fin(P, 0.4); },
  // arancina accarne: Palermo's round one
  accarne() { seed = 31; const P = [...plate(0.64), napkin(), C(at(ball(0.44), 0, 0.5, 0), '#dc8a26')];
    P.push(...crumbs(8, 0.44, 0.44, 0.44, 0.5, '#b3661a'), ...crumbs(5, 0.44, 0.44, 0.44, 0.5, '#f0aa48', 0.03)); return fin(P, 0.5); },
  // arancina abburru: the oval one
  abburru() { seed = 33; const Q = [C(ball(0.31).scale(1.6, 1, 1), '#e4a03c'), ...crumbs(8, 0.5, 0.31, 0.31, 0, '#bd7722'), ...crumbs(5, 0.5, 0.31, 0.31, 0, '#f6c065', 0.03)];
    return fin([...plate(0.64), napkin(), mergeGeometries(Q).rotateZ(0.16).rotateY(0.5).translate(0, 0.39, 0)], 0.5); },
  // babbaluci: a cup of small snails with garlic and parsley, and the toothpick to pull them out
  babbaluci() { seed = 41; const P = [C(at(cyl(0.44, 0.3, 0.46, 14), 0, 0.23, 0), '#f4efe2'), C(at(tor(0.44, 0.03, 14), 0, 0.46, 0), '#d8cdb4'), C(at(sph(0.42, 1, 0.5, 1), 0, 0.44, 0), '#b89a68')];
    for (let i = 0; i < 8; i++) { const a = i === 0 ? 0 : i * 0.785 + rnd(), d = i === 0 ? 0 : 0.2 + rnd() * 0.1, y = dome(0.46, 0.21, 0.42)(d) + 0.03, x = Math.cos(a) * d, z = Math.sin(a) * d, t = rnd() * 6.283;
      P.push(C(at(bit(0.105, 1, 0.8, 1).rotateY(t), x, y, z), i % 3 ? '#cdb888' : '#a98a58'), C(at(bit(0.06), x + Math.cos(t) * 0.05, y + 0.05, z + Math.sin(t) * 0.05), '#4a3420')); }
    P.push(...scatter(3, 0.3, dome(0.5, 0.21, 0.42), () => bit(0.04, 1.4, 0.5, 1), '#2f8f3a'), C(at(cyl(0.012, 0.012, 0.5, 4).rotateZ(-0.6), 0.3, 0.75, 0.1), '#d9b77a')); return fin(P, 0.5); },
  // pasta cû fuinnu: a tin tray of baked anelletti
  pastafuinnu() { seed = 51; const P = [C(new THREE.CylinderGeometry(0.74, 0.62, 0.24, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.68).translate(0, 0.12, 0), '#b9c0c6'), C(at(box(1.16, 0.03, 0.82), 0, 0.245, 0), '#e6eaec'),
      C(at(box(0.98, 0.05, 0.64), 0, 0.27, 0), '#cf5f24'), C(at(sph(0.42, 1.05, 0.3, 0.7), 0, 0.27, 0), '#d8742a')];
    for (let i = 0; i < 7; i++) { const x = -0.36 + (i % 4) * 0.24 + (i > 3 ? 0.12 : 0), z = i > 3 ? 0.14 : -0.12; P.push(C(new THREE.TorusGeometry(0.07, 0.024, 3, 6).rotateX(Math.PI / 2 + (rnd() - 0.5) * 0.5).translate(x, dome(0.27, 0.126, 0.42)(Math.hypot(x, z / 0.7)) + 0.02, z + (rnd() - 0.5) * 0.06), '#f4cf6a')); }
    P.push(...scatter(3, 0.34, 0.33, () => bit(0.05, 1.3, 0.5, 1), '#7a2e12'), ...scatter(3, 0.34, 0.33, () => bit(0.035), '#5fa83a')); return fin(P, 0.55); },
  // ascarettu: an ice lolly on its wooden stick
  ascarettu() { const P = [C(at(box(0.1, 0.5, 0.035), 0, 0.2, 0), '#dcbb80'), C(at(box(0.52, 0.62, 0.2), 0, 0.72, 0), '#3fcfa2'), C(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 1.03, 0), '#3fcfa2')];
    for (const x of [-0.13, 0.13]) for (const z of [-1, 1]) P.push(C(at(box(0.05, 0.56, 0.02), x, 0.74, z * 0.105), '#2aa882'));
    P.push(C(at(box(0.06, 0.3, 0.02), -0.2, 0.9, 0.107), '#c4f6e2'), C(at(bit(0.045, 1, 1.5, 1), 0.2, 0.36, 0), '#3fcfa2')); const g = mergeGeometries(P).rotateZ(-0.22); return fin([g], 0.45); },
  // azzusa: a small glass bottle of gazzosa with a crown cap
  azzusa() { const P = [C(at(tube(0.21, 0.21, 0.6), 0, 0.3, 0), '#c4ebe0'), C(at(tube(0.215, 0.215, 0.26), 0, 0.3, 0), '#fbfbf2'), C(at(tube(0.218, 0.218, 0.06), 0, 0.36, 0), '#2f9a4a'), C(at(tube(0.218, 0.218, 0.04), 0, 0.2, 0), '#f2d21e'),
      C(at(tube(0.085, 0.21, 0.24), 0, 0.72, 0), '#c4ebe0'), C(at(tube(0.075, 0.085, 0.22), 0, 0.95, 0), '#c4ebe0'), C(at(tube(0.1, 0.1, 0.06), 0, 1.08, 0), '#e8c21e'), C(at(tube(0.2, 0.2, 0.03), 0, 0.02, 0), '#8fcbbc')];
    P.push(C(at(bit(0.04), 0.2, 1.0, 0.1), '#ffffff'), C(at(bit(0.03), 0.27, 1.14, 0.02), '#ffffff'), C(at(bit(0.025), 0.2, 1.26, 0.08), '#ffffff')); return fin(P, 0.4); },
  // café: an espresso in its cup, on the saucer, with the spoon
  cafe() { const P = [...plate(0.56), C(at(tube(0.31, 0.2, 0.36, 12), 0, 0.25, 0), '#fbf8f0'), C(at(tube(0.27, 0.27, 0.02, 12), 0, 0.435, 0), '#9a6430'), C(at(tube(0.15, 0.15, 0.02, 10), 0.02, 0.44, 0.02), '#3a1e10'),
      C(new THREE.TorusGeometry(0.11, 0.03, 4, 8, Math.PI).rotateZ(-Math.PI / 2).translate(0.29, 0.26, 0), '#fbf8f0'), C(at(box(0.36, 0.02, 0.045).rotateY(0.5), -0.28, 0.085, 0.34), '#b9c0c6'), C(at(bit(0.055, 1.3, 0.4, 1), -0.44, 0.09, 0.25), '#b9c0c6')];
    P.push(C(at(bit(0.05, 0.7, 1.8, 0.7), -0.05, 0.62, 0), '#ffffff'), C(at(bit(0.04, 0.7, 1.8, 0.7), 0.05, 0.8, 0.03), '#ffffff')); return fin(P, 0.5); },
  // cicchetto killer: a shot glass, thick bottom, red under amber
  cicchetto() { const P = [C(at(tube(0.24, 0.21, 0.14, 12), 0, 0.07, 0), '#eef6f8'), C(at(tube(0.275, 0.24, 0.2, 12), 0, 0.24, 0), '#d8281c'), C(at(tube(0.31, 0.275, 0.2, 12), 0, 0.44, 0), '#f0961e'), C(at(tube(0.33, 0.31, 0.12, 12), 0, 0.6, 0), '#dceef2'),
      C(at(tube(0.3, 0.3, 0.02, 12), 0, 0.655, 0), '#f6b23a'), C(at(new THREE.TorusGeometry(0.33, 0.018, 3, 12).rotateX(Math.PI / 2), 0, 0.66, 0), '#ffffff')];
    return fin(P, 0.5, 1.7); },
  // accendino si chiama Pietro: a throwaway lighter, pink and black, lit
  accendino() { const P = [C(at(tube(0.2, 0.2, 0.72, 10).scale(1, 1, 0.62), 0, 0.36, 0), '#f0609c'), C(at(tube(0.205, 0.205, 0.08, 10).scale(1, 1, 0.62), 0, 0.04, 0), '#1c1c20'), C(at(tube(0.17, 0.19, 0.2, 10).scale(1, 1, 0.62), -0.03, 0.82, 0), '#c6ccd2'),
      C(at(box(0.16, 0.1, 0.16), 0.13, 0.78, 0), '#1c1c20'), C(at(tube(0.07, 0.07, 0.14, 8).rotateX(Math.PI / 2), 0.02, 0.93, 0), '#5c6268'),
      C(new THREE.ConeGeometry(0.1, 0.36, 7).translate(-0.1, 1.14, 0), '#ffd83a'), C(at(sph(0.1, 1, 0.9, 1), -0.1, 0.99, 0), '#ffd83a'), C(at(bit(0.055, 1, 1.5, 1), -0.1, 1.0, 0), '#f07a1e')];
    return fin(P, 0.4); },
};
export const ITEM_ART = items;
