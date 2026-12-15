// Replay the real walker probe loop against the exhaustive heading search.
// No browser, live tiles or production debug hooks needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/streetlife/pedestrians.js', import.meta.url), 'utf8');
const probes = source.slice(source.indexOf('let runPen ='), source.indexOf('// ===', source.indexOf('const TURN_OFFS')));
let seed = 0, reads = 0, pattern = 0;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function walkCell(x, z) {
  reads++;
  if (pattern < 4) return pattern;
  const cell = Math.imul(Math.floor(x * 2), 73856093) ^ Math.imul(Math.floor(z * 2), 19349663);
  return (cell & 15) === 0 ? 0 : (cell & 7) < 2 ? 2 : 1;
}
const math = Object.create(Math);
math.random = random;
const { bestHeading, TURN_OFFS } = new Function('Math', 'walkCell', probes + '\nreturn { bestHeading, TURN_OFFS };')(math, walkCell);

function exhaustive(x, z, base, offs, maxd, pk) {
  let best = base + Math.PI, bs = 0.4;
  for (const o of offs) {
    const a = base + o, sx = Math.sin(a) * 0.5, sz = Math.cos(a) * 0.5;
    let px = x, pz = z, pen = 0, r = maxd;
    for (let d = 0.5; d <= maxd; d += 0.5) {
      const c = walkCell(px += sx, pz += sz);
      if (!c) { r = d - 0.5; break; }
      if (c === 2) pen++;
    }
    const s = r - pen * pk - Math.abs(o) * 0.25 + random() * 1.3;
    if (r >= 1.5 && s > bs) { bs = s; best = a; }
  }
  return best;
}

const spawn = [0, 0.4, -0.4, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.1];
let before = 0, after = 0;
for (let i = 0; i < 30000; i++) {
  pattern = i % 7;
  const maxd = 4 + 2 * (i % 3);
  const args = [i / 31 - 500, 450 - i / 23, i % 6.28, maxd === 8 ? spawn : TURN_OFFS, maxd, Math.fround((i % 71) / 100)];
  seed = i; reads = 0;
  const expected = exhaustive(...args), expectedSeed = seed;
  before += reads;
  seed = i; reads = 0;
  assert.equal(bestHeading(...args), expected);
  assert.equal(seed, expectedSeed);
  after += reads;
}
assert.ok(after < before);
console.log('30,000 identical heading choices and random streams, mask reads', before, '->', after);
