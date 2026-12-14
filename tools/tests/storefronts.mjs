// tools/release/withbrowser.sh node tools/tests/storefronts.mjs
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  entryPoints:['src/props/supermarkets.js'],bundle:true,globalName:'stores',write:false
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true});
try{
  const page=await browser.newPage();
  await page.addScriptTag({content:outputFiles[0].text});
  const report=await page.evaluate(()=>{
    const {paintAtlas,paintStorefronts,CELL_W,CELL_H,ROWS,COLS}=stores;
    const w=CELL_W*COLS,h=CELL_H*ROWS;
    const draw=(height,paint)=>{
      const c=document.createElement('canvas');c.width=w;c.height=height;
      const g=c.getContext('2d');paint(g,w,height);
      return new Uint32Array(g.getImageData(0,0,w,height).data.buffer);
    };
    const ref=draw(h,paintAtlas), atlas=draw(h+CELL_H,paintStorefronts);
    const second=draw(h+CELL_H,paintStorefronts),windows=atlas.subarray(w*h);
    return {
      identicalSigns:ref.every((p,i)=>atlas[i]===p),
      restored:atlas.every((p,i)=>second[i]===p),
      coverage:windows.every(p=>p>>>24===255),
      distinct:windows.some((p,i)=>i%w<CELL_W && p!==windows[i+CELL_W])
    };
  });
  assert.deepEqual(report,{identicalSigns:true,restored:true,coverage:true,distinct:true});
  console.log(report);
}finally{await browser.close()}
