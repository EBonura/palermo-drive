// tools/release/withbrowser.sh node tools/tests/ficus.mjs [gallery.png] [baseline.png]
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const bundle = require('esbuild').buildSync({
  stdin: { contents: `
    export * as T from 'three';
    export { treeGeo } from './src/props/treegeo.js';
    export { treeDetail } from './src/props/tree-detail.js';
  `, resolveDir: process.cwd() },
  write: false, globalName: 'flora', bundle: true, nodePaths: [resolve('tools/build/node_modules')]
});
const browser = await require('puppeteer-core').launch({
  executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu']
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const result = await page.evaluate(() => {
    const { T, treeGeo, treeDetail } = flora;
    const g = treeGeo('ficus',true);
    g.computeBoundingBox();
    const size=220;
    const gallery=document.createElement('canvas');
    gallery.width=4*size;
    gallery.height=4*size;
    const ctx=gallery.getContext('2d');
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(size,size);
    const scene=new T.Scene(), sun=new T.DirectionalLight(0xfff3dc,2.35);
    sun.position.set(-5,8,4);
    scene.add(sun,new T.HemisphereLight(0xe7f5ff,0xffd6af,1.95));
    const mat=treeDetail(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide}));
    const mesh=new T.InstancedMesh(g,mat,1);
    scene.add(mesh);
    const camera=new T.OrthographicCamera(-12,12,12,-12,.1,95);
    const calls=[];
    for (let i=0; i<16; i++) {
      const az=i*Math.PI/4;
      const elevation=i<8 ? -.095 : .75;
      const r=48*Math.cos(elevation);
      camera.position.set(r*Math.cos(az),6+48*Math.sin(elevation),r*Math.sin(az));
      camera.lookAt(0,6,0);
      renderer.render(scene,camera);
      calls.push(renderer.info.render.calls);
      ctx.drawImage(renderer.domElement,size*(i%4),size*Math.floor(i/4));
    }
    const tri=new T.Triangle();
    const {position:p,uv}=g.attributes;
    let area=0, cards=0;
    for (let k=0;k<p.count;k+=3) {
      const a=tri.setFromAttributeAndIndices(p,k,k+1,k+2).getArea();
      area+=a;
      if(uv.getY(k)>.5) cards+=a;
    }
    return {count:p.count/3,calls,area,cards,bounds:g.boundingBox,png:gallery.toDataURL()};
  });
  assert.deepEqual(errors,[]);
  assert.ok(result.calls.every(n=>n===1));
  const { png,calls,...stats }=result;
  // Original mid-distance tree: 868 triangles, 2,428 square metres of
  // triangle surface of which 1,911 were double-sided alpha-tested cards.
  assert.ok(stats.count <= 420 && stats.area < 2200 && stats.cards < 1750);
  const { min, max }=stats.bounds;
  // The crown of the released tree reaches -11.15, -.07, -9.92 to 12.09, 15.94, 10.46: it must not shrink.
  assert.ok(min.x < -11 && min.y < .01 && min.z < -9.8);
  assert.ok(max.x > 12 && max.y > 15.8 && max.z > 10.3);
  const image=Buffer.from(png.split(',')[1],'base64');
  if (process.argv[2]) writeFileSync(process.argv[2],image);
  if (process.argv[3]) {
    const sharp=require('sharp');
    const [before,after]=await Promise.all([process.argv[3],image].map(v=>sharp(v).extractChannel('alpha').raw().toBuffer()));
    assert.equal(before.length,after.length);
    let shared=0, total=0, worst=1;
    for(let i=0;i<16;i++) {
      let both=0, either=0;
      for(let y=0; y<220; y++) for(let x=0; x<220; x++) {
        const k=(Math.floor(i/4)*220+y)*880+(i%4)*220+x;
        if (before[k]>127 || after[k]>127) either++;
        if (before[k]>127 && after[k]>127) both++;
      }
      shared+=both; total+=either;
      worst=Math.min(worst,both/either);
    }
    assert.ok(shared/total > .98 && worst > .97);
    console.log({silhouetteOverlap:shared/total, worst});
  }
  console.log(stats);
} finally {
  await browser.close();
}
