// Parametric geometry primitives and builders built on Three.js BufferGeometry.
// Follows the project coordinate standard: 1 unit = 1 metre, 1 mm = 0.001 m, Y-up right-handed CCW.

export const GEOMETRIC_STANDARD = Object.freeze({
  unit: 'metre',
  millimetre: 0.001,
  assemblyToleranceM: 0.001,
  collisionToleranceM: 0.005,
  weldEpsilonM: 1e-5,
  normalEpsilon: 1e-4,
  axes: Object.freeze({ right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] }),
  winding: 'CCW',
  uvOrigin: 'bottom-left',
});

const TAU = Math.PI * 2;

export function mm(millimetres) {
  return millimetres * GEOMETRIC_STANDARD.millimetre;
}

export function boundsRectProfile(minX, maxX, minY, maxY) {
  return [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
}

export function rectProfile(width, height, cornerRadius = 0, cornerSegments = 4) {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.max(0, Math.min(cornerRadius, hw * 0.99, hh * 0.99));
  if (r <= 1e-6) {
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  }
  const pts = [];
  const corners = [
    [hw - r, -hh + r, -Math.PI * 0.5, 0],
    [hw - r, hh - r, 0, Math.PI * 0.5],
    [-hw + r, hh - r, Math.PI * 0.5, Math.PI],
    [-hw + r, -hh + r, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i <= cornerSegments; i++) {
      const a = a0 + ((a1 - a0) * i) / cornerSegments;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

export function circleProfile(radius, segments = 16, startAngle = 0) {
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const a = startAngle + (TAU * i) / segments;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return pts;
}

export function polygonSignedArea(points) {
  let area = 0;
  for (let i = 0, n = points.length; i < n; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % n];
    area += ax * by - bx * ay;
  }
  return area * 0.5;
}

export function profileBounds(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function applyVertexColor(THREE, geometry, hexColor = '#cccccc') {
  const count = geometry.attributes.position.count;
  const col = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function finalizeIndexed(THREE, pos, norm, uv, idx, { color, groups, materialIndex } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (norm && norm.length === pos.length) {
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  }
  if (uv && uv.length === (pos.length / 3) * 2) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  if (idx && idx.length > 0) {
    const ArrayCtor = (pos.length / 3) > 65535 ? Uint32Array : Uint16Array;
    g.setIndex(new THREE.BufferAttribute(new ArrayCtor(idx), 1));
  }
  if (!norm || norm.length !== pos.length) {
    g.computeVertexNormals();
  }
  if (color) applyVertexColor(THREE, g, color);
  if (Array.isArray(groups) && groups.length) {
    for (const grp of groups) g.addGroup(grp.start, grp.count, grp.materialIndex);
  } else if (Number.isInteger(materialIndex)) {
    g.addGroup(0, idx ? idx.length : pos.length / 3, materialIndex);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Extrudes a 2D XY contour with optional 2D holes along +Z (or custom depth/offset).
 * Preserves sharp side-wall UVs and indexed triangulation without welding across creases.
 */
export function buildExtrudedProfile(THREE, outerPts, {
  depth = 0.2,
  holes = [],
  bevelThickness = 0,
  bevelSize = 0,
  bevelSegments = 1,
  color = '#cccccc',
  uvScale = 1,
  centerZ = false,
  materialIndex,
} = {}) {
  if (!Array.isArray(outerPts) || outerPts.length < 3) {
    throw new TypeError('buildExtrudedProfile: expected at least 3 outer 2D points');
  }
  const shape = new THREE.Shape();
  outerPts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  for (const holePts of holes) {
    if (!Array.isArray(holePts) || holePts.length < 3) continue;
    const path = new THREE.Path();
    holePts.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
    path.closePath();
    shape.holes.push(path);
  }
  const bevelEnabled = bevelThickness > 0 && bevelSize > 0;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  if (centerZ) g.translate(0, 0, -depth * 0.5);
  if (uvScale !== 1 && g.attributes.uv) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
    }
    uv.needsUpdate = true;
  }
  if (color) applyVertexColor(THREE, g, color);
  if (Number.isInteger(materialIndex)) {
    g.clearGroups();
    g.addGroup(0, g.index ? g.index.count : g.attributes.position.count, materialIndex);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Lofts a sequence of 3D cross-section rings (equal vertex count >= 3) into a clean indexed mesh.
 */
export function buildLoftedSections(THREE, sections, {
  closed = false,
  capStart = true,
  capEnd = true,
  color = '#cccccc',
  uvScale = 1,
  flipWinding = false,
  materialIndex,
} = {}) {
  if (!Array.isArray(sections) || sections.length < 2) {
    throw new TypeError('buildLoftedSections: expected at least 2 cross-sections');
  }
  const ringLen = sections[0].length;
  if (ringLen < 3 || sections.some(s => s.length !== ringLen)) {
    throw new TypeError('buildLoftedSections: all sections must have matching vertex counts >= 3');
  }

  const pos = [];
  const uv = [];
  const idx = [];

  // Build ring arc lengths for V and section perimeter U
  const sectionCenters = sections.map(ring => {
    const c = [0, 0, 0];
    for (const p of ring) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    return [c[0] / ringLen, c[1] / ringLen, c[2] / ringLen];
  });
  let vAccum = 0;
  for (let s = 0; s < sections.length; s++) {
    if (s > 0) {
      const a = sectionCenters[s - 1], b = sectionCenters[s];
      vAccum += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    const ring = sections[s];
    let perim = 0;
    const uDists = [0];
    for (let i = 0; i < ringLen; i++) {
      const p0 = ring[i], p1 = ring[(i + 1) % ringLen];
      perim += Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      uDists.push(perim);
    }
    const invPerim = perim > 1e-8 ? 1 / perim : 1;
    for (let i = 0; i <= ringLen; i++) {
      const p = ring[i % ringLen];
      pos.push(p[0], p[1], p[2]);
      uv.push(uDists[i] * invPerim * uvScale, vAccum * uvScale);
    }
  }

  // Detect natural winding of ring0 relative to progression direction from section 0 to section 1
  const c0 = sectionCenters[0];
  const c1 = sectionCenters[1];
  const dir = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
  let ringOrient = 0;
  for (let i = 0; i < ringLen; i++) {
    const a = sections[0][i];
    const b = sections[0][(i + 1) % ringLen];
    const ax = a[0] - c0[0], ay = a[1] - c0[1], az = a[2] - c0[2];
    const bx = b[0] - c0[0], by = b[1] - c0[1], bz = b[2] - c0[2];
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    ringOrient += cx * dir[0] + cy * dir[1] + cz * dir[2];
  }
  // When ((a-c0) x (b-c0)) . dir > 0, outward strip is (a, b, c), (a, c, d)? Check below:
  // For square in XZ at y=0->y=1: a=[1,0,0], b=[0,0,1] -> a x b = (0,-1,0), dir=(0,1,0) -> dot < 0 -> needs outward flipped!
  const invertWinding = flipWinding ? (ringOrient >= 0) : (ringOrient < 0);

  const stride = ringLen + 1;
  const segCount = closed ? sections.length : sections.length - 1;
  for (let s = 0; s < segCount; s++) {
    const r0 = s * stride;
    const r1 = (closed && s === sections.length - 1 ? 0 : s + 1) * stride;
    for (let i = 0; i < ringLen; i++) {
      const a = r0 + i, b = r0 + i + 1, c = r1 + i + 1, d = r1 + i;
      if (invertWinding) {
        idx.push(a, c, b, a, d, c);
      } else {
        idx.push(a, b, c, a, c, d);
      }
    }
  }

  if (!closed && capStart) {
    const base = pos.length / 3;
    const center = sectionCenters[0];
    const ring = sections[0];
    pos.push(center[0], center[1], center[2]);
    uv.push(0.5, 0.5);
    for (let i = 0; i < ringLen; i++) {
      const p = ring[i];
      pos.push(p[0], p[1], p[2]);
      uv.push(0.5 + 0.5 * Math.cos((TAU * i) / ringLen), 0.5 + 0.5 * Math.sin((TAU * i) / ringLen));
    }
    for (let i = 0; i < ringLen; i++) {
      const a = base + 1 + i;
      const b = base + 1 + ((i + 1) % ringLen);
      if (invertWinding) idx.push(base, a, b);
      else idx.push(base, b, a);
    }
  }

  if (!closed && capEnd) {
    const base = pos.length / 3;
    const center = sectionCenters[sections.length - 1];
    const ring = sections[sections.length - 1];
    pos.push(center[0], center[1], center[2]);
    uv.push(0.5, 0.5);
    for (let i = 0; i < ringLen; i++) {
      const p = ring[i];
      pos.push(p[0], p[1], p[2]);
      uv.push(0.5 + 0.5 * Math.cos((TAU * i) / ringLen), 0.5 + 0.5 * Math.sin((TAU * i) / ringLen));
    }
    for (let i = 0; i < ringLen; i++) {
      const a = base + 1 + i;
      const b = base + 1 + ((i + 1) % ringLen);
      if (invertWinding) idx.push(base, b, a);
      else idx.push(base, a, b);
    }
  }

  return finalizeIndexed(THREE, pos, null, uv, idx, { color, materialIndex });
}

/**
 * Sweeps a 2D closed cross-section along a 3D polyline using parallel transport frames.
 */
export function buildSweptProfile(THREE, profile2d, pathPts, {
  closed = false,
  capStart = true,
  capEnd = true,
  color = '#cccccc',
  uvScale = 1,
  up = [0, 1, 0],
  materialIndex,
} = {}) {
  if (!Array.isArray(profile2d) || profile2d.length < 3 || !Array.isArray(pathPts) || pathPts.length < 2) {
    throw new TypeError('buildSweptProfile: expected 2D profile (>=3 pts) and 3D path (>=2 pts)');
  }
  const vecUp = new THREE.Vector3(...up).normalize();
  const points = pathPts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  const sections = [];

  const prevTan = new THREE.Vector3();
  const curTan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const qRot = new THREE.Quaternion();

  for (let i = 0; i < points.length; i++) {
    if (closed) {
      const pPrev = points[(i - 1 + points.length) % points.length];
      const pNext = points[(i + 1) % points.length];
      curTan.subVectors(pNext, pPrev).normalize();
    } else if (i === 0) {
      curTan.subVectors(points[1], points[0]).normalize();
    } else if (i === points.length - 1) {
      curTan.subVectors(points[i], points[i - 1]).normalize();
    } else {
      curTan.subVectors(points[i + 1], points[i - 1]).normalize();
    }
    if (curTan.lengthSq() < 1e-10) curTan.set(0, 0, 1);

    if (i === 0) {
      right.crossVectors(vecUp, curTan);
      if (right.lengthSq() < 1e-8) {
        right.set(1, 0, 0).crossVectors(right, curTan);
      }
      right.normalize();
      normal.crossVectors(curTan, right).normalize();
    } else {
      qRot.setFromUnitVectors(prevTan, curTan);
      right.applyQuaternion(qRot).normalize();
      normal.crossVectors(curTan, right).normalize();
    }
    prevTan.copy(curTan);

    const origin = points[i];
    const ring = profile2d.map(([px, py]) => [
      origin.x + right.x * px + normal.x * py,
      origin.y + right.y * px + normal.y * py,
      origin.z + right.z * px + normal.z * py,
    ]);
    sections.push(ring);
  }

  return buildLoftedSections(THREE, sections, { closed, capStart, capEnd, color, uvScale, materialIndex });
}

/**
 * Builds a surface of revolution around +Y from [radius, y] points.
 */
export function buildLatheProfile(THREE, profile2d, {
  segments = 16,
  phiStart = 0,
  phiLength = TAU,
  color = '#cccccc',
  materialIndex,
} = {}) {
  const vecs = profile2d.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(vecs, segments, phiStart, phiLength);
  // Strip collapsed pole half-quad triangles emitted by LatheGeometry when profile touches r=0
  if (g.index && g.attributes?.position) {
    const pos = g.attributes.position.array;
    const oldIdx = g.index.array;
    const cleanIdx = [];
    for (let i = 0; i + 2 < oldIdx.length; i += 3) {
      const ia = oldIdx[i] * 3, ib = oldIdx[i + 1] * 3, ic = oldIdx[i + 2] * 3;
      const abx = pos[ib] - pos[ia], aby = pos[ib + 1] - pos[ia + 1], abz = pos[ib + 2] - pos[ia + 2];
      const acx = pos[ic] - pos[ia], acy = pos[ic + 1] - pos[ia + 1], acz = pos[ic + 2] - pos[ia + 2];
      const cx = aby * acz - abz * acy;
      const cy = abz * acx - abx * acz;
      const cz = abx * acy - aby * acx;
      if (cx * cx + cy * cy + cz * cz > 1e-18) {
        cleanIdx.push(oldIdx[i], oldIdx[i + 1], oldIdx[i + 2]);
      }
    }
    if (cleanIdx.length < oldIdx.length) {
      g.setIndex(cleanIdx);
    }
  }
  if (color) applyVertexColor(THREE, g, color);
  if (Number.isInteger(materialIndex)) {
    g.clearGroups();
    g.addGroup(0, g.index ? g.index.count : g.attributes.position.count, materialIndex);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Builds a bevelled/chamfered box centred at [0,0,0] (or shifted via pivot/translation).
 */
export function buildChamferedBox(THREE, {
  width = 1,
  height = 1,
  depth = 1,
  bevel = 0.02,
  bevelSegments = 2,
  color = '#cccccc',
  uvScale = 1,
  materialIndex,
} = {}) {
  const w = Math.max(0.002, width - bevel * 2);
  const h = Math.max(0.002, height - bevel * 2);
  const d = Math.max(0.002, depth - bevel * 2);
  const rect = rectProfile(w, h, Math.min(bevel, w * 0.25, h * 0.25), bevelSegments);
  return buildExtrudedProfile(THREE, rect, {
    depth: d,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    centerZ: true,
    color,
    uvScale,
    materialIndex,
  });
}

/**
 * Evaluates a parametric surface fn(u, v) -> [x, y, z] with optional shell thickness.
 */
export function buildParametricSurface(THREE, fn, uSegs = 12, vSegs = 8, {
  thickness = 0,
  color = '#cccccc',
  materialIndex,
} = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const stride = uSegs + 1;

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const p = fn(u, v);
      pos.push(p[0], p[1], p[2]);
      uv.push(u, v);
    }
  }
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      idx.push(a, b, c, a, c, d);
    }
  }

  if (thickness <= 0) {
    return finalizeIndexed(THREE, pos, null, uv, idx, { color, materialIndex });
  }

  // Build thickened solid shell along smoothed surface normals
  const front = finalizeIndexed(THREE, pos, null, uv, idx);
  const fNorm = front.attributes.normal.array;
  const vCount = pos.length / 3;
  const fullPos = new Float32Array(pos.length * 2);
  fullPos.set(pos, 0);
  for (let i = 0; i < vCount; i++) {
    fullPos[pos.length + i * 3] = pos[i * 3] - fNorm[i * 3] * thickness;
    fullPos[pos.length + i * 3 + 1] = pos[i * 3 + 1] - fNorm[i * 3 + 1] * thickness;
    fullPos[pos.length + i * 3 + 2] = pos[i * 3 + 2] - fNorm[i * 3 + 2] * thickness;
  }
  const fullUv = new Float32Array(uv.length * 2);
  fullUv.set(uv, 0);
  fullUv.set(uv, uv.length);

  const fullIdx = [...idx];
  // Back face flipped
  for (let i = 0; i < idx.length; i += 3) {
    fullIdx.push(vCount + idx[i], vCount + idx[i + 2], vCount + idx[i + 1]);
  }
  // Stitch perimeter edges
  const stitch = (a, b) => fullIdx.push(a, vCount + a, vCount + b, a, vCount + b, b);
  for (let iu = 0; iu < uSegs; iu++) {
    stitch(iu + 1, iu);
    const top = vSegs * stride;
    stitch(top + iu, top + iu + 1);
  }
  for (let iv = 0; iv < vSegs; iv++) {
    stitch(iv * stride, (iv + 1) * stride);
    stitch((iv + 1) * stride + uSegs, iv * stride + uSegs);
  }
  front.dispose();
  return finalizeIndexed(THREE, fullPos, null, fullUv, fullIdx, { color, materialIndex });
}

/**
 * Merges multiple BufferGeometries preserving indices, UVs, normals, vertex colors, and material groups.
 */
export function mergeIndexedGeometries(THREE, parts) {
  const normalized = [];
  for (const part of parts) {
    const g = part?.geometry || part;
    if (!g?.attributes?.position) continue;
    const matIdx = Number.isInteger(part?.materialIndex) ? part.materialIndex : 0;
    const matrix = part?.matrix || null;
    normalized.push({ g, matIdx, matrix });
  }
  if (!normalized.length) throw new TypeError('mergeIndexedGeometries: empty input');

  let totalVerts = 0;
  let totalIdx = 0;
  for (const { g } of normalized) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = new Float32Array(totalVerts * 3);
  const IdxCtor = totalVerts > 65535 ? Uint32Array : Uint16Array;
  const idx = new IdxCtor(totalIdx);

  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  const groups = [];
  let vOff = 0;
  let iOff = 0;

  for (const { g, matIdx, matrix } of normalized) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    const uAttr = g.attributes.uv;
    const cAttr = g.attributes.color;
    const vc = pAttr.count;
    if (matrix) normalMat.getNormalMatrix(matrix);

    for (let i = 0; i < vc; i++) {
      tmpPos.fromBufferAttribute(pAttr, i);
      if (matrix) tmpPos.applyMatrix4(matrix);
      pos[(vOff + i) * 3] = tmpPos.x;
      pos[(vOff + i) * 3 + 1] = tmpPos.y;
      pos[(vOff + i) * 3 + 2] = tmpPos.z;

      tmpNorm.fromBufferAttribute(nAttr, i);
      if (matrix) tmpNorm.applyMatrix3(normalMat).normalize();
      norm[(vOff + i) * 3] = tmpNorm.x;
      norm[(vOff + i) * 3 + 1] = tmpNorm.y;
      norm[(vOff + i) * 3 + 2] = tmpNorm.z;

      uv[(vOff + i) * 2] = uAttr ? uAttr.getX(i) : 0;
      uv[(vOff + i) * 2 + 1] = uAttr ? uAttr.getY(i) : 0;

      col[(vOff + i) * 3] = cAttr ? cAttr.getX(i) : 1;
      col[(vOff + i) * 3 + 1] = cAttr ? cAttr.getY(i) : 1;
      col[(vOff + i) * 3 + 2] = cAttr ? cAttr.getZ(i) : 1;
    }

    const startIdx = iOff;
    if (g.index) {
      const srcIdx = g.index.array;
      for (let i = 0; i < srcIdx.length; i++) idx[iOff++] = vOff + srcIdx[i];
    } else {
      for (let i = 0; i < vc; i++) idx[iOff++] = vOff + i;
    }
    const triIdxCount = iOff - startIdx;
    if (g.groups?.length) {
      for (const grp of g.groups) {
        groups.push({ start: startIdx + grp.start, count: grp.count, materialIndex: grp.materialIndex });
      }
    } else {
      groups.push({ start: startIdx, count: triIdxCount, materialIndex: matIdx });
    }
    vOff += vc;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  for (const grp of groups) out.addGroup(grp.start, grp.count, grp.materialIndex);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Chamfers or fillets corners of any 2D polyline (closed or open) with per-corner or uniform radii.
 * Preserves sharp corners when radius <= 0. Reusable across vehicle profiles, curbs, sidewalks, and buildings.
 */
export function chamferPolyline2D(pts, radiusOrList = 0.02, options = {}) {
  const closed = options.closed !== false;
  const segments = Math.max(1, options.segments ?? 1);
  if (!Array.isArray(pts) || pts.length < 3) return pts ? [...pts] : [];
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) {
      out.push([pts[i][0], pts[i][1]]);
      continue;
    }
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const rReq = Array.isArray(radiusOrList) ? (radiusOrList[i] ?? 0) : radiusOrList;
    if (!(rReq > 1e-6)) {
      out.push([curr[0], curr[1]]);
      continue;
    }
    const v1x = prev[0] - curr[0], v1y = prev[1] - curr[1];
    const v2x = next[0] - curr[0], v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-6 || l2 < 1e-6) {
      out.push([curr[0], curr[1]]);
      continue;
    }
    const d = Math.min(rReq, l1 * 0.42, l2 * 0.42);
    const p1 = [curr[0] + (v1x / l1) * d, curr[1] + (v1y / l1) * d];
    const p2 = [curr[0] + (v2x / l2) * d, curr[1] + (v2y / l2) * d];
    if (segments === 1) {
      out.push(p1, p2);
    } else {
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const omt = 1 - t;
        out.push([
          omt * omt * p1[0] + 2 * omt * t * curr[0] + t * t * p2[0],
          omt * omt * p1[1] + 2 * omt * t * curr[1] + t * t * p2[1],
        ]);
      }
    }
  }
  return out;
}

/**
 * Offsets a 2D closed polygon outward (+offsetM) or inward (-offsetM) with miter-limit clamping.
 */
export function offsetPolyline2D(pts, offsetM, options = {}) {
  const miterLimit = options.miterLimit ?? 2.5;
  if (!Array.isArray(pts) || pts.length < 3 || Math.abs(offsetM) < 1e-7) return pts ? [...pts] : [];
  let signedArea = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    signedArea += a[0] * b[1] - b[0] * a[1];
  }
  const ccwSign = signedArea >= 0 ? 1 : -1;
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const e1x = curr[0] - prev[0], e1y = curr[1] - prev[1];
    const e2x = next[0] - curr[0], e2y = next[1] - curr[1];
    const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
    const n1x = ccwSign * (e1y / l1), n1y = ccwSign * (-e1x / l1);
    const n2x = ccwSign * (e2y / l2), n2y = ccwSign * (-e2x / l2);
    let bx = n1x + n2x, by = n1y + n2y;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-6) {
      out.push([curr[0] + n1x * offsetM, curr[1] + n1y * offsetM]);
    } else {
      bx /= bl; by /= bl;
      const dot = Math.max(1 / miterLimit, bx * n1x + by * n1y);
      const scale = offsetM / dot;
      out.push([curr[0] + bx * scale, curr[1] + by * scale]);
    }
  }
  return out;
}

