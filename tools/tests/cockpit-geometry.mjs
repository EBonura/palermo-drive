import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve: (specifier, context, next) => next(specifier === 'three' ? three.href : specifier, context) });
const THREE = await import(three.href);
const { createBusCabin, createCarCabin, createRadioTablet, createNavigationPhone,
  createCockpitMirrors, layoutCockpitDisplays } = await import('../../src/cockpit-display.js');
const events = new EventTarget();
globalThis.addEventListener = events.addEventListener.bind(events);
globalThis.document = {
  documentElement: { lang: 'it' },
  createElement() {
    const text = [];
    const context = new Proxy({ fillText: value => text.push(value) }, { get: (target, key) => target[key] ?? (() => {}) });
    return { text, getContext: () => context };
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
cabin.update({ steer: 0, vf: 5 }, 'kmh');
assert.equal(gauge.version, gaugeVersion);
cabin.update({ steer: 0, vf: -5 }, 'mph');
assert.equal(gauge.version, gaugeVersion + 1);
assert.deepEqual(gauge.image.text.slice(-3), ['11', 'mph', 'R']);

const car = createCarCabin(scene);
const carWheel = car.root.getObjectByName('cockpit-car-wheel');
const carColumn = car.root.getObjectByName('cockpit-car-steering-column');
car.update({ steer: 0.5 });
assert.equal(carWheel.rotation.z, -0.75);
assert.equal(carColumn.rotation.z, 0);
assert.equal(carColumn.material.toneMapped, true);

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
console.log('Cockpit geometry, display layouts, live textures and mirror variants verified.');
