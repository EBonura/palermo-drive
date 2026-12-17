import assert from 'node:assert/strict';
import { readFileSync,readdirSync } from 'node:fs';
import {ShapeUtils,Vector2} from '../build/node_modules/three/build/three.module.js';
import {lowRoofs} from '../../src/buildings/low-roofs.js';
import {bakeOutlines} from '../build/outline-bake.mjs';
import {unpackOutline,roofIndices} from '../../src/buildings/outline.js';

const dir = new URL('../../world/tiles/',import.meta.url);
let expanded=0, indexed=0;
for (const file of readdirSync(dir).filter(s=>s.endsWith('.json'))) {
  const buildings=JSON.parse(readFileSync(new URL(file,dir))).buildings;
  if (!buildings?.length) continue;
  bakeOutlines(buildings);
  const mesh=lowRoofs(), expected=[];
  for (const b of buildings) {
    const f=unpackOutline(b);
    const pts=[];
    for (let i=0;i<f.length;i+=2) pts.push(new Vector2(f[i],f[i+1]));
    if (ShapeUtils.area(pts)<0) pts.reverse();
    const tris=ShapeUtils.triangulateShape(pts,[]);
    const height=b.h ?? 10;
    mesh.add(pts.map(v=>[v.x,v.y]),height,.1,.2,.3,roofIndices(b),tris);
    for(const t of tris) {
      const [p,q,s]=t.map(i=>pts[i]);
      if ((q.y-p.y)*(s.x-p.x)-(q.x-p.x)*(s.y-p.y)<0) [t[1],t[2]]=[t[2],t[1]];
      for (const i of t) expected.push(pts[i].x,height,pts[i].y);
    }
  }
  const {position,index,color,normal}=mesh.finish();
  assert.equal(expected.length,index.length*3);
  for(let i=0;i<index.length;i++){
    const o=index[i]*3;
    for(let j=0;j<3;j++){
      assert.equal(position[o+j],Math.fround(expected[i*3+j]));
      assert.equal(color[o+j],Math.fround((j+1)/10));
      assert.equal(normal[o+j],j===1?1:0);
    }
  }
  expanded+=index.length;
  indexed+=position.length/3;
}
const dock=lowRoofs();
dock.dock([{points:[[0,1,0],[1,1,0],[1,2,0],[0,2,0]],normal:[0,0,1],colour:[1,1,1]}]);
const data=dock.finish();
assert.deepEqual([...data.index],[0,1,2,0,2,3]);
assert.deepEqual([...data.normal],[0,0,1,0,0,1,0,0,1,0,0,1]);
const large=lowRoofs();
for (let i=0;i<22000;i++) large.add([[1,0],[0,0],[0,1]],i,0,0,0,'ABC');
assert.equal(large.finish().index.at(-1),65999);
console.log('All roof triangles matched. Temporary vertices:',expanded,'->',indexed);
