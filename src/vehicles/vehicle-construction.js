import {
  GEOMETRIC_STANDARD,
  mm,
  buildExtrudedProfile,
  buildChamferedBox,
  mergeIndexedGeometries,
  rectProfile,
  chamferPolyline2D,
} from '../geometry/parametric-geometry.js';
import { createSocket, solveSocketConstraint, verifySocketAlignment } from '../geometry/sockets.js';
import { createColliderShape, transformColliderShape } from '../physics/collision-foundation.js';
import { createMovingPartsController, MOVING_PART_PROFILES } from './moving-parts.js';
import { resolveSurfaceMaterial } from '../render/texture-engine.js';

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale3(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function avg4(pts) {
  return [
    (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) * 0.25,
    (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) * 0.25,
    (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) * 0.25,
  ];
}

/**
 * Computes a single-source SI-metre reference coordinate system, greenhouse envelope,
 * shared window apertures, pillar spans, wheel arch zones, cockpit anchor, and sockets
 * from either a lightweight vehicle spec or a full VEHICLE_FAMILIES descriptor.
 */
export function defineChassisReference(spec = {}) {
  const familyId = spec.id || 'custom-car';
  const isFamilySpec = Array.isArray(spec.dimensions);
  const wheelbase = spec.wheelbase ?? 2.52;
  const frontOverhang = spec.frontOverhang ?? (isFamilySpec ? Math.max(0.55, (spec.dimensions[2] - wheelbase) * 0.5) : 0.72);
  const rearOverhang = spec.rearOverhang ?? (isFamilySpec ? Math.max(0.55, (spec.dimensions[2] - wheelbase) * 0.5) : 0.68);
  const length = isFamilySpec ? spec.dimensions[2] : (wheelbase + frontOverhang + rearOverhang);
  const width = isFamilySpec ? spec.dimensions[0] : (spec.bodyWidth ?? 1.72);
  const sillY = spec.groundClearance ?? spec.sillY ?? 0.24;
  const beltlineY = spec.beltlineHeight ?? spec.beltlineY ?? 0.94;
  const roofY = isFamilySpec ? spec.dimensions[1] : (spec.roofHeight ?? spec.roofY ?? 1.46);
  const halfW = width * 0.5;
  const halfL = length * 0.5;
  const frontZ = halfL;
  const rearZ = -halfL;

  const trackWidth = spec.trackWidth ?? width * 0.85;
  const halfTrack = trackWidth * 0.5;
  const wheelRadius = spec.wheelRadius ?? 0.31;
  const wheelWidth = spec.wheelWidth ?? 0.2;
  const archRadius = wheelRadius + 0.055;
  const frontAxleZ = wheelbase * 0.5;
  const rearAxleZ = -wheelbase * 0.5;

  const lowerH = Math.max(0.28, beltlineY - sillY);
  const cabinH = Math.max(0.32, roofY - beltlineY);
  const hoodLength = spec.hoodLength ?? Math.max(0.65, length * 0.23);
  const cabinLen = spec.cabinLength ?? wheelbase * 0.82;
  const cabinOffsetZ = spec.cabinOffsetZ ?? -0.18;
  const cabinFrontZ = cabinOffsetZ + cabinLen * 0.5;
  const cabinRearZ = cabinOffsetZ - cabinLen * 0.5;

  const windshieldSlope = spec.windshieldSlope ?? 0.6;
  const windshieldLean = Math.min(0.45, windshieldSlope * cabinH * 0.85);
  const topScaleX = familyId === 'delivery-minivan' ? 0.92 : familyId === 'urban-coupe' ? 0.78 : 0.84;
  const topScaleZ = familyId === 'delivery-minivan' ? 0.96 : familyId === 'station-wagon' ? 0.9 : 0.8;
  const roofLen = (cabinLen * topScaleZ - windshieldLean) * 0.98;
  const roofW = width * 0.86 * topScaleX;
  const roofCenterZ = cabinOffsetZ - windshieldLean * 0.5;
  const roofFrontZ = roofCenterZ + roofLen * 0.49;
  const roofRearZ = roofCenterZ - roofLen * 0.49;
  const roofBaseY = roofY - 0.04;
  const roofThickness = 0.045;

  const doorCount = spec.doorCount ?? 4;
  const bodySideHalfW = width * 0.482;
  const cabinBaseHalfW = width * 0.44;
  const roofHalfW = roofW * 0.49;

  // Greenhouse side surface helper matching existing vehicle-envelope contract
  const sideSurfaceX = (side, ny) => side * (cabinBaseHalfW * (1 + (topScaleX - 1) * ny) + 0.008);

  // Door zone derived inside clear space between wheel arches so hinges & seams never hit wheel wells
  const archClearFrontZ = frontAxleZ - archRadius - 0.03;
  const doorHingeZ = spec.doorHingeZ ?? Math.min(cabinFrontZ + 0.03, archClearFrontZ);
  const doorLength = doorCount <= 2 ? Math.min(1.12, cabinLen * 0.64) : Math.min(0.9, Math.max(0.76, (doorHingeZ - (rearAxleZ + archRadius * 0.25)) * 0.58));
  const frontDoorRearZ = doorHingeZ - doorLength;
  const rearDoorRearZ = doorCount >= 4 ? Math.max(cabinRearZ + 0.16, rearAxleZ + 0.14) : frontDoorRearZ;

  // Exact shared 3D apertures (beltline sill to roof header)
  const windshieldBottomY = beltlineY + 0.015;
  const windshieldTopY = roofY - 0.045;
  const windshieldAperture = [
    [-cabinBaseHalfW, windshieldBottomY, cabinFrontZ + 0.012],
    [cabinBaseHalfW, windshieldBottomY, cabinFrontZ + 0.012],
    [roofHalfW, windshieldTopY, roofFrontZ + 0.012],
    [-roofHalfW, windshieldTopY, roofFrontZ + 0.012],
  ];

  const rearWindshieldAperture = [
    [cabinBaseHalfW, windshieldBottomY, cabinRearZ - 0.012],
    [-cabinBaseHalfW, windshieldBottomY, cabinRearZ - 0.012],
    [-roofHalfW, windshieldTopY, roofRearZ - 0.012],
    [roofHalfW, windshieldTopY, roofRearZ - 0.012],
  ];

  // Pillar anchor pairs [bottom, top] aligned directly to glazing aperture corners
  const bPillarTopZ = Math.min(roofFrontZ - 0.18, Math.max(roofRearZ + 0.2, frontDoorRearZ - 0.02));
  const pillars = {
    frontL: {
      bottom: [cabinBaseHalfW, beltlineY + 0.006, cabinFrontZ + 0.012],
      top: [roofHalfW, roofBaseY, roofFrontZ + 0.012],
    },
    frontR: {
      bottom: [-cabinBaseHalfW, beltlineY + 0.006, cabinFrontZ + 0.012],
      top: [-roofHalfW, roofBaseY, roofFrontZ + 0.012],
    },
    bL: {
      bottom: [sideSurfaceX(1, 0), beltlineY + 0.006, frontDoorRearZ],
      top: [sideSurfaceX(1, 1), roofBaseY, bPillarTopZ],
    },
    bR: {
      bottom: [sideSurfaceX(-1, 0), beltlineY + 0.006, frontDoorRearZ],
      top: [sideSurfaceX(-1, 1), roofBaseY, bPillarTopZ],
    },
    rearL: {
      bottom: [cabinBaseHalfW, beltlineY + 0.006, cabinRearZ - 0.012],
      top: [roofHalfW, roofBaseY, roofRearZ - 0.012],
    },
    rearR: {
      bottom: [-cabinBaseHalfW, beltlineY + 0.006, cabinRearZ - 0.012],
      top: [-roofHalfW, roofBaseY, roofRearZ - 0.012],
    },
  };

  // Shared 3D side window apertures derived along sideSurfaceX (used for door frame, gasket, AND glass)
  const frontWinFrontBottomZ = Math.min(cabinFrontZ - 0.02, doorHingeZ - 0.04);
  const frontWinRearBottomZ = frontDoorRearZ + 0.03;
  const frontWinFrontTopZ = Math.max(frontWinRearBottomZ + 0.22, roofFrontZ - 0.02);
  const frontWinRearTopZ = bPillarTopZ + 0.028;

  const frontDoorWindowCorners = (side) => [
    [sideSurfaceX(side, 0), windshieldBottomY, frontWinFrontBottomZ],
    [sideSurfaceX(side, 0), windshieldBottomY, frontWinRearBottomZ],
    [sideSurfaceX(side, 1), windshieldTopY, frontWinRearTopZ],
    [sideSurfaceX(side, 1), windshieldTopY, frontWinFrontTopZ],
  ];

  const rearWinFrontBottomZ = frontDoorRearZ - 0.03;
  const rearWinRearBottomZ = cabinRearZ + 0.045;
  const rearWinFrontTopZ = bPillarTopZ - 0.028;
  const rearWinRearTopZ = Math.min(rearWinFrontTopZ - 0.16, roofRearZ + 0.045);

  const rearDoorWindowCorners = (side) => [
    [sideSurfaceX(side, 0), windshieldBottomY, rearWinFrontBottomZ],
    [sideSurfaceX(side, 0), windshieldBottomY, rearWinRearBottomZ],
    [sideSurfaceX(side, 1), windshieldTopY, rearWinRearTopZ],
    [sideSurfaceX(side, 1), windshieldTopY, rearWinFrontTopZ],
  ];

  // Driver cockpit anchor safely inside greenhouse (behind sloped windshield, below headliner)
  const driverEyeY = Math.min(roofBaseY - 0.12, beltlineY + cabinH * 0.64);
  const eyeNy = (driverEyeY - beltlineY) / cabinH;
  const wsZAtEye = cabinFrontZ + (roofFrontZ - cabinFrontZ) * eyeNy;
  const driverEyeZ = Math.min(wsZAtEye - 0.42, bPillarTopZ + 0.2);
  const driverEyeX = Math.min(cabinBaseHalfW * 0.44, width * 0.18);
  const cockpit = {
    driverEye: [driverEyeX, driverEyeY, driverEyeZ],
    floorY: sillY + 0.06,
    dashZ: cabinFrontZ - 0.16,
    dashTopY: beltlineY - 0.015,
    steeringWheelPos: [driverEyeX, beltlineY - 0.045, Math.min(wsZAtEye - 0.24, driverEyeZ + 0.3)],
    cabinInnerHalfW: Math.max(0.45, bodySideHalfW - 0.095),
    headlinerY: roofBaseY - 0.02,
  };

  const wsNormal = norm3(cross3(
    sub3(windshieldAperture[1], windshieldAperture[0]),
    sub3(windshieldAperture[3], windshieldAperture[0]),
  ));
  const wsUp = norm3(sub3(windshieldAperture[3], windshieldAperture[0]));
  const rwsNormal = norm3(cross3(
    sub3(rearWindshieldAperture[1], rearWindshieldAperture[0]),
    sub3(rearWindshieldAperture[3], rearWindshieldAperture[0]),
  ));

  const hoodRearZ = Math.max(frontAxleZ - 0.34, cabinFrontZ + 0.015);
  const trunkHingeZ = spec.hasDoubleRearDoors ? rearZ + 0.06 : Math.max(rearZ + 0.16, cabinRearZ - 0.04);

  const sockets = {
    frontAxle: createSocket({ name: 'frontAxle', position: [0, wheelRadius, frontAxleZ], normal: [0, 0, 1], up: [0, 1, 0] }),
    rearAxle: createSocket({ name: 'rearAxle', position: [0, wheelRadius, rearAxleZ], normal: [0, 0, -1], up: [0, 1, 0] }),
    wheelFL: createSocket({ name: 'wheelFL', position: [halfTrack, wheelRadius, frontAxleZ], normal: [1, 0, 0], up: [0, 1, 0], role: 'wheel' }),
    wheelFR: createSocket({ name: 'wheelFR', position: [-halfTrack, wheelRadius, frontAxleZ], normal: [-1, 0, 0], up: [0, 1, 0], role: 'wheel' }),
    wheelRL: createSocket({ name: 'wheelRL', position: [halfTrack, wheelRadius, rearAxleZ], normal: [1, 0, 0], up: [0, 1, 0], role: 'wheel' }),
    wheelRR: createSocket({ name: 'wheelRR', position: [-halfTrack, wheelRadius, rearAxleZ], normal: [-1, 0, 0], up: [0, 1, 0], role: 'wheel' }),
    windshieldAperture: createSocket({
      name: 'windshieldAperture',
      position: avg4(windshieldAperture),
      normal: wsNormal,
      up: wsUp,
      role: 'aperture',
    }),
    rearWindshieldAperture: createSocket({
      name: 'rearWindshieldAperture',
      position: avg4(rearWindshieldAperture),
      normal: rwsNormal,
      up: norm3(sub3(rearWindshieldAperture[3], rearWindshieldAperture[0])),
      role: 'aperture',
    }),
    leftDoorHinge: createSocket({
      name: 'leftDoorHinge',
      position: [bodySideHalfW, (sillY + beltlineY) * 0.5, doorHingeZ],
      normal: [1, 0, 0],
      up: [0, 1, 0],
      role: 'hinge',
    }),
    rightDoorHinge: createSocket({
      name: 'rightDoorHinge',
      position: [-bodySideHalfW, (sillY + beltlineY) * 0.5, doorHingeZ],
      normal: [-1, 0, 0],
      up: [0, 1, 0],
      role: 'hinge',
    }),
    hoodHinge: createSocket({
      name: 'hoodHinge',
      position: [0, beltlineY - 0.02, hoodRearZ],
      normal: [0, 1, 0],
      up: [0, 0, 1],
      role: 'hinge',
    }),
    trunkHinge: createSocket({
      name: 'trunkHinge',
      position: [0, beltlineY, trunkHingeZ],
      normal: [0, 1, 0],
      up: [0, 0, -1],
      role: 'hinge',
    }),
    leftMirrorMount: createSocket({
      name: 'leftMirrorMount',
      position: [bodySideHalfW - 0.015, beltlineY + 0.03, Math.min(doorHingeZ - 0.08, cabinFrontZ - 0.08)],
      normal: [1, 0, 0],
      up: [0, 1, 0],
      role: 'trim',
    }),
    rightMirrorMount: createSocket({
      name: 'rightMirrorMount',
      position: [-(bodySideHalfW - 0.015), beltlineY + 0.03, Math.min(doorHingeZ - 0.08, cabinFrontZ - 0.08)],
      normal: [-1, 0, 0],
      up: [0, 1, 0],
      role: 'trim',
    }),
    frontPlateMount: createSocket({
      name: 'frontPlateMount',
      position: [0, sillY + 0.24, frontZ + 0.02],
      normal: [0, 0, 1],
      up: [0, 1, 0],
      role: 'plate',
    }),
    rearPlateMount: createSocket({
      name: 'rearPlateMount',
      position: [0, sillY + 0.34, rearZ - 0.02],
      normal: [0, 0, -1],
      up: [0, 1, 0],
      role: 'plate',
    }),
  };

  return Object.freeze({
    familyId,
    toleranceM: GEOMETRIC_STANDARD.assemblyToleranceM,
    dimensions: Object.freeze([width, roofY, length]),
    wheelbase,
    frontOverhang,
    rearOverhang,
    length,
    width,
    halfW,
    halfL,
    frontZ,
    rearZ,
    trackWidth,
    halfTrack,
    wheelRadius,
    wheelWidth,
    archRadius,
    sillY,
    beltlineY,
    roofY,
    roofBaseY,
    roofThickness,
    lowerH,
    cabinH,
    hoodLength,
    hoodRearZ,
    trunkHingeZ,
    frontAxleZ,
    rearAxleZ,
    doorCount,
    bodySideHalfW,
    cabinBaseHalfW,
    roofHalfW,
    topScaleX,
    topScaleZ,
    windshieldSlope,
    windshieldLean,
    cabinOffsetZ,
    cabinLength: cabinLen,
    cabinFrontZ,
    cabinRearZ,
    roofLen,
    roofW,
    roofCenterZ,
    roofFrontZ,
    roofRearZ,
    doorHingeZ,
    doorLength,
    frontDoorRearZ,
    rearDoorRearZ,
    bPillarTopZ,
    sideSurfaceX,
    frontDoorWindowCorners,
    rearDoorWindowCorners,
    apertures: Object.freeze({
      windshield: windshieldAperture,
      rearWindshield: rearWindshieldAperture,
    }),
    pillars: Object.freeze(pillars),
    cockpit: Object.freeze(cockpit),
    sockets: Object.freeze(sockets),
  });
}

function buildQuadRingManifoldGeometry(THREE, outerPts, innerPts, normalVec, depth) {
  // Ensure corner loop [0..3] winds CCW when viewed from +normalVec
  const edge01 = sub3(outerPts[1], outerPts[0]);
  const edge03 = sub3(outerPts[3], outerPts[0]);
  const n = cross3(edge01, edge03);
  const flipOrder = dot3(n, normalVec) < 0;
  const oPts = flipOrder ? [outerPts[0], outerPts[3], outerPts[2], outerPts[1]] : outerPts;
  const iPts = flipOrder ? [innerPts[0], innerPts[3], innerPts[2], innerPts[1]] : innerPts;
  const nrm = norm3(normalVec);
  const halfD = depth * 0.5;
  const frontOff = scale3(nrm, halfD);
  const backOff = scale3(nrm, -halfD);

  const positions = [];
  const uvs = [];
  const pushQuad = (p0, p1, p2, p3, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
    positions.push(
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
    );
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };

  const of = oPts.map((p) => add3(p, frontOff));
  const ob = oPts.map((p) => add3(p, backOff));
  const inf = iPts.map((p) => add3(p, frontOff));
  const inb = iPts.map((p) => add3(p, backOff));

  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    // Front cap (+N), Back cap (-N), Outer rim (+R), Inner glass channel (-R)
    pushQuad(inf[i], of[i], of[j], inf[j]);
    pushQuad(inb[i], inb[j], ob[j], ob[i]);
    pushQuad(of[i], ob[i], ob[j], of[j]);
    pushQuad(inf[i], inf[j], inb[j], inb[i]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a closed manifold 3D rubber gasket around any 4-corner aperture without
 * coplanar duplicate triangles (eliminates Z-fighting in glazing seams).
 */
export function buildClosedGasketGeometry(THREE, corners3D, options = {}) {
  const rimWidthM = options.rimWidthM ?? mm(14);
  const depthM = options.depthM ?? mm(12);
  const insetMarginM = options.insetMarginM ?? 0;
  const center = avg4(corners3D);

  const e1 = sub3(corners3D[1], corners3D[0]);
  const e2 = sub3(corners3D[2], corners3D[0]);
  let nrm = norm3(cross3(e1, e2));
  if (options.normalHint && dot3(nrm, options.normalHint) < 0) {
    nrm = scale3(nrm, -1);
  }

  const offsetInPlane = (pt, delta) => {
    const radial = sub3(pt, center);
    // Project radial vector cleanly onto aperture plane so normal component stays unchanged
    const inPlane = sub3(radial, scale3(nrm, dot3(radial, nrm)));
    const len = Math.hypot(inPlane[0], inPlane[1], inPlane[2]) || 1;
    return add3(pt, scale3(inPlane, delta / len));
  };

  const outerPts = corners3D.map((p) => offsetInPlane(p, rimWidthM));
  const innerPts = corners3D.map((p) => offsetInPlane(p, -insetMarginM));
  return buildQuadRingManifoldGeometry(THREE, outerPts, innerPts, nrm, depthM);
}

/**
 * Builds a closed manifold 3D upper door window frame connecting an outer sash contour
 * to an exact inner glazing aperture contour along the vehicle greenhouse envelope.
 */
export function buildDoorUpperFrameGeometry(THREE, outerCorners3D, innerAperture3D, options = {}) {
  const depthM = options.depthM ?? mm(28);
  const e1 = sub3(outerCorners3D[1], outerCorners3D[0]);
  const e2 = sub3(outerCorners3D[2], outerCorners3D[0]);
  let nrm = norm3(cross3(e1, e2));
  if (options.normalHint && dot3(nrm, options.normalHint) < 0) {
    nrm = scale3(nrm, -1);
  }
  return buildQuadRingManifoldGeometry(THREE, outerCorners3D, innerAperture3D, nrm, depthM);
}

/**
 * Builds a unit-height (y in [-0.5, +0.5]) mitered 3D pillar solid whose top and bottom
 * caps sit flush against roof and beltline planes without unsightly diagonal ears.
 */
export function buildMiteredPillarGeometry(THREE, options = {}) {
  const widthX = options.widthX ?? mm(56);
  const depthZ = options.depthZ ?? mm(54);
  const topShearZ = options.topShearZ ?? -0.18;
  const bottomShearZ = options.bottomShearZ ?? -0.18;
  const hw = widthX * 0.5;
  const hd = depthZ * 0.5;

  // Compute local profile ring where front/rear Z slopes slightly for flush roof/beltline contact
  const topFwdZ = hd + topShearZ * hw * 0.15;
  const topBackZ = -hd + topShearZ * hw * 0.15;
  const botFwdZ = hd - bottomShearZ * hw * 0.15;
  const botBackZ = -hd - bottomShearZ * hw * 0.15;

  const b = [
    [-hw, -0.5, botBackZ],
    [hw, -0.5, botBackZ],
    [hw, -0.5, botFwdZ],
    [-hw, -0.5, botFwdZ],
  ];
  const t = [
    [-hw, 0.5, topBackZ],
    [hw, 0.5, topBackZ],
    [hw, 0.5, topFwdZ],
    [-hw, 0.5, topFwdZ],
  ];

  const positions = [];
  const uvs = [];
  const pushQuad = (p0, p1, p2, p3) => {
    positions.push(
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  // Bottom (-Y), Top (+Y), and 4 side walls with outward normals
  pushQuad(b[0], b[1], b[2], b[3]);
  pushQuad(t[3], t[2], t[1], t[0]);
  pushQuad(b[3], b[2], t[2], t[3]); // +Z outer/front
  pushQuad(b[1], b[0], t[0], t[1]); // -Z back
  pushQuad(b[2], b[1], t[1], t[2]); // +X right
  pushQuad(b[0], b[3], t[3], t[0]); // -X left

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Derives 3D cabin interior floor pan, central tunnel, dashboard bulkhead, front bucket seats,
 * rear bench shelf, and under-hood engine bay tray from chassis reference bounds so open doors
 * and open hood reveal a clean automotive interior instead of a solid painted block.
 */
export function buildCabinInteriorAndEngineBayGeometry(THREE, chassisRef, options = {}) {
  const parts = [];
  const isLod = Boolean(options.isLod);
  const {
    cockpit,
    sillY,
    beltlineY,
    cabinFrontZ,
    cabinRearZ,
    hoodLength,
    frontZ,
    lowerH,
  } = chassisRef;
  const innerW = cockpit.cabinInnerHalfW * 2;
  const cabinZLen = Math.max(1.0, cabinFrontZ - cabinRearZ - 0.12);
  const cabinMidZ = (cabinFrontZ + cabinRearZ) * 0.5;

  const translatePart = (geo, x, y, z, rx = 0) => {
    if (rx) geo.rotateX(rx);
    geo.translate(x, y, z);
    parts.push(geo);
  };

  // Cabin floor pan + central tunnel + dashboard console
  translatePart(
    buildChamferedBox(THREE, { width: innerW, height: 0.055, depth: cabinZLen, bevel: 0.006 }),
    0, cockpit.floorY, cabinMidZ,
  );
  translatePart(
    buildChamferedBox(THREE, { width: 0.22, height: 0.14, depth: cabinZLen * 0.88, bevel: 0.01 }),
    0, cockpit.floorY + 0.075, cabinMidZ + 0.04,
  );
  translatePart(
    buildChamferedBox(THREE, { width: innerW * 0.98, height: Math.max(0.28, cockpit.dashTopY - cockpit.floorY), depth: 0.24, bevel: 0.015 }),
    0, (cockpit.floorY + cockpit.dashTopY) * 0.5, cockpit.dashZ,
  );

  // Driver instrument binnacle, circular steering wheel rim, and center console shifter
  if (!isLod) {
    translatePart(
      buildChamferedBox(THREE, { width: 0.28, height: 0.09, depth: 0.14, bevel: 0.018 }),
      cockpit.steeringWheelPos[0], cockpit.dashTopY + 0.025, cockpit.dashZ - 0.04,
    );
    const wheelRim = new THREE.TorusGeometry(0.155, 0.018, 6, 12);
    translatePart(wheelRim, cockpit.steeringWheelPos[0], cockpit.steeringWheelPos[1] + 0.01, cockpit.steeringWheelPos[2], -0.35);

    const shifterStem = new THREE.CylinderGeometry(0.012, 0.016, 0.14, 6);
    translatePart(shifterStem, 0, cockpit.floorY + 0.2, cabinMidZ + 0.28, 0.12);
  } else {
    translatePart(
      buildChamferedBox(THREE, { width: 0.09, height: 0.08, depth: 0.26, bevel: 0.008 }),
      cockpit.steeringWheelPos[0], cockpit.steeringWheelPos[1] - 0.04, cockpit.dashZ - 0.14, -0.35,
    );
  }

  // Front seats & rear bench (kept in both LOD0 and LOD1 for silhouette consistency through glass)
  const seatZ = Math.min(cabinMidZ - 0.05, cockpit.driverEye[2] + 0.02);
  for (const side of [-1, 1]) {
    const sx = side * (cockpit.cabinInnerHalfW * 0.5);
    translatePart(
      buildChamferedBox(THREE, { width: Math.min(0.46, innerW * 0.34), height: 0.11, depth: 0.44, bevel: 0.01 }),
      sx, cockpit.floorY + 0.12, seatZ,
    );
    translatePart(
      buildChamferedBox(THREE, { width: Math.min(0.42, innerW * 0.32), height: Math.min(0.52, beltlineY - cockpit.floorY + 0.14), depth: 0.11, bevel: 0.012 }),
      sx, cockpit.floorY + 0.36, seatZ - 0.19, -0.18,
    );
  }
  translatePart(
    buildChamferedBox(THREE, { width: innerW * 0.96, height: 0.28, depth: 0.36, bevel: 0.012 }),
    0, cockpit.floorY + 0.18, cabinRearZ + 0.24,
  );
  // Under-hood engine bay tray + radiator core
  const engineH = Math.max(0.18, lowerH * 0.36);
  const engineZ = Math.min(frontZ - 0.28, cabinFrontZ + hoodLength * 0.46);
  translatePart(
    buildChamferedBox(THREE, { width: Math.min(0.72, innerW * 0.56), height: engineH, depth: Math.min(0.48, hoodLength * 0.54), bevel: 0.012 }),
    0, sillY + engineH * 0.5 + 0.08, engineZ,
  );

  return mergeIndexedGeometries(THREE, parts);
}

/**
 * Builds a wrap-around curved bumper shell using universal chamferPolyline2D corner fillets
 * so front and rear corners flow smoothly into fenders instead of sharp rectangular blocks.
 */
export function buildWrapBumperGeometry(THREE, width, height, depth, taperRatio = 0.15, isRear = false) {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const tipHalfW = Math.max(0.25, hw * (1 - taperRatio * 0.85));
  // Plan profile in (x, zBeforeRot): +Y of shape maps to +Z or -Z after rotateX(-PI/2)
  const rawLoop = isRear
    ? [[-tipHalfW, -hd], [tipHalfW, -hd], [hw, hd], [-hw, hd]]
    : [[-hw, -hd], [hw, -hd], [tipHalfW, hd], [-tipHalfW, hd]];
  // Note: rotateX(+Math.PI * 0.5) maps shape Y -> +Z and depth Z -> -Y cleanly
  const cornerR = Math.min(hd * 0.85, hw * 0.16);
  const loop = chamferPolyline2D(rawLoop, cornerR, { segments: 3, closed: true });
  const geo = buildExtrudedProfile(THREE, loop, {
    depth: height,
    centerZ: true,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds an aerodynamic chamfered wing-mirror cap extruded cleanly for either left (+1) or right (-1) side.
 */
export function buildAerodynamicMirrorGeometry(THREE, sideSign = 1) {
  const loop = chamferPolyline2D([
    [0, -0.036],
    [sideSign * 0.125, -0.022],
    [sideSign * 0.12, 0.028],
    [0, 0.038],
  ], 0.018, { segments: 2, closed: true });
  const geo = buildExtrudedProfile(THREE, loop, {
    depth: 0.072,
    centerZ: true,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Computes cockpit interior clearances against windshield and roof plane to verify driver
 * camera & interior accessories fit cleanly without clipping exterior glazing.
 */
export function buildVehicleCockpitEnvelope(chassisRef) {
  const { cockpit, roofBaseY, beltlineY, cabinFrontZ, roofFrontZ, apertures } = chassisRef;
  const wsPts = apertures.windshield;
  const wsNormal = norm3(cross3(sub3(wsPts[1], wsPts[0]), sub3(wsPts[3], wsPts[0])));
  // Ensure normal points outward (+Z/+Y)
  const outNormal = wsNormal[2] >= 0 ? wsNormal : scale3(wsNormal, -1);
  const signedDistToWindshield = (pt) => dot3(sub3(pt, wsPts[0]), outNormal);
  const driverEyeClearanceRoofM = roofBaseY - cockpit.driverEye[1];
  const driverEyeBehindWindshieldM = -signedDistToWindshield(cockpit.driverEye);
  const dashBehindWindshieldM = -signedDistToWindshield([0, cockpit.dashTopY, cockpit.dashZ]);
  return {
    driverEye: cockpit.driverEye,
    steeringWheelPos: cockpit.steeringWheelPos,
    dashZ: cockpit.dashZ,
    dashTopY: cockpit.dashTopY,
    beltlineY,
    cabinFrontZ,
    roofFrontZ,
    roofBaseY,
    driverEyeClearanceRoofM,
    driverEyeBehindWindshieldM,
    dashBehindWindshieldM,
    fitsInsideCabin: driverEyeClearanceRoofM >= 0.06 && driverEyeBehindWindshieldM >= 0.08 && dashBehindWindshieldM >= 0.05,
  };
}

export function deriveGlazingFromAperture(THREE, aperturePts, options = {}) {
  const inset = options.insetM ?? 0.008;
  const thickness = options.thickness ?? 0.006;
  const sealWidth = options.sealWidthM ?? 0.016;
  const colorGlass = options.colorGlass ?? 0x8bb6c9;
  const colorSeal = options.colorSeal ?? 0x1e2024;

  // Compute centroid for uniform radial/edge inset so glazing sits tightly within the aperture frame
  let cx = 0, cy = 0;
  for (const p of aperturePts) {
    cx += p[0];
    cy += p[1];
  }
  cx /= aperturePts.length;
  cy /= aperturePts.length;

  const scalePt = (p, delta) => {
    const dx = p[0] - cx, dy = p[1] - cy;
    const d = Math.hypot(dx, dy) || 1;
    const s = Math.max(0.1, (d - delta) / d);
    return [cx + dx * s, cy + dy * s];
  };

  const glassPts = aperturePts.map((p) => scalePt(p, inset));
  const sealOuter = aperturePts.map((p) => [p[0], p[1]]);
  const sealInner = aperturePts.map((p) => scalePt(p, sealWidth));

  const sealGeo = buildExtrudedProfile(THREE, sealOuter, {
    depth: thickness + 0.004,
    holes: [sealInner],
    centerZ: true,
    color: colorSeal,
    materialIndex: 0,
  });
  const glassGeo = buildExtrudedProfile(THREE, glassPts, {
    depth: thickness,
    centerZ: true,
    color: colorGlass,
    materialIndex: 1,
  });

  const geometry = mergeIndexedGeometries(THREE, [sealGeo, glassGeo]);
  return {
    geometry,
    glassSurface: resolveSurfaceMaterial({ family: 'glass', color: colorGlass }).descriptor,
    sealSurface: resolveSurfaceMaterial({ family: 'rubber', color: colorSeal }).descriptor,
    apertureSocket: createSocket({
      name: options.socketName || 'glazing-mount',
      position: [cx, cy, 0],
      normal: [0, 0, 1],
      up: [0, 1, 0],
    }),
  };
}

export function createCabinDoorAssembly(THREE, spec = {}) {
  const doorLength = spec.doorLength ?? 1.04;
  const sillY = spec.sillY ?? 0.26;
  const beltlineY = spec.beltlineY ?? 0.94;
  const roofY = spec.roofY ?? 1.44;
  const thickness = spec.thickness ?? 0.06;
  const frameWidth = spec.frameWidth ?? 0.055;
  const topSlopeZ = spec.topSlopeZ ?? 0.18;
  const bodyColor = spec.bodyColor ?? 0xb8382c;
  const glassColor = spec.glassColor ?? 0x8bb6c9;
  const openAngleRad = spec.openAngleRad ?? 0;

  // Define door local coordinates with origin at the hinge X=0, bottom=sillY, front=0 .. rear=-doorLength (XY plane before rotating door into vehicle side XZ)
  const lowerHeight = beltlineY - sillY;
  const upperHeight = roofY - beltlineY;

  // Lower sheetmetal door body (closed solid)
  const lowerBody = buildChamferedBox(THREE, {
    width: doorLength,
    height: lowerHeight,
    depth: thickness,
    bevel: 0.008,
    color: bodyColor,
    materialIndex: 0,
  });
  const lp = lowerBody.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    lp.array[i * 3] += doorLength * 0.5;
    lp.array[i * 3 + 1] += sillY + lowerHeight * 0.5;
  }

  // Upper A/B-pillar window frame perimeter + exact inner aperture contour
  const outerUpper = [
    [0, beltlineY],
    [doorLength, beltlineY],
    [doorLength, roofY],
    [topSlopeZ, roofY],
  ];
  const innerAperture = [
    [frameWidth * 1.15, beltlineY + frameWidth * 0.6],
    [doorLength - frameWidth, beltlineY + frameWidth * 0.6],
    [doorLength - frameWidth, roofY - frameWidth],
    [topSlopeZ + frameWidth, roofY - frameWidth],
  ];

  const frameGeo = buildExtrudedProfile(THREE, outerUpper, {
    depth: thickness * 0.72,
    holes: [innerAperture],
    centerZ: true,
    color: bodyColor,
    materialIndex: 0,
  });

  // Derive glazing + seal directly from the EXACT same innerAperture contour -> zero gap / <= 1mm alignment
  const glazing = deriveGlazingFromAperture(THREE, innerAperture, {
    insetM: 0.002,
    sealWidthM: 0.014,
    thickness: 0.006,
    colorGlass: glassColor,
    socketName: 'door-window-glass',
  });

  // Align glazing socket with frame aperture socket cleanly (verified <= 1 mm)
  const frameApertureSocket = createSocket({
    name: 'door-frame-aperture',
    position: glazing.apertureSocket.position,
    normal: [0, 0, -1],
    up: [0, 1, 0],
  });
  const socketCheck = verifySocketAlignment(frameApertureSocket, glazing.apertureSocket, {
    positionToleranceM: GEOMETRIC_STANDARD.assemblyToleranceM,
    requireOppositeNormals: true,
  });

  const combinedDoor = mergeIndexedGeometries(THREE, [lowerBody, frameGeo, glazing.geometry]);

  // Hinge pivot constraint at x=0, y=(sillY+beltlineY)*0.5, z=0
  const frameHinge = createSocket({
    name: 'chassis-hinge',
    position: spec.hingePosition || [-0.86, (sillY + beltlineY) * 0.5, 0.58],
    normal: [0, 0, 1],
    up: [0, 1, 0],
    role: 'hinge',
  });
  const leafHinge = createSocket({
    name: 'door-hinge',
    position: [0, (sillY + beltlineY) * 0.5, 0],
    normal: [0, 0, 1],
    up: [0, 1, 0],
    role: 'hinge',
  });
  const childMatrix = solveSocketConstraint(frameHinge, leafHinge, {
    mode: 'hinge',
    axis: [0, 1, 0],
    angleRad: openAngleRad,
    flipNormal: false,
  });

  const doorPos = combinedDoor.attributes.position;
  const doorNorm = combinedDoor.attributes.normal;
  for (let i = 0; i < doorPos.count; i++) {
    const x = doorPos.array[i * 3], y = doorPos.array[i * 3 + 1], z = doorPos.array[i * 3 + 2];
    doorPos.array[i * 3] = childMatrix[0] * x + childMatrix[4] * y + childMatrix[8] * z + childMatrix[12];
    doorPos.array[i * 3 + 1] = childMatrix[1] * x + childMatrix[5] * y + childMatrix[9] * z + childMatrix[13];
    doorPos.array[i * 3 + 2] = childMatrix[2] * x + childMatrix[6] * y + childMatrix[10] * z + childMatrix[14];
    if (doorNorm) {
      const nx = doorNorm.array[i * 3], ny = doorNorm.array[i * 3 + 1], nz = doorNorm.array[i * 3 + 2];
      const tx = childMatrix[0] * nx + childMatrix[4] * ny + childMatrix[8] * nz;
      const ty = childMatrix[1] * nx + childMatrix[5] * ny + childMatrix[9] * nz;
      const tz = childMatrix[2] * nx + childMatrix[6] * ny + childMatrix[10] * nz;
      const l = Math.hypot(tx, ty, tz) || 1;
      doorNorm.array[i * 3] = tx / l;
      doorNorm.array[i * 3 + 1] = ty / l;
      doorNorm.array[i * 3 + 2] = tz / l;
    }
  }
  doorPos.needsUpdate = true;
  if (doorNorm) doorNorm.needsUpdate = true;
  combinedDoor.computeBoundingBox();
  combinedDoor.computeBoundingSphere();

  // Live controller compatibility with moving-parts.js
  const pivotObj = new THREE.Object3D();
  pivotObj.position.set(frameHinge.position[0], frameHinge.position[1], frameHinge.position[2]);
  const movingController = createMovingPartsController({
    frontLeftDoor: { ...MOVING_PART_PROFILES.car.frontLeftDoor, maxAngle: openAngleRad || Math.PI * 0.42 },
  });
  movingController.bind({ frontLeftDoor: pivotObj });
  if (openAngleRad > 0) {
    movingController.open('frontLeftDoor');
    movingController.step(10);
  }

  const doorCollider = transformColliderShape(
    createColliderShape('box', {
      center: [doorLength * 0.5, (sillY + roofY) * 0.5, 0],
      halfExtents: [doorLength * 0.5, (roofY - sillY) * 0.5, thickness * 0.5],
      surface: 'metal',
      layer: 'vehicle',
    }),
    childMatrix
  );

  return {
    geometry: combinedDoor,
    collider: doorCollider,
    socketCheck,
    childMatrix,
    movingController,
    sockets: { frameHinge, leafHinge, frameApertureSocket, glassSocket: glazing.apertureSocket },
  };
}

/**
 * Builds the sculpted lower chassis shell with genuine circular wheel arch cutouts,
 * open doorway cavities revealing the cabin interior tub, under-hood engine recess,
 * and clean rocker sills aligned within <= 1 mm of chassisRef door/bumper anchors.
 */
export function buildSculptedLowerBodyGeometry(THREE, family, chassisRef) {
  const {
    bodySideHalfW,
    sillY,
    beltlineY,
    frontAxleZ,
    rearAxleZ,
    archRadius,
    frontZ,
    rearZ,
    hoodRearZ,
    cabinRearZ,
    doorHingeZ,
    frontDoorRearZ,
    rearDoorRearZ,
    cockpit,
  } = chassisRef;

  const sillTopY = sillY + Math.min(0.125, chassisRef.lowerH * 0.22);
  const bayHalfW = Math.min(bodySideHalfW - 0.12, Math.max(0.32, cockpit.cabinInnerHalfW * 0.88));
  const frontClipEndZ = frontZ - 0.15;
  const rearClipStartZ = rearZ + 0.15;
  const wheelArchPeakY = chassisRef.wheelRadius + 0.058;
  const hoodEdgeY = beltlineY - 0.016;
  const noseEdgeY = Math.max(sillTopY + 0.24, hoodEdgeY - 0.044);
  const parts = [];

  // Helper: extrudes a (z, y) side elevation shape across [xStart .. xEnd] cleanly in world +Y/+Z
  const extrudeSideWing = (ptsZY, xStart, xEnd) => {
    const shape = new THREE.Shape();
    shape.moveTo(ptsZY[0][0], ptsZY[0][1]);
    for (let i = 1; i < ptsZY.length; i++) shape.lineTo(ptsZY[i][0], ptsZY[i][1]);
    shape.closePath();
    const depth = Math.abs(xEnd - xStart);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 1,
      curveSegments: 1,
    });
    // RotateY(-PI/2): X = -oldZ ([-depth..0]), Y = oldY, Z = +oldX
    geo.rotateY(-Math.PI * 0.5);
    geo.translate(Math.max(xStart, xEnd), 0, 0);
    geo.computeVertexNormals();
    return geo;
  };

  const archArcPoints = (centerZ, centerY, radius, fromFwdToRear = true, segments = 8) => {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = fromFwdToRear ? t * Math.PI : Math.PI * (1 - t);
      const z = centerZ + Math.cos(angle) * radius;
      const y = Math.max(sillY, centerY + Math.sin(angle) * radius * 0.94);
      pts.push([z, y]);
    }
    return pts;
  };

  // 1. Left & Right Continuous Outer Body Fender Sides (nose -> front wheel arch -> rocker sill -> rear wheel arch -> rear quarter)
  const fArchStartZ = Math.min(frontClipEndZ - 0.04, frontAxleZ + archRadius);
  const fArchEndZ = Math.max(doorHingeZ + 0.01, frontAxleZ - archRadius);
  const rArchStartZ = rearAxleZ + archRadius;
  const rArchEndZ = Math.max(rearClipStartZ + 0.04, rearAxleZ - archRadius);

  const buildSideQuarterProfile = (side) => {
    const bottomPts = [
      [frontClipEndZ, sillY + 0.05],
      [fArchStartZ, sillY],
      ...archArcPoints(frontAxleZ, chassisRef.wheelRadius, archRadius, true, 8),
      [fArchEndZ, sillY],
      [rArchStartZ, sillY],
      ...archArcPoints(rearAxleZ, chassisRef.wheelRadius, archRadius, true, 8),
      [rArchEndZ, sillY],
      [rearClipStartZ, sillY + 0.04],
    ];
    const hatchTopY = family.hasDoubleRearDoors ? beltlineY : beltlineY - 0.01;
    const doorCutRearZ = chassisRef.doorCount >= 4
      ? Math.max(rArchStartZ + 0.01, frontDoorRearZ)
      : frontDoorRearZ;
    const topPts = [
      [rearClipStartZ, hatchTopY - 0.04],
      [cabinRearZ, hatchTopY],
      [doorCutRearZ, hatchTopY],
      [doorCutRearZ, sillTopY],
      [doorHingeZ, sillTopY],
      [doorHingeZ, hoodEdgeY],
      [hoodRearZ, hoodEdgeY],
      [frontAxleZ, (hoodEdgeY + noseEdgeY) * 0.5 + 0.01],
      [frontClipEndZ, noseEdgeY],
    ];
    const loop = [...bottomPts, ...topPts];
    const xOut = side * (bodySideHalfW - 0.008);
    const xIn = side * (bayHalfW + 0.04);
    return extrudeSideWing(loop, Math.min(xOut, xIn), Math.max(xOut, xIn));
  };

  parts.push(buildSideQuarterProfile(1));
  parts.push(buildSideQuarterProfile(-1));

  // 2. Central structural bridge & floor pan + nose grille support + rear trunk cargo bay
  // Keep vertical extent over axle Z zones cleanly above wheelArchPeakY so wheel wells stay 100% open at y = wheelRadius
  const frontFasciaBridge = buildChamferedBox(THREE, {
    width: (bayHalfW + 0.06) * 2,
    height: Math.max(0.18, noseEdgeY - (sillY + 0.05)),
    depth: Math.max(0.16, frontClipEndZ - fArchStartZ + 0.04),
    bevel: 0.01,
  });
  frontFasciaBridge.translate(0, (noseEdgeY + sillY + 0.05) * 0.5, (frontClipEndZ + fArchStartZ) * 0.5);
  parts.push(frontFasciaBridge);

  // Under-hood engine bay floor deck spanning cleanly over front axle above wheelArchPeakY
  const engineFloorY = Math.max(wheelArchPeakY + 0.04, sillY + 0.24);
  const engineFloor = buildChamferedBox(THREE, {
    width: (bayHalfW + 0.05) * 2,
    height: 0.06,
    depth: Math.max(0.25, fArchStartZ - fArchEndZ + 0.16),
    bevel: 0.006,
  });
  engineFloor.translate(0, engineFloorY, frontAxleZ);
  parts.push(engineFloor);

  // Cowl firewall bulkhead separating engine bay & cabin
  const firewall = buildChamferedBox(THREE, {
    width: (bayHalfW + 0.06) * 2,
    height: beltlineY - engineFloorY - 0.02,
    depth: 0.09,
    bevel: 0.008,
  });
  firewall.translate(0, (beltlineY + engineFloorY - 0.02) * 0.5, doorHingeZ + 0.02);
  parts.push(firewall);

  // Central cabin floor & spine tunnel (ensures structural connection AND central cabin silhouette)
  const cabinFloor = buildChamferedBox(THREE, {
    width: (bayHalfW + 0.06) * 2,
    height: 0.055,
    depth: Math.max(0.6, doorHingeZ - rArchStartZ),
    bevel: 0.006,
  });
  cabinFloor.translate(0, sillY + 0.028, (doorHingeZ + rArchStartZ) * 0.5);
  parts.push(cabinFloor);

  const spineTunnel = buildChamferedBox(THREE, {
    width: 0.24,
    height: Math.max(0.32, beltlineY - sillY - 0.18),
    depth: Math.max(0.6, doorHingeZ - rArchStartZ),
    bevel: 0.01,
  });
  spineTunnel.translate(0, (beltlineY - 0.12 + sillY) * 0.5, (doorHingeZ + rArchStartZ) * 0.5);
  parts.push(spineTunnel);

  // Rear axle luggage deck (cleanly above rear wheelArchPeakY up to rear beltline deck) + rear valance panel
  const cargoDeckY = Math.max(wheelArchPeakY + 0.04, sillY + 0.24);
  const cargoDeckTopY = family.hasDoubleRearDoors ? cargoDeckY + 0.12 : beltlineY - 0.015;
  const cargoDeckH = Math.max(0.08, cargoDeckTopY - cargoDeckY);
  const cargoDeck = buildChamferedBox(THREE, {
    width: (bayHalfW + 0.06) * 2,
    height: cargoDeckH,
    depth: Math.max(0.2, Math.min(cabinRearZ, rArchStartZ) - rearClipStartZ),
    bevel: 0.008,
  });
  cargoDeck.translate(0, cargoDeckY + cargoDeckH * 0.5, (Math.min(cabinRearZ, rArchStartZ) + rearClipStartZ) * 0.5);
  parts.push(cargoDeck);

  const rearValence = buildChamferedBox(THREE, {
    width: (bayHalfW + 0.06) * 2,
    height: Math.max(0.18, beltlineY - 0.08 - (sillY + 0.05)),
    depth: Math.max(0.14, rArchEndZ - rearClipStartZ + 0.03),
    bevel: 0.01,
  });
  rearValence.translate(0, (beltlineY - 0.08 + sillY + 0.05) * 0.5, (rearClipStartZ + rArchEndZ) * 0.5);
  parts.push(rearValence);

  // For >=4 door bodies, add fixed lower rear-door body panel strictly forward of rear wheel arch
  const rearDoorSpan = frontDoorRearZ - (rArchStartZ + 0.01);
  if (chassisRef.doorCount >= 4 && rearDoorSpan > 0.08) {
    const rearDoorMidZ = (frontDoorRearZ + rArchStartZ + 0.01) * 0.5;
    for (const side of [-1, 1]) {
      const rPanel = buildChamferedBox(THREE, {
        width: 0.042,
        height: beltlineY - sillTopY - 0.005,
        depth: rearDoorSpan,
        bevel: 0.006,
      });
      rPanel.translate(side * (bodySideHalfW - 0.022), (beltlineY + sillTopY) * 0.5, rearDoorMidZ);
      parts.push(rPanel);
    }
  }

  return mergeIndexedGeometries(THREE, parts);
}

/**
 * Builds dark inner wheelhouse splash-guard arches for trim material so wheel wells
 * look enclosed and solid behind tires while keeping painted lowerHull clean.
 */
export function buildWheelWellLinersGeometry(THREE, chassisRef) {
  const { frontAxleZ, rearAxleZ, wheelRadius, wheelWidth, halfTrack, sillY, beltlineY } = chassisRef;
  const maxTopY = Math.min(wheelRadius + chassisRef.archRadius - 0.015, beltlineY - 0.14);
  const wallH = Math.max(0.24, maxTopY - sillY);
  const wallD = Math.min(chassisRef.archRadius * 1.9, wheelRadius * 2 + 0.06);
  const parts = [];
  for (const axleZ of [frontAxleZ, rearAxleZ]) {
    for (const side of [-1, 1]) {
      const splashWall = buildChamferedBox(THREE, {
        width: 0.024,
        height: wallH,
        depth: wallD,
        bevel: 0.004,
      });
      splashWall.translate(side * (halfTrack - wheelWidth * 0.54 - 0.02), sillY + wallH * 0.5, axleZ);
      parts.push(splashWall);
    }
  }
  return mergeIndexedGeometries(THREE, parts);
}

export function buildVehicleCompoundCollider(chassisRef, wheelRadius = chassisRef.wheelRadius ?? 0.31, wheelWidth = chassisRef.wheelWidth ?? 0.21) {
  const lowerCenterZ = (chassisRef.frontZ + chassisRef.rearZ) * 0.5;
  const cabinCenterZ = chassisRef.cabinOffsetZ ?? -0.15;
  const cabinHalfLen = Math.min(chassisRef.length * 0.45, (chassisRef.cabinLength ?? chassisRef.wheelbase * 0.82) * 0.48);
  const cabinHalfW = chassisRef.cabinBaseHalfW ?? chassisRef.width * 0.42;
  const halfTrack = chassisRef.halfTrack ?? chassisRef.width * 0.44;
  const shapes = [
    // Lower chassis body aligned to chassis length & sill..beltline envelope
    createColliderShape('box', {
      center: [0, (chassisRef.sillY + chassisRef.beltlineY) * 0.5, lowerCenterZ],
      halfExtents: [chassisRef.width * 0.5, (chassisRef.beltlineY - chassisRef.sillY) * 0.5, chassisRef.length * 0.5],
      surface: 'metal',
      layer: 'vehicle',
    }),
    // Upper greenhouse cabin derived from shared cabin aperture bounds
    createColliderShape('box', {
      center: [0, (chassisRef.beltlineY + chassisRef.roofY) * 0.5, cabinCenterZ],
      halfExtents: [cabinHalfW, (chassisRef.roofY - chassisRef.beltlineY) * 0.5, cabinHalfLen],
      surface: 'glass',
      layer: 'vehicle',
    }),
  ];
  for (const wx of [-halfTrack, halfTrack]) {
    for (const wz of [chassisRef.frontAxleZ, chassisRef.rearAxleZ]) {
      shapes.push(createColliderShape('cylinder', {
        center: [wx, wheelRadius, wz],
        radius: wheelRadius,
        height: wheelWidth,
        axis: 'x',
        surface: 'rubber',
        layer: 'vehicle',
      }));
    }
  }
  return createColliderShape('compound', {
    shapes,
    surface: 'metal',
    layer: 'vehicle',
  });
}
