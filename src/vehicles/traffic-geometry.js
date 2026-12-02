import * as THREE from 'three';

const FIXED_PIVOT = [-1, -1, 0, 0];

// Bake the rig into the instanced traffic shader's attribute layout.
export function bakeTrafficGeometry(root, describeMesh, { generateNormals = false, missingAttributes } = {}) {
  root.updateMatrixWorld(true);
  const positions = [], normals = [], colors = [], tints = [], slots = [], pivots = [];
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  root.traverse(node => {
    if (!node.isMesh || !node.geometry) return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    const { color, tint, slot = 0, pivot = FIXED_PIVOT } = describeMesh(node, material);
    const source = node.geometry;
    // Missing normals must be generated on expanded triangles to preserve flat shading.
    const geometry = generateNormals && !source.attributes.normal && source.index ? source.toNonIndexed() : source;
    try {
      if (generateNormals && !geometry.attributes.normal) geometry.computeVertexNormals();
      const { position, normal: normalAttribute } = geometry.attributes;
      if (!position || !normalAttribute) throw new Error(missingAttributes ?? 'Missing traffic geometry attributes');
      const { index } = geometry;
      const count = index?.count ?? position.count;
      const r = color?.r ?? 1, g = color?.g ?? 1, b = color?.b ?? 1;
      normalMatrix.getNormalMatrix(node.matrixWorld);
      for (let i = 0; i < count; i++) {
        const vertex = index ? index.getX(i) : i;
        point.fromBufferAttribute(position, vertex).applyMatrix4(node.matrixWorld);
        normal.fromBufferAttribute(normalAttribute, vertex).applyMatrix3(normalMatrix).normalize();
        positions.push(point.x, point.y, point.z);
        normals.push(normal.x, normal.y, normal.z);
        colors.push(r, g, b);
        tints.push(tint);
        slots.push(slot);
        pivots.push(pivot[0], pivot[1], pivot[2], pivot[3]);
      }
    } finally {
      if (geometry !== source) geometry.dispose();
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tints, 1));
  geometry.setAttribute('panelSlot', new THREE.Float32BufferAttribute(slots, 1));
  geometry.setAttribute('wheelPivot', new THREE.Float32BufferAttribute(pivots, 4));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
