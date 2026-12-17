// tools/release/withbrowser.sh node tools/bench/walk-mask.mjs
// Exercise the real worker pool on synthetic walks at both sides of zero.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({executablePath:CHROME});
const {server,port} = await startServer(fileURLToPath(new URL('../../',import.meta.url)));
try {
  for (const mode of ['1','off']) {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:'+port+'/src/workers/walk-mask.js?workers='+mode);
    const active = await page.evaluate(async () => {
      const {run,usesWorkers} = await import('/src/workers/work-pool.js');
      const {walkMask,BC} = await import('/src/workers/walk-mask.js');
      for (let i=-6;i<=6;i++) {
        const x0=i*62.5,z0=-x0;
        const ring=(a,b,c,d)=>[a+x0,b+z0,c+x0,b+z0,c+x0,d+z0,a+x0,d+z0];
        const job={x0,z0,list:[
          {g:0,rings:[ring(-5,-5,65,65)]},
          {g:1,line:[x0,z0+10,x0+65,z0+10],w:5},
          {g:1,line:[x0,z0+20,x0+65,z0+20],w:5,erase:true},
          {g:2,line:[x0+4,z0,x0+4,z0+65],w:4},
          {g:3,rings:[ring(20,30,50,50),ring(30,35,40,45)]}
        ],border:[{g:3,rings:[ring(58,-5,70,65)]}]};
        const m=walkMask(job), remote=await run('walkMask',job);
        if (remote.length!==BC*BC || m.some((v,k)=>v!==remote[k])) throw Error('walk mask mismatch '+i);
        const at=(x,z)=>m[2*z*BC+x*2];
        if ([at(14,10),at(14,20),at(4,10),at(21,40),at(35,40),at(61,10)].join()!=='1,0,3,0,2,0') throw Error('classes');
        if (walkMask({x0,z0,list:[],border:[]}).some(Boolean)) throw Error('stale mask');
      }
      return usesWorkers();
    });
    assert.equal(active,mode==='1');
    await page.close();
  }
  console.log('Walk masks matched across 26 pool and fallback jobs, crossings, motorways, holes and neighbouring buildings');
} finally {await browser.close(); server.close();}
