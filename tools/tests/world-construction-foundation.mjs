import assert from 'node:assert/strict';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import {
  GEOMETRIC_STANDARD,
  mm,
  buildExtrudedProfile,
  buildLoftedSections,
  buildSweptProfile,
  buildLatheProfile,
  buildChamferedBox,
  buildParametricSurface,
  mergeIndexedGeometries,
  rectProfile,
  circleProfile,
} from '../../src/geometry/parametric-geometry.js';
import { analyzeTopology, detectOpenings } from '../../src/geometry/topology.js';
import {
  createSocket,
  solveSocketConstraint,
  transformSocket,
  verifySocketAlignment,
} from '../../src/geometry/sockets.js';
import {
  PHYSICAL_SURFACES,
  listPhysicalSurfaces,
  getPhysicalSurface,
  resolveSurfaceMaterial,
  computeContactSurfacePair,
  createMaterialRegistry,
} from '../../src/texture-engine.js';
import {
  validateEntityDefinition,
  compileEntityDefinition,
  createEntityInstance,
  updateEntityTransform,
  toInstanceRecord,
} from '../../src/engine/assets/entity-schema.js';
import {
  createColliderShape,
  deriveColliderFromGeometry,
  collideShapes,
  raycastShape,
  sweepShape,
  SpatialQueryAdapter,
  PlacementValidator,
} from '../../src/physics/collision-foundation.js';
import {
  validateAssetGeometry,
  verifyPdgRoundTrip,
  formatValidationReport,
} from '../../src/baking/geometry-validator.js';
import {
  createWallWithOpenings,
  createWindowUnit,
  createDoorUnit,
  createBalconyAssembly,
  createStairFlight,
} from '../../src/architecture/construction-foundation.js';
import {
  defineChassisReference,
  deriveGlazingFromAperture,
  createCabinDoorAssembly,
  buildVehicleCompoundCollider,
} from '../../src/vehicles/vehicle-construction.js';
import {
  buildPilotBollard,
  buildPilotBusStop,
  buildPilotFacadeBay,
  buildPilotCarCabinDoor,
  buildPilotRotatedBarrier,
} from '../../src/geometry/pilot-assemblies.js';

// 1. Dimensional standards & primitives
assert.equal(GEOMETRIC_STANDARD.unit, 'metre');
assert.equal(mm(1), 0.001);
assert.equal(GEOMETRIC_STANDARD.assemblyToleranceM, 0.001);

const boxSolid = buildChamferedBox(THREE, { width: 1.2, height: 0.8, depth: 0.6, bevel: 0.02 });
const boxTopo = analyzeTopology(boxSolid);
assert.equal(boxTopo.isClosedSolid, true, 'Chamfered box must be closed manifold solid');
assert.equal(boxTopo.boundaryEdgeCount, 0);
assert.equal(boxTopo.nonManifoldEdgeCount, 0);
assert.equal(boxTopo.degenerateTriangles, 0);
assert.equal(boxTopo.hasInvertedWinding, false);
assert.ok(boxTopo.signedVolume > 0.45 && boxTopo.signedVolume < 0.60);

const extrudedWithHole = buildExtrudedProfile(THREE, rectProfile(2, 2), {
  depth: 0.3,
  holes: [rectProfile(0.8, 0.8)],
});
const extTopo = analyzeTopology(extrudedWithHole);
assert.equal(extTopo.isClosedSolid, true, 'Extruded profile with hole must remain closed manifold');
assert.equal(extTopo.boundaryEdgeCount, 0);

const lofted = buildLoftedSections(THREE, [
  circleProfile(0.2, 12).map(([x, z]) => [x, 0, z]),
  circleProfile(0.12, 12).map(([x, z]) => [x, 0.8, z]),
], { closed: false, capStart: true, capEnd: true });
assert.equal(analyzeTopology(lofted).isClosedSolid, true, 'Capped lofted column must be closed solid');

const swept = buildSweptProfile(THREE, rectProfile(0.08, 0.08), [
  [0, 0, 0], [0, 1, 0], [0.6, 1.2, 0],
], { closed: false, capStart: true, capEnd: true });
assert.equal(analyzeTopology(swept).isClosedSolid, true, 'Capped swept pipe must be closed solid');

const paramSurf = buildParametricSurface(THREE, (u, v) => [u - 0.5, Math.sin(u * Math.PI) * 0.1, v - 0.5], 6, 6, {
  thickness: 0.05,
});
assert.equal(analyzeTopology(paramSurf).isClosedSolid, true, 'Thickened parametric shell must be closed solid');

