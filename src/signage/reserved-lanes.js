// Convex pieces are emitted in world coordinates, including padded tile seams.
export function reservedCorridors(records, kind) {
  if (!Array.isArray(records)) return [];
  const corridors = [];
  for (const record of records) {
    const p = record?.p;
    if (record?.k !== kind || !Array.isArray(p) || p.length < 6 || p.length % 2 || !p.every(Number.isFinite)) continue;
    const axes = [];
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      const nx = p[j + 1] - p[i + 1], nz = p[i] - p[j];
      if (nx || nz) axes.push([nx, nz, ...extent(p, nx, nz)]);
    }
    if (axes.length >= 3) corridors.push({ p, axes, x: extent(p, 1, 0), z: extent(p, 0, 1) });
  }
  return corridors;
}

function extent(p, nx, nz) {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const value = p[i] * nx + p[i + 1] * nz;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return [min, max];
}

export function carIntersectsReservedCorridors(corridors, x, z, hx, hz, length, width) {
  const halfL = length / 2, halfW = width / 2;
  const rx = Math.abs(hx) * halfL + Math.abs(hz) * halfW;
  const rz = Math.abs(hz) * halfL + Math.abs(hx) * halfW;
  for (const { p, axes, x: [minx, maxx], z: [minz, maxz] } of corridors) {
    if (x + rx < minx || x - rx > maxx || z + rz < minz || z - rz > maxz) continue;
    const along = x * hx + z * hz, across = -x * hz + z * hx;
    const [minL, maxL] = extent(p, hx, hz), [minW, maxW] = extent(p, -hz, hx);
    if (along + halfL < minL || along - halfL > maxL || across + halfW < minW || across - halfW > maxW) continue;
    let separated = false;
    for (const [nx, nz, min, max] of axes) {
      const center = x * nx + z * nz;
      const radius = Math.abs(hx * nx + hz * nz) * halfL + Math.abs(-hz * nx + hx * nz) * halfW;
      if (center + radius < min || center - radius > max) { separated = true; break; }
    }
    if (!separated) return true;
  }
  return false;
}
