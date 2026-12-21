// tools/release/withbrowser.sh node tools/tests/cabin-displays.mjs
import {readFileSync} from 'node:fs';
import {detachLostContext} from '../build/context-loss.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require = createRequire(resolve('tools/build/package.json'));
const {outputFiles} = await require('esbuild').build({
  plugins: [{ name: 'context-loss', setup(build) {
    build.onLoad({ filter: /three\.module\.js$/ }, file => ({
      contents: detachLostContext(readFileSync(file.path, 'utf8')),
    }));
  } }],
  stdin:{contents:"export * as T from 'three'; export * from './src/player/cockpit-display.js';",resolveDir:process.cwd()},
  bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser = await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage(), errors = [];
  page.on('console',m=>{ if (m.type()==='error' || /INVALID_OPERATION/.test(m.text())) errors.push(m.text()); });
  await page.addScriptTag({content:outputFiles[0].text});
  const result = await page.evaluate(async () => {
    const {T,createRadioTablet,createNavigationPhone,createBusCabin} = test;
    const renderer = new T.WebGLRenderer({preserveDrawingBuffer:true});
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(60,2,.01,10);
    const tablet = createRadioTablet(scene), phone = createNavigationPhone(scene), bus = createBusCabin(scene);
    const screens = new Set();
    scene.traverse(o => { if (o.material?.map && !o.material.map.image) screens.add(o.material.map); });
    const draw = () => {
      renderer.render(scene,camera);
      return renderer.info.memory.textures;
    };
    renderer.setSize(960,480);
    const warm = draw(); // one static bus trim texture
    if (screens.size!==3 || [...screens].some(t=>t.image)) throw Error('Allocated a blank screen during warm-up');
    tablet.update({title:'Radio Palifornia'});
    phone.update({revision:1,drawPortrait(){}},'Via Roma');
    bus.update({steer:0,vf:18},'kmh');
    const active = draw();
    const sizes = [...screens].map(t => [t.image.width,t.image.height]).sort();
    const canvas = renderer.domElement, original = canvas.toDataURL();
    const lose = renderer.getContext().getExtension('WEBGL_lose_context');
    function once(name) {
      return new Promise((resolve,reject) => {
        const timeout = setTimeout(()=>reject(Error(name+' timed out')),5000);
        canvas.addEventListener(name,()=>{clearTimeout(timeout);resolve();},{once:true});
      });
    }
    const lost = once('webglcontextlost');
    lose.loseContext();
    await lost;
    const gl = renderer.getContext(), err = gl.getError();
    if (err && err!==gl.CONTEXT_LOST_WEBGL) throw Error("Unexpected GL error "+err);
    const recovered = once('webglcontextrestored');
    setTimeout(() => lose.restoreContext(), 100);
    await recovered;
    const restored = draw();
    if (canvas.toDataURL() !== original) throw Error('Display image changed after recovery');
    tablet.dispose(); phone.dispose(); bus.dispose();
    createNavigationPhone(scene).dispose(); // never painted
    const released = draw();
    if (gl.getError()) throw Error('WebGL error');
    renderer.dispose();
    return {warm,active,sizes,restored,released};
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(result,{warm:1,active:4,sizes:[[352,112],[448,832],[768,432]],restored:4,released:0});
  console.log(result);
} finally { await browser.close(); }
