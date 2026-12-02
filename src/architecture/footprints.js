// Project a mapped footprint into its facade frame for clipping, roofs and solid outlines.
export function facadeFootprint({ p, origin: [ox, oz], face: [nx, nz] }) {
  const toWorld = (x, z) => [ox + x * nz + z * nx, oz - x * nx + z * nz];
  const points = [], local = [];
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i], z = p[i + 1], dx = x - ox, dz = z - oz;
    points.push([x, z]);
    local.push([dx * nz - dz * nx, dx * nx + dz * nz]);
  }
  function clip(depth) {
    const outline = [];
    for (let i = 0; i < local.length; i++) {
      const a = local[i], b = local[(i + 1) % local.length];
      const fa = depth - a[1], fb = depth - b[1];
      if (fa >= 0) outline.push(toWorld(...a));
      if ((fa >= 0) !== (fb >= 0)) {
        const k = fa / (fa - fb);
        outline.push(toWorld(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k));
      }
    }
    return outline;
  }
  const ring = (x0, x1, z0, z1) => [toWorld(x0, z0), toWorld(x1, z0), toWorld(x1, z1), toWorld(x0, z1)].flat();
  return { points, local, toWorld, clip, ring };
}

// Return the local X/Z outline of the authored collision section, when the asset has one.
export function architecturalCollisionFootprint(definition, x = 0) {
  const { profile } = definition;
  if (definition.generator !== 'column' || profile.collision === undefined) return null;
  const { width, depth: [back, front] } = profile.base[profile.collision.baseSection];
  const left = x - width / 2, right = x + width / 2;
  return [[left, back], [right, back], [right, front], [left, front]];
}
