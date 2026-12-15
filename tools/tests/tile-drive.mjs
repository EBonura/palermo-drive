import {tileDrive} from '../perf/tile-drive.mjs';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
const road = {w:6,k:'residential',p:[0,0,0,0,10,0,100,0]};
for(const change of [{tn:1},{br:1},{k:'footway'},{w:3},{p:[0,0,33,0]}])
  assert.equal(tileDrive({roads:[{...road,...change}]}),null);
assert.deepEqual(tileDrive({roads:[road]}).line,[20,0,100,0]);
assert.deepEqual(tileDrive({roads:[{...road,o:-1}]}).line,[80,0,10,0,0,0]);
const bounds=JSON.parse(readFileSync('world/manifest.json')).bbox;
assert.deepEqual(tileDrive({roads:[road]},[15,-1,95,1]).line,[31,0,95,0]);
assert.equal(tileDrive({roads:[road]},[-100,-1,-10,1]),null);
assert.equal(tileDrive({roads:[{...road,p:[0,0,30,0,30,8,60,8,60,0,90,0]}]},[-1,-1,100,1]),null);
let candidates=0;
for (const f of readdirSync('world/tiles').filter(s=>s.endsWith('.json'))) {
  const tile=JSON.parse(readFileSync('world/tiles/'+f));
  const probe=tileDrive(tile,bounds);
  if (!probe)continue;
  candidates++;
  const {line}=probe;
  assert.deepEqual(probe,tileDrive(tile,bounds));
  assert.ok(line.every(Number.isFinite) && line.length>=4 && line.length%2===0,f);
  for(let j=0;j<line.length;j++)assert.ok(line[j]>=bounds[j%2]-.00001 && line[j]<=bounds[j%2+2]+.00001,f);
  let d=0;
  for(let i=2;i<line.length;i+=2)d+=Math.hypot(line[i]-line[i-2],line[i+1]-line[i-1]);
  assert.ok(d>42,f);
}
console.log('Short driving candidates',candidates);
