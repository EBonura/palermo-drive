// tools/release/withbrowser.sh node tools/tests/sant-agata.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { SANT_AGATA } from "./src/landmarks/lmc-towns.js";
    export { paintAgataFront } from "./src/landmarks/agata-facade.js";
    export { hooks } from './src/core/core.js';
  `, resolveDir: process.cwd() },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, format: 'iife', globalName: 'study',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  const p = await browser.newPage();
  await p.evaluate(() => { window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] }; });
  await p.addScriptTag({ content: outputFiles[0].text });
  const stats = await p.evaluate(() => {
    const { hooks, SANT_AGATA, paintAgataFront } = study;
    hooks.ground = (x,z) => (z-4275)*.08;
    const site = SANT_AGATA.build();
    const face = site.children.find(m => m.name.endsWith(':vbAgFront'));
    const { uv, normal } = face.geometry.attributes;
    if (!uv.array.every(v => v >= 0 && v <= 1)) throw Error('Wrapped front atlas');
    for (let i=0;i<normal.count;i++) {
      if (normal.getZ(i) > -.9) throw Error('Facade must face Piazza Matrice');
    }
    const canvas = document.createElement('canvas');
    const { width,height } = face.material.map.image;
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext('2d');
    paintAgataFront(g,width,height);
    const light = (x,y) => g.getImageData(x*width/310,y*height/400,1,1).data[0];
    if (light(155,113)>70 || light(155,306)>110 || light(54,300)<155 || light(254,300)<155)
      throw Error('Missing oculus or single central portal');
    return { draws: site.children.length, tris:site.userData.tris, width,height, solids:site.userData.solids.length };
  });
  console.log(stats);
  assert.equal(stats.solids,1);
  assert.ok(stats.draws <= 4);
  assert.ok(stats.tris <= 442);
  assert.ok(stats.width*stats.height <= 256*320);
} finally {
  await browser.close();
}
