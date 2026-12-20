// The answer control: two buttons side by side, the accept one (the main one) and the refuse one, as on a navigation app's "still there?" prompt. The refuse button carries the time: a fill drains
// across it, and when it is gone the request is refused, so doing nothing says no. Used by the call card (src/jobs/call-card.js, the jobs) and by the tape offer in the player (src/progress/tapes.js).
// It has no timer of its own: the owner polls update(dt) every frame, as the call card always did. Keys: comma accepts and period refuses (X and D-pad down on a pad, src/ui/gamepad.js selects them in the drive
// context); when two of these are up at once the one made with the higher rank takes the keys, the other is answered by tap or click.
// createAnswer({ T, rank, onPick }) -> { el, show({ yes, no, secs }), retext({ yes, no }), hide(), update(dt) -> 'yes' | 'no' | null, on(), picked() }   ('no': refused, or the time ran out)
//   onPick(k) is told the moment a button or key chooses; picked() says a choice is waiting for the owner's next update(dt) to take it (the call card uses both as a safety net, src/jobs/mission-director.js)
import { esc } from '../core/esc.js';
import { sfx } from '../audio/sfx.js';

const COND = "'Barlow Condensed','Arial Narrow',system-ui,sans-serif";
const CSS = `
.pa { display: flex; gap: 8px; width: 100%; pointer-events: auto; }
.pa button { position: relative; flex: 1 1 0; min-width: 0; min-height: 40px; display: flex; align-items: center; justify-content: center; gap: 7px; margin: 0; padding: 0 10px; border: 0; border-radius: 14px; overflow: hidden; cursor: pointer;
  color: #fff; font: 700 15px/1 ${COND}; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; touch-action: manipulation; -webkit-tap-highlight-color: transparent; -webkit-appearance: none; appearance: none; }
.pa-yes { flex-grow: 1.3; background: #f48fbc; color: #140c11 !important; text-shadow: none; box-shadow: none; }   /* flat pink, the Design A way */
.pa-no { background: rgba(255,255,255,.03); box-shadow: inset 0 0 0 1.5px rgba(245,169,201,.45); }
.pa-fill { position: absolute; z-index: 0; inset: 0; background: rgba(245,169,201,.5); transform-origin: left; pointer-events: none; }
.pa button > span { position: relative; }
.pa button > span { overflow: hidden; text-overflow: ellipsis; }
html.touch .pa button { min-height: 42px; font-size: 14px; }
@media (max-width: 600px) { html.touch .pa button { padding: 0 4px; gap: 3px; font-size: 12px; letter-spacing: 0; } }   /* a 568 px wide phone cut both words ("Arrispu…", "No mi si…", review of 12 Dec 2026) */
.pa button:active { filter: brightness(1.25); }
/* the choice: the chosen button answers (a yes swells with a ring and a flash of light, a no is pressed in and shakes its head) while the other steps back; whoever
   holds the card waits PICK_MS before taking it away */
.pa.pick-yes, .pa.pick-no { pointer-events: none; }
.pa.pick-yes, .pa.pick-yes .pa-yes { overflow: visible; }
.pa.pick-yes .pa-yes { z-index: 1; animation: pa-yes .45s cubic-bezier(.2,1.4,.4,1) both; }
.pa.pick-yes .pa-yes::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: #fff; opacity: 0; animation: pa-flash .45s ease-out; }
.pa.pick-yes .pa-no { animation: pa-back .3s ease-out both; }
.pa.pick-no .pa-no { background: rgba(245,169,201,.4); animation: pa-no .42s ease-in-out both; }
.pa.pick-no .pa-fill { display: none; }
.pa.pick-no .pa-yes { animation: pa-back .3s ease-out both; }
@keyframes pa-yes { 0% { transform: scale(1); box-shadow: inset 0 0 0 1.5px #fff, 0 0 0 0 rgba(255,154,46,.9); } 25% { transform: scale(.93); } 60% { transform: scale(1.12); } 100% { transform: scale(1.06); box-shadow: inset 0 0 0 2px #fff, 0 0 0 14px rgba(255,45,149,0); } }
@keyframes pa-flash { 0% { opacity: 0; } 25% { opacity: .75; } 100% { opacity: 0; } }
@keyframes pa-no { 0% { transform: translateX(0) scale(1); } 15% { transform: translateX(-7px) scale(.94); } 35% { transform: translateX(6px) scale(.94); } 55% { transform: translateX(-4px) scale(.95); } 75% { transform: translateX(2px) scale(.96); } 100% { transform: translateX(0) scale(.96); } }
@keyframes pa-back { to { transform: scale(.88); opacity: .25; filter: grayscale(1); } }
@media (prefers-reduced-motion: reduce) { .pa button, .pa button::after { animation-duration: 1ms !important; } }
`;
let styled = false;
const live = new Set();   // the controls that are up, for the keys
addEventListener('keydown', e => {
  const k = e.code === 'Comma' ? 'yes' : e.code === 'Period' ? 'no' : null;
  if (!k || e.defaultPrevented || e.target?.isContentEditable || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) return;
  pickAnswer(k);
});

