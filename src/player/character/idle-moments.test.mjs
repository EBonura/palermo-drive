import assert from 'node:assert/strict';
import { momentAt, IDLE_CYCLE } from './idle-moments.js';
assert.equal(momentAt(0), null); assert.equal(momentAt(4.9), null); assert.equal(momentAt(NaN), null);
const seen = new Set(); let last = 0;
for (let t = 0; t < 120; t += 1 / 60) {
  const m = momentAt(t), w = m ? m.weight : 0;
  assert(w >= 0 && w <= 1 && Math.abs(w - last) < .08, 'a moment fades in and out');
  if (m) seen.add(m.index);
  last = w;
}
assert.equal(seen.size, IDLE_CYCLE);
console.log('Idle moments: a wait first, soft edges, all of them shown');
