import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const { server, port } = await startServer(path.resolve('.'), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--no-first-run'], defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` }); else request.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres&gfx=low&warm=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.traffic && game.world?.manifest && !document.getElementById('loading'), { timeout: 120000 });
  await page.evaluate(() => dispatchEvent(new Event('pd-open-name')));
  await page.waitForSelector('.pd-online-name input', { visible: true, timeout: 30000 });
  await page.click('.pd-online-name .p2p-info');
  assert.equal(await page.$eval('.pd-online-name .p2p-info', element => element.getAttribute('aria-expanded')), 'true');
  assert.equal(await page.$eval('#p2p-priv', element => element.hidden), false);
  assert.equal(await page.$eval('#p2p-priv button', element => document.activeElement === element), true);
  await page.click('#p2p-priv button');
  assert.equal(await page.$eval('.pd-online-name .p2p-info', element => element.getAttribute('aria-expanded')), 'false');
  assert.equal(await page.$eval('.pd-online-name input', element => document.activeElement === element), true);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pd-online-name', { hidden: true });
  await page.evaluate(() => dispatchEvent(new Event('pd-open-name')));
  await page.waitForSelector('.pd-online-name input', { visible: true });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pd-online-name', { hidden: true });
  assert.deepEqual(errors, [], 'multiplayer name card has no browser exceptions');
  console.log('Online name privacy, pointer, focus, Escape and reopening passed in the game.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
