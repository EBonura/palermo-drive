import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
const { server, port } = await startServer(path.resolve('.'), '');
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/src/styles/overlays.css`);
  await page.setContent(`<link rel="stylesheet" href="/src/styles/overlays.css"><div id="old" style="pointer-events:none;white-space:pre;font:600 11px/1.3 ui-monospace,Menlo,Consolas,monospace;color:#fff;background:rgba(11,7,9,.78);border-left:3px solid #e8559a;padding:5px 8px;border-radius:4px">x 1 z 2</div><div class="pd-coords">x 1 z 2</div>`);
  for (const [width, height] of [[1280,720], [844,390], [390,844]]) {
    await page.setViewport({ width, height });
    const result = await page.evaluate(() => {
      const old = document.querySelector('#old'), next = document.querySelector('.pd-coords');
      const properties = ['pointerEvents', 'whiteSpace', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color', 'backgroundColor', 'borderLeft', 'padding', 'borderRadius'];
      const a = getComputedStyle(old), b = getComputedStyle(next);
      const styles = properties.map(key => [key, a[key], b[key]]);
      const dimensions = [old.offsetWidth, old.offsetHeight, next.offsetWidth, next.offsetHeight];
      next.hidden = true; const hidden = getComputedStyle(next).display; next.hidden = false;
      return { styles, dimensions, hidden };
    });
    for (const [key, old, next] of result.styles) assert.equal(next, old, `${width}x${height}: ${key}`);
    assert.deepEqual(result.dimensions.slice(0, 2), result.dimensions.slice(2));
    assert.equal(result.hidden, 'none');
  }
  console.log('Coordinate overlay styles match the original at desktop, compact landscape and portrait sizes.');
} finally { await browser?.close(); server.close(); }
