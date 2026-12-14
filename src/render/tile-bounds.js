import { packedBounds } from './packed-bounds.js';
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
  applyBounds(g, packedBounds(a, scratch));
}

const scratch = {};
export function applyBounds(g, { x0, y0, z0, x1, y1, z1, radius }) {
  const box = g.boundingBox = new THREE.Box3();
  box.min.set(x0, y0, z0); box.max.set(x1, y1, z1);
  const sphere = g.boundingSphere = new THREE.Sphere();
  box.getCenter(sphere.center);
  sphere.radius = radius;
}
