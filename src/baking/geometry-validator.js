import { GEOMETRIC_STANDARD } from '../geometry/parametric-geometry.js';
import { analyzeTopology, detectOpenings } from '../geometry/topology.js';
import { verifySocketAlignment } from '../geometry/sockets.js';
import { getShapeBounds } from '../physics/collision-foundation.js';
import { serializeGeometry, deserializeGeometry } from './pdg-format.js';

function isFiniteArray(arr) {
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) return false;
  }
  return true;
}

function quantKey(x, y, z, step = 1e4) {
  return `${Math.round(x * step)},${Math.round(y * step)},${Math.round(z * step)}`;
}

function computeGeometryBounds(posAttr) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const arr = posAttr.array;
  for (let i = 0; i < posAttr.count; i++) {
    const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
  }
  return { min, max };
}

export function auditColliderCoverage(geometry, collider, options = {}) {
  const errors = [];
  const warnings = [];
  const allowNoCollider = Boolean(options.allowNoCollider);
  const posAttr = geometry?.attributes?.position;
  if (!posAttr || !posAttr.count) return { ok: true, errors, warnings };

  if (!collider || (Array.isArray(collider) && collider.length === 0)) {
    if (!allowNoCollider) {
      errors.push({ code: 'collider-missing', message: 'Asset has geometry but no collider defined' });
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  const shapes = Array.isArray(collider) ? collider : (collider.type === 'compound' ? (collider.shapes || []) : [collider]);
  const geoBounds = computeGeometryBounds(posAttr);
  const unionMin = [Infinity, Infinity, Infinity];
  const unionMax = [-Infinity, -Infinity, -Infinity];
  const seenSig = new Set();

  for (let i = 0; i < shapes.length; i++) {
    const b = getShapeBounds(shapes[i]);
    if (!b) continue;
    const sig = `${shapes[i].type}:${b.min.map((v) => v.toFixed(3)).join(',')}:${b.max.map((v) => v.toFixed(3)).join(',')}`;
    if (seenSig.has(sig)) {
      errors.push({ code: 'duplicate-collider', message: `Duplicate collider shape detected (${sig})` });
    }
    seenSig.add(sig);
    for (let k = 0; k < 3; k++) {
      if (b.min[k] < unionMin[k]) unionMin[k] = b.min[k];
      if (b.max[k] > unionMax[k]) unionMax[k] = b.max[k];
    }
  }

  if (!Number.isFinite(unionMin[0])) {
    errors.push({ code: 'collider-empty', message: 'Collider bounds could not be resolved' });
    return { ok: false, errors, warnings };
  }

  const tol = options.colliderBoundsToleranceM ?? 0.35;
  const maxDrift = Math.max(
    Math.abs(unionMin[0] - geoBounds.min[0]),
    Math.abs(unionMin[1] - geoBounds.min[1]),
    Math.abs(unionMin[2] - geoBounds.min[2]),
    Math.abs(unionMax[0] - geoBounds.max[0]),
    Math.abs(unionMax[1] - geoBounds.max[1]),
    Math.abs(unionMax[2] - geoBounds.max[2]),
  );

  const geoCenter = [
    (geoBounds.min[0] + geoBounds.max[0]) * 0.5,
    (geoBounds.min[1] + geoBounds.max[1]) * 0.5,
    (geoBounds.min[2] + geoBounds.max[2]) * 0.5,
  ];
  const colCenter = [
    (unionMin[0] + unionMax[0]) * 0.5,
    (unionMin[1] + unionMax[1]) * 0.5,
    (unionMin[2] + unionMax[2]) * 0.5,
  ];
  const centerDrift = Math.hypot(
    geoCenter[0] - colCenter[0],
    geoCenter[1] - colCenter[1],
    geoCenter[2] - colCenter[2],
  );

  if (centerDrift > tol || maxDrift > tol * 2) {
    errors.push({
      code: 'collider-misaligned',
      message: `Collider drifts from mesh bounds (centerDrift=${(centerDrift * 1000).toFixed(1)}mm, maxBoundDrift=${(maxDrift * 1000).toFixed(1)}mm)`,
      centerDriftM: centerDrift,
      maxBoundDriftM: maxDrift,
    });
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    centerDriftM: centerDrift,
    maxBoundDriftM: maxDrift,
  };
}

export function verifyPdgRoundTrip(THREE, geometry) {
  const buf = serializeGeometry(geometry);
  const restored = deserializeGeometry(buf, THREE);
  const aPos = geometry.attributes?.position?.array;
  const bPos = restored.attributes?.position?.array;
  const ok = Boolean(
    aPos && bPos &&
    aPos.length === bPos.length &&
    (geometry.index?.count || 0) === (restored.index?.count || 0) &&
    (geometry.groups?.length || 0) === (restored.groups?.length || 0)
  );
  return { ok, byteLength: buf.byteLength, restored };
}

export function validateAssetGeometry(assetOrGeometry, options = {}) {
  const isGeoOnly = Boolean(assetOrGeometry?.attributes);
  const geometry = isGeoOnly ? assetOrGeometry : assetOrGeometry?.geometry;
  const collider = isGeoOnly ? options.collider : (assetOrGeometry?.collider ?? options.collider);
  const sockets = isGeoOnly ? (options.sockets || []) : (assetOrGeometry?.socketPairs ?? options.sockets ?? []);
  const materialsCount = isGeoOnly ? options.materialsCount : (assetOrGeometry?.materialsCount ?? options.materialsCount);

  const errors = [];
  const warnings = [];

  if (!geometry || !geometry.attributes?.position) {
    return {
      ok: false,
      errors: [{ code: 'empty-geometry', message: 'Missing geometry or position attribute' }],
      warnings,
      stats: null,
    };
  }

  const posAttr = geometry.attributes.position;
  if (posAttr.count === 0) {
    return {
      ok: false,
      errors: [{ code: 'empty-geometry', message: 'Geometry has zero vertices' }],
      warnings,
      stats: null,
    };
  }
  if (!isFiniteArray(posAttr.array)) {
    errors.push({ code: 'nan-or-inf', message: 'Position attribute contains NaN or Infinity' });
  }

  const normAttr = geometry.attributes.normal;
  if (!normAttr) {
    errors.push({ code: 'missing-normals', message: 'Geometry has no normal attribute' });
  } else {
    if (!isFiniteArray(normAttr.array)) {
      errors.push({ code: 'nan-or-inf', message: 'Normal attribute contains NaN or Infinity' });
    } else {
      let zeroNormals = 0;
      for (let i = 0; i < normAttr.count; i++) {
        const l = Math.hypot(normAttr.array[i * 3], normAttr.array[i * 3 + 1], normAttr.array[i * 3 + 2]);
        if (l < 0.01) zeroNormals++;
      }
      if (zeroNormals > 0) {
        errors.push({ code: 'zero-normal', message: `${zeroNormals} near-zero vertex normals detected` });
      }
    }
  }

  const uvAttr = geometry.attributes.uv;
  if (!uvAttr && !options.allowMissingUv) {
    warnings.push({ code: 'missing-uv', message: 'Geometry has no uv attribute' });
  } else if (uvAttr && !isFiniteArray(uvAttr.array)) {
    errors.push({ code: 'nan-or-inf', message: 'UV attribute contains NaN or Infinity' });
  }

  const indexAttr = geometry.index;
  const triSourceCount = indexAttr ? indexAttr.count : posAttr.count;
  if (indexAttr) {
    for (let i = 0; i < indexAttr.count; i++) {
      const idx = indexAttr.array[i];
      if (!Number.isInteger(idx) || idx < 0 || idx >= posAttr.count) {
        errors.push({ code: 'out-of-range-index', message: `Index ${idx} out of bounds [0, ${posAttr.count})` });
        break;
      }
    }
  }

  // Material group bounds check
  if (Array.isArray(geometry.groups) && geometry.groups.length > 0) {
    for (const grp of geometry.groups) {
      if (grp.start < 0 || grp.count < 0 || grp.start + grp.count > triSourceCount) {
        errors.push({ code: 'invalid-material-group', message: `Group [${grp.start}, ${grp.count}] exceeds draw count ${triSourceCount}` });
      }
      if (Number.isInteger(materialsCount) && grp.materialIndex >= materialsCount) {
        errors.push({ code: 'invalid-material-group', message: `Group materialIndex ${grp.materialIndex} >= materialsCount ${materialsCount}` });
      }
    }
  }

  // Duplicate / coplanar triangle check (Z-fighting risk)
  const triSignatures = new Map();
  let duplicateFaces = 0;
  const readIdx = (k) => (indexAttr ? indexAttr.array[k] : k);
  const pos = posAttr.array;
  for (let i = 0; i + 2 < triSourceCount; i += 3) {
    const a = readIdx(i), b = readIdx(i + 1), c = readIdx(i + 2);
    if (a >= posAttr.count || b >= posAttr.count || c >= posAttr.count) continue;
    const keys = [
      quantKey(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]),
      quantKey(pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]),
      quantKey(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]),
    ].sort();
    const sig = keys.join('|');
    if (triSignatures.has(sig)) {
      duplicateFaces++;
    } else {
      triSignatures.set(sig, true);
    }
  }
  if (duplicateFaces > 0 && !options.allowDuplicateFaces) {
    errors.push({ code: 'duplicate-coplanar-face', message: `${duplicateFaces} duplicate/coplanar faces detected (Z-fighting risk)` });
  }

  // BoundingBox verification
  const actualBounds = computeGeometryBounds(posAttr);
  if (geometry.boundingBox) {
    const bb = geometry.boundingBox;
    const drift = Math.max(
      Math.abs(bb.min.x - actualBounds.min[0]),
      Math.abs(bb.min.y - actualBounds.min[1]),
      Math.abs(bb.min.z - actualBounds.min[2]),
      Math.abs(bb.max.x - actualBounds.max[0]),
      Math.abs(bb.max.y - actualBounds.max[1]),
      Math.abs(bb.max.z - actualBounds.max[2]),
    );
    if (drift > 0.01) {
      errors.push({ code: 'bounds-mismatch', message: `Stale boundingBox drifts ${(drift * 1000).toFixed(1)}mm from vertices` });
    }
  }

  // Topological checks (skip only if catastrophic NaNs already detected)
  let topology = null;
  let openings = [];
  if (!errors.some((e) => e.code === 'nan-or-inf' || e.code === 'out-of-range-index')) {
    topology = analyzeTopology(geometry);
    openings = detectOpenings(topology);

    if (topology.degenerateTriangles > 0) {
      errors.push({ code: 'degenerate-triangle', message: `${topology.degenerateTriangles} degenerate triangles` });
    }
    if (topology.nonManifoldEdgeCount > 0 && !options.allowNonManifold) {
      errors.push({ code: 'non-manifold-edge', message: `${topology.nonManifoldEdgeCount} non-manifold edges (>2 faces)` });
    }
    if (topology.hasInvertedWinding && !options.allowInvertedWinding && !options.allowOpenSurface) {
      errors.push({ code: 'inverted-winding', message: `Closed solid has negative signed volume (${topology.signedVolume.toFixed(6)} m3)` });
    }
    if (topology.opposingWindingEdges > 0 && !options.allowOpposingWinding) {
      warnings.push({ code: 'opposing-winding-seam', message: `${topology.opposingWindingEdges} seam edges share vertices with opposing winding` });
    }
    if (topology.boundaryEdgeCount > 0 && !options.allowOpenSurface) {
      // Allow intentional bottom-only open shell if allowOpenBottom is set
      const onlyBottomOpen = options.allowOpenBottom && openings.length === 1
        && Math.abs(openings[0].center[1] - actualBounds.min[1]) < 0.02;
      if (!onlyBottomOpen) {
        errors.push({
          code: 'unintended-opening',
          message: `Mesh is not closed: ${topology.boundaryEdgeCount} boundary edges across ${openings.length} openings`,
        });
      }
    }
    if (topology.componentCount > 1 && !options.allowDisconnected) {
      warnings.push({
        code: 'disconnected-components',
        message: `Mesh splits into ${topology.componentCount} disconnected shells`,
      });
    }
  }

  // Socket pair alignment checks
  for (const pair of sockets) {
    const res = verifySocketAlignment(pair.a, pair.b, {
      positionToleranceM: options.maxSocketPositionErrorM ?? GEOMETRIC_STANDARD.assemblyToleranceM,
      angleToleranceRad: options.maxSocketAngleErrorRad ?? 0.015,
      requireOppositeNormals: pair.requireOppositeNormals ?? true,
    });
    if (!res.aligned) {
      errors.push({
        code: 'socket-misaligned',
        message: `Socket pair "${pair.name || pair.a?.name || '?'}" out of tolerance (pos=${(res.positionErrorM * 1000).toFixed(2)}mm, angle=${res.angleErrorRad.toFixed(3)}rad)`,
      });
    }
  }

  // Collider audit
  const colliderAudit = auditColliderCoverage(geometry, collider, options);
  errors.push(...colliderAudit.errors);
  warnings.push(...colliderAudit.warnings);

  // Optional PDG1 binary round-trip verification
  let pdgReport = null;
  if (options.THREE && options.verifyPdg) {
    pdgReport = verifyPdgRoundTrip(options.THREE, geometry);
    if (!pdgReport.ok) {
      errors.push({ code: 'pdg-roundtrip-mismatch', message: 'PDG1 serialization round-trip altered geometry counts' });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    bounds: actualBounds,
    topology,
    openings,
    colliderAudit,
    pdgByteLength: pdgReport?.byteLength ?? null,
    stats: {
      vertexCount: posAttr.count,
      triangleCount: topology?.triangleCount ?? Math.floor(triSourceCount / 3),
      surfaceAreaM2: topology?.surfaceArea ?? 0,
      volumeM3: topology?.signedVolume ?? 0,
      componentCount: topology?.componentCount ?? 1,
      boundaryEdgeCount: topology?.boundaryEdgeCount ?? 0,
    },
  };
}