// 2. Topology analyzer failure detection (openings, inverted winding, degenerate triangle)
const openPlane = new THREE.PlaneGeometry(1, 1, 2, 2);
const openTopo = analyzeTopology(openPlane);
assert.equal(openTopo.isOpenSurface, true);
assert.ok(openTopo.boundaryEdgeCount > 0);
const openings = detectOpenings(openTopo);
assert.equal(openings.length, 1);
assert.equal(openings[0].closed, true);

const flippedBox = boxSolid.clone();
if (flippedBox.index) {
  const fIdx = flippedBox.index.array;
  for (let i = 0; i < fIdx.length; i += 3) {
    const tmp = fIdx[i + 1];
    fIdx[i + 1] = fIdx[i + 2];
    fIdx[i + 2] = tmp;
  }
} else {
  const arr = flippedBox.attributes.position.array.slice();
  for (let i = 0; i < arr.length; i += 9) {
    for (let k = 0; k < 3; k++) {
      const tmp = arr[i + 3 + k];
      arr[i + 3 + k] = arr[i + 6 + k];
      arr[i + 6 + k] = tmp;
    }
  }
  flippedBox.setAttribute('position', new THREE.BufferAttribute(arr, 3));
}
assert.equal(analyzeTopology(flippedBox).hasInvertedWinding, true, 'Flipped winding must be flagged');

// 3. Socket alignment (<= 1 mm & failure on > 1 mm)
const parentSock = createSocket({ name: 'wall-hole', position: [2, 1.5, 0.2], normal: [0, 0, 1], up: [0, 1, 0] });
const childSock = createSocket({ name: 'win-mount', position: [0, 0, -0.05], normal: [0, 0, -1], up: [0, 1, 0] });
const alignedMat = solveSocketConstraint(parentSock, childSock, { mode: 'aligned', flipNormal: true });
const alignedChild = transformSocket(childSock, alignedMat);
const alignedCheck = verifySocketAlignment(parentSock, alignedChild, {
  positionToleranceM: mm(1),
  requireOppositeNormals: true,
});
assert.equal(alignedCheck.aligned, true);
assert.ok(alignedCheck.positionErrorM <= GEOMETRIC_STANDARD.assemblyToleranceM);

const badSock = createSocket({ name: 'bad', position: [2.0025, 1.5, 0.2], normal: [0, 0, -1], up: [0, 1, 0] });
const badCheck = verifySocketAlignment(parentSock, badSock, { positionToleranceM: mm(1), requireOppositeNormals: true });
assert.equal(badCheck.aligned, false, '2.5mm drift must violate 1mm assembly tolerance');

// 4. Physical surface materials & entity schema
assert.equal(listPhysicalSurfaces().length, 10);
assert.equal(getPhysicalSurface('tufo'), PHYSICAL_SURFACES.stone);
const reg = createMaterialRegistry();
const resolvedMetal = resolveSurfaceMaterial('metal', { THREE, registry: reg });
assert.equal(resolvedMetal.descriptor.family, 'metal');
assert.equal(reg.refCount(resolvedMetal.descriptor.materialKey), 1);
resolveSurfaceMaterial('metal', { THREE, registry: reg });
assert.equal(reg.refCount(resolvedMetal.descriptor.materialKey), 2);
reg.release(resolvedMetal.descriptor.materialKey);
reg.release(resolvedMetal.descriptor.materialKey);
reg.dispose();

const pairContact = computeContactSurfacePair('rubber', 'asphalt');
assert.ok(pairContact.friction > 0.85);

const entityDef = {
  id: 'palermo-bollard-archetype',
  kind: 'prop',
  surface: 'metal',
  material: { color: 0x44484e },
  geometry: { height: 0.84 },
  collision: { mode: 'solid', layer: 'prop', shapes: [] },
  interaction: { kind: 'inspect', promptIt: 'Dissuasore storico' },
};
assert.equal(validateEntityDefinition(entityDef).ok, true);
const compiledEntity = compileEntityDefinition(entityDef);
const instance = createEntityInstance(compiledEntity, { position: [10, 0, -4], rotation: [0, Math.PI / 4, 0], seed: 7 });
updateEntityTransform(instance, { position: [12, 0, -4] });
const flatRec = toInstanceRecord(instance);
assert.equal(flatRec.matrix.length, 16);
assert.equal(flatRec.matrix[12], 12);

