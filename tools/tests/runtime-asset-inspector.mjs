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
  assert.match(info, /88 catalog geometries \/ 4 materials/);
  const definition = JSON.parse(await page.$eval('#definition', element => element.textContent));
  assert.equal(definition.id, 'meter');
  assert.deepEqual(definition.collider.c, [[0, 0, 0.28]]);
  const exported = await page.evaluate(async () => {
    const click = HTMLAnchorElement.prototype.click;
    let download;
    HTMLAnchorElement.prototype.click = function () {
      download = { filename: this.download, contents: fetch(this.href).then(response => response.json()) };
    };
    try {
      document.getElementById('export').click();
      return { filename: download.filename, contents: await download.contents };
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
  });
  assert.deepEqual(exported, { filename: 'meter.json', contents: [definition] });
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
  await page.waitForFunction(() => /fence-profile \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  const panels = await page.$$eval('#component option', options => options.map(option => option.textContent.trim()));
  assert.deepEqual(panels.slice(2), ['railing', 'wooden', 'mesh', 'wbeam', 'wbeam2']);
  await page.select('#asset', 'palermo-species');
  await page.waitForFunction(() => /palermo-species \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  const forestModels = await page.$$eval('#component option', options => options.map(option => option.textContent.trim()));
  for (const id of ['aleppo_lo', 'stone_lo', 'holm_lo']) assert.ok(forestModels.includes(id));
  await page.select('#asset', 'landmark-footprints');
  assert.match(await page.$eval('#metadata', element => element.textContent), /172 footprints \| 3 parametric churches/);
  await page.select('#asset', 'public-traffic-bodies');
  assert.match(await page.$eval('#metadata', element => element.textContent), /city-bus \| \d+ vertices \| \d+ triangles/);
  assert.match(await page.$eval('#metadata', element => element.textContent), /three right-side doors \| transparent glazing/i);
  await page.select('#variant', '#356f9f');
  assert.match(await page.$eval('#metadata', element => element.textContent), /#356f9f/);
  await page.$eval('#vehicle-steer', element => { element.value = '21'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.$eval('#vehicle-steer-value', element => element.textContent), '21°');
  await page.$eval('#vehicle-steer', element => { element.value = '-12'; element.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal(await page.$eval('#vehicle-steer-value', element => element.textContent), '-12°');
  await page.click('#vehicle-headlights');
  assert.equal(await page.$eval('#vehicle-headlights', element => element.checked), true);
  await page.click('#vehicle-reset');
  assert.equal(await page.$eval('#vehicle-steer-value', element => element.textContent), '0°');
  assert.equal(await page.$eval('#vehicle-headlights', element => element.checked), false);
  await (await page.$('#preview')).screenshot({ path: path.join(process.env.TEMP || '.', 'palermo-asset-inspector-bus-blue.png') });
  for (const [id, summary] of [
    ['traffic-car-bodies', /4 traffic car body profiles/],
    ['special-traffic-models', /5 special traffic models/],
    ['tram-vehicle', /3 modules per tram/],
    ['traffic-presets', /21 traffic driving presets/],
    ['garage-catalog', /7 garage vehicles \| 15 parts/],
    ['carriageway-widths', /15 carriageway width defaults/],
    ['street-surface-profile', /8 street surface layers/],
    ['roadwork-ramps', /2 ramp profiles \| 5 surveyed placements/],
    ['supermarket-signs', /16 supermarket signs/],
    ['road-signage', /36 road sign definitions \| 5 markings/],
  ]) {
    await page.select('#asset', id);
    assert.match(await page.$eval('#metadata', element => element.textContent), summary);
  }
  for (const [id, meshCount] of [['pub-front-krust', 8], ['pub-front-drunks', 9]]) {
    await page.select('#asset', id);
    await page.waitForFunction(id => document.querySelector('#metadata').textContent.includes(id + ' | '), {}, id);
    assert.match(await page.$eval('#metadata', element => element.textContent), /[1-9]\d* vertices/);
    assert.equal(await page.$eval('#bounds', element => element.disabled), false);
    assert.equal(await page.$eval('#colliders', element => element.disabled), true);
    assert.equal(await page.$$eval('#component option', options => options.length), meshCount + 2);
  }
  await page.select('#asset', 'mission-food-vendors');
  await page.waitForFunction(() => /mission-food-vendors \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  assert.match(await page.$eval('#metadata', element => element.textContent), /24 collision segments/);
  const vendors = await page.$$eval('#component option', options => options.map(option => option.textContent.trim()));
  for (const name of ['stigghiola', 'pollanche', 'granita', 'cornetti', 'manci', 'manci-2']) assert.ok(vendors.includes(name));
  for (const id of ['collectible-pizzette', 'collectible-leaf', 'collectible-delivery']) {
    await page.select('#asset', id);
    await page.waitForFunction(id => document.querySelector('#metadata').textContent.includes(id + ' | '), {}, id);
    assert.match(await page.$eval('#metadata', element => element.textContent), /[1-9]\d* vertices/);
    assert.equal(await page.$eval('#colliders', element => element.disabled), true);
  }
  await page.select('#asset', 'parked-panda');
  assert.match(await page.$eval('#metadata', element => element.textContent), /parked-panda \| [1-9]\d* vertices/);
  assert.equal(await page.$eval('#colliders', element => element.disabled), false);
  await page.select('#asset', 'cafe_set');
  assert.equal(await page.$eval('#composition', element => element.hidden), false);
  const chair = await page.$eval('#component', element =>
    [...element.options].find(option => option.textContent.trim() === 'chair-left')?.value);
  assert.ok(chair);
  await page.select('#component', chair);
  const selected = JSON.parse(await page.$eval('#component-details', element => element.textContent));
  assert.match(selected.name, /chair-left$/);
  assert.equal(selected.asset, 'cafe-chair');
  assert.equal(selected.worldMatrix[12], -0.56);
  assert.ok(selected.worldBounds);
  await page.select('#asset', 'cafe-table');
  await page.select('#variant', 'stone');
  assert.match(await page.$eval('#metadata', element => element.textContent), /cafe-table:stone/);
  await page.select('#asset', 'column-cuto-doric');
  const column = await page.$eval('#definition', el => JSON.parse(el.textContent));
  assert.equal(column.generator, 'column');
  assert.equal(await page.$eval('#colliders', el => el.disabled), false);
  assert.match(await page.$eval('#metadata', el => el.textContent), /1 collision footprint/);
  assert.equal(await page.$eval('#architecture-parameters', el => el.hidden), false);
  const dimensions = () => page.$eval('#metadata', el =>
    el.textContent.split('\n').find(line => line.includes('m (X/Y/Z)')));
  const before = await dimensions();
  await page.$eval('#architecture-parameters', form => {
    const field = form.querySelector('#parameter-values');
    const parameters = JSON.parse(field.value);
    parameters.plinthWidth = 6;
    field.value = JSON.stringify(parameters);
    form.requestSubmit();
  });
  assert.equal(await page.$eval('#profile-error', el => el.textContent), '');
  assert.equal(await page.$eval('#definition', el => JSON.parse(el.textContent).profile.base[0].width), 6);
  assert.notEqual(await dimensions(), before);
  await page.click('#architecture-parameters button[type="reset"]');
  assert.equal(await dimensions(), before);
  await page.select('#asset', 'cuto-front-colonnade');
  assert.ok(await page.$$eval('#component option', options => options.length > 7));
  assert.equal(await page.$eval('#colliders', el => el.disabled), false);
  assert.deepEqual(errors, []);
  await page.select('#asset', 'landmark-capaci-memorial');
  await page.waitForFunction(() => /[1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  assert.equal(await page.$eval('#colliders', element => element.disabled), false);
  const stele = await page.$eval('#component', element =>
    [...element.options].find(option => option.textContent.trim() === 'south-stele')?.value);
  assert.ok(stele);
  await page.select('#component', stele);
  const frame = JSON.parse(await page.$eval('#component-details', element => element.textContent));
  assert.equal(frame.worldMatrix.length, 16);
  await page.select('#asset', 'landmark-palace-ferrovie');
  await page.waitForFunction(() => /landmark-palace-ferrovie \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  const facade = await page.$eval('#component', element =>
    [...element.options].find(option => option.textContent.trim() === 'side-6')?.value);
  assert.ok(facade);
  await page.select('#component', facade);
  const facadeFrame = JSON.parse(await page.$eval('#component-details', element => element.textContent));
  assert.equal(facadeFrame.worldMatrix.length, 16);
  assert.ok(facadeFrame.material.includes('r2p1Fe'));
  await page.select('#asset', 'landmark-mondello-harbour');
  await page.waitForFunction(() => /landmark-mondello-harbour \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  const boats = await page.$eval('#component', element =>
    [...element.options].find(option => option.textContent.trim() === 'boats')?.value);
  assert.ok(boats);
  await page.select('#component', boats);
  const boatGroup = JSON.parse(await page.$eval('#component-details', element => element.textContent));
  assert.ok(boatGroup.material.length);
  await page.select('#asset', 'landmark-porta-nuova');
  await page.waitForFunction(() => /landmark-porta-nuova \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  assert.equal(await page.$eval('#colliders', element => element.disabled), false);
  const passage = await page.$eval('#component', element =>
    [...element.options].find(option => option.textContent.trim() === 'passage')?.value);
  assert.ok(passage);
  await page.select('#component', passage);
  const passageFrame = JSON.parse(await page.$eval('#component-details', element => element.textContent));
  assert.equal(passageFrame.worldMatrix.length, 16);
  assert.ok(passageFrame.material.length);
  await page.select('#asset', 'landmark-arco-di-cuto');
  await page.waitForFunction(() => /landmark-arco-di-cuto \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  assert.equal(await page.$eval('#colliders', element => element.disabled), false);
  await page.select('#asset', 'player-rig-vespa');
  await page.waitForFunction(() => /player-rig-vespa \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  assert.equal(await page.$eval('#composition', element => element.hidden), false);
  assert.match(await page.$eval('#metadata', element => element.textContent), /2 collision circles/);
  assert.ok(await page.$eval('#component', element =>
    [...element.options].some(option => option.textContent.trim().startsWith('Front wheel'))));
  const baseVespa = await page.$eval('#metadata', element => element.textContent);
  await page.select('#variant', 'accessory-screen-alto');
  await page.waitForFunction(() => /player-rig-vespa:accessory-screen-alto \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  assert.equal(JSON.parse(await page.$eval('#definition', element => element.textContent)).anchor, 'screen');
  const tallScreenVespa = await page.$eval('#metadata', element => element.textContent);
  assert.ok(Number(tallScreenVespa.match(/(\d+) vertices/)[1]) > Number(baseVespa.match(/(\d+) vertices/)[1]));
  await page.select('#asset', 'marine-fleet');
  await page.waitForFunction(() => /marine-fleet \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  const fleetModels = await page.$$eval('#component option', options => options.map(option => option.textContent.trim()));
  for (const kind of ['gozzo', 'yacht', 'ferry', 'buoy']) assert.ok(fleetModels.includes(kind));
  await page.select('#asset', 'player-rig-vespa');
  await page.waitForFunction(() => /player-rig-vespa \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  await page.select('#asset', 'officina-furnishings');
  await page.waitForFunction(() => /officina-furnishings \| [1-9]\d* vertices/.test(document.querySelector('#metadata').textContent));
  const furnishings = await page.$$eval('#component option', options => options.slice(2).map(option => option.textContent.trim()));
  assert.equal(furnishings.length, 15);
  assert.deepEqual(furnishings.slice(0, 3), ['workbench', 'bench-accessories', 'pegboard-tools']);
  assert.deepEqual(furnishings.slice(-2), ['fluorescent-housings', 'emissive']);
  assert.deepEqual(errors, []);
  console.log('Asset Inspector renders the catalog and exposes geometry and collision data.');
} finally {
  await browser?.close();
  server.close();
}
