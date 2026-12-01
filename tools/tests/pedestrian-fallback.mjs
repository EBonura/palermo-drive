import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three.href : specifier, context); } });
const { VARIANTS, POSES } = await import('../../assets/peds/sprites.js');
const { Cell } = await import('../../assets/peds/raster.js');
const { drawEntry } = await import('../../assets/peds/model.js');
const { cellsOf } = await import('../../assets/peds/atlas.js');

const raster = new Cell(1, 0), rgba = new Uint8ClampedArray(raster.W * raster.H * 4);
const original = createHash('sha256'), complete = createHash('sha256');
const restored = new Map([['wanderer', 0], ['wanderer_tweed', 0]]);
let count = 0;
for (const variant of VARIANTS) {
  const cells = cellsOf(variant);
  const header = variant.id + ' ' + cells.join(',') + '\n';
  original.update(header);
  complete.update(header);
  for (const cell of cells) {
    raster.reset(Math.floor(cell / POSES));
    drawEntry(raster, variant, cell % POSES);
    raster.finish(rgba);
    complete.update(rgba);
    if (restored.has(variant.id)) {
      assert.ok(rgba.some((value, i) => i % 4 === 3 && value > 0));
      restored.set(variant.id, restored.get(variant.id) + 1);
    } else {
      original.update(rgba);
      count++;
    }
  }
}
assert.equal(count, 2880);
assert.deepEqual([...restored.values()], [15, 15]);
// Baseline 368f079 rendered the other 2,880 poses and threw on the boolean collars.
assert.equal(original.digest('hex'), 'ae0c39f0ec048fc82c1b0ae7d08d428657972fd6958d81693ebee36180850a02');
assert.equal(complete.digest('hex'), 'b28b23d799591b2173fb5290a3b5c97ef0ffe368d18ba8c0e44151d5d15affea');
console.log('All 2,910 fallback poses render. The 2,880 original poses retain their exact RGBA values.');
