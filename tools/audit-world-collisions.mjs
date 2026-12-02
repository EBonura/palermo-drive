// Offline scalable audit across all 1,122 baked world tiles and 241 compiled asset catalog entries.
// Identifies building footprint winding/concavity/multi-tile overlaps, unmapped props, and geometry/collider mismatches.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from './build/node_modules/three/build/three.module.js';
import { entries as assetEntries } from '../src/engine/assets/compiled.js';
import { createFurnitureCatalog } from '../src/props/street-furniture.js';
import { createMeshBuilder } from '../src/geometry/mesh-builder.js';
import { validateAssetGeometry } from '../src/baking/geometry-validator.js';
import { deriveColliderFromGeometry } from '../src/physics/collision-foundation.js';

const T = 500;
const tilesDir = path.resolve('world/tiles');
const tileFiles = fs.readdirSync(tilesDir).filter((f) => f.endsWith('.json')).sort();

function signedAreaPairs(flat) {
  let area = 0;
  const n = flat.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    area += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return area * 0.5;
}

function isConcavePairs(flat) {
  const n = flat.length / 2;
  if (n < 4) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const ax = flat[i * 2], az = flat[i * 2 + 1];
    const bx = flat[((i + 1) % n) * 2], bz = flat[((i + 1) % n) * 2 + 1];
    const cx = flat[((i + 2) % n) * 2], cz = flat[((i + 2) % n) * 2 + 1];
    const cross = (bx - ax) * (cz - bz) - (bz - az) * (cx - bx);
    if (Math.abs(cross) > 1e-6) {
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return true;
    }
  }
  return false;
}

function segIntersect(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1x = bx - ax, d1z = bz - az;
  const d2x = dx - cx, d2z = dz - cz;
  const denom = d1x * d2z - d1z * d2x;
  if (Math.abs(denom) < 1e-9) return false;
  const t = ((cx - ax) * d2z - (cz - az) * d2x) / denom;
  const u = ((cx - ax) * d1z - (cz - az) * d1x) / denom;
  return t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4;
}

function isSelfIntersectingPairs(flat) {
  const n = flat.length / 2;
  if (n < 4 || n > 120) return false;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const j2 = (j + 1) % n;
      if (segIntersect(
        flat[i * 2], flat[i * 2 + 1], flat[i2 * 2], flat[i2 * 2 + 1],
        flat[j * 2], flat[j * 2 + 1], flat[j2 * 2], flat[j2 * 2 + 1]
      )) return true;
    }
  }
  return false;
}

// 1. Audit all 1,122 baked city tiles
const worldSummary = {
  tileCount: tileFiles.length,
  tilesWithBuildings: 0,
  totalBuildings: 0,
  cwBuildings: 0,
  ccwBuildings: 0,
  degenerateBuildings: 0,
  concaveBuildings: 0,
  courtyardBuildings: 0,
  selfIntersectingBuildings: 0,
  ybSkippedBuildings: 0,
  multiTileBuildings: 0,
  degenerateEdges: 0,
  totalFences: 0,
  totalOsmProps: 0,
  unmappedOsmPropKinds: {},
  topIssueTiles: [],
};

for (const file of tileFiles) {
  const m = file.match(/^(-?\d+)_(-?\d+)\.json$/);
  const ti = m ? Number(m[1]) : 0;
  const tj = m ? Number(m[2]) : 0;
  const x0 = ti * T, z0 = tj * T, x1 = x0 + T, z1 = z0 + T;
  const data = JSON.parse(fs.readFileSync(path.join(tilesDir, file), 'utf8'));
  const blds = data.buildings || [];
  if (blds.length) worldSummary.tilesWithBuildings++;
  let tileIssues = 0;

  for (const b of blds) {
    worldSummary.totalBuildings++;
    if (b.yb) worldSummary.ybSkippedBuildings++;
    if (b.holes?.length) worldSummary.courtyardBuildings++;
    const flat = b.p || [];
    if (flat.length < 6) {
      worldSummary.degenerateBuildings++;
      tileIssues++;
      continue;
    }
    const area = signedAreaPairs(flat);
    if (Math.abs(area) < 0.05) {
      worldSummary.degenerateBuildings++;
      tileIssues++;
    } else if (area > 0) {
      worldSummary.cwBuildings++;
    } else {
      worldSummary.ccwBuildings++;
    }
    if (isConcavePairs(flat)) worldSummary.concaveBuildings++;
    if (isSelfIntersectingPairs(flat)) {
      worldSummary.selfIntersectingBuildings++;
      tileIssues++;
    }
    let crossesTile = false;
    for (let i = 0; i < flat.length; i += 2) {
      const j = (i + 2) % flat.length;
      const len = Math.hypot(flat[j] - flat[i], flat[j + 1] - flat[i + 1]);
      if (len < 0.01) {
        worldSummary.degenerateEdges++;
        tileIssues++;
      }
      if (flat[i] < x0 || flat[i] > x1 || flat[i + 1] < z0 || flat[i + 1] > z1) crossesTile = true;
    }
    if (crossesTile) worldSummary.multiTileBuildings++;
  }

  worldSummary.totalFences += (data.fences || []).length;
  const items = data.props?.items || [];
  worldSummary.totalOsmProps += items.length;
  for (const it of items) {
    if (!it.k) continue;
    // Count only non-mapped if we build the prop map below
  }
  if (tileIssues > 0) {
    worldSummary.topIssueTiles.push({ tile: file, issues: tileIssues, buildings: blds.length });
  }
}
worldSummary.topIssueTiles.sort((a, b) => b.issues - a.issues);
worldSummary.topIssueTiles = worldSummary.topIssueTiles.slice(0, 15);

