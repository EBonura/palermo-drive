// Convert a primitive to a non-indexed, uniformly vertex-colored geometry.
export function paintGeometry(THREE, geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  const color = new THREE.Color(hex), values = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < values.length; i += 3) { values[i] = color.r; values[i + 1] = color.g; values[i + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return g;
}

export const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

const TAU = Math.PI * 2;

export function createMeshBuilder(THREE) {
  return class MeshBuilder {
    static get three() { return THREE; }
    constructor() { this.p = []; this.c = []; this.ctr = null; }
    vert(v, col, kk) { this.p.push(v[0], v[1], v[2]); const k = (v[3] === undefined ? 1 : v[3]) * kk; this.c.push(col.r * k, col.g * k, col.b * k); }
    // Polygon fan. With this.ctr set (convex solids) the winding is fixed to face away from it.
    face(col, vs, kk = 1) {
      if (this.ctr) {
        const a = vs[0], b = vs[1], c = vs[2];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const mx = (a[0] + b[0] + c[0]) / 3 - this.ctr[0], my = (a[1] + b[1] + c[1]) / 3 - this.ctr[1], mz = (a[2] + b[2] + c[2]) / 3 - this.ctr[2];
        if (nx * mx + ny * my + nz * mz < 0) vs = vs.slice().reverse();
      }
      for (let i = 1; i < vs.length - 1; i++) { this.vert(vs[0], col, kk); this.vert(vs[i], col, kk); this.vert(vs[i + 1], col, kk); }
    }
    // rect bottom [x0,z0,x1,z1] at y0, rect top at y1 (box when equal)
    frust(y0, r0, y1, r1, col, k0 = 0.78, k1 = 1, bot = true) {
      this.ctr = [(r0[0] + r0[2] + r1[0] + r1[2]) / 4, (y0 + y1) / 2, (r0[1] + r0[3] + r1[1] + r1[3]) / 4];
      const b = [[r0[0], y0, r0[1], k0], [r0[2], y0, r0[1], k0], [r0[2], y0, r0[3], k0], [r0[0], y0, r0[3], k0]];
      const t = [[r1[0], y1, r1[1], k1], [r1[2], y1, r1[1], k1], [r1[2], y1, r1[3], k1], [r1[0], y1, r1[3], k1]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(col, [b[i], b[j], t[j], t[i]]); }
      this.face(col, t); if (bot) this.face(col, b);
      this.ctr = null; return this;
    }
    box(x0, y0, z0, x1, y1, z1, col, k0, k1, bot) { return this.frust(y0, [x0, z0, x1, z1], y1, [x0, z0, x1, z1], col, k0, k1, bot); }
    prism(cx, cz, y0, y1, r0, r1, seg, col, o = {}) {
      const k0 = o.k0 ?? 0.75, k1 = o.k1 ?? 1, rot = o.rot ?? 0.3;
      this.ctr = [cx, (y0 + y1) / 2, cz];
      const ring = (y, r, k) => { const a = []; for (let i = 0; i < seg; i++) a.push([cx + Math.cos(rot + TAU * i / seg) * r, y, cz + Math.sin(rot + TAU * i / seg) * r, k]); return a; };
      const b = ring(y0, r0, k0), t = ring(y1, r1, k1);
      for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face(col, [b[i], b[j], t[j], t[i]]); }
      if (r1 > 0 && o.cap !== false) this.face(col, t);
      if (o.bot) this.face(col, b);
      this.ctr = null; return this;
    }
    // cylinder along x (wheels)
    cylX(cx, cy, cz, r, w, seg, col, k = 1, outer = 0) {
      this.ctr = [cx, cy, cz];
      const ring = x => { const a = []; for (let i = 0; i < seg; i++) a.push([x, cy + Math.sin(TAU * i / seg + 0.4) * r, cz + Math.cos(TAU * i / seg + 0.4) * r, 1]); return a; };
      const l = ring(cx - w / 2), r2 = ring(cx + w / 2);
      for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face(col, [l[i], l[j], r2[j], r2[i]], k); }
      if (outer <= 0) this.face(col, l, k);
      if (outer >= 0) this.face(col, r2, k);
      this.ctr = null; return this;
    }
    // lumpy ellipsoid (shared-vertex jitter so it stays watertight); colour darkens towards the bottom
    lump(cx, cy, cz, rx, ry, rz, col, detail = 1, jit = 0.16, kLow = 0.6, seed = 0) {
      const seedGeometry = new THREE.IcosahedronGeometry(1, detail);
      const positions = (seedGeometry.index ? seedGeometry.toNonIndexed() : seedGeometry).attributes.position;
      const v = [];
      for (let i = 0; i < positions.count; i++) {
        let x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
        const j = 1 + (hash3(Math.round(x * 50) + seed, Math.round(y * 50), Math.round(z * 50)) - 0.5) * 2 * jit;
        v.push([cx + x * rx * j, cy + y * ry * j, cz + z * rz * j, kLow + (1 - kLow) * (y * 0.5 + 0.5)]);
      }
      for (let i = 0; i < v.length; i += 3) { const tj = 0.86 + 0.28 * hash3(i * 0.37 + seed, seed * 1.7, i * 0.11); for (let k = 0; k < 3; k++) this.vert(v[i + k], col, tj); }
      return this;
    }
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.computeVertexNormals();
      return g;
    }
  };
}
