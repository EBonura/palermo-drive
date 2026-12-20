// node tools/online/shared-day.mjs --root <build made with --test-relay>
import assert from 'node:assert/strict';
import { start, player, sleep } from './lib.mjs';
import { DAY_MS, HOUR_MS } from '../../src/core/world-hour.js';

async function magione(hour) {
  const h = await start({ sim: { streetOffsetMs: hour * HOUR_MS - Date.now() % DAY_MS } });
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
      assert.ok(s.shared && s.peers === 1 && s.clock >= hour && s.clock < hour + 1);
      assert.equal(s.active, night);
      assert.equal(s.crew, night ? 4 : 0);
      assert.equal(s.crowd, night ? 256 : 0);
    }
    assert.ok(Math.abs(states[0].clock - states[1].clock) < 0.03);
    await shot(a.page, 'show' + hour + '-day');
    await shot(page, 'show' + hour + '-night');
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
    await shot(page, 'clock-locked');
    await sleep(650);
    assert.ok((await read(b)).clock > before && Math.floor(before) === hour);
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
