// Static model builders. Shared material sheets only, no individual signs
// or cutout/transparent passes per station.
import * as THREE from 'three';
import { label, rect } from './tram-atlas.js';

class Panels {
  constructor() { this.xyz = []; this.uv = []; this.index = []; }
  face([x, y, w, h], a, b, c, d) {
    const i = this.xyz.length / 3;
    this.xyz.push(...a, ...b, ...c, ...d);
    const u = x * 128, v = (512 - y - h) * 128, r = (x + w) * 128, t = (512 - y) * 128;
    this.uv.push(u, v, r, v, r, t, u, t);
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('uv', new THREE.Uint16BufferAttribute(this.uv, 2, true));
    g.setIndex(this.index); g.computeVertexNormals();
    return g;
  }
}

export function tramBody(length) {
  // Symmetrical ends allow all three modules to share one instanced draw.
  const p = new Panels(), l = length / 2;
  const corners = [[-.91, l], [.91, l], [1.2, l - .34], [1.2, .34 - l],
    [.91, -l], [-.91, -l], [-1.2, .34 - l], [-1.2, l - .34]];
  const base = corners.map(([x, z]) => [x, .065, z]);
  const roof = corners.map(([x, z]) => [x * .96, 3.1, z - Math.sign(z) * (Math.abs(z) === l ? .18 : 0)]);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const paint = i % 2 ? [259, 3, 1, 90] : i % 4 ? rect.side : rect.cab;
    p.face(paint, base[i], base[j], roof[j], roof[i]);
  }
  // Fan triangulation, with roof vents running lengthwise.
  const start = p.xyz.length / 3, [u, v, w, h] = rect.roof;
  for (let i = 0; i < 8; i++) {
    const [x, y, z] = roof[i];
    p.xyz.push(x, y, z);
    p.uv.push((u + w * (.5 + z / (2*l))) * 128, (512 - v - h * (.5 - x / 2.4)) * 128);
    if (i >= 2) p.index.push(start, start + i - 1, start + i);
  }
  return p.geo();
}

export function poleModel() {
  // Pair of hangers on a transverse arm. Single-face fins are visible on
  // both sides, as is the underside of the bracket.
  const p = new Panels();
  for (const [x0, y0, z0, x1, y1, z1, paint] of [
    [-.12, 0, -.12, .12, 7.2, .12, rect.shaft], [-3.37, 6.3, -.075, 3.37, 6.46, .075, rect.red],
  ]) {
    p.face(paint, [x0,y0,z1], [x1,y0,z1], [x1,y1,z1], [x0,y1,z1]);
    p.face(paint, [x1,y0,z0], [x0,y0,z0], [x0,y1,z0], [x1,y1,z0]);
    p.face(paint, [x1,y0,z1], [x1,y0,z0], [x1,y1,z0], [x1,y1,z1]);
    p.face(paint, [x0,y0,z0], [x0,y0,z1], [x0,y1,z1], [x0,y1,z0]);
    p.face(rect.red, [x0,y1,z1], [x1,y1,z1], [x1,y1,z0], [x0,y1,z0]);
  }
  p.face(rect.red, [-3.37,6.3,-.075], [3.37,6.3,-.075], [3.37,6.3,.075], [-3.37,6.3,.075]);
  for (const s of [-1, 1]) {
    const x = s * 2.16;
    p.face(rect.joint, [x-.075,5.7,0], [x+.075,5.7,0], [x+.075,6.3,0], [x-.075,6.3,0]);
    p.face(rect.red, [0,5.5,0], [s*1.48,6.3,0], [s*1.3,6.3,0], [0,5.6,0]);
  }
  return p.geo();
}

export function platforms(stops, ground) {
  const p = new Panels();
  for (const st of stops || []) {
    if (!st.a) continue; // shared platforms are present on one stop only
    const [ax, az, bx, bz] = st.a, l = Math.hypot(bx - ax, bz - az);
    if (l < 3) continue;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2, y = ground(cx, cz);
    // Local +Z faces the mapped stop on the track, independent of OSM way direction.
    const dir = (st.z - cz) * (bx - ax) < (st.x - cx) * (bz - az) ? -1 : 1;
    const tx = (bx - ax) * dir / l, tz = (bz - az) * dir / l;
    const at = (x, h, z) => [cx + x * tx - z * tz, y + h, cz + x * tz + z * tx];
    const w = st.w || 1.3, d = l / 2, back = .25 - w;
    const panel = (paint, a, b, h0, h1, z) => p.face(paint, at(a,h0,z), at(b,h0,z), at(b,h1,z), at(a,h1,z));
    const top = (paint, a, b, h, z, z1) => p.face(paint, at(a,h,z), at(b,h,z), at(b,h,z1), at(a,h,z1));
    const steps = Math.ceil(l / 10);
    for (let i = 0; i < steps; i++) top(rect.paving, i*l/steps-d, (i+1)*l/steps-d, .3, w, -w);
    panel(rect.kerb, -d, d, 0, .3, w); panel(rect.kerb, d, -d, 0, .3, -w);
    for (const x of [-d, d]) p.face(rect.kerb, at(x,0,-w), at(x,0,w), at(x,.3,w), at(x,.3,-w));

    const board = (h, z) => {
      // Separate outward-looking sides so the name reads correctly from the street too.
      panel(label(st.n), -1.49, 1.49, h, h + .41, z + .02);
      panel(label(st.n), 1.49, -1.49, h, h + .41, z - .02);
    };
    if (st.sh) {
      panel(rect.glass, -2.2, 2.2, .3, 2.52, back);
      for (const x of [-2.2, 2.2]) {
        p.face(rect.arm, at(x,.3,back-.07), at(x,.3,back+.07), at(x,2.52,back+.07), at(x,2.52,back-.07));
      }
      // Three facets approximate the shallow barrel canopies on line 1.
      const span = Math.min(2.45, 2*w-.25);
      for (let i = 0; i < 3; i++) {
        const z0 = back - .1 + span * i / 3, z1 = z0 + span / 3;
        const y0 = i ? 2.77 : 2.52, y1 = i < 2 ? 2.77 : 2.52;
        p.face(rect.awning, at(-2.36,y1,z1), at(2.36,y1,z1), at(2.36,y0,z0), at(-2.36,y0,z0));
      }
      board(2.13, back + span - .1);
      panel(rect.glass, 2.2, -2.2, .3, 2.52, back - .035);
    } else {
      // Freestanding board on the non-boarding edge.
      for (const x of [-1.38, 1.38]) panel(rect.arm, x-.05, x+.05, .3, 2.24, back);
      board(2.23, back);
    }
    if (st.b) {
      const front = back + .62;
      top(rect.seat, -.96, .96, .77, front, back+.13);
      panel(rect.arm, -.96, .96, .68, .77, front);
      for (const x of [-.74, .74]) p.face(rect.slats, at(x,.3,back+.18), at(x,.3,front-.08), at(x,.77,front-.08), at(x,.77,back+.18));
    }
  }
  return p.index.length ? p.geo() : null;
}
