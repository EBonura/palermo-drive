import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'), '');
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, pipe: true });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/tools/tests/fixtures/blank.html`);
  const result = await page.evaluate(async () => {
    const { createPanel } = await import('/src/online/panel.js');
    const { createWheel } = await import('/src/online/wheel.js');
    const chosen = [], closed = [];
    const wheel = createWheel({ categories: [{ label: 'Group', icon: 'A', items: [{ label: 'Hello', onPick: () => { chosen.push('Hello'); } }] }], onClose: () => closed.push(true) });
    wheel.open();
    const svg = document.querySelector('.pd-online-wheel svg');
    svg.querySelector('[data-index="0"] text').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const entered = wheel.level?.label;
    svg.querySelector('[data-index="0"] path').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    wheel.open();
    svg.querySelector('[data-index="0"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    svg.querySelector('g:not([data-index]) circle').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const back = wheel.level === null && wheel.isOpen;
    wheel.close();
    const panel = createPanel({ onTalk() {} });
    const state = { show: true, title: 'Players', sub: 'Two', label: 'Talk', tone: 'wait', idle: false, open: false, msg: '' };
    panel.set(state);
    const observer = new MutationObserver(() => {});
    observer.observe(panel.root, { attributes: true, childList: true, characterData: true, subtree: true });
    panel.set(state); panel.set(state);
    const unchangedWrites = observer.takeRecords().length;
    panel.set({ ...state, show: false, title: 'Hidden' });
    panel.set({ ...state, show: true, title: 'Visible', tone: 'full' });
    const row = { h: 1, name: '<img src=x>', veh: 'Car', place: 'Palermo', dist: '10 m', near: true, go: true, kind: 'follow', goLabel: 'Follow' };
    panel.setList({ open: true, empty: '', rows: [row] });
    const original = panel.root.querySelector('.mpx-r');
    panel.setList({ open: true, empty: '', rows: [{ ...row, dist: '20 m' }] });
    const retained = original === panel.root.querySelector('.mpx-r');
    const text = panel.root.querySelector('.mpx-rn b').textContent;
    const injection = !!panel.root.querySelector('.mpx-rn img');
    const result = { chosen, closed: closed.length, entered, back, unchangedWrites, retained, text, injection, title: panel.root.querySelector('.mpx-txt span').textContent, full: panel.root.classList.contains('t-full'), wait: panel.root.classList.contains('t-wait') };
    panel.clear(); observer.disconnect();
    return result;
  });
  assert.deepEqual(result, { chosen: ['Hello'], closed: 2, entered: 'Group', back: true, unchangedWrites: 0, retained: true, text: '<img src=x>', injection: false, title: 'Visible', full: true, wait: false });
  console.log('Online wheel delegation, panel reopening, safe text and unchanged-state updates passed.');
} finally {
  if (browser) await browser.close();
  server.close();
}
