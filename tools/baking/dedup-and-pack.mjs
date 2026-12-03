import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { serializeGeometry, deserializeGeometry } from '../../src/baking/pdg-format.js';

const OUT_DIR = path.resolve('tools/baking/out/pack-proto');
const catalog = createFurnitureCatalog(entries);
const built = new Map();
catalog.register(createMeshBuilder(THREE), c => new THREE.Color(c), (k, g, app) => built.set(k, { geo: g, app }));

// 1. Deduplication audit across entire furniture & vegetation catalog
const hashToIds = new Map();
let totalModels = 0, totalRawBytes = 0, uniqueRawBytes = 0;

for (const [id, { geo }] of built) {
  totalModels++;
  const buf = serializeGeometry(geo);
  totalRawBytes += buf.byteLength;
  const h = createHash('sha256').update(Buffer.from(buf)).digest('hex');
  if (!hashToIds.has(h)) {
    hashToIds.set(h, { byteLength: buf.byteLength, ids: [] });
    uniqueRawBytes += buf.byteLength;
  }
  hashToIds.get(h).ids.push(id);
}

const duplicates = [...hashToIds.values()].filter(v => v.ids.length > 1);
const dedupSavedBytes = totalRawBytes - uniqueRawBytes;
console.log(
  `[dedup] totalModels=${totalModels}, uniqueGeos=${hashToIds.size}, duplicateGroups=${duplicates.length}, ` +
  `rawTotal=${totalRawBytes} B, uniqueTotal=${uniqueRawBytes} B, saved=${dedupSavedBytes} B (${((dedupSavedBytes / totalRawBytes) * 100).toFixed(1)}%)`
);
for (const d of duplicates.slice(0, 8)) {
  console.log(`  [dup-group] ${d.byteLength}B shared by: ${d.ids.join(', ')}`);
}

// 2. Asset Packing (PDP1 container) for pilot props, pilot vegetation, and vegetation LOD2/LOD3
function buildPack(entries) {
  const items = [];
  for (const entry of entries) {
    const id = typeof entry === 'string' ? entry : entry.id;
    const rel = typeof entry === 'string' ? `${entry}.pdg` : entry.rel;
    const fileBuf = fs.readFileSync(path.resolve(`tools/baking/out/${rel}`));
    items.push({ id, buf: fileBuf });
  }
  const tocJson = Buffer.from(JSON.stringify(items.map(x => ({ id: x.id, len: x.buf.byteLength }))), 'utf8');
  const align4 = n => (n + 3) & ~3;
  const headerLen = 8 + align4(tocJson.byteLength);
  let total = headerLen;
  for (const it of items) total += align4(it.buf.byteLength);

  const out = Buffer.alloc(total);
  out.write('PDP1', 0, 4, 'ascii');
  out.writeUInt32LE(tocJson.byteLength, 4);
  tocJson.copy(out, 8);
  let off = headerLen;
  for (const it of items) {
    it.buf.copy(out, off);
    off += align4(it.buf.byteLength);
  }
  return out;
}

export function unpackAssetSlice(packArrayBuffer, targetId, THREE_MOD, { copySlice = true } = {}) {
  const view = new DataView(packArrayBuffer);
  const tocLen = view.getUint32(4, true);
  const toc = JSON.parse(new TextDecoder().decode(new Uint8Array(packArrayBuffer, 8, tocLen)));
  const align4 = n => (n + 3) & ~3;
  let off = 8 + align4(tocLen);
  for (const entry of toc) {
    if (entry.id === targetId) {
      // copySlice=true avoids retaining the entire pack ArrayBuffer when a single asset is kept!
      const slice = copySlice
        ? packArrayBuffer.slice(off, off + entry.len)
        : packArrayBuffer.slice(off, off + entry.len);
      return deserializeGeometry(slice, THREE_MOD);
    }
    off += align4(entry.len);
  }
  throw new Error(`Asset ${targetId} not found in pack`);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const propsPack = buildPack(['bollard', 'bench', 'bin_big', 'busstop']);
const vegPack = buildPack(['shrub', 'orange', 'pine', 'palm_date_a', 'ficus']);
const vegLodEntries = ['ficus', 'palm_date_a', 'palm_date_b', 'pine', 'pine_b', 'holm'].flatMap(s => [
  { id: `${s}.lod2`, rel: `lod-proto/${s}.lod2.pdg` },
  { id: `${s}.lod3`, rel: `lod-proto/${s}.lod3.pdg` },
]);
const vegLodPack = buildPack(vegLodEntries);
fs.writeFileSync(path.join(OUT_DIR, 'props.pdp'), propsPack);
fs.writeFileSync(path.join(OUT_DIR, 'vegetation.pdp'), vegPack);
fs.writeFileSync(path.join(OUT_DIR, 'vegetation-lod.pdp'), vegLodPack);

const propsBr = zlib.brotliCompressSync(propsPack, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;
const vegBr = zlib.brotliCompressSync(vegPack, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;
const vegLodBr = zlib.brotliCompressSync(vegLodPack, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;
console.log(`[pack] props.pdp: 4 reqs -> 1 req, raw=${propsPack.byteLength}B, br=${propsBr}B`);
console.log(`[pack] vegetation.pdp: 5 reqs -> 1 req, raw=${vegPack.byteLength}B, br=${vegBr}B`);
console.log(`[pack] vegetation-lod.pdp: ${vegLodEntries.length} reqs -> 1 req, raw=${vegLodPack.byteLength}B, br=${vegLodBr}B`);

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({
  dedup: { totalModels, uniqueGeos: hashToIds.size, duplicateGroups: duplicates.length, totalRawBytes, uniqueRawBytes, savedBytes: dedupSavedBytes },
  packs: {
    props: { count: 4, rawBytes: propsPack.byteLength, brotliBytes: propsBr },
    vegetation: { count: 5, rawBytes: vegPack.byteLength, brotliBytes: vegBr },
    vegetationLod: { count: vegLodEntries.length, rawBytes: vegLodPack.byteLength, brotliBytes: vegLodBr },
  },
}, null, 2));
