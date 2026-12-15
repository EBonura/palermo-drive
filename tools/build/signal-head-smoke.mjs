// tools/release/withbrowser.sh node tools/build/signal-head-smoke.mjs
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
    const { signalMaterial } = await import('/src/traffic/signals.js');
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, .05, 250);
    const renderer = new T.WebGLRenderer({ antialias: false });
    renderer.setSize(256, 256);
    const pix = new Uint8Array(4), gl = renderer.getContext(), result = {};
    for (const name of ['signal', 'signal_arm']) {
      const geo = models[name].geo, { position, normal, lamp, lampC } = geo.attributes;
      const heads = name === 'signal' ? [[0, 2.62]] : [[-5.6, 4.62], [0, 2.62]];
      const mesh = new T.InstancedMesh(geo, signalMaterial(), 1);
      scene.add(mesh);
      const counts = Array(3 * heads.length).fill(0);
      for (let i = 0; i < position.count; i++) {
        if (!(new T.Vector3().fromBufferAttribute(normal, i).length() > .99)) throw Error('invalid facet');
        const k = lamp.getX(i);
        if (!k) continue;
        const c = new T.Vector3().fromBufferAttribute(lampC, i);
        const v = new T.Vector3().fromBufferAttribute(position, i).sub(c);
        const h = heads.findIndex(([x, y]) => c.distanceTo(new T.Vector3(x, y + .855 - (k - 1) * .345, .39)) < .00001);
        if (h < 0 || Math.abs(v.length() - .125) > .00001 || normal.getZ(i) < .99) throw Error('misplaced lens');
        counts[h * 3 + k - 1]++;
      }
      if (counts.some(n => n !== (name === 'signal' ? 18 : 12))) throw Error('missing lens');
      for (const [x, y] of heads) for (const [range, dx] of [[3, 0], [4, -1.5], [4, 1.5], [30, 0], [100, 0]]) for (let k = 1; k <= 3; k++) {
        const yc = y + .855 - (k - 1) * .345;
        camera.position.set(x + dx, 1.45, range);
        camera.lookAt(x, yc, .39);
        mesh.setColorAt(0, new T.Color(k, 0, 0));
        mesh.instanceColor.needsUpdate = true;
        renderer.render(scene, camera);
        gl.readPixels(128, 128, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pix);
        if (pix[k === 3 ? 1 : 0] < 180) throw Error('occluded ' + [name, range, x, k, pix]);
      }
      // A dark signal must stay dark without scene lights, even up close.
      mesh.setColorAt(0, new T.Color(0, 0, 0));
      mesh.instanceColor.needsUpdate = true;
      camera.position.set(0, 1.45, 3); camera.lookAt(0, 3.475, .39);
      renderer.render(scene, camera);
      gl.readPixels(128, 128, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pix);
      if (Math.max(...pix.subarray(0, 3)) > 30) throw Error('false glow');
      const { calls, triangles } = renderer.info.render;
      result[name] = { calls, triangles };
      scene.remove(mesh); mesh.dispose(); mesh.material.dispose();
    }
    renderer.dispose();
    return result;
  });
  assert.deepEqual(errors, []);
  assert(result.signal.calls === 1 && result.signal.triangles <= 176);
  assert(result.signal_arm.calls === 1 && result.signal_arm.triangles <= 148);
  console.log(result);
} finally { await browser.close(); server.close(); }