// 5. Collision foundation (10 shapes, orientation invariance, swept anti-tunneling, spatial + placement)
const barrier45 = buildPilotRotatedBarrier(THREE, { yawRad: Math.PI / 4 });
// Sphere inside AABB corner but OUTSIDE rotated 45deg barrier -> must NOT hit!
const aabbCornerProbe = createColliderShape('sphere', { center: [1.0, 0.4, -1.0], radius: 0.15 });
assert.equal(collideShapes(aabbCornerProbe, barrier45.collider).hit, false, 'Rotated OBB must not inflate into AABB corner');
// Sphere hitting face directly at 45 deg normal -> must HIT cleanly!
const faceProbe = createColliderShape('sphere', { center: [0.3, 0.4, -0.3], radius: 0.25 });
const obbHit = collideShapes(faceProbe, barrier45.collider);
assert.equal(obbHit.hit, true);
assert.ok(obbHit.penetration > 0);
assert.ok(Math.abs(Math.hypot(...obbHit.normal) - 1) < 1e-4);

// Box-vs-box OBB SAT rotated test
const carBox = createColliderShape('box', { center: [0.6, 0.5, 0.6], halfExtents: [0.4, 0.4, 0.9], yaw: 0.3 });
assert.equal(collideShapes(carBox, barrier45.collider).hit, true);

// Swept thin wall tunneling test (5 cm thick wall crossed at 3 m displacement in single step)
const thinWall = createColliderShape('box', { center: [0, 1, 0], halfExtents: [2, 1, 0.025], surface: 'concrete' });
const fastSphere = createColliderShape('sphere', { center: [0, 1, 1.5], radius: 0.05, surface: 'rubber' });
const sweepRes = sweepShape(fastSphere, [0, 0, -3.0], thinWall);
assert.equal(sweepRes.hit, true, 'Swept collision must catch fast small sphere crossing 5cm thin wall');
assert.ok(sweepRes.toi > 0.45 && sweepRes.toi < 0.52, `Expected TOI near 0.48, got ${sweepRes.toi}`);

const hullA = createColliderShape('convexHull', { vertices: [[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,1]] });
const hullB = createColliderShape('box', { center: [0.8, 0.5, 0.5], halfExtents: [0.3, 0.3, 0.3] });
assert.equal(collideShapes(hullA, hullB).hit, true);

const capsuleA = createColliderShape('capsule', { a: [0, 0.3, 0], b: [0, 1.4, 0], radius: 0.25 });
const polyBuilding = createColliderShape('polygon', { points: [[0.1, -1], [2, -1], [2, 1], [0.1, 1]], minY: 0, maxY: 4, layer: 'building' });
assert.equal(collideShapes(capsuleA, polyBuilding).hit, true);

const ray = raycastShape([0, 1, 3], [0, 0, -1], 10, thinWall);
assert.equal(ray.hit, true);
assert.ok(Math.abs(ray.distance - 2.975) < 1e-3);

// SpatialQueryAdapter & PlacementValidator
const grid = new Map();
const existingBuilding = { id: 'palazzo-1', kind: 'building', layer: 'building', collider: polyBuilding };
grid.set('0:0', [existingBuilding]);
const spatial = new SpatialQueryAdapter({
  cellGrid: grid,
  cellSize: 8,
  terrainSampler: (x, z) => (x > 5 ? 0.5 : 0),
});
const placement = new PlacementValidator(spatial);
const floatingBollard = {
  id: 'b-float',
  collider: createColliderShape('cylinder', { center: [0, 0.8, 0], radius: 0.1, height: 0.8 }),
  allowedSurfaces: ['sidewalk', 'stone'],
  surfaceAtSite: 'asphalt',
};
const floatReport = placement.validate(floatingBollard, { groundY: 0, surface: 'asphalt' });
assert.equal(floatReport.ok, false);
assert.ok(floatReport.issues.some((i) => i.code === 'floating'));
assert.ok(floatReport.issues.some((i) => i.code === 'wrongSurface'));

const buriedInside = {
  id: 'b-inside',
  collider: createColliderShape('box', { center: [0.3, 0.2, 0], halfExtents: [0.2, 0.5, 0.2] }),
};
const insideReport = placement.validate(buriedInside, { groundY: 0 });
assert.ok(insideReport.issues.some((i) => i.code === 'buried'));
assert.ok(insideReport.issues.some((i) => i.code === 'insideBuilding'));

