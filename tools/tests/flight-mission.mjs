// tools/release/withbrowser.sh node tools/tests/flight-mission.mjs <built site>
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
import assert from 'node:assert/strict';
const b=await createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core').launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]));
try {
  const p=await b.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:'+port+'/?debug&play&help=0&p2p=off&cloud=off&time=13&parts=swim:galleggianti,fly:ali&event=fare:qc&auto&at=50.8,80.5,0');
  await p.waitForFunction(()=>window.__missions?.fares?.state?.phase==='ride',{timeout:60000});
  const results=await p.evaluate(()=>{
    const {X,S,fares,api}=window.__missions, {mapPin,car,gg}=game;
    const d=fares.state.dest, g=X.guide, home={x:car.x,z:car.z,vx:0,vz:0,vf:0};
    // Actual takeoff inputs during an active fare must do nothing. Navigating
    // to a free-roam map pin afterwards must leave the kit available again.
    const pad=()=>document.documentElement.classList.contains('pd-wings');
    const run=n=>{for(let i=0;i<n;i++)game.physics(1/60);};
    game.keys.KeyF=true;
    run(60);
    const locked=car.flightLocked && car.wings && car.floats && !car.flying && !pad();
    game.keys.KeyF=false;
    // Simulate the remaining glide when a call starts in the air.
    car.flying=true;
    mapPin.go(100,300,'test'); mapPin.update(0.1);
    const held=mapPin.route.length===0;
    // Hold the physics loop still and advance the actual mission clock.
    // Approach the target outside its road corridor for longer than LEASH_T.
    const offset=fares.state.leashR||2000;
    car.vx=0;car.vz=-20;car.x=d.x;
    fares.state.left=120;
    for(let i=0;i<225;i++) {
      car.z=d.z+offset+2500-2*i;
      api.update(0.1);
    }
    gg.update(0.1);
    const r={locked,held,phase:S.phase,failed:!!S.ev?.failT,active:!!S.ev,direct:g.direct(),
      line:game.mapRoute.length,marks:gg.mesh.count,remaining:g.progressLeft(),expected:Math.hypot(car.x-d.x,car.z-d.z)};
    // A genuine abandonment should still expire even with wings open.
    car.vz=20;
    for(let i=0;i<210 && !S.ev?.failT;i++) {
      car.z+=2;
      api.update(0.1);
    }
    r.abandoned=!!S.ev?.failT;
    api.stop();mapPin.update(0.1);
    r.resumed=mapPin.guide.direct() && mapPin.route.length===2;
    r.preview=mapPin.preview(100,300);
    car.x=100;car.z=300;mapPin.update(0.1);
    r.flyover=!!mapPin.get();
    car.flying=false;mapPin.update(0.1);
    r.arrived=!mapPin.get();
    Object.assign(car,home);
    r.unlocked=!car.flightLocked && car.wings && pad();
    game.keys.KeyF=true;
    run(90);
    r.free=car.flying && car.agl>1;
    const slot=__missions.slots.find(s=>s.id==='fare:qc');
    X.start(slot);
    run(360);
    r.height=[car.agl,car.fvy,car.flying,car.flightLocked,car.x,car.z];
    r.landed=car.flightLocked && !car.flying && car.wings && !pad();
    api.stop();
    game.keys.KeyF=false;
    r.restored=!car.flightLocked && pad();
    return r;
  });
  console.log(results,errors);
  assert.deepEqual(errors,[]);
  for(const k of ['locked','unlocked','free','landed','restored','held','active','direct','resumed','flyover','arrived','abandoned']) assert.ok(results[k],k);
  assert.ok(!results.failed);
  assert.equal(results.line,2);
  assert.equal(results.marks,0);
  assert.equal(results.preview.length,4);
  assert.ok(Math.abs(results.remaining-results.expected)<1);
}finally{await b.close();server.close()}
