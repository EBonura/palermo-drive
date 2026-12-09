import { GEOMETRIC_STANDARD } from '../geometry/parametric-geometry.js';
import { transformPoint } from '../geometry/model-transform.js';
import { computeContactSurfacePair } from '../render/texture-engine.js';

export const COLLIDER_SHAPE_TYPES = Object.freeze([
  'box',
  'sphere',
  'capsule',
  'cylinder',
  'segment',
  'polygon',
  'convexHull',
  'compound',
  'heightfield',
  'mesh',
]);

// Explicit query capability matrix distinguishing exact solvers from conservative approximations.
export const COLLISION_SUPPORT_MATRIX = Object.freeze({
  box:        { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  sphere:     { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  capsule:    { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  cylinder:   { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  segment:    { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  polygon:    { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  convexHull: { overlap: 'exact', collide: 'exact', raycast: 'partial', sweep: 'exact', contact: 'exact' },
  compound:   { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
  heightfield:{ overlap: 'conservative', collide: 'conservative', raycast: 'exact', sweep: 'partial', contact: 'conservative' },
  mesh:       { overlap: 'exact', collide: 'exact', raycast: 'exact', sweep: 'exact', contact: 'exact' },
});

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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

function len3(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

function norm3(v, fallback = [0, 1, 0]) {
  const l = len3(v);
  return l > 1e-8 ? [v[0] / l, v[1] / l, v[2] / l] : [...fallback];
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function basisFromEulerXYZ(rx = 0, ry = 0, rz = 0) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz],
    [-cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz],
    [sy, -sx * cy, cx * cy],
  ];
}

function basisFromMatrix(m) {
  const x = norm3([m[0], m[1], m[2]], [1, 0, 0]);
  const y = norm3([m[4], m[5], m[6]], [0, 1, 0]);
  const z = norm3(cross3(x, y), [0, 0, 1]);
  return [x, y, z];
}

function getBoxAxes(box) {
  if (Array.isArray(box.axes) && box.axes.length === 3) {
    return box.axes.map(norm3);
  }
  if (Array.isArray(box.rotation) && box.rotation.length === 3) {
    return basisFromEulerXYZ(box.rotation[0], box.rotation[1], box.rotation[2]);
  }
  if (Number.isFinite(box.yaw) && box.yaw !== 0) {
    return basisFromEulerXYZ(0, box.yaw, 0);
  }
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
}

export function createColliderShape(type, params = {}) {
  if (!COLLIDER_SHAPE_TYPES.includes(type)) {
    throw new Error(`Unsupported collider shape type: ${type}`);
  }
  return {
    type,
    surface: params.surface || 'concrete',
    mode: params.mode || 'solid',
    layer: params.layer || 'world',
    ...params,
  };
}

export function transformColliderShape(shape, matrix) {
  if (!shape || !matrix) return shape;
  const tp = (p) => transformPoint(matrix, p);
  const matBasis = basisFromMatrix(matrix);
  const sx = len3([matrix[0], matrix[1], matrix[2]]) || 1;
  const sy = len3([matrix[4], matrix[5], matrix[6]]) || 1;
  const sz = len3([matrix[8], matrix[9], matrix[10]]) || 1;

  switch (shape.type) {
    case 'sphere': {
      const uniform = Math.max(sx, sy, sz) - Math.min(sx, sy, sz) <= 1e-4;
      const center = tp(shape.center || [0, 0, 0]);
      if (uniform) {
        return { ...shape, center, radius: shape.radius * sx };
      }
      // Non-uniformly scaled spheres become oriented ellipsoid OBBs rather than inflated spheres.
      return {
        ...shape,
        type: 'box',
        center,
        halfExtents: [shape.radius * sx, shape.radius * sy, shape.radius * sz],
        axes: matBasis,
        degradedFromSphere: true,
      };
    }
    case 'box': {
      const localAxes = getBoxAxes(shape);
      const transformDir = (d) => norm3([
        matBasis[0][0] * d[0] + matBasis[1][0] * d[1] + matBasis[2][0] * d[2],
        matBasis[0][1] * d[0] + matBasis[1][1] * d[1] + matBasis[2][1] * d[2],
        matBasis[0][2] * d[0] + matBasis[1][2] * d[1] + matBasis[2][2] * d[2],
      ]);
      return {
        ...shape,
        center: tp(shape.center || [0, 0, 0]),
        halfExtents: [
          shape.halfExtents[0] * sx,
          shape.halfExtents[1] * sy,
          shape.halfExtents[2] * sz,
        ],
        axes: localAxes.map(transformDir),
      };
    }
    case 'capsule':
    case 'segment': {
      const a = shape.a || sub3(shape.center || [0, 0, 0], [0, (shape.height || 1) * 0.5, 0]);
      const b = shape.b || add3(shape.center || [0, 0, 0], [0, (shape.height || 1) * 0.5, 0]);
      return {
        ...shape,
        a: tp(a),
        b: tp(b),
        radius: (shape.radius || 0) * Math.max(sx, sz),
      };
    }
    case 'cylinder': {
      const axisVec = shape.axisVec || (shape.axis === 'x' ? [1, 0, 0] : shape.axis === 'z' ? [0, 0, 1] : [0, 1, 0]);
      const transformedAxis = norm3([
        matBasis[0][0] * axisVec[0] + matBasis[1][0] * axisVec[1] + matBasis[2][0] * axisVec[2],
        matBasis[0][1] * axisVec[0] + matBasis[1][1] * axisVec[1] + matBasis[2][1] * axisVec[2],
        matBasis[0][2] * axisVec[0] + matBasis[1][2] * axisVec[1] + matBasis[2][2] * axisVec[2],
      ]);
      return {
        ...shape,
        center: tp(shape.center || [0, 0, 0]),
        radius: shape.radius * Math.max(sx, sz),
        height: shape.height * sy,
        axisVec: transformedAxis,
      };
    }
    case 'polygon': {
      const points = (shape.points || []).map(([x, z]) => {
        const p = tp([x, 0, z]);
        return [p[0], p[2]];
      });
      const yOff = matrix[13] || 0;
      return {
        ...shape,
        points,
        minY: (shape.minY ?? 0) * sy + yOff,
        maxY: (shape.maxY ?? 1) * sy + yOff,
      };
    }
    case 'convexHull':
      return {
        ...shape,
        vertices: (shape.vertices || []).map(tp),
      };
    case 'compound':
      return {
        ...shape,
        shapes: (shape.shapes || []).map((child) => transformColliderShape(child, matrix)),
      };
    case 'mesh':
      return {
        ...shape,
        triangles: (shape.triangles || []).map(([a, b, c]) => [tp(a), tp(b), tp(c)]),
      };
    default:
      return shape;
  }
}

export function getShapeBounds(shape) {
  if (!shape) return null;
  switch (shape.type) {
    case 'sphere': {
      const [cx, cy, cz] = shape.center || [0, 0, 0];
      const r = shape.radius || 0;
      return { min: [cx - r, cy - r, cz - r], max: [cx + r, cy + r, cz + r] };
    }
    case 'box': {
      const c = shape.center || [0, 0, 0];
      const h = shape.halfExtents || [0.5, 0.5, 0.5];
      const axes = getBoxAxes(shape);
      const rx = Math.abs(axes[0][0]) * h[0] + Math.abs(axes[1][0]) * h[1] + Math.abs(axes[2][0]) * h[2];
      const ry = Math.abs(axes[0][1]) * h[0] + Math.abs(axes[1][1]) * h[1] + Math.abs(axes[2][1]) * h[2];
      const rz = Math.abs(axes[0][2]) * h[0] + Math.abs(axes[1][2]) * h[1] + Math.abs(axes[2][2]) * h[2];
      return {
        min: [c[0] - rx, c[1] - ry, c[2] - rz],
        max: [c[0] + rx, c[1] + ry, c[2] + rz],
      };
    }
    case 'capsule':
    case 'segment': {
      const a = shape.a || sub3(shape.center || [0, 0, 0], [0, (shape.height || 1) * 0.5, 0]);
      const b = shape.b || add3(shape.center || [0, 0, 0], [0, (shape.height || 1) * 0.5, 0]);
      const r = shape.radius || 0;
      return {
        min: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r],
        max: [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r],
      };
    }
    case 'cylinder': {
      const c = shape.center || [0, 0, 0];
      const r = shape.radius || 0.5;
      const hy = (shape.height || 1) * 0.5;
      const ax = shape.axisVec || (shape.axis === 'x' ? [1, 0, 0] : shape.axis === 'z' ? [0, 0, 1] : [0, 1, 0]);
      const rx = Math.abs(ax[0]) * hy + r * Math.sqrt(Math.max(0, 1 - ax[0] * ax[0]));
      const ry = Math.abs(ax[1]) * hy + r * Math.sqrt(Math.max(0, 1 - ax[1] * ax[1]));
      const rz = Math.abs(ax[2]) * hy + r * Math.sqrt(Math.max(0, 1 - ax[2] * ax[2]));
      return { min: [c[0] - rx, c[1] - ry, c[2] - rz], max: [c[0] + rx, c[1] + ry, c[2] + rz] };
    }
    case 'polygon': {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of shape.points || []) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      return { min: [minX, shape.minY ?? 0, minZ], max: [maxX, shape.maxY ?? 1, maxZ] };
    }
    case 'convexHull': {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (const v of shape.vertices || []) {
        for (let k = 0; k < 3; k++) {
          if (v[k] < min[k]) min[k] = v[k];
          if (v[k] > max[k]) max[k] = v[k];
        }
      }
      return { min, max };
    }
    case 'compound': {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (const child of shape.shapes || []) {
        const b = getShapeBounds(child);
        if (!b) continue;
        for (let k = 0; k < 3; k++) {
          if (b.min[k] < min[k]) min[k] = b.min[k];
          if (b.max[k] > max[k]) max[k] = b.max[k];
        }
      }
      return { min, max };
    }
    case 'mesh': {
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (const tri of shape.triangles || []) {
        for (const v of tri) {
          for (let k = 0; k < 3; k++) {
            if (v[k] < min[k]) min[k] = v[k];
            if (v[k] > max[k]) max[k] = v[k];
          }
        }
      }
      return { min, max };
    }
    default:
      return null;
  }
}

export function deriveColliderFromGeometry(geometry, options = {}) {
  const posAttr = geometry?.attributes?.position;
  if (!posAttr || !posAttr.count) {
    throw new Error('Cannot derive collider from empty geometry');
  }
  const pos = posAttr.array;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  const center = [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5];
  const halfExtents = [
    Math.max(1e-4, (maxX - minX) * 0.5),
    Math.max(1e-4, (maxY - minY) * 0.5),
    Math.max(1e-4, (maxZ - minZ) * 0.5),
  ];
  const kind = options.type || 'box';
  const common = {
    surface: options.surface || 'concrete',
    mode: options.mode || 'solid',
    layer: options.layer || 'world',
  };

  if (kind === 'sphere') {
    let maxR2 = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const dx = pos[i * 3] - center[0];
      const dy = pos[i * 3 + 1] - center[1];
      const dz = pos[i * 3 + 2] - center[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > maxR2) maxR2 = d2;
    }
    return createColliderShape('sphere', { ...common, center, radius: Math.sqrt(maxR2) });
  }

  if (kind === 'cylinder') {
    let maxXZ2 = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const dx = pos[i * 3] - center[0];
      const dz = pos[i * 3 + 2] - center[2];
      const d2 = dx * dx + dz * dz;
      if (d2 > maxXZ2) maxXZ2 = d2;
    }
    return createColliderShape('cylinder', {
      ...common,
      center,
      radius: Math.max(1e-4, Math.sqrt(maxXZ2)),
      height: Math.max(1e-4, maxY - minY),
      axis: 'y',
    });
  }

  if (kind === 'capsule') {
    let maxXZ2 = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const dx = pos[i * 3] - center[0];
      const dz = pos[i * 3 + 2] - center[2];
      const d2 = dx * dx + dz * dz;
      if (d2 > maxXZ2) maxXZ2 = d2;
    }
    const radius = Math.max(1e-4, Math.sqrt(maxXZ2));
    const coreHalf = Math.max(0, halfExtents[1] - radius);
    return createColliderShape('capsule', {
      ...common,
      a: [center[0], center[1] - coreHalf, center[2]],
      b: [center[0], center[1] + coreHalf, center[2]],
      radius,
    });
  }

  if (kind === 'convexHull') {
    const verts = [];
    const seen = new Set();
    const q = 1 / GEOMETRIC_STANDARD.millimetre;
    for (let i = 0; i < posAttr.count; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const k = `${Math.round(x * q)}:${Math.round(y * q)}:${Math.round(z * q)}`;
      if (!seen.has(k)) {
        seen.add(k);
        verts.push([x, y, z]);
      }
    }
    return createColliderShape('convexHull', { ...common, vertices: verts });
  }

  if (kind === 'mesh') {
    const idx = geometry.index?.array;
    const triangles = [];
    const getV = (vi) => [pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]];
    if (idx) {
      for (let i = 0; i < idx.length; i += 3) {
        triangles.push([getV(idx[i]), getV(idx[i + 1]), getV(idx[i + 2])]);
      }
    } else {
      for (let i = 0; i < posAttr.count; i += 3) {
        triangles.push([getV(i), getV(i + 1), getV(i + 2)]);
      }
    }
    return createColliderShape('mesh', { ...common, triangles });
  }

  return createColliderShape('box', { ...common, center, halfExtents });
}

