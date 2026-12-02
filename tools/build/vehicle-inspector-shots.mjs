// Capture actual Inspector previews; pass an existing output directory.
import path from 'node:path';
import puppeteer from './node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';

if (!process.argv[2]) throw new Error('Provide an existing output directory');
const output = path.resolve(process.argv[2]);
const { server, port } = await startServer(path.resolve('.'), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', async request => {
    const url = new URL(request.url());
    if (url.hostname !== 'cdn.jsdelivr.net') return request.continue();
    const response = await fetch('http://127.0.0.1:' + port + '/__cdn' + url.pathname);
    return request.respond({ status: response.status, contentType: 'text/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' }, body: Buffer.from(await response.arrayBuffer()) });
  });
  await page.goto('http://127.0.0.1:' + port + '/tools/asset-inspector.html');
  for (const id of ['parked-panda', 'player-rig-tascia']) {
    await page.select('#asset', id);
    await page.waitForFunction(id => document.querySelector('#metadata').textContent.includes(id + ' | '), {}, id);
    const file = path.join(output, 'vehicle-inspector-' + id + '.png');
    await (await page.$('#preview')).screenshot({ path: file });
    console.log(id, await page.$eval('#metadata', element => element.textContent), file);
  }
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser?.close();
  server.close();
}
