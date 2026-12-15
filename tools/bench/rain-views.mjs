// tools/release/withbrowser.sh node tools/bench/rain-views.mjs BUILD [output]
// Switch only the contribution of the wet road in an otherwise frozen scene.
import {mkdirSync,writeFileSync} from 'node:fs';
import {SCENES} from '../perf/drives.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,
  args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const out=process.argv[3];
  if(out)mkdirSync(out,{recursive:true});
  for(const [id,hour,weather] of [['foroBack',13,'rain'],['cep',22,'rain'],['maqueda',13,'rain'],['foroBack',22,'clear']]){
    const [x,z,u,v]=SCENES[id].line, at=[x,z,Math.atan2(u-x,v-z)];
    const p = await browser.newPage(), errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|\[world\] task/i.test(m.text()))errors.push(m.text())});
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.evaluateOnNewDocument(()=>{let seed=42; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
    await p.goto(`http://127.0.0.1:${port}/?time=${hour}&weather=${weather}&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=${at}`);
    await p.waitForFunction(()=>window.game?.lean && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
    await new Promise(done=>setTimeout(done,4200));
    const {frames,...result}=await p.evaluate(save=>{
      const {scene,camera,renderer:r}=game, gl=r.getContext();
      const toggle={value:0}, seen=new Set();
      let n=0;
      scene.traverse(o=>{
        for(const m of Array.isArray(o.material)?o.material:[o.material]){
          if(!['asphalt','paving'].includes(m?.userData.cassaro)||seen.has(m))continue;
          seen.add(m);
          const orig=m.onBeforeCompile,key=m.customProgramCacheKey();
          m.customProgramCacheKey=()=>key+'|compareRain';
          m.onBeforeCompile=function(sh,renderer){
            orig.call(this,sh,renderer);
            if(!sh.fragmentShader.includes('sheen = pdFilm'))return;
            n++;
            sh.uniforms.testRain=toggle;
            sh.fragmentShader='uniform float testRain;\n'+sh.fragmentShader.replace('sheen = pdFilm','sheen = testRain * pdFilm');
          };
          m.needsUpdate=true;
        }
      });
      const frozen=performance.now();
      performance.now=()=>frozen;
      r.shadowMap.autoUpdate=r.shadowMap.needsUpdate=false;
      for(let i=0;i<15;i++)r.render(scene,camera);
      const frames=[],draws=[],pixels=[];
      for(const value of [0,1,0]){
        toggle.value=value;
        for(let i=0;i<3;i++)r.render(scene,camera);
        draws.push([r.info.render.calls,r.info.render.triangles]);
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,a=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
        pixels.push(a);
        if(save&&frames.length<2)frames.push(r.domElement.toDataURL('image/png').split(',')[1]);
      }
      const [a,b,c]=pixels;
      let changed=0,unstable=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i]!==c[i]||a[i+1]!==c[i+1]||a[i+2]!==c[i+2])unstable++;
        else if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;
      }
      return {n,frames,draws,changed,unstable,weather:game.weather.WX.name};
    },!!out);
    console.log(id,hour,JSON.stringify(result));
    frames.forEach((data,i)=>writeFileSync(resolve(out,id+'-'+hour+'-'+i+'.png'),Buffer.from(data,'base64')));
    await p.close();
    assert.deepEqual(errors,[]);
    assert.equal(result.weather,weather);
    assert.ok(result.n>0);
    assert.deepEqual(result.draws[0],result.draws[1]);
    assert.ok(result.unstable<1000);
    assert.ok(weather==='clear'?result.changed===0:result.changed>1000);
  }
}finally{await browser.close();server.close()}
