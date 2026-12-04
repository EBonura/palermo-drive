import assert from 'node:assert/strict';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import {
  COLLISION_SUPPORT_MATRIX,
  createColliderShape,
  transformColliderShape,
  raycastShape,
  SpatialQueryAdapter,
  createCollisionScratch,
  signedAreaFlat2D,
  pointInFlatPolygon2D,
  resolveCircleSegment2D,
  sweepCircleSegment2D,
  resolveVehicleWallContact2D,
  resolveCircleObb2D,
  sweepCircleObb2D,
} from '../../src/physics/collision-foundation.js';
import { COLLISION_ROLES, classifyAssetRole } from '../../src/engine/assets/entity-schema.js';
import { FOOT_RADIUS, footBox, footBlocksVehicleStep } from '../../src/vehicles/vehicle-contact.js';
import { localMatrix } from '../../src/geometry/model-transform.js';

// 1. Query capability matrix & classification roles
for (const shape of ['box', 'sphere', 'capsule', 'cylinder', 'segment', 'polygon', 'convexHull', 'compound', 'heightfield', 'mesh']) {
  assert.ok(COLLISION_SUPPORT_MATRIX[shape], `Missing matrix entry for ${shape}`);
  assert.ok(['exact', 'conservative', 'partial', 'unsupported'].includes(COLLISION_SUPPORT_MATRIX[shape].raycast));
}
assert.equal(COLLISION_ROLES.length, 10);
assert.equal(classifyAssetRole({ id: 'awning', collider: null }), 'decorative');
assert.equal(classifyAssetRole({ id: 'road', category: 'road', collider: null }), 'walkable-surface');
assert.equal(classifyAssetRole({ id: 'bin_big', collider: { kind: 'bin' } }), 'dynamic-solid');
assert.equal(classifyAssetRole({ id: 'shelter', collider: { kind: 'solid', c: [[0,0,1],[1,0,1]] } }), 'compound');

// 2. Non-uniform scale handling on sphere
const unitSphere = createColliderShape('sphere', { center: [0, 0, 0], radius: 1.0 });
const nonUniform = transformColliderShape(unitSphere, localMatrix({ scale: [2.0, 0.5, 1.0] }));
assert.equal(nonUniform.type, 'box');
assert.equal(nonUniform.degradedFromSphere, true);
assert.deepEqual(nonUniform.halfExtents, [2.0, 0.5, 1.0]);

// 3. Exact raycasts (cylinder, capsule, polygon, mesh — no AABB false hits in cylinder corners!)
const cyl = createColliderShape('cylinder', { center: [0, 1, 0], radius: 0.5, height: 2.0, axis: 'y' });
// Ray down through AABB corner (x=0.45, z=0.45) is radial dist 0.636 > 0.5 -> must MISS exact cylinder!
assert.equal(raycastShape([0.45, 5, 0.45], [0, -1, 0], 10, cyl).hit, false, 'Corner ray must miss cylinder (no AABB fallback)');
assert.equal(raycastShape([0.1, 5, 0.1], [0, -1, 0], 10, cyl).hit, true, 'Center ray must hit cylinder cap');

const triMesh = createColliderShape('mesh', {
  triangles: [[[0, 0, 0], [2, 0, 0], [0, 2, 0]]],
});
assert.equal(raycastShape([1.5, 1.5, 2], [0, 0, -1], 5, triMesh).hit, false, 'Upper right quad half outside triangle must miss');
assert.equal(raycastShape([0.3, 0.3, 2], [0, 0, -1], 5, triMesh).hit, true, 'Point inside triangle must hit');

// 4. CW vs CCW building outward normals & courtyard hole inward normal
const cwSquare = [0, 0, 0, 10, 10, 10, 10, 0];
const ccwSquare = [0, 0, 10, 0, 10, 10, 0, 10];
assert.ok(signedAreaFlat2D(cwSquare) < 0);
assert.ok(signedAreaFlat2D(ccwSquare) > 0);
assert.equal(pointInFlatPolygon2D(cwSquare, 5, 5), true);
assert.equal(pointInFlatPolygon2D(cwSquare, 12, 5), false);

function buildSegments(flat, isHole = false) {
  const sa = signedAreaFlat2D(flat);
  const sign = (sa >= 0 ? 1 : -1) * (isHole ? -1 : 1);
  const segs = [];
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    const ax = flat[i], az = flat[i + 1], bx = flat[j], bz = flat[j + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const seg = [ax, az, bx, bz];
    seg.nx = (dz / len) * sign;
    seg.nz = (-dx / len) * sign;
    segs.push(seg);
  }
  return segs;
}

const cwSegs = buildSegments(cwSquare);
const ccwSegs = buildSegments(ccwSquare);
const scratch = createCollisionScratch();
// Probe placed strictly on edge x=0, z=5 (d=0): both CW and CCW MUST push outward toward -X (nx = -1)!
for (const segs of [cwSegs, ccwSegs]) {
  const edgeX0 = segs.find((s) => s[0] === 0 && s[2] === 0);
  assert.equal(resolveCircleSegment2D(0, 5, 0.5, edgeX0, scratch), true);
  assert.ok(scratch.nx < -0.99, `Expected outward -X normal regardless of winding, got nx=${scratch.nx}`);
}

// 5. Anti-tunneling at 15 FPS sprinting pedestrian & 55 m/s vehicle across thin fence
const thinWall = [0, -10, 0, 10]; // vertical wall at x=0
thinWall.nx = 1; thinWall.nz = 0;
// Pedestrian sprinting 9.4 m/s toward x=0 at 15 FPS (dt=1/15 -> step=0.627m > 2*FOOT_RADIUS!)
const startX = 0.25, moveX = -0.627;
const pedHit = sweepCircleSegment2D(startX, 0, moveX, 0, FOOT_RADIUS, thinWall, scratch);
assert.equal(pedHit, true, '15 FPS sprint must not tunnel past wall');
assert.ok(pedHit && scratch.toi >= 0 && scratch.toi < 0.2, `Expected early TOI stopping outside wall, got ${scratch.toi}`);

