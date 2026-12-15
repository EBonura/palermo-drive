import assert from 'node:assert/strict';
import { makeClutter } from '../../src/buildings/clutter.js';
import { KIT_UV } from '../../src/buildings/clutter-kit.js';

const { washing } = makeClutter({ KIT: 1, BLANK: 0, col: c => c });
const [left, bottom, right, top] = KIT_UV.wash;
let before = 0, after = 0;
for (let cm = 45; cm <= 650; cm++) {
  const length = cm / 100;
  const line = () => {
    const quads = [];
    washing({ q: (...args) => quads.push(args) }, -12, 45, -12 + length, 45, 7, {nx:0, nz:1});
    return quads;
  };
  const quads = line();
  assert.deepEqual(quads,line());
  const previous = Math.max(1,Math.round(length/.6));
  assert.ok(quads.length <= previous);
  before += previous; after += quads.length;
  for (const [i,[a,b,c,d]] of quads.entries()) {
    // Adjacent rope ends meet, even when one pair is mirrored.
    if (i) assert.deepEqual(quads[i-1][2].slice(0,3),d.slice(0,3));
    for (const v of [a,b,c,d]) {
      assert.ok(v.every(Number.isFinite));
      assert.ok(v[3] >= left-1e-6 && v[3] <= right+1e-6);
      const slot = 4*(v[3]-left)/(right-left);
      assert.ok(Math.abs(slot-Math.round(slot)) < 1e-6);
    }
    assert.equal(c[4],top); assert.equal(a[4],bottom);
    assert.ok(Math.abs(Math.abs(b[3]-a[3])-(right-left)/2)<1e-6);
  }
}
console.log('Balcony washing, 606 line lengths, quads:',{before,after});
