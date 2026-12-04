// Direct start-picker smoke against source or production output. --observe allows the historical world preloads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const option = name => process.argv.find(arg => arg.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
const root = path.resolve(option('root') || '.');
const observe = process.argv.includes('--observe');
const { server, port } = await startServer(root, path.resolve('tools/build/node_modules/three'));
const base = 'http://127.0.0.1:' + port;
const wait = { timeout: 60000, polling: 100 };
const scenery = url => /\/world\/tiles\/|\/assets\/world\/(far|hills)\.bin$/.test(url);
const report = { root, cases: [] };
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, pipe: true,
    args: GPU_ARGS, defaultViewport: { width: 1280, height: 720 } });
  const errors = [];
  const cases = [
    { name: 'Quattro Canti', x: 17.5, z: 0, touch: false },
    { name: 'Mondello (la piazza)', x: -3033, z: -10177, touch: true },
    { name: 'Back to menu', touch: false },
  ];
  for (const entry of cases) {
    console.error('Opening picker for ' + entry.name);
    const page = await browser.newPage();
    const requests = [];
    try {
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.setRequestInterception(true);
      page.on('request', request => {
        const url = new URL(request.url());
        requests.push(url.pathname);
        if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/')) {
          request.continue({ url: base + '/__cdn' + url.pathname });
        } else request.continue();
      });
      await page.evaluateOnNewDocument(() => {
        const timing = window.__pickerTiming = { covers: [], paintedMs: null, loadingGoneMs: null, interactiveMs: null, selectedMs: null, firstPlayDrawMs: null, draws: 0, canvasDraws: 0 };
        addEventListener('pd-cover', e => timing.covers.push({ covered: e.detail, ms: performance.now() }));
        addEventListener('click', e => {
          if (e.target?.closest?.('[data-do=mapgo]')) timing.selectedMs = performance.now();
        }, true);
        let sawLoading = false;
        new MutationObserver((_, observer) => {
          if (document.getElementById('loading')) sawLoading = true;
          else if (sawLoading) { timing.loadingGoneMs = performance.now(); observer.disconnect(); }
        }).observe(document, { childList: true, subtree: true });
        function checkPaint() {
          const cv = document.querySelector('.pd-screen.on .pd-mp-cv.is-painted');
          if (cv && cv.width > 1 && getComputedStyle(cv).opacity === '1') timing.paintedMs ??= performance.now();
          if (timing.paintedMs !== null && timing.loadingGoneMs !== null
              && !document.getElementById('pd-ui')?.classList.contains('pd-fonts-pending')) timing.interactiveMs = performance.now();
          else requestAnimationFrame(checkPaint);
        }
        requestAnimationFrame(checkPaint);
        const gl = WebGL2RenderingContext.prototype;
        const buffers = new WeakMap(), bind = gl.bindFramebuffer;
        gl.bindFramebuffer = function (target, buffer) {
          if (target !== this.READ_FRAMEBUFFER) buffers.set(this, buffer);
          return bind.call(this, target, buffer);
        };
        for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
          const draw = gl[name];
          gl[name] = function (...args) {
            timing.draws++;
            if (!buffers.get(this) && this.canvas.id === 'view') {
              timing.canvasDraws++;
              if (timing.firstPlayDrawMs === null && timing.covers.at(-1)?.covered === false
                  && document.getElementById('pd-ui')?.dataset.st === 'play') timing.firstPlayDrawMs = performance.now();
            }
            return draw.apply(this, args);
          };
        }
      });
      await page.goto(base + '/?ui=start&mapdebug&fixres&time=12&weather=clear&help=0&p2p=off&radio=off&cloud=off&coords&wstats&baking=off'
        + (entry.touch ? '&touch' : ''), { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => Number.isFinite(window.__pickerTiming?.interactiveMs) && window.__pdMap?.debug().data
        && !document.getElementById('loading'), wait);
      const start = await page.evaluate(() => ({
        paintedMs: window.__pickerTiming.paintedMs, loadingGoneMs: window.__pickerTiming.loadingGoneMs,
        interactiveMs: window.__pickerTiming.interactiveMs, draws: window.__pickerTiming.draws,
        canvasDraws: window.__pickerTiming.canvasDraws,
        terrain: window.__pdMap.debug().terrain,
        names: window.__pdMap.debug().pins.filter(p => p.kind === 'spot').map(p => p.n),
      }));
      start.worldRequests = requests.filter(scenery);
      console.error('Picker painted for ' + entry.name + ' in ' + Math.round(start.interactiveMs) + ' ms');
      assert.ok(start.terrain && start.names.includes('Quattro Canti') && start.names.includes('Mondello (la piazza)'));
      assert.equal(start.names.length, 47, 'all start points are available on the map');
      assert.equal(new Set(start.names).size, start.names.length, 'start points have distinct labels');
      if (!observe) {
        assert.deepEqual(start.worldRequests, [], '2D picker does not request city terrain, buildings or tiles');
        assert.equal(start.canvasDraws, 0, '2D picker does not draw the WebGL city to the gameplay canvas');
      }
      if (entry.x === undefined) {
        await page.click('.pd-screen.on [data-do=back]');
        await page.waitForFunction(() => document.querySelector('.pd-screen.on')?.dataset.name === 'menu'
          && window.__pickerTiming.canvasDraws > 0 && window.__pickerTiming.covers.at(-1)?.covered !== true, wait);
        report.cases.push({ name: entry.name, start, worldRequestsOnBack: requests.filter(scenery).length });
        continue;
      }
      const pin = await page.evaluate(({ x, z, name }) => {
        window.__pdMap.debug().setView(x, z, 0.6);
        const { W, H, pins } = window.__pdMap.debug();
        const p = pins.find(pin => pin.kind === 'spot' && pin.n === name);
        const r = document.querySelector('.pd-screen.on .pd-mp-cv').getBoundingClientRect();
        return p && { x: r.x + p.x / W * r.width, y: r.y + (p.y - 12) / H * r.height };
      }, entry);
      assert.ok(pin, 'missing start pin ' + entry.name);
      await page.mouse.click(pin.x, pin.y);
      await page.waitForFunction(name => document.querySelector('.pd-mp-pop:not([hidden]) .pd-mp-pt')?.textContent === name, wait, entry.name);
      await page.click('.pd-mp-pop:not([hidden]) [data-do=mapgo]');
      console.error('Waiting for world at ' + entry.name);
      await page.waitForFunction(() => window.__pickerTiming.firstPlayDrawMs !== null
        && [...document.querySelectorAll('pre')].some(el => /^tiles [1-9]\d*\/.*vis 0$/m.test(el.textContent)), wait);
      const end = await page.evaluate(() => {
        const coord = document.querySelector('.pd-coords').textContent.match(/^x (-?[\d.]+)\s+z (-?[\d.]+)/);
        return { x: Number(coord[1]), z: Number(coord[2]), firstPlayDrawMs: window.__pickerTiming.firstPlayDrawMs,
          selectedMs: window.__pickerTiming.selectedMs, covers: window.__pickerTiming.covers, tileStats: [...document.querySelectorAll('pre')]
            .find(el => el.textContent.startsWith('tiles '))?.textContent.split('\n')[0] };
      });
      assert.ok(Math.hypot(end.x - entry.x, end.z - entry.z) < 70, 'spawn is on the road near the chosen pin');
      await page.keyboard.press('KeyE');
      await page.waitForFunction(() => document.querySelector('.pd-act')?.textContent?.trim().startsWith('Q'), wait);
      await page.keyboard.press('KeyQ');
      await page.waitForFunction(() => document.querySelector('.pd-act')?.textContent?.trim().startsWith('E'), wait);
      const clickToPlayableMs = end.firstPlayDrawMs - end.selectedMs;
      assert.ok(end.selectedMs !== null && clickToPlayableMs > 0);
      console.error('World playable at ' + entry.name + ' in ' + Math.round(clickToPlayableMs) + ' ms');
      report.cases.push({ name: entry.name, start, end, clickToPlayableMs,
        totalExcludingSelectionMs: start.interactiveMs + clickToPlayableMs, worldRequests: requests.filter(scenery).length });
      await page.evaluate(() => dispatchEvent(new Event('pd-quit-to-title', { cancelable: true })));
      await page.waitForFunction(() => document.querySelector('.pd-screen.on')?.dataset.name === 'menu'
        && window.__pickerTiming.covers.at(-1)?.covered === false, wait);
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
  const json = JSON.stringify(report, null, 2);
  if (option('out')) fs.writeFileSync(option('out'), json + '\n');
  console.log(json);
} finally {
  await browser?.close();
  server.close();
}
