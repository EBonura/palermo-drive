// Bundle with tools/build esbuild, platform=node and format=esm. Run from the repository root.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { createHills } from '../../src/city/hills.js';

const data = await readFile('assets/world/hills.bin');
const fetch0 = globalThis.fetch;
globalThis.fetch = async () => new Response(data);
const key = (i, j) => (i + 200) * 1000 + j + 200;
const coords = k => [Math.floor(k / 1000) - 200, k % 1000 - 200];
const setup = () => {
  const root = new THREE.Group(), changed = new Set();
  const hills = createHills({ root, url: 'hills', mat: new THREE.MeshBasicMaterial(), farM: () => 0, colour() {},
    coverageChanged(i, j) { changed.add(Math.floor(i / 8) * 1000 + Math.floor(j / 8)); } });
  return { hills, root, changed };
};
const hidden = new Set(), live = setup();
function build({ hills }, x, z, radius) {
  for (const step of hills.sync(x, z, radius, hidden, () => true)) {
    assert.equal(step, undefined);
    hills.refresh(hidden);
  }
}
function check({ hills, root }, ref) {
  assert.deepEqual(hills.stats(), ref.hills.stats());
  assert.deepEqual(hills.fine, ref.hills.fine);
  const byName = new Map(ref.root.children.map(o => [o.name, o]));
  for (const mesh of root.children) {
    const other = byName.get(mesh.name);
    assert.equal(mesh.visible, other.visible);
    const indices = m => m.geometry.index.array.subarray(0, m.geometry.drawRange.count);
    assert.deepEqual(indices(mesh), indices(other));
    assert.deepEqual(mesh.userData.leanSub, other.userData.leanSub);
  }
}
// Dense grids formerly left corner vertices outside the sphere. Also check
// that every live index (including newly exposed skirts) fits its own run.
function checkGeometry(root) {
  const point = new THREE.Vector3(), box = new THREE.Box3();
  for (const { geometry: g, userData: { leanSub: boxes, leanRuns: runs } } of root.children) {
    const pos = g.attributes.position, sphere = g.boundingSphere;
    assert.ok(g.drawRange.count <= g.index.count);
    if (!hidden.size) assert.equal(g.drawRange.count, g.index.count);
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i);
      assert.ok(g.boundingBox.containsPoint(point));
      assert.ok(point.distanceTo(sphere.center) <= sphere.radius + 1e-6);
    }
    let cursor = 0;
    for (let r = 0; r < boxes.length / 6; r++) {
      const k = 6 * r;
      box.min.set(boxes[k], boxes[k + 5], boxes[k + 1]);
      box.max.set(boxes[k + 2], boxes[k + 4], boxes[k + 3]);
      // Each independently culled patch has 10×10 cells, plus the
      // exposed skirts. Dense and distant grids keep their original steps.
      const width = box.max.x - box.min.x;
      assert.ok(width === 250 || width === 500);
      assert.equal(box.max.z - box.min.z, width);
      assert.ok(runs.count[r] >= 600 && runs.count[r] <= 840);
      assert.equal((runs.count[r] - 600) % 60, 0);
      assert.equal(runs.start[r], cursor);
      for (let i = 0; i < runs.count[r]; i++) {
        point.fromBufferAttribute(pos, g.index.array[cursor++]);
        assert.ok(box.containsPoint(point));
      }
    }
    assert.equal(cursor, g.drawRange.count);
  }
}
function change(k, hide) {
  if (hide) hidden.add(k); else hidden.delete(k);
  live.hills.tileChanged(...coords(k));
}
try {
  await live.hills.load();
  // Streaming can be interrupted between yields before the first mesh exists.
  const aborted = live.hills.sync(1000, -280, 9800, hidden, () => true);
  assert.equal(aborted.next().done, false);
  aborted.return();
  build(live, 60000, 60000, 2000);
  assert.equal(live.hills.stats().chunks, 0);
  const route = [[1000, -280], [-2600, -9300], [-5800, 2300], [17, 0]];
  let cases = 0;
  for (const [x,z] of route) {
    const radius = 9800;
    build(live, x, z, radius);
    const keys = [...live.hills.fine];
    assert.ok(keys.length > 16);
    const chosen = [keys[0], keys[keys.length >> 1], keys.at(-1)];
    for (const hide of [true, false]) {
      const before = new Map(live.root.children.map(o => [o, o.geometry.index.version]));
      live.changed.clear();
      const expected = new Set(), coarse = new Set();
      for (const k of chosen) {
        const [i,j] = coords(k);
        expected.add('hills_' + Math.floor(i / 4) + '_' + Math.floor(j / 4));
        coarse.add(Math.floor(i / 8) * 1000 + Math.floor(j / 8));
        change(k, hide);
      }
      live.hills.refresh(hidden);
      live.hills.refresh(hidden);
      for (const [o, version] of before) assert.equal(o.geometry.index.version - version, +expected.has(o.name));
      assert.deepEqual(live.changed, coarse);
      // Rebuild the same route from scratch with the final hidden set, including LOD hysteresis.
      const ref = setup();
      await ref.hills.load();
      for (const [rx,rz] of route) {
        build(ref, rx, rz, radius);
        if (rx === x && rz === z) break;
      }
      check(live, ref);
      cases++;
    }
  }
  live.hills.contextRestored();
  assert.equal(live.root.children.length, 0);
  assert.equal(live.hills.tris(), 0);
  assert.equal(live.hills.fine.size, 0);
  build(live, 0, 0, 9800);
  assert.ok(live.hills.tris() > 0);
  const active = [...live.hills.fine];
  for (const parity of [0, 1, null]) {
    for (const k of active) {
      const [i, j] = coords(k);
      change(k, ((i + j) & 1) === parity);
    }
    live.hills.refresh(hidden);
    checkGeometry(live.root);
  }
  // A south-edge corner of tile (7,18) is 571.5 m. Its opposite end
  // is 350.5 m, which produced a 221 m pit when the western lookup failed.
  build(live, 3500, 9500, 5200);
  const corner = live.root.children.find(o => o.name === 'hills_1_4').geometry.attributes.position;
  const ys = [];
  for (let i = 0; i < corner.count; i++) if (corner.getX(i) === 3500 && corner.getZ(i) === 9500) ys.push(corner.getY(i));
  assert.deepEqual(ys, [Math.fround(571.5 - 0.6), Math.fround(Math.fround(571.5 - 0.6) - 60)]);
  console.log(cases, 'incremental terrain comparisons matched complete rebuilds, context restoration passed');
} finally { globalThis.fetch = fetch0; }
