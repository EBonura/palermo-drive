// Run from the project root with tools/release/withbrowser.sh node tools/perf/visual-inventory.mjs > inventory.json
// Read the actual registries after the procedural model builders have run.
// No world tiles or external assets are fetched during this census.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(new URL('../build/package.json',import.meta.url));
const { buildSync } = require('esbuild');
const puppeteer = require('puppeteer-core');
const files = root => readdirSync(root,{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile()).map(f=>path.join(f.parentPath,f.name)).sort();
const images = files('assets').filter(f=>/\.(png|jpe?g|webp|avif|ktx2|svg|gif)$/i.test(f));
// One entry per module, in priority order. Some callbacks only use an
// injected 2D context, for instance the harbour cladding and tree bark.
// Include mesh-only builders separately to find unregistered event props.
const painters=[],viaHelpers=[],contextOnly=[],meshOnly=[];
for(const file of files('src')){
  if(!file.endsWith('.js')) continue;
  const code=readFileSync(file,'utf8');
  if(/createElement\(\s*['"]canvas|new (?:THREE\.)?(?:CanvasTexture|DataTexture|DataArrayTexture|TextureLoader|OffscreenCanvas)\s*\(/.test(code)) painters.push(file);
  else if(/\b(?:venueMap|canvasTex|canvasTexture|textureCanvas|canvasMap|dataTexture|defMat|painter)\s*\(/.test(code)) viaHelpers.push(file);
  else if(/\.(?:fillRect|strokeRect|createImageData|putImageData|createLinearGradient|fillText|drawImage)\s*\(/.test(code)) contextOnly.push(file);
  else if(/\bnew (?:THREE\.\w*Geometry|\w*Geometry|Freight|Soup)\s*\(/.test(code)) meshOnly.push(file);
}
const { outputFiles } = buildSync({
  stdin:{contents:`
    export { marketModels } from './src/streetlife/market-models.js';
    export { MARKETS } from './src/streetlife/markets-data.js';
    export { foroPath, foroMask, onForoPath } from './src/roads/foro-path.js';
    export { FIB } from './src/props/foro-paletti.js';
    export { compactParked } from './src/props/parked-buffers.js';
    export { compactFurniture } from './src/props/furniture.js';
    export { weldModel } from './src/core/core.js';
    export { PROP_MODELS, prepareProp } from './src/props/props.js';
    export { LAYERS } from './src/buildings/atlas-layers.js';
    export { leafAtlas } from './src/props/tree-detail.js';
  `,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'census',write:false
});
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio']});
try {
  const p = await browser.newPage();
  await p.setRequestInterception(true);
  p.on('request',r=>r.respond({status:200,contentType:'text/html',body:'<html></html>'}));
  await p.goto('http://localhost/');
  await p.evaluate(()=>{
    window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};
    window.PALERMO_PROPS={};
  });
  await p.addScriptTag({content:outputFiles[0].text});
  const data = await p.evaluate(()=>{
    const props = {}, layers = census.LAYERS.map(l=>l.name);
    const atlas = census.leafAtlas().image;
    const {width,height} = atlas;
    const rgba = atlas.getContext('2d').getImageData(0,0,width,height).data;
    const cards = {}, owners = new Map();
    for (const [id,m] of Object.entries(census.PROP_MODELS)) {
      const model = props[id] = {material:m.mat, furniture:!!m.finish, triangles:[], buffers:[]};
      // A painted post shares six projected-size slots across three
      // unique meshes. Audit each mesh once per design, including its UVs.
      const levels = m.streetLevels ? new Set(m.streetLevels) : [m.geo,m.lo,m.lo2];
      if (m.palette && levels.size !== 3) throw Error('Missing post tier '+id);
      for (const g of levels) {
        if (!g) continue;
        const pos = g.attributes.position;
        model.triangles.push((g.index || pos).count/3);
        if (id==='umbrella') {
          // Keep a continuous peak, four raised rib ends and clearance
          // below the valance when the café prop is scaled to 85%.
          const tips=new Set();
          let peak=false, lowest=Infinity;
          for(let i=0;i<pos.count;i++){
            const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
            if (Math.abs(x)+Math.abs(z)<.001 && y>2.8) peak=true;
            if (Math.max(Math.abs(x),Math.abs(z))>1.3) lowest=Math.min(lowest,y);
            if (Math.min(Math.abs(x),Math.abs(z))>1.3 && y>2.4) tips.add(x+','+z);
          }
          if (!peak || tips.size!==4 || lowest*.85<1.85 || model.triangles[0]>51)
            throw Error('Café canopy clearance or budget');
        }
        if (id.startsWith('palm_') && g===m.lo) {
          // Check for shared stem anchors and tips across both levels of
          // each palm. Intermediate widths and curve subdivisions differ.
          const near=m.geo.attributes.position;
          const key=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)].join(',');
          const points=new Set(Array.from({length:near.count},(_,i)=>key(near,i)));
          const shared=new Set();
          for (let i=0;i<pos.count;i++) if(points.has(key(pos,i))) shared.add(key(pos,i));
          if(shared.size < (id.startsWith('palm_fan') ? 65 : 45) || model.triangles[1]>280 || model.triangles[0]>700)
            throw Error('Palm LOD geometry drift '+id+' '+shared.size);
        }
        // Variant names can refer to the same uploaded geometry. Keep
        // per-model numbers but identify the owner for unique byte totals.
        const sharedWith=owners.get(g);
        if (!sharedWith) owners.set(g,id);
        const mesh=census.weldModel(g.clone());
        if ((mesh.index || mesh.attributes.position).count!==(g.index || pos).count)
          throw Error('Weld changed triangle count '+id);
        if (m.palette) {
          const c=mesh.attributes.color;
          for(let i=0;i<c.count;i++) {
            const slot=c.getY(i)/c.getX(i);
            if (!(slot>=0 && slot<3.01 && Math.abs(slot-Math.round(slot))<.001 &&
                  m.palette[Math.round(slot)+m.paletteOffset.r])) throw Error('Invalid palette slot '+id);
          }
        }
        // Keep source float UV checks below. Record the packed buffers
        // separately so previous welded-only reports remain comparable.
        const bytes=geo=>Object.values(geo.attributes).concat(geo.index||[])
          .reduce((n,a)=>n+a.array.byteLength,0);
        const weldedBytes=bytes(mesh);
        const packed=m.parked?census.compactParked(mesh.clone()):m.finish?mesh.clone():mesh;
        if (m.finish && !g.index) census.compactFurniture(m,packed);
        const packedBytes=bytes(packed);
        if (packedBytes>weldedBytes) throw Error('Oversized packed mesh '+id);
        model.buffers.push({
          sharedWith, vertices:mesh.attributes.position.count,
          bytes:weldedBytes, packedBytes
        });
        if (m.finish) {
          const uv=mesh.attributes.uv;
          if (!uv || uv.count!==mesh.attributes.position.count || !uv.array.every(x=>x>=0&&x<=1))
            throw Error('Invalid furniture UV '+id);
          // The former timetable cell now contains three separate inserts.
          const region={phone:[392,392,104],postbox:[392,272,104],
            busstop:[272,272,224],shelter:[272,272,224]}[id];
          if(region) {
            const [left,top,h]=region,corners=new Set();
            for(let j=0;j<uv.count;j++){
              const x=Math.round(uv.getX(j)*1024),y=Math.round((1-uv.getY(j))*768);
              if(x<256||x>=512||y<256||y>=512) continue;
              if((x!==left&&x!==left+104)||(y!==top&&y!==top+h))
                throw Error('Wrong insert region '+id);
              corners.add(x+','+y);
            }
            if(corners.size!==4)throw Error('Incomplete printed panel '+id);
          }
        }
        if (m.mat !== 'tree') continue;
        const uv = g.attributes.uv;
        let alphaTest = false;
        for (let i=0;i<uv.count;i++) {
          const u=uv.getX(i),v=uv.getY(i);
          if (!(u>=0 && u<=1 && v>=0 && v<=1 && Number.isFinite(pos.getX(i)+pos.getY(i)+pos.getZ(i)))) throw Error('Invalid tree vertex '+id);
          if (v<.5 && u>.25) continue;
          alphaTest = true;
          const cell = Math.floor(u*4)+4*Math.floor((1-v)*2);
          const bounds = cards[cell] ||= [256,256,0,0];
          const x = (u*width)%256, y = ((1-v)*height)%256;
          bounds[0]=Math.min(bounds[0],x); bounds[1]=Math.min(bounds[1],y);
          bounds[2]=Math.max(bounds[2],x); bounds[3]=Math.max(bounds[3],y);
        }
        if (alphaTest === g.userData.solidTree) throw Error('Tree material mismatch '+id);
      }
    }
    // For square leaf cards, verify every nontransparent texel sits inside
    // the cropped UV rectangle. The feather palm is a curved strip instead.
    for(const [key,[l,t,r,b]] of Object.entries(cards)) {
      const cell = Number(key);
      if(cell===4) continue;
      for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
        if (x>=l && x+1<=r && y>=t && y+1<=b) continue;
        if (rgba[(y*width+cell*256+x)*4+3]) throw Error('Leaf clipped at '+[cell,x,y]);
      }
    }
    const {bodies,parts} = census.marketModels();
    const measure = g => ({
      vertices:g.attributes.position.count,
      triangles:g.index.count/3,
      bytes:Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength)
    });
    const market = {
      bodies:bodies.map((b,i)=>({
        kind:['fruit','vegetables','fish','meat','misc'][i],
        placements:census.MARKETS.map(m=>[m.id,m.s.filter(s=>s[3]===i).length]),
        intact:measure(b.geo()), frame:measure(b.geo('frame')), goods:measure(b.geo('goods'))
      })),
      awnings:parts.aw.map(measure),
      tarp:measure(parts.tarp),crates:measure(parts.crates),bulbs:measure(parts.bulbs)
    };
    // Roadside route in reverse streaming order on a sloping test plane.
    const path=[], group={add:m=>path.push(m)};
    for(const [i,j] of [[2,-1],[2,0],[1,-1],[1,0],[0,0]]) {
      census.foroMask(i,j,500);
      for(const _ of census.foroPath(group,i,j,500,(x,z)=>x*.01+z*.02)) {}
    }
    if(path.length!==2 || path[0].material!==path[1].material)throw Error('Foro material or tile count');
    const edges=path.map(({geometry:g})=>{
      const {position:p,uv}=g.attributes, keys=new Set();
      for(let i=0;i<p.count;i++){
        const point=[p.getX(i),p.getY(i),p.getZ(i),uv.getX(i),uv.getY(i)];
        if(!point.every(Number.isFinite))throw Error('Invalid Foro vertex');
        keys.add(point.join(','));
      }
      return keys;
    });
    const joints=[...edges[0]].filter(x=>edges[1].has(x)).length;
    if(joints!==4)throw Error('Foro joint vertices '+joints);
    const f=census.FIB;
    for(const k of [644,750]) {
      const x=(f[k]+f[k+2])/2-1.2,z=(f[k+1]+f[k+3])/2+.8;
      if(census.onForoPath(x,z))throw Error('Foro crossing obstructed');
    }
    if(!census.onForoPath(1072.7,-192.4) || census.onForoPath(1078,-192.4))
      throw Error('Foro path mask');
    const foro={tiles:path.map(m=>measure(m.geometry)),joints};
    // Prepare after the source census. This mutates the registry in
    // place and can allocate separate meshes for distant parked vehicles.
    const uploaded = new Map();
    for (const [id,m] of Object.entries(census.PROP_MODELS)) {
      if (!m.parked && !m.streetLevels) continue;
      const levels = census.prepareProp(id).streetLevels;
      if (levels.length !== 6) throw Error('Missing projected tier '+id);
      let previous = 3000;
      props[id].projected = levels.map((g,tier) => {
        const triangles = (g.index || g.attributes.position).count / 3;
        if (!(triangles>0 && triangles<=previous)) throw Error('Invalid tier '+id+' '+tier);
        previous = triangles;
        if (uploaded.has(g)) return {triangles, sharedWith:uploaded.get(g)};
        uploaded.set(g,id+'/'+tier);
        const bytes = Object.values(g.attributes).concat(g.index||[]).reduce((n,a)=>n+a.array.byteLength,0);
        return {triangles,bytes};
      });
    }
    return {props,layers,cards,market,foro};
  });
  assert.equal(new Set(data.layers).size,data.layers.length);
  console.log(JSON.stringify({...data,images,painters,viaHelpers,contextOnly,meshOnly},null,2));
} finally { await browser.close(); }
