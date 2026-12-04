// The talk wheel: a radial menu (like a weapon wheel) over the middle of the screen. The first ring is the categories; picking one swaps the ring for
// its phrases, the middle circle goes back (or closes, from the first ring). It is plain SVG with no pointer-capturing backdrop, so the driving
// controls stay usable while it is open. Everything shown is text set with textContent; nothing here is built from received data.
//   const wheel = createWheel({ categories: [{ label, icon, items: [{ label, onPick: () => bool, tag? }] }], onClose });
//   wheel.open() / close() / toggle() / isOpen; digits 1-8 pick on the keyboard (wired by the owner of the page).
import { Component } from '../ui/components.js';

const NS = 'http://www.w3.org/2000/svg', VB = 520, C = VB / 2, R_OUT = 250, R_IN = 78, R_TXT = 164;
const el = (name, attrs, text) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

function wedgePath(a0, a1) {   // an annular sector, angles in radians clockwise from 12 o'clock
  const p = (r, a) => [C + r * Math.sin(a), C - r * Math.cos(a)], big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(R_OUT, a0), [x1, y1] = p(R_OUT, a1), [x2, y2] = p(R_IN, a1), [x3, y3] = p(R_IN, a0);
  return `M${x0} ${y0}A${R_OUT} ${R_OUT} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${R_IN} ${R_IN} 0 ${big} 0 ${x3} ${y3}Z`;
}
function wrap(text, max = 12) {   // at most 3 short lines, broken at spaces
  const words = String(text).split(' '), lines = [];
  for (const w of words) { const l = lines[lines.length - 1]; if (l !== undefined && (l + ' ' + w).length <= max) lines[lines.length - 1] = l + ' ' + w; else lines.push(w); }
  return lines.slice(0, 3);
}

export function createWheel({ categories: initial, backLabel = () => 'indietro', closeLabel = () => 'chiudi', onClose = () => {} }) {
  const root = document.createElement('div'); root.className = 'pd-p2p pd-online-wheel'; root.hidden = true;
  const svg = el('svg', { viewBox: `0 0 ${VB} ${VB}`, width: '100%', height: '100%', role: 'menu' });
  root.appendChild(svg); document.body.appendChild(root);
  let categories = initial || [], level = null;   // level: null = categories, else the category
  // One listener survives redraws as the wheel changes category or language.
  new Component(svg).listen('click', e => {
    const action = e.target.closest('.pd-online-wheel-action');
    if (!action || !svg.contains(action)) return;
    e.stopPropagation();
    if (action.dataset.index === undefined) back(); else pick(Number(action.dataset.index));
  });

  function draw() {
    svg.textContent = '';
    const list = level ? level.items : categories, n = list.length, step = 2 * Math.PI / n, gap = 0.018;
    list.forEach((it, i) => {
      const a0 = i * step - step / 2 + gap, a1 = (i + 1) * step - step / 2 - gap, mid = i * step, g = el('g', { role: 'menuitem', 'aria-label': it.label });
      g.classList.add('pd-online-wheel-action');
      g.dataset.index = i;
      g.appendChild(el('path', { d: wedgePath(a0, a1) }));
      const tx = C + R_TXT * Math.sin(mid), ty = C - R_TXT * Math.cos(mid);
      if (!level) {   // a category: its icon big, its name below
        g.appendChild(el('text', { x: tx, y: ty - 8, 'text-anchor': 'middle', 'font-size': 46 }, it.icon || ''));
        wrap(it.label, 13).forEach((s, k) => g.appendChild(el('text', { x: tx, y: ty + 28 + k * 21, 'text-anchor': 'middle', 'font-size': 19, fill: '#fff' }, s)));
      } else {
        const lines = wrap(it.label), y0 = ty - (lines.length - 1) * 11 + 6;
        lines.forEach((s, k) => g.appendChild(el('text', { x: tx, y: y0 + k * 22, 'text-anchor': 'middle', 'font-size': 20, fill: '#fff' }, s)));
        if (it.tag) g.appendChild(el('text', { x: tx, y: y0 + lines.length * 22 + 2, 'text-anchor': 'middle', 'font-size': 15, fill: '#ffb3d4' }, it.tag));
      }
      g.appendChild(el('text', { x: C + (R_OUT - 20) * Math.sin(mid), y: C - (R_OUT - 20) * Math.cos(mid) + 6, 'text-anchor': 'middle', 'font-size': 15, fill: '#ffb3d4' }, String(i + 1)));   // the digit key
      svg.appendChild(g);
    });
    const mid = el('g', { role: 'button', 'aria-label': level ? backLabel() : closeLabel() });
    mid.classList.add('pd-online-wheel-action');
    mid.appendChild(el('circle', { cx: C, cy: C, r: R_IN - 12 }));
    mid.appendChild(el('text', { x: C, y: C + 7, 'text-anchor': 'middle', 'font-size': 20, fill: '#fff' }, level ? '‹ ' + backLabel() : '✕'));
    svg.appendChild(mid);
  }
  function pick(i) {
    if (!level) { level = categories[i]; if (!level) return; draw(); return; }
    const it = level.items[i]; if (!it) return;
    if (it.onPick() !== false) close();
  }
  function back() { if (level) { level = null; draw(); } else close(); }
  function open() { if (!root.hidden) return; level = null; root.hidden = false; draw(); }
  function close() { if (root.hidden) return; level = null; root.hidden = true; svg.textContent = ''; onClose(); }
  return {
    open, close, back, pick, get isOpen() { return !root.hidden; }, get level() { return level; },
    toggle() { root.hidden ? open() : close(); },
    setCategories(c) { categories = c; if (!root.hidden) { level = null; draw(); } },
  };
}
