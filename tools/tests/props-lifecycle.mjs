import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const threeUrl = pathToFileURL(path.resolve('tools/build/node_modules/three')).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: `${threeUrl}/build/three.module.js`, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) return { url: `${threeUrl}/examples/jsm/${specifier.slice('three/addons/'.length)}`, shortCircuit: true };
    return next(specifier, context);
  },
});

const stubCtx2d = () => new Proxy({
  fillStyle: '#000', strokeStyle: '#000', font: '10px sans-serif', textAlign: 'left', textBaseline: 'top',
  lineWidth: 1, globalAlpha: 1, measureText: s => ({ width: String(s || '').length * 8 }),
  createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
}, { get: (t, p) => (p in t ? t[p] : () => {}) });

globalThis.location = { search: '?baking=off' };
globalThis.document = { createElement: () => ({ width: 256, height: 256, getContext: stubCtx2d }), getElementById: () => null, fonts: null };
const manifestJson = JSON.parse(fs.readFileSync(path.resolve('world/manifest.json'), 'utf8'));
globalThis.window = globalThis;
globalThis.requestAnimationFrame = () => 0;
globalThis.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000], far: manifestJson.far };

const THREE = await import('three');
const { proj } = await import('../../src/core.js');
const { clock: signalClock } = await import('../../src/signals.js');
signalClock.now = () => 0;   // keep signal instance colours independent of the wall clock in geometry fingerprints
const { buildProps } = await import('../../src/props.js');
const { parked } = await import('../../src/props/physics.js');

const tilesDir = path.resolve('world/tiles');
const loadTile = (i, j) => {
  const fp = path.join(tilesDir, `${i}_${j}.json`);
  return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : null;
};

const [x, z] = proj(38.1157, 13.3613);
const ti = Math.floor(x / 500), tj = Math.floor(z / 500);
const nb = [];
for (let di = -1; di <= 1; di++) {
  for (let dj = -1; dj <= 1; dj++) nb.push(di === 0 && dj === 0 ? null : loadTile(ti + di, tj + dj));
}
const tileObj = { i: ti, j: tj, k: (ti + 200) * 1000 + (tj + 200), data: loadTile(ti, tj), nb, sideZebras: [] };
assert.ok(tileObj.data, `Expected tile ${ti}_${tj}`);

function pumpSteps(api, cam, maxSteps) {
  let steps = 0;
  while (api.tileStats.queued() > 0 && steps < maxSteps) {
    const t0 = performance.now();
    while (performance.now() - t0 < 2.2) { /* pump 2ms guard */ }
    api.pump(cam);
    steps++;
  }
  return steps;
}

function tileFingerprint(scene) {
  const hash = createHash('sha256');
  for (const group of scene.children) for (const mesh of group.children) {
    hash.update(`${mesh.name}|${mesh.userData.kind || ''}|${mesh.count || 0}|`);
    if (mesh.isInstancedMesh) {
      hash.update(Buffer.from(mesh.instanceMatrix.array.buffer, mesh.instanceMatrix.array.byteOffset, mesh.count * 16 * 4));
      if (mesh.instanceColor) hash.update(Buffer.from(mesh.instanceColor.array.buffer, mesh.instanceColor.array.byteOffset, mesh.count * 3 * 4));
    } else {
      for (const attribute of Object.values(mesh.geometry?.attributes || {})) {
        hash.update(Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength));
      }
    }
  }
  return hash.digest('hex');
}

// 1. Mid-generation cancellation must leave zero orphan meshes or queued jobs
{
  const scene = new THREE.Scene();
  let onTile = null;
  const api = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  const baseChildren = scene.children.length;
  api.attachWorld({ onTile: fn => { onTile = fn; }, parkingSurfaceAt: () => false, tiles: new Map() });
  const cam = new THREE.PerspectiveCamera();
  cam.position.set((ti + 0.5) * 500, 10, (tj + 0.5) * 500);

  onTile('full', tileObj);
  assert.equal(api.tileStats.queued(), 1);
  pumpSteps(api, cam, 2);
  onTile('drop', tileObj);
  assert.equal(api.tileStats.queued(), 0, 'Dropped mid-build tile must leave queue empty');
  assert.equal(scene.children.length, baseChildren, 'Dropped mid-build tile must remove group from scene');
  api.detach();
}

