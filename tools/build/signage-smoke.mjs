// Browser smoke for the procedural signage preview and tile resource lifecycle.
// Run with: node tools/build/signage-smoke.mjs [--city|--kerbs] [--production]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const THREE = path.join(HERE, 'node_modules', 'three');
const kerbs = process.argv.includes('--kerbs');
const city = kerbs || process.argv.includes('--city');
const worldTiles = path.join(ROOT, 'world', 'tiles');
const cityTile = city ? fs.readdirSync(worldTiles).filter(name => name.endsWith('.json')).map(name => {
  const { signage } = JSON.parse(fs.readFileSync(path.join(worldTiles, name), 'utf8'));
  const [i, j] = name.slice(0, -5).split('_').map(Number);
  for (const sign of signage?.signs || []) {
    assert.equal(Math.floor(sign.x / 500), i, `Wrong tile column for ${sign.oid} in ${name}`);
    assert.equal(Math.floor(sign.z / 500), j, `Wrong tile row for ${sign.oid} in ${name}`);
    assert.ok(['mapped', 'inferred'].includes(sign.prov), `Missing placement provenance for ${sign.oid}`);
  }
  const bays = (signage?.bays || []).filter(bay => bay.sourceKind === 'amat-curb' && bay.street === 'Via della Libertà');
  return { name, signs: signage?.signs?.length || 0, bays: bays.length, focus: bays[Math.floor(bays.length / 2)]?.p };
}).sort((a, b) => kerbs ? b.bays - a.bays : b.signs - a.signs)[0] : null;
if (city) assert.ok(kerbs ? cityTile?.bays > 0 : cityTile?.signs > 0, 'No published tile contains the requested signage');
const serving = process.argv.includes('--production') ? path.join(ROOT, 'dist') : ROOT;
const { server, port } = await startServer(serving, THREE);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: GPU_ARGS });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const at = process.argv.find(arg => arg.startsWith('--at='))?.slice(5);
const baseline = process.argv.includes('--baseline');
const errors = [];
page.on('pageerror', error => errors.push(`page: ${error.message}`));
page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
page.on('request', request => {
  const tile = new URL(request.url()).pathname.match(/^\/world\/(manifest\.json|tiles\/-?\d+_-?\d+\.json)$/);
  if (baseline && tile) {
    request.respond({ contentType: 'application/json', body: fs.readFileSync(path.join(ROOT, 'data/city/world-before-signage', tile[1])) });
    return;
  }
  const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
  if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` });
  else request.continue();
});

try {
  await page.setRequestInterception(true);
  if (at) {
    const [x, z, yaw] = at.split(',').map(Number);
    assert.ok([x, z, yaw].every(Number.isFinite));
    const key = `${Math.floor(x / 500)}_${Math.floor(z / 500)}`;
    await page.goto(`http://127.0.0.1:${port}/?debug&play&fixres&p2p=off&time=12&weather=clear&at=${x},${z},${yaw}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(key => !document.querySelector('#loading:not(.gone)') &&
      window.game?.world.fullTiles().some(tile => `${tile.i}_${tile.j}` === key),
    { timeout: 60000, polling: 250 }, key);
    await new Promise(resolve => setTimeout(resolve, 2500));
    const sample = await page.evaluate(async () => {
      const frames = [];
      let previous = await new Promise(requestAnimationFrame);
      for (let i = 0; i < 90; i++) {
        const now = await new Promise(requestAnimationFrame);
        frames.push(now - previous);
        previous = now;
      }
      frames.sort((a, b) => a - b);
      return { ...window.game.signage.stats(), p95ms: frames[85] };
    });
    assert.deepEqual(errors, [], errors.join('\n'));
    const screenshot = path.join(os.tmpdir(), `palermo-signage-${key}-${baseline ? 'before' : 'after'}.png`);
    await page.screenshot({ path: screenshot });
    console.log(JSON.stringify({ key, baseline, sample, screenshot }));
  } else if (city) {
    const [i, j] = cityTile.name.slice(0, -5).split('_').map(Number);
    const focus = cityTile.focus;
    const x = kerbs ? (focus[0] + focus[4]) / 2 : i * 500 + 250;
    const z = kerbs ? (focus[1] + focus[5]) / 2 : j * 500 + 250;
    const heading = kerbs ? Math.atan2(focus[2] - focus[0], focus[3] - focus[1]) : 0;
    await page.goto(`http://127.0.0.1:${port}/?debug&play&fixres&p2p=off&time=12&at=${x},${z},${heading}`, {
      waitUntil: 'domcontentloaded', timeout: 120000,
    });
    await page.waitForFunction(field => window.game?.signage?.stats()[field] > 0 && !document.querySelector('#loading:not(.gone)'), {
      timeout: 120000, polling: 250,
    }, kerbs ? 'kerbBays' : 'placed');
    await page.waitForFunction(() => window.__props?.tileStats?.queued() === 0, { timeout: 45000, polling: 250 });
    const sample = await page.evaluate(() => ({
      ...window.game.signage.stats(),
      residentTiles: window.game.world.fullTiles().length,
      signGroups: window.game.scene.children.filter(node => /^signage_-?\d/.test(node.name)).length,
      parkedInBays: [...(window.__props?.jobs.values() || [])]
        .reduce((sum, job) => sum + (job.stats?.cars_signage_bays || 0), 0),
    }));
    assert.equal(sample.previewSigns, 0);
    assert.ok(sample.signGroups > 0);
    assert.deepEqual(errors, [], errors.join('\n'));
    const screenshot = path.join(os.tmpdir(), kerbs ? 'palermo-signage-liberta.png' : 'palermo-signage-city.png');
    await page.screenshot({ path: screenshot });
    const focused = await page.evaluate(bay => {
      const g = window.game;
      if (bay) {
        const [x, z, ax, az, bx, bz] = bay;
        const cx = (x + bx) / 2, cz = (z + bz) / 2;
        const length = Math.hypot(ax - x, az - z);
        const dx = (ax - x) / length, dz = (az - z) / length;
        const y = g.groundY(cx, cz);
        g.filmCam = camera => {
          camera.position.set(cx - dx * 8 + dz * 3, y + 5.2, cz - dz * 8 - dx * 3);
          camera.lookAt(cx + dx * 5, y, cz + dz * 5);
        };
        return { x: cx, z: cz };
      }
      const boards = g.scene.children.filter(node => /^signage_-?\d/.test(node.name))
        .flatMap(node => node.children).filter(node => node.name.startsWith('sign-batch-'));
      const position = g.camera.position.clone(), rotation = g.camera.quaternion.clone();
      const scale = position.clone(), facing = position.clone();
      for (const board of boards) {
        const transform = board.matrix.clone();
        for (let i = 0; i < board.count; i++) {
          board.getMatrixAt(i, transform);
          transform.decompose(position, rotation, scale);
          facing.set(0, 0, 1).applyQuaternion(rotation);
          for (const side of [0, 2, -2, 4, -4]) {
            const x = position.x + facing.x * 7 - facing.z * side;
            const z = position.z + facing.z * 7 + facing.x * side;
            if (!g.world.asphaltAt(x, z)) continue;
            const occluded = [0.2, 0.4, 0.6, 0.8, 1].some(t =>
              Number.isFinite(g.world.roofAt(position.x + (x - position.x) * t, position.z + (z - position.z) * t)));
            if (occluded) continue;
            g.filmCam = camera => {
              camera.position.set(x, position.y + 0.18, z);
              camera.lookAt(position);
            };
            return { x: position.x, z: position.z, batch: board.name };
          }
        }
      }
      return null;
    }, kerbs ? focus : null);
    assert.ok(focused, 'The focus area has a usable gameplay camera');
    await new Promise(resolve => setTimeout(resolve, 750));
    const closeup = path.join(os.tmpdir(), kerbs ? 'palermo-signage-liberta-close.png' : 'palermo-signage-city-close.png');
    await page.screenshot({ path: closeup });
    console.log(JSON.stringify({ cityTile, sample, screenshot, closeup, focused }));
  } else {
    await page.goto(`http://127.0.0.1:${port}/?debug&fixres&signagePreview&signageStats&p2p=off`, {
      waitUntil: 'domcontentloaded', timeout: 120000,
    });
    await page.waitForFunction(() => !!window.game?.signage && !!document.querySelector('#view') &&
      !document.querySelector('#loading:not(.gone)'), {
      timeout: 120000, polling: 250,
    });
    await new Promise(resolve => setTimeout(resolve, 5000));

    const preview = await page.evaluate(() => window.game.signage.stats());
    assert.ok(preview.previewSigns >= 20, `Expected a populated vertical-sign preview, got ${JSON.stringify(preview)}`);
    assert.ok(preview.previewMarkings >= 3, `Expected road-marking preview batches, got ${JSON.stringify(preview)}`);

    const lifecycle = await page.evaluate(() => {
      const engine = window.game.signage;
      const base = engine.stats();
      const tile = { k: 'signage-smoke', i: 999, j: 999, data: { props: { items: [
        { k: 'sign', sid: 'priority.stop', tag: 'traffic_sign=IT:II.37', prov: 'mapped', oid: 1, dir: '90', x: 3, z: 4 },
        { k: 'sign', sid: 'prohibition.speed-limit', tag: 'traffic_sign=IT:50', prov: 'mapped', oid: 2, dir: '180', v: 50, x: 5, z: 6 },
        { k: 'sign', sid: 'priority.stop', tag: 'traffic_sign=IT:II.37', prov: 'mapped', oid: 3, x: 7, z: 8 },
        { k: 'sign', sid: 'priority.stop', tag: 'highway=stop', prov: 'mapped', oid: 4, dir: '90', x: 9, z: 10 },
        { k: 'sign', sid: 'unknown', tag: 'traffic_sign=IT:999', prov: 'mapped', oid: 5, dir: '90', x: 11, z: 12 },
      ] } } };
      engine.buildTile(tile);
      const built = engine.stats();
      engine.dropTile(tile);
      const dropped = engine.stats();
      engine.buildTile(tile);
      engine.dropTile(tile);
      const repeated = engine.stats();
      return { base, built, dropped, repeated };
    });
    assert.equal(lifecycle.built.placed - lifecycle.base.placed, 2, JSON.stringify(lifecycle));
    assert.equal(lifecycle.built.skipped - lifecycle.base.skipped, 1, JSON.stringify(lifecycle));
    assert.equal(lifecycle.built.unmapped - lifecycle.base.unmapped, 1, JSON.stringify(lifecycle));
    assert.equal(lifecycle.built.unsupported - lifecycle.base.unsupported, 1, JSON.stringify(lifecycle));
    assert.equal(lifecycle.dropped.placed, lifecycle.base.placed, JSON.stringify(lifecycle));
    assert.equal(lifecycle.dropped.tiles, lifecycle.base.tiles, JSON.stringify(lifecycle));
    assert.equal(lifecycle.repeated.placed, lifecycle.base.placed, JSON.stringify(lifecycle));
    assert.equal(lifecycle.repeated.tiles, lifecycle.base.tiles, JSON.stringify(lifecycle));

    const stress = await page.evaluate(() => {
      const engine = window.game.signage;
      const base = engine.stats();
      const makeItems = count => Array.from({ length: count }, (_, index) => ({
        k: 'sign', sid: 'priority.stop', tag: 'traffic_sign=IT:II.37', prov: 'mapped',
        oid: 100000 + index, dir: '90', x: 20000 + index % 20, z: 20000 + Math.floor(index / 20),
      }));
      const run = (tile, count) => {
        tile.data.props.items = makeItems(count);
        const start = performance.now(); engine.buildTile(tile);
        const elapsedMs = performance.now() - start;
        const stats = engine.stats();
        engine.dropTile(tile);
        return { signs: count, elapsedMs: +elapsedMs.toFixed(2), placedAfterBuild: stats.placed - base.placed };
      };
      const results = [100, 1000, 5000, 10000].map((count, index) =>
        run({ k: `signage-stress-${index}`, i: 900 + index, j: 900, data: { props: { items: [] } } }, count));
      const tiles = Array.from({ length: 50 }, (_, index) => ({
        k: `signage-stress-many-${index}`, i: 950 + index, j: 950, data: { props: { items: [] } },
      }));
      const start = performance.now();
      for (const tile of tiles) {
        tile.data.props.items = makeItems(1000);
        engine.buildTile(tile);
      }
      const placed = engine.stats().placed;
      for (const tile of tiles) engine.dropTile(tile);
      results.push({ signs: 50000, tiles: 50, elapsedMs: +(performance.now() - start).toFixed(2), placedAfterBuild: placed - base.placed });
      return { results, afterDrop: engine.stats() };
    });
    for (const result of stress.results) assert.equal(result.placedAfterBuild, result.signs, JSON.stringify(stress));
    assert.equal(stress.afterDrop.placed, preview.placed, JSON.stringify(stress));
    assert.equal(stress.afterDrop.tiles, preview.tiles, JSON.stringify(stress));

    const screenshot = path.join(os.tmpdir(), 'palermo-signage-preview.png');
    await page.screenshot({ path: screenshot });
    assert.deepEqual(errors, [], errors.join('\n'));
    console.log(JSON.stringify({ preview, lifecycle, stress, screenshot, errors }, null, 2));
  }
} finally {
  await browser.close();
  server.close();
}
