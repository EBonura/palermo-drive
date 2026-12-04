// Oriented attachment sockets and deterministic constraint solvers.
// Built on column-major matrices from model-transform.js so static rigs and moving parts share one frame representation.

import { GEOMETRIC_STANDARD } from './parametric-geometry.js';
import { identity, localMatrix, mirrorMatrix, multiplyMatrices, origin, transformPoint } from './model-transform.js';

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 1];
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

/**
 * Creates a normalized oriented socket descriptor (position + right/up/normal orthonormal basis).
 */
export function createSocket({
  name,
  position = origin,
  normal = [0, 0, 1],
  up = [0, 1, 0],
  pivot = origin,
  role = 'attach',
  parent = null,
} = {}) {
  const n = norm3(normal);
  let r = cross3(up, n);
  if (Math.hypot(r[0], r[1], r[2]) < 1e-6) {
    r = cross3([1, 0, 0], n);
  }
  r = norm3(r);
  const u = norm3(cross3(n, r));

  // Column-major basis: X = right, Y = up, Z = normal
  const matrix = [
    r[0], r[1], r[2], 0,
    u[0], u[1], u[2], 0,
    n[0], n[1], n[2], 0,
    position[0], position[1], position[2], 1,
  ];
  return Object.freeze({
    name,
    role,
    parent,
    position: Object.freeze([...position]),
    pivot: Object.freeze([...pivot]),
    right: Object.freeze(r),
    up: Object.freeze(u),
    normal: Object.freeze(n),
    matrix: Object.freeze(matrix),
  });
}

function invertOrthonormalMatrix(m) {
  const tx = m[12], ty = m[13], tz = m[14];
  return [
    m[0], m[4], m[8], 0,
    m[1], m[5], m[9], 0,
    m[2], m[6], m[10], 0,
    -(m[0] * tx + m[1] * ty + m[2] * tz),
    -(m[4] * tx + m[5] * ty + m[6] * tz),
    -(m[8] * tx + m[9] * ty + m[10] * tz),
    1,
  ];
}

/**
 * Solves a deterministic placement matrix placing `childSocket` relative to `parentSocket`.
 * @param {object} parentSocket
 * @param {object} childSocket
 * @param {{ mode?: 'coincident'|'aligned'|'offset'|'mirror'|'hinge'|'parallel'|'perpendicular', offset?: number[], axis?: 'x'|'y'|'z', angleRad?: number }} [constraint]
 * @returns {number[]} Column-major 4x4 transform for the child root.
 */
export function solveSocketConstraint(parentSocket, childSocket, constraint = {}) {
  const {
    mode = 'coincident',
    offset = origin,
    axis = 'y',
    angleRad = 0,
    flipNormal = false,
  } = constraint;

  if (mode === 'mirror') {
    return mirrorMatrix(parentSocket.matrix, axis);
  }

  const pMat = parentSocket.matrix;
  const cInv = childSocket ? invertOrthonormalMatrix(childSocket.matrix) : identity;

  let extra = identity;
  if (mode === 'offset') {
    extra = localMatrix({ translation: offset });
  } else if (mode === 'hinge' || mode === 'aligned' || mode === 'parallel' || mode === 'perpendicular') {
    const rot = [0, 0, 0];
    const rotAngle = mode === 'perpendicular' ? Math.PI * 0.5 + angleRad : angleRad;
    const axisKey = Array.isArray(axis)
      ? (Math.abs(axis[0]) >= Math.abs(axis[1]) && Math.abs(axis[0]) >= Math.abs(axis[2]) ? 'x'
        : Math.abs(axis[2]) >= Math.abs(axis[1]) ? 'z' : 'y')
      : axis;
    const idx = 'xyz'.indexOf(axisKey);
    if (idx >= 0) rot[idx] = rotAngle;
    if (flipNormal) rot[1] += Math.PI;
    extra = localMatrix({ translation: offset, rotation: rot });
  } else if (flipNormal) {
    extra = localMatrix({ translation: offset, rotation: [0, Math.PI, 0] });
  } else if (offset[0] !== 0 || offset[1] !== 0 || offset[2] !== 0) {
    extra = localMatrix({ translation: offset });
  }

  return multiplyMatrices(multiplyMatrices(pMat, extra), cInv);
}

