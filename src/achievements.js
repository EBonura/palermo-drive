// Secret achievements: hidden (a "???" card in Collezioni, "Segreti") until unlocked, then a big short banner with a chime. Saved in localStorage.
// Owned by the missions work (created by src/missions.js, which also hands the list to the Collezioni screen through missions.progress().secrets).
//
// To add a secret, add ONE entry to SECRETS below:
//   id     unique, kebab-case, never changed once shipped (it is the saved key)
//   title  [italiano, english], shown on the banner and on the unlocked card
//   note   [italiano, english], one line that says what the player did (shown only after unlocking)
//   on     { event, when(detail) }  unlocks when a window event fires and `when` says yes (pass no `when` to accept every event), and/or
//   poll   (dt, env) => boolean     checked every frame while driving; env = { car, groundY, speed, game }
// Any other module can also unlock a secret directly: dispatchEvent(new CustomEvent('pd-secret', { detail: { id } })).
//
// createAchievements({ game, car, groundY, signal }) -> { update(dt), unlock(id), has(id), list() }
//   list() -> [{ id, on, title, note, at }] in the order of SECRETS; locked entries still carry title and note (the UI must not show them).
import { clamp } from './math.js';
import { zone } from './hud.js';
import { createElement, setText } from './ui/components.js';

const KEY = 'palermoDrive.secrets.v1';
// Baby Luna: src/bridges.js (the bridge model) fires the window event 'pd-landmark' { id: 'baby-luna-jump', x, z, fall } when the lapa falls off the Ponte Corleone.
// A first version of this module guessed it from the ground height under the lapa near the bridge; with a modelled deck that guess would fire on every crossing
// (the terrain is carved under the deck), so it was removed.

// ------------------------------------------------------------------------------------------------ the secrets
export const SECRETS = [
  { id: 'cicchetto-krust', title: ['Cicchetto al Krust', 'A Shot at Krust'],
    note: ['Ti sei fermato alla porta del Krust, di notte.', 'You stopped at the door of Krust, at night.'],
    on: { event: 'pd-pub-stop', when: d => d.id === 'krust' } },                                  // src/pubs.js fires it 1.5 s after the lapa stands still at a door after dark
  { id: 'baby-luna', title: ['Bbaieccati ru baby luna', 'Bbaieccati ru baby luna'],
    note: ['Ti sei buttato dal Ponte Corleone, accanto al vecchio Baby Luna.', 'You jumped off the Ponte Corleone, next to the old Baby Luna bar.'],
    on: { event: 'pd-landmark', when: d => d.id === 'baby-luna-jump' } },                         // src/bridges.js: the lapa fell off the Ponte Corleone (LANDMARK_ZONES)
  { id: 'primo-gol', title: ['Primu gol ô Barbera', 'First Goal at the Barbera'],
    note: ['Facisti gol cû lapa ô Barbera.', 'You scored with the lapa at the Barbera.'],
    on: { event: 'pd-stadium-goal', when: d => d.n >= 1 } },                                         // src/stadium-ball.js: the ball crossed a goal line
  { id: 'arcu-cuto', title: ['Sutta l’Arcu ri Cutò', 'Under the Cutò Arch'],
    note: ['Passasti sutta l’arcu ri Cutò cû cuainna, e ti grattasti a testa.', 'You passed under the arch of Cutò wearing the horns, and you scratched your head.'],
    on: { event: 'pd-horns' } },                                                                    // src/event-horns.js: the lapa came through the arch with the horns on
];

// ------------------------------------------------------------------------------------------------ banner and chime
export function createAchievements({ game, car, groundY, signal }) {
  const speed = () => Math.hypot(car.vx, car.vz);
  const lang = () => (document.documentElement.lang === 'en' ? 1 : 0);
  let saved = {};
  try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); if (p && typeof p === 'object') saved = p; } catch (e) { /* storage unavailable */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* ignore */ } };
  const byId = new Map(SECRETS.map(s => [s.id, s]));
  const has = id => !!saved[id];

  const box = createElement('div', 'pd-secret'); box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); zone('moment').appendChild(box);
  const sparks = Array.from({ length: 14 }, () => createElement('i'));
  const heading = createElement('small'), title = createElement('b'), note = createElement('span');
  box.append(...sparks, heading, title, note);
  const queue = []; let showing = false;

  let ac = null;
  function chime() {   // a short rising arpeggio, own AudioContext made on the first unlock (after a key press, so it is allowed to start)
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = ac || new AC(); ac.resume?.().catch?.(() => {});
      const t0 = ac.currentTime + 0.02, vol = clamp(game?.settings?.volume ?? 0.8, 0, 1) * 0.22;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        for (const [type, m, g0] of [['triangle', 1, 1], ['sine', 2, 0.35]]) {
          const o = ac.createOscillator(), e = ac.createGain(), t = t0 + i * 0.11;
          o.type = type; o.frequency.value = f * m; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol * g0, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0008, t + 0.55 + (i === 3 ? 0.5 : 0));
          o.connect(e); e.connect(ac.destination); o.start(t); o.stop(t + 1.2);
        }
      });
    } catch (e) { /* no audio: the banner is enough */ }
  }

  let bannerTimer;
  function next() {
    if (queue.length && document.querySelector('.ev-result.on, #pd-busted.on')) { showing = true; bannerTimer = setTimeout(next, 500); return; }   // one moment at a time (src/hud.js): a secret waits for the mission's result
    const s = queue.shift(); if (!s) { showing = false; return; }
    showing = true; const l = lang();
    sparks.forEach((spark, k) => { const a = k / 14 * Math.PI * 2 + Math.random() * 0.3, r = 110 + Math.random() * 90; spark.style.setProperty('--x', Math.round(Math.cos(a) * r * 1.5) + 'px'); spark.style.setProperty('--y', Math.round(Math.sin(a) * r * 0.6) + 'px'); spark.style.setProperty('--d', (0.1 + Math.random() * 0.25).toFixed(2) + 's'); });
    setText(heading, l ? 'SECRET UNLOCKED' : 'SEGRETO SBLOCCATO'); setText(title, s.title[l]); setText(note, s.note[l]);
    box.className = 'pd-secret'; void box.offsetWidth; box.className = 'pd-secret on'; chime();
    bannerTimer = setTimeout(() => { box.className = 'pd-secret off'; bannerTimer = setTimeout(next, 650); }, 5200);
  }
  function unlock(id) {
    const s = byId.get(id); if (!s || saved[id]) return false;
    saved[id] = Date.now(); persist(); queue.push(s); if (!showing) next();
    return true;
  }
  // window events
  for (const s of SECRETS) if (s.on) addEventListener(s.on.event, e => { if (!s.on.when || s.on.when(e.detail || {})) unlock(s.id); }, { signal });
  addEventListener('pd-secret', e => { if (e.detail && e.detail.id) unlock(e.detail.id); }, { signal });
  signal?.addEventListener('abort', () => {
    clearTimeout(bannerTimer);
    queue.length = 0;
    box.remove();
    ac?.close().catch(() => {});
  }, { once: true });

  const env = { car, groundY, speed, game };
  function update(dt) { for (const s of SECRETS) if (s.poll && !saved[s.id] && s.poll(dt, env)) unlock(s.id); }
  const list = () => SECRETS.map(s => ({ id: s.id, on: !!saved[s.id], title: s.title, note: s.note, at: saved[s.id] || 0 }));
  return { update, unlock, has, list, SECRETS, reset() { saved = {}; persist(); } };
}
