import { createRequire } from 'node:module';
import { startServer } from '../../tools/build/serve.mjs';
import { resolve } from 'node:path';
const p = createRequire(new URL('../../tools/build/package.json', import.meta.url))('puppeteer-core');
const b = await p.launch({
  executablePath: process.env.PD_CHROME,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'],
});
const local = process.argv[2] && (await startServer(resolve(process.argv[2]), ''));
const root = local ? 'http://127.0.0.1:' + local.port : 'https://stg.palermo-drive.it';
try {
  for (const at of ['-3037,-10145,0', '-3030,-9610,0']) {
    const t = await b.newPage(),
      errors = [];
    t.on('pageerror', (e) => errors.push(e.message));
    await t.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await t.goto(root + '/?debug&verify=' + Date.now() + '&help=0&play&p2p=off&cloud=off&at=' + at + '&time=13', {
      waitUntil: 'domcontentloaded',
      timeout: 90000,
    });
    await t.waitForFunction(() => window.game && !document.querySelector('#loading:not(.gone)'), {
      timeout: 60000,
    });
    await new Promise((r) => setTimeout(r, 2500));
    console.log(
      await t.evaluate((at) => {
        const { car, groundY, walls2d } = game;
        const plaza = at.startsWith('-3037'),
          x = plaza ? -3037.5 : -3030,
          z = plaza ? -10160.7 : -9610,
          r = plaza ? 10 : 260;
        const segs = new Set(),
          all = new Set();
        walls2d.query(x - r, z - r, x + r, z + r, (s) => {
          if (Math.hypot((s[0] + s[2]) / 2 - x, (s[1] + s[3]) / 2 - z) > r) return;
          if (s.fn) all.add(s.fn);
          if(!s.fn)segs.add(s);
        });
        const hist = {};
        for (const s of segs) {
          const k = s.fn?.kind || (s.crest === undefined ? 'other' : (s.crest - groundY(x, z)).toFixed(2));
          hist[k] = (hist[k] || 0) + 1;
        }
        if (plaza) {
          if (segs.size !== 42 || [...segs].some((s) => !Number.isFinite(s.crest)))
            throw Error('unexpected fountain walls');
          Object.assign(car, { x, z: z - 12, th: 0, vx: 0, vz: 0, vf: 0, w: 0, wings: true });
          game.keys.KeyF = true;
          for (let i=0;i<150 && !(car.flying && car.fy>groundY(x,z)+5);i++) game.physics(1/120);
          Object.assign(car,{x,z:z-12,th:0,vx:0,vz:22,vf:22,w:0});
          for (let i=0;i<150;i++) game.physics(1/120);
          if(!car.flying || car.z<z+10) throw Error('flight blocked '+[car.z-z,car.flying]);
          return hist;
        }
        const poles = [...all].filter((f) => f.kind === 'parasol'),
          beds = [...all].filter((f) => f.kind === 'lounger');
        if (!poles.length || beds.length !== poles.length * 2) throw Error('incomplete beach sets');
        for (const f of [...poles, ...beds]) {
          if (f.ranges.length !== (f.kind === 'parasol' ? 2 : 1) || f.ranges.some((r) => !r.geometry.partIndex))
            throw Error('missing dynamic geometry');
        }
        const f = poles.find((p) => Math.abs(p.x + 3054.64) < 0.2 && Math.abs(p.z + 9630.86) < 0.2);
        const bed = beds.find((b) => Math.abs(b.x - f.x - 0.8) < 0.01 && b.z === f.z);
        for (const item of [f, bed]) {
          Object.assign(car, { x: item.x, z: item.z - 3, th: 0, vx: 0, vz: 12, vf: 12, w: 0 });
          for (let i = 0; i < 60; i++) game.physics(1 / 120);
          if (!item.gone || !item.motion || car.vf <= 0 || item.edges.some((s) => s[0] !== 1e7))
            throw Error('impact failed ' + item.kind);
          for (const { p, ids } of item.motion[0].runs) {
            if (!(Math.max(...ids.map((id) => p.getY(id))) - item.y > (item === f ? 2.65 : 0.4)))
              throw Error('stationary ' + item.kind);
          }
        }
        game.hooks.tick(4);
        if (f.motion || bed.motion) throw Error('debris still active');
        return { poles: poles.length, beds: beds.length };
      }, at),
    );
    if (errors.length) throw Error(errors.join(','));
    await t.close();
  }
} finally {
  await b.close();
  local?.server.close();
}
