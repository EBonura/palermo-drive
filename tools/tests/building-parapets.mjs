// tools/release/withbrowser.sh node tools/tests/building-parapets.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: "export { T, LID, GROUP_SPAN, PLINTH_RAILS, paintLayer } from './atlas-layers.js';",
    resolveDir: fileURLToPath(new URL('../../src/buildings', import.meta.url)),
  },
  globalName: 'atlas', bundle: true, minify: true, write: false,
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  const rails = await page.evaluate(() => {
    const { T, LID, GROUP_SPAN, PLINTH_RAILS, paintLayer } = atlas;
    const ctx = new OffscreenCanvas(T, T).getContext('2d', { willReadFrequently: true });
    // Cover the full slab thickness plus four texels of mip/filter bleed.
    const band = Math.ceil(T * .17 / 1.17) + 4;
    return [...PLINTH_RAILS, 'rail_a'].map(name => {
      const id = LID[name];
      const [first, count] = id >= 200 ? GROUP_SPAN[id - 200] : [id, 1];
      for (let n = 0; n < count; n++) {
        paintLayer(ctx, first + n);
        const bytes = ctx.getImageData(0, T - band, T, band).data;
        for (let i = 3; i < bytes.length; i += 4) if (bytes[i] !== 255) return [name, false];
      }
      return [name, true];
    });
  });
  for (const [name, opaque] of rails) assert.equal(opaque, name !== 'rail_a', name);
  console.log('Balcony slab coverage verified', rails);
} finally {
  await browser.close();
}
