import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import { startRelaySim } from './relaysim.mjs';

const root = process.argv[2];
if (!root) throw new Error('Pass the local --test-relay build directory');
const { server, port } = await startServer(path.resolve(root), '');
const relay = await startRelaySim({ perAddress: 1000 });
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, pipe: true, args: [...GPU_ARGS, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  async function player(name, x, z) {
    const context = await browser.createBrowserContext(), page = await context.newPage();
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.protocol === 'data:' || url.protocol === 'blob:' || url.hostname === '127.0.0.1' || url.hostname === 'localhost') request.continue();
      else { external.push(url.origin); request.abort(); }
    });
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(document, 'hidden', { get: () => false });
      Object.defineProperty(document, 'visibilityState', { get: () => 'visible' });
      document.addEventListener('visibilitychange', event => event.stopImmediatePropagation(), true);
      Object.defineProperty(navigator, 'sendBeacon', { value: () => false });
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(url, ...args) {
          const parsed = new URL(url, location.href);
          if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') throw new Error('External WebSocket blocked by test');
          super(url, ...args);
        }
      };
    });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&p2p&fixres&gfx=low&warm=off&name=${name}&relay=${encodeURIComponent(relay.url)}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.game && window.__p2p && !document.getElementById('loading'), { timeout: 180000 });
    await page.evaluate(([x, z]) => { Object.assign(game.car, { x, z, vx: 0, vz: 0 }); }, [x, z]);
    return { page, context, errors, external };
  }
  const a = await player('Alice', 137, -212), b = await player('Bob', 141, -205);
  for (const p of [a, b]) await p.page.waitForFunction(() => __p2p.remotes.size > 0 && __p2p.relay().ready, { timeout: 90000 });
  await a.page.waitForFunction(() => __p2p.offer(1), { timeout: 20000, polling: 500 });
  await b.page.waitForSelector('.pd-online-offer', { visible: true, timeout: 15000 });
  const card = await b.page.$eval('.pd-online-offer', element => ({ text: element.textContent, role: element.getAttribute('role'), duration: getComputedStyle(element.querySelector('.pd-online-bar')).animationDuration }));
  assert.match(card.text, /Alice/); assert.equal(card.role, 'alertdialog'); assert.equal(card.duration, '15s');
  await b.page.click('.pd-online-offer [data-act=no]');
  await b.page.waitForSelector('.pd-online-offer', { hidden: true });
  await a.page.waitForFunction(() => !__p2p.offerState().myOffer, { timeout: 15000 });
  await Promise.all([a, b].map(p => p.page.evaluate(() => __p2p.resetOffers())));
  const before = await b.page.evaluate(() => game.drunk.units);
  await a.page.waitForFunction(() => __p2p.offer(1), { timeout: 20000, polling: 500 });
  await b.page.waitForSelector('.pd-online-offer', { visible: true, timeout: 15000 });
  await b.page.click('.pd-online-offer [data-act=yes]');
  await b.page.waitForFunction(old => game.drunk.units > old, { timeout: 15000 }, before);
  await b.page.evaluate(() => dispatchEvent(new CustomEvent('pd-net-mode', { detail: false })));
  await b.page.waitForFunction(() => __p2p.relay().state === 'idle', { timeout: 15000 });
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
  console.log('Local relay offer decline, acceptance, animation and offline lifecycle passed; external requests blocked:', [...new Set([...a.external, ...b.external])].length);
} finally {
  if (browser) await browser.close();
  await relay.close();
  await new Promise(resolve => server.close(resolve));
}

