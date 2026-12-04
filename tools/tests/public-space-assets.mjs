import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';

// Position, color, normal and collider snapshots from props.js at 4469e3b.
const legacy = {
  busstop: {
    vertices: 90, sha: 'fa358559f21f936a951ca17d712e2051164e2cc223b6903f28f09c89bd74dd21',
    collider: { kind: 'bend', c: [[0, 0, 0.12]], thr: 4.5, fly: 8, m: 0.4,
      he: [0.25, 1.35, 0.25], hc: 1.35, ghost: true, tilt: 1, H: 2.7 },
  },
  shelter: {
    vertices: 162, sha: 'ee8a994b54e4c3de74558fbf8049e33c8bdc5ccb1e460fe13c3a16e491c61f1a',
    collider: { kind: 'solid', c: [[-1, 0, 0.6], [0, 0, 0.6], [1, 0, 0.6]] },
  },
  monument: {
    vertices: 216, sha: '717855f6af499b1a3ef4b2a7d42911e361aee58bc6f38bdb92dbeec5c1410ecd',
    collider: { kind: 'solid', c: [[0, 0, 0.85]] },
  },
  monument_s: {
    vertices: 216, sha: 'fa9a770e35f17c7ef9e893c0ffd469768112b1953fc22125ce7d166b8b82dec3',
    collider: { kind: 'solid', c: [[0, 0, 0.85]] },
  },
};

const catalog = createFurnitureCatalog(entries);
const matched = new Set();
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (name, geometry, material) => {
  if (!Object.hasOwn(legacy, name)) return;
  const { vertices, sha, collider } = legacy[name];
  assert.equal(geometry.attributes.position.count, vertices, name);
  assert.equal(geometry.index, null, name);
  const attributes = Object.values(geometry.attributes).map(attribute => [...attribute.array]);
  assert.equal(createHash('sha256').update(JSON.stringify(attributes)).digest('hex'), sha, name);
  assert.deepEqual(material, { dbl: false, tint: false }, name);
  assert.deepEqual(catalog.colliders[name], collider, name);
  assert.equal(catalog.place({ k: name }, {}), false, name + ' placement belongs to the prop system');
  matched.add(name);
});
assert.deepEqual(matched, new Set(Object.keys(legacy)));

console.log('Public space assets match all four legacy geometries, materials and colliders.');
