// tools/release/withbrowser.sh node tools/tests/photo-revisions.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const photos = req('../../docs/faithfulness/photo-register.json');
const previous = req('../../docs/faithfulness/photo-site-review.json');
const revisions = req('../../docs/faithfulness/photo-revisions.json');
const ids = new Set(previous.map(site => site.id));
for (const { id, change, inferredOnly } of revisions) {
  const photo = photos.find(row => row.id === id);
  assert.equal(!!inferredOnly, photo?.coverage === 'unresolved', 'Check evidence for ' + id);
  assert(!ids.has(id), 'Duplicate revision ' + id);
  assert(change?.trim(), id);
  ids.add(id);
}
assert.deepEqual(ids, new Set(photos.map(site => site.id)));

const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { CIVIC_EXTRA } from './src/landmarks/lmc-civic-extra.js';
    export { survey } from './src/landmarks/church-survey.js';
    export { slice } from './src/core/slice.js';
    export { buildLater, finishNext } from './src/landmarks/lmc-kit.js';
  `, resolveDir: process.cwd() },
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, globalName: 'models',
});

const browser = await req('puppeteer-core').launch({ executablePath: CHROME });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ path: path.resolve('palermo-data.js') });
  await page.addScriptTag({ content: outputFiles[0].text });
  // Exercise both halves of every shared civic texture. A broken return wall
  // can otherwise leave the front intact and pass a geometry-only check.
  const painted = await page.evaluate(() => {
    const { CIVIC_EXTRA, buildLater, finishNext, slice } = models;
    for (const site of CIVIC_EXTRA) {
      const group = buildLater(() => site.build());
      do { slice.t0 = performance.now(); } while (finishNext());
      let atlas;
      group.traverse(mesh => {
        const image = mesh.material?.map?.image;
        if (image?.width === 384 && image.height === 512) atlas = image;
      });
      if (!atlas) throw Error('Missing civic atlas for ' + site.name);
      for (const y of [80, 352]) {
        const pixels = atlas.getContext('2d').getImageData(0, y, 384, 56).data;
        let lit = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] && pixels[i] + pixels[i + 1] + pixels[i + 2] > 24) lit++;
        }
        if (lit < 384 * 28) throw Error('Blank elevation at ' + y + ' for ' + site.name);
      }
    }
    return CIVIC_EXTRA.length;
  });
  console.log(painted, 'civic fronts and returns painted');
  const rows = await page.evaluate(() => {
    const { CITY_LANDMARKS, survey, buildLater, finishNext, slice } = models;
    return survey.map(([index, id]) => {
      const owners = CITY_LANDMARKS.filter(site => site.skipIds?.includes(id));
      if (owners.length !== 1) throw Error('Footprint conflict ' + id);
      const [site] = owners;
      const group = buildLater(() => site.build({ skip: new Set() }));
      do { slice.t0 = performance.now(); } while (finishNext());
      let triangles = 0;
      group.traverse(mesh => {
        if (!mesh.isMesh) return;
        const g = mesh.geometry;
        for (const a of Object.values(g.attributes)) if (!a.array.every(Number.isFinite)) throw Error(id);
        triangles += (g.index?.count ?? g.attributes.position.count) / 3;
      });
      return { index, id, x: site.x, z: site.z, triangles };
    });
  });
  for (const { index, id, x, z, triangles } of rows) {
    assert.equal(photos[index].id, id);
    assert(ids.has(id) && triangles > 0, id);
    // A building is suppressed only in the 500 m tile owning the replacement.
    const tile = 'world/tiles/' + Math.floor(x / 500) + '_' + Math.floor(z / 500) + '.json';
    assert(JSON.parse(fs.readFileSync(tile)).buildings.some(b => b.id === id), id + ' in ' + tile);
  }
  console.log(revisions.length, 'revisions,', rows.length, 'replacement footprints verified');
} finally { await browser.close(); }
