import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') {
      return { url: threeUrl.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

globalThis.window = { PALERMO_DATA: { bounds: [-10000, -10000, 10000, 10000] } }; globalThis.document ??= { getElementById: () => null };   // the city data core.js reads as it loads
const THREE = await import(threeUrl.href);
const { marketCloth, marketModels } = await import('../../src/streetlife/market-models.js');
const { MARKETS } = await import('../../src/streetlife/markets-data.js');
const { bodies, parts } = marketModels();
function check(geo) {
  const {position,normal,color,uv} = geo.attributes;
  assert.ok(geo.index);
  for (const attribute of Object.values(geo.attributes)) {
    assert.equal(attribute.count,position.count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  if (geo !== parts.bulbs) assert.ok(uv.array.every(x=>x>=0 && x<=1));
  assert.equal(color.count,normal.count);
  const index=geo.index.array;
  const v=i=>new THREE.Vector3().fromBufferAttribute(position,index[i]);
  for (let i=0;i<index.length;i+=3) {
    const a=v(i),b=v(i+1),c=v(i+2);
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14,'degenerate triangle '+i/3);
  }
  return index.length/3;
}
let before=0,after=0;
for (const [kind,body] of bodies.entries()) {
  const full=body.geo(), frame=body.geo('frame'), goods=body.geo('goods');
  const triangles=check(full);
  assert.equal(triangles,check(frame)+check(goods));
  for(const key of Object.keys(full.attributes))
    assert.deepEqual([...full.attributes[key].array],[...frame.attributes[key].array,...goods.attributes[key].array]);
  assert.deepEqual([...full.index.array],[...frame.index.array,...Array.from(goods.index.array,i=>i+frame.attributes.position.count)]);
  const count=MARKETS.reduce((n,m)=>n+m.s.filter(s=>s[3]===kind).length,0);
  before+=count*[210,210,360,190,200][kind];
  after+=count*triangles;
  console.log({kind,count,triangles,vertices:full.attributes.position.count});
}
assert.ok(after<before);
for(const geo of [parts.tarp,parts.bulbs,parts.crates,...parts.aw])check(geo);
console.log('Market body triangles across authored placements',{before,after});

let printed = 0;
for (const m of MARKETS) {
  const cloth = marketCloth(m.id, parts.aw);
  if (!['capo','ballaro','vucciria'].includes(m.id)) {
    assert.equal(cloth, parts.aw);
    continue;
  }
  assert.notEqual(cloth[1], parts.aw[1]);
  assert.equal(check(cloth[1]), 26); // striped roof, two sides, print and lining
  assert.ok(check(cloth[1]) < check(parts.aw[1]));
  printed += m.s.filter(s => s[4] === 1).length;
}
assert.ok(printed > 0);
console.log('Printed awnings', printed);
