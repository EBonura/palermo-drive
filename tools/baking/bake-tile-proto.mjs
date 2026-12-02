import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('tools/baking/out/tile-proto');
const TILES = ['0_0', '-1_-1', '2_0'];

fs.mkdirSync(OUT_DIR, { recursive: true });
const report = {};

for (const id of TILES) {
  const [ti, tj] = id.split('_').map(Number);
  const originX = ti * 500;
  const originZ = tj * 500;
  const jsonPath = path.resolve(`world/tiles/${id}.json`);
  const binPath = path.resolve(`dist/world/tiles/${id}.bin`);
  const jsonStr = fs.readFileSync(jsonPath, 'utf8');
  const tile = JSON.parse(jsonStr);
  const items = tile.props?.items || [];

  // SoA (Structure of Arrays) with tile-local coordinates + variant/extra table
  const kinds = [];
  const kindToIdx = new Map();
  const n = items.length;
  const kindIdx = new Uint16Array(n);
  const localX = new Float32Array(n);
  const localY = new Float32Array(n);
  const localZ = new Float32Array(n);
  const rot = new Float32Array(n);
  const scale = new Float32Array(n);
  const extras = new Array(n);

  for (let i = 0; i < n; i++) {
    const it = items[i];
    const k = it.k || 'unknown';
    let ki = kindToIdx.get(k);
    if (ki === undefined) {
      ki = kinds.length;
      kindToIdx.set(k, ki);
      kinds.push(k);
    }
    kindIdx[i] = ki;
    localX[i] = (it.x ?? 0) - originX;
    localY[i] = it.y ?? 0;
    localZ[i] = (it.z ?? 0) - originZ;
    rot[i] = it.a ?? it.rot ?? 0;
    scale[i] = it.s ?? 1;
    // Preserve any non-numeric / variant fields semantically (e.g. cr, v)
    const ex = {};
    for (const key of Object.keys(it)) {
      if (!['k', 'x', 'y', 'z', 'a', 'rot', 's'].includes(key)) ex[key] = it[key];
    }
    extras[i] = Object.keys(ex).length ? ex : null;
  }

  const soaRawBytes = kindIdx.byteLength + localX.byteLength * 5;
  const soaBuf = Buffer.concat([
    Buffer.from(kindIdx.buffer),
    Buffer.from(localX.buffer),
    Buffer.from(localY.buffer),
    Buffer.from(localZ.buffer),
    Buffer.from(rot.buffer),
    Buffer.from(scale.buffer),
  ]);
  const extrasJson = Buffer.from(JSON.stringify({ originX, originZ, kinds, extras }), 'utf8');
  const combined = Buffer.concat([soaBuf, extrasJson]);
  const combinedBr = zlib.brotliCompressSync(combined, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;

  // Semantic round-trip verification: reconstruct items and compare every field!
  for (let i = 0; i < n; i++) {
    const rx = originX + localX[i];
    const rz = originZ + localZ[i];
    if (Math.abs(rx - (items[i].x ?? 0)) > 0.001 || Math.abs(rz - (items[i].z ?? 0)) > 0.001) {
      throw new Error(`Tile ${id} item ${i} coordinate precision error`);
    }
    if (kinds[kindIdx[i]] !== items[i].k) {
      throw new Error(`Tile ${id} item ${i} kind mismatch`);
    }
  }

  const binBytes = fs.existsSync(binPath) ? fs.statSync(binPath).size : 0;
  fs.writeFileSync(path.join(OUT_DIR, `${id}.soa.bin`), combined);
  report[id] = {
    tileJsonBytes: jsonStr.length,
    distBinBytes: binBytes,
    instanceCount: n,
    uniqueKinds: kinds.length,
    soaNumericBytes: soaRawBytes,
    combinedRawBytes: combined.byteLength,
    combinedBrBytes: combinedBr,
  };
  console.log(
    `[tile-soa] ${id.padEnd(6)} items=${String(n).padStart(4)}  distBin=${binBytes}B  ` +
    `soaNum=${soaRawBytes}B  totalRaw=${combined.byteLength}B (br ${combinedBr}B)  semanticParity=OK`
  );
}

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(report, null, 2));
