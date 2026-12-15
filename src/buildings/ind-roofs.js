// Roofs of a few big halls of the northern industrial zone that are not flat: saw-teeth and barrel vaults, read off the Esri World Imagery aerial (roof rows and shadows, outskirts/ovest/ind/ac*/).
// The flat roof sheet stays at the eave (src/buildings/buildings.js emitSolid); this clips the teeth or vaults to the footprint and closes each end at the wall line.
// id -> [kind, axis, bay width in metres, rise in metres]. kind: 'saw' (one slope per bay, a glazed face on the steep side) or 'vault' (a barrel, four slopes per bay).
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
export function indRoof(gb, THREE, pts, y, spec, lay, col, wall) {
  const [kind, axis, pitch, rise] = spec, o = obb(pts), L = o.u1 - o.u0, W = o.v1 - o.v0, c = Math.cos(o.a), s = Math.sin(o.a);
  // t runs across the bays: along the long side for 'short' ridges, across it for 'long' ridges
  const alongU = (L >= W) === (axis === 'short');
  const tf = p => alongU ? p[0] * c + p[1] * s : -p[0] * s + p[1] * c, sf = p => alongU ? -p[0] * s + p[1] * c : p[0] * c + p[1] * s;
  const t0 = alongU ? o.u0 : o.v0, t1 = alongU ? o.u1 : o.v1, nB = Math.max(1, Math.round((t1 - t0) / pitch)), bw = (t1 - t0) / nB;
  const lift = kind === 'vault' ? [[0, 0], [0.25, 0.707], [0.5, 1], [0.75, 0.707], [1, 0]] : [[0, 0], [1, 1]];
  // Via Ugo La Malfa and Via Michele Utveggio. Arched end walls,
  // folded sheets running down the slope and high bands of steel glazing.
  // https://www.immobiliare.it/annunci/125967289/
  // https://case.trovit.it/affitto-palermo-via-ugo-malfa
  const edgeTint = new THREE.Color('#e8dfcd');
  const winding = THREE.ShapeUtils.area(pts.map(p => new THREE.Vector2(...p))) < 0 ? -1 : 1;
  const eps = 1e-6;
  // Cut each original wall at the bay boundaries. Its upper contour is
  // concave down, so one fan closes it even at angled and inset corners.
  function closeEdge(p, q, ta) {
    const u = (tf(p) - ta) / bw, v = (tf(q) - ta) / bw;
    if (Math.max(u, v) <= eps || Math.min(u, v) >= 1 - eps) return;
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    if (l < eps) return;
    const nx = winding * dz / l, nz = -winding * dx / l;
    const lo = Math.max(0, Math.min(u, v)), hi = Math.min(1, Math.max(u, v));
    const vertex = (t, h) => {
      const f = Math.abs(v - u) < eps ? t : (t - u) / (v - u);
      // Take just the corrugated infill strip below the workshop windows.
      return [p[0] + dx * f, y + h * rise, p[1] + dz * f, f * l / 6, .29 + .38 * h, .96 - .32 * h ** 6];
    };
    function height(t) {
      for (let k = 1; k < lift.length; k++) {
        const [a, h] = lift[k - 1], [b, H] = lift[k];
        if (t <= b) return h + (H - h) * (t - a) / (b - a);
      }
      return 0;
    }
    if (Math.abs(v - u) < eps) {
      const h = height(lo);
      gb.q(vertex(0, 0), vertex(1, 0), vertex(1, h), vertex(0, h), nx, 0, nz, wall, edgeTint);
      return;
    }
    const base = vertex(lo, 0);
    let last = lo > eps ? vertex(lo, height(lo)) : null;
    const next = point => {
      if (last) gb.t(base, last, point, nx, 0, nz, wall, edgeTint);
      last = point;
    };
    for (const [t, h] of lift) if (t > lo + eps && t < hi - eps) next(vertex(t, h));
    const top = height(hi);
    next(vertex(hi, top));
    if (top > eps) next(vertex(hi, 0));
  }
  const tri = (poly, yf) => {
    if (poly.length < 3) return;
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], p[1])), []); } catch (e) { return; }
    const V = p => [p[0], yf(p), p[1], (tf(p) - t0) / 3.5, sf(p) / 3.5, 1];
    for (const [i, j, k] of tris) {
      // A clip plane through an existing corner can leave duplicate points.
      const a = poly[i], b = poly[j], c = poly[k];
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-8) continue;
      gb.tUp(V(a), V(b), V(c), lay, col);
    }
  };
  for (let b = 0; b < nB; b++) {
    const ta = t0 + b * bw;
    for (let k = 0; k + 1 < lift.length; k++) {
      const a = ta + lift[k][0] * bw, e = ta + lift[k + 1][0] * bw, ya = lift[k][1] * rise, ye = lift[k + 1][1] * rise;
      const piece = band(pts, tf, a, e); if (piece.length < 3) continue;
      tri(piece, p => y + ya + (ye - ya) * ((tf(p) - a) / (e - a || 1)));
    }
    for (let i = 0; i < pts.length; i++) closeEdge(pts[i], pts[(i + 1) % pts.length], ta);
    if (kind !== 'saw') continue;
    // A notch can split the vertical glazing into disjoint spans. Intersect
    // just inside the high edge so the last tooth also has a back face.
    const edge = ta + bw, cut = edge - eps, hits = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], u = tf(a), v = tf(b);
      if ((u < cut) !== (v < cut)) hits.push(sf(a) + (sf(b) - sf(a)) * (cut - u) / (v - u));
    }
    hits.sort((a, b) => a - b);
    const light = (d, h) => {
      const x = alongU ? edge * c - d * s : d * c - edge * s, z = alongU ? edge * s + d * c : d * s + edge * c;
      return [x, y + rise * h, z, d / 8, .70 + .245 * h, .9];
    };
    for (let i = 1; i < hits.length; i += 2) {
      const a = hits[i - 1], b = hits[i];
      if (b - a > eps) gb.q(light(a, 0), light(b, 0), light(b, 1), light(a, 1), alongU ? c : -s, 0, alongU ? s : c, wall, edgeTint);
    }
  }
}
