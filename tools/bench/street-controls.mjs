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
  await page.goto('http://127.0.0.1:' + port + '/?play&debug&help=0&cloud=off&p2p=off&weather=clear&time=13&veh=calessino&parts=fly:ali');
  await page.waitForFunction(() => window.game?.sfida && document.querySelector('.pd-act:not([hidden])'), {timeout:90000});
  await wait(500);
  // onFoot changes at the start of boarding. A second RB is ignored until
  // the animated driver has actually finished entering or leaving.
  const settled = () => until(() => !['exit','enter'].includes(game.driver3d?.()?.action));
  const spawn = await read(() => [game.car.x, game.car.z, game.car.th]);
  assert.ok(await read(() => game.car.wings), 'wings fitted');
  await read(() => {
    window.pressed = 4; // first input wakes the pad and must start climbing
    navigator.getGamepads = () => [{connected:true, id:'DualSense', index:0, mapping:'standard', axes:[0,0,0,0],
      buttons:Array.from({length:17}, (_,n) => ({pressed:n===pressed || (n===7 && !!window.gas), value:+(n===pressed || (n===7 && !!window.gas))}))}];
  });
  const pad = async i => {
    await read(n => { window.pressed = n; }, i);
    await wait(320);
    await read(() => { window.pressed = -1; });
    await wait(300);
  };
  await until(() => game.car.flying && game.car.agl > 2 && document.querySelector('#flight-hint .pdk[data-k=LB]'));
  await read(() => { window.gas = true; });
  await until(() => game.car.agl > 4 && game.keys.KeyW && game.keys.KeyF);
  await read(() => { window.gas = false; window.pressed = -1; });
  await until(() => !game.keys.KeyF && game.car.fvy < 0);
  await page.waitForFunction(() => !game.car.flying, {timeout: 45000});
  console.log('First L1 press, climb with R2, release, glide and landing passed');
  // Re-entry is only possible by a parked vehicle. Stop at a known exit.
  await read(pos => game.placeAt(...pos), spawn);
  await wait(500);
  await pad(3);
  const drivingView = await read(() => game.vehicle.camState.mode);
  assert.ok(drivingView >= 0);
  await settled();
  await pad(5);
  await until(() => game.car.onFoot && document.querySelector('#foot-hint .pdk[data-k=LT]'));
  await settled();
  await read(() => game.vehicle.turnFootView(0.6,0.2));
  await pad(5);
  await until(() => !game.car.onFoot && !game.car.flying);
  assert.equal(await read(() => game.vehicle.camState.mode), drivingView);
  await settled();
  await read(pos => game.placeAt(pos[0], pos[1], pos[2]+0.3), spawn);
  await settled();
  await pad(5);
  await until(() => game.car.onFoot);
  assert.ok(await read(() => Math.abs(Math.sin(game.car.footViewHeading-game.car.th-0.6)) < 0.001 && Math.abs(game.car.footViewPitch-0.2)<0.001));
  console.log('Driving mode, walking pitch and relative look direction restored');
  await pad(3);
  await read(() => {
    window.contacts = 0;
    game.pedestrians.strikeNearest = () => { contacts++; return null; };
  });
  await pad(2);
  await pad(10);
  assert.equal(await read(() => contacts), 0);
  assert.ok(await read(() => game.car.onFoot));
  for (const [i,k] of ['KeyF','KeyH',6].entries()) {
    if (typeof k === 'number') await pad(k); else await key(k);
    await page.waitForFunction(n => window.contacts >= n, {timeout:4000}, i+1);
    await wait(750);
    assert.equal(await read(() => contacts), i+1);
  }
  console.log('R1 exit and re-entry, no stray Square slap or L3 recall, one contact per F, H and L2');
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
  assert.equal(await read(() => contacts), 3);
  await pad(1);
  await until(() => !game.car.onFoot);
  // Exercise both controls at the very same parked-car prompt.
  await settled();
  await pad(5);
  await until(() => game.car.onFoot);
  const model = await read(async () => {
    const {car} = game, {x,z} = car;
    for (let r=3; r<=90; r+=3) for (let i=0; i<16; i++) {
      car.x=x+r*Math.sin(i*Math.PI/8); car.z=z+r*Math.cos(i*Math.PI/8);
      await new Promise(resolve => setTimeout(resolve, 185));
      if (game.pedestrianState.target === 'parked') return game.pedestrianState.targetInfo.model;
    }
  });
  assert.ok(model, 'parked vehicle prompt');
  await read(() => {
    window.commands = [];
    addEventListener('keydown', e => commands.push(e.code), true);
    game.vehicle.turnFootView(0.9, 0.15);
  });
  await pad(3);
  assert.ok(await read(() => game.car.onFoot && game.pedestrianState.target === 'parked' && Math.abs(game.car.footViewPitch)<0.01));
  assert.deepEqual(await read(() => commands), ['KeyC']);
  await pad(4);
  await until(() => !game.car.onFoot && game.vehicle.borrowed());
  assert.deepEqual(await read(() => commands), ['KeyC']);
  const view = await read(() => game.vehicle.camState.mode);
  assert.equal(view, drivingView);
  await pad(3);
  assert.notEqual(await read(() => game.vehicle.camState.mode), view);
  assert.deepEqual(await read(() => commands), ['KeyC','KeyC']);
  console.log('Triangle recentred on foot and changed driving view. L1 alone took the parked', model);
  const chosen = await read(() => game.vehicle.camState.mode);
  await page.reload();
  await page.waitForFunction(() => window.game?.sfida && document.querySelector('.pd-act:not([hidden])'), {timeout:90000});
  assert.equal(await read(() => game.vehicle.camState.mode), chosen);
  console.log('Direct play restored the saved driving view after reload');
  assert.deepEqual(errors, []);
  console.log('Jump, controls, family, scrolling, pause isolation and ride recall passed');
} finally { await browser.close(); server.close(); }
