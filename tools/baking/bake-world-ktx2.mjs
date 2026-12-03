import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const require = createRequire(import.meta.url);
const createKtx = require('./bin/libktx/libktx.js');

const OUT_DIR = path.resolve('tools/baking/out/ktx2');
const MANIFEST_PATH = path.join(OUT_DIR, 'world-manifest.json');
const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const onlyWalls = args.has('--walls');
const onlyBuildings = args.has('--buildings');

// Linear-light sRGB 2x2 mipmap generator (identical math to src/atlas-task.js)
const S2L = new Float32Array(256);
const L2S = new Uint8Array(4096);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  S2L[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
for (let i = 0; i < 4096; i++) {
  const l = i / 4095;
  const c = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  L2S[i] = Math.round(255 * c);
}

function generateSrgbMips(base, width, height) {
  const levels = [{ data: base, width, height }];
  let cw = width, ch = height, prev = base;
  while (cw > 1 || ch > 1) {
    const nw = Math.max(1, cw >> 1);
    const nh = Math.max(1, ch >> 1);
    const next = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      const sy = Math.min(ch - 1, y * 2);
      const sy1 = Math.min(ch - 1, sy + 1);
      for (let x = 0; x < nw; x++) {
        const sx = Math.min(cw - 1, x * 2);
        const sx1 = Math.min(cw - 1, sx + 1);
        const a = (sy * cw + sx) * 4;
        const b = (sy * cw + sx1) * 4;
        const c = (sy1 * cw + sx) * 4;
        const d = (sy1 * cw + sx1) * 4;
        const o = (y * nw + x) * 4;
        next[o] = L2S[Math.round((S2L[prev[a]] + S2L[prev[b]] + S2L[prev[c]] + S2L[prev[d]]) * 1023.75)];
        next[o + 1] = L2S[Math.round((S2L[prev[a + 1]] + S2L[prev[b + 1]] + S2L[prev[c + 1]] + S2L[prev[d + 1]]) * 1023.75)];
        next[o + 2] = L2S[Math.round((S2L[prev[a + 2]] + S2L[prev[b + 2]] + S2L[prev[c + 2]] + S2L[prev[d + 2]]) * 1023.75)];
        next[o + 3] = (prev[a + 3] + prev[b + 3] + prev[c + 3] + prev[d + 3] + 2) >> 2;
      }
    }
    levels.push({ data: next, width: nw, height: nh });
    cw = nw; ch = nh; prev = next;
  }
  return levels;
}

function encodeKtx2Array(ktx, layersMips, { mode, width, height }) {
  const numLayers = layersMips.length;
  const numLevels = layersMips[0].length;
  const ci = new ktx.textureCreateInfo();
  ci.vkFormat = ktx.VkFormat.R8G8B8A8_SRGB;
  ci.baseWidth = width;
  ci.baseHeight = height;
  ci.baseDepth = 1;
  ci.numDimensions = 2;
  ci.numLevels = numLevels;
  ci.numLayers = numLayers;
  ci.numFaces = 1;
  ci.isArray = numLayers > 1;
  ci.generateMipmaps = false;

  const tex = new ktx.texture(ci, ktx.TextureCreateStorageEnum.ALLOC_STORAGE);
  try {
    for (let layer = 0; layer < numLayers; layer++) {
      for (let lv = 0; lv < numLevels; lv++) {
        const err = tex.setImageFromMemory(lv, layer, 0, layersMips[layer][lv].data);
        if (err !== ktx.ErrorCode.SUCCESS) throw new Error(`setImageFromMemory(l=${layer}, mip=${lv}) failed: ${err}`);
      }
    }
    const bp = new ktx.basisParams();
    bp.threadCount = 1;
    if (mode === 'etc1s') {
      bp.uastc = false;
      bp.compressionLevel = 2;
      bp.qualityLevel = 192;
    } else {
      bp.uastc = true;
      bp.uastcFlags = 2;
      bp.uastcRDO = true;
      bp.uastcRDOQualityScalar = 1.0;
    }

    const t0 = performance.now();
    const rc = tex.compressBasis(bp);
    if (rc !== ktx.ErrorCode.SUCCESS) throw new Error(`compressBasis(${mode}) failed: ${rc}`);
    if (mode !== 'etc1s') {
      const zrc = tex.deflateZstd(18);
      if (zrc !== ktx.ErrorCode.SUCCESS) throw new Error(`deflateZstd failed: ${zrc}`);
    }
    const encodeMs = performance.now() - t0;
    const mem = tex.writeToMemory();
    return { bytes: new Uint8Array(mem), encodeMs };
  } finally {
    tex.delete();
  }
}

function hashFiles(paths) {
  const h = createHash('sha256');
  for (const p of paths) h.update(fs.readFileSync(path.resolve(p)));
  return h.digest('hex');
}

const wallSrcHash = hashFiles(['src/wall-paint.js']);
const bldgSrcHash = hashFiles(['src/atlas-layers.js', 'src/hero-facades.js', 'src/atlas-task.js']);

fs.mkdirSync(OUT_DIR, { recursive: true });
const manifest = fs.existsSync(MANIFEST_PATH)
  ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
  : { version: 1, encoder: 'Khronos KTX-Software v4.4.2 (Web-libktx WASM)', arrays: {} };

const doWalls = onlyWalls || (!onlyWalls && !onlyBuildings);
const doBuildings = onlyBuildings || (!onlyWalls && !onlyBuildings);

