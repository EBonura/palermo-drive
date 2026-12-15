// tools/release/withbrowser.sh node tools/bench/district-views.mjs <build> <output> [spot,...] [hour]
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {SCENES,PAGE_DRIVER} from '../perf/drives.mjs';
import {startServer} from '../build/serve.mjs';
const require=createRequire(resolve('tools/build/package.json'));
const out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try{
  const shots=[];
  for(const id of (process.argv[4]||'villini,sperone,zen,brancaccio,arenella,uditore,cep,oreto,tn,sferra,foroFlight').split(',')){
    const p=await browser.newPage(),errors=[];
    try{
      const {name,line,v,altitude}=SCENES[id];
      const [x,z,u,w]=line, hour=Number(process.argv[5]||(shots.length%2?22:13));
      const at=[x,z,Math.atan2(u-x,w-z)];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error'&&/shader|WebGL/i.test(m.text()))errors.push(m.text())});
      await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
      await p.evaluateOnNewDocument(()=>{
        let seed=42;
        Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      });
      await p.goto('http://127.0.0.1:'+port+'/?play&clean&fixres&debug&time='+hour+'&weather=clear&help=0&cloud=off&p2p=off&at='+at.join(','));
      await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
      await new Promise(r=>setTimeout(r,3200));
      await p.evaluate(PAGE_DRIVER);
      await p.evaluate((...args)=>window.__drv.start(...args),line,v,altitude);
      await new Promise(r=>setTimeout(r,altitude?9500:2800));
      const status=await p.evaluate(()=>window.__drv.status());
      const file=id+'-'+hour+'.jpg';
      await p.screenshot({path:resolve(out,file),quality:91});
      console.log(id,hour,status.dist,errors.length);
      assert.deepEqual(errors,[]);
      shots.push({name,id,hour,file,status});
      writeFileSync(resolve(out,'shots.json'),JSON.stringify(shots,null,2));
    }finally{await p.close()}
  }
}finally{server.close();await browser.close()}
