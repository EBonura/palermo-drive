// node tools/bench/weld-steps.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(id, ctx, next) { return next(id === 'three' ? three.href : id, ctx); } });
globalThis.window = { PALERMO_DATA: { bounds: [0,0,1,1] } };
globalThis.document = { getElementById: () => null };
const { BufferGeometry, BufferAttribute } = await import('three');
const { weldSteps, weldModel } = await import('../../src/core/core.js');
const { slice } = await import('../../src/core/slice.js');
slice.ms = -1; // Pause at every opportunity, including mid-copy.
for (const unique of [12, 4097, 65535, 65536, 100000]) {
  for (const indexed of [false, true]) {
    const g = new BufferGeometry(), count = unique * 2;
    const sizes = indexed ? [3,3,2,3] : [3,2,4,1];
    sizes.forEach((size, i) => {
      const data = Float32Array.from({ length: size * count }, (_, j) => (j % (unique * size)) - i);
      g.setAttribute(['position','normal','uv','color'][i], new BufferAttribute(data, size));
    });
    if (indexed) g.setIndex(new BufferAttribute(Uint32Array.from({ length: count }, (_, i) => count - 1 - i), 1));
    const before = { ...g.attributes }, index = g.index;
    const job = weldSteps(g);
    let pauses = 0;
    while (!job.next().done) {
      pauses++;
      assert.equal(g.index, index);
      for (const k in before) assert.equal(g.attributes[k], before[k]);
    }
    assert.ok(pauses >= Math.floor((count - 1) / 2048) + sizes.length * Math.floor((unique - 1) / 4096));
    const Index = unique < 65536 ? Uint16Array : Uint32Array;
    assert.deepEqual(g.index.array, Index.from({ length: count }, (_, i) => (indexed ? count - 1 - i : i) % unique));
    for (const k in before) {
      const a = before[k];
      assert.deepEqual(g.attributes[k].array, a.array.subarray(0, unique * a.itemSize));
    }
  }
}
console.log('Verified ten interrupted welds, including both index widths and attribute layouts.');

// Identical corners differing only by a signed zero can share a normal.
// Different paint slots must still stay separate, including packed bytes.
const model = new BufferGeometry();
model.setAttribute('position', new BufferAttribute(new Float32Array(36), 3));
model.setAttribute('normal', new BufferAttribute(Float32Array.from({ length: 36 }, (_, i) => i % 3 === 1 ? 1 : i % 2 ? -0 : 0), 3));
const slots = Uint8Array.from({ length: 12 }, (_, i) => i % 3 === 2 ? 255 : 0);
model.setAttribute('panelSlot', new BufferAttribute(slots, 1));
weldModel(model);
assert.equal(model.attributes.position.count, 2);
assert.deepEqual(model.attributes.panelSlot.array, Uint8Array.of(0, 255));
assert.deepEqual(Uint8Array.from(model.index.array, i => model.attributes.panelSlot.array[i]), slots);
