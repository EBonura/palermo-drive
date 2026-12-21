// PD_CHROME=/path/to/chrome node tools/tests/renderer-recovery.mjs
// Exercise Three's own dispose handlers after two real WebGL resets. No
// streaming, networking or game timers required to reproduce stale deletes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { detachLostContext } from '../build/context-loss.mjs';
import { indexInstanceBindings } from '../build/instance-bindings.mjs';

const require = createRequire(new URL('../build/package.json', import.meta.url));
const path = require.resolve('three').replace(/three\.cjs$/, 'three.module.js');
const three = indexInstanceBindings(detachLostContext(readFileSync(path, 'utf8')));
const js = require('esbuild').buildSync({
  stdin: { contents: three, resolveDir: dirname(path) }, write: false,
  bundle: true, format: 'iife', globalName: 'THREE',
}).outputFiles[0].text;
const browser = await require('puppeteer-core').launch({
  executablePath: process.env.PD_CHROME, args: ['--mute-audio', '--enable-gpu'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addScriptTag({ content: js });
  const rounds = await page.evaluate(async () => {
    const renderer = new THREE.WebGLRenderer(), gl = renderer.getContext(), canvas = gl.canvas;
    const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene();
    camera.position.z = 4;
    const target = new THREE.WebGLRenderTarget(16, 16, { depthTexture: new THREE.DepthTexture(16, 16) });
    const texture = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
    texture.needsUpdate = true;
    const instance = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ map: texture }), 1);
    scene.add(instance);
    let disposed = 0;
    const assets = [instance.geometry, instance, target, texture];
    for (const asset of assets) asset.addEventListener('dispose', () => disposed++);
    function draw() {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      if (gl.getError() || !renderer.info.render.calls) throw Error('Rendering failed');
      return assets.map(asset => asset._listeners.dispose.length);
    }
    const counts = [draw()];
    const once = name => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Timeout waiting for ' + name)), 10000);
      canvas.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    for (let i = 0; i < 2; i++) {
      const lost = once('webglcontextlost'), restored = once('webglcontextrestored');
      const ext = gl.getExtension('WEBGL_lose_context');
      ext.loseContext();
      await lost;
      await new Promise(resolve => setTimeout(resolve, 100));
      ext.restoreContext();
      await restored;
      if (disposed) throw Error('Recovery disposed a live game asset');
      counts.push(draw());
    }
    for (const asset of assets) asset.dispose();
    instance.material.dispose();
    if (disposed !== assets.length || gl.getError()) throw Error('Stale or missing disposal');
    renderer.dispose();
    return counts;
  });
  assert.deepEqual(errors, []);
  for (const counts of rounds) assert.deepEqual(counts, [2, 2, 2, 2]);
  console.log('Two context resets, stable subscriptions and clean late disposal passed.');
} finally { await browser.close(); }
