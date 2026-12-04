import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve: (specifier, context, next) => next(specifier === 'three' ? three.href : specifier, context) });
const THREE = await import(three.href);
const { createBusCabin, createCarCabin, createRadioTablet, createNavigationPhone,
  createCockpitMirrors, layoutCockpitDisplays } = await import('../../src/cockpit-display.js');
const events = new EventTarget();
const eventListeners = new Map();
globalThis.addEventListener = (type, listener) => {
  if (!eventListeners.has(type)) eventListeners.set(type, new Set());
  eventListeners.get(type).add(listener);
  events.addEventListener(type, listener);
};
globalThis.removeEventListener = (type, listener) => {
  eventListeners.get(type)?.delete(listener);
  events.removeEventListener(type, listener);
};
const canvases = [];
globalThis.document = {
  documentElement: { lang: 'it' },
  createElement() {
    const text = [], calls = [];
    const context = new Proxy({ fillText: value => { text.push(value); calls.push(['fillText', value]); } }, {
      get: (target, key) => target[key] ?? ((...args) => calls.push([key, ...args])),
    });
    const canvas = { text, calls, width: 0, height: 0, getContext: () => context };
    canvases.push(canvas);
    return canvas;
  },
};

const scene = new THREE.Group();
const cabin = createBusCabin(scene);
const wheel = cabin.root.getObjectByName('cockpit-bus-wheel');
const column = cabin.root.getObjectByName('cockpit-bus-steering-column');
const named = name => { const result = []; cabin.root.traverse(node => { if (node.name === name) result.push(node); }); return result; };
assert.equal(wheel.parent, cabin.root);
assert.ok(column.position.distanceTo(wheel.position) < 1e-9);
assert.equal(column.rotation.x, wheel.rotation.x);
assert.equal(named('cockpit-bus-wheel-spoke').length, 3);
assert.equal(wheel.getObjectByName('cockpit-bus-wheel-hub').parent, wheel);
assert.equal(wheel.getObjectByName('cockpit-bus-wheel-rim').parent, wheel);
assert.equal(named('cockpit-bus-pedal').length, 2);
for (const name of ['cockpit-bus-lower-dash', 'cockpit-bus-floor', 'cockpit-bus-footwell']) assert.ok(cabin.root.getObjectByName(name));

for (const steer of [-1, 0, 1]) {
  cabin.update({ steer, vf: 5 }, 'kmh');
  assert.equal(wheel.rotation.z, -steer * 2.2);
  assert.equal(column.rotation.z, 0);
}
cabin.root.traverse(node => {
  if (!node.isMesh) return;
  assert.equal(node.material.depthTest, false);
  assert.equal(node.material.depthWrite, false);
  assert.equal(node.material.toneMapped, false);
  assert.ok(node.renderOrder >= 998);
});
assert.ok(column.children[0].renderOrder < wheel.getObjectByName('cockpit-bus-wheel-rim').renderOrder);
assert.ok(wheel.getObjectByName('cockpit-bus-wheel-hub').renderOrder > wheel.getObjectByName('cockpit-bus-wheel-rim').renderOrder);
const gauge = cabin.root.getObjectByName('cockpit-bus-instruments').material.map;
assert.deepEqual([gauge.image.width, gauge.image.height], [352, 112]);
const gaugeVersion = gauge.version;
const gaugeNow = performance.now() + 1000;
cabin.update({ steer: 0, vf: 4 }, 'kmh', gaugeNow);
assert.equal(gauge.version, gaugeVersion + 1, 'an eligible bus gauge state draws');
cabin.update({ steer: 0, vf: 6 }, 'kmh', gaugeNow + 80);
assert.equal(gauge.version, gaugeVersion + 1, 'changing speed is throttled between refresh slots');
cabin.update({ steer: 0, vf: -5 }, 'mph', gaugeNow + 126);
assert.equal(gauge.version, gaugeVersion + 2, 'the next refresh uses the newest speed/unit/direction together');
assert.deepEqual(gauge.image.text.slice(-3), ['11', 'mph', 'R']);
cabin.update({ steer: 0, vf: -5 }, 'mph', gaugeNow + 300);
assert.equal(gauge.version, gaugeVersion + 2, 'unchanged bus state does not redraw');