/**
 * Transforms a socket by a world/parent 4x4 column-major matrix.
 */
export function transformSocket(socket, worldMatrix) {
  if (!worldMatrix || worldMatrix === identity) return socket;
  const pos = transformPoint(worldMatrix, socket.position);
  const rotMul = (v) => [
    worldMatrix[0] * v[0] + worldMatrix[4] * v[1] + worldMatrix[8] * v[2],
    worldMatrix[1] * v[0] + worldMatrix[5] * v[1] + worldMatrix[9] * v[2],
    worldMatrix[2] * v[0] + worldMatrix[6] * v[1] + worldMatrix[10] * v[2],
  ];
  return createSocket({
    name: socket.name,
    role: socket.role,
    parent: socket.parent,
    position: pos,
    normal: rotMul(socket.normal),
    up: rotMul(socket.up),
  });
}

/**
 * Verifies geometric tolerance between two world-space sockets (default 1 mm).
 */
export function verifySocketAlignment(socketA, socketB, {
  positionToleranceM = GEOMETRIC_STANDARD.assemblyToleranceM,
  angleToleranceRad = 0.01,
  requireOppositeNormals = false,
} = {}) {
  const dx = socketA.position[0] - socketB.position[0];
  const dy = socketA.position[1] - socketB.position[1];
  const dz = socketA.position[2] - socketB.position[2];
  const positionErrorM = Math.hypot(dx, dy, dz);
  const targetDot = requireOppositeNormals ? -dot3(socketA.normal, socketB.normal) : dot3(socketA.normal, socketB.normal);
  const clampedDot = Math.max(-1, Math.min(1, targetDot));
  const angleErrorRad = Math.acos(clampedDot);
  const aligned = positionErrorM <= positionToleranceM && angleErrorRad <= angleToleranceRad;
  return { aligned, positionErrorM, angleErrorRad };
}

/**
 * Shared declarative junction contract specifying reference contour, gap policy, and continuity.
 */
export function createJunctionSpec({
  id,
  kind = 'coincident', // 'coincident' | 'designed-gap' | 'flush' | 'filleted' | 'gasket' | 'hinged'
  componentA,
  componentB,
  referenceLoop = [],
  expectedGapM = 0,
  toleranceM = GEOMETRIC_STANDARD.assemblyToleranceM,
  requiredContinuity = 'G0',
  allowOverlapM = 0,
} = {}) {
  return Object.freeze({
    id,
    kind,
    componentA,
    componentB,
    referenceLoop: Object.freeze(referenceLoop.map((p) => Object.freeze([...p]))),
    expectedGapM,
    toleranceM,
    requiredContinuity,
    allowOverlapM,
  });
}

/**
 * Computes maximum point-to-segment distance from all world vertices of a mesh to a closed 3D loop.
 */
export function measureMeshToLoopDeviationM(THREE, mesh, loopPtsWorld) {
  if (!mesh?.geometry?.attributes?.position || !Array.isArray(loopPtsWorld) || loopPtsWorld.length < 3) {
    return Infinity;
  }
  mesh.updateWorldMatrix(true, false);
  const pos = mesh.geometry.attributes.position;
  let maxDist = 0;
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
    let best = Infinity;
    for (let e = 0; e < loopPtsWorld.length; e++) {
      const a = loopPtsWorld[e], b = loopPtsWorld[(e + 1) % loopPtsWorld.length];
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const lenSq = abx * abx + aby * aby + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a[0]) * abx + (p.y - a[1]) * aby + (p.z - a[2]) * abz) / lenSq));
      const d = Math.hypot(p.x - (a[0] + abx * t), p.y - (a[1] + aby * t), p.z - (a[2] + abz * t));
      if (d < best) best = d;
    }
    if (best > maxDist) maxDist = best;
  }
  return maxDist;
}
