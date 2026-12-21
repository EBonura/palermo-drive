// A footprint belongs to one world tile, but may reach several blocks
// into another (notably Piazza Marina). Index only these overhangs. A
// late tile invalidates exactly the masks a cold load would draw differently.
export function createWalkerBorders(lookup, size) {
  const blocks = new Map(), empty = [];
  const key = (x, z) => x * 65536 + z;
  function update(w, add) {
    for (const it of w.bld) {
      if (it.a > w.x0 + 1 && it.b > w.z0 + 1 && it.c < w.x1 - 1 && it.d < w.z1 - 1) continue;
      const x1 = Math.floor((it.c + 1) / size), z1 = Math.floor((it.d + 1) / size);
      for (let x = Math.floor((it.a - 1) / size); x <= x1; x++) {
        for (let z = Math.floor((it.b - 1) / size); z <= z1; z++) {
          const i = Math.floor(x / 8), j = Math.floor(z / 8);
          if (i === w.i && j === w.j) continue;
          const id = key(x,z), list = blocks.get(id);
          if (add) {
            if (list) list.push(it);
            else blocks.set(id, [it]);
          } else {
            const index = list?.indexOf(it) ?? -1;
            if (index < 0) continue;
            list.splice(index, 1);
            if (!list.length) blocks.delete(id);
          }
          const other = lookup(i,j), k = (z & 7) * 8 + (x & 7);
          if (other?.blocks[k]) {
            // Rebuild on the existing mask budget. The parking overlay
            // and route revalidation already follow this block's version.
            other.blocks[k] = null;
            other.parkingVersion[k]++;
          }
        }
      }
    }
  }
  return { at: (x,z) => blocks.get(key(x,z)) || empty, add: w => update(w,true), remove: w => update(w,false) };
}
