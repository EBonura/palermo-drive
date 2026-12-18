// node tools/tests/far-faces.mjs
// Test face rejection on the real terrain and box bake, including the angled dock.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({ resolve(s,c,next) { return s === 'three' ? {url,shortCircuit:true} : next(s,c); } });
const T = await import('three');
const { createFarCity } = await import('../../src/city/context.js');
const read = name => readFileSync(new URL('../../'+name, import.meta.url));
const root = new T.Group(), camera = new T.PerspectiveCamera();
const city = createFarCity({
  root, T:500, nk:(i,j)=>i+'_'+j, mat:new T.MeshStandardMaterial(),
  url:'data:application/octet-stream;base64,'+read('assets/world/far.bin').toString('base64'),
  F:JSON.parse(read('world/manifest.json')).far,
});
await city.load();
assert.ok(city.loaded);
for (const _ of city.sync(0,0,5500)) {}
const full = city.stats().tris;
let chunkTris = 0, tileTris = 0;
const chunks = root.children.map(({geometry:g,userData}) => {
  const {position:p,normal:n} = g.attributes;
  g.computeBoundingBox();
  let low = Infinity;
  for (let i=0;i<p.count;i+=4) if (n.getY(i)>0) low = Math.min(low,p.getY(i));
  return {g,p,n,low,userData};
});
for (const [x,y,z] of [[0,8,0],[1140,2,-1335],[-1024,35,512],[2500,80,-1800]]) {
  camera.position.set(x,y,z);
  camera.updateMatrixWorld();
  city.prepare(camera,true);
  tileTris += city.stats().tris;
  for (const {g,p,n,low,userData} of chunks) {
    const {min,max} = g.boundingBox;
    let j = 0;
    for (let i=0;i<p.count;i+=4) {
      const nx=n.getX(i), ny=n.getY(i), nz=n.getZ(i);
      // Previous whole-chunk mask, including the dock's diagonal walls.
      if (ny ? y>low-8 : nx && nz ? true : nx>0 ? x>min.x-66 : nx<0 ? x<max.x+66 :
          nz>0 ? z>min.z-66 : z<max.z+66) chunkTris+=2;
      if (j<g.drawRange.count && g.index.array[j]===i) { j+=6; continue; }
      // The cached index survives up to 64 m of motion on both axes
      // and 6 m vertically. Even the closest approach must be behind.
      assert.ok(!(nx && nz));
      const dot = nx*(x-p.getX(i))+ny*(y-p.getY(i))+nz*(z-p.getZ(i));
      assert.ok(dot + (ny ? 6 : 64) < 0);
    }
    assert.equal(j,g.drawRange.count);
    const {leanSub:b,leanRuns:r} = userData;
    for (let k=0;k<b.length;k+=6) {
      const start=r.start[k/6], end=start+r.count[k/6];
      for (let a=start;a<end;a++) {
        const i=g.index.array[a];
        assert.ok(p.getX(i)>=b[k] && p.getX(i)<=b[k+2]);
        assert.ok(p.getZ(i)>=b[k+1] && p.getZ(i)<=b[k+3]);
        assert.ok(p.getY(i)>=b[k+5] && p.getY(i)<=b[k+4]);
      }
    }
  }
  const versions = () => chunks.map(({g})=>g.index.version);
  const before = versions();
  camera.position.set(x+64,y-6,z-64);
  camera.updateMatrixWorld();
  city.prepare(camera,true);
  assert.deepEqual(versions(),before);
}
assert.ok(tileTris < chunkTris);
// A tile hidden by higher detail misses camera updates. Revealing it
// must use the new eye even if the rest of the chunk didn't change.
city.hide(new Set(['2_-3']));
camera.position.set(1100,2,-1330);
camera.updateMatrixWorld();
city.prepare(camera,true);
const hidden = city.stats().tris;
city.hide(new Set());
const restored = city.stats().tris;
assert.ok(restored > hidden);
city.prepare(camera,false);
city.prepare(camera,true);
assert.equal(city.stats().tris,restored);
city.prepare(camera,false);
assert.equal(city.stats().tris,full);
console.log({chunkTris,tileTris});
