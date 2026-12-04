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
  await page.setContent(`<script type="importmap">{"imports":{"three":"/tools/build/node_modules/three/build/three.module.js"}}</script><style>@keyframes toast { to { opacity: 0 } }.ev-toast { animation: toast 1.9s linear forwards; }.ev-toasts:empty { display: none; }</style><div id="hud"><div class="hz-obj"></div><div class="hz-feed"></div><div class="hz-moment"></div><div class="hz-alert"></div></div>`);
  const actual = await page.evaluate(async () => {
    const { createEventHud } = await import('/src/event-hud.js');
    let now = 0, id = 0, pending = new Map();
    Object.defineProperty(performance, 'now', { value: () => now });
    globalThis.setTimeout = (fn, delay) => { const key = ++id; pending.set(key, { fn, delay }); return key; };
    globalThis.clearTimeout = key => pending.delete(key);
    const fire = () => { const [key, timer] = [...pending.entries()].at(-1); pending.delete(key); now += timer.delay; timer.fn(); return timer.delay; };
    const hud = createEventHud({ camera: {}, car: {} }), layer = document.querySelector('.ev-toasts');
    hud.toast('<img src=x>', 'first', false, 1200);
    const toast = layer.firstElementChild, animation = toast.getAnimations()[0];
    animation.currentTime = 500;
    const first = { text: toast.textContent, unsafe: toast.querySelectorAll('img').length, duration: toast.style.animationDuration };
    now = 100; hud.toast('<img src=x>', 'again', false, 1200);
    const repeat = { sameNode: layer.firstElementChild === toast, time: animation.currentTime, text: toast.textContent };
    hud.toast('normal', '', false); hud.toast('warning', 'urgent', true, 1100);
    const cut = fire();
    const warning = { text: layer.textContent, negative: toast.classList.contains('neg'), duration: toast.style.animationDuration };
    const warningTime = fire();
    const normal = { text: layer.textContent, negative: toast.classList.contains('neg'), duration: toast.style.animationDuration, sub: !!toast.querySelector('small') };
    const normalTime = fire();
    const empty = { nodes: layer.childNodes.length, matches: layer.matches(':empty'), display: getComputedStyle(layer).display };
    hud.count('<b>3</b>', '<img>');
    const count = document.querySelector('.ev-count'), countText = count.firstChild, countSub = count.querySelector('small');
    const firstCount = { text: count.textContent, unsafe: count.querySelectorAll('b, img').length, visible: count.classList.contains('on') };
    hud.count('Go', '');
    const secondCount = { text: count.textContent, reused: count.firstChild === countText, subRemoved: !countSub.isConnected };
    hud.update(1.2);
    return { first, repeat, cut, warning, warningTime, normal, normalTime, empty, firstCount, secondCount, expired: !count.classList.contains('on') };
  });
  assert.deepEqual(actual, {
    first: { text: '<img src=x>first', unsafe: 0, duration: '1200ms' },
    repeat: { sameNode: true, time: 0, text: '<img src=x>again' }, cut: 900,
    warning: { text: 'warningurgent', negative: true, duration: '1100ms' }, warningTime: 1100,
    normal: { text: 'normal', negative: false, duration: '', sub: false }, normalTime: 1900,
    empty: { nodes: 0, matches: true, display: 'none' },
    firstCount: { text: '<b>3</b><img>', unsafe: 0, visible: true },
    secondCount: { text: 'Go', reused: true, subRemoved: true }, expired: true,
  });
  console.log('Event toast queue, animation restart, safe text, empty state and countdown lifecycle passed.');
} finally { await browser?.close(); server.close(); }
