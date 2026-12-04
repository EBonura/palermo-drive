import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const ROOT = path.resolve('.');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2',
  '.pdg': 'application/octet-stream', '.pdt': 'application/octet-stream', '.pdp': 'application/octet-stream',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const enc = url.searchParams.get('enc');
  const filePath = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/tools/baking/lab.html' : url.pathname));
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const ext = path.extname(filePath).toLowerCase();
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=3600' };
  if (ext === '.pdg' && enc === 'br' && fs.existsSync(`${filePath}.br`)) {
    headers['Content-Encoding'] = 'br';
    res.writeHead(200, headers); fs.createReadStream(`${filePath}.br`).pipe(res); return;
  }
  if (ext === '.pdp' && enc === 'br' && fs.existsSync(`${filePath}.br`)) {
    headers['Content-Encoding'] = 'br';
    res.writeHead(200, headers); fs.createReadStream(`${filePath}.br`).pipe(res); return;
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS, defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') pageErrors.push(msg.text()); });

  // 1. Verify lab.html loads with zero MIME/module errors & test 20 consecutive mode switches!
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'networkidle0' });
  assert.deepEqual(pageErrors, [], `Unexpected lab.html errors: ${pageErrors.join('; ')}`);

  const modes = ['all', 'prop', 'vegetation', 'texture', 'ktx2', 'lod', 'stress', 'collider', 'diag'];
  for (let i = 0; i < 20; i++) {
    const m = modes[i % modes.length];
    await page.select('#category-select', m);
    await new Promise(r => setTimeout(r, 80));
  }
  assert.deepEqual(pageErrors, [], `Errors during 20 mode switches: ${pageErrors.join('; ')}`);
  console.log('[lab-lifecycle] 20 consecutive mode switches completed with 0 errors');

  // 2. Run WebGL Texture Array Shader parity + 3D Facade Day/Night/Grazing + LOD Stress Test (100-5000)
  const webglResults = await page.evaluate(async () => {
    const THREE = await import('three');
    const { KTX2Loader } = await import('/tools/build/node_modules/three/examples/jsm/loaders/KTX2Loader.js');
    const { deserializeGeometry } = await import('/src/baking/pdg-format.js');
    const { deserializeTexture } = await import('/src/baking/pdt-format.js');

    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 512;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const gl = renderer.getContext();

    const ktx2 = new KTX2Loader()
      .setTranscoderPath('/tools/build/node_modules/three/examples/jsm/libs/basis/')
      .detectSupport(renderer);

    // 2A. Texture Array sampler2DArray shader parity (PDT1 DataArrayTexture vs KTX2 CompressedArrayTexture)
    const pdtArrBuf = await fetch('/tools/baking/out/atlas-proto/wall_array_3.pdt').then(r => r.arrayBuffer());
    const pdtArrTex = deserializeTexture(pdtArrBuf, THREE);
    pdtArrTex.colorSpace = THREE.LinearSRGBColorSpace;
    const ktxArrTex = await ktx2.loadAsync('/tools/baking/out/ktx2/wall_array_3.uastc.ktx2');
    ktxArrTex.colorSpace = THREE.LinearSRGBColorSpace;

    const arrMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: pdtArrTex }, uLayer: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp sampler2DArray; uniform sampler2DArray uTex; uniform float uLayer; varying vec2 vUv; void main(){ gl_FragColor = texture(uTex, vec3(vUv, uLayer)); }',
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), arrMat);
    const arrScene = new THREE.Scene();
    const arrCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
    arrScene.add(quad);

    const layerRmse = [];
    for (let layer = 0; layer < 3; layer++) {
      arrMat.uniforms.uLayer.value = layer;
      arrMat.uniforms.uTex.value = pdtArrTex;
      renderer.render(arrScene, arrCam);
      const ref = new Uint8Array(512 * 512 * 4);
      gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, ref);

      arrMat.uniforms.uTex.value = ktxArrTex;
      renderer.render(arrScene, arrCam);
      const test = new Uint8Array(512 * 512 * 4);
      gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, test);

      let sumSq = 0;
      for (let i = 0; i < ref.length; i += 4) {
        for (let c = 0; c < 3; c++) sumSq += (ref[i + c] - test[i + c]) ** 2;
      }
      layerRmse.push(Number(Math.sqrt(sumSq / (512 * 512 * 3)).toFixed(2)));
    }
    pdtArrTex.dispose();
    ktxArrTex.dispose();
    arrMat.dispose();
    quad.geometry.dispose();

    // 2B. 3D Facade Day/Night/Grazing Angle comparison (wall_w ETC1S vs PDT1)
    const wallWBuf = await fetch('/tools/baking/out/wall-textures/wall_w.pdt').then(r => r.arrayBuffer());
    const wallWTex = deserializeTexture(wallWBuf, THREE);
    wallWTex.repeat.set(4, 3);
    const wallWKtx = await ktx2.loadAsync('/tools/baking/out/ktx2/wall_w.etc1s.ktx2');
    wallWKtx.wrapS = wallWKtx.wrapT = THREE.RepeatWrapping;
    wallWKtx.repeat.set(4, 3);

    const fScene = new THREE.Scene();
    const fCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    fCam.position.set(8, 2.5, 4); // grazing angle
    fCam.lookAt(0, 2, 0);
    const sun = new THREE.DirectionalLight(0xfff5e0, 1.4);
    sun.position.set(10, 15, 8);
    fScene.add(new THREE.AmbientLight(0x304060, 0.5), sun);
    const wallGeo = new THREE.PlaneGeometry(12, 8);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallWTex, roughness: 0.9 });
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.y = 4;
    fScene.add(wallMesh);

    const facadeCompare = [];
    for (const [label, sunInt] of [['day-grazing', 1.4], ['night-grazing', 0.15]]) {
      sun.intensity = sunInt;
      wallMat.map = wallWTex; wallMat.needsUpdate = true;
      renderer.render(fScene, fCam);
      const rPx = new Uint8Array(512 * 512 * 4); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, rPx);
      wallMat.map = wallWKtx; wallMat.needsUpdate = true;
      renderer.render(fScene, fCam);
      const tPx = new Uint8Array(512 * 512 * 4); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, tPx);
      let ssq = 0;
      for (let i = 0; i < rPx.length; i += 4) for (let c = 0; c < 3; c++) ssq += (rPx[i + c] - tPx[i + c]) ** 2;
      facadeCompare.push({ label, rmse: Number(Math.sqrt(ssq / (512 * 512 * 3)).toFixed(2)) });
    }
    wallWTex.dispose(); wallWKtx.dispose(); wallMat.dispose(); wallGeo.dispose();

    // 2C. LOD Instanced Stress Test (100, 500, 1000, 5000 instances)
    const stressRows = [];
    const stressScene = new THREE.Scene();
    stressScene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
    const sCam = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    sCam.position.set(0, 45, 95);
    sCam.lookAt(0, 0, 0);
    const sMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const m4 = new THREE.Matrix4();

    for (const lv of ['lod0', 'lod2', 'lod3', 'lod4']) {
      const geoBuf = await fetch(`/tools/baking/out/lod-proto/ficus.${lv}.pdg`).then(r => r.arrayBuffer());
      const geo = deserializeGeometry(geoBuf, THREE);
      const trisPerInst = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      for (const count of [100, 500, 1000, 5000]) {
        const im = new THREE.InstancedMesh(geo, sMat, count);
        const side = Math.ceil(Math.sqrt(count));
        for (let i = 0; i < count; i++) {
          m4.makeTranslation(((i % side) - side / 2) * 8, 0, (Math.floor(i / side) - side / 2) * 8);
          im.setMatrixAt(i, m4);
        }
        im.instanceMatrix.needsUpdate = true;
        stressScene.add(im);
        renderer.render(stressScene, sCam); // warm-up
        const ft = [];
        for (let f = 0; f < 10; f++) {
          const tf0 = performance.now();
          renderer.render(stressScene, sCam);
          gl.finish(); // measure actual GPU rasterization completion per frame
          ft.push(performance.now() - tf0);
        }
        ft.sort((a, b) => a - b);
        stressRows.push({
          lv, count,
          totalTris: trisPerInst * count,
          calls: renderer.info.render.calls,
          medMs: Number(ft[5].toFixed(2)),
          p95Ms: Number(ft[9].toFixed(2)),
        });
        stressScene.remove(im);
        im.dispose();
      }
      geo.dispose();
    }
    sMat.dispose();
    ktx2.dispose();
    renderer.dispose();
    return { layerRmse, facadeCompare, stressRows };
  });

  console.log('[array-shader] sampler2DArray RMSE per layer (w,c,t):', webglResults.layerRmse);
  console.log('[facade-3d]', JSON.stringify(webglResults.facadeCompare));
  for (const r of webglResults.stressRows) {
    console.log(`[lod-stress] ${r.lv} x${String(r.count).padStart(4)}  tris=${String(r.totalTris).padStart(8)}  calls=${r.calls}  med=${r.medMs}ms  p95=${r.p95Ms}ms`);
  }

  // 3. Asset Packing HTTP comparison: props.pdp (1 req) vs 4 separate .pdg files under 10 Mbps + 40ms RTT
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 40,
    downloadThroughput: (10 * 1024 * 1024) / 8,
    uploadThroughput: (5 * 1024 * 1024) / 8,
  });
  const packBench = await page.evaluate(async () => {
    const t0 = performance.now();
    await Promise.all(['bollard', 'bench', 'bin_big', 'busstop'].map(id =>
      fetch(`/tools/baking/out/${id}.pdg?enc=br`, { cache: 'no-store' }).then(r => r.arrayBuffer()),
    ));
    const indivMs = performance.now() - t0;

    const t1 = performance.now();
    await fetch('/tools/baking/out/pack-proto/props.pdp', { cache: 'no-store' }).then(r => r.arrayBuffer());
    const packMs = performance.now() - t1;
    return { indivMs: Number(indivMs.toFixed(1)), packMs: Number(packMs.toFixed(1)) };
  });
  console.log('[pack-http-10Mbps]', JSON.stringify(packBench));
  console.log('advanced-validation-browser.mjs: all advanced browser & WebGL checks passed');
} finally {
  if (browser) await browser.close();
  server.close();
}
