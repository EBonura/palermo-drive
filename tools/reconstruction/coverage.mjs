// Offline audit for the local comparison page. No survey data enters the site.
import fs from 'node:fs';
import {ROOF_ESTIMATES} from '../../src/city/roof-neighbours.js';
const dir = new URL('../../world/tiles/',import.meta.url);
const walks=[],roofs=new Map();
for (const name of fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort()) {
  const tile=JSON.parse(fs.readFileSync(new URL(name,dir)));
  if(tile.streets?.walks) walks.push(name.slice(0,-5).split('_').map(Number));
  for(const {id,p} of tile.buildings||[]){
    if(!Object.hasOwn(ROOF_ESTIMATES,id)||roofs.has(id))continue;
    let x=0,z=0;
    for(let j=0;j<p.length;j+=2){x+=p[j];z+=p[j+1]}
    roofs.set(id,[Math.round(2*x/p.length),Math.round(2*z/p.length),ROOF_ESTIMATES[id]]);
  }
}
if(roofs.size!==Object.keys(ROOF_ESTIMATES).length)throw Error('Unmatched roof IDs');
console.log(JSON.stringify({walks,roofs:[...roofs.values()]}));
