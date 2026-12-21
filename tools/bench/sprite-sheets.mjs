// tools/release/withbrowser.sh node tools/bench/sprite-sheets.mjs dist
// Compare the production images and the actual crowd texture against the original PNGs.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const root = path.resolve(process.argv[2] || 'dist');
const files = ['assets/peds/lpc/atlas', 'assets/textures/sprites/scrub'].map(base => {
  const dir = path.dirname(base);
  const names = fs.readdirSync(path.join(root, dir)).filter(f => f.startsWith(path.basename(base) + '.') && f.endsWith('.webp'));
  if (names.length !== 1) throw Error('Expected one WebP for ' + base);
  return { base, file: names[0], url: dir + '/' + names[0] };
});
// Compare raw RGBA before browser alpha premultiplication can introduce rounding.
const sharp = require('sharp');
for (const { base, url } of files) {
  const decode = file => sharp(path.join(root, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [png, webp] = await Promise.all([decode(base + '.png'), decode(url)]);
  if (png.info.width !== webp.info.width || png.info.height !== webp.info.height || !png.data.equals(webp.data))
    throw Error('Pixel mismatch in ' + base);
}
const workerFile = fs.readdirSync(path.join(root, 'js')).find(f=>/^worker\..+\.js$/.test(f));
if (!workerFile) throw Error('Missing worker bundle');
const bundle = await require('esbuild').build({
  entryPoints: ['assets/peds/lpc/atlas.js'], bundle: true, write: false, globalName: 'lpc',
  nodePaths: [path.resolve('tools/build/node_modules')],
  define: { __PD_ATLAS__: JSON.stringify(files[0].file) },
});
const { server, port } = await startServer(root, '');
try {
  const browser = await require('puppeteer-core').launch({ executablePath: process.env.PD_CHROME, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage();
    await page.goto('http://localhost:' + port + '/version.json');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result=await page.evaluate(async ({files,workerFile}) => {
      async function pixels(url) {
        const img = await createImageBitmap(await (await fetch(url)).blob());
        const cv = document.createElement('canvas'), w = cv.width = img.width, h = cv.height = img.height;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, w, h).data;
        img.close(); cv.width = cv.height = 0;
        return { data, w, h };
      }
      const { data, w, h } = await pixels(files[0].base + '.png');
      const view = document.createElement('canvas');
      view.id = 'view'; document.body.append(view);
      const worker = new Worker('/js/'+workerFile,{type:'module'});
      let calls=0;
      const dispatch=(name,payload,transfer)=>new Promise((resolve,reject)=>{
        worker.onmessage=({data})=>data.error ? reject(Error(data.error)) : resolve(data.value);
        worker.onerror=reject;
        worker.postMessage({name,payload, id:++calls},transfer);
      });
      const results=[];
      for (const mode of ['page','worker','lost','mask','failed3d']) {
        let failed=false, restored=0;
        const run=async (...args)=>{
          restored++;
          if(mode==='lost'){
            args[1].close();
            throw Error('Lost bitmap');
          }
          try { return await dispatch(...args); }
          catch(e) { failed=true; throw e; }
        };
        const start=performance.now();
        const atlas=lpc.createLpcAtlas([], 'assets/peds/lpc/',mode==='page'?null:run,mode==='mask'||mode==='failed3d');
        const deadline=performance.now()+10000;
        const ready=async(mask=false)=>{
          while ((!atlas.stats.loaded || atlas.stats.mask!==mask) && performance.now()<deadline) await new Promise(r=>setTimeout(r,5));
          if (!atlas.stats.loaded || atlas.stats.mask!==mask || atlas.farW!==w || atlas.farH!==h || failed) throw Error('Failed '+mode);
          if (atlas.stats.farBytes!==w*h*(mask?1:2) || !atlas.far.generateMipmaps) throw Error('Unexpected atlas storage');
          for (let i=0,k=0;i<w*h;i++,k+=4) {
            const opaque=data[k+3]>127,shift=opaque?3:6;
            const ref=mask?Number(opaque)*255:(data[k]>>shift)*2048+(data[k+1]>>shift)*64+(data[k+2]>>shift)*2+Number(opaque);
            if(atlas.far.image.data[i]!==ref)throw Error(mode+' packed texel '+i);
          }
        };
        await ready();
        atlas.far.onUpdate();
        if(mode==='mask' || mode==='failed3d') atlas.crowdReady(mode==='mask');
        if(mode==='mask') {
          await ready(true);
          atlas.far.onUpdate();
        }
        results.push([mode,w*h,Math.round(performance.now()-start),atlas.stats.farBytes]);
        view.dispatchEvent(new Event('webglcontextlost'));
        const { data: blank, width, height } = atlas.far.image;
        if (atlas.stats.loaded || width !== 1 || height !== 1 || blank?.length !== 1 || blank[0] !== 0)
          throw Error('No valid placeholder during context recovery');
        view.dispatchEvent(new Event('webglcontextrestored'));
        await ready(mode==='mask');
        if(mode!=='page' && restored!==2)throw Error('Restoration skipped');
        atlas.dispose();
      }
      worker.terminate();
      if(calls!==6)throw Error('Pool task bypassed');
      return results;
    }, {files,workerFile});
    console.log(result);
    console.log('Both sprite sheets and packed crowd texture match.');
  } finally { await browser.close(); }
} finally { server.close(); }
