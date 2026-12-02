import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'), '');
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/src/event-hud.js`);
  await page.setContent(`<script type="importmap">{"imports":{"three":"/tools/build/node_modules/three/build/three.module.js"}}</script><div id="hud"><div class="hz-obj"></div><div class="hz-feed"></div><div class="hz-moment"></div><div class="hz-alert"></div></div>`);
  const result = await page.evaluate(async () => {
    const { createEventHud } = await import('/src/event-hud.js');
    const hud = createEventHud({ camera: {}, car: {} });
    const root = document.querySelector('#ev-hud');
    const records = [];
    const observer = new MutationObserver(changes => records.push(...changes));
    observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    const base = { label: 'Job', title: 'Destination', sub: '10 m', time: '0:10', low: false, frac: 0.5,
      ledger: ['<img src=x onerror=alert(1)>', { t: '€ 2', neg: true }] };
    hud.set(base);
    await Promise.resolve();
    const spans = [...root.querySelectorAll('.ev-ledger span')];
    const first = { text: spans.map(node => node.textContent), negative: spans[1].classList.contains('neg'), images: root.querySelectorAll('img').length };
    records.length = 0;
    hud.set({ ...base, time: '0:09' });
    await Promise.resolve();
    const changes = records.map(change => ({ name: change.target.className, type: change.type, attribute: change.attributeName }));
    hud.hide();
    hud.set({ ...base, title: 'New destination', low: true, frac: null });
    const reopened = { title: root.querySelector('.ev-title').textContent, low: root.querySelector('.ev-time').classList.contains('low'), off: root.querySelector('.ev-bar').classList.contains('off'), visible: root.classList.contains('on') };
    hud.result({ title: '<script>bad()</script>', rows: [['Prize', '<img src=x>', true, true], false, ['No value']],
      link: { href: 'https://www.youtube.com/@TheSicilianWanderer', text: '▶ Channel' } }, 2);
    const panel = document.querySelector('.ev-result'), link = panel.querySelector('a');
    const card = { title: panel.querySelector('h3').textContent, rows: [...panel.querySelectorAll('.row')].map(row => row.textContent),
      total: panel.querySelector('.tot .neg').textContent, href: link.href, rel: link.rel, target: link.target,
      unsafe: panel.querySelectorAll('script, img').length, visible: panel.classList.contains('on') };
    hud.update(2.1);
    card.expired = !panel.classList.contains('on');
    hud.result({ title: 'Invalid URL', rows: [], link: { href: 'javascript:alert(1)', text: 'Unsafe' } }, 1);
    card.unsafeLink = !!panel.querySelector('a');
    observer.disconnect();
    return { first, changes, reopened, card };
  });
  assert.deepEqual(result.first, { text: ['<img src=x onerror=alert(1)>', '€ 2'], negative: true, images: 0 });
  assert.equal(result.changes.some(change => /ev-bar|ev-ledger/.test(change.name)), false, 'time changes do not rewrite the ledger or bar');
  assert.deepEqual(result.reopened, { title: 'New destination', low: true, off: true, visible: true });
  assert.deepEqual(result.card, { title: '<script>bad()</script>', rows: ['Prize<img src=x>', 'No value', '▶ Channel'],
    total: '<img src=x>', href: 'https://www.youtube.com/@TheSicilianWanderer', rel: 'noopener noreferrer', target: '_blank',
    unsafe: 0, visible: true, expired: true, unsafeLink: false });
  console.log('Event HUD updates, reopening, results, safe links and expiry passed.');
} finally {
  await browser?.close();
  server.close();
}
