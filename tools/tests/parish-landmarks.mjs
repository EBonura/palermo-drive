// tools/release/withbrowser.sh node tools/tests/parish-landmarks.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const survey = req('../../docs/faithfulness/photo-register.json');
assert.equal(new Set(survey.map(r=>r.id)).size, survey.length);
assert.ok(survey.length >= 446);
for (const r of survey) {
  assert.ok(['facade', 'partial', 'unresolved'].includes(r.coverage), r.id);
  assert.ok(!r.roofOnly || r.coverage !== 'facade', r.id);
  assert.ok(r.notes && r.name && r.id, r.id);
  if (r.coverage !== 'unresolved') assert.equal(new URL(r.url).protocol, 'https:', r.id);
}
const review = req('../../docs/faithfulness/photo-site-review.json');
assert.equal(new Set(review.map(r=>r.id)).size, review.length);
for (const r of review) {
  assert.ok(survey.some(site=>site.id===r.id && site.coverage!=='unresolved'), r.id);
  assert.equal(new URL(r.url).protocol, 'https:');
  assert.ok(r.notes && ['facade', 'partial'].includes(r.coverage), r.id);
}
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { CIVIC_FRONTS } from './src/buildings/civic-fronts.js';
    export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { ACQUASANTA } from './src/landmarks/lmc-acquasanta.js';
    export { ORIONE } from './src/landmarks/lmc-orione.js';
    export { CHURCHCENTRE } from './src/landmarks/lmc-churchcentre.js';
    export { CHURCHNORTH } from './src/landmarks/lmc-churchnorth.js';
    export { CHURCHSOUTH } from './src/landmarks/lmc-churchsouth.js';
    export { STELAE } from './src/landmarks/lmc-stelae.js';
    export { CIVIC_EXTRA } from './src/landmarks/lmc-civic-extra.js';
    export { slice } from './src/core/slice.js';
    export { buildLater, finishNext } from './src/landmarks/lmc-kit.js';
  `, resolveDir: process.cwd() },
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, globalName: 'models',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  const p = await browser.newPage();
  await p.addScriptTag({ path: path.resolve('palermo-data.js') });
  await p.addScriptTag({ content: outputFiles[0].text });
  await p.evaluate(ids => {
    const records = [...models.CHURCHCENTRE,...models.CHURCHNORTH,...models.CHURCHSOUTH];
    const sources = site => site.photoId ? [site.photoId] : site.skipIds;
    for (const site of records) {
      if (!sources(site).some(id=>ids.includes(id))) throw Error('Missing photo for '+site.name);
    }
    for (const id of ids) {
      if (!models.CIVIC_FRONTS[id] && !records.some(r=>sources(r).includes(id))) throw Error('Unmapped photo '+id);
    }
  }, review.map(r=>r.id));
  const rows = await p.evaluate(() => {
    const { CITY_LANDMARKS, buildLater, finishNext, slice } = models;
    const stats = [];
    for (const l of [...models.ACQUASANTA,...models.ORIONE,...models.CIVIC_EXTRA,...models.STELAE,...models.CHURCHCENTRE,...models.CHURCHNORTH,...models.CHURCHSOUTH]) {
      for (const id of l.skipIds || []) {
        if (CITY_LANDMARKS.filter(site=>site.skipIds?.includes(id)).length!==1) throw Error('Footprint conflict '+id);
      }
      const ctx = { skip: new Set() }, job = l.buildSteps?.(ctx);
      let group;
      for (;;) {
        slice.t0 = performance.now();
        const step = buildLater(() => job ? job.next() : { value: l.build(ctx), done: true });
        if (step.done) { group = step.value; break; }
      }
      do { slice.t0 = performance.now(); } while (finishNext());
      let triangles=0;
      group.traverse(m=>{
        if (!m.isMesh) return;
        const g=m.geometry;
        for (const a of Object.values(g.attributes)) if (!a.array.every(Number.isFinite)) throw Error(l.name);
        triangles+=(g.index?.count ?? g.attributes.position.count)/3;
      });
      stats.push([l.name,triangles]);
    }
    return stats;
  });
  assert.ok(rows.length >= 34);
  assert.ok(rows.every(([,t])=>t>0));
  console.log(rows);
} finally { await browser.close(); }
