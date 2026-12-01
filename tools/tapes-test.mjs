// Tests the cassette tapes (src/tapes.js, src/tapes-data.js, radio.playTape, the Collezioni list) on the running game, muted and headless:
//   PD_CHROME=<headless chrome> node tools/tapes-test.mjs outdir [folder with the 31 encoded files]
//   1. the baked road points (no two under 40 m, tools/tapes-bake.mjs --check), the radio switches (play from the list, stations, a saved 'sessanta')
//   2. the offer (a pickup plays nothing by itself; the call card asks): radio on or off at pickup, answered by a click and by Q, left alone for 9 s, a second tape, a mission call ringing at pickup
//   3. a real drive: the lapa starts about 80 m before a tape and the accelerator is held (key events) in the centre and at Mondello: pickup, the card, a click on it, and the audio element really advancing
//   4. Collezioni without ?fakeprogress after those two tapes, and a tap on a found row
//   5. the card with the longest title (31/31) at 667x375 and 844x390, clear of the pads, the map and the radio bar
//   6. pictures from the chase camera 20, 50 and 100 m before a tape (Mondello and Porta Felice), by day and by night; Collezioni on a 768x1024 window (a real tablet upright gets the turn-sideways gate)
// The files are served by a small local server with CORS (the game is pointed at it with ?musicbase=). Nothing is uploaded. The browser is muted.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import http from 'http'; import os from 'os'; import { execFileSync } from 'child_process';
import { startServer } from './build/serve.mjs';
const puppeteer = createRequire(new URL('./build/package.json', import.meta.url))('puppeteer-core');
const out = process.argv[2] || '.', dir = process.argv[3] || path.join(os.homedir(), '.cache/palermo-drive/radio/cassette'), wait = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(out, { recursive: true });
const music = http.createServer((q, r) => { const f = path.join(dir, path.basename(decodeURIComponent(q.url.split('?')[0]))); if (!fs.existsSync(f)) { r.writeHead(404, { 'Access-Control-Allow-Origin': '*' }); return r.end(); }
  const st = fs.statSync(f), h = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes' }, m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
  if (m) { const a = +m[1] || 0, b = m[2] ? +m[2] : st.size - 1; r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(r); }
  else { r.writeHead(200, { ...h, 'Content-Length': st.size }); fs.createReadStream(f).pipe(r); } });
