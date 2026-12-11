// Same picture? The game served from two folders (a checkout and a copy with one file of the old version, see mkcompare below), the same fixed camera and clock-free scene (no people, no traffic), a pixel diff.
//   node tools/bench/lodroots.mjs --a DIR --b DIR --out DIR [--poses name,name] [--phone] [--qa 'x=1'] [--qb ''] [--time 12]
// Poses are cars on named spots with a camera pinned behind them (poses.json of shadowshots.mjs --prep, in --out of that tool: pass --poses-file). Prints per pose the pixels that differ by more than 2 and 8 levels and the largest
// difference, against the same for A drawn twice (what moves on its own: clouds, the sea), and writes <pose>-a.png, -b.png and -diff.png (x 8).
//   mkcompare: tools/bench/lodroots.mjs --mk DIR --from CHECKOUT --file src/buildings/buildings.js --rev HEAD   makes DIR as links to CHECKOUT with that one file at the given revision
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
if (arg('mk', '')) {   // DIR mirrors CHECKOUT with symlinks, but the folders on the way to FILE are real folders, and FILE is the text of REV
  const from = path.resolve(arg('from')), dir = path.resolve(arg('mk')), file = arg('file'), rev = arg('rev', 'HEAD');
  const link = (src, dst, rel) => {
    const parts = rel.split('/'); fs.mkdirSync(dst, { recursive: true });
    for (const n of fs.readdirSync(src)) {
      if (n === '.git' || n === 'node_modules') continue;
      if (n === parts[0]) { if (parts.length > 1) link(path.join(src, n), path.join(dst, n), parts.slice(1).join('/')); else fs.writeFileSync(path.join(dst, n), execFileSync('git', ['-C', from, 'show', `${rev}:${file}`], { maxBuffer: 1 << 28 })); }
      else fs.symlinkSync(path.join(src, n), path.join(dst, n));
    }
  };
  link(from, dir, file); console.log('made', dir); process.exit(0);
}
const A = path.resolve(arg('a')), B = path.resolve(arg('b')), OUT = path.resolve(arg('out', '.')), phone = !!arg('phone', false), time = arg('time', '12'), QA = arg('qa', ''), QB = arg('qb', '');
fs.mkdirSync(OUT, { recursive: true });
const POSES = JSON.parse(fs.readFileSync(path.resolve(arg('poses-file', path.join(OUT, 'poses.json'))), 'utf8')), only = String(arg('poses', '')).split(',').filter(Boolean);
const puppeteer = createRequire(path.join(B, 'tools/build/package.json'))('puppeteer-core');
const { startServer } = await import(path.join(B, 'tools/build/serve.mjs'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const cmp = await b.newPage();
const shot = async (root, q) => {
  const srv = await startServer(root, ''), p = await b.newPage();
  await p.evaluateOnNewDocument(() => { let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; });   // the same random world in both folders
  await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { width: 1280, height: 720 });
  await p.goto(`http://127.0.0.1:${srv.port}/?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.game.world.manifest, { timeout: 300000, polling: 250 }); await wait(3000);
  await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 300000, polling: 500 }).catch(() => {}); await wait(9000);
  const u = await p.evaluate(() => new Promise(res => requestAnimationFrame(() => { const G = window.game; G.renderer.render(G.scene, G.camera); res(G.renderer.domElement.toDataURL('image/png')); })));
  const st = await p.evaluate(() => { const i = window.game.renderer.info; return { calls: i.render.calls, tris: i.render.triangles }; });
  await p.close(); srv.server.close(); return { u, st };
};
// ub against ua, counting only the pixels that did not move between ua and uc (ua drawn again): wind in the trees, people and the clouds are left out
const diff = (ua, ub, uc) => cmp.evaluate(async (ua, ub, uc) => {
  const img = u => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = u; });
  const get = async (g, u, w, h) => { g.drawImage(await img(u), 0, 0); return g.getImageData(0, 0, w, h); };
  const ia = await img(ua), w = ia.width, h = ia.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  const da = await get(g, ua, w, h), db = await get(g, ub, w, h), dc = uc ? await get(g, uc, w, h) : null, o = g.createImageData(w, h);
  let over2 = 0, over8 = 0, max = 0, still = 0;
  for (let i = 0; i < da.data.length; i += 4) {
    const m = dc ? Math.max(Math.abs(da.data[i] - dc.data[i]), Math.abs(da.data[i + 1] - dc.data[i + 1]), Math.abs(da.data[i + 2] - dc.data[i + 2])) : 0;
    const d = Math.max(Math.abs(da.data[i] - db.data[i]), Math.abs(da.data[i + 1] - db.data[i + 1]), Math.abs(da.data[i + 2] - db.data[i + 2]));
    if (m > 2) { o.data[i] = 60; o.data[i + 2] = 60; o.data[i + 3] = 255; continue; }   // moved on its own: dark purple, not counted
    still++; if (d > 2) over2++; if (d > 8) over8++; if (d > max) max = d; o.data[i] = o.data[i + 1] = o.data[i + 2] = Math.min(255, d * 8); o.data[i + 3] = 255;
  }
  g.putImageData(o, 0, 0); return { w, h, over2, over8, max, still, diff: c.toDataURL('image/png') };
}, ua, ub, uc);
for (const [name, c] of Object.entries(POSES)) {
  if (only.length && !only.includes(name)) continue;
  const r1 = v => v.toFixed(2), fx = Math.sin(c.th), fz = Math.cos(c.th), Bk = +arg('back', 14), U = +arg('up', 7);
  const q = `help=0&debug&play&p2p=off&peds=0&traffic=0&clean&weather=clear&time=${time}&at=${r1(c.x)},${r1(c.z)},${c.th.toFixed(4)}&campos=${r1(c.x - fx * Bk)},${r1(c.y + U)},${r1(c.z - fz * Bk)}&look=${r1(c.x + fx * 8)},${r1(c.y + 1)},${r1(c.z + fz * 8)}`;
  const a = await shot(A, q + (QA && '&' + QA)), b2 = await shot(B, q + (QB && '&' + QB)), a2 = arg('noise', true) ? await shot(A, q + (QA && '&' + QA)) : null;
  const d = await diff(a.u, b2.u, a2 && a2.u), n = null;
  fs.writeFileSync(path.join(OUT, name + '-a.png'), Buffer.from(a.u.split(',')[1], 'base64')); fs.writeFileSync(path.join(OUT, name + '-b.png'), Buffer.from(b2.u.split(',')[1], 'base64')); fs.writeFileSync(path.join(OUT, name + '-diff.png'), Buffer.from(d.diff.split(',')[1], 'base64'));
  console.log(name.padEnd(14), `${d.w}x${d.h}`, 'A', JSON.stringify(a.st), 'B', JSON.stringify(b2.st), 'still pixels', d.still, 'of', d.w * d.h, 'over 2:', d.over2, 'over 8:', d.over8, 'max', d.max);
}
await b.close(); process.exit(0);