const prevWall = manifest.arrays.wall_array_13;
const prevBldg = manifest.arrays.buildings_atlas_239;
const needWalls = doWalls && (force || !prevWall || prevWall.sourceHash !== wallSrcHash || !fs.existsSync(path.join(OUT_DIR, 'wall_array_13.uastc.ktx2')) || !fs.existsSync(path.join(OUT_DIR, 'wall_array_13.etc1s.ktx2')));
const needBuildings = doBuildings && (force || !prevBldg || prevBldg.sourceHash !== bldgSrcHash || !fs.existsSync(path.join(OUT_DIR, 'buildings_atlas_239.uastc.ktx2')) || !fs.existsSync(path.join(OUT_DIR, 'buildings_atlas_239.etc1s.ktx2')));

if (!needWalls && !needBuildings) {
  console.log('[bake-world-ktx2] up-to-date (0 baked)');
  process.exit(0);
}

const ktx = await createKtx();
const { server, port } = await startServer(path.resolve('.'));
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'domcontentloaded' });

  if (needWalls) {
    console.log('[bake-world-ktx2] capturing 13 wall layers (512x512)...');
    const wallKinds = await page.evaluate(async () => {
      const { KINDS, seedOf, pixels, S } = await import('/src/wall-paint.js');
      const toB64 = (u8) => {
        let bin = '';
        for (let i = 0; i < u8.length; i += 0x8000) {
          bin += String.fromCharCode(...u8.subarray(i, Math.min(u8.length, i + 0x8000)));
        }
        return btoa(bin);
      };
      return KINDS.map((k) => ({ kind: k, width: S, b64: toB64(pixels(k, seedOf(k))) }));
    });
    const layersMips = wallKinds.map((item) => {
      const raw = new Uint8Array(Buffer.from(item.b64, 'base64'));
      return generateSrgbMips(raw, 512, 512);
    });
    const entry = { width: 512, height: 512, layers: layersMips.length, mipLevels: layersMips[0].length, sourceHash: wallSrcHash, variants: {} };
    for (const mode of ['etc1s', 'uastc']) {
      const { bytes, encodeMs } = encodeKtx2Array(ktx, layersMips, { mode, width: 512, height: 512 });
      const file = `wall_array_13.${mode}.ktx2`;
      fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(bytes));
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      entry.variants[mode] = { file, bytes: bytes.byteLength, encodeMs: +encodeMs.toFixed(1), sha256 };
      console.log(`[bake-world-ktx2] ${file}: ${bytes.byteLength} B (${encodeMs.toFixed(0)} ms)`);
    }
    manifest.arrays.wall_array_13 = entry;
  }

  if (needBuildings) {
    console.log('[bake-world-ktx2] capturing 239 building atlas layers (256x256, flipped bottom-up)...');
    const totalLayers = await page.evaluate(async () => {
      const { LAYERS } = await import('/src/atlas-layers.js');
      const { flipInto } = await import('/src/atlas-task.js');
      window.__bakeBldg = { LAYERS, flipInto };
      return LAYERS.length;
    });
    const layersMips = [];
    const CHUNK = 16;
    for (let from = 0; from < totalLayers; from += CHUNK) {
      const to = Math.min(totalLayers, from + CHUNK);
      const batch = await page.evaluate(({ from, to }) => {
        return import('/src/atlas-layers.js').then(({ T, paintLayer }) => {
          if (!window.__bakeCv) {
            const cv = document.createElement('canvas');
            cv.width = cv.height = T;
            const g = cv.getContext('2d', { willReadFrequently: true });
            for (let i = 0; i < 6; i++) { g.fillRect(0, 0, T, T); g.getImageData(0, 0, T, T); }
            window.__bakeCv = g;
          }
          const g = window.__bakeCv;
          const out = [];
          const flipped = new Uint8Array(T * T * 4);
          const toB64 = (u8) => {
            let bin = '';
            for (let i = 0; i < u8.length; i += 0x8000) {
              bin += String.fromCharCode(...u8.subarray(i, Math.min(u8.length, i + 0x8000)));
            }
            return btoa(bin);
          };
          for (let i = from; i < to; i++) {
            paintLayer(g, i);
            window.__bakeBldg.flipInto(flipped, g.getImageData(0, 0, T, T).data, 0);
            out.push(toB64(flipped));
          }
          return out;
        });
      }, { from, to });
      for (const b64 of batch) {
        const raw = new Uint8Array(Buffer.from(b64, 'base64'));
        layersMips.push(generateSrgbMips(raw, 256, 256));
      }
    }
    const entry = { width: 256, height: 256, layers: layersMips.length, mipLevels: layersMips[0].length, sourceHash: bldgSrcHash, variants: {} };
    for (const mode of ['etc1s', 'uastc']) {
      const { bytes, encodeMs } = encodeKtx2Array(ktx, layersMips, { mode, width: 256, height: 256 });
      const file = `buildings_atlas_239.${mode}.ktx2`;
      fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(bytes));
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      entry.variants[mode] = { file, bytes: bytes.byteLength, encodeMs: +encodeMs.toFixed(1), sha256 };
      console.log(`[bake-world-ktx2] ${file}: ${bytes.byteLength} B (${encodeMs.toFixed(0)} ms)`);
    }
    manifest.arrays.buildings_atlas_239 = entry;
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
} finally {
  if (browser) await browser.close();
  server.close();
}
