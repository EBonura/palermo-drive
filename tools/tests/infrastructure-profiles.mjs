import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { rng } from '../../src/rng.js';

const root = new URL('../../', import.meta.url);
const three = new URL('tools/build/node_modules/three/', root);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    return next(specifier, context);
  },
});

const hash = data => createHash('sha256').update(data).digest('hex');
const digest = value => hash(JSON.stringify(value));
const canvases = new WeakMap();
globalThis.document = {
  getElementById: () => null,
  createElement() {
    const canvas = { width: 0, height: 0 };
    const operations = [];
    const gradient = (kind, args) => {
      operations.push([kind, ...args]);
      return { addColorStop: (...stop) => operations.push(['addColorStop', ...stop]) };
    };
    const context = new Proxy({
      getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      createLinearGradient: (...args) => gradient('createLinearGradient', args),
      createRadialGradient: (...args) => gradient('createRadialGradient', args),
    }, {
      get(target, key) { return Reflect.has(target, key) ? target[key] : (...args) => operations.push([key, ...args]); },
      set(target, key, value) { operations.push([key, value]); return Reflect.set(target, key, value); },
    });
    canvas.getContext = () => context;
    canvases.set(canvas, operations);
    return canvas;
  },
};
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 0, 0] } };
globalThis.location = { search: '?workers=off' };
globalThis.navigator ??= { hardwareConcurrency: 1 };
globalThis.requestAnimationFrame = () => 0;
globalThis.Math.random = rng(24190);

const { Group } = await import('three');
const { detachOwnedGeometry, hooks } = await import('../../src/core.js');
const bridge = await import('../../src/bridges.js');
const quay = await import('../../src/quays.js');
const terrain = (x, z) => 11 + Math.sin(x / 87) * 3 + Math.cos(z / 67);
hooks.ground = terrain;

const collisions = new Map();
const wallGrid = {
  addSeg(key, segment) {
    if (!collisions.has(key)) collisions.set(key, []);
    collisions.get(key).push([Array.from(segment), segment.top, segment.lvl]);
  },
  removeTile(key) { collisions.delete(key); },
};
const worldMesh = new Group();
const tile = key => JSON.parse(readFileSync(new URL('world/tiles/' + key + '.json', root), 'utf8'));
const bridgeKeys = ['-3_5', '-4_5', '-5_0'];
const quayKeys = ['1_-1', '1_-4', '2_-5'];
bridge.initStructs({ wallGrid, ground: terrain, hasTile: () => true });
bridge.setStructRoot(worldMesh);
quay.initQuays({ wallGrid });

