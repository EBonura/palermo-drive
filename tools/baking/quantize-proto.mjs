import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { deserializeGeometry } from '../../src/baking/pdg-format.js';

const OUT_DIR = path.resolve('tools/baking/out/quant-proto');
const TARGETS = ['bench', 'bin_big', 'pine', 'palm_date_a', 'ficus'];

function octEncode(nx, ny, nz) {
  const sum = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
  let ox = nx / sum, oy = ny / sum;
  if (nz < 0) {
    const x = ox, y = oy;
    ox = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
    oy = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
  }
  return [
    Math.max(-127, Math.min(127, Math.round(ox * 127))),
    Math.max(-127, Math.min(127, Math.round(oy * 127))),
  ];
}

function octDecode(ix, iy) {
  let x = ix / 127, y = iy / 127;
  let z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const ox = x, oy = y;
    x = (1 - Math.abs(oy)) * (ox >= 0 ? 1 : -1);
    y = (1 - Math.abs(ox)) * (oy >= 0 ? 1 : -1);
  }
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function quantizeGeometry(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const col = geo.attributes.color;
  const uv = geo.attributes.uv;
  const vCount = pos.count;

  const sx = (bb.max.x - bb.min.x) || 1;
  const sy = (bb.max.y - bb.min.y) || 1;
  const sz = (bb.max.z - bb.min.z) || 1;

  const qPos = new Uint16Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    qPos[i * 3] = Math.round(((pos.getX(i) - bb.min.x) / sx) * 65535);
    qPos[i * 3 + 1] = Math.round(((pos.getY(i) - bb.min.y) / sy) * 65535);
    qPos[i * 3 + 2] = Math.round(((pos.getZ(i) - bb.min.z) / sz) * 65535);
  }

  const qNorm = norm ? new Int8Array(vCount * 2) : null;
  if (norm) {
    for (let i = 0; i < vCount; i++) {
      const [ox, oy] = octEncode(norm.getX(i), norm.getY(i), norm.getZ(i));
      qNorm[i * 2] = ox;
      qNorm[i * 2 + 1] = oy;
    }
  }

  const qCol = col ? new Uint8Array(vCount * 3) : null;
  if (col) {
    for (let i = 0; i < vCount; i++) {
      qCol[i * 3] = Math.max(0, Math.min(255, Math.round(col.getX(i) * 255)));
      qCol[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(col.getY(i) * 255)));
      qCol[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(col.getZ(i) * 255)));
    }
  }

  // Keep UVs 100% lossless Float32Array
  const losslessUv = uv ? new Float32Array(uv.array) : null;
  const idx = geo.index ? new geo.index.array.constructor(geo.index.array) : null;

  const rawBytes =
    32 +
    qPos.byteLength +
    (qNorm ? qNorm.byteLength : 0) +
    (qCol ? qCol.byteLength : 0) +
    (losslessUv ? losslessUv.byteLength : 0) +
    (idx ? idx.byteLength : 0);

  return {
    vCount,
    min: [bb.min.x, bb.min.y, bb.min.z],
    scale: [sx, sy, sz],
    qPos, qNorm, qCol, losslessUv, idx, rawBytes,
  };
}

export function dequantizeGeometry(q, THREE_MOD) {
  const { vCount, min, scale, qPos, qNorm, qCol, losslessUv, idx } = q;
  const out = new THREE_MOD.BufferGeometry();

  const pos = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    pos[i * 3] = min[0] + (qPos[i * 3] / 65535) * scale[0];
    pos[i * 3 + 1] = min[1] + (qPos[i * 3 + 1] / 65535) * scale[1];
    pos[i * 3 + 2] = min[2] + (qPos[i * 3 + 2] / 65535) * scale[2];
  }
  out.setAttribute('position', new THREE_MOD.BufferAttribute(pos, 3));

  if (qNorm) {
    const nrm = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      const [nx, ny, nz] = octDecode(qNorm[i * 2], qNorm[i * 2 + 1]);
      nrm[i * 3] = nx; nrm[i * 3 + 1] = ny; nrm[i * 3 + 2] = nz;
    }
    out.setAttribute('normal', new THREE_MOD.BufferAttribute(nrm, 3));
  }

  if (qCol) {
    // Normalized Uint8 BufferAttribute directly usable by WebGL without Float32 expansion!
    out.setAttribute('color', new THREE_MOD.BufferAttribute(qCol, 3, true));
  }

  if (losslessUv) {
    out.setAttribute('uv', new THREE_MOD.BufferAttribute(losslessUv, 2));
  }

  if (idx) out.setIndex(new THREE_MOD.BufferAttribute(idx, 1));
  return out;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const report = {};

