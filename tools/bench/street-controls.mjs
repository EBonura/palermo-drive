// tools/release/withbrowser.sh node tools/bench/street-controls.mjs dist-stg
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../build/serve.mjs';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const {server, port} = await startServer(path.resolve(process.argv[2] || 'dist-stg'), '');
const browser = await require('puppeteer-core').launch({executablePath: process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const page = await browser.newPage(), errors = [];
  const read = (fn, arg) => page.evaluate(fn, arg);
  const key = k => page.keyboard.press(k);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const until = fn => page.waitForFunction(fn, {timeout: 10000});
  await page.setViewport({width:1280, height:720});
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + port + '/?play&debug&help=0&cloud=off&p2p=off&weather=clear&time=13');
  await page.waitForFunction(() => window.game?.sfida && document.querySelector('.pd-act:not([hidden])'), {timeout:90000});
  await wait(500);
  await key('KeyE');
  await until(() => game.car.onFoot && document.querySelector('#foot-hint'));
  // Count contact attempts even on an empty street.
  await read(() => {
    window.contacts = 0;
    game.pedestrians.strikeNearest = () => { contacts++; return null; };
    window.pressed = -1;
    navigator.getGamepads = () => [{connected:true, id:'DualSense', index:0, mapping:'standard', axes:[0,0,0,0],
      buttons:Array.from({length:17}, (_,n) => ({pressed:n===pressed, value:+(n===pressed)}))}];
  });
  const pad = async i => {
    await read(n => { window.pressed = n; }, i);
    await wait(320);
    await read(() => { window.pressed = -1; });
    await wait(300);
  };
  for (const [i,k] of ['KeyF','KeyH',2,6].entries()) {
    if (typeof k === 'number') await pad(k); else await key(k);
    await page.waitForFunction(n => window.contacts >= n, {timeout:4000}, i+1);
    await wait(750);
    assert.equal(await read(() => contacts), i+1);
  }
  console.log('Single contact per F, H, Square and L2 press');
  await key('Space');
  await until(() => game.pedestrianState.jumpHeight > 0);
  await wait(1000);
  await key('F1');
  await until(() => document.querySelector('.pd-tabp.on .pd-ctlpair'));
  await wait(800);
  const scroll = () => document.querySelector('.pd-ctlgrid').closest('.pd-grid').scrollTop;
  assert.match(await read(() => document.querySelector('.pd-ctlgrid').innerText), /PLAYSTATION/i);
  await key('ArrowDown'); await wait(300);
  const first = await read(scroll);
  assert.ok(first > 0, 'keyboard scroll');
  await pad(13);
  assert.ok(await read(scroll) > first, 'controller scroll');
  await key('Home'); await wait(400);
  assert.equal(await read(scroll), 0);
  await key('KeyF'); await key('KeyP');
  await until(() => document.querySelector('#pd-ui').dataset.st === 'play');
  await wait(850);
  assert.equal(await read(() => contacts), 4);
  await pad(1);
  await until(() => !game.car.onFoot);
  assert.deepEqual(errors, []);
  console.log('Jump, controls, family, scrolling, pause isolation and ride recall passed');
} finally { await browser.close(); server.close(); }
