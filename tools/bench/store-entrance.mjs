// tools/release/withbrowser.sh node tools/bench/store-entrance.mjs <local-build> [shot.jpg] [hour]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']
});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', e=>errors.push(e.message));
  await p.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?time='+(process.argv[4]||13)+'&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=-2185,-3820,-2.61');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});

  await p.waitForFunction(()=>{
    let found=false;
    game.scene.traverse(o=>{
      if(o.name!=='prop_supermarkets')return;
      const f=o.userData.fronts;
      for(let i=0;i<f.length;i+=6){
        if(Math.hypot(f[i]+2179,f[i+2]+3814)>.5)continue;
        const [x,y,z,nx,nz]=f.slice(i,i+5);
        game.filmCam=c=>{
          c.position.set(x+nx*9+nz*2,y+1.7,z+nz*9-nx*2);
          c.lookAt(x,y+2,z);
          c.updateProjectionMatrix();
        };
        found=true;
      }
    });
    return found;
  },{timeout:30000});
  await new Promise(r=>setTimeout(r,1800));
  const result=await p.evaluate(()=>{
    let visible=false, checked=0;
    const blocked=[];
    game.scene.traverseVisible(o=>{
      if(o.name==='prop_supermarkets' && o.geometry.index && o.userData.fronts.some((x,i)=>i%6===0&&Math.abs(x+2179)<.5))visible=true;
    });
    game.scene.traverse(o=>{
      if(!o.isInstancedMesh || !/^(bag_pile|mega|dump_|cardboard)/.test(o.userData.kind))return;
      const m=o.matrixWorld.clone();
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);
        const dx=m.elements[12]+2179.06,dz=m.elements[14]+3814.19;
        checked++;
        const depth=dx*-.460645+dz*-.887584;
        if(depth>=-.29 && depth<2.59 && Math.abs(dx*-.887584+dz*.460645)<2.59)
          blocked.push([o.userData.kind,dx,dz]);
      }
    });
    return {visible,checked,blocked};
  });
  if(process.argv[3])await p.screenshot({path:process.argv[3]});
  console.log(result);
  assert.deepEqual(errors,[]);
  assert.ok(result.visible && result.checked>0);
  assert.deepEqual(result.blocked,[]);
}finally{await browser.close();server.close()}
