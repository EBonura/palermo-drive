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
  const left = x - rx, right = x + rx, top = z - rz, bottom = z + rz;
  for (let i = 0; i < corridors.length; i++) {
    const piece = corridors[i];
    if (right < piece.x[0] || left > piece.x[1] || bottom < piece.z[0] || top > piece.z[1]) continue;
    const { p, axes } = piece;
    const along = x * hx + z * hz, across = -x * hz + z * hx;
    // Project both car axes in one pass, with no temporary extent arrays.
    let minL = Infinity, maxL = -Infinity, minW = Infinity, maxW = -Infinity;
    for (let j = 0; j < p.length; j += 2) {
      const l = p[j] * hx + p[j+1] * hz, w = -p[j] * hz + p[j+1] * hx;
      minL = Math.min(minL, l); maxL = Math.max(maxL, l);
      minW = Math.min(minW, w); maxW = Math.max(maxW, w);
    }
    if (along + halfL < minL || along - halfL > maxL || across + halfW < minW || across - halfW > maxW) continue;
    let separated = false;
    for (let j = 0; j < axes.length; j++) {
      const axis = axes[j], nx = axis[0], nz = axis[1];
      const center = x * nx + z * nz;
      const radius = Math.abs(hx * nx + hz * nz) * halfL + Math.abs(-hz * nx + hx * nz) * halfW;
      if (center + radius < axis[2] || center - radius > axis[3]) { separated = true; break; }
    }
    if (!separated) return true;
  }
  return false;
}

// A tile may try hundreds of parking positions against over 150 pieces.
// Index each piece in every 32 m cell that could contain a car centre.
// Larger footprints and unusually long pieces retain the full scan.
export function parkingLaneTest(corridors) {
  if (!corridors.length) return null;
  const full = (x, z, hx, hz, length, width) =>
    carIntersectsReservedCorridors(corridors, x, z, hx, hz, length, width);
  if (corridors.length < 24) return full;
  const bins = new Map(), margin = 8;
  for (const piece of corridors) {
    const a = Math.floor((piece.x[0] - margin) / 32), b = Math.floor((piece.x[1] + margin) / 32);
    const c = Math.floor((piece.z[0] - margin) / 32), d = Math.floor((piece.z[1] + margin) / 32);
    if (b - a > 32 || d - c > 32 || Math.abs(a) > 1e6 || Math.abs(c) > 1e6) return full;
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) {
      const key = i * 65536 + j;
      let bin = bins.get(key);
      if (!bin) bins.set(key, bin = []);
      bin.push(piece);
    }
  }
  return (x, z, hx, hz, length, width) => {
    if (length + width > 2 * margin || Math.abs(hx) > 1 || Math.abs(hz) > 1) return full(x, z, hx, hz, length, width);
    const bin = bins.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32));
    return !!bin && carIntersectsReservedCorridors(bin, x, z, hx, hz, length, width);
  };
}
