// Check the point just outside each school entrance against the actual
// neighbouring building footprints, including parts in adjacent tiles.
import {readFileSync, readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {SCHOOLS} from '../../src/landmarks/schools-data.js';
import {ADDITIONS} from '../../src/landmarks/school-additions.js';
import {withCampusFront} from '../../src/landmarks/school-front-anchors.js';

const schools = [...SCHOOLS,...ADDITIONS].map(withCampusFront).filter(o=>o.k!=='hosp');
const evidence = JSON.parse(readFileSync(new URL('../../docs/faithfulness/school-photos.json',import.meta.url)));
const walls = schools.filter(o=>o.wall);
const tiles = new URL('../../world/tiles/',import.meta.url);
const blocked = [];
const campus = new Set(['w44335413','w44335414','w34356894']);
const approaches = new Set(['w80743059','w1242785918','w1427633603','w80920170']);
function contains(p,x,z) {
  let inside=false;
  for (let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
    if ((p[i+1]>z)!==(p[j+1]>z) &&
        x<p[i]+(p[j]-p[i])*(z-p[i+1])/(p[j+1]-p[i+1])) inside=!inside;
  }
  return inside;
}
for (const s of schools) {
  const e=evidence[s.osm];
  assert.ok(e,s.osm);
  if (e.status==='verified') {
    assert.ok(e.url && e.notes,s.osm);
    assert.ok(!['host','host-only','interior','context'].includes(e.scope),s.osm);
  }
}
for (const file of readdirSync(tiles)) {
  if (!file.endsWith('.json')) continue;
  const [i,j]=file.split('.')[0].split('_').map(Number);
  const nearby=walls.filter(({wall:[x,z]})=>Math.abs(i-Math.floor(x/500))<=1 && Math.abs(j-Math.floor(z/500))<=1);
  if (!nearby.length) continue;
  const buildings=JSON.parse(readFileSync(new URL(file,tiles))).buildings || [];
  for (const {wall:[x,z,n,m,width],osm,wb} of nearby) {
    for (const {id,p} of buildings) {
      if (id===wb && approaches.has(osm)) {
        // Catch boards that float in front of a gate or face the annex.
        for (const offset of [-.45,0,.45]) {
          const px=x+m*width*offset, pz=z-n*width*offset;
          assert.ok(contains(p,px-.09*n,pz-.09*m),osm+' missing host wall');
          assert.ok(!contains(p,px+.09*n,pz+.09*m),osm+' inward front');
        }
        approaches.delete(osm);
      }
      if (id===osm && campus.has(osm)) {
        assert.equal(evidence[osm].status,'verified',osm);
        for (const offset of [-.48,0,.48]) {
          const px=x+m*width*offset, pz=z-n*width*offset;
          assert.ok(contains(p,px-.08*n,pz-.08*m),osm+' must sit on its host wall');
          assert.ok(!contains(p,px+.08*n,pz+.08*m),osm+' must face outside');
        }
        campus.delete(osm);
      }
      if (contains(p,x+.08*n,z+.08*m)) blocked.push([osm,id]);
    }
  }
}
assert.deepEqual([...campus],[]);
assert.deepEqual([...approaches],[]);
assert.deepEqual(blocked,[]);
console.log(schools.length,'school records checked,',walls.length,'clear entrance centres');