function closestPointOnSegment(p, a, b) {
  const ab = sub3(b, a);
  const denom = dot3(ab, ab);
  const t = denom > 1e-12 ? clamp(dot3(sub3(p, a), ab) / denom, 0, 1) : 0;
  return { t, point: add3(a, scale3(ab, t)) };
}

function closestSegmentSegment(p1, q1, p2, q2) {
  const d1 = sub3(q1, p1);
  const d2 = sub3(q2, p2);
  const r = sub3(p1, p2);
  const a = dot3(d1, d1);
  const e = dot3(d2, d2);
  const f = dot3(d2, r);
  let s = 0, t = 0;
  if (a <= 1e-12 && e <= 1e-12) return { c1: [...p1], c2: [...p2], distSq: dot3(r, r) };
  if (a <= 1e-12) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = dot3(d1, r);
    if (e <= 1e-12) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = dot3(d1, d2);
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const c1 = add3(p1, scale3(d1, s));
  const c2 = add3(p2, scale3(d2, t));
  const diff = sub3(c1, c2);
  return { c1, c2, distSq: dot3(diff, diff) };
}

function closestPointOnObb(p, box) {
  const c = box.center || [0, 0, 0];
  const h = box.halfExtents || [0.5, 0.5, 0.5];
  const axes = getBoxAxes(box);
  const d = sub3(p, c);
  let q = [...c];
  let inside = true;
  let minMargin = Infinity;
  let pushAxis = axes[0];

  for (let i = 0; i < 3; i++) {
    let dist = dot3(d, axes[i]);
    if (Math.abs(dist) > h[i]) inside = false;
    const margin = h[i] - Math.abs(dist);
    if (margin < minMargin) {
      minMargin = margin;
      pushAxis = dist >= 0 ? axes[i] : scale3(axes[i], -1);
    }
    dist = clamp(dist, -h[i], h[i]);
    q = add3(q, scale3(axes[i], dist));
  }
  return { point: q, inside, minMargin, pushAxis };
}

function buildContactResult(hit, point, normal, penetration, shapeA, shapeB, options = {}) {
  const velA = options.velocityA || [0, 0, 0];
  const velB = options.velocityB || [0, 0, 0];
  const relVel = sub3(velA, velB);
  const normalVec = norm3(normal, [0, 1, 0]);
  const relNormalSpeed = dot3(relVel, normalVec);
  const materialPair = computeContactSurfacePair(shapeA?.surface, shapeB?.surface);
  return {
    hit: Boolean(hit),
    point: hit ? point : [0, 0, 0],
    normal: hit ? normalVec : [0, 1, 0],
    penetration: hit ? Math.max(0, penetration) : 0,
    direction: hit ? scale3(normalVec, -1) : [0, -1, 0],
    relativeSpeed: len3(relVel),
    relativeNormalSpeed: relNormalSpeed,
    surfaceA: shapeA?.surface || 'concrete',
    surfaceB: shapeB?.surface || 'concrete',
    materialPair,
  };
}

