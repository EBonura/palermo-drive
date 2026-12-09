// The talk wheel: a round menu over the middle of the screen, in the look of the round buttons top left (the owner, 7 Dec 2026: "ruota nuova"). Two rings at once: the inner one is the
// categories, the outer one the phrases of the category that is lit, so a phrase is one tap away and there is no step back. It opens on the category used last. It comes in with a spring from
// small and turned, the phrases one after the other; the middle closes it. Plain SVG with no pointer-capturing backdrop, so the driving controls stay usable while it is open.
// Everything shown is text set with textContent; nothing here is built from received data.
//   const wheel = createWheel({ categories: [{ id, label, icon, items: [{ label, onPick: () => bool, tag? }] }], onClose });
//   wheel.open() / close() / toggle() / isOpen; pick(i) says phrase i of the lit category (digits 1-8, wired by the owner of the page), step(±1) turns the categories, back() closes.
//   The pad (src/ui/gamepad.js) finds the phrases as g[role=menuitem], in order clockwise from 12 o'clock, and looks for the root shown with display: block.
const NS = 'http://www.w3.org/2000/svg', VB = 520, C = VB / 2;
const R_X = 36, R_C0 = 44, R_C1 = 112, R_CI = 78, R_P0 = 120, R_P1 = 256, R_PT = 188, R_PN = 242;   // the middle, the categories' ring (and where an icon sits), the phrases' ring (its text, its digit)
const el = (name, attrs, text) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
// the categories' signs, drawn like the rest of the HUD's (24 x 24, stroked); a category without one shows its own icon as text
const ICONS = {
  saluti: 'M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 10.5v-6a1.5 1.5 0 0 1 3 0v6M13 10.5V6a1.5 1.5 0 0 1 3 0v6.5M16 10a1.5 1.5 0 0 1 3 0v4.5c0 3.5-2.5 6-6 6-2.5 0-4-1-5.5-3L4.3 13.3a1.5 1.5 0 0 1 2.4-1.7L8 13',
  complimenti: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  brindisi: 'M6 4h12l-1 7a5 5 0 0 1-10 0zM12 16v4M8.5 20h7M6.6 8h10.8',
  strada: 'M4 16v-3l2-5.5h12l2 5.5v3zM4 16v2.5M20 16v2.5M6.5 12.5h11',
  sfotto: 'M5.5 13.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M6.5 9.5C5 8 4.5 6 5 4c1.5.5 3 1.5 3.8 3M17.5 9.5C19 8 19.5 6 19 4c-1.5.5-3 1.5-3.8 3M9 15.5c1 1.2 5 1.2 6 0M9 11.5l2 1M15 11.5l-2 1',
};
const CSS = `
.pw { position: fixed; z-index: 35; left: 50%; top: 50%; width: min(86vh, 62vw, 460px); aspect-ratio: 1; display: none; pointer-events: none; touch-action: none; -webkit-user-select: none; user-select: none;
  transform: translate(-50%, -50%) scale(.3) rotate(-40deg); opacity: 0; transition: transform .2s cubic-bezier(.5, 0, .8, .4), opacity .15s; }
.pw.in { transform: translate(-50%, -50%); opacity: 1; transition: transform .55s cubic-bezier(.3, 1.5, .45, 1), opacity .15s; }
.pw svg { display: block; width: 100%; height: 100%; overflow: visible; pointer-events: none; font-family: var(--pd-cond, 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif); font-weight: 700; }
.pw g { pointer-events: auto; cursor: pointer; color: #fff; -webkit-tap-highlight-color: transparent; }
.pw .pw-bg { fill: rgba(13,7,10,.84); stroke: rgba(245,169,201,.3); stroke-width: 1.5; stroke-linejoin: round; transition: fill .12s; }
.pw .pw-x .pw-bg { fill: rgba(13,7,10,.92); stroke: rgba(245,169,201,.45); }
.pw text { fill: currentColor; pointer-events: none; }
.pw .pw-n, .pw .pw-tag { fill: #f5a9c9; }
.pw .pw-ic { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
@media (hover: hover) { .pw g:hover .pw-bg { fill: rgba(64,30,46,.94); } }
.pw g:active .pw-bg { fill: rgba(232,85,154,.6); }
.pw .pw-cat.on, .pw .pw-ph.hit { color: #0d0709; }
.pw .pw-cat.on .pw-bg, .pw .pw-ph.hit .pw-bg { fill: #e8559a; stroke: #e8559a; }
.pw .pw-ph.hit :is(.pw-n, .pw-tag) { fill: #0d0709; }
.pw .pw-ph { transform-box: view-box; transform-origin: ${C}px ${C}px; animation: pw-in .4s cubic-bezier(.3, 1.5, .5, 1) backwards; animation-delay: calc(var(--i) * 30ms); }
@keyframes pw-in { from { opacity: 0; transform: scale(.7); } }
@media (prefers-reduced-motion: reduce) { .pw, .pw.in { transition: none; } .pw .pw-ph { animation: none; } }
`;
let styled = false;

