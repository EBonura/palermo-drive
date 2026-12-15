import * as THREE from 'three';
import { compactIds } from '../render/compact.js';
import { buildTwoWheeler, getTwoWheelModel } from './two-wheel-builder.js';
import { bakeShade, SURF } from './surface.js';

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
// the attribute's numbers as x, y, z triples: the array itself when it is laid out so, else a copy read through three
function plain(attribute) {
  if (!attribute.isInterleavedBufferAttribute && !attribute.normalized && attribute.itemSize === 3) return attribute.array;
  const out = new Float64Array(attribute.count * 3);
  for (let i = 0; i < attribute.count; i++) { out[i * 3] = attribute.getX(i); out[i * 3 + 1] = attribute.getY(i); out[i * 3 + 2] = attribute.getZ(i); }
  return out;
}

// surface: the model's knobs for src/vehicles/surface.js (describeMesh then also answers `surf`, the class of the mesh): the geometry gains `surf` = (class, wear),
// and the occlusion and the paint's tone go into the colours. Without it the geometry is what it always was.
export function bakeTrafficGeometry(root, describeMesh, { generateNormals = false, missingAttributes, skipMesh, surface } = {}) {
  root.updateMatrixWorld(true);
  // sized up front and written in place: growing plain lists and copying them into typed arrays was most of the garbage of a bake
  let total = 0;
  root.traverse(node => {
    if (!node.isMesh || !node.geometry || skipMesh?.(node)) return;
    const g = node.geometry, vertices = g.index?.count ?? g.attributes.position?.count ?? 0;   // (an index expanded for flat normals has index.count vertices too)
    total += vertices * (node.isInstancedMesh ? node.count : 1);
  });
  const positions = new Float32Array(total * 3), normals = new Float32Array(total * 3), colors = new Float32Array(total * 3);
  const tints = new Float32Array(total), slots = new Float32Array(total), pivots = new Float32Array(total * 4);
  const surfs = surface ? new Float32Array(total * 2) : null;
  let at = 0;
  const normalMatrix = new THREE.Matrix3();
  const instanceMatrix = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4();
  root.traverse(node => {
    if (!node.isMesh || !node.geometry || skipMesh?.(node)) return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    const { color, tint, slot = 0, pivot = FIXED_PIVOT, surf = 0 } = describeMesh(node, material);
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
      const [p0, p1, p2, p3] = pivot;
      const instances = node.isInstancedMesh ? node.count : 1;
      // Each source vertex is read once and the matrices are applied on plain numbers: the same sums as Vector3.applyMatrix4 / applyMatrix3 / normalize, without
      // a call per component (this runs for six car families at load and again when one of them is stolen).
      const P = plain(position), N = plain(normalAttribute), I = index ? index.array : null;
      for (let j = 0; j < instances; j++) {
        if (node.isInstancedMesh) {
          node.getMatrixAt(j, instanceMatrix);
          worldMatrix.multiplyMatrices(node.matrixWorld, instanceMatrix);
        } else worldMatrix.copy(node.matrixWorld);
        normalMatrix.getNormalMatrix(worldMatrix);
        const e = worldMatrix.elements, m = normalMatrix.elements;
        for (let i = 0; i < count; i++) {
          const v = (I ? I[i] : i) * 3;
          const x = P[v], y = P[v + 1], z = P[v + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
          const at3 = at * 3, at4 = at * 4;
          positions[at3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
          positions[at3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
          positions[at3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
          const a = N[v], b2 = N[v + 1], c = N[v + 2];
          const nx = m[0] * a + m[3] * b2 + m[6] * c, ny = m[1] * a + m[4] * b2 + m[7] * c, nz = m[2] * a + m[5] * b2 + m[8] * c;
          const k = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          normals[at3] = nx * k; normals[at3 + 1] = ny * k; normals[at3 + 2] = nz * k;
          colors[at3] = r; colors[at3 + 1] = g; colors[at3 + 2] = b;
          tints[at] = tint;
          slots[at] = slot;
          if (surfs) surfs[at * 2] = surf;
          pivots[at4] = p0; pivots[at4 + 1] = p1; pivots[at4 + 2] = p2; pivots[at4 + 3] = p3;
          at++;
        }
      }
    } finally {
      if (geometry !== source) geometry.dispose();
    }
  });
  if (surfs) {
    const { dark, wear } = bakeShade(positions, normals, surface, { paint: i => surfs[i * 2] === SURF.paint, clean: i => { const c = surfs[i * 2]; return c === SURF.head || c === SURF.tail || c === SURF.amber; }, bright: i => surfs[i * 2] === SURF.chrome });
    for (let i = 0; i < total; i++) { if (surfs[i * 2] >= SURF.occ) continue;   // the seats and the floor behind the glass (src/vehicles/cabin.js) keep their colours and wear nothing
      const k = 1 - dark[i]; colors[i * 3] *= k; colors[i * 3 + 1] *= k; colors[i * 3 + 2] *= k; surfs[i * 2 + 1] = wear[i]; }
  }
  const geometry = new THREE.BufferGeometry();
  if (surfs) geometry.setAttribute('surf', new THREE.BufferAttribute(surfs, 2));
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('tint', new THREE.BufferAttribute(compactIds(tints), 1));
  geometry.setAttribute('panelSlot', new THREE.BufferAttribute(compactIds(slots), 1));
  geometry.setAttribute('wheelPivot', new THREE.BufferAttribute(pivots, 4));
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
const cycleClasses={frame:SURF.paint,accent:SURF.paint,chrome:SURF.chrome,alloy:SURF.steel,
  engine:SURF.steel,rubber:SURF.rubber,headlight:SURF.head,taillight:SURF.tail,
  glass:SURF.glass,smokedGlass:SURF.glass,indicator:SURF.amber};
export function buildTwoWheelTrafficGeometry(modelId) {
  const model = getTwoWheelModel(modelId);
  if (!model) {
    throw new RangeError(`Unsupported two-wheel traffic model: ${modelId}`);
  }
  // Plates are excluded from this bake. Avoid creating their meshes and cached canvases.
  const rig = buildTwoWheeler(modelId, { frameColor: PAINT_SENTINEL, lite: true, plates: false });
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
      return { pivot, tint: paint ? 1 : 0, color: paint ? null : material?.color, surf:cycleClasses[material?.userData.cycleSurface] ?? SURF.plastic };
    }, { surface:{cell:.056,ao:.48,dust:.1,grad:.11}, missingAttributes: `Missing geometry attributes in ${modelId}`, skipMesh: node => node.userData?.licensePlate });
  } finally { rig.dispose(); }
}
