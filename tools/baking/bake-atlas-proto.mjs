import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { serializeTexture, deserializeTexture } from '../../src/baking/pdt-format.js';

const WALL_DIR = path.resolve('tools/baking/out/wall-textures');
const OUT_DIR = path.resolve('tools/baking/out/atlas-proto');
const LAYERS = ['w', 'c', 't'];
const S = 512;

const layerSize = S * S * 4;
const stacked = new Uint8Array(layerSize * LAYERS.length);
const layerHashes = [];

for (let i = 0; i < LAYERS.length; i++) {
  const k = LAYERS[i];
  const fileBuf = fs.readFileSync(path.join(WALL_DIR, `wall_${k}.pdt`));
  const ab = fileBuf.buffer.slice(fileBuf.byteOffset, fileBuf.byteOffset + fileBuf.byteLength);
  const tex = deserializeTexture(ab, THREE);
  stacked.set(tex.image.data, i * layerSize);
  layerHashes.push({ kind: k, sha256: createHash('sha256').update(tex.image.data).digest('hex') });
  tex.dispose();
}

const arrBuf = serializeTexture({
  width: S,
  height: S,
  depth: LAYERS.length,
  channels: 4,
  colorSpace: 'srgb',
  levels: stacked,
});

const nodeBuf = Buffer.from(arrBuf);
const gzipBytes = zlib.gzipSync(nodeBuf, { level: 9 }).byteLength;
const brotliBytes = zlib.brotliCompressSync(nodeBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;

// Verify round-trip DataArrayTexture layer integrity
const loaded = deserializeTexture(arrBuf, THREE);
if (!loaded.isDataArrayTexture || loaded.image.depth !== LAYERS.length) {
  throw new Error('DataArrayTexture round-trip failed');
}
for (let i = 0; i < LAYERS.length; i++) {
  const slice = loaded.image.data.subarray(i * layerSize, (i + 1) * layerSize);
  const sha = createHash('sha256').update(slice).digest('hex');
  if (sha !== layerHashes[i].sha256) {
    throw new Error(`Layer ${LAYERS[i]} hash mismatch`);
  }
}
loaded.dispose();

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'wall_array_3.pdt'), nodeBuf);
const manifest = {
  id: 'wall_array_3',
  layers: LAYERS,
  width: S,
  height: S,
  depth: LAYERS.length,
  rawBytes: arrBuf.byteLength,
  gzipBytes,
  brotliBytes,
  layerHashes,
};
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`[atlas-proto] wall_array_3 (${S}x${S}x${LAYERS.length}): raw=${arrBuf.byteLength} B  gz=${gzipBytes} B  br=${brotliBytes} B`);
