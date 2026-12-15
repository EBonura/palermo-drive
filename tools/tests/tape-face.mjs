// tools/release/withbrowser.sh node tools/tests/tape-face.mjs [output.png]
import { createRequire } from 'node:module';
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true});
try{
  const p=await browser.newPage();
  const src=readFileSync('src/progress/tapes.js','utf8');
  const face=readFileSync('src/progress/tape-face.js','utf8').replace('export function','function');
  await p.addScriptTag({content:face+src.slice(src.indexOf('function paintBeam'),src.indexOf('const mkTex'))});
  const {image,match,top,bottom}=await p.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=512;c.height=328;
    const g=c.getContext('2d');
    paintFace(g,512,328);
    const image=c.toDataURL();
    g.clearRect(0,0,512,328);
    paintFace(g,512,328);
    const match=c.toDataURL()===image;
    paintBeam(g,64,256);
    const alpha=y=>g.getImageData(32,y,1,1).data[3];
    return {image,match,top:alpha(0),bottom:alpha(255)};
  });
  assert.ok(match&&top===0&&bottom>220);
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(image.split(',')[1],'base64'));
}finally{await browser.close()}
