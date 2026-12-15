// A fleet covers several bays. Keep the simulation slots intact for mirrors
// and other cameras. Only the main camera sees this compact, ordered subset.
import * as THREE from 'three';

const views = new WeakMap();
const transform = new THREE.Matrix4(), sphere = new THREE.Sphere();

function subset(source, capacity) {
  // The hull is immutable. Share its buffers, replacing only the two
  // instance colours. A material is shared by all hulls, not a batch key.
  const base = source.geometry, g = new THREE.BufferGeometry();
  g.setIndex(base.index);
  for (const key in base.attributes) {
    const a = base.attributes[key];
    g.setAttribute(key, a.isInstancedBufferAttribute
      ? new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage)
      : a);
  }
  const mesh = new THREE.InstancedMesh(g, source.material, capacity);
  mesh.name = source.name;
  mesh.frustumCulled = mesh.matrixAutoUpdate = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  source.addEventListener('dispose', () => {
    mesh.dispose();
    g.dispose();
    views.delete(source);
  });
  return mesh;
}

function upload(a, count) {
  a.clearUpdateRanges();
  if (count < a.count) a.addUpdateRange(0, count * a.itemSize);
  a.needsUpdate = true;
}

export function boatView(source, frustum) {
  const base = source.geometry;
  if (!base.boundingSphere) base.computeBoundingSphere();
  let view = views.get(source);
  if (!view) {
    view = { slots: new Uint32Array(source.instanceMatrix.count), count: -1 };
    views.set(source, view);
  }
  const slots = view.slots;
  let count = 0, changed = false;
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, transform);
    sphere.copy(base.boundingSphere).applyMatrix4(transform);
    sphere.radius += .25; // allow for shader and projection rounding at a screen edge
    if (!frustum.intersectsSphere(sphere)) continue;
    if (slots[count] !== i) { slots[count] = i; changed = true; }
    count++;
  }
  // Invalidate the previous compact ordering even when we return early.
  if (count === 0 || count === source.count) {
    view.count = -1;
    return count ? source : null;
  }
  const mesh = view.mesh ||= subset(source, slots.length);
  const a = base.attributes, b = mesh.geometry.attributes;
  changed ||= count !== view.count;
  const tint = changed || view.c1 !== a.iCol1.version || view.c2 !== a.iCol2.version;
  const moved = changed || view.version !== source.instanceMatrix.version;
  if (tint || moved) {
    for (let j = 0; j < count; j++) {
      const i = slots[j];
      if (moved) mesh.instanceMatrix.copyAt(j, source.instanceMatrix, i);
      if (tint) {
        b.iCol1.copyAt(j, a.iCol1, i);
        b.iCol2.copyAt(j, a.iCol2, i);
      }
    }
    if (moved) upload(mesh.instanceMatrix, count);
    if (tint) { upload(b.iCol1, count); upload(b.iCol2, count); }
    view.c1 = a.iCol1.version; view.c2 = a.iCol2.version;
    view.version = source.instanceMatrix.version;
  }
  view.count = mesh.count = count;
  return mesh;
}
