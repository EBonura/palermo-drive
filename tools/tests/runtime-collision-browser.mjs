import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const DIST = path.resolve('dist');
const { server, port } = await startServer(DIST);
const origin = `http://127.0.0.1:${port}`;
let browser;

const DISTRICTS = [
  ['Quattro Canti', 38.115684, 13.361460],
  ['Ballaro', 38.111251, 13.358334],
  ['Porto / La Cala', 38.120300, 13.367600],
  ['Via Dante / Politeama', 38.124785, 13.355994],
  ['Via della Liberta', 38.138782, 13.346505],
  ['Mondello', 38.206214, 13.324552],
  ['Sferracavallo', 38.198467, 13.277152],
];

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

  // Launch directly with ?play&debug&colldebug enabled so camera tracks player across all teleports & tests
  await page.goto(`${origin}/?play&debug&colldebug&fixres&p2p=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.world && !document.getElementById('loading'), { timeout: 120000, polling: 200 });
  await new Promise((r) => setTimeout(r, 600));

  const recorderActive = await page.evaluate(() => Boolean(window.__wcfRecorder));
  assert.equal(recorderActive, true, '?colldebug must activate __wcfRecorder cleanly');

  // A bfcache pause cancels tile requests. Restoring the page must restart
  // streaming, including a teleport requested while the page was suspended.
  const resumeTarget = await page.evaluate(async () => {
    const [x, z] = game.proj(38.198467, 13.277152);
    const start = { x: game.car.x, z: game.car.z };
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    game.world.teleport(x, z, () => game.placeAt(x, z));
    await new Promise(resolve => setTimeout(resolve, 300));
    const stayedSuspended = Math.hypot(game.car.x - start.x, game.car.z - start.z) < 1;
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    return { x, z, stayedSuspended };
  });
  assert.equal(resumeTarget.stayedSuspended, true, 'teleport must wait while the page is suspended');
  await page.waitForFunction(({ x, z }) => Math.hypot(game.car.x - x, game.car.z - z) < 300
    && game.world.detailAt(game.car.x, game.car.z) === 2, { timeout: 60000, polling: 100 }, resumeTarget);

  // A beforeunload prompt can be cancelled: it must not disable later streaming.
  await page.evaluate(() => dispatchEvent(new Event('beforeunload', { cancelable: true })));

  const districtReports = [];
  for (const [name, lat, lon] of DISTRICTS) {
    const [tx, tz] = await page.evaluate(([la, lo]) => {
      const [x, z] = window.game.proj(la, lo);
      window.game.placeAt(x, z, 0);
      window.game.camera.position.set(x, window.game.groundY(x, z) + 8, z + 10);
      window.game.world.teleport(x, z, () => {
        window.game.placeAt(x, z);
        const cx = window.game.car.x, cz = window.game.car.z;
        window.game.camera.position.set(cx, window.game.groundY(cx, cz) + 8, cz + 10);
      });
      return [x, z];
    }, [lat, lon]);
    // Wait until destination tile reaches full detail + registered physics (t.phys === true -> detailAt === 2)
    await page.waitForFunction(([px, pz]) => {
      const c = window.game.car;
      return Math.hypot(c.x - px, c.z - pz) < 300 && window.game.world?.detailAt?.(c.x, c.z) === 2;
    }, { timeout: 45000, polling: 100 }, [tx, tz]);
    await new Promise((r) => setTimeout(r, 350));

    const snap = await page.evaluate((label) => {
      const c = window.game.car;
      const w = window.game.world;
      const rec = window.__wcfRecorder.record(label);
      return {
        name: label,
        x: +c.x.toFixed(2),
        z: +c.z.toFixed(2),
        detail: w.detailAt(c.x, c.z),
        insideBuilding: rec.insideSolidBuilding,
        nearbyWalls: rec.nearbyWalls.length,
        wallsInGrid: w.stats().walls,
      };
    }, name);

    assert.equal(snap.detail, 2, `${name}: expected detailAt === 2 after teleport`);
    assert.equal(snap.insideBuilding, false, `${name}: vehicle spawned inside solid building!`);
    districtReports.push(snap);
  }
  console.log('[runtime-districts]', JSON.stringify(districtReports));

  // Verify driving + braking + exiting vehicle onto foot + sprinting + re-entering at Quattro Canti
  await page.evaluate(() => {
    const [x, z] = window.game.proj(38.115684, 13.361460);
    window.game.placeAt(x, z, 0);
    window.game.camera.position.set(x, window.game.groundY(x, z) + 8, z + 10);
    window.game.world.teleport(x, z, () => {
      window.game.placeAt(x, z);
      const cx = window.game.car.x, cz = window.game.car.z;
      window.game.camera.position.set(cx, window.game.groundY(cx, cz) + 8, cz + 10);
    });
  });
  await page.waitForFunction(() => Math.hypot(window.game.car.x, window.game.car.z) < 300 && window.game.world.detailAt(window.game.car.x, window.game.car.z) === 2, { timeout: 45000 });
  await page.keyboard.down('KeyW');
  await new Promise((r) => setTimeout(r, 900));
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await new Promise((r) => setTimeout(r, 700));
  await page.keyboard.up('KeyS');
  await new Promise((r) => setTimeout(r, 400));

  // Exit vehicle (E), walk forward + sprint (Shift+W), re-enter (Q)
  await page.keyboard.press('KeyE');
  await new Promise((r) => setTimeout(r, 350));
  const afterExit = await page.evaluate(() => {
    const c = window.game.car;
    const rec = window.__wcfRecorder.record('after-exit');
    return {
      onFoot: Boolean(c.onFoot),
      insideBuilding: rec.insideSolidBuilding,
      finite: Number.isFinite(c.x) && Number.isFinite(c.z),
    };
  });
  assert.equal(afterExit.finite, true, 'Exit position must be finite');
  assert.equal(afterExit.insideBuilding, false, 'Exit must never spawn inside a solid building');

  if (afterExit.onFoot) {
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await new Promise((r) => setTimeout(r, 700));
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    const afterWalk = await page.evaluate(() => {
      const rec = window.__wcfRecorder.record('after-sprint');
      return { insideBuilding: rec.insideSolidBuilding, x: rec.position[0], z: rec.position[2] };
    });
    assert.equal(afterWalk.insideBuilding, false, 'Sprinting on foot must not cross into solid building');
    await page.keyboard.press('KeyQ');
    await new Promise((r) => setTimeout(r, 250));
  }

  // Frame time sample over 1.2 seconds of idle + render at Quattro Canti (measuring rAF frame intervals)
  const frameStats = await page.evaluate(() => new Promise((resolve) => {
    const times = [];
    let last = performance.now();
    const start = last;
    function step(now) {
      times.push(now - last);
      last = now;
      if (now - start >= 1200) {
        const sorted = [...times].sort((a, b) => a - b);
        const mid = sorted[Math.floor(sorted.length * 0.5)] || 0;
        const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
        resolve({
          frames: sorted.length,
          medianMs: +mid.toFixed(2),
          p95Ms: +p95.toFixed(2),
          heapMB: +(performance.memory?.usedJSHeapSize / (1024 * 1024) || 0).toFixed(1),
        });
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }));
  console.log('[runtime-frame-perf]', JSON.stringify(frameStats));
  assert.ok(frameStats.frames >= 15, 'Expected smooth animation loop during frame perf sample');
  const stopped = await page.evaluate(async () => {
    let completed = false;
    let drops = 0;
    const worldRoot = game.scene.getObjectByName('world');
    const farGeometries = [];
    worldRoot.traverse(object => {
      if (object.name.startsWith('far_') && object.geometry) farGeometries.push(object.geometry);
    });
    let farDisposals = 0;
    for (const geometry of farGeometries) geometry.addEventListener('dispose', () => farDisposals++);
    const unsubscribe = game.world.onTile(kind => { if (kind === 'drop') drops++; });
    game.world.stopStreaming();
    game.world.stopStreaming();
    game.world.releaseTiles();
    game.world.releaseTiles();
    game.world.teleport(-3000, -10000, () => { completed = true; });
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await new Promise(resolve => setTimeout(resolve, 300));
    let farMeshes = 0;
    game.scene.traverse(object => { if (/^(farcity_|hills_)/.test(object.name)) farMeshes++; });
    const stats = game.world.stats();
    unsubscribe();
    return { completed, queued: stats.queued, pending: stats.pending, tiles: stats.tiles, drops, farMeshes,
      farCount: farGeometries.length, farDisposals, rootAttached: !!worldRoot.parent };
  });
  assert.equal(stopped.completed, false, 'Stopped streaming cannot restart through teleport or bfcache');
  assert.equal(stopped.queued, 0); assert.equal(stopped.pending, 0);
  assert.equal(stopped.tiles, 0, 'All resident tiles are released');
  assert.equal(stopped.farMeshes, 0, 'Far meshes are released');
  assert.ok(stopped.farCount > 0, 'The test exercises resident far terrain');
  assert.equal(stopped.farDisposals, stopped.farCount, 'Far terrain geometries are disposed exactly once');
  assert.equal(stopped.rootAttached, false, 'The world root is detached');
  assert.ok(stopped.drops > 0, 'Tile consumers receive drop notifications before release');
  assert.equal(errors.length, 0, `Errors encountered in browser collision test: ${errors.join(' | ')}`);
  console.log('runtime-collision-browser: all 7 district, streaming, foot/vehicle, and recorder checks passed');
} finally {
  if (browser) await browser.close();
  server.close();
}
