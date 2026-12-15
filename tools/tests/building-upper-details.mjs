// tools/release/withbrowser.sh node tools/tests/building-upper-details.mjs
// Keep all four postwar upper-floor families opaque, deterministic and worker-safe.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: `export { LID, GROUP_SPAN, LAYERS, paintLayer } from './atlas-layers.js';
      export { atlasChunk } from './atlas-task.js';
      export { watch } from '../workers/taint.js';`,
    resolveDir: fileURLToPath(new URL('../../src/buildings', import.meta.url)),
  },
  globalName: 'atlas', bundle: true, minify: true, write: false,
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  const checks = await page.evaluate(async code => {
    const body = `self.document = { createElement: () => new OffscreenCanvas(256, 256) };
      ${code}
      atlas.watch(OffscreenCanvasRenderingContext2D.prototype);
      postMessage(['pwd', 'pww', 'pwbd', 'pwbw'].map(name => {
        const [from, n] = atlas.GROUP_SPAN[atlas.LID[name] - 200];
        const { value } = atlas.atlasChunk({ from, to: from + n, mips: true });
        return { from, n, left: value.left.length, levels: value.mips.length };
      }));`;
    const worker = new Worker(URL.createObjectURL(new Blob([body], { type: 'text/javascript' })));
    const chunk = await new Promise((resolve, reject) => {
      worker.onmessage = event => resolve(event.data);
      worker.onerror = event => reject(new Error(event.message));
    });
    worker.terminate();
    const script = document.createElement('script');
    script.textContent = code;
    document.head.appendChild(script);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const ids = chunk.flatMap(({ from, n }) => Array.from({ length: n }, (_, i) => from + i));
    const images = new Map();
    for (const i of [...ids, ...ids.reverse()]) {
      atlas.paintLayer(ctx, i);
      const bytes = ctx.getImageData(0, 0, 256, 256).data;
      for (let j = 3; j < bytes.length; j += 4) if (bytes[j] !== 255) throw Error('Hole in ' + atlas.LAYERS[i].name);
      const image = canvas.toDataURL();
      if (images.has(i) && images.get(i) !== image) throw Error('Order-dependent paint at ' + i);
      images.set(i, image);
    }
    return { chunk, unique: new Set(images.values()).size };
  }, outputFiles[0].text);
  assert.deepEqual(checks.chunk.map(c => c.n), [10, 10, 2, 2]);
  for (const c of checks.chunk) {
    assert.equal(c.left, 0);
    assert.equal(c.levels, 8);
  }
  assert.equal(checks.unique, 24);
  console.log('Postwar upper-storey checks passed', checks);
} finally {
  await browser.close();
}
