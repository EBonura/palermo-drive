import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(id, context, next) { return next(id === 'three' ? three.href : id, context); } });
const THREE = await import('three');
const { treeGeo } = await import('../../src/props/vegetation-data.js');
const { SP, speciesFor } = await import('../../src/species.js');
const { entries } = await import('../../src/engine/assets/compiled.js');
const { createMeshBuilder } = await import('../../src/geometry/mesh-builder.js');
const { createFurnitureCatalog } = await import('../../src/props/street-furniture.js');

const expected = JSON.parse(readFileSync(new URL('./fixtures/vegetation-legacy.json', import.meta.url)));
const fingerprint = data => createHash('sha256').update(data).digest('hex');
function describe(geo) {
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return JSON.parse(JSON.stringify({
    geometry: Object.fromEntries(Object.entries(geo.attributes).map(([key, { array, count, itemSize }]) =>
      [key, [count, itemSize, fingerprint(Buffer.from(array.buffer, array.byteOffset, array.byteLength))]])),
    bounds: [geo.boundingBox.min.toArray(), geo.boundingBox.max.toArray(),
      geo.boundingSphere.center.toArray(), geo.boundingSphere.radius],
  }));
}

const catalog = createFurnitureCatalog(entries);
const seen = new Set();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (id, geo, appearance) => {
  if (!Object.hasOwn(expected.models, id)) return;
  const { name, ...baseline } = expected.models[id];
  assert.deepEqual({ ...describe(geo), collider: catalog.colliders[id],
    mat: appearance.detailShading ? 'tree' : appearance.dbl ? 'dbl' : 'std', tint: appearance.tint }, baseline, id);
  assert.equal(geo, treeGeo(name), id + ' is shared with the world geometry provider');
  assert.equal(catalog.place({ k: id }, {}), false, id + ' placement remains with the world generator');
  seen.add(id);
});
for (const [id, { name, ...baseline }] of Object.entries(expected.models)) {
  if (seen.has(id)) continue;
  assert.ok(id.endsWith('_lo'), id + ' is present in the catalog');
  const geometry = treeGeo(name);
  assert.deepEqual(describe(geometry), baseline, id);
  assert.equal(geometry, treeGeo(name), id + ' preserves its forest cache');
}
assert.equal(seen.size, 19);
assert.deepEqual(Object.entries(SP), expected.species);

const sampled = [];
const zones = ['old', 'lido', 'favorita', 'villa', 'viaLib', 'mondello', 'fiera', 'avenue', 'rural', 'periph',
  'brancaccio', 'brin', 'valdesi'];
const covers = ['', 'orchard', 'farm', 'forest', 'scrub', 'olive', 'green'];
for (let i = 0; i < 1500; i++) {
  const args = [(i * 143) % 7000 - 3500, (i * 151) % 5000 - 3000, (i * 7) % 280,
    zones[i % zones.length], null, covers[i % covers.length]];
  sampled.push([args, speciesFor(...args)]);
}
const tags = [null, { ge: 'Phoenix' }, { lt: 'broadleaved', r: 1.9 }, { lt: 'broadleaved', r: 4.7 },
  { kd: 'tall' }, { kd: 'fruit' }, { kd: 'pine' }, { lt: 'palm' }, { kd: 'olive' }, { ge: 'Ceratonia' }, { ge: 'Ficus' }];
for (const point of [[1257, 247], [679, -217], [900, -420], [-1187, -1591], [-827, -1879]]) {
  for (const tag of tags) {
    const args = [...point, 15, 'rural', tag, ''];
    sampled.push([args, speciesFor(...args)]);
  }
}
assert.equal(sampled.length, expected.sampleCount);
assert.equal(fingerprint(JSON.stringify(sampled)), expected.selections);
console.log('Vegetation preserves 19 urban buffers, three forest LODs, collider values, cache identity and species selection.');
