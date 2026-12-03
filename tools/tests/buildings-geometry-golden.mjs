import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const threeUrl = pathToFileURL(path.resolve('tools/build/node_modules/three')).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: `${threeUrl}/build/three.module.js`, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) return { url: `${threeUrl}/examples/jsm/${specifier.slice('three/addons/'.length)}`, shortCircuit: true };
    return next(specifier, context);
  },
});

const context2d = () => new Proxy({
  fillStyle: '#000', strokeStyle: '#000', font: '10px sans-serif', textAlign: 'left', textBaseline: 'top', lineWidth: 1,
  measureText: text => ({ width: String(text || '').length * 8 }),
  getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
  createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
}, { get: (target, key) => key in target ? target[key] : () => {} });
const canvas = () => ({ width: 0, height: 0, style: {}, getContext: context2d });

globalThis.location = { search: '?workers=0' };
globalThis.window = globalThis;
globalThis.requestAnimationFrame = () => 0;
const manifest = JSON.parse(fs.readFileSync(path.resolve('world/manifest.json'), 'utf8'));
globalThis.PALERMO_DATA = { bounds: [-13000, -15000, 6000, 3000], far: manifest.far };
globalThis.document = { createElement: canvas, getElementById: () => null, body: { appendChild() {} } };

const THREE = await import('three');
const { buildBuildingsIter } = await import('../../src/buildings.js');
const tilesDir = path.resolve('world/tiles');

function fingerprint(group) {
  const hash = createHash('sha256');
  for (const mesh of group.children) {
    hash.update(`${mesh.name}|${mesh.material.side}|${mesh.material.alphaTest}|`);
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) {
      hash.update(name + '|');
      hash.update(Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength));
    }
    const index = mesh.geometry.index;
    hash.update(Buffer.from(index.array.buffer, index.array.byteOffset, index.array.byteLength));
  }
  return hash.digest('hex');
}

async function build(key) {
  const data = JSON.parse(fs.readFileSync(path.join(tilesDir, `${key}.json`), 'utf8'));
  const group = new THREE.Group(), generator = buildBuildingsIter({ skip: new Set() }, data, group);
  for (;;) {
    const step = generator.next();
    if (step.done) break;
    if (step.value && typeof step.value.then === 'function') await step.value;
  }
  return { styles: group.userData.styles, meshes: group.children.length, triangles: group.userData.tris, hash: fingerprint(group) };
}

const golden = {
  '0_0': {
    styles: { n19: 319, church: 11, bar: 138, blk: 9, low: 45, res: 48, pal: 3, silo: 1, pw: 12 },
    meshes: 8, triangles: 185085, hash: '1c185ee217bb680b6f2f68765b24987dff9e728be81106d5e099a9930097e064',
  },
  '-5_-6': {
    styles: { blk: 168, low: 65, res: 14, pal: 22, pw: 11, fish: 7, n19: 13, church: 6, lib: 3 },
    meshes: 8, triangles: 65677, hash: 'b93741394cb7edb395d02fe172184273922424886e978f97dc5839541efe7e45',
  },
};

for (const [key, expected] of Object.entries(golden)) {
  assert.deepEqual(await build(key), expected, `building geometry for tile ${key}`);
}

console.log('building geometry goldens passed (historic centre and peripheral styles)');
