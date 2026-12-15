// Regenerate with tools/release/withbrowser.sh node tools/textures/treefar.mjs
// Each field is [near model, width in metres, height in metres]. A 1/8-cell
// guard around each photograph keeps the neighbours out of distant mips.
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('tools/build/package.json'));
const { buildSync } = require('esbuild'), puppeteer = require('puppeteer-core'), sharp = require('sharp');
const { outputFiles } = buildSync({
  stdin: {contents: `
    export * as T from 'three';
    export { treeGeo } from './src/props/treegeo.js';
    export { leafAtlas } from './src/props/tree-detail.js';
    export { portraits } from './src/props/tree-portraits.js';
  `, resolveDir: process.cwd()},
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, format: 'iife', globalName: 'canopy', write: false
});
const browser = await puppeteer.launch({executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const p = await browser.newPage();
  p.on('pageerror', e => { throw e; });
  await p.addScriptTag({content: outputFiles[0].text});
  const data = await p.evaluate(() => {
    const { T, treeGeo, leafAtlas, portraits } = canopy;
    const size = 512, renderer = new T.WebGLRenderer({alpha: true, antialias: true});
    renderer.setSize(size * 4, size * 4);
    const scene = new T.Scene(), light = new T.DirectionalLight(0xfff5db, 1.85);
    light.position.set(4, 9, 3);
    scene.add(light, new T.HemisphereLight(0xffffff, 0xffefdb, 2.1));
    const mat = new T.MeshLambertMaterial({map: leafAtlas(), alphaTest: 0.42, vertexColors: true, side: T.DoubleSide});
    renderer.autoClear = false;
    renderer.setClearColor(0,0); renderer.clear();
    portraits.forEach(([name,w,h],i) => {
      const tree = new T.Mesh(treeGeo(name), mat);
      tree.rotation.y = i * 1.8;
      const camera = new T.OrthographicCamera(-w*2/3, w*2/3, h*7/6, -h/6, 0.1, 60);
      camera.position.set(0, 0, 30);
      scene.add(tree);
      const b = new T.Box3().setFromObject(tree, true);
      if (b.min.x < -w/2 || b.max.x > w/2 || b.max.y > h) throw new Error("Increase frame for " + name);
      renderer.setViewport((i%4)*size, Math.floor(i/4)*size, size, size);
      renderer.render(scene,camera);
      scene.remove(tree);
    });
    return renderer.domElement.toDataURL();
  });
  // Straight RGB at the silhouette is essential for mipmaps. Fill transparent
  // pixels with neighbouring foliage before compression.
  const rgba = await sharp(Buffer.from(data.split(',')[1], 'base64')).resize(512,512).raw().toBuffer();
  const side=512, n=side*side, known=new Uint8Array(n), q=new Uint32Array(n);
  let head=0, tail=0;
  for (let i=0;i<n;i++) if (rgba[i*4+3] > 96) { known[i]=1; q[tail++]=i; }
  if (!tail) throw new Error('Tree bake was empty');
  while(head < tail) {
    const i=q[head++];
    for (const k of [i+side,i-side,i-1,i+1]) {
      if(k<0 || k>=n || known[k] || (i>>16)!==(k>>16) || (i%side>>7)!==(k%side>>7)) continue;
      known[k]=1; q[tail++]=k;
      for(let c=0;c<3;c++) rgba[k*4+c]=rgba[i*4+c];
    }
  }
  await sharp(rgba, {raw:{width:side,height:side,channels:4}}).webp({quality:80,alphaQuality:84,exact:true,effort:5}).toFile('assets/textures/sprites/treefar.webp');
} finally { await browser.close(); }
