// Writing in a text field with a pad and no keyboard, the way of the old arcade cabinets: A on a field starts, up and down turn the last letter, right adds one, left takes one away, A keeps the text and B puts back what was there.
//   padText.start(input)   padText.on()   padText.key('up' | 'down' | 'left' | 'right' | 'ok' | 'back')      driven by src/ui/gamepad.js
// The field gets the events a keyboard would give it ('input' at every letter, then Enter and 'change'), so each screen saves its text as it always does.
import { T } from '../core/lang.js';

const UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', TAIL = '0123456789 -';
let el = null, was = '', tip = null;

const css = document.createElement('style');
css.textContent = `.pd-padtext { position: fixed; z-index: 710; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; gap: 14px; box-sizing: border-box; max-width: calc(100vw - 24px); padding: 9px 16px; border-radius: 8px;
  background: #170d12; box-shadow: inset 0 0 0 1px rgba(255,249,246,.2); color: #fff9f6; font: 700 15px/1.2 var(--pd-cond, system-ui, sans-serif); white-space: nowrap; pointer-events: none; }
.pd-padtext span { display: inline-flex; align-items: center; gap: .35em; }
.pd-padtext b { color: #f48fbc; }
.pd-padtext[hidden] { display: none; }`;
document.head.appendChild(css);

const capital = () => el.getAttribute('autocapitalize') === 'characters' || el.value.length < 2 || /[ -]/.test(el.value.at(-2));
const letters = () => (capital() ? UP : UP.toLowerCase()) + TAIL;
function show() { el.setSelectionRange(Math.max(0, el.value.length - 1), el.value.length); }   // the letter being turned is the marked one
function put(v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); show(); }
function stop() {
  const e = el; el = null; tip.hidden = true;
  e.removeEventListener('blur', lost);
  return e;
}
const lost = () => { if (el) stop(); };

export const padText = {
  on: () => !!el,
  start(input) {
    if (el || input.readOnly || input.disabled) return;
    el = input; was = input.value;
    input.focus({ preventScroll: true }); input.addEventListener('blur', lost);
    if (!tip) { tip = document.createElement('div'); tip.className = 'pd-padtext'; document.body.appendChild(tip); }
    tip.innerHTML = `<span><b>↑↓</b> ${T('Cancia littra', 'Change letter')}</span><span><b>→</b> ${T('N’avutra', 'Next')}</span><span><b>←</b> ${T('Cancella', 'Delete')}</span><span><i class="pdk" data-k="A"></i> ${T('Fattu', 'Done')}</span><span><i class="pdk" data-k="B"></i> ${T('Lassa iri', 'Cancel')}</span>`;
    tip.hidden = false;
    if (!el.value) put('A'); else show();
  },
  key(k) {
    if (!el) return;
    const v = el.value;
    if (k === 'up' || k === 'down') {
      if (!v) return put('A');
      const set = letters(), at = set.toLowerCase().indexOf(v.at(-1).toLowerCase());
      return put(v.slice(0, -1) + set[(at < 0 ? 0 : at + (k === 'down' ? 1 : -1) + set.length) % set.length]);
    }
    if (k === 'right') { if (v.length < (el.maxLength > 0 ? el.maxLength : 99)) { el.value = v + 'A'; put(v + (capital() ? 'A' : 'a')); } return; }
    if (k === 'left') return put(v.slice(0, -1));
    if (k === 'back') { put(was); stop(); return; }
    const e = stop();
    e.dispatchEvent(new Event('change', { bubbles: true }));
    e.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true }));
  },
};
