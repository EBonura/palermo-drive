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
  p.on('pageerror',e=>errors.push(e.stack || e.message));
  try{
    await p.setViewport({width:740,height:360,hasTouch:true,isMobile:true});
    await p.goto('http://127.0.0.1:'+port+'/?debug&cash=200&time=13&weather=clear&help=0&play&sfida=picciottu&fixres&p2p=off&cloud=off');
    await p.waitForSelector('.sf-fight .sf-bag:enabled',{visible:true,timeout:60000});
    const result=await p.evaluate(()=>{
      const c={pietro:2,accarne:1,abburru:1,iris:1,cafe:1,rollo:1,azzusa:1,forst:1,ceres:1,killer:1};
      return game.spisa.buy({items:Object.keys(c)},c);
    });
    assert.equal(result,true);
    assert.match(await p.$eval('.sf-bag',e=>e.textContent),/Sacchiatta 0\/2/);
    await p.tap('.sf-bag');
    const list='.sf-pantry:not([hidden]) article';
    await p.waitForSelector(list,{visible:true,timeout:2500});
    await p.screenshot({path:'/tmp/pd-spisa-combat.jpg'});
    await p.tap('.sf-pantry header button');
    await p.waitForSelector(".sf-pantry[hidden]",{timeout:2500});
    await p.keyboard.press('5');
    await p.waitForSelector(list,{visible:true,timeout:2500});
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Escape');
    await p.evaluate(()=>{
      window.gp={buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0],mapping:'standard',index:0,id:'Xbox',connected:true};
      navigator.getGamepads=()=>[gp];
    });
    const pad=i=>p.evaluate(async i=>{
      for (const value of [true,false]) {
        gp.buttons[i].pressed=value;
        for(let k=0;k<3;k++)await new Promise(requestAnimationFrame);
      }
    },i);
    await pad(2);await p.waitForSelector(list,{visible:true,timeout:2500});
    await pad(13);await pad(0);
    assert.equal(await p.evaluate(()=>game.spisa.count('ceres')),0);
    await p.screenshot({path:'/tmp/pd-spisa-used.jpg'});
    await p.waitForSelector('.sf-fight .sf-bag:enabled',{visible:true,timeout:14000});
    await p.keyboard.press('5'); await p.waitForSelector(list,{visible:true,timeout:2500});
    await p.keyboard.press('ArrowLeft');
    await p.waitForSelector('.sf-pantry .focus [data-item=pietro]');
    assert.equal(await p.evaluate(()=>game.spisa.count('pietro')),2);
    await p.tap('.sf-pantry .sf-choice button');
    await p.waitForFunction(()=>game.spisa.count('pietro')===1,{timeout:3000});
    await p.waitForFunction(()=>document.querySelector('.sf-bag:disabled')?.textContent.includes('2/2'),{timeout:3000});
    await p.keyboard.press('5');
    assert.ok(await p.$('.sf-pantry[hidden]'));
    console.log('fight controls and inventory passed',await p.$eval('.sf-bag',el=>el.textContent));
    assert.deepEqual(errors,[]);
  } catch(e){console.log(errors);await p.screenshot({path:'/tmp/pd-spisa-error.jpg'});throw e;}
}finally{await browser?.close();await server.close();}
