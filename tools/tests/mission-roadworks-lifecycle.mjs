import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    return next(specifier, context);
  },
});

globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 0, 0] } };
globalThis.requestAnimationFrame = () => 0;
globalThis.location = { search: "", protocol: "http:" };
globalThis.document = {
  createElement() {
    const ctx = new Proxy({}, { get: (target, key) => target[key] ?? (() => {}) });
    return { width: 0, height: 0, getContext: () => ctx };
  },
};

const { default: setup, closeRoadAt } = await import('../../src/job-roadworks.js');

const edge = {
  id: 0, a: 0, b: 1, dx: 0, dz: 1, rx: 1, rz: 0, len: 100, w: 12, rev: -1,
  dead: false, ped: false, transit: true, alive: true, veh: [],
};
let currentEdge = edge;
const carTraffic = { hide: false, route: [edge] }, preHiddenTraffic = { hide: true, route: [edge] };
edge.veh.push(carTraffic, preHiddenTraffic);
const graph = {
  EDGES: [edge], NX: [0, 0], NZ: [-50, 50], NDEG: [3, 3], NOUT: [[edge], []],
  alive: [new Uint8Array([1]), new Uint8Array([1]), new Uint8Array([1]), new Uint8Array([1])],
  eachEdgeNear(_x, _z, _radius, visit) { visit(edge); },
  edgeFor(_x, _z, _dx, _dz, _radius, out) { out.e = currentEdge; out.t = 50; return true; },
  tileLoaded: () => true,
  recomputeAlive() { this.recomputed = (this.recomputed || 0) + 1; },
};
const wallSegments = [];
const wallBuckets = new Map();
const wallCell = 20;
const wallKey = (x, z) => `${x},${z}`;
const walls2d = {
  addSeg(segment, x0, z0, x1, z1, keys) {
    wallSegments.push(segment);
    const minX = Math.floor(Math.min(x0, x1) / wallCell), maxX = Math.floor(Math.max(x0, x1) / wallCell);
    const minZ = Math.floor(Math.min(z0, z1) / wallCell), maxZ = Math.floor(Math.max(z0, z1) / wallCell);
    for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
      const key = wallKey(x, z), bucket = wallBuckets.get(key) || [];
      bucket.push(segment); wallBuckets.set(key, bucket); keys.add(key);
    }
  },
  removeSegments(segments, keys) {
    for (const key of keys) {
      const bucket = wallBuckets.get(key);
      if (!bucket) continue;
      for (let i = bucket.length - 1; i >= 0; i--) if (segments.has(bucket[i])) {
        bucket[i] = bucket[bucket.length - 1]; bucket.pop();
      }
      if (!bucket.length) wallBuckets.delete(key);
    }
    for (let i = wallSegments.length - 1; i >= 0; i--) if (segments.has(wallSegments[i])) wallSegments.splice(i, 1);
  },
  query(x0, z0, x1, z1, visit) {
    for (const segment of wallSegments) {
      if (Math.max(segment[0], segment[2]) >= x0 && Math.min(segment[0], segment[2]) <= x1
        && Math.max(segment[1], segment[3]) >= z0 && Math.min(segment[1], segment[3]) <= z1) visit(segment);
    }
  },
};
// Two long walls, one on each side of the road, are enough for the wall-to-wall closure test.
walls2d.addSeg([-6, -40, -6, 40], -6, -40, -6, 40, new Set());
walls2d.addSeg([6, -40, 6, 40], 6, -40, 6, 40, new Set());
const sceneItems = new Set();
const scene = { add: (...items) => items.forEach(item => sceneItems.add(item)), remove: (...items) => items.forEach(item => sceneItems.delete(item)) };
const spawned = [], removed = [];
let nextPed = 0;
const X = {
  car: { x: 0, z: 0, th: 0, vx: 0, vz: 0, flying: false, floats: false }, scene,
  camera: {}, traffic: { debug: { G: graph }, vehicles: [carTraffic, preHiddenTraffic] }, walls2d,
  groundAt: () => 0, pedestrians: {
    spawnScripted: () => { const id = ++nextPed; spawned.push(id); return id; },
    face() {}, remove: id => removed.push(id),
  },
  guide: { has: () => false, route: () => [], replan() {} }, params: new URLSearchParams('debug'),
  kinds: {}, slots: [], vendors: [], lang: () => 'en', isNight: () => false,
  snapRoad: () => ({ x: 0, z: 0, dx: 0, dz: 1, w: 12, d: 0 }),
};

setup(X);
assert.ok(X.kinds.roadworks?.dispose, 'the encounter exposes terminal teardown to its dispatcher');
assert.equal(typeof X.roadworks.closeRoadAt, 'function', 'the shared Festino helper API remains available');
assert.notEqual(X.roadworks.closeRoadAt, closeRoadAt, 'the exposed helper is bound to this setup instance');
const first = closeRoadAt(0, 0, { seconds: 60 });
assert.ok(first?.alive(), 'a valid closure opens a site');
assert.equal(wallSegments.length, 4, 'two site barriers are registered alongside the two street walls');
assert.equal(edge.ped, true);
assert.equal(edge.transit, false);
assert.deepEqual([...graph.alive].map(a => a[0]), [0, 0, 0, 0]);
assert.equal(carTraffic.hide, true);
assert.equal(preHiddenTraffic.hide, true);
assert.equal(spawned.length, 2, 'workers are spawned when the site is within fine ground range');

