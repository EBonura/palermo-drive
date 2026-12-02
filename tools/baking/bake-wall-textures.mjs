import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const sharp = createRequire(new URL('../build/package.json', import.meta.url))('sharp');
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import { serializeTexture, deserializeTexture } from '../../src/baking/pdt-format.js';
import * as THREE from '../build/node_modules/three/build/three.module.js';

const OUT_DIR = path.resolve('tools/baking/out/wall-textures');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const KINDS = ['w', 'c', 't', 'd', 'r'];

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const checkOnly = args.has('--check');
const reportOnly = args.has('--report');
const assetArgIdx = process.argv.indexOf('--asset');
const singleAsset = assetArgIdx !== -1 ? process.argv[assetArgIdx + 1] : null;
const targets = singleAsset ? [singleAsset] : KINDS;

const prevManifest = fs.existsSync(MANIFEST_PATH)
  ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
  : { version: 1, source: 'src/wall-paint.js', textures: {} };

const wallPaintSrc = fs.readFileSync(path.resolve('src/wall-paint.js'), 'utf8');
const wallPaintHash = createHash('sha256').update(wallPaintSrc).digest('hex');

if (checkOnly) {
  let errors = 0;
  for (const kind of targets) {
    const outFile = path.join(OUT_DIR, `wall_${kind}.pdt`);
    const prev = prevManifest.textures[kind];
    if (!prev || !fs.existsSync(outFile)) {
      console.error(`[bake-wall-textures --check] MISSING: ${kind}`);
      errors++;
      continue;
    }
    if (prev.sourceHash !== wallPaintHash) {
      console.error(`[bake-wall-textures --check] STALE: ${kind}`);
      errors++;
      continue;
    }
    const raw = fs.readFileSync(outFile);
    const actualSha = createHash('sha256').update(raw).digest('hex');
    if (actualSha !== prev.binarySha256) {
      console.error(`[bake-wall-textures --check] CORRUPTED: ${kind}`);
      errors++;
      continue;
    }
    try {
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      deserializeTexture(ab, THREE);
    } catch (err) {
      console.error(`[bake-wall-textures --check] PARSE ERROR: ${kind}: ${err.message}`);
      errors++;
    }
  }
  if (errors > 0) process.exit(1);
  console.log(`[bake-wall-textures --check] OK: ${targets.length} production wall texture(s) verified.`);
  process.exit(0);
}

const needed = targets.filter(k => {
  const outFile = path.join(OUT_DIR, `wall_${k}.pdt`);
  const prev = prevManifest.textures[k];
  return force || reportOnly || !prev || prev.sourceHash !== wallPaintHash || !fs.existsSync(outFile);
});

if (!needed.length) {
  console.log(`[bake-wall-textures] baked=0, skipped=${targets.length}, total=${targets.length}`);
  process.exit(0);
}

const { server, port } = await startServer(path.resolve('.'));
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const browserVersion = await browser.version();
  const page = await browser.newPage();
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'domcontentloaded' });

  const nextManifest = {
    version: 1,
    source: 'src/wall-paint.js',
    browserVersion,
    platform: `${process.platform}-${process.arch}`,
    textures: { ...prevManifest.textures },
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let bakedCount = 0;
  for (const kind of needed) {
    const res = await page.evaluate(async (k) => {
      const { pixels, seedOf, S, LAYER } = await import('/src/wall-paint.js');
      const seed = seedOf(k);
      const t0 = performance.now();
      const px = pixels(k, seed);
      const genMs = performance.now() - t0;
      return {
        kind: k,
        seed,
        width: S,
        height: S,
        layer: LAYER[k],
        genMs,
        bytes: Array.from(px),
      };
    }, kind);

    const rgba = new Uint8Array(res.bytes);
    const pdtBuf = serializeTexture({
      width: res.width,
      height: res.height,
      channels: 4,
      colorSpace: 'srgb',
      levels: rgba,
    });
    const nodeBuf = Buffer.from(pdtBuf);
    const gzipBytes = zlib.gzipSync(nodeBuf).byteLength;
    const pngOptBytes = (await sharp(Buffer.from(rgba), { raw: { width: res.width, height: res.height, channels: 4 } })
      .png({ compressionLevel: 9, adaptiveFiltering: true, palette: false })
      .toBuffer()).byteLength;
    const webpLosslessBytes = (await sharp(Buffer.from(rgba), { raw: { width: res.width, height: res.height, channels: 4 } })
      .webp({ lossless: true, effort: 6 })
      .toBuffer()).byteLength;

    const sha256 = createHash('sha256').update(nodeBuf).digest('hex');
    const pixelSha256 = createHash('sha256').update(rgba).digest('hex');

    if (!reportOnly) {
      fs.writeFileSync(path.join(OUT_DIR, `wall_${kind}.pdt`), nodeBuf);
      bakedCount++;
    }

    nextManifest.textures[kind] = {
      id: `wall_${kind}`,
      kind,
      source: 'src/wall-paint.js',
      seed: res.seed,
      width: res.width,
      height: res.height,
      channels: 4,
      colorSpace: 'srgb',
      sourceHash: wallPaintHash,
      binarySha256: sha256,
      pixelSha256,
      byteLength: pdtBuf.byteLength,
      gzipBytes,
      pngOptBytes,
      webpLosslessBytes,
      genMs: Number(res.genMs.toFixed(3)),
    };
  }

  if (!reportOnly) {
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2));
  }
  console.log(`[bake-wall-textures] baked=${bakedCount}, skipped=${targets.length - needed.length}, total=${targets.length} (${browserVersion})`);
} finally {
  if (browser) await browser.close();
  server.close();
}
