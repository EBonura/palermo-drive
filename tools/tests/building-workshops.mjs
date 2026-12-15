// tools/release/withbrowser.sh node tools/tests/building-workshops.mjs
// Exercise the real Brancaccio workshop mix and its merged wall UVs without a GPU.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME } from '../build/browser.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: `export { buildBuildingsIter } from './buildings.js';
               export { LID } from './atlas-layers.js';`,
    resolveDir: root + 'src/buildings',
  },
  nodePaths: [root + 'tools/build/node_modules'],
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  bundle: true, write: false, globalName: 'workshops',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.goto('about:blank?atlas=1');
  await page.addScriptTag({ path: root + 'palermo-data.js' });
  await page.addScriptTag({ content: outputFiles[0].text });
  const tile = JSON.parse(readFileSync(root + 'world/tiles/6_4.json'));
  tile.buildings = tile.buildings.filter(b => b.t !== 'roof');
  const usage = await page.evaluate(data => {
    const { buildBuildingsIter, LID } = workshops;
    const it = buildBuildingsIter({ skip: new Set() }, data, undefined, { detail: 'off' });
    let step;
    do { step = it.next(); } while (!step.done);
    const names = ['ind_pan', 'ind_blk', 'ind_b', 'ind_roll'];
    const stats = Object.fromEntries(names.map(k => [k, { quads: 0, bays: 0 }]));
    const byId = new Map(names.map(k => [LID[k], stats[k]]));
    step.value.traverse(mesh => {
      const attrs = mesh.geometry?.attributes;
      if (!attrs?.aLayer) return;
      const { aLayer, uv } = attrs;
      for (let i = 0; i < aLayer.count; i++) {
        const s = byId.get(aLayer.getX(i));
        if (!s) continue;
        const count = uv.getX(i + 1) - uv.getX(i);
        if (count < .99 || Math.abs(count - Math.round(count)) > .001) throw Error('Partial workshop UV');
        s.quads++;
        s.bays += Math.round(count);
        i += 3;
      }
    });
    return stats;
  }, tile);
  for (const [name, { bays, quads }] of Object.entries(usage)) {
    assert.ok(quads > 0 && quads <= bays, name);
    if (name === 'ind_pan' || name === 'ind_blk') assert.ok(quads * 1.5 < bays, name + ' lost batching');
  }
  console.log('Brancaccio workshop walls', usage);
} finally {
  await browser.close();
}
