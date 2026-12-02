// Bounded billboard batch using the same stock seated driver atlas as player rigs.
// The texture is borrowed; the batch owns its material, geometry and instance buffers.
import * as THREE from 'three';
import DEFAULT_DRIVER_PNG from './driver-default.json' with { type: 'json' };
import { entries } from '../engine/assets/compiled.js';
import { readDriverProfile } from '../../assets/peds/people.js';
import { getTwoWheelModel } from './two-wheel-builder.js';

const { sprite, seats } = readDriverProfile(entries);
const { crop, frameSize, directions } = sprite;
const px = seats.metersPerPixel;
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// Caller owns the returned texture. It uses the same default image as driver.js.
export function createTrafficRiderTexture() {
  const texture = new THREE.TextureLoader().load(DEFAULT_DRIVER_PNG);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

/**
 * update(riders, cameraPosition) accepts modelId, x/y/z, heading and optional
 * lean and color per rider. It returns the number written (bounded by capacity).
 * Each update replaces the batch; no previous agent indices survive compaction.
 */
export function createTwoWheelRiderBatch(scene, texture, capacity) {
  if (!scene?.add || !texture?.isTexture || !Number.isInteger(capacity) || capacity < 1) {
    throw new TypeError('A scene, borrowed texture, and positive capacity are required');
  }
  const height = crop.h * px, width = crop.w * px;
  const geometry = new THREE.PlaneGeometry(width, height)
    .translate(0, height / 2 - (frameSize - seats.hipRow) * px, 0);
  const frames = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  frames.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('riderFrame', frames);
  const material = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 riderFrame;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv.x = (riderFrame.x + mix(uv.x, 1.0 - uv.x, riderFrame.y)) / ${directions.length.toFixed(1)};
        #endif`);
  };
  material.customProgramCacheKey = () => 'two-wheel-rider-atlas-v1';
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'traffic_two_wheel_riders'; mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  const matrix = new THREE.Matrix4(), vehicleQ = new THREE.Quaternion(), yawQ = new THREE.Quaternion();
  const rollQ = new THREE.Quaternion(), pictureQ = new THREE.Quaternion();
  const position = new THREE.Vector3(), origin = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
  const white = new THREE.Color(1, 1, 1), instanceColor = new THREE.Color();
  let disposed = false;
  function update(riders, cameraPosition, count = riders.length) {
    if (disposed) throw new Error('Rider batch is disposed');
    if (!Array.isArray(riders) || !cameraPosition || !Number.isInteger(count) || count < 0) throw new TypeError('Riders, camera position, and a valid count are required');
    let n = 0;
    for (let i = 0; i < Math.min(count, riders.length); i++) {
      const rider = riders[i];
      if (n >= capacity) break;
      const model = getTwoWheelModel(rider.modelId);
      if (!model || !['bicycle', 'e-scooter', 'scooter', 'motorcycle'].includes(model.category)) continue;
      if (![rider.x, rider.y, rider.z, rider.heading, cameraPosition.x, cameraPosition.z].every(Number.isFinite)) continue;
      const lean = THREE.MathUtils.clamp(Number.isFinite(rider.lean) ? rider.lean : 0, -model.movement.maxLean, model.movement.maxLean);
      yawQ.setFromAxisAngle(UP, rider.heading);
      rollQ.setFromAxisAngle(Z, lean);
      vehicleQ.copy(yawQ).multiply(rollQ);
      const anchor = model.riderAnchors.seat || model.riderAnchors.deck;
      position.fromArray(anchor).applyQuaternion(vehicleQ).add(origin.set(rider.x, rider.y + (model.riderAnchors.deck ? 0.82 : 0), rider.z));
      const angle = Math.atan2(cameraPosition.x - position.x, cameraPosition.z - position.z);
      const relative = Math.atan2(Math.sin(angle - rider.heading), Math.cos(angle - rider.heading));
      const side = Math.abs(relative) >= Math.PI / 4 && Math.abs(relative) <= Math.PI * 3 / 4;
      const frame = side ? 1 : Math.abs(relative) > Math.PI * 3 / 4 ? 2 : 0;
      frames.setXY(n, frame, side && relative < 0 ? 1 : 0);
      // A limited side-view lean distinguishes sport posture without inventing
      // limb animation. Correct hands and feet require dedicated rider artwork.
      const forward = model.id === 'sport-moto' ? 0.28 : model.id === 'sport-scooter' ? 0.10 : 0;
      pictureQ.setFromAxisAngle(UP, angle).multiply(rollQ.setFromAxisAngle(Z, lean + (side ? Math.sign(relative) * forward : 0)));
      matrix.compose(position, pictureQ, scale); mesh.setMatrixAt(n, matrix);
      instanceColor.copy(white); if (rider.color != null) instanceColor.set(rider.color);
      mesh.setColorAt(n, instanceColor);
      n++;
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; frames.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return n;
  }
  function dispose() {
    if (disposed) return;
    disposed = true; mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose();
  }
  return { mesh, update, dispose };
}
