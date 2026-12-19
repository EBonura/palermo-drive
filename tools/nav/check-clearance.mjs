import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearanceFor } from './clearance.mjs';
import { navGraph, navRoute } from '../../src/guide/nav-graph.js';

const gap = clearanceFor(new Map([[0, [[0,-1,20,-1,20,-3,0,-3], [0,1.5,20,1.5,20,3,0,3]]]]));
assert.equal(gap([1,0],[19,0],{w:6}), 2.5);
assert.equal(gap([19,0],[1,0],{w:6}), 2.5);
assert.equal(gap([1,0],[19,0],{w:6,tn:true}), 6);
assert.equal(gap([1,0],[19,0],{w:2}), 2);

globalThis.document = { baseURI: new URL('../../',import.meta.url).href };
globalThis.fetch = async url => new Response(readFileSync(url));
navGraph();
await new Promise(resolve => setImmediate(resolve));
const g = navGraph();
assert.ok(g);
const points = [[-450,-400],[450,450],[320,-220],[-200,670],[-720,100],[120,200],[-900,530],[560,-60]];
for (const widthDm of [0,15,22,36]) {
  let n = 0;
  for (const [x,z] of points) for (const [u,v] of points) {
    if (x===u) continue;
    const r = navRoute(x,z,1,0,u,v,{pin:true,widthDm});
    assert.ok(r && Number.isFinite(r.len) && r.len > 0);
    for (let i=0;i<g.nN;i++) if (g.seen[i]===g.stamp && g.prevE[i]>=0)
      assert.ok(g.width[g.prevE[i]] >= widthDm);
    n++;
  }
  console.log({widthDm,routes:n,excluded:g.width.filter(w=>w<widthDm).length});
}
