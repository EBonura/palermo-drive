import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { entries } from '../../src/engine/assets/compiled.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

const OUT_DIR = path.resolve('tools/baking/out/colliders');
const PILOTS = ['bollard', 'bench', 'bin_big', 'busstop', 'pine', 'palm_date_a', 'ficus', 'shrub', 'orange'];

const t0 = performance.now();
const catalog = createFurnitureCatalog(entries);
const catalogMs = performance.now() - t0;

const baked = {};
for (const id of PILOTS) {
  if (catalog.colliders[id]) baked[id] = catalog.colliders[id];
}

const jsonStr = JSON.stringify({ version: 1, colliders: baked }, null, 2);
const gzBytes = zlib.gzipSync(Buffer.from(jsonStr)).byteLength;
const sha256 = createHash('sha256').update(jsonStr).digest('hex');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'colliders.json'), jsonStr);
fs.writeFileSync(
  path.join(OUT_DIR, 'manifest.json'),
  JSON.stringify({ version: 1, count: Object.keys(baked).length, rawBytes: jsonStr.length, gzipBytes: gzBytes, sha256, catalogInitMs: Number(catalogMs.toFixed(3)) }, null, 2),
);

console.log(`[bake-colliders] count=${Object.keys(baked).length}, raw=${jsonStr.length} B, gz=${gzBytes} B, catalogInit=${catalogMs.toFixed(2)} ms`);
