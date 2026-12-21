// node tools/tests/progress-goals.mjs
// Exercise the actual journal and wallet with an isolated save and a controlled clock.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { FOOD_PLACES, HUNT_PLACES, DELIVERY_SHOPS, URGENT } from '../../src/events/event-places.js';
import { SNAP } from '../../src/events/event-routes.js';
import { MANCI_SITES } from '../../src/events/friend-places.js';
import { PUBS } from '../../src/streetlife/pub-places.js';
import { PUB_ROUTES } from '../../src/streetlife/pub-routes.js';
import { carriesPassenger, missionStatus, raceWins, recordRace } from '../../src/progress/mission-progress.js';

const esbuild = createRequire(resolve('tools/build/package.json'))('esbuild');
const bundle = esbuild.buildSync({
  stdin: { contents: `export * from './src/progress/goals.js'; export {garage, VEHICLES, LIVERIES, TREES} from './src/garage/garage.js'; export {nextMissingPart} from './src/progress/garage-parts.js'; export {SECRETS} from './src/progress/achievements.js';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'iife', globalName: 'journal', write: false, nodePaths: [resolve('tools/build/node_modules')],
}).outputFiles[0].text;
const save = new Map(), events = new EventTarget();
const store = (key, value) => save.set(key, JSON.stringify(value));
const fire = (event, detail) => events.dispatchEvent(new CustomEvent('pd-' + event, { detail }));
let tick;
function boot() {
  const ctx = {
    localStorage: { getItem: key => save.get(key), setItem: (k, v) => save.set(k, v) },
    document: { hidden: false, documentElement: {lang: 'it'} }, URLSearchParams, CustomEvent,
    addEventListener: events.addEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events),
    setTimeout() {}, setInterval(fn) { tick = fn; },
  };
  runInNewContext(bundle, ctx);
  return ctx.journal;
}
const { createGoals, GOALS, CATS, garage, VEHICLES, LIVERIES, TREES, nextMissingPart, SECRETS } = boot();
assert.equal(new Set(GOALS.map(g => g.id)).size, GOALS.length);
for (const g of GOALS) assert.ok(CATS.some(c => c.id === g.cat), g.id);
const collection = total => ({ found: 0, total, progress() { return this; } });
const args = { game: {state:'play'}, car: {x:0,z:0}, proj:(x,z)=>[x,z], quartieri:[['A',0,0],['B',1000,0]], suca:collection(800), tapes:collection(31) };
const goals = createGoals(args);
const get = id => goals.list().find(g=>g.id===id);
assert.equal(goals.summary().done,0);
const progress = { fares:0, food:{retired:1}, done:{'delivery:retired':1,'urgent:retired':1}, races:{regione:1}, podiums:{}, pubs:{'pub:retired':1} };
const sync = () => store('palermoDrive.events.v1', progress);
sync();
for (const id of ['delivery','urgent','pubs','lost']) assert.equal(get(id).have,0,id);
for (const p of FOOD_PLACES) assert.ok(SNAP['food:'+p.id], p.id);
for (const p of PUBS) assert.ok(PUB_ROUTES[p.id],p.id);
for (const kind of ['delivery','hit','uni','pub','quiet','wanderer',undefined]) assert.equal(carriesPassenger(kind),false);
for (const kind of ['fare','urgent']) assert.ok(carriesPassenger(kind));
assert.ok(get('regione').done,'old wins qualify');
recordRace(progress,'scienze',0);
recordRace(progress,'olimpo',4);
recordRace(progress,'pedalo',2);
progress.done['pedalo:mondello']={n:1};
sync();
for (const id of ['scienze','olimpo','pedalo']) assert.equal(get(id).done,false);
assert.equal(missionStatus(progress,'pedalo:mondello').done,false);
recordRace(progress,'scienze',3);
recordRace(progress,'olimpo',2);
recordRace(progress,'olimpo',4);
sync();
assert.ok(get('scienze').done && get('olimpo').done);
assert.deepEqual(raceWins(progress),{won:1,total:5});
fire('escaped',{chased:false});
assert.equal(get('escape').done,false);
const before=garage.cash;
fire('escaped',{chased:true});
assert.ok(get('escape').done);
fire('escaped',{chased:true});
goals.check();
assert.equal(garage.cash,before+get('escape').prize);
for (const flag of ['isTape','loading']) {
  fire('radio',{mode:'on',station:'lamiera',[flag]:true});
  tick();
  assert.equal(get('lamiera').have,0);
}
for (const p of PUBS) {
  progress.pubs['pub:'+p.id]=1;
  fire('drink',{id:'pub:'+p.id,foot:true});
}
for (const p of MANCI_SITES) fire('food',{kind:'manci',id:'manci:'+p.id});
for (const kind of ['stigghiola','pollanche','granita','cornetto']) fire('food',{kind});
for (const id of HUNT_PLACES) progress.food[id]=1;
for (const id of DELIVERY_SHOPS) progress.done['delivery:'+id]={n:1};
for (const u of URGENT) progress.done['urgent:'+u.id]={n:1};
sync();
for (const id of ['delivery','urgent','pubs','pubfoot','lost','street','stops']) assert.ok(get(id).done,id);
assert.equal(get('tapes').have,0);
args.tapes.found=31;
args.suca.found=800;
for (const id of ['suca','tapes']) assert.ok(get(id).done,id);
for (const station of ['palifornia','lamiera','abbanniata']) {
  fire('radio',{mode:'on',station});
  for(let i=0;i<60;i++) tick();
  assert.ok(get(station).done);
}
// Complete the remaining counters through their game events or their backing saves.
for (const id of ['tour:morte','sciarpi:curva','festino:1','hit:1','quiet:1','wanderer:garraffello','rave:karcere','horns:cuto','dump:bellolampo','penna:massimo']) progress.done[id]={n:1};
progress.done['uni:1']={n:5};
progress.fares=25;
recordRace(progress,'corse',1);
recordRace(progress,'pedalo',1);
sync();
store('pd.driver',{spec:{body:'male'}});
store('palermoDrive.secrets.v1',Object.fromEntries(SECRETS.map(s=>[s.id,1])));
store('palermoDrive.stadium.best.v1',50);
fire('fare',{amount:500});
for(let i=0;i<10;i++) {
  fire('stadium-goal',{foot:i<5});
  fire('civic',{type:['munnizza','tripla','monopattino'][i%3],area:'area'+i});
  if(i<5) fire('pellegrino-knock');
}
for(const action of ['pass-out','fermo-won','blessed','miracle','online','said','offered','followed']) fire(action);
Object.assign(args.car,{x:1000,agl:5,flying:true});
tick();
Object.assign(args.car,{flying:false,wet:1,floats:true});
tick();
garage.credit(100000);
for(const ride of VEHICLES) assert.ok(garage.buyVehicle(ride.id));
garage.setLivery(LIVERIES.calessino[1].id);
for(let n=0;n<get('parts').of;n++) {
  const {part,option,vehicle}=nextMissingPart(garage);
  assert.ok(TREES[part] ? garage.buyNode(part,option.id,vehicle.id) : garage.buyPart(part,option.id));
}
assert.deepEqual([...goals.list()].filter(g=>!g.done).map(g=>g.id),[]);
const savedCash=garage.cash;
const restored=boot();
assert.equal(restored.createGoals(args).summary().done,goals.summary().done);
assert.equal(restored.garage.cash,savedCash,'no repeated prizes on reload');
console.log(GOALS.length,'unique objectives in',CATS.length,'categories. Progress checks passed.');
