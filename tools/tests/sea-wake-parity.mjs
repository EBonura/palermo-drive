import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three : specifier, context); } });
const { createWake } = await import('../../src/sea-wake.js');
const { smoothstep } = await import('../../src/math.js');
const previousSmooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
for (const a of [-Infinity, -1, -0, 0, 1, Infinity, NaN])
  for (const b of [-Infinity, -1, -0, 0, 1, Infinity, NaN])
    for (const value of [-Infinity, -1, -0, 0, 1, Infinity, NaN])
      assert.ok(Object.is(smoothstep(a, b, value), previousSmooth(a, b, value)));

const scene = { add(mesh) { this.mesh = mesh; } };
const wake = createWake({ scene, seaY: -0.2, uniforms: { uAmb: { value: 1 }, uTime: { value: 0 } } });
const hash = value => createHash('sha256').update(value).digest('hex');
const frames = [];
for (let i = 0; i < 110; i++) {
  const car = i < 75 ? { x: i * 0.16, z: i * 0.33, th: i * 0.03, vf: i < 5 ? i : 12, wet: Math.min(1, i / 10) } : null;
  wake.step(0.07, car);
  const mesh = scene.mesh;
  frames.push([wake.count(), mesh.visible, ...Object.values(mesh.geometry.attributes).map(a => hash(Buffer.from(a.array.buffer)))]);
}
wake.clear();
frames.push([wake.count(), scene.mesh.visible]);
// Generated independently from the 077719d wake, including motion, fade and clear.
assert.equal(hash(JSON.stringify(frames)), '6b111d5e2fabc129dbe3886d28c561bad4aeb639fd1bc7c17b18086befc3f961');
console.log('Sea smoothing and wake vertex buffers match the 077719d baseline.');
