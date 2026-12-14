// tools/release/withbrowser.sh node tools/bench/swim-shore.mjs dist-stg
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio','--use-angle=metal','--enable-gpu'] });
const { server, port } = await startServer(process.argv[2] || 'dist', '');
try {
  for (const [name, spot] of [['Foro Italico','1115,-107,0.84'], ['Mondello','-3179,-9616,0']]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&help=0&debug&cloud=off&p2p=off&time=13&weather=clear&at=${spot}`);
    await page.waitForFunction(() => window.game?.sea.stats().windowReady && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(resolve => setTimeout(resolve, 4800));
    const result = await page.evaluate(() => {
      const { car, world, sea, keys, setOnFoot, walkPhysics } = game;
      setOnFoot(true);
      if (!game.pedestrianState.onFoot) throw Error('Could not leave vehicle');
      const x0 = car.x, z0 = Math.round(car.z);
      const failures = [];
      let tested = 0, seams = 0;
      function cross(heading, swimming) {
        car.footViewHeading = heading;
        for (let i = 0; i < 190; i++) walkPhysics(1 / 120);
        return car.swim === swimming && world.isLand(car.x, car.z) !== swimming;
      }
      keys.KeyW = true;
      for (let z = z0 - 70; z <= z0 + 70; z += 5) {
        let x = x0;
        while (x < x0 + 450 && world.isLand(x, z)) x++;
        if (x >= x0 + 450) continue;
        while (!world.isLand(x, z) && x > x0 - 30) x -= 0.05;
        if (x <= x0 - 30) continue;
        let water = x;
        while (!sea.isWater(water, z) && water < x + 15) water += 0.05;
        if (!sea.isWater(water, z)) continue;
        tested++;
        if (water - x > 0.15) seams++;
        Object.assign(car, { x: water + 1, z, th: -Math.PI / 2, vx: 0, vz: 0, deck: 0 });
        if (!cross(-Math.PI / 2, false) || !cross(Math.PI / 2, true) || !cross(-Math.PI / 2, false)) failures.push({ x, z, water });
      }
      keys.KeyW = false;
      return { tested, seams, failures };
    });
    console.log(name, result);
    assert.ok(result.tested > 0 && result.seams > 0);
    assert.deepEqual(result.failures, []);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
