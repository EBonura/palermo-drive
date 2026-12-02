// The version on screen, and the "new version" check. The production build (tools/build/build.mjs) stamps index.html with <meta name="pd-version"> and writes the
// same id to version.json. On start, and every time the page comes back to the foreground (a phone app left open on the home screen),
// the game asks for version.json past every cache, and again every 5 minutes while the page is in front. If the id differs, a full-screen wall covers the game
// (old version -> new version and one button that reloads onto it) and nothing behind it can be used: everyone plays the latest version. A player in the middle of
// a mission keeps playing until it ends (busy() false), so the wall never cuts a mission short. The source tree has no stamp, so nothing happens when running from the repo
// (?updatewall in the address shows the wall anyway, for testing; ?updatewall=20 after 20 seconds).
//
//   import { watchVersion } from './version.js';
//   watchVersion(game, { busy: () => missions.busy(), keys });   // game.state: 'title' | 'play' | 'pause'

import { UI } from './ui/components.js';
import { T } from './lang.js';   // one language at a time (src/lang.js)

// While the wall is up nothing else hears a key, a tap or a click. These listeners go on the window when this module loads, before the game's own (src/ui.js, src/mobile.js and
// the vehicle's keys are set up later), so stopping the event here keeps it from all of them.
let blocking = null;
if (typeof window !== 'undefined') {
  const stop = e => { if (!blocking || (blocking.contains(e.target) && e.target !== blocking)) return; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu']) window.addEventListener(ev, stop, { capture: true, passive: false });
  window.addEventListener('keydown', e => { if (!blocking) return; e.stopImmediatePropagation(); e.preventDefault(); if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') blocking.querySelector('button')?.click(); }, { capture: true });
  window.addEventListener('keyup', e => { if (blocking) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true });
}

export function watchVersion(game, { busy: missionBusy = () => false, keys = null } = {}) {
  const meta = document.querySelector('meta[name="pd-version"]'), test = location.search.includes('updatewall'), cur = meta?.content || (test ? 'dev' : ''), curName = meta?.dataset.name || '';
  if (!cur) return;
  let latest = null, latestName = '', el = null, busy = false;
  if (test) setTimeout(() => { latest = 'test'; }, 1000 * (+new URLSearchParams(location.search).get('updatewall') || 0));   // ?updatewall=20: the new version 'appears' after 20 s
  // the version in small print, and the update notice in its place when there is one. They live in the .pd-vslot of the title or the main menu,
  // so that screen's layout makes room for them and they fade with it.
  const dock = document.createElement('div');
  dock.className = 'pd-verdock'; dock.hidden = true;
  const tag = document.createElement('div');
  tag.className = 'pd-vertag'; tag.textContent = 'v' + curName;
  dock.appendChild(tag);
  const ui = document.getElementById('pd-ui');
  const place = () => {
    const slot = game.state === 'title' ? ui?.querySelector(`.pd-s-${ui.dataset.screen} .pd-vslot`) : null;
    dock.hidden = !slot;
    if (slot && dock.parentNode !== slot) slot.appendChild(dock);
  };

  async function check() {
    if (busy || document.visibilityState !== 'visible') return;
    busy = true;
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); if (j.v && j.v !== cur) { latest = j.v; latestName = j.name || ''; } }
    } catch { /* offline: try again next time */ }
    busy = false;
  }

  function reload() {
    // a fresh query string so the browser (and a home-screen web app) cannot hand back the cached old page
    const u = new URL(location.href); u.searchParams.set('v', latest); location.replace(u.href);
  }

  // the notice in the language shown (and again when the language changes); the names of the two versions go under it when the build knows them
  let wall = null, wallTitle, wallText, wallVersions, wallButton;
  function fillWall() {
    if (!wall) return;
    wallTitle.textContent = T('Nuova versione!', 'New version!');
    wall.querySelector('[role=alertdialog]').setAttribute('aria-label', wallTitle.textContent);
    wallText.textContent = T('Pi cuntinuari a ghiucari aggiorna u ioco: ci voli un secunnu.', 'Update the game to keep playing: it takes a second.');
    wallVersions.textContent = curName && latestName ? `v${curName} \u2192 v${latestName}` : '';
    wallVersions.hidden = !(curName && latestName);
    wallButton.textContent = T('Aggiorna', 'Update');
  }
  addEventListener('pd-lang', fillWall);
  // The wall: over everything (the HUD, the menus, the touch pads), and it swallows every tap and key except on its own button
  function showWall() {
    if (wall) return;
    const modal = UI.modal({ className: 'pd-upwall', role: 'alertdialog' });
    wall = modal.element;
    wallTitle = document.createElement('h2'); wallText = document.createElement('p'); wallVersions = document.createElement('small');
    const button = document.createElement('button'); button.type = 'button';
    wallButton = document.createElement('span'); button.appendChild(wallButton);
    button.addEventListener('click', reload);
    modal.add(wallTitle, wallText, wallVersions, button);
    fillWall();
    modal.mount(document.body);
    blocking = wall;
    if (keys) for (const k in keys) keys[k] = false;   // a key held down when the wall came up is let go
    button.focus();
  }
  let noticeTitle, noticeVersions, noticeButton;
  function fill() {
    if (!el) return;
    noticeTitle.data = T('Nuova versione', 'New version');
    noticeVersions.hidden = !(curName && latestName);
    noticeVersions.textContent = noticeVersions.hidden ? '' : `v${curName} \u2192 v${latestName}`;
    noticeButton.textContent = T('Aggiorna', 'Update');
  }
  addEventListener('pd-lang', fill);

  function show() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'pd-update'; el.setAttribute('role', 'status');
    const label = document.createElement('div');
    noticeTitle = document.createTextNode('');
    noticeVersions = document.createElement('small');
    noticeButton = document.createElement('button');
    noticeButton.type = 'button';
    noticeButton.addEventListener('click', reload);
    label.append(noticeTitle, noticeVersions);
    el.append(label, noticeButton);
    fill();
    tag.hidden = true;
    dock.appendChild(el);
  }

  if (!test) check();
  document.addEventListener('visibilitychange', check);
  setInterval(check, 5 * 60 * 1000);   // also while playing, so a long session finds the new version too
  place();
  if (ui) new MutationObserver(place).observe(ui, { attributes: true, attributeFilter: ['data-screen', 'data-st'] });
  setInterval(() => { place(); if (latest) { show(); let b = false; try { b = !!missionBusy(); } catch { /* no missions: never busy */ } if (!b) showWall(); } }, 500);
}
