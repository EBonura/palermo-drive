// tools/release/withbrowser.sh node tools/bench/tag-atlas.mjs [old-suca.js]
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
const require=createRequire(path.resolve('tools/build/package.json'));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true});
try {
  const page=await browser.newPage();
  page.on("pageerror",e=>console.error(e.message));
  await page.addScriptTag({path:"palermo-data.js"});
  const files=[process.argv[2],'src/progress/suca.js'].filter(Boolean);
  for(const [i,file] of files.entries()){
    const {outputFiles}=require('esbuild').buildSync({
      stdin:{contents:readFileSync(file,'utf8')+'\nexport {makeAtlas};',resolveDir:path.resolve('src/progress')},
      nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'tags'+i,write:false
    });
    await page.addScriptTag({content:outputFiles[0].text});
  }
  const result=await page.evaluate(count=>{
    const proto=CanvasRenderingContext2D.prototype,read=proto.getImageData;
    const runs=Array.from({length:count},()=>[]),calls=[],cells=[];
    let first,changes=0,n=0;
    proto.getImageData=function(...args){n++;return read.apply(this,args)};
    for(let run=0;run<12;run++)for(let j=0;j<count;j++){
      const i=run%2 ? count-1-j : j;
      n=0;
      const start=performance.now(),tex=window['tags'+i].makeAtlas(),cv=tex.image;
      if(run)runs[i].push(performance.now()-start);
      calls[i]=n;
      if(!run){
        const px=read.call(cv.getContext('2d'),0,0,cv.width,cv.height).data;
        if(!first){
          first=px;
          for(let y=0;y<10;y++)for(let x=0;x<4;x++){
            let alpha=0;
            for(let v=0;v<160;v++)for(let u=0;u<320;u++)alpha+=px[((160*y+v)*cv.width+x*320+u)*4+3];
            cells.push(alpha);
          }
        }else for(let k=0;k<px.length;k++)changes+=+(px[k]!==first[k]);
      }
      tex.dispose();cv.width=cv.height=0;
    }
    return {calls,changes,occupied:cells.filter(Boolean).length,median:runs.map(a=>a.sort((a,b)=>a-b)[5])};
  },files.length);
  console.log(result);
  assert.equal(result.changes,0);
  assert.equal(result.occupied,40);
  assert.ok(result.calls.at(-1)<=5);
}finally{await browser.close()}
