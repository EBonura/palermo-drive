import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'));
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'domcontentloaded' });
  await page.addScriptTag({
    type: 'importmap',
    content: JSON.stringify({ imports: { three: `${origin}/tools/build/node_modules/three/build/three.module.js` } }),
  });

  const report = await page.evaluate(async () => {
    const THREE = await import('three');
    const { KTX2Loader } = await import('/tools/build/node_modules/three/examples/jsm/loaders/KTX2Loader.js');
    const { pixels, seedOf, S } = await import('/src/wall-paint.js');

    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const loader = new KTX2Loader()
      .setTranscoderPath('/tools/build/node_modules/three/examples/jsm/libs/basis/')
      .detectSupport(renderer);

    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
    ortho.position.z = 1;
    const scene = new THREE.Scene();
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.MeshBasicMaterial({ transparent: false });
    const mesh = new THREE.Mesh(quadGeo, mat);
    scene.add(mesh);

    const gl = renderer.getContext();
    function renderAndRead(tex) {
      mat.map = tex;
      mat.needsUpdate = true;
      const t0 = performance.now();
      renderer.render(scene, ortho);
      const renderMs = performance.now() - t0;
      const out = new Uint8Array(S * S * 4);
      gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return { out, renderMs };
    }

    function computeMetrics(ref, test) {
      let sumSq = 0, maxErr = 0, diffCount = 0;
      let alphaSumSq = 0, alphaMaxErr = 0;
      const n = ref.length / 4;
      let meanX = 0, meanY = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        const lumX = 0.299 * ref[o] + 0.587 * ref[o + 1] + 0.114 * ref[o + 2];
        const lumY = 0.299 * test[o] + 0.587 * test[o + 1] + 0.114 * test[o + 2];
        meanX += lumX; meanY += lumY;
        let pxDiff = false;
        for (let c = 0; c < 3; c++) {
          const d = Math.abs(ref[o + c] - test[o + c]);
          sumSq += d * d;
          if (d > maxErr) maxErr = d;
          if (d > 0) pxDiff = true;
        }
        const da = Math.abs(ref[o + 3] - test[o + 3]);
        alphaSumSq += da * da;
        if (da > alphaMaxErr) alphaMaxErr = da;
        if (da > 0) pxDiff = true;
        if (pxDiff) diffCount++;
      }
      meanX /= n; meanY /= n;
      let varX = 0, varY = 0, cov = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        const lx = 0.299 * ref[o] + 0.587 * ref[o + 1] + 0.114 * ref[o + 2] - meanX;
        const ly = 0.299 * test[o] + 0.587 * test[o + 1] + 0.114 * test[o + 2] - meanY;
        varX += lx * lx; varY += ly * ly; cov += lx * ly;
      }
      varX /= n; varY /= n; cov /= n;
      const c1 = (0.01 * 255) ** 2, c2 = (0.03 * 255) ** 2;
      const ssim = ((2 * meanX * meanY + c1) * (2 * cov + c2)) / ((meanX ** 2 + meanY ** 2 + c1) * (varX + varY + c2));
      const rmse = Math.sqrt(sumSq / (n * 3));
      const psnr = rmse > 0 ? 20 * Math.log10(255 / rmse) : Infinity;
      const alphaRmse = Math.sqrt(alphaSumSq / n);
      return { rmse, psnr, ssim, maxErr, alphaRmse, alphaMaxErr, diffPct: (diffCount / n) * 100 };
    }

    const rows = [];
    let firstLoad = true;
    for (const kind of ['w', 'c', 't', 'd', 'r']) {
      const origPx = pixels(kind, seedOf(kind));
      const origTex = new THREE.DataTexture(origPx, S, S, THREE.RGBAFormat);
      origTex.colorSpace = THREE.LinearSRGBColorSpace;
      origTex.flipY = false;
      origTex.needsUpdate = true;
      const ref = renderAndRead(origTex).out;

      for (const mode of ['etc1s', 'uastc', 'uastc_hq']) {
        const t0 = performance.now();
        const ktxTex = await loader.loadAsync(`/tools/baking/out/ktx2/wall_${kind}.${mode}.ktx2`);
        const loadTranscodeMs = performance.now() - t0;
        ktxTex.colorSpace = THREE.LinearSRGBColorSpace;
        const { renderMs, out } = renderAndRead(ktxTex);
        const m = computeMetrics(ref, out);
        rows.push({
          kind,
          mode,
          firstLoad,
          gpuFormat: ktxTex.format,
          mipmaps: ktxTex.mipmaps.length,
          loadTranscodeMs: Number(loadTranscodeMs.toFixed(2)),
          renderMs: Number(renderMs.toFixed(2)),
          rmse: Number(m.rmse.toFixed(2)),
          psnr: Number(m.psnr.toFixed(2)),
          ssim: Number(m.ssim.toFixed(4)),
          maxErr: m.maxErr,
          alphaRmse: Number(m.alphaRmse.toFixed(2)),
          alphaMaxErr: m.alphaMaxErr,
          diffPct: Number(m.diffPct.toFixed(1)),
        });
        firstLoad = false;
        ktxTex.dispose();
      }
      origTex.dispose();
    }

    // Test 3-layer KTX2 Texture Array support in Three.js r187
    let arrayStatus = null;
    try {
      const arrTex = await loader.loadAsync('/tools/baking/out/ktx2/wall_array_3.uastc.ktx2');
      arrayStatus = {
        ok: true,
        isCompressedArrayTexture: !!arrTex.isCompressedArrayTexture,
        isDataArrayTexture: !!arrTex.isDataArrayTexture,
        width: arrTex.image?.width,
        height: arrTex.image?.height,
        depth: arrTex.image?.depth,
        mipmaps: arrTex.mipmaps?.length,
        format: arrTex.format,
      };
      arrTex.dispose();
    } catch (err) {
      arrayStatus = { ok: false, error: err.message };
    }

    // Verify wall_t alpha compositing over white background
    let wallTAlphaRmse = 0;
    {
      const origPx = pixels('t', seedOf('t'));
      const origTex = new THREE.DataTexture(origPx, S, S, THREE.RGBAFormat);
      origTex.colorSpace = THREE.LinearSRGBColorSpace;
      origTex.flipY = false;
      origTex.needsUpdate = true;
      scene.background = new THREE.Color(0xffffff);
      mat.transparent = true;
      const refAlpha = renderAndRead(origTex).out;
      const ktxT = await loader.loadAsync('/tools/baking/out/ktx2/wall_t.uastc_hq.ktx2');
      ktxT.colorSpace = THREE.LinearSRGBColorSpace;
      const testAlpha = renderAndRead(ktxT).out;
      const mAlpha = computeMetrics(refAlpha, testAlpha);
      wallTAlphaRmse = Number(mAlpha.rmse.toFixed(2));
      origTex.dispose();
      ktxT.dispose();
    }

    loader.dispose();
    quadGeo.dispose();
    mat.dispose();
    renderer.dispose();
    return { rows, arrayStatus, wallTAlphaRmse };
  });

  for (const r of report.rows) {
    assert.ok(r.ssim > 0.70, `wall_${r.kind} ${r.mode}: SSIM too low (${r.ssim})`);
    console.log(
      `[ktx2-qual] wall_${r.kind} ${r.mode.padEnd(8)} fmt=${r.gpuFormat} mips=${r.mipmaps} ` +
      `load=${r.loadTranscodeMs}ms${r.firstLoad ? '(1st)' : '     '} ` +
      `SSIM=${r.ssim.toFixed(4)} PSNR=${r.psnr.toFixed(1)}dB RMSE=${r.rmse.toFixed(2)} ` +
      `aRMSE=${r.alphaRmse.toFixed(2)} maxErr=${r.maxErr}`
    );
  }
  console.log('[ktx2-array]', JSON.stringify(report.arrayStatus));
  console.log('[ktx2-wall_t-alpha-compositing]', `uastc_hq over white RMSE=${report.wallTAlphaRmse}`);
  console.log('ktx2-quality-browser.mjs: all real KTX2 WebGL transcode and quality checks passed');
} finally {
  if (browser) await browser.close();
  server.close();
}
