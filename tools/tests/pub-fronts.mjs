import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

if (!process.argv.includes('--mode')) {
  for (const mode of ['shared', 'unshared']) {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--mode', mode], { stdio: 'inherit' });
    assert.equal(child.status, 0, mode);
  }
  process.exit(0);
}

const root = new URL('../../', import.meta.url);
const three = new URL('tools/build/node_modules/three/', root);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

const canvases = [];
const canvasIds = new WeakMap();
const hash = value => createHash('sha256').update(value).digest('hex');
const fingerprint = value => hash(JSON.stringify(value));
function makeCanvas() {
  const operations = [];
  const styles = {};
  const context = new Proxy(styles, {
    get(target, key) {
      if (key === 'measureText') return value => {
        operations.push([key, value]);
        const fontSize = Number(/(\d+)px/.exec(target.font)?.[1] ?? 12);
        return { width: value.length * fontSize * 0.6 };
      };
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return (...args) => {
        const token = operations.length;
        operations.push([key, ...args]);
        return { token, addColorStop: (...stop) => operations.push([token, ...stop]) };
      };
      if (key === 'canvas') return canvas;
      return Reflect.has(target, key) ? target[key] : (...args) => operations.push([key, ...args]);
    },
    set(target, key, value) {
      operations.push([key, value?.token === undefined ? value : ['gradient', value.token]]);
      return Reflect.set(target, key, value);
    },
  });
  const canvas = { width: 0, height: 0, getContext: () => context };
  canvasIds.set(canvas, canvases.length);
  canvases.push({ canvas, operations });
  return canvas;
}

const mode = process.argv.at(-1);
globalThis.location = { search: mode === 'unshared' ? '?mats=off' : '' };
globalThis.document = { createElement: makeCanvas };
const { buildFrontIter } = await import(new URL('src/pub-fronts.js', root));
const THREE = await import('three');

function state(group) {
  return group.children.map(({ material, visible, position, quaternion, scale, renderOrder, castShadow }) =>
    [visible, material.opacity, material.emissiveIntensity, position.toArray(), quaternion.toArray(), scale.toArray(), renderOrder, castShadow]);
}

function model(target) {
  const resources = new Set();
  const meshes = target.group.children.map(({ material, geometry, type }) => {
    resources.add(material);
    if (type !== 'Sprite') resources.add(geometry);
    if (material.map && material.blending !== 2) resources.add(material.map); // The additive glow texture is shared across fronts.
    const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const attributes = Object.fromEntries(Object.entries(geometry.attributes).map(([name, attribute]) =>
      [name, [attribute.itemSize, attribute.count, hash(bytes(attribute.array))]]));
    const image = material.map?.image;
    return {
      type, index: geometry.index ? hash(bytes(geometry.index.array)) : null, attributes,
      material: [material.type, material.color?.getHex(), material.roughness, material.transparent, material.opacity, material.depthWrite,
        material.toneMapped, material.blending, material.fog, material.polygonOffset, material.polygonOffsetFactor, material.polygonOffsetUnits,
        material.vertexColors, material.emissive?.getHex(), material.emissiveIntensity, material.emissiveMap === material.map,
        image && [canvasIds.get(image), image.width, image.height, material.map.colorSpace, material.map.anisotropy]],
    };
  });
  const staticState = state(target.group);
  const updates = [[0, false, 1], [1, true, 3.4], [0.35, false, 9.2], [0, true, 20]].map(args => {
    target.update(...args);
    return fingerprint(state(target.group));
  });
  let disposed = 0;
  for (const resource of resources) resource.addEventListener('dispose', () => { disposed++; });
  target.dispose();
  assert.equal(disposed, resources.size);
  return { meshCount: meshes.length, meshes: fingerprint(meshes), staticState: fingerprint(staticState), updates, disposed };
}

const kinds = ['krust', 'whisky', 'taverna', 'punkfunk', 'wdmagione', 'lizard', 'monkey', 'sanlorenzo', 'polacco', 'drunks', 'mindhouse'];
function run(kind) {
  const it = buildFrontIter(kind);
  const start = canvases.length;
  const frames = [];
  let front;
  for (;;) {
    const step = it.next();
    frames.push(canvases.slice(start).map(({ operations }) => operations.length));
    if (step.done) { front = step.value; break; }
  }
  const painters = canvases.slice(start).map(({ canvas, operations }) => [canvas.width, canvas.height, operations.length, fingerprint(operations)]);
  return { ...model(front), frames, painters };
}
assert.equal(buildFrontIter('missing-test-front').next().value, null);
const actual = { models: Object.fromEntries(kinds.map(kind => [kind, run(kind)])), rebuild: run('krust') };
const fixtures = JSON.parse(readFileSync(new URL('./fixtures/pub-fronts-ffc43d1.json', import.meta.url), 'utf8'));
for (const kind of kinds) assert.deepEqual(actual.models[kind], fixtures[mode].models[kind], kind);
assert.deepEqual(actual.rebuild, fixtures[mode].rebuild, 'Krust rebuild after disposal');
const disposedTypes = [];
const originalTextureDispose = THREE.Texture.prototype.dispose;
const originalMaterialDispose = THREE.Material.prototype.dispose;
THREE.Texture.prototype.dispose = function () { disposedTypes.push('texture'); return originalTextureDispose.call(this); };
THREE.Material.prototype.dispose = function () { disposedTypes.push('material'); return originalMaterialDispose.call(this); };
try {
  const partial = (await import(new URL('src/pub-fronts.js', root))).buildFrontDefinitionIter({ parts: [
    { kind: 'quad', painter: 'krustSign', at: [0, 0, 0], size: [1, 1] },
  ] });
  assert.equal(partial.next().done, false, 'canvas texture ownership yields before quad creation');
  partial.return();
  assert.deepEqual(disposedTypes.sort(), ['material', 'texture'], 'cancelling a partial front releases owned material and painted texture');
} finally {
  THREE.Texture.prototype.dispose = originalTextureDispose;
  THREE.Material.prototype.dispose = originalMaterialDispose;
}
console.log(`11 pub fronts match mesh, materials, painting, frame yields, visibility and disposal (${mode}).`);
