// tools/release/withbrowser.sh node tools/bench/journal-check.mjs BUILD [OUTPUT]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {startServer} from '../build/serve.mjs';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const out=process.argv[3] && resolve(process.argv[3]);
if(out)mkdirSync(out,{recursive:true});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true});
  await p.goto('http://127.0.0.1:'+port+'/?ui=missions&help=0&lang=it&cloud=off&p2p=off');
  await p.waitForFunction(()=>document.querySelectorAll('[data-jcat]').length===10&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await p.evaluate(async()=>{await document.fonts.ready;});
  for(const [width,height] of [[844,390],[568,320],[1440,900]]) {
    await p.setViewport({width,height,deviceScaleFactor:1,isMobile:width<1000,hasTouch:width<1000});
    await p.waitForFunction(()=>document.querySelectorAll('[data-jcat]').length===10&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
    await p.evaluate(async()=>{await document.fonts.ready;});
    await new Promise(r=>setTimeout(r,1050));
    const cards=await p.evaluate(async()=>{
      const cards=[];
      for(const b of document.querySelectorAll('[data-jcat]')){
        const id=b.dataset.jcat, r=b.getBoundingClientRect(), i=b.querySelector(':scope > i');
        if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) throw Error('occluded '+id);
        if(i){
          const image=new Image();
          image.src=getComputedStyle(i).backgroundImage.match(/url\("([^"]+)"\)/)[1];
          await image.decode();
          if(image.naturalWidth!==372||image.naturalHeight!==320||!image.src.endsWith('/'+id+'.jpg')) throw Error('wrong picture '+id);
        }
        if(id==='sec'&&getComputedStyle(b,'::before').backgroundImage==='none') throw Error('missing secret artwork');
        cards.push([id,!!i]);
      }
      return cards;
    });
    assert.equal(cards.filter(([,img])=>img).length,9);
    assert.deepEqual(cards.filter(([,img])=>!img),[['sec',false]]);
    if(out) await p.screenshot({path:join(out,'journal-'+width+'.jpg'),quality:93});
    console.log(width,'10 reachable categories, 9 photographs');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
