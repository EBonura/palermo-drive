import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createMaterialRegistry } from '../../src/texture-engine.js';

if (!vm.SourceTextModule) {
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', process.argv[1]], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}

const requests = [], fetches = [], timers = new Map();
let nextTimer = 0;
const context = vm.createContext({
  URLSearchParams, DOMException, ArrayBuffer, DataView, Uint8Array, TextDecoder, performance, console,
  fetch(url) { return new Promise(resolve => fetches.push({ url, resolve })); },
  setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); },
});
class Loader {
  constructor() { this.workerConfig = { etc2Supported: true }; }
  setTranscoderPath() { return this; }
  setWorkerLimit() { return this; }
  detectSupport() { return this; }
  dispose() {}
  loadAsync(url) {
    return new Promise((resolve, reject) => requests.push({ url, resolve, reject }));
  }
}
const synthetic = (names, values) => new vm.SyntheticModule(names, function () {
  for (const name of names) this.setExport(name, values[name]);
}, { context });
const loader = synthetic(['KTX2Loader'], { KTX2Loader: Loader });
await loader.link(() => {});
await loader.evaluate();
const source = fs.readFileSync(new URL('../../src/baking/baking-runtime.js', import.meta.url), 'utf8');
const runtime = new vm.SourceTextModule(source, {
  context,
  importModuleDynamically: async () => loader,
});
await runtime.link(specifier => specifier.endsWith('pdg-format.js')
  ? synthetic(['deserializeGeometry'], { deserializeGeometry() { return texture(); } })
  : specifier.endsWith('texture-engine.js')
    ? synthetic(['createMaterialRegistry'], { createMaterialRegistry })
    : synthetic(['deserializeTexture'], { deserializeTexture() {} }));
await runtime.evaluate();
const api = runtime.namespace;
api.setBakingRenderer({});
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const texture = () => ({ mipmaps: [], image: {}, source: {}, dispose() { this.disposed = true; this.disposeCalls = (this.disposeCalls || 0) + 1; } });

const a = api.acquireBakedKtx2Texture('/baking', 'shared.ktx2', { anisotropy: 4 });
const b = api.acquireBakedKtx2Texture('/baking', 'shared.ktx2', { anisotropy: 4 });
const c = api.acquireBakedKtx2Texture('/baking', 'shared.ktx2', { anisotropy: 8 });
await flush();
assert.equal(requests.length, 2, 'identical requests coalesce; different samplers do not');
const first = texture(), second = texture();
requests[0].resolve(first); requests[1].resolve(second);
assert.equal(await a, first); assert.equal(await b, first); assert.equal(await c, second);
assert.equal(first.anisotropy, 4); assert.equal(second.anisotropy, 8);
const firstOwner = api.leaseBakedKtx2Texture(first);
const secondOwner = api.leaseBakedKtx2Texture(first);
assert.ok(firstOwner && secondOwner);

const timeout = api.acquireBakedKtx2Texture('/baking', 'late.ktx2');
await flush();
assert.equal(requests.length, 3);
for (const callback of [...timers.values()]) callback();
assert.equal(await timeout, null);
const late = texture(); requests[2].resolve(late); await flush();
assert.equal(late.disposed, true, 'a texture returned after timeout is disposed');

const old = api.acquireBakedKtx2Texture('/baking', 'epoch.ktx2');
await flush();
assert.equal(api.disposeBakedRuntime(), false, 'reset refuses to invalidate active owners');
assert.equal(first.disposed, undefined);
assert.equal(second.disposed, undefined, 'a refused reset leaves the entire runtime intact');
assert.equal(await api.acquireBakedKtx2Texture('/baking', 'shared.ktx2', { anisotropy: 4 }), first,
  'the refused reset keeps the shared cache available');
