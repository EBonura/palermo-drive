// PD_CHROME=/path/to/chrome node tools/tests/shadow-target.mjs
// Compare real PCF output before and after copying the cached depth.
import { createRequire } from 'node:module';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const js = require('esbuild').buildSync({
  stdin: { contents: "import * as THREE from 'three'; import {shadowTarget} from './src/render/shadow-target.js'; Object.assign(window, { THREE, shadowTarget });", resolveDir: process.cwd() },
  nodePaths: [new URL('../build/node_modules', import.meta.url).pathname], bundle: true, write: false,
}).outputFiles[0].text;
const browser = await require('puppeteer-core').launch({
  executablePath: process.env.PD_CHROME, args: ['--mute-audio', '--enable-gpu'],
});
try {
  const page = await browser.newPage();
  page.on('console', e => console.log(e.text()));
  await page.addScriptTag({ content: js });
  await page.evaluate(async () => {
    const r = new THREE.WebGLRenderer(), gl = r.getContext();
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-4, 4, 4, -4, .1, 20);
    camera.position.set(0, 0, 10);
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(3, 0, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshLambertMaterial());
    floor.receiveShadow = true;
    const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
    box.position.z = 2;
    box.castShadow = true;
    scene.add(floor, box, sun);
    const screen = new THREE.WebGLRenderTarget(128, 128);
    function capture() {
      r.render(scene, camera);
      const pixels = new Uint8Array(128 * 128 * 4);
      r.readRenderTargetPixels(screen, 0, 0, 128, 128, pixels);
      if (gl.getError()) throw Error('GL error');
      return pixels;
    }
    r.setRenderTarget(screen);
    const reference = capture();
    box.castShadow = false;
    const lit = capture();
    if (!lit.some((p, i) => p !== reference[i])) throw Error('Missing reference shadow');
    sun.shadow.map.dispose();
    const before = r.info.memory.textures;
    const a = shadowTarget(r, 1024), b = shadowTarget(r, 1024);
    if (r.info.memory.textures !== before + 2 || r.getRenderTarget() !== screen) throw Error('Bad texture count or target');
    const fb = target => r.properties.get(target).__webglFramebuffer;
    box.castShadow = true;
    sun.shadow.map = a;
    if (capture().some((p, i) => p !== reference[i])) throw Error('Changed PCF shadow');
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(a));
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(b));
    gl.blitFramebuffer(0, 0, 1024, 1024, 0, 0, 1024, 1024, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    r.setRenderTarget(screen);
    sun.shadow.map = b;
    sun.shadow.autoUpdate = false;
    if (capture().some((p, i) => p !== reference[i])) throw Error('Changed blitted shadow');
    const old = fb(a);
    a.dispose();
    b.dispose();
    if (gl.isFramebuffer(old) || r.info.memory.textures !== before || gl.getError()) throw Error('Leaked framebuffer or texture');
    const stale = shadowTarget(r, 1024);
    const ext = gl.getExtension('WEBGL_lose_context');
    const once = name => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Timeout waiting for ' + name)), 10000);
      gl.canvas.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    const lost = once('webglcontextlost'), restored = once('webglcontextrestored');
    ext.loseContext();
    await lost;
    await new Promise(resolve => setTimeout(resolve, 100));
    ext.restoreContext();
    await restored;
    stale.dispose();
    sun.shadow.map = shadowTarget(r, 1024);
    sun.shadow.autoUpdate = true;
    r.setRenderTarget(screen);
    if (capture().some((p, i) => p !== reference[i])) throw Error('Changed restored shadow');
    r.dispose();
  });
  console.log('PCF shadow and depth blit match exactly, one texture per map, clean disposal and restoration.');
} finally { await browser.close(); }
