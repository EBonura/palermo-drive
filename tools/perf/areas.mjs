// What each area of the game costs in a frame: draws, triangles, objects and programs by area (buildings, streets, coast, trees, props, vehicles, people ...), at the same places every time. Counts, not times, so a busy machine does not change them.
//   cd tools/build && node build.mjs --out=/some/dir
//   tools/release/withbrowser.sh node tools/perf/areas.mjs --a <dist before> --b <dist after>      # what a change adds: both builds, and the difference by area
//   tools/release/withbrowser.sh node tools/perf/areas.mjs --a <dist> [--spots qc,regione] [--time 13] [--names 1]
// --names lists the biggest names of each area, to find what a number is made of. The view is a phone's (844 x 390), the randomness seeded, the clock and the weather held. Traffic and people still move: look at the
// same build twice (--a and --b the same) before believing a small difference in those two. Every draw of the frame counts, the shadow pass in an area of its own.
// Exit code 1 when --b adds more than 10% to the draws or the triangles of a whole view.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from '../build/serve.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const puppeteer = createRequire(path.join(REPO, 'tools/build/package.json'))('puppeteer-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SPOTS = { qc: '17.5,0,0', politeama: '-430,-1010,0', ballaro: '25,489,0', foro: '1434,243.9,-2.61', cala: '932,-344,-2.61', mondello: '-3033,-10177,-1.07', regione: '-1560,2790,0.6',
  // the coast (22 Dec 2026)
  shelf: '-240,-8300,-2.62', barcarello: '-7118,-9797,2.09', isola: '-10294,-8900,-0.17', erasmo: '1581,352,-2.06', addaura: '-1937,-8430,-0.03', romagnolo: '2760,1348,1.47' };
const only = arg('spots') ? arg('spots').split(',') : Object.keys(SPOTS);

async function count(names) {
  const G = window.game, R = G.renderer, area = new WeakMap();
  const rules = [
    ['people', /crowd|pedestrian|player-on-foot|Palermitano|walker|dancer|guest|driver|person|people/i],
    ['traffic', /^traffic_|carrozza|^trams?$|^bus/i],
    ['parked', /^prop_(panda|punto|smart|van|ape|apetaxi|scooter)($|_)/],
    ['trees', /tree|palm|holm|canopy|prop_(spr|bush|oleander|pine|jaca|ficus|plane|agave|prickly)/i],
    ['coast', /quay|\bsea\b|beach|boat|ship|dock|port-yard|pedalo|surf|shore|marina|lido/i],
    ['streets', /^street|paint|median|kerb|curb|^tracks?$|road|groundGuide|bridge|struct|tunnel|sign-batch|signage/i],
    ['ground', /^terrain|^far_|pellegrino|hill/i],
    ['far city', /^farcity_|pylon|skyline/],
    ['fences', /fence|wall-|rail/i],
    ['props', /^prop/],
    ['sky', /cloud|sky|rain|star|moon/i],
  ];
  const tileParts = new Map();
  for (const t of G.world.tiles.values()) for (const [name, part] of Object.entries(t.parts)) part?.traverse?.(o => tileParts.set(o, name));
  const player = new Set(); G.vehicle.rig.root.traverse(o => player.add(o));
  const byPart = n => /^(bldFull|bldLow|bldDet)/.test(n) ? 'buildings' : /^lm:/.test(n) ? 'landmarks' : /^streets|^paint|^tracks|^tram/.test(n) ? 'streets' : /^quays/.test(n) ? 'coast' : /^terrain/.test(n) ? 'ground' : /^tree/.test(n) ? 'trees' : /^fence/.test(n) ? 'fences' : null;
  const areaOf = (o, geometry) => {
    let a = area.get(o); if (a) return a;
    a = player.has(o) ? 'player' : tileParts.has(o) ? byPart(tileParts.get(o)) : null;
    if (!a && (o.userData.viewTree || typeof geometry.userData.solidTree === 'boolean')) a = 'trees';
    for (let c = o; c && !a; c = c.parent) for (const [k, re] of rules) if (c.name && re.test(c.name)) { a = k; break; }
    area.set(o, a ||= 'other'); return a;
  };
  const label = o => { let s = o.name, c = o; while (!s && c.parent) { c = c.parent; if (c.name) s = '< ' + c.name; } return s || (o.material?.type || o.type) + ' ' + (o.geometry?.attributes.position?.count || 0) + 'v'; };
  const own = R.renderBufferDirect, sum = {}, big = {}; let frames = 0;
  try {
    R.renderBufferDirect = function (camera, scene, geometry, material, obj) {
      const info = R.info.render, t = info.triangles, c = info.calls, r = own.apply(this, arguments), draws = info.calls - c;
      if (!draws) return r;
      const a = camera !== G.camera ? 'shadows and mirrors' : areaOf(obj, geometry), row = sum[a] ||= { draws: 0, tris: 0, objects: 0, programs: new Set() };
      row.draws += draws; row.tris += info.triangles - t; row.objects += obj.isInstancedMesh ? obj.count : 1;
      const p = R.properties.get(material).currentProgram; if (p) row.programs.add(p.id);
      if (names) { const b = (big[a] ||= {})[label(obj)] ||= [0, 0]; b[0] += draws; b[1] += info.triangles - t; }
      return r;
    };
    const end = performance.now() + 20000;
    for (let last = R.info.render.frame; frames < 30 && performance.now() < end;) { await new Promise(requestAnimationFrame); if (R.info.render.frame !== last) { last = R.info.render.frame; frames++; } }
  } finally { R.renderBufferDirect = own; }
  for (const r of Object.values(sum)) { r.draws = Math.round(r.draws / frames); r.tris = Math.round(r.tris / frames); r.objects = Math.round(r.objects / frames); r.programs = r.programs.size; }
  const top = {}; for (const a in big) top[a] = Object.entries(big[a]).map(([n, [d, t]]) => [n, Math.round(d / frames), Math.round(t / frames)]).sort((x, y) => y[2] - x[2]).slice(0, 8);
  return { sum, top, memory: { geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs.length } };
}