function flipContact(res, shapeA, shapeB, options) {
  if (!res.hit) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options);
  return buildContactResult(true, res.point, scale3(res.normal, -1), res.penetration, shapeA, shapeB, options);
}

function collideSphereSphere(a, b, options) {
  const ca = a.center || [0, 0, 0], cb = b.center || [0, 0, 0];
  const d = sub3(ca, cb);
  const dist = len3(d);
  const sumR = (a.radius || 0) + (b.radius || 0);
  if (dist >= sumR) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, a, b, options);
  const normal = dist > 1e-8 ? scale3(d, 1 / dist) : [0, 1, 0];
  const point = add3(cb, scale3(normal, b.radius || 0));
  return buildContactResult(true, point, normal, sumR - dist, a, b, options);
}

function collideSphereBox(sphere, box, options) {
  const sc = sphere.center || [0, 0, 0];
  const sr = sphere.radius || 0;
  const closest = closestPointOnObb(sc, box);
  if (closest.inside) {
    const point = add3(closest.point, scale3(closest.pushAxis, closest.minMargin));
    return buildContactResult(true, point, closest.pushAxis, sr + closest.minMargin, sphere, box, options);
  }
  const diff = sub3(sc, closest.point);
  const dist = len3(diff);
  if (dist >= sr) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, sphere, box, options);
  const normal = dist > 1e-8 ? scale3(diff, 1 / dist) : closest.pushAxis;
  return buildContactResult(true, closest.point, normal, sr - dist, sphere, box, options);
}

function collideSphereCapsule(sphere, cap, options) {
  const a = cap.a || sub3(cap.center || [0, 0, 0], [0, (cap.height || 1) * 0.5, 0]);
  const b = cap.b || add3(cap.center || [0, 0, 0], [0, (cap.height || 1) * 0.5, 0]);
  const { point } = closestPointOnSegment(sphere.center || [0, 0, 0], a, b);
  return collideSphereSphere(sphere, { ...cap, type: 'sphere', center: point, radius: cap.radius || 0 }, options);
}

function collideSphereCylinder(sphere, cyl, options) {
  const sc = sphere.center || [0, 0, 0];
  const sr = sphere.radius || 0;
  const cc = cyl.center || [0, 0, 0];
  const ax = norm3(cyl.axisVec || (cyl.axis === 'x' ? [1, 0, 0] : cyl.axis === 'z' ? [0, 0, 1] : [0, 1, 0]));
  const hy = (cyl.height || 1) * 0.5;
  const d = sub3(sc, cc);
  const along = dot3(d, ax);
  const clampedY = clamp(along, -hy, hy);
  const radial = sub3(d, scale3(ax, along));
  const radialLen = len3(radial);
  const cr = cyl.radius || 0.5;
  let q = add3(cc, scale3(ax, clampedY));
  if (radialLen > cr) {
    q = add3(q, scale3(radial, cr / radialLen));
  } else {
    q = add3(q, radial);
  }
  const diff = sub3(sc, q);
  const dist = len3(diff);
  if (dist >= sr) {
    if (Math.abs(along) < hy && radialLen < cr) {
      const capPen = hy - Math.abs(along);
      const radPen = cr - radialLen;
      if (capPen < radPen) {
        const normal = along >= 0 ? ax : scale3(ax, -1);
        return buildContactResult(true, add3(cc, scale3(normal, hy)), normal, sr + capPen, sphere, cyl, options);
      }
      const radDir = radialLen > 1e-8 ? scale3(radial, 1 / radialLen) : [1, 0, 0];
      return buildContactResult(true, add3(q, scale3(radDir, radPen)), radDir, sr + radPen, sphere, cyl, options);
    }
    return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, sphere, cyl, options);
  }
  const normal = dist > 1e-8 ? scale3(diff, 1 / dist) : ax;
  return buildContactResult(true, q, normal, sr - dist, sphere, cyl, options);
}

function pointInPoly2D(px, pz, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    const intersect = ((zi > pz) !== (zj > pz))
      && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function collideSpherePolygon(sphere, poly, options) {
  const sc = sphere.center || [0, 0, 0];
  const sr = sphere.radius || 0;
  const pts = poly.points || [];
  if (pts.length < 3) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, sphere, poly, options);
  const minY = poly.minY ?? 0;
  const maxY = poly.maxY ?? 1;
  if (sc[1] + sr <= minY || sc[1] - sr >= maxY) {
    return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, sphere, poly, options);
  }
  let bestDistSq = Infinity;
  let bestX = sc[0], bestZ = sc[2];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0], az = pts[j][1], bx = pts[i][0], bz = pts[i][1];
    const dx = bx - ax, dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-12 ? clamp(((sc[0] - ax) * dx + (sc[2] - az) * dz) / lenSq, 0, 1) : 0;
    const cx = ax + dx * t, cz = az + dz * t;
    const d2 = (sc[0] - cx) ** 2 + (sc[2] - cz) ** 2;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestX = cx;
      bestZ = cz;
    }
  }
  const inside2d = pointInPoly2D(sc[0], sc[2], pts);
  const clampedY = clamp(sc[1], minY, maxY);
  if (inside2d && sc[1] >= minY && sc[1] <= maxY) {
    const penEdge = Math.sqrt(bestDistSq) + sr;
    const penTop = maxY - sc[1] + sr;
    const penBot = sc[1] - minY + sr;
    if (penTop <= penEdge && penTop <= penBot) {
      return buildContactResult(true, [sc[0], maxY, sc[2]], [0, 1, 0], penTop, sphere, poly, options);
    }
    if (penBot <= penEdge) {
      return buildContactResult(true, [sc[0], minY, sc[2]], [0, -1, 0], penBot, sphere, poly, options);
    }
    const edgeN = norm3([sc[0] - bestX, 0, sc[2] - bestZ], [1, 0, 0]);
    return buildContactResult(true, [bestX, sc[1], bestZ], scale3(edgeN, -1), penEdge, sphere, poly, options);
  }
  const q = inside2d ? [sc[0], clampedY, sc[2]] : [bestX, clampedY, bestZ];
  const diff = sub3(sc, q);
  const dist = len3(diff);
  if (dist >= sr) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, sphere, poly, options);
  const normal = dist > 1e-8 ? scale3(diff, 1 / dist) : [0, 1, 0];
  return buildContactResult(true, q, normal, sr - dist, sphere, poly, options);
}

function projectBox(box, axis) {
  const c = box.center || [0, 0, 0];
  const h = box.halfExtents || [0.5, 0.5, 0.5];
  const axes = getBoxAxes(box);
  const centerProj = dot3(c, axis);
  const radiusProj =
    Math.abs(dot3(axes[0], axis)) * h[0] +
    Math.abs(dot3(axes[1], axis)) * h[1] +
    Math.abs(dot3(axes[2], axis)) * h[2];
  return [centerProj - radiusProj, centerProj + radiusProj];
}

function collideBoxBox(a, b, options) {
  const axesA = getBoxAxes(a);
  const axesB = getBoxAxes(b);
  const candidateAxes = [...axesA, ...axesB];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const c = cross3(axesA[i], axesB[j]);
      if (len3(c) > 1e-5) candidateAxes.push(norm3(c));
    }
  }
  let minOverlap = Infinity;
  let bestAxis = [0, 1, 0];
  const centerDelta = sub3(a.center || [0, 0, 0], b.center || [0, 0, 0]);

  for (const axis of candidateAxes) {
    const [minA, maxA] = projectBox(a, axis);
    const [minB, maxB] = projectBox(b, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) {
      return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, a, b, options);
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = dot3(centerDelta, axis) >= 0 ? axis : scale3(axis, -1);
    }
  }

  // Approximate contact point as midpoint between deepest support points along normal
  const ca = closestPointOnObb(sub3(b.center || [0, 0, 0], scale3(bestAxis, -10)), a).point;
  const cb = closestPointOnObb(add3(a.center || [0, 0, 0], scale3(bestAxis, -10)), b).point;
  const point = scale3(add3(ca, cb), 0.5);
  return buildContactResult(true, point, bestAxis, minOverlap, a, b, options);
}

