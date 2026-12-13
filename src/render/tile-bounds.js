import * as THREE from 'three';

// Streamed tiles need both bounds before their vertex data is released.
// Three's sphere finds the centre from a temporary box. Keep that box and
// scan packed xyz directly, with the same centre and farthest-vertex radius.
export function tileBounds(g) {
  const p = g.attributes.position, a = p?.array;
  if (!a?.length || !(a instanceof Float32Array) || p.itemSize !== 3 ||
      p.isInterleavedBufferAttribute || p.normalized || g.morphAttributes.position ||
      g.boundingBox || g.boundingSphere || p.count * 3 !== a.length) {
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    return;
  }
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], y = a[i+1], z = a[i+2];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
  }
  const box = g.boundingBox = new THREE.Box3();
  box.min.set(x0, y0, z0); box.max.set(x1, y1, z1);
  const sphere = g.boundingSphere = new THREE.Sphere();
  const c = box.getCenter(sphere.center);
  let r2 = 0;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i] - c.x, y = a[i+1] - c.y, z = a[i+2] - c.z;
    r2 = Math.max(r2, x*x + y*y + z*z);
  }
  sphere.radius = Math.sqrt(r2);
}
