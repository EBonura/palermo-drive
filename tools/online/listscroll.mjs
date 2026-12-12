// The Online list scrolls under a finger on a phone: a staged roster of 30 players (--rows N for another number, up to 300, sent in the long frame above 40), the list opened, a real touch drag inside it (CDP touch events); the list's scrollTop must change.
//   tools/release/withbrowser.sh node tools/online/listscroll.mjs --root <dist built with --test-relay> [--out dir]
import { start, player, sleep, arg, rosterBytes } from './lib.mjs';
const out = arg('out', '/private/tmp/claude-501/online'), ROWS = Math.min(300, Math.max(1, +arg('rows', '30') | 0)), h = await start();
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(66), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
try {
  const A = await player(h, { name: 'Anna', x: -300, z: 250, phone: true, relay: await h.newRelay() });
  await sleep(1500);
  // the answer a protocol 3 relay would give (the simulator speaks 2): ROWS players, each in its own square
  const bytes = Array.from(rosterBytes(ROWS + 1, Array.from({ length: ROWS }, (_, i) => ({ handle: 100 + i, x: -9000 + (i % 40) * 450, z: -9000 + Math.floor(i / 40) * 900, name: 'Giocatore' + i })), ROWS > 40));
  await A.page.evaluate(b => window.__p2p.inject([Uint8Array.from(b)]), bytes);
  await A.page.evaluate(() => document.querySelector('.mpx-cap').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))); await sleep(900);
  const m = await A.page.evaluate(() => { const l = document.querySelector('.mpx-list'), b = l.getBoundingClientRect(); return { rows: l.children.length, ch: l.clientHeight, sh: l.scrollHeight, x: b.x + b.width * 0.22, y: b.y + b.height / 2, top: l.scrollTop, touch: document.documentElement.classList.contains('touch') }; });
  console.log('   list', JSON.stringify(m));
  ok('the list overflows (rows > what fits)', m.sh > m.ch + 20 && m.rows > 10);
  ok('the touch UI is on', m.touch);
  await A.page.screenshot({ path: `${out}/listscroll-1-open.png` });
  // a finger drag upward inside the list, in small steps, starting on a row's name: a press on its button acts at once (Raggiungi), it does not scroll
  const { x, y } = m, ts = A.page.touchscreen;
  await ts.touchStart(x, y + 60); for (let i = 1; i <= 12; i++) { await ts.touchMove(x, y + 60 - i * 12); await sleep(16); } await ts.touchEnd(); await sleep(600);
  const top = await A.page.evaluate(() => document.querySelector('.mpx-list').scrollTop);
  ok('a finger drag scrolls the list', top > 20, 'scrollTop ' + top);
  await A.page.screenshot({ path: `${out}/listscroll-2-scrolled.png` });
  // the cost of that many rows: the page's frame times for 3 s with the list open (it is rebuilt up to four times a second), only reported
  const ft = await A.page.evaluate(() => new Promise(r => { const t = []; let last = performance.now(); const f = n => { t.push(n - last); last = n; if (t.length < 180) requestAnimationFrame(f); else r({ avg: t.reduce((a, b) => a + b, 0) / t.length, worst: Math.max(...t) }); }; requestAnimationFrame(f); }));
  console.log('   frame ms with the list open', JSON.stringify(ft), 'rows', m.rows);
  console.log('   errors', A.errs);
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
