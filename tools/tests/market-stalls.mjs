import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { assetDefinition } from '../../src/engine/assets/compiled-street.js';
import marketsData from '../../assets/commerce/markets.json' with { type: 'json' };

const profiles = assetDefinition('market-stalls');

const root = new URL('../../', import.meta.url);
const three = new URL('tools/build/node_modules/three/', root);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

globalThis.document = {
  documentElement: {}, getElementById: () => null,
  createElement() {
    const canvas = { width: 0, height: 0 }, gradient = () => ({ addColorStop() {} });
    const context = new Proxy({
      canvas, measureText: text => ({ width: text.length * 8 }),
      createLinearGradient: gradient, createRadialGradient: gradient,
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    }, { get: (target, key) => Reflect.has(target, key) ? target[key] : () => {} });
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 0, 0] } };
globalThis.location = { search: '' };
globalThis.requestAnimationFrame = () => 0;
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });
const { buildMarketStall } = await import('../../src/markets.js');
const THREE = await import('three');
const { createMarkets } = await import('../../src/markets.js');
const fixture = JSON.parse(readFileSync(new URL('./fixtures/market-stalls-368f079.json', import.meta.url), 'utf8'));

function fingerprints(geometry) {
  return Object.fromEntries(Object.entries(geometry.attributes).map(([name, { array, count, itemSize }]) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    return [name, [count, itemSize, createHash('sha256').update(bytes).digest('hex')]];
  }));
}

assert.deepEqual(profiles.stalls.map(({ kind }) => kind), ['fruit', 'vegetables', 'fish', 'meat', 'miscellaneous']);
for (const [index, profile] of profiles.stalls.entries()) {
  const stall = buildMarketStall(profile);
  for (const [partIndex, part] of [undefined, 'frame', 'goods'].entries()) {
    const geometry = stall.geo(part);
    assert.deepEqual(fingerprints(geometry), fixture[index][partIndex], profile.kind + ' ' + (part ?? 'complete'));
    geometry.dispose();
  }
}

const firstMarket = marketsData[0], camera = new THREE.PerspectiveCamera();
const anchor = firstMarket.s.map(s => ({ s, n: firstMarket.s.filter(q => Math.hypot(q[0] - s[0], q[1] - s[1]) < 62).length }))
  .sort((a, b) => b.n - a.n)[0].s;
camera.position.set(anchor[0], 0, anchor[1]);
const expectedVendors = Math.min(36, marketsData.reduce((n, market) => n + market.s.filter(s => Math.hypot(s[0] - camera.position.x, s[1] - camera.position.z) < 62).length, 0));
const runtimeMarkets = createMarkets({
  scene: new THREE.Scene(), camera, groundY: () => 0,
  walls2d: { addSeg() {} }, props: { throwPiece() {} },
});
let nextPed = 0;
let hour = 12;
const livePeds = new Set();
const spawned = [];
runtimeMarkets.bindPedestrians({
  night: () => ({ hour }),
  spawnScripted(kind, x, z) { const id = nextPed++; livePeds.add(id); spawned.push([kind, x, z]); return id; },
  face() {}, remove(id) { livePeds.delete(id); },
});
const vendorCount = () => runtimeMarkets.stats().reduce((n, market) => n + market.vendors, 0);
const expectedSpawns = firstMarket.s.map((s, i) => ({ s, i, d: Math.hypot(s[0] - camera.position.x, s[1] - camera.position.z) }))
  .filter(({ d }) => d < 62)
  .sort((a, b) => a.d - b.d || a.i - b.i)
  .slice(0, 36)
  .map(({ s }) => [ ['fruttivendolo', 'vendor', 'pescivendolo', 'macellaio', 'vendor2'][s[3]], s[0] - Math.sin(s[2]) * 0.78, s[1] - Math.cos(s[2]) * 0.78 ]);
runtimeMarkets.update(0.5);
assert.equal(vendorCount(), expectedVendors, 'nearby markets spawn eligible vendors under the shared cap');
assert.equal(vendorCount(), 36, 'the active vendor cap is enforced in the densest test area');
assert.equal(livePeds.size, expectedVendors, 'spawned vendors match live pedestrian slots');
assert.deepEqual(spawned, expectedSpawns, 'vendor selection and nearest-first order remain unchanged');
const candidatePoolSizes = runtimeMarkets.markets.map(market => market.vendorCandidatePool.length);
assert.ok(candidatePoolSizes.some(size => size > 0), 'vendor candidates are retained in reusable per-market pools');
camera.position.set(1e5, 0, 1e5);
runtimeMarkets.update(0.5);
assert.equal(vendorCount(), 0, 'vendors leave when every market is out of range');
assert.equal(livePeds.size, 0, 'removed vendors leave the pedestrian pool');
assert.deepEqual(runtimeMarkets.markets.map(market => market.vendorCandidatePool.length), candidatePoolSizes, 'candidate pools retain capacity when nearby candidates disappear');
camera.position.set(anchor[0], 0, anchor[1]);
runtimeMarkets.update(0.5);
assert.equal(vendorCount(), expectedVendors, 'vendors can be spawned again after leaving range');
assert.equal(livePeds.size, expectedVendors, 'respawned vendors match live pedestrian slots');
hour = 22;
runtimeMarkets.update(0.5);
assert.equal(vendorCount(), 0, 'market closing removes its active vendors');
assert.equal(livePeds.size, 0, 'market closing releases the pedestrian slots');

console.log('Market stall geometry fingerprints and vendor lifecycle limits are preserved.');
