import assert from 'node:assert/strict';
import { terrainTask, PALETTE, fitGroundMesh } from '../../src/city/terrain-task.js';

// Reproduce the main thread's centroid partition independently, including
// the boundary skirts. Detach every response before asking for another tile.
// Predict post-transform reuse, without assuming a specific device cache.
function misses(indices, size) {
  const recent = [];
  let total = 0;
  for (const v of indices) {
    const i = recent.indexOf(v);
    if (i < 0) total++;
    else recent.splice(i, 1);
    recent.unshift(v);
    if (recent.length > size) recent.pop();
  }
  return total;
}
function faces(indices) {
  const codes = [];
  for (let i = 0; i < indices.length; i += 3)
    codes.push(indices[i] * 4294967296 + indices[i+1] * 65536 + indices[i+2]);
  return codes.sort((a,b) => a-b);
}
let triangles = 0;
for (const n of [51, 101, 201]) {
  for (const [x0, z0] of [[1000, 0], [-500, -1000], [0, -9500], [-3000, 3500]]) {
    const lat = Float64Array.from({ length: (n+2)**2 }, (_, i) => 10 * Math.sin(i + z0));
    const p = { n, x0, z0, lat, step: 500 / (n-1), gr: {}, hist: [500, 1000], urban: 0, uvs: 1,
      pvf: null, rdf: null, pavez: [], pal: new Float64Array(PALETTE.length * 3).fill(0.35) };
    const original = terrainTask(p).value;
    const { idx, pos } = original;
    const packed = terrainTask({ ...p, parts: true, pack: true });
    const compact = structuredClone(packed.value, { transfer: packed.transfer });
    for (const key of ['pos', 'uv', 'nor', 'pav', 'yar', 'rda']) {
      assert.deepEqual(Float32Array.from(compact[key]), original[key]);
    }
    assert.ok(compact.col instanceof Uint16Array);
    assert.ok(compact.col.every((v, i) => Math.abs(original.col[i] - v / 65535) <= 0.5 / 65535 + 1e-10));
    if (x0 === 1000) {
      const bytes = data => Object.values(data).reduce((n,v) => n + (v?.byteLength || 0), 0);
      console.log({ n, bytesSaved: bytes(terrainTask({ ...p, parts: true }).value) - bytes(compact) });
    }
    const { value, transfer } = terrainTask({ ...p, parts: true });
    const r = structuredClone(value, { transfer });
    assert.deepEqual(r.pos, pos);
    const parts = new Map();
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i+1], c = idx[i+2];
      const cell = k => Math.floor((pos[a*3+k] + pos[b*3+k] + pos[c*3+k]) / (n === 201 ? 150 : 300));
      const key = [cell(0), cell(2)].join(',');
      if (!parts.has(key)) parts.set(key, []);
      parts.get(key).push(a, b, c);
    }
    assert.equal(r.start.length, parts.size);
    let offset = 0, part = 0;
    // Dense tiles traverse paired rows. Match each emitted part to its
    // source cell independently, requiring every cell exactly once.
    while (part < r.start.length) {
      const [a,b,c] = r.idx.subarray(offset, offset+3);
      const cell = k => Math.floor((pos[a*3+k]+pos[b*3+k]+pos[c*3+k])/(n === 201 ? 150 : 300));
      const key = [cell(0),cell(2)].join(',');
      const group = parts.get(key);
      assert.ok(parts.delete(key));
      assert.equal(r.start[part], offset);
      assert.equal(r.count[part], group.length);
      const emitted = r.idx.subarray(offset, offset + group.length);
      assert.deepEqual(faces(emitted), faces(group));
      if (x0 === 1000 && part === 0) {
        for (const size of [16, 32, 64]) {
          const old = misses(group, size), current = misses(emitted, size);
          console.log({ n, size, old, current });
          assert.ok(current <= old * 1.17);
          if (n === 51) assert.equal(current, old);
          else if (size < 40) assert.ok(current < old * 0.7);
        }
      }
      const axis = k => group.map(v => pos[v*3+k]);
      const x = axis(0), y = axis(1), z = axis(2);
      assert.deepEqual(Array.from(r.boxes.subarray(part*6, part*6+6)),
        [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z), Math.max(...y), Math.min(...y)]);
      offset += group.length;
      part++;
    }
    assert.equal(offset, r.idx.length);
    triangles += offset / 3;
  }
}
console.log('Terrain partitions match for ' + triangles + ' triangles.');

// Only the sampled crests may move. A second pass must never raise soil.
for (const [z, step, points] of [
  [-8000, 5, [[99,33,59.85], [94,28,60.35], [99,30,59.3]]],
  [-8500, 2.5, [[42,108,44.57], [40,112,45.06]]]
]) {
  const n = 500 / step + 1;
  const pos = new Float32Array(3*n*n).fill(80);
  const expected = pos.slice();
  for (const [i,j,y] of points) expected[3*(j*n+i)+1] = y;
  fitGroundMesh(pos,n,step,-7000,z);
  assert.deepEqual(pos,expected);
  pos.fill(40);
  fitGroundMesh(pos,n,step,-7000,z);
  assert.ok(pos.every(v => v === 40));
}
