// tools/release/withbrowser.sh node tools/tests/tree-lod.mjs [gallery.png]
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
    const species = 'plane plane_b plane_bare plane_bare_b holm holm_b stone stone_b tree ficus orange jacaranda macchia oleander aleppo cypress cypress_b palm_fan_a palm_fan_b palm_fan_c palm_date_a palm_date_b'.split(' ');
    const gallery = document.createElement('canvas');
    const size = 158, rows = Math.ceil(species.length/2);
    gallery.width = 6 * size;
    gallery.height = size * rows;
    const ctx = gallery.getContext('2d');
    const renderer = new T.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});
    renderer.setSize(size, size);
    const scene = new T.Scene(), sun = new T.DirectionalLight(0xfff3dc, 2.35);
    sun.position.set(-5, 8, 4);
    scene.add(sun, new T.HemisphereLight(0xe7f5ff, 0xffd6af, 1.95));
    scene.background = new T.Color(0xc6ddeb);
    const mat = treeDetail(new T.MeshStandardMaterial({vertexColors:true, roughness:0.9, side:T.DoubleSide}));
    const counts = {}, area = {}, gaps = {}, cards = {stone: [], stone_b: [], aleppo: []};
    const scratch = document.createElement('canvas');
    scratch.width = scratch.height = size;
    const check = scratch.getContext('2d',{willReadFrequently:true});
    for (const [idx, name] of species.entries()) {
      const row = idx % rows, offset = Math.floor(idx / rows)*3;
      counts[name] = [];
      const base = treeGeo(name);
      base.computeBoundingBox();
      const {min, max} = base.boundingBox;
      const half = Math.max(Math.abs(min.x), max.x, (max.y-min.y)*.5) * 1.08;
      const camera = new T.OrthographicCamera(-half, half, half, -half, .1, 80);
      camera.position.set(0, (min.y+max.y)*.5, 40);
      for (const [i,level] of [false,true,2].entries()) {
        const g = treeGeo(name, level);
        g.computeBoundingBox();
        if (g.boundingBox.min.y > .02) throw Error('missing foot '+name);
        if (!Object.values(g.attributes).every(a => a.array.every(Number.isFinite))) throw Error('nonfinite '+name);
        // The plane plate and ordinary bark rectangles share one atlas
        // cell. No triangle may interpolate across the internal seam.
        const uv=g.attributes.uv;
        let plates=0;
        for(let k=0;k<uv.count;k+=3){
          let n=0;
          for(let j=k;j<k+3;j++){
            const u=uv.getX(j);
            if(uv.getY(j)<.5 && u>.40625 && u<.5)n++;
          }
          if(n && n!==3)throw Error('bark seam '+name);
          if(n)plates++;
        }
        if(Boolean(plates)!==name.startsWith('plane'))throw Error('plane bark '+name);
        if (level === 2 || cards[name]) {
          let total = 0;
          const tri = new T.Triangle();
          for (let k=0; k<g.attributes.position.count; k+=3) {
            if (level !== 2 && g.attributes.uv.getY(k) <= .5) continue;
            total += tri.setFromAttributeAndIndices(g.attributes.position,k,k+1,k+2).getArea();
          }
          if (level === 2) area[name] = total;
          else cards[name].push(total);
        }
        if(name==='aleppo' && level===2){
          const leaves = geo => {
            const a=geo.attributes, values=[];
            for(let k=0;k<a.uv.count;k++) if(a.uv.getY(k)>.5){
              for(const attr of [a.position,a.normal,a.uv,a.color])
                for(let j=0;j<attr.itemSize;j++) values.push(attr.array[k*attr.itemSize+j]);
            }
            return values;
          };
          const far=leaves(g),mid=leaves(treeGeo(name,true));
          if(!far.length || far.length!==mid.length || far.some((x,i)=>x!==mid[i]))
            throw Error('Aleppo crown changed at far transition');
          if(g.attributes.position.count/3>56)throw Error('Aleppo far geometry budget');
        }
        counts[name].push(g.attributes.position.count / 3);
        const mesh = new T.InstancedMesh(g, mat, 1);
        scene.add(mesh);
        renderer.render(scene, camera);
        if (renderer.info.render.calls !== 1) throw Error('draw count changed');
        ctx.drawImage(renderer.domElement, size*(offset+i), size*row);
        // Sweep each mesh from street level. There must be at
        // least one non-sky pixel on every row between trunk and crown.
        for (const angle of [0, .74, 1.53, 2.26]) {
          mesh.setMatrixAt(0,new T.Matrix4().makeRotationY(angle));
          mesh.instanceMatrix.needsUpdate = true;
          renderer.render(scene,camera);
          check.drawImage(renderer.domElement,0,0);
          const data = check.getImageData(0,0,size,size).data;
          let empty = 0, worst = 0;
          const rowAt = fraction => Math.floor(size*(.5 + (camera.position.y - max.y*fraction)/(2*half)));
          for (let y=rowAt(.67); y<rowAt(.08); y++) {
            let solid = false;
            for (let x=0; x<size; x++) if (data[4*(y*size+x)+2]<220) { solid = true; break; }
            empty = solid ? 0 : empty+1;
            worst = Math.max(worst,empty);
          }
          if (worst) gaps[name+'_'+i] = Math.max(worst,gaps[name+'_'+i]||0);
        }
        scene.remove(mesh);
        if (i===0) ctx.fillText(name,size*offset+2,size*row+11);
      }
    }
    return {counts,area,gaps,cards,png:gallery.toDataURL()};
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result.gaps, {});
  // Previous production candidate, one instance of each model. Preserve
  // the individual tier ceilings so cheaper shrubs cannot mask a costly oak.
  const limits = {
    plane: [462, 208, 24],
    plane_b: [384, 212, 24],
    plane_bare: [398, 188, 62],
    plane_bare_b: [372, 168, 56],
    holm: [444, 268, 42],
    holm_b: [312, 167, 34],
    stone: [568, 316, 34],
    stone_b: [394, 218, 28],
    tree: [412, 181, 34],
    ficus: [1334, 410, 94],
    orange: [348, 158, 98],
    jacaranda: [366, 141, 34],
    macchia: [164, 60, 36],
    oleander: [184, 116, 70],
    aleppo: [238, 74, 56],
    cypress: [82, 66, 54],
    cypress_b: [82, 66, 54],
    palm_fan_a: [532, 248, 130],
    palm_fan_b: [596, 258, 140],
    palm_fan_c: [444, 218, 120],
    palm_date_a: [491, 252, 109],
    palm_date_b: [557, 276, 113],
  };
  assert.deepEqual(Object.keys(result.counts).sort(),Object.keys(limits).sort());
  const totals = [0,0,0];
  for (const [name, levels] of Object.entries(result.counts)) {
    assert.equal(levels.length, 3);
    levels.forEach((n,i) => {
      assert.ok(n > 0 && n <= limits[name][i], name+' triangle budget '+i);
      totals[i] += n;
    });
  }
  console.log('All variants, near / middle / far', totals);
  // Viale Ercole, near and medium. Keep the light through the crowns
  // without losing the mass of the umbrella or adding extra overdraw.
  const pineBudgets = {
    stone:   [[570,316], [1706,385]],
    stone_b: [[394,218], [1158,256]],
    aleppo:  [[238,74], [353,260]]
  };
  for (const [key, [triangles, cards]] of Object.entries(pineBudgets)) {
    for (let i=0; i<2; i++) {
      assert.ok(result.counts[key][i] <= triangles[i], key+' triangle budget '+i);
      const a = result.cards[key][i];
      assert.ok(a <= cards[i] && a >= .95*cards[i], key+' leaf card area '+i);
    }
  }
  const before = {
    plane:24, plane_b:24, plane_bare:90, plane_bare_b:76, holm:120, holm_b:98,
    stone:126, stone_b:98, tree:92, ficus:230, jacaranda:94
  };
  let triangles = 0, area = 0;
  for (const [key, budget] of Object.entries(before)) {
    const n = result.counts[key][2];
    assert.ok(n <= budget, key+' far triangle budget');
    triangles += n;
    area += result.area[key];
  }
  // More coverage on repaired bare branches, less on overlapping foliage.
  // This sums 3D triangle surface area, not measured GPU time.
  assert.ok(area <= 2302);
  console.log({variants:Object.keys(result.counts).length, triangles, area, gaps:result.gaps});
  if (process.argv[2]) writeFileSync(process.argv[2],Buffer.from(result.png.split(',')[1],'base64'));
} finally {
  await browser.close();
}