// 6. Offline Geometry Validator negative cases + PDG1 round-trip
const validBoxReport = validateAssetGeometry(boxSolid, {
  THREE,
  verifyPdg: true,
  collider: deriveColliderFromGeometry(boxSolid, { type: 'box' }),
});
assert.equal(validBoxReport.ok, true, formatValidationReport(validBoxReport, 'valid-box'));
assert.ok(validBoxReport.pdgByteLength > 76);

const nanBox = boxSolid.clone();
nanBox.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nanBox.attributes.position.array), 3));
nanBox.attributes.position.array[0] = Number.NaN;
assert.equal(validateAssetGeometry(nanBox, { allowNoCollider: true }).errors.some((e) => e.code === 'nan-or-inf'), true);

const dupTriGeo = new THREE.BufferGeometry();
dupTriGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
  0,0,0, 1,0,0, 0,1,0,
  0,0,0, 1,0,0, 0,1,0,
]), 3));
dupTriGeo.computeVertexNormals();
assert.equal(
  validateAssetGeometry(dupTriGeo, { allowNoCollider: true, allowOpenSurface: true }).errors.some((e) => e.code === 'duplicate-coplanar-face'),
  true
);

// 7. Building & Vehicle Parametric Foundations
const accessibleWall = createWallWithOpenings(THREE, {
  width: 4.0,
  height: 3.4,
  thickness: 0.32,
  openings: [{ id: 'door-main', kind: 'door', x: 1.4, y: 0, width: 1.2, height: 2.2 }],
  colliderMode: 'accessible',
});
assert.equal(validateAssetGeometry(accessibleWall.geometry, { collider: accessibleWall.collider, THREE, verifyPdg: true }).ok, true);
// Walking pedestrian capsule passes right through accessible doorway at x=2.0, y=1.0, z=0!
const walkerInDoor = createColliderShape('capsule', { a: [2.0, 0.3, 0], b: [2.0, 1.5, 0], radius: 0.25 });
assert.equal(collideShapes(walkerInDoor, accessibleWall.collider).hit, false, 'Accessible doorway must allow passage');
// Walking pedestrian hits adjacent solid pier at x=0.6!
const walkerInPier = createColliderShape('capsule', { a: [0.6, 0.3, 0], b: [0.6, 1.5, 0], radius: 0.25 });
assert.equal(collideShapes(walkerInPier, accessibleWall.collider).hit, true, 'Wall pier must block passage');

const stairs = createStairFlight(THREE, { stepCount: 6 });
assert.equal(validateAssetGeometry(stairs.geometry, { collider: stairs.collider }).ok, true);

// 8. Validate all 5 Pilot Assemblies cleanly
const pilots = [
  { name: 'pilot-bollard', asset: buildPilotBollard(THREE), opts: {} },
  { name: 'pilot-busstop', asset: buildPilotBusStop(THREE), opts: { allowDisconnected: true } },
  { name: 'pilot-palermo-bay', asset: buildPilotFacadeBay(THREE), opts: { allowDisconnected: true } },
  { name: 'pilot-car-cabin-door', asset: buildPilotCarCabinDoor(THREE), opts: { allowDisconnected: true, colliderBoundsToleranceM: 0.6 } },
  { name: 'pilot-rotated-barrier', asset: barrier45, opts: {} },
];

for (const p of pilots) {
  const report = validateAssetGeometry(p.asset, {
    THREE,
    verifyPdg: true,
    allowDisconnected: p.opts.allowDisconnected,
    colliderBoundsToleranceM: p.opts.colliderBoundsToleranceM,
  });
  assert.equal(report.ok, true, `Pilot "${p.name}" failed validation:\n${formatValidationReport(report, p.name)}`);
}

// Verify car cabin door aperture & hinge tolerance explicitly <= 1 mm
const cabinPilot = pilots[3].asset;
assert.equal(cabinPilot.socketCheck.aligned, true);
assert.ok(cabinPilot.socketCheck.positionErrorM <= GEOMETRIC_STANDARD.assemblyToleranceM);
assert.ok(cabinPilot.vehicleCollider.shapes.length === 6, 'Chassis + cabin + 4 wheel colliders');

// Also verify legacy deriveGlazingFromAperture directly matches aperture perimeter
const customGlaze = deriveGlazingFromAperture(THREE, [[0, 0], [0.9, 0], [0.85, 0.45], [0.1, 0.45]]);
assert.equal(analyzeTopology(customGlaze.geometry).boundaryEdgeCount, 0);

console.log('world-construction-foundation: all checks passed (5 pilots verified + PDG1 round-trip ok)');
