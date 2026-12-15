// tools/release/withbrowser.sh node tools/tests/roccella-depot.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { OUT_EST } from "./src/landmarks/lmc-out-est.js";
    export { TANKS } from "./src/landmarks/roccella-tanks.js";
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
    const { hooks,TANKS,OUT_EST } = study;
    hooks.ground = (x,z) => 18+(z-2700)*.012;
    const site = OUT_EST.find(l => l.name.startsWith('Deposito'));
    const model = site.build();
    const mesh = model.children.find(m=>m.name.endsWith(':oeTank'));
    const { position: pos,normal,uv } = mesh.geometry.attributes;
    let minGap=Infinity;
    for (const [i,{x,z,r}] of TANKS.entries()) {
      if (Math.hypot(x-site.x,z-site.z)+r > site.radius) throw Error('Site extent too small');
      for (const t of TANKS.slice(i+1)) minGap = Math.min(minGap,Math.hypot(x-t.x,z-t.z)-r-t.r);
    }
    const shell=[],lids=[];
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      const lid = normal.getY(i)>.9;
      if (lid !== (uv.getY(i)<.5)) throw Error('Atlas row mismatch');
      (lid ? lids : shell).push([x,y,z]);
    }
    // Check actual welded lid and wall geometry, including both endpoints
    // of each collision segment. This catches rotated or undersized lids.
    for (const [x,z,u,v] of site.walls) {
      for (const [a,b] of [[x,z],[u,v]]) {
        const near = ([px,,pz])=>Math.hypot(px-a,pz-b)<.001;
        const top = Math.max(...shell.filter(near).map(p=>p[1]));
        const cap = lids.find(near);
        if (!cap || !Number.isFinite(top) || Math.abs(cap[1]-top)>.001) throw Error('Open rim at '+a+','+b);
      }
    }
    return { tanks:TANKS.length, draws:model.children.length, tris:model.userData.tris, minGap,
      walls:site.walls.length, facets:TANKS.reduce((n,t)=>n+t.seg,0) };
  });
  console.log(stats);
  assert.equal(stats.tanks,31);
  assert.equal(stats.facets,stats.walls);
  assert.ok(stats.minGap>1);
  assert.ok(stats.draws<=3);
  assert.ok(stats.tris<=1654);
} finally {
  await browser.close();
}
