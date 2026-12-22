// Two players on a bad line: lag that comes and goes, a line that stands still and lets everything go at once, a cut, a line that looks open and leads nowhere, a server that is away for a while.
// After each of them both must see each other exactly once, where the other really is, on one connection each.
//   tools/release/withbrowser.sh node tools/online/badnet.mjs --root <dist built with --test-relay> --relay ws://127.0.0.1:8799/r     (`wrangler dev` of relay-worker/)
import net from 'node:net';
import { start, player, sleep, until, arg } from './lib.mjs';
const real = new URL(arg('relay')), port = 8790;
const line = { lag: 0, jitter: 0, still: false, refuse: false }, conns = new Set();
// The bytes keep their order, as on a real connection: a late one holds those behind it.
function pipe(from, to, k) {
  let due = 0; const q = []; let timer = null;
  const run = () => { timer = null; if (k.dead) return; if (line.still) { timer = setTimeout(run, 50); return; } const now = Date.now(); while (q.length && q[0][0] <= now) to.write(q.shift()[1]); if (q.length) timer = setTimeout(run, Math.max(1, q[0][0] - now)); };
  from.on('data', d => { due = Math.max(due, Date.now() + line.lag + Math.random() * line.jitter); q.push([due, d]); timer ??= setTimeout(run, Math.max(0, due - Date.now())); });
  from.on('error', () => {}); from.on('close', () => { if (!k.dead) to.destroy(); conns.delete(k); });
}
net.createServer(c => {
  if (line.refuse) { c.destroy(); return; }
  const u = net.connect(+real.port, real.hostname), k = { c, u, dead: false }; conns.add(k); pipe(c, u, k); pipe(u, c, k);
}).listen(port, '127.0.0.1');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(78), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start(), url = `ws://127.0.0.1:${port}/r`;
const A = await player(h, { name: 'Anna', x: 606, z: -195, size: [900, 500], isolated: true, relay: url });
const B = await player(h, { name: 'Bob', x: 618, z: -189, size: [900, 500], isolated: true, relay: url });
const view = P => P.page.evaluate(() => { const c = window.game.car; return { x: c.x, z: c.z, s: { ...window.__p2p.stats }, l: window.__p2p.relay(), peers: [...window.__p2p.peers.values()].map(p => ({ name: p.name, x: p.x, z: p.z, shown: p.shown })) }; });
const agree = async () => { const [a, b] = await Promise.all([view(A), view(B)]); const right = (v, o, name) => v.peers.length === 1 && v.peers[0].name === name && v.peers[0].shown && Math.hypot(v.peers[0].x - o.x, v.peers[0].z - o.z) < 1.5; return right(a, b, 'Bob') && right(b, a, 'Anna'); };
const why = async () => JSON.stringify(await Promise.all([A, B].map(async P => { const v = await view(P); return { state: v.l.state, peers: v.peers.map(p => p.name), renewed: v.s.renewed, connects: v.s.connects, dropped: v.s.rxDropped }; })));
// both drive on a few metres, so that what the other holds has to be new
const move = () => Promise.all([A, B].map(P => P.page.evaluate(() => { window.game.car.x += 2; })));
async function settled(label, ms) { const t = Date.now(); await move(); const v = await until(agree, ms, 200); await sleep(3000); const still = await agree(); ok(label, v && still, `${((Date.now() - t - 3000) / 1000).toFixed(1)} s ${v && still ? '' : await why()}`); }
try {
  await settled('they meet', 40000);
  line.lag = 150; line.jitter = 200; await sleep(15000); await settled('150 to 350 ms of lag each way', 8000);
  const alive = () => [...conns].filter(k => !k.dead && !k.c.destroyed && !k.u.destroyed);
  const c0 = (await view(A)).s.connects; line.lag = 400; line.jitter = 800; await sleep(20000); await settled('0.4 to 1.2 s of lag', 12000); ok('and the connection was kept', (await view(A)).s.connects === c0);
  line.lag = line.jitter = 0; await sleep(2000);
  line.still = true; await sleep(9000); line.still = false; await settled('the line stands still for 9 s and lets everything go at once', 8000); ok('and the connection was kept', (await view(A)).s.connects === c0);
  for (const k of conns) { k.c.destroy(); k.u.destroy(); } await settled('both are cut off', 12000);
  for (let i = 0; i < 5; i++) { for (const k of conns) { k.c.destroy(); k.u.destroy(); } await sleep(1500); } await settled('cut off five times in a row', 25000);
  ok('two connections in all', alive().length === 2, String(alive().length)); alive()[0].dead = true; await settled('one line looks open and leads nowhere', 60000);
  for (const k of conns) { k.c.destroy(); k.u.destroy(); } line.refuse = true; await sleep(75000); line.refuse = false; await settled('the server is away for 75 s: both are back by themselves', 200000);
  await Promise.all([A, B].map(P => P.page.evaluate(() => { dispatchEvent(new Event('offline')); }))); await sleep(1000); await Promise.all([A, B].map(P => P.page.evaluate(() => { dispatchEvent(new Event('online')); }))); await settled('no network for a second', 10000);
  ok('two connections in all', alive().length === 2, String(alive().length));
  const errs = A.errs.concat(B.errs).filter(e => !/ERR_CONNECTION_RESET|WebSocket connection/.test(e)); ok('no page errors', !errs.length, errs.slice(0, 2).join(' '));
} catch (e) { ok('no exception', false, e.stack); } finally { console.log(bad ? `FAILED: ${bad}` : 'ALL PASSED'); await h.close(); process.exit(bad ? 1 : 0); }
