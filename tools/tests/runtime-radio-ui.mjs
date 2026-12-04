import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const root = path.resolve(process.argv[2] || 'dist');
const { server, port } = await startServer(root, '');
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/?debug&play&fixres&p2p=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.game && document.querySelectorAll('.pd-bpow').length && !document.getElementById('loading'), { timeout: 120000 });
  const result = await page.evaluate(async () => {
    const view = { mode: 'on', title: 'Track', label: 'Station', artist: 'Artist', sub: 'Subtitle', theme: '', station: '', link: '' };
    const send = detail => dispatchEvent(new CustomEvent('pd-radio', { detail }));
    send(view);
    const buttons = [...document.querySelectorAll('.pd-bpow')], icons = buttons.map(button => button.firstElementChild);
    let mutations = 0;
    const observer = new MutationObserver(records => { mutations += records.length; });
    for (const button of buttons) observer.observe(button, { childList: true, subtree: true });
    send(view); await Promise.resolve();
    const same = buttons.every((button, i) => button.firstElementChild === icons[i]);
    const unchangedMutations = mutations;
    send({ ...view, mode: 'off' }); await Promise.resolve();
    const changed = buttons.every((button, i) => button.firstElementChild !== icons[i] && button.getAttribute('aria-pressed') === 'false');
    observer.disconnect();
    return { same, unchangedMutations, changed };
  });
  assert.deepEqual(result, { same: true, unchangedMutations: 0, changed: true });
  console.log('Radio controls reuse unchanged icons and update correctly when playback changes.');
} finally { await browser?.close(); server.close(); }