for (const id of TARGETS) {
  const pdgBuf = fs.readFileSync(path.resolve(`tools/baking/out/${id}.pdg`));
  const pdgBr = fs.readFileSync(path.resolve(`tools/baking/out/${id}.pdg.br`)).byteLength;
  const orig = deserializeGeometry(pdgBuf.buffer.slice(pdgBuf.byteOffset, pdgBuf.byteOffset + pdgBuf.byteLength), THREE);

  const q = quantizeGeometry(orig);
  // Measure Brotli size of packed quantized buffers
  const packed = Buffer.concat([
    Buffer.from(q.qPos.buffer),
    q.qNorm ? Buffer.from(q.qNorm.buffer) : Buffer.alloc(0),
    q.qCol ? Buffer.from(q.qCol.buffer) : Buffer.alloc(0),
    q.losslessUv ? Buffer.from(q.losslessUv.buffer) : Buffer.alloc(0),
    q.idx ? Buffer.from(q.idx.buffer) : Buffer.alloc(0),
  ]);
  const qBr = zlib.brotliCompressSync(packed, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;

  const t0 = performance.now();
  const deq = dequantizeGeometry(q, THREE);
  const decodeMs = performance.now() - t0;

  // Measure errors
  let maxPosErr = 0, maxNormDeg = 0, maxUvErr = 0;
  const op = orig.attributes.position, dp = deq.attributes.position;
  for (let i = 0; i < op.count; i++) {
    const err = Math.hypot(op.getX(i) - dp.getX(i), op.getY(i) - dp.getY(i), op.getZ(i) - dp.getZ(i));
    if (err > maxPosErr) maxPosErr = err;
  }
  if (orig.attributes.normal) {
    const on = orig.attributes.normal, dn = deq.attributes.normal;
    for (let i = 0; i < on.count; i++) {
      const dot = Math.max(-1, Math.min(1, on.getX(i) * dn.getX(i) + on.getY(i) * dn.getY(i) + on.getZ(i) * dn.getZ(i)));
      const deg = (Math.acos(dot) * 180) / Math.PI;
      if (deg > maxNormDeg) maxNormDeg = deg;
    }
  }
  if (orig.attributes.uv) {
    const ou = orig.attributes.uv, du = deq.attributes.uv;
    for (let i = 0; i < ou.count; i++) {
      const e = Math.hypot(ou.getX(i) - du.getX(i), ou.getY(i) - du.getY(i));
      if (e > maxUvErr) maxUvErr = e;
    }
  }

  report[id] = {
    pdgRawBytes: pdgBuf.byteLength,
    pdgBrotliBytes: pdgBr,
    quantRawBytes: q.rawBytes,
    quantBrotliBytes: qBr,
    brSavingPct: Number(((1 - qBr / pdgBr) * 100).toFixed(1)),
    maxPosErrMm: Number((maxPosErr * 1000).toFixed(3)),
    maxNormalDeg: Number(maxNormDeg.toFixed(2)),
    maxUvErr,
    decodeMs: Number(decodeMs.toFixed(3)),
  };

  console.log(
    `[quant-proto] ${id.padEnd(12)} PDG_br=${pdgBr}B -> PDQ_br=${qBr}B (-${report[id].brSavingPct}%)  ` +
    `maxPosErr=${report[id].maxPosErrMm}mm  maxNormErr=${report[id].maxNormalDeg}deg  uvErr=${maxUvErr}  decode=${decodeMs.toFixed(3)}ms`
  );

  orig.dispose();
  deq.dispose();
}

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(report, null, 2));
