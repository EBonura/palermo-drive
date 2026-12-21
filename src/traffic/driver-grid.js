// Forward-corridor searches use a snapshot: nobody moves until every driver
// has decided. One bit per vehicle preserves fleet order, including ties at
// junctions. Each bin sees its two neighbours. Keep the bin wider than the cutoff.
// Wrapping the axes every 32 bins can only add candidates, rejected by the corridor test.
// The original linear scan is cheaper for light traffic on JavaScriptCore.
export const GRID_MIN = 40;
export function driverGrid(width=32) {
  let axes, words = 0;
  const grid = { update, near, ids: null };
  function update(cars) {
    const n = cars.length;
    if (!words || n > words * 32) {
      words = Math.max(1, Math.ceil(n / 32));
      axes = new Uint32Array(words * 64);
      grid.ids = new Uint32Array(words * 32);
    }
    axes.fill(0);
    for (let i = 0; i < n; i++) {
      const { x, z } = cars[i];
      const ix = Math.floor(x / width), iz = Math.floor(z / width);
      const word = i >>> 5, bit = 1 << (i & 31);
      for (let k = -1; k <= 1; k++) {
        axes[((ix + k) & 31) * words + word] |= bit;
        axes[(32 + ((iz + k) & 31)) * words + word] |= bit;
      }
    }
  }
  function near(x, z) {
    let count = 0;
    const i = (Math.floor(x / width) & 31) * words;
    const j = (32 + (Math.floor(z / width) & 31)) * words;
    for (let k = 0; k < words; k++) {
      let bits = axes[i + k] & axes[j + k];
      while (bits) {
        const id = k * 32 + 31 - Math.clz32(bits & -bits);
        bits &= bits - 1;
        grid.ids[count++] = id;
      }
    }
    return count;
  }
  return grid;
}
