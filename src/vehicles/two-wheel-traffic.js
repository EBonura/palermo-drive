// Bake the actual scooter and motorcycle rigs into the traffic material's
// non-indexed, vertex-coloured geometry contract. The caller owns the result.
import * as THREE from 'three';
import { bakeTrafficGeometry } from './traffic-geometry.js';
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
  if (!model || (model.category !== 'scooter' && model.category !== 'motorcycle')) {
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
    }, { missingAttributes: `Missing geometry attributes in ${modelId}` });
  } finally { rig.dispose(); }
}