await new Promise(r => music.listen(0, '127.0.0.1', r)); const mbase = `http://127.0.0.1:${music.address().port}/`;
const srv = await startServer(new URL('..', import.meta.url).pathname.replace(/\/$/, '')), base = `http://127.0.0.1:${srv.port}/`;
const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'pdtapes-'));
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--user-data-dir=' + udd] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errs = [], seen404 = new Set();
p.on('pageerror', e => { errs.push(e.message); console.log('PAGEERROR', e.message.slice(0, 300)); });
p.on('response', r => { if (r.status() === 404 && /sessanta-/.test(r.url())) { const u = r.url(); if (!seen404.has(u)) { seen404.add(u); console.log('404', u.slice(0, 160)); } } });
p.on('console', m => { if (m.type() === 'error' && !/status of 404/.test(m.text())) { errs.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await p.evaluateOnNewDocument(() => { window.__aud = []; const pl = Audio.prototype.play; Audio.prototype.play = function () { if (!window.__aud.includes(this)) window.__aud.push(this); return pl.apply(this, arguments); }; });   // the radio's <audio> elements are not in the DOM: keep them
const url = (time = 11, extra = '') => base + `?debug&play&p2p=off&help=0&cloud=off&lang=en&time=${time}${extra}&musicbase=` + encodeURIComponent(mbase);
const load = async (time, extra) => { await p.goto(url(time, extra), { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => window.game?.car && window.game.tapes, { timeout: 120000 }); await wait(2500); };
const tele = (x, z) => p.evaluate((x, z) => new Promise(res => { const g = window.game; g.world.teleport(x, z, () => { g.placeAt(x, z); res(); }); setTimeout(res, 20000); }), x, z);
const where = id => p.evaluate(id => window.game.tapes.where(id), id);
const view = () => p.evaluate(() => ({ ...window.__pdRadio.view, enabled: window.__pdRadio.enabled, saved: JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || '{}').radio, found: window.game.tapes.progress().found }));
let fail = 0; const check = (name, ok, extra = '') => { console.log(ok ? 'PASS' : 'FAIL', name, extra); if (!ok) fail++; };
const card = () => p.evaluate(() => { const e = document.getElementById('pd-call'); return e && e.classList.contains('on') ? { tag: e.querySelector('.pc-tag').textContent, who: e.querySelector('.pc-who').textContent, line: e.querySelector('.pc-line').textContent, where: e.querySelector('.pc-where').textContent, pay: e.querySelector('.pc-pay').textContent, lab: e.querySelector('.pc-lab').textContent } : null; });
const audio = id => p.evaluate(id => (window.__aud || []).filter(a => a.src.includes(id)).map(a => ({ t: +a.currentTime.toFixed(2), d: +(a.duration || 0).toFixed(1), paused: a.paused, err: a.error && a.error.code, muted: a.muted })), id);
const advancing = async id => { const a1 = await audio(id); await wait(2000); const a2 = await audio(id); console.log('audio', JSON.stringify(a1), '->', JSON.stringify(a2)); return a2.length > 0 && a2.some((x, i) => !x.paused && !x.err && x.t > (a1[i]?.t ?? 0) + 1); };
const TAPE_KEY = 'palermoDrive.tapes.v1';
// a start about d metres before the tape along the road (walking back along the graph, keeping straight), facing it; the lapa is put there exactly
const startBefore = async (id, d) => {
  const w = await where(id); await tele(w.x + 30, w.z + 30); await wait(1500);   // (not onto it: that would collect it)
  for (let i = 0; i < 20 && (await p.evaluate(({ x, z }) => window.game.traffic.debug.G.nearestNode(x, z, 15, true), w)) < 0; i++) await wait(1000);   // the tile's roads are in the graph a moment after the ground
  const s = await p.evaluate(({ x, z, d }) => {
    const G = window.game.traffic.debug.G; let cur = G.nearestNode(x, z, 15, true), len = 0, dir = null, th = 0;
    while (cur >= 0 && len < d) {
      const ins = G.NIN[cur].filter(e => !e.ped && !e.dead); if (!ins.length) break;
      const e = dir ? ins.reduce((a, c) => (c.dx * dir[0] + c.dz * dir[1] > a.dx * dir[0] + a.dz * dir[1] ? c : a)) : ins[0];
      dir = [e.dx, e.dz]; th = Math.atan2(e.dx, e.dz); len += e.len; cur = e.a;
    }
    return { x: G.NX[cur], z: G.NZ[cur], th, len: Math.round(len) };
  }, { x: w.x, z: w.z, d });
  await tele(s.x, s.z); await p.evaluate(({ x, z, th }) => { const g = window.game; g.placeAt(x, z, th); g.car.vx = g.car.vz = 0; }, s);
  return { ...s, dist: Math.round(Math.hypot(s.x - w.x, s.z - w.z)) };
};

await load();
const ids = await p.evaluate(() => window.game.tapes.list().map(t => t.id));
check('31 tapes in the list', ids.length === 31, ids.length);

// 1. the baked points
const pts = []; for (const id of ids) pts.push({ id, ...(await where(id)) });
check('every tape has its baked road point', pts.every(r => typeof r.x === 'number' && typeof r.z === 'number'));
let near = Infinity; for (const a of pts) for (const c of pts) if (a !== c) near = Math.min(near, Math.hypot(a.x - c.x, a.z - c.z));
check('no two tapes under 40 m', near >= 40, 'closest ' + near.toFixed(1));
try { console.log(execFileSync('node', [new URL('./tapes-bake.mjs', import.meta.url).pathname, '--check']).toString().trim().split('\n').pop()); check('tapes-bake --check', true); } catch (e) { check('tapes-bake --check', false); }

// radio switches, with the tapes put on by teleport
await p.evaluate(() => localStorage.removeItem('palermoDrive.tapes.v1'));
await p.evaluate(() => dispatchEvent(new Event('pd-gesture'))); await p.evaluate(() => window.__pdRadio.setEnabled(true));
const collectAt = async id => { const w = await where(id); await tele(w.x, w.z); await p.evaluate((x, z) => { const c = window.game.car; c.x = x; c.z = z; c.vx = 0; c.vz = 0; }, w.x, w.z); for (let i = 0; i < 20 && !(await p.evaluate(id => window.game.tapes.has(id), id)); i++) await wait(300); };
await p.evaluate(() => { window.__pdRadio.setEnabled(false); }); await wait(800);
await collectAt('sessanta-bandita'); await wait(1500);
await p.evaluate(() => window.__pdRadio.setEnabled(true)); await wait(500);
const pl = await p.evaluate(() => [window.game.tapes.play('sessanta-bandita'), window.game.tapes.play('sessanta-628')]); await wait(1500); const v = await view();
check('play(found) true, play(not found) false', pl[0] === true && pl[1] === false);
check('list play shows the tape', /Bandita/.test(v.title) && /^(Cassetta|Tape)$/.test(v.label), v.title + ' / ' + v.label);
await load();
check('still collected after a reload', await p.evaluate(() => window.game.tapes.has('sessanta-bandita') && window.game.tapes.progress().found === 1));
const st = await p.evaluate(async () => { const { STATIONS } = await import('/src/radio.js'); return STATIONS.map(s => s.id); }); check('three stations', st.length === 3 && !st.includes('sessanta'), st.join(','));
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || '{}'); s.radioStation = 'sessanta'; localStorage.setItem('palermoDrive.settings.v1', JSON.stringify(s)); });
const e0 = errs.length; await load(); await p.evaluate(() => dispatchEvent(new Event('pd-gesture'))); await wait(2500);
check('saved sessanta starts on the first station', (await p.evaluate(() => window.__pdRadio.station)) === 'abbanniata' && errs.length === e0);

