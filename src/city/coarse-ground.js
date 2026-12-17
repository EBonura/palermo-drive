import { tileRuns } from '../render/tile-runs.js';

// The fallback grid has 100 m cells in chunks of at most 80 by 80.
// Keep the extrema of each kilometre square before upload frees positions.
// The squares on the manifest boundary may be smaller than a kilometre.
export function groundBlocks(pos, vx, vz) {
  const blocks = [];
  for (let z = 0; z < vz - 1; z += 10) for (let x = 0; x < vx - 1; x += 10) {
    const endX = Math.min(x + 10, vx - 1), endZ = Math.min(z + 10, vz - 1);
    let top = -Infinity, bottom = Infinity;
    for (let j = z; j <= endZ; j++) for (let i = x; i <= endX; i++) {
      const y = pos[3 * (j * vx + i) + 1];
      top = Math.max(top, y); bottom = Math.min(bottom, y);
    }
    blocks.push({ x, z, endX, endZ, top, bottom });
  }
  // The renderer keeps a contiguous span between the first and last
  // visible blocks. Order by bearing from the city, so narrow street
  // views don't pull in every intermediate row. No cell is removed.
  const midX = (pos[0] + pos[pos.length - 3]) / 2;
  const midZ = (pos[2] + pos[pos.length - 1]) / 2;
  function bearing(b) {
    const x = pos[0] + (b.x + b.endX) * 50, z = pos[2] + (b.z + b.endZ) * 50;
    return Math.atan2(z * midX - x * midZ, x * midX + z * midZ);
  }
  blocks.sort((a, b) => bearing(a) - bearing(b));
  return blocks;
}

// Hidden and high-detail tiles change without rebuilding the coarse mesh.
// Publish each range with the index buffer that it addresses.
export function indexGround(c, F, hidden, fine, key) {
  const { mesh, idx, blocks, vx } = c, s = F.s;
  const runs = tileRuns(mesh, blocks.length);
  let n = 0;
  for (const b of blocks) {
    const start = n, x = F.x0 + (c.ci0 + b.x) * s, z = F.z0 + (c.cj0 + b.z) * s;
    // All cells in a 500 m tile share the same visibility. Reuse the
    // row mask until the next tile boundary. Edge chunks can begin part
    // way through a tile. Each block is at most ten columns wide.
    let row = -Infinity, mask = 0, left = 10, right = 0, first = b.endZ, last = b.z;
    for (let j = b.z; j < b.endZ; j++) {
      const tz = Math.floor((z + (j - b.z) * s) / 500);
      if (row !== tz) {
        row = tz;
        mask = 0;
        let column = -Infinity, visible = false;
        for (let i = b.x; i < b.endX; i++) {
          const tx = Math.floor((x + (i - b.x) * s) / 500);
          if (column !== tx) {
            const tk = key(tx, tz);
            visible = !hidden.has(tk) && !fine?.has(tk);
            column = tx;
          }
          if (visible) mask |= 1 << (i - b.x);
        }
      }
      if (!mask) continue;
      first = Math.min(first, j);
      last = j + 1;
      left = Math.min(left, 31 - Math.clz32(mask & -mask));
      right = Math.max(right, 32 - Math.clz32(mask));
      for (let bits = mask, k = j * vx + b.x; bits; bits >>>= 1, k++) {
        if (!(bits & 1)) continue;
        idx[n++] = k; idx[n++] = k + vx; idx[n++] = k + 1;
        idx[n++] = k + 1; idx[n++] = k + vx; idx[n++] = k + vx + 1;
      }
    }
    if (n === start) continue;
    // Streamed terrain and fine hills can leave just a sliver of a block.
    // Use the uploaded grid's exact height convention, including edge nodes.
    let top = b.top, bottom = b.bottom;
    if (n - start < 6 * (b.endX - b.x) * (b.endZ - b.z)) {
      top = -Infinity; bottom = Infinity;
      for (let j = first; j <= last; j++) {
        const offset = (c.cj0 + j) * F.nx + c.ci0 + b.x;
        for (let i = left; i <= right; i++) {
          const h = Math.fround(Math.fround(F.h[offset + i]) - 0.6);
          top = Math.max(top, h); bottom = Math.min(bottom, h);
        }
      }
    }
    runs.add(start, n - start, x + left * s, z + (first - b.z) * s,
      (right - left) * s, top, bottom, (last - first) * s);
  }
  runs.finish();
  mesh.userData.leanRuns.singleSpan = true;
  mesh.geometry.setDrawRange(0, n);
  mesh.geometry.index.needsUpdate = true;
  mesh.visible = n > 0;
}
