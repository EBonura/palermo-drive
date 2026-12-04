import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'), '');
const base = `http://127.0.0.1:${port}`;
const styles = ['entry', 'foundation', 'themes', 'components', 'shell', 'screens'];
const fixture = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
  ${styles.map(name => `<link rel="stylesheet" href="/src/styles/${name}.css">`).join('')}
  <div id="pd-uiframe"><main id="pd-ui" data-st="title"></main></div>`;
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, pipe: true, args: ['--disable-gpu'] });
  for (const [width, height] of [[1280, 720], [844, 390], [390, 844]]) {
    const page = await browser.newPage(), requests = [], errors = [];
    const touch = width !== 1280;
    await page.setViewport({ width, height, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      const { origin, pathname } = new URL(request.url());
      requests.push(pathname);
      if (origin !== base) void request.abort();
      else if (pathname === '/startup-options-fixture') void request.respond({ contentType: 'text/html', body: fixture });
      else void request.continue();
    });
    await page.goto(base + '/startup-options-fixture');
    await page.evaluate(async () => {
      localStorage.clear();
      const { openStartupOptions } = await import('/src/ui/startup-options.js');
      window.actions = [];
      window.openOptions = () => openStartupOptions({
        host: document.getElementById('pd-ui'),
        onBack: () => actions.push('menu'), onRuntime: () => actions.push('options'),
      });
      openOptions();
    });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.tab), 'audio');
    const layout = await page.$eval('.pd-card', element => element.getBoundingClientRect().toJSON());
    assert.ok(layout.left >= 0 && layout.top >= 0 && layout.right <= width + 1 && layout.bottom <= height + 1);
    assert.equal(await page.$('[data-opt=timeNow]'), null);
    const volume = '[data-opt=volume] input';
    await page.focus(volume);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.$eval(volume, element => element.value), '0.75');
    assert.equal(await page.$eval('[data-opt=volume] .pd-val', element => element.textContent), '75%');
    const click = selector => touch ? page.tap(selector) : page.click(selector);
    await click('[role=tab][data-tab=drive]');
    await click('[data-opt=units] [data-v=mph]');
    await page.focus('[role=tab][data-tab=drive]');
    await page.keyboard.press('End');
    assert.equal(await page.$eval('[role=tab][aria-selected=true]', element => element.dataset.tab), 'more');
    await click('[data-opt=lang] [data-v=en]');
    assert.equal(await page.$eval('#pd-startup-options-title', element => element.textContent), 'Options');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('palermoDrive.settings.v1')));
    assert.deepEqual([saved.volume, saved.units, saved.lang], [0.75, 'mph', 'en']);
    await page.focus('[role=tab][data-tab=more]');
    await page.keyboard.press('Escape');
    assert.equal(await page.$('.pd-s-options'), null);
    assert.deepEqual(await page.evaluate(() => actions), ['menu']);
    await page.evaluate(() => openOptions());
    assert.equal(await page.evaluate(() => document.activeElement.dataset.tab), 'more');
    await click('[data-do=runtimeOptions]');
    assert.equal(await page.$('.pd-s-options'), null);
    assert.deepEqual(await page.evaluate(() => actions), ['menu', 'options']);
    assert.deepEqual(requests.filter(url => /three|\/main\.js$|\/world\/|\.m4a$|\/radio\.js$/.test(url)), []);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Startup Options stays lightweight, persists input, and keeps focus on desktop and touch.');
} finally {
  await browser?.close();
  server.close();
}
