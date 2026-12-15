// tools/release/withbrowser.sh node tools/bench/breakwater.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at=1498,-927,.76');
  await page.waitForFunction(()=>window.game?.sea.stats().windowReady&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await new Promise(r=>setTimeout(r,3500));
  const data=await page.evaluate(()=>{
    const {groundY,sea,world}=game;
    const line=[[1310,-1123],[1412.8,-1016.5],[1428.5,-1000],[1500,-924.6],[1665.5,-750.1]];
    let road=0,wet=0,low=0,high=0,open=0,blocked=0,min=Infinity,edge=Infinity;
    for(let i=1;i<line.length;i++){
      const [a,b]=line[i-1],dx=line[i][0]-a,dz=line[i][1]-b,len=Math.hypot(dx,dz);
      for(let s=0;s<len;s++){
        for(const offset of [-16,-5,-2,0,2,5,16]){
          const x=a+(dx*s+dz*offset)/len,z=b+(dz*s-dx*offset)/len;
          const y=groundY(x,z);
          if(Math.abs(offset)===16){
            if(x<1320||x>1640)continue;
            open++;
            if(!sea.isWater(x,z)||world.isLand(x,z)||y>=-.2)blocked++;
          }else{
            road++;
            if(sea.isWater(x,z)||!world.isLand(x,z))wet++;
            if(y<=-.2)low++;
            if(y>1.61)high++;
            min=Math.min(min,y);
            if(Math.abs(offset)<=2)edge=Math.min(edge,y);
          }
        }
      }
    }
    return {road,wet,low,high,min,edge,open,blocked};
  });
  console.log(data);
  assert.deepEqual(errors,[]);
  if(!process.argv.includes('--baseline')){
    assert.ok(data.road>2400 && data.open>800);
    assert.equal(data.wet+data.low+data.high+data.blocked,0);
    assert.ok(data.edge>1.45);
    // Move out of full resolution but stay inside the low-detail ring.
    // A deck must cover every frame where the detailed soil is lowered.
    const stages=await page.evaluate(async()=>{
      const seen=[];
      const tile=()=>[...game.world.tiles.values()].find(t=>t.id==='3_-2');
      for(const [x,z,target] of [[1498,-927,2],[784,-1460,1],[1558,-863,2]]){
        window.__missions.X.vehicle.teleport(x,z,0);
        const start=performance.now();
        let frames=0;
        for(;;){
          await new Promise(requestAnimationFrame);
          frames++;
          const t=tile(),parts=t?.parts;
          const count=parts?.terrain?.geometry?.attributes.position.count||0;
          const deck=!!parts?.quays?.parent;
          if(count>10000 && !deck)throw Error('Exposed terrain during '+t.stage);
          if(t?.lod===target && deck===(target===2) && count){
            seen.push({target,count,deck,frames});
            break;
          }
          if(performance.now()-start>60000)throw Error(JSON.stringify({x,z,target,count,deck,lod:t?.lod,stage:t?.stage}));
        }
      }
      return seen;
    });
    console.log(stages);
    assert.deepEqual(stages.map(s=>s.count>10000),[true,false,true]);
    assert.deepEqual(errors,[]);
  }
} finally { server.close(); await browser.close(); }