const pending = api.acquireBakedKtx2Texture('/baking', 'pending.ktx2');
await flush();
assert.equal(api.disposeBakedRuntime(), false);
const pendingTexture = texture();
requests.find(request => request.url.endsWith('/pending.ktx2')).resolve(pendingTexture);
assert.equal(await pending, pendingTexture, 'refused reset leaves in-flight loads untouched');
firstOwner.release(); firstOwner.release();
assert.equal(first.disposed, undefined);
assert.equal(api.disposeBakedRuntime(), false, 'one remaining owner still blocks reset');
secondOwner.release(); secondOwner.release();
assert.equal(api.disposeBakedRuntime(), true, 'reset succeeds after the final owner releases');
assert.equal(first.disposed, true, 'the now-unowned texture is disposed on reset');
assert.equal(second.disposed, true, 'other cached textures are disposed on reset');
assert.equal(first.disposeCalls, 1, 'release tokens are idempotent');
const fresh = api.acquireBakedKtx2Texture('/baking', 'epoch.ktx2');
await flush();
const oldTexture = texture(); requests.filter(request => request.url.endsWith('/epoch.ktx2'))[0].resolve(oldTexture); await old; await flush();
const joined = api.acquireBakedKtx2Texture('/baking', 'epoch.ktx2');
await flush();
assert.equal(requests.filter(request => request.url.endsWith('/epoch.ktx2')).length, 2, 'old completion must not delete the new in-flight request');
const freshTexture = texture(); requests.filter(request => request.url.endsWith('/epoch.ktx2'))[1].resolve(freshTexture);
assert.equal(await fresh, freshTexture); assert.equal(await joined, freshTexture);
assert.equal(oldTexture.disposed, true, 'old-epoch texture is disposed');
const controller = new AbortController();
const cancelled = api.acquireBakedKtx2Texture('/baking', 'independent.ktx2', { signal: controller.signal });
const remaining = api.acquireBakedKtx2Texture('/baking', 'independent.ktx2');
await flush();
controller.abort();
await assert.rejects(cancelled, error => error.name === 'AbortError');
const shared = texture(); requests.find(request => request.url.endsWith('/independent.ktx2')).resolve(shared);
assert.equal(await remaining, shared, 'cancelling one subscriber does not cancel the other');
const sharedOwner = api.leaseBakedKtx2Texture(shared);
assert.ok(sharedOwner);
assert.equal(api.disposeBakedRuntime(), false);
assert.equal(shared.disposed, undefined, 'the cancelled subscriber did not invalidate the remaining lease');
sharedOwner.release(); sharedOwner.release();
assert.equal(api.disposeBakedRuntime(), true);
assert.equal(shared.disposed, true, 'the cancelled subscriber did not create an extra lease');
const alreadyAborted = new AbortController(); alreadyAborted.abort();
await assert.rejects(api.acquireBakedKtx2Texture('/baking', 'never.ktx2', { signal: alreadyAborted.signal }), error => error.name === 'AbortError');
assert.equal(requests.length, 7, 'an already-cancelled subscriber does not start a load');
assert.equal(api.disposeBakedRuntime(), true);

const geometryPromise = api.acquireBakedGeometry('/baking', 'owned', {});
await flush();
fetches[0].resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
const ownedGeometry = await geometryPromise;
const firstGeometryOwner = api.leaseBakedGeometry(ownedGeometry);
assert.ok(firstGeometryOwner);
firstGeometryOwner.release(); firstGeometryOwner.release();
assert.equal(ownedGeometry.disposed, undefined, 'an extra owner release cannot consume the cache lease');
const geometryOwner = api.leaseBakedGeometry(ownedGeometry);
const secondGeometryOwner = api.leaseBakedGeometry(ownedGeometry);
assert.ok(geometryOwner && secondGeometryOwner);
for (let i = 0; i < 3; i++) {
  assert.equal(api.disposeBakedRuntime(), false, 'mesh owners block reset');
  assert.equal(await api.acquireBakedGeometry('/baking', 'owned', {}), ownedGeometry,
    'a refused reset reuses the active geometry instead of creating another generation');
}
assert.equal(fetches.length, 1, 'repeated refused resets do not re-fetch active geometry');
assert.equal(ownedGeometry.disposed, undefined, 'reset preserves geometry still used by a mesh owner');
geometryOwner.release(); geometryOwner.release();
assert.equal(ownedGeometry.disposed, undefined, 'duplicate release does not invalidate another mesh owner');
secondGeometryOwner.release(); secondGeometryOwner.release();
assert.equal(api.disposeBakedRuntime(), true, 'reset succeeds after both mesh owners release');
assert.equal(ownedGeometry.disposed, true, 'retired geometry is disposed after its last owner releases it');
assert.equal(ownedGeometry.disposeCalls, 1, 'geometry release tokens do not double-dispose');

