// The answer control: two buttons side by side, the accept one (the main one) and the refuse one, as on a navigation app's "still there?" prompt. The refuse button carries the time: a fill drains
// across it, and when it is gone the request is refused, so doing nothing says no. Used by the call card (src/call-card.js, the jobs) and by the tape offer in the player (src/tapes.js).
// It has no timer of its own: the owner polls update(dt) every frame, as the call card always did. Keys: Q accepts and E refuses (X and LB on a pad, src/gamepad.js taps them in the drive
// context); when two of these are up at once the one made with the higher rank takes the keys, the other is answered by tap or click.
// createAnswer({ T, rank }) -> { el, show({ yes, no, secs }), retext({ yes, no }), hide(), update(dt) -> 'yes' | 'no' | null, on() }   ('no': refused, or the time ran out)
import { esc } from './esc.js';
import { sfx } from './sfx.js';

const COND = "'Barlow Condensed','Arial Narrow',system-ui,sans-serif";
const CSS = `
.pa { display: flex; gap: 8px; width: 100%; pointer-events: auto; }
.pa button { position: relative; flex: 1 1 0; min-width: 0; min-height: 40px; display: flex; align-items: center; justify-content: center; gap: 7px; margin: 0; padding: 0 10px; border: 0; border-radius: 14px; overflow: hidden; cursor: pointer;
  color: #fff; font: 700 15px/1 ${COND}; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; touch-action: manipulation; -webkit-tap-highlight-color: transparent; -webkit-appearance: none; appearance: none; }
.pa-yes { flex-grow: 1.3; background: linear-gradient(90deg, #ff9a2e, #ff2d95); box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.5), 0 0 14px rgba(232,85,154,.4); }
.pa-no { background: rgba(255,255,255,.03); box-shadow: inset 0 0 0 1.5px rgba(245,169,201,.45); }
.pa-fill { position: absolute; z-index: 0; inset: 0; background: rgba(245,169,201,.5); transform-origin: left; pointer-events: none; }
.pa button > span, .pa button > b { position: relative; }
.pa button > span { overflow: hidden; text-overflow: ellipsis; }
.pa b { min-width: 16px; padding: 2px 4px; border-radius: 4px; background: rgba(255,255,255,.92); color: #14090e; text-align: center; font: 700 11px/1 ${COND}; letter-spacing: 0; }
.pa-no b { background: rgba(255,255,255,.75); }
html.touch .pa b { display: none; }
html.touch .pa button { min-height: 42px; font-size: 14px; }
.pa button:active { filter: brightness(1.25); }
`;
let styled = false;
const live = new Set();   // the controls that are up, for the keys
addEventListener('keydown', e => {
  const k = e.code === 'KeyQ' ? 'yes' : e.code === 'KeyE' ? 'no' : null;
  if (!k || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
  let top = null; for (const a of live) if (!top || a.rank > top.rank) top = a;
  top?.press(k);
});

export function createAnswer({ T, rank = 0 }) {
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.className = 'pa';
  el.innerHTML = '<button type="button" class="pa-yes"></button><button type="button" class="pa-no"><i class="pa-fill"></i></button>';
  const yes = el.querySelector('.pa-yes'), no = el.querySelector('.pa-no');
  let left = 0, secs = 1, on = false, said = null;
  const drain = () => { no.firstChild.style.transform = `scaleX(${Math.max(0, left / secs)})`; };   // (the fill is rewritten with the words, so it is looked up each time)
  const self = { rank, press: k => { if (on && !said) said = k; } };
  yes.addEventListener('click', e => { e.stopPropagation(); self.press('yes'); });
  no.addEventListener('click', e => { e.stopPropagation(); self.press('no'); });
  function retext(o) {
    const gp = document.documentElement.classList.contains('pd-gp');
    yes.setAttribute('aria-label', o.yes); no.setAttribute('aria-label', o.no);   // (a slim button shows a sign, src/tapes.js)
    yes.innerHTML = `<span>${esc(o.yes)}</span><b>${gp ? 'X' : 'Q'}</b>`;
    no.innerHTML = `<i class="pa-fill"></i><span>${esc(o.no)}</span><b>${gp ? 'LB' : 'E'}</b>`;
    drain();
  }
  function show(o) {
    said = null; left = secs = o.secs || 9; on = true; live.add(self); retext(o);
  }
  const stop = () => { on = false; live.delete(self); };
  function update(dt) {
    if (!on) return null;
    if (said) { const r = said; stop(); sfx('tick'); return r; }
    left -= dt; drain();
    if (left <= 0) { stop(); return 'no'; }
    return null;
  }
  return { el, show, retext, update, hide: stop, on: () => on };
}
