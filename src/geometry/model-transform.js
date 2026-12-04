export const origin = Object.freeze([0, 0, 0]);
const unitScale = Object.freeze([1, 1, 1]);
export const identity = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// Column-major matrices. Angles use the same intrinsic XYZ order as Three.js.
export function localMatrix(transform) {
  if (!transform) return identity;
  const { translation = origin, rotation = origin, scale = unitScale, pivot = origin } = transform;
  const [x, y, z] = rotation, [sx, sy, sz] = scale;
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y);
  const e = Math.cos(z), f = Math.sin(z);
  const [tx, ty, tz] = translation, [px, py, pz] = pivot;
  const matrix = [
    c * e * sx, (a * f + b * e * d) * sx, (b * f - a * e * d) * sx, 0,
    -c * f * sy, (a * e - b * f * d) * sy, (b * e + a * f * d) * sy, 0,
    d * sz, -b * c * sz, a * c * sz, 0,
    tx, ty, tz, 1,
  ];
  if (px !== 0 || py !== 0 || pz !== 0) {
    matrix[12] += px - (matrix[0] * px + matrix[4] * py + matrix[8] * pz);
    matrix[13] += py - (matrix[1] * px + matrix[5] * py + matrix[9] * pz);
    matrix[14] += pz - (matrix[2] * px + matrix[6] * py + matrix[10] * pz);
  }
  return matrix;
}

export function multiplyMatrices(parent, child) {
  if (parent === identity) return child;
  if (child === identity) return parent;
  const result = Array(16);
  for (let column = 0; column < 16; column += 4) {
    for (let row = 0; row < 3; row++) {
      result[column + row] = parent[row] * child[column] + parent[4 + row] * child[column + 1]
        + parent[8 + row] * child[column + 2] + (column === 12 ? parent[12 + row] : 0);
    }
    result[column + 3] = column === 12 ? 1 : 0;
  }
  return result;
}

export function transformPoint(matrix, [x, y, z]) {
  return [
    matrix[12] + matrix[0] * x + matrix[4] * y + matrix[8] * z,
    matrix[13] + matrix[1] * x + matrix[5] * y + matrix[9] * z,
    matrix[14] + matrix[2] * x + matrix[6] * y + matrix[10] * z,
  ];
}

export function anchorMatrix(matrix, parent, self, offset = origin) {
  const result = [...matrix];
  const point = transformPoint(matrix, self);
  for (let i = 0; i < 3; i++) result[12 + i] += parent[i] + offset[i] - point[i];
  return result;
}

export function repeatMatrix(matrix, step, index) {
  if (!index) return matrix;
  const result = [...matrix];
  for (let i = 0; i < 3; i++) result[12 + i] += step[i] * index;
  return result;
}

export function mirrorMatrix(matrix, axis) {
  const row = 'xyz'.indexOf(axis), result = [...matrix];
  for (let column = 0; column < 16; column += 4) result[column + row] *= -1;
  return result;
}
