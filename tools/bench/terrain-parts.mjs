import assert from 'node:assert/strict';
import { terrainTask, PALETTE } from '../../src/city/terrain-task.js';

// Reproduce the main thread's centroid partition independently, including
// the boundary skirts. Detach every response before asking for another tile.
let triangles = 0;
for (const n of [51, 101, 201]) {
  for (const [x0, z0] of [[1000, 0], [-500, -1000], [0, -9500], [-3000, 3500]]) {
    const lat = Float64Array.from({ length: (n+2)**2 }, (_, i) => 10 * Math.sin(i + z0));
    const p = { n, x0, z0, lat, step: 500 / (n-1), gr: {}, hist: [500, 1000], urban: 0, uvs: 1,
      pvf: null, rdf: null, pavez: [], pal: new Float64Array(PALETTE.length * 3) };
    const { idx, pos } = terrainTask(p).value;
    const { value, transfer } = terrainTask({ ...p, parts: true });
    const r = structuredClone(value, { transfer });
    assert.deepEqual(r.pos, pos);
    const parts = new Map();
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i+1], c = idx[i+2];
      const cell = k => Math.floor((pos[a*3+k] + pos[b*3+k] + pos[c*3+k]) / 300);
      const key = [cell(0), cell(2)].join(',');
      if (!parts.has(key)) parts.set(key, []);
      parts.get(key).push(a, b, c);
    }
    assert.equal(r.start.length, parts.size);
    let offset = 0, part = 0;
    for (const group of parts.values()) {
      assert.equal(r.start[part], offset);
      assert.equal(r.count[part], group.length);
      assert.deepEqual(Array.from(r.idx.subarray(offset, offset + group.length)), group);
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
