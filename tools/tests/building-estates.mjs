// tools/release/withbrowser.sh node tools/tests/building-estates.mjs
// A worker or a context restore can repaint layers in a different order.
import { readFileSync } from 'node:fs';
import { speronePanel } from '../../src/buildings/sperone.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { coreCount, coreBay } from '../../src/buildings/estate-cores.js';
import { T, GROUP_SPAN, LAYERS, LID } from '../../src/buildings/atlas-layers.js';
import { CHROME } from '../build/browser.mjs';

for (let n = 1; n <= 256; n++) {
  const count = coreCount(n), bays = Array.from({ length: count }, (_, i) => coreBay(n, count, i));
  assert.equal(coreBay(n, count, count), -1);
  assert.equal(coreBay(n, 0, 0), -1);
  assert.equal(new Set(bays).size, count);
  assert.ok(bays.every((b, i) => b >= 0 && b < n && (i === 0 || b - bays[i - 1] >= 5)));
  assert.ok(Math.abs(n - 1 - bays.at(-1) - bays[0]) <= 1);
}
assert.equal(T, 256);
assert.equal(LID.blank_g, LID.g_blank);
assert.ok(GROUP_SPAN.length <= 64);
// Match exactly the two intended end walls and no adjacent returns.
const walls = [];
for (const tile of ['7_4', '8_4']) {
  const data = JSON.parse(readFileSync(new URL('../../world/tiles/' + tile + '.json', import.meta.url)));
  for (const { id, p, h } of data.buildings) {
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, ax = p[i], az = p[i+1], bx = p[j], bz = p[j+1];
      const panel = speronePanel({ ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az) }, h);
      if (panel >= 0) walls.push([id, panel]);
    }
  }
}
assert.deepEqual(walls, [['w80643805', 0], ['w80643773', 1]]);
const variants = { sperone: 1, blank_v: 7, g_blank: 6, old_wall: 8, fence_h: 1, g_gars: 4, g_sub: 8, zen_up: 7, pwd: 10, pww: 10, pwbd: 2, pwbw: 2 };
for (const [name, length] of Object.entries(variants)) {
  const [start, size] = GROUP_SPAN[LID[name] - 200];
  assert.equal(size, length);
  for (let i = 0; i < size; i++) assert.equal(LAYERS[start + i].name, name + '_' + i);
}

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  entryPoints: [fileURLToPath(new URL('../../src/buildings/atlas-layers.js', import.meta.url))],
  write: false, bundle: true, format: 'iife', globalName: 'atlas',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  const checks = await page.evaluate(() => {
    const { LAYERS, T, paintLayer, releaseLayerCanvases } = atlas;
    const ids = LAYERS.flatMap(({ name }, i) =>
      /^(sperone_|hr_|rubble$|cornice$|rail_l$|og_shop_3|og_low_2|blank$|blank_v_|g_blank_|old_wall_|fence_h_|un_|roof_kit|fis_|lib_|g_lib|g_gars_|g_win|g_door2?$|res_[abcde]$|deck|bch_|zen_|pw[bwd]|rail_[cgsmrx]|g_sub_|g_pilot|g_lobby|terrace|tiles|roof_metal|silo|ind_|ret_|cop_)/.test(name) ? [i] : []);
    function pass(order) {
      const c = document.createElement('canvas'); c.width = c.height = T;
      const g = c.getContext('2d', { willReadFrequently: true }), results = {};
      for (const id of order) {
        paintLayer(g, id);
        const px = g.getImageData(0, 0, T, T).data;
        let hash = 17, holes = 0;
        for (let i = 0; i < px.length; i += 4) {
          for (let j = i; j < i + 4; j++) hash = Math.imul(16777619, hash ^ px[j]);
          if (id === atlas.LID.sperone_0 && px[i + 2] > px[i + 1]) throw new Error('Glass tint in the mural');
          if (px[i + 3] < 115) holes++;
        }
        results[LAYERS[id].name] = { hash, holes };
      }
      releaseLayerCanvases();
      return results;
    }
    return [pass(ids), pass(ids.reverse())];
  });
  assert.deepEqual(checks[0], checks[1]);
  for (const [name, { holes }] of Object.entries(checks[0])) {
    if (name.startsWith('rail_') || name === 'fence_h_0') assert.ok(holes > 0 && holes < T * T, name);
    else assert.equal(holes, 0, name);
  }
  console.log(Object.keys(checks[0]).length + ' institutional, landmark, residential, retail, coastal and roof layers passed reverse-order redraw and alpha checks');
} finally {
  await browser.close();
}
