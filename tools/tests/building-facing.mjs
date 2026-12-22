// The triangles of a building sorted by the way they face (src/render/facing.js): a group is left out only when every triangle of it faces away from the eye, and a street's back walls are left out.
import assert from 'node:assert/strict';
import { BINS, facesAway, facingBins } from '../../src/render/facing.js';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let away = 0, sent = 0, back = 0;
for (let run = 0; run < 200; run++) {
  const bins = facingBins(8), parts = 1 + (run % 5), turn = rnd() * 6.3, groups = new Map();
  for (let i = 0; i < 300; i++) {
    const part = i % parts, ox = 4000 + part * 50, oz = -9000, a = turn + Math.floor(rnd() * 4) * Math.PI / 2 + (run % 3 ? 0 : rnd() * 0.4), x = ox + (rnd() - 0.5) * 60, z = oz + (rnd() - 0.5) * 60, y = rnd() * 20, w = rnd() * 6, up = i % 7 === 0;
    // a wall facing (cos a, sin a), or a piece of roof
    const t = up ? [[x, y, z], [x, y + rnd(), z + w], [x + w, y, z]] : [[x, y, z], [x, y + 3, z], [x - Math.sin(a) * w, y, z + Math.cos(a) * w]];
    if (i % 50 === 0) t[2] = t[1];   // no area
    const g = bins.add(part, ox, oz, ...t[0], ...t[1], ...t[2]); assert.equal(Math.floor(g / BINS), part);
    if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t);
  }
  const F = bins.done(parts);
  for (let e = 0; e < 40; e++) {
    const eye = [4000 + (rnd() - 0.3) * 400, rnd() * 30, -9000 + (rnd() - 0.5) * 400];
    for (const [g, ts] of groups) {
      const out = facesAway(F, g, ...eye); out ? away += ts.length : sent += ts.length;
      for (const [a, b, c] of ts) {
        const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), d = (u[1] * v[2] - u[2] * v[1]) * (eye[0] - a[0]) + (u[2] * v[0] - u[0] * v[2]) * (eye[1] - a[1]) + (u[0] * v[1] - u[1] * v[0]) * (eye[2] - a[2]);
        if (d <= 0) back++; if (out) assert.ok(d <= 0, 'a triangle that shows was left out');
      }
    }
  }
}
assert.ok(away > back * 0.5, `only ${away} of ${back} left out`);
console.log(`facing: ${away} triangles left out of ${away + sent}, ${back} face away, none that shows`);
