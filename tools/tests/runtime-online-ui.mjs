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

  await page.evaluate(async () => {
    history.replaceState(null, '', '?updatewall');
    document.body.innerHTML = '<div id="pd-ui" data-screen="menu"><div class="pd-s-menu"><div class="pd-vslot"></div></div></div>';
    const { watchVersion } = await import('/src/version.js');
    watchVersion({ state: 'title' });
  });
  await page.waitForSelector('.pd-upwall button', { timeout: 5000 });
  const wall = await page.evaluate(async () => {
    const { setLang } = await import('/src/lang.js');
    setLang('en');
    const modal = document.querySelector('.pd-upwall [role=alertdialog]');
    return { title: modal.querySelector('h2').textContent, label: modal.getAttribute('aria-label'), button: modal.querySelector('button').textContent, focused: document.activeElement === modal.querySelector('button') };
  });
  assert.deepEqual(wall, { title: 'New version!', label: 'New version!', button: 'Update', focused: true });
  console.log('Update wall localization, modal label and keyboard focus passed.');

  const glPage = await browser.newPage();
  await glPage.goto(`http://127.0.0.1:${port}/tools/tests/fixtures/blank.html?lang=en`);
  const recovery = await glPage.evaluate(async () => {
    const map = document.createElement('script'); map.type = 'importmap';
    map.textContent = JSON.stringify({ imports: { three: '/tools/build/node_modules/three/build/three.module.js' } });
    document.head.appendChild(map);
    const originalTimeout = window.setTimeout;
    window.setTimeout = (fn, delay, ...args) => originalTimeout(fn, delay === 10000 ? 0 : delay, ...args);
    const { watchGlContext } = await import('/src/glcontext.js');
    const canvas = document.createElement('canvas'); document.body.appendChild(canvas);
    watchGlContext(canvas); watchGlContext(canvas);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    await new Promise(resolve => originalTimeout(resolve, 20));
    const cards = document.querySelectorAll('.pd-gl-recovery');
    const details = { count: cards.length, role: cards[0]?.getAttribute('role'), button: cards[0]?.querySelector('button')?.textContent };
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    return { ...details, removed: !document.querySelector('.pd-gl-recovery') };
  });
  assert.deepEqual(recovery, { count: 1, role: 'alert', button: 'Reload', removed: true });
  console.log('WebGL recovery creation, duplicate watch and restoration passed.');

  const padPage = await browser.newPage();
  await padPage.goto(`http://127.0.0.1:${port}/tools/tests/fixtures/blank.html?lang=en`);
  const padNotice = await padPage.evaluate(async () => {
    window.requestAnimationFrame = () => 0;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] });
    const { setupGamepad } = await import('/src/gamepad.js');
    setupGamepad({ game: { state: 'title' } });
    const event = type => { const e = new Event(type); e.gamepad = { id: 'My <pad> (vendor)', connected: true }; return e; };
    dispatchEvent(event('gamepadconnected'));
    const notice = document.querySelector('.pd-gp-pop'), text = notice.querySelector('div'), detail = text.querySelector('small');
    const connected = text.textContent;
    dispatchEvent(event('gamepaddisconnected'));
    return { connected, disconnected: text.textContent, reused: detail === text.querySelector('small'), html: !!text.querySelector('pad'), off: notice.classList.contains('off') };
  });
  assert.deepEqual(padNotice, { connected: 'Controller connectedMy <pad>', disconnected: 'Controller disconnectedBack to keyboard or touch', reused: true, html: false, off: true });
  console.log('Gamepad notice reuses nodes and treats controller names as text.');
} finally {
  if (browser) await browser.close();
  server.close();
}
