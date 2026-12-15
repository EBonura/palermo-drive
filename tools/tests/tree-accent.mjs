// tools/release/withbrowser.sh node tools/tests/tree-accent.mjs [gallery.png] [--lod]
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const bundle = require('esbuild').buildSync({
  stdin: { contents: `
    export * as T from 'three';
    export { treeGeo } from './src/props/treegeo.js';
    export * as spray from './src/props/tree-accent.js';
    export { treeDetail, leafAtlas } from './src/props/tree-detail.js';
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
  const result = await page.evaluate(lod => {
    const { T, treeGeo, leafAtlas, treeDetail } = flora;
    const cv = leafAtlas().image;
    const { CITRUS, OLEANDER, SPRAY_RADIUS:R, SPRAY_Y:Y } = flora.spray;
    const pixels = cv.getContext('2d');
    if (!pixels.getImageData(890, 378, 12, 12).data.every(b => b === 255)) throw Error('solid sample polluted');
    for (const center of [CITRUS, OLEANDER]) {
      const dim = 2 * R;
      const rgba = pixels.getImageData(center-R, Y-R, dim, dim).data;
      let flowers = 0, leaves = 0;
      for (let y = 0; y < dim; y++) for (let x = 0; x < dim; x++) {
        const k = (y * dim + x) * 4;
        if (!rgba[k+3]) continue;
        if (Math.min(x, y, dim-1-x, dim-1-y) < 2) throw Error('clipped spray at '+[center,x,y,rgba[k+3]]);
        if (rgba[k+3] < 128) continue;
        if (rgba[k] > 120 && (center === CITRUS ? rgba[k+2]<30 : rgba[k+2]>30)) flowers++;
        if (rgba[k+1] > rgba[k]) leaves++;
      }
      if (leaves < 800 || flowers < 100) throw Error('missing spray art');
    }
    const gallery = document.createElement('canvas');
    const size = 370;
    gallery.width = 3 * size;
    gallery.height = size * 2;
    const ctx = gallery.getContext('2d');
    const renderer = new T.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});
    renderer.setSize(size, size);
    const scene = new T.Scene(), sun = new T.DirectionalLight(0xfff3dc, 2.35);
    sun.position.set(-5, 8, 4);
    scene.add(sun, new T.HemisphereLight(0xe7f5ff, 0xffd6af, 1.95));
    scene.background = new T.Color(0xc6ddeb);
    const mat = treeDetail(new T.MeshStandardMaterial({vertexColors:true, roughness:0.9, side:T.DoubleSide}));
    const counts = {}, area = {};
    for (const [row, species] of ['orange', 'oleander'].entries()) {
      area[species] = [];
      counts[species] = [false,true,2].map(level => {
        const g = treeGeo(species, level);
        if (g.userData.solidTree || !g.attributes.uv.array.every(u => u>=0 && u<=1)) throw Error(species);
        const { position, normal, uv } = g.attributes;
        if (![position,normal].every(a => a.array.every(Number.isFinite))) throw Error('nonfinite vertex');
        let printed = 0, a = 0, grounded = 0;
        // A thin trunk used to go missing altogether at the far tier.
        if (species === 'orange') {
          for (let i = 0; i < position.count; i++) if (position.getY(i) < .01) grounded++;
          if (grounded < 3) throw Error('unsupported crown');
        }
        const tri = new T.Triangle();
        for (let i = 0; i < position.count; i+=3) {
          tri.setFromAttributeAndIndices(position, i, i+1, i+2);
          a += tri.getArea();
          if (uv.getX(i) > .75 && uv.getY(i) > .25 && uv.getY(i) < .5) {
            const cx = row ? OLEANDER : CITRUS;
            for (let j=i; j<i+3; j++) if (Math.abs(uv.getX(j)*cv.width-cx)!==R ||
              Math.abs((1-uv.getY(j))*cv.height-Y)!==R) throw Error('wrong species UV');
            printed++;
          }
        }
        if (!printed || printed % 2) throw Error('missing printed quad');
        area[species].push(Math.round(a*100)/100);
        return position.count / 3;
      });
      const half = row ? 1.56 : 2.76;
      const camera = new T.OrthographicCamera(-half, half, half, -half, .1, 40);
      camera.position.set(0, half*.86, 12);
      for (const [i,angle] of [0,2.05,4.21].entries()) {
        const mesh = new T.InstancedMesh(treeGeo(species, lod ? [false,true,2][i] : false), mat, 1);
        scene.add(mesh);
        mesh.setMatrixAt(0, new T.Matrix4().makeRotationY(lod ? 0 : angle));
        mesh.instanceMatrix.needsUpdate = true;
        renderer.render(scene, camera);
        if (renderer.info.render.calls !== 1) throw Error('draw count changed');
        ctx.drawImage(renderer.domElement, size*i, size*row);
        scene.remove(mesh);
      }
    }
    return { counts, area, width:cv.width, height:cv.height, png:gallery.toDataURL() };
  }, process.argv.includes('--lod'));
  assert.deepEqual(errors, []);
  assert.deepEqual([result.width, result.height], [1024, 512]);
  // Baseline before replacing the free-standing coloured triangles.
  // Surface area is a proxy for raster cost, independent of camera angle.
  for (const [species, tris, area] of [
    ['orange', [352,162,98], [254.16,107.83,57.66]],
    ['oleander', [268,200,138], [66.34,48.32,25.37]]
  ]) {
    assert.ok(result.counts[species].every((t,i) => t <= tris[i]), species + ' triangle budget');
    assert.ok(result.area[species].every((a,i) => a <= area[i]), species + ' surface area budget');
  }
  console.log(result.counts, result.area);
  if (process.argv[2] && !process.argv[2].startsWith('--')) writeFileSync(process.argv[2],Buffer.from(result.png.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
