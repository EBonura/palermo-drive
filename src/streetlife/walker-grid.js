// Broad phase over the existing 1.5 m cells. Wrapping can only add neighbours.
// Keep a second bit for two walkers sharing a cell, so we can ignore self.
export function walkerGrid() {
  const rows = new Uint32Array(128), shared = new Uint32Array(128);
  function reset() { rows.fill(0); shared.fill(0); }
  function add(x, z) {
    const bit = 1 << x, row = z & 127;
    shared[row] |= rows[row] & bit;
    rows[row] |= bit;
  }
  function isolated(x, z) {
    const bit = 1 << x, sides = (1 << (x - 1)) | (1 << (x + 1)), row = z & 127;
    return !((shared[row] & bit) | (rows[row] & sides) |
      ((rows[(z - 1) & 127] | rows[(z + 1) & 127]) & (bit | sides)));
  }
  return {reset, add, isolated};
}
