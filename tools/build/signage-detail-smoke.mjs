// Small WebGL fixture for the real shared sign atlas, mount batches, road
// paint, traffic optics and the 6×3 paper shader. No city boot or remote CDN.
// tools/release/withbrowser.sh node tools/build/signage-detail-smoke.mjs
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(root, '');
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const metrics = await page.evaluate(async () => {
    const check = (value, message) => { if (!value) throw new Error(message); };
    window.PALERMO_DATA = { bounds: [-1000, -1000, 1000, 1000] };
    const T = await import('three');
    const { createSignAtlas } = await import('/src/signage/graphics.js');
    const { SIGN_CATALOG, SPEED_MIN, SPEED_MAX } = await import('/src/signage/catalog.js');
    const { createSignageEngine } = await import('/src/signage/engine.js');
    const { texture, regions } = createSignAtlas();
    const { width, height } = texture.image;
    check(width === 1024 && height === 1024, 'shared 1K atlas');
    const ownership = new Uint8Array(width * height);
    for (const [key, r] of regions) {
      check(r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, key);
      for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) {
        if (ownership[y * width + x]++) throw new Error('atlas overlap at ' + key);
      }
    }
    for (const sign of SIGN_CATALOG) {
      if (sign.graphic.endsWith('speed-limit')) {
        for (let i = SPEED_MIN; i <= SPEED_MAX; i++) check(regions.has(sign.graphic + ':' + i), 'missing numeric face');
      } else check(regions.get(sign.graphic)?.width >= 72, sign.id);
    }
    check(regions.get('speed-limit:50').width >= 72, 'common speed face');
    texture.dispose();

    const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, .01, 200);
    const renderer = new T.WebGLRenderer();
    renderer.setSize(256, 256);
    const engine = createSignageEngine({ scene, groundY: () => 0, world: { onTile: () => () => {} } });
    const signs = [0, 1, 2].map(x => ({ k: 'sign', tag: 'traffic_sign=IT:II.37', sid: 'priority.stop',
      prov: 'mapped', dir: 180, oid: x, x, z: 0, mount: x === 2 ? 'wall' : null }));
    const tile = { k: 1, i: 0, j: 0, data: { signage: { signs,
      controls: [{ k: 'stop', x: 0, z: 0, dx: 0, dz: -1, width: 3 }] } } };
    engine.buildTile(tile);
    const group = scene.children[0];
    const boards = group.children.filter(mesh => mesh.isInstancedMesh);
    check(boards.length === 2 && boards[0].material === boards[1].material, 'two mounts, one shared material');
    const matrix = new T.Matrix4();
    for (const mesh of boards) {
      mesh.getMatrixAt(0, matrix);
      const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
      check(mesh.count === 2 ? Math.abs(bounds.min.y) < .0001 : bounds.min.y > 2, 'post reaches ground only on free-standing signs');
    }
    const paint = group.children.find(mesh => !mesh.isInstancedMesh).geometry;
    check(paint.index.count < 240 && paint.attributes.position.count < paint.index.count, 'compact STOP paint');
    camera.position.set(1, 2, 6); camera.lookAt(1, 1.5, 0);
    renderer.render(scene, camera);
    const calls = renderer.info.render.calls;
    check(calls === 3, 'extra draw for signs or paint');
    engine.dropTile(tile);
    check(!scene.children.length, 'orphan sign group');
    engine.buildTile(tile);
    engine.dispose();
    check(!scene.children.length && !engine.stats().tiles, 'teardown');

    const { warmStreetProps, PROP_MODELS } = await import('/src/props/props.js');
    const compiled = [];
    let poster;
    warmStreetProps(mesh => {
      const key = ['billboard', 'signal'].find(name => PROP_MODELS[name].geo === mesh.geometry);
      if (!key) return;
      if (key === 'billboard') poster = mesh.material;
      mesh.frustumCulled = false;
      scene.add(mesh);
      renderer.render(scene, camera);
      check(renderer.info.render.calls === 1, key + ' draw count');
      scene.remove(mesh);
      compiled.push(key);
    }, renderer);
    check(compiled.length === 2 && renderer.getContext().getError() === 0, 'street shaders');
    const { paintAtlas, COUNT, ROWS, COLS, CELL_W, CELL_H } = await import('/src/props/adverts.js');
    const { map } = poster;
    check(map.image.width === 1, 'warmup allocated the poster sheet');
    const start = () => poster.userData.need({ over: () => true });
    const cancelled = start(), active = start();
    const slices = [];
    for (let i = 0; i < COUNT; i++) {
      check(map.image.width === 1, 'incomplete sheet published');
      const t = performance.now();
      check(!(i ? active : cancelled).next().done, 'lost a poster slice');
      slices.push(performance.now() - t);
      if (!i) cancelled.return();
    }
    check(active.next().done && start().next().done, 'painted twice');
    const ref = document.createElement('canvas');
    ref.width = COLS * CELL_W; ref.height = ROWS * CELL_H;
    paintAtlas(ref.getContext('2d'));
    const pixels = c => c.getContext('2d').getImageData(0, 0, ref.width, ref.height).data;
    const want = pixels(ref), got = pixels(map.image);
    check(got.every((v, i) => v === want[i]), 'poster art changed');
    renderer.initTexture(map);
    check(map.image.width === 1, 'poster canvas retained after upload');
    map.dispose();
    check(pixels(map.image).every((v, i) => v === want[i]), 'poster recovery');
    renderer.initTexture(map);
    renderer.dispose();
    return { atlasCells: regions.size, calls, compiled, slices };
  });
  assert.deepEqual(errors, []);
  console.log('Signage detail passed', metrics);
} finally {
  await browser.close();
  server.close();
}
