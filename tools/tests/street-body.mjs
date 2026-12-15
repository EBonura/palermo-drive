import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({ resolve(s,c,next) {
  return s === 'three' ? { url, shortCircuit:true } : next(s,c);
}});
globalThis.location = { search:'' };
const { buildModels, buildParkedModels, withCabins } = await import('../../assets/traffic/models.js');
const { buildPoliceModels } = await import('../../assets/traffic/police-models.js');
const { VEHICLE_FAMILIES, buildParametricTrafficGeometry } = await import('../../src/vehicles/parametric-vehicles.js');
const { streetFinish } = await import('../../src/vehicles/street-finish.js');
const { triangles, budgets, distanceMesh } = await import('../../src/vehicles/detail.js');
let count=0, max=0;
function check(id,base) {
  const g=streetFinish(id,base,VEHICLE_FAMILIES[id]);
  if (g===base) return;
  const n=triangles(g);
  if (['panda','punto','smart','van','polizia','carab','taxi'].includes(id) || VEHICLE_FAMILIES[id]) {
    const p=g.attributes.position;
    const same=(i,j)=>p.getX(i)===p.getX(j) && p.getY(i)===p.getY(j) && p.getZ(i)===p.getZ(j);
    for (let i=0;i<p.count;i+=3) {
      assert.ok(!same(i,i+1) && !same(i,i+2) && !same(i+1,i+2),id+' collapsed face '+i/3);
    }
  }
  assert.ok(n<=budgets[0],id+' exceeds foreground budget: '+n);
  assert.equal(g.userData.seats,base.userData.seats);
  assert.equal(streetFinish(id,base,VEHICLE_FAMILIES[id]),g);
  for(const [key,attr] of Object.entries(g.attributes)){
    assert.equal(attr.count,3*n,id+' '+key);
    assert.ok(attr.array.every(Number.isFinite),id+' '+key);
  }
  assert.ok(triangles(distanceMesh(g,budgets[1]))<=budgets[1],id);
  count++;
  max=Math.max(max,n);
}
for(const build of [buildModels,buildPoliceModels,buildParkedModels]){
  for(const [id,g] of Object.entries(build())) check(id,g);
  if(build!==buildParkedModels) for(const [id,g] of Object.entries(withCabins(build))) check(id,g);
}
for(const id of Object.keys(VEHICLE_FAMILIES)) for(const occupants of [true,false])
  check(id,buildParametricTrafficGeometry(id,{shell:true,lodLevel:1,occupants}));
assert.ok(count>=35);
console.log({count,max});

// A front-on camera sees the tread only if its normals face away from
// the axle. Check both sides and each wheel tessellation.
const { SURF } = await import('../../src/vehicles/surface.js');
const cars = buildModels();
for (const [id,axle,r] of [['panda',1.15,.29],['smart',.9,.25],['van',1.25,.32]]) {
  const {position:p,normal:n,surf}=streetFinish(id,cars[id]).attributes;
  const wheels = new Set();
  for(let i=0;i<p.count;i+=3) {
    if(surf.getX(i)!==SURF.rubber || p.getY(i)>r*.45 || Math.abs(n.getX(i))>.01) continue;
    const z=p.getZ(i)-Math.sign(p.getZ(i))*axle;
    assert.ok((p.getY(i)-r)*n.getY(i)+z*n.getZ(i)>0,id+' inward tread');
    wheels.add(Math.sign(p.getX(i))+':'+Math.sign(p.getZ(i)));
  }
  assert.equal(wheels.size,4);
}

// Leave room for the independent route-board and vendor decal batches.
// Verify each commercial family explicitly so a bypass cannot silently pass.
const fleet={...withCabins(buildModels),...withCabins(buildPoliceModels)};
for(const id of ['bus','busOld','teamBus','apePick','apeCrate','apeFrutta','apeFood','apeSfincione','apeBummuli','apePol']){
  const g=streetFinish(id,fleet[id]);
  assert.notEqual(g,fleet[id],id);
  assert.ok(triangles(g)<budgets[0]-32,id);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y>=-.01 && g.boundingBox.min.y<.05,id+' tyre contact');
  assert.ok(Math.max(Math.abs(g.boundingBox.max.z),Math.abs(g.boundingBox.min.z))<(id.startsWith('ape')?2.2:6.3),id+' length');
}

// Check the complete baked two-wheel rigs, including rotating components.
const {buildTwoWheelTrafficGeometry}=await import('../../src/vehicles/traffic-geometry.js');
const {TWO_WHEEL_MODELS}=await import('../../src/vehicles/two-wheel-builder.js');
for(const model of Object.values(TWO_WHEEL_MODELS)){
  if(!model.traffic)continue;
  const g=buildTwoWheelTrafficGeometry(model.id);
  assert.ok(triangles(g)<3000,model.id);
  for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),model.id);
  const pivot=g.attributes.wheelPivot, groups=new Set();
  for(let i=0;i<pivot.count;i++)if(pivot.getX(i)>0)groups.add(pivot.getZ(i));
  assert.deepEqual(groups,new Set([0,1,2]),model.id);
  g.dispose();
}
for(const id of ['vespa','vespaB','bummularu','bummularuB','monopattino']){
  assert.ok(triangles(streetFinish(id,fleet[id]))<3000,id);
}

// Horse-drawn traffic bypasses streetFinish. Include the painted boards
// and reserve a pair of triangles for each scripted occupant.
const {carrettoDecalGeometry}=await import('../../assets/traffic/models.js');
const boards=carrettoDecalGeometry();
for(const id of ['carrozza','carrozzaTour','carretto']){
  const g=fleet[id];
  const extras=id==='carretto'?triangles(boards)+2:id==='carrozzaTour'?6:2;
  assert.ok(triangles(g)+extras<3000,id+' with passengers');
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),id);
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox.min.y)<.005,id+' ground contact');
  assert.ok(triangles(distanceMesh(g,budgets[1]))<=budgets[1],id);
}
boards.dispose();

// The light and camera passes use the same axis data at every distance.
const {gaitPart}=await import('../../src/vehicles/horse-motion.js');
for(const id of ['carrozza','carrozzaTour','carretto']){
  const base=fleet[id], wheels=new Set();
  for(const budget of budgets){
    const g=distanceMesh(base,budget), tag=g.attributes.hitch;
    assert.equal(tag.count,g.attributes.position.count);
    assert.ok(tag.array.every(Number.isFinite));
    const parts=new Set();
    for(let i=0;i<tag.count;i++){
      const part=tag.getX(i);
      parts.add(part);
      if(part===gaitPart.wheel){
        assert.ok(tag.getY(i)>0);
        wheels.add(tag.getY(i).toFixed(2)+','+tag.getZ(i).toFixed(2));
      }
    }
    if(budget>=1600)for(const part of Object.values(gaitPart))assert.ok(parts.has(part),id+' missing part '+part);
  }
  assert.deepEqual(wheels,new Set(id==='carretto'?['0.72,-1.83']:['0.46,-0.92','0.66,-2.45']));
}
