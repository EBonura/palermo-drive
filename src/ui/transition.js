// Screen transition: rosanero (pink and black) squares flip in on a diagonal wave, the screen stays covered (the loading screen shows after a moment), then the
// squares flip out the same way. Owned by the game-shell work; the events work imports it for event starts.
//
//   import { transition } from './transition.js';
//   await transition(async () => { ...move the player, wait for the world to stream in... }, { hold: 400 });
//
// transition(work, opts) covers the screen, runs work() (it may return a Promise), stays covered until work settles (and at least
// opts.hold ms), then reveals. It returns a Promise with work's result (or rejects with work's error after the
// reveal). Calls made while one is running wait their turn. 'pd-cover' (detail true / false) is dispatched on window when the screen is fully covered and when it is free again. opts: cover / reveal (ms, flip-in and flip-out time), hold (ms, minimum
// time covered). Input is blocked while it runs. Time based, so a hidden tab catches up when it returns.
import { vp } from '../core/viewport.js';
import { sfx } from '../audio/sfx.js';

const PINK = '#e8559a', BLACK = '#0b0709';
const COLS = 14;      // squares across; rows follow from the aspect ratio
const FLIP = 0.42;    // fraction of the cover/reveal time one square spends flipping (the rest is the diagonal stagger)
const STYLE = `
.pd-tr { position: fixed; inset: 0; z-index: 950; display: none; pointer-events: auto; touch-action: none; -webkit-user-select: none; user-select: none; }
.pd-tr.on { display: block; }
.pd-tr canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
`;

let root = null, cv = null, g = null, queue = Promise.resolve(), cols = 0, rows = 0, size = 0, ox = 0, oy = 0;
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensure() {
  if (root) return;
  const st = document.createElement('style'); st.textContent = STYLE; document.head.append(st);
  root = document.createElement('div'); root.className = 'pd-tr'; root.setAttribute('aria-hidden', 'true');
  cv = document.createElement('canvas'); g = cv.getContext('2d');
  root.append(cv); document.body.append(root);
}
function layout() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = vp.w, h = vp.h;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  size = Math.ceil(w / COLS); cols = COLS; rows = Math.ceil(h / size);
  ox = (w - cols * size) / 2; oy = (h - rows * size) / 2; // centred, so the squares overshoot the edges evenly
}
// u: 0 clear, 1 covered. dir 1: flipping in, -1: flipping out (the wave runs top-left to bottom-right both ways).
function paint(u, dir) {
  g.clearRect(0, 0, vp.w, vp.h);
  const span = cols + rows - 2, stag = 1 - FLIP;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = (c + r) / span * stag;
    let k = Math.min(1, Math.max(0, (u - d) / FLIP)); // this square's own progress, 0..1
    if (dir < 0) k = 1 - k;
    if (k <= 0) continue;
    const w = reduced ? size : size * Math.sin(k * Math.PI / 2);
    g.fillStyle = (c + r) & 1 ? BLACK : PINK;
    g.fillRect(ox + c * size + (size - w) / 2 - 0.5, oy + r * size - 0.5, w + 1, size + 1);
  }
}
function play(ms, dir) { // resolves when the flip is done
  return new Promise(res => {
    const t0 = performance.now();
    const step = now => {
      const u = Math.min(1, (now - t0) / ms);
      paint(u, dir > 0 ? 1 : -1);
      u < 1 ? requestAnimationFrame(step) : res();
    };
    requestAnimationFrame(step);
  });
}
export const covering = () => !!root && root.classList.contains('on');   // the squares are up, from the first flip in to the last flip out (asked every frame by src/city/danger.js)
const announce = on => { try { dispatchEvent(new CustomEvent('pd-cover', { detail: on })); } catch (e) { /* no events */ } };   // the screen is covered (true) or free again (false): src/render/perf.js ignores frames meanwhile and makes its rebuilding changes now
const wait = ms => new Promise(r => setTimeout(r, ms));
// One loading screen for the whole game (the owner, 11 Dec 2026): a transition that stays covered for more than PANEL_AFTER ms (the squares are up and the world is still streaming in) shows the
// first screen again over the squares, another item and another tip each time (#loading, kept hidden by src/main.js; the item and the tips are src/loading-tips.js). Short ones never show it.
const PANEL_AFTER = 650;
function panel(on) {
  const el = document.getElementById('loading'); if (!el) return;
  if (on) {
    el.style.transition = ''; el.classList.remove('gone'); el.classList.add('again', 'out'); void el.offsetWidth;
    el.classList.remove('out'); dispatchEvent(new Event('pd-loading-show'));
  } else if (el.classList.contains('again')) {
    el.style.transition = 'opacity .12s'; el.classList.add('out');
    setTimeout(() => { el.classList.remove('again'); el.classList.add('gone'); }, 160);
  }
}

async function run(work, { cover = 560, reveal = 560, hold = 250 } = {}) {
  ensure(); layout();
  root.classList.add('on');
  sfx('whoosh');
  await play(cover, 1);
  paint(1, 1);
  announce(true);
  const t0 = performance.now(), panelT = setTimeout(() => panel(true), PANEL_AFTER);
  let res, err, failed = false;
  try { res = await work?.(); } catch (e) { failed = true; err = e; console.error('[transition] work failed', e); }
  const rest = hold - (performance.now() - t0);
  if (rest > 0) await wait(rest);
  clearTimeout(panelT); panel(false);
  await play(reveal, -1);
  root.classList.remove('on');
  cv.width = cv.height = 1;   // a full-screen canvas is 15 MB at pixel ratio 2: layout() sizes it again
  announce(false);
  if (failed) throw err;
  return res;
}

export function transition(work, opts) {
  const p = queue.then(() => run(work, opts));
  queue = p.catch(() => {});
  return p;
}
