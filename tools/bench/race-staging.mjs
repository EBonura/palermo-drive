// tools/release/withbrowser.sh node tools/bench/race-staging.mjs dist-stg
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(process.argv[2], '');
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=-2826,-627,3`);
  await page.waitForFunction(() => window.__missions?.races?.slots().length && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  console.log(await page.evaluate(() => {
    const { races, X } = window.__missions;
    const { car, vehicle, scene } = X, build = vehicle.buildVehicleModel;
    const paintPrograms = () => game.renderer.info.programs.filter(p => p.cacheKey.includes('vehiclepal'));
    const warmed = new Set(paintPrograms());
    const timings = [];
    const rigs = [], disposed = new Set();
    const check = (ok, why) => { if (!ok) throw Error(why); };
    vehicle.buildVehicleModel = function (...args) {
      const start = performance.now();
      const rig = build.apply(this, args), dispose = rig.dispose;
      const ms = performance.now() - start;
      let bytes = 0;
      const seen = new Set();
      rig.root.traverse(o => {
        if (!o.geometry || seen.has(o.geometry)) return;
        seen.add(o.geometry);
        for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) bytes += a?.array?.byteLength || 0;
      });
      timings.push([args[0].type, args[0].parts?.spoiler, +ms.toFixed(2), bytes]);
      rigs.push(rig);
      rig.dispose = function () {
        check(!disposed.has(rig), 'double disposal');
        disposed.add(rig);
        return dispose.call(this);
      };
      return rig;
    };
    const slot = races.slots().find(s => s.def.id === 'regione');
    function step(distance, allowed = true) {
      car.x = slot.x; car.z = slot.z + distance;
      races.update(1 / 60, allowed);
    }
    races.stop();
    try {
      step(310); step(305);
      check(warmed.size > 0 && paintPrograms().every(p => warmed.has(p)), 'race paint linked on approach');
      const paint = rig => rig.meshes.find(m => m.geometry.hasAttribute('aPal')).material;
      check(paint(rigs[0]) !== paint(rigs[1]), 'live rivals share a paint material');
      check(rigs.length === 2 && !races.stage && rigs.every(r => !r.root.parent), 'off-scene preparation');
      step(400);
      check(disposed.size === 2, 'turned away');
      step(300); step(299, false);
      check(disposed.size === 3, 'disabled race');
      for (let i = 0; i < 8; i++) step(300 - i);
      check(rigs.length === 8 && !races.stage, 'five prepared rivals');
      step(220);
      check(races.stage?.rivals.length === 5 && rigs.length === 8, 'grid reuse');
      check(races.stage.rivals.every((r, i) => r.rig === rigs[3+i] && r.rig.root.parent === scene), 'grid order');
      step(500);
      check(!races.stage && disposed.size === 8, 'leave grid');
      step(10);
      check(races.stage?.rivals.length === 5, 'direct arrival');
      races.stop();
      step(290); step(110);
      check(races.stage?.rivals.length === 5 && rigs.length === 18, 'partial grid');
      races.stop();
      const normal = vehicle.buildVehicleModel, cooldown = slot.coolUntil;
      vehicle.buildVehicleModel = () => { throw Error('simulated preview failure'); };
      step(310);
      vehicle.buildVehicleModel = normal;
      step(300);
      check(rigs.length === 18 && slot.coolUntil === cooldown, 'no retry or cooldown');
      step(20);
      check(races.stage?.rivals.length === 5, 'direct fallback');
      races.stop();
      check(disposed.size === rigs.length, 'all resources released');
      check(rigs.every(r => r.tpl.users === 0), 'preview or race still holds a template');
      const coach=X.traffic.streetLook('carrozza').geometry;
      let lost=false, coachRaces=0;
      coach.addEventListener('dispose',()=>{lost=true;});
      for (const race of races.slots().filter(s=>s.def.opp.includes('carrozza'))) {
        car.x=race.x; car.z=race.z;
        races.update(1/60,true);
        const rival=races.stage?.rivals.find(r=>r.kind==='carrozza');
        check(rival?.rig.root.children[0].geometry===coach,'coach not shared '+race.def.id);
        races.stop(); coachRaces++;
        check(!lost,'traffic coach disposed on leaving the grid');
      }
      check(coachRaces>0,'missing horse race grid');
      return { coachRaces, builds: timings.length, maxBuildMs: Math.max(...timings.map(row => row[2])),
        largestBytes: Math.max(...timings.map(row => row[3])), result: 'Approach, cancellation, reuse, direct arrival, partial grid and fallback passed' };
    } finally { vehicle.buildVehicleModel = build; }
  }));
} finally {
  await browser.close();
  server.close();
}
