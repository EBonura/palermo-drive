import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
const dangerStub = new URL('./fixtures/friend-stop-danger-stub.mjs', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './danger.js' && context.parentURL.endsWith('/src/friend-stops.js')) return next(dangerStub.href, context);
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

globalThis.addEventListener = () => {};
globalThis.document = { documentElement: {}, body: { dataset: {} } };
globalThis.location = { search: '' };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { PALERMO_DATA: { bounds: [-1e6, -1e6, 1e6, 1e6] }, addEventListener() {} };
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
const [{ createFriendStops }, { createVenueFootprints }, THREE, places] = await Promise.all([
  import('../../src/friend-stops.js'), import('../../src/food-vendors.js'), import('three'),
  import('../../assets/missions/friend-places.json', { with: { type: 'json' } }),
]);

const [site] = places.default.CORNETTI;
const project = (lat, lon) => [(lon - 13.35) * 88000, (lat - 38.1) * 111000];
const [x, z] = project(site.lat, site.lon);
const car = { x, z, nos: 0, nosMax: 1, nosLock: false };
const scene = new THREE.Scene(), segments = new Set(), keys = new Set(), removed = [], spawned = [];
const walls2d = {
  addSeg(segment, _x0, _z0, _x1, _z1, bucketKeys) { segments.add(segment); bucketKeys?.add('cell'); keys.add('cell'); },
  removeSegments(remove, bucketKeys) { for (const segment of remove) segments.delete(segment); for (const key of bucketKeys) keys.delete(key); },
};
const footprints = createVenueFootprints(walls2d);
let actorId = 0;
const pedestrians = {
  spawnScripted(kind) { const id = ++actorId; spawned.push({ id, kind }); return id; },
  attachTo() {}, face() {}, remove(id) { removed.push(id); },
};
const marker = () => ({ color: '' });
const beacon = () => ({ u: { uAlpha: { value: 1 } }, set() {}, show() {} });
const vendorArt = { storefront: { materials: Object.fromEntries(['cream', 'marble', 'red', 'wood', 'rose2', 'fry', 'glass', 'lamp', 'iron'].map(id => [id, {}])) } };
const buildKiosk = (_options, kx, kz) => {
  footprints.add([-1, -1, 1, 1], (a, b) => [kx + a, kz + b]);
  const g = new THREE.Group(); scene.add(g);
  return { g, ring: beacon(), sx: kx, sz: kz, x: kx, z: kz, vx0: 1, vz0: 0, cid: -1,
    mkSeller: () => pedestrians.spawnScripted('vendor'), wl: (a, b) => [kx + a, kz + b],
    parts: { shutter: new THREE.Object3D(), lamp: new THREE.Object3D() } };
};
const friend = createFriendStops({
  env: { proj: project }, scene, car, game: { time: { night: 1, hour: 23.8 } }, pedestrians, walls2d, footprints,
  groundAt: () => 0, hud: { set() {}, clear() {} }, toast() {}, burst() {}, T: value => value, say() {},
  busy: () => false, speed: () => 0, driverPos: () => ({ x, y: 1, z }), makeBeacon: beacon,
  addMarker: marker, dropMarker() {}, buildKiosk, nitroTreat() {}, std: color => new THREE.MeshStandardMaterial({ color }),
  glowTex: new THREE.Texture(), vendorArt,
});

friend.update(0.1);
const built = friend.stops.filter(stop => stop.kind === 'cornetto' && stop.built);
assert.ok(built.length > 0, 'nearby cornetto kiosks build');
assert.ok(built.every(stop => stop.queue.length === 4 && stop.k.cid > 0), 'open kiosks own one seller and four queued pedestrians');
assert.equal(scene.children.length, built.length);
assert.equal(segments.size, built.length * 4);
const actorIds = built.flatMap(stop => [stop.k.cid, ...stop.queue]);

const owned = friend.dispose();
assert.ok(owned.root && owned.materials.length > 0);
assert.equal(scene.children.length, 0, 'terminal teardown removes each kiosk root from its original scene parent');
assert.equal(new Set(removed).size, removed.length, 'seller and queue actors are removed exactly once');
assert.deepEqual(new Set(removed), new Set(actorIds));
assert.equal(built.every(stop => stop.queue.length === 0 && stop.k.cid === -1), true);
assert.equal(friend.dispose(), null, 'terminal teardown is idempotent');
footprints.dispose();
assert.equal(segments.size, 0);
assert.equal(keys.size, 0);

console.log(`Friend-stop teardown passed: ${built.length} kiosks and ${actorIds.length} live actors released.`);
