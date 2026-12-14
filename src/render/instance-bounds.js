import * as THREE from 'three';

const matrix = new THREE.Matrix4(), one = new THREE.Box3();

// For an affine transform each output component is monotone along each
// input axis. Choose the two extreme corners per row, preserving Three's
// addition order so even boxes at cell boundaries get the same bounds.
export function transformedBox(out, box, a, i = 0) {
  if (box.isEmpty()) return out.copy(box);
  if (a[i+3] || a[i+7] || a[i+11] || a[i+15] !== 1)
    return out.copy(box).applyMatrix4(matrix.fromArray(a, i));
  const lo = box.min, hi = box.max;
  for (let row = 0; row < 3; row++) {
    const j = i + row, x = a[j], y = a[j+4], z = a[j+8], t = a[j+12];
    const min = x * (x < 0 ? hi.x : lo.x) + y * (y < 0 ? hi.y : lo.y) + z * (z < 0 ? hi.z : lo.z) + t;
    const max = x * (x < 0 ? lo.x : hi.x) + y * (y < 0 ? lo.y : hi.y) + z * (z < 0 ? lo.z : hi.z) + t;
    out.min.setComponent(row, min);
    out.max.setComponent(row, max);
  }
  return out;
}

// The caller has already computed the geometry bounds under its work budget.
export function instanceBounds(mesh) {
  const box = mesh.boundingBox ??= new THREE.Box3();
  box.makeEmpty();
  const local = mesh.geometry.boundingBox, a = mesh.instanceMatrix.array;
  for (let i = 0; i < mesh.count; i++) box.union(transformedBox(one, local, a, 16 * i));
  return box;
}
