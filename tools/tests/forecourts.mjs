import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url=new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location={search:''};
globalThis.document={getElementById:()=>null};
globalThis.window={PALERMO_DATA:{bounds:[-10000,-10000,10000,10000],heights:{}}};
const {FUEL_SITES}=await import('../../src/props/fuel-sites.js');
const {layout,fuelSet,siteWalls}=await import('../../src/props/fuel-props.js');
const {panels}=await import('../../src/props/forecourt.js');
let tris=0,bytes=0,old=0;
for(const t of FUEL_SITES){
  const {pumps,pillars}=layout(t.L,t.D,t.I);
  for(const [px,pz] of pumps){
    assert.ok(Math.abs(px)+.3<=t.L/2-1.5,t.key);
    for(const [x,z] of pillars)if(pz===z)assert.ok(Math.abs(px-x)>=.89,t.key);
  }
  assert.equal(siteWalls(t).length,pumps.length+2*pillars.length+(t.ki?4:0));
  const S={x0:t.x-.01,x1:t.x+.01,z0:t.z-.01,z1:t.z+.01};
  const {geo:g,n}=fuelSet({S,gy:()=>0,occAdd:()=>{}},[]).next().value;
  assert.equal(n,1);
  const {position:p,uv}=g.attributes;
  assert.equal(uv.count,p.count);
  const counts={};
  let highestSupport=-Infinity, ceiling=Infinity;
  for(let i=0;i<g.index.count;i+=3){
    const j=g.index.getX(i),x=uv.getX(j)*512,y=(1-uv.getY(j))*256;
    if(x<0)continue;
    const k=Object.keys(panels).find(name=>{
      const [a,b,w,h]=panels[name];
      return x>=a&&x<=a+w&&y>=b&&y<=b+h;
    });
    assert.ok(k);
    counts[k]=(counts[k]||0)+1;
    if(k==='pillar'||k==='ceiling'||k==='roof'){
      for(let a=i;a<i+3;a++){
        const vertex=g.index.getX(a);
        if(k==='pillar') highestSupport=Math.max(highestSupport,p.getY(vertex));
        if(k==='ceiling') ceiling=Math.min(ceiling,p.getY(vertex));
        if(k!=='pillar') assert.ok(g.attributes.normal.getY(vertex)*(k==='ceiling'?-1:1)>.999);
      }
    }
  }
  assert.equal(counts.ceiling,2);
  assert.equal(counts.roof,2);
  assert.equal(highestSupport,ceiling,t.key);
  assert.equal(counts.pump,pumps.length*4);
  assert.equal(counts.pillar,pillars.length*8);
  assert.equal(counts.light,8);
  assert.equal(counts.rates||0,t.to?4:0);
  assert.equal(counts.window||0,t.ki?2:0);
  tris+=g.index.count/3;
  // Reconstruct the original station budget, including hidden caps and fascia overlap.
  old+=g.index.count/3+4+2*pillars.length-8+pumps.length*4+(t.to?32:0);
  bytes+=g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);
}
console.log({sites:FUEL_SITES.length,old,tris,oldBytes:old*108,bytes});
assert.ok(tris<old&&bytes<old*108);
