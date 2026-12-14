// tools/release/withbrowser.sh node tools/bench/cabin-cameras.mjs <local-build> [output-dir]
import {mkdirSync} from 'node:fs';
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
  await p.goto('http://127.0.0.1:'+port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=1434,243.9,-2.61');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
  const out=process.argv[3];
  if(out)mkdirSync(out,{recursive:true});
  await new Promise(r=>setTimeout(r,3000));
  for(const model of ['tascia','autobus']){
    const match=await p.evaluate(model=>{
      const v=game.vehicle;
      game.setOnFoot(false);
      return {ok:v.takeStreetVehicle(model),car:v.cameraCar(),type:v.look().type};
    },model);
    assert.deepEqual(match,{ok:true,car:true,type:model});
    for(const mode of [1,4,5,0]){
      await p.evaluate(mode=>game.vehicle.camState.mode=mode,mode);
      await new Promise(r=>setTimeout(r,1200));
      const state=await p.evaluate(()=>{
        const nodes=[];
        game.scene.traverseVisible(o=>{
          if(o.name?.startsWith('cockpit-'))nodes.push(o.name);
        });
        return nodes;
      });
      const kind=model==='autobus'?'bus':'car';
      assert.equal(state.includes('cockpit-'+kind+'-wheel'),mode!==0);
      assert.equal(state.includes('cockpit-navigation-screen'),mode!==0);
      assert.equal(state.includes('cockpit-radio-tablet'),mode>=4);
      assert.equal(state.includes('cockpit-'+kind+'-mirrors'),mode===5);
      if(out&&mode)await p.screenshot({path:resolve(out,model+mode+'.jpg')});
    }
    console.log(model,'passed all four camera modes');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close()}
