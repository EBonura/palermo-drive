import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { vegetationGeometry } from '../../src/props/vegetation-geometry.js';
import { PrimitiveModelBuilder } from '../../src/geometry/primitive-model.js';
import { CompositionModelBuilder } from '../../src/geometry/composition-model.js';
import { serializeGeometry, deserializeGeometry } from '../../src/baking/pdg-format.js';
import { serializeTexture, deserializeTexture } from '../../src/baking/pdt-format.js';
import { PILOT_TEXTURES } from '../baking/texture-generators.js';

const sha256 = (arr) => createHash('sha256')
  .update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
  .digest('hex');

const catalog = createFurnitureCatalog(entries);
const builtGeos = new Map();
const mb = createMeshBuilder(THREE);
const colorFn = c => new THREE.Color(c);
catalog.register(mb, colorFn, (k, g) => builtGeos.set(k, g));

const PHASE1_PROPS = ['bollard', 'bench', 'bin_big', 'busstop'];
const PHASE2_VEG = ['pine', 'palm_date_a', 'ficus', 'shrub', 'orange'];
const ALL_PILOT = [...PHASE1_PROPS, ...PHASE2_VEG];

// 1. Byte-for-byte SHA-256 equivalence for all 9 pilot assets
for (const id of ALL_PILOT) {
  const orig = builtGeos.get(id);
  assert.ok(orig, `Missing pilot asset ${id}`);
  orig.computeBoundingBox();
  orig.computeBoundingSphere();

  const buf = serializeGeometry(orig);
  const loaded = deserializeGeometry(buf, THREE);

  assert.deepEqual(Object.keys(loaded.attributes), Object.keys(orig.attributes), `${id}: attribute keys`);
  for (const [name, attr] of Object.entries(orig.attributes)) {
    const lAttr = loaded.attributes[name];
    assert.equal(lAttr.array.constructor, attr.array.constructor, `${id}.${name}: type`);
    assert.equal(lAttr.itemSize, attr.itemSize, `${id}.${name}: itemSize`);
    assert.equal(lAttr.normalized, attr.normalized, `${id}.${name}: normalized`);
    assert.equal(sha256(lAttr.array), sha256(attr.array), `${id}.${name}: SHA-256`);
  }

  if (orig.index) {
    assert.ok(loaded.index, `${id}: missing index`);
    assert.equal(sha256(loaded.index.array), sha256(orig.index.array), `${id}: index SHA-256`);
  } else {
    assert.equal(loaded.index, null, `${id}: unexpected index`);
  }

  assert.deepEqual(loaded.groups, orig.groups, `${id}: groups`);
  assert.deepEqual(loaded.drawRange, orig.drawRange, `${id}: drawRange`);
}

// 2. Error handling: truncated, invalid magic, unsupported version
assert.throws(() => deserializeGeometry(new ArrayBuffer(16), THREE), /too small/);
{
  const badMagic = new ArrayBuffer(80);
  new DataView(badMagic).setUint32(0, 0x12345678, true);
  assert.throws(() => deserializeGeometry(badMagic, THREE), /invalid magic/);
}
{
  const badVer = new ArrayBuffer(80);
  const dv = new DataView(badVer);
  dv.setUint32(0, 0x31474450, true);
  dv.setUint32(4, 99, true);
  assert.throws(() => deserializeGeometry(badVer, THREE), /unsupported version/);
}

// 3. --check CLI verification (clean pass)
execFileSync('node', ['tools/baking/bake-props.mjs', '--check'], { stdio: 'pipe' });

// 4. Paired alternating benchmark: fresh procedural generation vs PDG1 deserialization
const primitives = new PrimitiveModelBuilder(mb, colorFn);
const composer = new CompositionModelBuilder(mb, colorFn, catalog.registry);

function generateFreshProcedural(id) {
  const asset = catalog.registry.get(id);
  if (asset.generator === 'vegetation') return vegetationGeometry(THREE, { ...asset.geometry });
  if (asset.generator === 'primitive' && asset.parameters === undefined) {
    return new PrimitiveModelBuilder(mb, colorFn).build(asset.id, [...asset.geometry]).geo();
  }
  return new CompositionModelBuilder(mb, colorFn, catalog.registry).build(asset).batches[0].geometry;
}