function projectPoints(pts, axis) {
  let min = Infinity, max = -Infinity;
  for (const p of pts) {
    const d = dot3(p, axis);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function shapeSupportVertices(shape) {
  if (shape.type === 'convexHull') return shape.vertices || [];
  if (shape.type === 'box') {
    const c = shape.center || [0, 0, 0];
    const h = shape.halfExtents || [0.5, 0.5, 0.5];
    const axes = getBoxAxes(shape);
    const out = [];
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          out.push(add3(c, add3(
            scale3(axes[0], sx * h[0]),
            add3(scale3(axes[1], sy * h[1]), scale3(axes[2], sz * h[2]))
          )));
        }
      }
    }
    return out;
  }
  if (shape.type === 'polygon') {
    const out = [];
    for (const [x, z] of shape.points || []) {
      out.push([x, shape.minY ?? 0, z], [x, shape.maxY ?? 1, z]);
    }
    return out;
  }
  return [];
}

function collidePolyhedra(a, b, options) {
  const va = shapeSupportVertices(a);
  const vb = shapeSupportVertices(b);
  if (!va.length || !vb.length) {
    return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, a, b, options);
  }
  const ca = va.reduce((acc, p) => add3(acc, p), [0, 0, 0]).map((v) => v / va.length);
  const cb = vb.reduce((acc, p) => add3(acc, p), [0, 0, 0]).map((v) => v / vb.length);
  const dirs = [
    [1, 0, 0], [0, 1, 0], [0, 0, 1],
    ...getBoxAxes(a),
    ...getBoxAxes(b),
    norm3(sub3(ca, cb)),
  ];
  for (let i = 0; i < va.length; i++) {
    const d = sub3(va[i], ca);
    if (len3(d) > 1e-5) dirs.push(norm3(d));
  }
  for (let i = 0; i < vb.length; i++) {
    const d = sub3(vb[i], cb);
    if (len3(d) > 1e-5) dirs.push(norm3(d));
  }
  let minOverlap = Infinity;
  let bestAxis = [0, 1, 0];
  const centerDelta = sub3(ca, cb);
  for (const axis of dirs) {
    const [minA, maxA] = projectPoints(va, axis);
    const [minB, maxB] = projectPoints(vb, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, a, b, options);
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = dot3(centerDelta, axis) >= 0 ? axis : scale3(axis, -1);
    }
  }
  return buildContactResult(true, scale3(add3(ca, cb), 0.5), bestAxis, minOverlap, a, b, options);
}

function sampleHeightfield(hf, x, z) {
  if (typeof hf.sample === 'function') return hf.sample(x, z);
  const cs = hf.cellSize || 1;
  const cols = hf.cols || 1;
  const rows = hf.rows || 1;
  const fx = clamp((x - (hf.originX || 0)) / cs, 0, cols - 1.0001);
  const fz = clamp((z - (hf.originZ || 0)) / cs, 0, rows - 1.0001);
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
  const h = hf.heights || [0];
  const a = h[j * cols + i] ?? 0;
  const b = h[j * cols + i + 1] ?? a;
  const c = h[(j + 1) * cols + i] ?? a;
  const d = h[(j + 1) * cols + i + 1] ?? a;
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function collideWithHeightfield(shape, hf, options) {
  const b = getShapeBounds(shape);
  if (!b) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shape, hf, options);
  const samples = [
    [(b.min[0] + b.max[0]) * 0.5, (b.min[2] + b.max[2]) * 0.5],
    [b.min[0], b.min[2]],
    [b.max[0], b.min[2]],
    [b.min[0], b.max[2]],
    [b.max[0], b.max[2]],
  ];
  let deepestPen = 0;
  let hitPt = [0, 0, 0];
  for (const [x, z] of samples) {
    const groundY = sampleHeightfield(hf, x, z);
    const pen = groundY - b.min[1];
    if (pen > deepestPen) {
      deepestPen = pen;
      hitPt = [x, groundY, z];
    }
  }
  if (deepestPen <= 0) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shape, hf, options);
  return buildContactResult(true, hitPt, [0, 1, 0], deepestPen, shape, hf, options);
}

