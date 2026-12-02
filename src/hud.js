// The HUD's places: one for each kind of message, so that two kinds can't land on each other. The zones are in index.html, their CSS in src/ui.css;
// a zone is a flex column, so what stands in it pushes the rest along and nothing positions itself. Every module asks for its zone here.
//   (the slim bar top left, src/ui.js: the menu button, play or pause, next track and what is playing; it also exists on the menus, so it stays out of #hud. It grows to the right when opened, so nothing else stands in its row)
//   social   top left, under the slim bar: the multiplayer section, only while online (src/online/panel.js): the capsule with the player count and the talk button, the last things said under it
//   status   bottom left (above the steering pads on a touch screen, above the map capsule when it is at the bottom): the coordinates (src/coords.js)
//   (the obj..pick..feed column is always top centre, phones included, between the bar and the map capsule: its width is --gap, src/ui.css)
//   obj      top centre: the mission card (src/event-hud.js) or the question on arriving at one (src/ui.js), the score at the Barbera (src/stadium-ball.js)
//   alert    under it: the "come back" banner (src/event-hud.js). There is one: new text replaces the old
//   moment   under that: the mission result, busted, a secret found. One at a time: the higher one hides the lower (busted, result), a secret waits for them
//   pick     under that: a tag picked up (src/suca.js). A new one replaces the old, with its count
//   feed     under that: short lines, tips and warnings (event-hud toast(), 'pd-toast'). One at a time, in a short queue: a warning goes first, the same line twice just restarts
//   map      top right (bottom left if the player picks Minimappa: In basso, src/ui.css .pd-map-low): the map capsule (#pd-card), one dark shape with the round minimap as its right end and the words in a column to its left (#pd-info): the clock, the street or the landmark beside you (src/main.js),
//            the area with its danger diamonds and, right under them, the police line (src/police.js). A tap on the map opens the big map (src/ui.js)
//   act      bottom centre: the one thing you can do here (the drink button, src/drunk.js) and the first-drive hint
//   gauges   under it: the speed and the nitro bar, one compact row
// Not in a zone: the big centre words (countdown, GOL, one at a time by nature), full-screen scenes (gang block, game over, transitions), and what belongs to the world:
// the balloons (src/shouts.js) and the arrow to the target (event-hud edgeArrow), which keep inside the free part of the screen and go under the zones.
import { sfx } from './sfx.js';
import { esc } from './esc.js';

export const zone = name => document.querySelector('#hud .hz-' + name);

export function createCollectionToast(className, label, duration, minWidth = 0) {
  const toast = document.createElement('div');
  toast.className = className;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  const heading = document.createElement('small'), text = document.createElement('b');
  heading.textContent = label;
  toast.append(heading, text);
  zone('pick').appendChild(toast);
  let timer;
  return (title, { found, total }) => {
    text.textContent = `${title} ${found}/${total}`;
    if (minWidth) {
      const top = zone('pick');
      if (toast.parentNode !== top) top.appendChild(toast);
      if (parseFloat(getComputedStyle(toast).maxWidth) < minWidth) zone('act').appendChild(toast);
    }
    toast.classList.remove('bump');
    void toast.offsetWidth; // Restart the animation for each pickup.
    toast.classList.add('on', 'bump');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('on', 'bump'), duration);
  };
}

export const directionKeys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
export const visibleControls = (root, selector) => [...root.querySelectorAll(selector)].filter(element => element.offsetParent !== null);

export function formatClock(seconds, tenths = false) {
  const clock = Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  return tenths ? clock + '.' + String(Math.floor((seconds % 1) * 10)) : clock;
}

export function missionDistance(metres) {
  return metres >= 1000 ? (metres / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(metres / 5) * 5 + ' m';
}

// A result panel is data: controllers keep the pay, timing and outcome decisions.
export function resultCard(title, rows = []) {
  const indent = rows.length > 1 ? '\n      ' : '';
  return `<h3>${esc(title)}</h3>` + rows.map(row => {
    if (!row) return indent;
    const [label, value, total, negative] = row;
    const amount = value === undefined ? '' : `<span${negative ? ' class="neg"' : ''}>${esc(value)}</span>`;
    return `${indent}<div class="row${total ? ' tot' : ''}"><span>${esc(label)}</span>${amount}</div>`;
  }).join('');
}

export function showRaceResult(state, label, finished, T, hud) {
  const { place, prize, t } = state;
  const title = finished ? T(place + '° posto!', 'Place ' + place + '!') : T('Tempo scaduto', 'Time is up');
  const time = finished ? formatClock(t, true) : '';
  state.hudO = { frac: null, target: null, label, title, sub: '', time };
  hud.result(resultCard(title, [
    [T('Tempo', 'Time'), time || '-'],
    [prize > 0 ? T('Premio', 'Prize') : T('Niente premio, ritenta', 'No prize, try again'), prize > 0 ? '€ ' + prize : '', true],
  ]), 5.5, prize > 0 ? 'cash' : 'fail');
  if (finished && place === 1) hud.burst();
}

let flash;
export function createPipMeter(pips, colorFor, soundAt = 1) {
  let filled = -1;
  return count => {
    if (count === filled) return;
    if (filled >= 0 && count > filled) {
      if (count >= soundAt) sfx('heat');
      for (let i = filled; i < count; i++) {
        const pip = pips[i];
        if (!pip) continue;
        pip.classList.remove('pd-pop'); void pip.offsetWidth; pip.classList.add('pd-pop');
      }
      if (!flash) {
        flash = document.createElement('div'); flash.id = 'pd-pips-flash'; document.body.appendChild(flash);
      }
      flash.style.boxShadow = `inset 0 0 70px 14px ${colorFor(count)}`;
      flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
    }
    filled = count;
    pips.forEach((pip, i) => pip.classList.toggle('f', i < count));
  };
}
