// The graphics chip's own time for a frame and what each part of the scene adds to it, from the chip's clock (EXT_disjoint_timer_query_webgl2, which Chrome has on Metal behind its draft-extensions flag).
//   cd tools/build && node build.mjs --out=/some/dir
//   tools/release/withbrowser.sh node tools/perf/gputime.mjs --root <dist> [--spots qc,foro] [--time 13] [--pr 2] [--rounds 12] [--k 1]
//   ... --root <dist> --rootb <dist>     # two builds, a page each, taking turns: the ratio of their frames
// A frame is held still and drawn again and again, whole and with one part hidden, in turns; a part's cost is the difference of the medians, so parts that hide each other do not add up. The processor's
// work is not in these numbers (tools/perf/drawpair.mjs has that). This Mac's chip is far bigger than a phone's: read shares. An Apple chip, like an iPhone's; not a Mali or an Adreno.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from '../build/serve.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const puppeteer = createRequire(path.join(REPO, 'tools/build/package.json'))('puppeteer-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SPOTS = { qc: '17.5,0,0', politeama: '-430,-1010,0', ballaro: '25,489,0', foro: '1434,243.9,-2.61', cala: '932,-344,-2.61', mondello: '-3033,-10177,-1.07', regione: '-1560,2790,0.6' };
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl-draft-extensions'] });

function setup(pr) {
  const G = window.game, R = G.renderer, S = G.scene, gl = R.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!X) return false;
  R.setAnimationLoop(null); const T = performance.now(); performance.now = () => T; R.setPixelRatio(pr);
  const player = new Set(); G.vehicle.rig.root.traverse(o => player.add(o));
  const part = new Map(); for (const t of G.world.tiles.values()) for (const [n, p] of Object.entries(t.parts)) p?.traverse?.(o => part.set(o, n));
  const rules = [['people', /crowd|pedestrian|player-on-foot|Palermitano|walker|dancer|guest|driver|person|people/i], ['traffic', /^traffic_|carrozza|^trams?$|^bus/i], ['parked', /^prop_(panda|punto|smart|van|ape|apetaxi|scooter)($|_)/],
    ['trees', /tree|palm|holm|canopy|prop_(spr|bush|oleander|pine|jaca|ficus|plane|agave|prickly)/i], ['coast', /quay|\bsea\b|beach|boat|ship|dock|port-yard|pedalo|surf|shore|marina|lido/i], ['streets', /^street|paint|median|kerb|curb|^tracks?$|road|groundGuide|bridge|struct|tunnel|signage/i],
    ['ground', /^terrain|^far_|pellegrino|hill/i], ['far city', /^farcity_|pylon|skyline/], ['fences', /fence|wall-|rail/i], ['props', /^prop/], ['sky', /cloud|sky|rain|star|moon/i]];
  const byPart = n => /^bld/.test(n) ? 'buildings' : /^lm:/.test(n) ? 'landmarks' : /^streets|^paint|^tracks|^tram/.test(n) ? 'streets' : /^quays/.test(n) ? 'coast' : /^terrain/.test(n) ? 'ground' : /^tree/.test(n) ? 'trees' : /^fence/.test(n) ? 'fences' : null;
  const areaOf = o => { let a = player.has(o) ? 'player' : part.has(o) ? byPart(part.get(o)) : null; if (!a && o.userData.viewTree) a = 'trees'; for (let c = o; c && !a; c = c.parent) for (const [k, re] of rules) if (c.name && re.test(c.name)) { a = k; break; } return a || 'other'; };
  const area = new WeakMap(), own = R.renderBufferDirect; let off = null;
  R.renderBufferDirect = function (cam, sc, g, m, o) {   // a hidden part's draws are not issued; the shadow pass is a part of its own
    if (off) { const main = cam === G.camera; let a = main ? area.get(o) : 'shadow pass'; if (!a) area.set(o, a = areaOf(o)); if (off === 'everything' || off === a) return; }
    return own.apply(this, arguments);
  };
  const time = async () => {
    const q = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, q); R.render(S, G.camera); gl.endQuery(X.TIME_ELAPSED_EXT); gl.flush();
    while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await new Promise(r => setTimeout(r, 1));
    const ns = gl.getQueryParameter(q, gl.QUERY_RESULT), bad = gl.getParameter(X.GPU_DISJOINT_EXT); gl.deleteQuery(q); return bad ? NaN : ns / 1e6;
  };
  window.__gt = { parts: ['everything', 'shadow pass', 'player', 'other', 'buildings', 'landmarks', ...rules.map(r => r[0])], async take(hide, n) { off = hide; await time(); const v = []; for (let i = 0; i < n; i++) v.push(await time()); off = null; return v; } };
  return true;
}
const med = a => { const s = a.filter(x => x === x).sort((x, y) => x - y); return s[s.length >> 1]; };
async function open(root, spot) {
  const { port } = await startServer(path.resolve(root), ''), p = await browser.newPage(); p.on('pageerror', e => console.error(e.message));
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(() => { let s = 42; Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); });
  await p.goto(`http://127.0.0.1:${port}/?time=${arg('time', '13')}&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=${SPOTS[spot]}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.game && !document.querySelector('#loading:not(.gone)'), { timeout: 240000, polling: 250 }); await new Promise(r => setTimeout(r, 12000));
  if (!await p.evaluate(setup, +arg('pr', '2'))) throw Error('no graphics timer in this browser');
  return p;
}
const take = (p, hide, n) => p.evaluate((h, n) => window.__gt.take(h, n), hide, n), rounds = +arg('rounds', '12');
for (const spot of arg('spots', 'qc,foro').split(',')) {
  const a = await open(arg('root'), spot);
  if (arg('rootb')) {
    const b = await open(arg('rootb'), spot), A = [], B = [], ratio = [];
    for (let i = 0; i < rounds; i++) { const x = med(await take(a, null, 6)), y = med(await take(b, null, 6)); A.push(x); B.push(y); ratio.push(y / x); }
    console.log(`${spot}: ${med(A).toFixed(2)} -> ${med(B).toFixed(2)} ms, ratio ${med(ratio).toFixed(3)}, second one faster in ${ratio.filter(r => r < 1).length} of ${rounds} rounds`); await b.close();
  } else {
    const parts = await a.evaluate(() => window.__gt.parts), whole = [], cost = Object.fromEntries(parts.map(k => [k, []]));
    for (let i = 0; i < rounds; i++) for (const k of parts) { const w = med(await take(a, null, 3)); whole.push(w); cost[k].push(w - med(await take(a, k, 3))); }
    const W = med(whole); console.log(`${spot}: whole frame ${W.toFixed(2)} ms of the graphics chip`);
    for (const [k, v] of Object.entries(cost).sort((x, y) => med(y[1]) - med(x[1]))) console.log(`  ${k.padEnd(12)} ${med(v).toFixed(2)} ms  ${(100 * med(v) / W).toFixed(0)} %`);
  }
  await a.close();
}
process.exit(0);