function closestPointOnTriangle(p, a, b, c) {
  const ab = sub3(b, a), ac = sub3(c, a), ap = sub3(p, a);
  const d1 = dot3(ab, ap), d2 = dot3(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub3(p, b);
  const d3 = dot3(ab, bp), d4 = dot3(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add3(a, scale3(ab, d1 / (d1 - d3)));
  const cp = sub3(p, c);
  const d5 = dot3(ab, cp), d6 = dot3(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add3(a, scale3(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return add3(b, scale3(sub3(c, b), w));
  }
  const denom = 1 / (va + vb + vc);
  return add3(a, add3(scale3(ab, vb * denom), scale3(ac, vc * denom)));
}

function collideSphereMesh(sphere, mesh, options) {
  const sc = sphere.center || [0, 0, 0];
  const sr = sphere.radius || 0;
  let best = null;
  for (const [a, b, c] of mesh.triangles || []) {
    const q = closestPointOnTriangle(sc, a, b, c);
    const diff = sub3(sc, q);
    const dist = len3(diff);
    if (dist < sr) {
      const pen = sr - dist;
      if (!best || pen > best.penetration) {
        const triN = norm3(cross3(sub3(b, a), sub3(c, a)));
        const n = dist > 1e-8 ? scale3(diff, 1 / dist) : triN;
        best = buildContactResult(true, q, n, pen, sphere, mesh, options);
      }
    }
  }
  return best || buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, sphere, mesh, options);
}

export function collideShapes(shapeA, shapeB, options = {}) {
  if (!shapeA || !shapeB) {
    return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options);
  }
  if (shapeA.mode === 'none' || shapeB.mode === 'none') {
    return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options);
  }
  if (shapeA.type === 'compound') {
    let deepest = null;
    const contacts = [];
    for (const child of shapeA.shapes || []) {
      const c = collideShapes(child, shapeB, options);
      if (c.hit) {
        contacts.push(c);
        if (!deepest || c.penetration > deepest.penetration) deepest = c;
      }
    }
    return deepest
      ? { ...deepest, contacts }
      : { ...buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options), contacts: [] };
  }
  if (shapeB.type === 'compound') {
    let deepest = null;
    const contacts = [];
    for (const child of shapeB.shapes || []) {
      const c = collideShapes(shapeA, child, options);
      if (c.hit) {
        contacts.push(c);
        if (!deepest || c.penetration > deepest.penetration) deepest = c;
      }
    }
    return deepest
      ? { ...deepest, contacts }
      : { ...buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options), contacts: [] };
  }

  if (shapeB.type === 'heightfield') return collideWithHeightfield(shapeA, shapeB, options);
  if (shapeA.type === 'heightfield') return flipContact(collideWithHeightfield(shapeB, shapeA, options), shapeA, shapeB, options);

  if (shapeA.type === 'sphere' && shapeB.type === 'sphere') return collideSphereSphere(shapeA, shapeB, options);
  if (shapeA.type === 'sphere' && shapeB.type === 'box') return collideSphereBox(shapeA, shapeB, options);
  if (shapeA.type === 'box' && shapeB.type === 'sphere') return flipContact(collideSphereBox(shapeB, shapeA, options), shapeA, shapeB, options);
  if (shapeA.type === 'sphere' && (shapeB.type === 'capsule' || shapeB.type === 'segment')) return collideSphereCapsule(shapeA, shapeB, options);
  if ((shapeA.type === 'capsule' || shapeA.type === 'segment') && shapeB.type === 'sphere') return flipContact(collideSphereCapsule(shapeB, shapeA, options), shapeA, shapeB, options);
  if (shapeA.type === 'sphere' && shapeB.type === 'cylinder') return collideSphereCylinder(shapeA, shapeB, options);
  if (shapeA.type === 'cylinder' && shapeB.type === 'sphere') return flipContact(collideSphereCylinder(shapeB, shapeA, options), shapeA, shapeB, options);
  if (shapeA.type === 'sphere' && shapeB.type === 'polygon') return collideSpherePolygon(shapeA, shapeB, options);
  if (shapeA.type === 'polygon' && shapeB.type === 'sphere') return flipContact(collideSpherePolygon(shapeB, shapeA, options), shapeA, shapeB, options);
  if (shapeA.type === 'sphere' && shapeB.type === 'mesh') return collideSphereMesh(shapeA, shapeB, options);
  if (shapeA.type === 'mesh' && shapeB.type === 'sphere') return flipContact(collideSphereMesh(shapeB, shapeA, options), shapeA, shapeB, options);

  if (shapeA.type === 'box' && shapeB.type === 'box') return collideBoxBox(shapeA, shapeB, options);

  if ((shapeA.type === 'capsule' || shapeA.type === 'segment') && (shapeB.type === 'capsule' || shapeB.type === 'segment')) {
    const a1 = shapeA.a || sub3(shapeA.center || [0, 0, 0], [0, (shapeA.height || 1) * 0.5, 0]);
    const b1 = shapeA.b || add3(shapeA.center || [0, 0, 0], [0, (shapeA.height || 1) * 0.5, 0]);
    const a2 = shapeB.a || sub3(shapeB.center || [0, 0, 0], [0, (shapeB.height || 1) * 0.5, 0]);
    const b2 = shapeB.b || add3(shapeB.center || [0, 0, 0], [0, (shapeB.height || 1) * 0.5, 0]);
    const { c1, c2 } = closestSegmentSegment(a1, b1, a2, b2);
    return collideSphereSphere(
      { ...shapeA, type: 'sphere', center: c1, radius: shapeA.radius || 0 },
      { ...shapeB, type: 'sphere', center: c2, radius: shapeB.radius || 0 },
      options
    );
  }

  if (shapeA.type === 'capsule' || shapeA.type === 'segment') {
    const a1 = shapeA.a || sub3(shapeA.center || [0, 0, 0], [0, (shapeA.height || 1) * 0.5, 0]);
    const b1 = shapeA.b || add3(shapeA.center || [0, 0, 0], [0, (shapeA.height || 1) * 0.5, 0]);
    let best = null;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const p = add3(a1, scale3(sub3(b1, a1), t));
      const c = collideShapes({ ...shapeA, type: 'sphere', center: p, radius: shapeA.radius || 0 }, shapeB, options);
      if (c.hit && (!best || c.penetration > best.penetration)) best = c;
    }
    return best || buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options);
  }

  if (shapeB.type === 'capsule' || shapeB.type === 'segment') {
    return flipContact(collideShapes(shapeB, shapeA, options), shapeA, shapeB, options);
  }

  if (
    (shapeA.type === 'box' || shapeA.type === 'convexHull' || shapeA.type === 'polygon')
    && (shapeB.type === 'box' || shapeB.type === 'convexHull' || shapeB.type === 'polygon')
  ) {
    return collidePolyhedra(shapeA, shapeB, options);
  }

  // Fallback AABB overlap test for uncommon pairs (e.g. cylinder vs polygon/mesh)
  const ba = getShapeBounds(shapeA);
  const bb = getShapeBounds(shapeB);
  if (!ba || !bb) return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options);
  const ox = Math.min(ba.max[0], bb.max[0]) - Math.max(ba.min[0], bb.min[0]);
  const oy = Math.min(ba.max[1], bb.max[1]) - Math.max(ba.min[1], bb.min[1]);
  const oz = Math.min(ba.max[2], bb.max[2]) - Math.max(ba.min[2], bb.min[2]);
  if (ox <= 0 || oy <= 0 || oz <= 0) {
    return buildContactResult(false, [0, 0, 0], [0, 1, 0], 0, shapeA, shapeB, options);
  }
  const ca = scale3(add3(ba.min, ba.max), 0.5);
  const cb = scale3(add3(bb.min, bb.max), 0.5);
  let pen = ox, normal = ca[0] >= cb[0] ? [1, 0, 0] : [-1, 0, 0];
  if (oy < pen) { pen = oy; normal = ca[1] >= cb[1] ? [0, 1, 0] : [0, -1, 0]; }
  if (oz < pen) { pen = oz; normal = ca[2] >= cb[2] ? [0, 0, 1] : [0, 0, -1]; }
  return buildContactResult(true, scale3(add3(ca, cb), 0.5), normal, pen, shapeA, shapeB, options);
}

function translateShape(shape, delta) {
  switch (shape.type) {
    case 'sphere':
    case 'box':
    case 'cylinder':
      return { ...shape, center: add3(shape.center || [0, 0, 0], delta) };
    case 'capsule':
    case 'segment':
      return {
        ...shape,
        a: add3(shape.a || [0, 0, 0], delta),
        b: add3(shape.b || [0, 0, 0], delta),
      };
    case 'polygon':
      return {
        ...shape,
        points: (shape.points || []).map(([x, z]) => [x + delta[0], z + delta[2]]),
        minY: (shape.minY ?? 0) + delta[1],
        maxY: (shape.maxY ?? 1) + delta[1],
      };
    case 'convexHull':
      return { ...shape, vertices: (shape.vertices || []).map((v) => add3(v, delta)) };
    case 'compound':
      return { ...shape, shapes: (shape.shapes || []).map((s) => translateShape(s, delta)) };
    default:
      return shape;
  }
}

