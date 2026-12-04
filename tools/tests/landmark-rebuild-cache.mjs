import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock } from 'node:test';

registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three') return next(new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href, context);
  return next(specifier, context);
} });
const THREE = await import('three');
const { buildWithLandmarkSnapshot, clearLandmarkRebuilds } = await import('../../src/landmarks/rebuild-cache.js');

let now = 0, builds = 0, height = 12, failedAttachment = false, releases = 0;
const clock = mock.method(performance, 'now', () => now);
mock.timers.enable({ apis: ['setTimeout'] });
const owner = {}, definition = {}, footprint = [0, 0, 1, 0], otherWorld = {};
const terrain = (x, z) => x + z + height;
function attach(root, key, geometry) {
  if (failedAttachment && key === 'bronze') throw Error('unavailable material');
  const mesh = new THREE.Mesh(geometry);
  mesh.name = 'landmarks-' + key;
  mesh.userData.releaseMaterial = () => { releases++; mesh.material.dispose(); };
  root.add(mesh);
}
function visit(id = definition, world = owner, elapsed = 12) {
  const root = new THREE.Group();
  const triangles = buildWithLandmarkSnapshot(world, id, footprint, root, terrain, sample => {
    builds++; now += elapsed;
    for (const key of ['ashlar', 'bronze']) {
      const geometry = new THREE.BoxGeometry(1, 1, 1);
      geometry.translate(0, sample(0, 2), 0);
      const mesh = new THREE.Mesh(geometry);
      mesh.name = 'landmarks-' + key;
      root.add(mesh);
    }
    return { ashlar: 12, bronze: 12 };
  }, attach);
  assert.deepEqual(triangles, { ashlar: 12, bronze: 12 });
  assert.equal(root.children.length, 2, 'partial restores cannot leave duplicate meshes');
  return root;
}

try {
  const first = visit(), warm = visit();
  assert.equal(builds, 1);
  for (const [i, mesh] of first.children.entries()) {
    const restored = warm.children[i].geometry;
    assert.deepEqual(mesh.geometry.index.array, restored.index.array);
    for (const [key, a] of Object.entries(mesh.geometry.attributes)) assert.deepEqual(a.array, restored.attributes[key].array);
  }
  const originalX = warm.children[0].geometry.attributes.position.getX(0);
  warm.children[0].geometry.attributes.position.setX(0, -100);
  assert.equal(visit().children[0].geometry.attributes.position.getX(0), originalX, 'exclusive decoded attributes');
  height++; visit();
  assert.equal(builds, 2, 'changed terrain invalidates the snapshot');
  footprint[2]++; visit();
  assert.equal(builds, 3, 'changed footprint invalidates the snapshot');
  failedAttachment = true; visit(); failedAttachment = false;
  assert.equal(builds, 4);
  assert.equal(releases, 1, 'a failed restore releases its partial material lease');
  visit(definition, otherWorld);
  assert.equal(builds, 5, 'independent worlds own independent snapshots');
  for (let i = 0; i < 3; i++) visit({});
  visit();
  assert.equal(builds, 9, 'the fourth asset evicts the oldest entry');
  clearLandmarkRebuilds(owner);
  visit();
  assert.equal(builds, 10, 'world teardown releases snapshots');
  const cheap = {};
  visit(cheap, owner, 1); visit(cheap, owner, 1);
  assert.equal(builds, 12, 'fast builds do not occupy snapshot slots');
  mock.timers.tick(4 * 60000); visit();
  assert.equal(builds, 12, 'idle lifetime has not elapsed');
  mock.timers.tick(4 * 60000); visit();
  assert.equal(builds, 12, 'a successful restore renews the idle lifetime');
  mock.timers.tick(5 * 60000 + 1); visit();
  assert.equal(builds, 13, 'idle geometry expires even with no other cache traffic');
} finally {
  clock.mock.restore(); clearLandmarkRebuilds(owner); clearLandmarkRebuilds(otherWorld);
  mock.timers.reset();
}
console.log('Streamed landmark snapshots preserve geometry, terrain, ownership, eviction and fallback.');
