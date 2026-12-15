// node tools/tests/cemetery.mjs
// All four actual masks, streamed in 500 m tiles. Flat synthetic terrain
// and no occluders give the same dense, repeatable upper bound on occupancy.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CEM_SITES } from '../../src/props/cemetery-data.js';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    resolveDir: fileURLToPath(new URL('../../src/props/', import.meta.url)),
    contents: "export * from './cemetery-props.js'; export { CEM_SIZE } from './cemetery-stone.js'; export { hooks } from '../core/core.js';",
  },
  nodePaths: [fileURLToPath(new URL('../build/node_modules/', import.meta.url))],
  bundle: true, write: false, format: 'esm',
});
globalThis.document = { getElementById: () => null };
globalThis.window = { PALERMO_DATA: { bounds: [-12000, -12000, 12000, 12000] } };
const { cemSet, hooks, CEM_SIZE } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
hooks.ground = () => 10;
const clear = () => false;
function build(x0, z0, over = clear) {
  const S = { x0, z0, x1: x0 + 500, z1: z0 + 500 };
  const it = cemSet({ S, inB: clear, asphalt: clear, nearWall: clear, occHit: clear, fall: clear }, over);
  let step;
  do step = it.next(); while (!step.done);
  return step.value;
}

let triangles = 0, bytes = 0, tiles = 0;
assert.equal(build(5000, 5000), null);
for (const site of Object.values(CEM_SITES)) {
  const width = Math.max(...site.rows.map(row => row.replace(/(\d*)(.)/g, (_, n, c) => c.repeat(+n || 1)).length));
  const prev = triangles;
  for (let x = Math.floor(site.x0 / 500) * 500; x < site.x0 + width * site.cell; x += 500)
    for (let z = Math.floor(site.z0 / 500) * 500; z < site.z0 + site.rows.length * site.cell; z += 500) {
      const set = build(x, z);
      if (!set) continue;
      const g = set.geo, { position: p, color, normal, uv } = g.attributes;
      assert.equal(g.index.count, 3 * set.n);
      assert.equal(g.groups.length, 0);
      assert.ok(normal.normalized && color.normalized && uv.normalized);
      for (const attr of Object.values(g.attributes)) {
        assert.equal(attr.count, p.count);
        bytes += attr.array.byteLength;
      }
      bytes += g.index.array.byteLength;
      for (let i = 0; i < g.index.count; i += 3) {
        const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2);
        const dx = p.getX(b) - p.getX(a), dy = p.getY(b) - p.getY(a), dz = p.getZ(b) - p.getZ(a);
        const ex = p.getX(c) - p.getX(a), ey = p.getY(c) - p.getY(a), ez = p.getZ(c) - p.getZ(a);
        const nx = dy * ez - dz * ey, ny = dz * ex - dx * ez, nz = dx * ey - dy * ex;
        const dot = nx * normal.getX(a) + ny * normal.getY(a) + nz * normal.getZ(a);
        assert.ok(dot > .99 * Math.hypot(nx, ny, nz), 'winding or packed normal changed');
        const area = (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a))
          - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a));
        assert.ok(Math.abs(area) > 1e-8, 'collapsed stone texture');
      }
      const sliced = build(x, z, () => true).geo;
      for (const name of Object.keys(g.attributes)) assert.deepEqual(sliced.attributes[name].array, g.attributes[name].array);
      assert.deepEqual(sliced.index.array, g.index.array);
      triangles += set.n; tiles++;
      g.dispose(); sliced.dispose();
    }
  assert.ok(triangles > prev);
}

let atlas = 0;
for (let size = CEM_SIZE; size; size >>= 1) atlas += size * size * 4;
// Before indexing this fixture emitted 28,224 triangles with three float3
// attributes per vertex, 3,048,192 bytes in total.
assert.ok(triangles <= 28224);
assert.ok(bytes + atlas < 3048192 / 2);
console.log({ tiles, triangles, bytes, atlas, total: bytes + atlas });
