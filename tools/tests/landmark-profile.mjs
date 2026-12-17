// Offline only. Intersect triangles with narrow vertical strips, including
// faces whose vertices all lie outside the strip (long roofs and parapets).
function clip(poly, axis, edge, sign) {
  if (!poly.length) return poly;
  const out = [];
  let a = poly[poly.length - 1];
  for (const b of poly) {
    const inside = (b[axis] - edge) * sign >= 0;
    if (inside !== (a[axis] - edge) * sign >= 0) {
      const t = (edge - a[axis]) / (b[axis] - a[axis]);
      out.push(a.map((v, i) => v + (b[i] - v) * t));
    }
    if (inside) out.push(b);
    a = b;
  }
  return out;
}

export function measure(group, walls, ground) {
  const skip = new Map();
  for (const f of group.breakables || [])
    for (const r of f.ranges) {
      if (!skip.has(r.geometry)) skip.set(r.geometry, new Set());
      for (let i = r.start; i < r.start + r.count; i += 3) skip.get(r.geometry).add(i);
    }
  const triangles = [];
  group.updateMatrixWorld(true);
  group.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry,
      p = g.attributes.position,
      e = m.matrixWorld.elements;
    const verts = Array.from({ length: p.count }, (_, i) => {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      return [0, 2, 1].map((j) => x * e[j] + y * e[4 + j] + z * e[8 + j] + e[12 + j]);
    });
    const ignored = skip.get(g);
    for (let i = 0; i < (g.index || p).count; i += 3) {
      if (ignored?.has(i)) continue;
      const points = [i, i + 1, i + 2].map((j) => verts[g.index ? g.index.getX(j) : j]);
      const [[x, z], [u, v], [r, s]] = points;
      triangles.push({
        points,
        x0: Math.min(x, u, r),
        x1: Math.max(x, u, r),
        z0: Math.min(z, v, s),
        z1: Math.max(z, v, s),
      });
    }
  });
  return walls.map((w) => {
    if (w.railHeight !== undefined || w.pond || w.aboveGround !== undefined) return null;
    const [x, z, u, v] = w,
      len = Math.hypot(u - x, v - z),
      n = Math.max(1, Math.ceil(len * 2));
    const dx = (u - x) / (len || 1),
      dz = (v - z) / (len || 1);
    const bins = Array(n).fill(0);
    const a = ground(x, z),
      b = ground(u, v);
    const bases = bins.map((_, i) => a + ((b - a) * (i + 0.5)) / n);
    // Instanced palms have a separate render path. Match the small trunk
    // footprints only, never the high fronds above an adjoining wall.
    const palms = group.userData.palms || [];
    if (len < 1)
      for (let i = 0; i < palms.length; i += 5) {
        if (Math.hypot(palms[i] - (x + u) / 2, palms[i + 2] - (z + v) / 2) < 0.45)
          return bases.map((base) => Math.ceil(100 * (palms[i + 1] + palms[i + 3] - base)));
      }
    for (const radius of [0.2, 0.55, 1, 1.5, 2]) {
      const left = Math.min(x, u) - radius,
        right = Math.max(x, u) + radius;
      const near = Math.min(z, v) - radius,
        far = Math.max(z, v) + radius;
      const pass = Array(n).fill(0);
      for (const tri of triangles) {
        if (tri.x1 < left || tri.x0 > right || tri.z1 < near || tri.z0 > far) continue;
        const local = tri.points.map(([px, pz, y]) => [
          ((dx * (px - x) + dz * (pz - z)) * n) / (len || 1),
          dx * (pz - z) - dz * (px - x),
          y,
        ]);
        const strip = clip(clip(local, 1, -radius, 1), 1, radius, -1);
        if (!strip.length) continue;
        const ts = strip.map((p) => p[0]);
        const last = Math.min(n - 1, Math.floor(Math.max(...ts)));
        for (let j = Math.max(0, Math.floor(Math.min(...ts))); j <= last; j++) {
          for (const p of clip(clip(strip, 0, j, 1), 0, j + 1, -1))
            pass[j] = Math.max(pass[j], Math.ceil((p[2] - (a + ((b - a) * p[0]) / n)) * 100));
        }
      }
      for (let j = 0; j < n; j++) if (!bins[j]) bins[j] = pass[j];
      if (bins.every(Boolean)) break;
    }
    return bins;
  });
}
