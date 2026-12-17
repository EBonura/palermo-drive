import { InstancedMesh, Matrix4, Sphere } from 'three';

const transform = new Matrix4(), sphere = new Sphere();

// A wide cell can straddle a light volume without a single caster inside.
// Test current slot transforms, including props launched by collisions.
// As in InstancedMesh.computeBoundingSphere, transforms are TRS without shear.
function inLight(o, i, radius, frustum) {
  o.getMatrixAt(i, transform);
  sphere.set(o.geometry.boundingSphere.center, radius).applyMatrix4(transform).applyMatrix4(o.matrixWorld);
  return frustum.intersectsSphere(sphere);
}

export function intersectsPropCell(frustum) {
  if (!frustum.intersectsObject(this)) return false;
  if (this.count <= 1) return this.count !== 0;
  const g = this.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  // tree-detail.js displaces x/z by at most .091 each and y by .035.
  const radius = g.boundingSphere.radius + (this.userData.viewTree ? .15 : 0);
  for (let i = 0; i < this.count; i++) {
    if (inLight(this, i, radius, frustum)) return true;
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

// Static shadows update over several frames. Compact at draw time so a prop
// knocked out of its slot after scheduling still casts at its new location.
// Never reorder the source slots used by the main view and collisions.
const clipped = new WeakMap();
const survivors = [];
function releaseCaster() {
  clipped.get(this)?.dispose();
  clipped.delete(this);
  this.removeEventListener('dispose', releaseCaster);
}
export function shadowPropCell(o, light) {
  if (o.intersectsFrustum !== intersectsPropCell || !o.frustumCulled ||
      o.count < 2 || o.children.length || !o.visible ||
      (o.geometry.index || o.geometry.attributes.position).count * o.count < 3000) return o;
  if (!light.intersectsObject(o)) return null;
  const g = o.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const radius = g.boundingSphere.radius + (o.userData.viewTree ? .15 : 0);
  let n = 0;
  for (let i = 0; i < o.count; i++) {
    if (inLight(o, i, radius, light)) survivors[n++] = i;
  }
  if (!n) return null;
  if (n === o.count) return o;
  let proxy = clipped.get(o);
  if (!proxy) {
    proxy = new InstancedMesh(g, o.material, o.instanceMatrix.count);
    proxy.castShadow = true;
    proxy.frustumCulled = false;
    clipped.set(o, proxy);
    o.addEventListener('dispose', releaseCaster);
  }
  proxy.geometry = g;
  proxy.material = o.material;
  proxy.customDepthMaterial = o.customDepthMaterial;
  proxy.layers.mask = o.layers.mask;
  proxy.matrixWorld.copy(o.matrixWorld);
  proxy.count = n;
  for (let i = 0; i < n; i++) {
    const j = survivors[i];
    proxy.instanceMatrix.copyAt(i, o.instanceMatrix, j);
    if (o.instanceColor) {
      if (!proxy.instanceColor) proxy.instanceColor = o.instanceColor.clone();
      proxy.instanceColor.copyAt(i, o.instanceColor, j);
    }
  }
  proxy.instanceMatrix.needsUpdate = true;
  if (proxy.instanceColor) proxy.instanceColor.needsUpdate = true;
  return proxy;
}
