import { T } from '../core/lang.js';
import { getRadio } from '../audio/radio.js';
import { inNightHours } from '../core/night-hours.js';
import { worldHour } from '../core/world-hour.js';
import { streetNow } from '../online/street-clock.js';
import { driver } from '../garage/driver.js';
import { glassSeconds, SECONDS_PER_GLASS } from './drink-clock.js';

// The player stays at the door for networking. Room coordinates never enter
// the street's traffic, impact or streaming grids.
export function createInteriors({ game, car, keys, mobile, renderer, missions, drunk, wallet, sfx }) {
  let room = null, venue, near = false, armed = true, transition = 0;
  let feedback = '', until = 0, usedBathroom = false, lastMeter = '';
  const root = document.documentElement, coarse = matchMedia('(pointer:coarse)');
  const css = document.createElement('style');
  css.textContent = `
  html.in-room body > :not(#view):not(.tc):not(.room-ui):not(.room-fade):not(.rot),
  html.in-room #pd-call,html.in-room #pd-phone,html.in-room.retaliation .tc{display:none!important}
  html.in-room .tc .tp:not(.tp-punch),html.in-room .tc .p-jump,
  html.in-room .tc-steer > :not(.p-left):not(.p-right):not(.p-stick):not(.tp-punch){visibility:hidden!important;pointer-events:none!important}
  .room-fade{position:fixed;inset:0;background:#10090c;z-index:99999;opacity:0;pointer-events:none;transition:opacity .14s ease-out}
  .room-fade.cover{opacity:1;pointer-events:auto}
  .room-fade.blackout{background:black}
  .room-fade.blackout:not(.cover){transition-duration:.48s}
  html.retaliation .room-ui .room-top{visibility:hidden!important}
  .room-ui{position:fixed;inset:0;pointer-events:none;z-index:80;color:white;
    font:700 clamp(16px,2vw,22px)/1.15 var(--pd-cond);font-variant-numeric:tabular-nums}
  .room-ui[hidden],.room-ui button[hidden],.room-ui .pill[hidden]{display:none}
  .room-ui .pill{position:absolute;background:#180d16ee;border:1px solid #ffdfac44;border-radius:36px;
    display:flex;align-items:center;gap:10px;white-space:nowrap;box-shadow:0 3px 15px #16061766}
  .room-top{position:absolute;top:calc(env(safe-area-inset-top) + 12px);left:calc(env(safe-area-inset-left) + 14px);
    right:calc(env(safe-area-inset-right) + 14px);display:flex;align-items:center;gap:8px}
  .room-ui .room-top .meter{position:static;padding:10px 16px;margin-right:auto}
  .room-ui .room-top .next-song{display:flex;align-items:center;gap:9px;min-width:0;max-width: min(34vw,290px);
    background:linear-gradient(105deg,#300b16f5,#180d16ee);color:#fff;padding:4px 14px;text-align:left}
  .room-ui .room-top .next-song[hidden]{display:none}
  .next-song span{min-width:0}
  .next-song b,.next-song small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .next-song small{color:#ffabcc;font-size:.77em}
  .next-song kbd:empty{display:none}
  .next-song kbd{font:inherit;color:#ffabcc}
  .next-song svg{flex:none;width:21px;fill:currentColor}
  @media(max-width:560px){.room-top .next-song span{display:none}.room-ui .room-top .next-song{padding:0;width:44px;justify-content:center}}
  .room-ui .meter strong{color:#ffd36a}
  .room-ui .meter i{width:8px;height:13px;border:1px solid #fff8;border-radius:1px 1px 3px 3px;border-top:none;
    display:inline-block;transform:perspective(14px) rotateX(-15deg);margin:0 2px}
  .room-ui .meter i.full{border-color:#ffbd54;background:#ffbd54}
  .room-ui .meter time{color:#81ffdb;min-width:3ch}
  .room-ui .meter time:before{content:'';display:inline-block;width:.8em;height:.8em;margin-right:.25em;
    border-radius:50%;vertical-align:-.02em;background:conic-gradient(#81ffdb var(--left),#ffffff36 0);
    mask:radial-gradient(transparent 43%,#000 48%)}
  .room-ui .service{left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 12px);padding:4px 4px 4px 15px;color:#ffdb8c}
  .room-ui button{pointer-events:auto!important;font:inherit;font-weight:900;min-height:44px;cursor:pointer;padding:0 17px;
    border:0;border-radius:30px;background:#ff8cba;color:#25111d;touch-action:manipulation}
  .room-ui .exit{background:#180d16ee;color:white;white-space:nowrap}
  .room-ui button:disabled{opacity:.65}
  .room-ui button:active{transform:scale(.96)}
  .room-ui .shout{position:absolute;top:calc(env(safe-area-inset-top) + 12px);left:50%;transform:translateX(-50%) rotate(-3deg);padding:9px 17px;
    font-size:1.2em;white-space:nowrap;color:#24131c;background:#fff8ec;border:3px solid;border-radius:24px;box-shadow:3px 4px #ff82b7}
  @media(max-width:700px){.room-ui .pill{gap:6px}.room-ui button{padding:0 12px}}
  @media(prefers-reduced-motion:reduce){.room-fade,.room-fade.blackout:not(.cover){transition:none}}
  `;
  document.head.append(css);
  const ui = document.createElement('div'), fade = document.createElement('div');
  ui.className = 'room-ui';
  ui.hidden = true;
  fade.className = 'room-fade';
  ui.innerHTML = '<div class="room-top"><div class="pill meter"><strong></strong><span></span><time></time></div>' +
    '<button class="next-song" hidden><span><small></small><b></b></span><kbd></kbd><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4l12 8-12 8zM17 4h3v16h-3z"/></svg></button>' +
    '<button class="exit"></button></div><div class="pill service"><span aria-live="polite"></span><button class="order"></button></div>' +
    '<div class="shout" role="status" hidden></div>';
  const [top, service, shout] = ui.children;
  const [meter, next, exit] = top.children;
  const songKey = next.querySelector('kbd');
  const [label, order] = service.children, [count, glasses, timer] = meter.children;
  glasses.innerHTML = '<i></i>'.repeat(drunk.max);
  document.body.append(ui, fade);
  const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  function showSong() {
    if (!room) return;
    const v = getRadio()?.view;
    next.hidden = !v?.venueNext || v.station !== venue.def.station;
    if (next.hidden) return;
    const action = T('Cancia canzuna', 'Next track');
    next.setAttribute('aria-label', action + ' · ' + v.title + ' · ' + v.artist);
    write(next.querySelector('small'), v.label + ' · ' + v.artist);
    write(next.querySelector('b'), v.title);
  }
  function nextSong() {
    if (!room || transition || room.ejected || next.hidden || !venue.music?.taken) return;
    getRadio()?.next();
  }
  next.onclick = nextSong;
  window.addEventListener('pd-radio', showSong);
  function showLevel() {
    const n = Math.ceil(drunk.units), left = glassSeconds(drunk.units), seconds = Math.ceil(left);
    const title = T('Bicchieri', 'Drinks') + ' ' + n + '/' + drunk.max;
    if (lastMeter === title + seconds) return;
    lastMeter = title + seconds;
    write(count, title);
    for (let i = 0; i < drunk.max; i++) glasses.children[i].classList.toggle('full', i < n);
    timer.hidden = !n;
    write(timer, '0:' + String(seconds).padStart(2, '0'));
    timer.style.setProperty('--left', 100 * left / SECONDS_PER_GLASS + '%');
  }
  // The street renderer pauses indoors, but the shared city clock keeps
  // running. Stop serving at closing time and keep the exit usable.
  function open() {
    const h = game.onlineClock?.() ? worldHour(streetNow()) : game.time?.hour;
    return inNightHours(h, venue.def.open);
  }
  function atDoor() {
    if (!car.onFoot || game.state !== 'play' || game.garage || game.inSfida?.() ||
        game.spisaUI?.isOpen() || missions.busy?.()) return false;
    venue ||= missions.pubs?.venues.find((v) => v.def.id === 'krust');
    if (!venue?.shown) return false;
    if (!open()) return false;
    const { door, n } = venue;
    const x = car.x - door.x, z = car.z - door.z, f = x * n.x + z * n.z;
    return f >= -.25 && f <= 1.05 && Math.abs(x * n.z - z * n.x) < .91;
  }
  function reset() {
    mobile.releaseAll();
    for (const k in keys) keys[k] = false;
    car.vx = car.vz = car.vf = 0;
    car.footStick = car.footFwd = 0;
    until = 0;
    usedBathroom = false;
  }
  // A forced reset (teleport, pass-out, pause) invalidates any pending import.
  const cover = () => {
    fade.classList.add('cover');
    return Promise.all(fade.getAnimations().map(a => a.finished.catch(() => {})));
  };
  function reveal() {
    fade.classList.remove('cover');
    transition = 0;
  }
  let serial = 0;
  async function inside() {
    fade.classList.remove('blackout');
    const token = transition = ++serial;
    armed = false;
    try {
      const [{ createKrustRoom }] = await Promise.all([import('./krust-room.js'), cover()]);
      if (transition !== token || !atDoor()) return;
      room = createKrustRoom(driver.spec(), drunk, sfx);
      reset();
      near = false;
      root.classList.add('in-room');
      showSong();
      room.frame(0, 0, 0, false, renderer);
    } catch (e) {
      console.error('Krust', e);
      if (transition === token) {
        outside();
        dispatchEvent(new CustomEvent('pd-toast', { detail: { text: T('Riprova', 'Retry') } }));
      }
    } finally {
      if (transition === token) reveal();
    }
  }
  function outside() {
    reveal();
    near = false;
    ui.hidden = true;
    if (!room) return;
    root.classList.remove('in-room', 'retaliation');
    const old = room;
    room = null;
    reset();
    old.dispose();
    drunk.update(0);
  }
  async function leave() {
    if (!room || transition || (room.ejected && !room.knockedOut)) return;
    const forced = room.ejected;
    fade.classList.toggle('blackout', forced);
    const token = transition = ++serial;
    await cover();
    if (forced) await new Promise(resolve => setTimeout(resolve, 570));
    if (transition !== token) return;
    const {door, n} = venue;
    const d = room.ejected ? 3.3 : 1.85;
    car.x = door.x + n.x * d;
    car.z = door.z + n.z * d;
    car.th = car.footViewHeading = Math.atan2(n.x, n.z);
    outside();
  }
  function slap() {
    if (room && !transition) room.slap();
  }
  // The same contextual action serves touch, keyboard and pad in every room.
  function interact() {
    if (!room || transition || room.ejected) return;
    if (!room.atBathroom) return buy();
    if (usedBathroom) return;
    game.spisa.recoverLife();
    usedBathroom = true;
    sfx('treat');
  }
  function buy() {
    if (transition || !room?.atBar || !open() || room.ejected || !drunk.visible || drunk.cool > 0 || drunk.spot?.id !== 'pub:krust') return;
    const before = drunk.units;
    drunk.drink();
    if (!room) return;
    feedback = drunk.units > before ? T('Saluti!', 'Cheers!') : drunk.full ? T('Basta!', 'Enough!') : T('Senza picciuli', 'No money');
    until = performance.now() + 1100;
  }
  window.addEventListener('pd-pass-out', outside);
  window.addEventListener('pd-drunk-reset', outside);
  exit.onclick = leave;
  order.onclick = interact;
  window.addEventListener('keydown', (e) => {
    if (!room || e.metaKey || e.altKey || e.ctrlKey || e.target?.matches?.('input,textarea,[contenteditable=true]')) return;
    if (/^(Arrow(Up|Down|Left|Right)|Key[WASD]|Shift(Left|Right))$/.test(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'KeyM') nextSong();
    else if (e.code === 'Escape') leave();
    else if (e.code === 'Enter' || e.code === 'KeyB') interact();
    else if (e.code === 'KeyF' || e.code === 'KeyH') slap();
  }, true);
  function update(dt, elapsed) {
    if (room && (game.state !== 'play' || !car.onFoot || game.inSfida?.() || game.garage)) outside();
    if (!room) {
      near = atDoor();
      if (!near) armed = true;
      else if (armed && !transition && (keys.KeyW || keys.ArrowUp || car.touchForward > 0 || car.footFwd > 0) &&
        Math.sin(car.th)*venue.n.x + Math.cos(car.th)*venue.n.z < -.35) inside();
      return false;
    }
    const pad = root.classList.contains('pd-gp'), hints = pad || !coarse.matches;
    const forward = Number(!!(keys.KeyW || keys.ArrowUp)) - Number(!!(keys.KeyS || keys.ArrowDown)) || car.touchForward || car.footFwd || 0;
    const side = Number(!!(keys.KeyA || keys.ArrowLeft)) - Number(!!(keys.KeyD || keys.ArrowRight)) || -car.touchSteer || -car.footStick || 0;
    drunk.update(dt, elapsed);
    if (!room) return false;
    room.frame(dt, forward, side * (forward < 0 ? -1 : 1), keys.ShiftLeft || keys.ShiftRight, renderer);
    if (ui.hidden) ui.hidden = false;
    showLevel();
    if (!next.hidden) write(songKey, hints ? (pad ? 'X' : 'M') : '');
    if (room.ejected) {
      if (shout.hidden) {
        root.classList.add('retaliation');
        mobile.releaseAll();
        write(shout, T("Vicé t'icco' fuara", "Vicé threw you out!"));
      }
      if (room.knockedOut) leave();
    } else if (room.atExit) leave();
    if (shout.hidden === room.ejected) shout.hidden = !room.ejected;
    if (exit.hidden !== room.ejected) exit.hidden = room.ejected;
    const wc = !room.ejected && room.atBathroom;
    if (!wc) usedBathroom = false;
    const serve = !room.ejected && room.atBar && drunk.visible && drunk.spot?.id === 'pub:krust';
    if (service.hidden === (serve || wc)) service.hidden = !(serve || wc);
    const disabled = wc ? usedBathroom : drunk.cool > 0;
    if (order.disabled !== disabled) order.disabled = disabled;
    if (wc) {
      const {current, max} = game.spisa.life();
      write(label, '♥ ' + current + '/' + max);
      const key = hints ? (pad ? 'A · ' : '↵ · ') : '';
      write(order, usedBathroom ? T('Saluti ô màssimu!', 'Full health!') :
        key + T('Va caca u scuru', 'Use the toilet'));
      return true;
    }
    write(label, performance.now() < until ? feedback : '€ ' + wallet.cash.toFixed(2).replace('.', ','));
    write(exit, (hints ? (pad ? 'B · ' : 'Esc · ') : '') + T('Nesci', 'Exit'));
    if (serve) write(order, (hints ? (pad ? 'A · ' : '↵ · ') : '') + T('Vivi', 'Drink') + ' · ' +
      (drunk.price ? '€ ' + drunk.price : T('Gratis', 'Free')));
    return true;
  }
  return { update, outside, leave, interact, slap, nextSong,
    get near() { return near; },
    get atBathroom() { return !!room?.atBathroom && !room.ejected; },
    get retaliationHits() { return room?.hits || 0; },
    get active() { return !!room; },
    get atBar() { return !!room?.atBar && open(); },
  };
}
