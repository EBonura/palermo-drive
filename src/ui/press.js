// Every press says it was taken (the owner, 5 Dec 2026: "every button we press or click or confirm should have an echo"). A mouse click, a tap, Enter and the
// pad's A all end in a click on the element, so one listener on the whole page catches them all, on every screen and every box, without any screen doing a thing:
// the element dips for a moment and a pink ring grows out of its edge and fades. The driving pads (src/ui/mobile.js) are held, not clicked, so they echo on the press.
// It only ever adds a short-lived overlay and an animation: it never delays, cancels or swallows the click itself.
// A screen that drops a click on purpose (src/ui/ui.js: a tap right after a screen change) says so with pressBlocker, so no echo lies about a press that did nothing.
const SEL = 'button, [role=button], [role=menuitem], [role=tab], [role=option], [role=switch], a[href], summary, label, [data-map], .pd-s-title';
let blockers = [];
export function pressBlocker(fn) { blockers.push(fn); }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function echo(el) {
  if (!el || !el.getBoundingClientRect || !el.isConnected) return;
  const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
  const svg = el instanceof SVGElement, z = !svg && el.offsetWidth ? r.width / el.offsetWidth : 1;   // the menus are scaled (--ui-z): the corners scale with them
  let rad = '50%';
  if (!svg) { const cs = getComputedStyle(el); rad = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(c => { const v = cs['border' + c + 'Radius']; return /%/.test(v) ? v : (parseFloat(v) || 0) * z + 'px'; }).join(' '); }
  const d = document.createElement('div'); d.className = 'pd-echo'; d.setAttribute('aria-hidden', 'true');
  d.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${rad}`;
  document.body.appendChild(d);
  const s = Math.max(1, z) * 11, quiet = calm();
  const a = d.animate(quiet
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [{ opacity: 1, boxShadow: '0 0 0 2px rgba(255,255,255,.95), 0 0 0 4.5px rgba(240,111,174,.95)' }, { opacity: 0, boxShadow: `0 0 0 ${s * 0.55}px rgba(255,255,255,0), 0 0 0 ${s}px rgba(240,111,174,0)` }],
    { duration: quiet ? 260 : 460, easing: 'cubic-bezier(.2,.7,.3,1)' });
  const done = () => d.remove(); a.onfinish = done; a.oncancel = done; setTimeout(done, 700);   // (a hidden tab may never finish it)
  if (!quiet && !svg) try { el.animate([{ scale: '1' }, { scale: '.94', offset: 0.3 }, { scale: '1' }], { duration: 190, easing: 'ease-out' }); } catch (e) { /* no individual scale: the ring alone */ }
}

let lastEl = null, lastAt = 0;
function hit(el) { const t = performance.now(); if (el === lastEl && t - lastAt < 90) return; lastEl = el; lastAt = t; echo(el); }   // one echo for one press (a pad's press and its click, two clicks made for one tap)
export function setupPress() {
  if (setupPress.on) return; setupPress.on = true;
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true' || t.closest('.pad')) return;
    if (t.tagName === 'LABEL' && t.control && t.control.type !== 'checkbox' && t.control.type !== 'radio') return;   // a label round a slider or a text field is not a button
    if (blockers.some(f => f(e))) return;
    hit(t);
  }, true);
  document.addEventListener('pointerdown', e => {
    const p = e.target && e.target.closest ? e.target.closest('.pad') : null;
    if (p) hit(p);
  }, true);
}

// Act on the press (the owner, 8 Dec 2026: "we should always act on press not on lift"): fn(e, el) runs on pointerdown, with the echo, and the click the same press makes on the
// lift (the browser's own, or the one src/ui/mobile.js makes for a second finger) is dropped wherever it lands, so a press that opens something never also presses what opened
// under the finger. A click with no press before it (Enter, the pad's A: detail 0) still runs fn. sel: a delegated root, fn gets the matching element. Not for what needs a lift
// to count as a user gesture on a phone (fullscreen, opening a tab, starting sound for the first time): touch only grants that on the lift.
let pressedAt = -1e9;
addEventListener('pointerdown', () => { pressedAt = -1e9; }, true);   // any new press: the next click is its own
addEventListener('click', e => { if (e.detail && pressedAt > -1e9) { pressedAt = -1e9; e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // however long the press was held (a 0.7 s limit let a slow press act twice)
// skip(t): leave this one to its click (inScroller below: a press that may be the start of a swipe).
export function onPress(root, fn, sel, skip) {
  const pick = e => { const t = sel ? e.target.closest && e.target.closest(sel) : root; return t && root.contains(t) && !t.disabled && t.getAttribute('aria-disabled') !== 'true' ? t : null; };
  root.addEventListener('pointerdown', e => { if (e.button > 0) return; const t = pick(e); if (!t || (skip && skip(t, e))) return; pressedAt = performance.now(); echo(t); fn(e, t); });
  root.addEventListener('click', e => { if (e.detail) return; const t = pick(e); if (t) fn(e, t); });   // keys and the pad (a pointer's click was dropped above)
}
// in a box between el and root that can scroll now (a list longer than its box): a touch there may be the start of a swipe, so it stays on the click
export function inScroller(el, root) {
  for (let n = el.parentElement; n && n !== root.parentElement; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if ((/auto|scroll/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1) || (/auto|scroll/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1)) return true;
  }
  return false;
}