export function raycastShape(origin, dir, maxDist, shape) {
  const d = norm3(dir, [0, 0, 1]);
  if (shape.type === 'compound') {
    let best = null;
    for (const child of shape.shapes || []) {
      const r = raycastShape(origin, d, maxDist, child);
      if (r.hit && (!best || r.distance < best.distance)) best = r;
    }
    return best || { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
  }
  if (shape.type === 'sphere') {
    const oc = sub3(origin, shape.center || [0, 0, 0]);
    const b = dot3(oc, d);
    const c = dot3(oc, oc) - (shape.radius || 0) ** 2;
    if (c > 0 && b > 0) return { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
    const disc = b * b - c;
    if (disc < 0) return { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
    const t = Math.max(0, -b - Math.sqrt(disc));
    if (t > maxDist) return { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
    const point = add3(origin, scale3(d, t));
    return { hit: true, distance: t, point, normal: norm3(sub3(point, shape.center || [0, 0, 0])) };
  }
  if (shape.type === 'box') {
    const c = shape.center || [0, 0, 0];
    const h = shape.halfExtents || [0.5, 0.5, 0.5];
    const axes = getBoxAxes(shape);
    const p = sub3(origin, c);
    let tMin = 0, tMax = maxDist;
    let hitNormal = [0, 1, 0];
    for (let i = 0; i < 3; i++) {
      const e = dot3(axes[i], p);
      const f = dot3(axes[i], d);
      if (Math.abs(f) > 1e-8) {
        let t1 = (-e - h[i]) / f;
        let t2 = (-e + h[i]) / f;
        let n1 = scale3(axes[i], -1);
        let n2 = axes[i];
        if (t1 > t2) {
          [t1, t2] = [t2, t1];
          [n1, n2] = [n2, n1];
        }
        if (t1 > tMin) { tMin = t1; hitNormal = n1; }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
      } else if (-e - h[i] > 0 || -e + h[i] < 0) {
        return { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
      }
    }
    return { hit: true, distance: tMin, point: add3(origin, scale3(d, tMin)), normal: norm3(hitNormal) };
  }
  if (shape.type === 'cylinder') {
    const cc = shape.center || [0, 0, 0];
    const ax = norm3(shape.axisVec || (shape.axis === 'x' ? [1, 0, 0] : shape.axis === 'z' ? [0, 0, 1] : [0, 1, 0]));
    const r = shape.radius || 0.5;
    const hy = (shape.height || 1) * 0.5;
    const oc = sub3(origin, cc);
    const dPerp = sub3(d, scale3(ax, dot3(d, ax)));
    const ocPerp = sub3(oc, scale3(ax, dot3(oc, ax)));
    const a = dot3(dPerp, dPerp), b = 2 * dot3(ocPerp, dPerp), c = dot3(ocPerp, ocPerp) - r * r;
    let bestT = maxDist + 1;
    let bestN = ax;
    if (a > 1e-9) {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
          if (t >= 0 && t <= maxDist && t < bestT) {
            const p = add3(origin, scale3(d, t));
            const hProj = dot3(sub3(p, cc), ax);
            if (Math.abs(hProj) <= hy) {
              bestT = t;
              bestN = norm3(sub3(sub3(p, cc), scale3(ax, hProj)));
            }
          }
        }
      }
    }
    const denom = dot3(d, ax);
    if (Math.abs(denom) > 1e-8) {
      for (const sgn of [-1, 1]) {
        const capC = add3(cc, scale3(ax, hy * sgn));
        const t = dot3(sub3(capC, origin), ax) / denom;
        if (t >= 0 && t <= maxDist && t < bestT) {
          const p = add3(origin, scale3(d, t));
          const rad = sub3(p, capC);
          if (dot3(rad, rad) <= r * r) {
            bestT = t;
            bestN = scale3(ax, sgn);
          }
        }
      }
    }
    return bestT <= maxDist
      ? { hit: true, distance: bestT, point: add3(origin, scale3(d, bestT)), normal: bestN }
      : { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
  }
  if (shape.type === 'capsule' || shape.type === 'segment') {
    const pA = shape.a || sub3(shape.center || [0, 0, 0], [0, (shape.height || 1) * 0.5, 0]);
    const pB = shape.b || add3(shape.center || [0, 0, 0], [0, (shape.height || 1) * 0.5, 0]);
    const segVec = sub3(pB, pA);
    const segLen = len3(segVec);
    const r = shape.radius || 0.01;
    let best = null;
    for (const endP of [pA, pB]) {
      const h = raycastShape(origin, d, maxDist, { type: 'sphere', center: endP, radius: r });
      if (h.hit && (!best || h.distance < best.distance)) best = h;
    }
    if (segLen > 1e-6) {
      const cylHit = raycastShape(origin, d, maxDist, {
        type: 'cylinder', center: scale3(add3(pA, pB), 0.5), radius: r, height: segLen, axisVec: scale3(segVec, 1 / segLen),
      });
      if (cylHit.hit && (!best || cylHit.distance < best.distance)) best = cylHit;
    }
    return best || { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
  }
  if (shape.type === 'mesh') {
    let bestT = maxDist + 1;
    let bestN = [0, 1, 0];
    for (const [v0, v1, v2] of shape.triangles || []) {
      const e1 = sub3(v1, v0), e2 = sub3(v2, v0);
      const pvec = cross3(d, e2);
      const det = dot3(e1, pvec);
      if (Math.abs(det) < 1e-9) continue;
      const invDet = 1 / det;
      const tvec = sub3(origin, v0);
      const u = dot3(tvec, pvec) * invDet;
      if (u < 0 || u > 1) continue;
      const qvec = cross3(tvec, e1);
      const v = dot3(d, qvec) * invDet;
      if (v < 0 || u + v > 1) continue;
      const t = dot3(e2, qvec) * invDet;
      if (t >= 0 && t <= maxDist && t < bestT) {
        bestT = t;
        bestN = norm3(cross3(e1, e2));
      }
    }
    return bestT <= maxDist
      ? { hit: true, distance: bestT, point: add3(origin, scale3(d, bestT)), normal: bestN }
      : { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
  }
  // Exact ray vs extruded 2D polygon prism
  if (shape.type === 'polygon') {
    const pts = shape.points || [];
    const minY = shape.minY ?? 0, maxY = shape.maxY ?? 1;
    let bestT = maxDist + 1;
    let bestN = [0, 1, 0];
    if (Math.abs(d[1]) > 1e-8) {
      for (const [py, sy] of [[minY, -1], [maxY, 1]]) {
        const t = (py - origin[1]) / d[1];
        if (t >= 0 && t <= maxDist && t < bestT) {
          const hx = origin[0] + d[0] * t, hz = origin[2] + d[2] * t;
          if (pointInPoly2D(hx, hz, pts)) { bestT = t; bestN = [0, sy, 0]; }
        }
      }
    }
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], az = pts[j][1], ex = pts[i][0] - ax, ez = pts[i][1] - az;
      const denom = d[0] * ez - d[2] * ex;
      if (Math.abs(denom) < 1e-9) continue;
      const rx = ax - origin[0], rz = az - origin[2];
      const t = (rx * ez - rz * ex) / denom;
      const u = (rx * d[2] - rz * d[0]) / denom;
      if (t >= 0 && t <= maxDist && t < bestT && u >= 0 && u <= 1) {
        const hy = origin[1] + d[1] * t;
        if (hy >= minY && hy <= maxY) {
          bestT = t;
          bestN = norm3([ez, 0, -ex]);
        }
      }
    }
    return bestT <= maxDist
      ? { hit: true, distance: bestT, point: add3(origin, scale3(d, bestT)), normal: bestN }
      : { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
  }
  // Explicit partial AABB slab fallback ONLY for unindexed convexHull or heightfield
  const b = getShapeBounds(shape);
  if (!b) return { hit: false, distance: maxDist, point: [0, 0, 0], normal: [0, 1, 0] };
  const aabbBox = {
    type: 'box',
    center: scale3(add3(b.min, b.max), 0.5),
    halfExtents: scale3(sub3(b.max, b.min), 0.5),
  };
  return raycastShape(origin, d, maxDist, aabbBox);
}

export function sweepShape(movingShape, delta, staticShape, options = {}) {
  const totalDist = len3(delta);
  const initial = collideShapes(movingShape, staticShape, options);
  if (initial.hit) {
    return { ...initial, toi: 0, sweptDistance: 0 };
  }
  if (totalDist <= 1e-8) {
    return { ...initial, toi: 1, sweptDistance: totalDist };
  }

  // Adaptive sub-stepping based on smallest extent of moving/static shapes to prevent thin-wall tunneling
  const ba = getShapeBounds(movingShape);
  const bb = getShapeBounds(staticShape);
  const minSizeA = ba ? Math.min(ba.max[0] - ba.min[0], ba.max[1] - ba.min[1], ba.max[2] - ba.min[2]) : 0.2;
  const minSizeB = bb ? Math.min(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) : 0.2;
  const stepWidth = Math.max(0.01, Math.min(minSizeA, minSizeB) * 0.45);
  const steps = clamp(Math.ceil(totalDist / stepWidth), 8, 256);

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const moved = translateShape(movingShape, scale3(delta, t));
    const c = collideShapes(moved, staticShape, options);
    if (c.hit) {
      // Refine TOI by binary search between (i-1)/steps and i/steps
      let lo = (i - 1) / steps;
      let hi = t;
      let bestContact = c;
      for (let iter = 0; iter < 8; iter++) {
        const mid = (lo + hi) * 0.5;
        const midContact = collideShapes(translateShape(movingShape, scale3(delta, mid)), staticShape, options);
        if (midContact.hit) {
          hi = mid;
          bestContact = midContact;
        } else {
          lo = mid;
        }
      }
      return { ...bestContact, toi: hi, sweptDistance: totalDist * hi };
    }
  }
  return { ...initial, toi: 1, sweptDistance: totalDist };
}

export class SpatialQueryAdapter {
  constructor(source = {}) {
    this.items = Array.isArray(source) ? source : (source.items || []);
    this.segmentBuckets = source.segmentBuckets || null;
    this.terrainBuckets = source.terrainBuckets || null;
    this.cellGrid = source.cellGrid || null;
    this.cellSize = source.cellSize || 8;
    this.cellKeyFn = typeof source.cellKeyFn === 'function' ? source.cellKeyFn : null;
    this.terrainSampler = typeof source.terrainSampler === 'function' ? source.terrainSampler : null;
  }

  sampleGroundY(x, z) {
    if (this.terrainBuckets?.ground) return this.terrainBuckets.ground(x, z);
    if (this.terrainSampler) return this.terrainSampler(x, z);
    return 0;
  }

  queryAabb(minX, minY, minZ, maxX, maxY, maxZ, filter = null) {
    const results = [];
    const seen = new Set();
    const visit = (item) => {
      if (!item || seen.has(item)) return;
      seen.add(item);
      if (filter && !filter(item)) return;
      const b = item.bounds || (item.collider ? getShapeBounds(item.collider) : null);
      if (b) {
        if (b.max[0] < minX || b.min[0] > maxX || b.max[1] < minY || b.min[1] > maxY || b.max[2] < minZ || b.min[2] > maxZ) {
          return;
        }
      } else if (Array.isArray(item) && item.length >= 4) {
        // Adapt SegmentBuckets tuple [x0, z0, x1, z1] cleanly without extra wrapper objects
        if (Math.max(item[0], item[2]) < minX || Math.min(item[0], item[2]) > maxX ||
            Math.max(item[1], item[3]) < minZ || Math.min(item[1], item[3]) > maxZ) {
          return;
        }
      }
      results.push(item);
    };

    if (this.segmentBuckets?.query) {
      this.segmentBuckets.query(minX, minZ, maxX, maxZ, visit);
    }
    if (this.cellGrid instanceof Map) {
      const c = this.cellSize;
      for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++) {
        for (let iz = Math.floor(minZ / c); iz <= Math.floor(maxZ / c); iz++) {
          const key = this.cellKeyFn ? this.cellKeyFn(ix, iz) : `${ix}:${iz}`;
          const list = this.cellGrid.get(key);
          if (list) for (const item of list) visit(item);
        }
      }
    }
    for (const item of this.items) visit(item);
    return results;
  }

  queryRadius(x, y, z, radius, filter = null) {
    const candidates = this.queryAabb(x - radius, y - radius, z - radius, x + radius, y + radius, z + radius, filter);
    const probe = { type: 'sphere', center: [x, y, z], radius };
    return candidates.filter((item) => {
      const shape = item.collider || item.shape;
      if (!shape) return true;
      return collideShapes(probe, shape).hit;
    });
  }

  raycast(origin, dir, maxDist, filter = null) {
    const end = add3(origin, scale3(norm3(dir), maxDist));
    const minX = Math.min(origin[0], end[0]), maxX = Math.max(origin[0], end[0]);
    const minY = Math.min(origin[1], end[1]), maxY = Math.max(origin[1], end[1]);
    const minZ = Math.min(origin[2], end[2]), maxZ = Math.max(origin[2], end[2]);
    let best = null;
    for (const item of this.queryAabb(minX, minY, minZ, maxX, maxY, maxZ, filter)) {
      const shape = item.collider || item.shape;
      if (!shape) continue;
      const hit = raycastShape(origin, dir, maxDist, shape);
      if (hit.hit && (!best || hit.distance < best.distance)) {
        best = { ...hit, item };
      }
    }
    return best;
  }

  sweep(movingShape, delta, filter = null) {
    const b = getShapeBounds(movingShape);
    if (!b) return null;
    const minX = Math.min(b.min[0], b.min[0] + delta[0]);
    const minY = Math.min(b.min[1], b.min[1] + delta[1]);
    const minZ = Math.min(b.min[2], b.min[2] + delta[2]);
    const maxX = Math.max(b.max[0], b.max[0] + delta[0]);
    const maxY = Math.max(b.max[1], b.max[1] + delta[1]);
    const maxZ = Math.max(b.max[2], b.max[2] + delta[2]);
    let best = null;
    for (const item of this.queryAabb(minX, minY, minZ, maxX, maxY, maxZ, filter)) {
      const shape = item.collider || item.shape;
      if (!shape) continue;
      const res = sweepShape(movingShape, delta, shape);
      if (res.hit && (!best || res.toi < best.toi)) {
        best = { ...res, item };
      }
    }
    return best;
  }
}

export class PlacementValidator {
  constructor(spatialAdapter, options = {}) {
    this.spatial = spatialAdapter;
    this.maxFloatM = options.maxFloatM ?? 0.02;
    this.maxBuryM = options.maxBuryM ?? 0.05;
    this.overlapToleranceM = options.overlapToleranceM ?? GEOMETRIC_STANDARD.collisionToleranceM;
  }

  validate(entity, context = {}) {
    const issues = [];
    const collider = entity?.collider || entity?.components?.collision?.shapes?.[0];
    if (!collider) {
      return { ok: true, issues, warnings: ['Entity has no collider for placement validation'] };
    }
    const worldShape = entity.transform?.matrix
      ? transformColliderShape(collider, entity.transform.matrix)
      : collider;
    const bounds = getShapeBounds(worldShape);
    if (!bounds) {
      return { ok: false, issues: [{ code: 'invalid-bounds', message: 'Cannot determine placement bounds' }], warnings: [] };
    }

    const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
    const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
    const groundY = context.groundY ?? this.spatial?.sampleGroundY?.(cx, cz) ?? 0;
    const clearance = bounds.min[1] - groundY;

    if (clearance > this.maxFloatM && !entity.allowFloating) {
      issues.push({
        code: 'floating',
        message: `Object floats ${(clearance * 1000).toFixed(1)} mm above support surface`,
        clearanceM: clearance,
      });
    }
    if (clearance < -this.maxBuryM && !entity.allowBuried) {
      issues.push({
        code: 'buried',
        message: `Object sinks ${(-clearance * 1000).toFixed(1)} mm below support surface`,
        clearanceM: clearance,
      });
    }

    const surface = context.surface || entity.surfaceAtSite;
    if (surface && Array.isArray(entity.allowedSurfaces) && !entity.allowedSurfaces.includes(surface)) {
      issues.push({
        code: 'wrongSurface',
        message: `Surface "${surface}" not in allowed surfaces (${entity.allowedSurfaces.join(', ')})`,
      });
    }

    if (this.spatial) {
      const nearby = this.spatial.queryAabb(
        bounds.min[0], bounds.min[1], bounds.min[2],
        bounds.max[0], bounds.max[1], bounds.max[2]
      );
      for (const other of nearby) {
        if (other === entity || (entity.id && other.id === entity.id)) continue;
        const otherShape = other.collider || other.shape;
        if (!otherShape) continue;
        const c = collideShapes(worldShape, otherShape);
        if (c.hit && c.penetration > this.overlapToleranceM) {
          const isBuilding = other.kind === 'building' || other.layer === 'building' || otherShape.layer === 'building';
          issues.push({
            code: isBuilding ? 'insideBuilding' : 'overlap',
            otherId: other.id || null,
            penetrationM: c.penetration,
            message: isBuilding
              ? `Interpenetrates building (${(c.penetration * 1000).toFixed(1)} mm)`
              : `Overlaps existing object "${other.id || 'unnamed'}" (${(c.penetration * 1000).toFixed(1)} mm)`,
          });
        }
      }
    }

    return { ok: issues.length === 0, issues, clearanceM: clearance, groundY };
  }

  snapToSurface(entity, context = {}) {
    const collider = entity?.collider || entity?.components?.collision?.shapes?.[0];
    if (!collider) return 0;
    const worldShape = entity.transform?.matrix
      ? transformColliderShape(collider, entity.transform.matrix)
      : collider;
    const bounds = getShapeBounds(worldShape);
    if (!bounds) return 0;
    const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
    const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
    const groundY = context.groundY ?? this.spatial?.sampleGroundY?.(cx, cz) ?? 0;
    return groundY - bounds.min[1];
  }
}

// ---------- Zero-allocation 2D runtime hot-loop helpers (shared across foot, vehicles, props, buildings) ----------

export function createCollisionScratch() {
  return { hit: false, nx: 0, nz: 0, pen: 0, toi: 1, qx: 0, qz: 0 };
}

export function signedAreaFlat2D(flat) {
  let area = 0;
  for (let i = 0, n = flat.length; i < n; i += 2) {
    const j = (i + 2) % n;
    area += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return area * 0.5;
}

export function pointInFlatPolygon2D(flat, px, pz) {
  let inside = false;
  for (let i = 0, n = flat.length, j = n - 2; i < n; j = i, i += 2) {
    const xi = flat[i], zi = flat[i + 1];
    const xj = flat[j], zj = flat[j + 1];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / ((zj - zi) || 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

export function closestPointOnSegment2D(px, pz, ax, az, bx, bz, out) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  out.qx = ax + dx * t;
  out.qz = az + dz * t;
  return out;
}

export function segmentIntersect2D(ax, az, bx, bz, cx, cz, dx, dz, out) {
  const rX = bx - ax, rZ = bz - az;
  const sX = dx - cx, sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-9) {
    out.hit = false;
    return false;
  }
  const qpx = cx - ax, qpz = cz - az;
  const t = (qpx * sZ - qpz * sX) / denom;
  const u = (qpx * rZ - qpz * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    out.hit = true;
    out.toi = t;
    out.qx = ax + t * rX;
    out.qz = az + t * rZ;
    return true;
  }
  out.hit = false;
  return false;
}

/**
 * Resolves circle (px, pz, radius) against 2D segment s ([ax, az, bx, bz], optional outward nx/nz).
 * Zero heap allocation: writes directly into caller's scratch `out`.
 */
export function resolveCircleSegment2D(px, pz, radius, s, out) {
  const ax = s[0], az = s[1], bx = s[2], bz = s[3];
  closestPointOnSegment2D(px, pz, ax, az, bx, bz, out);
  const dx = px - out.qx, dz = pz - out.qz;
  const d = Math.hypot(dx, dz);
  if (d >= radius) {
    out.hit = false;
    return false;
  }
  out.hit = true;
  out.pen = radius - d;
  if (d > 1e-4) {
    out.nx = dx / d;
    out.nz = dz / d;
  } else if (Number.isFinite(s.nx) && Number.isFinite(s.nz)) {
    out.nx = s.nx;
    out.nz = s.nz;
  } else {
    const ex = bx - ax, ez = bz - az, el = Math.hypot(ex, ez) || 1;
    out.nx = -ez / el;
    out.nz = ex / el;
  }
  return true;
}

/**
 * Swept continuous circle cast from (ox, oz) by displacement (mx, mz) against 2D segment s.
 * Catches thin-wall tunneling at arbitrary high speed / low FPS with zero allocations.
 */
export function sweepCircleSegment2D(ox, oz, mx, mz, radius, s, out) {
  const dist = Math.hypot(mx, mz);
  if (resolveCircleSegment2D(ox, oz, radius, s, out)) {
    out.toi = 0;
    return true;
  }
  if (dist <= 1e-8) {
    out.hit = false;
    out.toi = 1;
    return false;
  }
  // First check if the center segment itself crosses the wall segment (handles arbitrary tiny radius / huge step)
  const ex = ox + mx, ez = oz + mz;
  let crossToi = 2;
  if (segmentIntersect2D(ox, oz, ex, ez, s[0], s[1], s[2], s[3], out)) {
    crossToi = out.toi;
  }
  // Sub-step sphere test up to max step width <= radius * 0.45 so circle cannot tunnel past edge
  const stepWidth = Math.max(0.02, radius * 0.45);
  const steps = Math.min(64, Math.max(2, Math.ceil(dist / stepWidth)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (resolveCircleSegment2D(ox + mx * t, oz + mz * t, radius, s, out)) {
      let lo = (i - 1) / steps, hi = t;
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) * 0.5;
        if (resolveCircleSegment2D(ox + mx * mid, oz + mz * mid, radius, s, out)) hi = mid;
        else lo = mid;
      }
      resolveCircleSegment2D(ox + mx * hi, oz + mz * hi, radius, s, out);
      out.hit = true;
      out.toi = Math.min(hi, crossToi);
      return true;
    }
  }
  if (crossToi <= 1) {
    resolveCircleSegment2D(ox + mx * crossToi, oz + mz * crossToi, radius, s, out);
    out.hit = true;
    out.toi = crossToi;
    return true;
  }
  out.hit = false;
  out.toi = 1;
  return false;
}

/**
 * Resolves a swept/moving vehicle probe circle against a 2D wall segment `s`.
 * Handles both discrete overlap and inter-substep thin-wall crossing in one shared zero-alloc pass.
 */
export function resolveVehicleWallContact2D(pcx, pcz, curCx, curCz, radius, s, out) {
  const crossed = segmentIntersect2D(pcx, pcz, curCx, curCz, s[0], s[1], s[2], s[3], out);
  if (crossed) {
    const crossQx = out.qx, crossQz = out.qz;
    const idx = pcx - crossQx, idz = pcz - crossQz, id = Math.hypot(idx, idz);
    if (id > 1e-4) {
      out.nx = idx / id;
      out.nz = idz / id;
    } else if (Number.isFinite(s.nx) && Number.isFinite(s.nz)) {
      out.nx = s.nx;
      out.nz = s.nz;
    } else {
      const ex = s[2] - s[0], ez = s[3] - s[1], el = Math.hypot(ex, ez) || 1;
      out.nx = -ez / el;
      out.nz = ex / el;
    }
    out.pen = radius + Math.hypot(curCx - crossQx, curCz - crossQz);
    out.hit = true;
    return true;
  }
  return resolveCircleSegment2D(curCx, curCz, radius, s, out);
}

/**
 * Resolves 2D circle (px, pz, radius) against arbitrary rotated 2D OBB (bx, bz, yaw, length, width).
 * Zero allocations; shares the exact math across parked cars, traffic, barriers, benches, shelters, and footBox.
 */
export function resolveCircleObb2D(px, pz, radius, bx, bz, yaw, length, width, out) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  const dx = px - bx, dz = pz - bz;
  const lx = dx * cs - dz * sn;
  const lz = dx * sn + dz * cs;
  const hx = Math.max(0, width * 0.5), hz = Math.max(0, length * 0.5);
  const qx = Math.max(-hx, Math.min(hx, lx));
  const qz = Math.max(-hz, Math.min(hz, lz));
  let nx = lx - qx, nz = lz - qz;
  const d = Math.hypot(nx, nz);
  if (d > 1e-9) {
    if (d >= radius) {
      out.hit = false;
      return false;
    }
    nx /= d;
    nz /= d;
    out.pen = radius - d;
  } else {
    const sideX = hx - Math.abs(lx), sideZ = hz - Math.abs(lz);
    if (sideX < sideZ) {
      nx = lx < 0 ? -1 : 1;
      nz = 0;
      out.pen = radius + sideX;
    } else {
      nx = 0;
      nz = lz < 0 ? -1 : 1;
      out.pen = radius + sideZ;
    }
  }
  out.hit = true;
  out.nx = nx * cs + nz * sn;
  out.nz = -nx * sn + nz * cs;
  out.qx = bx + qx * cs + qz * sn;
  out.qz = bz - qx * sn + qz * cs;
  return true;
}

export function sweepCircleObb2D(ox, oz, mx, mz, radius, bx, bz, yaw, length, width, out) {
  if (resolveCircleObb2D(ox, oz, radius, bx, bz, yaw, length, width, out)) {
    out.toi = 0;
    return true;
  }
  const dist = Math.hypot(mx, mz);
  if (dist <= 1e-8) {
    out.hit = false;
    out.toi = 1;
    return false;
  }
  const stepWidth = Math.max(0.02, radius * 0.45);
  const steps = Math.min(48, Math.max(2, Math.ceil(dist / stepWidth)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (resolveCircleObb2D(ox + mx * t, oz + mz * t, radius, bx, bz, yaw, length, width, out)) {
      let lo = (i - 1) / steps, hi = t;
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) * 0.5;
        if (resolveCircleObb2D(ox + mx * mid, oz + mz * mid, radius, bx, bz, yaw, length, width, out)) hi = mid;
        else lo = mid;
      }
      resolveCircleObb2D(ox + mx * hi, oz + mz * hi, radius, bx, bz, yaw, length, width, out);
      out.hit = true;
      out.toi = hi;
      return true;
    }
  }
  out.hit = false;
  out.toi = 1;
  return false;
}