// 2. Full build -> drop -> reload must preserve identical instance count and triangles
{
  const scene = new THREE.Scene();
  let onTile = null;
  const api = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  const baseChildren = scene.children.length;
  api.attachWorld({ onTile: fn => { onTile = fn; }, parkingSurfaceAt: () => false, tiles: new Map() });
  const cam = new THREE.PerspectiveCamera();
  cam.position.set((ti + 0.5) * 500, 10, (tj + 0.5) * 500);

  onTile('full', tileObj);
  pumpSteps(api, cam, 2000);
  const firstInstances = api.tileStats.instances;
  const firstTris = api.tileStats.tris;
  const firstFingerprint = tileFingerprint(scene);
  assert.equal(firstFingerprint, '2a1d7e04369e6443e1d0cdc5485d202f1b4f0dc2fe034e49ded997eda1ac52c6', 'Generated instance transforms and colors must match the captured tile output');
  assert.ok(firstInstances > 100 && scene.children.length === baseChildren + 1);

  onTile('drop', tileObj);
  assert.equal(scene.children.length, baseChildren);

  onTile('full', tileObj);
  pumpSteps(api, cam, 2000);
  assert.equal(api.tileStats.instances, firstInstances * 2, 'Reloaded tile must produce identical instance count');
  assert.equal(api.tileStats.tris, firstTris * 2, 'Reloaded tile must produce identical triangle count');
  assert.equal(tileFingerprint(scene), firstFingerprint, 'Reloaded tile must preserve exact instance transforms and colors');
  assert.equal(scene.children.length, baseChildren + 1);
  api.detach();
}

// 3. Dense mapped-lamp tile must preserve generated props after proximity indexing.
{
  const i = -2, j = -5, data = loadTile(i, j), nb = [];
  assert.ok(data, `Expected dense lamp tile ${i}_${j}`);
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) nb.push(di === 0 && dj === 0 ? null : loadTile(i + di, j + dj));
  }
  const tile = { i, j, k: (i + 200) * 1000 + (j + 200), data, nb, sideZebras: [] };
  const scene = new THREE.Scene();
  let onTile = null;
  const api = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  api.attachWorld({ onTile: fn => { onTile = fn; }, parkingSurfaceAt: () => false, tiles: new Map() });
  const cam = new THREE.PerspectiveCamera();
  cam.position.set((i + 0.5) * 500, 10, (j + 0.5) * 500);
  onTile('full', tile);
  pumpSteps(api, cam, 4000);
  assert.equal(api.tileStats.instances, 240);
  assert.equal(api.tileStats.tris, 167217);
  assert.equal(api.tileStats.built, 1, 'Dense mapped-lamp tile must finish building');
  assert.equal(tileFingerprint(scene), '3f2b8c1813c69f4d4a8f384bf0cd3893006d6bc7d8c65cdb40809cce5f7cadfc', 'Dense mapped-lamp tile output must remain deterministic');
  api.detach();
}

// Render hooks may share a scene and owners can detach in either order.
{
  const scene = new THREE.Scene();
  let baseCalls = 0;
  scene.onBeforeRender = () => { baseCalls++; };
  const original = scene.onBeforeRender;
  const first = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  const second = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  first.detach();
  scene.onBeforeRender(null, scene, new THREE.PerspectiveCamera());
  assert.equal(baseCalls, 1);
  second.detach();
  assert.equal(scene.onBeforeRender, original, 'The last owner restores the original hook even when an older owner detached first');
}

// Real pack decoding and shared leases survive one owner and are released by the last.
{
  const { serializeGeometry } = await import('../../src/baking/pdg-format.js');
  const { prefetchRuntimeAssets, disposeBakedRuntime } = await import('../../src/baking/baking-runtime.js');
  const geometryBytes = serializeGeometry(new THREE.BoxGeometry());
  const toc = new TextEncoder().encode(JSON.stringify([{ id: 'aleppo.lod2', len: geometryBytes.byteLength }]));
  const offset = 8 + ((toc.length + 3) & ~3);
  const pack = new ArrayBuffer(offset + ((geometryBytes.byteLength + 3) & ~3));
  const view = new DataView(pack);
  view.setUint32(0, 0x31504450, true); view.setUint32(4, toc.length, true);
  new Uint8Array(pack, 8, toc.length).set(toc);
  new Uint8Array(pack, offset, geometryBytes.byteLength).set(new Uint8Array(geometryBytes));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => pack });
  location.search = '';
  for (let cycle = 0; cycle < 3; cycle++) {
    const first = buildProps({ scene: new THREE.Scene(), raisedMask: () => false, CURB: 0.14 });
    const second = buildProps({ scene: new THREE.Scene(), raisedMask: () => false, CURB: 0.14 });
    const result = await prefetchRuntimeAssets({ THREE });
    assert.equal(result.lods, 1);
    assert.equal(disposeBakedRuntime(), false, 'Live owners pin their adopted geometry');
    first.detach();
    assert.equal(disposeBakedRuntime(), false, 'The remaining owner keeps the geometry alive');
    second.detach(); second.detach();
    const restarted = buildProps({ scene: new THREE.Scene(), raisedMask: () => false, CURB: 0.14 });
    await prefetchRuntimeAssets({ THREE });
    assert.equal(disposeBakedRuntime(), false, 'A restarted owner adopts cached geometry again');
    restarted.detach();
    assert.equal(disposeBakedRuntime(), true, 'The last owner releases the catalog leases');
  }
  location.search = '?baking=off';
  globalThis.fetch = originalFetch;
}

