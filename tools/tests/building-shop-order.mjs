// tools/release/withbrowser.sh node tools/tests/building-shop-order.mjs
// Compile the actual material selector in WebGL2. Compare the original group
// hash and the new bay order on the same device (sin varies across GPUs).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: readFileSync(root + 'src/buildings/buildings.js', 'utf8') +
      '\nexport { atlasMaterial, LID, GROUP_SPAN };',
    resolveDir: root + 'src/buildings',
  },
  define: { 'import.meta.url': '"https://localhost/src/core/asset-url.js"' },
  nodePaths: [root + 'tools/build/node_modules'],
  globalName: 'walls', bundle: true, minify: true, write: false,
});
const browser = await req('puppeteer-core').launch({
  executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  await page.addScriptTag({ path: root + 'palermo-data.js' });
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate(() => {
    const { atlasMaterial, LID, GROUP_SPAN } = walls;
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <color_fragment>' };
    atlasMaterial(null, false).onBeforeCompile(shader);
    const source = shader.fragmentShader;
    const select = source.slice(source.indexOf('float lay ='), source.indexOf('vec4 tc ='));
    const hash = source.match(/float bH\([^}]+}/)[0];
    const canvas = document.createElement('canvas');
    const w = canvas.width = 1024, h = canvas.height = GROUP_SPAN.length;
    const gl = canvas.getContext('webgl2', { antialias: false });
    const program = gl.createProgram();
    function attach(type, body) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\n' + body);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    attach(gl.VERTEX_SHADER, `void main() {
      gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.);
    }`);
    attach(gl.FRAGMENT_SHADER, `precision highp float;
      precision highp int;
      uniform vec2 uGrp[64];
      out vec4 result;
      ${hash}
      void main() {
        float vLayer = 200.0 + floor(gl_FragCoord.y);
        vec2 vTileUv = vec2(gl_FragCoord.x, 0.5);
        ${select}
        vec2 original = uGrp[int(vLayer - 200.)];
        float old = floor(bH(floor(vTileUv) * 1.37 + 7.3) * abs(original.y));
        // The suburban group already used the eight-bay ordering.
        if (vLayer == ${LID.g_sub}.0) {
          int i = int(floor(vTileUv.x));
          int b = i >> 3;
          old = float((i * (3 + ((b >> 1) & 2)) + b * 2) & 7);
        }
        result = vec4((lay - original.x) / 255., old / 255., 0., 1.);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.uniform2fv(gl.getUniformLocation(program, 'uGrp[0]'), shader.uniforms.uGrp.value.flatMap(v=>[v.x,v.y]));
    gl.disable(gl.DITHER);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const ordered = [LID.g_sub, LID.g_shops, LID.pwg, LID.og_shop];
    const counts = { pairs: (w - 1)*ordered.length, old: 0, current: 0, other: 0, groups: h - ordered.length };
    const block = new Set();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = (j * w + i) * 4, id = pixels[p];
      if (id >= GROUP_SPAN[j][1]) throw Error('Layer out of range');
      if (!ordered.includes(j+200)) {
        if (id !== pixels[p + 1]) counts.other++;
        continue;
      }
      if (j+200 === LID.g_sub && id !== pixels[p+1]) throw Error('Suburban shop drift');
      if (i && id === pixels[p - 4]) counts.current++;
      if (i && pixels[p + 1] === pixels[p - 3]) counts.old++;
      block.add(id);
      const size = GROUP_SPAN[j][1];
      if ((i+1) % size === 0) {
        if (block.size !== size) throw Error('Missing variant at ' + i);
        block.clear();
      }
    }
    return counts;
  });
  assert.equal(result.current, 0);
  assert.equal(result.other, 0);
  console.log('Shopfront ordering', result);
} finally {
  await browser.close();
}
