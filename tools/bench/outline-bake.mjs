// Check every packaged roof against Three's unbaked winding and triangle order.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { ShapeUtils, Vector2 } from '../build/node_modules/three/build/three.module.js';
import { bakeOutlines } from '../build/outline-bake.mjs';
import { encode } from '../build/codec.mjs';
import { simplifyOutline, unpackOutline, roofIndices } from '../../src/buildings/outline.js';

const dir = new URL('../../world/tiles/',import.meta.url);
let buildings=0, roofs=0, outlines=0, saved=0, overhead=0;
for (const f of readdirSync(dir).filter(name=>name.endsWith('.json'))) {
  const rows=JSON.parse(readFileSync(new URL(f,dir))).buildings;
  if (!rows?.length) continue;
  const sample=process.argv.includes('--bytes');
  if (sample) overhead-=gzipSync(encode(rows)).length;
  bakeOutlines(rows);
  if (sample) overhead+=gzipSync(encode(rows)).length;
  for (const b of rows) {
    buildings++;
    const flat=simplifyOutline(b.p);
    assert.deepEqual(unpackOutline(b),flat,b.id);
    if (b.outlineBake !== undefined) {
      outlines++;
      saved+=(b.p.length-flat.length)/2;
    }
    const indices=roofIndices(b);
    if (!indices) continue;
    const pts=[];
    for (let i=0;i<flat.length;i+=2) pts.push(new Vector2(flat[i],flat[i+1]));
    if (ShapeUtils.area(pts)<0) pts.reverse();
    const expected=ShapeUtils.triangulateShape(pts,[]).flat();
    assert.deepEqual(Array.from(indices,c=>c.charCodeAt(0)-65),expected,b.id);
    roofs++;
  }
}
assert.ok(roofs>0 && outlines>0);
console.log({buildings,outlines,roofs,saved,overhead});
