import { Matrix4, Sphere } from 'three';

const transform = new Matrix4(), sphere = new Sphere();

// A wide cell can straddle a light volume without a single caster inside.
// Test current slot transforms, including props launched by collisions.
// As in InstancedMesh.computeBoundingSphere, transforms are TRS without shear.
export function intersectsPropCell(frustum) {
  if (!frustum.intersectsObject(this)) return false;
  if (this.count <= 1) return this.count !== 0;
  const g = this.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  // tree-detail.js displaces x/z by at most .091 each and y by .035.
  const radius = g.boundingSphere.radius + (this.userData.viewTree ? .15 : 0);
  for (let i = 0; i < this.count; i++) {
    this.getMatrixAt(i, transform);
    sphere.set(g.boundingSphere.center, radius).applyMatrix4(transform).applyMatrix4(this.matrixWorld);
    if (frustum.intersectsSphere(sphere)) return true;
  }
  return false;
}

export function markFurniture(mesh, wholeCell, signal) {
  mesh.userData.viewMaterial = mesh.material;
  // Keep tiny meshes contiguous and preserve the original cell visibility
  // for signals, whose shader expands the active lens beyond the geometry.
  mesh.userData.wholeProp = wholeCell || signal;
  if (!signal && mesh.count > 1) mesh.intersectsFrustum = intersectsPropCell;
}
