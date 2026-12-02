// Runtime smoke probe against actual streamed city colliders in local Chrome.
// Run with node tools/tests/runtime-foot.mjs. Does not use a user's browser profile.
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
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres&gfx=low&warm=off&footdebug`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.props?.debugFootNear && window.game?.traffic && window.game.world?.manifest, { timeout: 120000 });
  await page.waitForFunction(() => {
    const g = window.game; let prop = false, parked = false;
    g.props.debugFootNear(g.car.x, g.car.z, 180, kind => { if (kind === 'box') parked = true; if (kind === 'circle') prop = true; });
    return prop && parked && g.traffic.vehicles.some(v => !v.dead && !v.fly);
  }, { timeout: 120000, polling: 1000 });
  const samples = await page.evaluate(async () => {
    const g = window.game, { footBox, collideFootTraffic } = await import('/src/vehicles/vehicle-contact.js');
    let prop = null, parked = null, wall = null;
    g.props.debugFootNear(g.car.x, g.car.z, 180, (kind, x, z, h, length, width, ref) => {
      if (kind === 'box' && !parked) parked = { x, z, h, length, width, model: ref.model, y: ref.y0 };
      if (kind === 'circle' && !prop) prop = { x, z, radius: length, model: ref.model, y: ref.y0 };
    });
    g.walls2d.query(g.car.x - 100, g.car.z - 100, g.car.x + 100, g.car.z + 100, s => { if (!wall && Math.hypot(s[2] - s[0], s[3] - s[1]) > 2) wall = [s[0], s[1], s[2], s[3]]; });
    const results = { prop, parked, wall, npc: g.traffic.vehicles.length };
    if (prop) {
      const p = { x: prop.x + prop.radius + 0.1, z: prop.z, footY: prop.y }, before = p.x;
      results.propHit = g.props.collideFoot(p, 0.3, false); results.propPush = p.x - before;
      const q = { x: prop.x + prop.radius + 0.1, z: prop.z, footY: prop.y + 20 };
      results.otherFloorHit = g.props.collideFoot(q, 0.3, true);
    }
    if (parked) {
      const c = Math.cos(parked.h), s = Math.sin(parked.h), d = parked.width / 2 + 0.1;
      const p = { x: parked.x + c * d, z: parked.z - s * d, footY: parked.y };
      results.parkedHit = g.props.collideFoot(p, 0.3, true);
    }
    const v = g.traffic.vehicles.find(v => !v.dead && !v.fly && v.ty);
    if (v) {
      const c = Math.cos(v.h), s = Math.sin(v.h), d = v.ty.W / 2 + 0.1, p = { x: v.x + c * d, z: v.z - s * d };
      results.trafficHit = collideFootTraffic(p, [v], 0.3, true);
      results.trafficType = v.ty.model;
      p.footY = g.traffic.vehicleY(v) + 20;
      results.trafficOtherFloorHit = collideFootTraffic(p, [v], 0.3, true, g.traffic.vehicleY);
      p.footY = g.traffic.vehicleY(v);
      results.trafficSameFloorHit = collideFootTraffic(p, [v], 0.3, true, g.traffic.vehicleY);
    }
    results.boxCheck = footBox({ x: 1.1, z: 0 }, 0, 0, 0, 4, 2, 0.3, true);
    return results;
  });
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.game?.pedestrianState?.onFoot, { timeout: 10000 });
  const controlUpdates = await page.evaluate(async () => {
    const jump = document.querySelector('.pd-act.pd-jump');
    const punch = [...document.querySelectorAll('.pd-act')].find(element => element.textContent.startsWith('F ·'));
    const observer = new MutationObserver(() => {});
    for (const element of [jump, punch]) observer.observe(element, { attributes: true, attributeFilter: ['hidden'] });
    await new Promise(resolve => setTimeout(resolve, 250));
    const writes = observer.takeRecords().length;
    observer.disconnect();
    return { writes, visible: !jump.hidden && !punch.hidden };
  });
  assert.deepEqual(controlUpdates, { writes: 0, visible: true }, 'on-foot controls do not rewrite unchanged visibility each frame');
  samples.movingTraffic = await page.evaluate(async () => {
    const g = window.game, { footBox, FOOT_RADIUS } = await import('/src/vehicles/vehicle-contact.js');
    const eligible = g.traffic.vehicles.filter(v => !v.dead && !v.fly && !v.plan &&
      v.route[0]?.len - v.t > v.ty.L + 7 && Math.abs(v.yaw || 0) < 0.3);
    for (const v of eligible.slice(0, 5)) {
      const gap = v.ty.L / 2 + 2.2, sx = Math.sin(v.h), sz = Math.cos(v.h);
      const x = v.x + sx * gap, z = v.z + sz * gap;
      const deck = g.traffic.vehicleY(v) - g.groundY(v.x, v.z);
      if (!g.world.isLand(x, z) || g.props.collideFoot({ x, z }, FOOT_RADIUS, true) ||
          !g.vehicle.sightClear(v.x, v.z, x, z, g.traffic.vehicleY(v))) continue;
      Object.assign(g.car, { x, z, deck, vx: 0, vz: 0 });
      v.v = 7; v.stopT = 0;
      let closest = gap, overlap = false;
      const start = performance.now();
      while (performance.now() - start < 900 && !v.dead) {
        await new Promise(requestAnimationFrame);
        closest = Math.min(closest, Math.hypot(v.x - g.car.x, v.z - g.car.z));
        if (footBox(g.car, v.x, v.z, v.h, v.ty.L, v.ty.W, FOOT_RADIUS * 0.85, true)) overlap = true;
      }
      if (overlap || gap - closest > 0.5) return { model: v.ty.model, approach: gap - closest, overlap };
    }
    return null;
  });
  async function moveAtWall(run) {
    await page.evaluate(wall => {
      const g = window.game, [x1, z1, x2, z2] = wall, ex = x2 - x1, ez = z2 - z1, len = Math.hypot(ex, ez), nx = -ez / len, nz = ex / len;
      const x = (x1 + x2) / 2 + nx * 1.1, z = (z1 + z2) / 2 + nz * 1.1;
      g.car.x = x; g.car.z = z; g.car.deck = 0; g.car.vx = g.car.vz = 0;
      g.camera.position.set(x + nx * 5, g.groundY(x, z) + 2, z + nz * 5);
      g.filmCam = () => {};
    }, samples.wall);
    if (run) await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('w');
    await new Promise(resolve => setTimeout(resolve, 2000));
    await page.keyboard.up('w');
    if (run) await page.keyboard.up('ShiftLeft');
    return page.evaluate(wall => {
      const [x1, z1, x2, z2] = wall, ex = x2 - x1, ez = z2 - z1, len = Math.hypot(ex, ez), nx = -ez / len, nz = ex / len;
      return (window.game.car.x - (x1 + x2) / 2) * nx + (window.game.car.z - (z1 + z2) / 2) * nz;
    }, samples.wall);
  }
  if (samples.wall) {
    samples.wallWalk = await moveAtWall(false);
    await page.evaluate(() => {
      const perf = game.perf, frame = perf.frame;
      const cap = window.__testFpsCap = { frame, start: performance.now(), ticks: 0 };
      let n = 0;
      perf.frame = now => {
        const skip = frame.call(perf, now) || n++ % 2 !== 0;
        if (!skip) cap.ticks++;
        return skip;
      };
    });
    try {
      samples.wallRun = await moveAtWall(true);
    } finally {
      samples.wallRunFps = await page.evaluate(() => {
        const { frame, start, ticks } = window.__testFpsCap;
        game.perf.frame = frame;
        return ticks * 1000 / (performance.now() - start);
      });
    }
  }
  async function walkAtShape(shape, isBox) {
    await page.evaluate(({ shape, isBox }) => {
      const g = window.game, h = isBox ? shape.h : 0, c = Math.cos(h), s = Math.sin(h);
      const edge = isBox ? shape.width * 0.5 : shape.radius, x = shape.x + c * (edge + 0.85), z = shape.z - s * (edge + 0.85);
      g.car.x = x; g.car.z = z; g.car.deck = 0; g.car.vx = g.car.vz = 0;
      g.camera.position.set(x + c * 5, g.groundY(x, z) + 2, z - s * 5);
      if (!isBox) {
        const probe = window.propWalkProbe = { running: true, min: Infinity };
        const sample = () => {
          probe.min = Math.min(probe.min, Math.hypot(g.car.x - shape.x, g.car.z - shape.z) - edge);
          if (probe.running) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      }
    }, { shape, isBox });
    await page.keyboard.down('w');
    await new Promise(resolve => setTimeout(resolve, 2000));
    await page.keyboard.up('w');
    return page.evaluate(({ shape, isBox }) => {
      if (!isBox) {
        window.propWalkProbe.running = false;
        return window.propWalkProbe.min;
      }
      const h = isBox ? shape.h : 0, c = Math.cos(h), s = Math.sin(h), p = window.game.car;
      return (p.x - shape.x) * c - (p.z - shape.z) * s - (isBox ? shape.width * 0.5 : shape.radius);
    }, { shape, isBox });
  }
  if (samples.prop) samples.propWalk = await walkAtShape({ ...samples.prop, h: 0 }, false);
  if (samples.parked) {
    samples.parkedWalk = await walkAtShape(samples.parked, true);
    await page.waitForFunction(model => game.pedestrianState.target === 'parked' && game.pedestrianState.targetInfo?.model === model, { timeout: 5000 }, samples.parked.model);
    const target = await page.evaluate(() => game.pedestrianState.targetInfo);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => !game.pedestrianState.onFoot, { timeout: 5000 });
    samples.parkedStolen = await page.evaluate(() => game.vehicle.streetInfo());
    assert.equal(samples.parkedStolen.model, target.model);
    assert.equal(samples.parkedStolen.color, target.color);
  }
  console.log(JSON.stringify({ samples, errors }, null, 2));
  assert.equal(errors.length, 0, 'page JavaScript errors');
  assert.ok(samples.prop && samples.propHit && samples.propPush > 0, 'streamed solid prop collision');
  assert.equal(samples.otherFloorHit, false, 'solid prop on another level must not collide');
  assert.ok(samples.parked && samples.parkedHit, 'streamed parked vehicle collision');
  assert.ok(samples.wall, 'streamed walls present');
  assert.ok(samples.wallWalk >= 0.22, `walking cannot pass through wall (signed distance ${samples.wallWalk})`);
  assert.ok(samples.wallRun >= 0.22, `running cannot pass through wall (signed distance ${samples.wallRun})`);
  assert.ok(samples.wallRunFps > 0 && samples.wallRunFps < 45, 'wall run must execute at a reduced frame rate');
  assert.ok(samples.propWalk >= 0.22, `walking cannot pass through prop (distance ${samples.propWalk})`);
  assert.ok(samples.parkedWalk >= 0.22, `walking cannot pass through parked car (distance ${samples.parkedWalk})`);
  assert.ok(samples.trafficHit, 'live traffic collision');
  assert.equal(samples.trafficOtherFloorHit, false, 'traffic on a different level must not collide');
  assert.equal(samples.trafficSameFloorHit, true, 'traffic on the same level remains solid');
  assert.ok(samples.movingTraffic && !samples.movingTraffic.overlap, 'moving traffic must approach without going through the pedestrian');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
