import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { serializeGeometry, deserializeGeometry } from '../../src/baking/pdg-format.js';

const OUT_DIR = path.resolve('tools/baking/out/lod-proto');
const FAMILIES = ['ficus', 'palm_date_a', 'palm_date_b', 'pine', 'pine_b', 'holm'];

const catalog = createFurnitureCatalog(entries);
const built = new Map();
catalog.register(createMeshBuilder(THREE), c => new THREE.Color(c), (k, g, app) => built.set(k, { geo: g, app }));

/**
 * Spatial vertex-clustering mesh simplification (offline LOD builder).
 * Preserves silhouette bounds, removes collapsed triangles, averages normals/colors per cell,
 * and outputs an indexed BufferGeometry when vertices are welded.
 */
function simplifyVertexCluster(origGeo, targetRatio) {
  const geo = origGeo.index ? origGeo.toNonIndexed() : origGeo.clone();
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const maxDim = Math.max(0.01, size.x, size.y, size.z);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const col = geo.attributes.color;
  const uv = geo.attributes.uv;
  const triCount = Math.floor(pos.count / 3);
  const targetTris = Math.max(8, Math.round(triCount * targetRatio));

  // Binary search grid cell size to approximate target triangle ratio
  let lo = maxDim / 200, hi = maxDim / 2, bestTris = null, bestVerts = null;
  for (let step = 0; step < 10; step++) {
    const cell = (lo + hi) * 0.5;
    const inv = 1 / cell;
    const cellMap = new Map();
    const remap = new Int32Array(pos.count);
    const verts = [];

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const gx = Math.round((x - bb.min.x) * inv);
      const gy = Math.round((y - bb.min.y) * inv);
      const gz = Math.round((z - bb.min.z) * inv);
      const key = `${gx},${gy},${gz}`;
      let idx = cellMap.get(key);
      if (idx === undefined) {
        idx = verts.length;
        cellMap.set(key, idx);
        verts.push({
          x: 0, y: 0, z: 0,
          nx: 0, ny: 0, nz: 0,
          r: 0, g: 0, b: 0,
          u: 0, v: 0, count: 0,
        });
      }
      const acc = verts[idx];
      acc.x += x; acc.y += y; acc.z += z;
      if (norm) { acc.nx += norm.getX(i); acc.ny += norm.getY(i); acc.nz += norm.getZ(i); }
      if (col) { acc.r += col.getX(i); acc.g += col.getY(i); acc.b += col.getZ(i); }
      if (uv) { acc.u += uv.getX(i); acc.v += uv.getY(i); }
      acc.count++;
      remap[i] = idx;
    }

    const tris = [];
    for (let t = 0; t < triCount; t++) {
      const a = remap[t * 3], b = remap[t * 3 + 1], c = remap[t * 3 + 2];
      if (a !== b && b !== c && a !== c) tris.push(a, b, c);
    }

    bestTris = tris;
    bestVerts = verts;
    const curTris = tris.length / 3;
    if (curTris > targetTris) lo = cell;
    else hi = cell;
  }

  const vN = bestVerts.length;
  const outPos = new Float32Array(vN * 3);
  const outNorm = norm ? new Float32Array(vN * 3) : null;
  const outCol = col ? new Float32Array(vN * 3) : null;
  const outUv = uv ? new Float32Array(vN * 2) : null;

  for (let i = 0; i < vN; i++) {
    const a = bestVerts[i], invC = 1 / a.count;
    outPos[i * 3] = a.x * invC; outPos[i * 3 + 1] = a.y * invC; outPos[i * 3 + 2] = a.z * invC;
    if (outNorm) {
      const len = Math.hypot(a.nx, a.ny, a.nz) || 1;
      outNorm[i * 3] = a.nx / len; outNorm[i * 3 + 1] = a.ny / len; outNorm[i * 3 + 2] = a.nz / len;
    }
    if (outCol) { outCol[i * 3] = a.r * invC; outCol[i * 3 + 1] = a.g * invC; outCol[i * 3 + 2] = a.b * invC; }
    if (outUv) { outUv[i * 2] = a.u * invC; outUv[i * 2 + 1] = a.v * invC; }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (outNorm) out.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  if (outCol) out.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  if (outUv) out.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  const idxArr = vN > 65535 ? new Uint32Array(bestTris) : new Uint16Array(bestTris);
  out.setIndex(new THREE.BufferAttribute(idxArr, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  geo.dispose();
  return out;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const manifest = { version: 2, method: 'spatial-vertex-clustering', families: {} };
const ratios = [
  { lod: 'lod0', ratio: 1.0, distM: 0, experimental: false },
  { lod: 'lod1', ratio: 0.75, distM: 35, experimental: true },
  { lod: 'lod2', ratio: 0.5, distM: 70, experimental: true },
  { lod: 'lod3', ratio: 0.25, distM: 120, experimental: true },
  { lod: 'lod4', ratio: 0.1, distM: 200, experimental: true },
];

for (const id of FAMILIES) {
  const entry = built.get(id);
  if (!entry) continue;
  const orig = entry.geo;
  orig.computeBoundingBox();
  orig.computeBoundingSphere();

  manifest.families[id] = [];
  let prevTris = Infinity;

  for (const r of ratios) {
    const geo = r.experimental ? simplifyVertexCluster(orig, r.ratio) : orig;
    const buf = serializeGeometry(geo);
    const nodeBuf = Buffer.from(buf);
    const brBytes = zlib.brotliCompressSync(nodeBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).byteLength;
    const rt = deserializeGeometry(buf, THREE);
    const vCount = rt.attributes.position.count;
    const triCount = rt.index ? rt.index.count / 3 : vCount / 3;
    rt.dispose();
    if (r.experimental) geo.dispose();

    // Skip duplicate/redundant LOD level if triangle count didn't drop meaningfully (<5%)
    if (r.experimental && triCount >= prevTris * 0.95) continue;
    if (triCount < 4) continue;
    prevTris = triCount;

    const file = `${id}.${r.lod}.pdg`;
    fs.writeFileSync(path.join(OUT_DIR, file), nodeBuf);

    manifest.families[id].push({
      id,
      lod: r.lod,
      experimental: r.experimental,
      distM: r.distM,
      file,
      vertices: vCount,
      triangles: triCount,
      rawBytes: buf.byteLength,
      brotliBytes: brBytes,
      sha256: createHash('sha256').update(nodeBuf).digest('hex'),
    });
  }

  console.log(`[lod-cluster] ${id.padEnd(12)} ` + manifest.families[id].map(l => `${l.lod}=${l.triangles}t(${l.brotliBytes}B)`).join(' -> '));
}

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