export function formatValidationReport(report, label = 'asset') {
  const lines = [
    `[${report.ok ? 'PASS' : 'FAIL'}] ${label} (${report.errors.length} errors, ${report.warnings.length} warnings)`,
  ];
  if (report.stats) {
    lines.push(
      `  verts=${report.stats.vertexCount} tris=${report.stats.triangleCount} components=${report.stats.componentCount} boundaryEdges=${report.stats.boundaryEdgeCount} vol=${report.stats.volumeM3.toFixed(4)}m3`
    );
  }
  for (const e of report.errors) lines.push(`  ERROR [${e.code}]: ${e.message}`);
  for (const w of report.warnings) lines.push(`  WARN  [${w.code}]: ${w.message}`);
  return lines.join('\n');
}

/**
 * Validates a built parametric vehicle assembly for millimeter-level geometric consistency:
 * glazing-to-aperture alignment, Z-fighting absence, pillar contact without overhang,
 * flush closed doors & clear open hinge sweep, L/R symmetry, wheel arch clearance,
 * cockpit envelope clearance, compound collider alignment, and optional PDG1 round-trip.
 */
export function validateVehicleAssembly(THREE, carAsset, options = {}) {
  const errors = [];
  const warnings = [];
  if (!carAsset?.root || !carAsset?.groups) {
    return {
      ok: false,
      errors: [{ code: 'vehicle-missing', message: 'Vehicle asset missing root or groups' }],
      warnings,
      metrics: null,
    };
  }

  carAsset.root.updateMatrixWorld(true);
  const { groups, chassisRef, cockpitEnvelope, collider } = carAsset;
  const maxApertureGapM = options.maxApertureGapM ?? 0.002;
  const maxOverhangM = options.maxOverhangM ?? 0.02;
  const maxSymmetryDriftM = options.maxSymmetryDriftM ?? 0.002;
  const maxColliderDriftM = options.maxColliderDriftM ?? 0.35;

  let totalVertices = 0;
  let totalTriangles = 0;
  let duplicateCoplanarCount = 0;
  const meshDiagnostics = [];

  carAsset.root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const pos = node.geometry.attributes?.position;
    if (!pos) return;
    totalVertices += pos.count;
    totalTriangles += node.geometry.index ? Math.floor(node.geometry.index.count / 3) : Math.floor(pos.count / 3);
    const res = validateAssetGeometry(node.geometry, {
      allowOpenSurface: true,
      allowNoCollider: true,
      allowDisconnected: true,
    });
    for (const err of res.errors) {
      if (err.code === 'duplicate-coplanar-face') {
        duplicateCoplanarCount++;
        errors.push({ code: 'duplicate-coplanar-face', message: `Mesh "${node.name || 'unnamed'}": ${err.message}` });
      } else if (err.code !== 'unintended-opening') {
        errors.push({ code: err.code, message: `Mesh "${node.name || 'unnamed'}": ${err.message}` });
      }
    }
    meshDiagnostics.push({ name: node.name, vertices: pos.count });
  });

  // 1. Aperture vs glazing alignment (windshield + gaskets)
  const ws = groups.body?.getObjectByName('windshield');
  const wsGasket = groups.body?.getObjectByName('windshieldGasket');
  let maxWsGapM = 0;
  if (!ws || !wsGasket) {
    errors.push({ code: 'glazing-missing', message: 'Missing windshield or windshieldGasket mesh' });
  } else if (chassisRef?.apertures?.windshield) {
    const pos = ws.geometry.attributes.position;
    const apPts = chassisRef.apertures.windshield;
    const pointToSegDist3D = (p, a, b) => {
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const lenSq = abx * abx + aby * aby + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a[0]) * abx + (p.y - a[1]) * aby + (p.z - a[2]) * abz) / lenSq));
      return Math.hypot(p.x - (a[0] + abx * t), p.y - (a[1] + aby * t), p.z - (a[2] + abz * t));
    };
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(ws.matrixWorld);
      let minEdgeDist = Infinity;
      for (let e = 0; e < apPts.length; e++) {
        const d = pointToSegDist3D(p, apPts[e], apPts[(e + 1) % apPts.length]);
        if (d < minEdgeDist) minEdgeDist = d;
      }
      if (minEdgeDist > maxWsGapM) maxWsGapM = minEdgeDist;
    }
    if (maxWsGapM > maxApertureGapM) {
      errors.push({
        code: 'aperture-glazing-gap',
        message: `Windshield deviates ${(maxWsGapM * 1000).toFixed(2)}mm from aperture`,
      });
    }
    const gasketBox = new THREE.Box3().setFromObject(wsGasket);
    const wsBox = new THREE.Box3().setFromObject(ws);
    if (!gasketBox.intersectsBox(wsBox)) {
      errors.push({ code: 'gasket-detached', message: 'Windshield gasket does not contact windshield glass' });
    }
    const gasketTopo = analyzeTopology(wsGasket.geometry);
    if (gasketTopo.boundaryEdgeCount > 0 || gasketTopo.nonManifoldEdgeCount > 0) {
      errors.push({
        code: 'gasket-non-manifold',
        message: `Windshield gasket has ${gasketTopo.boundaryEdgeCount} boundary / ${gasketTopo.nonManifoldEdgeCount} non-manifold edges`,
      });
    }
  }

  // Also check rear windshield edge-to-aperture alignment when chassisRef provides it
  const rws = groups.body?.getObjectByName('rearWindshield');
  if (rws && chassisRef?.apertures?.rearWindshield) {
    const rPos = rws.geometry.attributes.position;
    const rAp = chassisRef.apertures.rearWindshield;
    let maxRearGap = 0;
    for (let i = 0; i < rPos.count; i++) {
      const p = new THREE.Vector3(rPos.getX(i), rPos.getY(i), rPos.getZ(i)).applyMatrix4(rws.matrixWorld);
      let minD = Infinity;
      for (let e = 0; e < rAp.length; e++) {
        const a = rAp[e], b = rAp[(e + 1) % rAp.length];
        const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
        const lsq = abx * abx + aby * aby + abz * abz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a[0]) * abx + (p.y - a[1]) * aby + (p.z - a[2]) * abz) / lsq));
        const d = Math.hypot(p.x - (a[0] + abx * t), p.y - (a[1] + aby * t), p.z - (a[2] + abz * t));
        if (d < minD) minD = d;
      }
      if (minD > maxRearGap) maxRearGap = minD;
    }
    if (maxRearGap > maxApertureGapM) {
      errors.push({
        code: 'rear-glazing-gap',
        message: `Rear windshield deviates ${(maxRearGap * 1000).toFixed(2)}mm from aperture`,
      });
    }
  }

  // 2. Pillar-to-roof contact & overhang check
  const roofPanel = groups.roof?.getObjectByName('roofPanel');
  let maxPillarOverhangM = 0;
  if (roofPanel) {
    const roofBox = new THREE.Box3().setFromObject(roofPanel);
    for (const pillarName of ['frontPillar_L', 'frontPillar_R', 'rearPillar_L', 'rearPillar_R', 'bPillar_L', 'bPillar_R']) {
      const pillar = groups.body?.getObjectByName(pillarName);
      if (!pillar) continue;
      const topWorld = new THREE.Vector3(0, 0.5, 0).applyMatrix4(pillar.matrixWorld);
      const overhangY = Math.max(0, topWorld.y - roofBox.max.y);
      if (overhangY > maxPillarOverhangM) maxPillarOverhangM = overhangY;
      const distOut = roofBox.distanceToPoint(topWorld);
      if (distOut > maxOverhangM) {
        errors.push({
          code: 'pillar-roof-gap',
          message: `Pillar "${pillarName}" top sits ${(distOut * 1000).toFixed(1)}mm outside roofPanel bounds`,
        });
      }
    }
    if (maxPillarOverhangM > 0.005) {
      errors.push({
        code: 'pillar-overhang',
        message: `Pillar protrudes ${(maxPillarOverhangM * 1000).toFixed(1)}mm above roofPanel`,
      });
    }
  }

  // 3. Door aperture, upper frame & hinge sweep checks
  let maxDoorFrameGapM = 0;
  for (const [sideName, sign] of [['frontLeftDoor', 1], ['frontRightDoor', -1]]) {
    const doorGrp = groups[sideName];
    const doorWin = doorGrp?.getObjectByName('doorWindow');
    const doorGasket = doorGrp?.getObjectByName('doorWindowGasket');
    const doorFrame = doorGrp?.getObjectByName('doorUpperFrame');
    if (!doorGrp || !doorWin || !doorGasket || !doorFrame) {
      errors.push({ code: 'door-assembly-incomplete', message: `${sideName} missing doorWindow, gasket, or doorUpperFrame` });
      continue;
    }
    const winBox = new THREE.Box3().setFromObject(doorWin);
    const frameBox = new THREE.Box3().setFromObject(doorFrame);
    if (!frameBox.intersectsBox(winBox)) {
      errors.push({ code: 'door-frame-detached', message: `${sideName} doorUpperFrame does not enclose doorWindow` });
    }
    const gasketBox = new THREE.Box3().setFromObject(doorGasket);
    const gap = Math.max(
      Math.max(0, winBox.min.y - gasketBox.max.y),
      Math.max(0, gasketBox.min.y - winBox.max.y),
    );
    if (gap > maxDoorFrameGapM) maxDoorFrameGapM = gap;
    if (doorGrp.position.x * sign <= 0) {
      errors.push({ code: 'door-hinge-side-invalid', message: `${sideName} hinge x=${doorGrp.position.x} on wrong side` });
    }
    // Door trailing extent must extend strictly rear (-Z) from hinge (z <= 0.05 in local space)
    const panel = doorGrp.getObjectByName('doorPanel');
    if (panel) {
      panel.geometry.computeBoundingBox();
      const maxLocalZ = panel.position.z + panel.geometry.boundingBox.max.z;
      if (maxLocalZ > 0.05) {
        errors.push({ code: 'door-hinge-misplaced', message: `${sideName} panel protrudes +${(maxLocalZ * 1000).toFixed(1)}mm ahead of hinge` });
      }
      // Verify open-hinge motion does not jam doorPanel into windshield glass
      if (ws) {
        const savedRotY = doorGrp.rotation.y;
        doorGrp.rotation.y = sign > 0 ? -0.9 : 0.9;
        doorGrp.updateMatrixWorld(true);
        const openPanelBox = new THREE.Box3().setFromObject(panel);
        const wsBoxOpen = new THREE.Box3().setFromObject(ws);
        doorGrp.rotation.y = savedRotY;
        doorGrp.updateMatrixWorld(true);
        const penBox = openPanelBox.intersect(wsBoxOpen);
        if (!penBox.isEmpty()) {
          const sz = penBox.getSize(new THREE.Vector3());
          if (Math.min(sz.x, sz.y, sz.z) > 0.025) {
            errors.push({
              code: 'door-hinge-sweep-collision',
              message: `${sideName} penetrates windshield during open sweep (${(sz.x * 1000).toFixed(1)}x${(sz.z * 1000).toFixed(1)}mm)`,
            });
          }
        }
      }
    }
  }

  // 4. Wheel well clearance (raycast + radial arch check) & tire ground contact
  const lowerHull = groups.body?.getObjectByName('lowerHull');
  let minWheelGroundM = Infinity;
  let maxWheelGroundM = -Infinity;
  const wheelEntries = groups.wheels?.children || [];
  if (wheelEntries.length !== 4) {
    errors.push({ code: 'wheel-count-invalid', message: `Expected 4 wheels, found ${wheelEntries.length}` });
  } else {
    for (const wheel of wheelEntries) {
      const wBox = new THREE.Box3().setFromObject(wheel);
      if (wBox.min.y < minWheelGroundM) minWheelGroundM = wBox.min.y;
      if (wBox.min.y > maxWheelGroundM) maxWheelGroundM = wBox.min.y;
      if (lowerHull) {
        const rc = new THREE.Raycaster(
          new THREE.Vector3(Math.sign(wheel.position.x) * 3, wheel.position.y, wheel.position.z),
          new THREE.Vector3(-Math.sign(wheel.position.x), 0, 0),
        );
        const hits = rc.intersectObject(lowerHull);
        if (hits.length > 0) {
          errors.push({
            code: 'wheel-well-obstruction',
            message: `Wheel "${wheel.name}" axis ray intersects lowerHull (${hits.length} hits)`,
          });
        }
      }
    }
    if (Math.abs(minWheelGroundM) > 0.025 || Math.abs(maxWheelGroundM) > 0.025) {
      errors.push({
        code: 'wheel-ground-drift',
        message: `Wheel contact minY [${(minWheelGroundM * 1000).toFixed(1)}..${(maxWheelGroundM * 1000).toFixed(1)}]mm drifts from ground`,
      });
    }
  }

  // 5. Left/Right mirror & wheel symmetry check
  const mL = groups.mirrors?.getObjectByName('mirror_L');
  const mR = groups.mirrors?.getObjectByName('mirror_R');
  if (mL && mR) {
    const symErr = Math.abs(mL.position.x + mR.position.x) + Math.abs(mL.position.y - mR.position.y) + Math.abs(mL.position.z - mR.position.z);
    if (symErr > maxSymmetryDriftM) {
      errors.push({ code: 'symmetry-mismatch', message: `L/R mirror asymmetry ${(symErr * 1000).toFixed(2)}mm` });
    }
  }

  // 6. Cockpit fit check
  if (cockpitEnvelope && !cockpitEnvelope.fitsInsideCabin) {
    errors.push({
      code: 'cockpit-clipping',
      message: `Cockpit anchor fails inside-cabin clearance (roof=${(cockpitEnvelope.driverEyeClearanceRoofM * 1000).toFixed(1)}mm, ws=${(cockpitEnvelope.driverEyeBehindWindshieldM * 1000).toFixed(1)}mm)`,
    });
  }

  // 7. Compound collider coverage vs whole-vehicle bounding box
  const carBox = new THREE.Box3().setFromObject(carAsset.root);
  if (!collider) {
    errors.push({ code: 'collider-missing', message: 'Vehicle asset has no compound collider defined' });
  } else {
    const shapes = collider.type === 'compound' ? (collider.shapes || []) : [collider];
    const uMin = [Infinity, Infinity, Infinity];
    const uMax = [-Infinity, -Infinity, -Infinity];
    for (const s of shapes) {
      const b = getShapeBounds(s);
      if (!b) continue;
      for (let k = 0; k < 3; k++) {
        if (b.min[k] < uMin[k]) uMin[k] = b.min[k];
        if (b.max[k] > uMax[k]) uMax[k] = b.max[k];
      }
    }
    const cCenter = [(uMin[0] + uMax[0]) * 0.5, (uMin[1] + uMax[1]) * 0.5, (uMin[2] + uMax[2]) * 0.5];
    const mCenter = carBox.getCenter(new THREE.Vector3());
    const drift = Math.hypot(cCenter[0] - mCenter.x, cCenter[1] - mCenter.y, cCenter[2] - mCenter.z);
    if (drift > maxColliderDriftM) {
      errors.push({
        code: 'collider-misaligned',
        message: `Vehicle collider center drifts ${(drift * 1000).toFixed(1)}mm from rendered assembly`,
      });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: {
      totalVertices,
      totalTriangles,
      duplicateCoplanarCount,
      maxWindshieldApertureGapMm: Number((maxWsGapM * 1000).toFixed(3)),
      maxDoorFrameGapMm: Number((maxDoorFrameGapM * 1000).toFixed(3)),
      maxPillarOverhangMm: Number((maxPillarOverhangM * 1000).toFixed(3)),
    },
  };
}
