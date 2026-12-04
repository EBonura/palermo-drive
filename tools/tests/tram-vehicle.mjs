import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three.href : specifier, context); } });
globalThis.window = { PALERMO_DATA: { bounds: [-10_000, -10_000, 10_000, 10_000] } };
globalThis.document = { getElementById: () => null };
const THREE = await import(three.href);
const { hooks } = await import('../../src/core.js');
const { initTrams, tramStats, tramDebug, tramNear, drawTrams, disposeTrams } = await import('../../src/trams.js');
const scene = new THREE.Scene();
hooks.ground = (x, z) => 12 + x / 1024 - z / 2048;
initTrams({ raised: x => x > 0, scene });
const mesh = scene.getObjectByName('trams');
mesh.geometry.computeBoundingBox();
const hash = data => createHash('sha256').update(data).digest('hex');
const hashBuffer = ({ array }) => hash(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
const assets = {
  buffers: Object.fromEntries(Object.entries(mesh.geometry.attributes).map(([key, attr]) => [key, hashBuffer(attr)])),
  bounds: mesh.geometry.boundingBox,
  material: [mesh.material.vertexColors, mesh.material.roughness, mesh.material.metalness],
  count: mesh.count, colors: hashBuffer(mesh.instanceColor),
};
const runtime = () => ({
  stats: tramStats(), trams: tramDebug(), placement: hashBuffer(mesh.instanceMatrix),
  bounds: mesh.userData.leanMover.box.slice(), sound: tramNear(620, 600, {}),
});
const initial = runtime();
assert.equal(assets.count, 36);
assert.equal(initial.stats.trams, 12);
const first = initial.trams[0];
const car = { x: first.x, z: first.z, th: first.yaw, vx: 0, vz: 0, vf: 0, agl: 0 };
hooks.fall(car, null);
const collision = { ...car };
assert.ok(collision.x !== first.x || collision.z !== first.z);
car.agl = 4;
const over = { ...car };
hooks.fall(car, null);
assert.deepEqual(car, over);
for (let frame = 0; frame < 360; frame++) hooks.tick(1 / 30);
drawTrams();
const final = runtime();
assert.notEqual(initial.placement, final.placement);

// Captured before extracting the tram vehicle profile.
assert.equal(hash(JSON.stringify({ assets, initial, collision, over, car, final })), '12112d69989b83d205a988a2adec997222ecb53d77329845ad95c9e769424753');
let geometryDisposals = 0;
mesh.geometry.addEventListener('dispose', () => geometryDisposals++);
assert.equal(disposeTrams(scene), true);
assert.equal(disposeTrams(scene), false);
assert.equal(geometryDisposals, 1);
assert.equal(scene.getObjectByName('trams'), undefined);
initTrams({ raised: x => x > 0, scene });
assert.ok(scene.getObjectByName('trams'));
assert.equal(tramStats().trams, 12);
assert.equal(disposeTrams(scene), true);
console.log('Tram geometry, materials, module transforms, motion and contacts match the baseline.');