const reloadedEdge = { ...edge, id: 0, dead: false, ped: false, transit: true, alive: true, veh: [] };
const reloadedTraffic = { hide: false, route: [reloadedEdge] };
reloadedEdge.veh.push(reloadedTraffic);
edge.dead = true;
currentEdge = reloadedEdge;
graph.EDGES[0] = reloadedEdge;
graph.NOUT[0] = [reloadedEdge];
graph.alive = [0, 1, 2, 3].map(() => new Uint8Array([1]));
X.traffic.vehicles.push(reloadedTraffic);
X.kinds.roadworks.tick(0.5);
assert.equal(edge.ped, true, 'the dropped edge is no longer mutated');
assert.equal(reloadedEdge.ped, true, 'the closure transfers to a reloaded graph edge');
assert.equal(reloadedEdge.transit, false);
assert.deepEqual([...graph.alive].map(a => a[0]), [0, 0, 0, 0]);
assert.equal(reloadedTraffic.hide, true, 'traffic on the reloaded edge receives a pending despawn request');

const overlapping = closeRoadAt(0, 0, { seconds: 60 });
assert.ok(overlapping?.alive(), 'a second closure can share the same graph edge');
first.remove();
assert.equal(first.alive(), false);
assert.ok(overlapping.alive());
assert.equal(reloadedEdge.ped, true, 'removing one owner keeps the shared street closed');
assert.equal(reloadedEdge.transit, false);
assert.deepEqual([...graph.alive].map(a => a[0]), [0, 0, 0, 0]);
assert.equal(carTraffic.hide, true, 'hide remains a pending traffic despawn after the closure is removed');
assert.equal(wallSegments.length, 4, 'removing one owner leaves the other barriers in place');
assert.equal(spawned.length, 4);

const disposed = new Map();
const watch = resource => resource.addEventListener('dispose', () => disposed.set(resource, (disposed.get(resource) || 0) + 1));
const poolSlots = [...X.roadworks.pool];
for (const slot of poolSlots) { watch(slot.mesh.geometry); watch(slot.lampMesh.geometry); }
watch(poolSlots[0].mesh.material); watch(poolSlots[0].lampMesh.material); watch(poolSlots[0].mesh.material.map);

assert.equal(X.roadworks.stop(), true, 'ordinary stop clears active sites');
assert.equal(first.alive(), false);
first.remove();
assert.equal(wallSegments.length, 2, 'ordinary stop removes only the site barriers');
assert.equal(reloadedEdge.ped, false);
assert.equal(reloadedEdge.transit, true);
assert.deepEqual([...graph.alive].map(a => a[0]), [1, 1, 1, 1]);
assert.equal(reloadedTraffic.hide, true, 'the closure leaves traffic hide flags as pending despawn requests');
assert.equal(preHiddenTraffic.hide, true, 'pre-existing traffic visibility is preserved');
assert.deepEqual(removed, spawned, 'ordinary stop removes every site worker');
assert.equal(disposed.size, 0, 'ordinary stop retains pooled GPU resources for restart');

const restarted = closeRoadAt(0, 0, { seconds: 60 });
assert.ok(restarted?.alive(), 'the encounter can restart after ordinary stop');
const staleApi = X.roadworks;
assert.equal(X.kinds.roadworks.dispose(), true, 'terminal dispose releases active sites and pooled resources');
assert.equal(restarted.alive(), false);
assert.equal(wallSegments.length, 2);
assert.deepEqual(removed, spawned, 'terminal dispose removes workers from the restarted site');
assert.equal(sceneItems.size, 0, 'terminal dispose removes every pooled mesh from the scene');
assert.deepEqual([...disposed.values()].sort(), [1, 1, 1, 1, 1, 1, 1], 'each owned GPU resource is disposed exactly once');
assert.equal(closeRoadAt(0, 0, { seconds: 60 }), null, 'the module API no longer points at a disposed instance');
assert.equal(staleApi.close(0, 0, { seconds: 60 }), null, 'captured helper APIs cannot reopen disposed resources');
assert.equal(X.roadworks, undefined);
assert.equal(window.__works, undefined);
assert.equal(X.kinds.roadworks.tick(1), undefined, 'late dispatcher ticks after disposal are harmless');
assert.equal(X.kinds.roadworks.dispose(), false, 'terminal dispose is idempotent');
assert.deepEqual([...disposed.values()].sort(), [1, 1, 1, 1, 1, 1, 1]);

console.log('Roadworks stop/dispose tests passed: wall and traffic restoration, worker cleanup, restart, pooled GPU disposal and idempotence.');
