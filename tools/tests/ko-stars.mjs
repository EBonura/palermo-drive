import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port}=await startServer(path.resolve(process.argv[2]),'');
let browser;
try {
  browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  try{
    await p.setViewport({width:740,height:360,hasTouch:true,isMobile:true});
    await p.goto('http://127.0.0.1:'+port+'/?debug&cash=200&time=13&weather=clear&help=0&play&sfida=picciottu&fixres&p2p=off&cloud=off');
    await p.waitForSelector('.sf-fight .sf-bag:enabled',{visible:true,timeout:60000});
    await p.evaluate(()=>{
      const f=game.sfida;
      const hit=setInterval(()=>{const d=f.debug(); if(!d||f.downed()){clearInterval(hit);return;}
        for(const foe of d.duel.foes) foe.pac=1;
        f.choose(0);
      },180);
    });
    await p.waitForFunction(()=>game.sfida.downed()>0,{timeout:50000});
    await p.evaluate(()=>game.sfida.close());
    await p.waitForFunction(()=>!game.sfida.camOn());
    for (const side of [1,-1]) {
      await p.evaluate(side=>{
        const {x,z}=game.sfida.downedInfo()[0], y=game.groundY(x,z);
        game.filmCam=c=>{c.position.set(x,y+1.75,z+side*4); c.lookAt(x+side*.7,y+.28,z);};
      },side);
      await new Promise(r=>setTimeout(r,500));
      const offset=await p.evaluate(()=>{
        const {x,z}=game.sfida.downedInfo()[0];
        const stars=game.scene.children.filter(s=>s.isSprite&&s.scale.x===.28);
        return stars.reduce((sum,s)=>sum+s.position.x-x,0)/stars.length;
      });
      assert.ok(offset*side>1 && offset*side<1.65,'Star centroid should track head: '+offset);
      if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],'ko-stars-'+side+'.png')});
    }
    assert.deepEqual(errors,[]);
  } finally {await p.close();}
} finally {await browser?.close();server.close();}
