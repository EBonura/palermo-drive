import { frame, mul, PI, RNG, rotY } from '../lmc-kit.js';

/** Interpolate the landward edge of a surveyed beach from ordered [Z, X] samples. */
export function shorelineX(points, z) {
  if (z <= points[0][0]) return points[0][1];
  for (let i = 0; i < points.length - 1; i++) {
    const [za, xa] = points[i], [zb, xb] = points[i + 1];
    if (z >= za && z <= zb) return xa + (xb - xa) * (z - za) / (zb - za);
  }
  return points[points.length - 1][1];
}

function seaNormal(points, tangentSpan, z) {
  const dx = shorelineX(points, z + tangentSpan) - shorelineX(points, z - tangentSpan);
  const length = Math.hypot(dx, 2 * tangentSpan);
  return [2 * tangentSpan / length, -dx / length];
}

export function bearingFrame(x, y, z, angle) {
  return frame(x, y, z, Math.sin(angle), Math.cos(angle));
}

export function* shorelineFrames({ layout, shoreProfile }, terrain) {
  const { range: [start, end], spacing, seed, pattern } = layout;
  const { points, tangentSpan } = shoreProfile;
  if (pattern === 'lamps') {
    const { setback, libertyEnd } = shoreProfile.lamps;
    for (let z = start; z <= end; z += spacing) {
      const [nx, nz] = seaNormal(points, tangentSpan, z);
      const x = shorelineX(points, z) - setback * nx, zz = z - setback * nz;
      const yaw = Math.atan2(nx, nz);
      yield { name: z < libertyEnd ? 'liberty' : 'seaside', matrix: bearingFrame(x, terrain(x, zz), zz, yaw) };
    }
    return;
  }
  const { cabin, grid, exclusion } = shoreProfile;
  const { wallTints, roofTints } = cabin;
  const [ex, ez, radius] = exclusion;
  const positionRng = RNG(seed), tintRng = RNG(seed + grid.tintSeedOffset);
  const [waterLimit, waterMargin, waterLevel] = grid.water;
  const [alongStart, alongStep, aisleOffset] = grid.rows;
  const [minCount, maxCount] = grid.count;
  for (let z = start; z <= end; z += spacing + Math.floor(positionRng() * grid.spacingJitter)) {
    const [nx, nz] = seaNormal(points, tangentSpan, z);
    const px = shorelineX(points, z) + grid.inset * nx, pz = z + grid.inset * nz;
    if (Math.hypot(px - ex, pz - ez) < radius) continue;
    let shoreWidth = 0;
    while (shoreWidth < waterLimit && terrain(px + nx * shoreWidth, pz + nz * shoreWidth) > waterLevel) shoreWidth++;
    const count = Math.min(maxCount, Math.floor((shoreWidth - waterMargin) / alongStep));
    if (count < minCount) continue;
    const firstTint = (positionRng() * wallTints.length) | 0;
    const secondTint = positionRng() < grid.matchTint ? firstTint : (positionRng() * wallTints.length) | 0;
    for (const [row, sharedTint] of [firstTint, secondTint].entries()) {
      const offset = (row ? 1 : -1) * aisleOffset;
      for (let i = 0; i < count; i++) {
        const distance = alongStart + i * alongStep;
        const x = px + nx * distance - nz * offset, zz = pz + nz * distance + nx * offset;
        const y = terrain(x, zz);
        if (y < waterLevel) continue;
        const world = frame(x, y, zz, nx, nz);
        const matrix = row ? mul(world, rotY(PI)) : world;
        const wallTint = tintRng() < grid.sharedTint ? wallTints[sharedTint] : wallTints[(tintRng() * wallTints.length) | 0];
        const roofTint = roofTints[(tintRng() * roofTints.length) | 0];
        const number = Math.abs(Math.imul(Math.round(x * 10) ^ Math.imul(Math.round(zz * 10), 73856093), 2654435761)) >>> 8;
        yield { name: 'cabins', matrix, cabin: { wallTint, roofTint, plate: number % cabin.plates.length } };
      }
    }
  }
}
