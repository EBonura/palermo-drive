// node tools/tests/harbour-dock.mjs
import { applyDistrictHeights } from '../../src/city/districts.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    resolveDir: root, contents: `
      export * as T from 'three';
      export { DOCK_ID, dockFaces } from './src/city/dock-lod.js';
      export { createFarCity } from './src/city/context.js';
    `,
  },
  nodePaths: [path.join(root, 'tools/build/node_modules')],
  bundle: true, write: false, format: 'cjs', platform: 'node',
});
const mod = {};
new Function('module', outputFiles[0].text)(mod);
const { T, DOCK_ID, dockFaces, createFarCity } = mod.exports;
const tile = JSON.parse(fs.readFileSync(path.join(root, 'world/tiles/2_-3.json')));
const mole = JSON.parse(fs.readFileSync(path.join(root, 'world/tiles/1_-3.json')));
const ids = mole.buildings.map(b => b.id);
assert.ok(ids.includes('x53617'));
applyDistrictHeights(mole);
assert.deepEqual(mole.buildings.map(b => b.id), ids.filter(id => id !== 'x53617'));
applyDistrictHeights(tile);
const dock = tile.buildings.find(b => b.id === DOCK_ID);
assert.ok(dock);
const faces = dockFaces();
assert.equal(faces.length, 25);
for (const { points, normal } of faces) {
  const [a,b,c] = points.map(p => new T.Vector3(...p));
  assert.ok(b.sub(a).cross(c.sub(a)).normalize().dot(new T.Vector3(...normal)) > .99999);
}
const deck = faces[0].points;
for (let i = 0; i < dock.p.length; i+=2) {
  const x = dock.p[i], z = dock.p[i+1];
  for (let j = 0; j < 4; j++) {
    const a = deck[j], b = deck[(j+1)%4];
    assert.ok((x-a[0])*(b[2]-a[2]) - (z-a[2])*(b[0]-a[0]) >= -.01);
  }
}
// An underwater sample must not move the floating structure. Check the
// actual far.bin tile range, culling counts and its LOD fade boundaries.
const data = fs.readFileSync(path.join(root, 'assets/world/far.bin'));
const nk = (i,j) => i+'_'+j, scene = new T.Group();
const city = createFarCity({
  root: scene, T: 500, nk, mat: new T.MeshStandardMaterial(),
  url: 'data:application/octet-stream;base64,' + data.toString('base64'),
  F: { nx: 2, nz: 2, s: 1e5, x0: -5e4, z0: -5e4, h: [-8,-8,-8,-8] },
});
await city.load();
assert.equal(city.loaded, true);
for (const _ of city.sync(1140, -1335, 10)) { /* exhaust */ }
const key = '2_-3';
assert.equal(city.tris(key), faces.length * 2);
assert.ok(city.fadeTile(key, .5));
const mesh = scene.children.find(m => m.geometry.attributes.aFd.array.includes(.5));
const { aFd, position } = mesh.geometry.attributes;
const ys = [];
for (let i = 0; i < aFd.count; i++) if (aFd.getX(i) === .5) ys.push(position.getY(i));
assert.equal(ys.length, faces.length * 4);
assert.equal(Math.round(Math.min(...ys)*10), -14);
assert.equal(Math.round(Math.max(...ys)*10), 132);
const triangles = city.stats().tris;
city.hide(new Set([key]));
assert.equal(city.stats().tris, triangles - 50);
city.hide(new Set());
assert.equal(city.stats().tris, triangles);
// The allocator now uses the decoded per-tile triangle counts. Exercise
// the rest of the map to ensure all other shells still fit exactly.
for (const _ of city.sync(0, 0, 50000)) { /* exhaust */ }
assert.equal(city.stats().tris, city.trisAround(0, 0, 50000, new Set()));
for (const m of scene.children) {
  const geo = m.geometry;
  assert.equal(geo.drawRange.count, geo.index.count);
  assert.equal(geo.attributes.position.count * 1.5, geo.index.count);
}
console.log('Floating dock alignment, face winding, far tile bounds and LOD handoff passed');
