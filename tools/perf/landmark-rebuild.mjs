// node --expose-gc tools/perf/landmark-rebuild.mjs [checkout] [landmark name]
// Emits model-only CPU times; native Canvas, asynchronous streaming and GPU work are excluded.
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const checkout = resolve(process.argv[2] ?? '.');
const load = name => import(pathToFileURL(resolve(checkout, name)).href);
const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const canvasContext = new Proxy({
  measureText: text => ({ width: text.length * 8 }),
  createLinearGradient: gradient,
  createRadialGradient: gradient,
}, { get: (target, key) => target[key] ?? noop });
globalThis.window = {};
globalThis.document = { createElement: () => ({ getContext: () => canvasContext }), getElementById: () => null };
globalThis.location = { search: '' };
globalThis.requestAnimationFrame = noop;
globalThis.dispatchEvent = noop;
await load('palermo-data.js');
const { hooks } = await load('src/core.js');
hooks.ground = (x, z) => 12 + x / 1024 - z / 2048;
const { CENTRO_LANDMARKS } = await load('src/landmarks.js');
const { CITY_LANDMARKS } = await load('src/landmarks-city.js');
const selected = process.argv[3] ? [process.argv[3]] : ['Teatro Massimo', 'Fontana Pretoria', 'San Cataldo'];
const descriptors = [...CENTRO_LANDMARKS, ...CITY_LANDMARKS];
const results = [];
for (const name of selected) {
  const descriptor = descriptors.find(site => site.name === name);
  if (!descriptor) throw new RangeError('Unknown landmark ' + name);
  const owner = { skip: new Set() }, durations = [];
  let geometry;
  for (let visit = 0; visit < 7; visit++) {
    global.gc?.();
    const start = performance.now();
    const group = descriptor.build(owner);
    durations.push(performance.now() - start);
    if (!group?.children.length) throw new Error('Empty model ' + name);
    const meshes = [];
    group.traverse(child => { if (child.isMesh) meshes.push(child); });
    if (visit === 0) geometry = {
      meshCount: meshes.length,
      triangles: meshes.reduce((sum, mesh) => sum + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3, 0),
    };
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.userData.releaseMaterial?.();
    }
  }
  const [firstBuildMs, ...returnsMs] = durations;
  const sorted = returnsMs.toSorted((a, b) => a - b);
  results.push({ name, ...geometry, firstBuildMs, returnsMs, medianReturnMs: (sorted[2] + sorted[3]) / 2 });
}
console.log(JSON.stringify(results, null, 2));