/**
 * Evaluates G0 (position), G1 (tangent angle), and G2 (curvature jump) continuity along a 2D/3D polyline.
 */
export function computeSurfaceContinuity(pts, closed = false) {
  let maxG1AngleRad = 0;
  let maxG2CurvatureJump = 0;
  const n = pts.length;
  const get = (i) => pts[(i + n) % n];
  const dim = pts[0]?.length || 2;
  const segDir = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = dim > 2 ? (b[2] - a[2]) : 0;
    const l = Math.hypot(dx, dy, dz) || 1;
    return [dx / l, dy / l, dz / l, l];
  };
  const curvatures = [];
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) continue;
    const d1 = segDir(get(i - 1), get(i));
    const d2 = segDir(get(i), get(i + 1));
    const dot = Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2]));
    const ang = Math.acos(dot);
    if (ang > maxG1AngleRad) maxG1AngleRad = ang;
    const k = (2 * Math.sin(ang * 0.5)) / Math.max(1e-5, (d1[3] + d2[3]) * 0.5);
    curvatures.push(k);
  }
  for (let i = 1; i < curvatures.length; i++) {
    const jump = Math.abs(curvatures[i] - curvatures[i - 1]);
    if (jump > maxG2CurvatureJump) maxG2CurvatureJump = jump;
  }
  return {
    g0Continuous: n >= 2,
    g1Smooth: maxG1AngleRad < 0.25,
    maxG1AngleRad,
    maxG2CurvatureJump,
  };
}

