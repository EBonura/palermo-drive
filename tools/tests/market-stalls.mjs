import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { assetDefinition } from '../../src/engine/assets/compiled-street.js';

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

console.log('All five market stall kinds preserve position, normal and color buffers independently for their complete meshes, frames and goods.');
