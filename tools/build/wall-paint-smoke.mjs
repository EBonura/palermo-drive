// tools/release/withbrowser.sh node tools/build/wall-paint-smoke.mjs
// Worker parity, corner continuity and WebGL texture lifetime for city walls.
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
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const { hooks } = await import('/src/core/core.js');
    const check = (ok, label) => { if (!ok) throw new Error(label); };
    const { KINDS, N_LAYERS, LAYER, S } = await import('/src/walls/wall-paint.js');
    const { wallMaterial, wallStandIn, concreteMaterial, concreteStandIn, wallTexture } = await import('/src/walls/wall-tex.js');
    check(N_LAYERS === 17 && new Set(KINDS.map(k => LAYER[k].i)).size === N_LAYERS, 'layer contract');
    const worker = new Worker('/src/workers/worker.js', { type: 'module' });
    const layers = await new Promise((ok, fail) => {
      worker.onerror = e => fail(new Error(e.message));
      worker.onmessage = e => e.data.error ? fail(new Error(e.data.error)) : ok(new Map(e.data.value.layers));
      worker.postMessage({ id: 1, name: 'walls', payload: { kinds: KINDS } });
    });
    worker.terminate();
    const canvas = document.createElement('canvas'); canvas.id = 'view'; document.body.appendChild(canvas);
    const start = performance.now(), tex = wallTexture(), ms = performance.now() - start;
    const size = S*S*4, bytes = tex.image.data.byteLength;
    check(bytes === N_LAYERS*size && bytes <= 10100000, 'texture memory budget');
    for (const key of KINDS) {
      const k = LAYER[key].i;
      const px = tex.image.data.subarray(k*size, (k+1)*size);
      const remote = layers.get(key);
      check(remote?.length === size, 'worker declined ' + key);
      check(px.every((v,i) => v === remote[i]), 'worker pixels ' + key);
      if (key === 't') {
        check(px.some((v,i) => i%4 === 3 && v > 0) && px.some((v,i) => i%4 === 3 && v < 128), 'tunnel mask');
      }
      // Check the left/right edge of poster and lime sections. These surfaces
      // may join each other at a repeat boundary, even around a return wall.
      if ('wxn'.includes(key)) {
        let total = 0;
        for (let y=0; y<S; y++) {
          const i = y*S*4;
          total += Math.abs(px[i] - px[i+(S-1)*4]);
        }
        check(total / S < 15, 'visible seam ' + key);
      }
    }
    const wall = wallMaterial(), concrete = concreteMaterial();
    check(wallStandIn().customProgramCacheKey() === wall.customProgramCacheKey(), 'warm wall shader key');
    check(concreteStandIn().customProgramCacheKey() === concrete.customProgramCacheKey(), 'warm concrete shader key');
    const renderer = new T.WebGLRenderer({ canvas }), scene = new T.Scene(), camera = new T.PerspectiveCamera(60,1,.1,100);
    camera.position.set(2,1.6,5); camera.lookAt(0,1,0);
    scene.add(new T.HemisphereLight(0xffffff,0xcccccc,2));
    const geometry = new T.PlaneGeometry(18,3);
    geometry.setAttribute('aUv',new T.Float32BufferAttribute([0,0,4.5,0,0,1,4.5,1],2));
    geometry.setAttribute('aLayer',new T.Float32BufferAttribute(Array(4).fill(LAYER.x.i),1));
    geometry.setAttribute('aConc',new T.Float32BufferAttribute([0,3,0,1,18,3,0,1,0,0,3,1,18,0,3,1],4));
    geometry.setAttribute('color',new T.Float32BufferAttribute(Array(12).fill(1),3));
    const mesh = new T.Mesh(geometry, wall); scene.add(mesh);
    renderer.render(scene,camera);
    check(renderer.info.render.calls === 1 && tex.image.data === null, 'single draw; CPU texture released');
    mesh.material = concrete;
    renderer.render(scene,camera);
    check(renderer.info.render.calls === 1, 'concrete shader');
    renderer.dispose();
    return { layers: layers.size, bytes, ms };
  });
  assert.deepEqual(errors, []);
  console.log('Wall paints passed', result);
} finally {
  await browser.close(); server.close();
}