// 4. Reattaching the streamer must unsubscribe old events and cancel its tile jobs.
{
  const scene = new THREE.Scene();
  const originalRender = scene.onBeforeRender;
  const api = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  const baseChildren = scene.children.length;
  const pools = [...scene.children];
  let geometryDisposals = 0, materialDisposals = 0;
  for (const pool of pools) {
    pool.geometry.addEventListener('dispose', () => geometryDisposals++);
    pool.material.addEventListener('dispose', () => materialDisposals++);
  }
  let oldListener, oldDriveListener, newListener;
  const oldWorld = { onTile(fn) { oldListener = fn; return () => { oldListener = null; }; }, onDriveTile(fn) { oldDriveListener = fn; return () => { oldDriveListener = null; }; }, parkingSurfaceAt: () => false, tiles: new Map() };
  const newWorld = { onTile(fn) { newListener = fn; return () => { newListener = null; }; }, parkingSurfaceAt: () => false, tiles: new Map() };
  api.attachWorld(oldWorld);
  const staleListener = oldListener;
  const staleDriveListener = oldDriveListener;
  oldListener('full', tileObj);
  assert.equal(api.tileStats.queued(), 1);
  api.attachWorld(newWorld);
  assert.equal(oldListener, null, 'Replaced streamer must be unsubscribed');
  assert.equal(oldDriveListener, null, 'Replaced drive streamer must be unsubscribed');
  assert.equal(api.tileStats.queued(), 0, 'Replaced streamer jobs must be canceled');
  assert.equal(scene.children.length, baseChildren, 'Canceled streamer groups must be removed');
  staleListener('full', tileObj);
  staleDriveListener('drive', tileObj);
  assert.equal(api.tileStats.queued(), 0, 'Queued events from a replaced streamer must be ignored');
  api.attachWorld(newWorld);
  assert.equal(api.tileStats.queued(), 0, 'Attaching the same streamer must be idempotent');
  newListener('full', tileObj);
  assert.equal(api.tileStats.queued(), 1, 'Current streamer events must still be handled');
  const detachedListener = newListener;
  api.attachWorld(null);
  assert.equal(newListener, null, 'Detaching the streamer must unsubscribe its listener');
  assert.equal(api.tileStats.queued(), 0, 'Detaching the streamer must cancel its jobs');
  detachedListener('full', tileObj);
  assert.equal(api.tileStats.queued(), 0, 'Queued events after detachment must be ignored');
  api.attachWorld(oldWorld);
  staleListener('full', tileObj);
  assert.equal(api.tileStats.queued(), 0, 'Events from an earlier attachment must stay stale after reattaching the same streamer');
  oldListener('full', tileObj);
  assert.equal(api.tileStats.queued(), 1, 'A fresh attachment must accept its own events');
  const finalListener = oldListener;
  api.detach(); api.detach();
  assert.equal(api.tileStats.queued(), 0, 'Detachment cancels active work');
  assert.equal(scene.children.length, 0, 'Detachment removes owned physics pools');
  assert.equal(geometryDisposals, pools.length, 'Pool geometry is released once');
  assert.equal(materialDisposals, pools.length, 'Pool materials are released once');
  assert.equal(scene.onBeforeRender, originalRender, 'Detachment restores the previous render hook');
  finalListener('full', tileObj);
  api.attachWorld(oldWorld);
  assert.equal(api.tileStats.queued(), 0, 'Detached props reject later work');
  const restarted = buildProps({ scene, raisedMask: () => false, CURB: 0.14 });
  assert.equal(scene.children.length, baseChildren, 'A fresh instance can rebuild its pools');
  restarted.detach();
  assert.equal(scene.children.length, 0, 'Reinitialized pools can also be detached');
}

// Releasing an older physics owner must not replace a newer owner's bindings.
{
  const first = buildProps({ scene: new THREE.Scene(), raisedMask: () => false, CURB: 0.14 });
  const second = buildProps({ scene: new THREE.Scene(), raisedMask: () => false, CURB: 0.14 });
  const currentNear = parked.near;
  first.detach();
  assert.equal(parked.near, currentNear, 'An older owner must not clear the current parked binding');
  second.detach();
  assert.notEqual(parked.near, currentNear, 'The last owner clears its parked binding');
}

console.log('props-lifecycle: cancellation, reload determinism, and dense-tile output budgets verified.');
