// The overlay of the free-roam events (src/missions.js and its event-*.js modules, src/races.js): one small card at the top centre of two or three short lines (what it is and the time, what to do with its count, the place or distance, and a thin progress bar along its bottom edge), a big countdown, short lines one at a time and a results panel. They stand in the HUD's zones (src/hud.js).
// createEventHud({ camera, car, groundY }) -> { set(o), clear(), count(big, sub), toast(text, sub, neg), result(title, rows, secs, tone, link), burst(), update(dt) }
//   set({ label, title, sub, time (string), low (bool), frac (0..1 or null), target ({x, z} for the arrow at the edge of the screen or null), ledger ([text or { t, neg }, ...]) })   neg: drawn red
//   Omitted fields clear their displayed value or state; callers can omit empty fields on each fresh card.
//   While there is a target that is behind the camera or off the screen, an arrow at the edge of the screen points the way to it, with the distance (.ev-edge).
import { randomBetween } from './rng.js';
import * as THREE from 'three';
import { vp } from './viewport.js';
import { zone } from './hud.js';
import { sfx } from './sfx.js';   // the sounds of the lines, the countdown and the result card
import { createElement, setText, setStyle } from './ui/components.js';




export function createEventHud({ camera, car, groundY, signal }) {
  const mk = (cls, html, parent = document.body, tag = 'div') => { const e = createElement(tag, cls); if (html != null) e.innerHTML = html; parent.appendChild(e); return e; };
  const root = mk('', `<div class="ev-card"><div class="ev-r1"><span class="ev-lab"></span><span class="ev-time"></span></div><div class="ev-title"></div><div class="ev-sub"></div><div class="ev-bar off"><i></i></div></div>
    <div class="ev-ledger"></div>`, zone('obj'));
  root.id = 'ev-hud';
  const q = s => root.querySelector(s);
  const elLab = q('.ev-lab'), elTime = q('.ev-time'), elTitle = q('.ev-title'), elSub = q('.ev-sub'), elBar = q('.ev-bar'), elBarI = q('.ev-bar i'), elLedger = q('.ev-ledger');
  const edge = mk('ev-edge', '<svg viewBox="0 0 24 24"><path d="M12 1.5 L21 20 L12 15.5 L3 20 Z" fill="#ff4fa3" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><small></small>'), edgeSvg = edge.querySelector('svg'), edgeLab = edge.querySelector('small');
  const toasts = mk('ev-toasts', null, zone('feed')), result = mk('ev-result', null, zone('moment')), conf = mk('ev-conf'), flash = mk('ev-flash'), count = mk('ev-count'), leashEl = mk('ev-leash', '<b></b><small></small>', zone('alert'));
  const leashB = leashEl.querySelector('b'), leashS = leashEl.querySelector('small');
  let target = null, resultT = 0, countT = 0, cache = '';
  const _p = new THREE.Vector3();
  let edgeText = '', edgeOn = false, leashOn = false, low = null, barOff = null, ledgerKey = null;
  let shown = false; const show = on => { if (on !== shown) { shown = on; root.classList.toggle('on', on); } };   // set() is called on every frame of a mission, and classList.add writes the attribute again even when the class is there
  const setEdge = on => { if (on !== edgeOn) { edgeOn = on; edge.classList.toggle('on', on); } };   // a class write every frame restyles the page even when nothing changes
  // the arrow at the edge of the screen: where the target is in the camera's own frame (x right, y up, the view down -z); on the screen it needs no arrow, off it or behind it the arrow sits where the
  // direction to it meets the border of the free part of the screen: inside the zones of src/hud.js (the columns left and right, the card on top, the gauges below) and the touch pads
  function edgeArrow() {
    const W = vp.w, H = vp.h, touch = document.documentElement.classList.contains('touch'), top = 124, bot = touch ? Math.max(top + 60, H - 150) : H - 110, mx = touch ? Math.max(200, W * 0.27) : Math.min(232, W * 0.2);
    _p.set(target.x, (groundY ? groundY(target.x, target.z) : car.y || 0) + 1.5, target.z).applyMatrix4(camera.matrixWorldInverse);
    let dx, dy;
    if (_p.z < -0.5) {   // in front: its place on the screen
      const f = 1 / Math.tan(camera.fov * Math.PI / 360), nx = _p.x / -_p.z * f / camera.aspect, ny = _p.y / -_p.z * f;
      if (Math.abs(nx) < 0.9 && ny < 0.82 && ny > -0.78) { setEdge(false); return; }
      dx = nx; dy = -ny;
    } else { dx = _p.x / Math.max(1, Math.abs(_p.z)) * 2; dy = 1; }   // behind: at the bottom, towards the side it is on
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const cx = W / 2, cy = (top + bot) / 2, tx = dx > 0.001 ? (W - mx - cx) / dx : dx < -0.001 ? (mx - cx) / dx : 1e9, ty = dy > 0.001 ? (bot - cy) / dy : dy < -0.001 ? (top - cy) / dy : 1e9, t = Math.min(tx, ty);
    const at = `translate(${(cx + dx * t).toFixed(1)}px, ${(cy + dy * t).toFixed(1)}px)`, rot = `${(Math.atan2(dx, -dy) * 180 / Math.PI).toFixed(1)}deg`;
    if (at !== edge._v) edge.style.transform = edge._v = at;
    if (rot !== edgeSvg._v) edgeSvg.style.rotate = edgeSvg._v = rot;
    const d = Math.hypot(target.x - car.x, target.z - car.z), txt = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
    if (txt !== edgeText) { edgeText = txt; edgeLab.textContent = txt; }
    setEdge(true);
  }

  const LINE_MS = 1900, LINE_MIN = 900, lineQ = [];
  const textWithSub = element => {
    const text = document.createTextNode(''), sub = createElement('small'); element.appendChild(text);
    return (value, subtitle) => {
      setText(text, String(value));
      if (subtitle) { setText(sub, String(subtitle)); if (!sub.parentNode) element.appendChild(sub); } else sub.remove();
    };
  };
  const toast = createElement('div', 'ev-toast'), toastBody = createElement('span'), setToast = textWithSub(toastBody), setCount = textWithSub(count);
  toast.appendChild(toastBody);
  let live = null, lineTimer = 0;
  function showLine(text, sub, neg, ms) {   // ms: how long, for a line with a sentence in it (src/online/online.js); the usual is LINE_MS
    sfx(neg ? 'warn' : 'toast');
    const duration = ms | 0;
    toast.classList.toggle('neg', !!neg); toast.style.animationDuration = ms && duration >= 0 ? `${duration}ms` : '';
    setToast(text, sub);
    if (toast.parentNode !== toasts) toasts.appendChild(toast);
    else for (const animation of toast.getAnimations()) { animation.currentTime = 0; animation.play(); }
    live = { text, t: performance.now() };
    clearTimeout(lineTimer); lineTimer = setTimeout(nextLine, ms || LINE_MS);
  }
  function nextLine() { const m = lineQ.shift(); if (m) showLine(m.text, m.sub, m.neg, m.ms); else { live = null; toast.remove(); } }

  addEventListener('pd-toast', e => { const d = e.detail || {}; api.toast(d.text, d.sub, d.neg, d.ms); }, { signal });   // other modules (src/danger.js) show a toast without owning the HUD

  const burstTimers = new Set();
  signal?.addEventListener('abort', () => {
    clearTimeout(lineTimer);
    lineQ.length = 0;
    for (const timer of burstTimers) clearTimeout(timer);
    burstTimers.clear();
    for (const node of [root, edge, toasts, result, conf, flash, count, leashEl]) node.remove();
  }, { once: true });

  const api = {
    // text is written only when it changed (called a few times per second at most)
    set(o) {
      show(true);
      const nextLedger = JSON.stringify(o.ledger || []);
      const key = JSON.stringify([o.label, o.title, o.sub, o.time, o.low, o.frac == null ? null : o.frac.toFixed(3), nextLedger]);
      target = o.target || null;
      if (key === cache) return; cache = key;
      // each part on its own: the seconds or the metres change several times a second, and writing the four lines and the ledger again each time has the browser lay out all of them
      setText(elLab, o.label || ''); setText(elTitle, o.title || ''); setText(elSub, o.sub || ''); setText(elTime, o.time || '');
      if (!!o.low !== low) { low = !!o.low; elTime.classList.toggle('low', low); elBar.classList.toggle('low', low); }
      if ((o.frac == null) !== barOff) { barOff = o.frac == null; elBar.classList.toggle('off', barOff); }
      if (o.frac != null) setStyle(elBarI, 'transform', `scaleX(${Math.min(1, Math.max(0, o.frac)).toFixed(3)})`);
      if (nextLedger !== ledgerKey) {
        ledgerKey = nextLedger;
        elLedger.replaceChildren(...(o.ledger || []).map(item => item && typeof item === 'object'
          ? createElement('span', item.neg ? 'neg' : '', item.t ?? '') : createElement('span', '', item ?? '')));
      }
    },
    // the leash (src/missions.js): a red banner while the lapa is too far from the mission area, with the seconds left; leash(false) hides it
    leash(on, big, sub) { if (!on) { if (leashOn) { leashOn = false; leashEl.classList.remove('on'); } return; } setText(leashB, big); setText(leashS, sub); if (!leashOn) { leashOn = true; leashEl.classList.add('on'); } },
    hide() { show(false); setEdge(false); target = null; cache = ''; },
    clear() { show(false); if (leashOn) { leashOn = false; leashEl.classList.remove('on'); } setEdge(false); target = null; cache = ''; result.classList.remove('on'); count.classList.remove('on'); resultT = 0; },   // the queue of lines runs out by itself
    count(big, sub) { sfx(/^\d+$/.test(big) ? 'count' : 'go'); setCount(big, sub); count.classList.remove('on'); void count.offsetWidth; count.classList.add('on'); countT = 1.1; },
    // one line at a time: a warning (neg) goes to the front of the queue, the queue keeps the newest three, the same line again just restarts, and a waiting line cuts the one on screen short
    toast(text, sub, neg, ms) {
      if (live && live.text === text) { showLine(text, sub, neg, ms); return; }
      if (neg) lineQ.unshift({ text, sub, neg, ms }); else lineQ.push({ text, sub, neg, ms });
      while (lineQ.length > 3) lineQ.splice(neg ? lineQ.length - 1 : 0, 1);
      if (!live) nextLine();
      else { clearTimeout(lineTimer); lineTimer = setTimeout(nextLine, Math.max(0, LINE_MIN - (performance.now() - live.t))); }
    },
    // the card's sound: a card that stays under four seconds is a failure (every event's "too late" card), a longer one is the pay; `tone` says it outright ('cash' | 'fail' | '')
    result(title, rows, secs, tone, linkData) {
      sfx(tone ?? (secs < 4 ? 'fail' : 'cash'));
      const nodes = [createElement('h3', '', String(title))];
      for (const row of rows) {
        if (!row) continue;
        const [label, value, total, negative] = row, el = createElement('div', total ? 'row tot' : 'row');
        el.appendChild(createElement('span', '', String(label)));
        if (value !== undefined) el.appendChild(createElement('span', negative ? 'neg' : '', String(value)));
        nodes.push(el);
      }
      if (linkData) {
        try {
          const url = new URL(linkData.href);
          if (url.protocol === 'https:') {
            const el = createElement('div', 'row'), link = createElement('a', 'ev-result-channel', linkData.text);
            link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; el.appendChild(link); nodes.push(el);
          }
        } catch { /* Invalid links are omitted. */ }
      }
      result.replaceChildren(...nodes); result.classList.add('on'); resultT = secs;
    },
    burst() {
      sfx('win');
      const cols = ['#e8559a', '#f5a9c9', '#ffd24a', '#fff4e0', '#6bbf59', '#ff8a3a'];
      const particles = [];
      for (let i = 0; i < 30; i++) {
        const e = mk('', '', conf, 'i'), a = randomBetween(0, Math.PI * 2), d = randomBetween(90, 260);
        e.style.background = cols[(Math.random() * cols.length) | 0];
        e.style.setProperty('--dx', Math.cos(a) * d + 'px'); e.style.setProperty('--dy', (Math.sin(a) * d * 0.7 - 80) + 'px'); e.style.setProperty('--rot', randomBetween(-540, 540) + 'deg');
        particles.push(e);
      }
      const timer = setTimeout(() => {
        for (const particle of particles) particle.remove();
        burstTimers.delete(timer);
      }, 1300);
      burstTimers.add(timer);
      flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
    },
    update(dt) {
      if (resultT > 0 && (resultT -= dt) <= 0) result.classList.remove('on');
      if (countT > 0 && (countT -= dt) <= 0) count.classList.remove('on');
      if (!target) setEdge(false); else edgeArrow();
    },
  };
  return api;
}
