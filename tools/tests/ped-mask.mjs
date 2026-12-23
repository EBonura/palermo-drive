// node tools/tests/ped-mask.mjs [BUILD]   the packed outlines of the pedestrians (assets/peds/lpc/mask.js) are the alpha of atlas.png, texel by texel; with a build, the file it ships too.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { packMask, unpackMask } from '../../assets/peds/lpc/mask.js';
const sharp = createRequire(new URL('../build/package.json', import.meta.url))('sharp');
const unpack = bytes => { const it = unpackMask(bytes); let r, steps = 0; do { r = it.next(); steps++; } while (!r.done); return { ...r.value, steps }; };
const { data, info: { width: W, height: H } } = await sharp('assets/peds/lpc/atlas.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const same = bytes => { const m = unpack(bytes); assert.deepEqual([m.W, m.H], [W, H]); for (let i = 0; i < W * H; i++) if ((data[i * 4 + 3] > 127 ? 255 : 0) !== m.data[i]) assert.fail('texel ' + i); return m.steps; };
const packed = packMask(W, H, i => data[i * 4 + 3] > 127), steps = same(packed);
assert.deepEqual([...unpack(packMask(2, 2, i => i < 1)).data], [255, 0, 0, 0]);
assert.deepEqual([...unpack(packMask(2, 1, () => 0)).data], [0, 0]);
assert.throws(() => unpack(packed.subarray(0, packed.length - 9)));
if (process.argv[2]) {
  const dir = join(process.argv[2], 'assets/peds/lpc'), files = readdirSync(dir).filter(f => /^outlines\.[0-9a-f]{10}\.txt$/.test(f));
  assert.equal(files.length, 1); same(readFileSync(join(dir, files[0])));
}
console.log(W + ' x ' + H + ' outlines in ' + packed.length + ' bytes, unpacked in ' + steps + ' steps, equal to the alpha of the atlas');