// 2. the offer: a pickup plays nothing by itself, the call card asks
const tapeTitle = id => p.evaluate(id => window.game.tapes.list().find(t => t.id === id).title, id);
const fresh = async (extra = '', radio = 'on') => {
  await p.evaluate(radio => { localStorage.removeItem('palermoDrive.tapes.v1'); const s = JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || '{}'); delete s.radioStation; s.radio = radio; localStorage.setItem('palermoDrive.settings.v1', JSON.stringify(s)); }, radio);
  await load(11, extra); await p.evaluate(() => dispatchEvent(new Event('pd-gesture')));
  if (radio === 'on') await p.evaluate(() => window.__pdRadio.setEnabled(true));
  await wait(2500);
};
await fresh(); await wait(1500);
const st0 = await view();
await collectAt('sessanta-bandita'); await wait(1200);
let c = await card(), v1 = await view();
check('radio on: the pickup leaves the station playing', v1.enabled && !/^(Cassetta|Tape)$/.test(v1.label) && v1.title === st0.title, JSON.stringify({ label: v1.label, title: v1.title, was: st0.title }));
check('the card asks: Tape pill, the title, the credit, the count, Play', c && c.tag === 'Tape' && c.who === await tapeTitle('sessanta-bandita') && c.line === 'Dario Cascio - Sicilian Wanderer' && c.pay === '1/31' && /^Play/.test(c.lab) && c.where.length > 0, JSON.stringify(c));
await p.screenshot({ path: path.join(out, 'offer-desktop.png') });
await wait(9500); c = await card(); v1 = await view();
check('ignored for 9 s: the card is gone, the station is still on, nothing played', !c && v1.enabled && !/^(Cassetta|Tape)$/.test(v1.label) && v1.title === st0.title && (await audio('sessanta-bandita')).length === 0, JSON.stringify({ card: c, label: v1.label }));

await p.evaluate(() => window.__pdRadio.setEnabled(false)); await wait(800);
await collectAt('sessanta-1988-borgo-nuovo'); await wait(1200); c = await card(); v1 = await view();
check('radio off: the pickup leaves it off, the card is up', c && c.pay === '2/31' && !v1.enabled && v1.saved === 'off' && v1.mode === 'off', JSON.stringify({ card: c, enabled: v1.enabled, saved: v1.saved, mode: v1.mode }));
await p.click('#pd-call'); await wait(2500); v1 = await view();
check('a click on the card plays the tape; the radio is on for it alone', v1.enabled && /^(Cassetta|Tape)$/.test(v1.label) && v1.title === await tapeTitle('sessanta-1988-borgo-nuovo') && v1.saved === 'off', JSON.stringify({ enabled: v1.enabled, label: v1.label, title: v1.title, saved: v1.saved }));
check('the card is gone after the click', !(await card()));
check('audio advancing (click)', await advancing('sessanta-1988-borgo-nuovo'));
await p.evaluate(() => window.__pdRadio.next()); await wait(2500); v1 = await view();
check('radio off again after skipping that tape', !v1.enabled && v1.saved === 'off' && v1.mode === 'off', JSON.stringify({ enabled: v1.enabled, saved: v1.saved, mode: v1.mode }));

