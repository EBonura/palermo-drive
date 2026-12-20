// All landmark geometry, using the same near terrain as landmark-clearance.
// Run from the root. Optional first argument is the JSON output path.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {CHROME} from '../build/browser.mjs';
const req=createRequire(new URL('../build/package.json',import.meta.url));
const {outputFiles}=req('esbuild').buildSync({
  stdin:{contents:`
    export { CENTRO_LANDMARKS } from './src/landmarks/landmarks.js';
    export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { hooks,groundY } from './src/core/core.js';
    export { slice } from './src/core/slice.js';
    export { buildLater,finishNext } from './src/landmarks/lmc-kit.js';
    export { buildFootIndex,footSurfaces } from './src/player/landmark-foot.js';
  `,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[resolve('tools/build/node_modules')],bundle:true,write:false,globalName:'models'
});
const browser=await req('puppeteer-core').launch({executablePath:CHROME,headless:true});
try {
  const p=await browser.newPage();
  await p.addScriptTag({path:resolve('palermo-data.js')});
  await p.addScriptTag({content:outputFiles[0].text});
  const tiles={};
  for(const f of fs.readdirSync('world/tiles')) if(f.endsWith('.json')) tiles[f.slice(0,-5)]=JSON.parse(fs.readFileSync('world/tiles/'+f)).near;
  const result=await p.evaluate(tiles=>{
    const {CITY_LANDMARKS,CENTRO_LANDMARKS,hooks,buildLater,finishNext,slice,groundY,buildFootIndex,footSurfaces}=models;
    hooks.ground=(x,z)=>{
      const g=tiles[Math.floor(x/500)+'_'+Math.floor(z/500)];
      if(!g)return;
      const fx=Math.max(0,Math.min(g.nx-1.001,(x-g.x0)/g.s)),fz=Math.max(0,Math.min(g.nz-1.001,(z-g.z0)/g.s));
      const n=g.nx,k=Math.floor(fz)*n+Math.floor(fx),a=fx%1,b=fz%1,h=g.h;
      return (h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+n]*(1-a)+h[k+n+1]*a)*b;
    };
    const result=[];
    for(const site of [...CENTRO_LANDMARKS,...CITY_LANDMARKS]) {
      const entry={name:site.name,x:site.x,z:site.z,walls:site.walls?.length||0};
      result.push(entry);
      if(!site.build && !site.buildSteps) { entry.status='data';continue; }
      let root;
      try {
        const ctx={skip:new Set()},job=site.buildSteps?.(ctx);
        for(;;){
          slice.t0=performance.now();
          const step=buildLater(()=>job?job.next():{done:true,value:site.build(ctx)});
          if(step.done){root=step.value;break;}
        }
        do{slice.t0=performance.now();}while(finishNext());
        if(!root){entry.status='empty';continue;}
        const index=buildFootIndex(root,groundY),walk=footSurfaces();
        let it;
        do {it=index.next();}while(!it.done);
        const grid=it.value;
        walk.active.push(grid);
        const floors=new Set(),sides=new Set();
        for(const list of grid.floors.values()) for(const f of list) floors.add(f);
        for(const list of grid.sides.values()) for(const f of list) sides.add(f);
        for(const f of floors) {
          const y=walk.floor(f.ax,f.az,f.ay+.001);
          if(!Number.isFinite(y)||Math.abs(y-f.ay)>.002) throw Error('failed support probe');
        }
        for(const f of sides) if(!Number.isFinite(f.x+f.z+f.high+f.low+f.len2)) throw Error('invalid side');
        entry.floors=floors.size;entry.sides=sides.size;
        entry.status=entry.floors||entry.sides?'indexed':'no faces';
        entry.tagged=!!root.userData.lm;
      } catch(e) {entry.error=String(e);}
      finally {root?.traverse(m=>m.geometry?.dispose());}
    }
    return result;
  },tiles);
  if(process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify(result));
  const failures=result.filter(r=>r.error);
  console.log(result.length,'records',Object.entries(Object.groupBy(result,x=>x.status)).map(([k,v])=>[k,v.length]));
  console.log('Largest floor index',Math.max(...result.map(r=>r.floors||0)), 'Untagged',result.filter(x=>x.tagged===false).length);
  console.log('Errors',failures.length,failures.slice(0,3));
  assert.equal(failures.length,0);
  assert.ok(result.some(x=>x.name==='Teatro Massimo'&&x.floors>=48));
}finally{await browser.close()}
