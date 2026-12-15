// tools/release/withbrowser.sh node tools/tests/mondello-harbour.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { OUT_MONDELLO_HARBOUR } from "./src/landmarks/lmc-out-mondello-harbour.js";
    export { MN_HARBOUR } from './src/landmarks/lmc-mondello.js';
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
    // Flat seabed keeps every berth available, including the shoreward ends.
    study.hooks.ground = () => -1;
    const shore = study.MN_HARBOUR.build();
    if (shore.children.some(m => /:(flat|mnTerra)/.test(m.name))) throw Error('Submerged quay furniture');
    const build = study.OUT_MONDELLO_HARBOUR[0].build;
    const { children, userData } = build();
    const marina = children.find(m => m.name.endsWith(':mnMarina'));
    const { index, attributes: { position, uv, normal } } = marina.geometry;
    if (!uv.array.every(v => v >= 0 && v <= 1)) throw Error('UV outside the marina sheet');
    const decks = [], edges = [];
    // The seven gunwale points are a five triangle fan in the upper left of the sheet.
    const at = i => index ? index.getX(i) : i;
    const point = i => [position.getX(at(i)), position.getZ(at(i))];
    for (let i=0; i<(index || position).count; i+=3) {
      const j = at(i);
      if (uv.getX(j) >= .75 && uv.getY(j) < 1-88/256 && normal.getY(j) > .99) {
        edges.push([point(i),point(i+1)], [point(i+2),point(i+5)]);
        i += 3;
        continue;
      }
      if (uv.getX(j) >= .75 || uv.getY(j) < 1-152/256) continue;
      if (normal.getY(j) < .85) throw Error('Reversed or tilted deck');
      const rim = [0,1,2,5,8,11,14].map(k => point(i+k));
      if (position.getY(at(i+5)) < .46) throw Error('Bow must be raised');
      decks.push(rim);
      i += 12;
    }
    function edgeDistance([x,z]) {
      return Math.min(...edges.map(([[a,b],[c,d]]) => {
        const u = c-a, v = d-b;
        const t = Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)/(u*u+v*v)));
        return Math.hypot(x-a-u*t,z-b-v*t);
      }));
    }
    for (const deck of decks) {
      if (Math.abs(edgeDistance(deck[0])-.3) > .01 || edgeDistance(deck[3]) < 1)
        throw Error('Stern must face the pier with 30cm of clearance at '+deck[0]);
    }
    // A separating axis between each pair of convex hulls rules out adjacent
    // boats clipping, including at opposite ends of different pontoons.
    function separated(a,b) {
      return a.some(([x,z],i) => {
        const [u,v] = a[(i+1)%a.length];
        const project = ([px,pz]) => px*(v-z) - pz*(u-x);
        return Math.max(...a.map(project)) < Math.min(...b.map(project))
          || Math.min(...a.map(project)) > Math.max(...b.map(project));
      });
    }
    for (const [i,a] of decks.entries()) for (const b of decks.slice(i+1)) {
      if (!separated(a,b) && !separated(b,a)) throw Error('Overlapping boats at '+a[0]+' and '+b[0]);
    }
    const rebuilt = build().children.find(m => m.name === marina.name);
    if (marina.material !== rebuilt.material) throw Error('Marina sheet recreated');
    if (!position.array.every((v,i) => v === rebuilt.geometry.attributes.position.array[i])) throw Error('Berths changed on reload');
    const { width, height } = marina.material.map.image;
    return { boats: decks.length, draws: children.length, triangles: userData.tris, width, height };
  });
  console.log(stats);
  assert.equal(stats.draws, 2);
  assert.ok(stats.boats >= 125);
  assert.ok(stats.triangles <= 5500);
  assert.deepEqual([stats.width, stats.height],[256,256]);
} finally {
  await browser.close();
}
