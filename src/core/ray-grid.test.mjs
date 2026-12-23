import assert from 'node:assert/strict';
import { rayMeets } from './ray-grid.js';

// Against the plain way: every segment of every cell of the box around the line.
const cell = 16, m = new Map(), all = [];
const rnd = (a, b) => a + Math.random() * (b - a);
for (let i = 0; i < 900; i++) {
  const x = rnd(-150, 150), z = rnd(-150, 150), a = rnd(0, 7), l = rnd(.5, 40);
  const s = i % 9 ? [x, z, x + Math.sin(a) * l, z + Math.cos(a) * l] : [Math.round(x / 16) * 16, z, Math.round(x / 16) * 16, z + l];
  all.push(s);
  for (let ix = Math.floor(Math.min(s[0], s[2]) / cell); ix <= Math.floor(Math.max(s[0], s[2]) / cell); ix++)
    for (let iz = Math.floor(Math.min(s[1], s[3]) / cell); iz <= Math.floor(Math.max(s[1], s[3]) / cell); iz++) {
      const k = ix * 100003 + iz; if (!m.has(k)) m.set(k, []); m.get(k).push(s);
    }
}
let met = 0;
for (let n = 0; n < 60000; n++) {
  const a = n % 7 ? rnd(0, 7) : Math.floor(rnd(0, 4)) * Math.PI / 2, x = rnd(-140, 140), z = rnd(-140, 140), hx = Math.sin(a), hz = Math.cos(a), len = rnd(4, 28);
  const plain = all.some(s => {
    const ex = s[2] - s[0], ez = s[3] - s[1], den = hx * ez - hz * ex; if (Math.abs(den) < 1e-6) return false;
    const ax = s[0] - x, az = s[1] - z, t = (ax * ez - az * ex) / den, u = (ax * hz - az * hx) / den;
    return t > .3 && t < len && u >= 0 && u <= 1;
  });
  assert.equal(rayMeets(m, cell, x, z, hx, hz, len), plain, `line ${n}`);
  met += plain;
}
assert(met > 5000 && met < 55000);
console.log('Lines against walls: 60,000 agree with checking every wall');