function wedge(r0, r1, a0, a1) {   // an annular sector, angles in radians clockwise from 12 o'clock
  const p = (r, a) => [C + r * Math.sin(a), C - r * Math.cos(a)], big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
}
function wrap(text, max = 12) {   // at most 3 short lines, broken at spaces
  const words = String(text).split(' '), lines = [];
  for (const w of words) { const l = lines[lines.length - 1]; if (l !== undefined && (l + ' ' + w).length <= max) lines[lines.length - 1] = l + ' ' + w; else lines.push(w); }
  return lines.slice(0, 3);
}

export function createWheel({ categories: initial, closeLabel = () => 'chiudi', onClose = () => {} }) {
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement('div'); root.className = 'pd-p2p pw';   // pd-p2p: hidden in the Garage by the page rule in src/p2p/p2p.js
  const svg = el('svg', { viewBox: `0 0 ${VB} ${VB}`, role: 'menu' });
  root.appendChild(svg); document.body.appendChild(root);
  let categories = initial || [], cat = 0, shown = false, hideT = 0, pickT = 0;

  function draw() {
    svg.textContent = '';
    if (cat >= categories.length) cat = 0;
    const n = categories.length, step = 2 * Math.PI / Math.max(1, n);
    categories.forEach((c, i) => {
      const mid = i * step, g = el('g', { class: 'pw-cat' + (i === cat ? ' on' : ''), role: 'button', 'aria-label': c.label, 'aria-pressed': String(i === cat) });
      g.appendChild(el('path', { class: 'pw-bg', d: wedge(R_C0, R_C1, mid - step / 2 + 0.03, mid + step / 2 - 0.03) }));
      const x = C + R_CI * Math.sin(mid), y = C - R_CI * Math.cos(mid), d = ICONS[c.id];
      if (d) { const ic = el('svg', { class: 'pw-ic', x: x - 17, y: y - 17, width: 34, height: 34, viewBox: '0 0 24 24' }); ic.appendChild(el('path', { d })); g.appendChild(ic); }
      else g.appendChild(el('text', { x, y: y + 10, 'text-anchor': 'middle', 'font-size': 28 }, c.icon || ''));
      g.addEventListener('click', e => { e.stopPropagation(); if (i !== cat) { cat = i; draw(); } });
      svg.appendChild(g);
    });
    const items = categories[cat] ? categories[cat].items : [], pn = items.length, ps = 2 * Math.PI / Math.max(1, pn);
    items.forEach((it, i) => {
      const mid = i * ps, g = el('g', { class: 'pw-ph', role: 'menuitem', 'aria-label': it.label }); g.style.setProperty('--i', i);
      g.appendChild(el('path', { class: 'pw-bg', d: wedge(R_P0, R_P1, mid - ps / 2 + 0.014, mid + ps / 2 - 0.014) }));
      const x = C + R_PT * Math.sin(mid), y = C - R_PT * Math.cos(mid), lines = wrap(it.label), y0 = y - (lines.length - 1 + (it.tag ? 1 : 0)) * 11 + 6;
      lines.forEach((s, k) => g.appendChild(el('text', { x, y: y0 + k * 22, 'text-anchor': 'middle', 'font-size': 20 }, s)));
      if (it.tag) g.appendChild(el('text', { class: 'pw-tag', x, y: y0 + lines.length * 22 - 2, 'text-anchor': 'middle', 'font-size': 15 }, it.tag));
      g.appendChild(el('text', { class: 'pw-n', x: C + R_PN * Math.sin(mid), y: C - R_PN * Math.cos(mid) + 5, 'text-anchor': 'middle', 'font-size': 14 }, String(i + 1)));   // the digit key
      g.addEventListener('click', e => { e.stopPropagation(); pick(i); });
      svg.appendChild(g);
    });
    const mid = el('g', { class: 'pw-x', role: 'button', 'aria-label': closeLabel() });
    mid.appendChild(el('circle', { class: 'pw-bg', cx: C, cy: C, r: R_X }));
    mid.appendChild(el('path', { d: `M${C - 10} ${C - 10}l20 20M${C + 10} ${C - 10}l-20 20`, stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }));
    mid.addEventListener('click', e => { e.stopPropagation(); close(); });
    svg.appendChild(mid);
  }
  function pick(i) {
    if (!shown || pickT) return;
    const it = categories[cat] && categories[cat].items[i]; if (!it) return;
    if (it.onPick() === false) return;
    svg.querySelectorAll('.pw-ph')[i]?.classList.add('hit');   // the phrase lights for a moment, then the wheel goes
    pickT = setTimeout(() => { pickT = 0; close(); }, 180);
  }
  function step(d) { const n = categories.length; if (!shown || n < 2) return; cat = ((cat + d) % n + n) % n; draw(); }
  function open() {
    if (shown) return; shown = true; clearTimeout(hideT); root.style.display = 'block'; draw();
    void root.offsetWidth; root.classList.add('in');
  }
  function close() {
    if (!shown) return; shown = false; clearTimeout(pickT); pickT = 0; root.classList.remove('in');
    hideT = setTimeout(() => { root.style.display = 'none'; svg.textContent = ''; }, 210);   // (after it has shrunk away)
    onClose();
  }
  return {
    open, close, back: close, pick, step, get isOpen() { return shown; }, get level() { return shown ? categories[cat] || null : null; },
    toggle() { shown ? close() : open(); },
    setCategories(c) { categories = c; if (shown) draw(); },
  };
}
