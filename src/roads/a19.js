// The two Giafar viaducts span a valley. The baked relief sampled the slope
// *below* the western abutment, putting a second dip just after the ascent.
// Interpolate between actual road contacts (end of fill and opposite deck).
// Keep both records in sync, including when the neighbouring tile loads first.
export function correctA19(tile) {
  for (const r of tile.structs || []) {
    if (r.id !== 'b70109235' && r.id !== 'b70109246') continue;
    const fill = r.fl?.[0];
    if (!fill || !r.pr?.length) continue;
    const last = fill.g.length - 1;
    const west = fill.g[last], east = fill.e ? r.y0 : r.y1;
    const length = Math.hypot(r.p.at(-2) - r.p[0], r.p.at(-1) - r.p[1]);
    const reach = Math.abs(fill.p.at(-2) - fill.p[0]);
    const level = x => west + (east - west) * (reach + x) / (reach + length);
    for (let i = 0; i <= last; i++) {
      const distance = Math.abs(fill.p[2 * i] - fill.p[0]);
      fill.r[i] = Math.max(0, level(-distance) - fill.g[i]);
    }
    for (let i = 0; i < r.pr.length; i++) {
      const s = Math.min(length, 6 * i);
      r.pr[i] = level(fill.e ? length - s : s) - (r.y0 + (r.y1 - r.y0) * s / length);
    }
    // 13 m between axes. Reserve one metre between the two barriers.
    r.w = fill.w = 12;
    r.cw = 8.6;
  }
}

// Use the deck's existing depth bias and batch. Compensate for asphalt
// albedo in linear colour and keep a little road grain across the paint.
export function paintMotorwayDeck(r, vertices, buffer, quad, colour) {
  if (r.hw !== 'motorway' || !r.ow || r.cw < 6) return false;
  const edge = Math.min(r.cw / 2 - 0.25, 3.65);
  paintRun(vertices, edge, buffer, quad, colour);
  if (r.id === 'b70109235' || r.id === 'b70109246') {
    const fill = r.fl[0], n = fill.g.length, p = fill.p;
    // Match the embankment ribbon. The last stretch is bare ground.
    const ramp = fill.g.map((g, i) => {
      const a = 2 * Math.max(i - 1, 0), b = 2 * Math.min(i + 1, n - 1);
      const dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], len = Math.hypot(dx, dz);
      return { x:p[2*i], z:p[2*i+1], y:g + fill.r[i] - 0.02, s:6*i, nx:-dz/len, nz:dx/len };
    });
    while (ramp.length > 1 && fill.r[ramp.length - 2] < 0.03) ramp.pop();
    paintRun(ramp, edge, buffer, quad, colour);
  }
  return true;
}

function paintRun(vertices, edge, buffer, quad, colour) {
  for (let i = 1; i < vertices.length; i++) {
    const a = vertices[i - 1], b = vertices[i];
    const point = (v, o) => [v.x + v.nx * o, v.y + 0.02, v.z + v.nz * o];
    const line = (o, end) => quad(buffer, point(a,o-0.08), point(a,o+0.08),
      point(end,o+0.08), point(end,o-0.08), 0, 1, 0, colour,
      [0, 0, 0.02, 0, 0.02, 0.7, 0, 0.7], 4.6);
    line(-edge, b);
    line(edge, b);
    if (i % 2) {
      const t = Math.min(1, 3.5 / (b.s - a.s));
      line(0, { x:a.x+(b.x-a.x)*t, z:a.z+(b.z-a.z)*t, y:a.y+(b.y-a.y)*t, nx:a.nx, nz:a.nz });
    }
  }
}
