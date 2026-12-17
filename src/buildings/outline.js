// Shared by the tile packer and unbaked maps. Never modify the collision polygon.
function dpRing(pts, tol) {   // closed ring [[x, z], ...] -> simplified ring, the two points furthest apart kept as anchors
  const n = pts.length; let a = 0, b = 0, best = -1;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = (pts[i][0] - pts[j][0]) ** 2 + (pts[i][1] - pts[j][1]) ** 2; if (d > best) { best = d; a = i; b = j; } }
  const keep = new Uint8Array(n); keep[a] = keep[b] = 1;
  const run = (i0, i1) => {   // i0 -> i1 going forward round the ring
    let far = -1, fd = tol; const x0 = pts[i0][0], z0 = pts[i0][1], dx = pts[i1][0] - x0, dz = pts[i1][1] - z0, L = Math.hypot(dx, dz) || 1e-9;
    for (let k = (i0 + 1) % n; k !== i1; k = (k + 1) % n) { const d = Math.abs((pts[k][0] - x0) * dz - (pts[k][1] - z0) * dx) / L; if (d > fd) { fd = d; far = k; } }
    if (far >= 0) { keep[far] = 1; run(i0, far); run(far, i1); }
  };
  run(a, b); run(b, a);
  return pts.filter((_, i) => keep[i]);
}
export function simplifyOutline(p) {   // b.p, or its smoothed copy when it is a traced staircase
  const k = p.length >> 1; let out = p;
  if (k >= 5) {   // nodes along a straight wall (OSM puts one at every entrance and party wall): each piece was a wall of its own, blind when under 2.6 m. Merged when within 15 cm of the line
    const ring = []; for (let i = 0; i < k; i++) ring.push([p[2 * i], p[2 * i + 1]]);
    const sm = dpRing(ring, 0.15);
    if (sm.length >= 3 && sm.length < k) out = sm.flat();
  }
  if (k >= 12) {
    let short = 0; for (let i = 0; i < k; i++) { const j = (i + 1) % k; if (Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]) < 2.6) short++; }
    if (short / k > 0.6) {
      const ring = []; for (let i = 0; i < k; i++) ring.push([p[2 * i], p[2 * i + 1]]);
      const sm = dpRing(ring, 1.1);
      if (sm.length >= 3) out = sm.flat();
    }
  }
  return out;
}

// PDB interns repeated strings within a tile. The part before ':' lists the
// retained vertices, in source order. Empty means keep the entire footprint.
// The optional suffix is Three's triangle order for positive winding.
export function unpackOutline(b) {
  if (b.outlineBake === undefined) return simplifyOutline(b.p);
  const mask = b.outlineBake, n = mask.indexOf(':');
  if (!n) return b.p;
  const out = [];
  for (let i = 0; i < n; i++) {
    const j = (mask.charCodeAt(i) - 65) * 2;
    out.push(b.p[j], b.p[j + 1]);
  }
  return out;
}

export function roofIndices(b) {
  const code = b.outlineBake;
  return code && code.slice(code.indexOf(':') + 1);
}
