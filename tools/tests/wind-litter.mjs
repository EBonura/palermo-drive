// tools/release/withbrowser.sh node tools/tests/wind-litter.mjs [/tmp/atlas.png]
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:"export {createWindLitter} from './src/environment/wind-litter.js'",resolveDir:process.cwd()},
  bundle:true,write:false,globalName:'street',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true});
try {
  const page=await browser.newPage();
  await page.addScriptTag({content:outputFiles[0].text});
  const {atlas,...stats}=await page.evaluate(()=>{
    let mesh,hidden=false;
    const car={x:1092,z:-163,vx:0,vz:0},camera={position:{x:1092,y:3,z:-169}};
    const sim=street.createWindLitter({scene:{add(o){mesh=o}},car,camera,groundY:()=>3,
      floorY:()=>3,walls2d:{some:()=>false},isLand:(x,z)=>x<1210,hidden:()=>hidden});
    const canvas=mesh.material.map.image;
    const cells=mesh.geometry.attributes.aCell;
    if(canvas.width!==512||canvas.height!==256||mesh.count!==96)throw Error('Unexpected wind litter budget');
    const ctx=canvas.getContext('2d');
    const coverage=Array.from({length:8},(_,i)=>{
      const data=ctx.getImageData(i%4*128,i>>2?128:0,128,128).data;
      let n=0;
      for(let j=3;j<data.length;j+=4)if(data[j]>=128){
        const x=(j>>2)%128,y=j>>9;
        if(!x||x===127||!y||y===127)throw Error('Atlas bleed '+i);
        n++;
      }
      if(n<600)throw Error('Empty cell '+i);
      return n;
    });
    let hash=0;
    const words=new Uint32Array(mesh.instanceMatrix.array.buffer);
    for(let i=0;i<720;i++){
      hidden=i>=60&&i<90;
      car.vx=i<180?0:i<540?28:-28;
      car.x+=car.vx/60;camera.position.x=car.x;
      sim.update(1/60);
      if(mesh.visible===hidden)throw Error('Fight visibility');
      for(const v of words)hash=Math.imul(hash^v,16777619);
      for(const v of cells.array)hash=Math.imul(hash^v,16777619);
    }
    if(cells.array.byteLength!==96)throw Error('Expected one byte per atlas cell');
    if(hash!==-536152570)throw Error('Motion or placement changed '+hash);
    if(!mesh.instanceMatrix.array.every(Number.isFinite))throw Error('Broken transform');
    return {coverage,hash,atlas:canvas.toDataURL().split(',')[1]};
  });
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(atlas,'base64'));
  console.log(stats);
}finally{await browser.close()}
