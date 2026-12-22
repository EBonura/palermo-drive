// How loud each sound of the game is next to the radio, without playing anything: the real modules are rendered with an OfflineAudioContext in a muted headless Chrome.
//   PD_CHROME=<chrome> node tools/audio/levels.mjs [--json=<file>] [--only=<text>]
// Every row: loudness in LUFS (the loudest 400 ms, K-weighted as in BS.1770), the same against a radio song, and the peak in dBFS, all at the volumes a new player starts with.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../build/serve.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const pp = createRequire(root + 'tools/build/package.json')('puppeteer-core');
const srv = await startServer(root, '');
const browser = await pp.launch({ executablePath: process.env.PD_CHROME, args: ['--mute-audio'] });
const RADIO = -17.2 + 20 * Math.log10(0.5 * 0.9);   // a song (tools/audio/loudness.mjs) at the music volume a new player has
let rows;
try {
  const page = await browser.newPage(); page.on('pageerror', e => console.error('page:', e.message)); page.on('console', m => { if (/error|warn/.test(m.type())) console.error('page:', m.text()); });
  await page.goto(`http://127.0.0.1:${srv.port}/radio/index.html`);
  rows = await page.evaluate(async only => {
    const SR = 48000, out = [], VOL = 0.8, sleep = ms => new Promise(r => setTimeout(r, ms));
    const real = window.AudioContext;
    // an offline context that says it is running, so the modules play into it as they would in the game
    const offline = sec => { const c = new OfflineAudioContext(2, SR * sec, SR); Object.defineProperty(c, 'state', { value: 'running', configurable: true }); c.resume = c.suspend = () => Promise.resolve(); return c; };
    function kw(x) {   // the K weighting's two filters at 48 kHz
      const bq = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
      return bq(bq(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), 1, -2, 1, -1.99004745483398, 0.99007225036621);
    }
    function measure(buf, from = 0) {
      const ch = [0, 1].map(i => buf.getChannelData(i)), k = ch.map(kw), W = SR * 0.4, H = SR * 0.1; let best = 0, peak = 0;
      for (const c of ch) for (let i = from * SR | 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
      for (let s = from * SR | 0; s + W <= buf.length; s += H) { let e = 0; for (const c of k) for (let i = s; i < s + W; i++) e += c[i] * c[i]; best = Math.max(best, e / W); }
      return { lufs: -0.691 + 10 * Math.log10(best + 1e-12), peak: 20 * Math.log10(peak + 1e-9) };
    }
    const row = async (group, name, c, from) => { delete c.state; out.push({ group, name, ...measure(await c.startRendering(), from) }); };
    const want = n => !only || n.includes(only);

    // ---- the cues and the beds (src/audio/sfx.js)
    let cur = null, S, made = 0;   // a fresh copy of the module for every sound: a cue has a minimum gap, and an offline clock stands at 0
    const fresh = async () => { S = await import('/src/audio/sfx.js?n=' + made++); S.setSfxSource(() => cur && { context: cur, sfxVolume: VOL, duck: 1 }); };
    const src = await (await fetch('/src/audio/sfx.js')).text();
    const cues = [...src.slice(src.indexOf('const CUES'), src.indexOf('const FILES')).matchAll(/^ {2}'?([\w-]+)'?:\s*\['(ui|world)'/gm)].map(m => [m[1], m[2]]);
    for (const [n, bus] of cues) for (const k of bus === 'world' && /^(crunch|bell|gull|step|step-wet|thunder)$/.test(n) ? [0.5, 1] : [1]) {
      if (!want(n)) continue;
      await fresh(); cur = offline(/bell|thunder/.test(n) ? 6 : 2.5); S.bed('none', 1);   // opens the buses and asks for the recordings
      for (let i = 0; i < 60; i++) { await sleep(25); if (S.sfxDebug().files.length >= 18) break; }
      const c = cur; S.sfx(n, k); await sleep(/tram|bell/.test(n) ? 700 : 5); await row('cue', k === 1 ? n : `${n} (${k})`, c);
    }
    if (want('pile-up')) { await fresh(); cur = offline(2.5); S.bed('none', 1); for (let i = 0; i < 60 && S.sfxDebug().files.length < 18; i++) await sleep(25); const c = cur; for (const n of ['crunch', 'metal-bin', 'tock', 'rustle', 'bonk']) S.sfx(n, 1); await row('cue', 'pile-up of five hits', c); }
    for (const n of ['rain', 'sea', 'cicada', 'wind', 'cricket', 'air', 'rails']) {
      if (!want(n)) continue;
      await fresh(); cur = offline(5); S.bed(n, 1, 0, 0.6); await sleep(400); S.bed(n, 1, 0, 0.6); await row('bed at 1.0', n, cur, 2);
    }

    // ---- the vehicles (src/player/vehicle-audio.js): engines, tyres, nitro, impacts, horns
    const V = await import('/src/player/vehicle-audio.js');
    const still = { vf: 0, rpm: 0, thr: 0, active: true, nosAmt: 0, slip: 0, drift: 0, grounded: true, hb: false, scrape: 0, air: false };
    const vehicle = async (name, sec, type, exh, st, fn, from = 1) => {
      if (!want(name)) return;
      const c = offline(sec); window.AudioContext = function () { return c; };
      const a = V.createVehicleAudio({}); a.setVolume(VOL); a.start(); for (let i = 0; i < 80 && !a.ready; i++) await sleep(25);
      a.setVoice(type, exh); if (/no music/.test(name)) a.setRoom(1); if (st) a.update({ ...still, ...st }); fn && fn(a, c); window.AudioContext = real; await row('vehicle', name, c, from);
    };
    const E = ['calessino', 'cassone', 'lapa50', 'vespa', 'scooterone', 'motorino', 'camion', 'autobus', 'tascia'];
    for (const t of E) { await vehicle(`engine ${t} idle`, 3, t, '', {}); await vehicle(`engine ${t} full`, 3, t, '', { vf: 20, rpm: 0.85, thr: 1 }); }
    await vehicle('engine calessino full, no music', 3, 'calessino', '', { vf: 20, rpm: 0.85, thr: 1 });
    for (const x of ['marmitta', 'doppio', 'tromba', 'oro']) await vehicle(`engine calessino full, ${x}`, 3, 'calessino', x, { vf: 20, rpm: 0.85, thr: 1 });
    await vehicle('skid', 3, 'sulky', '', { vf: 16, slip: 0.6, drift: 1 }); await vehicle('scrape', 3, 'sulky', '', { vf: 16, scrape: 20 }); await vehicle('nitro', 3, 'sulky', '', { vf: 25, nosAmt: 1 });
    for (const m of [3, 10, 30]) await vehicle(`impact ${m}`, 2, 'sulky', '', null, a => a.impact(m), 0);
    for (const h of ['camion']) await vehicle(`horn ${h}`, 2, 'sulky', '', null, a => a.hornUpdate(h, true, 0.016, 0, 0), 0);
    for (const h of ['tarantella', 'fanfara', 'mandolino', 'bip']) await vehicle(`horn ${h} (one note)`, 2, 'sulky', '', null, a => a.hornUpdate(h, true, 0.016, 0, 0), 0);
    { const H = await import('/src/player/horn.js'), c = offline(2); window.AudioContext = function () { return c; }; const h = H.createHorn({ keys: { KeyH: 1 }, car: { x: 0, z: 0 }, getVolume: () => VOL }); h.update(0.016, true); window.AudioContext = real; if (want('horn')) await row('vehicle', 'horn (standard)', c, 0); }
    return out;
  }, arg('only'));
} finally { await browser.close(); srv.close?.(); srv.server?.close?.(); }
for (const r of rows) { r.vsRadio = r.lufs - RADIO; console.log(r.group.padEnd(11), r.name.padEnd(34), r.lufs.toFixed(1).padStart(6), (r.vsRadio > 0 ? '+' : '') + r.vsRadio.toFixed(1).padStart(5), r.peak.toFixed(1).padStart(6)); }
console.log('radio song', RADIO.toFixed(1), 'LUFS');
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(rows, null, 1));
process.exit(0);
