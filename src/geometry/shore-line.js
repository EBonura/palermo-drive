// A line of [x, z] with metres along it: at(s, d) is the point d metres to its right hand (inland, when the sea is on the left), off(s) the frame there
export function shoreLine(pts) {
  const seg = []; let S = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue; seg.push({ s: S, L, ax, az, tx: (bx - ax) / L, tz: (bz - az) / L }); S += L; }
  // the direction turns over the last and first 5 m of two segments, so rows of stones neither cross nor open at a bend
  const dir = (s) => {
    let k = seg.findIndex(q => s < q.s + q.L); if (k < 0) k = seg.length - 1; const q = seg[k], a = seg[k - 1], b = seg[k + 1], u = s - q.s, R = Math.min(5, q.L / 2); let tx = q.tx, tz = q.tz;
    if (a && u < R) { const w = 0.5 - u / R / 2; tx = q.tx * (1 - w) + a.tx * w; tz = q.tz * (1 - w) + a.tz * w; } else if (b && q.L - u < R) { const w = 0.5 - (q.L - u) / R / 2; tx = q.tx * (1 - w) + b.tx * w; tz = q.tz * (1 - w) + b.tz * w; }
    const l = Math.hypot(tx, tz) || 1; return [q.ax + q.tx * u, q.az + q.tz * u, tx / l, tz / l];
  };
  return { length: S, dir, at: (s, d) => { const [x, z, tx, tz] = dir(s); return [x - tz * d, z + tx * d]; } };
}
