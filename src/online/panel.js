// The multiplayer section on the street: one dark capsule bottom left (the HUD zone "social", src/hud.js) that says how many players are connected and how many of them are
// close enough to hear you, with the talk button that opens the wheel. Above it, recent messages fade after a few seconds.
// It exists only while the player is online (the owner of the page calls set({ show })), so solo mode has no trace of it in the page's picture.
// Names come from other players: every word here is set with textContent, never as HTML.
//   const panel = createPanel({ zone, onTalk });
//   panel.set({ show, title, sub, label, idle, open, tone, msg });   (strings are made by the page, in the language shown; tone: '' connected, or 'wait' | 'full' | 'done' | 'off' for the colour of the capsule when there is nobody to talk to, and msg the sentence that says why)
//   panel.line(name, verb, text, mine);   panel.clear();   panel.talk is the button
import { createElement as el, setText } from '../ui/components.js';

const LINE_MS = 7000, FADE_MS = 900, MAX_LINES = 3;
const GO = { follow: '<path d="M12 3l7 17-7-4-7 4z"/>', join: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>', stop: '<path d="M6 6l12 12M18 6L6 18"/>', wait: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>' };
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5L15 5v14L3 13.5z"/><path d="M6 14.5l1.2 5h3L9.500 16"/><path d="M18 9l3-1.500M18.500 12H22M18 15l3 1.500"/></svg>';   // a megaphone with lines coming out: the button is for shouting