const WARMUP = 15;
const ITER = 80;
const pct = (a, b) => a > 0 ? (((a - b) / a) * 100).toFixed(1) : '0.0';

for (const id of ALL_PILOT) {
  const pdgPath = path.resolve(`tools/baking/out/${id}.pdg`);
  const fileBuf = fs.readFileSync(pdgPath);
  const gzipBytes = zlib.gzipSync(fileBuf).byteLength;
  const arrBuf = fileBuf.buffer.slice(fileBuf.byteOffset, fileBuf.byteOffset + fileBuf.byteLength);

  // Warm-up
  for (let i = 0; i < WARMUP; i++) {
    generateFreshProcedural(id).dispose();
    deserializeGeometry(arrBuf, THREE).dispose();
  }

  const procTimes = [];
  const pdgTimes = [];
  for (let i = 0; i < ITER; i++) {
    if (i % 2 === 0) {
      const t0 = performance.now();
      const g = generateFreshProcedural(id);
      procTimes.push(performance.now() - t0);
      g.dispose();

      const t1 = performance.now();
      const d = deserializeGeometry(arrBuf, THREE);
      pdgTimes.push(performance.now() - t1);
      d.dispose();
    } else {
      const t1 = performance.now();
      const d = deserializeGeometry(arrBuf, THREE);
      pdgTimes.push(performance.now() - t1);
      d.dispose();

      const t0 = performance.now();
      const g = generateFreshProcedural(id);
      procTimes.push(performance.now() - t0);
      g.dispose();
    }
  }

  procTimes.sort((a, b) => a - b);
  pdgTimes.sort((a, b) => a - b);
  const pMed = procTimes[Math.floor(ITER * 0.5)];
  const p95 = procTimes[Math.floor(ITER * 0.95)];
  const dMed = pdgTimes[Math.floor(ITER * 0.5)];
  const d95 = pdgTimes[Math.floor(ITER * 0.95)];
  const speedup = dMed > 0 ? (pMed / dMed).toFixed(1) : 'inf';
  console.log(
    `[paired-bench] ${id.padEnd(12)} raw=${String(arrBuf.byteLength).padStart(6)} B  gz=${String(gzipBytes).padStart(6)} B  ` +
    `proc=${pMed.toFixed(4)}ms (p95 ${p95.toFixed(4)}ms)  pdg=${dMed.toFixed(4)}ms (p95 ${d95.toFixed(4)}ms)  ` +
    `saved=${pct(pMed, dMed)}%  speedup=${speedup}x`
  );
}

console.log('asset-baking.mjs: all Phase 1 & 2 geometry checks passed');

// ---- Phase 3: Lossless Texture Baking (PDT1) ----
execFileSync('node', ['tools/baking/bake-textures.mjs', '--check'], { stdio: 'pipe' });

// Error handling for PDT1
assert.throws(() => deserializeTexture(new ArrayBuffer(12), THREE), /too small/);
{
  const badMagic = new ArrayBuffer(72);
  new DataView(badMagic).setUint32(0, 0x12345678, true);
  assert.throws(() => deserializeTexture(badMagic, THREE), /invalid magic/);
}

