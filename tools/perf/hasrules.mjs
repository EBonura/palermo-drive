// Which :has() rules make the browser restyle the page when something is added to it or taken away (a speech balloon, a toast).
//   tools/release/withbrowser.sh node tools/perf/hasrules.mjs <dist>
// Chrome keeps one list of what all the :has() rules together can reach. A rule whose :has() holds a :not() or an attribute is asked about every element that comes or goes, and then everything on that
// list under its subject is restyled. So one rule ending in "any element" (> *, > :not(.a), a bare button or span) is paid for by every balloon. Each rule is tried here with a partner that shows its half:
//   CAUSE  it's asked about any element (cheap by itself)      REACH  it puts much of the page on the list: end it in a class, or have the script set a class in place of the :has()
// The first line is what a balloon costs now; the exit code is 1 when some rule has reach.
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const { port } = await startServer(path.resolve(process.argv[2]), '');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 300000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await page.goto(`http://127.0.0.1:${port}/?help=0&debug&p2p=off&cloud=off&play&at=17.5,0,0&time=13`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.game && !document.querySelector('#loading:not(.gone)'), { timeout: 250000, polling: 200 }); await new Promise(r => setTimeout(r, 9000));
const out = await page.evaluate(() => {
  const root = document.querySelector('.shouts'), med = a => a.sort((x, y) => x - y)[a.length >> 1], flush = () => { const t = performance.now(); getComputedStyle(root).opacity; document.body.offsetWidth; return performance.now() - t; };
  const cost = () => { const A = [], D = []; for (let i = 0; i < 25; i++) { flush(); const e = document.createElement('div'); e.className = 'shout'; e.textContent = 'x'; root.append(e); A.push(flush()); e.remove(); D.push(flush()); } return Math.max(med(A), med(D)); };
  const rules = new Set(), take = (L, cut) => { for (let i = L.cssRules.length - 1; i >= 0; i--) { const r = L.cssRules[i]; if (r.selectorText) { if (r.selectorText.includes(':has(')) { rules.add(r.selectorText); if (cut) L.deleteRule(i); } } else if (r.cssRules) take(r, cut); } };
  const now = cost(); for (const s of document.styleSheets) take(s, true);
  const none = cost(), st = document.head.appendChild(document.createElement('style')), set = (...l) => { st.textContent = l.map(t => t + ' { outline-offset: 0px }').join('\n'); return cost(); };
  const ALL = '.zz1:has(.zz2) > *', ASK = 'html:has(.zz3:not([hidden])) .zz4', both = set(ALL, ASK), lim = none + (both - none) * .12, cause = [], reach = [];
  for (const t of rules) { const a = set(ALL, t), b = set(ASK, t); if (a > lim) cause.push([a, t]); if (b > lim) reach.push([b, t]); }
  return { now, none, both, cause, reach, n: rules.size, els: document.querySelectorAll('*').length };
});
console.log(`one balloon: ${out.now.toFixed(2)} ms of style work with the ${out.n} :has() rules, ${out.none.toFixed(2)} without them, ${out.both.toFixed(2)} if all ${out.els} elements are restyled`);
for (const [k, l] of [['CAUSE', out.cause], ['REACH', out.reach]]) for (const [ms, t] of l) console.log(k, ms.toFixed(2), 'ms ', t.slice(0, 240));
await browser.close(); process.exit(out.reach.length ? 1 : 0);
