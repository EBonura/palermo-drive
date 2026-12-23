// node tools/tests/tint-ring.mjs: with the ring of tools/build/tint-ring.mjs both sides of every tile border read the same four cells, so they come to the same colour.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { tintRings } from '../build/tint-ring.mjs';

const dir = 'world/tiles', ids = new Set(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))), ring = tintRings(dir), FLAT = '88'.repeat(729);
const cell = (s, i, j) => s.substr((j * 27 + i) * 2, 2);
let borders = 0, coloured = 0;
for (const id of ids) {
  const [i, j] = id.split('_').map(Number), own = ring(id);
  for (const [di, dj] of [[1, 0], [0, 1]]) {
    const to = (i + di) + '_' + (j + dj); if (!ids.has(to)) continue;
    const next = ring(to); borders++;
    for (const grp of ['t', 'a']) {
      const A = own?.[grp] || FLAT, B = next?.[grp] || FLAT; if (A !== FLAT || B !== FLAT) coloured++;
      for (let q = 1; q < 26; q++) for (let e = 0; e < 2; e++)
        assert.equal(di ? cell(A, 25 + e, q) : cell(A, q, 25 + e), di ? cell(B, e, q) : cell(B, q, e), `${id} to ${to}, ${grp}, cell ${q}`);
    }
  }
}
assert.ok(borders > 1000 && coloured > 1000);
console.log({ borders, coloured });
