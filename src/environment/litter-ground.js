// Bare hills use a triangulated grid 20 cm below groundY (world.js,
// terrainMesh). A bilinear height at the card centre can miss this mesh by
// much more on ridges. Leave paved tiles, cuts and quays on the street floor.
export function litterGround(world, groundY, floorY) {
  const hills = new Map(), key = (i, j) => i * 1000 + j;
  const layers = ['asphalt', 'raised', 'paving', 'median', 'green', 'verge', 'water', 'sand'];
  world?.onTile((event, t) => {
    const k = key(t.i, t.j);
    if (event !== 'full') { hills.delete(k); return; }
    const d = t.data;
    if (d.near && !d.structs?.length && !d.quays && !layers.some(l => d.streets?.[l]?.length))
      hills.set(k, { step: d.near.s });
  });

  return p => {
    const { x, z } = p;
    const tile = hills.size && hills.get(key(Math.floor(x / 500), Math.floor(z / 500)));
    if (!tile) { p.patch = null; return floorY(x, z); }
    const s = tile.step, x0 = Math.floor(x / s) * s, z0 = Math.floor(z / s) * s;
    // Cache four heights until this card crosses a grid line. Never hold
    // streamed tile data or retain a geometry buffer after GPU upload.
    if (p.patch !== tile || x0 !== p.x0 || z0 !== p.z0) {
      p.patch = tile; p.x0 = x0; p.z0 = z0;
      p.a = groundY(x0, z0) - 0.2;
      p.b = groundY(x0 + s, z0) - 0.2;
      p.c = groundY(x0, z0 + s) - 0.2;
      p.d = groundY(x0 + s, z0 + s) - 0.2;
      p.side = -1;
    }
    const u = x - x0, v = z - z0, side = u + v <= s ? 0 : 1;
    if (side !== p.side) {
      p.side = side;
      p.gx = (side ? p.d - p.c : p.b - p.a) / s;
      p.gz = (side ? p.d - p.b : p.c - p.a) / s;
      // Shortest rotation from up to this face's unit normal. The two
      // tangent axes stay orthogonal so large newspapers keep their shape.
      const inv = 1 / Math.sqrt(1 + p.gx*p.gx + p.gz*p.gz);
      p.nx = -p.gx * inv; p.nz = -p.gz * inv; p.ny = inv;
    }
    return side ? p.d + p.gx * (u-s) + p.gz * (v-s) : p.a + p.gx * u + p.gz * v;
  };
}

export function tiltCard(m, o, p) {
  const { nx, ny, nz } = p;
  const k = 1 / (1 + ny);
  for (let j = o; j < o + 12; j += 4) {
    const x = m[j], y = m[j+1], z = m[j+2];
    const dot = nx * x + nz * z, w = y - dot * k;
    m[j] = x + nx * w; m[j+1] = ny * y - dot; m[j+2] = z + nz * w;
  }
}
