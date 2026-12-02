import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const files = [
  'tools/build/node_modules/three/examples/jsm/loaders/KTX2Loader.js',
  'tools/build/node_modules/three/examples/jsm/libs/basis/basis_transcoder.js',
  'tools/build/node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm',
];

let totalRaw = 0, totalGz = 0, totalBr = 0;
for (const f of files) {
  const buf = fs.readFileSync(path.resolve(f));
  const gz = zlib.gzipSync(buf, { level: 9 }).byteLength;
  const br = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;
  totalRaw += buf.byteLength;
  totalGz += gz;
  totalBr += br;
  console.log(`[ktx2-cost] ${path.basename(f).padEnd(22)} raw=${buf.byteLength} B  gz=${gz} B  br=${br} B`);
}
console.log(`[ktx2-cost] TOTAL                  raw=${totalRaw} B  gz=${totalGz} B  br=${totalBr} B`);

const { server, port } = await startServer(path.resolve('.'));
const origin = `http://127.0.0.1:${port}`;
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><script type="importmap">{"imports":{"three":"${origin}/tools/build/node_modules/three/build/three.module.js"}}</script>`);
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'domcontentloaded' });
  await page.addScriptTag({ type: 'importmap', content: JSON.stringify({ imports: { three: `${origin}/tools/build/node_modules/three/build/three.module.js` } }) });

  const info = await page.evaluate(async () => {
    const THREE = await import('/tools/build/node_modules/three/build/three.module.js');
    const { KTX2Loader } = await import('/tools/build/node_modules/three/examples/jsm/loaders/KTX2Loader.js');
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas });
    const gl = renderer.getContext();

    const t0 = performance.now();
    const loader = new KTX2Loader()
      .setTranscoderPath('/tools/build/node_modules/three/examples/jsm/libs/basis/')
      .detectSupport(renderer);
    const detectMs = performance.now() - t0;

    const tw0 = performance.now();
    const wasmResp = await fetch('/tools/build/node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm');
    const wasmBuf = await wasmResp.arrayBuffer();
    await WebAssembly.compile(wasmBuf);
    const wasmCompileMs = performance.now() - tw0;

    const exts = {
      s3tc: !!gl.getExtension('WEBGL_compressed_texture_s3tc'),
      bptc: !!gl.getExtension('EXT_texture_compression_bptc'),
      etc: !!gl.getExtension('WEBGL_compressed_texture_etc'),
      astc: !!gl.getExtension('WEBGL_compressed_texture_astc'),
      rgtc: !!gl.getExtension('EXT_texture_compression_rgtc'),
    };
    const cfg = loader.workerConfig;
    loader.dispose();
    renderer.dispose();
    return { detectMs, wasmCompileMs, exts, workerConfig: cfg };
  });

  console.log('[ktx2-gpu]', JSON.stringify(info));
} finally {
  if (browser) await browser.close();
  server.close();
}
