// Long-frame attribution: drives a route (or sits parked) with a Chrome trace + V8 CPU profile running, then matches every long frame to what the main thread was doing in it.
//   withbrowser.sh node hitch.mjs --route liberta --phone --cpu 4 --net 4g --speed 1.75 --nitro --out DIR     (--parked 30 instead of --route: sit at the start for 30 s)
//   --root DIR  the checkout to serve   --tag NAME   --noprof  skip the CPU profile (only the task/GC split, cheaper)
// Writes DIR/hitch.json (frame intervals, per long frame the cause split) and prints the table. A frame is the gap between two rAF callbacks of the page.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', process.env.PD_ROOT || path.resolve(HERE, '../..')));
const OUT = path.resolve(arg('out', path.join(HERE, 'runs', 'hitch-' + Date.now())));
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));

const routes = JSON.parse(fs.readFileSync(path.join(HERE, 'routes.json'), 'utf8'));
const parked = +arg('parked', 0), routeName = arg('route', 'liberta');
const R = routes[routeName]; if (!R) throw new Error('no such route');
const pts = R.pts, th0 = Math.atan2(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
const phone = !!arg('phone', false), cpu = +arg('cpu', 1), net = arg('net', 'none'), speed = arg('speed', ''), nitro = !!arg('nitro', false), prof = !arg('noprof', false);
const NETS = { '4g': { latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 }, 'slow4g': { latency: 400, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 } };

const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(), errs = []; await p.setBypassCSP(true);
await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { width: 1280, height: 720 });
p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
await p.evaluateOnNewDocument(() => { window.__RN = performance.now.bind(performance); });
const url = base + `?help=0&debug&play&p2p=off&rec${speed ? '&speed=' + speed : ''}${arg('q', '') ? '&' + arg('q', '') : ''}&at=${Math.round(pts[0][0])},${Math.round(pts[0][1])},${th0.toFixed(4)}`;
console.log('goto', url);
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.__missions && window.game.world.manifest, { timeout: 240000, polling: 250 });
await p.waitForFunction(() => { const G = window.game, W = G.world, t = W.tiles.get((Math.floor(G.car.x / 500) + 200) * 1000 + Math.floor(G.car.z / 500) + 200); return t && t.lod === 2 && t.parts.bldFull && W.visiblePending() === 0; }, { timeout: 120000, polling: 300 }).catch(() => console.log('start not settled, going anyway'));
await wait(4000);
await p.addScriptTag({ content: fs.readFileSync(path.join(HERE, 'page.js'), 'utf8') });
// the frame clock of the page: one mark per rAF, so the trace and the page agree on which frame is which
await p.evaluate(() => { window.__hf = []; const f = ts => { performance.mark('hf'); window.__hf.push(ts); requestAnimationFrame(f); }; requestAnimationFrame(f); });
const cdp = await p.createCDPSession();
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
if (net !== 'none' && NETS[net]) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...NETS[net] }); }

const cats = ['-*', 'devtools.timeline', 'v8', 'v8.execute', 'blink.user_timing', 'disabled-by-default-v8.gc', 'disabled-by-default-devtools.timeline', 'gpu', 'viz', 'cc'];
if (prof) cats.push('disabled-by-default-v8.cpu_profiler');
const chunks = [];
await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { includedCategories: cats, recordMode: 'recordAsMuchAsPossible', ...(prof ? { enableSampling: false } : {}) } });
const t0 = Date.now();
if (!parked) {
  await p.evaluate((route, nitro) => { window.__sb.start({ route, vmax: 99, nitro, overlay: false, maxMs: 300000 }); }, pts, nitro);
  for (;;) { if (await p.evaluate(() => window.__sb.done) || Date.now() - t0 > 330000) break; await wait(1000); }
  await p.evaluate(() => window.__sb.stop());
} else await wait(parked * 1000);
const frames = await p.evaluate(() => window.__hf.slice());
const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.end');
const { stream } = await done;
let txt = '';
for (;;) { const r = await cdp.send('IO.read', { handle: stream, size: 4 << 20 }); txt += r.data; if (r.eof) break; }
await cdp.send('IO.close', { handle: stream });
const trace = JSON.parse(txt), events = trace.traceEvents || trace;
console.log('trace events', events.length, 'frames', frames.length, 'errors', errs.length, 'wall', ((Date.now() - t0) / 1000).toFixed(0), 's');
const info = await p.evaluate(() => ({ lvl: window.game.world.stats() })).catch(() => ({}));
await b.close(); srv.server.close();
fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ frames, meta: { routeName, parked, phone, cpu, net, speed, nitro, errs } }));
fs.writeFileSync(path.join(OUT, 'trace.json'), JSON.stringify(events));
const { attribute } = await import(path.join(HERE, 'hitch-analyse.mjs'));
attribute(OUT, { frames, events, label: `${parked ? 'parked' + parked : routeName} ${phone ? 'phone' : 'desktop'} cpu${cpu}` });
process.exit(0);
