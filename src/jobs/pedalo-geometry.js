// Mondello pedal boats. Local +z is the bow, y=0 is the water. The same
// instanced material tints selected mouldings, leaving the trim white.
import * as THREE from 'three';

const WHITE = '#fffdf6', DARK = '#2a3037', STEEL = '#acb9bc';

// Sections are counterclockwise as seen from the bow, ordered stern to bow.
// Preserve the outer contours and give the raised rub rail its own colour.
function batch() {
  const p = [], n = [], c = [], t = [], idx = [], color = new THREE.Color();
  const vertex = (x, y, z, nx, ny, nz, col, tint) => {
    p.push(x, y, z); n.push(nx, ny, nz); color.set(col);
    c.push(Math.round(255 * color.r), Math.round(255 * color.g), Math.round(255 * color.b));
    t.push(tint);
  };
  const face = (a, b, d, e) => idx.push(a, b, d, a, d, e);
  function sweep(x, profile, rows, col) {
    const start = p.length / 3, count = profile.length;
    rows.forEach(([z, y, w, h], r) => {
      profile.forEach(([a, b, tint], j) => {
        const i = p.length / 3, next = j + 1 === count ? i - j : i + 1;
        vertex(x + a * w, y + b * h, z, 0, 0, 0, tint ? col : WHITE, tint);
        if (r) face(i - count, next - count, next, i);
      });
    });
    const last = start + count * (rows.length - 1);
    for (let j = 1; j < count - 1; j++) idx.push(start, start + j + 1, start + j, last, last + j, last + j + 1);
  }
  // Bevelled float and buoy sections are smoothed together before the hard
  // edged parts are appended. The index keeps the trim seam watertight.
  function smooth() {
    const g = new THREE.BufferGeometry();
    g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    n.length = 0; n.push(...g.attributes.normal.array); g.dispose();
  }
  const scale = new THREE.Vector3(), dir = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), rot = new THREE.Euler(), v = new THREE.Vector3(), normal = new THREE.Matrix3();
  function part(g, x, y, z, w, h, d, col, tint = 0, rx = 0, rz = 0) {
    const start = p.length / 3, a = g.attributes;
    m.compose(v.set(x, y, z), q.setFromEuler(rot.set(rx, 0, rz)), scale.set(w, h, d));
    normal.getNormalMatrix(m);
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(m);
      dir.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal);
      vertex(v.x, v.y, v.z, dir.x, dir.y, dir.z, col, tint);
    }
    for (const i of g.index.array) idx.push(start + i);
  }
  const cube = new THREE.BoxGeometry();
  const box = (...args) => part(cube, ...args);
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Int8BufferAttribute(n.map(v => Math.round(127 * v)), 3, true));
    g.setAttribute('color', new THREE.Uint8BufferAttribute(c, 3, true));
    g.setAttribute('aTint', new THREE.Uint8BufferAttribute(t, 1));
    return g;
  }
  return { box, part, sweep, smooth, finish };
}

export function pedaloGeometry(slide) {
  const { box, part, sweep, smooth, finish } = batch();
  const hull = [[1, .4, 1], [.99, .5, 0], [.82, .76, 0],
    [-.82, .76, 0], [-.99, .5, 0], [-1, .4, 1], [-.61, -1, 1], [.61, -1, 1]];
  const stations = [[-1.79, .15, .19, .18], [-1.08, .13, .31, .37],
    [.93, .13, .31, .37], [1.39, .16, .29, .37], [1.75, .22, .18, .28], [1.94, .31, .04, .14]];
  for (const s of [-1, 1]) sweep(s * .64, hull, stations, WHITE);
  const bevel = [[1, -.75, 1], [1, .60, 1], [.74, 1, 1], [-.74, 1, 1],
    [-1, .60, 1], [-1, -.75, 1], [-.79, -1, 1], [.79, -1, 1]];
  for (const s of [-1, 1]) {
    sweep(s * .34, bevel, [[-.89, .87, .27, .265], [-.766, .87, .26, .25]], WHITE);
    sweep(s * .34, bevel, [[-.81, .57, .25, .075], [-.39, .57, .27, .085], [-.26, .56, .25, .067]], '#e1e0dd');
  }
  if (slide) {
    // Swept channel and raised lips follow one continuous curve. No
    // overlapping slab ends or coplanar seams between the segments.
    const curve = [[-3.52, .06], [-3.08, .13], [-2.7, .29], [-1.65, 1.17], [-1.38, 1.30], [-1.29, 1.30]];
    const lip = [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]];
    sweep(0, lip, curve.map(([z, y]) => [z, y, .44, .046]), WHITE);
    for (const s of [-1, 1]) sweep(s * .46, lip, curve.map(([z, y]) => [z, y + .073, .039, .114]), WHITE);
  }
  smooth();
  box(0, .44, -.1, 1.72, .10, 2.28, WHITE);
  box(0, .49, -.12, 1.29, .016, 1.86, '#b9c5c3');
  for (const s of [-1, 1]) {
    box(s * .81, .53, -.11, .11, .09, 2.18, WHITE, 1);
    box(s * .34, 1.02, -.766, .28, .045, .03, WHITE);
    box(s * .34, .54, .09, .09, .09, .51, DARK);
    box(s * .34, .59, .095, .24, .04, .1, '#50545b');
  }
  box(0, .64, .61, 1.12, .29, .48, WHITE);
  box(0, .762, .61, 1.14, .065, .50, WHITE, 1);
  box(0, .622, .36, .39, .085, .045, '#68777b');
  part(new THREE.CylinderGeometry(1, 1, 1, 6), 0, .94, .47, .027, .48, .027, STEEL, 0, -.48);
  box(0, 1.15, .36, .27, .065, .065, DARK);
  if (slide) {
    // An uninterrupted channel from the raised platform down into the sea.
    for (const s of [-1, 1]) {
      box(s * .72, .9, -1.09, .065, .93, .065, STEEL);
      box(s * .64, 1.45, -1.09, .06, .24, .4, WHITE, 1);
    }
    box(0, 1.33, -1.1, 1.58, .07, .51, WHITE);
  }
  return finish();
}

export function buoyGeometry() {
  const { box, part, finish } = batch();
  part(new THREE.CylinderGeometry(.93, 1, 1, 10), 0, .45, 0, .5, .9, .5, WHITE, 1);
  part(new THREE.CylinderGeometry(.97, 1, 1, 10, 1, true), 0, .66, 0, .49, .125, .49, WHITE);
  part(new THREE.SphereGeometry(1, 8, 4), 0, .95, 0, .36, .36, .36, WHITE);
  part(new THREE.CylinderGeometry(1, 1, 1, 6), 0, 1.5, 0, .05, 1.1, .05, STEEL);
  box(.18, 1.95, 0, .34, .2, .03, WHITE, 1);
  return finish();
}
