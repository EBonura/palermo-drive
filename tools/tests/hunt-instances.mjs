import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const url = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({resolve(s, c, next) { if (s.startsWith('three/addons/')) return {url:new URL('../examples/jsm/'+s.slice(13),url).href, shortCircuit:true};
  return s === 'three' ? { url, shortCircuit: true } : next(s, c); }});
const T = await import('three');
const {updateHuntInstances} = await import('../../src/events/hunt-instances.js');
const {leafArt} = await import('../../src/events/item-art.js');
const geo = leafArt();
const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial(), 7);
const beams = new T.InstancedMesh(new T.BoxGeometry(), mesh.material, 7);
const items = Array.from({length:7}, (_,i)=>({x:i*10,y:i,z:-i-1,ph:i*.2,got:false}));
let spin=1.6, bounce=2.4, lift=.14;
const matrix = new T.Matrix4();
function check(now) {
  updateHuntInstances(items,mesh,beams,now,spin,bounce,lift);
  const left = items.filter(i=>!i.got);
  for(const m of [mesh,beams]) {
    assert.equal(m.count,left.length);
    assert.equal(m.visible,left.length>0);
  }
  left.forEach((it,k)=>{
    const t=now+it.ph;
    const expected=new T.Matrix4().compose(new T.Vector3(it.x,it.y+Math.sin(t*bounce)*lift,it.z),
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),t*spin),new T.Vector3(1,1,1));
    mesh.getMatrixAt(k,matrix);
    assert.deepEqual(matrix.elements,expected.elements.map(Math.fround));
    beams.getMatrixAt(k,matrix);
    assert.deepEqual(matrix.elements,new T.Matrix4().makeTranslation(it.x,it.y-.6,it.z).elements.map(Math.fround));
  });
}
check(0);
for(let i=1;i<=120;i++)check(i/60);
assert.equal(beams.instanceMatrix.version,1);
items[3].got=true;
check(3);
assert.equal(beams.instanceMatrix.version,2);
items[6].got=true;
check(4);
assert.equal(beams.instanceMatrix.version,2);
items[0].got=items[1].got=true;
check(5);
assert.equal(beams.instanceMatrix.version,3);
for(const it of items)it.got=true;
check(6);
assert.equal(beams.instanceMatrix.version,3);
console.log('Hunt, partial handoff and beam uploads passed',geo.attributes.position.count/3,'triangles per leaf');

// Reuse the same draw lists for another hunt, including terrain refinement.
spin=1.2; bounce=2.2; lift=.15;
items.splice(0,7,...items.map(({x,y,z,ph})=>({x:x+50,y,z,ph,got:false})));
check(7);
items[3].y+=1.25;
check(8);
check(9);
assert.equal(beams.instanceMatrix.version,5);

// Drive the real scarf job, including its very first visible frame on a replay.
const {default: setup} = await import('../../src/jobs/job-sciarpi.js');
const noop=()=>{}, car={x:0,z:0}, scene=new T.Scene(), kinds={};
setup({scene,car,kinds,slots:[],world:{},params:new URLSearchParams(),T:a=>a,
  hud:{toast:noop,set:noop},calls:{hideBeacon:noop},guide:{off:noop,to:noop},vehicle:{puff:noop},
  makeBeacon:()=>({set:noop,show:noop}),groundAt:()=>3,now:()=>1,addMarker:()=>({}),
  speed:()=>10,dropMarker:noop,say:noop,aim:noop,setPhase:noop,seek:noop,seekAt:noop});
const job=kinds.sciarpi;
let knit;
for(let run=0;run<2;run++){
  job.start();
  assert.equal(scene.children.length,2);
  const scarf=scene.children.find(m=>!m.material.transparent);
  const g=scarf.geometry, map=scarf.material.map;
  assert.equal(g.index.count/3,236);
  assert.ok(map.generateMipmaps && map.image.data.byteLength<=12288);
  if(run) assert.equal(map,knit);
  knit=map;
  g.computeBoundingBox();
  const span=g.boundingBox.max.x-g.boundingBox.min.x;
  assert.ok(span>2.9 && span<2.94);
  for (let i=0;i<100;i+=4) {
    assert.ok(Math.abs(g.attributes.uv.getX(i)-i/96)<1e-6);
    assert.ok(Math.abs(g.attributes.uv.getX(i+2)-(1-i/96))<1e-6);
  }
  for(const m of scene.children){
    assert.equal(m.count,job.R.items.length);
    assert.ok(m.visible);
    m.getMatrixAt(0,matrix);
    assert.equal(matrix.elements[12],Math.fround(job.R.items[0].x));
  }
  for(const it of job.R.items){
    car.x=it.x; car.z=it.z;
    job.update(1/60);
    for(const m of scene.children) assert.equal(m.count,job.R.items.length-job.R.got);
  }
  assert.ok(job.R.back);
  assert.ok(scene.children.every(m=>!m.visible));
  job.stop();
}
console.log('Scarf pickup and replay passed');
