// node tools/tests/krust.mjs <packaged build or staging URL> <screenshots>
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { startServer } = await import(resolve('tools/build/serve.mjs')),
  pp = createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const out = resolve(process.argv[3] || '/tmp/krust');
mkdirSync(out, { recursive: true });
const browser = await pp.launch({
  executablePath: process.env.PD_CHROME,
  args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'],
});
const file = process.argv[2],
  live = file.startsWith('https:'),
  server = live ? null : await startServer(resolve(file), '');
try {
  const p = await browser.newPage(),
    errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await p.setViewport({ width: 896, height: 414, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 });
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = (name) => p.screenshot({ path: resolve(out, name + '.jpg'), quality: 90 });
  p.on('console', (m) => {
    if (m.type() === 'error') {
      console.log(m.text().slice(0, 1200));
      if (/Shader Error|VALIDATE_STATUS|COMPILE_STATUS/.test(m.text())) errors.push(m.text());
    }
  });
  await p.evaluateOnNewDocument(() =>
    localStorage.setItem(
      'palermoDrive.garage.v1',
      JSON.stringify({ ver: 3, cash: 28, owned: {}, cfg: {}, type: 'calessino' }),
    ),
  );
  await p.goto(
    (live ? file : 'http://127.0.0.1:' + server.port) +
      '/?play&debug&help=0&cloud=off&p2p=off&weather=clear&time=23&at=-730,-945,-2.858',
    { waitUntil: 'domcontentloaded' },
  );
  await p.waitForFunction(() => window.game?.interiors && !document.querySelector('#loading:not(.gone)'), {
    timeout: 60000,
  });
  await pause(1300);
  await p.evaluate(() => game.setOnFoot(true));
  await pause(1300);
  const place = (d) =>
    p.evaluate(
      (d) =>
        Object.assign(game.car, {
          x: -732.7 + 0.28 * d,
          z: -954.7 + 0.96 * d,
          th: -2.858,
          footViewHeading: -2.858,
          vx: 0,
          vz: 0,
          vf: 0,
        }) && true,
      d,
    );
  await place(5);
  await pause(800);
  await shot('street');
  await place(2.45);
  await pause(750);
  const streetClear = () => p.evaluate(() => !game.interiors.active && !game.drunk.visible &&
    document.querySelector('#sp-vendor').hidden && !document.querySelector('.room-ui .enter'));
  assert.ok(await streetClear());
  // Inspect the open jambs from eye level on both sides, without HUD.
  const hide = await p.addStyleTag({content:'body > :not(#view){display:none!important}'});
  await place(4.1);
  for (const side of [-1,0,1]) {
    await p.evaluate(s => {
      const x=-732.7, z=-954.7, y=game.groundY(x,z);
      game.filmCam = camera => {
        camera.position.set(x+.28*2.25+.96*s,y+1.55,z+.96*2.25-.28*s);
        camera.lookAt(x,y+1.42,z);
      };
    },side);
    await pause(420);
    await shot(side === 1 ? 'right' : side === -1 ? 'left' : 'door');
  }
  await p.evaluate(()=>game.filmCam=null);
  await hide.evaluate(el=>el.remove());
  const enter = async (touch=false) => {
    await place(2.45);
    await pause(300);
    if (touch) await p.touchscreen.touchStart(...await gas());
    else await p.keyboard.down('w');
    try {
      await p.waitForFunction(() => game.interiors.active, {timeout:5000});
    } catch(e) {
      console.log(await p.evaluate(()=>[game.car.x,game.car.z,game.car.th,game.interiors.near,game.car.footViewHeading, game.car.touchForward, game.state]));
      await shot('blocked');
      throw e;
    } finally {
      if (touch) await p.touchscreen.touchEnd();
      else await p.keyboard.up('w');
    }
    await pause(440);
  };
  const gas = () => p.$eval('.tc .p-gas', el => {
    const r=el.getBoundingClientRect();
    return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];
  });
  // Walk up to the counter just before last orders. Closing time must
  // stop service without trapping a guest or admitting a second visitor.
  await enter();
  await p.keyboard.down('w');
  await p.waitForFunction(() => game.interiors.atBar, {timeout:5500});
  await pause(310);
  await p.keyboard.up('w');
  await p.evaluate(() => { game.dayNight.time.hour = 2.999; });
  await p.waitForSelector('.room-ui .order', {visible:true, timeout:3000});
  await p.keyboard.down('d');
  await pause(1190);
  await p.keyboard.up('d');
  await shot('looking-out');
  await p.evaluate(() => { game.dayNight.time.hour = 3; game.dayNight.jumpTo(3); });
  await p.waitForFunction(() => !game.drunk.visible && document.querySelector('.room-ui .service').hidden, {timeout:2500});
  await p.keyboard.press('Enter');
  assert.ok(await p.evaluate(() => game.interiors.active && !game.drunk.units));
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !game.interiors.active && game.dayNight.time.hour === 3);
  await place(3.4);
  await pause(450);
  await shot('closed');
  await place(.8);
  await p.keyboard.down('w');
  await pause(600);
  await p.keyboard.up('w');
  assert.ok(await p.evaluate(() => !game.interiors.near && !game.interiors.active));
  await place(2.45);
  await p.evaluate(() => game.dayNight.jumpTo(19));
  await p.waitForFunction(() => game.dayNight.time.hour === 19);
  await enter();
  const pose = () => p.evaluate(() => [game.car.x, game.car.z]);
  const before = await pose();
  await shot('inside');
  await p.keyboard.down('w');
  await p.waitForFunction(() => game.interiors.atBar, { timeout: 6000 });
  await pause(500);
  await p.keyboard.up('w');
  await p.waitForSelector('.room-ui .order', { visible: true, timeout: 4000 });
  await p.keyboard.down('d');
  await pause(590);
  await p.keyboard.up('d');
  await shot('bar');
  const cash = () => p.evaluate(() => JSON.parse(localStorage.getItem('palermoDrive.garage.v1')).cash);
  const balance = await cash();
  // Observe the debit before the first-pint achievement awards its bonus.
  await p.evaluate(() =>
    addEventListener(
      'pd-drink',
      () => {
        window.debited = JSON.parse(localStorage.getItem('palermoDrive.garage.v1')).cash;
      },
      { capture: true, once: true },
    ),
  );
  await p.tap('.room-ui .order');
  await pause(200);
  console.log(
    'At counter',
    await p.evaluate(() => [game.drunk.units, game.renderer.info.render, game.renderer.getContext().getError()]),
  );
  assert.ok(await p.evaluate(() => game.drunk.units > 0.9));
  assert.equal(await p.evaluate(() => window.debited), balance - 2);
  assert.deepEqual(await pose(), before);
  await shot('glass');
  assert.equal(await p.$eval('.room-ui .meter', el=>el.querySelectorAll('.full').length),1);
  if (process.env.PD_FULL_GLASS) {
    const start = Date.now();
    await p.waitForFunction(()=>game.drunk.level===0, {timeout:6500});
    console.log('Camera steady after', (Date.now()-start)/1000);
    assert.ok(await p.evaluate(()=>game.drunk.units>.7 && document.querySelector('.meter i.full')));
    await p.waitForFunction(()=>!game.drunk.units, {timeout:35000});
    const duration=(Date.now()-start)/1000;
    console.log('Glass duration after initial sip',duration);
    assert.ok(duration>27 && duration<32);
  } else await p.evaluate(()=>game.drunk.setUnits(.015));
  await p.waitForFunction(()=>!game.drunk.units && !game.drunk.level && !document.querySelector('.meter i.full'), {timeout:2500});
  await p.keyboard.press('Escape');
  await pause(350);
  assert.ok(await p.evaluate(() => !game.interiors.active && game.car.onFoot));
  assert.ok(await streetClear());
  await enter(true);
  const point=await gas();
  await p.touchscreen.touchStart(...point);
  await p.waitForFunction(() => game.interiors.atBar, { timeout: 5500 });
  await p.touchscreen.touchEnd();
  await pause(620);
  await p.keyboard.down('a');
  await pause(590);
  await p.keyboard.up('a');
  await shot('shelves');
  await p.tap('.room-ui .exit');
  await pause(400);
  assert.ok(await p.evaluate(() => !game.interiors.active && game.car.onFoot));
  await p.evaluate(() => {
    window.gp = {
      connected: true,
      index: 0,
      id: 'Xbox 360 Controller',
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [gp, null, null, null] });
  });
  const press = async (i) => {
    await p.evaluate((i) => (gp.buttons[i] = { pressed: true, value: 1 }), i);
    await pause(240);
    await p.evaluate((i) => (gp.buttons[i] = { pressed: false, value: 0 }), i);
    await pause(240);
  };
  await place(2.45);
  await pause(400);
  await p.evaluate(() => (gp.axes[1] = -1));
  await p.waitForFunction(()=>game.interiors.active, {timeout:5000});
  await p.evaluate(() => (gp.axes[1] = 0));
  await pause(400);
  assert.ok(await p.evaluate(() => game.interiors.active));
  await p.evaluate(() => (gp.axes[1] = -1));
  await p.waitForFunction(() => game.interiors.atBar, { timeout: 6000 });
  await p.evaluate(() => (gp.axes[1] = 0));
  await pause(600);
  const second = await cash();
  await press(0);
  assert.equal(await cash(), second - 2);
  await p.evaluate(() => (gp.axes[1] = -1));
  await p.waitForFunction(()=>game.interiors.atBathroom,{timeout:6000});
  await p.evaluate(() => (gp.axes[1] = 0));
  const atWC = await cash();
  await p.evaluate(()=>game.spisa.knockout());
  await p.waitForFunction(()=>document.querySelector('.room-ui .order').textContent.includes('Va caca u scuru'));
  await pause(150);
  await shot('rear');
  assert.ok(await p.evaluate(()=>game.spisa.life().current<game.spisa.life().max));
  await press(0);
  await p.waitForFunction(()=>game.spisa.life().current===game.spisa.life().max && document.querySelector('.room-ui .order').disabled);
  assert.equal(await cash(),atWC);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('palermoDrive.garage.v1')).spisa.injury),0);
  await shot('healed');
  for (const action of [()=>p.tap('.room-ui .order'), ()=>p.keyboard.press('Enter')]) {
    await p.evaluate(()=>gp.axes[1]=1);
    await p.waitForFunction(()=>!game.interiors.atBathroom,{timeout:3000});
    await p.evaluate(()=>{game.spisa.knockout();gp.axes[1]=-1});
    await p.waitForFunction(()=>game.interiors.atBathroom && !document.querySelector('.room-ui .order').disabled,{timeout:3000});
    await p.evaluate(()=>gp.axes[1]=0);
    await action();
    await p.waitForFunction(()=>game.spisa.life().current===game.spisa.life().max,{timeout:2000});
    assert.equal(await cash(), atWC);
  }
  assert.ok(await p.evaluate(() => !game.interiors.atBar));
  await press(1);
  assert.ok(await p.evaluate(() => !game.interiors.active));
  assert.ok(await streetClear());
  await enter();
  await p.tap('.tc .tp-punch');
  await p.waitForSelector('.room-ui .shout',{visible:true,timeout:2500});
  assert.equal(await p.$eval('.room-ui .shout', el=>el.textContent), "Vicé t'icco' fuara");
  assert.equal(await p.$eval('.room-ui .service',el=>el.offsetWidth),0);
  await p.keyboard.press('Escape');
  await p.keyboard.press('f');
  await pause(200);
  assert.ok(await p.evaluate(()=>['#pd-call','#pd-phone','.tc'].every(s=>!document.querySelector(s)?.offsetWidth)));
  await shot('rush');
  await p.waitForFunction(()=>game.interiors.retaliationHits>=1,{timeout:6000});
  await shot('vice');
  await p.waitForFunction(()=>{
    const fade = document.querySelector('.room-fade.blackout.cover');
    return game.interiors.retaliationHits===4 && fade && getComputedStyle(fade).opacity==='1';
  },{timeout:6000});
  await p.waitForFunction(()=>!game.interiors.active,{timeout:3000});
  await pause(650);
  assert.ok(await p.evaluate(()=>game.car.onFoot && !document.querySelector('.room-fade.cover') &&
    !document.documentElement.classList.contains('retaliation')));
  await shot('awake');
  await pause(600);
  assert.ok(await streetClear());
  await enter();
  await p.keyboard.down('s');
  await p.waitForFunction(()=>!game.interiors.active,{timeout:3000});
  await p.keyboard.up('s');
  await pause(500);
  assert.ok(await streetClear());
  await enter();
  await p.keyboard.down('w');
  await p.waitForSelector('.room-ui .order', { visible:true, timeout:6000 });
  await p.keyboard.up('w');
  await p.evaluate(()=>game.drunk.setUnits(5));
  await p.waitForFunction(()=>!game.drunk.cool);
  await p.tap('.room-ui .order');
  await p.waitForFunction(()=>!game.interiors.active && !document.documentElement.classList.contains('in-room'), {timeout:3000});
  assert.ok(await p.evaluate(()=>!document.querySelector('.room-fade.cover')));
  await place(7);
  await pause(400);
  assert.ok(await p.evaluate(() => !game.interiors.near && document.querySelector('.room-ui').hidden));
  assert.deepEqual(errors, []);
  console.log('Krust entry, walking, drink, WC (pad, touch and keyboard), return and re-entry passed');
} finally {
  await browser.close();
  server?.server.close();
}
