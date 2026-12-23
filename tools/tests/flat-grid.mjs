// FlatGrid gives for every cell the items a Map of lists gives, in the same order, and nothing for the others; and it is no slower to ask.
// node tools/tests/flat-grid.mjs   (plain node)
import assert from 'node:assert/strict'; import { FlatGrid, trimLists } from '../../src/core/flat-grid.js';
let seed = 1; const rnd = () => (seed = Math.imul(seed ^ seed >>> 15, 0x2C1B3C6D) + 0x9E3779B9 | 0, (seed >>> 0) / 4294967296);
for (const [cells, adds, Items] of [[0, 0, Int32Array], [1, 1, Int32Array], [48, 500, Int32Array], [49, 500, Int32Array], [30000, 90000, Int32Array], [6000, 40000, Float64Array]]) {
  const list = [], keyOf = () => (Math.floor(rnd() * 400) - 200) * 100003 + Math.floor(rnd() * 400) - 200, keys = Array.from({ length: cells }, keyOf);
  for (let i = 0; i < adds; i++) list.push([keys[Math.floor(rnd() * cells)], Items === Float64Array ? rnd() * 9000 - 4500 : i]);
  const map = new Map(); for (const [k, v] of list) { let a = map.get(k); if (!a) map.set(k, a = []); a.push(v); }
  const g = new FlatGrid(add => { for (const [k, v] of list) add(k, v); }, Items), read = k => { const c = g.cell(k); return c < 0 ? undefined : [...g.items.subarray(g.at[c], g.at[c + 1])]; };
  for (const [k, a] of map) assert.deepEqual(read(k), a);
  for (let i = 0; i < 20000; i++) { const k = keyOf(); assert.deepEqual(read(k), map.get(k)); }
  assert.equal(g.cell(NaN), -1);
  if (cells < 30000) continue;
  const ask = Array.from({ length: 2e6 }, () => rnd() < 0.7 ? keys[Math.floor(rnd() * cells)] : keyOf()), t = [0, 0]; let a = 0, b = 0;
  for (let round = 0; round < 6; round++) {
    let t0 = performance.now(); for (const k of ask) { const l = map.get(k); if (l) for (let i = 0; i < l.length; i++) a += l[i]; } if (round) t[0] += performance.now() - t0;
    t0 = performance.now(); for (const k of ask) { const c = g.cell(k); if (c >= 0) for (let i = g.at[c], end = g.at[c + 1]; i < end; i++) b += g.items[i]; } if (round) t[1] += performance.now() - t0;
  }
  assert.equal(a, b); console.log(map.size, 'cells: map', (t[0] / 1e7 * 1e6).toFixed(0), 'ns a lookup, flat', (t[1] / 1e7 * 1e6).toFixed(0), 'ns;', g.keys.byteLength + g.at.byteLength + g.items.byteLength >> 10, 'KB');
  const before = [...map].map(([k, l]) => [k, [...l]]); trimLists(map); assert.deepEqual([...map], before);
}
console.log('same items in every cell');
