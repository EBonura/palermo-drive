// tools/release/withbrowser.sh node tools/tests/palm-fronds.mjs
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const bundle = require('esbuild').buildSync({
  stdin: { contents: `
    export * as T from 'three';
    export { treeGeo } from './src/props/treegeo.js';
    export { leafAtlas } from './src/props/tree-detail.js';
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
    const { T, treeGeo, leafAtlas } = flora;
    const rgba = leafAtlas().image.getContext('2d').getImageData(0,256,256,256).data;
    const tri = new T.Triangle(), report = {};
    for (const name of ['palm_date_a','palm_date_b','palm_fan_a','palm_fan_b','palm_fan_c']) {
      report[name] = [];
      for (const mid of [false,true]) {
        const { position, uv } = treeGeo(name,mid).attributes;
        const edges = new Map();
        let area = 0;
        for (let i=0; i<position.count; i+=3) {
          area += tri.setFromAttributeAndIndices(position,i,i+1,i+2).getArea();
          // Horizontal cross section of the feather cell at each bend
          // in the frond. All strips use the same outer edge.
          for (let k=i; k<i+3; k++) {
            const x = uv.getX(k)*1024;
            if (x>=256 || x===128) continue;
            const y = (1-uv.getY(k))*512-256;
            edges.set(y,Math.min(edges.get(y) ?? Infinity,Math.abs(x-128)));
          }
        }
        let gutter = null;
        if (name.startsWith('palm_date')) {
          const profile = [...edges].sort(([a],[b])=>a-b);
          if (profile.length !== (mid ? 3 : 4)) throw Error('Missing feather strip');
          // Check the outside of every painted texel against the tapered
          // sides, including the feather tips that point past the bend.
          gutter = Infinity;
          for (let y=0; y<256; y++) {
            let i=1;
            while (i<profile.length-1 && profile[i][0]<y) i++;
            const [a,wa]=profile[i-1], [b,wb]=profile[i];
            const w = wa + (wb-wa)*((wb<wa ? y+1 : y)-a)/(b-a);
            for (let x=0; x<256; x++) if (rgba[4*(y*256+x)+3])
              gutter=Math.min(gutter,w-Math.abs(x-127.5)-.5);
          }
        }
        report[name].push({triangles:position.count/3,area,gutter});
      }
    }
    return report;
  });
  // Index order is close, then medium. Area includes the trunk. The
  // previous date palms were 372/310 and 540/472 m² respectively.
  const limits = {
    palm_date_a: [[491,252],[251,220]],
    palm_date_b: [[557,276],[365,334]],
    palm_fan_a: [[532,248],[107,86]],
    palm_fan_b: [[596,258],[116,94]],
    palm_fan_c: [[444,218],[91,74]]
  };
  for (const [name,[triangles,areas]] of Object.entries(limits)) {
    for (const i of [0,1]) {
      const model = result[name][i];
      assert.ok(model.triangles <= triangles[i], name+' triangle count');
      assert.ok(model.area <= areas[i] && model.area > .94*areas[i], name+' area');
      if (name.startsWith('palm_date'))
        assert.ok(model.gutter >= 3, name+' clipped leaflets or insufficient mip margin');
    }
  }
  console.log(result);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
