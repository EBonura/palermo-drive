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
import { sfx } from '../audio/sfx.js';

// The squares are painted by the loading screen's own code (src/loading-tips.js, window.pdLoading), so the first load and every transition are the same screen; this file keeps the queue, the sound, the
// input block and the 'pd-cover' events. cover: the squares flip in; after PANEL_AFTER ms of waiting the loading screen's item, name and tip fade in over them (a short transition never shows them); at the
// end they fade out and the squares flip away.
import { hooks } from '../core/core.js';
const STYLE = `
.pd-tr { position: fixed; inset: 0; z-index: 950; display: none; pointer-events: auto; touch-action: none; -webkit-user-select: none; user-select: none; }
.pd-tr.on { display: block; }
`;
const PANEL_AFTER = 650;

let root = null, queue = Promise.resolve();
function ensure() {
  if (root) return;
  const st = document.createElement('style'); st.textContent = STYLE; document.head.append(st);
  root = document.createElement('div'); root.className = 'pd-tr'; root.setAttribute('aria-hidden', 'true'); document.body.append(root);   // empty: it only keeps the pointer and touch from the game while it runs
}
export const covering = () => !!root && root.classList.contains('on');   // the squares are up, from the first flip in to the last flip out (asked every frame by src/city/danger.js)
const announce = on => { try { dispatchEvent(new CustomEvent('pd-cover', { detail: on })); } catch (e) { /* no events */ } };   // the screen is covered (true) or free again (false): src/render/perf.js ignores frames meanwhile and makes its
const wait = ms => new Promise(r => setTimeout(r, ms));

async function run(work, { cover = 560, reveal = 560, hold = 250 } = {}) {
  ensure();
  const L = window.pdLoading;
  root.classList.add('on');
  sfx('whoosh');
  await L?.cover(cover, true);
  announce(true);
  const t0 = performance.now(), panelT = setTimeout(() => { L?.content(true); }, PANEL_AFTER);
  let res, err, failed = false;
  try { res = await work?.(); } catch (e) { failed = true; err = e; console.error('[transition] work failed', e); }
  const rest = hold - (performance.now() - t0);
  if (rest > 0) await wait(rest);
  // What stands behind the squares is drawn once its shaders are linked (src/main.js frame, src/render/programs-ready.js): the squares wait for that and for the frame that shows it.
  for (const t = performance.now(); hooks.programsReady && !hooks.programsReady() && performance.now() - t < 20000;) await wait(16);
  if (hooks.programsReady) await wait(50);
  clearTimeout(panelT);
  await L?.leave(null, reveal);
  root.classList.remove('on');
  announce(false);
  if (failed) throw err;
  return res;
}

export function transition(work, opts) {
  const p = queue.then(() => run(work, opts));
  queue = p.catch(() => {});
  return p;
}