const oldGeometry = api.acquireBakedGeometry('/baking', 'late', {});
await flush(); api.disposeBakedRuntime();
const nextGeometry = api.acquireBakedGeometry('/baking', 'late', {});
await flush();
fetches[1].resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
assert.equal(await oldGeometry, null, 'old geometry requests cannot populate a new runtime epoch');
const joinedGeometry = api.acquireBakedGeometry('/baking', 'late', {});
assert.equal(fetches.length, 3, 'old completion leaves the new in-flight geometry request intact');
fetches[2].resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
assert.equal(await nextGeometry, await joinedGeometry);
api.disposeBakedRuntime();
let pinned, pinnedLease;
for (let i = 0; i < 129; i++) {
  const pending = api.acquireBakedGeometry('/baking', `eviction-${i}`, {});
  await flush();
  fetches.at(-1).resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  const current = await pending;
  if (i === 0) { pinned = current; pinnedLease = api.leaseBakedGeometry(pinned); assert.ok(pinnedLease); }
}
assert.equal(pinned.disposed, undefined, 'LRU eviction keeps a geometry referenced by a mesh owner');
const secondPinnedLease = api.leaseBakedGeometry(pinned);
assert.ok(secondPinnedLease, 'an owner can share an evicted resource still in use');
pinnedLease.release(); pinnedLease.release();
assert.equal(pinned.disposed, undefined, 'the second owner remains protected');
secondPinnedLease.release(); secondPinnedLease.release();
assert.equal(pinned.disposed, true, 'evicted geometry is disposed after its last owner releases it');
api.disposeBakedRuntime();

// Exercise the real prefetch path: an app owner keeps its adopted model across
// repeated refused resets and no second generation is fetched or installed.
const toc = new TextEncoder().encode(JSON.stringify([{ id: 'pine.lod2', len: 4 }]));
const paddedToc = (toc.length + 3) & ~3;
const pack = new ArrayBuffer(8 + paddedToc + 4);
const packHeader = new DataView(pack);
packHeader.setUint32(0, 0x31504450, true);
packHeader.setUint32(4, toc.length, true);
new Uint8Array(pack, 8, toc.length).set(toc);
let model, modelLease, installs = 0;
const prefetch = api.prefetchRuntimeAssets({ THREE: {}, onPropModel(id, geometry, lod) {
  assert.equal(id, 'pine'); assert.equal(lod, 'lod2');
  installs++; model = geometry; modelLease = api.leaseBakedGeometry(geometry);
} });
const observed = [];
const concurrent = api.prefetchRuntimeAssets({ THREE: {}, onPropModel(id, geometry, lod) { observed.push([id, geometry, lod]); } });
const cancelledController = new AbortController(), cancelledModels = [];
const cancelledPrefetch = api.prefetchRuntimeAssets({ THREE: {}, signal: cancelledController.signal, onPropModel(...args) { cancelledModels.push(args); } });
cancelledController.abort();
await assert.rejects(cancelledPrefetch, { name: 'AbortError' });
await flush();
const packRequest = fetches.at(-1);
assert.ok(packRequest.url.endsWith('/pack-proto/vegetation-lod.pdp'));
packRequest.resolve({ ok: true, arrayBuffer: async () => pack });
assert.equal((await prefetch).lods, 1);
assert.equal((await concurrent).lods, 1);
assert.ok(modelLease);
assert.deepEqual(observed, [['pine', model, 'lod2']], 'concurrent subscribers receive the shared result');
assert.deepEqual(cancelledModels, [], 'detached subscribers do not receive late models');
const lateModels = [];
await api.prefetchRuntimeAssets({ THREE: {}, onPropModel(id, geometry, lod) { lateModels.push([id, geometry, lod]); } });
assert.deepEqual(lateModels, [['pine', model, 'lod2']], 'a reinitialized consumer receives cached models');
const afterPrefetch = fetches.length;
for (let i = 0; i < 4; i++) {
  assert.equal(api.disposeBakedRuntime(), false);
  assert.equal((await api.prefetchRuntimeAssets({ THREE: {} })).lods, 1);
  assert.equal(model.disposed, undefined);
}
assert.equal(fetches.length, afterPrefetch, 'refused resets and repeated prefetch do not fetch another generation');
assert.equal(installs, 1, 'the adopted model remains installed exactly once');
modelLease.release(); modelLease.release();
assert.equal(api.disposeBakedRuntime(), true);
assert.equal(model.disposeCalls, 1, 'the model is disposed once after its owner releases and reset succeeds');
console.log('Baked resource lifecycle: sampler identity, cancellation, leases, eviction, and repeated reset/prefetch passed.');
