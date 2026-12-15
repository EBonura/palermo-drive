// tools/release/withbrowser.sh node tools/tests/landmark-skyline.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export * as T from 'three';
    export { buildSkyline } from './src/city/skyline.js';
    export { PYLONS, SPANS } from './src/city/skyline-data.js';
    export { hooks } from './src/core/core.js';
    export { BUST_LANDMARKS } from './src/landmarks/lmc-busts.js';
    export { CHURCHES } from './src/landmarks/lmc-churches.js';
    export { OUT_CHIESE } from './src/landmarks/lmc-out-chiese.js';
    export { OUT_PINS_SUD } from './src/landmarks/lmc-out-pins-sud.js';
  `, resolveDir: process.cwd() },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, format: 'iife', globalName: 'study',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  const p = await browser.newPage();
  await p.evaluate(() => { window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] }; });
  await p.addScriptTag({ content: outputFiles[0].text });
  const stats = await p.evaluate(async () => {
    const { T, buildSkyline, hooks, PYLONS, SPANS, CHURCHES, OUT_CHIESE, OUT_PINS_SUD } = study;
    const scene = new T.Scene();
    let tile;
    const sky = buildSkyline({ scene, world: { onTile(fn) { tile = fn; } } });
    const [pylons, lines, chimney] = sky.root.children;
    const g = lines.geometry, pos = g.attributes.position, old = pos.array.slice();
    const bytes = sky.root.children.reduce((total, m) => total + (m.geometry.index?.array.byteLength || 0)
      + Object.values(m.geometry.attributes).reduce((s, a) => s + a.array.byteLength, 0) + (m.instanceMatrix?.array.byteLength || 0), 0);
    const { width, height } = chimney.material.map.image;
    // Change the elevation of just one pylon. A duplicate tile notification
    // must neither rebuild the wire buffer nor create duplicate upload ranges.
    hooks.ground = (x, z) => x === PYLONS[0] && z === PYLONS[1] ? 5 : 0;
    const t = { i: Math.floor(PYLONS[0] / 500), j: Math.floor(PYLONS[1] / 500) };
    const move = async () => { tile('full', t); tile('full', t); await new Promise(r => setTimeout(r, 0)); };
    await move();
    const updates = pylons.instanceMatrix.updateRanges;
    if (updates.length !== 1 || updates[0].start !== 0 || updates[0].count !== 16) throw Error('instance update');
    let o = 0, ix = 0, changes = 0;
    for (let i = 0; i < SPANS.length; i += 3) {
      const a = SPANS[i], b = SPANS[i + 1], n = SPANS[i + 2] >= 6 ? 6 : 3;
      if (a === 0 || b === 0) changes += n * 9 * 3;
      for (let j = 0; j < n; j++) {
        for (let k = 0; k <= 8; k++, o += 3) {
          const rise = a === 0 ? 5 * (1 - k / 8) : b === 0 ? 5 * k / 8 : 0;
          if (pos.array[o] !== old[o] || pos.array[o + 2] !== old[o + 2] ||
              Math.abs(pos.array[o + 1] - old[o + 1] - rise) > 1e-5) throw Error('wire moved incorrectly');
          if (k < 8 && (g.index.getX(ix++) !== o / 3 || g.index.getX(ix++) !== o / 3 + 1)) throw Error('broken span');
        }
      }
    }
    if (lines.geometry !== g || pos !== lines.geometry.attributes.position || o !== pos.array.length ||
        ix !== g.index.count || pos.updateRanges.reduce((s, r) => s + r.count, 0) !== changes) throw Error('wire update ranges');
    pos.clearUpdateRanges(); hooks.ground = null;
    await move();
    if (!old.every((v, i) => pos.array[i] === v)) throw Error('wire height drift');
    sky.dispose();
    if (scene.children.length) throw Error('skyline cleanup');
    const mats = new Set(), models = [...CHURCHES, ...OUT_CHIESE, ...OUT_PINS_SUD];
    for (const entry of models) {
      const model = entry.build();
      if (entry.skipIds?.includes('w81411194')) {
        const front = model.getObjectByName("Sant'Oliva:olivaFront");
        const { normal, uv } = front.geometry.attributes;
        // Corso Calatafimi is NW of the church. The old front faced the alley.
        if (normal.getX(0) > -.44 || normal.getZ(0) > -.88) throw Error('Sant’Oliva faces away from Corso Calatafimi');
        if (!uv.array.every(v => v >= 0 && v <= 1) || model.children.length > 3 ||
            model.userData.tris > 400 || front.material.map.image.width > 256) throw Error('Sant’Oliva geometry or paint budget');
      }
      model.traverse(m => {
        if (m.isMesh && /:cw/.test(m.name)) {
          if (!m.material.map || !m.geometry.attributes.uv.array.every(Number.isFinite)) throw Error(m.name);
          mats.add(m.material);
        }
      });
    }
    let bustTris = 0;
    for (const entry of study.BUST_LANDMARKS.filter(m => m.name.startsWith('Busto di '))) {
      const model = entry.build();
      if (model.children.length !== 1 || !model.children[0].visible) throw Error(entry.name);
      bustTris += model.userData.tris;
    }
    return { bustTris, bytes, texBytes: Math.ceil(width * height * 4 * 4 / 3), changes: changes * 4,
      fullWire: old.byteLength, churchMats: mats.size, models: models.length };
  });
  // The former non-indexed geometry alone took 130,152 bytes.
  assert.ok(stats.bytes + stats.texBytes <= 130152);
  assert.ok(stats.changes > 0 && stats.changes < stats.fullWire);
  assert.equal(stats.churchMats, 4);
  assert.ok(stats.bustTris > 0 && stats.bustTris < 4368);
  console.log(stats);
} finally {
  await browser.close();
}
