// A lookup grid that never changes once it is built: cell -> its items, in the order they were added. A Map with one short array for every cell keeps, for each, an object, room for
// 17 items whatever it holds, and a boxed number for every fraction; here the cells and all their items are three typed arrays.
//   const g = new FlatGrid(add => { ... add(key, item) ... });   (called twice with the same additions: once to count, once to fill; keys are whole numbers of 32 bits)
//   const c = g.cell(key); if (c >= 0) for (let i = g.at[c]; i < g.at[c + 1]; i++) g.items[i]
export class FlatGrid {
  constructor(visit, Items = Int32Array) {
    let bits = 6, keys = new Int32Array(64), n = new Int32Array(64), used = 0, total = 0;
    const slot = k => { const mask = keys.length - 1; let s = Math.imul(k, 0x9E3779B1) >>> 32 - bits; while (n[s] && keys[s] !== k) s = s + 1 & mask; return s; };
    visit(k => {
      const s = slot(k); total++;
      if (n[s]++) return;
      keys[s] = k;
      if (++used * 4 <= keys.length * 3) return;
      const K = keys, N = n; bits++; keys = new Int32Array(K.length * 2); n = new Int32Array(K.length * 2);
      for (let i = 0; i < K.length; i++) if (N[i]) { const q = slot(K[i]); keys[q] = K[i]; n[q] = N[i]; }
    });
    const at = new Int32Array(keys.length + 1); for (let i = 0; i < keys.length; i++) at[i + 1] = at[i] + n[i];
    const items = new Items(total), next = at.slice(0, keys.length);
    visit((k, item) => { items[next[slot(k)]++] = item; });
    this.keys = keys; this.at = at; this.items = items; this.shift = 32 - bits;
  }
  cell(k) {
    const { keys, at } = this, mask = keys.length - 1;
    let s = Math.imul(k, 0x9E3779B1) >>> this.shift;
    for (; at[s] !== at[s + 1]; s = s + 1 & mask) if (keys[s] === k) return s;
    return -1;
  }
}
// For the grids that do change: each list again without its spare room (it grows again when something is added).
export function trimLists(map, keys = map.keys()) { for (const k of keys) { const l = map.get(k); if (l) map.set(k, l.slice()); } }
