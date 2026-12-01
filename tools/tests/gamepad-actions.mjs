import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const trace = [], frames = [], listeners = new Map(), selectors = new Map();
function node(label, props = {}) {
  return {
    label, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: { getPropertyValue: () => '1', setProperty() {} },
    appendChild(child) { child.isConnected = true; }, append() {}, setAttribute() {},
    querySelector: () => null, querySelectorAll: () => [], getAttribute: () => null,
    focus(options) { document.activeElement = this; trace.push(['focus', label, options ?? null]); },
    scrollIntoView(options) { trace.push(['scroll', label, options]); }, click() { trace.push(['click', label]); },
    offsetParent: {}, tagName: 'BUTTON', ...props,
  };
}
const current = { buttons: [], axes: [], connected: true };
let pads = [current];
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
globalThis.window = globalThis;
globalThis.document = {
  documentElement: node('html'), head: node('head'), body: node('body'),
  createElement: tag => node(tag), createTextNode: text => node(text),
  querySelector: selector => selectors.get(selector) ?? null,
  querySelectorAll: selector => selectors.get(selector) ?? [],
  elementFromPoint: () => node('map-canvas', { tagName: 'CANVAS' }),
};
Object.defineProperty(globalThis.navigator, 'getGamepads', { value: () => pads });
globalThis.requestAnimationFrame = fn => frames.push(fn);
globalThis.addEventListener = (name, fn) => { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); };
globalThis.dispatchEvent = event => {
  if (event.code) trace.push([event.type, event.code, event.key]);
  else if (['pd-padmode', 'pd-map-drive'].includes(event.type)) trace.push([event.type, event.detail ?? null]);
  for (const fn of listeners.get(event.type) ?? []) fn(event);
};
globalThis.KeyboardEvent = class { constructor(type, data) { Object.assign(this, { type, ...data }); } };

const { setupGamepad } = await import('../../src/gamepad.js');
const game = { state: 'play' }, car = { vf: 12, kind: 'bike', onFoot: false };
setupGamepad({ game, car, turnFootView: (...args) => trace.push(['look', ...args]) });
let tick = 0;
const fall = () => { tick += 100; frames.shift()(tick); };
const press = (buttons = [], axes = [], release = true) => {
  current.buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 }));
  current.axes = axes;
  fall();
  if (release) press([], [], false);
};

press([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15], [0.8, 0, 0, 0.6]);
car.onFoot = true;
press([0, 2, 4, 5, 7], [0.4, -0.5, 0.4, -0.3]);
car.onFoot = false;
press([7], [], false); pads = []; fall(); pads = [current]; press([]);

selectors.set('[aria-modal="true"]', node('dialog', { querySelectorAll: () => [
  node('hidden', { offsetParent: null }), node('disabled', { disabled: true }), node('confirm'), node('cancel'),
] }));
press([0]); press([13]); press([0, 9]);
selectors.delete('[aria-modal="true"]');

selectors.set('.pd-online-bar', node('offer')); press([0, 1]); selectors.delete('.pd-online-bar');
selectors.set('.pd-mcard.on', node('arrival')); press([0, 1]); selectors.delete('.pd-mcard.on');
game.state = 'pause';
const view = node('map', { dataset: { view: 'map' }, querySelector: () => node('viewport') });
selectors.set('[data-name=start].on', view); press([0, 1, 2, 3, 7, 9]); selectors.delete('[data-name=start].on');
press([0, 1, 2, 3, 9, 12]);
dispatchEvent({ type: 'pointerdown' });

const digest = createHash('sha256').update(JSON.stringify(trace)).digest('hex');
if (process.argv.includes('--capture')) console.log(digest, JSON.stringify(trace, null, 2));
else {
  assert.equal(digest, '5c505f049e80724e700c31c7bedc4ecbc2b8537dafa243add66ec763595cd97d');
  console.log('Gamepad drive, foot, modal, offer, arrival, map and menu key/focus ordering matches baseline.');
}
