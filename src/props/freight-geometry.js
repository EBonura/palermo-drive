// Freight-only builder, separate from the unindexed MB used by fuel stations
// and boats. Bake placement into each local point and keep one draw per yard.
import * as THREE from 'three';
import { freightAtlas, freightUV } from './freight-atlas.js';

let material;
export function freightMaterial() {
  return material ??= new THREE.MeshStandardMaterial({ map: freightAtlas(), vertexColors: true, roughness: .79 });
}

export class Freight {
  constructor() {
    this.p = []; this.c = []; this.uv = []; this.index = [];
  }
  at(x, y, z, s = 0, c = 1) {
    this.x = x; this.y = y; this.z = z; this.s = s; this.cos = c;
  }
  face(key, color, points, uv = freightUV[key]) {
    const base = this.p.length / 3;
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i];
      this.p.push(this.x + x * this.cos + z * this.s, this.y + y, this.z + z * this.cos - x * this.s);
      this.c.push(color[0] * 255 + .5, color[1] * 255 + .5, color[2] * 255 + .5);
      this.uv.push(uv[2 * i] * 65535 + .5, uv[2 * i + 1] * 65535 + .5);
      if (i >= 2) this.index.push(base, base + i - 1, base + i);
    }
  }
  // Face order bottom-left to top-left, looking from outside.
  shell(x0, y0, z0, x1, y1, z1, col, side = 'plain', front = side, back = front, roof = 'plain', end = col) {
    this.face(side, col, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]);
    this.face(side, col, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
    if (front) this.face(front, col, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    this.face(back, end, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
    if (roof) this.face(roof, col, [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]]);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Uint8BufferAttribute(this.c, 3, true));
    g.setAttribute('uv', new THREE.Uint16BufferAttribute(this.uv, 2, true));
    g.setIndex(this.index); g.computeVertexNormals();
    return g;
  }
}

export const NEUTRAL = [1, 1, 1];
const RUBBER = [.015, .016, .019];
export function wheels(m, z, radius) {
  const [u0, v0, u1, , , v1] = freightUV.wheel;
  for (const s of [-1, 1]) {
    const outer = [], inner = [], uv = [];
    for (let i = 0; i < 8; i++) {
      const a = -i * Math.PI / 4, sy = Math.sin(a), cz = Math.cos(a) * s;
      const y = .06 + radius * (1 + sy), p = z + radius * cz;
      outer.push([1.29 * s, y, p]); inner.push([.91 * s, y, p]);
      uv.push((u0 + u1 - cz * s * (u1 - u0)) * .5, (v0 + v1 + sy * (v1 - v0)) * .5);
    }
    m.face('wheel', NEUTRAL, outer, uv);
    m.face('wheel', RUBBER, inner.slice().reverse(), uv);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      m.face('plain', RUBBER, [outer[i], inner[i], inner[j], outer[j]]);
    }
  }
}

export function drum(m, x, z, col) {
  const [u0, v0, u1, , , v1] = freightUV.drum;
  const cap = [], uv = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    cap.push([x + .285 * Math.cos(a), 1, z - .285 * Math.sin(a)]);
    uv.push(...freightUV.plain.slice(0, 2));
  }
  for (let i = 0; i < 8; i++) {
    const a = cap[i], b = cap[(i + 1) % 8];
    const u = u0 + (u1 - u0) * i / 8, v = u0 + (u1 - u0) * (i + 1) / 8;
    m.face('drum', col, [[a[0], .12, a[2]], [b[0], .12, b[2]], b, a], [u, v0, v, v0, v, v1, u, v1]);
  }
  m.face('plain', col, cap, uv);
}
