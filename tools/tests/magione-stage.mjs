// tools/release/withbrowser.sh node tools/tests/magione-stage.mjs [/tmp/capture-prefix]
// Exercise both versions of the set without the city, radio or animated cast.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(path.resolve('tools/build/package.json'));
const puppeteer = require('puppeteer-core');
const { outputFiles } = require('esbuild').buildSync({
  stdin: { contents: `import * as T from 'three';export {T};export {createDancehall,DANCEHALL} from './streetlife/dancehall.js';`, resolveDir: path.resolve('src') },
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, format: 'iife', globalName: 'concert', write: false
});
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setRequestInterception(true);
  page.on('request', r => r.respond({ status: 200, contentType: 'text/html', body: '<html></html>' }));
  await page.goto('http://localhost/?debug');
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate(() => {
    const { T, createDancehall, DANCEHALL } = concert;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(52, 2, .04, 250), renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setSize(864, 432);
    scene.background = new T.Color(0x1d2535);
    scene.add(new T.HemisphereLight(0xffebd2, 0x8aa0ce, 1.3));
    const light = new T.DirectionalLight(0xffeeee, .55); light.position.set(4, 6, 3); scene.add(light);
    let people = 0, solids = 0, prep = 0, uploads = 0;
    const pedestrians = { variantsOf: id => [id], spawnDancer: () => people++, remove() { people--; }, dance() { }, setSolids: s => solids = s.length };
    const { update } = createDancehall({
      pedestrians, scene, camera, game: { state: 'pause', time: { hour: 21 } },
      hooks: { prepOne() { prep++; }, initTex(t) { renderer.initTexture(t); uploads++; } }
    });
    function position(f, r, y) { const [x, z] = window.__dancehall.at(f, r); return new T.Vector3(x, y, z); }
    function step(f, n) {
      camera.position.copy(position(f, 0, 2));
      for (let i = 0; i < n; i++) {
        const old = prep + uploads; update(.05);
        if (prep + uploads > old + 1) throw Error('preparation burst');
      }
    }
    const frames = {}, stats = {};
    function frame(key, f, r, y, aim = 2.7) {
      camera.position.copy(position(f, r, y)); camera.lookAt(position(9.5, 0, aim));
      const buffers = new Set();
      scene.getObjectByName('dancehall').traverse(o => {
        if (o.isLight) throw Error('added a light');
        if (o.geometry) {
          for (const attr of [o.geometry.index, ...Object.values(o.geometry.attributes), o.instanceMatrix])
            if (attr) buffers.add(attr.array);
        }
      });
      const bytes = [...buffers].reduce((sum, data) => sum + data.byteLength, 0);
      renderer.render(scene, camera);
      frames[key] = renderer.domElement.toDataURL();
      const { calls, triangles } = renderer.info.render;
      stats[key] = { calls, triangles, bytes, people, solids, programs: renderer.info.programs.length };
    }
    step(-172, 35);
    if (people || scene.getObjectByName('dancehall')) throw Error('early activation');
    step(0, 12); frame('wait', -3, 0, 1.65);
    DANCEHALL.api.deliver(1, 1); step(0, 12);
    frame('live', -3, 0, 1.65); frame('side', 2, -6, 3.7); frame('mix', 7, 0, 3.4, 1.8);
    step(-270, 12);
    if (people || solids || scene.getObjectByName('dancehall')) throw Error('failed to release concert');
    return { frames, stats, prep, uploads, textures: renderer.info.memory.textures };
  });
  const { frames, stats, ...cost } = result;
  console.log(stats, cost);
  assert.deepEqual(errors, []);
  assert.equal(stats.wait.people, 324);
  assert.equal(stats.live.people, 325);
  assert.equal(stats.wait.solids, (7+4)*3); // platform and access ramp
  assert.equal(stats.live.solids, (7+4+2)*3); // stacks arrive with the sound system
  assert.equal(stats.live.calls - stats.wait.calls, 4);
  assert.equal(cost.textures, 0);
  assert.equal(cost.uploads, 5);
  assert.ok(cost.prep > 0 && cost.prep <= 7);
  assert.ok(stats.live.calls <= 10 && stats.live.triangles <= 2350 && stats.live.programs <= 5);
  assert.ok(frames.wait !== frames.live);
  for (const [key, png] of Object.entries(frames)) if (process.argv[2]) writeFileSync(process.argv[2] + '-' + key + '.png', Buffer.from(png.split(',')[1], 'base64'));
} finally { await browser.close(); }
