// tools/release/withbrowser.sh node tools/build/pedestrian-portrait-smoke.mjs
// Verify shipped crops against the idle walker art, then exercise the actual
// call UI. The first ring should fetch neither atlas nor index.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';
import { ROOT, sharp } from '../lpc/lib.mjs';
import { VARIANTS } from '../../assets/peds/sprites.js';
import { portraitStyle } from '../../assets/peds/lpc/portraits.js';

const file = name => path.join(ROOT, 'assets/peds/lpc', name);
const index = JSON.parse(fs.readFileSync(file('index.json')));
assert.deepEqual(index.entries.map(e => e.id), VARIANTS.map(v => v.id));
const read = name => sharp(file(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const [src, dst] = await Promise.all([read('atlas.png'), read('portraits.webp')]);
const { width, height } = dst.info;
assert(width * height * 4 < 1024 * 1024);
const crop = position => {
  const [x, y] = position.split(' ').map(parseFloat);
  // The head starts half a source pixel in from the strip edge.
  return [Math.round(x * (width - 27) / 100 - .5) || 0, Math.round(y * (height - 27) / 100)];
};
const lookup = ped => {
  const style = {};
  portraitStyle(VARIANTS, ped, style);
  const [w, h] = style.backgroundSize.split(' ').map(parseFloat);
  assert(Math.abs(w * 27 / 100 - width) < .001 && Math.abs(h * 27 / 100 - height) < .001);
  return crop(style.backgroundPosition);
};
for (const [i, entry] of index.entries.entries()) {
  const n = entry.cells[0], sx = n % index.cols * 38 + 5, sy = Math.floor(n / index.cols) * 55 + 7;
  const [dx, dy] = lookup(i);
  assert.deepEqual(lookup(entry.id), lookup(index.entries.findIndex(e => e.id === entry.id)));
  let visible = 0;
  for (let y = 0; y < 27; y++) for (let x = 0; x < 28; x++) {
    const a = src.data.readUInt32BE(((sy + y) * src.info.width + sx + x) * 4);
    const b = dst.data.readUInt32BE(((dy + y) * width + dx + x) * 4);
    // Transparent RGB is not preserved by WebP and never drawn by CSS.
    if ((a | b) & 255) { assert.equal(b, a, 'idle face ' + i); visible++; }
  }
  assert(visible > 0, entry.id);
}
for (const missing of [undefined, 'missing', -1, 999]) assert.deepEqual(lookup(missing), lookup('suit'));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(ROOT + '/', '');
try {
  const page = await browser.newPage(), requests = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if (req.resourceType() !== 'script' && req.url().includes('/assets/peds/lpc/')) requests.push(path.basename(req.url())); });
  await page.goto('http://127.0.0.1:' + port + '/tools/build/serve.mjs');
  await page.setContent('<link rel="icon" href="data:,"><div id="hud"></div>');
  await page.evaluate(async () => {
    const { createCallCard } = await import('/src/jobs/call-card.js');
    const card = createCallCard({ T: (_, en) => en, eur: String });
    window.ring = ped => card.show({ ped, who: 'A', tag: 'B', line: 'C', col: '#fe5' });
  });
  assert.deepEqual(requests, []);
  const response = page.waitForResponse(r => r.url().endsWith('portraits.webp'), { timeout: 3000 });
  await page.evaluate(() => window.ring(0));
  assert.equal((await response).status(), 200);
  for (const ped of [0, 1, 'suit', 'missing', VARIANTS.length - 1]) {
    const sizes = await page.evaluate(ped => {
      window.ring(ped);
      const el = document.querySelector('.pc-face');
      return [false, true].map(touch => {
        document.documentElement.classList.toggle('touch', touch);
        return [el.offsetWidth, el.style.backgroundPosition];
      });
    }, ped);
    assert.deepEqual(sizes.map(([w]) => w), [54, 44]);
    for (const [, pos] of sizes) assert.deepEqual(crop(pos), lookup(ped));
  }
  assert.deepEqual(requests, ['portraits.webp']);
  assert.deepEqual(errors, []);
  console.log({ faces: VARIANTS.length, requests, bytes: fs.statSync(file('portraits.webp')).size, rgba: [src.data.length, dst.data.length] });
} finally { await browser.close(); server.close(); }
