// The two maps batch the footprints into nonzero-fill paths. The baked
// polygons have mixed winding. Make every shell positive and every courtyard
// negative, so an adjacent or overlapping building cannot erase another.
function ring(path, p, hole) {
  if (!p || p.length < 6) return;
  let area = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    area += p[j] * p[i + 1] - p[i] * p[j + 1];
  path.moveTo(p[0], p[1]);
  if ((area < 0) === hole) {
    for (let i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
  } else {
    for (let i = p.length - 2; i > 0; i -= 2) path.lineTo(p[i], p[i + 1]);
  }
  path.closePath();
}
export function footprint(path, b) {
  if (!b.p || b.p.length < 6) return;
  ring(path, b.p, false);
  if (b.holes) for (const h of b.holes) ring(path, h, true);
}
