// tools/release/withbrowser.sh node tools/bench/facade-uploads.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=1434,243.9,-2.61&keepgeo`);
  await page.waitForFunction(() => window.game?.warm && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  await page.waitForFunction(() => game.world.visiblePending() === 0, { timeout: 90000 });
  await new Promise(r => setTimeout(r, 5000));
  const result = await page.evaluate(() => {
    const { scene, camera, renderer: r, hooks, lean } = game;
    r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
    const draw = () => { r.render(scene, camera); return [r.info.render.calls, r.info.render.triangles]; };
    for (let i = 0; i < 48; i++) draw();
    const template = lean.debug.leaves().find(m => m.isMesh && !m.isInstancedMesh && m.geometry.index &&
      m.geometry.attributes.aLayer && m.geometry.attributes.position.array);
    const parent = new scene.constructor();
    const sent = [], indexed = [];
    function queue(id, options, distance = 20) {
      const geo = template.geometry.clone();
      geo.center();
      const scale = 1 / geo.boundingSphere.radius;
      geo.scale(scale, scale, scale);
      const p = camera.position.clone().addScaledVector(camera.getWorldDirection(camera.position.clone()), distance);
      geo.translate(p.x, p.y, p.z);
      geo.attributes.position.onUpload(() => sent.push(id));
      geo.index.onUpload(() => indexed.push(id));
      const m = new template.constructor(geo, template.material);
      parent.add(m);
      hooks.occ.stageFacade({ want: 2, ...options }, m);
    }
    const before = draw();
    queue(0, { dead: true });
    queue(1, { want: 1 });
    queue(2, {}, -30);
    queue(3, {});
    queue(4, {});
    const first = draw(), once = sent.slice(), second = draw();
    for (const m of parent.children) m.geometry.dispose();
    return { before, first, second, once, sent, indexed, staged: lean.stats().stagedFacades };
  });
  console.log(result);
  assert.deepEqual(result.before, result.first);
  assert.deepEqual(result.before, result.second);
  assert.deepEqual(result.once, [3]);
  assert.deepEqual(result.sent, [3, 4]);
  assert.deepEqual(result.indexed, []);

  const batches = wall => page.evaluate(async wall => {
    const { scene, camera, renderer, hooks, world } = game;
    const source = [...world.tiles.values()].find(t => t.parts.terrain?.geometry.attributes.position.array);
    const template = wall ? game.lean.debug.leaves().find(o => o.isMesh && !o.isInstancedMesh &&
      o.geometry.attributes.aLayer && o.geometry.attributes.aUv && o.geometry.attributes.position.array) : source.parts.terrain;
    const m = template.clone(false), g = m.geometry = template.geometry.clone();
    const all = g.attributes, sent = [], frames = [];
    for (const a of Object.values(all)) {
      a.array = new a.array.constructor(32000 * a.itemSize);
      a.count = 32000;
    }
    g.boundingSphere.center.copy(camera.position);
    for (const [key, a] of Object.entries(all)) a.onUpload(() => sent.push(key));
    g.index.onUpload(() => sent.push('index'));
    const group = new scene.constructor();
    if (wall) {
      group.add(m);
      for (const options of [{ d: 10 }, { dead: true }, { want: 1 }]) {
        const test = hooks.occ.stageFence({ want: 2, d: 350, ...options }, group);
        if (!test.next().done) throw new Error('Staged an ineligible fence');
      }
    }
    const it = wall ? hooks.occ.stageFence({ want: 2, d: 350 }, group) : hooks.occ.stageTerrain({ want: 2 }, m);
    for (let step = it.next(); !step.done; step = it.next()) {
      renderer.render(scene, camera);
      if (g.attributes !== all) throw new Error('Staged attributes were not restored');
      frames.push(sent.splice(0));
      await step.value;
    }
    g.dispose();
    return frames;
  }, wall);
  assert.deepEqual(await batches(false), [['position', 'normal'], ['color', 'uv']]);
  assert.deepEqual(await batches(true), [['position', 'aLayer'], ['normal'], ['color']]);
} finally { await browser.close(); server.close(); }
