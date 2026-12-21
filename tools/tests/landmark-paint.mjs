import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') {
      return { url: threeUrl.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

// The city owns GPU uploads. A fake canvas is enough to test the scheduling
// and lifetime of painters without starting a renderer.
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 0, 0] } };
globalThis.document = { getElementById() {}, createElement() { return { getContext() { return {}; } }; } };
globalThis.requestAnimationFrame = () => {};
const { begin, box, end, buildLater, finishNext, defMat, approachLandmarks, prepareLandmarkView } =
  await import('../../src/landmarks/lmc-kit.js');
const far = { x: 1000, z: 0, radius: 10 };
function build(key, site = far) {
  const m = buildLater(() => {
    begin();
    box(key, 4, 4, 4);
    return end(key).children[0];
  }, site);
  while (finishNext()) {}
  return m;
}
const painted = [];
for (const key of ['draw', 'approach', 'cancel', 'near', 'promote', 'cut', 'incoming']) {
  defMat(key, 32, 32, [1, 1], () => painted.push(key), key === 'cut' ? { alphaTest: 0.5 } : {});
}
const a = build('draw'), b = build('draw');
assert.equal(a.material.map.image.width, 1);
assert.equal([...approachLandmarks(0, 0, 220)].length, 0);
assert.deepEqual(painted, []);
a.onBeforeRender();
b.onBeforeRender();
assert.deepEqual(painted, ['draw']);
assert.equal(a.material.map.image.width, 32);
a.material.map.onUpdate();
assert.equal(a.material.map.image.width, 1);
a.material.map.dispose();
assert.equal(a.material.map.image.width, 32);
assert.deepEqual(painted, ['draw', 'draw']);

const incoming = build('incoming');
prepareLandmarkView(incoming.material.map);
assert.equal(painted.at(-1), 'incoming');
incoming.onBeforeRender();
const approach = build('approach');
for (const step of approachLandmarks(775, 0, 220)) while (!step.next().done) {}
assert.equal(painted.at(-1), 'approach');
approach.onBeforeRender();
const cancel = build('cancel');
cancel.geometry.dispose();
assert.equal([...approachLandmarks(1000, 0, 220)].length, 0);
assert.notEqual(cancel.material, build('cancel').material);
build('near', null);
build('promote');
build('promote', null);
build('cut');
defMat('sliced', 32, 32, [1, 1], function* () { yield; painted.push('sliced'); });
build('sliced');
assert.deepEqual(painted, ['draw', 'draw', 'incoming', 'approach', 'near', 'promote', 'cut', 'sliced']);
console.log('Shared maps, repaint, tile attachment, approach, cancellation, promotion, cutouts and sliced painters passed.');
