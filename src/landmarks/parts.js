// The two landmark kits share a transient part format. Only the final material
// batches need BufferGeometry instances. Keep float32 rounding at each step
// where Three used to write an attribute, including before projecting UVs.
import * as THREE from 'three';

const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
const euler = new THREE.Euler(), rotation = new THREE.Quaternion(), color = new THREE.Color();
const point = new THREE.Vector3(), normal = new THREE.Vector3();
const zero = [0, 0, 0], one = [1, 1, 1];

export function makePart(source, o, tm, baseY, fixWinding) {
  rotation.setFromEuler(euler.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
  matrix.compose(point.fromArray(o.p || zero), rotation, normal.fromArray(o.s || one));
  if (o.M) matrix.premultiply(o.M);
  normalMatrix.getNormalMatrix(matrix);
  const mirror = fixWinding && matrix.determinant() < 0;
  const { position, normal: normals, uv: tex } = source.attributes;
  const index = source.index?.array, count = index ? index.length : position.count;
  const buffer = new Float32Array(count * 11);
  const P = buffer.subarray(0, 3 * count), N = buffer.subarray(3 * count, 6 * count);
  const uv = buffer.subarray(6 * count, 8 * count), col = buffer.subarray(8 * count);
  color.set(o.c || '#ffffff');
  const keep = o.uv === 'keep', uk = o.uvk || one, uo = o.uvo || zero;
  const xyz = position.array, nor = normals.array, e = matrix.elements, m = normalMatrix.elements;
  for (let i = 0; i < count; i++) {
    // A negative scale reverses the second and third corners in the city kit.
    const j = mirror ? i + (i % 3 === 1 ? 1 : i % 3 === 2 ? -1 : 0) : i;
    const src = index ? index[j] : j, p = i * 3, t = i * 2;
    const off = src * 3, a = xyz[off], b = xyz[off + 1], c = xyz[off + 2];
    P[p] = e[0] * a + e[4] * b + e[8] * c + e[12];
    P[p + 1] = e[1] * a + e[5] * b + e[9] * c + e[13];
    P[p + 2] = e[2] * a + e[6] * b + e[10] * c + e[14];
    const u = nor[off], v = nor[off + 1], w = nor[off + 2];
    const dx = m[0] * u + m[3] * v + m[6] * w;
    const dy = m[1] * u + m[4] * v + m[7] * w;
    const dz = m[2] * u + m[5] * v + m[8] * w;
    const inv = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1);
    N[p] = dx * inv; N[p + 1] = dy * inv; N[p + 2] = dz * inv;
    const x = P[p], y = P[p + 1], z = P[p + 2];
    if (keep) {
      uv[t] = tex.array[2 * src] * uk[0] + uo[0];
      uv[t + 1] = tex.array[2 * src + 1] * uk[1] + uo[1];
    } else {
      const nx = N[p], ny = N[p + 1], nz = N[p + 2];
      if (Math.abs(ny) > 0.6) { uv[t] = x / tm[0]; uv[t + 1] = z / tm[1]; }
      else { uv[t] = (x * nz - z * nx) / tm[0]; uv[t + 1] = y / tm[1]; }
      uv[t] += uo[0]; uv[t + 1] += uo[1];
    }
    const ao = o.noao ? 1 : 0.74 + 0.26 * Math.min(1, Math.max(0, (y - baseY) / 5));
    col[p] = color.r * ao; col[p + 1] = color.g * ao; col[p + 2] = color.b * ao;
  }
  return { count, position: P, normal: N, uv, color: col };
}

export function mergeParts(parts) {
  let count = 0;
  for (const part of parts) count += part.count;
  const g = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'uv', 'color']) {
    const size = key === 'uv' ? 2 : 3, data = new Float32Array(count * size);
    let offset = 0;
    for (const part of parts) { data.set(part[key], offset); offset += part[key].length; }
    g.setAttribute(key, new THREE.BufferAttribute(data, size));
  }
  return g;
}

// Only for static, merged landmark geometry. The renderer may reorder its
// index for visibility, so each copy gets its own index and GL attribute
// wrappers. The vertex arrays stay read-only for the life of the model.
export function copyLandmarkGeometry(source) {
  const copy = new THREE.BufferGeometry();
  for (const key in source.attributes) {
    const a = source.attributes[key];
    copy.setAttribute(key, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  }
  if (source.index) copy.setIndex(source.index.clone());
  return copy;
}

// The world advances a generator under the tile budget. Editors, audits and
// other synchronous callers still get the complete model from build().
export function streamed(buildSteps) {
  return { buildSteps, build(ctx) {
    const job = buildSteps(ctx);
    let step;
    do { step = job.next(); } while (!step.done);
    return step.value;
  } };
}
