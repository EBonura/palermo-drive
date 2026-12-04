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
assert.equal(count, 2895);
assert.deepEqual([...restored.values()], [15, 15]);
// Baseline 368f079 rendered 2,880 of these poses (the founder came later) and threw on the boolean collars.
assert.equal(original.digest('hex'), '9da1f1dabcbbfceead9f43de5482cdca4b9f6571d5f128655e50a83f034e70fa');
assert.equal(complete.digest('hex'), '43a27ca1747233f41560efccd7cf4eef050bfe9c5057a5a6ea6970810464bf17');
console.log('All 2,925 fallback poses render. The other 2,895 poses retain their exact RGBA values.');
