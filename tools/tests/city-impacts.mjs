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
  for (const [at, kind] of [
    ['-16,270,0', 'market'],
    ['-577,683,0', 'profile'],
    ['-5990,3762,0', 'profile'],
    ['490,614,0', 'profile'],
    ['490,614,0', 'bench'],
    ['-835,-1830,0', 'bench'],
    ['-1270,1415,0', 'chair'],
    ['298,35,0', 'table'],
    ['0,0,0', 'fountain'],
    ['-592,-1482,0', 'fuel'],
  ]) {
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
    const count = await t.evaluate(
      ({ at, kind }) => {
        const { walls2d, hooks, groundY } = game;
        if (kind==='market') {
          const mk=game.markets.markets.find(m=>m.M.id==='ballaro');
          if(!mk?.on) throw Error('Ballaro closed');
          const booth=mk.ent.find(e=>e.part===1 && e.crates && mk.S[e.i][3]===0 && !e.gone);
          const fruit=[];
          const spawn=game.props.lump;
          game.props.lump=(...args)=>{
            const b=spawn(...args);
            if(b.fruit) fruit.push(b);
            return b;
          };
          try {
            const seq=hooks.streetImpact?.seq || 0;
            if(!hooks.breakFence(booth.segs[0],14,0,-1,{vx:0,vz:14,th:0,vf:14})) throw Error('stall intact');
            if(!booth.gone || hooks.streetImpact?.seq!==seq+1 || !booth.crates.gone || fruit.length!==20) throw Error('impact missing');
            for(let i=0;i<360;i++) game.props.stepLoose(1/120);
            if(!fruit.some(b=>b.roll && b.rest) || fruit.some(b=>!Number.isFinite(b.x+b.y+b.z+b.roll))) throw Error('fruit motion');
            return fruit.length;
          } finally { game.props.lump=spawn; }
        }
        const [x, z] = at.split(',').map(Number);
        const r = kind === 'bench' ? 150 : kind === 'fountain' ? 35 : kind === 'fuel' ? 18 : 60;
        const segments = new Set(),
          fixtures = new Set();
        walls2d.query(x - r, z - r, x + r, z + r, (s) => {
          const mx = (s[0] + s[2]) / 2,
            mz = (s[1] + s[3]) / 2;
          if (Math.hypot(mx - x, mz - z) > r) return;
          if (s.fn?.kind === kind) fixtures.add(s.fn);
          if (!s.lm) return;
          if (kind === 'profile' && s.profile) {
            const [high,...bins] = s.profile;
            if (!Number.isFinite(s.crest+s.rise+s.top) || high !== Math.max(...bins) || high > 6000 ||
                Math.min(...bins) <= 0 || s.top < Math.max(s.crest,s.crest+s.rise)+high/100-.001)
              throw Error('invalid landmark profile');
            if (high - Math.min(...bins) > 50) segments.add(s);
          }
          if (kind === 'fuel' && s.railHeight === 1.75 && Number.isFinite(s.crest)) segments.add(s);
          if (kind === 'fountain' && s.aboveGround === 2.1 && Math.abs(s.crest - groundY(s[0], s[1]) - 2.1) < 0.01)
            segments.add(s);
        });
        if (kind === 'profile' || kind === 'fuel' || kind === 'fountain') return segments.size;
        const f = [...fixtures][0];
        if (!f) return 0;
        const pc = { vx: 0, vz: 12, th: 0, vf: 12 };
        if (!hooks.breakFence(f.edges[0], 12, 0, -1, pc)) throw Error('did not detach');
        hooks.tick(0.22);
        if (!(pc.vf > 0) || !f.gone || !f.motion?.length) throw Error('vehicle stopped or prop did not move');
        for (const { ids, p, data } of f.motion[0].runs) {
          if (!ids.length || !ids.some((id, i) => Math.abs(p.getY(id) - data[i * 6 + 1]) > 0.02))
            throw Error('stationary prop');
        }
        hooks.tick(4);
        if (f.motion || f.edges.some((s) => s[0] !== 1e7)) throw Error('stale collision');
        return fixtures.size;
      },
      { at, kind },
    );
    console.log(at, kind, count, errors);
    if (!count || errors.length) process.exitCode = 1;
    await t.close();
  }
} finally {
  await b.close();
  local?.server.close();
}