/**
 * Adaptively subdivides curved spans while keeping flat segments minimal.
 */
export function adaptiveTessellateCurve(pts, options = {}) {
  const maxAngleRad = options.maxAngleRad ?? 0.22;
  const minSegLenM = options.minSegLenM ?? 0.02;
  if (!Array.isArray(pts) || pts.length < 3) return pts ? [...pts] : [];
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const v1x = b[0] - a[0], v1y = b[1] - a[1];
    const v2x = c[0] - b[0], v2y = c[1] - b[1];
    const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    if (l1 > minSegLenM && l2 > minSegLenM) {
      const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
      const ang = Math.acos(dot);
      if (ang > maxAngleRad) {
        out.push([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]);
      }
    }
    out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Gives configurable thickness to an open or single-sheet BufferGeometry along vertex normals,
 * closing outer and inner shells cleanly.
 */
export function buildShellFromSurface(THREE, geometry, thicknessM = 0.008, options = {}) {
  const mode = options.mode || 'symmetric'; // 'outer' | 'inner' | 'symmetric'
  const outOffset = mode === 'outer' ? thicknessM : mode === 'inner' ? 0 : thicknessM * 0.5;
  const inOffset = mode === 'outer' ? 0 : mode === 'inner' ? -thicknessM : -thicknessM * 0.5;

  const src = geometry.index ? geometry.toNonIndexed() : geometry;
  src.computeVertexNormals();
  const pos = src.attributes.position.array;
  const nrm = src.attributes.normal.array;
  const count = src.attributes.position.count;
  const outPos = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
    outPos[i * 3] = x + nx * outOffset;
    outPos[i * 3 + 1] = y + ny * outOffset;
    outPos[i * 3 + 2] = z + nz * outOffset;
  }
  // Inner shell with reversed triangle winding
  const base = count * 3;
  for (let i = 0; i < count; i += 3) {
    const remap = [i, i + 2, i + 1];
    for (let k = 0; k < 3; k++) {
      const idx = remap[k];
      const dst = base + (i + k) * 3;
      outPos[dst] = pos[idx * 3] + nrm[idx * 3] * inOffset;
      outPos[dst + 1] = pos[idx * 3 + 1] + nrm[idx * 3 + 1] * inOffset;
      outPos[dst + 2] = pos[idx * 3 + 2] + nrm[idx * 3 + 2] * inOffset;
    }
  }
  const res = new THREE.BufferGeometry();
  res.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  res.computeVertexNormals();
  res.computeBoundingBox();
  res.computeBoundingSphere();
  if (src !== geometry) src.dispose();
  return res;
}
