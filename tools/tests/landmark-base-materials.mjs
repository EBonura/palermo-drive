// tools/release/withbrowser.sh node tools/tests/landmark-base-materials.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME } from '../build/browser.mjs';

// Original tile dimensions, mean sRGB, canvas operation budget, minimum new
// green-channel contrast. Allow small differences between canvas backends.
const reference = {
  tile: [128, [175, 109, 80], 273, 23],
  lead: [128, [166, 170, 162], 309, 12],
  marble: [128, [228, 224, 212], 301, 4],
  plaster: [128, [229, 217, 199], 429, 5],
  earth: [128, [166, 152, 124], 601, 10],
  red: [128, [178, 100, 92], 701, 4],
  rock: [256, [181, 172, 154], 1713, 16],
};

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  entryPoints: [fileURLToPath(new URL('../../src/landmarks/lmc-kit.js', import.meta.url))],
  nodePaths: [fileURLToPath(new URL('../build/node_modules', import.meta.url))],
  bundle: true, write: false, globalName: 'kit',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.evaluate(() => { window.PALERMO_DATA = { bounds: [-10, -10, 10, 10] }; });
  await page.addScriptTag({ content: outputFiles[0].text });
  const stats = await page.evaluate(keys => {
    const proto = CanvasRenderingContext2D.prototype;
    let calls = 0;
    for (const name of ['fillRect', 'createRadialGradient', 'createLinearGradient', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fill']) {
      const original = proto[name];
      proto[name] = function (...args) { calls++; return original.apply(this, args); };
    }
    kit.initShared();
    const stats = {};
    for (const key of keys) {
      function make() {
        kit.begin();
        kit.box(key, 5, 5, 5);
        return kit.end('sample').children;
      }
      calls = 0;
      const [mesh, extra] = kit.buildLater(make);
      while (kit.finishNext()) {}
      const { map } = mesh.material, canvas = map.image;
      const { width, height } = canvas, pixels = () => canvas.getContext('2d').getImageData(0, 0, width, height).data;
      const cost = calls, a = pixels(), avg = [0, 0, 0];
      const [reuse] = make();
      if (extra || reuse.material !== mesh.material || calls !== cost) throw Error(key + ' repeated paint or slot');
      // Exercise freeCanvas release and restore through the real registration.
      map.onUpdate();
      if (canvas.width !== 1) throw Error('unreleased ' + key);
      map.dispose();
      const b = pixels();
      let square = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a[i + 3] !== 255 || b[i + 3] !== 255) throw Error(key + ' alpha hole');
        for (let j = 0; j < 3; j++) {
          if (a[i + j] !== b[i + j]) throw Error(key + ' changed on restore');
          avg[j] += a[i + j] / (width * height);
        }
        square += a[i + 1] ** 2 / (width * height);
      }
      stats[key] = { cost, width, height, avg, contrast: Math.sqrt(square - avg[1] ** 2) };
    }
    return stats;
  }, Object.keys(reference));
  for (const [key, [size, mean, budget, contrast]] of Object.entries(reference)) {
    const s = stats[key];
    assert.deepEqual([s.width, s.height], [size, size], key);
    assert.ok(s.cost <= budget, key + ' paint cost');
    assert.ok(s.avg.every((v, i) => Math.abs(v - mean[i]) < 5), key + ' palette');
    assert.ok(s.contrast > contrast, key + ' contrast');
  }
  console.log('Shared landmark maps verified, canvas calls', Object.values(stats).reduce((n, s) => n + s.cost, 0));
} finally {
  await browser.close();
}
