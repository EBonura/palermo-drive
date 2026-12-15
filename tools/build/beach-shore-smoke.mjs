// tools/release/withbrowser.sh node tools/build/beach-shore-smoke.mjs <staging build>
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {CHROME,GPU_ARGS} from './browser.mjs';
import {startServer} from './serve.mjs';
import {beachEdge} from '../../src/props/surf-setback.js';

const edge=beachEdge([0,0,10,0,10,10,0,10],0,0,10,10);
assert.equal(edge(5,5),null);
const corner=edge(.2,.4);
assert.ok(corner.x>2.5&&corner.z>2.5);

const browser=await puppeteer.launch({executablePath:CHROME,headless:true,args:GPU_ARGS});
const build=await startServer(resolve(process.argv[2]),'');
const source=await startServer(fileURLToPath(new URL('../../',import.meta.url)),'');
try{
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:1152,height:648,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.goto('http://127.0.0.1:'+build.port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=-3036,-10176,0');
  await p.waitForFunction(()=>window.game?.sea.stats().windowReady&&window.__props&&
    [...__props.grid.values()].flat().filter(v=>v.model==='beach_umbrella').length>=260,{timeout:60000});
  const {poly,rows,counts}=await p.evaluate(()=>{
    const rows=[],counts={};
    for(const cell of __props.grid.values())for(const {model,x,y,z} of cell){
      if(!['beach_umbrella','sunbed','kiosk'].includes(model))continue;
      if(!game.world.isLand(x,z)||game.sea.isWater(x,z))throw Error('Wet '+model+' at '+[x,z]);
      if(!game.props.collideFoot({x,z,footY:y},.18,true))throw Error('No collision at '+[x,z]);
      rows.push([x,z]);counts[model]=(counts[model]||0)+1;
    }
    // Old collision centres at the two main beach spots and the cove.
    for(const [x,z] of [[-3107.63,-10018.32],[-3097.94,-9940.98],[-2943.47,-10602.36],[-3107.19,-10017.47]]){
      if(game.props.collideFoot({x,z},.18,true))throw Error('Old fixture blocks swimmers at '+[x,z]);
    }
    return {poly:Array.from(game.world.manifest.land),rows,counts};
  });
  assert.ok(counts.sunbed>=500&&counts.kiosk>=16);
  // Camera movement snaps the sea window to 16 m multiples. 16 mod 3
  // cycles through three distinct positions per axis on the 3 m grid.
  // Rebuild each on the raw coastline without extra land from any piers.
  await p.goto('http://127.0.0.1:'+source.port+'/tools/build/serve.mjs');
  await p.evaluate(async(poly,rows)=>{
    const {scratchFor,signedDistanceGen}=await import('/src/environment/shore-distance.js');
    const cv=document.createElement('canvas'), w=cv.width=400,h=cv.height=600;
    const g=cv.getContext('2d',{willReadFrequently:true}),k=1/3;
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const x0=-3600+16*i,z0=-11040+16*j;
      g.resetTransform();g.fillStyle='black';g.fillRect(0,0,w,h);
      g.setTransform(k,0,0,k,-x0*k,-z0*k);
      g.fillStyle='white';g.beginPath();for(let n=0;n<poly.length;n+=2)g[n?'lineTo':'moveTo'](poly[n],poly[n+1]);g.closePath();g.fill();
      const px=g.getImageData(0,0,w,h).data,land=Uint8Array.from({length:w*h},(_,n)=>px[n*4]>127?1:0);
      const sdf=new Float32Array(w*h);for(const _ of signedDistanceGen({w,h,land,k},120,sdf,scratchFor(w,h))){}
      for(const [x,z] of rows){
        const a=(x-x0)*k-.5,b=(z-z0)*k-.5,dx=a-(a|0),dz=b-(b|0),o=(a|0)+(b|0)*w;
        const d=(sdf[o]*(1-dx)+sdf[o+1]*dx)*(1-dz)+(sdf[o+w]*(1-dx)+sdf[o+1+w]*dx)*dz;
        if(!(d<=0))throw Error('Wet centre '+[x,z]+' at grid phase '+[i,j]);
      }
    }
  },poly,rows);
  assert.deepEqual(errors,[]);
  console.log(counts,rows.length*9,'dry centre checks');
}finally{
  await browser.close();
  build.server.close();
  source.server.close();
}