const car = createCarCabin(scene);
const carWheel = car.root.getObjectByName('cockpit-car-wheel');
const carColumn = car.root.getObjectByName('cockpit-car-steering-column');
const carNamed = name => { const result = []; car.root.traverse(node => { if (node.name === name) result.push(node); }); return result; };
for (const name of ['cockpit-car-door-armrest', 'cockpit-car-door-pull', 'cockpit-car-door-pocket', 'cockpit-car-center-tunnel']) {
  assert.ok(car.root.getObjectByName(name), `refined car cockpit includes ${name}`);
}
assert.equal(carNamed('cockpit-car-door-armrest').length, 2);
assert.equal(carNamed('cockpit-car-door-pull').length, 2);
car.update({ steer: 0.5 });
assert.equal(carWheel.rotation.z, -0.75);
assert.equal(carColumn.rotation.z, 0);
assert.equal(carColumn.material.toneMapped, true);
car.dispose();

const cachedCabinA = createCarCabin(scene), cachedCabinB = createCarCabin(scene);
const sharedDashA = cachedCabinA.root.getObjectByName('cockpit-car-lower-dash');
const sharedDashB = cachedCabinB.root.getObjectByName('cockpit-car-lower-dash');
assert.equal(sharedDashA.geometry, sharedDashB.geometry, 'static cabin meshes share cached geometry');
assert.equal(sharedDashA.material, sharedDashB.material, 'static cabin meshes share cached material');
let sharedGeometryDisposals = 0, sharedMaterialDisposals = 0;
sharedDashA.geometry.addEventListener('dispose', () => sharedGeometryDisposals++);
sharedDashA.material.addEventListener('dispose', () => sharedMaterialDisposals++);
cachedCabinA.dispose(); cachedCabinA.dispose();
assert.equal(sharedGeometryDisposals, 0, 'a second cabin retains shared geometry');
assert.equal(sharedMaterialDisposals, 0, 'a second cabin retains shared material');
cachedCabinB.dispose();
assert.equal(sharedGeometryDisposals, 1, 'last cabin release disposes shared geometry once');
assert.equal(sharedMaterialDisposals, 1, 'last cabin release disposes shared material once');

let gaugeDisposals = 0;
gauge.addEventListener('dispose', () => gaugeDisposals++);
cabin.dispose(); cabin.dispose();
assert.equal(gaugeDisposals, 1, 'bus cabin releases its display texture once');
assert.equal(gauge.image.width, 0, 'bus display canvas is released');

const tablet = createRadioTablet(scene), phone = createNavigationPhone(scene);
layoutCockpitDisplays(null, phone, 'car', false);
assert.deepEqual(phone.root.position.toArray(), [0.51, -0.31, -1.38]);
assert.equal(phone.root.rotation.z, -0.035);
for (const [variant, tabletPos, phonePlain, phoneWithTablet] of [
  ['car', [0.34, -0.32, -1.32], [0.51, -0.31, -1.38], [0.81, -0.31, -1.38]],
  ['bus', [0.56, -0.42, -1.50], [0.55, -0.34, -1.50], [1.06, -0.34, -1.50]],
]) {
  for (const showDisplays of [false, true]) {
    layoutCockpitDisplays(tablet, phone, variant, showDisplays);
    assert.equal(tablet.root.visible, showDisplays);
    assert.deepEqual(tablet.root.position.toArray(), tabletPos);
    assert.deepEqual(phone.root.position.toArray(), showDisplays ? phoneWithTablet : phonePlain);
  }
}
const radioScreen = tablet.root.children.find(mesh => mesh.material.map);
const navScreen = phone.root.getObjectByName('cockpit-navigation-screen');
for (const [screen, width, height] of [[radioScreen, 768, 432], [navScreen, 448, 832]]) {
  assert.equal(screen.geometry.type, 'PlaneGeometry');
  assert.equal(screen.frustumCulled, false);
  assert.deepEqual([screen.material.map.image.width, screen.material.map.image.height], [width, height]);
  assert.equal(screen.material.map.minFilter, THREE.LinearFilter);
  assert.equal(screen.material.map.magFilter, THREE.LinearFilter);
  assert.equal(screen.material.map.generateMipmaps, false);
}
const mounts = phone.root.children.filter(mesh => mesh.renderOrder === 1010);
assert.equal(mounts.length, 2);
assert.equal(mounts[0].material, mounts[1].material);

