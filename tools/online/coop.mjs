// Run with --root <test-relay build> [--mode phone|pad|keyboard] [--shots <dir>].
import assert from 'node:assert/strict';
import { start, player, sleep, until, arg } from './lib.mjs';
const mode = arg('mode', 'keyboard'), shots = arg('shots', '');
const h = await start(), players = [];
const read = P => P.page.evaluate(() => {
  const g = window.game, d = g.sfida.debug();
  return { phase: d?.phase, foe: d?.duel.foes.map(f => f.pac), hp: d?.duel.you.pac, max: d?.duel.you.max, moves: d?.duel.you.moves,
    result: d?.duel.over, breath: d?.duel.you.sciatu, cur: d?.cur, ally: document.querySelector('.sf-ally')?.textContent,
    watch: g.sfida.watchDebug().length, prompt: document.querySelector('#pd-join.on')?.textContent, foot: g.car.onFoot };
});
const wait = async (label, fn, ms = 18000) => { assert.ok(await until(fn, ms, 120), label); console.log(label); };
try {
  const mk = async (name, z, extra = '') => {
    const p = await player(h, { name, x: 776, z, th: 0, size: [900,500], isolated: true, phone: mode === 'phone' && name === 'Bob', extra });
    p.page.on('pageerror', e => console.error(e.stack)); players.push(p); return p;
  };
  const A = await mk('Anna',156), B = await mk('Bob',142,'mossi=unghiu,buaffa,timpulata,rifiatu');
  await A.page.evaluate(() => window.game.setOnFoot(true));
  await wait('Players connected', () => B.page.evaluate(() => window.__p2p.peerInfo().some(p => p.shown)));
  await A.page.evaluate(() => { const g = window.game; g.sfida.start('picciottu',{ x:g.car.x,z:g.car.z,foes:2,street:true }); });
  await wait('Prompt in the car', async () => (await read(B)).prompt);
  await B.page.evaluate(() => {
    localStorage.setItem('pd.sfida.stats', JSON.stringify({ forza:10, pacienza:10, ciatu:10, lestizza:10, parata:5 }));
    const g = window.game, w = g.sfida.watchDebug()[0];
    g.setOnFoot(true); g.car.x = w.x; g.car.z = w.z;
  });
  const pad = async i => {
    await B.page.evaluate(i => {
      window.__pressed = i;
      navigator.getGamepads = () => [{ connected:true, id:'DualSense', index:0, mapping:'standard', axes:[0,0,0,0],
        buttons:Array.from({length:17}, (_,k) => ({pressed:k === window.__pressed, value:+(k === window.__pressed)})) }];
    },i);
    await sleep(250); await B.page.evaluate(() => { window.__pressed = -1; }); await sleep(250);
  };
  await wait('In-ring action', () => B.page.evaluate(() => !!document.querySelector('#pd-join.on.near button')));
  if (mode === 'pad') await pad(6);
  await sleep(650);
  const shot = async name => { if (shots) await B.page.screenshot({path:shots+'/'+mode+'-'+name+'.png'}); };
  await shot('join');
  if (mode === 'pad') await pad(2);
  else if (mode === 'phone') await B.page.tap('#pd-join button');
  else await B.page.keyboard.press('KeyJ');
  await wait('Both fighting', async () => (await read(B)).phase === 'fight' && (await read(A)).ally);
  const b = await read(B), a = await read(A);
  console.log(a,b);
  assert.equal(b.watch,0); assert.equal(b.moves[0],'unghiu'); assert.equal(b.max,67); assert.notEqual(b.max,a.max);
  assert.deepEqual(a.foe,b.foe);
  await sleep(850); await shot('fight');
  await wait('Guest can act', async () => { const p = await read(B); return !p.cur && p.breath >= 3; });
  if (mode === 'pad') {
    await pad(5); await pad(13);
    assert.equal(await B.page.evaluate(() => document.querySelector('.sf-card.focus')?.dataset.i),'1');
    await pad(12); await pad(0);
  }
  else if (mode === 'phone') {
    await B.page.tap('.sf-plate.them:nth-child(2) b');
    await sleep(300); await B.page.tap('.sf-card[data-i="0"]');
  }
  else { await B.page.keyboard.press('KeyE'); await B.page.keyboard.press('Digit1'); }
  await wait('Guest move lands on both clients', async () => (await read(A)).foe?.[1] === 0 && (await read(B)).foe?.[1] === 0);
  await wait('Enemy can target guest', async () => (await read(B)).hp < b.max, 32000);
  if (mode === 'pad') {
    await B.page.close();
    await wait('Disconnect returns host to solo', async () => { const s = await read(A); return !s.ally && s.phase === 'fight'; });
  } else {
    await wait('Host can act', async () => (await read(A)).breath >= 1);
    await A.page.keyboard.press('Digit1');
    await wait('Host move reaches guest', async () => (await read(B)).foe?.[0] < b.foe[0]);
    await wait('Both win', async () => {
      for (const P of players) await P.page.evaluate(() => { const f = window.game.sfida, s = f.debug(); if (s?.phase === 'fight' && !s.cur && s.duel.you.sciatu) f.choose(s.duel.you.max > 40 && s.duel.you.sciatu < 3 ? 1 : 0); });
      return (await read(A)).result === 'you' && (await read(B)).result === 'you';
    },45000);
  }
  for (const p of players) assert.deepEqual(p.errs, []);
} catch(e) {
  for (const p of players) console.log(p.name,await read(p).catch(()=>null),p.errs.slice(0,4));
  throw e;
} finally { await h.close(); }
