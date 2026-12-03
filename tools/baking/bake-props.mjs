import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { serializeGeometry, deserializeGeometry } from '../../src/baking/pdg-format.js';

const OUT_DIR = path.resolve('tools/baking/out');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');

const PHASE1_PROPS = ['bollard', 'bench', 'bin_big', 'busstop'];
const PHASE2_VEGETATION = ['pine', 'palm_date_a', 'ficus', 'shrub', 'orange'];
const ALL_PILOTS = [...PHASE1_PROPS, ...PHASE2_VEGETATION];

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const checkOnly = args.has('--check');
const reportOnly = args.has('--report');
const assetArgIdx = process.argv.indexOf('--asset');
const singleAsset = assetArgIdx !== -1 ? process.argv[assetArgIdx + 1] : null;
const catArgIdx = process.argv.indexOf('--category');
const category = catArgIdx !== -1 ? process.argv[catArgIdx + 1] : 'all';

const catalog = createFurnitureCatalog(entries);
const builtGeos = new Map();
const color = c => new THREE.Color(c);

catalog.register(createMeshBuilder(THREE), color, (key, geo, appearance) => {
  builtGeos.set(key, { geo, appearance });
});

let targets = ALL_PILOTS;
if (singleAsset) targets = [singleAsset];
else if (category === 'prop') targets = PHASE1_PROPS;
else if (category === 'vegetation') targets = PHASE2_VEGETATION;

const prevManifest = fs.existsSync(MANIFEST_PATH)
  ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
  : { version: 1, assets: {} };

if (checkOnly) {
  let errors = 0;
  for (const id of targets) {
    const outFile = path.join(OUT_DIR, `${id}.pdg`);
    const prev = prevManifest.assets[id];
    const def = catalog.registry.get(id);
    const expectedSourceHash = createHash('sha256').update(JSON.stringify({ id, def, pdgVersion: 1 })).digest('hex');

    if (!prev || !fs.existsSync(outFile)) {
      console.error(`[bake-props --check] MISSING: ${id}`);
      errors++;
      continue;
    }
    if (prev.sourceHash !== expectedSourceHash) {
      console.error(`[bake-props --check] STALE: ${id}`);
      errors++;
      continue;
    }
    const raw = fs.readFileSync(outFile);
    const actualSha = createHash('sha256').update(raw).digest('hex');
    if (actualSha !== prev.binarySha256) {
      console.error(`[bake-props --check] CORRUPTED (sha256 mismatch): ${id}`);
      errors++;
      continue;
    }
    try {
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      deserializeGeometry(ab, THREE);
    } catch (err) {
      console.error(`[bake-props --check] CORRUPTED (parse error): ${id}: ${err.message}`);
      errors++;
    }
  }
  if (errors > 0) {
    console.error(`[bake-props --check] FAILED with ${errors} error(s).`);
    process.exit(1);
  }
  console.log(`[bake-props --check] OK: ${targets.length} asset(s) verified.`);
  process.exit(0);
}

const nextManifest = { version: 1, assets: { ...prevManifest.assets } };
fs.mkdirSync(OUT_DIR, { recursive: true });

let bakedCount = 0;
let skippedCount = 0;

for (const id of targets) {
  const entry = builtGeos.get(id);
  if (!entry) {
    console.warn(`[bake-props] Asset "${id}" not found in catalog, skipping.`);
    continue;
  }
  const { geo, appearance } = entry;
  const def = catalog.registry.get(id);
  const srcHash = createHash('sha256').update(JSON.stringify({ id, def, pdgVersion: 1 })).digest('hex');

  const outFile = path.join(OUT_DIR, `${id}.pdg`);
  const prev = prevManifest.assets[id];
  if (!force && !reportOnly && prev && prev.sourceHash === srcHash && fs.existsSync(outFile)) {
    skippedCount++;
    continue;
  }

  const t0 = performance.now();
  const buf = serializeGeometry(geo);
  const bakeMs = performance.now() - t0;

  const roundTrip = deserializeGeometry(buf, THREE);
  const posCount = geo.attributes.position?.count || 0;
  const rtPosCount = roundTrip.attributes.position?.count || 0;
  if (posCount !== rtPosCount) {
    throw new Error(`[bake-props] Equivalence check failed for ${id}: ${posCount} vs ${rtPosCount}`);
  }

  const nodeBuf = Buffer.from(buf);
  const tGz0 = performance.now();
  const gzBuf = zlib.gzipSync(nodeBuf, { level: 9 });
  const gzCompressMs = performance.now() - tGz0;
  const gzipBytes = gzBuf.byteLength;

  const tBr0 = performance.now();
  const brBuf = zlib.brotliCompressSync(nodeBuf, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  const brCompressMs = performance.now() - tBr0;
  const brotliBytes = brBuf.byteLength;

  const tGzD0 = performance.now();
  const gzBack = zlib.gunzipSync(gzBuf);
  const gzDecompressMs = performance.now() - tGzD0;

  const tBrD0 = performance.now();
  const brBack = zlib.brotliDecompressSync(brBuf);
  const brDecompressMs = performance.now() - tBrD0;

  const sha256 = createHash('sha256').update(nodeBuf).digest('hex');
  if (createHash('sha256').update(gzBack).digest('hex') !== sha256) {
    throw new Error(`[bake-props] gzip round-trip mismatch for ${id}`);
  }
  if (createHash('sha256').update(brBack).digest('hex') !== sha256) {
    throw new Error(`[bake-props] brotli round-trip mismatch for ${id}`);
  }

  const triCount = geo.index ? geo.index.count / 3 : posCount / 3;

  if (!reportOnly) {
    fs.writeFileSync(outFile, nodeBuf);
    fs.writeFileSync(`${outFile}.gz`, gzBuf);
    fs.writeFileSync(`${outFile}.br`, brBuf);
    bakedCount++;
  }

  nextManifest.assets[id] = {
    id,
    category: def.generator === 'vegetation' ? 'vegetation' : 'prop',
    file: `${id}.pdg`,
    format: 'PDG1',
    codec: 'brotli-11 / gzip-9',
    sourceHash: srcHash,
    binarySha256: sha256,
    byteLength: buf.byteLength,
    gzipBytes,
    brotliBytes,
    gzCompressMs: Number(gzCompressMs.toFixed(3)),
    brCompressMs: Number(brCompressMs.toFixed(3)),
    gzDecompressMs: Number(gzDecompressMs.toFixed(3)),
    brDecompressMs: Number(brDecompressMs.toFixed(3)),
    vertexCount: posCount,
    triangleCount: triCount,
    attributes: Object.keys(geo.attributes),
    indexed: !!geo.index,
    material: def.material,
    appearance,
    bakeMs: Number(bakeMs.toFixed(3)),
  };
}

if (!reportOnly) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2));
}

if (reportOnly) {
  console.log(JSON.stringify(nextManifest, null, 2));
} else {
  console.log(`[bake-props] baked=${bakedCount}, skipped=${skippedCount}, total=${targets.length}`);
}
