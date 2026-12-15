// tools/release/withbrowser.sh node tools/bench/track-dust.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+port+'/?play&keepgeo&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at=3012,4141,3');
  await page.waitForFunction(()=>window.game?.scene?.getObjectByName('track_mouths')?.geometry &&
      game.scene.getObjectByName('tracks')?.geometry && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
  const stats=await page.evaluate(()=>{
    const maps=new Set();
    let bytes=0,indices=0,earth=0,paved=0,misaligned=0;
    game.scene.traverse(m=>{
      if(!m.isMesh || !['tracks','track_mouths'].includes(m.name))return;
      const {index,attributes:{uv,position}}=m.geometry;
      for(const i of index.array)if(i>=position.count)throw Error('invalid index');
      bytes+=index.array.byteLength;
      indices+=index.count;
      maps.add(m.material.map);
      if(m.name==='tracks'){
        earth++;
        for(let i=0;i<uv.count;i+=2){
          if(uv.getX(i)!==0||uv.getX(i+1)!==1||uv.getY(i)!==uv.getY(i+1))misaligned++;
        }
      }else{
        paved++;
        const scale=m.material.map.metres;
        if(!(scale>0))throw Error('missing asphalt scale');
        for(let i=0;i<uv.count;i++){
          if(Math.abs(position.getX(i)/scale-uv.getX(i))>.001||
             Math.abs(position.getZ(i)/scale-uv.getY(i))>.001)throw Error('asphalt UV');
        }
      }
    });
    return {maps:maps.size,earth,paved,bytes,indices,misaligned};
  });
  console.log(stats);
  assert.deepEqual(errors,[]);
  assert.ok(stats.earth&&stats.paved&&stats.maps===2);
  if(!process.argv.includes('--baseline')){
    assert.equal(stats.misaligned,0);
    assert.equal(stats.bytes,2*stats.indices);
  }
}finally{server.close();await browser.close()}
