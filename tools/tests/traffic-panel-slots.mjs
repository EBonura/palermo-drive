import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({resolve(specifier, context, next) {return next(specifier === 'three' ? three.href : specifier, context)}});
const { listVehicleFamilies, buildParametricTrafficGeometry } = await import('../../src/vehicles/parametric-vehicles.js');
const { TRAFFIC_PANEL_SLOTS } = await import('../../src/vehicles/appearance-engine.js');
for (const family of listVehicleFamilies()) {
  const geo = buildParametricTrafficGeometry(family);
  const slots = geo.attributes.panelSlot;
  assert.equal(slots.count, geo.attributes.position.count, family);
  const found = new Set(slots.array);
  for (const [component, slot] of Object.entries(TRAFFIC_PANEL_SLOTS)) assert.ok(found.has(slot), `${family}: missing ${component}`);
  assert.ok(found.has(0), `${family}: unpainted details must remain independent`);
  geo.dispose();
}
console.log('Traffic panel slots present for all six parametric families.');