await collectAt('sessanta-1990-san-lorenzo'); await wait(1200); c = await card();
await p.keyboard.press('KeyQ'); await wait(2500); v1 = await view();
check('the Q key plays the tape (radio on for it alone)', c && c.pay === '3/31' && v1.enabled && /^(Cassetta|Tape)$/.test(v1.label) && v1.title === await tapeTitle('sessanta-1990-san-lorenzo') && !(await card()), JSON.stringify({ label: v1.label, title: v1.title }));
check('audio advancing (Q)', await advancing('sessanta-1990-san-lorenzo'));

// a second tape replaces an offer that is still up; the first stays collected
await p.evaluate(() => window.__pdRadio.setEnabled(true)); await wait(800);
await collectAt('sessanta-628'); await wait(800); await collectAt('sessanta-cu-t-addifenni-palermo'); await wait(1200); c = await card();
check('a second tape replaces the offer of the first', c && c.who === await tapeTitle('sessanta-cu-t-addifenni-palermo') && c.pay === '5/31' && await p.evaluate(() => window.game.tapes.has('sessanta-628')), JSON.stringify(c));
await wait(9500);
check('then ignored: gone, nothing played for either', !(await card()) && (await audio('sessanta-628')).length === 0 && (await audio('sessanta-cu-t-addifenni-palermo')).length === 0);

// a mission call ringing at pickup keeps the card; the offer follows it and runs its 9 s; the director does not ring over it
await fresh('&call=wanderer'); let ringing = false;
for (let i = 0; i < 150 && !ringing; i++) { await p.evaluate(() => { window.game.car.vx = 4; }); await wait(400); ringing = await p.evaluate(() => !!document.querySelector('#pd-call.on')); }
const mc = await card(); await collectAt('sessanta-cu-t-addifenni-palermo'); await wait(1000); const c1 = await card();   // (a plaza: on a narrow street the lapa will not keep the speed the director wants)
check('a mission call rings; a tape collected meanwhile does not take the card', ringing && mc && mc.tag !== 'Tape' && c1 && c1.tag === mc.tag && c1.who === mc.who, JSON.stringify({ mc, c1 }));
let c2 = null; for (let i = 0; i < 80 && !(c2 && c2.tag === 'Tape'); i++) { await wait(250); c2 = await card(); }
const shown = Date.now();
check('the offer shows once the call has gone', c2 && c2.tag === 'Tape' && c2.pay === '1/31' && c2.who === await tapeTitle('sessanta-cu-t-addifenni-palermo'), JSON.stringify(c2));
await p.evaluate(() => { window.__missions.director.state.t = 1e6; });   // the director is due to ring again: it must wait for the card
let over = false, fast = 0; for (let i = 0; i < 16; i++) { await p.evaluate(() => { window.game.car.vx = 4; }); await wait(300); const k = await card(); if (k && k.tag !== 'Tape') over = true; fast += await p.evaluate(() => window.__missions.X.speed() > 3 ? 1 : 0); }
check('the director does not ring over a tape offer (due and moving at the time)', !over && fast > 4, fast + ' of 16 samples above 3 m/s');
let gone = false; for (let i = 0; i < 60 && !gone; i++) { await wait(250); const k = await card(); gone = !k || k.tag !== 'Tape'; }
const dt = (Date.now() - shown) / 1000;
check('the offer ran its full 9 s', gone && dt > 8.2 && dt < 10.5, dt.toFixed(1) + ' s');
check('and the call rings again after it', await (async () => { let k = null; for (let i = 0; i < 100 && !(k && k.tag !== 'Tape'); i++) { await p.evaluate(() => { window.game.car.vx = 4; }); await wait(250); k = await card(); } return !!k && k.tag !== 'Tape'; })());