// 2. Audit all 241 compiled asset definitions
const mb = createMeshBuilder(THREE);
const col = (hex) => new THREE.Color(hex);
const catalog = createFurnitureCatalog(assetEntries);
const registered = new Map();
catalog.register(mb, col, (key, geo, mat) => registered.set(key, { geo, mat }));

const mappedKinds = new Set();
for (const { definition } of assetEntries) {
  if (definition.placement?.kind) mappedKinds.add(definition.placement.kind);
}
for (const file of tileFiles) {
  const data = JSON.parse(fs.readFileSync(path.join(tilesDir, file), 'utf8'));
  for (const it of data.props?.items || []) {
    if (it.k && !mappedKinds.has(it.k)) {
      worldSummary.unmappedOsmPropKinds[it.k] = (worldSummary.unmappedOsmPropKinds[it.k] || 0) + 1;
    }
  }
}

const catalogAudit = {
  totalDefinitions: assetEntries.length,
  registeredProps: registered.size,
  propValidation: { validSolid: 0, openSurfaceOrBottom: 0, degenerateOrErrors: 0, missingCollider: 0, boxVsCircleMismatch: 0 },
  details: [],
};

for (const [key, entry] of registered.entries()) {
  const baseId = key.split(':')[0];
  const def = catalog.registry.get(baseId);
  const colliderSpec = catalog.colliders[key] ?? null;
  const geo = entry.geo;
  const strict = validateAssetGeometry(geo, {
    allowNoCollider: true,
    allowDisconnected: true,
  });
  const derivedBox = deriveColliderFromGeometry(geo, { type: 'box' });
  const hx = derivedBox.halfExtents[0], hz = derivedBox.halfExtents[2];
  const aspect = Math.max(hx, hz) / Math.max(1e-3, Math.min(hx, hz));
  const usesCrudeCircle = colliderSpec && Array.isArray(colliderSpec.c) && colliderSpec.c.length === 1 && !colliderSpec.he && aspect > 1.6;
  if (usesCrudeCircle) catalogAudit.propValidation.boxVsCircleMismatch++;
  if (!colliderSpec && def.generator !== 'vegetation') catalogAudit.propValidation.missingCollider++;
  if (strict.ok) catalogAudit.propValidation.validSolid++;
  else if (strict.errors.every((e) => e.code === 'unintended-opening')) catalogAudit.propValidation.openSurfaceOrBottom++;
  else catalogAudit.propValidation.degenerateOrErrors++;

  if (!strict.ok || usesCrudeCircle || !colliderSpec) {
    catalogAudit.details.push({
      id: key,
      kind: colliderSpec?.kind ?? 'none',
      aspectRatioXZ: Number(aspect.toFixed(2)),
      usesCrudeSingleCircle: Boolean(usesCrudeCircle),
      errors: strict.errors.map((e) => e.code),
      warnings: strict.warnings.map((w) => w.code),
    });
  }
}

const outPath = process.argv[2];
const report = { generatedAt: new Date().toISOString(), worldSummary, catalogAudit };
if (outPath) {
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify({
  worldSummary: {
    ...worldSummary,
    topIssueTilesCount: worldSummary.topIssueTiles.length,
  },
  catalogAuditSummary: {
    totalDefinitions: catalogAudit.totalDefinitions,
    registeredProps: catalogAudit.registeredProps,
    propValidation: catalogAudit.propValidation,
    sampleFindings: catalogAudit.details.slice(0, 15),
  },
}, null, 2));