const radio = radioScreen.material.map;
let radioDisposals = 0;
radio.addEventListener('dispose', () => radioDisposals++);
tablet.update({ mode: 'off' });
assert.equal(radio.image.text.at(-1), 'SPENTA');
const radioVersion = radio.version;
tablet.update({ title: 'Radio' });
assert.equal(radio.version, radioVersion);
events.dispatchEvent(new Event('pd-radio'));
tablet.update({ title: 'Radio', artist: 'Artist' });
assert.ok(radio.image.text.includes('Artist'));
document.documentElement.lang = 'en';
events.dispatchEvent(new Event('pd-lang'));
tablet.update({ mode: 'off' });
assert.equal(radio.image.text.at(-1), 'OFF');
tablet.dispose(); tablet.dispose();
assert.equal(radioDisposals, 1, 'radio display texture is disposed once');
assert.equal(eventListeners.get('pd-radio').size, 0, 'radio change listener is removed on disposal');
assert.equal(eventListeners.get('pd-lang').size, 0, 'language change listener is removed on disposal');

const nav = navScreen.material.map;
const map = { revision: 1, drawPortrait: () => ({ kind: 'right', distance: 42 }) };
phone.update(map, 'Palermo', 0);
assert.ok(nav.image.text.at(-2).includes('Turn right'));
assert.equal(nav.image.text.at(-1), '42 m');
const navVersion = nav.version;
phone.update(map, 'Palermo', 100);
map.revision++;
phone.update(map, 'Palermo', 50);
assert.equal(nav.version, navVersion);
phone.update(map, 'Palermo', 100);
assert.equal(nav.version, navVersion + 1);
let phoneDisposals = 0;
nav.addEventListener('dispose', () => phoneDisposals++);
phone.dispose(); phone.dispose();
assert.equal(phoneDisposals, 1, 'navigation display texture is disposed once');

const originalTargetDispose = THREE.WebGLRenderTarget.prototype.dispose;
let mirrorTargetDisposals = 0;
THREE.WebGLRenderTarget.prototype.dispose = function () {
  mirrorTargetDisposals++;
  return originalTargetDispose.call(this);
};
const mirrors = createCockpitMirrors(scene);
const [carMirrors, busMirrors] = mirrors.root.children;
assert.equal(carMirrors.children.length, 3);
assert.equal(busMirrors.children.length, 2);
mirrors.setBusLength(10);
assert.ok(busMirrors.visible && !carMirrors.visible);
mirrors.setBusLength(0);
assert.ok(carMirrors.visible && !busMirrors.visible);
const mirror = carMirrors.children[0].children[1];
assert.ok(mirror.material.map.isRenderTargetTexture);
const { uv } = mirror.geometry.attributes;
assert.ok(Math.abs(uv.getX(0) - 0.72) < 1e-6 && Math.abs(uv.getX(1) - 0.28) < 1e-6);
mirrors.dispose(); mirrors.dispose();
assert.equal(mirrorTargetDisposals, 1, 'existing mirror render target is released once');
THREE.WebGLRenderTarget.prototype.dispose = originalTargetDispose;
console.log('Cockpit geometry, display layouts, live textures and mirror variants verified.');