function fingerprints(group) {
  return group.children.map(({ name, geometry, material, castShadow, receiveShadow }) => {
    const attrs = Object.fromEntries(Object.entries(geometry.attributes).map(([key, { array, count, itemSize }]) => {
      const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
      return [key, [count, itemSize, hash(bytes)]];
    }));
    geometry.computeBoundingBox();
    const bounds = [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()];
    const map = material.map ? [material.map.image.width, material.map.image.height, material.map.wrapS, material.map.wrapT,
      material.map.colorSpace, material.map.anisotropy, digest(canvases.get(material.map.image) ?? [])] : null;
    return { name, attrs, bounds, castShadow, receiveShadow, map, material: [material.type, material.color?.getHex(), material.roughness,
      material.metalness, material.side, material.vertexColors, material.polygonOffsetFactor, material.opacity, material.customProgramCacheKey()] };
  });
}
const counts = { geometry: 0, material: 0 };
const observeDisposal = group => group.traverse(mesh => {
  if (!mesh.geometry) return;
  mesh.geometry.addEventListener('dispose', () => counts.geometry++);
  mesh.material.addEventListener('dispose', () => counts.material++);
});
const bridgeTrace = () => bridgeKeys.flatMap(key => {
  const [tileX, tileZ] = key.split('_').map(Number);
  return Array.from({ length: 10 }, (_, row) => Array.from({ length: 10 }, (_, col) => {
    const x = tileX * 500 + col * 50, z = tileZ * 500 + row * 50;
    return [bridge.levelY(x, z, 100), bridge.carve(x, z, 40), bridge.carve(x, z, 40, true), bridge.inCut(x, z),
      bridge.cutTouches(x - 15, z - 15, x + 15, z + 15)];
  }));
});
const quayTrace = () => quayKeys.flatMap(key => {
  const [tileX, tileZ] = key.split('_').map(Number);
  return Array.from({ length: 25 }, (_, row) => Array.from({ length: 25 }, (_, col) => quay.carve(tileX * 500 + col * 20, tileZ * 500 + row * 20, 10)));
});
for (const key of bridgeKeys) bridge.registerStructs(tile(key), key);
for (const key of quayKeys) quay.registerQuays(tile(key), key);
for (const key of bridgeKeys) bridge.onTileFull(key);
const quays = quayKeys.map(key => {
  const group = quay.buildQuayMeshes(key);
  assert.ok(group.children.length > 1, 'quay geometry built for ' + key);
  worldMesh.add(group);
  return group;
});
const structures = worldMesh.children.filter(group => group.name.startsWith('struct_'));
assert.ok(structures.some(group => group.name === 'struct_b81030481'), 'Oreto deck instantiated');
assert.ok(structures.some(group => group.name === 'struct_t44773889'), 'Tunnel instantiated');
assert.ok([...collisions.keys()].some(key => key.includes('f')), 'Freight collisions registered');
for (const group of [...structures, ...quays]) observeDisposal(group);
const snapshot = {
  geometry: Object.fromEntries([...structures, ...quays].map(group => [group.name, digest(fingerprints(group))])),
  structureStats: bridge.structStats(),
  terrain: digest(bridgeTrace()),
  quayTerrain: digest(quayTrace()),
  walls: digest([...collisions]),
};
const firstBridge = bridge.dbgStruct('b81030481');
bridge.onTileDrop(bridgeKeys[0]);
bridge.unregisterStructs(bridgeKeys[0]);
assert.equal(bridge.dbgStruct('b81030481'), firstBridge, 'Bridge still owned by neighbouring tile');
assert.ok(firstBridge.meshes?.parent === worldMesh, 'still visible while a neighbouring tile remains full');
for (const key of bridgeKeys.slice(1)) { bridge.onTileDrop(key); bridge.unregisterStructs(key); }
for (const [index, key] of quayKeys.entries()) {
  detachOwnedGeometry(quays[index]);
  quay.clearQuayMeshRegistration(key);
  quay.unregisterQuays(key);
}
assert.deepEqual(bridge.structStats(), { n: 0, levels: 0, chans: 0 });
assert.equal(bridge.disposeStructs(), true);
bridge.initStructs({ wallGrid, ground: terrain, hasTile: () => true });
bridge.setStructRoot(worldMesh);
for (const key of bridgeKeys) bridge.registerStructs(tile(key), key);
assert.ok(bridge.structStats().n > 0, 'Bridge registry can be initialized after disposal');
for (const key of bridgeKeys) bridge.unregisterStructs(key);
assert.equal(bridge.disposeStructs(), true);
assert.equal(worldMesh.children.length, 0);
assert.equal(collisions.size, 0);
assert.equal(counts.material, 0, 'Shared materials survive tile removal');
snapshot.cleanup = counts;
snapshot.terrainAfterRemoval = digest(bridgeTrace());
snapshot.quayTerrainAfterRemoval = digest(quayTrace());

const fixture = new URL('./fixtures/infrastructure-profiles-368f079.json', import.meta.url);
assert.deepEqual(snapshot, JSON.parse(readFileSync(fixture, 'utf8')));
console.log(`${structures.length} bridges and tunnels and ${quays.length} quay tiles preserve geometry, paint commands, terrain, collision and ownership.`);