const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 300000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const k = n => n >= 1000 ? (n / 1000).toFixed(n < 10000 ? 1 : 0) + 'k' : String(n), diff = n => (n > 0 ? '+' : '') + (Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'k' : n);
async function measure(dir) {
  const { server, port } = await startServer(path.resolve(dir), ''), out = {};
  try {
    for (const id of only) {
      const page = await browser.newPage();
      page.on('pageerror', e => console.error(id, e.message));
      await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await page.evaluateOnNewDocument(() => { let s = 42; Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); });
      await page.goto(`http://127.0.0.1:${port}/?time=${arg('time', '13')}&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&cam=0&at=${SPOTS[id]}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction(() => window.game?.world && !document.querySelector('#loading:not(.gone)'), { timeout: 200000, polling: 200 });
      await page.waitForFunction(() => game.world.visiblePending() === 0 && !game.world.propsPending?.(game.car.x, game.car.z), { timeout: 60000, polling: 250 }).catch(() => console.error(id, 'still building'));
      await new Promise(r => setTimeout(r, 3000));
      out[id] = await page.evaluate(count, !!arg('names'));
      await page.close();
    }
  } finally { server.close(); }
  return out;
}
let bad = 0;
try {
  const A = await measure(arg('a', path.join(REPO, 'dist'))), B = arg('b') ? await measure(arg('b')) : null;
  for (const id of only) {
    const a = A[id].sum, b = B?.[id].sum, rows = [...new Set([...Object.keys(a), ...Object.keys(b || {})])], zero = { draws: 0, tris: 0, objects: 0, programs: 0 };
    const total = s => Object.values(s).reduce((t, r) => ({ draws: t.draws + r.draws, tris: t.tris + r.tris, objects: t.objects + r.objects, programs: 0 }), zero);
    rows.sort((x, y) => ((b || a)[y]?.tris || 0) - ((b || a)[x]?.tris || 0));
    console.log(`\n${id}   ${JSON.stringify((B || A)[id].memory)}`);
    const line = (n, x, y) => console.log('  ' + n.padEnd(20) + ['draws', 'tris', 'objects', 'programs'].map(f => (k((y || x)[f]) + ' ' + f + (y && y[f] !== x[f] ? ` (${diff(y[f] - x[f])})` : '')).padEnd(26)).join(''));
    for (const r of rows) {
      line(r, a[r] || zero, b && (b[r] || zero));
      for (const [n, d, t] of (B || A)[id].top[r] || []) console.log(`      ${String(d).padStart(4)} draws ${k(t).padStart(6)} tris  ${n}`);
    }
    const ta = total(a), tb = b && total(b); line('all', ta, tb);
    if (tb && (tb.draws > ta.draws * 1.1 || tb.tris > ta.tris * 1.1)) { bad = 1; console.log('  OVER: more than 10% added to this view'); }
  }
} finally { await browser.close(); }
process.exit(bad);
