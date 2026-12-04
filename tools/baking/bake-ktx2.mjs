import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { deserializeTexture } from '../../src/baking/pdt-format.js';

const require = createRequire(import.meta.url);
const createKtx = require('./bin/libktx/libktx.js');

const WALL_DIR = path.resolve('tools/baking/out/wall-textures');
const OUT_DIR = path.resolve('tools/baking/out/ktx2');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const KINDS = ['w', 'c', 't', 'd', 'r'];

function generateMipmapsRGBA(base, w, h) {
  const levels = [{ data: base, width: w, height: h }];
  let cw = w, ch = h, prev = base;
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
        const i00 = (sy * cw + sx) * 4;
        const i10 = (sy * cw + sx1) * 4;
        const i01 = (sy1 * cw + sx) * 4;
        const i11 = (sy1 * cw + sx1) * 4;
        const o = (y * nw + x) * 4;
        for (let c = 0; c < 4; c++) {
          next[o + c] = (prev[i00 + c] + prev[i10 + c] + prev[i01 + c] + prev[i11 + c] + 2) >> 2;
        }
      }
    }
    levels.push({ data: next, width: nw, height: nh });
    cw = nw; ch = nh; prev = next;
  }
  return levels;
}

function encodeKtx2(ktx, layersMips, { mode, width, height }) {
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
        if (err !== ktx.ErrorCode.SUCCESS) throw new Error(`setImageFromMemory failed: ${err}`);
      }
    }
    const bp = new ktx.basisParams();
    bp.threadCount = 1;
    if (mode === 'etc1s') {
      bp.uastc = false;
      bp.compressionLevel = 2;
      bp.qualityLevel = 192;
    } else if (mode === 'uastc') {
      bp.uastc = true;
      bp.uastcFlags = 2;
      bp.uastcRDO = true;
      bp.uastcRDOQualityScalar = 1.0;
    } else {
      bp.uastc = true;
      bp.uastcFlags = 3;
      bp.uastcRDO = false;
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
    const bytes = new Uint8Array(mem); // copy out of Emscripten heap before delete()
    return { bytes, encodeMs };
  } finally {
    tex.delete();
  }
}

const ktx = await createKtx();
fs.mkdirSync(OUT_DIR, { recursive: true });
const manifest = {
  version: 1,
  encoder: 'Khronos KTX-Software v4.4.2 (Web-libktx WASM)',
  license: 'Apache-2.0',
  textures: {},
};

const arrayLayers = [];

for (const kind of KINDS) {
  const pdtRaw = fs.readFileSync(path.join(WALL_DIR, `wall_${kind}.pdt`));
  const tex = deserializeTexture(pdtRaw.buffer.slice(pdtRaw.byteOffset, pdtRaw.byteOffset + pdtRaw.byteLength), THREE);
  const w = tex.image.width, h = tex.image.height;
  const mips = generateMipmapsRGBA(tex.image.data, w, h);
  tex.dispose();

  if (['w', 'c', 't'].includes(kind)) arrayLayers.push(mips);

  manifest.textures[kind] = { width: w, height: h, mipLevels: mips.length, variants: {} };

  for (const mode of ['etc1s', 'uastc', 'uastc_hq']) {
    const { bytes, encodeMs } = encodeKtx2(ktx, [mips], { mode, width: w, height: h });
    const file = `wall_${kind}.${mode}.ktx2`;
    fs.writeFileSync(path.join(OUT_DIR, file), bytes);
    const gzBytes = zlib.gzipSync(bytes, { level: 9 }).byteLength;
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    manifest.textures[kind].variants[mode] = {
      file,
      byteLength: bytes.byteLength,
      gzipBytes: gzBytes,
      encodeMs: Number(encodeMs.toFixed(1)),
      sha256,
    };
  }
  const v = manifest.textures[kind].variants;
  console.log(
    `[bake-ktx2] wall_${kind}: etc1s=${v.etc1s.byteLength}B (${v.etc1s.encodeMs}ms)  ` +
    `uastc=${v.uastc.byteLength}B (${v.uastc.encodeMs}ms)  ` +
    `uastc_hq=${v.uastc_hq.byteLength}B (${v.uastc_hq.encodeMs}ms)`
  );
}

// Phase B: Encode 3-layer KTX2 Texture Array (w, c, t) in UASTC+Zstd
{
  const { bytes, encodeMs } = encodeKtx2(ktx, arrayLayers, { mode: 'uastc', width: 512, height: 512 });
  const file = 'wall_array_3.uastc.ktx2';
  fs.writeFileSync(path.join(OUT_DIR, file), bytes);
  manifest.arrayProto = {
    file,
    layers: ['w', 'c', 't'],
    width: 512,
    height: 512,
    mipLevels: arrayLayers[0].length,
    byteLength: bytes.byteLength,
    encodeMs: Number(encodeMs.toFixed(1)),
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  console.log(`[bake-ktx2] wall_array_3.uastc.ktx2: ${bytes.byteLength}B (${encodeMs.toFixed(1)}ms)`);
}

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
