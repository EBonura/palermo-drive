import * as THREE from 'three';
import { APPEARANCE_DATA, acquireDecalTexture, releaseDecalTexture } from './appearance-engine.js';
import { VEHICLE_FAMILIES } from './parametric-vehicles.js';
import { trafficBatch, uploadTrafficInstances } from './traffic-geometry.js';

const decalMaterial = texture => new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.6 });

/** Local-space side-door plane shared by traffic batches and takeover visuals. */
export function createTrafficDecalGeometry(familyId, id) {
  const family = VEHICLE_FAMILIES[familyId], spec = APPEARANCE_DATA.decals[id];
  if (!family || !spec || !['frontLeftDoor', 'frontRightDoor'].includes(spec.targetComponent)) return null;
  const sign = spec.targetComponent === 'frontLeftDoor' ? 1 : -1;
  const doorLen = family.doorCount <= 2 ? 1.08 : 0.88;
  const lowerH = family.beltlineHeight - family.groundClearance;
  const doorFront = Math.min(family.wheelbase / 2 - family.wheelRadius * 0.95,
    family.cabinOffsetZ + family.cabinLength / 2 + 0.05);
  const [desiredW, desiredH] = spec.size;
  const geometry = new THREE.PlaneGeometry(Math.min(desiredW, doorLen * 0.88), Math.min(desiredH, lowerH * 0.68));
  geometry.rotateY(sign * Math.PI / 2);
  geometry.translate(sign * (family.dimensions[0] / 2 + 0.03),
    family.groundClearance + lowerH * 0.39, doorFront - doorLen * 0.5);
  return geometry;
}

/** Create independently disposable decal meshes for a single transferred car. */
export function createTrafficDecalVisual(familyId, appearance, textureOptions = {}) {
  const root = new THREE.Group(), resources = [];
  for (const decal of appearance?.decals || []) {
    const id = typeof decal === 'string' ? decal : decal?.id;
    const geometry = createTrafficDecalGeometry(familyId, id);
    if (!geometry) continue;
    const texture = acquireDecalTexture(id, textureOptions);
    if (!texture) { geometry.dispose(); continue; }
    const material = decalMaterial(texture);
    const mesh = new THREE.Mesh(geometry, material);
    root.add(mesh);
    resources.push({ id, geometry, material, texture });
  }
  let disposed = false;
  return { root, dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    for (const { id, geometry, material, texture } of resources) {
      geometry.dispose(); material.dispose();
      if (textureOptions.bypassCache) texture.dispose(); else releaseDecalTexture(id);
    }
  } };
}

// One lazily allocated batch per family/decal pair. Only known side decals are
// supported here; the remaining catalog placements need separate surface work.
export function createTrafficDecalBatches(scene, capacity, textureOptions = {}) {
  if (!scene?.add || !Number.isInteger(capacity) || capacity < 1) throw new TypeError('Expected a scene and positive batch capacity');
  const batches = new Map(), materials = new Map();
  let disposed = false;

  function materialFor(id) {
    if (materials.has(id)) return materials.get(id);
    const texture = acquireDecalTexture(id, textureOptions);
    if (!texture) return null;
    const material = decalMaterial(texture);
    materials.set(id, material);
    return material;
  }

  function batchFor(familyId, id) {
    const key = familyId + ':' + id;
    if (batches.has(key)) return batches.get(key);
    const geometry = createTrafficDecalGeometry(familyId, id);
    if (!geometry) return null;
    const material = materialFor(id);
    if (!material) { geometry.dispose(); return null; }
    const mesh = trafficBatch(geometry, material, capacity, 'traffic_decal_' + key);
    scene.add(mesh);
    batches.set(key, mesh);
    return mesh;
  }

  return {
    begin() { if (disposed) return; for (const mesh of batches.values()) mesh.count = 0; },
    // matrixArray is the traffic instanceMatrix array; offset is its float offset.
    add(familyId, appearance, matrixArray, offset = 0) {
      if (disposed || !Array.isArray(appearance?.decals)) return;
      for (const decal of appearance.decals) {
        const id = typeof decal === 'string' ? decal : decal?.id;
        const mesh = batchFor(familyId, id);
        if (!mesh || mesh.count >= capacity) continue;
        const array = mesh.instanceMatrix.array, start = mesh.count++ * 16;
        if (array.buffer !== matrixArray.buffer && Number.isInteger(offset) && offset >= 0 && offset + 16 <= matrixArray.length) {
          for (let i = 0; i < 16; i++) array[start + i] = matrixArray[offset + i];
        } else array.set(matrixArray.subarray(offset, offset + 16), start);
      }
    },
    end() {
      if (disposed) return;
      for (const mesh of batches.values()) uploadTrafficInstances(mesh.instanceMatrix, mesh.count);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of batches.values()) { mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); }
      for (const [id, material] of materials) {
        const texture = material.map; material.dispose();
        if (textureOptions.bypassCache) texture?.dispose(); else releaseDecalTexture(id);
      }
      batches.clear(); materials.clear();
    },
  };
}
