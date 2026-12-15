// tools/release/withbrowser.sh node tools/tests/piazza-cappuccini.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { OUT_OVEST } from "./src/landmarks/lmc-out-ovest.js";
    export { CAPPUCCINI } from "./src/landmarks/lmc-d.js";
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
    const { hooks, OUT_OVEST, CAPPUCCINI } = study;
    hooks.ground = (x,z) => 50+(z-440)*.02;
    const id = 'w747164879';
    const owners = [CAPPUCCINI,...OUT_OVEST].filter(l => l.skipIds.includes(id));
    if (owners.length !== 1 || owners[0] === CAPPUCCINI) throw Error('Duplicate church footprint');
    const convent = CAPPUCCINI.build(), church = owners[0].build();
    // The earlier convent model built a second church over the nave.
    // Sample triangle centres well inside the nave, clear of shared walls.
    const [ring] = church.userData.solids[0];
    if (ring.length !== 18) throw Error('Changed church collision polygon');
    for (const { geometry } of convent.children) {
      const { index, attributes: { position } } = geometry;
      const at = i => index ? index.getX(i) : i;
      for (let i=0;i<(index || position).count;i+=3) {
        const ids = [at(i),at(i+1),at(i+2)];
        const x = ids.reduce((s,j)=>s+position.getX(j),0)/3;
        const z = ids.reduce((s,j)=>s+position.getZ(j),0)/3;
        if (Math.hypot(x+1913,z-438) < 6) throw Error('Convent occupies the nave');
      }
    }
    const front = church.children.find(m => m.name.endsWith(':owPace'));
    const { uv, normal } = front.geometry.attributes;
    const faces = new Set();
    for (let i=0;i<uv.count;i++) {
      const v = uv.getY(i);
      if (v > .5 && normal.getX(i) < -.9) faces.add('west');
      else if (v < .5 && normal.getZ(i) > .9) faces.add('south');
      else throw Error('Wrong facade orientation or atlas row');
    }
    const { width,height } = front.material.map.image;
    const draws = convent.children.length+church.children.length;
    const tris = convent.userData.tris+church.userData.tris;
    return { draws, tris, faces:faces.size, pixels: width*height };
  });
  console.log(stats);
  assert.equal(stats.faces,2);
  assert.ok(stats.draws <= 7);
  assert.ok(stats.tris <= 1450);
  assert.ok(stats.pixels <= 512*308+208*576); // previous owPace + cpChurch
} finally {
  await browser.close();
}
