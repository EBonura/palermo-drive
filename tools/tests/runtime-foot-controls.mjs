// On-foot controls in the real game: camera yaw keys, sprint boost, buffered jump, sliding along a step that is too high,
// and the direction frame of the walker sprite as the camera goes round it. Run with node tools/tests/runtime-foot-controls.mjs.
import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const root = path.resolve('.'), cdn = path.resolve('tools/build/node_modules/three');
const { server, port } = await startServer(root, cdn);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--no-first-run', '--disable-background-timer-throttling'], defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setRequestInterception(true);
  page.on('request', r => {
    const m = r.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (m) r.continue({ url: `http://127.0.0.1:${port}/__cdn${m[1]}` }); else r.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres&gfx=low&warm=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.world?.manifest && window.game.traffic, { timeout: 120000 });
  await page.waitForFunction(() => window.game.world.detailAt?.(window.game.car.x, window.game.car.z) === 2, { timeout: 120000, polling: 500 });
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.game?.pedestrianState?.onFoot && window.game.scene.getObjectByName('player-on-foot')?.visible, { timeout: 20000 });

  // An open, flat, fully streamed spot with no walls or props round it, so each check starts from the same conditions.
  const spot = await page.evaluate(() => {
    const g = window.game, car = g.car;
    for (let r = 3; r <= 160; r += 3) for (let a = 0; a < 24; a++) {
      const x = car.x + Math.cos(a * 0.2618) * r, z = car.z + Math.sin(a * 0.2618) * r, y = g.groundY(x, z);
      if (!g.world.isLand(x, z) || g.world.detailAt(x, z) !== 2 || Math.abs(g.groundY(x + 3, z + 3) - g.groundY(x - 3, z - 3)) > 0.25) continue;
      let walls = 0; g.walls2d.query(x - 3.2, z - 3.2, x + 3.2, z + 3.2, () => { walls++; });
      let ok = !walls;
      for (let i = -3; ok && i <= 3; i++) for (let j = -3; ok && j <= 3; j++) {
        if (g.props.collideFoot({ x: x + i, z: z + j, footY: y }, 0.4, true) || g.world.insideSolidBuilding?.(x + i, z + j, y)) ok = false;
      }
      if (ok) return { x, z };
    }
    return null;
  });
  assert.ok(spot, 'an open spot near the start');
  const reset = () => page.evaluate(({ x, z }) => { const c = window.game.car; c.x = x; c.z = z; c.deck = 0; c.vx = c.vz = 0; }, spot);

  // 1. Z and X turn the view by the same amount in opposite directions (both go through the input engine's onFoot context).
  await reset();
  const yaw = async code => {
    const before = await page.evaluate(() => window.game.car.footViewHeading);
    await page.keyboard.down(code); await new Promise(r => setTimeout(r, 400)); await page.keyboard.up(code);
    const after = await page.evaluate(() => window.game.car.footViewHeading);
    return Math.atan2(Math.sin(after - before), Math.cos(after - before));
  };
  const left = await yaw('KeyZ'), right = await yaw('KeyX');
  assert.ok(left < -0.3 && right > 0.3, `both look keys turn the view (Z ${left.toFixed(2)}, X ${right.toFixed(2)})`);

  // 2. Shift runs, Shift + Ctrl sprints faster.
  const speedWith = async codes => {
    await reset();
    for (const c of codes) await page.keyboard.down(c);
    await new Promise(r => setTimeout(r, 900));
    const v = await page.evaluate(() => Math.hypot(window.game.car.vx, window.game.car.vz));
    for (const c of codes.slice().reverse()) await page.keyboard.up(c);
    await new Promise(r => setTimeout(r, 400));
    return v;
  };
  const run = await speedWith(['ShiftLeft', 'KeyW']), sprint = await speedWith(['ShiftLeft', 'ControlLeft', 'KeyW']);
  assert.ok(sprint > run + 1, `sprint boost is faster than running (${run.toFixed(2)} -> ${sprint.toFixed(2)} m/s)`);

  // 3. A jump pressed just before landing happens on touchdown.
  await reset();
  const buffered = await page.evaluate(() => new Promise(resolve => {
    const sprite = window.game.scene.getObjectByName('player-on-foot'), y0 = sprite.position.y, t0 = performance.now(), series = [];
    const press = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })); };
    let asked = false, prev = 0;
    press();
    const tick = () => {
      const h = sprite.position.y - y0; series.push(h);
      if (!asked && h < prev && h < 0.1 && h > 0.005) { asked = true; press(); }
      prev = h;
      if (performance.now() - t0 < 1900) requestAnimationFrame(tick);
      else {
        let peaks = 0;
        for (let i = 1; i < series.length - 1; i++) if (series[i] > 0.4 && series[i] >= series[i - 1] && series[i] > series[i + 1]) peaks++;
        resolve({ asked, peaks, top: Math.max(...series) });
      }
    };
    requestAnimationFrame(tick);
  }));
  assert.ok(buffered.asked && buffered.peaks === 2, `buffered jump (${JSON.stringify(buffered)})`);

  // 4. Walking diagonally into a step too high to climb slides along it.
  await reset();
  const slide = await page.evaluate(() => new Promise(resolve => {
    const g = window.game, car = g.car, hooks = g.hooks, orig = hooks.level, X0 = car.x + 0.9, x0 = car.x, z0 = car.z, t0 = performance.now();
    hooks.level = (x, z, ref) => (x > X0 ? ref + 3 : (orig ? orig(x, z, ref) : NaN));
    let contactZ = null;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
    const tick = () => {
      car.footViewHeading = Math.PI / 4;
      if (contactZ === null && car.x > X0 - 0.4) contactZ = car.z;
      if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
      else {
        dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
        hooks.level = orig;
        resolve({ crossed: car.x > X0 + 0.01, along: contactZ === null ? null : car.z - contactZ, x: car.x - x0, z: car.z - z0 });
      }
    };
    requestAnimationFrame(tick);
  }));
  assert.ok(!slide.crossed && slide.along > 1.5, `the walk slides along the step (${JSON.stringify(slide)})`);

  // 5. The sprite shows its front, side and back as the camera goes round a standing walker.
  await reset();
  const frames = await page.evaluate(async () => {
    const g = window.game, car = g.car, sprite = g.scene.getObjectByName('player-on-foot'), uv = sprite.geometry.attributes.uv;
    const seen = [];
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      g.filmCam = () => { g.camera.position.set(car.x + Math.sin(car.th + angle) * 5, g.groundY(car.x, car.z) + 2, car.z + Math.cos(car.th + angle) * 5); g.camera.lookAt(car.x, g.groundY(car.x, car.z) + 1, car.z); };
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      seen.push({ cell: Math.round(Math.min(uv.getX(0), uv.getX(1)) * 15), flipped: uv.getX(0) > uv.getX(1) });
    }
    g.filmCam = null;
    return seen;
  });
  const [front, sideA, back, sideB] = frames;
  assert.equal(front.cell, 0, 'front frame when the camera faces the walker');
  assert.equal(back.cell, 2, 'back frame when the camera is behind');
  assert.ok(sideA.cell === 1 && sideB.cell === 1 && sideA.flipped !== sideB.flipped, `mirrored side frames (${JSON.stringify(frames)})`);

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ yaw: { left, right }, run, sprint, buffered, slide, frames }));
  console.log('runtime-foot-controls: look keys, sprint boost, buffered jump, wall slide and sprite directions passed');
} finally {
  await browser?.close();
  server.close();
}
