// Exercise the same order as the release bundle. Raw dev tiles have no bake.
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { bakeOutlines } from '../build/outline-bake.mjs';
import { unpackOutline, roofIndices } from '../../src/buildings/outline.js';
import { applyDistrictHeights } from '../../src/city/districts.js';

const root = new URL('../../world/tiles/',import.meta.url);
const names=process.argv.includes('--all') ? readdirSync(root).filter(n=>n.endsWith('.json')) : ['4_2.json'];
let count=0,changed=0,invalid=0,stale=0,romagnolo=0;
for(const name of names){
  const data=JSON.parse(readFileSync(new URL(name,root)));
  bakeOutlines(data.buildings);
  const source=new Set(data.buildings.map(b=>b.p));
  applyDistrictHeights(data);
  for(const b of data.buildings){
    count++;
    if(!source.has(b.p)){
      changed++;
      if(b.outlineBake!==undefined)stale++;
    }
    if(b.id.startsWith('w49706761.'))romagnolo++;
    const outline=unpackOutline(b), roof=roofIndices(b);
    if(!outline.every(Number.isFinite) ||
       (roof && [...roof].some(c=>c.charCodeAt(0)-65>=outline.length/2)))invalid++;
  }
}
console.log({tiles:names.length,count,changed,invalid,stale,romagnolo});
assert.ok(romagnolo>1);
assert.equal(invalid,0);
assert.equal(stale,0);
