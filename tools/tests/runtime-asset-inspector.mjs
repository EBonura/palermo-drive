import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const { server, port } = await startServer(path.resolve('.'), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const origin = process.env.PD_ASSET_TEST_URL || 'http://127.0.0.1:' + port;
  await page.setRequestInterception(true);
  page.on('request', async request => {
    const url = new URL(request.url());
    if (url.hostname !== 'cdn.jsdelivr.net') return request.continue();
    const response = await fetch('http://127.0.0.1:' + port + '/__cdn' + url.pathname);
    return request.respond({ status: response.status, contentType: 'text/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' }, body: Buffer.from(await response.arrayBuffer()) });
  });
  await page.goto(origin + '/tools/asset-inspector.html');
  await page.waitForSelector('canvas');
  await page.select('#asset', 'meter');
  await page.click('#bounds');
  await page.click('#colliders');
  const info = await page.$eval('#metadata', element => element.textContent);
  assert.match(info, /meter \| \d+ vertices \| \d+ triangles/);
  assert.match(info, /29 catalog geometries \/ 2 materials/);
  const definition = JSON.parse(await page.$eval('#definition', element => element.textContent));
  assert.equal(definition.id, 'meter');
  assert.deepEqual(definition.collider.c, [[0, 0, 0.28]]);
  await page.select('#asset', 'bin_over');
  const overflow = JSON.parse(await page.$eval('#definition', element => element.textContent));
  assert.equal(overflow.id, 'bin_over');
  assert.equal(overflow.placement, null);
  assert.equal(overflow.collider.bags, 9);
  await page.select('#asset', 'lamp_wall');
  const lamp = JSON.parse(await page.$eval('#definition', element => element.textContent));
  assert.equal(lamp.collider, null);
  assert.equal(await page.$eval('#colliders', element => element.disabled), true);
  await page.select('#asset', 'building-facade-profile');
  assert.match(await page.$eval('#metadata', element => element.textContent), /14 facade styles \| 5 palettes/);
  assert.equal(await page.$eval('#bounds', element => element.disabled), true);
  await page.select('#asset', 'fence-profile');
  assert.match(await page.$eval('#metadata', element => element.textContent), /13 wall types \| 5 panel styles/);
  await page.select('#asset', 'landmark-footprints');
  assert.match(await page.$eval('#metadata', element => element.textContent), /31 footprints \| 3 parametric churches/);
  assert.deepEqual(errors, []);
  console.log('Asset Inspector renders the catalog and exposes geometry and collision data.');
} finally {
  await browser?.close();
  server.close();
}
