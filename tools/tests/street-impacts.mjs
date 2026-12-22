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
  const seen = new Set();
  for (const at of ['0,0,0', '-7057,-8452,0', '-2990,-9500,0', '-1661,-3267,0', '-128,-288,0']) {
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
    const result = await t.evaluate(() => {
      const { car, props, walls2d, hooks, camera } = game;
      const grid = props.grid,
        saved = new Map(grid),
        models = new Set(),
        failed = [];
      const stamp = (c) =>
        c.panels.map(({ mesh, index }) => mesh.instanceMatrix.array.slice(index * 16, index * 16 + 16).join(','));
      // Isolate one real collider per model, so an adjacent trunk cannot mask its response.
      grid.clear();
      for (const c of [...saved.values()].flat()) {
        if (
          c.st !== 0 ||
          models.has(c.model) ||
          !['bags', 'bend', 'bin', 'bits', 'board', 'object', 'scooter'].includes(c.sp.kind)
        )
          continue;
        models.add(c.model);
        const key = c.gk,
          orig = c.panels && stamp(c);
        grid.set(key, [c]);
        const sn = Math.sin(c.rot),
          cs = Math.cos(c.rot),
          [ox, oz, r] = c.circ[0],
          sep = 1.36 + r;
        const pc = {
          ...car,
          x: c.x + ox * cs + (oz - sep) * sn,
          z: c.z - ox * sn + (oz - sep) * cs,
          th: c.rot,
          vx: sn * 12,
          vz: cs * 12,
          vf: 12,
          w: 0,
        };
        for (let j = 0; j < 10 && c.st === 0; j++) {
          props.phys.collidePlayer(pc);
          pc.x += pc.vx / 120;
          pc.z += pc.vz / 120;
        }
        if (c.sp.cafe) {
          // Cafe tables and chairs are shoved, not broken: they slide, stay solid where they
          // stop (in the grid cell they stop in) and come to rest (src/props/cafe-motion.js).
          let far = 0;
          for (let j = 0; j < 360; j++) {
            props.phys.stepLoose(1 / 60);
            far = Math.max(far, Math.hypot(c.x - c.x0, c.z - c.z0));
          }
          const still = !c.vx && !c.vz && !c.vy;
          if (c.st !== 0 || !(pc.vf > 0) || !(far > 0.2) || !still || !grid.get(c.gk)?.includes(c))
            failed.push([c.model, c.st, pc.vf, far, still]);
        } else if (c.st === 0 || !(pc.vf > 0) || grid.get(key)?.includes(c)) failed.push([c.model, c.st, pc.vf]);
        if (orig) {
          props.phys.stepLoose(0.12);
          props.phys.flush(camera.position);
          if (stamp(c).some((v, i) => v === orig[i] || v.includes('NaN'))) failed.push('stale sign');
        }
        grid.clear();
      }
      for (const [key, list] of saved) grid.set(key, list);
      const fixtures = new Map();
      if (Math.hypot(car.x, car.z) < 20) {
        __works.close(car.x, car.z, { workers: false });
        for (const s of __works.sites.at(-1).walls) fixtures.set(s.fn.kind, s);
      }
      walls2d.query(car.x - 90, car.z - 90, car.x + 90, car.z + 90, (s) => {
        if (['exit', 'cabin'].includes(s.fn?.kind) && !s.fn.gone) fixtures.set(s.fn.kind, s);
      });
      for (const [kind, s] of fixtures) {
        const f = s.fn;
        hooks.breakFence(s, 12, 0, -1, { vx: 0, vz: 12 });
        hooks.tick(0.38);
        if (!f.gone || !f.edges.every((e) => e[0] === 1e7)) failed.push(kind + ' collider');
        if (kind === 'cabin') {
          if (f.motion?.length !== 5) throw Error('expected five assemblies');
          for (const { runs } of f.motion) {
            const { ids, p, data } = runs[0];
            if (Math.max(...ids.map((id) => p.getY(id))) < f.y + 1) failed.push('grounded');
            for (let i = 1; i < ids.length; i++) {
              const old = Math.hypot(...[0, 1, 2].map((k) => data[k] - data[i * 6 + k]));
              const now = Math.hypot(...[0, 1, 2].map((k) => p.array[3 * ids[0] + k] - p.array[3 * ids[i] + k]));
              if (Math.abs(now - old) > 0.005) failed.push('warped panel');
            }
          }
        }
        hooks.tick(3);
        if (f.motion) failed.push(kind + ' did not settle');
      }
      return { models: [...models], fixtures: [...fixtures.keys()], failed };
    });
    console.log(at, result.models.length, result.fixtures, result.failed, errors);
    for (const name of [...result.models, ...result.fixtures]) seen.add(name);
    if (errors.length || result.failed.length) process.exitCode = 1;
    await t.close();
  }
  console.log([...seen].sort().join(' '));
  for (const name of ['traffic_sign', 'busstop', 'cabin', 'exit', 'works', 'cone']) {
    if (!seen.has(name)) throw Error('missing coverage ' + name);
  }
} finally {
  await b.close();
  local?.server.close();
}
