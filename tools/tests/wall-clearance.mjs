import {withCampusFront} from '../../src/landmarks/school-front-anchors.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLandmarkCrest, setCrest, crestAt, clearsOnFoot, clearsVehicle } from '../../src/walls/clearance.js';
import { wallVerdicts } from '../../src/walls/wall-place.js';

// Exercise the actual driving step without importing the water renderer.
const source = readFileSync(new URL('../../src/player/vehicle-sphere.js', import.meta.url), 'utf8');
const createSphere = Function('clearsVehicle', 'WET_GRIP',
  source.replace(/^import .*$/gm, '').replace('export function createSphere','function createSphere') + '\nreturn createSphere;')(clearsVehicle, .45);
const seg = [-2,0,2,0];
setCrest(seg, 10.5, 11.5, {span:.05, a:12, b:-Infinity});
assert.equal(crestAt(seg,-2,0),12);
assert.equal(crestAt(seg,-1,0),10.75);
assert.equal(crestAt(seg,0,0),11);
assert(clearsOnFoot(seg,-1,0,10,.81));
assert(!clearsOnFoot(seg,1,0,10,.81));
assert(!clearsOnFoot(seg,0,0,9,1));
assert(!clearsOnFoot([],0,0,10,1));
assert(clearsVehicle(seg,-1,0,10.81));
assert(!clearsVehicle(seg,1,0,10.81));

function drive(mode, height, x = -1) {
  const car = new Proxy({ x, z:-.33, vz:5, flying:mode==='fly', fy:10+height },
    {get:(o,k)=>o[k] ?? 0});
  const sphere = createSphere({ car, T:{probes:[0], AXLE:1,R:.3,L:2,aGrip:10,lock:.4,lockV:20,tipGrip:.2,scrubDrift:0,scrubSlip:0},
    groundY:()=>10, raisedMask:()=>false, CURB:.1, hooks:{bounds:[-20,-20,20,20]},
    walls2d:{query:(a,b,c,d,visit)=>visit(seg)}, closestOnSeg:(x,z)=>[x,0] });
  Object.assign(sphere.state,{ready:true,y:10+height,air:mode==='jump',px:x,pz:car.z});
  sphere.step(.02,{hb:false,d:0});
  assert(Number.isFinite(car.z));
  return car.z > -.3;
}
assert(!drive('ground',0));
for (const mode of ['fly','jump']) {
  assert(!drive(mode,.6));
  assert(drive(mode,.85));
  assert(!drive(mode,.85,1));
  assert(drive(mode,3));
}

// A single segment with a low parapet beside a taller pier.
setLandmarkCrest(seg, [450,60,450],10,10);
for (const mode of ['jump','fly']) {
  assert(drive(mode,.7,-1));
  assert(!drive(mode,.7,1));
  assert(drive(mode,4.6,1));
}
const rect = (a,b,c,d)=>[a,b,c,b,c,d,a,d];
const dense = Array.from({length:21},(_,i)=>[i/10,0]).flat().concat([30,0]);
const verdict = (p, streets, ctx={}, k='w')=>wallVerdicts([{k,h:2,p}],{streets,...ctx});
assert.equal(verdict(dense,{green:[rect(-1,-3,3,3)]}),'.');
assert.equal(verdict(dense,{green:[rect(-1,-3,31,3)]}),'b');
const streets = {asphalt:[rect(-1,-4,31,4)]};
const road = {p:[0,0,30,0],k:'residential'};
assert.equal(verdict(dense,streets,{roads:[road]}),'x');
for (const flag of ['br','tn']) assert.equal(verdict(dense,streets,{roads:[{...road,[flag]:1}]}),'.');
for (const k of ['f','r','g','c']) assert.equal(verdict(dense,streets,{roads:[road]},k),'.');
assert.equal(verdict([...rect(0,0,10,10),0,0],{green:[rect(-3,-3,13,13)]},{buildings:[{p:rect(1,1,3,3)}]}),'.');
console.log('Wall clearance, driving and placement checks passed');

// All school railings must supply a physical height instead of inheriting
// the 25 m building fallback. Include entrances and slopes in this check.
import { SCHOOLS } from '../../src/landmarks/schools-data.js';
import { ADDITIONS } from '../../src/landmarks/school-additions.js';
import { setRailCrest } from '../../src/walls/clearance.js';
const schoolSource = readFileSync(new URL('../../src/landmarks/lmc-schools.js', import.meta.url), 'utf8');
const extract = (a,b) => schoolSource.slice(schoolSource.indexOf(a),schoolSource.indexOf(b,schoolSource.indexOf(a)));
import { gateWidth } from '../../src/walls/gate-openings.js';
const railWalls = Function('gateWidth',extract('const seedOf =','\n') + '\n' + extract('const fronts =','\n};') + '\n};\n' +
  extract('function railProfile','function* buildSchool') + extract('function railWalls','const T = 500') + 'return railWalls;')(gateWidth);
let count = 0, sites = 0;
for (const site of [...SCHOOLS,...ADDITIONS].map(withCampusFront)) {
  const walls = railWalls(site);
  if (walls.length) sites++;
  for (const w of walls) {
    setRailCrest(w,()=>10);
    assert(w.crest > 10 && w.crest < 15);
    assert(clearsVehicle(w,w[0],w[1],15));
    assert(!clearsVehicle(w,w[0],w[1],10));
    count++;
  }
}
assert(count > 9000);
console.log(sites,'sites and',count,'school railing segments passed');

// A long street frontage used to trigger a random conversion to masonry.
const styling = readFileSync(new URL('../../src/walls/fence-walls.js', import.meta.url), 'utf8');
const roadside = Function('sliceOver','histW','zoneAt','STYLE_FIX','indAt','inPoly','groundY','isFastRoad',
  styling.replace(/^import .*$/gm,'').replace('export function* roadsideWalls','function* roadsideWalls') +
  '\nreturn roadsideWalls;')(()=>false,()=>0,()=>'',{},()=>false,()=>false,()=>0,()=>false);
const records = [{k:'f',s:2,h:1.4,p:[0,5,200,5]},{k:'w',h:.5,p:[0,6,200,6]},{k:'w',h:1.8,p:[0,7,200,7]}];
const gen = roadside(records,[{...road,p:[0,0,200,0]}],[],null,[],[]);
let result;
do { result = gen.next(); } while (!result.done);
assert.equal(result.value[0],records[0]);
assert.equal(result.value[1],records[1]);
assert(result.value.slice(2).length > 0);
for(const part of result.value.slice(2)) assert(part.h + (part.rail?.h || 0) <= 1.80001);
console.log('Roadside wall styles preserve fences and low walls');