// 3. a real drive through two tapes
await p.evaluate(() => { localStorage.removeItem('palermoDrive.tapes.v1'); const s = JSON.parse(localStorage.getItem('palermoDrive.settings.v1') || '{}'); delete s.radioStation; s.radio = 'on'; localStorage.setItem('palermoDrive.settings.v1', JSON.stringify(s)); });
await load();
await p.evaluate(() => dispatchEvent(new Event('pd-gesture'))); await p.evaluate(() => window.__pdRadio.setEnabled(true));
const driven = [];
for (const id of ['sessanta-cu-t-addifenni-palermo', 'sessanta-mose-a-mondello']) {
  const s = await startBefore(id, 80); console.log('start', id, JSON.stringify(s)); await wait(1500);
  await p.keyboard.down('KeyW'); let got = false, t0 = Date.now(), minD = 1e9;
  while (Date.now() - t0 < 60000 && !got) {
    await wait(250); const r = await p.evaluate(id => ({ has: window.game.tapes.has(id), d: Math.hypot(window.game.car.x - window.game.tapes.where(id).x, window.game.car.z - window.game.tapes.where(id).z) }), id); minD = Math.min(minD, r.d); got = r.has;
    if (got) await p.keyboard.up('KeyW');
  }
  await p.keyboard.up('KeyW');
  check('driven pickup ' + id, got, got ? 'after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s' : 'closest ' + minD.toFixed(1) + ' m');
  if (!got) continue;
  await wait(700);
  let k = null; for (let i = 0; i < 80 && !(k && k.tag === 'Tape'); i++) { await wait(250); k = await card(); }   // (a job's call that is ringing has the card first)
  const tt = await tapeTitle(id); console.log('card', JSON.stringify(k));
  check('card shown ' + id, k && k.tag === 'Tape' && k.who === tt && /\/31/.test(k.pay), JSON.stringify(k));
  await p.click('#pd-call'); await wait(1500); const vw = await view();
  check('bar shows the tape after a click ' + id, vw.title === tt && /^(Cassetta|Tape)$/.test(vw.label), JSON.stringify({ title: vw.title, label: vw.label }));
  check('audio advancing ' + id, await advancing(id));
  driven.push(id);
}
const found2 = await p.evaluate(() => window.game.tapes.list().filter(t => t.found).map(t => t.id)); console.log('found after the drives', found2.join(' '));

// 4. Collezioni without ?fakeprogress
await load(11, '&ui=collections'); await wait(2500);
const col = await p.evaluate(() => { const s = document.querySelector('.pd-s-collections'); return { text: s ? s.textContent.replace(/\s+/g, ' ') : null, found: [...document.querySelectorAll('.pd-tape.on')].map(e => e.textContent.replace(/\s+/g, ' ').trim()), unfound: [...document.querySelectorAll('.pd-tape:not(.on)')].map(e => e.textContent.replace(/\s+/g, ' ').trim()) }; });
console.log('rows found', JSON.stringify(col.found)); console.log('rows unfound (first 5)', JSON.stringify(col.unfound.slice(0, 5)), 'count', col.unfound.length);
check('count reads n / 31', new RegExp(found2.length + ' ?/ ?31').test(col.text || ''), (col.text.match(/\d+ ?\/ ?31/) || [''])[0]);
check('found rows show title and place', col.found.length === found2.length && col.found.some(t => /Teatro Massimo/.test(t)) && col.found.some(t => /Mondello/.test(t)));
check('unfound rows show ??? and the quartiere', col.unfound.length === 31 - found2.length && col.unfound.every(t => /^\?\?\?/.test(t) && t.length > 4));
await p.screenshot({ path: path.join(out, 'collezioni-real.png') });
await p.evaluate(() => dispatchEvent(new Event('pd-gesture'))); await wait(1500);   // (the station that starts with the first gesture has no files here: let it fail through before the tap, or its last failure shows over the tape)
await p.click('.pd-tape.on .pd-tapeb'); await wait(2500);
const run = await p.evaluate(() => ({ marked: [...document.querySelectorAll('.pd-tape.run')].map(e => e.dataset.title), view: { ...window.__pdRadio.view } }));
check('tapping a found row plays it, the row is marked, the radio label is real', run.marked.length === 1 && run.marked[0] === run.view.title && /^(Cassetta|Tape)$/.test(run.view.label), JSON.stringify({ marked: run.marked, title: run.view.title, label: run.view.label }));
await p.screenshot({ path: path.join(out, 'collezioni-playing.png') });