export function createPanel({ zone, onTalk, onList, onGo }) {
  const root = el('div', 'mpx pd-p2p'); root.setAttribute('role', 'group');
  const feed = el('div', 'mpx-feed'); feed.setAttribute('role', 'log'); feed.setAttribute('aria-live', 'polite');
  const cap = el('div', 'mpx-cap'), ring = el('span', 'mpx-ring'), txt = el('div', 'mpx-txt'), t1 = el('span'), t2 = el('small');
  txt.append(t1, t2);
  const talk = el('button', 'pd-bbtn mpx-talk'); talk.type = 'button'; talk.innerHTML = ICON; const tw = el('span', 'mpx-tw'); talk.appendChild(tw); talk.setAttribute('aria-haspopup', 'true'); talk.setAttribute('aria-expanded', 'false');
  const msg = el('div', 'mpx-msg'); msg.setAttribute('role', 'status');   // the sentence that says why there is nobody (relay full, over for today, cannot be reached)
  const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); chev.setAttribute('viewBox', '0 0 24 24'); chev.setAttribute('class', 'mpx-chev'); chev.innerHTML = '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>';
  const list = el('div', 'mpx-list'); list.setAttribute('role', 'list');
  // no T chip beside the button: the key is in the Controls screen (the owner, 2 Dec 2026)
  cap.append(ring, txt, chev, talk); const box = el('div', 'mpx-box'); box.append(cap, list); root.append(feed, msg, box);
  (zone || document.body).appendChild(root);
  // Taps act on the press, not on the click: a phone's click waits for the finger to lift without moving, and a thumb on the move while driving often fails that,
  // so the talk button, the capsule and the list's buttons took two or three tries. A mouse or the keyboard still uses click (Enter, Space).
  const press = (elx, fn, only) => {   // only(e): the press counts only on these targets (the list scrolls under a finger anywhere else)
    let at = 0;
    elx.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.button > 0 || (only && !only(e))) return; e.preventDefault(); e.stopPropagation(); at = performance.now(); fn(e); });
    elx.addEventListener('click', e => { if (performance.now() - at < 800) { e.preventDefault(); return; } fn(e); });
  };
  press(talk, e => { e.stopPropagation?.(); talk.blur(); onTalk(); });   // blur: the arrow keys go on driving
  press(cap, e => { if (talk.contains(e.target)) return; onList?.(); });   // the capsule opens the list of everybody online (the talk button keeps its own job)
  list.addEventListener('touchmove', e => e.stopPropagation(), { passive: true });   // the touch UI cancels every touchmove on the document (src/mobile.js): stopped here, the list scrolls under a finger
  press(list, e => { const b = e.target.closest('.mpx-go'); if (b && !b.disabled) onGo?.(+b.dataset.h); }, e => !!e.target.closest('.mpx-go'));
  const timers = new Set();
  let last = '', shown = false, listShown = false, tone = '';
  function set(s) {
    if (!!s.show !== shown) { shown = !!s.show; root.classList.toggle('on', shown); }
    const sig = [s.title, s.sub, s.label, s.word, s.idle, s.open, s.tone, s.msg].join('|');
    if (sig !== last) {
      last = sig; setText(msg, s.msg || ''); msg.classList.toggle('on', !!s.msg);
      if (tone !== (s.tone || '')) { if (tone) root.classList.remove('t-' + tone); tone = s.tone || ''; if (tone) root.classList.add('t-' + tone); }
      setText(t1, s.title); setText(t2, s.sub); setText(tw, s.word || s.label || ''); talk.title = s.label; talk.setAttribute('aria-label', s.label); root.setAttribute('aria-label', s.title + ', ' + s.sub);
      talk.classList.toggle('idle', !!s.idle); talk.classList.toggle('call', !s.idle && !s.open); talk.setAttribute('aria-expanded', String(!!s.open)); root.classList.toggle('wheel', !!s.open);
    }
  }
  // the list: { open, head, empty, rows: [{ h, name, veh, place, dist, near, go, goLabel }] }, every word from another player set as text
  // The rows are kept and only their words change: rebuilding them four times a second while players move swallowed a tap that fell between a press and its release.
  let listSig = '';
  const emptyEl = el('div', 'mpx-le'), rowsBy = new Map();
  list.append(emptyEl);
  function rowFor(h) {
    let r = rowsBy.get(h); if (r) return r;
    const row = el('div', 'mpx-r'), t = el('div', 'mpx-rt'), n = el('div', 'mpx-rn'), l = el('div', 'mpx-rl'), name = el('b'), veh = el('small'), place = el('span'), dist = el('span'), b = el('button', 'mpx-go');
    row.setAttribute('role', 'listitem'); b.type = 'button'; b.dataset.h = h; const bi = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); bi.setAttribute('viewBox', '0 0 24 24'); bi.setAttribute('aria-hidden', 'true'); const bt = el('span'); b.append(bi, bt);
    n.append(name, veh); l.append(place, document.createTextNode(' · '), dist); t.append(n, l); row.append(t, b);
    r = { row, name, veh, place, dist, b, bi, bt, ik: '' }; rowsBy.set(h, r); return r;
  }
  function setList(L) {
    if (!!L.open !== listShown) { listShown = !!L.open; root.classList.toggle('list', listShown); }
    if (!L.open) { listSig = ''; return; }
    const sig = JSON.stringify(L); if (sig === listSig) return; listSig = sig;
    emptyEl.textContent = L.empty; emptyEl.hidden = L.rows.length > 0;
    const keep = new Set();
    L.rows.forEach((d, i) => {
      const r = rowFor(d.h); keep.add(d.h);
      setText(r.name, d.name); setText(r.veh, d.veh); setText(r.place, d.place); setText(r.dist, d.dist);
      const distClass = d.near ? 'near' : ''; if (r.dist.className !== distClass) r.dist.className = distClass;
      setText(r.bt, d.goLabel);
      if (r.ik !== d.kind) { r.ik = d.kind; r.bi.innerHTML = GO[d.kind] || ''; }
      const buttonClass = 'mpx-go' + (d.fol ? ' fol' : d.near ? ' near' : '');
      if (r.b.className !== buttonClass) r.b.className = buttonClass;
      if (r.b.disabled !== !d.go) r.b.disabled = !d.go;
      if (list.children[i + 1] !== r.row) list.insertBefore(r.row, list.children[i + 1] || null);   // in order, moved only when the order changed
    });
    for (const [h, r] of rowsBy) if (!keep.has(h)) { r.row.remove(); rowsBy.delete(h); }
  }
  function drop(l) { l.remove(); }
  function line(name, verb, text, mine) {
    const l = el('div', 'mpx-line' + (mine ? ' mine' : ''));
    l.append(el('span', 'mpx-n', name), document.createTextNode(' '), el('span', 'mpx-v', verb), document.createTextNode(' “' + text + '”'));
    feed.appendChild(l);
    while (feed.children.length > MAX_LINES) drop(feed.firstElementChild);
    const a = setTimeout(() => { l.classList.add('old'); const b = setTimeout(() => { drop(l); timers.delete(b); }, FADE_MS); timers.add(b); timers.delete(a); }, LINE_MS);
    timers.add(a);
  }
  function clear() { for (const t of timers) clearTimeout(t); timers.clear(); feed.textContent = ''; }
  return { root, talk, set, setList, line, clear, get lines() { return [...feed.children].map(l => l.textContent); } };
}