// Minimal zero-dependency RGBA8 PNG encoder for lossless size comparison
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePngRGBA(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter type 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Mipmap chain + RG8/R8 + DataArrayTexture + repeat/offset/rotation/channel round-trip check
{
  const lvl0 = new Uint8Array(4 * 4 * 4).fill(200);
  const lvl1 = new Uint8Array(2 * 2 * 4).fill(150);
  const lvl2 = new Uint8Array(1 * 1 * 4).fill(100);
  const mipBuf = serializeTexture({
    width: 4, height: 4,
    repeat: [2, 3], offset: [0.25, 0.5], rotation: 0.5, channel: 1,
    levels: [lvl0, lvl1, lvl2],
  });
  const mipTex = deserializeTexture(mipBuf, THREE);
  assert.equal(mipTex.mipmaps.length, 3, 'mipmap chain length');
  assert.equal(mipTex.mipmaps[1].width, 2);
  assert.equal(mipTex.mipmaps[2].data[0], 100);
  assert.equal(mipTex.repeat.x, 2);
  assert.equal(mipTex.repeat.y, 3);
  assert.equal(mipTex.offset.x, 0.25);
  assert.equal(mipTex.offset.y, 0.5);
  assert.equal(mipTex.rotation, 0.5);
  assert.equal(mipTex.channel, 1);
  mipTex.dispose();

  // RG8 & R8
  const rgBuf = serializeTexture({ width: 2, height: 2, channels: 2, colorSpace: 'linear', levels: new Uint8Array(2 * 2 * 2).fill(42) });
  const rgTex = deserializeTexture(rgBuf, THREE);
  assert.equal(rgTex.format, THREE.RGFormat);
  rgTex.dispose();

  const rBuf = serializeTexture({ width: 2, height: 2, channels: 1, colorSpace: 'linear', levels: new Uint8Array(2 * 2).fill(77) });
  const rTex = deserializeTexture(rBuf, THREE);
  assert.equal(rTex.format, THREE.RedFormat);
  rTex.dispose();

  // DataArrayTexture (depth = 2)
  const arrBuf = serializeTexture({ width: 2, height: 2, depth: 2, channels: 4, levels: new Uint8Array(2 * 2 * 2 * 4).fill(99) });
  const arrTex = deserializeTexture(arrBuf, THREE);
  assert.equal(arrTex.isDataArrayTexture, true);
  assert.equal(arrTex.image.depth, 2);
  arrTex.dispose();

  // Backwards compatibility: PDT1 v1 (48-byte header)
  const v1Buf = new ArrayBuffer(48 + 4 + 2 * 2 * 4);
  const v1View = new DataView(v1Buf);
  v1View.setUint32(0, 0x31544450, true); // 'PDT1'
  v1View.setUint32(4, 1, true);          // version 1
  v1View.setUint32(8, 1, true);          // srgb
  v1View.setUint32(12, 2, true);         // width
  v1View.setUint32(16, 2, true);         // height
  v1View.setUint16(20, 1, true);         // depth
  v1View.setUint8(22, 4);                // channels
  v1View.setUint8(23, 1);                // mipCount
  v1View.setUint32(24, 1000, true);      // wrapS
  v1View.setUint32(28, 1000, true);      // wrapT
  v1View.setUint32(32, 1008, true);      // minFilter
  v1View.setUint32(36, 1006, true);      // magFilter
  v1View.setFloat32(40, 1, true);        // anisotropy
  v1View.setUint32(48, 16, true);        // mip0 byteLen at offset 48!
  new Uint8Array(v1Buf, 52, 16).fill(123);
  const v1Tex = deserializeTexture(v1Buf, THREE);
  assert.equal(v1Tex.image.width, 2);
  assert.equal(v1Tex.image.data[0], 123);
  v1Tex.dispose();
}

for (const spec of Object.values(PILOT_TEXTURES)) {
  const pdtPath = path.resolve(`tools/baking/out/textures/${spec.id}.pdt`);
  const fileBuf = fs.readFileSync(pdtPath);
  const gzipBytes = zlib.gzipSync(fileBuf).byteLength;
  const arrBuf = fileBuf.buffer.slice(fileBuf.byteOffset, fileBuf.byteOffset + fileBuf.byteLength);

  // Pixel-by-pixel RGBA SHA-256 equivalence
  const origPixels = spec.generate(spec.seed);
  const pngBytes = encodePngRGBA(spec.width, spec.height, origPixels).byteLength;
  const loadedTex = deserializeTexture(arrBuf, THREE);
  assert.equal(loadedTex.image.width, spec.width, `${spec.id}: width`);
  assert.equal(loadedTex.image.height, spec.height, `${spec.id}: height`);
  assert.equal(
    loadedTex.colorSpace,
    spec.colorSpace === 'srgb' ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    `${spec.id}: colorSpace`,
  );
  assert.equal(sha256(loadedTex.image.data), sha256(origPixels), `${spec.id}: RGBA SHA-256`);
  loadedTex.dispose();

  // Warm-up + paired alternating benchmark
  for (let i = 0; i < 10; i++) {
    spec.generate(spec.seed);
    deserializeTexture(arrBuf, THREE).dispose();
  }
  const genTimes = [];
  const pdtTimes = [];
  for (let i = 0; i < 60; i++) {
    if (i % 2 === 0) {
      const t0 = performance.now();
      spec.generate(spec.seed);
      genTimes.push(performance.now() - t0);

      const t1 = performance.now();
      const tx = deserializeTexture(arrBuf, THREE);
      pdtTimes.push(performance.now() - t1);
      tx.dispose();
    } else {
      const t1 = performance.now();
      const tx = deserializeTexture(arrBuf, THREE);
      pdtTimes.push(performance.now() - t1);
      tx.dispose();

      const t0 = performance.now();
      spec.generate(spec.seed);
      genTimes.push(performance.now() - t0);
    }
  }
  genTimes.sort((a, b) => a - b);
  pdtTimes.sort((a, b) => a - b);
  const gMed = genTimes[30];
  const dMed = pdtTimes[30];
  const speedup = dMed > 0 ? (gMed / dMed).toFixed(1) : 'inf';
  console.log(
    `[tex-bench] ${spec.id.padEnd(22)} ${spec.width}x${spec.height}  raw=${String(arrBuf.byteLength).padStart(7)} B  ` +
    `gz=${String(gzipBytes).padStart(7)} B  png=${String(pngBytes).padStart(7)} B  proc=${gMed.toFixed(4)}ms  pdt=${dMed.toFixed(4)}ms  speedup=${speedup}x`
  );
}

console.log('asset-baking.mjs: all Phase 1, 2, and 3 checks passed');

// ---- Phase 4: Lossless Geometry Compression (gzip-9, Brotli-11, Reversible Byte-Shuffle + Brotli-11) ----
function shuffle4(u8) {
  const n = u8.length;
  const out = new Uint8Array(n);
  const blocks = Math.floor(n / 4);
  for (let i = 0; i < blocks; i++) {
    const b = i * 4;
    out[i] = u8[b];
    out[blocks + i] = u8[b + 1];
    out[blocks * 2 + i] = u8[b + 2];
    out[blocks * 3 + i] = u8[b + 3];
  }
  for (let i = blocks * 4; i < n; i++) out[i] = u8[i];
  return out;
}
function unshuffle4(u8) {
  const n = u8.length;
  const out = new Uint8Array(n);
  const blocks = Math.floor(n / 4);
  for (let i = 0; i < blocks; i++) {
    const b = i * 4;
    out[b] = u8[i];
    out[b + 1] = u8[blocks + i];
    out[b + 2] = u8[blocks * 2 + i];
    out[b + 3] = u8[blocks * 3 + i];
  }
  for (let i = blocks * 4; i < n; i++) out[i] = u8[i];
  return out;
}

// Guard against invalid declared sizes, oversized counts, and out-of-range indices in PDG1
{
  const badAttrSize = new ArrayBuffer(100);
  const dv = new DataView(badAttrSize);
  dv.setUint32(0, 0x31474450, true); // PDG1
  dv.setUint32(4, 1, true);
  dv.setUint32(20, 1, true); // 1 attr
  dv.setUint16(76, 8, true); // nameLen
  dv.setUint8(78, 1); // Float32
  dv.setUint8(79, 6); // itemSize=3
  dv.setUint32(80, 0x7fffffff, true); // huge declared byteLength
  assert.throws(() => deserializeGeometry(badAttrSize, THREE), /out of bounds/);

  const badVCount = new ArrayBuffer(100);
  const dv2 = new DataView(badVCount);
  dv2.setUint32(0, 0x31474450, true);
  dv2.setUint32(4, 1, true);
  dv2.setUint32(12, 9_999_999, true); // exceeds MAX_VERTICES
  assert.throws(() => deserializeGeometry(badVCount, THREE), /vertexCount exceeds limit/);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 99]), 1)); // out of range index 99
  const badIdxBuf = serializeGeometry(g);
  assert.throws(() => deserializeGeometry(badIdxBuf, THREE), /index 99 >= vertexCount 3/);
}

