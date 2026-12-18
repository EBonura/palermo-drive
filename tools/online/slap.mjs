// The CAFUḌḌA between players (src/online/slap-wire.js): Anna slaps Bob, who is knocked back; Carla, standing by, sees the swing; Anna slapping the air shows too; no relay change.
//   node tools/build/build.mjs --test-relay --out <dist>;  tools/release/withbrowser.sh node tools/online/slap.mjs --root <dist> [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
import fs from 'node:fs';
const shots = arg('shots', '');
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(66), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };

const { packSlap, readSlap, isSwing } = await import('../../src/online/slap-wire.js');
const u = readSlap(packSlap(0.6, -0.8)); ok('a slap reads back', u && Math.abs(u.nx - 0.6) < 0.02 && Math.abs(u.nz + 0.8) < 0.02);
ok('rubbish is no slap', readSlap(Uint8Array.of(9, 0, 0)) === null && readSlap(Uint8Array.of(8, 1, 1)) === null);
ok('a swing is a new full lock, and not the first state seen', isSwing(0.7, 0) && isSwing(-0.7, 0.7) && !isSwing(0.7, 0.7) && !isSwing(0, 0.7) && !isSwing(0.7, undefined));

const h = await start();
async function cast(P, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const times = []; let n = 0;
  const on = async f => { const name = `f${String(n++).padStart(5, '0')}.jpg`; fs.writeFileSync(`${dir}/${name}`, Buffer.from(f.data, 'base64')); times.push([name, f.metadata.timestamp]); P.cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); };
  P.cdp.on('Page.screencastFrame', on); await P.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85 });
  return async () => { await P.cdp.send('Page.stopScreencast'); fs.writeFileSync(`${dir}/list.txt`, times.map(([f, t], i) => `file '${f}'\nduration ${((times[i + 1]?.[1] ?? t + 0.033) - t).toFixed(4)}`).join('\n')); };
}
try {
  const [sx, sz] = arg('at', '160,-190').split(',').map(Number);
  const at = (name, x, z, th) => player(h, { name, x, z, th, size: [640, 400], isolated: true, extra: 'cloud=off&time=12' });
  const A = await at('Anna', sx, sz, 0), B = await at('Bob', sx + 4, sz + 4, 0), C = await at('Carla', sx + 8, sz - 2, 0);
  for (const P of [A, B, C]) { await P.page.bringToFront(); await P.page.keyboard.press('KeyE'); }
  await sleep(3000);
  const spot = await A.page.evaluate(() => [window.game.car.x, window.game.car.z]);
  const place = (P, x, z, th) => P.page.evaluate(([x, z, th]) => { const c = window.game.car; c.x = x; c.z = z; c.th = th; window.game.vehicle.resetFootView?.(); c.footViewHeading = th; }, [x, z, th]);
  // Anna looks north with Bob 1.4 m ahead, facing her; Carla off to one side, looking at them
  await place(A, spot[0], spot[1], 0); await place(B, spot[0], spot[1] + 1.4, Math.PI); await place(C, spot[0] - 4, spot[1] - 2.5, Math.atan2(4, 3.2));
  // pictures without the cards and the HUD over the street
  if (shots) for (const P of [A, B, C]) await P.page.addStyleTag({ content: 'body > *:not(canvas):not(#view) { visibility: hidden !important }' });
  const sees = P => P.page.evaluate(() => [...window.__p2p.remotes.values()].filter(r => r.type === 'foot' && r.pose).length);
  ok('all three see two people on foot', !!(await until(async () => (await sees(A)) === 2 && (await sees(B)) === 2 && (await sees(C)) === 2, 40000, 300)));
  await sleep(2500);
  const stops = shots ? [await cast(A, shots + '/anna'), await cast(B, shots + '/bob'), await cast(C, shots + '/carla')] : [];
  const bytes = P => P.page.evaluate(() => ({ ...window.__p2p.stats }));
  const t0 = await bytes(A), b0 = await B.page.evaluate(() => [window.game.car.x, window.game.car.z]);
  const sawHand = C.page.evaluate(() => new Promise(res => { const s = window.game.scene; let seen = false; const end = performance.now() + 2500; const f = () => { s.traverse(o => { if (o.renderOrder === 6 && o.visible) seen = true; }); if (performance.now() < end) requestAnimationFrame(f); else res(seen); }; f(); }));
  await B.page.evaluate(()=>{
    window.slapToasts=new Set();
    new MutationObserver(()=>{
      for(const el of document.querySelectorAll('.ev-toast')){const text=el.textContent;
      if(text && /Anna.*(timpulata|slapped you)/i.test(text))window.slapToasts.add(text); }
    }).observe(document.body,{subtree:true,childList:true,characterData:true});
  });
  await sleep(500); await A.page.keyboard.press('KeyF');
  let high = 0; for (let i = 0; i < 20; i++) { await sleep(60); high = Math.max(high, await B.page.evaluate(() => Math.hypot(window.game.car.vx, window.game.car.vz))); }
  const b1 = await B.page.evaluate(() => [window.game.car.x, window.game.car.z]), moved = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]);
  ok('Bob is knocked back by Anna\'s slap', moved > 1 && high > 2, `${moved.toFixed(1)} m, ${high.toFixed(1)} m/s`);
  const messages=await B.page.evaluate(()=>[...window.slapToasts]);
  if(shots)await B.page.screenshot({path:shots+'/prompt.png'});
  ok('Bob sees Anna’s challenge prompt',messages.some(t=>/sciarriari|fight back/i.test(t)),JSON.stringify(messages));
  ok('Carla sees the swing', await sawHand);
  const t1 = await bytes(A); console.log(`  Anna, the 1.7 s round one slap: ${t1.tx - t0.tx} frames, ${t1.txBytes - t0.txBytes} bytes up`);
  await sleep(2000);
  const idle0 = await bytes(A); await sleep(1700); const idle1 = await bytes(A); console.log(`  Anna, 1.7 s standing still:        ${idle1.tx - idle0.tx} frames, ${idle1.txBytes - idle0.txBytes} bytes up`);
  const accepted = await B.page.evaluate(() => {
    const card = document.querySelector('.pd-askcard.on .pa-yes')?.closest('.pd-askcard');
    if (!card || card.querySelector('.pa-no')) return false;
    return card.classList.contains('open');
  });
  ok('One accept action',accepted);
  if (accepted) await B.page.click('.pd-askcard.on.open .pa-yes');
  const fighting = P => P.page.evaluate(() => !!window.__p2p.sciarra()?.fight);
  ok('One tap starts both sides', !!await until(async()=>await fighting(A) && await fighting(B),5000,100));
  for (const s of stops) await s();
  for (const P of [A, B, C]) ok(P.name + ': no page errors', !P.errs.filter(e => !/ERR_|Failed to load/.test(e)).length, P.errs.join(' | ').slice(0, 300));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