// 5. the longest title (31/31) on the card, on two phone sizes
const longest = 'sessanta-la-minchiata-di-caracciolo';
await p.evaluate(({ ids, longest }) => localStorage.setItem('palermoDrive.tapes.v1', JSON.stringify(ids.filter(i => i !== longest))), { ids, longest });
for (const [w, h] of [[667, 375], [844, 390]]) {
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.evaluate(({ ids, longest }) => localStorage.setItem('palermoDrive.tapes.v1', JSON.stringify(ids.filter(i => i !== longest))), { ids, longest });
  await load(); await p.evaluate(() => dispatchEvent(new Event('pd-gesture')));
  await collectAt(longest); await wait(800);
  const r = await p.evaluate(() => {
    const e = document.getElementById('pd-call'), b = e.getBoundingClientRect(), box = x => { const q = x.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.left < b.right && q.right > b.left && q.top < b.bottom && q.bottom > b.top; };
    const over = [...document.querySelectorAll('.pad, .pd-bar, #mini, .hz-map > *, .hz-social > *:not(#pd-call), .hz-bottom > *')].filter(x => x !== e && !e.contains(x) && x.offsetParent && box(x)).map(x => x.className || x.id);
    return { on: e.classList.contains('on'), tag: e.querySelector('.pc-tag').textContent, pay: e.querySelector('.pc-pay').textContent, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), vw: innerWidth, vh: innerHeight, cut: [...e.querySelectorAll('.pc-who, .pc-line')].some(n => n.scrollHeight > n.clientHeight + 1) || [...e.querySelectorAll('.pc-where, .pc-tag')].some(n => n.scrollWidth > n.clientWidth + 1), over };
  });
  console.log('card', w + 'x' + h, JSON.stringify(r));
  check('card fits ' + w + 'x' + h + ', clear of the pads, the map and the radio bar', r.on && r.pay === '31/31' && r.x >= 0 && r.x + r.w <= r.vw && r.y >= 0 && r.y + r.h <= r.vh && !r.cut && r.over.length === 0, JSON.stringify(r));
  await p.screenshot({ path: path.join(out, `offer-${w}x${h}.png`) });
}

// 6. a 768x1024 window with a mouse (a real tablet is a touch device and gets the turn-sideways gate)
await p.setViewport({ width: 768, height: 1024, deviceScaleFactor: 1 });
await p.evaluate(() => localStorage.setItem('palermoDrive.tapes.v1', JSON.stringify(['sessanta-bandita', 'sessanta-mose-a-mondello'])));
await load(11, '&ui=collections'); await wait(2500);
console.log('gate shown on the plain 768x1024 window:', await p.evaluate(() => !!document.querySelector('.rot') && getComputedStyle(document.querySelector('.rot')).display !== 'none'));
await p.screenshot({ path: path.join(out, 'collezioni-768x1024-top.png') });
console.log('scroll', JSON.stringify(await p.evaluate(() => { const c = document.querySelector('.pd-colrows'), r = c.getBoundingClientRect(), card = document.querySelector('.pd-s-collections .pd-card').getBoundingClientRect(); c.scrollTop = 1e6; return { rowsH: Math.round(r.height), scrollH: c.scrollHeight, cardBottom: Math.round(card.bottom), vh: innerHeight }; }))); await wait(400);
await p.screenshot({ path: path.join(out, 'collezioni-768x1024-bottom.png') });

// 7. the chase camera, 20, 50 and 100 m before a tape, day and night
await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
for (const [time, tag] of [[11, 'day'], [22, 'night']]) {
  await p.evaluate(() => localStorage.removeItem('palermoDrive.tapes.v1')); await load(time);
  for (const [id, nm] of [['sessanta-mose-a-mondello', 'mondello'], ['sessanta-porta-felice', 'portafelice']]) for (const d of [100, 50, 20]) {
    const s = await startBefore(id, d); await wait(3500);
    const f = await p.evaluate(() => window.game.tapes.progress().found);
    await p.screenshot({ path: path.join(out, `${nm}-${tag}-${d}m.png`) }); console.log('shot', `${nm}-${tag}-${d}m`, JSON.stringify({ walked: s.len, straight: s.dist, found: f }));
  }
}
console.log('console errors:', errs.length, errs.slice(0, 5).join(' | '));
check('no console errors', errs.length === 0);
console.log(fail ? 'FAILED ' + fail : 'ALL PASSED');
await b.close(); srv.server.close(); music.close(); fs.rmSync(udd, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
