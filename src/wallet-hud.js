// The street wallet reacts to all balance changes. Hit rewards also display
// the amount above the road, capped at three simultaneous popups.
import * as THREE from 'three';
import { zone } from './hud.js';
import { vp } from './viewport.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };

const { HIT, HIT_GAP } = economyData;
const ALPHA = 0.75, LIFE = 1.1, RISE = 1.7, MAX = 3;

export function formatWallet(value) {
  const rounded = Math.round(Math.abs(value) * 2) / 2;
  return (value < 0 ? '−€ ' : '€ ') + rounded.toString().replace('.', ',');
}

function cents(value) {
  const n = Math.round(Math.abs(value) * 100);
  return [Math.floor(n / 100), String(n % 100).padStart(2, '0')];
}

function mountWallet(wallet) {
  const gauges = zone('gauges');
  if (!gauges) return;
  const el = document.createElement('div'), label = document.createElement('span');
  el.id = 'pd-wallet';
  el.className = 'hud';
  el.setAttribute('aria-label', 'Wallet');
  const amount = document.createTextNode(''), fraction = document.createElement('span'), unit = document.createElement('small');
  fraction.className = 'c';
  unit.textContent = '€';
  label.append(amount, fraction, unit);
  el.append(label);
  gauges.prepend(el);
  let shown = null, timer;
  const update = () => {
    const balance = Math.round(wallet.cash * 100) / 100;
    if (balance === shown) return;
    const [euro, cent] = cents(balance);
    amount.textContent = (balance < 0 ? '−' : '') + euro;
    fraction.textContent = ',' + cent;
    el.classList.toggle('neg', balance < 0);
    if (shown !== null) {
      el.classList.remove('up', 'down');
      el.classList.add(balance > shown ? 'up' : 'down');
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove('up', 'down'), 900);
    }
    shown = balance;
  };
  wallet.onChange(update);
  update();
}

export function createRewardHud({ wallet, camera, car, groundY }) {
  mountWallet(wallet);
  const layer = document.createElement('div');
  layer.className = 'pd-hitpops';
  document.body.appendChild(layer);
  const live = [], projected = new THREE.Vector3();
  let last = -1e9;

  addEventListener('pd-chaos', event => {
    const pay = HIT[event.detail && event.detail.kind];
    if (!pay) return;
    const now = performance.now() / 1000;
    if (now - last < HIT_GAP) return;
    last = now;
    wallet.credit(pay);
    if (!(pay > 0)) return;
    if (live.length >= MAX) live.shift().element.remove();
    const { x, z, th } = car, sin = Math.sin(th), cos = Math.cos(th);
    // A little ahead of the car and to the right, clear of its path.
    const position = new THREE.Vector3(x + sin * 1.8 - cos * 1.2, groundY(x, z) + 1.3, z + cos * 1.8 + sin * 1.2);
    const [euro, cent] = cents(pay), element = document.createElement('div');
    element.className = pay >= 1 ? 'pd-hitpop big' : 'pd-hitpop';
    element.textContent = `+${euro},${cent} €`;
    layer.appendChild(element);
    live.push({ element, position, age: 0 });
  });

  return {
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const popup = live[i];
        popup.age += dt;
        if (popup.age > LIFE) {
          popup.element.remove();
          live.splice(i, 1);
          continue;
        }
        const k = popup.age / LIFE;
        projected.copy(popup.position);
        projected.y += RISE * (1 - (1 - k) * (1 - k));
        projected.project(camera);
        const { style } = popup.element;
        if (projected.z > 1) { style.opacity = 0; continue; }
        const x = (projected.x + 1) / 2 * vp.w;
        const y = Math.min(vp.h - 120, Math.max(70, (1 - projected.y) / 2 * vp.h));
        const scale = k < 0.12 ? 0.6 + 0.4 * (k / 0.12) + 0.25 * Math.sin(Math.PI * k / 0.12) : 1;
        style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
        style.opacity = (ALPHA * (k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6)).toFixed(2);
      }
    },
  };
}
