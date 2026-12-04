// Geometry baker for the vehicle models (src/vehicles/vehicle-models.js). Owned by the driving work.
// Builders add primitives in car-frame coordinates (origin on the ground under the middle of the vehicle, +z forward,
// +x left, y up) to named groups; every primitive is baked (transform applied) and merged into one geometry per material per
// group when the template is finished. So a vehicle is a handful of draw calls no matter how many parts it has, and the
// merged geometry is shared by every instance (the local car and all remote players with the same look).
import * as THREE from 'three';

export const PI = Math.PI, TAU = PI * 2;

// ---------- primitive geometries (cached, never mutated: the kit writes final buffers directly) ----------
const gc = new Map();
const G = (k, f) => { let g = gc.get(k); if (!g) gc.set(k, g = f()); return g; };
export const box = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const cyl = (r0, r1, h, s = 12, open = false, a0 = 0, a1 = TAU) => G(`c${r0},${r1},${h},${s},${open},${a0},${a1}`, () => new THREE.CylinderGeometry(r0, r1, h, s, 1, open, a0, a1));
// cylinder along x (wheels, axles, handlebars)
export const cylX = (r0, r1, len, s = 12, open = false, a0 = 0, a1 = TAU) => G(`cx${r0},${r1},${len},${s},${open},${a0},${a1}`, () => cyl(r0, r1, len, s, open, a0, a1).clone().rotateZ(PI / 2));
// Rounded tire section for the baked player-vehicle wheel templates. Its
// inner edge is hidden under the existing rim and its axle remains on X.
export const bikeTyre = (r, width, segments = 14) => G(`bt${r},${width},${segments}`, () => {
  const half = width * 0.5;
  const profile = [[0.70, -0.82], [0.83, -1], [0.94, -0.9], [0.985, -0.65],
    [1, 0], [0.985, 0.65], [0.94, 0.9], [0.83, 1], [0.70, 0.82]]
    .map(([radius, axial]) => new THREE.Vector2(r * radius, half * axial));
  return new THREE.LatheGeometry(profile, segments).rotateZ(PI / 2);
});
// cylinder along z (exhausts, lamps)
export const cylZ = (r0, r1, len, s = 12, open = false) => G(`cz${r0},${r1},${len},${s},${open}`, () => cyl(r0, r1, len, s, open).clone().rotateX(PI / 2));
export const sph = (r, ws = 10, hs = 8) => G(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
export const tor = (R, r, rs = 6, ts = 16, arc = TAU) => G(`t${R},${r},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(R, r, rs, ts, arc));
export const plane = (w, h) => G(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h));

// Hexahedron from 8 corners (bottom ring 0..3, top ring 4..7 in the same order); flat normals, outward-facing whatever the order.
export function hexa(P) {
  const c = [0, 1, 2].map(k => P.reduce((s, q) => s + q[k], 0) / 8), pos = [], nor = [], uv = [];
  for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
    let vs = f.map(i => P[i]);
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < 4; i++) { const a = vs[i], b = vs[(i + 1) % 4]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const m = vs[0];
    if (nx * (m[0] - c[0]) + ny * (m[1] - c[1]) + nz * (m[2] - c[2]) < 0) { vs = vs.slice().reverse(); nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...vs[i]); nor.push(nx, ny, nz); uv.push(...uvs[i]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
// Box-like solid between a bottom rectangle r = [x0, x1, z0, z1] at y0 and a top rectangle s at y1 (hoods, cabins, cowls).
export const prism = (r, y0, s, y1) => hexa([[r[0], y0, r[2]], [r[1], y0, r[2]], [r[1], y0, r[3]], [r[0], y0, r[3]], [s[0], y1, s[2]], [s[1], y1, s[2]], [s[1], y1, s[3]], [s[0], y1, s[3]]]);

// Copy each transformed primitive directly into the final non-indexed batch.
function bakePieces(materials, palette = false) {
  let count = 0;
  for (const { pieces } of materials) for (const piece of pieces) count += piece.count;
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
  const surface = new Float32Array(count * (palette ? 1 : 2));
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  let offset = 0;
  for (const { pieces, slot } of materials) for (const { geometry, matrix, start, count } of pieces) {
    const { index, attributes: { position, normal: sourceNormal, uv } } = geometry;
    normalMatrix.getNormalMatrix(matrix);
    for (let i = start, end = start + count; i < end; i++, offset++) {
      const vertex = index ? index.getX(i) : i;
      point.fromBufferAttribute(position, vertex).applyMatrix4(matrix).toArray(positions, offset * 3);
      normal.fromBufferAttribute(sourceNormal, vertex).applyNormalMatrix(normalMatrix).toArray(normals, offset * 3);
      if (palette) surface[offset] = slot;
      else { surface[offset * 2] = uv.getX(vertex); surface[offset * 2 + 1] = uv.getY(vertex); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute(palette ? 'aPal' : 'uv', new THREE.BufferAttribute(surface, palette ? 1 : 2));
  if (materials.length === 1 && materials[0].pieces.length === 1) {
    const [{ geometry: source, whole }] = materials[0].pieces;
    if (whole) for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  }
  return geometry;
}

const _T = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _V = new THREE.Vector3(), _S = new THREE.Vector3(), _D = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1), _Y = new THREE.Vector3(0, 1, 0);

// Strip stage of a material: 0 stays on a stripped vehicle (frame, wheels), 1 vanishes when the ZEN strips it (see vehicle-events.js).
export const MAT_STAGE = new Map();

export class Kit {
  // s: uniform scale applied to everything added (a smaller variant of a model)
  constructor(s = 1) { this.s = s; this.g = {}; this.wheels = []; this.spec = {}; this.anims = []; this.stage = null; }
  group(name, origin) { this.g[name] = { o: origin, b: new Map() }; return this; }
  // The matrix belongs to this part; all callers construct it for this placement.
  addM(name, material, geometry, matrix) {
    const base = this.g[name], skip = name === 'sub' || name === 'cone';
    if (!base) throw new Error('no group ' + name);
    if (this.s !== 1) matrix.premultiply(_T.makeScale(this.s, this.s, this.s));
    matrix.premultiply(_T.makeTranslation(-base.o[0], -base.o[1], -base.o[2]));
    const add = (mat, start, count, whole) => {
      const stage = skip ? 0 : (this.stage ?? (MAT_STAGE.get(mat) || 0));
      const key = name + '#' + stage;
      const group = stage ? this.g[key] || (this.g[key] = { o: base.o, b: new Map() }) : base;
      let pieces = group.b.get(mat);
      if (!pieces) group.b.set(mat, pieces = []);
      pieces.push({ geometry, matrix, start, count, whole });
    };
    if (Array.isArray(material)) {
      for (const group of geometry.groups) add(material[group.materialIndex], group.start, group.count, false);
    } else add(material, 0, geometry.index?.count ?? geometry.attributes.position.count, true);
  }
  // ops bound to a group, optionally inside a parent transform (x, y, z, rx, ry, rz): a sub-assembly such as the windscreen
  on(name, px = 0, py = 0, pz = 0, prx = 0, pry = 0, prz = 0) {
    // the handlebar group is drawn in its own frame (0,0,0 = the middle of the bar, which turns with the steering): lift it onto the bar position
    // so the group origin that addM() subtracts cancels out (without this the whole bar assembly sat 1 m below the vehicle)
    if (name === 'bar' && this.g.bar && !px && !py && !pz) { const o = this.g.bar.o, k = 1 / this.s; px = o[0] * k; py = o[1] * k; pz = o[2] * k; }
    return this.onM(name, new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(prx, pry, prz)), new THREE.Vector3(1, 1, 1)));
  }
  onM(name, parent) {
    const kit = this;
    return {
      add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        const m = new THREE.Matrix4().compose(_V.set(x, y, z), _Q.setFromEuler(_E.set(rx, ry, rz)), _S.set(sx, sy, sz));
        kit.addM(name, mat, geo, m.premultiply(parent));
      },
      // box from a to b (w across, h the other way), e.g. a frame member or a limb
      limb(mat, a, b, w, h = w) {
        _D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _D.length(); if (len < 1e-5) return;
        _Q.setFromUnitVectors(_Z, _D.multiplyScalar(1 / len));
        const m = new THREE.Matrix4().compose(_V.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _Q, _S.set(1, 1, 1));
        kit.addM(name, mat, box(w, h, len), m.premultiply(parent));
      },
      // cylinder from a to b (r at b, r2 at a)
      tube(mat, a, b, r, seg = 6, r2 = r) {
        _D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _D.length(); if (len < 1e-5) return;
        _Q.setFromUnitVectors(_Y, _D.multiplyScalar(1 / len));
        const m = new THREE.Matrix4().compose(_V.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _Q, _S.set(1, 1, 1));
        kit.addM(name, mat, cyl(r, r2, len, seg), m.premultiply(parent));
      },
      child(x, y, z, rx = 0, ry = 0, rz = 0) {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
        return kit.onM(name, m.premultiply(parent));
      },
    };
  }
  // An animated limb (a horse's leg, tail, head): its own group pivoting at origin. a = { mode: 'rot' | 'bob', amp, phase, bias, freq, axis }.
  anim(name, origin, a) {
    const o = [origin[0] * this.s, origin[1] * this.s, origin[2] * this.s];
    this.group('a:' + name, o); this.anims.push({ name, origin: o, ...a });
    return this.on('a:' + name, origin[0], origin[1], origin[2]);
  }
  // A wheel: a pivot group (steering, fork, fender), a spin group (tyre, rim) and a spinner group (free-spinning rim blades).
  wheel(x, y, z, r, w, front) {
    const i = this.wheels.length, s = this.s, c = [x * s, y * s, z * s];
    this.group('w' + i, c).group('w' + i + 's', c).group('w' + i + 'x', c);
    this.wheels.push({ x: c[0], y: c[1], z: c[2], r: r * s, w: w * s, front: !!front });
    // coordinates for these groups are given in the wheel's own frame, (0,0,0) = the axle
    const local = n => this.on(n, x, y, z);
    return { i, p: local('w' + i), s: local('w' + i + 's'), x: local('w' + i + 'x'), r, w, front: !!front, cx: x, cy: y, cz: z };
  }
  // Palette-compatible materials share a batch per shadow class.
  finish(usePalette, palette) {
    const out = {}, slots = new Map();
    for (const name in this.g) {
      const list = [], byShadow = [[], []];
      for (const [mat, pieces] of this.g[name].b) {
        const shadow = !mat.transparent && !mat.userData?.noShadow;
        if (usePalette?.(mat)) {
          let slot = slots.get(mat);
          if (slot === undefined) { slot = palette.push(mat) - 1; slots.set(mat, slot); }
          byShadow[shadow ? 0 : 1].push({ pieces, slot });
        } else list.push({ mat, geom: bakePieces([{ pieces }]), shadow });
      }
      for (const [i, batch] of byShadow.entries()) {
        if (batch.length) list.push({ mat: null, geom: bakePieces(batch, true), shadow: i === 0, pal: true });
      }
      out[name] = list;
    }
    return out;
  }
}
