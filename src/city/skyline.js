// The tall thin things that stand over the outskirts and are seen from far (outskirts lane est, 12 Dec 2026): high-voltage pylons with their sagging lines, two brick chimneys, a water
// tower. The landmark models only exist at full detail (450 m), so a 30 m pylon would pop in at that distance; this layer is built once, a few draw calls for the whole map, drawn at
// any distance (the camera's far plane and the fog do the rest). Data and the sources looked at: src/city/skyline-data.js.
//   pylons    one InstancedMesh of ~34 triangles each: a tapered lattice body (4 alpha-tested faces) and three cross-arms each side; one LineSegments for all the conductors
//   chimneys  one merged mesh, a tapered 12-sided stack with a pale band and a dark cap, 88 triangles
//   towers    the mushroom tank, 132 triangles
// The ground under each foot is read when the tile it stands in reaches full detail (world.onTile), before that from the far grid; the legs reach 6 m under the foot, so a hill that
// differs from the far grid by a few metres does not show a gap.
import * as THREE from 'three';
import { skylineSolid, skylineMap } from './skyline-surfaces.js';
import { groundY } from '../core/core.js';
import { PYLONS, SPANS, CHIMNEYS, WATER_TOWERS } from './skyline-data.js';

const HEIGHT = [28, 38];            // by class: 150 kV, 220 kV (estimates, see the data file)
const ARMS = [0.70, 0.80, 0.90];    // cross-arm levels, fraction of the height
const T = 500;
const lattice = () => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.clearRect(0, 0, 64, 128);
  g.strokeStyle = '#fff'; g.lineWidth = 4;
  g.strokeRect(2, 0, 60, 128);                                                    // the two legs
  g.lineWidth = 4; for (let y = 0; y < 128; y += 32) { g.beginPath(); g.moveTo(2, y); g.lineTo(62, y + 32); g.moveTo(62, y); g.lineTo(2, y + 32); g.stroke(); g.beginPath(); g.moveTo(2, y); g.lineTo(62, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
};
// one pylon of height 1 (scaled by the instance): body faces then arms, UV 0..1 over the whole lattice picture
function pylonGeo() {
  const P = [], UV = [], IX = [];
  const quad = (a, b, c, d, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => { const n = P.length / 3; P.push(...a, ...b, ...c, ...d); UV.push(u0, v0, u1, v0, u1, v1, u0, v1); IX.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const b = 0.16, t = 0.016;   // half width at the foot and at the top, fraction of the height
  for (const [sx, sz, tx, tz] of [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]]) {   // four faces: foot corners, top corners
    const fx = sx * b, fz = sz * b, ax = tx * b, az = tz * b, gx = sx * t, gz = sz * t, hx = tx * t, hz = tz * t;
    quad([fx - ax, -0.2, fz - az], [fx + ax, -0.2, fz + az], [gx + hx, 1, gz + hz], [gx - hx, 1, gz - hz]);
  }
  for (const f of ARMS) for (const s of [-1, 1]) {                     // an arm: a long flat triangle-ish lattice plane in the x-y plane, 0.17 H out, 0.07 H deep
    const hw = b * (1 - f) + t * f;
    quad([s * hw, f - 0.035, 0], [s * 0.19, f - 0.012, 0], [s * 0.19, f + 0.012, 0], [s * hw, f + 0.035, 0], 0, 1, 0, 0.2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(IX); g.computeVertexNormals();
  return g;
}
// [top radius, base radius, height, sides, base Y, atlas Y at base/top, caps]
function stackGeo(h, r0, r1) {
  return skylineSolid([
    [r1, r0, h, 12, 0, 94, 2],
    [r1 * 1.25, r1 * 1.1, 1.1, 12, h - .95, 125, 122, true],
    [.05, .05, 3, 4, h + .1, 127, 127, true],
  ]);
}
function tankGeo(h, rs, rc) {
  return skylineSolid([
    [rs, rs * 1.15, h, 10, 0, 124, 98],
    [rc, rs * 1.1, 3, 14, h, 118, 105, true],
    [rc * .55, rc, 1, 14, h + 3, 125, 119, true],
  ]);
}

export function buildSkyline({ scene, world }) {
  const root = new THREE.Group(); root.name = 'skyline'; scene.add(root);
  const n = PYLONS.length / 3, X = new Float32Array(n), Z = new Float32Array(n), Y = new Float32Array(n), K = new Uint8Array(n), YAW = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = PYLONS[i * 3]; Z[i] = PYLONS[i * 3 + 1]; K[i] = PYLONS[i * 3 + 2]; }
  // line direction at each pylon: the mean of its spans' bearings (mod pi); the arms are across it
  { const sx = new Float32Array(n), sz = new Float32Array(n);
    for (let s = 0; s < SPANS.length; s += 3) { const a = SPANS[s], b = SPANS[s + 1]; let dx = X[b] - X[a], dz = Z[b] - Z[a]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const c2 = dx * dx - dz * dz, s2 = 2 * dx * dz; for (const i of [a, b]) { sx[i] += c2; sz[i] += s2; } }
    for (let i = 0; i < n; i++) { const ang = 0.5 * Math.atan2(sz[i], sx[i]); YAW[i] = -ang - Math.PI / 2;   // the span's bearing is atan2(dz, dx) in x/z; the arms run across it: rotation about y by -(ang + 90 deg) turns local +x onto the across direction
    } }
  const tileOf = new Map();   // "i,j" -> [pylon indices]
  for (let i = 0; i < n; i++) { const k = Math.floor(X[i] / T) + ',' + Math.floor(Z[i] / T); (tileOf.get(k) || tileOf.set(k, []).get(k)).push(i); }
  const mat = new THREE.MeshLambertMaterial({ map: lattice(), alphaTest: 0.45, side: THREE.DoubleSide, color: '#9fa6a8', fog: true });
  const mesh = new THREE.InstancedMesh(pylonGeo(), mat, n); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.name = 'pylons';
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#43474a', fog: true })); lines.frustumCulled = false; lines.name = 'pylon-lines';
  root.add(mesh, lines);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
  const heightOf = (i) => HEIGHT[K[i]];
  function place(i) { Q.setFromAxisAngle(UP, YAW[i]); const h = heightOf(i); M.compose(V.set(X[i], Y[i], Z[i]), Q, S.set(h, h, h)); mesh.setMatrixAt(i, M); }
  // conductors: per span, 3 or 6 sagging wires from arm tips; arm tip i at level f: (+-0.19 H across the line, f H up)
  const SEG = 8;
  function tip(i, level, side, out) { const h = heightOf(i), c = Math.cos(YAW[i]), s = Math.sin(YAW[i]); const u = side * 0.19 * h; out[0] = X[i] + u * c; out[1] = Y[i] + h * ARMS[level] - 1.6; out[2] = Z[i] - u * s; }   // (a 1.6 m insulator string hangs under the arm)
  const A = [0, 0, 0], B = [0, 0, 0];
  // Each wire needs SEG + 1 positions. Adjacent line segments share an
  // endpoint. Keep these buffers across terrain loads and only recompute
  // spans incident to a pylon whose ground height changed.
  const six = [[0, -1], [1, -1], [2, -1], [0, 1], [1, 1], [2, 1]];
  const three = [[0, 1], [1, -1], [2, 1]];
  const connected = Array.from({ length: n }, () => []);
  const offsets = [], indices = [], pending = new Set();
  let count = 0;
  for (let s = 0; s < SPANS.length; s += 3) {
    connected[SPANS[s]].push(s); connected[SPANS[s + 1]].push(s);
    offsets.push(count * 3);
    for (let i = 0; i < (SPANS[s + 2] >= 6 ? 6 : 3); i++) {
      for (let k = 0; k < SEG; k++) indices.push(count + k, count + k + 1);
      count += SEG + 1;
    }
  }
  const pos = new Float32Array(count * 3), attr = new THREE.BufferAttribute(pos, 3);
  lines.geometry.setAttribute('position', attr); lines.geometry.setIndex(indices);
  function wireSpan(s) {
    const a = SPANS[s], b = SPANS[s + 1];
    let o = offsets[s / 3];
    for (const [lv, sd] of (SPANS[s + 2] >= 6 ? six : three)) {
      tip(a, lv, sd, A); tip(b, lv, sd, B);
      const dx = B[0] - A[0], dz = B[2] - A[2], sag = Math.min((dx * dx + dz * dz) / 9000, 12);
      for (let k = 0; k <= SEG; k++) {
        const t = k / SEG;
        pos[o++] = A[0] + dx * t;
        pos[o++] = A[1] + (B[1] - A[1]) * t - 4 * sag * t * (1 - t);
        pos[o++] = A[2] + dz * t;
      }
    }
    return o - offsets[s / 3];
  }
  let dirty = false;
  const flush = () => {
    dirty = false;
    mesh.instanceMatrix.needsUpdate = true;
    for (const s of pending) attr.addUpdateRange(offsets[s / 3], wireSpan(s));
    pending.clear();
    attr.needsUpdate = true;
  };
  function ground(i) {
    const y = groundY(X[i], Z[i]) - .2;
    if (Math.abs(y - Y[i]) <= .25) return false;
    Y[i] = y;
    place(i);
    mesh.instanceMatrix.addUpdateRange(i * 16, 16);
    for (const s of connected[i]) pending.add(s);
    return true;
  }
  for (let i = 0; i < n; i++) { Y[i] = groundY(X[i], Z[i]) - 0.2; place(i); }
  mesh.instanceMatrix.needsUpdate = true;
  for (let s = 0; s < SPANS.length; s += 3) wireSpan(s);
  // chimneys and the water tower: one mesh each, re-seated like the pylons when their tile arrives
  const stacks = [];
  const solid = new THREE.MeshLambertMaterial({ map: skylineMap(), fog: true });
  const place2 = (list, mk) => list.map(([x, z, ...rest]) => { const m = new THREE.Mesh(mk(...rest), solid); m.position.set(x, groundY(x, z) - 0.5, z); m.castShadow = true; root.add(m); return { m, x, z }; });
  stacks.push(...place2(CHIMNEYS, (h, r0, r1) => stackGeo(h, r0, r1)), ...place2(WATER_TOWERS, (h, rs, rc) => tankGeo(h, rs, rc)));
  const unsub = world && world.onTile ? world.onTile((ev, t) => {
    if (ev !== 'full') return;
    let ch = false; for (const i of tileOf.get(t.i + ',' + t.j) || []) ch = ground(i) || ch;
    for (const s of stacks) if (Math.floor(s.x / T) === t.i && Math.floor(s.z / T) === t.j) s.m.position.y = groundY(s.x, s.z) - 0.5;
    if (ch && !dirty) { dirty = true; setTimeout(flush, 0); }
  }) : null;
  return { root, dispose() {
    if (unsub) unsub();
    scene.remove(root);
    for (const m of root.children) m.geometry.dispose();
    mesh.dispose(); mat.map.dispose(); mat.dispose();
    lines.material.dispose(); solid.map.dispose(); solid.dispose();
  } };
}
