import * as THREE from 'three';
import { buildTwoWheeler, getTwoWheelModel } from './two-wheel-builder.js';

const FIXED_PIVOT = [-1, -1, 0, 0];

export function trafficAttribute(capacity, width = 1) {
  return new THREE.InstancedBufferAttribute(new Float32Array(capacity * width), width).setUsage(THREE.DynamicDrawUsage);
}

export function trafficBatch(geometry, material, capacity, name = '', sourceMatrix) {
  // An overlay borrows its body's populated matrix stream.
  const mesh = new THREE.InstancedMesh(geometry, material, sourceMatrix ? 0 : capacity);
  if (sourceMatrix) mesh.instanceMatrix = sourceMatrix;
  else mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = name;
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

export function uploadTrafficInstances(attribute, count) {
  if (!count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

// Bake the rig into the instanced traffic shader's attribute layout.
export function bakeTrafficGeometry(root, describeMesh, { generateNormals = false, missingAttributes, skipMesh } = {}) {
  root.updateMatrixWorld(true);
  const positions = [], normals = [], colors = [], tints = [], slots = [], pivots = [];
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  const instanceMatrix = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4();
  root.traverse(node => {
    if (!node.isMesh || !node.geometry || skipMesh?.(node)) return;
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
      const instances = node.isInstancedMesh ? node.count : 1;
      for (let j = 0; j < instances; j++) {
        if (node.isInstancedMesh) {
          node.getMatrixAt(j, instanceMatrix);
          worldMatrix.multiplyMatrices(node.matrixWorld, instanceMatrix);
        } else worldMatrix.copy(node.matrixWorld);
        normalMatrix.getNormalMatrix(worldMatrix);
        for (let i = 0; i < count; i++) {
        const vertex = index ? index.getX(i) : i;
        point.fromBufferAttribute(position, vertex).applyMatrix4(worldMatrix);
        normal.fromBufferAttribute(normalAttribute, vertex).applyMatrix3(normalMatrix).normalize();
        positions.push(point.x, point.y, point.z);
        normals.push(normal.x, normal.y, normal.z);
        colors.push(r, g, b);
        tints.push(tint);
        slots.push(slot);
        pivots.push(pivot[0], pivot[1], pivot[2], pivot[3]);
        }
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

const PAINT_SENTINEL = '#1279ab';
const PAINT_HEX = new THREE.Color(PAINT_SENTINEL).getHex();

function belongsTo(node, ancestor) {
  for (let parent = node; parent; parent = parent.parent) if (parent === ancestor) return true;
  return false;
}

/**
 * One caller-owned BufferGeometry, compatible with makeMaterial() and its
 * wheelSpin/wheelSteer instance attributes. Rider and navigation are separate.
 */
export function buildTwoWheelTrafficGeometry(modelId) {
  const model = getTwoWheelModel(modelId);
  if (!model) {
    throw new RangeError(`Unsupported two-wheel traffic model: ${modelId}`);
  }
  const rig = buildTwoWheeler(modelId, { frameColor: PAINT_SENTINEL });
  try {
    const axle = model.wheelbase / 2;
    const frontPivot = [model.wheelRadius, axle, 1, 0];
    const rearPivot = [model.wheelRadius, -axle, 0, 0];
    // Marker 2 means steer without spin for the fork and front caliper.
    const forkPivot = [model.wheelRadius, axle, 2, 0];
    return bakeTrafficGeometry(rig.root, (node, material) => {
      let pivot;
      if (belongsTo(node, rig.frontWheel)) pivot = frontPivot;
      else if (belongsTo(node, rig.rearWheel)) pivot = rearPivot;
      else if (belongsTo(node, rig.fork)) pivot = forkPivot;
      const paint = material?.color?.getHex() === PAINT_HEX;
      return { pivot, tint: paint ? 1 : 0, color: paint ? null : material?.color };
    }, { missingAttributes: `Missing geometry attributes in ${modelId}`, skipMesh: node => node.userData?.licensePlate });
  } finally { rig.dispose(); }
}
