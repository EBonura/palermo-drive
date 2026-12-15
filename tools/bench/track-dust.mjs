// tools/release/withbrowser.sh node tools/bench/track-dust.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try{
  const baseline=process.argv.includes('--baseline');
  for(const [id,at] of [['','3012,4141,3'],['-17_-17','-8069,-8472,0'],['-19_-16','-9009,-7535,2.6']]){
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:'+port+'/?play&keepgeo&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at='+at);
    await page.waitForFunction(([id,baseline])=>{
      if(!window.game?.world||document.querySelector('#loading:not(.gone)'))return false;
      if(!id)return !!(game.scene.getObjectByName('track_mouths')&&game.scene.getObjectByName('tracks'));
      const t=[...game.world.tiles.values()].find(t=>t.id===id);
      return t?.lod===2 && (baseline||t.parts.tracks?.getObjectByName('tracks')?.userData.trailVertices>0);
    },{timeout:60000},[id,baseline]);
    const stats=await page.evaluate(()=>{
      const maps=new Set();
      let trails=0,normalBytes=0,vertices=0,bytes=0,indices=0,earth=0,paved=0,misaligned=0;
      game.scene.traverse(m=>{
        if(!m.isMesh || !['tracks','track_mouths'].includes(m.name))return;
        const {index,attributes:{uv,position,normal}}=m.geometry;
        for(const i of index.array)if(i>=position.count)throw Error('invalid index');
        bytes+=index.array.byteLength;
        indices+=index.count;
        maps.add(m.material.map);
        normalBytes+=normal.array.byteLength;
        vertices+=position.count;
        if(normal.count!==position.count)throw Error('normal count');
        for(let i=0;i<normal.count;i++)
          if(normal.getX(i)!==0||normal.getY(i)!==1||normal.getZ(i)!==0)throw Error('up vector');
        if(m.name==='tracks'){
          earth++;
          const n=m.userData.trailVertices||0;
          trails+=n;
          for(let i=0;i<n;i++){
            if(!(uv.getX(i)>.09&&uv.getX(i)<.5&&Number.isFinite(uv.getY(i))))throw Error('invalid trail UV');
          }
          for(let i=n;i<uv.count;i+=2){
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
      return {trails,normalBytes,vertices,maps:maps.size,earth,paved,bytes,indices,misaligned};
    });
    console.log(id,stats);
    assert.deepEqual(errors,[]);
    if(!id)assert.ok(stats.earth&&stats.paved&&stats.maps===2);
    if(!baseline){
      if(id)assert.ok(stats.trails>0);
      assert.equal(stats.normalBytes,4*stats.vertices);
      assert.equal(stats.misaligned,0);
      assert.equal(stats.bytes,2*stats.indices);
    }
    await page.close();
  }
}finally{server.close();await browser.close()}
