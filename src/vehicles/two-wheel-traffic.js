// Bake the actual scooter and motorcycle rigs into the traffic material's
// non-indexed, vertex-coloured geometry contract. The caller owns the result.
import * as THREE from 'three';
import { buildTwoWheeler, getTwoWheelModel } from './two-wheel-builder.js';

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
  if (!model || !['bicycle', 'e-scooter', 'scooter', 'motorcycle'].includes(model.category)) {
    throw new RangeError(`Unsupported two-wheel traffic model: ${modelId}`);
  }
  const rig = buildTwoWheeler(modelId, { frameColor: PAINT_SENTINEL });
  try {
    rig.root.updateMatrixWorld(true);
    const positions = [], normals = [], colors = [], tints = [], pivots = [], slots = [];
    const point = new THREE.Vector3(), normal = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
    const instanceMatrix = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4();
    rig.root.traverse(node => {
      if (!node.isMesh || !node.geometry || node.userData?.licensePlate) return;
      const front = belongsTo(node, rig.frontWheel), rear = belongsTo(node, rig.rearWheel);
      // Marker 2 means steer without spin. It keeps the fork and front caliper
      // attached to the steering support, while wheel markers 0 and 1 spin.
      const steeringPart = !front && belongsTo(node, rig.fork);
      const pivot = front ? [model.wheelRadius, model.wheelbase / 2, 1, 0]
        : rear ? [model.wheelRadius, -model.wheelbase / 2, 0, 0]
          : steeringPart ? [model.wheelRadius, model.wheelbase / 2, 2, 0] : [-1, -1, 0, 0];
      const material = Array.isArray(node.material) ? node.material[0] : node.material;
      const paint = material?.color?.getHex() === PAINT_HEX;
      const color = paint ? null : material?.color;
      const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry;
      try {
        const pos = geometry.getAttribute('position'), norm = geometry.getAttribute('normal');
        if (!pos || !norm) throw new Error(`Missing geometry attributes in ${modelId}`);
        const instances = node.isInstancedMesh ? node.count : 1;
        for (let j = 0; j < instances; j++) {
          if (node.isInstancedMesh) {
            node.getMatrixAt(j, instanceMatrix);
            worldMatrix.multiplyMatrices(node.matrixWorld, instanceMatrix);
          } else worldMatrix.copy(node.matrixWorld);
          normalMatrix.getNormalMatrix(worldMatrix);
          for (let i = 0; i < pos.count; i++) {
            point.fromBufferAttribute(pos, i).applyMatrix4(worldMatrix);
            normal.fromBufferAttribute(norm, i).applyMatrix3(normalMatrix).normalize();
            positions.push(point.x, point.y, point.z);
            normals.push(normal.x, normal.y, normal.z);
            colors.push(color?.r ?? 1, color?.g ?? 1, color?.b ?? 1);
            tints.push(paint ? 1 : 0); slots.push(0); pivots.push(...pivot);
          }
        }
      } finally {
        if (geometry !== node.geometry) geometry.dispose();
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tints, 1));
    geometry.setAttribute('panelSlot', new THREE.Float32BufferAttribute(slots, 1));
    geometry.setAttribute('wheelPivot', new THREE.Float32BufferAttribute(pivots, 4));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    return geometry;
  } finally { rig.dispose(); }
}