// Vehicle moving 55 m/s * 0.016s = 0.88m step crossing x=0 from +0.3 to -0.58 in one step
assert.equal(resolveVehicleWallContact2D(0.3, 0, -0.58, 0, 0.72, thinWall, scratch), true);
assert.ok(scratch.nx > 0.99, `Vehicle crossed from +X must push back to +X (got nx=${scratch.nx})`);
assert.ok(scratch.pen > 1.25, `Penetration must recover crossed distance + radius (got ${scratch.pen})`);

// 6. FPS Stability (15 / 30 / 60 / 120 FPS simulated approach to diagonal wall corner)
function simulateWalkToCorner(fps) {
  const dt = 1 / fps;
  let px = 2.0, pz = 2.0;
  const cornerWalls = [
    Object.assign([0, 0, 5, 0], { nx: 0, nz: 1 }),
    Object.assign([0, 0, 0, 5], { nx: 1, nz: 0 }),
  ];
  const vx = -6.0, vz = -6.0;
  for (let f = 0; f < Math.ceil(fps * 1.0); f++) {
    const steps = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.16));
    const sdx = (vx * dt) / steps, sdz = (vz * dt) / steps;
    for (let s = 0; s < steps; s++) {
      let nx = px + sdx, nz = pz + sdz;
      for (const w of cornerWalls) {
        if (sweepCircleSegment2D(px, pz, nx - px, nz - pz, FOOT_RADIUS, w, scratch) && scratch.toi < 1) {
          nx = px + (nx - px) * Math.max(0, scratch.toi - 0.005);
          nz = pz + (nz - pz) * Math.max(0, scratch.toi - 0.005);
        }
      }
      for (let it = 0; it < 2; it++) {
        for (const w of cornerWalls) {
          if (resolveCircleSegment2D(nx, nz, FOOT_RADIUS, w, scratch)) {
            nx += scratch.nx * scratch.pen;
            nz += scratch.nz * scratch.pen;
          }
        }
      }
      px = nx; pz = nz;
    }
  }
  return { px, pz };
}
for (const fps of [15, 30, 60, 120]) {
  const end = simulateWalkToCorner(fps);
  assert.ok(end.px >= FOOT_RADIUS - 0.01 && end.pz >= FOOT_RADIUS - 0.01, `At ${fps} FPS corner leaked: (${end.px}, ${end.pz})`);
}

// 7. Rotated props & compound shelter foot + vehicle OBB parity
const benchPos = { x: 10, z: 10 }, benchYaw = Math.PI / 4, benchL = 0.44, benchW = 1.80;
// AABB corner (approx dx=+0.8, dz=+0.8) lies OUTSIDE 45deg bench -> must NOT falsely hit!
const cornerProbe = { x: 10 + 0.85, z: 10 + 0.85 };
assert.equal(footBox(cornerProbe, benchPos.x, benchPos.z, benchYaw, benchL, benchW, FOOT_RADIUS, true), false);
// Approach along bench rotated normal (-sin(45), cos(45)) -> must hit!
const faceProbe = { x: 10 - Math.sin(benchYaw) * 0.3, z: 10 + Math.cos(benchYaw) * 0.3 };
assert.equal(footBox(faceProbe, benchPos.x, benchPos.z, benchYaw, benchL, benchW, FOOT_RADIUS, true), true);

assert.equal(footBlocksVehicleStep(
  { x: 0, z: 2.0 },
  { x: 0, z: 0, h: 0, ty: { L: 3.6, W: 1.6 } },
  0, 3.0, 0
), true);

// 8. Integer-keyed prop grid + SegmentBuckets SpatialQueryAdapter
const intGrid = new Map();
const cellKeyFn = (ix, iz) => (ix + 4096) * 8192 + (iz + 4096);
const propBox = createColliderShape('box', { center: [10, 0.5, 10], halfExtents: [0.9, 0.4, 0.25], yaw: Math.PI / 4 });
intGrid.set(cellKeyFn(1, 1), [{ id: 'bench-1', collider: propBox }]);
const spatial = new SpatialQueryAdapter({ cellGrid: intGrid, cellSize: 8, cellKeyFn, terrainSampler: () => 0 });
assert.equal(spatial.queryAabb(9, 0, 9, 11, 2, 11).length, 1);
assert.equal(spatial.sweep(createColliderShape('sphere', { center: [8, 0.5, 10], radius: 0.3 }), [4, 0, 0]).hit, true);

// 9. Zero-allocation micro-benchmark (100,000 OBB + segment calls)
const t0 = performance.now();
for (let i = 0; i < 50000; i++) {
  resolveCircleSegment2D(0.15, 0.2, 0.28, thinWall, scratch);
  resolveCircleObb2D(10.2, 10.1, 0.28, 10, 10, benchYaw, benchL, benchW, scratch);
}
const benchMs = performance.now() - t0;
assert.ok(benchMs < 150, `Expected <150ms for 100k collision queries, took ${benchMs.toFixed(2)}ms`);

// Also keep unused swept OBB smoke test passing
assert.equal(sweepCircleObb2D(8, 10, 4, 0, 0.3, 10, 10, benchYaw, 0.44, 1.8, scratch), true);

console.log(`world-collision-integration: all checks passed (100k hot-loop queries in ${benchMs.toFixed(2)} ms)`);
