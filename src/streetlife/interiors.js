import { T } from '../core/lang.js';
import { driver } from '../garage/driver.js';

// The street pose is the return point and stays in world coordinates, even
// for networking. Room coordinates never enter the traffic or streaming grids.
export function createInteriors({ game, car, keys, mobile, renderer, missions, drunk, wallet }) {
  let room = null,
    loading = false,
    near = false,
    venue,
    feedback = '',
    until = 0;
  const root = document.documentElement,
    coarse = matchMedia('(pointer:coarse)');
  const css = document.createElement('style');
  css.textContent = `
  html.in-room body > :not(#view):not(.tc):not(.room-ui):not(.rot),
  html.in-room .tc .tp,html.in-room .tc .p-jump,
  html.in-room .tc-steer > :not(.p-left):not(.p-right):not(.p-stick){visibility:hidden!important;pointer-events:none!important}
  .room-ui{pointer-events:auto;position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 10px);
    display:flex;align-items:center;gap:9px;background:#180d16ee;color:#ffe0a1;border-radius:30px;
    padding:4px 4px 4px 16px;z-index:80;white-space:nowrap;font:bold 16px/1.2 system-ui;box-shadow:0 3px 15px #16061766}
  .room-ui[hidden],.room-ui button[hidden]{display:none}
  .room-ui button{pointer-events:auto!important;font:inherit;font-weight:900;min-height:44px;cursor:pointer;padding:0 17px;
    border:0;border-radius:30px;background:#ff8cba;color:#25111d;touch-action:manipulation}
  .room-ui .exit{background:#462b38;color:white}
  .in-room .room-ui{top:auto;bottom:calc(12px + env(safe-area-inset-bottom))}
  .room-ui button:active{transform:scale(.96)}
  .in-room #view{animation:room-in .26s ease-out}
  @keyframes room-in{from{filter:brightness(0)}to{filter:brightness(1)}}
  @media(max-width:700px){.room-ui{font-size:14px;gap:5px}.room-ui button{padding:0 12px}}
  @media(max-width:700px){.in-room .room-ui{top:6px;bottom:auto}}
  @media(prefers-reduced-motion:reduce){.in-room #view{animation:none}}
  `;
  document.head.append(css);
  const ui = document.createElement('div');
  ui.className = 'room-ui';
  ui.hidden = true;
  ui.innerHTML =
    '<span aria-live="polite"></span><button class="enter"></button><button class="order"></button><button class="exit" hidden></button>';
  const [label, enter, order, exit] = ui.children;
  document.body.append(ui);
  const write = (el, value) => {
    if (el.textContent !== value) el.textContent = value;
  };
  function atDoor() {
    if (
      !car.onFoot ||
      game.state !== 'play' ||
      game.garage ||
      game.inSfida?.() ||
      game.spisaUI?.isOpen() ||
      missions.busy?.()
    )
      return false;
    venue ||= missions.pubs?.venues.find((v) => v.def.id === 'krust');
    if (!venue?.shown) return false;
    const { door, n, def } = venue,
      h = game.time?.hour;
    if (!(h >= def.open[0] || h < def.open[1])) return false;
    const x = car.x - door.x,
      z = car.z - door.z,
      f = x * n.x + z * n.z;
    return f >= -0.25 && f <= 3.65 && Math.abs(x * n.z - z * n.x) < 1.7;
  }
  function reset() {
    mobile.releaseAll();
    for (const k in keys) keys[k] = false;
    car.vx = car.vz = car.vf = 0;
    car.footStick = car.footFwd = 0;
    until = 0;
  }
  async function inside() {
    if (room || loading || !atDoor()) return;
    loading = true;
    try {
      const { createKrustRoom } = await import('./krust-room.js');
      if (!atDoor()) return;
      room = createKrustRoom(driver.spec());
      reset();
      near = false;
      root.classList.add('in-room');
    } catch (e) {
      console.error('Krust', e);
      feedback = T('Riprova', 'Retry');
      until = performance.now() + 2200;
    } finally {
      loading = false;
    }
  }
  function outside() {
    if (!room) {
      near = false;
      ui.hidden = true;
      return;
    }
    root.classList.remove('in-room');
    ui.hidden = true;
    const old = room;
    room = null;
    reset();
    old.dispose();
  }
  function buy() {
    if (!room?.atBar || !drunk.visible || drunk.cool > 0 || drunk.spot?.id !== 'pub:krust') return;
    const before = drunk.units;
    drunk.drink();
    feedback =
      drunk.units > before ? T('Saluti!', 'Cheers!') : drunk.full ? T('Basta!', 'Enough!') : T('Senza picciuli', 'No money');
    until = performance.now() + 1400;
  }
  window.addEventListener('pd-pass-out', outside);
  window.addEventListener('pd-drunk-reset', outside);
  enter.onclick = inside;
  exit.onclick = outside;
  order.onclick = buy;
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.target?.matches?.('input,textarea,[contenteditable=true]')) return;
      if (!room && !(near && e.code === 'Enter' && atDoor())) return;
      if (room && /^(Arrow(Up|Down|Left|Right)|Key[WASD]|Shift(Left|Right))$/.test(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (!room) inside();
      else if (e.code === 'Escape') outside();
      else if (e.code === 'Enter') buy();
    },
    true,
  );
  function update(dt) {
    if (room && (game.state !== 'play' || !car.onFoot || game.inSfida?.() || game.garage)) outside();
    const next = !room && atDoor();
    if (!next && !room && !near) return false;
    near = next;
    const hide = !near && !room;
    if (ui.hidden !== hide) ui.hidden = hide;
    if (ui.hidden) return false;
    if (enter.hidden !== !!room) enter.hidden = !!room;
    if (exit.hidden !== !room) exit.hidden = !room;
    const pad = root.classList.contains('pd-gp');
    const hints = pad || !coarse.matches;
    if (!room) {
      order.hidden = true;
      write(label, performance.now() < until ? feedback : 'KRUST');
      write(enter, loading ? '…' : (hints ? (pad ? 'X · ' : '↵ · ') : '') + T('Ntrasi', 'Enter'));
      return false;
    }
    const forward =
      Number(!!(keys.KeyW || keys.ArrowUp)) - Number(!!(keys.KeyS || keys.ArrowDown)) ||
      car.touchForward ||
      car.footFwd ||
      0;
    const side =
      Number(!!(keys.KeyA || keys.ArrowLeft)) - Number(!!(keys.KeyD || keys.ArrowRight)) ||
      -car.touchSteer ||
      -car.footStick ||
      0;
    room.frame(dt, forward, side * (forward < 0 ? -1 : 1), keys.ShiftLeft || keys.ShiftRight, renderer);
    drunk.update(dt);
    const serve = room.atBar && drunk.visible && drunk.spot?.id === 'pub:krust';
    if (order.hidden !== !serve) order.hidden = !serve;
    if (order.disabled !== drunk.cool > 0) order.disabled = drunk.cool > 0;
    write(label, performance.now() < until ? feedback : 'KRUST  ·  € ' + wallet.cash.toFixed(2).replace('.', ','));
    write(exit, (hints ? (pad ? 'B · ' : 'Esc · ') : '') + T('Nesci', 'Exit'));
    if (!order.hidden)
      write(
        order,
        (hints ? (pad ? 'A · ' : '↵ · ') : '') +
          T('Vivi', 'Drink') +
          ' · ' +
          (drunk.price ? '€ ' + drunk.price : T('Gratis', 'Free')),
      );
    return true;
  }
  return {
    update,
    inside,
    outside,
    buy,
    get near() {
      return near;
    },
    get active() {
      return !!room;
    },
    get atBar() {
      return !!room?.atBar;
    },
  };
}
