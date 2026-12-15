// tools/release/withbrowser.sh node tools/build/furniture-atlas-smoke.mjs
// Check all furniture materials, UV bounds and welded geometry in one headless browser.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<base href="/"><link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-15000, -15000, 15000, 15000] };
    const T = await import('three'), { PROP_MODELS: models } = await import('/src/props/props.js');
    const { weldModel } = await import('/src/core/core.js');
    const { furnitureMap, compactFurniture } = await import('/src/props/furniture.js');
    const map = furnitureMap(), variants = Object.entries(models).filter(([, m]) => m.finish?.map === map);
    const unassigned = Object.entries(models).filter(([, m]) => !m.finish && !m.parked && m.mat !== 'tree').map(([k]) => k);
    for (let i = 0; i < 200 && map.image.width === 1; i++) await new Promise(r => setTimeout(r, 10));
    if (map.image.width !== 1024 || map.image.height !== 768) throw Error('atlas failed to load');
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, .01, 150);
    const renderer = new T.WebGLRenderer();
    renderer.setSize(80, 80);
    scene.add(new T.HemisphereLight(0xffffff, 0xffead7, 2));
    const unique = new Set();
    let levels = 0, bytes = 0, tris = 0;
    for (const [name, model] of variants) for (const geo of [model.geo, model.lo, model.lo2]) if (geo) {
      levels++;
      if (!unique.has(geo)) {
        unique.add(geo);
        weldModel(geo);
        const { uv, normal, color } = geo.attributes;
        compactFurniture(model, geo);
        for (let i = 0; i < uv.count; i++) {
          for (const get of ['getX', 'getY', 'getZ']) {
            const close = (a, key, eps) => Math.abs(geo.attributes[key][get](i) - a[get](i)) <= eps;
            if (get !== 'getZ' && (!close(uv, 'uv', 1 / 65535) || uv[get](i) < 0 || uv[get](i) > 1)) throw Error(name + ' bad atlas coordinates');
            if (!close(normal, 'normal', .004) || !close(color, 'color', .002)) throw Error(name + ' attribute precision');
          }
        }
        bytes += Object.values(geo.attributes).reduce((v, a) => v + a.array.byteLength, geo.index?.array.byteLength || 0);
        tris += (geo.index || geo.attributes.position).count / 3;
      }
      const mesh = new T.InstancedMesh(geo, model.finish, 1);
      mesh.setColorAt(0, model.paletteOffset || new T.Color('white'));
      scene.add(mesh);
      geo.computeBoundingSphere();
      const { center, radius } = geo.boundingSphere;
      cam.position.set(.4, .5, 1).multiplyScalar(radius * 3).add(center); cam.lookAt(center);
      renderer.render(scene, cam);
      if (renderer.info.render.calls !== 1) throw Error(name + ' draw count');
      scene.remove(mesh); mesh.dispose();
    }
    const wreck = models.dump_wreck;
    const wreckLevels = [wreck.geo, wreck.lo].map(g => g.index.count / 3);
    if (wreckLevels[0] > 230 || wreckLevels[1] > 53 || wreck.d1 > 45) throw Error('wreck budget');
    // Looking straight down off centre should hit blue water, not a stone lid.
    const f = models.fountain;
    const ray = new T.Raycaster(new T.Vector3(.93, 2, 0), new T.Vector3(0, -1, 0));
    const hit = ray.intersectObject(new T.Mesh(f.geo, f.finish))[0];
    if (!hit || Math.abs(hit.point.y - .465) > .001) throw Error('hidden pool');
    if (renderer.getContext().getError() !== 0) throw Error('WebGL error');
    renderer.dispose();
    return { variants: variants.length, levels, unassigned, bytes, tris, wreckLevels };
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.unassigned.sort(), ['billboard', 'signal', 'signal_arm', 'spr']);
  assert.ok(result.variants >= 74 && result.levels >= 92 && result.bytes < 700000);
} finally {
  await browser.close();
  server.close();
}
