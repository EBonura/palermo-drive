// node tools/online/shared-day.mjs --root <build made with --test-relay>
import assert from 'node:assert/strict';
import { start, player, sleep } from './lib.mjs';
import { DAY_MS, HOUR_MS } from '../../src/core/world-hour.js';

async function magione(hour) {
  const epoch = Date.now();
  const elapsed = clock => (clock - hour + 24) % 24;
  const h = await start({ sim: { streetOffsetMs: hour * HOUR_MS - epoch % DAY_MS } });
  const join = (name, x, phone, time) => player(h, {
    name, x, z: 156, isolated: true, phone,
    extra: 'at=' + x + ',156,0&weather=clear&fixres&bump=off&timespeed=0' + time
  });
  const shot = async (page, name) => {
    if (process.env.CLOCK_SHOTS) await page.screenshot({ path: process.env.CLOCK_SHOTS + '/' + name + '.jpg', quality: 87 });
  };
  try {
    const a = await join('Lina', 774, false, '&time=12');
    const b = await join('Pietro', 780, true, '&time=23.5');
    const page = b.page, night = hour === 23;
    const read = p => p.page.evaluate(() => ({
      shared: __p2p.sharedStreets(), peers: __p2p.peers.size,
      clock: game.dayNight.time.hour, ...__dancehall.state()
    }));
    await sleep(3500);
    const states = await Promise.all([read(a), read(b)]);
    console.log(hour, states);
    for (const s of states) {
      assert.ok(s.shared && s.peers === 1 && Math.abs(elapsed(s.clock) - (Date.now() - epoch) / HOUR_MS) < 0.05);
      assert.equal(s.active, night);
      assert.equal(s.crew, night ? 4 : 0);
      assert.equal(s.crowd, night ? 256 : 0);
    }
    assert.ok(Math.abs(elapsed(states[0].clock) - elapsed(states[1].clock)) < 0.03);
    await shot(a.page, 'show' + hour + '-day');
    await shot(page, 'show' + hour + '-night');
    if (night) {
      // Inspect the actual receiver mesh. The lower slope is below the
      // height threshold of the wire format, the deck is above it.
      await a.page.evaluate(() => game.setOnFoot(true));
      await a.page.waitForFunction(() => game.car.onFoot && game.driver3d()?.action === 'Idle');
      await page.waitForFunction(() => [...__p2p.remotes.values()][0]?.type === 'foot', {timeout: 8000});
      for (const f of [4.45, 7.94]) {
        await a.page.evaluate(f => {
          const [x,z] = __dancehall.at(f,-2.85);
          Object.assign(game.car, {x,z,deck:(Math.min(f,7.7)-3.5)/4.2*1.1,vx:0,vz:0});
        }, f);
        await sleep(1700);
        const own = await a.page.evaluate(() => {
          const {x,z,lift} = game.car;
          return [x,game.groundY(x,z)+lift,z];
        });
        const seen = await page.evaluate(() => [...__p2p.remotes.values()][0].model.root.position.toArray());
        console.log('Stage', f, own, seen);
        assert.ok(Math.abs(own[1]-seen[1])<.1 && Math.hypot(own[0]-seen[0],own[2]-seen[2])<.35);
      }
    }
    await page.evaluate(night => {
      dispatchEvent(new CustomEvent('pd-time-hour', { detail: 6 }));
      __pdAsk.show({ id: 'sound:dj', name: 'U sound system', x: 780, z: 156, night: !night, day: night });
    }, night);
    await sleep(600);
    const notice = await page.evaluate(() => document.querySelector('.pd-mcard.on .pd-mc-w')?.textContent);
    assert.ok(notice?.includes(night ? '04:00' : '19:00'), notice);
    assert.equal(await page.$('.pd-mcard [data-a=go]'), null);
    if (!night) await shot(page, 'clock-mission');
    await page.evaluate(() => __pdAsk.answer(false));
    await page.keyboard.press('p');
    const tap = async selector => {
      await page.waitForSelector(selector, { visible: true, timeout: 5000 });
      await sleep(350);
      await page.tap(selector);
    };
    await tap('[data-hub=options]');
    await tap('.pd-otab[data-tab=time]');
    await sleep(750);
    const before = (await read(b)).clock;
    assert.ok(await page.evaluate(() => document.querySelector('.pd-world-clock')?.offsetWidth > 0));
    assert.equal(await page.evaluate(() => document.querySelectorAll('.clock-locked .pd-row').length >= 2 &&
      [...document.querySelectorAll('.clock-locked .pd-row')].every(row => !row.offsetWidth)), true);
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.pd-world-clock button')).backgroundColor), 'rgba(0, 0, 0, 0)');
    assert.ok(await page.evaluate(mins => document.querySelector('.pd-world-clock p').textContent.includes(mins+' min'), DAY_MS/60000));
    await shot(page, 'clock-locked');
    await sleep(650);
    assert.ok(elapsed((await read(b)).clock) > elapsed(before));
    await tap('.pd-world-clock button');
    await tap('.pd-netseg [data-net=off]');
    await tap('.pd-otab[data-tab=time]');
    await page.waitForSelector('[data-opt=timeNow] .pd-slider', { visible: true, timeout: 3000 });
    await tap('[data-opt=timeSpeed] [data-v=slow]');
    assert.equal(await page.evaluate(() => document.querySelector('[data-opt=timeSpeed] [data-v=slow]').getAttribute('aria-pressed')), 'true');
    assert.deepEqual([...a.errs, ...b.errs], []);
  } finally { await h.close(); }
}
for (const hour of [23, 12]) await magione(hour);