for (const id of ALL_PILOT) {
  const pdgPath = path.resolve(`tools/baking/out/${id}.pdg`);
  const rawBuf = fs.readFileSync(pdgPath);
  const gzBuf = fs.readFileSync(`${pdgPath}.gz`);
  const brBuf = fs.readFileSync(`${pdgPath}.br`);

  // Reversible shuffle4 + Brotli-11
  const shuf = shuffle4(rawBuf);
  const shufBr = zlib.brotliCompressSync(shuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
  const unshuf = unshuffle4(zlib.brotliDecompressSync(shufBr));
  assert.equal(sha256(unshuf), sha256(rawBuf), `${id}: shuffle4+brotli lossless SHA-256`);

  // Verify gzip & brotli decompress to exact PDG1 SHA-256
  assert.equal(sha256(zlib.gunzipSync(gzBuf)), sha256(rawBuf), `${id}: gunzip SHA-256`);
  assert.equal(sha256(zlib.brotliDecompressSync(brBuf)), sha256(rawBuf), `${id}: brotli SHA-256`);

  const gzTimes = [], brTimes = [];
  for (let i = 0; i < 40; i++) {
    const tg0 = performance.now();
    const gOut = zlib.gunzipSync(gzBuf);
    deserializeGeometry(gOut.buffer.slice(gOut.byteOffset, gOut.byteOffset + gOut.byteLength), THREE).dispose();
    gzTimes.push(performance.now() - tg0);

    const tb0 = performance.now();
    const bOut = zlib.brotliDecompressSync(brBuf);
    deserializeGeometry(bOut.buffer.slice(bOut.byteOffset, bOut.byteOffset + bOut.byteLength), THREE).dispose();
    brTimes.push(performance.now() - tb0);
  }
  gzTimes.sort((a, b) => a - b);
  brTimes.sort((a, b) => a - b);
  const best = Math.min(gzBuf.byteLength, brBuf.byteLength, shufBr.byteLength);
  const redPct = ((1 - best / rawBuf.byteLength) * 100).toFixed(1);
  console.log(
    `[geom-comp] ${id.padEnd(12)} raw=${String(rawBuf.byteLength).padStart(6)} B  ` +
    `gz=${String(gzBuf.byteLength).padStart(6)} B  br=${String(brBuf.byteLength).padStart(6)} B  ` +
    `shuf+br=${String(shufBr.byteLength).padStart(6)} B  best=-${redPct}%  ` +
    `gz+pdg=${gzTimes[20].toFixed(3)}ms  br+pdg=${brTimes[20].toFixed(3)}ms`
  );
}

// Phase 6C: Static collider equivalence check (structural + behavioral rotated/scaled tests)
{
  const colJson = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/colliders/colliders.json'), 'utf8'));
  for (const id of ALL_PILOT) {
    assert.deepEqual(colJson.colliders[id], catalog.colliders[id], `${id}: baked collider matches catalog`);
  }
  function testCircleContact(col, px, pz, pr, ox, oz, rot) {
    const cs = Math.cos(-rot), sn = Math.sin(-rot);
    const dx = px - ox, dz = pz - oz;
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    for (const [cx, cz, cr] of (col.c || [])) {
      if (Math.hypot(lx - cx, lz - cz) < pr + cr) return true;
    }
    return false;
  }
  // Rotated bench at 45 deg
  assert.equal(
    testCircleContact(colJson.colliders.bench, 0.5, 0.5, 0.4, 0, 0, Math.PI / 4),
    testCircleContact(catalog.colliders.bench, 0.5, 0.5, 0.4, 0, 0, Math.PI / 4),
    'bench rotated collision parity',
  );
  // Tree trunk contact vs outside
  assert.equal(
    testCircleContact(colJson.colliders.ficus, 1.0, 0.0, 0.5, 0, 0, 0),
    testCircleContact(catalog.colliders.ficus, 1.0, 0.0, 0.5, 0, 0, 0),
    'ficus trunk collision parity',
  );
}

// Phase E: Asset Pack (PDP1) extraction + isolated ArrayBuffer slice parity
{
  const { unpackAssetSlice } = await import('../baking/dedup-and-pack.mjs');
  const vegPackBuf = fs.readFileSync(path.resolve('tools/baking/out/pack-proto/vegetation.pdp'));
  const ab = vegPackBuf.buffer.slice(vegPackBuf.byteOffset, vegPackBuf.byteOffset + vegPackBuf.byteLength);
  const unpackedFicus = unpackAssetSlice(ab, 'ficus', THREE, { copySlice: true });
  assert.equal(sha256(unpackedFicus.attributes.position.array), sha256(builtGeos.get('ficus').attributes.position.array), 'PDP1 unpacked ficus parity');
  assert.notEqual(unpackedFicus.attributes.position.array.buffer, ab, 'isolated slice does not retain full pack ArrayBuffer');
  unpackedFicus.dispose();
}

// Phase D: Experimental Quantization error bounds check (lossless UVs)
{
  const quantMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/quant-proto/manifest.json'), 'utf8'));
  for (const [id, q] of Object.entries(quantMan)) {
    assert.ok(q.maxPosErrMm < 0.25, `${id}: maxPosErrMm < 0.25`);
    assert.ok(q.maxNormalDeg < 1.5, `${id}: maxNormalDeg < 1.5`);
    assert.equal(q.maxUvErr, 0, `${id}: UVs remain 100% lossless`);
  }
}

// Phase 5B: DataArrayTexture wall_array_3 parity check
{
  const arrFile = fs.readFileSync(path.resolve('tools/baking/out/atlas-proto/wall_array_3.pdt'));
  const arrMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/atlas-proto/manifest.json'), 'utf8'));
  const arrTex = deserializeTexture(arrFile.buffer.slice(arrFile.byteOffset, arrFile.byteOffset + arrFile.byteLength), THREE);
  assert.equal(arrTex.isDataArrayTexture, true);
  assert.equal(arrTex.image.depth, arrMan.layers.length);
  const layerBytes = arrMan.width * arrMan.height * 4;
  for (let i = 0; i < arrMan.layers.length; i++) {
    const slice = arrTex.image.data.subarray(i * layerBytes, (i + 1) * layerBytes);
    assert.equal(sha256(slice), arrMan.layerHashes[i].sha256, `wall_array_3 layer ${arrMan.layers[i]} hash`);
  }
  arrTex.dispose();
}

// Phase C: LOD prototype monotonic triangle reduction check (LOD0 -> LOD4)
{
  const lodMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/lod-proto/manifest.json'), 'utf8'));
  for (const [id, levels] of Object.entries(lodMan.families)) {
    assert.ok(levels.length >= 4, `${id}: >= 4 LOD levels`);
    for (let i = 1; i < levels.length; i++) {
      assert.ok(levels[i].triangles < levels[i - 1].triangles, `${id}: ${levels[i].lod} fewer triangles than ${levels[i - 1].lod}`);
    }
  }
}

// Phase 8: Determinism & isolated cache invalidation test
{
  const manPath = path.resolve('tools/baking/out/manifest.json');
  const origManRaw = fs.readFileSync(manPath, 'utf8');
  const origMan = JSON.parse(origManRaw);
  const prevHash = origMan.assets.bollard.binarySha256;

  // Re-run force bake on bollard and verify deterministic SHA-256
  execFileSync('node', ['tools/baking/bake-props.mjs', '--asset', 'bollard', '--force'], { stdio: 'pipe' });
  const afterMan = JSON.parse(fs.readFileSync(manPath, 'utf8'));
  assert.equal(afterMan.assets.bollard.binarySha256, prevHash, 'deterministic PDG1 output across rebuilds');

  // Simulate stale source dependency -> --check must fail non-zero, then restore
  const staleMan = JSON.parse(JSON.stringify(afterMan));
  staleMan.assets.bollard.sourceHash = '0'.repeat(64);
  fs.writeFileSync(manPath, JSON.stringify(staleMan, null, 2));
  let checkFailed = false;
  try {
    execFileSync('node', ['tools/baking/bake-props.mjs', '--asset', 'bollard', '--check'], { stdio: 'pipe' });
  } catch {
    checkFailed = true;
  } finally {
    fs.writeFileSync(manPath, origManRaw);
  }
  assert.equal(checkFailed, true, '--check must fail when sourceHash is stale');

  // Corrupt colliders.json briefly -> unified bake.mjs --check must fail non-zero, then restore
  const colPath = path.resolve('tools/baking/out/colliders/colliders.json');
  const origCol = fs.readFileSync(colPath, 'utf8');
  fs.writeFileSync(colPath, origCol + ' ');
  let colCheckFailed = false;
  try {
    execFileSync('node', ['tools/baking/bake.mjs', '--category', 'all', '--check'], { stdio: 'pipe' });
  } catch {
    colCheckFailed = true;
  } finally {
    fs.writeFileSync(colPath, origCol);
  }
  assert.equal(colCheckFailed, true, 'unified bake --check must fail when colliders.json is modified');
}

console.log('asset-baking.mjs: all Phase 1, 2, 3, 4, 4B, 5B, 6B, 6C, and 8 checks passed');
