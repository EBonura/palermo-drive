import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { rng } from '../../src/rng.js';
import { entries } from '../../src/engine/assets/compiled.js';
const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three.href : specifier, context); } });
const sharp = createRequire(new URL('../build/package.json', import.meta.url))('sharp');
globalThis.fetch = async url => ({ json: async () => JSON.parse(await readFile(new URL(url), 'utf8')) });
globalThis.Image = class {
  set src(url) {
    sharp(fileURLToPath(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }).then(({ data, info }) => {
      this.width = info.width;
      this.height = info.height;
      this.data = data;
      this.onload();
    }, () => this.onerror());
  }
};
globalThis.document = { createElement: () => ({ getContext() {
  let image;
  return { drawImage(value) { image = value; }, getImageData() { return { data: image.data }; } };
} }) };
const composer = await import('../../src/vehicles/driver-compose.js');
await composer.loadManifest();
const spec = composer.defaultSpec();
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value !== null && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = createHash('sha256');
hash.update(JSON.stringify(canonical(spec)));
const choices = rng(4387152);
const looks = [
  spec, ...Array.from({ length: 10 }, () => composer.randomSpec(choices)),
  composer.cleanSpec({ body:'female', old:true, hat:'fazzoletto', glasses:'tortoise', top:'long', scarf:true, chain:true, tattoo:true, leather:true }),
];
let defaultFrames;
for (const look of looks) {
  const result = await composer.compose(look, { includeWalk: true });
  const { spec, sit, idle, walk } = result;
  defaultFrames ??= result;
  hash.update(JSON.stringify(canonical(spec)));
  for (const pose of [sit, idle, ...walk]) {
    for (const key of ['front','left','back']) hash.update(pose[key]);
  }
}
assert.equal(looks.length, 12);
assert.equal(hash.digest('hex'), '78f0509b9f0cd7a2f8442f556d8e6523e7e6d5fdb609c5cf16533083016c6f36');

const canvases = [], output = createHash('sha256'), saved = new Map();
globalThis.Image = class {};
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this,{ data,width,height }); } };
globalThis.localStorage = { getItem: key => saved.get(key), setItem: (key,value) => saved.set(key,value), removeItem: key => saved.delete(key) };
globalThis.document = { createElement() {
  const canvas = {
    getContext: () => ({
      clearRect() {},
      createImageData: (w,h) => new ImageData(new Uint8ClampedArray(w*h*4),w,h),
      putImageData(value,x,y) {
        output.update(JSON.stringify([canvas.width,canvas.height,x,y]));
        output.update(value.data);
      },
    }),
    toDataURL: () => 'data:image/png;base64,test',
  };
  canvases.push(canvas);
  return canvas;
} };
const { driver, attachSeatSprite } = await import('../../src/vehicles/driver.js');
const { Group, PerspectiveCamera } = await import(three.href);
driver.set(defaultFrames.sit, defaultFrames.spec, defaultFrames.idle, defaultFrames.walk);
const frames = output.digest('hex');
const camera = new PerspectiveCamera();
const seats = [];
for (const { definition: model } of entries.filter(({definition}) => definition.generator === 'player-vehicle-rig')) {
  const rig = { type:model.vehicle, kind:model.anchors.kind, tpl:{spec:{tiltPivot:model.mounts.tiltPivot}},driver:new Group(),dispose(){} };
  driver.dress(rig);
  const mesh = rig.driver.children[0], uvs = [];
  for (const [x,z] of [[0,10],[-10,0],[0,-10],[10,0]]) {
    camera.position.set(x,1,z); camera.updateMatrixWorld();
    mesh.onBeforeRender(null,null,camera);
    uvs.push(Array.from(mesh.geometry.attributes.uv.array));
  }
  seats.push({ model: rig.type, at: mesh.position.toArray(), vertices: Array.from(mesh.geometry.attributes.position.array), uvs });
  rig.dispose();
}
assert.deepEqual(canvases.map(canvas => [canvas.width, canvas.height]), [[120, 58], [120, 58], [960, 64]]);
assert.equal(seats.length, 8);
assert.equal(createHash('sha256').update(JSON.stringify({ frames, seats, save: saved.get('pd.driver') })).digest('hex'),
  '0e95e85e74c7ec9b58eb486d798b880e2cae4b90017339dfcb952a9ddeb541e0');
// Repeated rider creation and disposal must not destroy the shared player texture.
const parent = new Group();
const first = attachSeatSprite(parent, { own: true, seat: [0, 0.78, -0.18] });
const second = attachSeatSprite(parent, { own: true, seat: [0, 0.78, -0.18] });
assert.equal(first.mesh.material.map, second.mesh.material.map);
assert.ok(Math.abs(first.mesh.position.y - (0.78 - 17 * 0.0215)) < 1e-10);
let textureDisposals = 0, geometryDisposals = 0, materialDisposals = 0;
first.mesh.material.map.addEventListener('dispose', () => textureDisposals++);
first.mesh.geometry.addEventListener('dispose', () => geometryDisposals++);
first.mesh.material.addEventListener('dispose', () => materialDisposals++);
first.dispose(); first.dispose();
assert.equal(parent.children.length, 1);
assert.deepEqual([textureDisposals, geometryDisposals, materialDisposals], [0, 1, 1]);
second.dispose();
const recreated = attachSeatSprite(parent, { own: true, seat: [0, 0.78, -0.18] });
assert.equal(recreated.mesh.material.map, first.mesh.material.map);
recreated.dispose();
assert.equal(parent.children.length, 0);
assert.equal(textureDisposals, 0);
console.log('Driver LPC pixels, choices, sprite cells, seat transforms, camera UVs and saved values match the baseline.');
