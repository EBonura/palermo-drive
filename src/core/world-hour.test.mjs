import test from 'node:test';
import assert from 'node:assert/strict';
import { worldHour, DAY_MS, HOUR_MS, untilHour } from './world-hour.js';
import { inNightHours } from './night-hours.js';

test('online time follows the shared epoch after a join, pause or missed cycle', () => {
  const t = 600000 * DAY_MS + 3.5 * HOUR_MS;
  assert.equal(DAY_MS, 12 * 60000);
  assert.equal(HOUR_MS, 30000);
  assert.equal(untilHour(19, 3), '4:00');
  assert.equal(untilHour(19, 4), '4:30');
  assert.equal(worldHour(t), 3.5);
  assert.equal(worldHour(t + DAY_MS), 3.5);
  assert.equal(worldHour(t + 20.5 * HOUR_MS), 0);
});
test('event gates change at 19 and 04 immediately', () => {
  for (const [hour, open] of [[19, true], [4, false]]) {
    const boundary = 600000 * DAY_MS + hour * HOUR_MS;
    assert.equal(inNightHours(worldHour(boundary - 1)), !open);
    assert.equal(inNightHours(worldHour(boundary)), open);
  }
});
test('waits show real minutes across midnight and round up to the next second', () => {
  assert.equal(untilHour(23.5, 4), '2:15');
  assert.equal(untilHour(4, 19), '7:30');
  assert.equal(untilHour(18.999, 19), '0:01');
  assert.equal(untilHour(4, 4), '0:00');
});
