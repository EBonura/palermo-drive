// A distant map dot comes into view. Use a --test-relay build and a local v3 Worker.
import assert from 'node:assert/strict';
import { start, player, sleep, until, arg } from './lib.mjs';
import { startBot } from './bot.mjs';
assert(arg('relay', ''), 'pass --relay ws://127.0.0.1:<port>/r');
const h = await start();
let bot, timer;
try {
  const a = await player(h, { name: 'Anna', x: 160, z: -190, isolated: true, extra: 'veh=vespa&liv=cff3366-ffffff' });
  const [x, z] = await a.page.evaluate(() => [game.car.x, game.car.z]);
  bot = await startBot(h.relayUrl, { name: 'Bob', x: x + 1800, z });
  timer = setInterval(() => bot.state({}), 1100);
  assert(await until(() => a.page.evaluate(() => [...__p2p.peers.values()].some(p => p.shown && p.far)), 22000));
  assert(bot.entered.size);
  const cosmetic = () => bot.tos.map(([, b]) => b[0]).filter(t => t === 26 || t === 27);
  await sleep(11500);
  assert.deepEqual(cosmetic(), []);
  // Approach immediately after a parked update so the next keepalive
  // cannot mask a missing AUDIENCE notification on a retained connection.
  const handle = await a.page.evaluate(() => __p2p.relay().handle);
  const prior = bot.states.get(handle)?.n || 0;
  assert(await until(() => bot.states.get(handle)?.n > prior, 11500, 10));
  const start = performance.now();
  bot.state({ x: x + 80, z });
  const next = await until(() => {
    const packet = bot.states.get(handle);
    return packet?.at > start && packet;
  }, 1000, 10);
  assert(next, 'nearby driver still waiting for the map keepalive');
  console.log('First fresh nearby state after', Math.round(next.at - start), 'ms');
  assert(await until(() => cosmetic().includes(26) && cosmetic().includes(27), 14000));
  assert.deepEqual(a.errs, []);
  console.log('No distant appearance messages. Driver and paint arrived on approach.');
} finally {
  clearInterval(timer);
  await bot?.close();
  await h.close();
}
