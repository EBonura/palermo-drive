// tools/release/withbrowser.sh node tools/tests/building-shop-bays.mjs
// Import the minified atlas as the game does. Exercise the real estate and
// suburban wall variants and preserve the offscreen worker handoff budget.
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
      const [from, n] = atlas.GROUP_SPAN[atlas.LID.g_sub - 200];
      const { value } = atlas.atlasChunk({ from, to: from + n, mips: true });
      postMessage({ left: value.left.map(i => i - from), levels: value.mips.length });`;
    const worker = new Worker(URL.createObjectURL(new Blob([body], { type: 'text/javascript' })));
    const chunk = await new Promise((resolve, reject) => {
      worker.onmessage = event => resolve(event.data);
      worker.onerror = event => reject(new Error(event.message));
    });
    worker.terminate();
    const script = document.createElement('script');
    script.textContent = code;
    document.head.appendChild(script);
    const [start, count] = atlas.GROUP_SPAN[atlas.LID.g_sub - 200];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const ids = [atlas.LID.zen_g, ...Array.from({ length: count }, (_, i) => start + i)];
    const trades = new Set();
    const put = ctx.fillText.bind(ctx);
    ctx.fillText = (txt,...args) => {
      if (/^(FERRAMENTA|SALUMERIA|CARTOLERIA|MERCERIA)$/.test(txt)) trades.add(txt);
      put(txt,...args);
    };
    for (const key of ['g_shops','pwg','og_shop']) {
      const [first,n] = atlas.GROUP_SPAN[atlas.LID[key]-200];
      for(let i=0;i<n;i++)ids.push(first+i);
    }
    const images = new Map();
    for (const i of [...ids, ...ids.reverse()]) {
      atlas.paintLayer(ctx, i);
      const bytes = ctx.getImageData(0, 0, 256, 256).data;
      for (let j = 3; j < bytes.length; j += 4) if (bytes[j] !== 255) throw Error('Hole in ' + atlas.LAYERS[i].name);
      const image = canvas.toDataURL();
      if (images.has(i) && images.get(i) !== image) throw Error('Order-dependent paint at ' + i);
      images.set(i, image);
    }
    return { ...chunk, trades:trades.size, unique: new Set(images.values()).size, count };
  }, outputFiles[0].text);
  // The original layers use a clipped plaster effect on 0, 4 and 7.
  // Lettering sends 1, 3 and 5 to the main thread as before.
  assert.deepEqual(checks, { left: [0, 1, 3, 4, 5, 7], levels: 8, unique: 21, trades: 4, count: 8 });
  console.log('Shop bay checks passed', checks);
} finally {
  await browser.close();
}
