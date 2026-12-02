import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const root = path.resolve(process.argv[2] ?? 'dist');
const { server, port } = await startServer(root);
const origin = `http://127.0.0.1:${port}/`;
const query = 'debug&play&fixres&gfx=low&help=0&p2p=off';
const wait = { timeout: 120000, polling: 150 };
const diagnosticsChunk = /\/js\/(bench|rec)\.[a-f0-9]+\.js$/;

let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS,
    defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), requests = [], errors = [];
  page.on('request', request => {
    const match = new URL(request.url()).pathname.match(diagnosticsChunk);
    if (match) requests.push(match[1]);
  });
  page.on('response', response => {
    if (response.status() >= 400 && diagnosticsChunk.test(new URL(response.url()).pathname)) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(origin + '?' + query, { waitUntil: 'domcontentloaded', timeout: wait.timeout });
  await page.waitForFunction(() => window.game && !document.getElementById('loading'), wait);
  assert.deepEqual(requests, [], 'ordinary play leaves optional diagnostics unloaded');
  assert.equal(await page.evaluate(() => Boolean(window.__pdBench || window.__pdRec || window.__glrec)), false);

  await page.evaluateOnNewDocument(() => {
    // Load the result panel from a fixture without making a measurement run.
    if (new URLSearchParams(location.search).has('bench')) {
      localStorage.setItem('palermoDrive.bench.v2', JSON.stringify({
        last: { at: new Date().toISOString(), ver: 'diagnostics-smoke' },
      }));
    }
  });
  await page.goto(origin + '?' + query + '&bench&rec&coords&glrec', { waitUntil: 'domcontentloaded', timeout: wait.timeout });
  await page.waitForFunction(() => window.__pdBench?.done && window.__pdRec &&
    typeof window.__glrec?.summary === 'function' && /canvas .+ MB/.test(document.querySelector('.pd-coords')?.textContent), wait);
  const active = await page.evaluate(() => {
    const wasRecording = window.__pdRec.running;
    window.__pdRec.stop();
    return { fixture: window.__pdBench.text()[0].includes('diagnostics-smoke'), wasRecording,
      stopped: !window.__pdRec.running };
  });
  assert.deepEqual(active, { fixture: true, wasRecording: true, stopped: true });
  assert.deepEqual(requests.sort(), ['bench', 'rec']);
  assert.deepEqual(errors, [], 'diagnostic production entries load without browser errors');
  console.log('Optional diagnostics chunks, saved bench panel, recording controls and coordinate HUD passed.');
} finally {
  await browser?.close();
  server.close();
}