export function pickAnswer(k) {
  let top = null; for (const a of live) if (!top || a.rank > top.rank) top = a;
  top?.press(k);
}

export const answerUp = () => live.size > 0;

export function createAnswer({ T, rank = 0, onPick }) {
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.className = 'pa';
  el.innerHTML = '<button type="button" class="pa-yes"></button><button type="button" class="pa-no"><i class="pa-fill"></i></button>';
  const yes = el.querySelector('.pa-yes'), no = el.querySelector('.pa-no');
  let left = 0, secs = 1, on = false, said = null;
  const drain = () => { no.firstChild.style.transform = `scaleX(${Math.max(0, left / secs)})`; };   // (the fill is rewritten with the words, so it is looked up each time)
  const self = { rank, press: k => { if (on && !said) { said = k; el.classList.add('pick-' + k); onPick?.(k); } } };
  // The buttons answer on PRESS, not on lift (the owner, 8 Dec 2026: "we should always act on press not on lift"; the card sometimes stayed up with its button played). On a phone a click
  // can go missing: while another finger holds a steering pad the browser may send the second finger's tap no click at all, and the double-tap guard of src/ui/mobile.js cancels the click of
  // a tap that lands just after a pad is let go. pointerdown comes for every finger, mouse and pen. The click stays as a fallback (a keyboard Enter on a focused button); press() takes
  // the first answer only, so the click that follows a press is harmless. The touch events stop here so the page's own touch handlers never see this tap.
  for (const [b, k] of [[yes, 'yes'], [no, 'no']]) {
    b.addEventListener('pointerdown', e => { if (e.button > 0) return; e.stopPropagation(); self.press(k); });
    b.addEventListener('click', e => { e.stopPropagation(); self.press(k); });
    b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    b.addEventListener('touchend', e => e.stopPropagation(), { passive: true });
  }
  function retext(o) {
    yes.setAttribute('aria-label', o.yes); no.setAttribute('aria-label', o.no);   // (a slim button shows a sign, src/progress/tapes.js)
    yes.innerHTML = `<i class="pdk" data-k="X"></i><span>${esc(o.yes)}</span>`;   // no keyboard key on the button (the owner, 2 Dec 2026); a pad in use shows its own sign (src/ui/pad-icons.js, the owner, 4 Dec)
    no.innerHTML = `<i class="pa-fill"></i><i class="pdk" data-k="DD" style="position:relative"></i><span>${esc(o.no)}</span>`;
    drain();
  }
  function show(o) {
    said = null; el.classList.remove('pick-yes', 'pick-no'); left = secs = o.secs || 9; on = true; live.add(self); retext(o);
  }
  const stop = () => { on = false; live.delete(self); };
  function update(dt) {
    if (!on) return null;
    if (said) { const r = said; stop(); sfx('tick'); return r; }
    left -= dt; drain();
    if (left <= 0) { stop(); return 'no'; }
    return null;
  }
  return { el, show, retext, update, hide: stop, on: () => on, picked: () => on && !!said };
}
