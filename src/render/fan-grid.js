// The wall rays reach less than one tile. Lay out the camera tile and its
// eight neighbours together so each sample needs just one array lookup.
// Published height grids are immutable. A replacement or drop invalidates
// only its slot, including when the camera moves back across a tile edge.
export function createFanGrid(cells, empty) {
  const width = 3 * cells;
  const heights = new Float32Array(width * width).fill(empty);
  const sources = new Array(9).fill(null);
  const clear = new Uint8Array(width * width), cache = new WeakMap();
  const blank = clearRadii(null, cells, empty);
  function update(grids, key, left, top) {
    for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) {
      const slot = 3 * z + x, src = grids.get(key(left + x, top + z));
      if (src === sources[slot]) continue;
      sources[slot] = src;
      let radii = src ? cache.get(src) : blank;
      if (!radii) cache.set(src, radii = clearRadii(src, cells, empty));
      let dest = cells * (z * width + x);
      for (let i = 0; i < cells * cells; i += cells, dest += width) {
        if (!src) heights.fill(empty, dest, dest + cells);
        else heights.set(src.subarray(i, i + cells), dest);
        clear.set(radii.subarray(i, i + cells), dest);
      }
    }
  }
  return { heights, clear, width, update };
}

// Chessboard distance to the nearest occupied cell, counting the outside
// of this tile as occupied. A unit ray moves at most one cell per axis
// per near sample. A radius of n therefore certifies the next n near
// samples (or floor(n/2) far samples) are also empty, at any heading.
// Never carry the certificate across a seam where a neighbour can change.
export function clearRadii(src, cells, empty) {
  const dist = new Uint8Array(cells * cells);
  for (let z = 1; z < cells - 1; z++) {
    let i = z*cells + 1;
    for (let x = 1; x < cells - 1; x++, i++) {
      if (src && src[i] !== empty) continue;
      dist[i] = 1 + Math.min(dist[i-1], dist[i-cells-1], dist[i-cells], dist[i-cells+1]);
    }
  }
  for (let z = cells - 2; z > 0; z--) {
    let i = z*cells + cells - 2;
    for (let x = cells - 2; x > 0; x--, i--) {
      if (dist[i]) dist[i] = Math.min(dist[i], 1 + Math.min(dist[i+1], dist[i+cells-1], dist[i+cells], dist[i+cells+1]));
    }
  }
  // The recurrence starts with zero on the border, so subtract one
  // beside occupied cells (and keep the same conservative border bias).
  for (let i = 0; i < dist.length; i++) if (dist[i]) dist[i]--;
  return dist;
}
