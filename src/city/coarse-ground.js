import { tileRuns } from '../render/tile-runs.js';

// The fallback grid has 100 m cells in chunks of at most 40 by 40.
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
    for (let j = b.z; j < b.endZ; j++) for (let i = b.x; i < b.endX; i++) {
      const tk = key(Math.floor((x + (i - b.x) * s) / 500), Math.floor((z + (j - b.z) * s) / 500));
      if (hidden.has(tk) || fine?.has(tk)) continue;
      const k = j * vx + i;
      idx[n++] = k; idx[n++] = k + vx; idx[n++] = k + 1;
      idx[n++] = k + 1; idx[n++] = k + vx; idx[n++] = k + vx + 1;
    }
    runs.add(start, n - start, x, z, (b.endX - b.x) * s, b.top, b.bottom, (b.endZ - b.z) * s);
  }
  runs.finish();
  mesh.userData.leanRuns.singleSpan = true;
  mesh.geometry.setDrawRange(0, n);
  mesh.geometry.index.needsUpdate = true;
  mesh.visible = n > 0;
}
