// Roofs of a few big halls of the northern industrial zone that are not flat: saw-teeth and barrel vaults, read off the Esri World Imagery aerial (roof rows and shadows, outskirts/ovest/ind/ac*/).
// The flat roof sheet stays at the eave (src/buildings/buildings.js emitSolid); this adds the teeth or vaults over it, clipped to the footprint, about 4 triangles per bay and tooth.
// id -> [kind, axis, bay width in metres, rise in metres]. kind: 'saw' (one slope per bay, a glazed face on the steep side) or 'vault' (a barrel, five slopes per bay).
// axis: 'long' the ridges run along the long side of the hall (the bays are counted across it), 'short' the ridges run across it (the bays are counted along the long side).
export const IND_ROOF = {
  w278475699: ['vault', 'long', 5, 1.1],       // the school hall by Via Sciuti (5150 m2): red ribbed roof, strips along the long side, about 5 m apart (Esri aerial, 12 Dec)
  w285449586: ['saw', 'short', 6.2, 1.6],    // 7194 m2: 21 saw-teeth in a row, red tile on the aerial
  w280100217: ['vault', 'long', 5.4, 1.4],   // 1990 m2: long ribbed vault strips
  w285445008: ['vault', 'long', 24, 3.2],    // 2824 m2: two white barrel vaults side by side
  w280102934: ['vault', 'long', 22, 3.0],    // 1231 m2: two barrel vaults
};

// smallest bounding rectangle of the outline: angle a (the long side), the extents along (cos a, sin a) and across it
function obb(pts) {
  let best = null;
  for (let d = 0; d < 90; d += 3) {
    const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of pts) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, a, u0, u1, v0, v1 };
  }
  return best;
}
// Sutherland-Hodgman: the part of the polygon with lo <= f(p) <= hi (f is linear)
function band(poly, f, lo, hi) {
  const cut = (P, keep) => {
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], fa = keep(a), fb = keep(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  };
  return cut(cut(poly, p => f(p) - lo), p => hi - f(p));
}

// gb: the building's geometry buffer; pts: the outline [[x, z], ...] (counter-clockwise or not); y: the eave; lay, col: roof layer and colour; THREE for the triangulation
export function indRoof(gb, THREE, pts, y, spec, lay, col) {
  const [kind, axis, pitch, rise] = spec, o = obb(pts), L = o.u1 - o.u0, W = o.v1 - o.v0, c = Math.cos(o.a), s = Math.sin(o.a);
  // t runs across the bays: along the long side for 'short' ridges, across it for 'long' ridges
  const alongU = (L >= W) === (axis === 'short');
  const tf = p => alongU ? p[0] * c + p[1] * s : -p[0] * s + p[1] * c, sf = p => alongU ? -p[0] * s + p[1] * c : p[0] * c + p[1] * s;
  const t0 = alongU ? o.u0 : o.v0, t1 = alongU ? o.u1 : o.v1, nB = Math.max(1, Math.round((t1 - t0) / pitch)), bw = (t1 - t0) / nB;
  const lift = kind === 'vault' ? [[0, 0], [0.25, 0.707], [0.5, 1], [0.75, 0.707], [1, 0]] : [[0, 0], [1, 1]];
  const dark = col.clone ? col.clone().multiplyScalar(0.72) : col;
  const tri = (poly, yf) => {
    if (poly.length < 3) return;
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], p[1])), []); } catch (e) { return; }
    for (const q of tris) { const V = i => [poly[i][0], yf(poly[i]), poly[i][1], poly[i][0] / 3.5, poly[i][1] / 3.5, 1]; gb.tUp(V(q[0]), V(q[1]), V(q[2]), lay, col); }
  };
  for (let b = 0; b < nB; b++) {
    const ta = t0 + b * bw;
    for (let k = 0; k + 1 < lift.length; k++) {
      const a = ta + lift[k][0] * bw, e = ta + lift[k + 1][0] * bw, ya = lift[k][1] * rise, ye = lift[k + 1][1] * rise;
      const piece = band(pts, tf, a, e); if (piece.length < 3) continue;
      tri(piece, p => y + 0.02 + ya + (ye - ya) * ((tf(p) - a) / (e - a || 1)));
    }
    if (kind === 'saw') {   // the steep face at the end of the bay, glazed
      const edge = band(pts, tf, ta + bw - 0.01, ta + bw + 0.01); if (edge.length < 2) continue;
      let lo = 1e9, hi = -1e9; for (const p of edge) { const q = sf(p); if (q < lo) lo = q; if (q > hi) hi = q; }
      if (hi - lo < 1) continue;
      // back to x, z: (t, s) -> point
      const xz = (tt, q) => alongU ? [tt * c - q * s, tt * s + q * c] : [q * c - tt * s, q * s + tt * c];
      const A = xz(ta + bw, lo), B = xz(ta + bw, hi), nx = alongU ? c : -s, nz = alongU ? s : c;
      gb.q([A[0], y + 0.02, A[1], 0, 0, 0.8], [B[0], y + 0.02, B[1], 1, 0, 0.8], [B[0], y + 0.02 + rise, B[1], 1, 1, 0.8], [A[0], y + 0.02 + rise, A[1], 0, 1, 0.8], nx, 0, nz, lay, dark);
    }
  }
}
