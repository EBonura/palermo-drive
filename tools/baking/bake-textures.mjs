import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { serializeTexture, deserializeTexture, PDT_VERSION } from '../../src/baking/pdt-format.js';
import { PILOT_TEXTURES } from './texture-generators.js';

const OUT_DIR = path.resolve('tools/baking/out/textures');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const checkOnly = args.has('--check');
const reportOnly = args.has('--report');
const assetArgIdx = process.argv.indexOf('--asset');
const singleAsset = assetArgIdx !== -1 ? process.argv[assetArgIdx + 1] : null;
const catArgIdx = process.argv.indexOf('--category');
const category = catArgIdx !== -1 ? process.argv[catArgIdx + 1] : 'all';

let targets = Object.values(PILOT_TEXTURES);
if (singleAsset) targets = targets.filter(t => t.id === singleAsset);
else if (category !== 'all') targets = targets.filter(t => t.category === category);

const prevManifest = fs.existsSync(MANIFEST_PATH)
  ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
  : { version: 1, textures: {} };

if (checkOnly) {
  let errors = 0;
  for (const spec of targets) {
    const outFile = path.join(OUT_DIR, `${spec.id}.pdt`);
    const prev = prevManifest.textures[spec.id];
    const expectedSourceHash = createHash('sha256')
      .update(JSON.stringify({ id: spec.id, width: spec.width, height: spec.height, seed: spec.seed, colorSpace: spec.colorSpace, pdtVersion: PDT_VERSION }))
      .digest('hex');

    if (!prev || !fs.existsSync(outFile)) {
      console.error(`[bake-textures --check] MISSING: ${spec.id}`);
      errors++;
      continue;
    }
    if (prev.sourceHash !== expectedSourceHash) {
      console.error(`[bake-textures --check] STALE: ${spec.id}`);
      errors++;
      continue;
    }
    const raw = fs.readFileSync(outFile);
    const actualSha = createHash('sha256').update(raw).digest('hex');
    if (actualSha !== prev.binarySha256) {
      console.error(`[bake-textures --check] CORRUPTED (sha256 mismatch): ${spec.id}`);
      errors++;
      continue;
    }
    try {
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      deserializeTexture(ab, THREE);
    } catch (err) {
      console.error(`[bake-textures --check] CORRUPTED (parse error): ${spec.id}: ${err.message}`);
      errors++;
    }
  }
  if (errors > 0) {
    console.error(`[bake-textures --check] FAILED with ${errors} error(s).`);
    process.exit(1);
  }
  console.log(`[bake-textures --check] OK: ${targets.length} texture(s) verified.`);
  process.exit(0);
}

const nextManifest = { version: 1, textures: { ...prevManifest.textures } };
fs.mkdirSync(OUT_DIR, { recursive: true });

let bakedCount = 0;
let skippedCount = 0;

for (const spec of targets) {
  const srcHash = createHash('sha256')
    .update(JSON.stringify({ id: spec.id, width: spec.width, height: spec.height, seed: spec.seed, colorSpace: spec.colorSpace, pdtVersion: PDT_VERSION }))
    .digest('hex');

  const outFile = path.join(OUT_DIR, `${spec.id}.pdt`);
  const prev = prevManifest.textures[spec.id];
  if (!force && !reportOnly && prev && prev.sourceHash === srcHash && fs.existsSync(outFile)) {
    skippedCount++;
    continue;
  }

  const t0 = performance.now();
  const pixels = spec.generate(spec.seed);
  const genMs = performance.now() - t0;

  const buf = serializeTexture({
    width: spec.width,
    height: spec.height,
    channels: spec.channels,
    colorSpace: spec.colorSpace,
    levels: pixels,
  });

  const roundTrip = deserializeTexture(buf, THREE);
  const rtPixels = roundTrip.image.data;
  if (rtPixels.byteLength !== pixels.byteLength) {
    throw new Error(`[bake-textures] Equivalence check failed for ${spec.id}`);
  }

  const nodeBuf = Buffer.from(buf);
  const gzipBytes = zlib.gzipSync(nodeBuf).byteLength;
  const sha256 = createHash('sha256').update(nodeBuf).digest('hex');
  const pixelSha256 = createHash('sha256').update(pixels).digest('hex');

  if (!reportOnly) {
    fs.writeFileSync(outFile, nodeBuf);
    bakedCount++;
  }

  nextManifest.textures[spec.id] = {
    id: spec.id,
    category: spec.category,
    file: `${spec.id}.pdt`,
    format: 'PDT1',
    width: spec.width,
    height: spec.height,
    channels: spec.channels,
    colorSpace: spec.colorSpace,
    seed: spec.seed,
    sourceHash: srcHash,
    binarySha256: sha256,
    pixelSha256,
    byteLength: buf.byteLength,
    gzipBytes,
    genMs: Number(genMs.toFixed(3)),
  };
}

if (!reportOnly) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2));
}

if (reportOnly) {
  console.log(JSON.stringify(nextManifest, null, 2));
} else {
  console.log(`[bake-textures] baked=${bakedCount}, skipped=${skippedCount}, total=${targets.length}`);
}
