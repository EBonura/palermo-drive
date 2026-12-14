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
const stage = createHash('sha256');
let count = 0, performers = 0;
for (const variant of VARIANTS) {
  const cells = cellsOf(variant);
  const header = variant.id + ' ' + cells.join(',') + '\n';
  const performer = variant.id === 'founder' || variant.id.startsWith('shaka_');
  if (performer) stage.update(header);
  else original.update(header);
  if (!performer) complete.update(header);
  for (const cell of cells) {
    raster.reset(Math.floor(cell / POSES));
    drawEntry(raster, variant, cell % POSES);
    raster.finish(rgba);
    if (performer) {
      assert.ok(rgba.some((value, i) => i % 4 === 3 && value > 0));
      stage.update(rgba);
      performers++;
      continue;
    }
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
assert.equal(performers, 75);
assert.equal(stage.digest('hex'), '6ed1e903d4433ff92e53f871f402f8c1dcf538f2249e28129f73017198dbbea4');
console.log('All 2,985 fallback poses render, including the 75 performer poses.');
