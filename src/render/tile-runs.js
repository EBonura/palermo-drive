// A replacement rebuilds every active index from zero, so this prefix
// supersedes even pending uploads from frames when the chunk was culled.
// Three still allocates the full buffer on first use and after GL restore.
export function publishTerrain(mesh, n) {
  const { geometry } = mesh, index = geometry.index;
  geometry.setDrawRange(0, n);
  index.clearUpdateRanges();
  if (n && n < index.count) index.addUpdateRange(0, n);
  index.needsUpdate = true;
  mesh.visible = n > 0;
}

// The far city and hills are already indexed in tile order. Their indices
// change as the streamer swaps in nearby tiles. Publish the bounds and index
// intervals together every time the active set changes, without sorting it.
export function tileRuns(mesh, capacity) {
  const u = mesh.userData;
  const runs = u.leanRuns ||= {
    start: new Int32Array(capacity), count: new Int32Array(capacity),
    firsts: new Int32Array(capacity), counts: new Int32Array(capacity),
    boxes: new Float32Array(6 * capacity)
  };
  runs.n = 0;
  runs.frame = -1;
  let used = 0;
  return {
    add(start, count, x, z, size, top, bottom, depth = size) {
      if (!count) return;
      runs.start[used] = start; runs.count[used] = count;
      const b = runs.boxes, i = 6 * used++;
      b[i] = x; b[i+1] = z; b[i+2] = x + size; b[i+3] = z + depth;
      b[i+4] = top; b[i+5] = bottom;
    },
    finish() { u.leanSub = runs.boxes.subarray(0, 6 * used); }
  };
}
