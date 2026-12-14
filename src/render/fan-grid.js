// The wall rays reach less than one tile. Lay out the camera tile and its
// eight neighbours together so each sample needs just one array lookup.
// Published height grids are immutable. A replacement or drop invalidates
// only its slot, including when the camera moves back across a tile edge.
export function createFanGrid(cells, empty) {
  const width = 3 * cells;
  const heights = new Float32Array(width * width).fill(empty);
  const sources = new Array(9);
  function update(grids, key, left, top) {
    for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) {
      const slot = 3 * z + x, src = grids.get(key(left + x, top + z));
      if (src === sources[slot]) continue;
      sources[slot] = src;
      let dest = cells * (z * width + x);
      for (let i = 0; i < cells * cells; i += cells, dest += width) {
        if (!src) heights.fill(empty, dest, dest + cells);
        else for (let j = 0; j < cells; j++) heights[dest + j] = src[i + j];
      }
    }
  }
  return { heights, width, update };
}
