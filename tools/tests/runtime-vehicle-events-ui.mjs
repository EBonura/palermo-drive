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
  await page.goto(`http://127.0.0.1:${port}/tools/tests/fixtures/blank.html?dangerfast=1`);
  const result = await page.evaluate(async () => {
    const view = document.createElement('canvas'); view.id = 'view'; document.body.append(view);
    const { createVehicleEvents } = await import('/src/vehicles/vehicle-events.js');
    const audio = [], car = { type: 'lapa50', x: 0, z: 0 };
    const event = createVehicleEvents({ car, roadVerts: [], groundY: () => 0, api: {}, audio: { setMuffle: level => audio.push(level) } });
    dispatchEvent(new Event('pd-pass-out')); event.update(0, true); event.update(0, true);
    const fade = document.querySelector('.vz-fade');
    const observer = new MutationObserver(() => {});
    observer.observe(fade, { attributes: true }); observer.observe(view, { attributes: true });
    event.update(0, true); event.update(0, true);
    const stillWrites = observer.takeRecords().length;
    event.update(1, true);
    const active = { visible: fade.classList.contains('on'), radius: fade.style.getPropertyValue('--r'), filter: view.style.filter };
    observer.takeRecords(); event.update(0, true);
    const activeStillWrites = observer.takeRecords().length;
    dispatchEvent(new CustomEvent('pd-event-busy', { detail: true })); event.update(0, true);
    const cleared = { visible: fade.classList.contains('on'), radius: fade.style.getPropertyValue('--r'), filter: view.style.filter, state: event.state().block };
    observer.disconnect();
    return { stillWrites, active, activeStillWrites, cleared, mutedCalls: audio.length, lastMute: audio.at(-1) };
  });
  assert.equal(result.stillWrites, 0);
  assert.equal(result.activeStillWrites, 0);
  assert.equal(result.active.visible, true);
  assert.notEqual(result.active.radius, '120.0');
  assert.match(result.active.filter, /grayscale/);
  assert.deepEqual(result.cleared, { visible: false, radius: '120.0', filter: '', state: 'out' });
  assert.ok(result.mutedCalls >= 5); assert.equal(result.lastMute, 0);
  console.log('Vehicle fade updates, interruption, audio and unchanged DOM writes passed.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
