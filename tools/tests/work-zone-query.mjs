// node tools/tests/work-zone-query.mjs [--bench]
import assert from 'node:assert/strict';
import { placed, workZoneQuery } from '../../src/roads/ramp-spots.js';

const zones = placed(), near = workZoneQuery(zones);
const obstacles = [];
near(0, 0, 1e4, obstacles);
assert.equal(obstacles.length, zones.length);
function reference(x, z, r, out) {
  for (const o of obstacles) if (Math.hypot(o.x - x, o.z - z) < r + o.sp.L / 2 + 2) out.push(o);
  return out.length;
}
const prefix = [{park: 1}, {park: 2}], scratch = Array(20).fill(null);
function check(x, z, r) {
  const expected = [...prefix], exact = [...prefix];
  const n = reference(x, z, r, expected);
  assert.equal(near(x, z, r, exact), n);
  assert.deepEqual(exact, expected);
  scratch.fill(null);
  scratch[0] = prefix[0]; scratch[1] = prefix[1];
  assert.equal(near(x, z, r, scratch, prefix.length), n);
  assert.deepEqual(scratch.slice(0, n), expected);
  assert.equal(scratch.length, 20);
}
for (const {zx,zz,zl} of zones) {
  for (const dr of [-1e-10, 0, 1e-10]) {
    const d = 12 + zl/2 + dr;
    check(zx+d, zz, 10);
    check(zx, zz-d, 10);
    check(zx+.6*d, zz+.8*d, 10);
  }
}
let seed = 73;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32;
const poses = Array.from({length: 10000}, (_,i) => {
  const {zx,zz} = zones[i % zones.length];
  const spread = i % 2 ? 600 : 200;
  return [zx + (rand()-.5)*spread, zz + (rand()-.5)*spread, 4+rand()*18];
});
for (const p of poses) check(...p);
check(0,0,1e4);
console.log('Work zone queries match in both output modes');

if (process.argv.includes('--bench')) {
  const samples = [[],[]];
  for (let j = 0; j < 18; j++) {
    let expected;
    for (const k of [j%2, 1-j%2]) {
      const query = k ? near : reference, out = [];
      let total = 0;
      const start = performance.now();
      for (let i = 0; i < 10; i++) for (const p of poses) {
        out.length = 0;
        total += query(p[0], p[1], p[2], out);
      }
      const ms = performance.now() - start;
      if (expected !== undefined) assert.equal(total, expected);
      expected = total;
      if (j) samples[k].push(ms);
    }
  }
  console.log('100k queries, median ms (reference, current)', samples.map(s => s.sort((a,b)=>a-b)[8]));
}
