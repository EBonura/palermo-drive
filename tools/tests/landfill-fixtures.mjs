import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';

const url = target => new URL('../../' + target, import.meta.url).href;
const sha = value => createHash('sha256').update(value).digest('hex');
registerHooks({
  resolve(spec, context, next) {
    if (spec === 'three') return next(url('tools/build/node_modules/three/build/three.module.js'), context);
    if (spec.startsWith('three/addons/')) return next(url(`tools/build/node_modules/three/examples/jsm/${spec.slice(13)}`), context);
    return next(spec, context);
  },
});
const canvasContext = new Proxy({}, { get(target, key) { return target[key] ?? (() => {}); } });
let phone = false;
const createElement = () => ({ setAttribute() {}, clientWidth: 0, clientHeight: 0, getContext: () => canvasContext });
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 100, 100] }, matchMedia: true };
globalThis.matchMedia = query => ({ matches: query.includes('coarse') && phone });
globalThis.location = { search: '' };
globalThis.document = {
  createElement,
  getElementById: () => null,
  documentElement: { style: { getPropertyValue() {}, setProperty() {} } },
  body: { appendChild() {} },
  readyState: 'complete',
};
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {}, dispatchEvent() {} });

const THREE = await import(url('tools/build/node_modules/three/build/three.module.js'));
const { createDiscarica } = await import(url('src/discarica.js'));
const { PIT } = await import(url('src/discarica-ground.js'));
const attr = a => a && [a.itemSize, a.count, a.array.constructor.name,
  sha(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength))];
const geometry = g => g && [g.type, g.uuid, attr(g.index),
  Object.fromEntries(Object.entries(g.attributes).map(([name, attribute]) => [name, attr(attribute)])), g.groups];
function tree(node) {
  const m = node.material;
  return [node.type, node.uuid, node.name, node.visible, node.renderOrder,
    node.position.toArray(), node.quaternion.toArray(), node.scale.toArray(),
    node.castShadow, node.receiveShadow, node.frustumCulled, geometry(node.geometry),
    m && [m.type, m.uuid, m.roughness, m.metalness, m.vertexColors, m.color?.toArray(), m.emissive?.toArray(),
      m.emissiveIntensity, m.opacity, m.side, m.depthWrite, m.map?.uuid],
    node.count, attr(node.instanceMatrix), attr(node.instanceColor), node.children.map(tree)];
}
function run() {
  const random = Math.random;
  let randomCalls = 0, randomState = 14453, night = false, groundOffset = 0;
  Math.random = () => {
    randomCalls++;
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 2 ** 32;
  };
  try {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), segments = [];
    const car = { x: PIT.x - 150, z: PIT.z };
    const dump = createDiscarica({
      scene, camera, car, game: { state: 'pause' },
      groundY: (x, z) => 441 + Math.sin(x * 0.02) + Math.cos(z * 0.03) + groundOffset,
      isNight: () => night,
      walls2d: { addSeg: segment => segments.push(segment) },
    });
    const snapshots = [];
    const snap = label => snapshots.push([label, randomCalls, dump.builds,
      sha(JSON.stringify(tree(scene))), sha(JSON.stringify(segments))]);
    snap('warmup');
    camera.position.set(PIT.x, 442, PIT.z);
    dump.update(0.016); snap('initial-day');
    dump.burst(PIT.x, 443, PIT.z, 10); dump.update(0.016); snap('debris');
    night = true; dump.update(0.016); snap('night');
    const disposed = new Set();
    dump.parts.g.traverse(({ geometry }) => geometry?.addEventListener('dispose', () => disposed.add(geometry.uuid)));
    groundOffset = 0.4; dump.update(0.5); snap('terrain-rebuild');
    assert.ok(disposed.size > 16);
    camera.position.x = PIT.x + 1000; dump.update(0.5); snap('eviction');
    assert.equal(dump.built(), false);
    assert.ok(segments.every(segment => segment[0] === 1e7));
    camera.position.x = PIT.x; dump.update(0.5); snap('reentry');
    return snapshots;
  } finally { Math.random = random; }
}
// Before catalog migration at 9b684e8. Includes UUIDs, buffers, materials and scene traversal order.
const expectedTrees = [
  [
    '3ffbdc8606f5aea6214223c2560558064f53d6b2d43458fa88fd1a8150f4eb4f',
    '3cb4ad491c0257f78b387cbce686c474c8799311e17d58cf06f1efba2fb43cbe',
    '2d6a4f2b91bb57197cb57cb8a8e870abcc7a156a21a101ddcabfbc5843a7595c',
    'afe73abed169c72344dda32dba44868eefdeda9c2eedd6849d9ce96b87433ecd',
    'aa0e45c5b042d124bb4a3250e88e0e78e4f4a447ce523108571b820bf2864eb3',
    '2f8d31dda5bcc14924192b844f71f97a5a6c398633044f825738b286b8600dcc',
    '30ab8c485a53730039baea8803f02823690af737e339307f34ed031692f8c559',
  ],
  [
    '3ffbdc8606f5aea6214223c2560558064f53d6b2d43458fa88fd1a8150f4eb4f',
    '6a6b4bbfa1e5a23d7819489a2a095cd9f21818be432fbdb1c8c3e3b403d85517',
    '9d83b6ddaa3d3eada7214ade8c60261656a0e304bc2c68c91aa9e15272986e4d',
    '630ec79e49dc1b191777be8561746c25cb593b7466f6590cc10350a284837474',
    'c7aa432a815e054996a6b43342ee64f0a8bb57ce75d79b87caaf6e18e957f8ee',
    '7ab0357b427d123c455d9a9728d10e6e74c9b759671d9fdcb251ce4dadbc083d',
    '6955be91ec8fe4dd6b652da82756f3e95a440d2e569c48ff3cb374cc7027308e',
  ],
];
const activeFence = 'fbbe1cc451c13bf0c718f3585bb9307a49a07ca52e0c8c80dcdcfb4430e40c7a';
const inactiveFence = '02aad1ebc6fd3d17f6aa72784cb2a35a0e05848a8d64abdfd83625c83036186c';
for (const [mode, trees] of expectedTrees.entries()) {
  phone = mode === 1;
  const snapshots = run();
  assert.deepEqual(snapshots.map(([, randomCalls]) => randomCalls), [8, 1105, 1197, 1197, 2269, 2269, 3341]);
  assert.deepEqual(snapshots.map(([, , builds]) => builds), [0, 1, 1, 1, 2, 2, 3]);
  snapshots.forEach(([label, , , tree, fence], index) => {
    assert.equal(tree, trees[index], label + ' scene parity');
    assert.equal(fence, index === 0 || index === 5 ? inactiveFence : activeFence, label + ' fence parity');
  });
}
const { entries } = await import(url('src/engine/assets/compiled.js'));
const { buildRuntimePreview } = await import(url('tools/asset-inspector-runtime.js'));
const fixtures = entries.map(({ definition }) => definition).filter(definition => definition.id.startsWith('landfill-'));
assert.equal(fixtures.length, 5);
for (const definition of fixtures) {
  const preview = await buildRuntimePreview(definition);
  assert.equal(preview.root.material.type, 'MeshStandardMaterial');
  assert.equal(preview.root.material.roughness, definition.surface.roughness);
  assert.equal(preview.root.material.metalness, definition.surface.metalness);
  assert.ok(preview.root.geometry.getAttribute('position').count > 0);
  preview.dispose();
}
console.log('Landfill geometry, seeded lifecycle, random stream and five Asset Inspector previews match.');
