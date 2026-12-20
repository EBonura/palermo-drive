// tools/release/withbrowser.sh node tools/tests/wind-litter.mjs [/tmp/atlas.png]
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:"export {pitchCentre,PALME_C} from './src/stadium/stadium-ground.js';export {createWindLitter} from './src/environment/wind-litter.js';export {pairs,landMayReach,inPoly} from './src/core/core.js'",resolveDir:process.cwd()},
  bundle:true,write:false,globalName:'street',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true});
try {
  const page=await browser.newPage();
  // Exercise the production budget and the original 96-piece motion fixture.
  await page.setRequestInterception(true);
  page.on('request',r=>r.respond({contentType:'text/html',body:'<!doctype html>'}));
  for (const count of [36,96]) {
    await page.goto('http://localhost/'+(count===96?'?litter=96':''));
    await page.evaluate(()=>window.PALERMO_DATA={bounds:[-20000,-20000,20000,20000]});
    await page.addScriptTag({content:outputFiles[0].text});
    const {atlas,...stats}=await page.evaluate(count=>{
      let mesh,hidden=false;
      const car={x:1092,z:-163,vx:0,vz:0},camera={position:{x:1092,y:3,z:-169}};
      const sim=street.createWindLitter({scene:{add(o){mesh=o}},car,camera,groundY:()=>3,
        floorY:()=>3,walls2d:{some:()=>false},isLand:(x,z)=>x<1210,hidden:()=>hidden});
      const canvas=mesh.material.map.image;
      const cells=mesh.geometry.attributes.aCell;
      if(canvas.width!==512||canvas.height!==256||mesh.count!==count)throw Error('Unexpected wind litter budget');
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
        if(mesh.visible!==(!hidden && mesh.count>0))throw Error('Fight visibility');
        for(const v of words)hash=Math.imul(hash^v,16777619);
        for(const v of cells.array)hash=Math.imul(hash^v,16777619);
      }
      if(cells.array.byteLength!==count)throw Error('Expected one byte per atlas cell');
      if(hash!==(count===96 ? -536152570 : 1983627127))throw Error('Motion or placement changed '+hash);
      if(!mesh.instanceMatrix.array.every(Number.isFinite))throw Error('Broken transform');
      return {coverage,hash,atlas:canvas.toDataURL().split(',')[1]};
    },count);
    if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(atlas,'base64'));
    console.log(count,stats);
  }
  // Preserve every prop on return to a street, including its random atlas cell.
  // Capture the sequence on land, inside each exclusion area, then back out.
  const trip=await page.evaluate(()=>{
    const car={x:0,z:0,vx:25,vz:0};
    let mesh,reads=0,centreReads=0,hash=0;
    const sim=street.createWindLitter({car,scene:{add:o=>mesh=o},
      groundY:()=>{reads++;return 3;},floorY:()=>3,isLand:()=>true,walls2d:{some:()=>false}});
    const words=new Uint32Array(mesh.instanceMatrix.array.buffer);
    for(const [x,z] of [[street.pitchCentre.x,street.pitchCentre.z],street.PALME_C]){
      for(let i=-150;i<=150;i++){
        reads=0;
        car.x=x+Math.sign(i)*Math.max(0,Math.abs(i)-20);
        car.z=z;
        sim.update(1/60);
        if(Math.abs(i)<20){
          if(mesh.visible)throw Error('litter in stadium');
          centreReads+=reads;
        }
        for(const v of words)hash=Math.imul(hash^v,16777619);
        for(const v of mesh.geometry.attributes.aCell.array)hash=Math.imul(hash^v,16777619);
      }
      if(!mesh.visible)throw Error('missing street litter');
    }
    return {hash,centreReads};
  });
  console.log('stadiums',trip);
  if(trip.hash!==-39364729 || trip.centreReads!==78)throw Error('stadium litter regression');
  // A Vucciria stall encloses the placement origin. Rays leave the stall
  // in different directions. A removed or broken wall must never block the
  // next frame, even if every piece was rejected in this one.
  console.log('market',await page.evaluate(()=>{
    const car={x:321.4,z:-245.4,vx:0,vz:0};
    const sides=[[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]]
      .map(a=>a.map((n,i)=>n+(i%2?car.z:car.x)));
    let queries=0, mesh;
    const walls2d={some(x0,z0,x1,z1,visit){queries++;return sides.some(visit)}};
    const sim=street.createWindLitter({car,scene:{add(o){mesh=o}},
      groundY:()=>3,floorY:()=>3,isLand:()=>true,walls2d});
    sim.update(1/60);
    if(mesh.count || mesh.visible)throw Error('litter crossed a closed stall');
    const closed=queries;
    if(closed!==4)throw Error('expected one lookup per side, got '+closed);
    sides.pop();
    sim.update(1/60);
    let seen=0;
    for(let i=0;i<mesh.count;i++){
      const m=mesh.instanceMatrix.array, j=i*16;
      if(!m[j+15])continue;
      const x=m[j+12]-car.x,z=m[j+14]-car.z;
      if(!x && !z || m[j+13]===0)continue;
      if(x>=0 || Math.abs(z)>-x+.1)throw Error('ray missed the open side');
      seen++;
    }
    if(!seen)throw Error('stale blocker on open side');
    return {closed,seen};
  }));
  const {land,islands}=JSON.parse(readFileSync('world/manifest.json'));
  console.log(await page.evaluate(flat=>{
    const rings=flat.map(street.pairs);
    const onLand=(x,z)=>rings.some(p=>street.inPoly(p,x,z));
    const nearby=(x,z,r)=>rings.some(p=>street.landMayReach(p,x,z,r));
    // Probe both sides of every mapped edge, including the island. Any
    // point within a 17 m placement square must keep the exact dry test.
    let probes=0;
    for(const ring of rings)for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i], [u,v]=ring[(i+1)%ring.length];
      for(const t of [0,.25,.5,.75])for(const dx of [-17,17])for(const dz of [-17,17]){
        if(!nearby(x+(u-x)*t+dx,z+(v-z)*t+dz,17.01))throw Error('missed shoreline edge '+i);
        probes++;
      }
    }
    const car={x:2400,z:-163,vx:0,vz:0};
    function run(fast){
      const result={ground:0};
      result.sim=street.createWindLitter({car,scene:{add(o){result.mesh=o}},
        groundY:()=>{result.ground++;return 3;},floorY:()=>3,isLand:onLand,
        landNearby:fast?nearby:undefined,walls2d:{some:()=>false}});
      return result;
    }
    const a=run(false),b=run(true);
    function step(){
      a.sim.update(1/60);b.sim.update(1/60);
      const x=a.mesh,y=b.mesh;
      if(x.count!==y.count||x.visible!==y.visible||
        !x.instanceMatrix.array.every((v,i)=>v===y.instanceMatrix.array[i])||
        !x.geometry.attributes.aCell.array.every((v,i)=>v===y.geometry.attributes.aCell.array[i]))
        throw Error('offshore shortcut changed placement');
    }
    for(let i=0;i<120;i++)step();
    if(b.mesh.visible || b.mesh.instanceMatrix.version || b.ground!==120)throw Error('offshore work');
    const full=a.ground,fast=b.ground;
    for(let i=0;i<=300;i++){
      car.x=1550-i*2;car.vx=-20;
      step();
    }
    if(!b.mesh.visible)throw Error('did not repopulate');
    return {probes,full,fast,returned:b.mesh.count};
  },[land,...islands]));
}finally{await browser.close()}
