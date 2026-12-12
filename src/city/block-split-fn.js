// Cuts a merged OSM footprint into house-sized pieces, from a rule of a few numbers (src/city/block-split-rules.js) instead of stored polygons.
// The footprint is cut across its long axis (angle a, in 0.01 degrees) at the given offsets from its centroid (rule[1], decimetres), and each slab is cut once more
// along its length (unless its index is in rule[2], which keeps the slab whole). The same code makes the pieces in the game, in tools/farcity.mjs and in the tools
// that fitted the rules, so the pieces always tile the footprint exactly. rule[3] holds one token per piece: height in half metres (2 digits), then 't' (tiled roof)
// or six hex digits (flat roof colour).
function clip(poly, vx, vz, cx, cz, dv, ge) {
  const out = [], n = poly.length, d = (q) => (q[0] - cx) * vx + (q[1] - cz) * vz - dv;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]; let da = d(a), db = d(b);
    if (!ge) { da = -da; db = -db; }
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const f = da / (da - db); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  }
  return out;
}
export function polyArea(q) { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
// Sutherland-Hodgman on a concave footprint leaves zero-width bridges along the cut line, across the gaps between the pieces' lobes. Walls built on them would stand in the open,
// so every ring is cut at its bridges (edges whose middle is outside the footprint and off its outline) and each remaining chain becomes a ring of its own.
function inside(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
function nearOutline(P, x, z, tol) {
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < tol) return true; }
  return false;
}
function unbridge(P, ring) {
  const n = ring.length, bridge = [];
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; bridge.push(!inside(P, mx, mz) && !nearOutline(P, mx, mz, 0.05)); }
  if (!bridge.includes(true)) return [ring];
  const i0 = bridge.indexOf(true), rings = []; let ch = [];
  for (let k = 1; k <= n; k++) { const i = (i0 + k) % n; ch.push(ring[i]); if (bridge[i]) { if (ch.length >= 3) rings.push(ch); ch = []; } }   // a chain ends at the vertex a bridge leaves from; it closes on itself along the cut line
  return rings;
}
export function splitPieces(p, rule) {
  const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i], p[i + 1]]);
  let cx = 0, cz = 0; for (const q of P) { cx += q[0]; cz += q[1]; } cx /= P.length; cz /= P.length;
  const th = rule[0] / 100 * Math.PI / 180, ux = Math.cos(th), uz = Math.sin(th), nx = -uz, nz = ux;
  const cuts = rule[1] === '' ? [] : String(rule[1]).split(',').map(v => v / 10), one = new Set(rule[2] === '' ? [] : String(rule[2]).split(',').map(Number));
  const edges = [-1e6, ...cuts, 1e6], out = [];
  const cl = (rings, vx, vz, dv, ge) => rings.flatMap(r => { const q = clip(r, vx, vz, cx, cz, dv, ge); return q.length < 3 ? [] : unbridge(P, q); });
  for (let k = 0; k < edges.length - 1; k++) {
    const slab = cl(cl([P], ux, uz, edges[k], true), ux, uz, edges[k + 1], false);
    const halves = one.has(k) ? slab : [...cl(slab, nx, nz, 0, true), ...cl(slab, nx, nz, 0, false)];
    for (const r of halves) if (r.length >= 3 && polyArea(r) >= 0.5) out.push({ poly: r.flatMap(v => [Math.round(v[0] * 10) / 10, Math.round(v[1] * 10) / 10]), slab: k });
  }
  return out;
}
export function decodePieces(s) {
  const out = []; let i = 0;
  while (i < s.length) { const h = +s.slice(i, i + 2) / 2; i += 2; if (s[i] === 't') { out.push({ h, rc: 'b9704f', flat: false }); i++; } else { out.push({ h, rc: s.slice(i, i + 6), flat: true }); i += 6; } }
  return out;
}
