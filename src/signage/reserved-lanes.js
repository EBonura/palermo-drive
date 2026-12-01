// Convex pieces are emitted in world coordinates, including padded tile seams.
export function busCorridors(records) {
  if (!Array.isArray(records)) return [];
  return records.filter(r => r?.k === 'bus' && Array.isArray(r.p) && r.p.length >= 6 &&
    r.p.length % 2 === 0 && r.p.every(Number.isFinite)).map(r => {
    const xs = r.p.filter((_, i) => i % 2 === 0), zs = r.p.filter((_, i) => i % 2 === 1);
    return { p: r.p, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) };
  });
}

export function carIntersectsBusCorridors(corridors, x, z, hx, hz, length, width) {
  const fx = hx * length / 2, fz = hz * length / 2, wx = -hz * width / 2, wz = hx * width / 2;
  const car = [[x + fx + wx, z + fz + wz], [x + fx - wx, z + fz - wz],
    [x - fx - wx, z - fz - wz], [x - fx + wx, z - fz + wz]];
  const rx = Math.abs(fx) + Math.abs(wx), rz = Math.abs(fz) + Math.abs(wz);
  for (const { p, minx, maxx, minz, maxz } of corridors) {
    if (x + rx < minx || x - rx > maxx || z + rz < minz || z - rz > maxz) continue;
    const polygon = [];
    for (let i = 0; i < p.length; i += 2) polygon.push([p[i], p[i + 1]]);
    let separated = false;
    for (const shape of [car, polygon]) {
      for (let i = 0; i < shape.length; i++) {
        const a = shape[i], b = shape[(i + 1) % shape.length], nx = b[1] - a[1], nz = a[0] - b[0];
        if (!nx && !nz) continue;
        const cp = car.map(q => q[0] * nx + q[1] * nz), pp = polygon.map(q => q[0] * nx + q[1] * nz);
        if (Math.max(...cp) < Math.min(...pp) || Math.max(...pp) < Math.min(...cp)) { separated = true; break; }
      }
      if (separated) break;
    }
    if (!separated) return true;
  }
  return false;
}
