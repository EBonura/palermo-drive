import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../../', import.meta.url);
const three = new URL('tools/build/node_modules/three/', root);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    return next(specifier, context);
  },
});

const { Object3D, Scene } = await import('three');
const hash = data => createHash('sha256').update(data).digest('hex');
const bytes = array => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
const canvases = [];
globalThis.document = {
  getElementById: () => null,
  createElement() {
    const operations = [];
    const canvas = { width: 0, height: 0 };
    const context = new Proxy({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: ({ data }, ...args) => operations.push(['putImageData', hash(bytes(data)), ...args]),
      drawImage: (canvas, ...args) => operations.push(['drawImage', canvas.width, canvas.height, ...args]),
    }, {
      get: (target, key) => Reflect.has(target, key) ? target[key] : (...args) => operations.push([key, ...args]),
      set: (target, key, value) => (operations.push([key, value]), Reflect.set(target, key, value)),
    });
    canvas.getContext = () => context;
    canvases.push({ operations, canvas });
    return canvas;
  },
};
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 0, 0] } };
globalThis.location = { search: '' };
const { hooks, SegmentBuckets } = await import('../../src/core.js');
{
  const grid = new SegmentBuckets(16), keys = new Set();
  const cart = [], wall = [1], fence = [2];
  grid.insertSegment(cart, -1, 0, 17, 0, keys);
  grid.insertSegment(wall, 1, 0, 1, 0);
  grid.insertSegment(cart, 1, 0, 1, 0, keys);
  grid.insertSegment(fence, 1, 0, 1, 0);
  grid.removeSegments([cart], keys);
  grid.removeSegments([cart], keys);
  assert.equal(grid.m.size, 1);
  assert.deepEqual(grid.m.get(grid.key(0, 0)), [wall, fence], 'remaining collision checks keep insertion order');
}
const { createRamps, placed } = await import('../../src/ramps.js');
const { entries } = await import('../../src/engine/assets/compiled.js');
const { validateRoadworkRamps } = await import('../../src/engine/assets/road-profile-schema.js');
const definition = entries.find(({ definition }) => definition.id === 'roadwork-ramps').definition;

for (const [mutate, error] of [
  [asset => { asset.kinds.ramp.profile[1][0] = 0; }, /kinds.ramp.profile.1/],
  [asset => { asset.kinds.truck = null; }, /kinds.truck/],
  [asset => { asset.spots[0][3] = 'missing'; }, /spots.0/],
  [asset => { asset.workZone.kerbGap = -0.5; }, /workZone/],
  [asset => { asset.palette.orange[1] = 1.5; }, /palette/],
]) {
  const invalid = structuredClone(definition);
  mutate(invalid);
  assert.throws(() => validateRoadworkRamps(invalid, (field, message) => {
    throw new Error(field + ': ' + message);
  }), error);
}

function fingerprints(scene) {
  return scene.children.map(mesh => {
    const { geometry, material, instanceMatrix } = mesh;
    return {
      attributes: Object.fromEntries(Object.entries(geometry.attributes).map(([name, value]) => [name, hash(bytes(value.array))])),
      instances: hash(bytes(instanceMatrix.array)), count: mesh.count, visible: mesh.visible,
      material: [material.type, material.roughness, material.metalness, material.side, material.alphaTest, material.polygonOffsetFactor,
        material.vertexColors, material.customProgramCacheKey?.(), material.map?.image.width, material.map?.image.height],
    };
  });
}

function run(search, groundY) {
  location.search = search;
  const scene = new Scene(), camera = new Object3D();
  const wallSegments = [];
  const walls2d = { addSeg: (...args) => wallSegments.push(args), touch: () => {} };
  const before = canvases.length;
  const ramps = createRamps({ scene, camera, groundY, walls2d, raisedMask: x => x > 0, CURB: 0.1 });
  const surfaces = [], bodyStates = [];
  for (const { x, z, th, L, hw } of ramps.list) {
    camera.position.set(x, 12, z);
    for (let i = 0; i < 10; i++) ramps.update(0.05);
    const s = Math.sin(th), c = Math.cos(th);
    surfaces.push([-0.2, 0, 0.5, 1, L / 2, L - 0.01, L, L + 0.01].map(along =>
      [-hw - 0.5, -hw + 0.08, 0, hw - 0.12, hw + 0.5].map(t => ramps.surfaceAt(x + s * along + c * t, z + c * along - s * t))));
    bodyStates.push(fingerprints(scene));
  }
  const board = wallSegments[0][0];
  const car = { vx: 10, vz: 0, th: 0, vf: 10 };
  const gentle = hooks.breakFence(board, 2, 1, 0, car);
  const hit = hooks.breakFence(board, 8, 1, 0, car);
  assert.equal(gentle, false);
  assert.equal(hit, true);
  const state = { car, body: [board.fn.state, board.fn.gone, board.fn.y, board.fn.vx, board.fn.vy, board.fn.vz] };
  const textureTrace = canvases.slice(before).map(({ operations, canvas }) => [canvas.width, canvas.height, hash(JSON.stringify(operations))]);
  const obstacles = ramps.list.map(item => ramps.zonesNear(item.x, item.z, 42, []));
  hooks.breakFence = null;
  return { surfaces, state, obstacles, bodyStates, textureTrace, walls: wallSegments.map(args => args.slice(1)) };
}

const profile = placed();
const stock = run('', (x, z) => 7 + x / 1024 - z / 2048);
const override = run('?ramp=10,30,0.2,ramp;45,80,-1.1,truck', (x, z) => 8 + Math.sin(x / 8 + z / 6) * 0.9);
const expected = JSON.parse(readFileSync(new URL('./fixtures/roadwork-ramps-ffc43d1.json', import.meta.url)));
assert.deepEqual(profile, expected.profile, 'all surveyed positions and traffic zone extents');
for (const [name, report] of Object.entries({ stock, override })) {
  for (const [field, value] of Object.entries(report)) {
    assert.equal(hash(JSON.stringify(value)), expected[name][field], name + ' ' + field);
  }
}
console.log('Roadwork ramps match the legacy surveyed placements, terrain surfaces, meshes, canvases and barrier collisions.');
