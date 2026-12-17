// Exercise the transfer boundary and the sliced fallback with real footprints.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { extrudeWalls, lowWallsTask } from '../../src/buildings/low-walls.js';

function check(payload) {
  const {value, transfer} = lowWallsTask(structuredClone(payload));
  const received = structuredClone(value, {transfer});
  assert.ok(transfer.every(b => !b.byteLength));
  const it = extrudeWalls(payload, () => true);
  let r;
  do r = it.next(); while (!r.done);
  assert.deepEqual(received, r.value);
  return received;
}

const row = [4, 11, .5, .8, .7, 1, 0,0,1, 10,0,1, 10,10,1, 0,10,1];
const dup = check({data: Float64Array.from([...row, ...row]), corners: 8});
assert.deepEqual([...dup.index.slice(0,6)], [0,0,0,0,0,0]);
assert.deepEqual([...dup.index.slice(24,30)], [16,18,17,16,19,18]);
assert.deepEqual(dup.uv.slice(0,8), Float32Array.of(0,.81,.5,.81,.5,1.135,0,1.135));

let total = 0;
for (const id of ['-4_-7','-3_-6','-3_-5','0_0','1_0','2_5','-21_-15']) {
  const {buildings} = JSON.parse(readFileSync(new URL('../../world/tiles/' + id + '.json', import.meta.url)));
  const rows = [];
  let corners = 0;
  for (const {p,c,h} of buildings) {
    rows.push(p.length/2, h || 10, .6, .7, .8, c % 2);
    for (let i = 0; i < p.length; i += 2) rows.push(p[i], p[i+1], (corners++ % 12) / 7);
  }
  const mesh = check({data: Float64Array.from(rows), corners});
  assert.equal(mesh.index.length * 2, mesh.position.length);
  assert.ok(mesh.position.every(Number.isFinite));
  total += mesh.index.length / 3;
}
console.log('Low wall triangles matched after transfer and sliced fallback:', total);
