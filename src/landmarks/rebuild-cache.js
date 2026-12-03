import * as THREE from 'three';
import { deserializeGeometry, serializeGeometry } from '../baking/pdg-format.js';
import { createBoundedCache } from '../resource-manager.js';

// Each world retains at most three CPU snapshots of up to 2.5 MiB. Tile meshes always own their GPU geometry.
const worldCaches = new WeakMap();
const maxBytes = 2.5 * 1024 * 1024;
const maxSamples = 2048;
const idleLifetime = 5 * 60 * 1000;
export function clearLandmarkRebuilds(owner) {
  worldCaches.get(owner)?.clear();
  worldCaches.delete(owner);
}

function refreshExpiry(cache, key, entry) {
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => cache.delete(key), idleLifetime);
  entry.timer.unref?.();
}

function sameFootprint(stored, current) {
  return stored?.length === current?.length && (!current || current.every((value, i) => value === stored[i]));
}

function restore(entry, parent, attach) {
  const decoded = [];
  try {
    // The PDG decoder uses views into its input. A private buffer prevents a live tile from mutating the snapshot.
    for (const [material, bytes] of entry.batches) decoded.push([material, deserializeGeometry(bytes.slice(0), THREE)]);
    for (const [material, geometry] of decoded) attach(parent, material, geometry);
    return true;
  } catch {
    for (const mesh of [...parent.children]) {
      mesh.removeFromParent();
      mesh.userData.releaseMaterial?.();
    }
    for (const [, geometry] of decoded) geometry.dispose();
    return false;
  }
}

export function buildWithLandmarkSnapshot(owner, definition, footprint, parent, terrain, build, attach) {
  let cache = worldCaches.get(owner);
  if (!cache) {
    cache = createBoundedCache(3, { onEvict: entry => clearTimeout(entry.timer) });
    worldCaches.set(owner, cache);
  }
  const previous = cache.get(definition);
  if (previous) {
    if (sameFootprint(previous.footprint, footprint) && previous.samples.every(([x, z, y]) => terrain(x, z) === y) &&
      restore(previous, parent, attach)) {
      refreshExpiry(cache, definition, previous);
      return previous.triangles;
    }
    cache.delete(definition);
  }

  const samples = new Map();
  const start = performance.now();
  const triangles = build((x, z) => {
    const height = terrain(x, z);
    if (samples.size <= maxSamples) samples.set(x + ',' + z, [x, z, height]);
    return height;
  });
  if (!parent.children.length || samples.size > maxSamples || performance.now() - start < 8) return triangles;
  const bytes = parent.children.reduce((sum, { geometry }) => sum + (geometry.index?.array.byteLength ?? 0) +
    Object.values(geometry.attributes).reduce((total, attribute) => total + attribute.array.byteLength, 0), 0);
  if (bytes > maxBytes) return triangles;
  try {
    const batches = parent.children.map(mesh => [mesh.name.slice('landmarks-'.length), serializeGeometry(mesh.geometry)]);
    if (batches.reduce((sum, [, data]) => sum + data.byteLength, 0) <= maxBytes) {
      const entry = cache.set(definition, { footprint: footprint?.slice(), samples: [...samples.values()], batches, triangles });
      refreshExpiry(cache, definition, entry);
    }
  } catch {
    // The freshly built tile remains usable when a geometry attribute cannot be serialized.
  }
  return triangles;
}
