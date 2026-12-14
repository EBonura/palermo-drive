// tools/release/withbrowser.sh node tools/bench/gamepad-poll.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const bundle = await require('esbuild').build({
  entryPoints: [root + 'src/ui/gamepad.js'], globalName: 'controls', bundle: true,
  define: { 'import.meta.url': JSON.stringify('http://localhost/src/core/asset-url.js') },
  nodePaths: [root + 'tools/build/node_modules'], write: false
});
const browser = await require('puppeteer-core').launch({ executablePath: process.env.PD_CHROME });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(() => {
    const car = {}, events = [];
    let next, slots = [], polls = 0, time = 0;
    window.requestAnimationFrame = fn => { next = fn; };
    navigator.getGamepads = () => { polls++; return slots; };
    for (const type of ['keydown', 'keyup']) addEventListener(type, e => events.push(type + ' ' + e.code));
    controls.setupGamepad({ game: { state: 'play' }, car });
    const step = () => next(time += 1000 / 120);
    for (let i = 0; i < 120; i++) step();
    const empty = polls;
    const pad = id => ({ id, connected: true, axes: [0,0,0,0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    const ps = pad('DualSense'), xbox = pad('Xbox');
    slots = [null, xbox, ps];
    const connect = type => dispatchEvent(Object.assign(new Event(type), { gamepad: ps }));
    ps.buttons[7].pressed = true;
    connect('gamepadconnected');
    step();
    const gas = events.includes('keydown KeyW');
    const observer = new MutationObserver(() => {});
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-pad'] });
    for (let i = 0; i < 120; i++) step();
    const active = polls - empty, writes = observer.takeRecords().length;
    ps.buttons[7].pressed = false;
    xbox.axes[0] = 1;
    step();
    const family = document.documentElement.dataset.pad;
    xbox.axes[0] = 0;
    const offer = document.createElement('div');
    offer.className = 'pd-online-bar';
    document.body.append(offer);
    ps.buttons[0].pressed = true;
    step();
    ps.buttons[0].pressed = false;
    offer.remove();
    step();
    car.onFoot = true;
    ps.axes[1] = -0.8;
    step();
    const walking = car.footFwd;
    slots = [];
    connect('gamepaddisconnected');
    step();
    const stopped = car.footFwd;
    slots = [xbox];
    xbox.buttons[7].pressed = true;
    for (let i = 0; i < 15; i++) step();
    return { empty, gas, active, writes, family, events, walking, stopped };
  });
  assert.ok(result.empty >= 9 && result.empty <= 11);
  assert.equal(result.active, 121);
  assert.equal(result.writes, 0);
  assert.equal(result.gas, true);
  assert.equal(result.family, 'xbox');
  assert.equal(result.walking, 0.8);
  assert.equal(result.stopped, 0);
  for (const action of ['keyup KeyW', 'keydown KeyD', 'keyup KeyD', 'keydown KeyY', 'keydown KeyP', 'keydown ShiftLeft'])
    assert.ok(result.events.includes(action), action);
  console.log('Empty polls', result.empty, 'active polls', result.active, 'redundant icon writes', result.writes);
} finally { await browser.close(); }
