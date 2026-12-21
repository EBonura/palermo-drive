// Exercise the real Three texture allocation and every uploaded mip on a GPU.
// tools/release/withbrowser.sh node tools/tests/atlas-upload.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { detachLostContext } from '../build/context-loss.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const { outputFiles } = await req('esbuild').build({
  plugins: [{ name: 'context-loss', setup(build) {
    build.onLoad({ filter: /three\.module\.js$/ }, file => ({
      contents: detachLostContext(readFileSync(file.path, 'utf8')),
    }));
  } }],
  stdin: {
    contents: readFileSync(root + 'src/buildings/buildings.js', 'utf8') +
      '\nexport { THREE, LAYERS, T, MIPS, buildAtlasIter };',
    resolveDir: root + 'src/buildings',
  },
  define: { 'import.meta.url': '"https://localhost/src/core/asset-url.js"' },
  nodePaths: [root + 'tools/build/node_modules'],
  globalName: 'walls', bundle: true, minify: true, write: false,
});

const browser = await req('puppeteer-core').launch({ executablePath: CHROME, args: GPU_ARGS });
try {
  const page = await browser.newPage();
  await page.setContent('<canvas id="view"></canvas>');
  await page.addScriptTag({ path: root + 'palermo-data.js' });
  await page.addScriptTag({ content: outputFiles[0].text });
  const report = await page.evaluate(async () => {
    const { THREE, LAYERS, T, MIPS, buildAtlasIter } = walls;
    const canvas = document.getElementById('view');
    const renderer = new THREE.WebGLRenderer({ canvas });
    const gl = renderer.getContext();
    const check = (ok, what) => { if (!ok) throw Error(what); };
    const submit = gl.texSubImage3D.bind(gl);
    // Record the exact painted bytes for each layer. Canvas rasterisation
    // can vary slightly between runs, so compare with the same run's GPU.
    const sums = new Map();
    function checksum(data, start, bytes) {
      let h = 0;
      for (let j = start; j < start + bytes; j++) h = Math.imul(h ^ data[j], 16777619);
      return h;
    }
    gl.texSubImage3D = function (target, level, x, y, from, w, h, count, format, type, data) {
      check(count <= 8 && data.byteLength <= 8 * T * T * 4, 'full atlas upload');
      check(w === T >> level && h === w, 'wrong mip size');
      const bytes = w * w * 4;
      for (let i = 0; i < count; i++) sums.set((from + i) * (MIPS + 1) + level, checksum(data, i * bytes, bytes));
      return submit(...arguments);
    };
    function verify(tex) {
      check(!tex.image.data && !tex.generateMipmaps, 'retained pixels or driver mip generation');
      check(sums.size === LAYERS.length * (MIPS + 1), 'missing levels');
      const fb = gl.createFramebuffer(), pixels = new Uint8Array(T * T * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      const handle = renderer.properties.get(tex).__webglTexture;
      for (let z = 0; z < LAYERS.length; z++) for (let i = 0; i <= MIPS; i++) {
        const w = T >> i;
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, handle, i, z);
        gl.readPixels(0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        check(checksum(pixels, 0, w * w * 4) === sums.get(z * (MIPS + 1) + i), 'bad pixels ' + z + '/' + i);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      check(gl.getError() === gl.NO_ERROR, 'WebGL error');
      sums.clear();
    }
    async function reset() {
      const ext = gl.getExtension('WEBGL_lose_context');
      await new Promise(resolve => {
        canvas.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 100), { once: true });
        canvas.addEventListener('webglcontextrestored', resolve, { once: true });
        ext.loseContext();
      });
      sums.clear();
    }
    for (const path of ['warm', 'no renderer', 'interrupted']) {
      const job = buildAtlasIter(path === 'no renderer' ? undefined : renderer);
      let tex, interrupted = false;
      for (;;) {
        const step = job.next();
        if (step.done) { tex = step.value; break; }
        if (step.value) await step.value;
        if (path === 'interrupted' && !interrupted && sums.size) {
          await reset();
          interrupted = true;
        }
      }
      if (path === 'interrupted') check(interrupted, 'warm-up completed before context loss');
      renderer.initTexture(tex);
      verify(tex);
      if (path === 'warm') {
        await reset();
        renderer.initTexture(tex);
        verify(tex);
      }
      tex.dispose();
      check(gl.getError() === gl.NO_ERROR, 'texture disposal');
    }
    return LAYERS.length + ' layers × ' + (MIPS + 1) + ' levels on warm-up, restore, first draw and interrupted warm-up';
  });
  console.log(report);
} finally {
  await browser.close();
}
