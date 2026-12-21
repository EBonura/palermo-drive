// tools/release/withbrowser.sh node tools/tests/bus-display.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {BUS_ROUTES} from '../../assets/traffic/bus-routes.js';

const require = createRequire(resolve('tools/build/package.json'));
const {outputFiles} = require('esbuild').buildSync({
  stdin: {contents: "export * as T from 'three'; export {busDisplay} from './src/traffic/bus-display.js';", resolveDir: process.cwd()},
  nodePaths: [resolve('tools/build/node_modules')], bundle: true, format: 'iife', globalName: 'boards', write: false
});
const rows = [...new Map(BUS_ROUTES.map(({ref,to}) => [ref+' '+to,{ref,to}])).values(), {ref:'',to:'ROSANERO'}];
const browser = await require('puppeteer-core').launch({executablePath: process.env.PD_CHROME, args:['--mute-audio','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addScriptTag({content: outputFiles[0].text});
  const result = await page.evaluate(rows => {
    const {T, busDisplay} = boards;
    let repaint;
    const native = busDisplay(rows, (tex, paint) => { repaint = paint; });
    const cv = native.map.image, {width, height} = cv;
    const pixels = () => cv.getContext('2d').getImageData(0,0,width,height).data;
    const initial = pixels();
    cv.width = cv.height = 1;
    cv.width = width; cv.height = height;
    repaint();
    if (pixels().some((x,i) => initial[i] !== x)) throw Error('Board repaint changed artwork');

    // Reference repeats each artwork pixel four times, as the old atlas did.
    const ref = document.createElement('canvas');
    ref.width = width*2; ref.height = height*2;
    const ctx = ref.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv,0,0,ref.width,ref.height);
    const legacy = new T.MeshBasicMaterial({map:new T.CanvasTexture(ref),toneMapped:false});
    Object.assign(legacy.map,{colorSpace:T.SRGBColorSpace,magFilter:T.NearestFilter,minFilter:T.LinearFilter,generateMipmaps:false});
    legacy.onBeforeCompile = sh => {
      const fragment = sh.fragmentShader;
      native.onBeforeCompile(sh);
      sh.fragmentShader = fragment;
    };

    const renderer = new T.WebGLRenderer(), gl = renderer.getContext();
    const scene = new T.Scene(), cam = new T.OrthographicCamera(-1,1,1,-1,.1,10);
    cam.position.z = 2;
    const geometry = new T.PlaneGeometry(2,2);
    const row = new T.InstancedBufferAttribute(new Float32Array(1),1);
    geometry.setAttribute('row',row);
    const mesh = new T.InstancedMesh(geometry,native,1);
    scene.add(mesh);
    let maxDelta = 0, checks = 0, lit = 0;
    for (const w of [23,57,93,128,157,192,220,255,256,267,341,512]) {
      const h = Math.round(w/8);
      renderer.setSize(w,h);
      function draw(material) {
        mesh.material = material;
        renderer.render(scene,cam);
        const data = new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return data;
      }
      for (const i of [0,.1,.5,.65,.8,1]) {
        row.array[0] = Math.round(i*(rows.length-1)); row.needsUpdate = true;
        const a = draw(legacy), b = draw(native);
        for (let j=0;j<a.length;j++) {
          maxDelta = Math.max(maxDelta, Math.abs(a[j]-b[j]));
          if (j%4===0 && b[j]>128) lit++;
        }
        checks++;
      }
    }
    return {width,height,checks,maxDelta,lit};
  }, rows);
  assert.deepEqual(errors,[]);
  assert.equal(result.width,128);
  assert.equal(result.height,16*rows.length);
  assert(result.lit>0);
  assert(result.maxDelta<=1, JSON.stringify(result)); // linear interpolation rounding
  console.log(result);
} finally { await browser.close(); }
