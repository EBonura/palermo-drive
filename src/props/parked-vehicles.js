import parkedFamilies from '../../assets/vehicles/parked-families.json' with { type: 'json' };
import vehicleCatalog from '../../assets/vehicles/vehicle-families.json' with { type: 'json' };
import { TRAFFIC_CAR_BODIES_ID } from '../../assets/traffic/car-body-schema.js';
import { hasOwn, isPositive, isCollisionCircle, validateFields } from '../engine/assets/validation.js';

const models = ['panda', 'punto', 'smart', 'van'];
const families = parkedFamilies.models.map(id => {
  const family = vehicleCatalog.families[id];
  if (!family) throw new RangeError('Missing parked vehicle family ' + id);
  const [width, , length] = family.dimensions;
  return { id, width, length };
});
const eligible = [];

export function validateParkedVehicle(definition, fail) {
  validateFields(definition, ['schemaVersion', 'id', 'category', 'generator', 'dependencies', 'model',
    'appearance', 'collider'], 'definition', fail);
  const { model, appearance, collider, dependencies = [] } = definition;
  if (definition.generator !== 'parked-traffic-model') fail('generator', 'expected a parked traffic model');
  if (!models.includes(model) || definition.id !== 'parked-' + model) fail('model', 'unknown parked traffic model');
  if (appearance !== 'traffic-paint') fail('appearance', 'expected the vehicle paint policy');
  if (model === 'van' ? dependencies.length !== 0 : dependencies.length !== 1 || dependencies[0] !== TRAFFIC_CAR_BODIES_ID) {
    fail('dependencies', 'expected the traffic body profile for this model');
  }
  validateFields(collider, ['kind', 'c', 'm', 'thr', 'L', 'W'], 'collider', fail);
  if (collider.kind !== 'park') fail('collider.kind', 'expected parked vehicle behavior');
  for (const key of ['m', 'thr', 'L', 'W']) {
    if (!isPositive(collider[key])) fail('collider.' + key, 'expected a positive dimension');
  }
  if (!Array.isArray(collider.c) || !collider.c.length || !collider.c.every(isCollisionCircle)) {
    fail('collider.c', 'expected circles [x, z, positive radius]');
  }
}

validateParkedVehicle.references = ({ dependencies = [], model }, get, fail) => {
  if (dependencies.length && !hasOwn(get(dependencies[0]).models ?? {}, model)) {
    fail('dependencies', 'missing body for parked model ' + model);
  }
};

/** Register catalog models, plus procedural families when the caller uses them. */
export function registerParkedVehicles(registry, buildParkedModels, register, buildFamily) {
  const geometries = buildParkedModels();
  const colliders = {};
  function install(id, geometry, collider, paint = 'traffic-paint') {
    if (!geometry) throw new RangeError('Missing traffic geometry for ' + id);
    register(id, geometry, paint);
    colliders[id] = collider;
  }
  for (const model of models) {
    const asset = registry.get('parked-' + model);
    install(model, geometries[asset.model], asset.collider, asset.appearance);
  }
  if (!buildFamily) return colliders;
  for (const { id, width, length } of families) {
    const offset = Math.max(0, length / 2 - width / 2), radius = width / 2;
    install(id, buildFamily(id), { kind: 'park', c: [[0, offset, radius], [0, -offset, radius]], m: 1.1, thr: 4, L: length, W: width });
  }
  return colliders;
}

/** Reuse the slot's existing random draw and consider only families that fit. */
export function chooseParkedFamily(random, length = Infinity, width = Infinity) {
  if (random >= parkedFamilies.share) return null;
  let count = 0;
  for (const family of families) {
    if (family.length + 0.2 <= length && family.width + 0.2 <= width) eligible[count++] = family.id;
  }
  return count ? eligible[Math.min(count - 1, Math.floor(random / parkedFamilies.share * count))] : null;
}
