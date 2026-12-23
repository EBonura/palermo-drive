// The crowd keeps no copy in script of what the graphics chip holds (src/streetlife/crowd3d.js), so a lost graphics context must bring the same people back.
//   tools/release/withbrowser.sh node tools/tests/crowd-context.mjs <dist> [<another dist>]
// Every look in seven poses, near, far and fighting, is drawn and read back before the context is lost, after it returns, and after it is lost a second time while the looks are still being baked:
// the same pixels each time. With another build, its people must be the same pixels too.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});

async function people(root,lose) {
  const {server,port}=await startServer(resolve(root),''), page=await browser.newPage(), errors=[];
  try {
    await page.setViewport({width:844,height:390,deviceScaleFactor:2});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/WebGL: INVALID|shader error|keeping previous artwork/i.test(m.text()))errors.push(m.text());});
    await page.goto('http://127.0.0.1:'+port+'/?play&debug&help=0&weather=clear&time=13&cloud=off&p2p=off&at=133,229,-2.665&veh=calessino',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:120000});
    await sleep(1500);
    await page.evaluate(()=>{
      const R=game.renderer, gl=R.getContext(), crowd=__peds.crowd, ids=[...new Set(__peds.VARIANTS.map(v=>v.id))];
      const batches=['Original street crowd','Distant street crowd','Fighters and tumbling pedestrians'].map(n=>game.scene.getObjectByName(n));
      const lens=new game.camera.constructor(40,844/390,.1,400);
      // One picture of the people alone, in one go between two frames of the game.
      window.portrait=async(poses,back)=>{
        lens.position.set(0,6,back); lens.lookAt(0,3,0); lens.updateMatrixWorld();
        crowd.begin(0,lens);
        ids.forEach((id,i)=>poses.forEach((pose,k)=>crowd.add((i%24-12)*.9+k*.13,Math.floor(i/24)*2,-k*1.5,i*.7+k,1,id,pose,.13+k*.21,1,0,i*31+k)));
        crowd.end();
        const auto=R.autoClear; R.autoClear=false; gl.clearColor(.4,.5,.6,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        for(const m of batches) if(m.visible) R.render(m,lens);
        R.autoClear=auto;
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,px=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
        let drawn=0; for(let i=0;i<px.length;i+=4) if(px[i]!==px[0]||px[i+1]!==px[1]||px[i+2]!==px[2]) drawn++;
        const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',px))].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
        return {hash,drawn};
      };
      window.album=async()=>{
        const out={};
        for(const [name,poses,back] of [['near',['idle','walk','talk','phone'],16],['seated',['seated','curse','brolly'],16],['far',['walk','idle','run'],60],['fight',['guard'],14]]) out[name]=await portrait(poses,back);
        return out;
      };
    });
    const album=()=>page.evaluate(()=>album()), kept=()=>page.evaluate(()=>__peds.crowd.debug().kept);
    const out={first:await album(),again:await album(),kept:await kept()};
    if (lose) {
      const drop=()=>page.evaluate(()=>{ window.ext??=game.renderer.getContext().getExtension('WEBGL_lose_context'); ext.loseContext(); });
      const back=()=>page.evaluate(()=>ext.restoreContext());
      const baked=()=>page.waitForFunction(()=>!game.renderer.getContext().isContextLost() && __peds.crowd.debug().kept<100 && !__peds.crowd.debug().baking && __peds.crowd.debug().built===__peds.crowd.debug().looks,{timeout:60000});
      await drop(); await sleep(800); await back(); await baked(); await sleep(1500);
      out.restored=await album();
      await drop(); await sleep(500); await back();
      await page.waitForFunction(()=>__peds.crowd.debug().baking && __peds.crowd.debug().built>3,{timeout:20000,polling:5});
      await drop(); await sleep(500); await back(); await baked(); await sleep(1500);
      out.twice=await album(); out.keptAfter=await kept();
      out.crowd=await page.evaluate(()=>__peds.crowd.debug());
    }
    assert.deepEqual(errors,[]);
    return out;
  } finally { await page.close(); server.close(); }
}

try {
  const [,,root='dist',other]=process.argv, a=await people(root,true);
  console.log(JSON.stringify(a,null,1));
  assert.deepEqual(a.again,a.first,'the picture is not repeatable');
  for(const k in a.first) assert.ok(a.first[k].drawn>5000,k+' drew nobody');
  assert.ok(a.kept<100 && a.keptAfter<100,'pixels kept in script');
  assert.deepEqual(a.restored,a.first,'other people after a lost context');
  assert.deepEqual(a.twice,a.first,'other people after a context lost while baking');
  if (other) { const b=await people(other,false); console.log('other build',JSON.stringify(b)); assert.deepEqual(b.first,a.first,'the other build draws other people'); }
  console.log('The same people after a lost context');
} finally { await browser.close(); }
